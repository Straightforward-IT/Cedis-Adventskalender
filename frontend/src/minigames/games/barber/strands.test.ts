import { describe, expect, it } from 'vitest'
import { applyPreset, DYES, overgrown, PRESETS, STEP, tufts, zoneIds } from './model.ts'
import type { Form, Haircut } from './model.ts'
import { deepestPenetration, forEachPuff, MAX_PUFFS, tipOf, tuftPath } from './strands.ts'
import type { Puff } from './strands.ts'

const FORMS: Form[] = [0, 1, 2, 3]

const collect = (h: Haircut) => {
  const puffs: Puff[] = []
  forEachPuff(h, (puff) => puffs.push(puff))
  return puffs
}

const point = (path: Float32Array, k: number) => [path[k * 3], path[k * 3 + 1], path[k * 3 + 2]]

describe('Haarsträhnen', () => {
  it('deterministisch', () => {
    const a = collect(applyPreset('punk'))
    const b = collect(applyPreset('punk'))
    expect(a).toEqual(b)
    // Pfade werden nur einmal berechnet.
    expect(tuftPath(3, 1)).toBe(tuftPath(3, 1))
  })

  it('kürzere Büschel sind genau der Anfang der längeren', () => {
    for (const form of FORMS) {
      const long = overgrown()
      const short = overgrown()
      long.form.fill(form)
      short.form.fill(form)
      const id = zoneIds('beard')[10]
      short.len[id] = 9
      const tip = tipOf(short, id).position
      expect(tip).toEqual(point(tuftPath(id, form).points, 9))
      const longPuffs = collect(long).filter((puff) => puff.tuft === id && puff.s <= 9 * STEP && !puff.tip)
      const shortPuffs = collect(short).filter((puff) => puff.tuft === id && puff.s < 8 * STEP)
      // Gleiche Stellen, gleiche Farben – nur die Spitze und (beim Gel) die Verjüngung ändern sich.
      for (const puff of shortPuffs.filter((p) => p.s > 0)) {
        const twin = longPuffs.find((p) => p.s === puff.s)
        expect(twin?.position, `Form ${form}`).toEqual(puff.position)
        expect(twin?.color).toEqual(puff.color)
      }
    }
  })

  it('keine kaputten Zahlen, auch am Scheitel', () => {
    for (const form of FORMS) {
      for (const tuft of tufts()) {
        const { points, tangents } = tuftPath(tuft.id, form)
        for (const value of [...points, ...tangents]) expect(Number.isFinite(value)).toBe(true)
      }
    }
  })

  it('Haare wachsen nicht in Kopf, Brille, Kragen, Bauch oder Arme hinein', () => {
    for (const form of FORMS) {
      let worst = 0
      for (const tuft of tufts()) {
        const { points } = tuftPath(tuft.id, form)
        for (let k = 2; k <= tuft.grown; k++) worst = Math.max(worst, deepestPenetration(point(points, k)))
      }
      expect(worst, `Form ${form}`).toBeLessThan(0.003)
    }
  })

  it('ein langer Bart fällt über den Kragen auf die Brust', () => {
    const front = zoneIds('beard').filter((id) => Math.abs(tufts()[id].phi) < 30 && tufts()[id].theta >= 136)
    expect(front.length).toBeGreaterThan(3)
    for (const id of front) {
      const tip = point(tuftPath(id, 0).points, tufts()[id].grown)
      expect(tip[1]).toBeLessThan(-0.45)
      expect(tip[2]).toBeGreaterThan(0.3)
    }
  })

  it('Gel steht höher als glatt, der gezwirbelte Schnurrbart rollt sich nach oben', () => {
    const crown = zoneIds('top').slice(0, 7)
    for (const id of crown) {
      const k = tufts()[id].grown
      expect(point(tuftPath(id, 1).points, k)[1]).toBeGreaterThan(point(tuftPath(id, 0).points, k)[1] + 0.1)
    }
    for (const id of zoneIds('mustache')) {
      const k = tufts()[id].grown
      expect(point(tuftPath(id, 2).points, k)[1]).toBeGreaterThan(point(tuftPath(id, 0).points, k)[1] + 0.1)
    }
  })

  it('nie mehr Bäusche als MAX_PUFFS – auch nicht als lauter lange Zöpfe', () => {
    const braids = overgrown()
    braids.form.fill(3)
    expect(collect(braids).length).toBeLessThanOrEqual(MAX_PUFFS)
    expect(collect(braids).length).toBe(MAX_PUFFS)
    for (const name of PRESETS) expect(collect(applyPreset(name)).length).toBeLessThanOrEqual(MAX_PUFFS)
  })

  it('kahle Stellen haben keine Bäusche, kurze einen flachen auf der Haut', () => {
    const h = overgrown()
    h.len[0] = 0
    h.len[1] = 1
    const puffs = collect(h)
    expect(puffs.some((puff) => puff.tuft === 0)).toBe(false)
    const short = puffs.filter((puff) => puff.tuft === 1)
    expect(short).toHaveLength(3)
    expect(short[0].scale[1]).toBeLessThan(short[0].scale[0] / 2)
  })

  it('Farben: gültig, Muster wandern beim Schneiden nicht', () => {
    for (let dye = 0; dye < DYES.length; dye++) {
      const h = overgrown()
      h.dye.fill(dye)
      for (const puff of collect(h)) for (const c of puff.color) expect(c >= 0 && c <= 1).toBe(true)
    }
    const stripes = overgrown()
    stripes.dye.fill(10)
    const cut = overgrown()
    cut.dye.fill(10)
    const id = zoneIds('beard')[5]
    cut.len[id] = 11
    const before = collect(stripes).filter((puff) => puff.tuft === id && puff.s > 0 && puff.s < 10 * STEP)
    const after = collect(cut).filter((puff) => puff.tuft === id && puff.s > 0 && puff.s < 10 * STEP)
    expect(after.map((puff) => puff.color)).toEqual(before.map((puff) => puff.color))
  })

  it('eine volle Frisur ist schnell gebaut', () => {
    const h = applyPreset('wikinger')
    collect(h)
    const start = performance.now()
    for (let k = 0; k < 10; k++) collect(h)
    expect((performance.now() - start) / 10).toBeLessThan(8)
  })
})
