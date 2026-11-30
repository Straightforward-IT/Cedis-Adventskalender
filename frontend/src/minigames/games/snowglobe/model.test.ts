import { describe, expect, it } from 'vitest'
import { createRandom } from '../../../lib/rng.ts'
import { hasMinigame, minigameFor } from '../../registry.ts'
import { airborne, allFlying, createGlobe, FLOOR, INNER, LIFT, progress, restoreState, stepGlobe } from './model.ts'
import type { Globe } from './model.ts'

const DT = 1 / 60

function run(globe: Globe, seconds: number, push: (t: number) => [number, number], seed = 7) {
  const rnd = createRandom(seed)
  let best = 0
  for (let t = 0; t < seconds; t += DT) {
    stepGlobe(globe, DT, push(t), () => rnd.next())
    best = Math.max(best, progress(globe))
  }
  return best
}

/** Kräftig hin und her schütteln, etwa dreimal pro Sekunde. */
const shaking = (strength: number) => (t: number): [number, number] => [Math.sin(t * Math.PI * 6) * strength, Math.cos(t * Math.PI * 4) * strength * 0.6]

describe('Schneekugel', () => {
  it('wohnt in Haus 22', () => {
    expect(hasMinigame(22)).toBe(true)
    expect(minigameFor(22).title).toBe('Schneekugel')
  })

  it('beginnt mit allem Schnee am Boden', () => {
    const globe = createGlobe(() => createRandom(1).next())
    expect(airborne(globe)).toBe(0)
    expect(globe.flakes.every((flake) => flake.y <= FLOOR && flake.y > FLOOR - 0.15)).toBe(true)
  })

  it('bleibt in Ruhe liegen – auch wenn man die Kugel nur sanft bewegt', () => {
    const rnd = createRandom(2)
    const globe = createGlobe(() => rnd.next())
    run(globe, 3, () => [0, 0])
    expect(progress(globe)).toBe(0)
    run(globe, 3, shaking(LIFT * 0.8))
    expect(progress(globe)).toBe(0)
  })

  it('wirbelt bei kräftigem Schütteln alle Flocken in die Luft', () => {
    const rnd = createRandom(3)
    const globe = createGlobe(() => rnd.next())
    let flying = false
    const r = createRandom(9)
    for (let t = 0; t < 6 && !flying; t += DT) {
      stepGlobe(globe, DT, shaking(24)(t), () => r.next())
      flying = allFlying(globe)
    }
    expect(flying).toBe(true)
    // Die Flocken bleiben im Glas
    expect(globe.flakes.every((flake) => Math.hypot(flake.x, flake.y) <= INNER + 1e-9)).toBe(true)
  })

  it('verliert den Fortschritt wieder, wenn man aufhört', () => {
    const rnd = createRandom(4)
    const globe = createGlobe(() => rnd.next())
    const best = run(globe, 2, shaking(24))
    expect(best).toBeGreaterThan(0.8)
    run(globe, 2, () => [0, 0])
    const after = progress(globe)
    expect(after).toBeLessThan(best)
    run(globe, 14, () => [0, 0])
    expect(progress(globe)).toBe(0)
  })

  it('übernimmt nur stimmige gespeicherte Stände', () => {
    expect(restoreState(undefined)).toEqual({ solved: false, best: 0 })
    expect(restoreState({ solved: true })).toEqual({ solved: true, best: 1 })
    expect(restoreState({ solved: 'ja', best: 7 })).toEqual({ solved: false, best: 1 })
    expect(restoreState({ best: 0.4 })).toEqual({ solved: false, best: 0.4 })
  })
})
