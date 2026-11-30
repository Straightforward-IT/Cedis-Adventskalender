import { describe, expect, it } from 'vitest'
import { hasMinigame, minigameFor } from '../../registry.ts'
import {
  analyze, cutContains, FOLDS, foldLayers, foldProgress, flapPath, hitsPaper, isDecorated, makeCut, MIN_CUTS,
  onPaper, polar, restoreState, simplify, stampCut, stickCheck, WEDGE_TURN, windowSvg,
} from './model.ts'
import type { Cut, Point } from './model.ts'

/** Ein Rechteck als Schnitt. */
const rect = (x0: number, y0: number, x1: number, y1: number): Cut => [x0, y0, x1, y0, x1, y1, x0, y1]

/** Drei Stempel, die sicher ins Papier treffen und nichts abtrennen. */
const NICE: Cut[] = [stampCut('heart', 0, -700), stampCut('circle', 0, -400), stampCut('star', -60, -880)]

describe('Schneeflocken-Schnitt', () => {
  it('wohnt in Haus 19 mit breiter Bühne', () => {
    expect(hasMinigame(19)).toBe(true)
    expect(minigameFor(19).title).toBe('Schneeflocken-Schnitt')
    expect(minigameFor(19).layout).toBe('wide')
  })

  it('faltet das Blatt zu einem Keil aus zwölf Lagen', () => {
    expect(foldLayers(0)).toEqual([[-90, 270]])
    expect(foldLayers(1)).toHaveLength(2)
    const wedge = foldLayers(FOLDS.length)
    expect(wedge).toHaveLength(12)
    expect(wedge.every(([a, b]) => a === -30 && b === 0)).toBe(true)
    // Aufgerichtet zeigt der Keil gerade nach oben (±15°)
    expect(-30 + WEDGE_TURN).toBe(-15)
  })

  it('zeigt jede Falzlinie nur dort, wo Papier liegt', () => {
    expect(onPaper(90, foldLayers(0))).toBe(true)
    expect(onPaper(270, foldLayers(0))).toBe(true)
    expect(onPaper(-30, foldLayers(1))).toBe(true)
    expect(onPaper(150, foldLayers(1))).toBe(false)
    expect(onPaper(180, foldLayers(3))).toBe(false)
  })

  it('folgt beim Falten dem Finger in Richtung der Klappe', () => {
    const step = FOLDS[0]
    const { from, to } = flapPath(step)
    expect(from[1]).toBeGreaterThan(0) // untere Hälfte …
    expect(to[1]).toBeLessThan(0) // … klappt nach oben
    expect(foldProgress(step, [0, 0])).toBe(0)
    expect(foldProgress(step, [0, -550])).toBeCloseTo(0.5)
    expect(foldProgress(step, [0, -5000])).toBe(1)
    expect(foldProgress(step, [0, 300])).toBe(0)
  })

  it('macht aus einer Fingerspur einen Schnitt – aus einem Tippen nicht', () => {
    expect(makeCut([[0, -500], [1, -501]])).toBeNull()
    expect(makeCut([[0, -500], [4, -500], [4, -504], [0, -504]])).toBeNull()
    const trace: Point[] = Array.from({ length: 200 }, (_, i) => polar((i / 200) * 360, 80).map((v) => v + (i % 2) * 0.5) as unknown as Point)
    const cut = makeCut(trace.map(([x, y]) => [x, y - 600]))!
    expect(cut).not.toBeNull()
    expect(cut.length / 2).toBeLessThan(60)
    expect(cut.every(Number.isInteger)).toBe(true)
    expect(cutContains(cut, 0, -600)).toBe(true)
    expect(cutContains(cut, 0, -400)).toBe(false)
  })

  it('vereinfacht gerade Linien auf ihre Enden', () => {
    const line: Point[] = Array.from({ length: 30 }, (_, i) => [i * 10, i * 5])
    expect(simplify(line, 1)).toEqual([[0, 0], [290, 145]])
  })

  it('erkennt Schnitte, die danebengehen', () => {
    const blank = analyze([])
    expect(hitsPaper(blank, stampCut('circle', 0, -600))).toBe(true)
    expect(hitsPaper(blank, stampCut('circle', 600, -400))).toBe(false)
    // Wo schon geschnitten wurde, ist kein Papier mehr
    const holed = analyze([stampCut('circle', 0, -600, 100)])
    expect(hitsPaper(holed, stampCut('circle', 0, -600, 40))).toBe(false)
  })

  it('lässt ein ungeschnittenes Blatt ganz', () => {
    const blank = analyze([])
    expect(blank.status).toBe('whole')
    expect(blank.kept).toBe(1)
    expect(blank.fallenPath).toBe('')
  })

  it('behält das größte Stück, das an beiden Falzkanten hängt', () => {
    // Ein Band quer über den Keil trennt einen Ring außen von einem Stern innen.
    const band = analyze([rect(-400, -700, 400, -600)])
    expect(band.status).toBe('whole')
    expect(band.kept).toBeGreaterThan(0.45)
    expect(band.kept).toBeLessThan(0.55)
    expect(band.fallenPath).not.toBe('')
    // Die Mitte ausgeschnitten: Der Rest hängt weiter zusammen
    const center = analyze([stampCut('circle', 0, 0, 200)])
    expect(center.status).toBe('whole')
    expect(center.kept).toBeGreaterThan(0.9)
    expect(center.fallenPath).toBe('')
  })

  it('zerfällt, wenn eine Falzkante ganz weggeschnitten ist', () => {
    // Ein Streifen über die Mitte und die ganze linke Kante hinaus – rechts bleibt ein Rest stehen.
    const [rx, ry] = polar(-9, 1100)
    const [lx, ly] = polar(-22, 1100)
    const strip: Cut = [-80, 80, 50, 80, 50, -60, Math.round(rx), Math.round(ry), Math.round(lx), Math.round(ly)]
    const apart = analyze([strip])
    expect(apart.status).toBe('apart')
    expect(apart.kept).toBe(0)
    expect(stickCheck([strip, ...NICE])).toBe('apart')
  })

  it('will mindestens drei Schnitte und genug Papier', () => {
    expect(NICE).toHaveLength(MIN_CUTS)
    expect(stickCheck(NICE)).toBe('ok')
    expect(stickCheck(NICE.slice(0, 2))).toBe('fewCuts')
    expect(stickCheck([...NICE, rect(-500, -1200, 500, -150)])).toBe('thin')
  })

  it('übernimmt nur stimmige gespeicherte Stände', () => {
    const fresh = restoreState(undefined)
    expect(fresh.flakes).toEqual([null, null, null])
    expect(fresh.draft).toEqual({ slot: 0, paper: 'white', folds: 0, cuts: [] })

    const restored = restoreState({
      flakes: [
        { paper: 'ice', cuts: NICE },
        { paper: 'ice', cuts: NICE.slice(0, 1) }, // zu schlicht
        { paper: 'plastik', cuts: NICE },
      ],
      draft: { slot: 2, paper: 'gold', folds: 9, cuts: [[1, 2, 3], 'quatsch', rect(-50, -650, 50, -550)] },
    })
    expect(restored.flakes[0]).toEqual({ paper: 'ice', cuts: NICE })
    expect(restored.flakes[1]).toBeNull()
    expect(restored.flakes[2]).toBeNull()
    expect(restored.draft).toEqual({ slot: 2, paper: 'gold', folds: 4, cuts: [rect(-50, -650, 50, -550)] })

    // Halb gefaltet gibt es noch keine Schnitte
    expect(restoreState({ flakes: [], draft: { slot: 0, paper: 'rose', folds: 2, cuts: NICE } }).draft?.cuts).toEqual([])
    // Ohne Entwurf und ohne Flocken geht es mit einem frischen Blatt los
    expect(restoreState({ flakes: [], draft: { slot: 7 } }).draft).toEqual({ slot: 0, paper: 'white', folds: 0, cuts: [] })
  })

  it('ist fertig, wenn drei Flocken am Fenster kleben', () => {
    const flake = { paper: 'white' as const, cuts: NICE }
    expect(isDecorated({ flakes: [flake, flake, null], draft: null })).toBe(false)
    expect(isDecorated({ flakes: [flake, flake, flake], draft: null })).toBe(true)
  })

  it('zeichnet das Fenster für die Straße mit allen Flocken', () => {
    const flake = { paper: 'rose' as const, cuts: NICE }
    const svg = windowSvg([flake, null, flake])
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('id="f0-m"')
    expect(svg).toContain('id="f2-m"')
    expect(svg).not.toContain('id="f1-m"')
    expect(svg.match(/<use /g)).toHaveLength(2 * 2 * 12)
  })
})
