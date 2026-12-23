import * as THREE from 'three'
import { createRandom } from '../lib/rng.ts'
import type { Random } from '../lib/rng.ts'
import { FireworksSound } from './fireworksSound.ts'
import { col } from './palette.ts'

/*
 * Das Feuerwerk über dem Weihnachtsmarkt. Jede Vorstellung wird vorab durchgeplant (wann steigt
 * welche Rakete, wie zerplatzt sie) und liegt dann als eine einzige Punktwolke auf der Grafikkarte:
 * Der Shader rechnet Flug, Luftwiderstand, Schwerkraft und Verglühen aus der Zeit – pro Bild ändert
 * sich nur eine Zahl.
 */

/** Luftwiderstand der Funken (1/s) und Schwerkraft (m/s²). */
const DRAG = 1.7
const GRAVITY = 4.2

type Kind = 'peony' | 'ring' | 'willow' | 'crackle' | 'heart' | 'star' | 'tree'

interface Burst {
  /** Zeitpunkt des Zerplatzens; die Rakete startet `rise` Sekunden früher. */
  t: number
  rise: number
  from: THREE.Vector3
  at: THREE.Vector3
  kind: Kind
  size: number
  colors: THREE.Color[]
  /** Drehung um die Hochachse, damit Herz, Stern und Baum zur Kamera zeigen. */
  facing: number
}

export interface FireworksPlan {
  /** Mitte des Platzes – darüber zerplatzen die Raketen. */
  center: THREE.Vector3
  /** Von hier startet die erste Rakete. */
  pad: THREE.Vector3
  /** Drehung um die Hochachse zur Kamera hin, zu diesem Zeitpunkt. */
  facing(t: number): number
}

export interface Fireworks {
  points: THREE.Points
  readonly running: boolean
  start(plan: FireworksPlan, seed: number): void
  update(dt: number): void
  /** Wie hell der Himmel gerade aufblitzt (0 … ~1) – die Farbe steht danach in `flashColor`. */
  readonly flash: number
  readonly flashColor: THREE.Color
  dispose(): void
}

/** Ab wann die erste Rakete zündet, wann das Finale beginnt und wann alles verglüht ist. */
export const FIREWORKS = { ignite: 3, finale: 22.4, end: 31 }

const VERTEX = /* glsl */ `
uniform float uShow;
uniform float uScale;
attribute vec3 aVelocity;
attribute vec3 aColor;
/** Geburt, Lebensdauer, Größe, Funkeln (0 … 1) */
attribute vec4 aLife;
varying vec3 vColor;
void main() {
  float age = uShow - aLife.x;
  float life = age / aLife.y;
  if (life < 0.0 || life > 1.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec3(0.0);
    return;
  }
  float glide = (1.0 - exp(-${DRAG.toFixed(2)} * age)) / ${DRAG.toFixed(2)};
  vec3 p = position + aVelocity * glide;
  p.y -= ${GRAVITY.toFixed(2)} * (age - glide) / ${DRAG.toFixed(2)};
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float fade = pow(1.0 - life, 1.4);
  float flicker = 0.5 + 0.5 * sin(uShow * 38.0 + aLife.x * 91.0 + position.x * 13.0 + aVelocity.y * 57.0);
  fade *= mix(1.0, flicker, aLife.w * smoothstep(0.25, 0.7, life));
  // Weißglühend geboren, dann in der eigenen Farbe.
  vColor = mix(vec3(1.0, 0.95, 0.85), aColor, smoothstep(0.0, 0.09, life)) * fade;
  gl_PointSize = clamp(aLife.z * uScale / max(0.1, -mv.z), 1.5, 420.0);
  gl_Position = projectionMatrix * mv;
}
`

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float glow = max(0.0, 1.0 - d);
  // Satter Lichthof in der Farbe des Funkens, nur der Kern wird hell.
  float light = glow * glow * 0.6 + smoothstep(0.45, 0.0, d) * 0.55;
  gl_FragColor = linearToOutputTexel(vec4(vColor * light, 1.0));
}
`

const PALETTE = ['#ff2a1c', '#ffa51f', '#1fd05a', '#1f86ff', '#a02cff', '#ff3fa4', '#ffe2a0'].map((hex) => col(hex))
const GOLD = col('#ffa42e')
const SILVER = col('#dfe9ff')
const RED = col('#ff1f30')
const GREEN = col('#17c04f')

/** Umriss einer Form in der Ebene (Größe etwa 1), gleichmäßig abgetastet. */
function outline(kind: 'heart' | 'star' | 'tree', count: number): [number, number][] {
  if (kind === 'heart') {
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2
      return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 + 0.1]
    })
  }
  const corners: [number, number][] = kind === 'star'
    ? Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2
        const r = i % 2 ? 0.42 : 1
        return [Math.sin(a) * r, Math.cos(a) * r]
      })
    : [[0, 1], [0.34, 0.5], [0.16, 0.5], [0.52, 0], [0.26, 0], [0.7, -0.6], [0.12, -0.6], [0.12, -0.88], [-0.12, -0.88], [-0.12, -0.6], [-0.7, -0.6], [-0.26, 0], [-0.52, 0], [-0.16, 0.5], [-0.34, 0.5]]
  const lengths = corners.map((c, i) => {
    const n = corners[(i + 1) % corners.length]
    return Math.hypot(n[0] - c[0], n[1] - c[1])
  })
  const total = lengths.reduce((sum, length) => sum + length, 0)
  return Array.from({ length: count }, (_, i) => {
    let along = (i / count) * total
    let k = 0
    while (along > lengths[k]) along -= lengths[k++]
    const a = corners[k]
    const b = corners[(k + 1) % corners.length]
    const t = along / lengths[k]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  })
}

/** Die Choreografie: ruhig beginnen, immer dichter werden, am Ende ein Tannenbaum und goldener Regen. */
function choreograph(plan: FireworksPlan, rnd: Random): Burst[] {
  const { center, pad } = plan
  const bursts: Burst[] = []
  const add = (t: number, kind: Kind, height: number, size: number, colors: THREE.Color[], spread = 9, from?: THREE.Vector3) => {
    const angle = rnd.range(0, Math.PI * 2)
    const radius = Math.sqrt(rnd.next()) * spread
    const at = new THREE.Vector3(center.x + Math.cos(angle) * radius, height, center.z + Math.sin(angle) * radius)
    const ground = new THREE.Vector3(center.x + Math.cos(angle + 0.4) * 7.5, 0.6, center.z + Math.sin(angle + 0.4) * 7.5)
    bursts.push({ t, rise: 1.25 + height * 0.012, from: from ?? ground, at, kind, size, colors, facing: plan.facing(t) })
  }
  const pair = () => {
    const first = rnd.pick(PALETTE)
    let second = rnd.pick(PALETTE)
    while (second === first) second = rnd.pick(PALETTE)
    return [first, second]
  }

  add(FIREWORKS.ignite + 1.7, 'willow', 21, 12, [GOLD], 1.5, pad)
  const kinds: Kind[] = ['peony', 'ring', 'peony', 'crackle', 'peony', 'willow', 'ring', 'crackle']
  let t = 6.4
  for (let i = 0; t < FIREWORKS.finale - 1.4; i++) {
    const kind = kinds[i % kinds.length]
    add(t, kind, rnd.range(17, 26), rnd.range(8, 11), kind === 'willow' ? [rnd.chance(0.5) ? GOLD : SILVER] : pair(), 11)
    // Mal zwei kurz hintereinander, mal ein Atemzug Pause
    t += rnd.chance(0.3) ? 0.22 : rnd.range(0.55, 0.95)
  }
  add(11.6, 'heart', 23, 10, [RED], 2)
  add(17.2, 'star', 24, 11, [GOLD], 2)

  const finale = FIREWORKS.finale
  add(finale, 'tree', 21, 13, [GREEN], 0.5)
  for (let i = 0; i < 9; i++) add(finale + 1.7 + i * 0.27, i % 3 === 2 ? 'ring' : 'peony', rnd.range(15, 25), rnd.range(8, 11), pair(), 12)
  for (let i = 0; i < 5; i++) add(finale + 4.4 + i * 0.12, 'willow', rnd.range(18, 24), 12, [i % 2 ? SILVER : GOLD], 12)
  add(finale + 5.2, 'willow', 25, 17, [GOLD], 0.5)
  return bursts.sort((a, b) => a.t - b.t)
}

/** Sammelt Funken und legt sie als Puffer ab. */
class Sparks {
  private readonly position: number[] = []
  private readonly velocity: number[] = []
  private readonly color: number[] = []
  private readonly life: number[] = []

  add(p: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, dim: number, birth: number, life: number, size: number, twinkle = 0): void {
    this.position.push(p.x, p.y, p.z)
    this.velocity.push(v.x, v.y, v.z)
    this.color.push(color.r * dim, color.g * dim, color.b * dim)
    this.life.push(birth, life, size, twinkle)
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('aVelocity', new THREE.Float32BufferAttribute(this.velocity, 3))
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(this.color, 3))
    geometry.setAttribute('aLife', new THREE.Float32BufferAttribute(this.life, 4))
    return geometry
  }
}

const NONE = new THREE.Vector3()
const WHITE = new THREE.Color(1, 1, 1)

function ignite(sparks: Sparks, burst: Burst, rnd: Random): void {
  const { from, at, t, rise, kind, size, colors } = burst
  const point = new THREE.Vector3()
  const velocity = new THREE.Vector3()

  // Aufstieg: eine Spur aus kurzlebigen goldenen Funken, die hinter der Rakete zurückbleiben
  const steps = 46
  for (let i = 0; i <= steps; i++) {
    const s = i / steps
    // Anfangs schnell, oben fast schwerelos
    const height = 1 - (1 - s) ** 1.8
    point.lerpVectors(from, at, height)
    point.x += Math.sin(s * 19) * 0.07
    velocity.set(rnd.range(-0.5, 0.5), rnd.range(-1.6, -0.3), rnd.range(-0.5, 0.5))
    sparks.add(point, velocity, GOLD, 0.8, t - rise + s * rise, rnd.range(0.3, 0.75), 0.24, 1)
    if (i % 2 === 0) sparks.add(point, NONE, WHITE, 0.9, t - rise + s * rise, 0.1, 0.5)
  }
  // Der Blitz beim Zerplatzen
  sparks.add(at, NONE, colors[0], 0.55, t, 0.5, size * 1.5)
  sparks.add(at, NONE, WHITE, 0.9, t, 0.2, size * 0.7)

  /** Ein Funke mit Schweif: dieselbe Bahn noch einmal, ein wenig später und blasser. */
  const star = (v: THREE.Vector3, color: THREE.Color, life: number, tail: number, lag: number, width: number, twinkle = 0) => {
    for (let i = 0; i <= tail; i++) {
      const dim = i === 0 ? 1 : 0.6 * (1 - i / (tail + 1))
      sparks.add(at, v, color, dim, t + i * lag, life, width * (1 - (0.45 * i) / (tail + 1)), i === 0 ? twinkle : 0)
    }
  }
  /** Tempo, mit dem ein Funke am Ende `reach` Meter weit gekommen ist. */
  const speed = (reach: number) => reach * DRAG

  if (kind === 'heart' || kind === 'star' || kind === 'tree') {
    const cos = Math.cos(burst.facing)
    const sin = Math.sin(burst.facing)
    const flat = (x: number, y: number) => velocity.set(x * cos, y, -x * sin).multiplyScalar(speed(size * 0.62))
    for (const [x, y] of outline(kind, kind === 'tree' ? 110 : 84)) star(flat(x, y), colors[0], 3.1, 2, 0.03, 0.62)
    if (kind === 'tree') {
      // Bunte Kugeln im Baum und ein goldener Stern auf der Spitze
      for (const [i, [x, y]] of ([[0, 0.55], [-0.12, 0.24], [0.15, 0.12], [-0.22, -0.14], [0.05, -0.2], [0.3, -0.42], [-0.38, -0.44], [-0.06, -0.46]] as const).entries()) {
        for (let k = 0; k < 4; k++) star(flat(x + rnd.range(-0.03, 0.03), y + rnd.range(-0.03, 0.03)), PALETTE[i % PALETTE.length], 3.3, 0, 0, 0.95, 0.7)
      }
      for (const [x, y] of outline('star', 26)) star(flat(x * 0.2, 1.16 + y * 0.2), GOLD, 3.5, 0, 0, 0.7, 0.5)
    } else {
      for (const [x, y] of outline(kind, 40)) star(flat(x * 0.55, y * 0.55), kind === 'heart' ? PALETTE[5] : WHITE, 2.6, 0, 0, 0.5, 0.8)
    }
    return
  }

  const sphere = (count: number, reach: number, color: (i: number) => THREE.Color, life: number, tail: number, lag: number, width: number, twinkle: number) => {
    const turn = rnd.range(0, Math.PI * 2)
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count
      const r = Math.sqrt(1 - y * y)
      const a = i * 2.39996 + turn
      velocity.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(speed(reach) * rnd.range(0.92, 1.06))
      star(velocity, color(i), life * rnd.range(0.85, 1.1), tail, lag, width, twinkle)
    }
  }

  if (kind === 'willow') {
    sphere(76, size * 0.72, () => colors[0], 3.4, 8, 0.055, 0.42, 1)
  } else if (kind === 'crackle') {
    sphere(90, size * 0.66, (i) => colors[i % 2], 1.5, 2, 0.035, 0.46, 0)
    // Danach knistern überall kleine goldene Blitze
    for (let i = 0; i < 90; i++) {
      point.set(rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)).normalize().multiplyScalar(size * rnd.range(0.35, 0.72)).add(at)
      point.y -= 1.6
      sparks.add(point, NONE, i % 3 ? GOLD : WHITE, 1, t + rnd.range(0.9, 2.1), 0.16, rnd.range(0.5, 1.1), 1)
    }
  } else {
    sphere(130, size * (kind === 'ring' ? 0.42 : 0.7), (i) => (i % 5 === 0 ? colors[1] : colors[0]), 2, 3, 0.035, 0.48, 0.6)
    if (kind === 'ring') {
      const tilt = new THREE.Euler(rnd.range(-0.7, 0.7), 0, rnd.range(-0.7, 0.7))
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2
        velocity.set(Math.cos(a), 0, Math.sin(a)).applyEuler(tilt).multiplyScalar(speed(size * 0.86))
        star(velocity, colors[1], 2.1, 2, 0.035, 0.52, 0.4)
      }
    }
  }
}

export function createFireworks(): Fireworks {
  const material = new THREE.ShaderMaterial({
    uniforms: { uShow: { value: -1 }, uScale: { value: 600 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const points = new THREE.Points(new THREE.BufferGeometry(), material)
  points.frustumCulled = false
  points.visible = false
  points.renderOrder = 5
  const buffer = new THREE.Vector2()
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(buffer)
    material.uniforms.uScale.value = buffer.y * 0.5 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]
  }

  const sound = new FireworksSound()
  let bursts: Burst[] = []
  /** Startzeiten aller Raketen, aufsteigend. */
  let launches: number[] = []
  let show = -1
  let launched = 0
  let popped = 0
  let flash = 0
  const flashColor = new THREE.Color()

  return {
    points,
    flashColor,
    get running() {
      return show >= 0
    },
    get flash() {
      return flash
    },
    start(plan, seed) {
      const rnd = createRandom(seed)
      bursts = choreograph(plan, rnd)
      launches = bursts.map((burst) => burst.t - burst.rise).sort((a, b) => a - b)
      const sparks = new Sparks()
      // Die Zündschnur zischt, bevor die erste Rakete abhebt.
      for (let i = 0; i < 90; i++) {
        const v = new THREE.Vector3(rnd.range(-1, 1), rnd.range(0.4, 2.2), rnd.range(-1, 1))
        sparks.add(plan.pad, v, GOLD, 1, rnd.range(1.3, FIREWORKS.ignite), rnd.range(0.2, 0.5), 0.05, 1)
      }
      for (const burst of bursts) ignite(sparks, burst, rnd)
      points.geometry.dispose()
      points.geometry = sparks.build()
      points.visible = true
      show = 0
      launched = popped = 0
      sound.wake()
    },
    update(dt) {
      if (show < 0) return
      const before = show
      show += dt
      material.uniforms.uShow.value = show
      if (before < 1.3 && show >= 1.3) sound.fuse()
      while (launched < launches.length && launches[launched] <= show) {
        launched++
        // Bei dichten Salven pfeift nicht jede Rakete.
        if (launched < 4 || launched % 2 === 0) sound.whistle()
      }
      while (popped < bursts.length && bursts[popped].t <= show) {
        const { kind, size } = bursts[popped++]
        sound.boom(size / 12)
        if (kind === 'crackle' || kind === 'willow') sound.crackle()
      }
      flash = 0
      flashColor.setRGB(0, 0, 0)
      for (const burst of bursts) {
        const age = show - burst.t
        if (age < 0 || age > 1.6) continue
        const strength = Math.exp(-age * 3.4) * (burst.size / 12)
        flash += strength
        flashColor.r += burst.colors[0].r * strength
        flashColor.g += burst.colors[0].g * strength
        flashColor.b += burst.colors[0].b * strength
      }
      if (flash > 0) flashColor.multiplyScalar(1 / flash)
      flash = Math.min(1.1, flash)
      if (show > FIREWORKS.end + 2) {
        show = -1
        flash = 0
        points.visible = false
      }
    },
    dispose() {
      points.geometry.dispose()
      material.dispose()
      sound.dispose()
    },
  }
}
