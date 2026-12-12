import cors from 'cors'
import express from 'express'
import type { ErrorRequestHandler, Express, NextFunction, Request, Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  TOTAL_DAYS,
  berlinDate,
  formatIsoDate,
  isValidDay,
  opensAt,
  unlockedDays,
} from './calendar.ts'
import {
  InputError,
  adminView,
  emptyProgress,
  isValidCalendarId,
  newAdminToken,
  parseCreateInput,
  parsePatch,
  parseProgress,
  publicView,
  randomId,
  universalKeys,
  universalPatterns,
  verifyAdminToken,
} from './calendars.ts'
import type { CalendarRecord } from './calendars.ts'
import type { Config } from './config.ts'
import { dayForCode, dayForPattern, verifyKey } from './keys.ts'
import { rewardFor } from './rewards.ts'
import { HAMBURG, isValidLocation } from './snow.ts'
import type { SnowService } from './snow.ts'
import { createMemoryStore, withLegacyCalendar } from './store.ts'
import type { CalendarStore } from './store.ts'
import { buildStats, publicSummary } from './stats.ts'
import type { PublicSummary } from './stats.ts'
import { createTurnstileVerifier } from './turnstile.ts'
import {
  MAX_WISHES_PER_CALENDAR,
  PUBLIC_WISH_LIMIT,
  isWishStatus,
  moderationWish,
  newWish,
  ownWish,
  parseWish,
  publicWish,
} from './wishes.ts'
import type { HumanVerifier } from './turnstile.ts'

export interface AppDependencies {
  config: Config
  snow: SnowService
  store?: CalendarStore
  verifyHuman?: HumanVerifier
  now?: () => Date
}

/** Der bisherige Einzel-Kalender: Einstellungen aus den Umgebungsvariablen, Texte aus REWARDS_JSON. */
export function legacyCalendar(config: Config): CalendarRecord | null {
  if (!config.legacyCalendarId) return null
  return {
    id: config.legacyCalendarId,
    adminTokenHash: '',
    recipientName: config.legacyRecipientName,
    greeting: '',
    mode: 'physical',
    year: config.calendarYear,
    snow: HAMBURG,
    rewards: config.rewardMessages,
    createdAt: new Date(Date.UTC(config.calendarYear, 10, 1)),
  }
}

export function createApp({
  config,
  snow,
  store: baseStore = createMemoryStore(),
  verifyHuman = createTurnstileVerifier(config.turnstileSecret),
  now = () => new Date(),
}: AppDependencies): Express {
  const legacy = legacyCalendar(config)
  const keys = universalKeys()
  const patterns = universalPatterns()
  const store = withLegacyCalendar(baseStore, legacy)

  const app = express()
  app.disable('x-powered-by')
  // Heroku stellt genau einen Proxy vor die App – nötig für korrekte Client-IPs im Rate-Limit.
  app.set('trust proxy', 1)

  app.use(cors({ origin: config.corsOrigins, maxAge: 86_400 }))
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cache-Control', 'no-store')
    next()
  })
  // Spielstände können etwas größer werden – alles andere bleibt klein.
  app.use('/api/calendars/:id/progress', express.json({ limit: '64kb' }))
  app.use(express.json({ limit: '8kb' }))

  const today = () => config.debugDate ?? berlinDate(now())

  function status(year: number) {
    const unlocked = unlockedDays(today(), year)
    return {
      serverTime: now().toISOString(),
      today: formatIsoDate(today()),
      calendarYear: year,
      unlockedDays: unlocked,
      nextUnlockAt: unlocked < TOTAL_DAYS ? opensAt(unlocked + 1, year) : null,
      debug: config.debugDate !== null,
    }
  }

  /** Express 5 reicht abgelehnte Promises an den Fehler-Handler weiter. */
  type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void> | void

  /** Lädt den Kalender aus `:id` nach `res.locals.calendar` oder antwortet mit 404. */
  const loadCalendar: Handler = async (req, res, next) => {
    const id = String(req.params.id ?? '').toLowerCase()
    const record = isValidCalendarId(id) ? await store.get(id) : null
    if (!record) {
      res.status(404).json({ error: 'calendar_not_found' })
      return
    }
    res.locals.calendar = record
    next()
  }

  const requireAdmin: Handler = (req, res, next) => {
    const header = req.get('authorization') ?? ''
    const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim()
    if (!verifyAdminToken(res.locals.calendar as CalendarRecord, token)) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
    next()
  }

  app.get('/', (_req, res) => {
    res.json({ name: 'weihnachtsstrasse-api', status: 'ok' })
  })

  // Der Server lebt auch ohne Datenbank (der bisherige Kalender braucht keine) – daher immer 200.
  app.get('/healthz', async (_req, res) => {
    const database = await store.ping()
    res.json({ status: database ? 'ok' : 'degraded', database })
  })

  app.get('/api/snow', async (req, res) => {
    const lat = Number(req.query.lat)
    const lon = Number(req.query.lon)
    const hasLocation = req.query.lat !== undefined && req.query.lon !== undefined
    if (hasLocation && !isValidLocation(lat, lon)) {
      res.status(400).json({ error: 'invalid_location' })
      return
    }
    const rawLabel = typeof req.query.label === 'string' ? req.query.label.trim().slice(0, 60) : ''
    const location = hasLocation ? { lat, lon, label: rawLabel || 'Dein Ort' } : HAMBURG
    try {
      const report = await snow.get(location)
      res.set('Cache-Control', 'public, max-age=300')
      res.json(report)
    } catch (error) {
      console.error('Schnee-o-Meter:', error instanceof Error ? error.message : error)
      res.status(503).json({ error: 'snow_unavailable' })
    }
  })

  const keyLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  })

  const createLimiter = rateLimit({
    windowMs: 60 * 60_000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  })

  const syncLimiter = rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  })

  /** Prüft Tag, Schlüssel (nur mit QR-Codes) und Datum. Antwortet im Fehlerfall selbst und liefert dann null. */
  function authorizeDoor(calendar: CalendarRecord, req: Request, res: Response): number | null {
    const day = Number(req.params.day)
    if (!isValidDay(day)) {
      res.status(400).json({ error: 'invalid_day' })
      return null
    }
    if (calendar.mode === 'physical') {
      const body: unknown = req.body
      const key = body !== null && typeof body === 'object' ? (body as { key?: unknown }).key : undefined
      // Die QR-Codes sind für alle Kalender gleich: Haus n öffnet mit dem Schlüssel von Haus n.
      if (!verifyKey(config.qrSecret, day, key)) {
        res.status(403).json({ error: 'invalid_key' })
        return null
      }
    }
    if (day > unlockedDays(today(), calendar.year)) {
      res.status(403).json({ error: 'locked', opensAt: opensAt(day, calendar.year) })
      return null
    }
    return day
  }

  function rewardOf(calendar: CalendarRecord, day: number) {
    const reward = rewardFor(day, calendar.rewards)
    if (calendar.mode === 'digital' && calendar.rewards[day] === undefined) {
      reward.message = 'Geschafft! Das Türchen ist offen.'
    }
    return reward
  }

  // --- Statistik (für /dev/stats) -----------------------------------------------------

  /** Statistik und Freigaben: mit STATS_TOKEN – oder ohne, aber nur außerhalb der Produktion. */
  const requireStats: Handler = (req, res, next) => {
    const token = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '')?.[1]?.trim()
    if (config.statsToken ? token !== config.statsToken : config.isProduction) {
      res.status(config.statsToken ? 401 : 404).json({ error: config.statsToken ? 'unauthorized' : 'not_found' })
      return
    }
    next()
  }

  app.get('/api/dev/stats', requireStats, async (_req, res) => {
    res.json(buildStats(await store.stats(), now()))
  })

  // --- Wunschzettel: einwerfen, freigeben, am Wunschbrett aufhängen -------------------

  const wishLimiter = rateLimit({
    windowMs: 60 * 60_000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  })

  /** Die freigegebenen Zettel aller Straßen – kurz zwischengespeichert wie die Anzeigetafel. */
  let wishCache: { at: number; body: { wishes: ReturnType<typeof publicWish>[] } } | null = null
  app.get('/api/wishes', syncLimiter, async (_req, res) => {
    const at = now().getTime()
    if (!wishCache || at - wishCache.at >= SUMMARY_TTL_MS || at < wishCache.at) {
      const wishes = await store.wishes({ status: 'approved', limit: PUBLIC_WISH_LIMIT })
      wishCache = { at, body: { wishes: wishes.map(publicWish) } }
    }
    res.set('Cache-Control', 'public, max-age=20')
    res.json(wishCache.body)
  })

  app.get('/api/dev/wishes', requireStats, async (_req, res) => {
    const wishes = await store.wishes({ limit: 500 })
    res.json({ wishes: wishes.map(moderationWish) })
  })

  app.patch('/api/dev/wishes/:wishId', requireStats, async (req, res) => {
    const status = (req.body as { status?: unknown } | null)?.status
    if (!isWishStatus(status)) {
      res.status(400).json({ error: 'invalid_status' })
      return
    }
    const wish = await store.setWishStatus(String(req.params.wishId ?? ''), status)
    if (!wish) {
      res.status(404).json({ error: 'wish_not_found' })
      return
    }
    wishCache = null
    res.json({ wish: moderationWish(wish) })
  })

  // --- Anzeigetafel am Weihnachtsbaum: ein paar Gesamtzahlen für alle -----------------

  /** Kurz zwischenspeichern: fast live, aber höchstens alle 20 s ein Durchlauf durch die ganze Datenbank – egal wie viele zuschauen. */
  const SUMMARY_TTL_MS = 20_000
  let summaryCache: { at: number; body: PublicSummary } | null = null
  app.get('/api/stats/summary', syncLimiter, async (_req, res) => {
    const at = now().getTime()
    if (!summaryCache || at - summaryCache.at >= SUMMARY_TTL_MS || at < summaryCache.at) {
      summaryCache = { at, body: publicSummary(buildStats(await store.stats(), now())) }
    }
    res.set('Cache-Control', 'public, max-age=20')
    res.json(summaryCache.body)
  })

  // --- Kalender anlegen und verwalten -------------------------------------------------

  app.post('/api/calendars', createLimiter, async (req, res) => {
    const input = parseCreateInput(req.body)
    const body = req.body as { turnstileToken?: unknown }
    const human = await verifyHuman(typeof body?.turnstileToken === 'string' ? body.turnstileToken : '', req.ip)
    if (!human) {
      res.status(403).json({ error: 'verification_failed' })
      return
    }
    const admin = newAdminToken()
    for (let attempt = 0; attempt < 5; attempt++) {
      const record: CalendarRecord = {
        ...input,
        id: randomId(),
        adminTokenHash: admin.hash,
        year: config.calendarYear,
        rewards: {},
        createdAt: now(),
      }
      if (await store.create(record)) {
        res.status(201).json({ id: record.id, adminToken: admin.token, calendar: adminView(record, keys, patterns) })
        return
      }
    }
    throw new Error('Keine freie Kalender-ID gefunden')
  })

  app.get('/api/calendars/:id', loadCalendar, (_req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    res.json({ calendar: publicView(calendar), status: status(calendar.year) })
  })

  app.get('/api/calendars/:id/admin', loadCalendar, requireAdmin, (_req, res) => {
    res.json({ calendar: adminView(res.locals.calendar as CalendarRecord, keys, patterns) })
  })

  app.patch('/api/calendars/:id/admin', loadCalendar, requireAdmin, async (req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    if (req.body && typeof req.body === 'object' && 'keys' in req.body) {
      res.status(400).json({ error: 'keys_are_fixed' })
      return
    }
    const updated = await store.update(calendar.id, parsePatch(req.body))
    if (!updated) {
      res.status(404).json({ error: 'calendar_not_found' })
      return
    }
    res.json({ calendar: adminView(updated, keys, patterns) })
  })

  // --- Türen --------------------------------------------------------------------------

  app.post('/api/calendars/:id/houses/:day/unlock', keyLimiter, loadCalendar, (req, res) => {
    const day = authorizeDoor(res.locals.calendar as CalendarRecord, req, res)
    if (day !== null) res.json({ ok: true, day })
  })

  app.post('/api/calendars/:id/houses/:day/reward', keyLimiter, loadCalendar, (req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    const day = authorizeDoor(calendar, req, res)
    if (day !== null) res.json(rewardOf(calendar, day))
  })

  /**
   * Ein gescanntes Farbmuster (oder ein abgetippter dreistelliger Code) verrät selbst, zu welchem
   * Haus es gehört. Antwortet mit dem Tag und dem Ziffern-Code, der dann als Schlüssel dient –
   * oder wie beim Aufschließen mit invalid_key bzw. locked.
   */
  app.post('/api/calendars/:id/doors', keyLimiter, loadCalendar, (req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    const body = (req.body ?? {}) as { code?: unknown; pattern?: unknown }
    const day =
      body.pattern !== undefined ? dayForPattern(body.pattern) : dayForCode(body.code)
    if (day === null) {
      res.status(403).json({ error: 'invalid_key' })
      return
    }
    if (day > unlockedDays(today(), calendar.year)) {
      res.status(403).json({ error: 'locked', day, opensAt: opensAt(day, calendar.year) })
      return
    }
    res.json({ ok: true, day, code: keys[day - 1] })
  })

  // --- Eigene Wunschzettel ------------------------------------------------------------

  /** Abgelehnte verschwinden still aus der eigenen Straße (und geben den Platz wieder frei). */
  const OWN_WISHES = ['pending', 'approved'] as ('pending' | 'approved')[]

  app.get('/api/calendars/:id/wishes', syncLimiter, loadCalendar, async (_req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    const wishes = await store.wishes({ calendarId: calendar.id, status: OWN_WISHES, limit: MAX_WISHES_PER_CALENDAR })
    res.json({ wishes: wishes.map(ownWish), limit: MAX_WISHES_PER_CALENDAR })
  })

  app.post('/api/calendars/:id/wishes', wishLimiter, loadCalendar, async (req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    const input = parseWish(req.body)
    const existing = await store.wishes({ calendarId: calendar.id, status: OWN_WISHES, limit: MAX_WISHES_PER_CALENDAR })
    if (existing.length >= MAX_WISHES_PER_CALENDAR) {
      res.status(409).json({ error: 'too_many_wishes', limit: MAX_WISHES_PER_CALENDAR })
      return
    }
    const wish = newWish(calendar.id, input, now())
    await store.addWish(wish)
    res.status(201).json({ wish: ownWish(wish) })
  })

  // --- Fortschritt --------------------------------------------------------------------

  app.get('/api/calendars/:id/progress', syncLimiter, loadCalendar, async (_req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    res.json({ progress: (await store.getProgress(calendar.id)) ?? emptyProgress() })
  })

  app.put('/api/calendars/:id/progress', syncLimiter, loadCalendar, async (req, res) => {
    const calendar = res.locals.calendar as CalendarRecord
    const incoming = parseProgress((req.body as { progress?: unknown } | null)?.progress)
    res.json({ progress: await store.mergeProgress(calendar.id, incoming) })
  })

  // --- Alte Adressen des Einzel-Kalenders (bereits ausgelieferte Frontends) ----------

  if (legacy) {
    app.get('/api/status', (_req, res) => {
      res.json(status(legacy.year))
    })
    app.post('/api/houses/:day/unlock', keyLimiter, (req, res) => {
      const day = authorizeDoor(legacy, req, res)
      if (day !== null) res.json({ ok: true, day })
    })
    app.post('/api/houses/:day/reward', keyLimiter, (req, res) => {
      const day = authorizeDoor(legacy, req, res)
      if (day !== null) res.json(rewardOf(legacy, day))
    })
  }

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })

  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof InputError) {
      res.status(400).json({ error: 'invalid_input', field: error.field, message: error.message })
      return
    }
    const status = Number((error as { status?: unknown } | null)?.status)
    if (status >= 400 && status < 500) {
      res.status(status).json({ error: 'bad_request' })
      return
    }
    console.error(error)
    res.status(500).json({ error: 'internal_error' })
  }
  app.use(handleError)

  return app
}
