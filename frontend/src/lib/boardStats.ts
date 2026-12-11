import { TOTAL_DAYS } from './calendar.ts'
import type { Progress } from './storage.ts'

/** Die Gesamtzahlen aller Straßen auf der Anzeigetafel am Baum. */
export interface BoardTotals {
  streets: number
  doorsOpened: number
  squirrels: number
}

/** Was von der eigenen Straße in die Gesamtzahlen eingeht – gezählt wie auf dem Server. */
export interface OwnCounts {
  doorsOpened: number
  squirrels: number
}

export function ownCounts(progress: Progress): OwnCounts {
  let doorsOpened = 0
  for (let day = 1; day <= TOTAL_DAYS; day++) {
    if (progress.keys[day] || progress.completed[day]) doorsOpened++
  }
  return { doorsOpened, squirrels: progress.squirrels }
}

/**
 * Hält die Tafel live: Die Zahlen vom Server kommen nur alle paar Sekunden, eigene Treffer und
 * Türchen zählen sofort mit (als Zuwachs seit dem letzten Abruf). Die Anzeige läuft nie rückwärts –
 * sonst spränge sie zurück, wenn der Server einen eigenen Treffer noch nicht kennt.
 */
export class LiveBoard {
  private server: BoardTotals | null = null
  private baseline: OwnCounts = { doorsOpened: 0, squirrels: 0 }
  private shown: BoardTotals | null = null

  /** Neue Zahlen vom Server; `own` ist der eigene Stand in diesem Moment. */
  fromServer(totals: BoardTotals, own: OwnCounts): BoardTotals {
    this.server = totals
    this.baseline = own
    return this.compute(own)
  }

  /** Der eigene Stand hat sich geändert. Null, solange noch keine Serverzahlen da sind. */
  fromOwn(own: OwnCounts): BoardTotals | null {
    return this.server ? this.compute(own) : null
  }

  private compute(own: OwnCounts): BoardTotals {
    const server = this.server as BoardTotals
    const next = {
      streets: server.streets,
      doorsOpened: server.doorsOpened + Math.max(0, own.doorsOpened - this.baseline.doorsOpened),
      squirrels: server.squirrels + Math.max(0, own.squirrels - this.baseline.squirrels),
    }
    const shown = this.shown
    this.shown = shown
      ? {
          streets: Math.max(shown.streets, next.streets),
          doorsOpened: Math.max(shown.doorsOpened, next.doorsOpened),
          squirrels: Math.max(shown.squirrels, next.squirrels),
        }
      : next
    return this.shown
  }
}
