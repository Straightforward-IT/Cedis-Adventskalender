/** Antworten des Backends (siehe backend/src/app.ts). */

export interface CalendarStatus {
  serverTime: string
  /** Heutiges Datum in Berlin (JJJJ-MM-TT). */
  today: string
  calendarYear: number
  unlockedDays: number
  nextUnlockAt: string | null
  debug: boolean
}

export interface SnowReport {
  location: string
  date: string
  probability: number
  snowfallCm: number | null
  temperatureMin: number | null
  temperatureMax: number | null
  method: 'ensemble' | 'forecast'
  updatedAt: string
  stale?: boolean
}

export interface Reward {
  day: number
  title: string
  message: string
}

export type UnlockResult =
  | { ok: true }
  | { ok: false; reason: 'invalid_key' | 'rate_limited' | 'offline' }
  | { ok: false; reason: 'locked'; opensAt: string | null }

export type CalendarMode = 'physical' | 'digital'

export interface SnowLocation {
  label: string
  lat: number
  lon: number
}

/** Was die beschenkte Person über ihren Kalender erfährt. */
export interface CalendarInfo {
  id: string
  recipientName: string
  greeting: string
  mode: CalendarMode
  year: number
  snow: SnowLocation
}

/** Für die Verwaltung: zusätzlich die festen Schlüssel und eigene Belohnungstexte. */
export interface CalendarAdmin extends CalendarInfo {
  /** Die 24 Ziffern-Codes (Index 0 = Haus 1) – für alle Kalender gleich. */
  keys: string[]
  /** Die 24 Farbmuster der Plättchen – für alle Kalender gleich. */
  patterns: string[]
  rewards: Record<number, string>
  createdAt: string
}

/** Antwort auf einen gescannten Türcode: zu welchem Haus er gehört. */
export type DoorLookup =
  | { ok: true; day: number; code: string }
  | { ok: false; reason: 'invalid_key' | 'rate_limited' | 'offline' }
  | { ok: false; reason: 'locked'; day: number; opensAt: string | null }

/** Ein Wunschzettel am Wunschbrett (aus irgendeiner Straße, freigegeben). */
export interface Wish {
  id: string
  name: string
  text: string
  createdAt: string
}

/** Ein eigener Wunschzettel – „pending“: Der Weihnachtsmann hat ihn noch nicht gelesen. */
export interface OwnWish extends Wish {
  status: 'pending' | 'approved'
}
