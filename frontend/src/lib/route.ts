import { giftedCalendars } from '../setup/myCalendars.ts'
import { hasLegacyProgress } from './storage.ts'
import { parseToken } from './token.ts'
import type { DoorToken } from './token.ts'

/** ID des bisherigen Einzel-Kalenders. */
export const LEGACY_CALENDAR_ID = import.meta.env.VITE_LEGACY_CALENDAR_ID ?? 'weihnachtsstrasse'

export type Route =
  /** Startseite: Kalender anlegen. */
  | { page: 'create' }
  | { page: 'calendar'; id: string }
  | { page: 'admin'; id: string }
  | { page: 'print'; id: string }

const ID = '([0-9a-z-]{3,40})'

export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/'
  const match = new RegExp(`^/c/${ID}(?:/(verwalten|druckbogen))?$`, 'i').exec(path)
  if (match) {
    const id = match[1].toLowerCase()
    if (match[2] === 'verwalten') return { page: 'admin', id }
    if (match[2] === 'druckbogen') return { page: 'print', id }
    return { page: 'calendar', id }
  }
  return { page: 'create' }
}

// --- Gerätegedächtnis -------------------------------------------------------------------

const LAST_CALENDAR_KEY = 'weihnachtsstrasse:letzter-kalender'
const PENDING_TOKEN_KEY = 'weihnachtsstrasse:gescannt'
/** So lange wartet ein gescannter Code darauf, dass der eigene Kalender geöffnet wird. */
const PENDING_TTL_MS = 6 * 3_600_000

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Der Kalender, der auf diesem Gerät zuletzt geöffnet wurde – dorthin führen gescannte QR-Codes. */
export function lastCalendar(store = storage()): string | null {
  try {
    return store?.getItem(LAST_CALENDAR_KEY) || null
  } catch {
    return null
  }
}

export function rememberCalendar(id: string, store = storage()): void {
  try {
    store?.setItem(LAST_CALENDAR_KEY, id)
  } catch {
    // privater Modus
  }
}

/** Ein Code wurde gescannt, bevor auf diesem Gerät ein Kalender geöffnet war: für später merken. */
export function keepPendingToken(token: DoorToken, now = Date.now(), store = storage()): void {
  try {
    store?.setItem(PENDING_TOKEN_KEY, JSON.stringify({ ...token, at: now }))
  } catch {
    // dann eben noch einmal scannen
  }
}

/** Holt (und vergisst) einen gemerkten Code, solange er frisch ist. */
export function takePendingToken(now = Date.now(), store = storage()): DoorToken | null {
  try {
    const raw = store?.getItem(PENDING_TOKEN_KEY)
    if (!raw) return null
    store?.removeItem(PENDING_TOKEN_KEY)
    const data = JSON.parse(raw) as { day?: unknown; key?: unknown; at?: unknown }
    if (typeof data.at !== 'number' || now - data.at > PENDING_TTL_MS) return null
    return parseToken(`${String(data.day)}.${String(data.key)}`)
  } catch {
    return null
  }
}

interface DeviceMemory {
  /** Zuletzt auf diesem Gerät geöffneter Kalender. */
  last?: string | null
  /** Fortschritt aus der Zeit vor den Kalender-IDs (dann gehört das Gerät zum bisherigen Kalender). */
  legacyProgress?: boolean
  /** Hier verschenkte Kalender – die sind nicht die eigene Straße. */
  gifts?: readonly string[]
}

/** Die eigene Straße dieses Geräts: die zuletzt geöffnete (außer verschenkten) oder die bisherige. */
export function ownStreet({
  last = lastCalendar(),
  legacyProgress = hasLegacyProgress(),
  gifts = giftedCalendars(),
}: DeviceMemory = {}): string | null {
  if (last && !gifts.includes(last)) return last
  return legacyProgress && LEGACY_CALENDAR_ID ? LEGACY_CALENDAR_ID : null
}

/**
 * Wohin eine Adresse auf der Startseite führt: Wer hier schon eine eigene Straße hat, landet
 * dort – auch mit gescannten Codes (`/?k=…`, für alle Kalender gleich). Nur wer noch keine hat
 * (oder `/?neu` aufruft), sieht die Startseite zum Einrichten.
 * Liefert die neue Adresse oder null (dann bleibt es bei der Startseite).
 */
export function homeRedirect(url: URL, memory: DeviceMemory = {}): string | null {
  if (url.pathname !== '/' || url.searchParams.has('neu')) return null
  const target = ownStreet(memory)
  return target ? `/c/${target}${url.search}${url.hash}` : null
}

/**
 * Feste öffentliche Adresse – sie steht in den gedruckten QR-Codes und muss deshalb gleich
 * bleiben, auch wenn die Seite gerade über eine Vorschau-Adresse geöffnet ist.
 */
export const publicOrigin = () =>
  (import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/+$/, '')

export const calendarUrl = (id: string) => `${publicOrigin()}/c/${id}`
export const adminUrl = (id: string, token: string) => `${publicOrigin()}/c/${id}/verwalten#${token}`

export const printUrl = (id: string, token: string) => `/c/${id}/druckbogen#${token}`

/** Der Verwaltungs-Schlüssel steht im Fragment (#…) – so landet er nie in Server-Logs. */
export function adminTokenFromHash(hash = window.location.hash): string {
  return hash.replace(/^#/, '').trim()
}
