import * as THREE from 'three'
import { createSolidMaterial } from '../../../scene/materials.ts'
import { createHairRig } from '../../../scene/santaHair.ts'
import type { HairRig } from '../../../scene/santaHair.ts'
import { buildStandingSanta, SANTA_HEAD_Y } from '../../../scene/sleigh.ts'
import { disposeScene } from '../chimney/nightStreet.ts'
import { BACK_WALL, buildChair, buildHookedHat, buildSalon, buildWallPole, createSignTexture, SANTA_BODY_Y } from './art.ts'
import { DECO_MIN, DYES, STEP, tufts } from './model.ts'
import type { Decoration, Haircut, Stage } from './model.ts'
import { COLLIDERS, forEachPuff, tipOf, tuftPath } from './strands.ts'

export type { Stage }

export interface BarberCallbacks {
  onStage(stage: Stage): void
}

export interface BarberOptions {
  startStage: Stage
  reducedMotion: boolean
}

/** Kopfmitte über dem Boden. */
const HEAD_Y = SANTA_BODY_Y + SANTA_HEAD_Y
/** Zwei Ansichten, zwischen denen der Zoom gleitet: ganzer Santa (mit Bart) und nah am Kopf. */
const FRAMES = [
  { y: -0.15, radius: 0.56 },
  { y: 0.02, radius: 0.3 },
] as const
const TILT_FRONT = 0.15
/** Für den Blick in den Spiegel weiter weg: ganzer Oberkörper samt Mütze in der Hand. */
const PROUD_ZOOM = -0.9
const TILT_TOP = 0.85
const INTRO_SECONDS = 3.2
const REVEAL_SECONDS = 4

const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** Was an einer Stelle auf dem Bildschirm liegt (CSS-Pixel im Canvas, `depth` = Abstand zur Kamera). */
interface Screen {
  x: number
  y: number
  depth: number
  visible: boolean
}

interface ScreenPuff extends Screen {
  tuft: number
  s: number
  radius: number
}

interface Particle {
  position: THREE.Vector3
  velocity: THREE.Vector3
  size: number
  resting: boolean
}

/**
 * Was Haare vor der Kamera verdeckt: derselbe Körper, an dem sie entlangfallen (Kopf, Brille und
 * Nase, Bauch, Arme und Fäustlinge – Kopf-Koordinaten), etwas kleiner, damit Haar, das auf ihm
 * liegt, nicht sich selbst verdeckt. Der Kragen liegt unter dem Bart und zählt nicht.
 */
type Occluder =
  | { kind: 'ellipsoid'; center: THREE.Vector3; radii: THREE.Vector3 }
  | { kind: 'capsule'; a: THREE.Vector3; b: THREE.Vector3; radius: number }

const OCCLUDERS: readonly Occluder[] = COLLIDERS.flatMap((collider): Occluder[] => {
  if (collider.kind === 'ellipsoid' && !collider.tilt) {
    return [{ kind: 'ellipsoid', center: new THREE.Vector3(...collider.center), radii: new THREE.Vector3(...collider.radii).multiplyScalar(0.95) }]
  }
  if (collider.kind === 'capsule') {
    return [{ kind: 'capsule', a: new THREE.Vector3(...collider.a), b: new THREE.Vector3(...collider.b), radius: collider.radius * 0.9 }]
  }
  return []
})

const closestA = new THREE.Vector3()
const closestB = new THREE.Vector3()
const segment = new THREE.Line3()
const axis = new THREE.Line3()

/** Schneidet die Strecke a→b (Kopf-Koordinaten) einen Körper, bevor sie b erreicht? */
export function occluded(a: THREE.Vector3, b: THREE.Vector3): boolean {
  for (const occluder of OCCLUDERS) {
    if (occluder.kind === 'capsule') {
      // Nächste Punkte zwischen Sichtlinie und Armachse – liegt die Sichtlinie vor dem Haar im Arm?
      segment.set(a, b)
      axis.set(occluder.a, occluder.b)
      closestOnSegments(segment, axis, closestA, closestB)
      if (closestA.distanceTo(closestB) < occluder.radius && closestA.distanceTo(b) > 0.02) return true
      continue
    }
    const { center, radii } = occluder
    const ox = (a.x - center.x) / radii.x
    const oy = (a.y - center.y) / radii.y
    const oz = (a.z - center.z) / radii.z
    const dx = (b.x - a.x) / radii.x
    const dy = (b.y - a.y) / radii.y
    const dz = (b.z - a.z) / radii.z
    const qa = dx * dx + dy * dy + dz * dz
    const qb = 2 * (ox * dx + oy * dy + oz * dz)
    const qc = ox * ox + oy * oy + oz * oz - 1
    const disc = qb * qb - 4 * qa * qc
    if (disc <= 0 || qa < 1e-12) continue
    const t = (-qb - Math.sqrt(disc)) / (2 * qa)
    if (t > 0 && t < 0.995) return true
  }
  return false
}

/** Nächste Punkte zweier Strecken (Ericson, „Real-Time Collision Detection“ 5.1.9). */
function closestOnSegments(p: THREE.Line3, q: THREE.Line3, onP: THREE.Vector3, onQ: THREE.Vector3): void {
  const d1 = p.delta(new THREE.Vector3())
  const d2 = q.delta(new THREE.Vector3())
  const r = new THREE.Vector3().subVectors(p.start, q.start)
  const a = d1.dot(d1)
  const e = d2.dot(d2)
  const f = d2.dot(r)
  let s = 0
  let t = 0
  if (a <= 1e-12 && e <= 1e-12) {
    onP.copy(p.start)
    onQ.copy(q.start)
    return
  }
  if (a <= 1e-12) {
    t = clamp01(f / e)
  } else {
    const c = d1.dot(r)
    if (e <= 1e-12) {
      s = clamp01(-c / a)
    } else {
      const b = d1.dot(d2)
      const denominator = a * e - b * b
      s = denominator > 1e-12 ? clamp01((b * f - c * e) / denominator) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = clamp01(-c / a)
      } else if (t > 1) {
        t = 1
        s = clamp01((b - c) / a)
      }
    }
  }
  onP.copy(p.start).addScaledVector(d1, s)
  onQ.copy(q.start).addScaledVector(d2, t)
}

/** Abstand von Punkt p zur Strecke a→b (2D) und wo auf der Strecke. */
function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq < 1e-9 ? 0 : clamp01(((px - ax) * dx + (py - ay) * dy) / lengthSq)
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

/** Schnittpunkt zweier Strecken (2D): Anteil u entlang der zweiten – oder null. */
function crossing(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number | null {
  const rx = bx - ax
  const ry = by - ay
  const sx = dx - cx
  const sy = dy - cy
  const denominator = rx * sy - ry * sx
  if (Math.abs(denominator) < 1e-9) return null
  const t = ((cx - ax) * sy - (cy - ay) * sx) / denominator
  const u = ((cx - ax) * ry - (cy - ay) * rx) / denominator
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? u : null
}

const PARTICLES = 160

/**
 * Barber Klaus in 3D: Santa sitzt im Friseurstuhl, der sich dreht; die Kamera bleibt stehen
 * (nur Zoom und Blick von oben). Das Antippen läuft über die Bildschirmlage der Haarbäusche –
 * was hinter Kopf oder Bauch liegt, zählt nicht.
 */
export class BarberScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 40)
  private readonly scene = new THREE.Scene()
  private readonly canvas: HTMLCanvasElement
  private readonly fade: HTMLElement
  private readonly haircut: () => Haircut
  private readonly callbacks: BarberCallbacks
  private readonly reducedMotion: boolean
  private readonly observer: ResizeObserver
  private readonly material = createSolidMaterial()
  private readonly chair = new THREE.Group()
  private readonly santa: THREE.Mesh
  private readonly plainBody: THREE.BufferGeometry
  private readonly proudBody: THREE.BufferGeometry
  private readonly hookedHat: THREE.Mesh
  private readonly poleStripes: THREE.Mesh
  private readonly rig: HairRig
  private readonly particles: THREE.InstancedMesh
  private readonly particleList: Particle[] = []
  private readonly textures: THREE.Texture[] = []
  private nextParticle = 0

  private stage: Stage
  private stageTime = 0
  private frameId = 0
  private last = 0
  private disposed = false
  private time = 0

  private yaw = 0
  private yawTarget = 0
  private zoom = 0
  private zoomTarget = 0
  private tilt = TILT_FRONT
  private tiltTarget = TILT_FRONT
  private revealFrom = 0
  private revealTo = 0

  // Bildschirmlage der Haare – neu berechnet, sobald sich Frisur oder Ansicht ändern.
  private version = 1
  private projected = 0
  private puffs: ScreenPuff[] = []
  private paths: (Screen & { s: number })[][] = []
  private bare: (Screen & { tuft: number })[] = []

  constructor(canvas: HTMLCanvasElement, fade: HTMLElement, haircut: () => Haircut, callbacks: BarberCallbacks, options: BarberOptions) {
    this.canvas = canvas
    this.fade = fade
    this.haircut = haircut
    this.callbacks = callbacks
    this.reducedMotion = options.reducedMotion
    this.stage = options.startStage
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1))

    this.scene.background = new THREE.Color('#3b2a22')
    this.scene.add(new THREE.HemisphereLight('#fff4e0', '#6a4a36', 1.5))
    const sun = new THREE.DirectionalLight('#fff1dc', 1.7)
    sun.position.set(-1.2, 3, 3)
    this.scene.add(sun)
    const rim = new THREE.DirectionalLight('#ffd8a8', 0.5)
    rim.position.set(2, 2, -2)
    this.scene.add(rim)

    this.scene.add(new THREE.Mesh(buildSalon(), this.material))
    const sign = this.texture(createSignTexture())
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: sign }))
    signMesh.position.set(0, 2.62, BACK_WALL + 0.09)
    this.scene.add(signMesh)
    const pole = buildWallPole()
    const poleGroup = new THREE.Group()
    poleGroup.position.set(0.98, 1.95, BACK_WALL + 0.2)
    poleGroup.add(new THREE.Mesh(pole.frame, this.material))
    this.poleStripes = new THREE.Mesh(pole.stripes, this.material)
    poleGroup.add(this.poleStripes)
    this.scene.add(poleGroup)
    this.hookedHat = new THREE.Mesh(buildHookedHat(), this.material)
    this.scene.add(this.hookedHat)

    // Stuhl mit Santa – dreht sich als Ganzes.
    this.chair.add(new THREE.Mesh(buildChair(), this.material))
    this.plainBody = buildStandingSanta({ classicHair: false, hat: 'none', pose: 'sitting' })
    this.proudBody = buildStandingSanta({ classicHair: false, hat: 'hand', pose: 'sitting' })
    this.santa = new THREE.Mesh(this.plainBody, this.material)
    this.santa.position.y = SANTA_BODY_Y
    this.chair.add(this.santa)
    this.rig = createHairRig(this.material, { detail: 1 })
    this.rig.group.position.set(0, SANTA_HEAD_Y, 0)
    this.santa.add(this.rig.group)
    this.scene.add(this.chair)

    // Abgeschnittene Haare, die zu Boden fallen
    const crumb = new THREE.IcosahedronGeometry(1, 0)
    crumb.setAttribute('normal', crumb.getAttribute('position').clone())
    this.particles = new THREE.InstancedMesh(crumb, new THREE.MeshLambertMaterial(), PARTICLES)
    const white = new THREE.Color(1, 1, 1)
    for (let i = 0; i < PARTICLES; i++) {
      this.particles.setColorAt(i, white)
      this.particles.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
      this.particleList.push({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), size: 0, resting: true })
    }
    this.particles.frustumCulled = false
    this.scene.add(this.particles)

    if (this.stage === 'intro') {
      this.yaw = Math.PI
      this.zoom = -0.6
    }
    if (this.stage === 'done') {
      this.showProud(true)
      this.zoom = PROUD_ZOOM
    }
    this.rig.set(this.haircut())

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
    this.frameId = requestAnimationFrame(this.tick)
    if (import.meta.env.DEV) Object.assign(window, { __barber: this })
    queueMicrotask(() => {
      if (!this.disposed) this.callbacks.onStage(this.stage)
    })
  }

  // --------------------------------------------------------------- Steuerung

  skipIntro(): void {
    if (this.stage !== 'intro') return
    this.yaw = this.yawTarget = 0
    this.zoom = this.zoomTarget
    this.version++
    this.setStage('play')
  }

  /** Frisur neu zeigen; abgeschnittene Stücke und herabgefallener Schmuck rieseln zu Boden. */
  refresh(changes: readonly { tuft: number; from: number }[] = [], dropped: readonly Decoration[] = []): void {
    const h = this.haircut()
    this.rig.set(h)
    this.version++
    if (this.reducedMotion) return
    this.santa.updateMatrixWorld(true)
    const toWorld = this.rig.group.matrixWorld
    const budget = 24
    let spawned = 0
    const color = new THREE.Color()
    for (const { tuft, from } of changes) {
      const to = h.len[tuft]
      if (!(to < from) || spawned >= budget) continue
      const path = tuftPath(tuft, h.form[tuft])
      const dye = DYES[h.dye[tuft]]
      color.set(dye.colors[0])
      const pieces = Math.min(budget - spawned, Math.max(1, Math.round((from - to) / 6)))
      for (let i = 0; i < pieces; i++) {
        const k = Math.round(to + ((from - to) * (i + 0.5)) / pieces)
        const p = new THREE.Vector3(path.points[k * 3], path.points[k * 3 + 1], path.points[k * 3 + 2]).applyMatrix4(toWorld)
        this.spawn(p, color, tufts()[tuft].width * 0.9)
        spawned++
      }
    }
    for (const deco of dropped) {
      const p = new THREE.Vector3(...tipOf(h, deco.tuft).position).applyMatrix4(toWorld)
      this.spawn(p, color.set(deco.kind === 'ballBlue' ? '#3f6fb5' : deco.kind === 'ballRed' || deco.kind === 'bow' || deco.kind === 'cane' ? '#d33b33' : deco.kind === 'heart' ? '#8a4f2a' : '#e8b04a'), 0.026)
    }
  }

  /** Den Stuhl drehen: in 45°-Schritten (Knöpfe, Tasten) … */
  turnStep(direction: 1 | -1): void {
    this.yawTarget = Math.round(this.yawTarget / (Math.PI / 4)) * (Math.PI / 4) + direction * (Math.PI / 4)
    if (this.reducedMotion) this.yaw = this.yawTarget
    this.version++
  }

  /** … oder stufenlos mit dem Finger. */
  turnBy(radians: number): void {
    this.yawTarget += radians
    this.yaw = this.yawTarget
    this.version++
  }

  /** Nach oben schauen bzw. kippen: 0 = von vorn, 1 = von oben. */
  tiltBy(amount: number): void {
    const t = clamp01((this.tiltTarget - TILT_FRONT) / (TILT_TOP - TILT_FRONT) + amount)
    this.tiltTarget = TILT_FRONT + t * (TILT_TOP - TILT_FRONT)
    this.tilt = this.tiltTarget
    this.version++
  }

  get topView(): boolean {
    return this.tiltTarget > (TILT_FRONT + TILT_TOP) / 2
  }

  setTopView(on: boolean): void {
    this.tiltTarget = on ? TILT_TOP : TILT_FRONT
    if (this.reducedMotion) this.tilt = this.tiltTarget
    this.version++
  }

  get zoomed(): boolean {
    return this.zoomTarget > 0.5
  }

  setZoom(t: number, immediate = false): void {
    this.zoomTarget = clamp01(t)
    if (immediate || this.reducedMotion) this.zoom = this.zoomTarget
    this.version++
  }

  zoomBy(amount: number): void {
    this.setZoom(this.zoomTarget + amount, true)
  }

  /** „Fertig – Spiegel her!“: Santa nimmt seine Mütze in die Hand und dreht sich einmal stolz im Stuhl. */
  reveal(): void {
    if (this.stage === 'reveal' || this.stage === 'done') return
    this.showProud(true)
    this.zoomTarget = 0
    this.tiltTarget = TILT_FRONT
    this.revealFrom = this.yaw
    // Mindestens eine ganze Drehung, und sie endet genau von vorn – ohne Ruck am Schluss.
    this.revealTo = Math.ceil((this.yaw + Math.PI * 2 - 1e-6) / (Math.PI * 2)) * Math.PI * 2
    this.flash()
    this.version++
    this.setStage('reveal')
  }

  /** „Weiterschneiden“: Mütze wieder an die Garderobe, zurück an die Arbeit. */
  backToPlay(): void {
    this.showProud(false)
    this.zoomTarget = 0
    this.tiltTarget = TILT_FRONT
    this.version++
    this.yaw = this.yawTarget = Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2
    this.setStage('play')
  }

  // ------------------------------------------------------------------ Antippen

  /** Wo ein Punkt im Canvas liegt (CSS-Pixel). */
  toCanvas(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  /** Schere: Welche Büschel kreuzt der Strich a→b – und wie weit von der Wurzel (m)? */
  slice(ax: number, ay: number, bx: number, by: number): { tuft: number; s: number }[] {
    this.project()
    const result: { tuft: number; s: number }[] = []
    this.paths.forEach((points, tuft) => {
      for (let k = 0; k + 1 < points.length; k++) {
        const p = points[k]
        const q = points[k + 1]
        if (!p.visible || !q.visible) continue
        const u = crossing(ax, ay, bx, by, p.x, p.y, q.x, q.y)
        if (u === null) continue
        result.push({ tuft, s: p.s + u * (q.s - p.s) })
        return
      }
    })
    return result
  }

  /** Rasierer, Kamm, Farbe: alle Büschel, deren sichtbare Bäusche der Pinsel streift. */
  brush(ax: number, ay: number, bx: number, by: number, radius: number, includeBare: boolean): number[] {
    this.project()
    const hit = new Set<number>()
    for (const puff of this.puffs) {
      if (!puff.visible || hit.has(puff.tuft)) continue
      if (segmentDistance(puff.x, puff.y, ax, ay, bx, by) < radius + puff.radius * 0.6) hit.add(puff.tuft)
    }
    if (includeBare) {
      for (const root of this.bare) {
        if (root.visible && segmentDistance(root.x, root.y, ax, ay, bx, by) < radius) hit.add(root.tuft)
      }
    }
    return [...hit]
  }

  /** Schmuck: die nächste sichtbare Haarspitze (lang genug) oder ein schon hängendes Schmuckstück. */
  tipAt(x: number, y: number, reach = 34): number | null {
    this.project()
    const h = this.haircut()
    const decorated = new Set(h.decos.map((deco) => deco.tuft))
    let best: number | null = null
    let bestDistance = reach
    for (const puff of this.puffs) {
      if (!puff.visible || puff.s !== h.len[puff.tuft] * STEP) continue
      if (h.len[puff.tuft] < DECO_MIN && !decorated.has(puff.tuft)) continue
      const distance = Math.hypot(puff.x - x, puff.y - y) - (decorated.has(puff.tuft) ? 6 : 0)
      if (distance < bestDistance) {
        bestDistance = distance
        best = puff.tuft
      }
    }
    return best
  }

  /** Bildschirmlage aller Haarbäusche, Pfadpunkte und kahlen Wurzeln (nur bei Änderungen). */
  private project(): void {
    if (this.projected === this.version) return
    this.projected = this.version
    this.updateCamera()
    // Der Stuhl wird sonst erst beim nächsten Bild gedreht – getroffen wird, was gerade zu sehen ist.
    this.chair.rotation.y = this.yaw
    this.chair.updateMatrixWorld(true)
    const toWorld = this.rig.group.matrixWorld
    const toLocal = toWorld.clone().invert()
    const eye = this.camera.position.clone().applyMatrix4(toLocal)
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    const pixelsPerMeter = height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))
    const local = new THREE.Vector3()
    const world = new THREE.Vector3()
    const screen = (x: number, y: number, z: number): Screen => {
      local.set(x, y, z)
      const visible = !occluded(eye, local)
      world.copy(local).applyMatrix4(toWorld)
      const depth = world.distanceTo(this.camera.position)
      world.project(this.camera)
      return { x: ((world.x + 1) / 2) * width, y: ((1 - world.y) / 2) * height, depth, visible: visible && world.z < 1 }
    }
    const h = this.haircut()
    this.puffs = []
    forEachPuff(h, (puff) => {
      const point = screen(puff.position[0], puff.position[1], puff.position[2])
      this.puffs.push({ ...point, tuft: puff.tuft, s: puff.s, radius: (puff.scale[0] * pixelsPerMeter) / Math.max(0.05, point.depth) })
    })
    this.paths = []
    this.bare = []
    for (const tuft of tufts()) {
      const len = h.len[tuft.id]
      if (len <= 0) {
        this.paths.push([])
        const [x, y, z] = tuft.root
        const [nx, ny, nz] = tuft.normal
        this.bare.push({ ...screen(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012), tuft: tuft.id })
        continue
      }
      const path = tuftPath(tuft.id, h.form[tuft.id])
      const points: (Screen & { s: number })[] = []
      for (let k = 0; k <= len; k++) {
        const lift = k === 0 ? 0.012 : 0
        const [nx, ny, nz] = tuft.normal
        points.push({ ...screen(path.points[k * 3] + nx * lift, path.points[k * 3 + 1] + ny * lift, path.points[k * 3 + 2] + nz * lift), s: k * STEP })
      }
      this.paths.push(points)
    }
  }

  // ------------------------------------------------------------------ Ablauf

  private setStage(stage: Stage): void {
    this.stage = stage
    this.stageTime = 0
    this.callbacks.onStage(stage)
  }

  private showProud(on: boolean): void {
    this.santa.geometry = on ? this.proudBody : this.plainBody
    this.hookedHat.visible = !on
  }

  private flash(): void {
    if (this.reducedMotion) return
    this.fade.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' })
  }

  private spawn(position: THREE.Vector3, color: THREE.Color, size: number): void {
    const i = this.nextParticle
    this.nextParticle = (i + 1) % PARTICLES
    const particle = this.particleList[i]
    particle.position.copy(position)
    const away = new THREE.Vector3(position.x, 0, position.z)
    if (away.lengthSq() < 1e-6) away.set(0, 0, 1)
    away.normalize()
    const jitter = (Math.sin(i * 12.9898) * 43758.5453) % 1
    particle.velocity.set(away.x * 0.5 + jitter * 0.2, 0.3, away.z * 0.5 - jitter * 0.2)
    particle.size = size
    particle.resting = false
    this.particles.setColorAt(i, color)
    this.particles.instanceColor!.needsUpdate = true
  }

  private readonly tick = (now: number) => {
    if (this.disposed) return
    this.frameId = requestAnimationFrame(this.tick)
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0)
    this.last = now
    this.time += dt
    this.stageTime += dt
    this.update(dt)
    this.renderer.render(this.scene, this.camera)
  }

  private update(dt: number): void {
    if (this.stage === 'intro') {
      const t = clamp01(this.stageTime / INTRO_SECONDS)
      const spin = clamp01((this.stageTime - 0.6) / 1.8)
      this.yaw = this.yawTarget = Math.PI * (1 - easeOutBack(spin))
      this.zoom = -0.6 + 0.6 * easeInOut(t)
      if (t >= 1) {
        this.zoom = 0
        this.setStage('play')
      }
    } else if (this.stage === 'reveal') {
      const t = clamp01(this.stageTime / (this.reducedMotion ? 0.6 : REVEAL_SECONDS))
      const k = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 3)
      this.zoom += (PROUD_ZOOM - this.zoom) * k
      this.tilt += (TILT_FRONT - this.tilt) * k
      this.yaw = this.yawTarget = this.reducedMotion ? this.revealTo : this.revealFrom + (this.revealTo - this.revealFrom) * easeInOut(t)
      if (t >= 1) {
        this.yaw = this.yawTarget = this.revealTo
        this.setStage('done')
      }
    } else {
      const k = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 10)
      const before = this.yaw + this.zoom + this.tilt
      this.yaw += (this.yawTarget - this.yaw) * k
      if (this.stage !== 'done') {
        this.zoom += (this.zoomTarget - this.zoom) * k
        this.tilt += (this.tiltTarget - this.tilt) * k
      } else {
        this.zoom += (PROUD_ZOOM - this.zoom) * k
        this.tilt += (TILT_FRONT - this.tilt) * k
      }
      if (Math.abs(this.yaw + this.zoom + this.tilt - before) > 1e-5) this.version++
    }
    this.chair.rotation.y = this.yaw
    if (!this.reducedMotion) this.poleStripes.rotation.y = this.time * 1.2
    this.updateCamera()
    this.updateParticles(dt)
  }

  private updateCamera(): void {
    const t = this.zoom
    const from = FRAMES[0]
    const to = FRAMES[1]
    // Herausgezoomt (Vorspann, Spiegel) schaut die Kamera auch etwas tiefer – bis zur Mütze in der Hand.
    const y = t >= 0 ? from.y + (to.y - from.y) * t : from.y + t * 0.25
    const radius = from.radius + (to.radius - from.radius) * t
    const vertical = THREE.MathUtils.degToRad(this.camera.fov)
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect)
    const distance = radius / Math.sin(Math.min(vertical, horizontal) / 2)
    const target = new THREE.Vector3(0, HEAD_Y + y, 0)
    this.camera.position.set(0, target.y + Math.sin(this.tilt) * distance, Math.cos(this.tilt) * distance)
    this.camera.lookAt(target)
    this.camera.updateMatrixWorld()
  }

  private updateParticles(dt: number): void {
    const matrix = new THREE.Matrix4()
    const quaternion = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    let moved = false
    this.particleList.forEach((particle, i) => {
      if (particle.resting || particle.size === 0) return
      particle.velocity.y -= 4 * dt
      particle.position.addScaledVector(particle.velocity, dt)
      if (particle.position.y <= particle.size) {
        particle.position.y = particle.size * 0.6
        particle.resting = true
      }
      scale.set(particle.size, particle.size * 0.8, particle.size)
      this.particles.setMatrixAt(i, matrix.compose(particle.position, quaternion, scale))
      moved = true
    })
    if (moved) this.particles.instanceMatrix.needsUpdate = true
  }

  private texture<T extends THREE.Texture>(texture: T): T {
    this.textures.push(texture)
    return texture
  }

  private resize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.version++
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.observer.disconnect()
    this.rig.dispose()
    this.particles.dispose()
    // Die gerade nicht gezeigte Santa-Geometrie hängt nicht in der Szene.
    for (const body of [this.plainBody, this.proudBody]) body.dispose()
    disposeScene(this.scene)
    for (const texture of this.textures) texture.dispose()
    this.renderer.dispose()
  }
}
