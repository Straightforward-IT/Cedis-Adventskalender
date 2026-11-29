import { describe, expect, it } from 'vitest'
import { DATA_CELLS, PALETTE, TILE, isBalanced, isValidPattern, patternSvg, readPattern } from './doorPattern.ts'
import type { DotColor, Pixels } from './doorPattern.ts'

const hex = (color: string): [number, number, number] => [
  parseInt(color.slice(1, 3), 16),
  parseInt(color.slice(3, 5), 16),
  parseInt(color.slice(5, 7), 16),
]

function inRoundedRect(x: number, y: number, left: number, top: number, size: number, radius: number): boolean {
  if (x < left || y < top || x > left + size || y > top + size) return false
  const cx = Math.min(Math.max(x, left + radius), left + size - radius)
  const cy = Math.min(Math.max(y, top + radius), top + size - radius)
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius * radius
}

/** Farbe des Plättchens an einer Stelle (in Einheiten 0–100) – oder null außerhalb. */
function tileColor(pattern: string, u: number, v: number): string | null {
  if (!inRoundedRect(u, v, 0, 0, TILE.size, TILE.radius)) return null
  const inner = TILE.size - 2 * TILE.rim
  if (!inRoundedRect(u, v, TILE.rim, TILE.rim, inner, TILE.radius - TILE.rim)) return PALETTE.rim
  const colors: Record<string, DotColor> = { '0,0': 'R', '3,0': 'G', '3,3': 'Y', '0,3': 'W' }
  DATA_CELLS.forEach(([c, r], i) => (colors[`${c},${r}`] = pattern[i] as DotColor))
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const left = TILE.gridStart + TILE.cell * column + (TILE.cell - TILE.dot) / 2
      const top = TILE.gridStart + TILE.cell * row + (TILE.cell - TILE.dot) / 2
      if (inRoundedRect(u, v, left, top, TILE.dot, TILE.dotRadius)) return PALETTE[colors[`${column},${row}`]]
    }
  }
  return PALETTE.night
}

interface Shot {
  /** Kantenlänge des Plättchens im Bild (Pixel). */
  size: number
  /** Drehung in Grad. */
  angle?: number
  /** Lichtfarbe: Faktor je Kanal (warmes Licht z. B. [1, 0.9, 0.7]). */
  light?: [number, number, number]
  /** Helligkeit des Lichts. */
  exposure?: number
  noise?: number
  background?: string
  offset?: [number, number]
}

/** Ein „Kamerabild“ mit dem Plättchen ungefähr in der Mitte. */
function photograph(pattern: string, shot: Shot, width = 320, height = 320): Pixels {
  const { size, angle = 0, light = [1, 1, 1], exposure = 1, noise = 0, background = '#8a7560', offset = [0, 0] } = shot
  const data = new Uint8ClampedArray(width * height * 4)
  const rad = (angle * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  let seed = 42
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) - 0.5
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - width / 2 - offset[0]
      const dy = y - height / 2 - offset[1]
      // Rückwärts drehen und auf Einheiten des Plättchens abbilden.
      const u = ((cos * dx + sin * dy) / size) * TILE.size + TILE.size / 2
      const v = ((-sin * dx + cos * dy) / size) * TILE.size + TILE.size / 2
      const rgb = hex(tileColor(pattern, u, v) ?? background)
      const i = (y * width + x) * 4
      for (let channel = 0; channel < 3; channel++) {
        data[i + channel] = rgb[channel] * light[channel] * exposure + random() * noise
      }
      data[i + 3] = 255
    }
  }
  return { data, width, height }
}

const PATTERN = 'RGYWWYGRGRWY'

describe('Weihnachtsstraßen-Muster', () => {
  it('kennt gültige und ausgewogene Muster', () => {
    expect(isValidPattern(PATTERN)).toBe(true)
    expect(isBalanced(PATTERN)).toBe(true)
    expect(isBalanced('RRRRGGGYYYWW')).toBe(false)
    expect(isValidPattern('RGYX')).toBe(false)
  })

  it('zeichnet ein SVG mit 16 abgerundeten Feldern', () => {
    const svg = patternSvg(PATTERN, 'Haus 3 · 134')
    expect(svg.match(/<rect /g)).toHaveLength(18)
    expect(svg).toContain('Haus 3 · 134')
    expect(() => patternSvg('kaputt')).toThrow()
  })

  it('liest ein gerade gehaltenes Plättchen', () => {
    expect(readPattern(photograph(PATTERN, { size: 200 }))).toBe(PATTERN)
  })

  it.each([0, 90, 180, 270])('erkennt die Drehung um %i°', (angle) => {
    expect(readPattern(photograph(PATTERN, { size: 180, angle }))).toBe(PATTERN)
  })

  it('verträgt leichtes Schiefhalten, Verschieben und Rauschen', () => {
    expect(readPattern(photograph(PATTERN, { size: 190, angle: 6, offset: [12, -9], noise: 30 }))).toBe(PATTERN)
  })

  it('gleicht warmes Lampenlicht und schwaches Licht aus', () => {
    expect(readPattern(photograph(PATTERN, { size: 190, light: [1, 0.85, 0.6] }))).toBe(PATTERN)
    expect(readPattern(photograph(PATTERN, { size: 190, exposure: 0.55, noise: 12 }))).toBe(PATTERN)
    expect(readPattern(photograph(PATTERN, { size: 190, light: [0.8, 0.95, 1.1] }))).toBe(PATTERN)
  })

  it('funktioniert auch klein im Bild und auf dunkler Unterlage', () => {
    expect(readPattern(photograph(PATTERN, { size: 90 }))).toBe(PATTERN)
    expect(readPattern(photograph(PATTERN, { size: 180, background: '#1a1a1a' }))).toBe(PATTERN)
  })

  it('liest viele verschiedene Muster', () => {
    const colors = ['R', 'G', 'Y', 'W']
    let seed = 7
    for (let n = 0; n < 20; n++) {
      const cells = colors.flatMap((c) => [c, c, c])
      for (let i = cells.length - 1; i > 0; i--) {
        seed = (seed * 16807) % 2147483647
        const j = seed % (i + 1)
        ;[cells[i], cells[j]] = [cells[j], cells[i]]
      }
      const pattern = cells.join('')
      expect(readPattern(photograph(pattern, { size: 160, angle: (n * 90) % 360, noise: 15 }))).toBe(pattern)
    }
  })

  it('findet nichts, wo kein Plättchen ist', () => {
    const empty = photograph(PATTERN, { size: 0.001 })
    expect(readPattern(empty)).toBeNull()
    // Abgeschnitten am Bildrand
    expect(readPattern(photograph(PATTERN, { size: 400 }))).toBeNull()
  })
})
