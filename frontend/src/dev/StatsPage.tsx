import { useEffect, useState } from 'react'
import { placeTitle } from '../lib/places.ts'

interface CalendarStats {
  id: string
  recipientName: string
  greeting: string
  mode: string
  year: number
  location: { label: string; lat: number; lon: number }
  createdAt: string
  customRewards: number
  opened: number[]
  completed: number[]
  squirrels: number
  hintSeen: boolean
  animalNames: Record<string, string>
  lastActivity: string | null
}

interface Stats {
  generatedAt: string
  calendars: { total: number; physical: number; digital: number; today: number; last7Days: number }
  createdPerDay: { date: string; count: number }[]
  activeCalendars: number
  housesOpened: number
  housesCompleted: number
  squirrels: number
  perHouse: { day: number; opened: number; completed: number }[]
  list: CalendarStats[]
}

type Source = 'local' | 'production'

/** Im Dev-Server lässt sich zwischen lokaler Datenbank und Produktion wählen (Proxy /prod-api, siehe vite.config.ts). */
const CAN_SWITCH = import.meta.env.DEV
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
const SOURCE_KEY = 'dev-stats:source'
const TOKEN_KEY = 'dev-stats:token'

function read(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function write(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // gilt dann nur bis zum Neuladen
  }
}

const apiUrl = (source: Source, path: string) =>
  CAN_SWITCH && source === 'production' ? `/prod-api${path}` : `${BASE_URL}/api${path}`
const statsUrl = (source: Source) => apiUrl(source, '/dev/stats')

type WishStatus = 'pending' | 'approved' | 'rejected'

interface ModeratedWish {
  id: string
  calendarId: string
  name: string
  text: string
  status: WishStatus
  createdAt: string
}

const WISH_GROUPS: { status: WishStatus; title: string }[] = [
  { status: 'pending', title: 'Warten auf Freigabe' },
  { status: 'approved', title: 'Hängen in allen Straßen' },
  { status: 'rejected', title: 'Abgelehnt' },
]

/** Wunschzettel freigeben: erst dann hängen sie am Wunschbrett aller Straßen. */
function WishModeration({ source, token, calendars }: { source: Source; token: string; calendars: CalendarStats[] }) {
  const [wishes, setWishes] = useState<ModeratedWish[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
  const names = new Map(calendars.map((calendar) => [calendar.id, calendar.recipientName]))

  useEffect(() => {
    const controller = new AbortController()
    fetch(apiUrl(source, '/dev/wishes'), { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Wunschzettel: Fehler ${response.status}`)
        setWishes(((await response.json()) as { wishes: ModeratedWish[] }).wishes)
        setError('')
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Nicht erreichbar.')
      })
    return () => controller.abort()
  }, [source, token, calendars])

  const decide = async (id: string, status: WishStatus) => {
    setBusy(id)
    try {
      const response = await fetch(apiUrl(source, `/dev/wishes/${encodeURIComponent(id)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ status }),
      })
      if (!response.ok) throw new Error(`Fehler ${response.status}`)
      const { wish } = (await response.json()) as { wish: ModeratedWish }
      setWishes((list) => list?.map((entry) => (entry.id === wish.id ? wish : entry)) ?? null)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nicht erreichbar.')
    } finally {
      setBusy(null)
    }
  }

  const actions: Record<WishStatus, { status: WishStatus; label: string }[]> = {
    pending: [{ status: 'approved', label: 'Freigeben ✓' }, { status: 'rejected', label: 'Ablehnen ✕' }],
    approved: [{ status: 'rejected', label: 'Abhängen ✕' }],
    rejected: [{ status: 'approved', label: 'Doch freigeben ✓' }],
  }

  return (
    <section aria-labelledby="stats-wishes">
      <h2 id="stats-wishes">Wunschzettel {wishes && `(${wishes.filter((wish) => wish.status === 'pending').length} offen)`}</h2>
      {error && <p role="alert">{error}</p>}
      {!wishes ? <p>Lädt …</p> : WISH_GROUPS.map(({ status, title }) => {
        const group = wishes.filter((wish) => wish.status === status)
        if (group.length === 0 && status !== 'pending') return null
        return (
          <div key={status} className="dev-stats__wishes">
            <h3>{title} ({group.length})</h3>
            {group.length === 0 ? <p>Nichts offen. 🎄</p> : (
              <ul>
                {group.map((wish) => (
                  <li key={wish.id}>
                    <p className="dev-stats__wish-text">{wish.text}</p>
                    <p className="dev-stats__wish-meta">
                      – {wish.name || <em>ohne Namen</em>} · Straße {names.get(wish.calendarId) || wish.calendarId} · {dateTime(wish.createdAt)}
                    </p>
                    <div className="dev-stats__wish-actions">
                      {actions[status].map((action) => (
                        <button key={action.status} type="button" disabled={busy === wish.id} onClick={() => void decide(wish.id, action.status)}>
                          {action.label}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </section>
  )
}

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' })

function Tile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="dev-preview__card dev-stats__tile">
      <span className="dev-preview__eyebrow">{label}</span>
      <strong className="dev-stats__value">{value.toLocaleString('de-DE')}</strong>
      {hint && <span>{hint}</span>}
    </div>
  )
}

function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  return (
    <ul className="dev-stats__bars">
      {rows.map((row) => (
        <li key={row.label}>
          <span>{row.label}</span>
          <span className="dev-stats__bar"><i style={{ width: `${(row.value / max) * 100}%` }} /></span>
          <b>{row.value}</b>
        </li>
      ))}
    </ul>
  )
}

/** 24 Kästchen: leer = zu, halb = aufgeschlossen, voll = gelöst. */
function Doors({ opened, completed }: { opened: number[]; completed: number[] }) {
  const open = new Set(opened)
  const done = new Set(completed)
  return (
    <ol className="dev-stats__doors" aria-label="Häuser">
      {Array.from({ length: 24 }, (_, i) => i + 1).map((day) => (
        <li key={day} data-state={done.has(day) ? 'completed' : open.has(day) ? 'opened' : 'closed'}
          title={`${placeTitle(day)}: ${done.has(day) ? 'gelöst' : open.has(day) ? 'aufgeschlossen' : 'zu'}`}>
          {day}
        </li>
      ))}
    </ol>
  )
}

function CalendarRow({ calendar, origin }: { calendar: CalendarStats; origin: string }) {
  const { location } = calendar
  const names = Object.entries(calendar.animalNames)
  return (
    <details className="dev-stats__calendar">
      <summary>
        <strong>{calendar.recipientName || <em>ohne Namen</em>}</strong>
        <span>{location.label}</span>
        <span>{calendar.mode === 'physical' ? 'Mit Boxen' : 'Nur digital'}</span>
        <span>{dateTime(calendar.createdAt)}</span>
        <span className="dev-stats__progress">{calendar.opened.length}/24 offen</span>
      </summary>
      <dl>
        <dt>ID</dt>
        <dd><a href={`${origin}/c/${calendar.id}`} target="_blank" rel="noreferrer"><code>{calendar.id}</code> ↗</a></dd>
        <dt>Name</dt>
        <dd>{calendar.recipientName || '–'}</dd>
        <dt>Grußtext</dt>
        <dd>{calendar.greeting || '–'}</dd>
        <dt>Ort</dt>
        <dd>
          {location.label} ·{' '}
          <a href={`https://www.openstreetmap.org/?mlat=${location.lat}&mlon=${location.lon}#map=11/${location.lat}/${location.lon}`} target="_blank" rel="noreferrer">
            {location.lat.toFixed(2)}, {location.lon.toFixed(2)} ↗
          </a>
        </dd>
        <dt>Modus</dt>
        <dd>{calendar.mode === 'physical' ? 'Mit Boxen (QR-Codes)' : 'Nur digital'} · Jahr {calendar.year}</dd>
        <dt>Angelegt</dt>
        <dd>{dateTime(calendar.createdAt)}</dd>
        <dt>Zuletzt aktiv</dt>
        <dd>{calendar.lastActivity ? dateTime(calendar.lastActivity) : 'noch nie'}</dd>
        <dt>Eigene Belohnungen</dt>
        <dd>{calendar.customRewards} von 24</dd>
        <dt>Fortschritt</dt>
        <dd>
          {calendar.opened.length} aufgeschlossen · {calendar.completed.length} gelöst · {calendar.squirrels} Eichhörnchen
          {calendar.hintSeen ? ' · Hinweis gesehen' : ''}
          <Doors opened={calendar.opened} completed={calendar.completed} />
        </dd>
        {names.length > 0 && (
          <>
            <dt>Tiernamen</dt>
            <dd>{names.map(([animal, name]) => `${name} (${animal})`).join(', ')}</dd>
          </>
        )}
      </dl>
    </details>
  )
}

export default function StatsPage() {
  const [source, setSource] = useState<Source>(() => (read(SOURCE_KEY) === 'local' ? 'local' : 'production'))
  const [token, setToken] = useState(() => read(TOKEN_KEY))
  const [draft, setDraft] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch(statsUrl(source), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) throw new Error('Token fehlt oder ist falsch.')
        if (response.status === 404) {
          throw new Error('Statistik ist auf diesem Server nicht freigeschaltet – neu deployen und STATS_TOKEN setzen.')
        }
        if (!response.ok) throw new Error(`Fehler ${response.status}`)
        setError('')
        setStats((await response.json()) as Stats)
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        setStats(null)
        setError(reason instanceof Error ? reason.message : 'Nicht erreichbar.')
      })
    return () => controller.abort()
  }, [source, token, reload])

  const changeSource = (next: Source) => {
    write(SOURCE_KEY, next)
    setStats(null)
    setSource(next)
  }

  const submitToken = () => {
    write(TOKEN_KEY, draft)
    setToken(draft)
  }

  // Links in die Kalender: lokal auf den Dev-Server, sonst auf die echte Adresse.
  const origin = CAN_SWITCH && source === 'production' ? 'https://adventskalender.bleck.it' : window.location.origin
  const needle = query.trim().toLowerCase()
  const visible = (stats?.list ?? []).filter((calendar) =>
    !needle || [calendar.recipientName, calendar.location.label, calendar.id, calendar.greeting].some((text) => text.toLowerCase().includes(needle)),
  )

  return (
    <main className="dev-preview__index">
      <div className="dev-preview__intro">
        <span className="dev-preview__eyebrow">Die Weihnachtsstraße · Entwicklung</span>
        <h1>Statistik</h1>
        <div className="dev-stats__toolbar">
          {CAN_SWITCH && (
            <label>
              Daten aus{' '}
              <select value={source} onChange={(event) => changeSource(event.target.value as Source)}>
                <option value="production">Produktion (Heroku)</option>
                <option value="local">Lokal (Dev-Datenbank)</option>
              </select>
            </label>
          )}
          <button type="button" onClick={() => setReload((value) => value + 1)}>Aktualisieren ↻</button>
          {stats && <span>Stand: {dateTime(stats.generatedAt)}</span>}
        </div>
      </div>
      {error && (
        <section>
          <p role="alert">{error}</p>
          <form onSubmit={(event) => { event.preventDefault(); submitToken() }}>
            <label>
              Statistik-Token{' '}
              <input type="password" value={draft} onChange={(event) => setDraft(event.target.value)} autoComplete="off" />
            </label>{' '}
            <button type="submit">Anzeigen</button>
          </form>
        </section>
      )}
      {stats && (
        <>
          <WishModeration source={source} token={token} calendars={stats.list} />
          <section aria-labelledby="stats-calendars">
            <h2 id="stats-calendars">Kalender (Instanzen)</h2>
            <div className="dev-preview__grid">
              <Tile label="Angelegt insgesamt" value={stats.calendars.total} />
              <Tile label="Heute angelegt" value={stats.calendars.today} />
              <Tile label="Letzte 7 Tage" value={stats.calendars.last7Days} />
              <Tile label="Mit Boxen (physisch)" value={stats.calendars.physical} />
              <Tile label="Nur digital" value={stats.calendars.digital} />
              <Tile label="Mit Fortschritt" value={stats.activeCalendars} hint="mindestens ein Haus geöffnet" />
            </div>
          </section>
          <section aria-labelledby="stats-list">
            <h2 id="stats-list">Alle Kalender ({stats.list.length})</h2>
            <input className="dev-stats__search" type="search" placeholder="Suchen: Name, Ort, ID …" value={query} onChange={(event) => setQuery(event.target.value)} />
            {visible.length === 0 ? <p>Keine Kalender.</p> : (
              <div className="dev-stats__list">
                {visible.map((calendar) => <CalendarRow key={calendar.id} calendar={calendar} origin={origin} />)}
              </div>
            )}
          </section>
          <section aria-labelledby="stats-created">
            <h2 id="stats-created">Neu angelegt pro Tag (14 Tage)</h2>
            <Bars rows={stats.createdPerDay.map((d) => ({ label: `${d.date.slice(8)}.${d.date.slice(5, 7)}.`, value: d.count }))} />
          </section>
          <section aria-labelledby="stats-houses">
            <h2 id="stats-houses">Häuser</h2>
            <div className="dev-preview__grid">
              <Tile label="Häuser geöffnet" value={stats.housesOpened} />
              <Tile label="Häuser gelöst" value={stats.housesCompleted} hint="Minispiel geschafft" />
              <Tile label="Eichhörnchen" value={stats.squirrels} />
            </div>
            <h3>Geöffnet pro Haus</h3>
            <Bars rows={stats.perHouse.map((h) => ({ label: `Haus ${h.day}`, value: h.opened }))} />
          </section>
        </>
      )}
    </main>
  )
}
