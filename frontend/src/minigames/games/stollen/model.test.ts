import { describe, expect, it } from 'vitest'
import { hasMinigame, minigameFor } from '../../registry.ts'
import {
  canReach, cellsOf, COLS, createMine, dig, GOAL, HITS, index, isDone, KINDS, lightDistance, reachable,
  restoreMine, ROWS, serialize, TOTAL_RAISINS,
} from './model.ts'
import type { Mine } from './model.ts'

/** Gräbt so lange auf Feld i, bis es durch ist. */
function clear(mine: Mine, i: number) {
  for (let n = 0; n < 10 && !mine.open[i]; n++) {
    const result = dig(mine, i)
    if (!result.ok) throw new Error(`Feld ${i}: ${result.reason}`)
  }
  expect(mine.open[i]).toBe(true)
}

/** Gräbt einen Schacht in Spalte `col` von oben bis Zeile `toRow`. */
function shaft(mine: Mine, col: number, toRow: number) {
  for (let r = 0; r <= toRow; r++) {
    const i = index(col, r)
    if (!mine.open[i] && KINDS[i] !== 'marzipan' && KINDS[i] !== 'floor') clear(mine, i)
  }
}

describe('Stollen-Bergbau', () => {
  it('wohnt in Haus 17', () => {
    expect(hasMinigame(17)).toBe(true)
    expect(minigameFor(17).title).toBe('Stollen-Bergbau')
  })

  it('hat einen vollständigen Querschnitt mit genug Rosinen', () => {
    expect(KINDS).toHaveLength(COLS * ROWS)
    expect(TOTAL_RAISINS).toBeGreaterThan(GOAL)
    expect(cellsOf('marzipan')).toHaveLength(6)
    expect(cellsOf('bone').length).toBeGreaterThan(0)
    expect(cellsOf('burrow').length).toBeGreaterThan(0)
  })

  it('beginnt oben an der Kruste – tiefer geht es nur am Gang entlang', () => {
    const mine = createMine()
    expect(canReach(mine, index(4, 0))).toBe(true)
    expect(dig(mine, index(4, 2))).toEqual({ ok: false, reason: 'far' })
    clear(mine, index(4, 0))
    expect(canReach(mine, index(4, 1))).toBe(true)
    expect(canReach(mine, index(4, 2))).toBe(false)
  })

  it('braucht für Zitronat zwei und für Mandeln drei Schläge', () => {
    const mine = createMine()
    shaft(mine, 2, 0)
    const peel = index(2, 1)
    expect(KINDS[peel]).toBe('peel')
    expect(dig(mine, peel)).toMatchObject({ ok: true, broke: false, left: 1 })
    expect(dig(mine, peel)).toMatchObject({ ok: true, broke: true, left: 0 })

    shaft(mine, 7, 0)
    const almond = index(7, 1)
    expect(KINDS[almond]).toBe('almond')
    expect(HITS.almond).toBe(3)
    dig(mine, almond)
    dig(mine, almond)
    expect(mine.open[almond]).toBe(false)
    expect(dig(mine, almond)).toMatchObject({ broke: true })
  })

  it('zählt Rosinen und lässt sie im Lampenlicht schimmern', () => {
    const mine = createMine()
    const raisin = index(1, 2)
    expect(KINDS[raisin]).toBe('raisin')
    expect(lightDistance(mine)[raisin]).toBe(3)
    shaft(mine, 1, 0)
    expect(lightDistance(mine)[raisin]).toBe(2)
    shaft(mine, 1, 1)
    expect(dig(mine, raisin)).toMatchObject({ ok: true, raisin: true })
    expect(mine.raisins).toBe(1)
  })

  it('lässt das Rentierskelett in der Wand – entdeckt wird es trotzdem', () => {
    const mine = createMine()
    shaft(mine, 4, 5)
    expect(mine.bones).toBe(true)
    const bone = index(5, 5)
    expect(KINDS[bone]).toBe('bone')
    expect(dig(mine, bone)).toEqual({ ok: false, reason: 'bone' })
  })

  it('findet den schlafenden Osterhasen in seinem Bau', () => {
    const mine = createMine()
    expect(reachable(mine)[index(0, 10)]).toBe(false)
    shaft(mine, 0, 8)
    const result = dig(mine, index(0, 9))
    const last = result.ok && !result.broke ? dig(mine, index(0, 9)) : result
    expect(last).toMatchObject({ ok: true, broke: true, discovered: ['bunny'] })
    expect(mine.bunny).toBe(true)
    expect(reachable(mine)[index(2, 11)]).toBe(true)
  })

  it('lässt den Boden unter dem Hasenbau stehen', () => {
    const floor = cellsOf('floor')
    expect(floor).toEqual([index(0, 12), index(1, 12), index(2, 12)])
    const mine = createMine()
    shaft(mine, 0, 9)
    expect(canReach(mine, floor[0])).toBe(true)
    expect(dig(mine, floor[0])).toEqual({ ok: false, reason: 'floor' })
    expect(restoreMine({ dug: floor }).open).toEqual(createMine().open)
  })

  it('ist gelöst mit genug Rosinen und dem Marzipankern', () => {
    const mine = createMine()
    // Ein Schacht durch jede Spalte ohne Knochen, dann die übrigen Rosinen von der Seite.
    // Unter dem Hasenbau geht es nicht senkrecht weiter – dort von rechts nach links heran.
    for (const c of [3, 4, 8, 2, 1, 0]) shaft(mine, c, ROWS - 1)
    clear(mine, index(7, 15))
    for (const i of cellsOf('raisin')) if (!mine.open[i]) clear(mine, i)
    expect(mine.raisins).toBe(TOTAL_RAISINS)
    expect(isDone(mine)).toBe(false)

    const core = cellsOf('marzipan')[0]
    for (let n = 1; n < HITS.marzipan; n++) expect(dig(mine, core)).toMatchObject({ broke: false })
    expect(dig(mine, core)).toMatchObject({ broke: true, marzipan: true })
    expect(cellsOf('marzipan').every((i) => mine.open[i])).toBe(true)
    expect(isDone(mine)).toBe(true)
  })

  it('merkt sich den Stand und stellt ihn wieder her', () => {
    const mine = createMine()
    shaft(mine, 1, 4)
    const restored = restoreMine(JSON.parse(JSON.stringify(serialize(mine))))
    expect(restored.open).toEqual(mine.open)
    expect(restored.raisins).toBe(mine.raisins)
    expect(restoreMine(undefined).raisins).toBe(0)
    expect(restoreMine({ dug: [-1, 'x', 9999, cellsOf('bone')[0]] }).open).toEqual(createMine().open)
  })
})
