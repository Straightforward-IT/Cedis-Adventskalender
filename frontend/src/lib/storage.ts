import { createStore, del, entries, set } from 'idb-keyval'
import { isValidDay } from './calendar.ts'
import { emptyShop, mergeShop, parseShop } from './shop.ts'
import type { Shop } from './shop.ts'
import { BARBER_DAY, keepFinished } from '../minigames/games/barber/model.ts'

/** Alles, was sich die App pro Kalender merkt – lokal als Zwischenspeicher und auf dem Server. */
export interface Progress {
  /** Türschlüssel der bereits aufgeschlossenen Häuser. */
  keys: Record<number, string>
  /** Zeitpunkt, zu dem das Minispiel eines Hauses gelöst wurde. */
  completed: Record<number, string>
  /** Zwischenstände der Minispiele – damit man später weiterspielen kann. */
  games: Record<number, unknown>
  hintSeen: boolean
  /** Eichhörnchen, die nach Haus 6 frei auf der Straße mit Schneebällen getroffen wurden. */
  squirrels: number
  /** Namen, die der Besucher Tieren gegeben hat (Tier → Name; leer = Name wieder entfernt). */
  names: Record<string, string>
  /** Münzen und Einkäufe auf dem Weihnachtsmarkt. */
  shop: Shop
}

/** So lang darf ein Tiername sein. */
export const MAX_ANIMAL_NAME = 24
const ANIMAL_ID = /^[a-z0-9-]{1,48}$/

function readNames(value: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  if (value === null || typeof value !== 'object') return result
  for (const [id, name] of Object.entries(value).slice(0, 64)) {
    if (ANIMAL_ID.test(id) && typeof name === 'string') result[id] = name.trim().slice(0, MAX_ANIMAL_NAME)
  }
  return result
}

/** Schlüssel des bisherigen Einzel-Kalenders (vor den Kalender-IDs). */
export const LEGACY_STORAGE_KEY = 'weihnachtsstrasse:v1'
let storageKey = LEGACY_STORAGE_KEY
let selfieDb = 'weihnachtsstrasse'

/**
 * Ab jetzt gelten Fortschritt und Selfies für diesen Kalender. Der bisherige Kalender
 * übernimmt beim ersten Mal den Stand, der noch ohne Kalender-ID gespeichert wurde.
 */
export function selectCalendarStorage(
  calendarId: string,
  legacy: boolean,
  storage: Storage | null = defaultStorage(),
): void {
  storageKey = `${LEGACY_STORAGE_KEY}:${calendarId}`
  selfieDb = legacy ? 'weihnachtsstrasse' : `weihnachtsstrasse:${calendarId}`
  selfieStore = null
  if (!legacy) return
  try {
    const old = storage?.getItem(LEGACY_STORAGE_KEY)
    if (old && !storage?.getItem(storageKey)) storage?.setItem(storageKey, old)
  } catch {
    // ohne Speicher gibt es nichts zu übernehmen
  }
}

/** Gibt es noch Fortschritt aus der Zeit vor den Kalender-IDs? */
export function hasLegacyProgress(storage: Storage | null = defaultStorage()): boolean {
  try {
    return Boolean(storage?.getItem(LEGACY_STORAGE_KEY))
  } catch {
    return false
  }
}

export function emptyProgress(): Progress {
  return { keys: {}, completed: {}, games: {}, hintSeen: false, squirrels: 0, names: {}, shop: emptyShop() }
}

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

function readDays<T>(value: unknown, accept: (entry: unknown) => entry is T): Record<number, T> {
  const result: Record<number, T> = {}
  if (value === null || typeof value !== 'object') return result
  for (const [key, entry] of Object.entries(value)) {
    const day = Number(key)
    if (isValidDay(day) && accept(entry)) result[day] = entry
  }
  return result
}

const isString = (entry: unknown): entry is string => typeof entry === 'string'
const isPresent = (entry: unknown): entry is unknown => entry !== undefined

/** Prüft einen Stand von außen (Speicher oder Server) und verwirft alles Unbekannte. */
export function parseProgress(parsed: unknown): Progress {
  if (parsed === null || typeof parsed !== 'object') return emptyProgress()
  const data = parsed as Record<string, unknown>
  return {
    keys: readDays(data.keys, isString),
    completed: readDays(data.completed, isString),
    games: readDays(data.games, isPresent),
    hintSeen: data.hintSeen === true,
    squirrels: Number.isInteger(data.squirrels) && (data.squirrels as number) > 0 ? (data.squirrels as number) : 0,
    names: readNames(data.names),
    shop: parseShop(data.shop),
  }
}

export function loadProgress(storage: Storage | null = defaultStorage()): Progress {
  try {
    const raw = storage?.getItem(storageKey)
    return raw ? parseProgress(JSON.parse(raw)) : emptyProgress()
  } catch {
    return emptyProgress()
  }
}

/**
 * Spielstände zusammenführen (`local` gewinnt) – nur Santas fertige Frisur aus dem Barbershop
 * (Haus 20) geht dabei nie verloren: Hat der gewinnende Stand keine, bleibt die andere.
 */
function keepFinishedHaircut(remote: Progress['games'], local: Progress['games']): Progress['games'] {
  const games = { ...remote, ...local }
  if (BARBER_DAY in local && BARBER_DAY in remote) games[BARBER_DAY] = keepFinished(remote[BARBER_DAY], local[BARBER_DAY])
  return games
}

/**
 * Führt zwei Stände zusammen, ohne etwas zu verlieren (wie im Backend): Schlüssel und gelöste
 * Häuser werden vereinigt, der früheste Lösungszeitpunkt gewinnt, Spielstände von `local`.
 */
export function mergeProgress(remote: Progress, local: Progress): Progress {
  const completed: Record<number, string> = { ...local.completed }
  for (const [day, at] of Object.entries(remote.completed)) {
    const other = completed[Number(day)]
    completed[Number(day)] = other === undefined || at < other ? at : other
  }
  return {
    keys: { ...local.keys, ...remote.keys },
    completed,
    games: keepFinishedHaircut(remote.games, local.games),
    hintSeen: remote.hintSeen || local.hintSeen,
    squirrels: Math.max(remote.squirrels, local.squirrels),
    // Was hier gerade benannt wurde, gewinnt.
    names: { ...remote.names, ...local.names },
    shop: mergeShop(remote.shop, local.shop),
  }
}

export function saveProgress(progress: Progress, storage: Storage | null = defaultStorage()): void {
  try {
    storage?.setItem(storageKey, JSON.stringify(progress))
  } catch {
    // Speicher voll oder gesperrt (privater Modus) – dann gilt der Fortschritt nur für diese Sitzung.
  }
}

// Selfies sind zu groß für localStorage und liegen deshalb als Data-URL in IndexedDB.
let selfieStore: ReturnType<typeof createStore> | null = null

function selfies() {
  selfieStore ??= createStore(selfieDb, 'selfies')
  return selfieStore
}

export async function loadSelfies(): Promise<Record<number, string>> {
  try {
    return readDays(Object.fromEntries(await entries(selfies())), isString)
  } catch {
    return {}
  }
}

export async function storeSelfie(day: number, dataUrl: string): Promise<void> {
  try {
    await set(day, dataUrl, selfies())
  } catch {
    // Ohne IndexedDB bleibt das Selfie bis zum Neuladen sichtbar.
  }
}

export async function removeSelfie(day: number): Promise<void> {
  try {
    await del(day, selfies())
  } catch {
    // siehe oben
  }
}
