import { DYES, STEP, tufts } from './model.ts'
import type { Form, Haircut, Tuft } from './model.ts'

/*
 * Aus einer Frisur werden Haare: Jedes Büschel ist ein Pfad von der Wurzel aus, der sich je nach
 * Form biegt (glatt fällt, Gel steht, Locken kringeln sich, Zöpfe hängen gerade) und sich an
 * Kopf, Brille, Kragen, Bauch und Armen entlangschmiegt, statt hindurchzuwachsen. Entlang des
 * Pfads sitzen kleine „Haarbäusche“ – daraus bauen Spiel und Weihnachtsmarkt dieselben Haare.
 *
 * Alles in Kopf-Koordinaten: Mitte des Kopfes = 0, Santa schaut nach +z. Beim Weihnachtsmann auf
 * dem Markt (`buildStandingSanta`) liegt die Kopfmitte 0,66 m über dem Bauch. Ohne three, damit
 * auch Tests und die Straße es günstig nutzen können.
 */

type Vec = [number, number, number]

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const length = (a: Vec) => Math.hypot(a[0], a[1], a[2])
const scaled = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
function normalize(a: Vec, fallback: Vec = [0, -1, 0]): Vec {
  const l = length(a)
  return l < 1e-9 ? [...fallback] : [a[0] / l, a[1] / l, a[2] / l]
}

/** Dreht `a` um den Winkel `angle` auf `b` zu (beide Einheitsvektoren) – nie über `b` hinaus. */
export function rotateToward(a: Vec, b: Vec, angle: number): Vec {
  const between = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  if (between < 1e-9 || angle <= 0) return [...a]
  const turn = Math.min(angle, between)
  let axis = cross(a, b)
  if (length(axis) < 1e-6) axis = Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 0, 1])
  return rotate(a, normalize(axis), turn)
}

/** Rodrigues: dreht `v` um die Einheitsachse `axis`. */
function rotate(v: Vec, axis: Vec, angle: number): Vec {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const k = dot(axis, v) * (1 - c)
  const x = cross(axis, v)
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k]
}

// ------------------------------------------------------------------ Woran Haare nicht vorbeikommen

export interface Ellipsoid {
  kind: 'ellipsoid'
  center: Vec
  radii: Vec
  /** Um die x-Achse gekippt (Bogenmaß; positiv: vorn tiefer). */
  tilt?: number
}
export interface Capsule {
  kind: 'capsule'
  a: Vec
  b: Vec
  radius: number
}
/** Ein Ring (der Fellkragen): Mitte, Achse, Ring- und Wulstradius. */
export interface Ring {
  kind: 'ring'
  center: Vec
  axis: Vec
  radius: number
  tube: number
}
export type Collider = Ellipsoid | Capsule | Ring

/** Santas Kopfmitte über seiner Bauchmitte (wie in `buildStandingSanta`). */
export const SANTA_HEAD_Y = 0.66

const fromBody = (x: number, y: number, z: number): Vec => [x, y - SANTA_HEAD_Y, z]

/**
 * Kopf, Brille und Nase, Fellkragen, Bauch (mit Gürtel und Knopfleiste), Arme und Fäustlinge –
 * so wie der Weihnachtsmann auf dem Markt steht: links die Hand am Bauch, rechts erhoben.
 */
export const COLLIDERS: readonly Collider[] = (() => {
  const arm = (shoulder: Vec, hand: Vec): Collider[] => {
    const direction = normalize(sub(hand, shoulder))
    const wrist = add(hand, direction, -0.1)
    return [
      { kind: 'capsule', a: shoulder, b: wrist, radius: 0.14 },
      { kind: 'ellipsoid', center: hand, radii: [0.11, 0.125, 0.1] },
    ]
  }
  return [
    // Kopf; Brille und Nase
    { kind: 'ellipsoid', center: [0, 0, 0], radii: [0.21, 0.21, 0.2] },
    { kind: 'ellipsoid', center: [0, 0.01, 0.2], radii: [0.14, 0.075, 0.065] },
    // Fellkragen: ein nach vorn gekippter Ring (cuff an (0, 0,4, 0,02), Achse (0, 1, 0,15))
    { kind: 'ring', center: fromBody(0, 0.4, 0.02), axis: normalize([0, 1, 0.15]), radius: 0.2, tube: 0.075 },
    // Mantel, Knopfleiste aus Fell, Gürtel samt Schnalle
    { kind: 'ellipsoid', center: fromBody(0, 0, 0), radii: [0.43, 0.48, 0.4] },
    { kind: 'ellipsoid', center: fromBody(0, 0, 0), radii: [0.075, 0.48, 0.445] },
    { kind: 'ellipsoid', center: fromBody(0, -0.06, 0), radii: [0.44, 0.07, 0.445] },
    ...arm(fromBody(-0.33, 0.27, 0), fromBody(-0.5, -0.12, 0.16)),
    ...arm(fromBody(0.33, 0.27, 0), fromBody(0.62, 0.62, 0.08)),
  ]
})()

/** Abstand von `p` zur Oberfläche eines Körpers (negativ: drinnen). Für Ellipsoide eine gute Näherung. */
function distanceTo(collider: Collider, p: Vec): number {
  if (collider.kind === 'ellipsoid') {
    const tilt = collider.tilt ?? 0
    const c = Math.cos(tilt)
    const sn = Math.sin(tilt)
    const v = sub(p, collider.center)
    // In die Lage des Körpers drehen (positiv gekippt: vorn tiefer).
    const d: Vec = [v[0], v[1] * c + v[2] * sn, -v[1] * sn + v[2] * c]
    const r = collider.radii
    const k0 = Math.hypot(d[0] / r[0], d[1] / r[1], d[2] / r[2])
    const k1 = Math.hypot(d[0] / (r[0] * r[0]), d[1] / (r[1] * r[1]), d[2] / (r[2] * r[2]))
    return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1
  }
  if (collider.kind === 'ring') {
    const v = sub(p, collider.center)
    const along = dot(v, collider.axis)
    const spread = length(sub(v, scaled(collider.axis, along)))
    return Math.hypot(spread - collider.radius, along) - collider.tube
  }
  const ab = sub(collider.b, collider.a)
  const t = Math.min(1, Math.max(0, dot(sub(p, collider.a), ab) / dot(ab, ab)))
  return length(sub(p, add(collider.a, ab, t))) - collider.radius
}

/** Weiche Vereinigung: Wo zwei Körper aneinanderstoßen, entsteht eine Hohlkehle statt einer Kerbe. */
const BLEND = 0.07
function smoothMin(a: number, b: number): number {
  const h = Math.max(BLEND - Math.abs(a - b), 0) / BLEND
  return Math.min(a, b) - h * h * BLEND * 0.25
}

/**
 * Abstand zur Hülle aus allen Körpern – weich verschmolzen, damit Haare über Falten (zwischen Kinn,
 * Kragen und Bauch, an Schultern und Armen) hinweggleiten, statt darin hängen zu bleiben.
 * Draußen vor der Hülle ist man auch vor jedem einzelnen Körper.
 */
export function hullDistance(p: Vec): number {
  let field = Infinity
  for (const collider of COLLIDERS) field = field === Infinity ? distanceTo(collider, p) : smoothMin(field, distanceTo(collider, p))
  return field
}

function hullNormal(p: Vec): Vec {
  const e = 1e-4
  return normalize([
    hullDistance([p[0] + e, p[1], p[2]]) - hullDistance([p[0] - e, p[1], p[2]]),
    hullDistance([p[0], p[1] + e, p[2]]) - hullDistance([p[0], p[1] - e, p[2]]),
    hullDistance([p[0], p[1], p[2] + e]) - hullDistance([p[0], p[1], p[2] - e]),
  ], [0, 1, 0])
}

/**
 * Schiebt `p` aus der Hülle hinaus (mit `margin` Abstand). Liefert die neue Lage und die Richtung
 * nach außen an der Berührstelle (oder null, wenn nichts im Weg war).
 */
export function pushOut(p: Vec, margin: number): { point: Vec; normal: Vec | null } {
  let point: Vec = [...p]
  let normal: Vec | null = null
  for (let pass = 0; pass < 8; pass++) {
    const gap = hullDistance(point) - margin
    if (gap >= -1e-6) break
    normal = hullNormal(point)
    point = add(point, normal, -gap + 1e-5)
  }
  return { point, normal }
}

/** Wie weit ein Punkt höchstens in einem Körper steckt (> 0: drinnen; für Tests). */
export function deepestPenetration(p: readonly number[]): number {
  return Math.max(...COLLIDERS.map((collider) => -distanceTo(collider, [p[0], p[1], p[2]])))
}

// ------------------------------------------------------------------ Pfade

/** Wohin ein Büschel fällt, wenn es lang genug ist. */
function fallOf(tuft: Tuft): Vec {
  const n = tuft.normal as Vec
  if (tuft.zone === 'mustache') return normalize([Math.sign(n[0]) * 0.45, -1, 0.3])
  const h = normalize([n[0], 0, n[2]], [0, 0, -1])
  return normalize(add([0, -1, 0], h, tuft.zone === 'beard' ? 0.3 : 0.35))
}

/** Wie schnell sich ein Büschel zur Fallrichtung biegt (m). */
function bendOf(tuft: Tuft, form: Form): number {
  const base = tuft.zone === 'beard' ? 0.05 : tuft.zone === 'mustache' ? 0.06 : 0.04
  // Zöpfe hängen schnell gerade herunter, Gel neigt sich nur langsam.
  return form === 3 ? base / 2 : form === 1 ? base * 2.5 : base
}

/** So weit steht Gel gerade ab, bevor es sich (langsam) neigt. */
const GEL_STIFF = 0.2
/** Locken: Radius und Ganghöhe der Kringel; das Büschel wird dabei kürzer. */
const CURL_RADIUS = 0.02
const CURL_PITCH = 0.06
const CURL_SQUEEZE = 0.55
/** Gezwirbelter Schnurrbart: so eng rollt er sich ein. */
const TWIRL_RADIUS = 0.045

export interface TuftPath {
  /** Punkte bei s = k·STEP (k = 0 … volle Länge), je drei Zahlen. */
  points: Float32Array
  /** Richtung des Büschels an diesen Punkten. */
  tangents: Float32Array
}

const pathCache = new Map<number, TuftPath>()

/** Der Pfad eines Büschels in voller Länge – ein kürzeres ist genau der Anfang davon. */
export function tuftPath(id: number, form: Form): TuftPath {
  const key = id * 4 + form
  let path = pathCache.get(key)
  if (!path) {
    const tuft = tufts()[id]
    path = form === 2 ? curlPath(tuft) : flowPath(tuft, form)
    pathCache.set(key, path)
  }
  return path
}

/** Abstand zu Körpern: an der Wurzel null, nach 3 cm so viel, dass die Bäusche nicht eintauchen. */
function margin(tuft: Tuft, s: number): number {
  return tuft.width * 0.6 * Math.min(1, s / 0.03)
}

/**
 * Glatt, Gel und Zopf: Das Büschel startet senkrecht aus der Haut (Schnurrbart: zur Seite) und
 * neigt sich zur Fallrichtung. Trifft es auf etwas, gleitet es daran entlang.
 */
function flowPath(tuft: Tuft, form: Form): TuftPath {
  const count = tuft.grown + 1
  const points = new Float32Array(count * 3)
  const tangents = new Float32Array(count * 3)
  const fall = fallOf(tuft)
  const n = tuft.normal as Vec
  const sign = Math.sign(n[0]) || 1
  const start: Vec = tuft.zone === 'mustache' ? normalize([sign * 0.8, -0.45, 0.35]) : [...n]
  // Gezwirbelt: rollt sich um eine liegende Achse nach oben ein.
  const twirlAxis = normalize(cross(start, [0, 1, 0]), [1, 0, 0])
  const twirl = tuft.zone === 'mustache' && form === 2
  const lambda = bendOf(tuft, form)
  const ds = STEP / 2
  // `intended`: wohin das Büschel von sich aus wachsen will. Liegt es irgendwo an, gleitet es
  // daran entlang (der Anteil in den Körper hinein fällt weg) – ohne dabei seine eigentliche
  // Richtung zu vergessen. So findet ein Bart aus der Falte unter dem Kinn wieder heraus.
  let intended: Vec = [...start]
  let contact: Vec | null = null
  let p: Vec = [...(tuft.root as Vec)]
  let previous: Vec = [...p]
  points.set(p, 0)
  tangents.set(intended, 0)
  for (let k = 1; k < count; k++) {
    for (let half = 0; half < 2; half++) {
      const s = (k - 1) * STEP + half * ds
      if (twirl) {
        // Um start × oben gedreht, rollt er sich auf beiden Seiten nach oben ein.
        intended = rotate(start, twirlAxis, (s + ds) / TWIRL_RADIUS)
      } else if (!(form === 1 && s < GEL_STIFF)) {
        const between = Math.acos(Math.min(1, Math.max(-1, dot(intended, fall))))
        intended = rotateToward(intended, fall, between * (1 - Math.exp(-ds / lambda)))
      }
      let step = intended
      if (contact && dot(step, contact) < 0) step = normalize(sub(step, scaled(contact, dot(step, contact))), contact)
      const moved = pushOut(add(p, step, ds), margin(tuft, s + ds))
      contact = moved.normal
      p = moved.point
    }
    points.set(p, k * 3)
    tangents.set(normalize(sub(p, previous), intended), k * 3)
    previous = p
  }
  return { points, tangents }
}

/** Locken: um den glatten Pfad (gestaucht) kringelt sich das Büschel. */
function curlPath(tuft: Tuft): TuftPath {
  if (tuft.zone === 'mustache') return flowPath(tuft, 2)
  const axis = tuftPath(tuft.id, 0)
  const count = tuft.grown + 1
  const points = new Float32Array(count * 3)
  const tangents = new Float32Array(count * 3)
  const sample = (array: Float32Array, at: number): Vec => {
    const i = Math.min(count - 2, Math.floor(at))
    const f = at - i
    return [0, 1, 2].map((c) => array[i * 3 + c] * (1 - f) + array[(i + 1) * 3 + c] * f) as Vec
  }
  let previous: Vec = [...(tuft.root as Vec)]
  for (let k = 0; k < count; k++) {
    const s = k * STEP
    const center = sample(axis.points, k * CURL_SQUEEZE)
    const t = normalize(sample(axis.tangents, k * CURL_SQUEEZE))
    let u = cross([0, 1, 0], t)
    if (length(u) < 1e-3) u = cross([1, 0, 0], t)
    u = normalize(u)
    const v = cross(t, u)
    const radius = CURL_RADIUS * Math.min(1, s / 0.03)
    const angle = (2 * Math.PI * s) / CURL_PITCH
    let p = add(add(center, u, radius * Math.cos(angle)), v, radius * Math.sin(angle))
    if (k > 0) p = pushOut(p, margin(tuft, s)).point
    else p = [...(tuft.root as Vec)]
    points.set(p, k * 3)
    tangents.set(k === 0 ? t : normalize(sub(p, previous), t), k * 3)
    previous = p
  }
  return { points, tangents }
}

// ------------------------------------------------------------------ Haarbäusche

/** Ein Haarbausch: Lage, Richtung, Größe (quer, längs, quer) und Farbe (sRGB 0 … 1). */
export interface Puff {
  tuft: number
  /** Wie weit entlang des Büschels (m). */
  s: number
  position: Vec
  tangent: Vec
  scale: Vec
  color: Vec
  /** Die Spitze des Büschels – dort hängt Schmuck. */
  tip: boolean
}

/** Höchstens so viele Bäusche hat eine Frisur (alle Büschel als lange Zöpfe). */
export const MAX_PUFFS = tufts().reduce((sum, tuft) => sum + tuft.grown + 3, 0)

const ZOPF_TIE: Vec = hexRgb('#c8312b')

function hexRgb(hex: string): Vec {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

const dyeRgb = DYES.map((dye) => dye.colors.map(hexRgb))

function hsl(h: number, s: number, l: number): Vec {
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}

/** Kleiner, fester Zufall – gleiche Frisur, gleiche Schattierung. */
function hash(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Farbe eines Bauschs: Grundfarbe, zur Spitze hin heller, ein wenig Zufall. Muster wandern nie beim Schneiden. */
function puffColor(tuft: Tuft, dye: number, j: number, s: number): Vec {
  const pattern = DYES[dye]?.pattern
  const along = s / (tuft.grown * STEP)
  const base = pattern === 'rainbow' ? hsl((along * 0.85) % 1, 0.75, 0.58) : dyeRgb[dye][pattern === 'stripes' ? j % 2 : 0]
  const shade = 0.93 + 0.11 * along + (hash(tuft.id * 97 + j, 3) - 0.5) * 0.06
  return [Math.min(1, base[0] * shade), Math.min(1, base[1] * shade), Math.min(1, base[2] * shade)]
}

/** Seitliche Richtung quer zum Büschel (für Zopf-Zickzack und Locken). */
function sideOf(t: Vec): Vec {
  let u = cross([0, 1, 0], t)
  if (length(u) < 1e-3) u = cross([1, 0, 0], t)
  return normalize(u)
}

/**
 * Alle Haarbäusche einer Frisur – die eine Quelle für Spiel, Markt und das Antippen.
 * Kurzes Haar bekommt an der Wurzel einen flachen Bausch auf die Haut, damit ein Kurzhaarschnitt
 * nach Kurzhaarschnitt aussieht und nicht nach Tupfen.
 */
export function forEachPuff(h: Haircut, visit: (puff: Puff) => void): void {
  for (const tuft of tufts()) {
    const len = h.len[tuft.id]
    if (!(len > 0)) continue
    const form = h.form[tuft.id]
    const dye = h.dye[tuft.id]
    const path = tuftPath(tuft.id, form)
    const point = (k: number): Vec => [path.points[k * 3], path.points[k * 3 + 1], path.points[k * 3 + 2]]
    const tangent = (k: number): Vec => [path.tangents[k * 3], path.tangents[k * 3 + 1], path.tangents[k * 3 + 2]]
    const n = tuft.normal as Vec
    const full = tuft.grown * STEP
    const fill = 0.5 + 0.5 * Math.min(1, (len * STEP + 0.01) / 0.05)

    // Flacher Bausch auf der Haut
    const patch = tuft.width * 1.5
    visit({ tuft: tuft.id, s: 0, position: add(tuft.root as Vec, n, 0.004), tangent: [...n], scale: [patch, 0.012, patch], color: puffColor(tuft, dye, 0, 0), tip: false })

    const levels: number[] = []
    if (form === 3) for (let k = 0; k <= len; k++) levels.push(k)
    else {
      for (let k = 0; k < len; k += 2) levels.push(k)
      levels.push(len)
    }
    levels.forEach((k, j) => {
      const s = k * STEP
      let radius = tuft.width * (1 - (0.45 * s) / full) * fill
      if (form === 1) radius *= 1 - 0.75 * (s / (len * STEP))
      if (form === 3) radius *= 0.8
      radius = Math.max(radius, 0.004)
      let position = point(k)
      const t = tangent(k)
      if (k === 0) position = add(position, n, radius * 0.5)
      if (form === 3 && k > 0) position = add(position, sideOf(t), (j % 2 ? 1 : -1) * 0.01)
      visit({ tuft: tuft.id, s, position, tangent: t, scale: [radius, radius * (form === 3 ? 1.3 : 2.1), radius], color: puffColor(tuft, dye, j, s), tip: k === len })
    })
    if (form === 3 && len >= 3) {
      const tie = tuft.width * 0.55
      visit({ tuft: tuft.id, s: len * STEP, position: point(len), tangent: tangent(len), scale: [tie, tie * 0.7, tie], color: [...ZOPF_TIE], tip: false })
    }
  }
}

/** Die Spitze eines Büschels (Lage und Richtung) – dort hängt Schmuck. */
export function tipOf(h: Haircut, id: number): { position: Vec; tangent: Vec } {
  const path = tuftPath(id, h.form[id])
  const k = Math.max(0, Math.min(h.len[id], tufts()[id].grown))
  return {
    position: [path.points[k * 3], path.points[k * 3 + 1], path.points[k * 3 + 2]],
    tangent: [path.tangents[k * 3], path.tangents[k * 3 + 1], path.tangents[k * 3 + 2]],
  }
}
