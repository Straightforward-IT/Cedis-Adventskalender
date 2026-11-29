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
 * Die 24 Türcodes: je drei Ziffern, für alle Kalender gleich, aus dem Geheimnis abgeleitet und
 * untereinander verschieden. Sie stehen als winziger 10×10-Data-Matrix-Code auf den Boxen.
 * Index 0 = Haus 1.
 */
export function doorCodes(secret: string): string[] {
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
export function dayForCode(secret: string, candidate: unknown): number | null {
  if (typeof candidate !== 'string') return null
  const code = normalizeKey(candidate)
  if (!/^\d{3}$/.test(code)) return null
  const index = doorCodes(secret).indexOf(code)
  return index < 0 ? null : index + 1
}

// --- Weihnachtsstraßen-Muster (farbige Plättchen) --------------------------------------

const PATTERN_COLORS = ['R', 'G', 'Y', 'W'] as const
export const PATTERN_LENGTH = 12
/** So viele Felder unterscheiden sich mindestens zwischen zwei Mustern. */
export const PATTERN_MIN_DISTANCE = 6
/** So viele falsch gelesene Felder werden noch verziehen (eindeutig, solange < Abstand / 2). */
export const PATTERN_TOLERANCE = 2

function hamming(a: string, b: string): number {
  let distance = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) distance++
  return distance
}

const patternCache = new Map<string, string[]>()

/**
 * Die 24 Farbmuster der Plättchen (Index 0 = Haus 1): je 12 Felder mit genau dreimal Rot, Grün,
 * Gold und Creme, untereinander in mindestens 6 Feldern verschieden. Aus dem Geheimnis abgeleitet –
 * für alle Kalender gleich und unveränderlich, solange QR_SECRET gleich bleibt.
 */
export function doorPatterns(secret: string): string[] {
  const cached = patternCache.get(secret)
  if (cached) return cached
  const patterns: string[] = []
  for (let attempt = 0; patterns.length < TOTAL_DAYS; attempt++) {
    const bytes = createHmac('sha256', secret).update(`weihnachtsstrasse:muster:${attempt}`).digest()
    const cells: string[] = PATTERN_COLORS.flatMap((color) => [color, color, color])
    // Fisher-Yates mit den Bytes des HMAC als Zufall.
    for (let i = cells.length - 1; i > 0; i--) {
      const j = bytes[i] % (i + 1)
      ;[cells[i], cells[j]] = [cells[j], cells[i]]
    }
    const pattern = cells.join('')
    if (patterns.every((other) => hamming(other, pattern) >= PATTERN_MIN_DISTANCE)) patterns.push(pattern)
  }
  patternCache.set(secret, patterns)
  return patterns
}

/**
 * Zu welchem Haus gehört ein gelesenes Muster? Das nächstgelegene, solange höchstens zwei
 * Felder abweichen – sonst null.
 */
export function dayForPattern(secret: string, candidate: unknown): number | null {
  if (typeof candidate !== 'string' || !/^[RGYW]{12}$/.test(candidate)) return null
  const patterns = doorPatterns(secret)
  let best = -1
  let bestDistance = Infinity
  patterns.forEach((pattern, index) => {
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
 * früher gedruckten QR-Codes, die weiter gelten.
 */
export function verifyKey(secret: string, day: number, candidate: unknown): boolean {
  if (typeof candidate !== 'string' || candidate.length > 64 || !isValidDay(day)) return false
  const given = normalizeKey(candidate)
  return safeEqual(given, doorCodes(secret)[day - 1]) || safeEqual(given, deriveKey(secret, day))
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
