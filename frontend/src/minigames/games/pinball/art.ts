import * as THREE from 'three'
import { Batch } from '../../../scene/batch.ts'
import type { Paint } from '../../../scene/batch.ts'
import { col } from '../../../scene/palette.ts'
import {
  ARCH, BALL_R, BUMPER_R, BUMPERS, CHUTE_END, DRIFTS, FLIPPER, IGLOO, LANE, LANES, RAMP, RAMP_HALF, railAt, SLING,
  TARGET_HALF, TARGETS, TARGET_X, WALLS,
} from './table.ts'
import type { Vec2 } from './table.ts'

/*
 * Alles, was auf dem Tisch des Frostflippers zu sehen ist. Maße in Zentimetern.
 * Tisch (x, y, Höhe) → three.js (x, Höhe, −y).
 */

const SNOW = col('#f4f7ff')
const SNOW_BLUE = col('#c9d9f5')
const RED = col('#c9302c')
const RED_DARK = col('#7d1f27')
const CREAM = col('#fff3dc')
const GOLD = col('#f0b93a')
const COAL = col('#23242e')
const CARROT = col('#f08434')
const GREEN = col('#2f7a4c')
const GREEN_DARK = col('#1f5a3a')
const BROWN = col('#8c5730')
const GINGER = col('#b8733a')

const FONT = '"Fredoka Variable", "Fredoka", ui-rounded, system-ui, sans-serif'

export const at = (x: number, y: number, h = 0): THREE.Vector3 => new THREE.Vector3(x, h, -y)

// ------------------------------------------------------------------ Bausteine

interface Place {
  scale?: number | readonly [x: number, y: number, z: number]
  rotate?: readonly [x: number, y: number, z: number]
}

const SPHERE = new THREE.SphereGeometry(1, 24, 16)
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 24)
const CONE = new THREE.ConeGeometry(1, 1, 20)
const BOX = new THREE.BoxGeometry(1, 1, 1)
const RING = new THREE.TorusGeometry(1, 0.16, 10, 36)

/** Sammelt Formen mit Eckpunktfarben zu einer Geometrie. */
export class Kit {
  private readonly batch = new Batch()
  private readonly matrix = new THREE.Matrix4()

  add(geometry: THREE.BufferGeometry, paint: Paint, x = 0, y = 0, h = 0, { scale = 1, rotate }: Place = {}): this {
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale)
    const q = new THREE.Quaternion()
    if (rotate) q.setFromEuler(new THREE.Euler(...rotate))
    this.batch.add(geometry, this.matrix.compose(at(x, y, h), q, s), paint)
    return this
  }

  sphere(paint: Paint, x: number, y: number, h: number, r: number | readonly [number, number, number]): this {
    return this.add(SPHERE, paint, x, y, h, { scale: r })
  }

  /** Stehender Zylinder ab Höhe `h`. */
  post(paint: Paint, x: number, y: number, h: number, r: number, height: number): this {
    return this.add(CYLINDER, paint, x, y, h + height / 2, { scale: [r, height, r] })
  }

  cone(paint: Paint, x: number, y: number, h: number, r: number, height: number): this {
    return this.add(CONE, paint, x, y, h + height / 2, { scale: [r, height, r] })
  }

  box(paint: Paint, x: number, y: number, h: number, sx: number, sy: number, sh: number, rotate?: Place['rotate']): this {
    return this.add(BOX, paint, x, y, h, { scale: [sx, sh, sy], rotate })
  }

  build(): THREE.BufferGeometry {
    const geometry = this.batch.build('lit')
    geometry.deleteAttribute('aGrow')
    return geometry
  }
}

/** Platte mit Umriss in Tischkoordinaten, von Höhe `from` bis `to`, oben leicht gerundet. */
export function slab(shape: THREE.Shape, from: number, to: number, bevel = 0.15, curve = 24): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, to - from - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: 3, curveSegments: curve,
  })
  return geometry.translate(0, 0, from + bevel).rotateX(-Math.PI / 2)
}

function capsule(a: Vec2, b: Vec2, r: number): THREE.Shape {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
  const shape = new THREE.Shape()
  shape.absarc(b[0], b[1], r, angle - Math.PI / 2, angle + Math.PI / 2, false)
  shape.absarc(a[0], a[1], r, angle + Math.PI / 2, angle + Math.PI * 1.5, false)
  return shape
}

const polygon = (points: readonly Vec2[]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))

/** Zieht ein Profil (quer, hoch) an der Rodelbahn entlang. */
function sweep(from: number, to: number, profile: readonly Vec2[], step = 0.6): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const rings = Math.max(2, Math.ceil((to - from) / step) + 1)
  for (let i = 0; i < rings; i++) {
    const { p, n } = railAt(RAMP, from + ((to - from) * i) / (rings - 1))
    for (const [lat, h] of profile) positions.push(p[0] + n[0] * lat, p[2] + h, -(p[1] + n[1] * lat))
  }
  const m = profile.length
  for (let i = 0; i < rings - 1; i++) {
    for (let k = 0; k < m - 1; k++) {
      const a = i * m + k
      indices.push(a, a + 1, a + m, a + 1, a + m + 1, a + m)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function railTube(from: number, to: number, lat: number, h: number, r: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = []
  for (let s = from; s <= to + 0.01; s += 1.5) {
    const { p, n } = railAt(RAMP, s)
    points.push(at(p[0] + n[0] * lat, p[1] + n[1] * lat, p[2] + h))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, r, 8)
}

function canvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context) draw(context)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** Kleiner fester Zufall, damit das Bild jedes Mal gleich ist. */
function hash(i: number, salt = 0): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

function snowflakePath(c: CanvasRenderingContext2D, r: number): void {
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const [x, y] = [Math.cos(a), Math.sin(a)]
    c.moveTo(0, 0)
    c.lineTo(x * r, y * r)
    for (const [d, l] of [[0.45, 0.32], [0.72, 0.24]]) {
      for (const side of [-1, 1]) {
        const b = a + side * 1.0
        c.moveTo(x * r * d, y * r * d)
        c.lineTo(x * r * d + Math.cos(b) * r * l, y * r * d + Math.sin(b) * r * l)
      }
    }
  }
  c.stroke()
}

// ------------------------------------------------------------------ Spielfläche

const FIELD = { x0: -24, x1: 28, y0: -7, y1: 101 } as const
const FIELD_SCALE = 19

/** Die gemalte Spielfläche: ein zugefrorener See bei Nacht, am Ufer Schnee. */
export function createPlayfield(): { mesh: THREE.Mesh; texture: THREE.CanvasTexture } {
  const w = FIELD.x1 - FIELD.x0
  const h = FIELD.y1 - FIELD.y0
  const texture = canvasTexture(w * FIELD_SCALE, h * FIELD_SCALE, (c) => {
    c.setTransform(FIELD_SCALE, 0, 0, -FIELD_SCALE, -FIELD.x0 * FIELD_SCALE, FIELD.y1 * FIELD_SCALE)
    paintField(c)
  })
  texture.anisotropy = 8
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.3, metalness: 0, envMapIntensity: 0.45 })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), material)
  mesh.position.copy(at((FIELD.x0 + FIELD.x1) / 2, (FIELD.y0 + FIELD.y1) / 2, 0))
  mesh.receiveShadow = true
  return { mesh, texture }
}

function paintField(c: CanvasRenderingContext2D): void {
  const ice = c.createLinearGradient(0, 100, 0, 0)
  ice.addColorStop(0, '#14184a')
  ice.addColorStop(0.3, '#1d3478')
  ice.addColorStop(0.62, '#2767a8')
  ice.addColorStop(1, '#4fa3cf')
  c.fillStyle = ice
  c.fillRect(-24, -7, 52, 108)
  c.lineCap = 'round'
  c.lineJoin = 'round'

  // Nordlichter spiegeln sich oben im Eis
  for (const [y, color, bend] of [[78, '#4ff0b8', 5], [71, '#7a6cff', -6], [62, '#43c8ff', 4]] as const) {
    for (let k = 0; k < 7; k++) {
      c.strokeStyle = color
      c.globalAlpha = 0.045
      c.lineWidth = 9 - k * 1.2
      c.beginPath()
      c.moveTo(-24, y)
      c.bezierCurveTo(-10, y + bend * 2.4, 6, y - bend * 2.4, 24, y + bend)
      c.stroke()
    }
  }
  c.globalAlpha = 1

  // Sterne
  for (let i = 0; i < 150; i++) {
    const y = 58 + hash(i, 1) * 42
    c.globalAlpha = 0.25 + hash(i, 2) * 0.6
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(-23 + hash(i, 3) * 46, y, 0.05 + hash(i, 4) * 0.12, 0, 7)
    c.fill()
  }

  // Risse und Kufenspuren im Eis
  for (let i = 0; i < 26; i++) {
    c.strokeStyle = '#dff3ff'
    c.globalAlpha = 0.1 + hash(i, 5) * 0.16
    c.lineWidth = 0.05 + hash(i, 6) * 0.1
    const x = -22 + hash(i, 7) * 44
    const y = 4 + hash(i, 8) * 62
    c.beginPath()
    c.moveTo(x, y)
    if (i % 2) {
      const r = 3 + hash(i, 9) * 7
      c.arc(x, y, r, hash(i, 10) * 6, hash(i, 10) * 6 + 1.6)
    } else {
      let [px, py] = [x, y]
      for (let k = 0; k < 5; k++) {
        px += (hash(i * 9 + k, 11) - 0.5) * 5
        py += 1 + hash(i * 9 + k, 12) * 2.5
        c.lineTo(px, py)
      }
    }
    c.stroke()
  }
  // Große, zarte Schneeflocken
  c.strokeStyle = '#e8f6ff'
  for (const [x, y, r, a] of [[-18, 60, 3.2, 0.4], [14, 84, 3, 0.35], [-13, 88, 2.6, 0.35], [12.5, 38, 2.4, 0.35], [-3.2, 57, 2.5, 0.4], [-11.5, 36.5, 2, 0.35], [25.3, 40, 1.2, 0.5], [25.3, 26, 1.2, 0.5], [25.3, 54, 1.2, 0.5]] as const) {
    c.save()
    c.translate(x, y)
    c.rotate(x)
    c.globalAlpha = a
    c.lineWidth = r * 0.08
    snowflakePath(c, r)
    c.restore()
  }
  c.globalAlpha = 1

  // Schnee am Ufer
  c.fillStyle = '#eef4ff'
  const bank = (points: readonly Vec2[], seed: number) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.7)
      for (let k = 0; k <= n; k++) {
        c.beginPath()
        c.arc(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0.45 + hash(k + i * 50, seed) * 0.65, 0, 7)
        c.fill()
      }
    }
  }
  const arc: Vec2[] = Array.from({ length: 40 }, (_, i) => [ARCH.x + Math.cos((i / 39) * Math.PI) * 25.1, ARCH.y + Math.sin((i / 39) * Math.PI) * 25.1])
  bank(arc, 1)
  bank([[-23.2, 75], [-23.2, 14]], 2)
  bank([[23.2, 68], [23.2, 14]], 3)
  bank([[-23, 13.5], [-6.5, 3]], 4)
  bank([[23, 13.5], [6.5, 3]], 5)

  // Mond mit Rentierschlitten in der Mitte: der Kranz trägt später die fünf Kerzenlichter.
  const moon = c.createRadialGradient(-1.5, 35, 1, 0, 33, 7.6)
  moon.addColorStop(0, '#fffbe8')
  moon.addColorStop(0.7, '#ffe9b0')
  moon.addColorStop(1, '#f2c878')
  c.fillStyle = 'rgb(255 236 180 / 0.16)'
  c.beginPath()
  c.arc(0, 33, 9.4, 0, 7)
  c.fill()
  c.fillStyle = moon
  c.beginPath()
  c.arc(0, 33, 7.4, 0, 7)
  c.fill()
  c.strokeStyle = '#fff8e0'
  c.lineWidth = 0.35
  c.stroke()

  // Bahnen: helle Spuren zeigen, wohin sich ein Schuss lohnt.
  const lane = (points: readonly Vec2[], color: string, width: number) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(points[0][0], points[0][1])
    c.quadraticCurveTo(points[1][0], points[1][1], points[2][0], points[2][1])
    c.stroke()
  }
  c.globalAlpha = 0.2
  lane([[-8.4, 35], [-9.6, 41], [-10.3, 46]], '#bfe6ff', 5)
  lane([[3.6, 41], [4, 44], [IGLOO.x, 47]], '#c8ffdc', 4.5)
  lane([[-15.8, 46], [-19.5, 53], [-20.5, 62]], '#ffffff', 3.6)
  lane([[16, 36], [20, 41], [20.8, 56]], '#ffffff', 3)
  c.globalAlpha = 1

  // Schrift
  const text = (value: string, x: number, y: number, size: number, color: string, outline: string, angle = 0) => {
    c.save()
    c.translate(x, y)
    c.scale(1, -1)
    c.rotate(-angle)
    c.font = `700 ${size}px ${FONT}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = size * 0.22
    c.strokeStyle = outline
    c.strokeText(value, 0, 0)
    c.fillStyle = color
    c.fillText(value, 0, 0)
    c.restore()
  }
  // Schriftzug im Bogen über den Flipperfingern
  const title = 'Frostflipper'
  const widths = [...title].map((ch) => (/[ril]/.test(ch) ? 0.72 : /[tf]/.test(ch) ? 0.86 : 1.18))
  const total = widths.reduce((a, b) => a + b, 0)
  let run = 0
  ;[...title].forEach((ch, i) => {
    const u = (run + widths[i] / 2) / total - 0.5
    run += widths[i]
    text(ch, u * 18.4, 20.6 - u * u * 9, 2.7, '#fff6e6', '#a3262a', -u * 0.95)
  })
  LANES.forEach((x) => text('HO', x, 90.6, 2.1, '#ffffff', '#c9302c'))
  text('IGLU', IGLOO.x, 40.4, 1.5, '#e9fff1', '#1f5a3a')
  text('RODELBAHN', -14, 38.6, 1.25, '#eaf6ff', '#1d3f86', 0.12)
  text('GESCHENKE', 12.4, 53, 1.3, '#fff3cf', '#8a4b14', Math.PI / 2)
  text('ABSCHUSS', LANE.x, 17.5, 1.3, '#ffffff', '#1d3f86', Math.PI / 2)

  // Schneemann-Kreise
  for (const [x, y] of BUMPERS) {
    c.strokeStyle = 'rgb(255 255 255 / 0.55)'
    c.lineWidth = 0.28
    c.beginPath()
    c.arc(x, y, BUMPER_R + 1.5, 0, 7)
    c.stroke()
  }
}

/** Schattenriss des Rentierschlittens vor dem Mond, knapp über dem Eis. */
export function createSleighDecal(): { mesh: THREE.Mesh; texture: THREE.CanvasTexture } {
  const texture = canvasTexture(512, 256, (c) => {
    c.fillStyle = '#3a2a5c'
    c.strokeStyle = '#3a2a5c'
    c.lineCap = 'round'
    c.lineWidth = 7
    const deer = (x: number, y: number) => {
      c.beginPath()
      c.ellipse(x, y, 34, 15, -0.1, 0, 7)
      c.fill()
      c.beginPath()
      c.moveTo(x + 26, y - 6)
      c.lineTo(x + 46, y - 34)
      c.lineTo(x + 66, y - 28)
      c.lineTo(x + 40, y + 6)
      c.fill()
      for (const [dx, bend] of [[-24, -18], [-16, 10], [20, 22], [28, 34]]) {
        c.beginPath()
        c.moveTo(x + dx, y + 8)
        c.quadraticCurveTo(x + dx + bend * 0.2, y + 26, x + dx + bend, y + 42)
        c.stroke()
      }
      c.lineWidth = 4
      for (const lean of [-14, 4]) {
        c.beginPath()
        c.moveTo(x + 48, y - 34)
        c.quadraticCurveTo(x + 44 + lean, y - 48, x + 46 + lean, y - 66)
        c.moveTo(x + 45 + lean * 0.7, y - 50)
        c.lineTo(x + 58 + lean, y - 60)
        c.stroke()
      }
      c.lineWidth = 7
    }
    deer(385, 96)
    deer(270, 122)
    // Leine, Schlitten, Santa
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(130, 150)
    c.quadraticCurveTo(220, 140, 420, 92)
    c.stroke()
    c.beginPath()
    c.moveTo(34, 126)
    c.quadraticCurveTo(44, 190, 80, 188)
    c.lineTo(128, 184)
    c.quadraticCurveTo(156, 176, 150, 142)
    c.quadraticCurveTo(128, 160, 108, 156)
    c.quadraticCurveTo(62, 156, 34, 126)
    c.fill()
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(48, 208)
    c.lineTo(140, 204)
    c.quadraticCurveTo(168, 200, 164, 178)
    c.moveTo(74, 188)
    c.lineTo(72, 206)
    c.moveTo(120, 186)
    c.lineTo(122, 204)
    c.stroke()
    c.beginPath()
    c.ellipse(104, 134, 20, 26, 0, 0, 7)
    c.ellipse(108, 100, 13, 13, 0, 0, 7)
    c.fill()
    c.beginPath()
    c.moveTo(95, 96)
    c.lineTo(121, 94)
    c.lineTo(88, 70)
    c.fill()
    c.beginPath()
    c.arc(66, 134, 24, 0, 7)
    c.fill()
  })
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 5.7).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.4, depthWrite: false }),
  )
  mesh.position.copy(at(0.1, 33.4, 0.03))
  return { mesh, texture }
}

// ----------------------------------------------------------------- Einsätze (Lichter)

export type LightKey =
  | `lane${number}` | `present${number}` | `snowman${number}` | `candle${number}` | 'sled' | 'sled2' | 'igloo' | 'star' | 'save' | 'orbit0' | 'orbit1' | 'spinner'

interface Insert {
  key: LightKey
  x: number
  y: number
  r: number
  color: string
  shape: 'disc' | 'arrow' | 'ring' | 'star'
  angle?: number
}

export const CANDLE_COLORS = ['#ff6156', '#ffcb52', '#63b8ff', '#c58bff', '#5fdc8f'] as const

const INSERTS: readonly Insert[] = [
  ...LANES.map((x, i): Insert => ({ key: `lane${i}`, x, y: 86, r: 1.25, color: '#ff6156', shape: 'disc' })),
  ...TARGETS.map((y, i): Insert => ({ key: `present${i}`, x: TARGET_X - 2.6, y, r: 0.85, color: '#ffcb52', shape: 'arrow', angle: 0 })),
  ...BUMPERS.map(([x, y], i): Insert => ({ key: `snowman${i}`, x, y, r: BUMPER_R + 0.75, color: '#c58bff', shape: 'ring' })),
  { key: 'sled', x: -9.2, y: 39.6, r: 1.5, color: '#63b8ff', shape: 'arrow', angle: 1.78 },
  { key: 'sled2', x: -9.9, y: 43.4, r: 1.3, color: '#63b8ff', shape: 'arrow', angle: 1.76 },
  { key: 'igloo', x: IGLOO.x - 0.2, y: 43.6, r: 1.6, color: '#5fdc8f', shape: 'arrow', angle: Math.PI / 2 },
  { key: 'orbit0', x: -18.2, y: 50, r: 1.1, color: '#ffffff', shape: 'arrow', angle: 1.95 },
  { key: 'orbit1', x: 19.4, y: 38.6, r: 1, color: '#ffffff', shape: 'arrow', angle: 1.3 },
  { key: 'spinner', x: -20.6, y: 58.5, r: 0.9, color: '#ffffff', shape: 'star' },
  ...CANDLE_COLORS.map((color, i): Insert => {
    const a = Math.PI * (0.92 - i * 0.21)
    return { key: `candle${i}`, x: Math.cos(a) * 9.1, y: 33 + Math.sin(a) * 9.1, r: 1.05, color, shape: 'disc' }
  }),
  { key: 'star', x: 0, y: 27.9, r: 1.7, color: '#ffd84a', shape: 'star' },
  { key: 'save', x: 0, y: 11.5, r: 1.2, color: '#ff9d42', shape: 'disc' },
]

function insertOutline({ shape, r, angle = 0 }: Insert): { points: Vec2[]; hole?: number } {
  const turn = ([x, y]: Vec2): Vec2 => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]
  if (shape === 'arrow') return { points: ([[1.25, 0], [-0.1, 1.05], [-0.1, 0.45], [-1.1, 0.45], [-1.1, -0.45], [-0.1, -0.45], [-0.1, -1.05]] as Vec2[]).map(([x, y]) => turn([x * r, y * r])) }
  if (shape === 'star') {
    return { points: Array.from({ length: 10 }, (_, i): Vec2 => {
      const a = Math.PI / 2 + (i * Math.PI) / 5
      const d = i % 2 ? r * 0.48 : r
      return [Math.cos(a) * d, Math.sin(a) * d]
    }) }
  }
  return { points: Array.from({ length: 32 }, (_, i): Vec2 => [Math.cos((i / 32) * Math.PI * 2) * r, Math.sin((i / 32) * Math.PI * 2) * r]), hole: shape === 'ring' ? r - 0.65 : undefined }
}

/** Alle Lichter im Spielfeld in zwei Zeichenaufrufen: die Einsätze selbst und ihr Schein. */
export class Inserts {
  readonly group = new THREE.Group()
  private readonly ranges = new Map<LightKey, { from: number; to: number; glow: number; color: THREE.Color }>()
  private readonly levels = new Map<LightKey, number>()
  private readonly lamp: THREE.BufferAttribute
  private readonly glow: THREE.BufferAttribute
  private readonly texture: THREE.CanvasTexture

  constructor() {
    const positions: number[] = []
    const glowPositions: number[] = []
    const glowUvs: number[] = []
    const glowIndices: number[] = []
    const rims = new Kit()
    INSERTS.forEach((insert, i) => {
      const { points, hole } = insertOutline(insert)
      const shape = polygon(points)
      if (hole) shape.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true))
      const flat = new THREE.ShapeGeometry(shape, 32).toNonIndexed()
      const p = flat.getAttribute('position')
      const from = positions.length / 3
      for (let k = 0; k < p.count; k++) positions.push(insert.x + p.getX(k), 0.05, -(insert.y + p.getY(k)))
      flat.dispose()
      this.ranges.set(insert.key, { from, to: positions.length / 3, glow: i * 4, color: col(insert.color) })
      const g = insert.r * (insert.shape === 'ring' ? 1.7 : 2.7)
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        glowPositions.push(insert.x + dx * g, 0.09, -(insert.y + dy * g))
        glowUvs.push((dx + 1) / 2, (dy + 1) / 2)
      }
      glowIndices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
      if (insert.shape === 'disc') {
        rims.add(new THREE.TorusGeometry(insert.r + 0.06, 0.11, 6, 32).rotateX(Math.PI / 2), GOLD, insert.x, insert.y, 0.04)
      }
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    this.lamp = new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3)
    geometry.setAttribute('color', this.lamp)
    const halo = new THREE.BufferGeometry()
    halo.setAttribute('position', new THREE.Float32BufferAttribute(glowPositions, 3))
    halo.setAttribute('uv', new THREE.Float32BufferAttribute(glowUvs, 2))
    this.glow = new THREE.Float32BufferAttribute(new Float32Array(glowPositions.length), 3)
    halo.setAttribute('color', this.glow)
    halo.setIndex(glowIndices)
    this.texture = createGlowTexture()
    this.group.add(
      new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ vertexColors: true, map: this.texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
      new THREE.Mesh(rims.build(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.35 })),
    )
    for (const { key } of INSERTS) this.set(key, 0)
  }

  /** Helligkeit 0 … 1. */
  set(key: LightKey, level: number): void {
    const quantized = Math.round(level * 24) / 24
    if (this.levels.get(key) === quantized) return
    this.levels.set(key, quantized)
    const range = this.ranges.get(key)
    if (!range) return
    const k = 0.2 + quantized * 0.95
    const lift = quantized * 0.32
    for (let i = range.from; i < range.to; i++) {
      this.lamp.setXYZ(i, Math.min(1, range.color.r * k + lift), Math.min(1, range.color.g * k + lift), Math.min(1, range.color.b * k + lift))
    }
    const g = quantized * 0.75
    for (let i = range.glow; i < range.glow + 4; i++) this.glow.setXYZ(i, range.color.r * g, range.color.g * g, range.color.b * g)
    this.lamp.needsUpdate = true
    this.glow.needsUpdate = true
  }
}

export function createGlowTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgb(255 255 255 / 1)')
    g.addColorStop(0.35, 'rgb(255 255 255 / 0.42)')
    g.addColorStop(1, 'rgb(255 255 255 / 0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

// ------------------------------------------------------------------- Aufbauten

/** Unbewegliches aus Holz, Schnee und Lebkuchen (`matte`) sowie Lackiertes (`gloss`) und Metall. */
export function buildStatics(): { matte: THREE.BufferGeometry; gloss: THREE.BufferGeometry; metal: THREE.BufferGeometry } {
  const matte = new Kit()
  const gloss = new Kit()
  const metal = new Kit()

  // Wände: rote Leisten mit Schneehaube
  for (const w of WALLS) {
    if (w.kind === 'side' || w.kind === 'drift' || w.kind === 'apron' || w.kind === 'floor' || w.kind === 'igloo' || w.kind === 'ramp' || w.kind === 'sling') continue
    const divider = w.kind === 'divider'
    gloss.add(slab(capsule(w.a, w.b, w.r), 0, 2.2, 0.05, 8), divider ? CREAM : [RED_DARK, RED])
    if (divider) {
      for (let k = 0; k < 4; k++) gloss.box(RED, w.a[0], w.a[1] + 0.5 + k * 1.15, 1.2, w.r * 2.06, 0.5, 2.02)
    }
    matte.add(slab(capsule(w.a, w.b, w.r + 0.13), 2, 2.65, 0.25, 8), SNOW)
  }

  // Schneewehen und die verschneiten Ecken hinter dem Bogen
  for (const drift of DRIFTS) matte.add(slab(polygon(drift), 0, 3, 0.4), [SNOW_BLUE, SNOW])
  const corners = new THREE.Shape()
  corners.moveTo(-24.4, 74)
  corners.lineTo(-24.4, 102)
  corners.lineTo(28.4, 102)
  corners.lineTo(28.4, 74)
  corners.lineTo(ARCH.x + ARCH.r, 74)
  corners.lineTo(ARCH.x + ARCH.r, ARCH.y)
  corners.absarc(ARCH.x, ARCH.y, ARCH.r, 0, Math.PI, false)
  corners.lineTo(ARCH.x - ARCH.r, 74)
  matte.add(slab(corners, 0, 3.1, 0.3, 48), [SNOW_BLUE, SNOW])
  // Goldene Schiene am Bogen
  const arc = new THREE.TorusGeometry(ARCH.r + 0.1, 0.16, 8, 64, Math.PI).rotateX(-Math.PI / 2)
  metal.add(arc, GOLD, ARCH.x, ARCH.y, 2.3)

  // Tannen in den Ecken
  for (const [x, y, s] of [[-22, 98.5, 1.2], [-22.6, 93, 0.8], [-17.5, 99.8, 0.75], [26, 98.5, 1.25], [26.6, 92.6, 0.85], [21.5, 99.8, 0.8]] as const) fir(matte, x, y, 3, s)

  // Abdeckung über dem Abfluss: ein Schneehügel
  const apron = polygon([[-24.2, -3.8], [-24.2, 13.9], [-22.8, 13.5], [-6.6, 3.1], [-5.4, 1.3], [5.4, 1.3], [6.6, 3.1], [22.8, 13.5], [23.2, 13.5], [23.2, 6.6], [28.2, 6.6], [28.2, -3.8]])
  matte.add(slab(apron, 0.02, 2.7, 0.45), [SNOW_BLUE, SNOW])
  gingerbreadMan(matte, -16.4, 3.6, 2.75, 0.25)
  gingerbreadMan(matte, 16.4, 3.6, 2.75, -0.25)
  for (const [x, y, c] of [[-21.6, 0.6, RED], [-20.3, -1.1, GOLD], [21.4, 0.6, GREEN], [20.1, -1.1, GOLD], [-9.8, -0.6, GREEN], [9.8, -0.6, RED]] as const) {
    gloss.sphere(c, x, y, 3.3, 0.85)
    gloss.post(GOLD, x, y, 4.05, 0.22, 0.25)
  }

  // Schleudern: Lebkuchenplatte mit Zuckerguss, darauf ein Tännchen
  for (const side of [1, -1]) {
    const inner = SLING.map(([x, y]): Vec2 => [x * side, y])
    const cx = (inner[0][0] + inner[1][0] + inner[2][0]) / 3
    const cy = (inner[0][1] + inner[1][1] + inner[2][1]) / 3
    const plate = (k: number) => polygon(inner.map(([x, y]): Vec2 => [cx + (x - cx) * k, cy + (y - cy) * k]))
    matte.add(slab(plate(1.02), 2.05, 2.6, 0.18), GINGER)
    matte.add(slab(plate(0.78), 2.55, 2.78, 0.09), CREAM)
    fir(matte, cx - 0.3 * side, cy + 0.6, 2.75, 0.42)
    for (const [x, y] of inner) {
      gloss.post(CREAM, x, y, 0, 0.36, 2.6)
      gloss.sphere(RED, x, y, 2.85, 0.42)
    }
    // Rote Kugeln auf den Pfosten der Einlaufbahn
    gloss.sphere(GOLD, -19.6 * side, 32, 2.9, 0.5)
  }

  buildCabinet(gloss, matte, metal)
  return { matte: matte.build(), gloss: gloss.build(), metal: metal.build() }
}

function fir(kit: Kit, x: number, y: number, h: number, s: number): void {
  kit.post(BROWN, x, y, h, 0.35 * s, 1.2 * s)
  for (let tier = 0; tier < 3; tier++) {
    const r = (2.3 - tier * 0.55) * s
    const base = h + (0.9 + tier * 1.75) * s
    kit.cone([GREEN_DARK, GREEN], x, y, base, r, 2.9 * s)
    kit.cone(SNOW, x, y, base + 1.3 * s, r * 0.58, 1.66 * s)
  }
}

function gingerbreadMan(kit: Kit, x: number, y: number, h: number, turn: number): void {
  const limb = (ax: number, ay: number, bx: number, by: number, r: number) => slab(capsule([ax, ay], [bx, by], r), 0, 0.55, 0.16, 10)
  const place = { rotate: [0, turn, 0] as const }
  kit.add(limb(0, 2.1, 0, 2.12, 0.95), GINGER, x, y, h, place)
  kit.add(limb(0, 0.9, 0, -0.2, 0.78), GINGER, x, y, h, place)
  kit.add(limb(-1.5, 0.75, 1.5, 0.75, 0.42), GINGER, x, y, h, place)
  kit.add(limb(0, -0.2, -0.85, -1.7, 0.46), GINGER, x, y, h, place)
  kit.add(limb(0, -0.2, 0.85, -1.7, 0.46), GINGER, x, y, h, place)
  const dot = (dx: number, dy: number, r: number, paint: THREE.Color) => {
    kit.sphere(paint, x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn), h + 0.55, r)
  }
  dot(-0.32, 2.3, 0.12, COAL)
  dot(0.32, 2.3, 0.12, COAL)
  dot(0, 1.95, 0.1, RED)
  dot(0, 0.85, 0.15, CREAM)
  dot(0, 0.2, 0.15, CREAM)
  for (const side of [-1, 1]) {
    dot(side * 1.6, 0.75, 0.14, CREAM)
    dot(side * 0.85, -1.65, 0.14, CREAM)
  }
}

function buildCabinet(gloss: Kit, matte: Kit, metal: Kit): void {
  const rail = (x0: number, x1: number) => polygon([[x0, -5], [x1, -5], [x1, 103], [x0, 103]])
  for (const [x0, x1] of [[-27, -24.3], [28.3, 31]] as const) {
    gloss.add(slab(rail(x0, x1), -26, 4.2, 0.3), [RED_DARK, RED])
    matte.add(slab(rail(x0 + 0.25, x1 - 0.25), 4.05, 5, 0.42), SNOW)
  }
  gloss.add(slab(polygon([[-27, -7.6], [31, -7.6], [31, -3.6], [-27, -3.6]]), -26, 3.6, 0.4), [RED_DARK, RED])
  metal.add(slab(polygon([[-26.6, -7.2], [30.6, -7.2], [30.6, -3.9], [-26.6, -3.9]]), 3.5, 4.1, 0.25), GOLD)
  gloss.box(RED_DARK, 2, 49, -13.6, 57, 108, 25)
  // Rückwand mit Podest für das Dorf
  gloss.add(slab(polygon([[-27, 102], [31, 102], [31, 129], [-27, 129]]), -26, 3, 0.3), [RED_DARK, RED])
  matte.add(slab(polygon([[-26.6, 102.2], [30.6, 102.2], [30.6, 128.6], [-26.6, 128.6]]), 2.6, 4.4, 0.7), SNOW)
  for (const [x, y] of [[-25, -5], [29, -5], [-25, 124], [29, 124]] as const) metal.post(GOLD, x, y, -78, 1.5, 54)
  // Front: Münztür mit Schneeflocke, Startknöpfe
  gloss.box(COAL, 2, -7.7, -11, 15, 0.7, 14)
  metal.box(GOLD, -1.6, -8.1, -8.5, 3, 0.5, 5)
  metal.box(GOLD, 5.6, -8.1, -8.5, 3, 0.5, 5)
}

/** Fensterlose Kleinigkeit mit großer Wirkung: Lichterkette auf den Seitenleisten. */
export function railBulbs(): { x: number; y: number; h: number; color: string }[] {
  const colors = ['#ff6156', '#ffcb52', '#5fdc8f', '#63b8ff']
  return Array.from({ length: 40 }, (_, i) => ({
    x: i % 2 ? 29.65 : -25.65, y: -3 + Math.floor(i / 2) * 5.4, h: 5.25, color: colors[(Math.floor(i / 2) + (i % 2) * 2) % 4],
  }))
}

// ------------------------------------------------------------------- Rodelbahn

export function buildRamp(): { ice: THREE.BufferGeometry; matte: THREE.BufferGeometry; metal: THREE.BufferGeometry } {
  const w = RAMP_HALF + 0.3
  const ice = sweep(0, CHUTE_END, [[-w, 2.1], [-RAMP_HALF, 1.9], [-RAMP_HALF, 0.55], [-1.7, 0.08], [1.7, 0.08], [RAMP_HALF, 0.55], [RAMP_HALF, 1.9], [w, 2.1]])
  const matte = new Kit()
  for (const side of [-1, 1]) {
    // Schneeränder und Seitenwände
    matte.add(sweep(0, CHUTE_END, [[side * (w + 0.25), 1.7], [side * (w + 0.2), 2.35], [side * (w - 0.1), 2.55], [side * (RAMP_HALF - 0.12), 2.3], [side * (RAMP_HALF - 0.06), 1.75]]), SNOW)
    matte.add(sweep(0, CHUTE_END, [[side * w, -0.3], [side * (w + 0.12), 1.9]]), [SNOW_BLUE, SNOW])
    const { p, n } = railAt(RAMP, 0)
    matte.sphere(SNOW, p[0] + n[0] * side * w, p[1] + n[1] * side * w, 1.7, [0.55, 0.95, 0.55])
    matte.post([SNOW_BLUE, SNOW], p[0] + n[0] * side * w, p[1] + n[1] * side * w, 0, 0.34, 1.7)
  }
  const metal = new Kit()
  const end = RAMP.length
  for (const lat of [-0.85, 0.85]) metal.add(railTube(CHUTE_END - 1.5, end, lat, 0.02, 0.16), SNOW_BLUE)
  for (const lat of [-1.75, 1.75]) metal.add(railTube(CHUTE_END - 1.5, end - 0.5, lat, 1.5, 0.14), SNOW_BLUE)
  // Bügel halten die Drähte zusammen, Stützen tragen sie.
  for (let s = CHUTE_END + 1; s < end; s += 5.5) {
    const { p, n } = railAt(RAMP, s)
    const hoop = new THREE.TorusGeometry(1.75, 0.13, 6, 18, Math.PI).rotateZ(Math.PI)
    metal.add(hoop, SNOW_BLUE, p[0], p[1], p[2] + 1.6, { rotate: [0, Math.atan2(n[1], n[0]), 0] })
  }
  for (const s of [CHUTE_END - 2, CHUTE_END + 12, CHUTE_END + 24, end - 7]) {
    const { p, n } = railAt(RAMP, s)
    // Stützen nach außen, damit unter der Bahn Platz bleibt.
    const lat = s < CHUTE_END ? -w : s > end - 10 ? -2.1 : p[0] < -20 ? -1.8 : 0
    const [x, y] = [p[0] + n[0] * lat, p[1] + n[1] * lat]
    if (x > -23 && s > CHUTE_END) continue
    metal.post(SNOW_BLUE, x, y, 0, 0.22, p[2] + 0.4)
  }
  return { ice, matte: matte.build(), metal: metal.build() }
}

// ------------------------------------------------------------------------ Iglu

export function createIgloo(): { group: THREE.Group; glow: THREE.MeshBasicMaterial; textures: THREE.Texture[] } {
  const blocks = canvasTexture(512, 256, (c) => {
    c.fillStyle = '#eaf2ff'
    c.fillRect(0, 0, 512, 256)
    c.strokeStyle = '#7f9bd0'
    c.lineWidth = 6
    for (let row = 0; row < 6; row++) {
      c.beginPath()
      c.moveTo(0, row * 43)
      c.lineTo(512, row * 43)
      c.stroke()
      const n = row < 1 ? 4 : row < 2 ? 8 : 12
      for (let k = 0; k < n; k++) {
        const x = ((k + (row % 2) * 0.5) / n) * 512
        c.beginPath()
        c.moveTo(x, row * 43)
        c.lineTo(x, row * 43 + 43)
        c.stroke()
        c.fillStyle = `rgb(160 190 235 / ${0.04 + hash(row * 20 + k, 3) * 0.16})`
        c.fillRect(x, row * 43, 512 / n, 43)
      }
    }
  })
  const group = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({ map: blocks, roughness: 0.7 })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(IGLOO.r + 0.5, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), material)
  dome.scale.y = 0.95
  // Eingang: ein kurzer Tunnel zum Spieler hin
  const tunnel = new THREE.Shape()
  tunnel.absarc(0, 0, 3.35, 0, Math.PI, false)
  tunnel.lineTo(-2.7, 0)
  tunnel.absarc(0, 0, 2.7, Math.PI, 0, true)
  const arch = new THREE.ExtrudeGeometry(tunnel, { depth: 2.6, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 20 })
  const hood = new THREE.Mesh(arch, new THREE.MeshStandardMaterial({ color: '#dfeaff', roughness: 0.7 }))
  hood.position.z = 1.7
  const glow = new THREE.MeshBasicMaterial({ color: '#ffb45a' })
  const door = new THREE.Mesh(new THREE.CircleGeometry(2.72, 24, 0, Math.PI), glow)
  door.position.z = 4.2
  // Leicht nach hinten gekippt, damit man das Licht auch von oben sieht
  door.rotation.x = -0.5
  const rim = new Kit()
  // Bunte Lämpchen um den Eingang, oben eine Schneekuppe
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI
    rim.sphere(col(CANDLE_COLORS[i % 5]), Math.cos(a) * 3.05, -4.55, Math.max(0.3, Math.sin(a) * 3.05), 0.36)
  }
  rim.sphere(SNOW, 0, 0, 3.95, [2.2, 0.5, 2.2])
  // Warmer Schein fällt aus der Tür aufs Eis.
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: createGlowTexture(), color: '#ff9c3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  spill.position.set(0, 0.12, 5.4)
  group.add(dome, hood, door, spill, new THREE.Mesh(rim.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })))
  group.position.copy(at(IGLOO.x, IGLOO.y))
  for (const mesh of [dome, hood]) {
    mesh.castShadow = true
    mesh.receiveShadow = true
  }
  return { group, glow, textures: [blocks] }
}

// -------------------------------------------------------------- Bewegliche Teile

const SCARVES = ['#d2352f', '#2f8a53', '#2f6fd0']

/** Ein Schneemann-Bumper, Ursprung am Boden. */
export function buildSnowman(index: number): THREE.BufferGeometry {
  const kit = new Kit()
  const scarf = col(SCARVES[index % SCARVES.length])
  kit.post([SNOW_BLUE, SNOW], 0, 0, 0.9, BUMPER_R - 0.25, 1)
  kit.sphere(SNOW, 0, 0, 2.6, [BUMPER_R - 0.15, 2.1, BUMPER_R - 0.15])
  kit.sphere(SNOW, 0, 0, 5.6, [1.95, 1.8, 1.95])
  // Gesicht schaut zum Spieler (−y) und etwas nach oben
  for (const side of [-1, 1]) {
    kit.sphere(COAL, side * 0.62, -1.6, 6.25, 0.24)
    for (let k = 0; k < 2; k++) kit.sphere(COAL, side * (0.28 + k * 0.38), -1.78 + k * 0.1, 4.92 + k * 0.14, 0.13)
  }
  kit.add(CONE, CARROT, 0, -2.45, 5.75, { scale: [0.3, 1.5, 0.3], rotate: [Math.PI / 2, 0, 0] })
  for (const h of [2.4, 3.3]) kit.sphere(COAL, 0, -(h < 3 ? 2.95 : 2.6), h, 0.22)
  kit.add(RING, scarf, 0, 0, 4.25, { scale: [1.55, 1.55, 2.6], rotate: [Math.PI / 2, 0, 0] })
  kit.box(scarf, 1.05, -1.75, 3.4, 0.7, 0.3, 1.7, [0.35, 0, 0.12])
  // Zylinder
  kit.post(COAL, 0, 0.1, 6.95, 1.75, 0.22)
  kit.post(COAL, 0, 0.1, 7.1, 1.15, 1.6)
  kit.post(scarf, 0, 0.1, 7.15, 1.2, 0.4)
  return kit.build()
}

export function buildBumperRing(): THREE.BufferGeometry {
  return new THREE.TorusGeometry(BUMPER_R - 0.1, 0.36, 12, 40).rotateX(Math.PI / 2).translate(0, 0.75, 0)
}

const GIFTS = [['#c9302c', '#ffe08a'], ['#2f8a53', '#fff3dc'], ['#2f6fd0', '#ffe08a'], ['#8a4fc4', '#fff3dc']]

/** Geschenk zum Umwerfen, Ursprung am Boden in der Mitte der Trefferfläche. */
export function buildPresent(index: number): THREE.BufferGeometry {
  const kit = new Kit()
  const [paper, ribbon] = GIFTS[index % GIFTS.length].map(col)
  const w = TARGET_HALF * 2 + 0.35
  kit.box(paper, 0.2, 0, 1.75, 1.3, w, 3.4)
  kit.box(paper, 0.2, 0, 3.35, 1.55, w + 0.16, 0.6)
  kit.box(ribbon, 0.2, 0, 1.85, 1.42, 0.7, 3.66)
  kit.box(ribbon, 0.2, 0, 1.6, 1.36, w + 0.06, 0.55)
  for (const side of [-1, 1]) kit.add(SPHERE, ribbon, 0.2, side * 0.6, 4, { scale: [0.32, 0.36, 0.62], rotate: [side * -0.4, 0, 0] })
  kit.sphere(ribbon, 0.2, 0, 3.9, 0.3)
  return kit.build()
}

/** Flipperfinger, Drehpunkt im Ursprung, zeigt nach +x: rotes Gummi, obenauf Zuckerstangenstreifen. */
export function buildFlipper(): THREE.BufferGeometry {
  const outline = (grow: number) => {
    const { baseR, tipR, length } = FLIPPER
    const b = Math.acos((baseR - tipR) / length)
    const shape = new THREE.Shape()
    shape.absarc(0, 0, baseR + grow, b, Math.PI * 2 - b, false)
    shape.absarc(length, 0, tipR + grow, -b, b, false)
    return shape
  }
  const kit = new Kit()
  kit.add(slab(outline(0), 0.35, 1.9, 0.12), RED)
  kit.add(slab(outline(-0.24), 1.8, 2.15, 0.08), CREAM)
  for (let k = 0; k < 4; k++) {
    const x = 1.9 + k * 1.45
    const half = 1.0 - (x / FLIPPER.length) * 0.5
    kit.box(RED, x, 0, 2.13, 0.5, half * 1.75, 0.08, [0, 0.45, 0])
  }
  kit.post(GOLD, 0, 0, 2, 0.5, 0.42)
  kit.sphere(GOLD, 0, 0, 2.42, [0.5, 0.22, 0.5])
  return kit.build()
}

/** Abschuss: Zuckerstange mit Knauf, Ursprung an der Spitze. */
export function buildPlunger(): THREE.BufferGeometry {
  const kit = new Kit()
  const lying: Place['rotate'] = [Math.PI / 2, 0, 0]
  kit.add(CYLINDER, CREAM, 0, -8, 1.35, { scale: [0.42, 16, 0.42], rotate: lying })
  for (let k = 0; k < 8; k++) kit.add(CYLINDER, RED, 0, -1.6 - k * 1.9, 1.35, { scale: [0.45, 0.8, 0.45], rotate: lying })
  kit.add(CYLINDER, RED, 0, -0.35, 1.35, { scale: [1.05, 0.7, 1.05], rotate: lying })
  kit.sphere(RED, 0, -20, 1.35, 1.6)
  kit.add(CYLINDER, GOLD, 0, -18.2, 1.35, { scale: [0.9, 0.7, 0.9], rotate: lying })
  return kit.build()
}

/** Goldene Schneeflocke im Drehkreuz. */
export function createSpinnerTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 192, (c) => {
    c.fillStyle = '#a3262a'
    c.beginPath()
    c.roundRect(4, 4, 248, 184, 26)
    c.fill()
    c.strokeStyle = '#ffd98a'
    c.lineWidth = 9
    c.stroke()
    c.translate(128, 96)
    c.lineCap = 'round'
    c.lineWidth = 8
    snowflakePath(c, 70)
  })
}

/** Feine Gravur auf der Stahlkugel – daran sieht man, wie sie rollt. */
export function createBallTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (c) => {
    c.fillStyle = '#f2f5fb'
    c.fillRect(0, 0, 512, 256)
    c.strokeStyle = '#7f8db0'
    c.lineCap = 'round'
    for (const x of [64, 192, 320, 448]) {
      c.save()
      c.translate(x, 128)
      c.lineWidth = 5
      snowflakePath(c, 38)
      c.restore()
    }
    c.lineWidth = 4
    for (const y of [52, 204]) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(512, y)
      c.stroke()
    }
  })
}

export const BALL_GEOMETRY = (): THREE.BufferGeometry => new THREE.SphereGeometry(BALL_R, 32, 24)

// ------------------------------------------------------------------ Christbaum

/** Höhe des Baums auf dem Podest. */
export const TREE = { x: 2, y: 112, h: 4, height: 25 } as const

/** Wo die fünf Kerzen und der Stern sitzen (Tischkoordinaten). */
export const CANDLES: readonly [x: number, y: number, h: number][] = [
  [-5.2, -4.6, 8.2], [5, -4.8, 7.6], [-3.1, -4.2, 13.4], [3.5, -3.9, 13], [0.1, -2.9, 18],
].map(([x, y, h]) => [TREE.x + x, TREE.y + y, TREE.h + h])

export function buildTree(): THREE.BufferGeometry {
  const kit = new Kit()
  const { x, y, h } = TREE
  kit.post(BROWN, x, y, h, 1.2, 4)
  const tiers = [[8.4, 9, 3], [6.8, 8, 8], [5.1, 7.2, 12.6], [3.3, 6.4, 17]] as const
  for (const [r, height, base] of tiers) {
    kit.cone([GREEN_DARK, GREEN], x, y, h + base, r, height)
    kit.add(CONE, SNOW, x, y, h + base + height * 0.74, { scale: [r * 0.52, height * 0.54, r * 0.52] })
    // Kugeln an den Zweigspitzen
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + r
      kit.sphere([RED, GOLD, col('#63b8ff')][k % 3], x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93, h + base + 0.5, 0.55)
    }
  }
  CANDLES.forEach(([cx, cy, ch]) => {
    kit.post(CREAM, cx, cy, ch, 0.5, 2.4)
    kit.post(GOLD, cx, cy, ch - 0.25, 0.95, 0.3)
  })
  return kit.build()
}

export function buildStar(): THREE.BufferGeometry {
  const points = Array.from({ length: 10 }, (_, i): Vec2 => {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const d = i % 2 ? 1.05 : 2.3
    return [Math.cos(a) * d, Math.sin(a) * d]
  })
  return new THREE.ExtrudeGeometry(polygon(points), { depth: 0.3, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.4, bevelSegments: 1 }).translate(0, 0, -0.15)
}
