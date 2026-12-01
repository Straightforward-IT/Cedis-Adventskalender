import { createHmac, timingSafeEqual } from 'node:crypto'
import { TOTAL_DAYS, isValidDay } from './calendar.ts'

/** Crockford-Base32: ohne I, L, O und U – gut abtippbar, falls die Kamera streikt. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const KEY_LENGTH = 10

export function toBase32(bytes: Uint8Array, length: number): string {
  let out = ''
  let buffer = 0
  let bits = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5 && out.length < length) {
      out += ALPHABET[(buffer >>> (bits - 5)) & 31]
      bits -= 5
    }
    buffer &= (1 << bits) - 1
    if (out.length >= length) break
  }
  return out
}

/** Der Schlüssel eines Hauses wird aus dem Geheimnis abgeleitet – es ist keine Datenbank nötig. */
export function deriveKey(secret: string, day: number): string {
  const digest = createHmac('sha256', secret).update(`weihnachtsstrasse:haus:${day}`).digest()
  return toBase32(digest, KEY_LENGTH)
}

/** Verzeiht Tippfehler-Klassiker: Kleinbuchstaben, Trennzeichen, O statt 0, I/L statt 1. */
export function normalizeKey(input: string): string {
  return input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
}

export const CODE_LENGTH = 3

/**
 * Die 24 Türcodes (Index 0 = Haus 1): je drei Ziffern, für alle Kalender gleich und fest – genau
 * der gedruckte Satz (Haus 1 = 099). Bewusst NICHT aus QR_SECRET abgeleitet, damit jede
 * Weihnachtsstraße mit denselben Plättchen funktioniert, egal welches Geheimnis der Server hat.
 */
export const DOOR_CODES: readonly string[] = Object.freeze([
  '099', '719', '134', '769', '850', '517', '124', '212', '825', '493', '154', '424',
  '870', '881', '841', '353', '919', '093', '711', '174', '849', '060', '415', '603',
])

export function doorCodes(): readonly string[] {
  return DOOR_CODES
}

/**
 * Früherer, aus QR_SECRET abgeleiteter Codesatz. Gilt beim Aufschließen weiter, damit bereits
 * gespeicherte Schlüssel nicht ungültig werden – neu ausgegeben wird er nicht mehr.
 */
export function derivedDoorCodes(secret: string): string[] {
  const codes: string[] = []
  for (let day = 1; codes.length < TOTAL_DAYS; day++) {
    for (let attempt = 0; ; attempt++) {
      const digest = createHmac('sha256', secret).update(`weihnachtsstrasse:code:${day}:${attempt}`).digest()
      const code = String(digest.readUInt32BE(0) % 1000).padStart(CODE_LENGTH, '0')
      if (!codes.includes(code)) {
        codes.push(code)
        break
      }
    }
  }
  return codes
}

/** Zu welchem Haus gehört ein Türcode? null, wenn zu keinem. */
export function dayForCode(candidate: unknown): number | null {
  if (typeof candidate !== 'string') return null
  const code = normalizeKey(candidate)
  if (!/^\d{3}$/.test(code)) return null
  const index = DOOR_CODES.indexOf(code)
  return index < 0 ? null : index + 1
}

// --- Weihnachtsstraßen-Muster (farbige Plättchen) --------------------------------------

export const PATTERN_LENGTH = 12
/** So viele Felder unterscheiden sich mindestens zwischen zwei Mustern. */
export const PATTERN_MIN_DISTANCE = 6
/** So viele falsch gelesene Felder werden noch verziehen (eindeutig, solange < Abstand / 2). */
export const PATTERN_TOLERANCE = 2

export function hamming(a: string, b: string): number {
  let distance = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) distance++
  return distance
}

/**
 * Die 24 Farbmuster der Plättchen (Index 0 = Haus 1): je 12 Felder (R = Rot, G = Grün, Y = Gold,
 * W = Creme) mit genau dreimal jeder Farbe, untereinander in mindestens 6 Feldern verschieden.
 * Fest – genau die gedruckten Plättchen, für alle Kalender gleich und unabhängig von QR_SECRET.
 */
export const DOOR_PATTERNS: readonly string[] = Object.freeze([
  'RYRRWYWGGYWG', 'YRWYWWGGGRRY', 'YGGRGYYRWWRW', 'WRGGWRYWRYGY',
  'RGYWRWRGGYWY', 'YGYWWGYRGWRR', 'YWGGYYWRRWRG', 'RYYRGGWGYWRW',
  'GWRYRGYWGRWY', 'RGWWYRYRYGGW', 'GRRYGYWRWYGW', 'WGRYRGRWGYYW',
  'YWRYGYRGGWRW', 'RRYRWGGWYWYG', 'RGGYYWGRWYRW', 'YWRRGRGYYWWG',
  'WYRWRYGGYRWG', 'RGRGWYRWYGYW', 'RYWGYGYWWGRR', 'GRYWGYWYGRWR',
  'WGYYWGGWYRRR', 'WYYYWGRGRRWG', 'WGYGYWRGRWYR', 'WGYGWRYRRGYW',
])

export function doorPatterns(): readonly string[] {
  return DOOR_PATTERNS
}

/**
 * Zu welchem Haus gehört ein gelesenes Muster? Das nächstgelegene, solange höchstens zwei
 * Felder abweichen – sonst null.
 */
export function dayForPattern(candidate: unknown): number | null {
  if (typeof candidate !== 'string' || !/^[RGYW]{12}$/.test(candidate)) return null
  let best = -1
  let bestDistance = Infinity
  DOOR_PATTERNS.forEach((pattern, index) => {
    const distance = hamming(pattern, candidate)
    if (distance < bestDistance) {
      best = index
      bestDistance = distance
    }
  })
  return bestDistance <= PATTERN_TOLERANCE ? best + 1 : null
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * Öffnet ein Haus mit seinem dreistelligen Türcode – oder mit dem langen Schlüssel der
 * früher gedruckten QR-Codes bzw. dem früheren abgeleiteten Code, die weiter gelten.
 */
export function verifyKey(secret: string, day: number, candidate: unknown): boolean {
  if (typeof candidate !== 'string' || candidate.length > 64 || !isValidDay(day)) return false
  const given = normalizeKey(candidate)
  return (
    safeEqual(given, DOOR_CODES[day - 1]) ||
    safeEqual(given, derivedDoorCodes(secret)[day - 1]) ||
    safeEqual(given, deriveKey(secret, day))
  )
}

/** Inhalt des QR-Codes (als `?k=`-Parameter): `<Tag>.<Schlüssel>`. */
export function formatToken(day: number, key: string): string {
  return `${day}.${key}`
}

export function parseToken(token: string): { day: number; key: string } | null {
  const match = /^(\d{1,2})\.([0-9A-Za-z-]{4,32})$/.exec(token.trim())
  if (!match) return null
  const day = Number(match[1])
  return isValidDay(day) ? { day, key: normalizeKey(match[2]) } : null
}
