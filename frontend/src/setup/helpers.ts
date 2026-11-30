import type { SnowLocation } from '../api/types.ts'

export const HAMBURG: SnowLocation = { label: 'Hamburg', lat: 53.55, lon: 9.99 }

/** Fehlermeldungen des Backends in Worte fassen. */
export function explainError(error: unknown): string {
  const body = (error as { body?: Record<string, unknown> } | null)?.body
  const status = (error as { status?: number } | null)?.status
  if (body?.error === 'invalid_input' && typeof body.message === 'string') return body.message
  if (body?.error === 'verification_failed') return 'Die Sicherheitsprüfung hat nicht geklappt. Versuch es bitte noch einmal.'
  if (body?.error === 'rate_limited' || status === 429) return 'Zu viele Versuche – warte bitte ein paar Minuten.'
  if (body?.error === 'unauthorized') return 'Dieser Verwaltungs-Link ist ungültig.'
  if (body?.error === 'calendar_not_found') return 'Diesen Kalender gibt es nicht.'
  return 'Der Server ist gerade nicht erreichbar. Versuch es gleich noch einmal.'
}

/** Die Nachricht, die beim Teilen mit dem Link in den Chat wandert. */
export function shareMessage(recipientName: string): string {
  const name = recipientName.trim()
  return `${name ? `Für dich, ${name}: ` : ''}deine eigene Weihnachtsstraße 🎄 Jeden Tag im Advent wartet ein Haus mit einer kleinen Überraschung auf dich.`
}
