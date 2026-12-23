import { describe, expect, it } from 'vitest'
import {
  apply, BALL_SAVE, BALLS_PER_ROUND, bestScore, formatScore, isFresh, isLit, litCount, newGame, newRound, POINTS, replay, restore,
  serialize, shiftLanes, TASKS,
} from './model.ts'
import type { Game, Outcome } from './model.ts'
import type { PhysicsEvent } from './physics.ts'
import { LANES, TARGETS } from './table.ts'

type Kind = PhysicsEvent['type']
/** Ein Ereignis ohne die Angaben, die nur die Grafik braucht. */
const event = (type: Kind, index = 0) => ({ type, index }) as unknown as PhysicsEvent
const hit = (game: Game, type: Kind, index = 0, time = 100, inPlay = 1): Outcome[] => apply(game, event(type, index), time, inPlay)
const types = (outcomes: Outcome[]) => outcomes.map((o) => o.type)

function finishAll(game: Game): Outcome[] {
  const all: Outcome[] = []
  LANES.forEach((_, i) => all.push(...hit(game, 'lane', i)))
  TARGETS.forEach((_, i) => all.push(...hit(game, 'target', i)))
  for (let i = 0; i < 2; i++) all.push(...hit(game, 'ramp'), ...hit(game, 'igloo'))
  for (let i = 0; i < 20; i++) all.push(...hit(game, 'bumper'))
  return all
}

describe('Frostflipper: Regeln', () => {
  it('zündet jede Kerze genau einmal und feiert, sobald alle fünf brennen', () => {
    const game = newGame()
    const outcomes = finishAll(game)
    expect(types(outcomes).filter((t) => t === 'task')).toHaveLength(TASKS.length)
    expect(types(outcomes).filter((t) => t === 'party')).toHaveLength(1)
    expect(outcomes.at(-1)?.type).toBe('party')
    expect(game.done).toBe(true)
    // Weiterspielen bringt nur noch Punkte.
    expect(types(finishAll(game))).not.toContain('party')
  })

  it('zählt dieselbe Gasse nicht doppelt', () => {
    const game = newGame()
    for (let i = 0; i < 5; i++) hit(game, 'lane', 1)
    expect(game.tasks.lanes).toBe(1)
    expect(isLit(game, 'lanes')).toBe(false)
  })

  it('verschiebt die Gassen mit den Flipperfingern im Kreis', () => {
    const game = newGame()
    hit(game, 'lane', 0)
    shiftLanes(game, 1)
    expect(game.lanes).toEqual([false, true, false])
    shiftLanes(game, -1)
    shiftLanes(game, -1)
    expect(game.lanes).toEqual([false, false, true])
  })

  it('stellt die Geschenke wieder auf, wenn alle liegen', () => {
    const game = newGame()
    const outcomes = TARGETS.flatMap((_, i) => hit(game, 'target', i))
    expect(types(outcomes)).toContain('resetPresents')
    expect(game.presents.some(Boolean)).toBe(false)
    expect(isLit(game, 'presents')).toBe(true)
  })

  it('belohnt den Volltreffer nur in der blinkenden Gasse und nur beim ersten Mal', () => {
    const game = newGame()
    game.skillLane = 2
    expect(types(hit(game, 'lane', 2))).toContain('skill')
    expect(game.score).toBe(POINTS.skill + POINTS.lane)
    expect(types(hit(game, 'lane', 2))).not.toContain('skill')
    game.skillLane = 2
    expect(types(hit(game, 'lane', 0))).not.toContain('skill')
    expect(game.skillLane).toBeNull()
  })

  it('rettet frisch abgeschossene Kugeln und zählt erst danach', () => {
    const game = newGame()
    hit(game, 'launched', 0, 10)
    expect(types(hit(game, 'drain', 0, 10 + BALL_SAVE - 0.1, 0))).toEqual(['saved'])
    expect(game.balls).toBe(BALLS_PER_ROUND)
    expect(hit(game, 'drain', 0, 10 + BALL_SAVE + 0.1, 0)).toEqual([{ type: 'ballLost', left: BALLS_PER_ROUND - 1 }])
  })

  it('nimmt beim Multiball erst mit der letzten Kugel einen Ball weg', () => {
    const game = newGame()
    expect(hit(game, 'drain', 0, 100, 1)).toEqual([])
    expect(game.balls).toBe(BALLS_PER_ROUND)
    expect(types(hit(game, 'drain', 0, 100, 0))).toEqual(['ballLost'])
  })

  it('beendet die Runde nach drei Kugeln, die Kerzen bleiben an', () => {
    const game = newGame()
    hit(game, 'ramp')
    hit(game, 'ramp')
    const score = game.score
    for (let i = 1; i < BALLS_PER_ROUND; i++) hit(game, 'drain', 0, 100, 0)
    expect(hit(game, 'drain', 0, 100, 0)).toEqual([{ type: 'roundOver', score, record: true }])
    expect(game.over).toBe(true)
    newRound(game)
    expect(game).toMatchObject({ score: 0, best: score, balls: BALLS_PER_ROUND, over: false })
    expect(isLit(game, 'sled')).toBe(true)
  })

  it('schreibt Punkte mit deutschen Tausenderpunkten', () => {
    expect([0, 999, 1000, 1234567].map(formatScore)).toEqual(['0', '999', '1.000', '1.234.567'])
  })
})

describe('Frostflipper: Zwischenstand', () => {
  it('übersteht Speichern und Laden', () => {
    const game = newGame()
    hit(game, 'lane', 1)
    hit(game, 'target', 3)
    hit(game, 'bumper')
    hit(game, 'drain', 0, 100, 0)
    const back = restore(JSON.parse(JSON.stringify(serialize(game, false))))
    expect(back.sound).toBe(false)
    expect(back.game).toMatchObject({ tasks: game.tasks, lanes: game.lanes, presents: game.presents, score: game.score, balls: 2 })
    expect(bestScore(serialize(game, true))).toBe(game.score)
  })

  it('verkraftet kaputte Stände', () => {
    for (const bad of [undefined, null, 7, 'x', [], {}, { tasks: 3, lanes: 'x', presents: [1], score: NaN, best: -4, balls: 99 }]) {
      const { game, sound } = restore(bad)
      expect(isFresh(game)).toBe(true)
      expect(game.balls).toBe(BALLS_PER_ROUND)
      expect(sound).toBe(true)
    }
    expect(restore({ tasks: { sled: 900, igloo: 1.5 } }).game.tasks).toMatchObject({ sled: 2, igloo: 0 })
  })

  it('lässt nach dem Laden keine Kerze unerreichbar zurück', () => {
    // Alle Gassen an, die Kerze aber nicht: Dann wäre keine Gasse mehr „neu“.
    const { game } = restore({ lanes: [true, true, true], presents: [true, true, true, true] })
    LANES.forEach((_, i) => hit(game, 'lane', i))
    TARGETS.forEach((_, i) => hit(game, 'target', i))
    expect(isLit(game, 'presents')).toBe(true)
    expect(isLit(game, 'lanes')).toBe(true)
  })

  it('beginnt ein gelöstes Haus neu, behält aber den Rekord', () => {
    const game = newGame()
    finishAll(game)
    const again = replay(serialize(game, false))
    expect(litCount(again.game)).toBe(0)
    expect(again.game).toMatchObject({ done: false, score: 0, best: game.score })
    expect(again.sound).toBe(false)
  })
})
