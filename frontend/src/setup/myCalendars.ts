/** Auf diesem Gerät angelegte Kalender – damit der Verwaltungs-Link nicht verloren geht. */
export interface OwnCalendar {
  id: string
  adminToken: string
  recipientName: string
  createdAt: string
  /** Für sich selbst eingerichtet (sonst ein Geschenk für jemand anderen). */
  forMe?: boolean
}

const KEY = 'weihnachtsstrasse:eigene-kalender'

export function loadOwnCalendars(): OwnCalendar[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter(
          (entry): entry is OwnCalendar =>
            entry && typeof entry.id === 'string' && typeof entry.adminToken === 'string',
        )
      : []
  } catch {
    return []
  }
}

export function rememberOwnCalendar(calendar: OwnCalendar): void {
  try {
    const others = loadOwnCalendars().filter((entry) => entry.id !== calendar.id)
    localStorage.setItem(KEY, JSON.stringify([calendar, ...others].slice(0, 20)))
  } catch {
    // privater Modus – dann bleibt nur der Link
  }
}

/**
 * Hier verschenkte Kalender: Wer sie zum Ansehen öffnet, soll trotzdem auf der Startseite bei
 * der eigenen Straße landen – nicht bei der, die man verschenkt hat.
 */
export function giftedCalendars(): string[] {
  return loadOwnCalendars()
    .filter((entry) => !entry.forMe)
    .map((entry) => entry.id)
}
