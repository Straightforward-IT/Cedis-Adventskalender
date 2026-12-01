import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { isValidDay } from './calendar.ts'
import { doorCodes, doorPatterns, toBase32 } from './keys.ts'
import { HAMBURG, isValidLocation, roundCoordinate } from './snow.ts'
import type { SnowLocation } from './snow.ts'

export type CalendarMode = 'physical' | 'digital'

/** Ein Adventskalender für eine beschenkte Person. */
export interface CalendarRecord {
  id: string
  /** SHA-256 des Verwaltungs-Schlüssels. Leer = niemand kann den Kalender bearbeiten. */
  adminTokenHash: string
  recipientName: string
  greeting: string
  mode: CalendarMode
  year: number
  snow: SnowLocation
  rewards: Record<number, string>
  createdAt: Date
}

/** Was die Verwaltung ändern darf. */
export type CalendarPatch = Partial<Pick<CalendarRecord, 'recipientName' | 'greeting' | 'mode' | 'snow' | 'rewards'>>

export interface ProgressData {
  keys: Record<number, string>
  completed: Record<number, string>
  games: Record<number, unknown>
  hintSeen: boolean
  squirrels: number
  /** Namen, die der Besucher Tieren gegeben hat (Tier → Name; leer = Name wieder entfernt). */
  names: Record<string, string>
}

export const CALENDAR_ID_LENGTH = 12
const ADMIN_TOKEN_BYTES = 24
const MAX_NAME = 60
const MAX_GREETING = 280
const MAX_REWARD = 280

export function randomId(length = CALENDAR_ID_LENGTH): string {
  return toBase32(randomBytes(Math.ceil((length * 5) / 8) + 1), length).toLowerCase()
}

/**
 * Die 24 Türcodes – für alle Kalender dieselben: Der Code von Haus 5 öffnet Haus 5 in jeder
 * Weihnachtsstraße. Sie stammen aus QR_SECRET und ändern sich nie, solange es gleich bleibt.
 */
export function universalKeys(secret: string): string[] {
  return doorCodes(secret)
}

export function newAdminToken(): { token: string; hash: string } {
  const token = randomBytes(ADMIN_TOKEN_BYTES).toString('base64url')
  return { token, hash: hashToken(token) }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function verifyAdminToken(record: CalendarRecord, token: string | undefined): boolean {
  if (!record.adminTokenHash || !token) return false
  const expected = Buffer.from(record.adminTokenHash, 'hex')
  const given = Buffer.from(hashToken(token), 'hex')
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export function isValidCalendarId(id: string): boolean {
  return /^[0-9a-z-]{3,40}$/.test(id)
}

// --- Eingaben prüfen ------------------------------------------------------------------

export class InputError extends Error {
  readonly field: string
  constructor(field: string, message: string) {
    super(message)
    this.field = field
  }
}

function text(value: unknown, field: string, max: number, required: boolean): string {
  if (value === undefined || value === null) {
    if (required) throw new InputError(field, `${field} fehlt`)
    return ''
  }
  if (typeof value !== 'string') throw new InputError(field, `${field} muss Text sein`)
  const trimmed = value.trim()
  if (required && !trimmed) throw new InputError(field, `${field} fehlt`)
  if (trimmed.length > max) throw new InputError(field, `${field} ist zu lang (max. ${max} Zeichen)`)
  return trimmed
}

function mode(value: unknown): CalendarMode {
  if (value === 'physical' || value === 'digital') return value
  throw new InputError('mode', 'mode muss "physical" oder "digital" sein')
}

function snowLocation(value: unknown): SnowLocation {
  if (value === undefined || value === null) return HAMBURG
  const record = value as Record<string, unknown>
  if (typeof value !== 'object' || !isValidLocation(record.lat, record.lon)) {
    throw new InputError('snow', 'Ort ist ungültig')
  }
  return {
    label: text(record.label, 'snow.label', MAX_NAME, true),
    lat: roundCoordinate(record.lat as number),
    lon: roundCoordinate(record.lon as number),
  }
}

function rewards(value: unknown): Record<number, string> {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) throw new InputError('rewards', 'rewards muss ein Objekt sein')
  const result: Record<number, string> = {}
  for (const [key, entry] of Object.entries(value)) {
    const day = Number(key)
    if (!isValidDay(day)) throw new InputError('rewards', `Ungültiger Tag ${key}`)
    const message = text(entry, `rewards.${key}`, MAX_REWARD, false)
    if (message) result[day] = message
  }
  return result
}

export interface CreateInput {
  recipientName: string
  greeting: string
  mode: CalendarMode
  snow: SnowLocation
}

export function parseCreateInput(body: unknown): CreateInput {
  const data = (body !== null && typeof body === 'object' ? body : {}) as Record<string, unknown>
  return {
    recipientName: text(data.recipientName, 'recipientName', MAX_NAME, true),
    greeting: text(data.greeting, 'greeting', MAX_GREETING, false),
    mode: mode(data.mode),
    snow: snowLocation(data.snow),
  }
}

export function parsePatch(body: unknown): CalendarPatch {
  const data = (body !== null && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const patch: CalendarPatch = {}
  if ('recipientName' in data) patch.recipientName = text(data.recipientName, 'recipientName', MAX_NAME, true)
  if ('greeting' in data) patch.greeting = text(data.greeting, 'greeting', MAX_GREETING, false)
  if ('mode' in data) patch.mode = mode(data.mode)
  if ('snow' in data) patch.snow = snowLocation(data.snow)
  if ('rewards' in data) patch.rewards = rewards(data.rewards)
  return patch
}

// --- Fortschritt ----------------------------------------------------------------------

export function emptyProgress(): ProgressData {
  return { keys: {}, completed: {}, games: {}, hintSeen: false, squirrels: 0, names: {} }
}

/** Höchstens so viele Tiernamen, so lang ein Name und so geformt die Kennung eines Tiers. */
const MAX_NAMES = 64
export const MAX_ANIMAL_NAME = 24
const ANIMAL_ID = /^[a-z0-9-]{1,48}$/

function animalNames(value: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  if (value === null || typeof value !== 'object') return result
  for (const [id, name] of Object.entries(value).slice(0, MAX_NAMES)) {
    if (ANIMAL_ID.test(id) && typeof name === 'string') result[id] = name.trim().slice(0, MAX_ANIMAL_NAME)
  }
  return result
}

function days<T>(value: unknown, accept: (entry: unknown) => entry is T): Record<number, T> {
  const result: Record<number, T> = {}
  if (value === null || typeof value !== 'object') return result
  for (const [key, entry] of Object.entries(value)) {
    const day = Number(key)
    if (isValidDay(day) && accept(entry)) result[day] = entry
  }
  return result
}

const isShortString = (entry: unknown): entry is string => typeof entry === 'string' && entry.length <= 64
const isPresent = (entry: unknown): entry is unknown => entry !== undefined && entry !== null

export function parseProgress(value: unknown): ProgressData {
  if (value === null || typeof value !== 'object') return emptyProgress()
  const data = value as Record<string, unknown>
  const squirrels = Number(data.squirrels)
  return {
    keys: days(data.keys, isShortString),
    completed: days(data.completed, isShortString),
    games: days(data.games, isPresent),
    hintSeen: data.hintSeen === true,
    squirrels: Number.isInteger(squirrels) && squirrels > 0 ? Math.min(squirrels, 1_000_000) : 0,
    names: animalNames(data.names),
  }
}

/**
 * Führt zwei Stände zusammen, ohne etwas zu verlieren: Schlüssel und gelöste Häuser werden
 * vereinigt (frühester Lösungszeitpunkt gewinnt), Spielstände der neueren Seite gewinnen.
 */
export function mergeProgress(stored: ProgressData, incoming: ProgressData): ProgressData {
  const completed: Record<number, string> = { ...incoming.completed }
  for (const [day, at] of Object.entries(stored.completed)) {
    const other = completed[Number(day)]
    completed[Number(day)] = other === undefined || at < other ? at : other
  }
  return {
    keys: { ...incoming.keys, ...stored.keys },
    completed,
    games: { ...stored.games, ...incoming.games },
    hintSeen: stored.hintSeen || incoming.hintSeen,
    squirrels: Math.max(stored.squirrels, incoming.squirrels),
    // Der neueste Name gewinnt (auch ein geleerter – so lässt sich ein Name wieder entfernen).
    names: { ...stored.names, ...incoming.names },
  }
}

// --- Ausgabe --------------------------------------------------------------------------

/** Was die beschenkte Person sehen darf – ohne Schlüssel und ohne eigene Belohnungstexte. */
export function publicView(record: CalendarRecord) {
  return {
    id: record.id,
    recipientName: record.recipientName,
    greeting: record.greeting,
    mode: record.mode,
    year: record.year,
    snow: record.snow,
  }
}

/** Für die Verwaltung: inklusive der (für alle gleichen) Codes und Farbmuster für den Druckbogen. */
export function adminView(record: CalendarRecord, keys: readonly string[], patterns: readonly string[]) {
  return { ...publicView(record), keys, patterns, rewards: record.rewards, createdAt: record.createdAt.toISOString() }
}

export function universalPatterns(secret: string): string[] {
  return doorPatterns(secret)
}
