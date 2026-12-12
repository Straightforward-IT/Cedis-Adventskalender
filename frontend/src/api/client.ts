import type {
  CalendarAdmin,
  CalendarInfo,
  CalendarMode,
  CalendarStatus,
  DoorLookup,
  OwnWish,
  Reward,
  SnowLocation,
  SnowReport,
  UnlockResult,
  Wish,
} from './types.ts'
import { isDevPreview, PREVIEW_CODE, PREVIEW_KEY } from '../lib/devPreview.ts'
import type { Progress } from '../lib/storage.ts'

/** Leer = gleiche Herkunft (in der Entwicklung leitet Vite /api an das Backend weiter). */
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

/** Ein schlafender Heroku-Dyno braucht ein paar Sekunden zum Aufwachen. */
const TIMEOUT_MS = 20_000

export class ApiError extends Error {
  readonly status: number
  readonly body: Record<string, unknown>

  constructor(status: number, body: Record<string, unknown>) {
    super(`API-Fehler ${status}`)
    this.status = status
    this.body = body
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(BASE_URL + path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  const body: unknown = await response.json().catch(() => null)
  const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  if (!response.ok) throw new ApiError(response.status, record)
  return record as T
}

const json = (method: string, body: unknown, adminToken?: string): RequestInit => ({
  method,
  headers: {
    'Content-Type': 'application/json',
    ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
  },
  body: JSON.stringify(body),
})

/** Der Kalender, um den es auf dieser Seite geht. */
let calendarId = ''

export function setCalendarId(id: string): void {
  calendarId = id
}

const calendarPath = (id = calendarId) => `/api/calendars/${encodeURIComponent(id)}`

export function fetchCalendar(): Promise<{ calendar: CalendarInfo; status: CalendarStatus }> {
  return request(calendarPath())
}

/** Gesamtzahlen aller Straßen – für die Anzeigetafel am Weihnachtsbaum. */
export function fetchSummary(): Promise<{ streets: number; doorsOpened: number; squirrels: number }> {
  return request('/api/stats/summary')
}

export function fetchSnow(location: SnowLocation | null): Promise<SnowReport> {
  if (!location) return request('/api/snow')
  const query = new URLSearchParams({
    lat: location.lat.toFixed(2),
    lon: location.lon.toFixed(2),
    label: location.label,
  })
  return request(`/api/snow?${query}`)
}

export function fetchReward(day: number, key: string): Promise<Reward> {
  if (isDevPreview()) {
    return Promise.resolve({ day, title: `Türchen ${day}`, message: `Geschafft! Jetzt darfst du Box ${day} öffnen.` })
  }
  return request(`${calendarPath()}/houses/${day}/reward`, json('POST', { key }))
}

/** Prüft einen Türschlüssel. Fehler werden zu Gründen, die die Oberfläche erklären kann. */
export async function unlockHouse(day: number, key: string): Promise<UnlockResult> {
  if (isDevPreview()) return key === PREVIEW_KEY || key === PREVIEW_CODE ? { ok: true } : { ok: false, reason: 'invalid_key' }
  try {
    await request(`${calendarPath()}/houses/${day}/unlock`, json('POST', { key }))
    return { ok: true }
  } catch (error) {
    if (!(error instanceof ApiError)) return { ok: false, reason: 'offline' }
    const code = error.body.error
    if (code === 'locked') {
      const opensAt = typeof error.body.opensAt === 'string' ? error.body.opensAt : null
      return { ok: false, reason: 'locked', opensAt }
    }
    if (code === 'invalid_key') return { ok: false, reason: 'invalid_key' }
    if (error.status === 429) return { ok: false, reason: 'rate_limited' }
    return { ok: false, reason: 'offline' }
  }
}

/**
 * Ein gescanntes Farbmuster oder ein abgetippter dreistelliger Code verrät selbst, zu welchem Haus
 * er gehört – der Server schlägt nach und nennt den Ziffern-Code, der dann als Schlüssel dient.
 * In der Dev-Vorschau gehört PREVIEW_CODE (und jedes Muster) zu dem Haus, vor dem man gerade steht.
 */
export async function findDoor(door: { code: string } | { pattern: string }, previewDay: number): Promise<DoorLookup> {
  if (isDevPreview()) {
    return 'pattern' in door || door.code === PREVIEW_CODE
      ? { ok: true, day: previewDay, code: PREVIEW_CODE }
      : { ok: false, reason: 'invalid_key' }
  }
  try {
    const body = await request<{ day: number; code: string }>(`${calendarPath()}/doors`, json('POST', door))
    return { ok: true, day: body.day, code: body.code }
  } catch (error) {
    if (!(error instanceof ApiError)) return { ok: false, reason: 'offline' }
    if (error.body.error === 'locked' && typeof error.body.day === 'number') {
      const opensAt = typeof error.body.opensAt === 'string' ? error.body.opensAt : null
      return { ok: false, reason: 'locked', day: error.body.day, opensAt }
    }
    if (error.body.error === 'invalid_key') return { ok: false, reason: 'invalid_key' }
    if (error.status === 429) return { ok: false, reason: 'rate_limited' }
    return { ok: false, reason: 'offline' }
  }
}

/** Schickt den eigenen Stand und bekommt den mit allen Geräten zusammengeführten zurück. */
export async function syncProgress(progress: Progress): Promise<unknown> {
  const body = await request<{ progress?: unknown }>(`${calendarPath()}/progress`, json('PUT', { progress }))
  return body.progress
}

// --- Wunschzettel ----------------------------------------------------------------------

/** In der Dev-Vorschau: ein paar Zettel aus „anderen Straßen“ und die eigenen nur im Speicher. */
const previewWishes: Wish[] = [
  { id: 'p1', name: 'Mila', text: 'Einen Schlitten, der ganz schnell den Berg runterfährt!', createdAt: '2026-12-01T10:00:00Z' },
  { id: 'p2', name: 'Opa Heinz', text: 'Dass die ganze Familie an Heiligabend zusammen ist.', createdAt: '2026-12-02T10:00:00Z' },
  { id: 'p3', name: '', text: 'Ein Hundebaby 🐶 (Mama sagt nein, aber vielleicht du?)', createdAt: '2026-12-03T10:00:00Z' },
  { id: 'p4', name: 'Jonas', text: 'Lego-Feuerwehr\nund Schnee!!!', createdAt: '2026-12-04T10:00:00Z' },
  { id: 'p5', name: 'Lea', text: 'Viel Zeit zum Lesen und warme Socken.', createdAt: '2026-12-05T10:00:00Z' },
]
const previewOwn: OwnWish[] = []

/** Die freigegebenen Wunschzettel aller Straßen. */
export async function fetchWishes(): Promise<Wish[]> {
  if (isDevPreview()) return previewWishes
  return (await request<{ wishes: Wish[] }>('/api/wishes')).wishes
}

/** Die eigenen Zettel (eingeworfen, noch nicht abgelehnt) und wie viele es höchstens sein dürfen. */
export async function fetchOwnWishes(): Promise<{ wishes: OwnWish[]; limit: number }> {
  if (isDevPreview()) return { wishes: [...previewOwn], limit: 3 }
  return request(`${calendarPath()}/wishes`)
}

export type PostWishResult = { ok: true; wish: OwnWish } | { ok: false; reason: 'too_many' | 'invalid' | 'rate_limited' | 'offline' }

export async function postWish(input: { name: string; text: string }): Promise<PostWishResult> {
  if (isDevPreview()) {
    if (previewOwn.length >= 3) return { ok: false, reason: 'too_many' }
    const wish: OwnWish = { id: `own${Date.now()}`, ...input, status: 'pending', createdAt: new Date().toISOString() }
    previewOwn.unshift(wish)
    return { ok: true, wish }
  }
  try {
    const body = await request<{ wish: OwnWish }>(`${calendarPath()}/wishes`, json('POST', input))
    return { ok: true, wish: body.wish }
  } catch (error) {
    if (!(error instanceof ApiError)) return { ok: false, reason: 'offline' }
    if (error.status === 409) return { ok: false, reason: 'too_many' }
    if (error.status === 400) return { ok: false, reason: 'invalid' }
    if (error.status === 429) return { ok: false, reason: 'rate_limited' }
    return { ok: false, reason: 'offline' }
  }
}

// --- Anlegen und Verwalten -------------------------------------------------------------

export interface NewCalendar {
  recipientName: string
  greeting: string
  mode: CalendarMode
  snow: SnowLocation
  turnstileToken?: string
}

export function createCalendar(input: NewCalendar): Promise<{ id: string; adminToken: string; calendar: CalendarAdmin }> {
  return request('/api/calendars', json('POST', input))
}

export function fetchAdmin(id: string, adminToken: string): Promise<{ calendar: CalendarAdmin }> {
  return request(`${calendarPath(id)}/admin`, { headers: { Authorization: `Bearer ${adminToken}` } })
}

export type CalendarChanges = Partial<Pick<CalendarAdmin, 'recipientName' | 'greeting' | 'mode' | 'snow' | 'rewards'>>

export function updateCalendar(id: string, adminToken: string, changes: CalendarChanges): Promise<{ calendar: CalendarAdmin }> {
  return request(`${calendarPath(id)}/admin`, json('PATCH', changes, adminToken))
}

/** Ortssuche für das Schnee-o-Meter (Open-Meteo, ohne Schlüssel, direkt aus dem Browser). */
export async function searchPlaces(name: string): Promise<(SnowLocation & { detail: string })[]> {
  const query = new URLSearchParams({ name, count: '6', language: 'de', format: 'json' })
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`, {
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) return []
  const body = (await response.json()) as {
    results?: { name: string; latitude: number; longitude: number; admin1?: string; country_code?: string }[]
  }
  return (body.results ?? []).map((place) => ({
    label: place.name,
    lat: place.latitude,
    lon: place.longitude,
    detail: [place.admin1, place.country_code].filter(Boolean).join(', '),
  }))
}
