/*
 * Das Weihnachtsstraßen-Muster: ein 2,5-cm-Plättchen im Stil der App.
 *
 *   ╭──────────────╮  cremefarbener Rand, darin der dunkelblaue Nachthimmel
 *   │ R  ·  ·  G  │  4 × 4 abgerundete Quadrate in vier Weihnachtsfarben
 *   │ ·  ·  ·  ·  │  Ecken sind immer Rot (oben links), Grün (oben rechts),
 *   │ ·  ·  ·  ·  │  Gold (unten rechts) und Creme (unten links): Sie zeigen,
 *   │ W  ·  ·  Y  │  wie herum das Plättchen gehalten wird, und eichen die Farben
 *   ╰──────────────╯  auf das Licht im Raum.
 *
 * Die übrigen 12 Felder tragen den Code: genau dreimal jede Farbe. Welche Folge zu welchem
 * Haus gehört, weiß nur der Server (abgeleitet aus QR_SECRET) – die App liest nur die Farben.
 */

export type DotColor = 'R' | 'G' | 'Y' | 'W'
export const DOT_COLORS: readonly DotColor[] = ['R', 'G', 'Y', 'W']
export const PATTERN_LENGTH = 12

/** Druckfarben – kräftig genug, um sich bei jedem Licht klar zu unterscheiden. */
export const PALETTE: Record<DotColor | 'night' | 'rim' | 'label', string> = {
  R: '#d8443a',
  G: '#2f9a58',
  Y: '#f2b630',
  W: '#fff6e6',
  night: '#22264f',
  rim: '#fff6e6',
  label: '#c9c6e4',
}

/** Maße in Einheiten eines 100 × 100 großen Plättchens. */
export const TILE = {
  size: 100,
  /** Breite des cremefarbenen Rands – trennt das Plättchen von jeder Unterlage. */
  rim: 4,
  radius: 20,
  /** Linke/obere Kante des Rasters. Das Raster ist zentriert, damit jede Drehung gleich aussieht. */
  gridStart: 16,
  cell: 17,
  dot: 13,
  dotRadius: 4,
} as const

/** Ecken im Uhrzeigersinn ab oben links: [Spalte, Zeile] und ihre feste Farbe. */
const CORNERS: readonly { at: [number, number]; color: DotColor }[] = [
  { at: [0, 0], color: 'R' },
  { at: [3, 0], color: 'G' },
  { at: [3, 3], color: 'Y' },
  { at: [0, 3], color: 'W' },
]

const isCorner = (column: number, row: number) =>
  (column === 0 || column === 3) && (row === 0 || row === 3)

/** Die 12 Datenfelder in Lesereihenfolge (zeilenweise, ohne Ecken). */
export const DATA_CELLS: readonly [number, number][] = (() => {
  const cells: [number, number][] = []
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) if (!isCorner(column, row)) cells.push([column, row])
  }
  return cells
})()

export function isValidPattern(pattern: string): boolean {
  return new RegExp(`^[RGYW]{${PATTERN_LENGTH}}$`).test(pattern)
}

const cellCenter = (index: number) => TILE.gridStart + TILE.cell * (index + 0.5)

// --------------------------------------------------------------------------- Zeichnen

/** SVG eines Plättchens. `label` steht klein am unteren Rand (Haus und Ziffern-Code zum Abtippen). */
export function patternSvg(pattern: string, label = ''): string {
  if (!isValidPattern(pattern)) throw new Error(`Ungültiges Muster: ${pattern}`)
  const colors = new Map<string, DotColor>()
  for (const corner of CORNERS) colors.set(corner.at.join(','), corner.color)
  DATA_CELLS.forEach(([column, row], index) => colors.set(`${column},${row}`, pattern[index] as DotColor))

  const half = TILE.dot / 2
  const dots: string[] = []
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const color = PALETTE[colors.get(`${column},${row}`)!]
      dots.push(
        `<rect x="${cellCenter(column) - half}" y="${cellCenter(row) - half}" width="${TILE.dot}" height="${TILE.dot}" rx="${TILE.dotRadius}" fill="${color}"/>`,
      )
    }
  }
  const inner = TILE.size - 2 * TILE.rim
  const text = label
    ? `<text x="50" y="93.2" text-anchor="middle" font-family="Nunito, system-ui, sans-serif" font-weight="700" font-size="6" fill="${PALETTE.label}">${escapeXml(label)}</text>`
    : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE.size} ${TILE.size}">` +
    // Haarlinie außen als Schnittkante – der cremefarbene Rand ist auf weißem Papier sonst kaum zu sehen.
    `<rect x="0.15" y="0.15" width="99.7" height="99.7" rx="${TILE.radius}" fill="${PALETTE.rim}" stroke="#c9b8a6" stroke-width="0.3"/>` +
    `<rect x="${TILE.rim}" y="${TILE.rim}" width="${inner}" height="${inner}" rx="${TILE.radius - TILE.rim}" fill="${PALETTE.night}"/>` +
    dots.join('') +
    text +
    `</svg>`
  )
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"]/g, (char) => `&#${char.charCodeAt(0)};`)
}

// ---------------------------------------------------------------------------- Lesen

/** Ein Kamerabild (oder Ausschnitt): RGBA-Bytes wie bei ImageData. */
export interface Pixels {
  data: ArrayLike<number>
  width: number
  height: number
}

type Rgb = [number, number, number]

/** Auf dieser Kantenlänge (Pixel) wird das Plättchen gesucht – genügt und ist schnell. */
const SEARCH_SIZE = 160

function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** Schwelle zwischen dunkel und hell nach Otsu. */
function otsu(values: Float32Array): number {
  const histogram = new Array<number>(256).fill(0)
  for (const value of values) histogram[Math.min(255, Math.max(0, Math.round(value)))]++
  const total = values.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * histogram[i]
  let sumBackground = 0
  let weightBackground = 0
  let best = 0
  let threshold = 128
  for (let i = 0; i < 256; i++) {
    weightBackground += histogram[i]
    if (weightBackground === 0) continue
    const weightForeground = total - weightBackground
    if (weightForeground === 0) break
    sumBackground += i * histogram[i]
    const meanBackground = sumBackground / weightBackground
    const meanForeground = (sum - sumBackground) / weightForeground
    const between = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2
    if (between > best) {
      best = between
      threshold = i
    }
  }
  return threshold
}

type Point = [number, number]

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
  size: number
  /** Die vier Ecken des Nachthimmels (oben links, oben rechts, unten rechts, unten links). */
  corners: [Point, Point, Point, Point]
}

/**
 * Sucht den dunklen Nachthimmel des Plättchens: die größte dunkle Fläche, die die Bildmitte
 * umschließt. Liefert ihren Rahmen in Pixeln des Originalbilds.
 */
function findTile(image: Pixels): Box | null {
  const step = Math.max(1, Math.floor(Math.min(image.width, image.height) / SEARCH_SIZE))
  const width = Math.floor(image.width / step)
  const height = Math.floor(image.height / step)
  const lum = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * step * image.width + x * step) * 4
      // Gerundet wie im Histogramm – sonst fällt ein Wert genau auf der Schwelle auf die falsche Seite.
      lum[y * width + x] = Math.round(luminance(image.data[i], image.data[i + 1], image.data[i + 2]))
    }
  }
  const threshold = otsu(lum)
  const label = new Int32Array(width * height).fill(-1)
  const queue = new Int32Array(width * height)
  const centerX = width / 2
  const centerY = height / 2
  let best: Box | null = null

  for (let start = 0; start < lum.length; start++) {
    if (label[start] !== -1 || lum[start] > threshold) continue
    label[start] = start
    let head = 0
    let tail = 0
    queue[tail++] = start
    const box: Box = { x0: width, y0: height, x1: -1, y1: -1, size: 0, corners: [[0, 0], [0, 0], [0, 0], [0, 0]] }
    // Ecken als äußerste Punkte entlang der Diagonalen – das klappt auch bei schief gehaltenem Plättchen.
    let minSum = Infinity
    let maxSum = -Infinity
    let minDiff = Infinity
    let maxDiff = -Infinity
    while (head < tail) {
      const index = queue[head++]
      const x = index % width
      const y = (index - x) / width
      box.size++
      if (x < box.x0) box.x0 = x
      if (x > box.x1) box.x1 = x
      if (y < box.y0) box.y0 = y
      if (y > box.y1) box.y1 = y
      if (x + y < minSum) [minSum, box.corners[0]] = [x + y, [x, y]]
      if (x + y > maxSum) [maxSum, box.corners[2]] = [x + y, [x, y]]
      if (x - y > maxDiff) [maxDiff, box.corners[1]] = [x - y, [x, y]]
      if (x - y < minDiff) [minDiff, box.corners[3]] = [x - y, [x, y]]
      for (const next of [index - 1, index + 1, index - width, index + width]) {
        if (next < 0 || next >= lum.length) continue
        if ((next === index - 1 && x === 0) || (next === index + 1 && x === width - 1)) continue
        if (label[next] !== -1 || lum[next] > threshold) continue
        label[next] = start
        queue[tail++] = next
      }
    }
    const containsCenter = box.x0 < centerX && box.x1 > centerX && box.y0 < centerY && box.y1 > centerY
    // Was den Bildrand berührt, ist Unterlage (oder ein abgeschnittenes Plättchen) – der cremefarbene
    // Rand trennt das Plättchen von allem drumherum.
    const touchesEdge = box.x0 === 0 || box.y0 === 0 || box.x1 === width - 1 || box.y1 === height - 1
    if (containsCenter && !touchesEdge && (!best || box.size > best.size)) best = box
  }
  if (!best) return null

  const boxWidth = best.x1 - best.x0 + 1
  const boxHeight = best.y1 - best.y0 + 1
  const ratio = boxWidth / boxHeight
  // Zu klein oder nicht annähernd quadratisch: kein Plättchen (oder zu schief gehalten).
  if (boxWidth < 18 || ratio < 0.8 || ratio > 1.25) return null
  // Der Nachthimmel füllt den Großteil seines Rahmens (die Felder sind Löcher darin).
  if (best.size < boxWidth * boxHeight * 0.25) return null
  const scale = (point: Point): Point => [(point[0] + 0.5) * step, (point[1] + 0.5) * step]
  return {
    x0: best.x0 * step,
    y0: best.y0 * step,
    x1: (best.x1 + 1) * step,
    y1: (best.y1 + 1) * step,
    size: best.size,
    corners: best.corners.map(scale) as Box['corners'],
  }
}

/** Mittlere Farbe in einem kleinen Kreis. */
function sample(image: Pixels, cx: number, cy: number, radius: number): Rgb {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  const r2 = radius * radius
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
    if (y < 0 || y >= image.height) continue
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      if (x < 0 || x >= image.width || (x - cx) ** 2 + (y - cy) ** 2 > r2) continue
      const i = (y * image.width + x) * 4
      r += image.data[i]
      g += image.data[i + 1]
      b += image.data[i + 2]
      n++
    }
  }
  return n === 0 ? [0, 0, 0] : [r / n, g / n, b / n]
}

/** Dreht ein 4×4-Raster um 90° im Uhrzeigersinn. */
function rotate<T>(grid: T[][]): T[][] {
  return grid[0].map((_, column) => grid.map((row) => row[column]).reverse())
}

const distance = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/**
 * Liest ein Plättchen aus einem Bild, in dessen Mitte es liegt. Liefert die 12 Farben der
 * Datenfelder (z. B. „RGYWRGYWRGYW“) oder null, wenn kein Plättchen sicher zu erkennen ist.
 */
export function readPattern(image: Pixels): string | null {
  const box = findTile(image)
  if (!box) return null

  // Die gefundenen Ecken liegen auf den abgerundeten Ecken des Nachthimmels – genau dort, wo die
  // Diagonale den Bogen berührt: um rim + r · (1 − 1/√2) nach innen versetzt.
  const inset = TILE.rim + (TILE.radius - TILE.rim) * (1 - Math.SQRT1_2)
  const span = TILE.size - 2 * inset
  const [tl, tr, br, bl] = box.corners
  /** Plättchen-Einheiten → Bildpunkt (bilinear zwischen den vier Ecken: verträgt Drehung und etwas Perspektive). */
  const project = (u: number, v: number): Point => {
    const a = (u - inset) / span
    const b = (v - inset) / span
    const top: Point = [tl[0] + (tr[0] - tl[0]) * a, tl[1] + (tr[1] - tl[1]) * a]
    const bottom: Point = [bl[0] + (br[0] - bl[0]) * a, bl[1] + (br[1] - bl[1]) * a]
    return [top[0] + (bottom[0] - top[0]) * b, top[1] + (bottom[1] - top[1]) * b]
  }
  const side = Math.min(Math.hypot(tr[0] - tl[0], tr[1] - tl[1]), Math.hypot(bl[0] - tl[0], bl[1] - tl[1]))
  const radius = Math.max(1, TILE.dot * 0.28 * (side / span))

  let grid: Rgb[][] = []
  for (let row = 0; row < 4; row++) {
    grid.push([])
    for (let column = 0; column < 4; column++) {
      const [x, y] = project(cellCenter(column), cellCenter(row))
      grid[row].push(sample(image, x, y, radius))
    }
  }

  // Die cremefarbene Ecke ist die hellste und farbloseste – sie gehört nach unten links.
  const cornerAt = (g: Rgb[][]) => ({ tl: g[0][0], tr: g[0][3], br: g[3][3], bl: g[3][0] })
  const brightNeutral = (c: Rgb) => Math.min(c[0], c[1], c[2])
  for (let turn = 0; turn < 4; turn++) {
    const { tl, tr, br, bl } = cornerAt(grid)
    if ([tl, tr, br].every((other) => brightNeutral(bl) > brightNeutral(other))) break
    grid = rotate(grid)
    if (turn === 3) return null
  }

  // Weißabgleich: alles relativ zur cremefarbenen Ecke – so stört warmes oder kühles Licht nicht.
  const corners = cornerAt(grid)
  const white = corners.bl.map((v) => Math.max(v, 1)) as Rgb
  const balance = (c: Rgb): Rgb => [(c[0] / white[0]) * 255, (c[1] / white[1]) * 255, (c[2] / white[2]) * 255]
  const references: Record<DotColor, Rgb> = {
    R: balance(corners.tl),
    G: balance(corners.tr),
    Y: balance(corners.br),
    W: balance(corners.bl),
  }

  // Plausibel? Oben links rot, oben rechts grün, unten rechts gold (wenig Blau) – sonst kein Plättchen.
  const { R, G, Y } = references
  if (!(R[0] > R[1] + 40 && G[1] > G[0] + 25 && Y[0] > Y[2] + 60 && Y[1] > Y[2] + 30)) return null

  let pattern = ''
  for (const [column, row] of DATA_CELLS) {
    const color = balance(grid[row][column])
    let nearest: DotColor = 'R'
    for (const candidate of DOT_COLORS) {
      if (distance(color, references[candidate]) < distance(color, references[nearest])) nearest = candidate
    }
    pattern += nearest
  }
  return pattern
}

/** Wie gleichmäßig die Farben verteilt sind – ein echtes Muster hat von jeder genau drei. */
export function isBalanced(pattern: string): boolean {
  return DOT_COLORS.every((color) => pattern.split(color).length - 1 === PATTERN_LENGTH / DOT_COLORS.length)
}
