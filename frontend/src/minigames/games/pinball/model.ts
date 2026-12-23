import type { PhysicsEvent } from './physics.ts'
import { LANES, TARGETS } from './table.ts'

/**
 * Spielregeln des Frostflippers. Hinter dem Tisch steht ein dunkler Christbaum mit fünf Kerzen – jede
 * gehört zu einer Aufgabe auf dem Tisch. Brennen alle fünf, leuchtet der Stern, das Haus ist gelöst, und
 * zur Feier gibt es Multiball. Kerzen gehen nie wieder aus: Eine Runde hat drei Kugeln und zählt nur für
 * die Punkte, danach geht es mit denselben Kerzen weiter. Verlieren kann man also nicht.
 */

export type Task = 'lanes' | 'presents' | 'sled' | 'snowmen' | 'igloo'

export interface TaskInfo {
  id: Task
  icon: string
  name: string
  hint: string
  goal: number
  color: string
}

export const TASKS: readonly TaskInfo[] = [
  { id: 'lanes', icon: '🎅', name: 'Ho Ho Ho', hint: 'Roll oben durch alle drei HO-Gassen', goal: LANES.length, color: '#ff6156' },
  { id: 'presents', icon: '🎁', name: 'Geschenke', hint: 'Wirf rechts alle vier Geschenke um', goal: TARGETS.length, color: '#ffcb52' },
  { id: 'sled', icon: '🛷', name: 'Rodelbahn', hint: 'Schieß die Kugel links die Rodelbahn hinauf', goal: 2, color: '#63b8ff' },
  { id: 'snowmen', icon: '⛄', name: 'Schneemänner', hint: 'Remple die drei Schneemänner an', goal: 20, color: '#c58bff' },
  { id: 'igloo', icon: '🏠', name: 'Iglu', hint: 'Triff in der Mitte ins Iglu', goal: 2, color: '#5fdc8f' },
]

export const BALLS_PER_ROUND = 3
/** So lange nach dem Abschuss kommt eine verlorene Kugel kostenlos zurück (Sekunden). */
export const BALL_SAVE = 14
/** So viele Kugeln kommen zur Feier zusätzlich ins Spiel. */
export const PARTY_BALLS = 2

export const POINTS = {
  bumper: 100, sling: 10, target: 500, lane: 500, laneAgain: 100, spinner: 50, orbit: 750, inlane: 100, outlane: 250,
  ramp: 1500, igloo: 1000, skill: 2500, task: 10_000, party: 50_000,
} as const

export interface Game {
  /** Fortschritt je Aufgabe (bleibt für immer, auch über Runden hinweg). */
  tasks: Record<Task, number>
  /** Welche HO-Gassen und welche Geschenke schon dran waren. */
  lanes: boolean[]
  presents: boolean[]
  done: boolean
  score: number
  best: number
  /** Kugeln dieser Runde, die noch übrig sind – samt der, die gerade spielt. */
  balls: number
  /** Runde vorbei: Auf den nächsten Abschuss warten. */
  over: boolean
  /** Diese Gasse blinkt beim Abschuss: Volltreffer gibt Extrapunkte. */
  skillLane: number | null
  /** Bis zu diesem Zeitpunkt rettet der Kugelretter. */
  saveUntil: number
}

/** Was nach einem Ereignis zu zeigen und zu tun ist. */
export type Outcome =
  | { type: 'points'; amount: number }
  | { type: 'progress'; task: Task }
  | { type: 'task'; task: Task }
  | { type: 'resetPresents' }
  | { type: 'party' }
  | { type: 'skill' }
  | { type: 'saved' }
  | { type: 'ballLost'; left: number }
  | { type: 'roundOver'; score: number; record: boolean }

const falses = (n: number) => Array.from({ length: n }, () => false)

export function newGame(): Game {
  return {
    tasks: { lanes: 0, presents: 0, sled: 0, snowmen: 0, igloo: 0 },
    lanes: falses(LANES.length),
    presents: falses(TARGETS.length),
    done: false,
    score: 0,
    best: 0,
    balls: BALLS_PER_ROUND,
    over: false,
    skillLane: null,
    saveUntil: 0,
  }
}

export const goalOf = (task: Task): number => TASKS.find((t) => t.id === task)!.goal
export const isLit = (game: Game, task: Task): boolean => game.tasks[task] >= goalOf(task)
export const litCount = (game: Game): number => TASKS.filter((t) => isLit(game, t.id)).length
/** Noch gar nichts erreicht? Dann gibt es den kurzen Vorspann. */
export const isFresh = (game: Game): boolean => !game.done && TASKS.every((t) => game.tasks[t.id] === 0) && game.best === 0 && game.score === 0

/** Neue Runde: Punkte auf null, drei frische Kugeln – die Kerzen bleiben an. */
export function newRound(game: Game): void {
  game.score = 0
  game.balls = BALLS_PER_ROUND
  game.over = false
  game.skillLane = null
}

/** Die Flipperfinger verschieben die beleuchteten Gassen – wie am echten Gerät. */
export function shiftLanes(game: Game, direction: 1 | -1): void {
  if (isLit(game, 'lanes')) return
  const n = game.lanes.length
  game.lanes = game.lanes.map((_, i) => game.lanes[(i - direction + n) % n])
}

function advanceTask(game: Game, task: Task, to: number, out: Outcome[]): void {
  if (isLit(game, task)) return
  game.tasks[task] = Math.min(goalOf(task), to)
  if (!isLit(game, task)) {
    out.push({ type: 'progress', task })
    return
  }
  score(game, POINTS.task, out)
  out.push({ type: 'task', task })
  if (!game.done && litCount(game) === TASKS.length) {
    game.done = true
    score(game, POINTS.party, out)
    out.push({ type: 'party' })
  }
}

function score(game: Game, amount: number, out: Outcome[]): void {
  game.score += amount
  out.push({ type: 'points', amount })
}

/**
 * Wendet ein Ereignis der Physik auf den Spielstand an. `time`: Uhr der Physik, `inPlay`: Kugeln,
 * die nach dem Ereignis noch auf dem Tisch sind.
 */
export function apply(game: Game, event: PhysicsEvent, time: number, inPlay: number): Outcome[] {
  const out: Outcome[] = []
  switch (event.type) {
    case 'launched':
      game.saveUntil = Math.max(game.saveUntil, time + BALL_SAVE)
      break
    case 'bumper':
      score(game, POINTS.bumper, out)
      advanceTask(game, 'snowmen', game.tasks.snowmen + 1, out)
      game.skillLane = null
      break
    case 'sling':
      score(game, POINTS.sling, out)
      game.skillLane = null
      break
    case 'spinner':
      score(game, POINTS.spinner, out)
      break
    case 'orbit':
      score(game, POINTS.orbit, out)
      break
    case 'inlane':
      score(game, POINTS.inlane, out)
      break
    case 'outlane':
      score(game, POINTS.outlane, out)
      break
    case 'lane': {
      if (game.skillLane === event.index) {
        score(game, POINTS.skill, out)
        out.push({ type: 'skill' })
      }
      game.skillLane = null
      const fresh = !game.lanes[event.index]
      score(game, fresh ? POINTS.lane : POINTS.laneAgain, out)
      if (isLit(game, 'lanes')) break
      game.lanes[event.index] = true
      if (fresh) advanceTask(game, 'lanes', game.lanes.filter(Boolean).length, out)
      break
    }
    case 'target':
      score(game, POINTS.target, out)
      game.presents[event.index] = true
      advanceTask(game, 'presents', game.presents.filter(Boolean).length, out)
      if (game.presents.every(Boolean)) {
        game.presents.fill(false)
        out.push({ type: 'resetPresents' })
      }
      break
    case 'ramp':
      score(game, POINTS.ramp, out)
      advanceTask(game, 'sled', game.tasks.sled + 1, out)
      break
    case 'igloo':
      score(game, POINTS.igloo, out)
      advanceTask(game, 'igloo', game.tasks.igloo + 1, out)
      break
    case 'drain':
      game.skillLane = null
      if (time < game.saveUntil) {
        out.push({ type: 'saved' })
      } else if (inPlay === 0) {
        game.balls--
        if (game.balls > 0) out.push({ type: 'ballLost', left: game.balls })
        else {
          const record = game.score > game.best
          game.best = Math.max(game.best, game.score)
          game.over = true
          out.push({ type: 'roundOver', score: game.score, record })
        }
      }
      break
    default:
      break
  }
  return out
}

/** Die Feier: Solange die Zusatzkugeln frisch sind, geht keine verloren. */
export function startParty(game: Game, time: number): void {
  game.saveUntil = Math.max(game.saveUntil, time + BALL_SAVE + 6)
}

// ------------------------------------------------------------ Zwischenstand

export interface Saved {
  v: 1
  tasks: Record<Task, number>
  lanes: boolean[]
  presents: boolean[]
  score: number
  best: number
  balls: number
  sound: boolean
}

export function serialize(game: Game, sound: boolean): Saved {
  return {
    v: 1,
    tasks: { ...game.tasks },
    lanes: [...game.lanes],
    presents: [...game.presents],
    // Eine beendete Runde beginnt beim nächsten Besuch von vorn.
    score: game.over ? 0 : game.score,
    best: Math.max(game.best, game.score),
    balls: game.over ? BALLS_PER_ROUND : game.balls,
    sound,
  }
}

const whole = (value: unknown, max: number): number =>
  typeof value === 'number' && Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0

/** Liest einen gespeicherten Stand; alles Unbrauchbare zählt als „noch nichts“. */
export function restore(saved: unknown): { game: Game; sound: boolean } {
  const game = newGame()
  if (!saved || typeof saved !== 'object') return { game, sound: true }
  const data = saved as Partial<Record<keyof Saved, unknown>>
  const tasks = (data.tasks && typeof data.tasks === 'object' ? data.tasks : {}) as Partial<Record<Task, unknown>>
  for (const { id, goal } of TASKS) game.tasks[id] = whole(tasks[id], goal)
  const flags = (value: unknown, n: number) => Array.from({ length: n }, (_, i) => Array.isArray(value) && value[i] === true)
  game.lanes = flags(data.lanes, LANES.length)
  game.presents = flags(data.presents, TARGETS.length)
  // Gassen und Geschenke sind maßgeblich, solange ihre Kerze noch nicht brennt.
  if (!isLit(game, 'lanes')) game.tasks.lanes = Math.min(LANES.length - 1, game.lanes.filter(Boolean).length)
  if (!isLit(game, 'presents')) game.tasks.presents = Math.min(TARGETS.length - 1, game.presents.filter(Boolean).length)
  if (game.presents.every(Boolean)) game.presents.fill(false)
  if (!isLit(game, 'lanes') && game.lanes.every(Boolean)) {
    game.lanes.fill(false)
    game.tasks.lanes = 0
  }
  game.done = litCount(game) === TASKS.length
  game.score = whole(data.score, 1e9)
  game.best = whole(data.best, 1e9)
  game.balls = Math.max(1, whole(data.balls, BALLS_PER_ROUND) || BALLS_PER_ROUND)
  return { game, sound: data.sound !== false }
}

/** Wiederholung eines gelösten Hauses: Kerzen aus, aber Rekord und Tonwahl bleiben. */
export function replay(saved: unknown): { game: Game; sound: boolean } {
  const { game, sound } = restore(saved)
  return { game: { ...newGame(), best: game.best }, sound }
}

/** Der Rekord aus einem gespeicherten Stand – für den Automaten auf der Straße. */
export const bestScore = (saved: unknown): number => restore(saved).game.best

export const formatScore = (score: number): string => String(Math.round(score)).replace(/\B(?=(\d{3})+$)/g, '.')
