import { describe, expect, it } from 'vitest'
import { minigameFor } from '../../registry.ts'
import { litCount, newGame, restore, serialize } from './model.ts'
import { PinballWorld } from './physics.ts'
import type { PhysicsEvent } from './physics.ts'
import { Session } from './session.ts'
import { FLIPPER } from './table.ts'

const FRAME = 1 / 120

function run(world: PinballWorld, seconds: number, each?: () => void): PhysicsEvent[] {
  const events: PhysicsEvent[] = []
  for (let t = 0; t < seconds; t += FRAME) {
    events.push(...world.advance(FRAME))
    each?.()
  }
  return events
}

/** Zufall mit festem Startwert, damit jeder Lauf gleich ist. */
function dice(seed: number): () => number {
  let state = seed * 7919 + 1
  return () => (state = (state * 48271) % 2147483647) / 2147483647
}

/** Ein mittelguter Spieler: schlägt zu, wenn die Kugel über einem zufällig gewählten Punkt des Fingers ist. */
function player(session: Session, seed: number): () => void {
  const random = dice(seed)
  const hold = [0, 0]
  const aim = [0.5, 0.5]
  let power = 0.5
  return () => {
    const { world } = session
    if (session.game.over) session.nextRound()
    if (session.canLaunch && session.pull === null) {
      session.startPull()
      power = 0.35 + random() * 0.6
    }
    if (session.pull !== null && session.pull >= power) session.releasePull()
    for (const side of [0, 1] as const) {
      const m = side ? -1 : 1
      hold[side] -= FRAME
      if (hold[side] <= 0) session.flip(side, false)
      for (const ball of world.balls) {
        if (ball.state !== 'table' || hold[side] > -0.12) continue
        const dx = (ball.x - FLIPPER.x * m) * m
        const dy = ball.y - FLIPPER.y
        const { angle } = world.flippers[side]
        const along = dx * Math.cos(angle) + dy * Math.sin(angle)
        const above = -dx * Math.sin(angle) + dy * Math.cos(angle)
        if (along > aim[side] * 7.5 && along < 8.6 && above > 0 && above < 3.2 + Math.max(0, -ball.vy * 0.02)) {
          session.flip(side, true)
          hold[side] = 0.14
          aim[side] = 0.25 + random() * 0.65
        }
      }
    }
  }
}

describe('Frostflipper: Physik', () => {
  it('ist als Spiel für Tag 21 eingetragen', () => {
    expect(minigameFor(21)).toMatchObject({ title: 'Frostflipper', layout: 'outdoor' })
  })

  it('lässt die Kugel rollend mit 5/7 der Hangabtriebskraft beschleunigen', () => {
    const world = new PinballWorld()
    const ball = world.spawn(0, 35)
    run(world, 0.25)
    const expected = -(5 / 7) * 981 * Math.sin((6.5 * Math.PI) / 180) * 0.25
    expect(ball.vy / expected).toBeGreaterThan(0.9)
    expect(ball.vy / expected).toBeLessThan(1.1)
    expect(Math.abs(ball.vx)).toBeLessThan(1)
  })

  it('rechnet unabhängig von der Bildrate dasselbe', () => {
    const at = (fps: number) => {
      const world = new PinballWorld()
      const ball = world.spawn(0, 35)
      for (let i = 0; i < fps / 4; i++) world.advance(1 / fps)
      return ball.y
    }
    expect(at(40)).toBeCloseTo(at(120), 0)
  })

  it('schießt mit mehr Zug auch schneller ab', () => {
    const top = (power: number) => {
      const world = new PinballWorld()
      const ball = world.feed()
      run(world, 1)
      expect(world.waiting).not.toBeNull()
      expect(world.launch(power)).toBe(true)
      let speed = 0
      run(world, 0.2, () => { speed = Math.max(speed, Math.hypot(ball.vx, ball.vy)) })
      return speed
    }
    expect(top(0.6)).toBeGreaterThan(top(0.2))
    expect(top(1)).toBeGreaterThan(top(0.6))
  })

  it('schlägt die Kugel mit dem Flipperfinger weit nach oben', () => {
    const world = new PinballWorld()
    const ball = world.spawn(FLIPPER.x + 5.5, FLIPPER.y + 4)
    let peak = 0
    let pressed = false
    run(world, 1.2, () => {
      if (!pressed && ball.y < FLIPPER.y + 1.5) { world.press(0, true); pressed = true }
      if (pressed) peak = Math.max(peak, ball.y)
    })
    expect(peak).toBeGreaterThan(FLIPPER.y + 40)
  })
})

describe('Frostflipper: ganzes Spiel', () => {
  it('bleibt minutenlang auf dem Tisch, hängt nie fest und lässt sich lösen', () => {
    let solved = 0
    for (const seed of [1, 2, 3]) {
      const session = new Session(newGame(), seed, dice(seed + 50))
      const play = player(session, seed)
      let lit = 0
      let quiet = 0
      let extras = 0
      for (let t = 0; t < 600; t += FRAME) {
        play()
        const { events } = session.update(FRAME)
        quiet = events.length ? 0 : quiet + FRAME
        if (quiet > 25) throw new Error(`Seit 25 s passiert nichts (Start ${seed}, Sekunde ${t.toFixed(0)})`)
        for (const ball of session.world.balls) {
          if (!(ball.x > -24 && ball.x < 28 && ball.y < 101)) throw new Error(`Kugel vom Tisch: ${ball.x}, ${ball.y}`)
        }
        // Kerzen gehen nie wieder aus.
        const now = litCount(session.game)
        if (now < lit) throw new Error('Eine Kerze ist ausgegangen')
        lit = now
        extras = Math.max(extras, session.world.balls.length)
        if (session.game.done && extras >= 3) break
      }
      if (!session.game.done) continue
      solved++
      expect(extras).toBeGreaterThanOrEqual(3)
    }
    expect(solved).toBeGreaterThanOrEqual(2)
  }, 60_000)

  it('spielt drei Kugeln ohne Flippern zu Ende und startet dann eine neue Runde', () => {
    const session = new Session(newGame(), 4, dice(4))
    const seen: string[] = []
    for (let t = 0; t < 240 && !session.game.over; t += FRAME) {
      if (session.canLaunch) { session.startPull(); session.pull = 0.7; session.releasePull() }
      seen.push(...session.update(FRAME).outcomes.map((o) => o.type))
    }
    expect(session.game.over).toBe(true)
    expect(seen.filter((t) => t === 'ballLost')).toHaveLength(2)
    expect(session.canLaunch).toBe(false)
    session.nextRound()
    for (let t = 0; t < 3; t += FRAME) session.update(FRAME)
    expect(session.canLaunch).toBe(true)
    expect(session.game.balls).toBe(3)
  })

  it('stellt umgeworfene Geschenke nach dem Laden nicht wieder auf', () => {
    const { game } = restore({ ...serialize(newGame(), true), presents: [true, false, false, true] })
    expect(new Session(game).world.targets).toEqual([false, true, true, false])
  })
})
