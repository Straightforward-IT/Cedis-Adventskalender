import { InputError, randomId } from './calendars.ts'

/**
 * Wunschzettel an den Weihnachtsmann: Nach dem Postschalter (Haus 18) wirft man am Briefkasten
 * einen eigenen Zettel ein. Er hängt danach am Wunschbrett auf dem Weihnachtsmarkt – in der
 * eigenen Straße sofort, in allen anderen erst, wenn er auf der Statistikseite freigegeben ist.
 */
export type WishStatus = 'pending' | 'approved' | 'rejected'

export interface WishRecord {
  id: string
  calendarId: string
  /** Wer ihn geschrieben hat (darf leer sein). */
  name: string
  text: string
  status: WishStatus
  createdAt: Date
}

export const MAX_WISH_TEXT = 240
export const MAX_WISH_NAME = 30
/** So viele Zettel (abgelehnte nicht mitgezählt) darf eine Straße einwerfen. */
export const MAX_WISHES_PER_CALENDAR = 3
/** So viele freigegebene Zettel bekommt das Wunschbrett höchstens. */
export const PUBLIC_WISH_LIMIT = 60

const STATUSES: readonly WishStatus[] = ['pending', 'approved', 'rejected']

export function isWishStatus(value: unknown): value is WishStatus {
  return typeof value === 'string' && (STATUSES as readonly string[]).includes(value)
}

/** Steuerzeichen raus, höchstens eine Leerzeile am Stück, außen keine Leerzeichen. */
function clean(value: string, singleLine: boolean): string {
  let text = value.normalize('NFC').replace(/\r\n?/g, '\n')
  // eslint-disable-next-line no-control-regex
  text = text.replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤﻿]/g, '')
  text = singleLine ? text.replace(/\s+/g, ' ') : text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n')
  return text.trim()
}

export function parseWish(body: unknown): { name: string; text: string } {
  const input = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const text = typeof input.text === 'string' ? clean(input.text, false) : ''
  const name = typeof input.name === 'string' ? clean(input.name, true) : ''
  if (!text) throw new InputError('text', 'Der Wunschzettel ist leer.')
  if ([...text].length > MAX_WISH_TEXT) throw new InputError('text', `Höchstens ${MAX_WISH_TEXT} Zeichen.`)
  if ([...name].length > MAX_WISH_NAME) throw new InputError('name', `Höchstens ${MAX_WISH_NAME} Zeichen.`)
  return { name, text }
}

export function newWish(calendarId: string, input: { name: string; text: string }, now: Date): WishRecord {
  return { id: randomId(16), calendarId, ...input, status: 'pending', createdAt: now }
}

/** Andere Straßen erfahren vom Namen nur den Anfangsbuchstaben: „Mia“ → „M.“. */
export function initialOf(name: string): string {
  const first = [...name.trim()][0]
  return first ? `${first.toLocaleUpperCase('de-DE')}.` : ''
}

/** Für alle sichtbar: ohne Straße, ohne Status, vom Namen nur der Anfangsbuchstabe. */
export function publicWish(wish: WishRecord) {
  return { id: wish.id, name: initialOf(wish.name), text: wish.text, createdAt: wish.createdAt.toISOString() }
}

/** Für die eigene Straße: mit vollem Namen und Status („wartet noch auf den Weihnachtsmann“). */
export function ownWish(wish: WishRecord) {
  return { id: wish.id, name: wish.name, text: wish.text, createdAt: wish.createdAt.toISOString(), status: wish.status }
}

/** Für die Freigabe auf der Statistikseite. */
export function moderationWish(wish: WishRecord) {
  return { ...ownWish(wish), calendarId: wish.calendarId }
}
