/**
 * Schneeflocken-Schnitt (Haus 19): Ein rundes Blatt wird viermal gefaltet – halbiert, in
 * Drittel gelegt und noch einmal halbiert. Übrig bleibt ein schmaler Keil aus zwölf Lagen.
 * Was man aus ihm herausschneidet, fehlt beim Aufklappen zwölfmal: sechsmal gedreht und
 * jedes zweite Mal gespiegelt. Stücke, die danach an keiner Falz mehr hängen, fallen heraus.
 *
 * Drei Flocken kommen ans Fenster – an dasselbe Fenster, das man auf der Straße an Haus 19
 * sieht. Verlieren kann man nicht: Jeder Schnitt lässt sich zurücknehmen.
 *
 * Koordinaten der Flocke: Mitte (0, 0), Radius 1000, y nach unten. Winkel in Grad, im
 * Uhrzeigersinn ab „oben“ gemessen. Der Keil liegt symmetrisch um die Senkrechte (±15°).
 */

export const RADIUS = 1000
/** Halber Öffnungswinkel des gefalteten Keils. */
export const HALF_ANGLE = 15
/** So oft steckt der Keil in der aufgeklappten Flocke. */
export const COPIES = 12
/** So viele Flocken passen ans Fenster. */
export const FLAKE_COUNT = 3
/** Unter drei Schnitten ist eine Flocke noch etwas schlicht. */
export const MIN_CUTS = 3
/** Mindestens so viel vom Keil muss nach dem Aufklappen noch zusammenhängen. */
export const MIN_KEPT = 0.12
export const MAX_CUTS = 40
/** Kleinere Freihand-Formen gelten als versehentliches Tippen (Flocken-Einheiten²). */
export const MIN_CUT_AREA = 300
/** Halbe Größe der Stempelformen. */
export const STAMP_SIZE = 64

export type Point = readonly [number, number]
/** Ein Schnitt: geschlossenes Vieleck, flach gespeichert (x0, y0, x1, y1, …) in Keil-Koordinaten. */
export type Cut = number[]

const rad = (degrees: number) => (degrees * Math.PI) / 180
const round1 = (value: number) => Math.round(value * 10) / 10

/** Punkt auf dem Kreis: Winkel ab oben im Uhrzeigersinn. */
export function polar(angle: number, r: number = RADIUS): Point {
  return [r * Math.sin(rad(angle)), -r * Math.cos(rad(angle))]
}

/** SVG-Pfad eines Kreissektors von `from` bis `to` (Grad); 360° ergeben die volle Scheibe. */
export function sectorPath(from: number, to: number, r: number = RADIUS): string {
  const span = to - from
  if (span >= 360) return `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0Z`
  const [x0, y0] = polar(from, r)
  const [x1, y1] = polar(to, r)
  return `M0 0L${round1(x0)} ${round1(y0)}A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${round1(x1)} ${round1(y1)}Z`
}

/** Der Keil, so wie er beim Schneiden vor einem liegt. */
export const WEDGE_PATH = sectorPath(-HALF_ANGLE, HALF_ANGLE)
/** Die beiden Falzkanten des Keils – nach dem Aufklappen sieht man die Knicke im Papier. */
export const CREASE_PATH = (() => {
  const [lx, ly] = polar(-HALF_ANGLE)
  const [rx, ry] = polar(HALF_ANGLE)
  return `M0 0L${round1(lx)} ${round1(ly)}M0 0L${round1(rx)} ${round1(ry)}`
})()

/** Lage k der aufgeklappten Flocke: um k·30° gedreht, jede zweite gespiegelt. */
export const copyTurn = (k: number) => k * 2 * HALF_ANGLE
export const copyMirrored = (k: number) => k % 2 === 1
export const COPY_TRANSFORMS: readonly string[] = Array.from(
  { length: COPIES },
  (_, k) => `rotate(${copyTurn(k)})${copyMirrored(k) ? ' scale(-1 1)' : ''}`,
)

/* --------------------------------------------------------------------- Falten */

/** Ein Kreissektor als Winkelbereich [von, bis]. */
export type Sector = readonly [number, number]

export interface FoldStep {
  /** Die Falzlinie läuft durch die Mitte in diese Richtung (Grad ab oben). */
  line: number
  /** Dieser Teil des Papiers klappt über die Falz. */
  flap: Sector
  hint: string
}

/** Das unberührte Blatt: einmal rundherum, so gelegt, dass die erste Klappe glatt anschließt. */
export const PAPER: Sector = [-90, 270]

export const FOLDS: readonly FoldStep[] = [
  { line: 90, flap: [90, 270], hint: 'Falte das Blatt in der Mitte: Zieh die untere Hälfte nach oben.' },
  { line: -30, flap: [-90, -30], hint: 'Jetzt in Drittel legen: Klapp die linke Ecke herüber.' },
  { line: 30, flap: [30, 90], hint: 'Und die rechte Ecke obendrauf.' },
  { line: 0, flap: [0, 30], hint: 'Zum Schluss noch einmal in der Mitte falten.' },
]

/**
 * Nach allen Faltungen liegt der Keil bei −30° … 0°. Zum Schneiden wird er um diese 15°
 * aufgerichtet – dann zeigt er gerade nach oben.
 */
export const WEDGE_TURN = HALF_ANGLE

export const reflectAngle = (angle: number, line: number) => 2 * line - angle

export function reflectSector([a, b]: Sector, line: number): Sector {
  const p = reflectAngle(a, line)
  const q = reflectAngle(b, line)
  return [Math.min(p, q), Math.max(p, q)]
}

const EPS = 1e-6

/** Teilt die Lagen an der Falz: was liegen bleibt und was umklappt (noch ungespiegelt). */
export function splitLayers(layers: readonly Sector[], step: FoldStep): { rest: Sector[]; flap: Sector[] } {
  const [f0, f1] = step.flap
  const rest: Sector[] = []
  const flap: Sector[] = []
  for (const [a, b] of layers) {
    const inside: Sector = [Math.max(a, f0), Math.min(b, f1)]
    if (inside[1] - inside[0] > EPS) flap.push(inside)
    if (Math.min(b, f0) - a > EPS) rest.push([a, Math.min(b, f0)])
    if (b - Math.max(a, f1) > EPS) rest.push([Math.max(a, f1), b])
  }
  return { rest, flap }
}

/** Die Papierlagen nach `count` Faltungen. */
export function foldLayers(count: number): Sector[] {
  let layers: Sector[] = [PAPER]
  for (const step of FOLDS.slice(0, count)) {
    const { rest, flap } = splitLayers(layers, step)
    layers = [...rest, ...flap.map((sector) => reflectSector(sector, step.line))]
  }
  return layers
}

/** Liegt in Richtung `angle` (ab der Mitte) Papier? */
export function onPaper(angle: number, layers: readonly Sector[]): boolean {
  return layers.some(([a, b]) => [angle - 360, angle, angle + 360].some((x) => x >= a - EPS && x <= b + EPS))
}

/**
 * Wohin zieht man die Klappe? Von ihrer Mitte zur gespiegelten Stelle – in Flocken-Koordinaten
 * des Faltbretts (vor dem Aufrichten).
 */
export function flapPath(step: FoldStep): { from: Point; to: Point } {
  const middle = (step.flap[0] + step.flap[1]) / 2
  return { from: polar(middle, RADIUS * 0.55), to: polar(reflectAngle(middle, step.line), RADIUS * 0.55) }
}

/** Fortschritt einer Faltung (0 … 1), wenn man um `drag` gezogen hat. */
export function foldProgress(step: FoldStep, drag: Point): number {
  const { from, to } = flapPath(step)
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const t = (drag[0] * dx + drag[1] * dy) / (dx * dx + dy * dy)
  return Math.min(1, Math.max(0, t))
}

/**
 * Die Klappe während der Faltung: an der Falz zusammengestaucht und schließlich gespiegelt.
 * Von oben gesehen sieht das aus, als klappe das Papier um.
 */
export function foldTransform(line: number, progress: number): string {
  const angle = line - 90
  const squash = Math.cos(Math.PI * progress)
  return `rotate(${angle}) scale(1 ${round1(squash * 1000) / 1000}) rotate(${-angle})`
}

/* --------------------------------------------------------------------- Schneiden */

export function cutPoints(cut: Cut): Point[] {
  const points: Point[] = []
  for (let i = 0; i + 1 < cut.length; i += 2) points.push([cut[i], cut[i + 1]])
  return points
}

export function cutPath(cut: Cut): string {
  let d = ''
  for (let i = 0; i + 1 < cut.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${cut[i]} ${cut[i + 1]}`
  return `${d}Z`
}

/** Fläche eines Vielecks (mit Vorzeichen). */
export function polygonArea(points: readonly Point[]): number {
  let sum = 0
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    sum += points[j][0] * points[i][1] - points[i][0] * points[j][1]
  }
  return sum / 2
}

function distanceToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax
  const dy = by - ay
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Linie vereinfachen (Ramer–Douglas–Peucker): Punkte, die kaum etwas ändern, fallen weg. */
export function simplify(points: readonly Point[], epsilon: number): Point[] {
  if (points.length < 3) return [...points]
  let index = 0
  let farthest = 0
  const first = points[0]
  const last = points[points.length - 1]
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToSegment(points[i], first, last)
    if (distance > farthest) {
      farthest = distance
      index = i
    }
  }
  if (farthest <= epsilon) return [first, last]
  return [...simplify(points.slice(0, index + 1), epsilon).slice(0, -1), ...simplify(points.slice(index), epsilon)]
}

const LIMIT = 1500
const MAX_POINTS = 160
const clampCoordinate = (value: number) => Math.max(-LIMIT, Math.min(LIMIT, Math.round(value)))

/**
 * Aus einer Fingerspur wird ein Schnitt: Die Spur schließt sich von selbst, was sie umrandet,
 * fällt weg. Winzige Spuren (ein Tippen) ergeben keinen Schnitt.
 */
export function makeCut(trace: readonly Point[]): Cut | null {
  if (trace.length < 3) return null
  let epsilon = 3
  let points = simplify(trace, epsilon)
  while (points.length > MAX_POINTS) {
    epsilon *= 1.6
    points = simplify(trace, epsilon)
  }
  if (points.length < 3 || Math.abs(polygonArea(points)) < MIN_CUT_AREA) return null
  return points.flatMap(([x, y]) => [clampCoordinate(x), clampCoordinate(y)])
}

export type Stamp = 'circle' | 'triangle' | 'heart' | 'star'
export const STAMPS: readonly { id: Stamp; label: string }[] = [
  { id: 'circle', label: 'Kreis' },
  { id: 'triangle', label: 'Dreieck' },
  { id: 'heart', label: 'Herz' },
  { id: 'star', label: 'Stern' },
]

/** Umriss einer Stempelform um (0, 0), Spitze nach außen (oben). */
function stampOutline(stamp: Stamp): Point[] {
  switch (stamp) {
    case 'circle':
      return Array.from({ length: 20 }, (_, i) => polar((i / 20) * 360, 1))
    case 'triangle':
      return [polar(0, 1), polar(120, 1), polar(240, 1)]
    case 'star':
      return Array.from({ length: 10 }, (_, i) => polar(i * 36, i % 2 ? 0.45 : 1))
    case 'heart':
      return Array.from({ length: 28 }, (_, i) => {
        const t = (i / 28) * Math.PI * 2
        const x = 16 * Math.sin(t) ** 3
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
        // Herzspitze nach unten, Mitte etwas nach oben gerückt
        return [x / 16, -(y + 2.5) / 15] as Point
      })
  }
}

/** Ein Stempelschnitt mit Mittelpunkt (x, y). */
export function stampCut(stamp: Stamp, x: number, y: number, size: number = STAMP_SIZE): Cut {
  return stampOutline(stamp).flatMap(([px, py]) => [clampCoordinate(x + px * size), clampCoordinate(y + py * size)])
}

/** Liegt (x, y) im Schnitt? Nach der Nicht-Null-Regel – genauso füllt SVG den Schnitt aus. */
export function cutContains(cut: Cut, x: number, y: number): boolean {
  let winding = 0
  const n = cut.length >> 1
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const x0 = cut[2 * j]
    const y0 = cut[2 * j + 1]
    const x1 = cut[2 * i]
    const y1 = cut[2 * i + 1]
    const side = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)
    if (y0 <= y) {
      if (y1 > y && side > 0) winding++
    } else if (y1 <= y && side < 0) {
      winding--
    }
  }
  return winding !== 0
}

/* --------------------------------------------------------------------- Aufklappen */

/**
 * Der Keil als Raster: So lässt sich ausrechnen, welche Stücke nach dem Aufklappen noch
 * zusammenhängen. Ein Stück hält nur, wenn es an beiden Falzkanten hängt – dann ist es mit
 * seinen Spiegelbildern rundherum zu einem Ring verbunden. Hängt es nur an einer Kante oder
 * an gar keiner, fällt es heraus (als Paar bzw. einzeln).
 */
const CELL = 6
const COLS = Math.ceil((2 * RADIUS * Math.sin(rad(HALF_ANGLE))) / CELL) + 2
const ROWS = Math.ceil(RADIUS / CELL) + 1
const X0 = (-COLS * CELL) / 2
const Y0 = -ROWS * CELL
const cellX = (col: number) => X0 + (col + 0.5) * CELL
const cellY = (row: number) => Y0 + (row + 0.5) * CELL

const OUTSIDE = 0
const CUT = 1
const PAPER_CELL = 2

interface WedgeGrid {
  inside: Uint8Array
  left: Uint8Array
  right: Uint8Array
  total: number
}

let wedgeGrid: WedgeGrid | null = null

/** Welche Zellen zum Keil gehören und welche an seinen Falzkanten liegen (einmal berechnet). */
function grid(): WedgeGrid {
  if (wedgeGrid) return wedgeGrid
  const inside = new Uint8Array(COLS * ROWS)
  const left = new Uint8Array(COLS * ROWS)
  const right = new Uint8Array(COLS * ROWS)
  let total = 0
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = cellX(col)
      const y = cellY(row)
      const r = Math.hypot(x, y)
      const angle = (Math.atan2(x, -y) * 180) / Math.PI
      if (r > RADIUS || Math.abs(angle) > HALF_ANGLE) continue
      const index = row * COLS + col
      inside[index] = 1
      total++
      if (r * Math.sin(rad(angle + HALF_ANGLE)) < CELL) left[index] = 1
      if (r * Math.sin(rad(HALF_ANGLE - angle)) < CELL) right[index] = 1
    }
  }
  wedgeGrid = { inside, left, right, total }
  return wedgeGrid
}

export interface Analysis {
  /** Je Rasterzelle: 0 außerhalb des Keils, 1 weggeschnitten, 2 Papier. */
  cells: Uint8Array
  /** 'whole': Es bleibt eine Flocke. 'apart': Nichts hängt mehr an beiden Falzkanten. */
  status: 'whole' | 'apart'
  /** Anteil des Keils, der als Flocke zusammenhält (0 … 1). */
  kept: number
  /** Rechtecke über allem, was beim Aufklappen herausfällt (Keil-Koordinaten). */
  fallenPath: string
}

/** Ruft `visit` für jede Rasterzelle Papier auf, die im Schnitt liegt. */
function eachPaperCellIn(cells: Uint8Array, cut: Cut, visit: (index: number) => void): void {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i + 1 < cut.length; i += 2) {
    minX = Math.min(minX, cut[i])
    maxX = Math.max(maxX, cut[i])
    minY = Math.min(minY, cut[i + 1])
    maxY = Math.max(maxY, cut[i + 1])
  }
  const c0 = Math.max(0, Math.floor((minX - X0) / CELL))
  const c1 = Math.min(COLS - 1, Math.ceil((maxX - X0) / CELL))
  const r0 = Math.max(0, Math.floor((minY - Y0) / CELL))
  const r1 = Math.min(ROWS - 1, Math.ceil((maxY - Y0) / CELL))
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const index = row * COLS + col
      if (cells[index] === PAPER_CELL && cutContains(cut, cellX(col), cellY(row))) visit(index)
    }
  }
}

function rasterize(cuts: readonly Cut[]): Uint8Array {
  const { inside } = grid()
  const cells = new Uint8Array(inside.length)
  for (let i = 0; i < inside.length; i++) cells[i] = inside[i] ? PAPER_CELL : OUTSIDE
  for (const cut of cuts) {
    eachPaperCellIn(cells, cut, (index) => {
      cells[index] = CUT
    })
  }
  return cells
}

function computeAnalysis(cuts: readonly Cut[]): Analysis {
  const { left, right, total } = grid()
  const cells = rasterize(cuts)
  // Zusammenhängende Papierstücke (auch über Ecken) suchen
  const label = new Int32Array(cells.length).fill(-1)
  const pieces: { size: number; left: boolean; right: boolean }[] = []
  const queue = new Int32Array(cells.length)
  for (let start = 0; start < cells.length; start++) {
    if (cells[start] !== PAPER_CELL || label[start] !== -1) continue
    const piece = { size: 0, left: false, right: false }
    const id = pieces.length
    pieces.push(piece)
    let head = 0
    let tail = 0
    queue[tail++] = start
    label[start] = id
    while (head < tail) {
      const index = queue[head++]
      piece.size++
      if (left[index]) piece.left = true
      if (right[index]) piece.right = true
      const row = Math.floor(index / COLS)
      const col = index - row * COLS
      for (let dr = -1; dr <= 1; dr++) {
        const r = row + dr
        if (r < 0 || r >= ROWS) continue
        for (let dc = -1; dc <= 1; dc++) {
          const c = col + dc
          if (c < 0 || c >= COLS) continue
          const next = r * COLS + c
          if (cells[next] === PAPER_CELL && label[next] === -1) {
            label[next] = id
            queue[tail++] = next
          }
        }
      }
    }
  }

  let keep = -1
  pieces.forEach((piece, id) => {
    if (piece.left && piece.right && (keep === -1 || piece.size > pieces[keep].size)) keep = id
  })

  // Was herausfällt, als Rechtecke je Rasterzeile. Rings um ein herausfallendes Stück liegt nie
  // Papier, das hält (sonst hingen beide zusammen) – die Rechtecke dürfen also fast eine Zelle
  // überstehen, damit keine Säume bleiben. Zum Rand des Keils hin noch weiter: Dort ist nichts.
  const grow = CELL * 0.95
  const reach = (index: number, col: number) => (col < 0 || col >= COLS || cells[index] === OUTSIDE ? 2 * CELL : grow)
  let fallenPath = ''
  for (let row = 0; row < ROWS; row++) {
    let run = -1
    for (let col = 0; col <= COLS; col++) {
      const index = row * COLS + col
      const falls = col < COLS && cells[index] === PAPER_CELL && label[index] !== keep
      if (falls && run === -1) run = col
      if (!falls && run !== -1) {
        const left = reach(row * COLS + run - 1, run - 1)
        const right = reach(index, col)
        const width = round1((col - run) * CELL + left + right)
        fallenPath += `M${round1(X0 + run * CELL - left)} ${round1(Y0 + row * CELL - grow)}h${width}v${round1(CELL + 2 * grow)}h${-width}Z`
        run = -1
      }
    }
  }

  return {
    cells,
    status: keep === -1 ? 'apart' : 'whole',
    kept: keep === -1 ? 0 : pieces[keep].size / total,
    fallenPath,
  }
}

const cache = new Map<string, Analysis>()

/** Was beim Aufklappen passiert – für dieselben Schnitte nur einmal gerechnet. */
export function analyze(cuts: readonly Cut[]): Analysis {
  const key = JSON.stringify(cuts)
  const cached = cache.get(key)
  if (cached) return cached
  const analysis = computeAnalysis(cuts)
  if (cache.size >= 24) cache.delete(cache.keys().next().value!)
  cache.set(key, analysis)
  return analysis
}

/** Wie viele Rasterzellen Papier ein neuer Schnitt erwischen würde. */
export function paperInside(analysis: Analysis, cut: Cut): number {
  let count = 0
  eachPaperCellIn(analysis.cells, cut, () => {
    count++
  })
  return count
}

/** Trifft ein Schnitt überhaupt Papier? Sonst ging er daneben. */
export const hitsPaper = (analysis: Analysis, cut: Cut) => paperInside(analysis, cut) >= 2

export type StickCheck = 'ok' | 'fewCuts' | 'apart' | 'thin'

/** Darf die Flocke ans Fenster? */
export function stickCheck(cuts: readonly Cut[]): StickCheck {
  const analysis = analyze(cuts)
  if (analysis.status === 'apart') return 'apart'
  if (analysis.kept < MIN_KEPT) return 'thin'
  if (cuts.length < MIN_CUTS) return 'fewCuts'
  return 'ok'
}

/* --------------------------------------------------------------------- Papier & Fenster */

export type PaperId = 'white' | 'ice' | 'rose' | 'gold'

export const PAPERS: readonly { id: PaperId; label: string; color: string; shade: string }[] = [
  { id: 'white', label: 'Weißes Papier', color: '#fbfdff', shade: '#c9d5e2' },
  { id: 'ice', label: 'Eisblaues Papier', color: '#cfe7f8', shade: '#93b8d3' },
  { id: 'rose', label: 'Rosa Papier', color: '#f8d7e1', shade: '#d4a2b3' },
  { id: 'gold', label: 'Goldpapier', color: '#f3d283', shade: '#c79f45' },
]

export const paperById = (id: PaperId) => PAPERS.find((paper) => paper.id === id) ?? PAPERS[0]

/** Die Scheibe des Fensters von Haus 19 (Seitenverhältnis wie auf der Straße). */
export const GLASS = { width: 288, height: 468 }

/** Wo die drei Flocken kleben: Mitte, Radius und eine kleine Drehung (Scheiben-Koordinaten). */
export const SLOTS: readonly { x: number; y: number; r: number; turn: number }[] = [
  { x: 92, y: 118, r: 80, turn: 0 },
  { x: 206, y: 236, r: 68, turn: 8 },
  { x: 98, y: 344, r: 66, turn: -6 },
]

export const slotTransform = (slot: number) => {
  const { x, y, r, turn } = SLOTS[slot]
  return `translate(${x} ${y}) rotate(${turn}) scale(${r / RADIUS})`
}

/* --------------------------------------------------------------------- Spielstand */

export interface Flake {
  paper: PaperId
  cuts: Cut[]
}

/** Die Flocke, an der gerade gearbeitet wird. */
export interface Draft extends Flake {
  slot: number
  /** So viele Faltungen sind geschafft (0 … 4). */
  folds: number
}

export interface SnowflakeState {
  flakes: (Flake | null)[]
  draft: Draft | null
}

export const freshDraft = (slot: number, paper: PaperId = 'white'): Draft => ({ slot, paper, folds: 0, cuts: [] })

export const freshState = (): SnowflakeState => ({
  flakes: Array.from({ length: FLAKE_COUNT }, () => null),
  draft: freshDraft(0),
})

export const nextFreeSlot = (flakes: readonly (Flake | null)[]) => flakes.findIndex((flake) => flake === null)

/** Hängen alle Flocken am Fenster? */
export const isDecorated = (state: SnowflakeState) => state.flakes.every((flake) => flake !== null)

function restoreCut(value: unknown): Cut | null {
  if (!Array.isArray(value) || value.length < 6 || value.length > 2 * MAX_POINTS || value.length % 2 !== 0) return null
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  return value.map(clampCoordinate)
}

function restoreCuts(value: unknown): Cut[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_CUTS).map(restoreCut).filter((cut): cut is Cut => cut !== null)
}

const isPaper = (value: unknown): value is PaperId => PAPERS.some((paper) => paper.id === value)

/** Gemerkten Stand prüfen – nur Flocken, die wirklich ans Fenster dürften. */
export function restoreState(value: unknown): SnowflakeState {
  const v = value as Partial<Record<keyof SnowflakeState, unknown>> | null
  if (!v || typeof v !== 'object') return freshState()
  const saved = Array.isArray(v.flakes) ? v.flakes : []
  const flakes = Array.from({ length: FLAKE_COUNT }, (_, i): Flake | null => {
    const f = saved[i] as Partial<Record<keyof Flake, unknown>> | null | undefined
    if (!f || typeof f !== 'object' || !isPaper(f.paper)) return null
    const cuts = restoreCuts(f.cuts)
    return stickCheck(cuts) === 'ok' ? { paper: f.paper, cuts } : null
  })
  const d = v.draft as Partial<Record<keyof Draft, unknown>> | null | undefined
  let draft: Draft | null = null
  if (d && typeof d === 'object' && Number.isInteger(d.slot) && (d.slot as number) >= 0 && (d.slot as number) < FLAKE_COUNT) {
    const folds = Number.isInteger(d.folds) ? Math.max(0, Math.min(FOLDS.length, d.folds as number)) : 0
    draft = {
      slot: d.slot as number,
      paper: isPaper(d.paper) ? d.paper : 'white',
      folds,
      // Geschnitten wird erst am fertig gefalteten Keil.
      cuts: folds === FOLDS.length ? restoreCuts(d.cuts) : [],
    }
  }
  if (!draft && flakes.every((flake) => flake === null)) draft = freshDraft(0)
  return { flakes, draft }
}

/* --------------------------------------------------------------------- Für die Straße */

/** Eine Flocke als SVG-Text (Teil eines größeren Bildes); `id` muss im Bild eindeutig sein. */
export function flakeMarkup(id: string, flake: Flake, transform: string): string {
  const { fallenPath } = analyze(flake.cuts)
  const paper = paperById(flake.paper)
  const cuts = flake.cuts.map((cut) => `<path d="${cutPath(cut)}"/>`).join('')
  const copies = COPY_TRANSFORMS.map((t) => `<use href="#${id}-w" transform="${t}"/>`).join('')
  return (
    `<defs><mask id="${id}-m" maskUnits="userSpaceOnUse" x="-1100" y="-1100" width="2200" height="2200">` +
    `<rect x="-1100" y="-1100" width="2200" height="2200" fill="#fff"/>` +
    `<g fill="#000">${cuts}${fallenPath ? `<path d="${fallenPath}"/>` : ''}</g></mask>` +
    `<g id="${id}-w" mask="url(#${id}-m)"><path d="${WEDGE_PATH}"/>` +
    `<path d="${CREASE_PATH}" fill="none" stroke="#000" stroke-opacity="0.06" stroke-width="5"/></g></defs>` +
    `<g transform="${transform}">` +
    `<g fill="${paper.shade}" opacity="0.45" transform="translate(16 22)">${copies}</g>` +
    `<g fill="${paper.color}">${copies}</g></g>`
  )
}

/**
 * Das Fenster von Haus 19 mit allen Flocken – von der Straße aus gesehen. Die Flocken kleben
 * innen an der Scheibe, draußen erscheint ihre Anordnung deshalb seitenverkehrt.
 */
export function windowSvg(flakes: readonly (Flake | null)[]): string {
  const body = flakes
    .map((flake, slot) => (flake ? flakeMarkup(`f${slot}`, flake, slotTransform(slot)) : ''))
    .join('')
  const { width, height } = GLASS
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<g transform="translate(${width} 0) scale(-1 1)">${body}</g></svg>`
  )
}
