import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import { mergeProgress, emptyProgress } from '../src/calendars.ts'
import { loadConfig } from '../src/config.ts'
import { dayForCode, dayForPattern, deriveKey, derivedDoorCodes, doorCodes, doorPatterns } from '../src/keys.ts'
import { createMemoryStore } from '../src/store.ts'
import type { HumanVerifier } from '../src/turnstile.ts'

const SECRET = 'ein-geheimnis-fuer-die-tests'

type Call = (path: string, init?: RequestInit) => Promise<{ status: number; body: any }>

async function withApi(
  { now = '2026-12-05T08:00:00Z', env = {}, verifyHuman }: { now?: string; env?: Record<string, string>; verifyHuman?: HumanVerifier },
  run: (call: Call) => Promise<void>,
) {
  const config = loadConfig({ NODE_ENV: 'production', QR_SECRET: SECRET, CALENDAR_YEAR: '2026', ...env })
  const snow = { get: async () => ({}) as never }
  const server = createApp({ config, snow, store: createMemoryStore(), verifyHuman, now: () => new Date(now) }).listen(0)
  await once(server, 'listening')
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  try {
    await run(async (path, init) => {
      const response = await fetch(base + path, init)
      return { status: response.status, body: await response.json() }
    })
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

const json = (method: string, body: unknown, token?: string): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
})

const NEW_CALENDAR = {
  recipientName: 'Mia',
  greeting: 'Frohe Weihnachten!',
  mode: 'physical',
  snow: { label: 'München', lat: 48.13743, lon: 11.57549 },
}

async function create(call: Call, overrides: Record<string, unknown> = {}) {
  const { status, body } = await call('/api/calendars', json('POST', { ...NEW_CALENDAR, ...overrides }))
  expect(status).toBe(201)
  return body as { id: string; adminToken: string; calendar: { keys: string[] } }
}

describe('Kalender anlegen', () => {
  it('vergibt ID und Verwaltungs-Schlüssel – die QR-Schlüssel sind für alle Kalender gleich', async () => {
    await withApi({}, async (call) => {
      const created = await create(call)
      const other = await create(call)
      expect(created.id).toMatch(/^[0-9a-z]{12}$/)
      expect(created.id).not.toBe(other.id)
      expect(created.adminToken.length).toBeGreaterThan(20)
      expect(created.calendar.keys).toHaveLength(24)
      expect(created.calendar.keys).toEqual(other.calendar.keys)
      // Dieselben Schlüssel wie auf den schon gedruckten Codes des ersten Kalenders.
      expect(created.calendar.keys[4]).toBe(doorCodes()[4])
      expect(created.calendar).toMatchObject({ recipientName: 'Mia', mode: 'physical', year: 2026 })
      // Koordinaten werden auf ca. 1 km gerundet.
      expect(created.calendar).toMatchObject({ snow: { label: 'München', lat: 48.14, lon: 11.58 } })
    })
  })

  it('verrät öffentlich weder Schlüssel noch Belohnungen', async () => {
    await withApi({}, async (call) => {
      const { id } = await create(call)
      const { status, body } = await call(`/api/calendars/${id}`)
      expect(status).toBe(200)
      expect(body.calendar.keys).toBeUndefined()
      expect(body.calendar.rewards).toBeUndefined()
      expect(body.status).toMatchObject({ unlockedDays: 5, calendarYear: 2026 })
    })
  })

  it('weist unvollständige Angaben zurück', async () => {
    await withApi({}, async (call) => {
      const missingName = await call('/api/calendars', json('POST', { ...NEW_CALENDAR, recipientName: ' ' }))
      expect(missingName.status).toBe(400)
      expect(missingName.body).toMatchObject({ error: 'invalid_input', field: 'recipientName' })
      const badMode = await call('/api/calendars', json('POST', { ...NEW_CALENDAR, mode: 'both' }))
      expect(badMode.body).toMatchObject({ field: 'mode' })
    })
  })

  it('verlangt die Bot-Prüfung, wenn sie eingerichtet ist', async () => {
    const verifyHuman: HumanVerifier = async (token) => token === 'echt'
    await withApi({ verifyHuman }, async (call) => {
      expect((await call('/api/calendars', json('POST', NEW_CALENDAR))).status).toBe(403)
      expect((await call('/api/calendars', json('POST', { ...NEW_CALENDAR, turnstileToken: 'echt' }))).status).toBe(201)
    })
  })

  it('meldet unbekannte Kalender', async () => {
    await withApi({}, async (call) => {
      expect((await call('/api/calendars/gibtesnicht12')).status).toBe(404)
      expect((await call('/api/calendars/..%2f')).status).toBe(404)
    })
  })
})

describe('Verwaltung', () => {
  it('braucht den Verwaltungs-Schlüssel', async () => {
    await withApi({}, async (call) => {
      const { id, adminToken } = await create(call)
      expect((await call(`/api/calendars/${id}/admin`)).status).toBe(401)
      expect((await call(`/api/calendars/${id}/admin`, { headers: { Authorization: 'Bearer falsch' } })).status).toBe(401)
      const ok = await call(`/api/calendars/${id}/admin`, { headers: { Authorization: `Bearer ${adminToken}` } })
      expect(ok.status).toBe(200)
      expect(ok.body.calendar.keys).toHaveLength(24)
    })
  })

  it('ändert Texte und Modus, aber nie die Schlüssel', async () => {
    await withApi({}, async (call) => {
      const { id, adminToken, calendar } = await create(call)
      const changeKeys = await call(`/api/calendars/${id}/admin`, json('PATCH', { keys: ['X'] }, adminToken))
      expect(changeKeys.status).toBe(400)
      expect(changeKeys.body).toEqual({ error: 'keys_are_fixed' })

      const patched = await call(
        `/api/calendars/${id}/admin`,
        json('PATCH', { recipientName: 'Mia & Ben', mode: 'digital', rewards: { 3: 'Schau unter dem Sofa!' } }, adminToken),
      )
      expect(patched.status).toBe(200)
      expect(patched.body.calendar).toMatchObject({ recipientName: 'Mia & Ben', mode: 'digital', rewards: { 3: 'Schau unter dem Sofa!' } })
      expect(patched.body.calendar.keys).toEqual(calendar.keys)
    })
  })

  it('lässt den bisherigen Kalender nicht bearbeiten', async () => {
    await withApi({}, async (call) => {
      const { status } = await call('/api/calendars/weihnachtsstrasse/admin', { headers: { Authorization: 'Bearer x' } })
      expect(status).toBe(401)
    })
  })
})

describe('Türen', () => {
  it('mit QR-Codes: derselbe Code von Haus 3 öffnet Haus 3 in jedem Kalender', async () => {
    await withApi({}, async (call) => {
      const a = await create(call)
      const b = await create(call)
      const key = deriveKey(SECRET, 3)
      for (const { id } of [a, b, { id: 'weihnachtsstrasse' }]) {
        expect((await call(`/api/calendars/${id}/houses/3/unlock`, json('POST', { key }))).body).toEqual({ ok: true, day: 3 })
      }
      const wrongDay = await call(`/api/calendars/${a.id}/houses/3/unlock`, json('POST', { key: deriveKey(SECRET, 4) }))
      expect(wrongDay.body).toEqual({ error: 'invalid_key' })
      const otherSecret = await call(`/api/calendars/${a.id}/houses/3/unlock`, json('POST', { key: deriveKey('anderes-geheimnis-123', 3) }))
      expect(otherSecret.status).toBe(403)
    })
  })

  it('nur digital: das Datum genügt, der Rest bleibt verschlossen', async () => {
    await withApi({}, async (call) => {
      const { id } = await create(call, { mode: 'digital' })
      expect((await call(`/api/calendars/${id}/houses/5/unlock`, json('POST', {}))).body).toEqual({ ok: true, day: 5 })
      const reward = await call(`/api/calendars/${id}/houses/5/reward`, json('POST', {}))
      expect(reward.body.message).not.toContain('Box')
      const future = await call(`/api/calendars/${id}/houses/6/unlock`, json('POST', {}))
      expect(future.body).toEqual({ error: 'locked', opensAt: '2026-12-06T00:00:00+01:00' })
    })
  })

  it('bisheriger Kalender: gedruckte Codes und eigene Texte gelten weiter', async () => {
    await withApi({ env: { REWARDS_JSON: JSON.stringify({ 2: 'Lebkuchen!' }) } }, async (call) => {
      const key = deriveKey(SECRET, 2)
      expect((await call('/api/calendars/weihnachtsstrasse/houses/2/unlock', json('POST', { key }))).body).toEqual({ ok: true, day: 2 })
      expect((await call('/api/calendars/weihnachtsstrasse/houses/2/reward', json('POST', { key }))).body.message).toBe('Lebkuchen!')
      // Alte Adressen ohne Kalender-ID ebenso.
      expect((await call('/api/houses/2/unlock', json('POST', { key }))).body).toEqual({ ok: true, day: 2 })
    })
  })

  it('ohne LEGACY_CALENDAR_ID gibt es keinen bisherigen Kalender', async () => {
    await withApi({ env: { LEGACY_CALENDAR_ID: '' } }, async (call) => {
      expect((await call('/api/calendars/weihnachtsstrasse')).status).toBe(404)
      expect((await call('/api/status')).status).toBe(404)
    })
  })
})

describe('Türcodes (10×10 Data Matrix)', () => {
  it('sind dreistellig, verschieden und stabil', () => {
    const codes = doorCodes()
    expect(codes).toHaveLength(24)
    expect(new Set(codes).size).toBe(24)
    for (const code of codes) expect(code).toMatch(/^\d{3}$/)
    // Der gedruckte Satz – fest und unabhängig von QR_SECRET.
    expect(codes[0]).toBe('099')
    expect(codes[23]).toBe('603')
    expect(dayForCode(codes[6])).toBe(7)
    expect(dayForCode('abc')).toBeNull()
  })

  it('verraten beim Scannen ihr Haus – und beachten das Datum', async () => {
    await withApi({}, async (call) => {
      const { id } = await create(call)
      const codes = doorCodes()
      expect((await call(`/api/calendars/${id}/doors`, json('POST', { code: codes[2] }))).body).toEqual({ ok: true, day: 3, code: codes[2] })
      expect((await call(`/api/calendars/${id}/doors`, json('POST', { code: codes[9] }))).body).toEqual({
        error: 'locked',
        day: 10,
        opensAt: '2026-12-10T00:00:00+01:00',
      })
      const unused = Array.from({ length: 1000 }, (_, n) => String(n).padStart(3, '0')).find((c) => !codes.includes(c))
      expect((await call(`/api/calendars/${id}/doors`, json('POST', { code: unused }))).body).toEqual({ error: 'invalid_key' })
    })
  })

  it('öffnen das Haus – alte lange QR-Schlüssel gelten weiter', async () => {
    await withApi({}, async (call) => {
      const { id } = await create(call)
      const code = doorCodes()[3]
      expect((await call(`/api/calendars/${id}/houses/4/unlock`, json('POST', { key: code }))).body).toEqual({ ok: true, day: 4 })
      expect((await call(`/api/calendars/${id}/houses/4/unlock`, json('POST', { key: deriveKey(SECRET, 4) }))).body).toEqual({ ok: true, day: 4 })
      expect((await call(`/api/calendars/${id}/houses/5/unlock`, json('POST', { key: code }))).body).toEqual({ error: 'invalid_key' })
      // Bereits gespeicherte Schlüssel aus dem früher abgeleiteten Satz gelten weiter.
      const earlier = derivedDoorCodes(SECRET)[3]
      expect((await call(`/api/calendars/${id}/houses/4/unlock`, json('POST', { key: earlier }))).body).toEqual({ ok: true, day: 4 })
    })
  })
})

describe('Farbmuster der Plättchen', () => {
  it('sind ausgewogen, weit voneinander entfernt und stabil', () => {
    const patterns = doorPatterns()
    expect(patterns).toHaveLength(24)
    for (const pattern of patterns) {
      expect(pattern).toMatch(/^[RGYW]{12}$/)
      for (const color of 'RGYW') expect(pattern.split(color)).toHaveLength(4)
    }
    for (let a = 0; a < 24; a++) {
      for (let b = a + 1; b < 24; b++) {
        const distance = [...patterns[a]].filter((c, i) => c !== patterns[b][i]).length
        expect(distance).toBeGreaterThanOrEqual(6)
      }
    }
    // Die gedruckten Plättchen – fest und unabhängig von QR_SECRET.
    expect(patterns[0]).toBe('RYRRWYWGGYWG')
  })

  it('verzeiht bis zu zwei falsch gelesene Felder', () => {
    const pattern = doorPatterns()[9]
    const flip = (p: string, i: number) => p.slice(0, i) + (p[i] === 'R' ? 'G' : 'R') + p.slice(i + 1)
    expect(dayForPattern(pattern)).toBe(10)
    expect(dayForPattern(flip(flip(pattern, 0), 7))).toBe(10)
    expect(dayForPattern('RRRRRRRRRRRR')).toBeNull()
    expect(dayForPattern('kaputt')).toBeNull()
  })

  it('öffnet über die Nachschlage-Adresse das richtige Haus', async () => {
    await withApi({}, async (call) => {
      const { id, adminToken } = await create(call)
      const admin = await call(`/api/calendars/${id}/admin`, { headers: { Authorization: `Bearer ${adminToken}` } })
      expect(admin.body.calendar.patterns).toEqual(doorPatterns())
      const pattern = doorPatterns()[1]
      const found = await call(`/api/calendars/${id}/doors`, json('POST', { pattern }))
      expect(found.body).toEqual({ ok: true, day: 2, code: doorCodes()[1] })
      const unlock = await call(`/api/calendars/${id}/houses/2/unlock`, json('POST', { key: found.body.code }))
      expect(unlock.body).toEqual({ ok: true, day: 2 })
      expect((await call(`/api/calendars/${id}/doors`, json('POST', { pattern: doorPatterns()[11] }))).body.error).toBe('locked')
    })
  })
})

describe('Fortschritt', () => {
  it('wird geräteübergreifend zusammengeführt', async () => {
    await withApi({}, async (call) => {
      const { id } = await create(call)
      const phone = { keys: { 1: 'AAAA' }, completed: { 1: '2026-12-01T10:00:00Z' }, games: { 1: { score: 3 } }, hintSeen: true, squirrels: 2, names: { 'market-cat-box': 'Oskar' }, shop: { exchanged: 9, spent: 1, owned: ['heart'], baubles: [2] } }
      const laptop = { keys: { 2: 'BBBB' }, completed: { 2: '2026-12-02T10:00:00Z' }, games: {}, hintSeen: false, squirrels: 1, names: { 'balcony-cat': 'Minka' }, shop: { exchanged: 4, spent: 2, owned: ['round', 'schloss'], baubles: [99] } }
      await call(`/api/calendars/${id}/progress`, json('PUT', { progress: phone }))
      const merged = await call(`/api/calendars/${id}/progress`, json('PUT', { progress: laptop }))
      expect(merged.body.progress).toEqual({
        keys: { 1: 'AAAA', 2: 'BBBB' },
        completed: { 1: '2026-12-01T10:00:00Z', 2: '2026-12-02T10:00:00Z' },
        games: { 1: { score: 3 } },
        hintSeen: true,
        squirrels: 2,
        names: { 'market-cat-box': 'Oskar', 'balcony-cat': 'Minka' },
        shop: { exchanged: 9, spent: 2, owned: ['round', 'heart'], baubles: [2] },
      })
      expect((await call(`/api/calendars/${id}/progress`)).body.progress).toEqual(merged.body.progress)
    })
  })

  it('behält den frühesten Lösungszeitpunkt und ignoriert Unsinn', () => {
    const stored = { ...emptyProgress(), completed: { 4: '2026-12-04T09:00:00Z' } }
    const incoming = { ...emptyProgress(), completed: { 4: '2026-12-05T09:00:00Z' } }
    expect(mergeProgress(stored, incoming).completed[4]).toBe('2026-12-04T09:00:00Z')
  })

  it('Santas fertige Frisur (Haus 20) geht beim Zusammenführen nie verloren', () => {
    const done = 'B1' + 'Y'.repeat(10)
    const stored = { ...emptyProgress(), games: { 20: { v: 1, cut: null, done } } }
    // Ein veraltetes Gerät schickt einen angefangenen Schnitt ohne fertige Frisur.
    const stale = { ...emptyProgress(), games: { 20: { v: 1, cut: 'B1abc', done: null }, 3: { x: 1 } } }
    expect(mergeProgress(stored, stale).games).toEqual({ 20: { v: 1, cut: 'B1abc', done }, 3: { x: 1 } })
    // Eine neue fertige Frisur ersetzt die alte.
    const newer = { ...emptyProgress(), games: { 20: { v: 1, cut: null, done: 'B1neu' } } }
    expect(mergeProgress(stored, newer).games[20]).toEqual({ v: 1, cut: null, done: 'B1neu' })
    // Ohne gespeicherte Frisur bleibt alles, wie es kommt.
    expect(mergeProgress(emptyProgress(), stale).games[20]).toEqual({ v: 1, cut: 'B1abc', done: null })
  })
})

describe('Wunschzettel', () => {
  const STATS = { STATS_TOKEN: 'geheim' }

  it('hängt eingeworfene Zettel erst nach der Freigabe für alle aus', async () => {
    await withApi({ env: STATS }, async (call) => {
      const { id } = await create(call)
      const posted = await call(`/api/calendars/${id}/wishes`, json('POST', { name: '  Mia ', text: 'Einen\u0000 Schlitten\n\n\n\nbitte!' }))
      expect(posted.status).toBe(201)
      expect(posted.body.wish).toMatchObject({ name: 'Mia', text: 'Einen Schlitten\n\nbitte!', status: 'pending' })

      // In der eigenen Straße sofort, öffentlich noch nicht.
      const own = await call(`/api/calendars/${id}/wishes`)
      expect(own.body.wishes).toHaveLength(1)
      expect((await call('/api/wishes')).body.wishes).toEqual([])

      // Freigeben nur mit Token.
      const wishId = posted.body.wish.id
      expect((await call(`/api/dev/wishes/${wishId}`, json('PATCH', { status: 'approved' }))).status).toBe(401)
      const list = await call('/api/dev/wishes', { headers: { Authorization: 'Bearer geheim' } })
      expect(list.body.wishes[0]).toMatchObject({ id: wishId, calendarId: id, status: 'pending' })
      expect((await call(`/api/dev/wishes/${wishId}`, json('PATCH', { status: 'nope' }, 'geheim'))).status).toBe(400)
      expect((await call(`/api/dev/wishes/${wishId}`, json('PATCH', { status: 'approved' }, 'geheim'))).status).toBe(200)

      const published = await call('/api/wishes')
      expect(published.body.wishes).toEqual([{ id: wishId, name: 'M.', text: 'Einen Schlitten\n\nbitte!', createdAt: expect.any(String) }])
      expect(published.body.wishes[0].calendarId).toBeUndefined()
    })
  })

  it('prüft Text und Anzahl – abgelehnte geben den Platz wieder frei', async () => {
    await withApi({ env: STATS }, async (call) => {
      const { id } = await create(call)
      expect((await call(`/api/calendars/${id}/wishes`, json('POST', { text: '   ' }))).status).toBe(400)
      expect((await call(`/api/calendars/${id}/wishes`, json('POST', { text: 'x'.repeat(241) }))).status).toBe(400)
      expect((await call(`/api/calendars/${id}/wishes`, json('POST', { text: 'Hi', name: 'n'.repeat(31) }))).status).toBe(400)
      expect((await call('/api/calendars/gibtsnicht/wishes', json('POST', { text: 'Hi' }))).status).toBe(404)

      const ids: string[] = []
      for (let i = 0; i < 3; i++) {
        const { status, body } = await call(`/api/calendars/${id}/wishes`, json('POST', { text: `Wunsch ${i}` }))
        expect(status).toBe(201)
        ids.push(body.wish.id)
      }
      expect((await call(`/api/calendars/${id}/wishes`, json('POST', { text: 'Noch einer' }))).status).toBe(409)

      await call(`/api/dev/wishes/${ids[0]}`, json('PATCH', { status: 'rejected' }, 'geheim'))
      const own = await call(`/api/calendars/${id}/wishes`)
      expect(own.body.wishes.map((wish: { id: string }) => wish.id)).not.toContain(ids[0])
      expect((await call(`/api/calendars/${id}/wishes`, json('POST', { text: 'Noch einer' }))).status).toBe(201)
    })
  })
})
