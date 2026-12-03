import { describe, expect, it } from 'vitest'
import { hasMinigame, minigameFor } from '../../registry.ts'
import {
  CRACKER, createWorld, LAST_WAVE, PATH_LENGTH, place, placeProblem, pointAt, restore, snapshot,
  START_WOOD, startWave, step, WAVES, waveQueue, WIDTH, HEIGHT,
} from './model.ts'
import type { World } from './model.ts'

const DT = 1 / 60

/** Alle gültigen Bauplätze nahe am Weg, beste (meiste Wegstrecke in Reichweite) zuerst. */
function spots(world: World): { x: number; y: number }[] {
  const found: { x: number; y: number; score: number }[] = []
  for (let x = 0.5; x < WIDTH; x += 0.5) {
    for (let y = 0.5; y < HEIGHT; y += 0.5) {
      if (placeProblem({ ...world, wood: 1 }, x, y) !== null) continue
      let score = 0
      for (let s = 0; s < PATH_LENGTH; s += 0.25) {
        const p = pointAt(s)
        if (Math.hypot(p.x - x, p.y - y) < CRACKER.range) score++
      }
      found.push({ x, y, score })
    }
  }
  return found.sort((a, b) => b.score - a.score)
}

function buildAll(world: World): void {
  while (world.wood > 0) {
    const spot = spots(world)[0]
    if (!spot || !place(world, spot.x, spot.y)) return
  }
}

describe('Nussknacker-Wache', () => {
  it('ist das letzte Rätsel am Tor (Tag 24)', () => {
    expect(hasMinigame(24)).toBe(true)
    expect(minigameFor(24).title).toBe('Nussknacker-Wache')
  })

  it('startet mit Holz für zwei Nussknacker', () => {
    const world = createWorld()
    expect(world.wood).toBe(START_WOOD)
    const a = spots(world)[0]
    expect(place(world, a.x, a.y)).toBe(true)
    const b = spots(world)[0]
    expect(place(world, b.x, b.y)).toBe(true)
    const c = spots({ ...world, wood: 1 })[0]
    expect(place(world, c.x, c.y)).toBe(false)
    expect(placeProblem(world, c.x, c.y)).toBe('wood')
  })

  it('lässt keine Nussknacker auf den Weg, zu weit weg oder zu eng nebeneinander', () => {
    const world = createWorld()
    const onPath = pointAt(5)
    expect(placeProblem(world, onPath.x, onPath.y)).toBe('path')
    expect(placeProblem(world, 15.4, 1)).toBe('far')
    const spot = spots(world)[0]
    place(world, spot.x, spot.y)
    expect(placeProblem(world, spot.x + 0.2, spot.y)).toBe('crowded')
  })

  it('mischt jede Welle mit allen ihren Eichhörnchen, das Mega-Hörnchen nur zuletzt', () => {
    WAVES.forEach((wave, i) => {
      const queue = waveQueue(i)
      expect(queue.filter((k) => k === 'small')).toHaveLength(wave.small)
      expect(queue.filter((k) => k === 'wood')).toHaveLength(wave.wood)
      expect(queue.filter((k) => k === 'mega')).toHaveLength(i === LAST_WAVE - 1 ? 1 : 0)
    })
  })

  it('hungrige Eichhörnchen laufen eine neue Runde statt zu entkommen', () => {
    const world = createWorld()
    startWave(world)
    for (let t = 0; t < 30; t += DT) step(world, DT)
    expect(world.stage).toBe('wave')
    expect(world.squirrels.some((sq) => sq.laps > 0)).toBe(true)
    expect(world.squirrels.every((sq) => sq.eaten === 0)).toBe(true)
  })

  it('ist mit klugem Bauen durchspielbar und lässt am Ende den Schlüssel fallen', () => {
    const world = createWorld()
    let woodDrops = 0
    let key = false
    let seconds = 0
    while (world.stage !== 'done' && seconds < 1500) {
      buildAll(world)
      expect(startWave(world)).toBe(true)
      while (world.stage === 'wave' && seconds < 1500) {
        const events = step(world, DT)
        seconds += DT
        woodDrops += events.wood.length
        if (events.key) key = true
        // Kein Eichhörnchen bekommt mehr Nüsse, als es braucht.
        for (const sq of world.squirrels) expect(sq.eaten).toBeLessThanOrEqual(sq.kind === 'mega' ? 50 : sq.kind === 'wood' ? 5 : 1)
      }
    }
    expect(world.stage).toBe('done')
    expect(world.wave).toBe(LAST_WAVE)
    expect(key).toBe(true)
    expect(world.key).toBe(true)
    expect(woodDrops).toBe(WAVES.reduce((sum, w) => sum + w.wood, 0))
  })

  it('merkt sich Welle, Holz und Nussknacker', () => {
    const world = createWorld()
    const spot = spots(world)[0]
    place(world, spot.x, spot.y)
    world.wave = 3
    const again = createWorld(restore(JSON.parse(JSON.stringify(snapshot(world)))))
    expect(again.wave).toBe(3)
    expect(again.wood).toBe(1)
    expect(again.crackers).toHaveLength(1)
    expect(again.stage).toBe('build')
    expect(restore({ wave: 'x' })).toBeUndefined()
    expect(createWorld(restore({ wave: 99, wood: 0, crackers: [] })).stage).toBe('done')
  })
})
