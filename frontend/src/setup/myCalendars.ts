/** Auf diesem Gerät angelegte Kalender – damit der Verwaltungs-Link nicht verloren geht. */
export interface OwnCalendar {
  id: string
  adminToken: string
  recipientName: string
  createdAt: string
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
