import { createRandom } from '../../../lib/rng.ts'
import type { Random } from '../../../lib/rng.ts'
import {
  ARCH, BALL_R as R, BUMPER_R, BUMPERS, DRAIN_Y, FLIPPER, GATE, IGLOO, LANE, LANE_Y, LANES, RAMP, RAMP_HALF, RAMP_TOP,
  railAt, SPINNER, SURFACES, TARGET_HALF, TARGET_X, TARGETS, TILT, WALLS,
} from './table.ts'
import type { Surface, Vec2 } from './table.ts'

/**
 * Flipperphysik in echten Maßen (Zentimeter, Sekunden, Kugelmasse = 1).
 *
 * - Die Kugel hat Geschwindigkeit und Drall. Zwischen Kugel und Spielfläche wirkt Gleitreibung, bis
 *   sie rollt – daraus ergibt sich von selbst, dass eine rollende Kugel nur mit 5/7 der Hangkraft beschleunigt
 *   und frisch geschossene Kugeln erst rutschen.
 * - Stöße haben Rückprall (bei harten Stößen weniger) und Reibung, die den Drall verändert.
 * - Flipperfinger sind Drehkörper mit Trägheit, angetrieben von einer Spule. Wie hart und wohin eine
 *   Kugel fliegt, hängt also davon ab, wo und wann sie den Finger trifft. Halten, stoppen, zupassen geht.
 * - Auf der Rodelbahn rollt sie als Perle auf einer Raumkurve und pendelt quer in der Rinne.
 *
 * Gerechnet wird in festen Schritten von 1/1500 s, unabhängig von der Bildrate.
 */

export const STEP = 1 / 1500
const G = 981
const G_SLOPE = G * Math.sin(TILT)
const G_NORMAL = G * Math.cos(TILT)
/** Gleitreibung auf der lackierten Spielfläche und Rollwiderstand. */
const FIELD_GRIP = 0.16
const ROLL_DRAG = 0.045
const MAX_SPEED = 620

const COIL_UP = 1750
const SPRING_DOWN = 900
const FLIPPER_MAX = 42
/** Trägheit eines Fingers samt Spulenkern (in Kugelmassen · cm²). */
const FLIPPER_INERTIA = 62
const FLIPPER_SURFACE: Surface = { bounce: 0.72, grip: 0.35 }

const SLING_KICK = 115
const BUMPER_KICK = 150
export const PLUNGER_MAX = 230
export const PLUNGER_MIN = 105
const HOLD_TIME = 1.25

export interface Ball {
  id: number
  x: number
  y: number
  /** Höhe der Kugelmitte über der Spielfläche. */
  z: number
  vx: number
  vy: number
  vz: number
  /** Drall (rad/s) um die drei Achsen. */
  wx: number
  wy: number
  wz: number
  state: 'table' | 'rail' | 'held'
  /** Auf der Rodelbahn: Weg, Tempo, seitlicher Versatz. */
  s: number
  vs: number
  lat: number
  vlat: number
  topped: boolean
  hold: number
  /** Wie lange die Kugel sich schon kaum bewegt. */
  idle: number
  /** In der Abschussbahn und noch nicht im Spiel. */
  inLane: boolean
  /** Sensoren, auf denen die Kugel gerade liegt (zählen erst beim nächsten Betreten wieder). */
  over: Set<string>
}

export type PhysicsEvent =
  | { type: 'bumper'; index: number; force: number }
  | { type: 'sling'; side: 0 | 1 }
  | { type: 'target'; index: number }
  | { type: 'lane'; index: number }
  | { type: 'spinner'; force: number }
  | { type: 'orbit'; side: 0 | 1 }
  | { type: 'inlane'; side: 0 | 1 }
  | { type: 'outlane'; side: 0 | 1 }
  | { type: 'rampEnter' }
  | { type: 'ramp' }
  | { type: 'igloo'; ball: number }
  | { type: 'eject' }
  | { type: 'launched' }
  | { type: 'drain'; ball: number }
  | { type: 'hit'; force: number; x: number; y: number }
  | { type: 'flipperHit'; force: number }

export interface Flipper {
  side: 0 | 1
  angle: number
  speed: number
  pressed: boolean
}

interface Sensor {
  key: string
  x: number
  y: number
  r: number
  fire(ball: Ball): PhysicsEvent | null
}

const SENSORS: readonly Sensor[] = [
  ...LANES.map((x, index): Sensor => ({ key: `lane${index}`, x, y: LANE_Y, r: 1.9, fire: () => ({ type: 'lane', index }) })),
  { key: 'in0', x: -17.3, y: 25, r: 1.7, fire: (b) => (b.vy < 0 ? { type: 'inlane', side: 0 } : null) },
  { key: 'in1', x: 17.3, y: 25, r: 1.7, fire: (b) => (b.vy < 0 ? { type: 'inlane', side: 1 } : null) },
  { key: 'out0', x: -21.2, y: 25, r: 1.7, fire: (b) => (b.vy < 0 ? { type: 'outlane', side: 0 } : null) },
  { key: 'out1', x: 21.2, y: 25, r: 1.7, fire: (b) => (b.vy < 0 ? { type: 'outlane', side: 1 } : null) },
  { key: 'orbit0', x: -20.5, y: 70.5, r: 2.2, fire: (b) => (b.vy > 25 ? { type: 'orbit', side: 0 } : null) },
  { key: 'orbit1', x: 20.7, y: 62, r: 2.2, fire: (b) => (b.vy > 25 ? { type: 'orbit', side: 1 } : null) },
]

export class PinballWorld {
  readonly balls: Ball[] = []
  readonly flippers: readonly [Flipper, Flipper] = [
    { side: 0, angle: FLIPPER.rest, speed: 0, pressed: false },
    { side: 1, angle: FLIPPER.rest, speed: 0, pressed: false },
  ]
  /** true = Geschenk steht noch. */
  readonly targets: boolean[] = TARGETS.map(() => true)
  /** Drehtempo und Winkel des Schneeflocken-Drehkreuzes. */
  readonly spinner = { angle: 0, speed: 0 }
  time = 0
  private events: PhysicsEvent[] = []
  private readonly random: Random
  private nextId = 1
  private lag = 0

  constructor(seed = 21) {
    this.random = createRandom(seed)
  }

  /** Neue Kugel auf den Abschuss legen. */
  feed(): Ball {
    const ball = this.spawn(LANE.x, LANE.floor + R + 0.01)
    ball.inLane = true
    return ball
  }

  /** Eine Kugel irgendwo ins Spiel bringen (Multiball, Tests). */
  spawn(x: number, y: number, vx = 0, vy = 0): Ball {
    const ball: Ball = {
      id: this.nextId++, x, y, z: R, vx, vy, vz: 0, wx: -vy / R, wy: vx / R, wz: 0, state: 'table',
      s: 0, vs: 0, lat: 0, vlat: 0, topped: false, hold: 0, idle: 0, inLane: false, over: new Set(),
    }
    this.balls.push(ball)
    return ball
  }

  /** Eine zusätzliche Kugel, die gleich aus dem Iglu kommt. */
  spawnInIgloo(delay: number): Ball {
    const ball = this.spawn(IGLOO.x, IGLOO.y)
    ball.state = 'held'
    ball.hold = delay
    return ball
  }

  remove(ball: Ball): void {
    const i = this.balls.indexOf(ball)
    if (i >= 0) this.balls.splice(i, 1)
  }

  press(side: 0 | 1, down: boolean): void {
    this.flippers[side].pressed = down
  }

  /** Liegt eine Kugel schussbereit vor dem Abschuss? */
  get waiting(): Ball | null {
    return this.balls.find((b) => b.inLane && b.y < LANE.floor + R + 1.2 && Math.abs(b.vy) < 12) ?? null
  }

  /** Abschuss mit Kraft 0 … 1. */
  launch(power: number): boolean {
    const ball = this.waiting
    if (!ball) return false
    const p = Math.min(1, Math.max(0, power))
    // Kein Federzug ist genau wie der andere.
    ball.vy = (PLUNGER_MIN + (PLUNGER_MAX - PLUNGER_MIN) * p) * this.random.range(0.988, 1.012)
    ball.vx = this.random.range(-1.5, 1.5)
    this.events.push({ type: 'launched' })
    return true
  }

  /** Am Tisch rütteln. */
  nudge(dx: number, dy: number): void {
    for (const ball of this.balls) {
      if (ball.state !== 'table' || ball.inLane) continue
      ball.vx += dx * this.random.range(0.8, 1.2)
      ball.vy += dy * this.random.range(0.8, 1.2)
      ball.idle = 0
    }
  }

  resetTargets(): void {
    this.targets.fill(true)
  }

  /** Rechnet `dt` Sekunden weiter und liefert, was dabei passiert ist. */
  advance(dt: number): PhysicsEvent[] {
    this.lag += dt
    while (this.lag >= STEP) {
      this.lag -= STEP
      this.step()
    }
    const events = this.events
    this.events = []
    return events
  }

  // --------------------------------------------------------------- ein Schritt

  private step(): void {
    this.time += STEP
    for (const flipper of this.flippers) this.stepFlipper(flipper)
    this.stepSpinner()
    for (const ball of [...this.balls]) {
      if (ball.state === 'held') this.stepHeld(ball)
      else if (ball.state === 'rail') this.stepRail(ball)
      else this.stepTable(ball)
    }
    this.collideBalls()
  }

  private stepFlipper(f: Flipper): void {
    f.speed += (f.pressed ? COIL_UP : -SPRING_DOWN) * STEP
    f.speed = Math.min(FLIPPER_MAX, Math.max(-FLIPPER_MAX, f.speed))
    f.angle += f.speed * STEP
    if (f.angle >= FLIPPER.up) {
      f.angle = FLIPPER.up
      if (f.speed > 0) f.speed = 0
    } else if (f.angle <= FLIPPER.rest) {
      f.angle = FLIPPER.rest
      if (f.speed < 0) f.speed = 0
    }
  }

  private stepSpinner(): void {
    const s = this.spinner
    if (Math.abs(s.speed) < 0.5) {
      // Pendelt in die Ruhelage zurück.
      s.speed = 0
      s.angle += (Math.round(s.angle / Math.PI) * Math.PI - s.angle) * STEP * 6
      return
    }
    const before = Math.floor(s.angle / Math.PI + 0.5)
    s.angle += s.speed * STEP
    s.speed *= 1 - 0.9 * STEP
    s.speed -= Math.sign(s.speed) * 3 * STEP
    if (Math.floor(s.angle / Math.PI + 0.5) !== before) this.events.push({ type: 'spinner', force: Math.abs(s.speed) })
  }

  private stepHeld(b: Ball): void {
    b.hold -= STEP
    if (b.hold > 0) return
    // Der Ausgang muss frei sein, sonst wartet sie noch einen Moment.
    if (this.balls.some((o) => o !== b && o.state === 'table' && Math.hypot(o.x - b.x, o.y - b.y) < 6)) {
      b.hold = 0.2
      return
    }
    b.state = 'table'
    b.x = IGLOO.x
    b.y = IGLOO.y - 1.7
    b.z = R
    b.vx = this.random.range(-9, 14)
    b.vy = -this.random.range(62, 78)
    b.vz = 0
    b.over.add('igloo')
    this.events.push({ type: 'eject' })
  }

  private stepRail(b: Ball): void {
    const at = railAt(RAMP, b.s)
    // Hangabtrieb entlang der Bahn; der Faktor 5/7 steckt die Energie der Drehung ein.
    b.vs -= (5 / 7) * (G_NORMAL * at.t[2] + G_SLOPE * at.t[1]) * STEP
    b.vs -= b.vs * 0.12 * STEP + Math.sign(b.vs) * 5 * STEP
    b.s += b.vs * STEP
    // Quer pendelt sie in der Rinne, in der Kurve drückt die Fliehkraft nach außen.
    b.vlat += (-320 * b.lat - 5 * b.vlat - b.vs * b.vs * at.k) * STEP
    b.lat += b.vlat * STEP
    const limit = b.s > RAMP_TOP - 6 ? 0.5 : RAMP_HALF - R
    if (Math.abs(b.lat) > limit) {
      b.lat = Math.sign(b.lat) * limit
      if (b.vlat * b.lat > 0) b.vlat *= -0.3
    }
    const now = railAt(RAMP, b.s)
    b.x = now.p[0] + now.n[0] * b.lat
    b.y = now.p[1] + now.n[1] * b.lat
    b.z = now.p[2] + R
    b.vx = now.t[0] * b.vs + now.n[0] * b.vlat
    b.vy = now.t[1] * b.vs + now.n[1] * b.vlat
    b.wx = -b.vy / R
    b.wy = b.vx / R
    if (!b.topped && b.s >= RAMP_TOP) {
      b.topped = true
      this.events.push({ type: 'ramp' })
    }
    if (b.s <= 0) {
      // Zu wenig Schwung: rollt vorn wieder heraus.
      b.state = 'table'
      b.z = R
      b.vz = 0
      b.over.add('ramp')
    } else if (b.s >= RAMP.length) {
      b.state = 'table'
      b.vz = now.t[2] * b.vs
    }
  }

  private stepTable(b: Ball): void {
    b.vy -= G_SLOPE * STEP
    if (b.z > R || b.vz > 0) {
      b.vz -= G_NORMAL * STEP
      b.z += b.vz * STEP
      if (b.z <= R) {
        b.z = R
        if (b.vz < -25) this.events.push({ type: 'hit', force: -b.vz, x: b.x, y: b.y })
        b.vz = b.vz < -18 ? -b.vz * 0.35 : 0
      }
    } else {
      this.rollOnField(b)
    }
    const speed = Math.hypot(b.vx, b.vy)
    if (speed > MAX_SPEED) {
      b.vx *= MAX_SPEED / speed
      b.vy *= MAX_SPEED / speed
    }
    b.x += b.vx * STEP
    b.y += b.vy * STEP

    this.collideWalls(b)
    this.collideArch(b)
    this.collideGate(b)
    this.collideTargets(b)
    this.collideBumpers(b)
    for (const flipper of this.flippers) this.collideFlipper(b, flipper)
    this.sense(b)
    this.unstick(b, speed)

    if (b.y < DRAIN_Y && !b.inLane) {
      this.remove(b)
      this.events.push({ type: 'drain', ball: b.id })
    }
  }

  /** Reibung zwischen Kugel und Spielfläche: erst rutschen, dann rollen. */
  private rollOnField(b: Ball): void {
    const sx = b.vx - R * b.wy
    const sy = b.vy + R * b.wx
    const slip = Math.hypot(sx, sy)
    if (slip > 1e-6) {
      const dv = Math.min(FIELD_GRIP * G_NORMAL * STEP, slip / 3.5)
      const ax = (-sx / slip) * dv
      const ay = (-sy / slip) * dv
      b.vx += ax
      b.vy += ay
      b.wx += (2.5 * ay) / R
      b.wy -= (2.5 * ax) / R
    }
    const drag = 1 - ROLL_DRAG * STEP
    b.vx *= drag
    b.vy *= drag
    b.wx *= drag
    b.wy *= drag
    b.wz *= 1 - 0.8 * STEP
  }

  /**
   * Stoß gegen eine Fläche mit Normale (nx, ny). `sx, sy`: Tempo der Fläche, `share`: Anteil des
   * Stoßes, der bei der Kugel ankommt (1 = unnachgiebige Wand). Liefert Stoß und Aufpralltempo.
   */
  private bounce(b: Ball, nx: number, ny: number, surface: Surface, sx = 0, sy = 0, share = 1): { impulse: number; speed: number } {
    const un = (b.vx - sx) * nx + (b.vy - sy) * ny
    if (un >= 0) return { impulse: 0, speed: 0 }
    const speed = -un
    // Sanfte Berührungen federn nicht nach, sonst käme die Kugel nie zur Ruhe.
    const e = speed < 4 ? 0 : surface.bounce / (1 + speed * 0.0009)
    const jn = (1 + e) * speed * share
    b.vx += nx * jn
    b.vy += ny * jn
    const tx = -ny
    const ty = nx
    const ut = (b.vx - sx) * tx + (b.vy - sy) * ty - R * b.wz
    const jt = Math.max(-surface.grip * jn, Math.min(surface.grip * jn, -ut / 3.5))
    b.vx += tx * jt
    b.vy += ty * jt
    b.wz -= (2.5 * jt) / R
    return { impulse: jn, speed }
  }

  private report(b: Ball, speed: number): void {
    if (speed > 22) this.events.push({ type: 'hit', force: speed, x: b.x, y: b.y })
  }

  /** Abstand zu einer Kapsel; schiebt die Kugel heraus und liefert die Normale (oder null). */
  private pushOut(b: Ball, a: Vec2, c: Vec2, r: number): Vec2 | null {
    const dx = c[0] - a[0]
    const dy = c[1] - a[1]
    const length = dx * dx + dy * dy
    const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((b.x - a[0]) * dx + (b.y - a[1]) * dy) / length))
    const px = b.x - (a[0] + dx * t)
    const py = b.y - (a[1] + dy * t)
    const d2 = px * px + py * py
    const reach = r + R
    if (d2 >= reach * reach || d2 === 0) return null
    const d = Math.sqrt(d2)
    const nx = px / d
    const ny = py / d
    b.x += nx * (reach - d)
    b.y += ny * (reach - d)
    return [nx, ny]
  }

  private collideWalls(b: Ball): void {
    for (const w of WALLS) {
      // Grob aussortieren
      const pad = w.r + R
      if (
        b.x < Math.min(w.a[0], w.b[0]) - pad || b.x > Math.max(w.a[0], w.b[0]) + pad ||
        b.y < Math.min(w.a[1], w.b[1]) - pad || b.y > Math.max(w.a[1], w.b[1]) + pad
      ) continue
      const n = this.pushOut(b, w.a, w.b, w.r)
      if (!n) continue
      const { speed } = this.bounce(b, n[0], n[1], w.surface)
      if (w.sling !== undefined && speed > 18) {
        // Die Schleuder kickt nur mit ihrer langen Seite, nicht an den Eckpfosten.
        const dx = w.b[0] - w.a[0]
        const dy = w.b[1] - w.a[1]
        const t = ((b.x - w.a[0]) * dx + (b.y - w.a[1]) * dy) / (dx * dx + dy * dy)
        if (t > 0.08 && t < 0.92) {
          b.vx += n[0] * SLING_KICK
          b.vy += n[1] * SLING_KICK
          this.events.push({ type: 'sling', side: w.sling })
          continue
        }
      }
      this.report(b, speed)
    }
  }

  private collideArch(b: Ball): void {
    if (b.y < ARCH.y) return
    const dx = b.x - ARCH.x
    const dy = b.y - ARCH.y
    const d = Math.hypot(dx, dy)
    if (d <= ARCH.r - R) return
    const nx = -dx / d
    const ny = -dy / d
    b.x = ARCH.x - nx * (ARCH.r - R)
    b.y = ARCH.y - ny * (ARCH.r - R)
    this.report(b, this.bounce(b, nx, ny, SURFACES.metal).speed)
  }

  private collideGate(b: Ball): void {
    const { a, b: c, r } = GATE
    const dx = c[0] - a[0]
    const dy = c[1] - a[1]
    const above = dx * (b.y - a[1]) - dy * (b.x - a[0]) > 0
    if (!above) return
    if (b.inLane && b.x > a[0] && b.y > a[1] + 1) b.inLane = false
    const n = this.pushOut(b, a, c, r)
    if (n) this.report(b, this.bounce(b, n[0], n[1], SURFACES.metal).speed)
  }

  private collideTargets(b: Ball): void {
    if (b.x < TARGET_X - 3 || b.x > TARGET_X + 3) return
    for (let i = 0; i < TARGETS.length; i++) {
      if (!this.targets[i]) continue
      const n = this.pushOut(b, [TARGET_X, TARGETS[i] - TARGET_HALF], [TARGET_X, TARGETS[i] + TARGET_HALF], 0.5)
      if (!n) continue
      const { speed } = this.bounce(b, n[0], n[1], SURFACES.target)
      // Nur ein echter Treffer von vorn wirft das Geschenk um.
      if (speed > 14 && n[0] < -0.5) {
        this.targets[i] = false
        this.events.push({ type: 'target', index: i })
      } else this.report(b, speed)
    }
  }

  private collideBumpers(b: Ball): void {
    for (let i = 0; i < BUMPERS.length; i++) {
      const n = this.pushOut(b, BUMPERS[i], BUMPERS[i], BUMPER_R)
      if (!n) continue
      const { speed } = this.bounce(b, n[0], n[1], SURFACES.rubber)
      if (speed < 5) continue
      const out = b.vx * n[0] + b.vy * n[1]
      // Der Schlagring gibt immer etwa gleich viel dazu, etwas gestreut.
      const kick = Math.max(0, BUMPER_KICK - out * 0.5)
      const twist = this.random.range(-0.12, 0.12)
      b.vx += (n[0] - n[1] * twist) * kick
      b.vy += (n[1] + n[0] * twist) * kick
      this.events.push({ type: 'bumper', index: i, force: speed })
    }
  }

  private collideFlipper(b: Ball, f: Flipper): void {
    const m = f.side === 0 ? 1 : -1
    const px = FLIPPER.x * m
    const dx = b.x - px
    const dy = b.y - FLIPPER.y
    const reach = FLIPPER.length + FLIPPER.tipR + R
    if (dx * dx + dy * dy > reach * reach) return
    const ax = Math.cos(f.angle) * m
    const ay = Math.sin(f.angle)
    // Nächste Stelle auf dem sich verjüngenden Finger
    const along = dx * ax + dy * ay
    const beside = Math.abs(dx * ay - dy * ax)
    const sin = (FLIPPER.baseR - FLIPPER.tipR) / FLIPPER.length
    const t = Math.min(FLIPPER.length, Math.max(0, along - (beside * sin) / Math.sqrt(1 - sin * sin)))
    const r = FLIPPER.baseR + ((FLIPPER.tipR - FLIPPER.baseR) * t) / FLIPPER.length
    const cx = dx - ax * t
    const cy = dy - ay * t
    const d = Math.hypot(cx, cy)
    if (d >= r + R || d === 0) return
    const nx = cx / d
    const ny = cy / d
    b.x += nx * (r + R - d)
    b.y += ny * (r + R - d)

    // Tempo der getroffenen Stelle und Hebelarm des Stoßes
    const spin = f.speed * m
    const qx = ax * t + nx * r
    const qy = ay * t + ny * r
    const sx = -spin * qy
    const sy = spin * qx
    const lever = (qx * ny - qy * nx) * m
    // Am Anschlag gibt der Finger nicht nach (bzw. hält ihn die Spule), sonst teilt sich der Stoß auf.
    const blocked = (f.angle >= FLIPPER.up && lever < 0) || (f.angle <= FLIPPER.rest && lever > 0) || (f.angle >= FLIPPER.up && f.pressed)
    const share = blocked ? 1 : 1 / (1 + (lever * lever) / FLIPPER_INERTIA)
    const { impulse, speed } = this.bounce(b, nx, ny, FLIPPER_SURFACE, sx, sy, share)
    if (!blocked) f.speed -= (impulse * lever) / FLIPPER_INERTIA
    if (speed > 45) this.events.push({ type: 'flipperHit', force: speed })
  }

  private sense(b: Ball): void {
    for (const sensor of SENSORS) {
      const inside = (b.x - sensor.x) ** 2 + (b.y - sensor.y) ** 2 < sensor.r ** 2 && b.z < R + 2
      if (!inside) b.over.delete(sensor.key)
      else if (!b.over.has(sensor.key)) {
        b.over.add(sensor.key)
        const event = sensor.fire(b)
        if (event) this.events.push(event)
      }
    }

    // Drehkreuz: Die Kugel stößt es beim Durchrollen an.
    const atSpinner = Math.abs(b.y - SPINNER.y) < 0.8 && b.x < SPINNER.to && b.z < R + 2
    if (!atSpinner) b.over.delete('spinner')
    else if (!b.over.has('spinner')) {
      b.over.add('spinner')
      this.spinner.speed = b.vy * 0.2
      b.vy *= 0.96
    }

    // Einfahrt der Rodelbahn
    const mouth = RAMP.samples[0]
    const rx = b.x - mouth.p[0]
    const ry = b.y - mouth.p[1]
    const s = rx * mouth.t[0] + ry * mouth.t[1]
    const lat = rx * mouth.n[0] + ry * mouth.n[1]
    if (s < -0.2 || s > 3 || Math.abs(lat) > RAMP_HALF) b.over.delete('ramp')
    else if (s > 0 && b.z < R + 0.5) {
      const vs = b.vx * mouth.t[0] + b.vy * mouth.t[1]
      if (vs > 0) {
        b.state = 'rail'
        b.s = s
        b.vs = vs
        b.lat = lat
        b.vlat = b.vx * mouth.n[0] + b.vy * mouth.n[1]
        b.topped = false
        if (vs > 40) this.events.push({ type: 'rampEnter' })
        return
      }
    }

    // Iglu
    const d = Math.hypot(b.x - IGLOO.x, b.y - IGLOO.y)
    if (d > 3.4) b.over.delete('igloo')
    else if (d < 1.5 && !b.over.has('igloo') && Math.hypot(b.vx, b.vy) < 190) {
      b.state = 'held'
      b.hold = HOLD_TIME
      b.x = IGLOO.x
      b.y = IGLOO.y
      b.vx = b.vy = b.wx = b.wy = b.wz = 0
      this.events.push({ type: 'igloo', ball: b.id })
    }
  }

  /** Bleibt eine Kugel doch einmal irgendwo liegen, hilft ein kleiner Schubs. */
  private unstick(b: Ball, speed: number): void {
    const cradled = this.flippers.some((f) => f.pressed) && b.y < 24
    if (speed > 3 || b.inLane || cradled) {
      b.idle = 0
      return
    }
    b.idle += STEP
    if (b.idle < 1.5) return
    b.idle = 0
    b.vx += this.random.range(-45, 45)
    b.vy += this.random.range(15, 55)
  }

  private collideBalls(): void {
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i]
        const b = this.balls[j]
        if (a.state === 'held' || b.state === 'held') continue
        if (a.state !== b.state) continue
        if (a.state === 'rail') {
          const gap = b.s - a.s
          if (Math.abs(gap) >= 2 * R || (b.vs - a.vs) * gap >= 0) continue
          ;[a.vs, b.vs] = [b.vs, a.vs]
          continue
        }
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        if (d >= 2 * R || d === 0 || Math.abs(a.z - b.z) > R) continue
        const nx = dx / d
        const ny = dy / d
        const push = (2 * R - d) / 2
        a.x -= nx * push
        a.y -= ny * push
        b.x += nx * push
        b.y += ny * push
        const un = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (un >= 0) continue
        const jn = (-(1 + (un < -4 ? 0.92 : 0)) * un) / 2
        a.vx -= nx * jn
        a.vy -= ny * jn
        b.vx += nx * jn
        b.vy += ny * jn
        this.report(a, -un)
      }
    }
  }
}
