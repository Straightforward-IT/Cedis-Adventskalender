import { TOTAL_DAYS } from './calendar.ts'
import type { SnowLocation } from './snow.ts'
import type { StatsSource } from './store.ts'

/** Ein Kalender in der Liste der Statistikseite. */
export interface CalendarStats {
  id: string
  recipientName: string
  greeting: string
  mode: string
  year: number
  location: SnowLocation
  createdAt: string
  /** Wie viele Tage eigene Belohnungstexte haben. */
  customRewards: number
  /** Aufgeschlossene oder gelöste Häuser, aufsteigend. */
  opened: number[]
  completed: number[]
  squirrels: number
  hintSeen: boolean
  animalNames: Record<string, string>
  lastActivity: string | null
}

export interface Stats {
  generatedAt: string
  calendars: { total: number; physical: number; digital: number; today: number; last7Days: number }
  /** Neu angelegte Kalender pro Tag (Berlin), die letzten 14 Tage, älteste zuerst. */
  createdPerDay: { date: string; count: number }[]
  /** Kalender mit mindestens einem geöffneten Haus. */
  activeCalendars: number
  housesOpened: number
  housesCompleted: number
  squirrels: number
  perHouse: { day: number; opened: number; completed: number }[]
  /** Alle Kalender, neueste zuerst. */
  list: CalendarStats[]
}

const DAY_MS = 86_400_000
/** Kalendertag in Berlin – „heute angelegt“ soll zur Uhr im Zimmer passen, nicht zu UTC. */
const berlinDay = (date: Date) => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
const daysOf = (record: Record<number, unknown>) =>
  Object.keys(record)
    .map(Number)
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= TOTAL_DAYS)

export function buildStats(source: StatsSource, now: Date): Stats {
  const today = berlinDay(now)
  const perDay = new Map<string, number>()
  for (let i = 13; i >= 0; i--) perDay.set(berlinDay(new Date(now.getTime() - i * DAY_MS)), 0)
  const progressById = new Map(source.progress.map((p) => [p.id, p]))

  let physical = 0
  let createdToday = 0
  let last7 = 0
  for (const { mode, createdAt } of source.calendars) {
    const created = new Date(createdAt)
    if (mode === 'physical') physical++
    const day = berlinDay(created)
    if (day === today) createdToday++
    if (now.getTime() - created.getTime() < 7 * DAY_MS) last7++
    if (perDay.has(day)) perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }

  const perHouse = Array.from({ length: TOTAL_DAYS }, (_, i) => ({ day: i + 1, opened: 0, completed: 0 }))
  let activeCalendars = 0
  let squirrels = 0
  const openedById = new Map<string, number[]>()
  for (const progress of source.progress) {
    // Ein Haus zählt als geöffnet, sobald es aufgeschlossen oder gelöst wurde.
    const completed = daysOf(progress.completed)
    const opened = [...new Set([...daysOf(progress.keys), ...completed])].sort((a, b) => a - b)
    openedById.set(progress.id, opened)
    if (opened.length > 0) activeCalendars++
    squirrels += progress.squirrels
    for (const day of opened) perHouse[day - 1].opened++
    for (const day of completed) perHouse[day - 1].completed++
  }

  const list = source.calendars
    .map((calendar): CalendarStats => {
      const progress = progressById.get(calendar.id)
      return {
        id: calendar.id,
        recipientName: calendar.recipientName,
        greeting: calendar.greeting,
        mode: calendar.mode,
        year: calendar.year,
        location: calendar.snow,
        createdAt: new Date(calendar.createdAt).toISOString(),
        customRewards: Object.values(calendar.rewards ?? {}).filter((text) => text?.trim()).length,
        opened: openedById.get(calendar.id) ?? [],
        completed: progress ? daysOf(progress.completed).sort((a, b) => a - b) : [],
        squirrels: progress?.squirrels ?? 0,
        hintSeen: progress?.hintSeen ?? false,
        animalNames: Object.fromEntries(Object.entries(progress?.names ?? {}).filter(([, name]) => name)),
        lastActivity: progress?.updatedAt ? new Date(progress.updatedAt).toISOString() : null,
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return {
    generatedAt: now.toISOString(),
    calendars: {
      total: source.calendars.length,
      physical,
      digital: source.calendars.length - physical,
      today: createdToday,
      last7Days: last7,
    },
    createdPerDay: [...perDay].map(([date, count]) => ({ date, count })),
    activeCalendars,
    housesOpened: perHouse.reduce((sum, h) => sum + h.opened, 0),
    housesCompleted: perHouse.reduce((sum, h) => sum + h.completed, 0),
    squirrels,
    perHouse,
    list,
  }
}

/** Was die Anzeigetafel am Weihnachtsbaum zeigt – nur Summen, nichts über einzelne Kalender. */
export interface PublicSummary {
  /** Gefütterte Eichhörnchen in allen Kalendern zusammen. */
  squirrels: number
  /** Geöffnete Türchen (aufgeschlossene oder gelöste Häuser) in allen Kalendern. */
  doorsOpened: number
  /** Angelegte Straßen (Kalender). */
  streets: number
}

export function publicSummary(stats: Stats): PublicSummary {
  return { squirrels: stats.squirrels, doorsOpened: stats.housesOpened, streets: stats.calendars.total }
}
