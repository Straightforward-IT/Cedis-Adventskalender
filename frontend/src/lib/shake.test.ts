import { describe, expect, it } from 'vitest'
import { createGravityFilter, SHAKE_NOISE, shakeSample, toScreen, withoutGravity } from './shake.ts'

describe('Schütteln', () => {
  it('zählt ruhiges Halten nicht als Schütteln', () => {
    expect(shakeSample(0.3, -0.5, 0.4)).toEqual({ x: 0, y: 0, strength: 0 })
  })

  it('liefert Stärke über dem Zittern und die Richtung auf dem Bildschirm', () => {
    const sample = shakeSample(0, 12, 0)
    expect(sample.strength).toBeCloseTo(12 - SHAKE_NOISE)
    // Geräte-y zeigt im Hochformat nach oben, auf dem Bildschirm also nach -y
    expect(sample.x).toBeCloseTo(0)
    expect(sample.y).toBeCloseTo(-1)
  })

  it('dreht die Richtung mit dem Bildschirm', () => {
    expect(toScreen(1, 0, 0)).toEqual([1, -0])
    expect(toScreen(1, 0, 90)).toEqual([-0, -1])
    expect(toScreen(1, 0, 180)).toEqual([-1, 0])
    expect(toScreen(1, 0, 270)).toEqual([0, 1])
    expect(toScreen(1, 0, -90)).toEqual([0, 1])
  })

  it('zieht die Schwerkraft ab, wenn das Gerät sie mitliefert', () => {
    const filter = createGravityFilter()
    // Still liegend: nur Schwerkraft – nach dem Einschwingen bleibt nichts übrig.
    for (let i = 0; i < 200; i++) withoutGravity(filter, 0, 0, 9.81, 1 / 60)
    const [x, y, z] = withoutGravity(filter, 0, 0, 9.81, 1 / 60)
    expect(Math.hypot(x, y, z)).toBeLessThan(0.01)
    // Ein Ruck zur Seite kommt durch
    const [jx] = withoutGravity(filter, 15, 0, 9.81, 1 / 60)
    expect(jx).toBeGreaterThan(10)
  })
})
