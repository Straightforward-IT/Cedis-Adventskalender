import * as THREE from 'three'
import { Builder } from './batch.ts'
import { createGlowMaterial } from './materials.ts'
import type { TimeUniform } from './materials.ts'
import { BULB_COLORS, col, SNOW } from './palette.ts'

/**
 * Easter Egg nach dem Frostflipper (Haus 21): Das Gerät steht jetzt als kleiner Automat vor dem
 * Haus, blinkt vor sich hin, und eine Kugel ist immer unterwegs.
 * Ursprung: Mitte am Boden, der Spieler steht bei +z.
 */
export interface PinballMachine {
  group: THREE.Group
  /** Mitte der Spielfläche – dorthin schaut die Kamera beim Heranholen. */
  center: THREE.Vector3
  update(time: number): void
  dispose(): void
}

const RED = col('#b3312f')
const RED_DARK = col('#7d1f27')
const GOLD = col('#e8b04a')
const CREAM = col('#fff3dc')
const COAL = col('#2b2b33')
const ICE = col('#2f74b5')
const NIGHT = col('#1d2a68')
const PINE = col('#2f7a4c')
const WHITE = col('#ffffff')

/** Spielfläche: Breite, Länge, Höhe der Mitte und Neigung. */
const WIDTH = 0.62
const LENGTH = 1.1
const FIELD_Y = 0.92
const SLOPE = 0.2

/** Fester Umlauf der Kugel: hoch, einmal um die Bumper, zurück auf den Finger (x, Weg von vorn 0 … 1). */
const PATH: readonly (readonly [x: number, u: number])[] = [
  [0.07, 0.16], [-0.12, 0.5], [-0.2, 0.8], [-0.05, 0.93], [0.12, 0.84], [0.02, 0.66], [0.17, 0.58], [0.2, 0.36], [0.1, 0.22],
]

export function createPinballMachine(time: TimeUniform, solidMaterial: THREE.Material): PinballMachine {
  const solid = new Builder()
  const glow = new Builder()
  const halo = new Builder()

  for (const x of [-1, 1]) for (const z of [-0.45, 0.45]) solid.cylinder(x * (WIDTH / 2 - 0.02), 0.36, z, 0.026, 0.026, 0.72, 8, GOLD)
  const tilt = new THREE.Matrix4().makeRotationX(SLOPE).setPosition(0, FIELD_Y, 0)
  const bulb = (x: number, y: number, z: number, size: number, color: THREE.Color, phase: number) => {
    const light = { phase, twinkle: 0.85, interior: 0 }
    glow.bulb(x, y, z, size, color, light)
    return light
  }

  for (const b of [solid]) {
    b.within(tilt, () => {
      b.box(0, -0.13, 0, WIDTH + 0.06, 0.24, LENGTH + 0.04, [RED_DARK, RED])
      b.box(0, 0.0, 0, WIDTH, 0.02, LENGTH, [ICE, NIGHT])
      for (const x of [-1, 1]) {
        b.box(x * (WIDTH / 2 + 0.015), 0.03, 0, 0.05, 0.1, LENGTH + 0.06, RED)
        b.box(x * (WIDTH / 2 + 0.015), 0.09, 0, 0.06, 0.03, LENGTH + 0.06, col(SNOW))
      }
      b.box(0, 0.03, LENGTH / 2 + 0.015, WIDTH + 0.08, 0.1, 0.05, GOLD)
      b.box(0, 0.03, -LENGTH / 2, WIDTH, 0.1, 0.05, RED)
      // Flipperfinger, Schleudern, Schneemänner, Iglu, Geschenke
      for (const s of [-1, 1]) {
        b.box(s * 0.09, 0.035, 0.36, 0.13, 0.035, 0.032, CREAM, { y: s * 0.45 })
        b.box(s * 0.2, 0.035, 0.27, 0.03, 0.045, 0.2, CREAM, { y: s * -0.35 })
      }
      for (const [x, z] of [[-0.09, -0.27], [0.09, -0.29], [0, -0.17]]) {
        b.sphere(x, 0.045, z, 0.048, 0.045, 0.048, WHITE)
        b.sphere(x, 0.105, z, 0.034, 0.032, 0.034, WHITE)
        b.cylinder(x, 0.15, z, 0.024, 0.024, 0.035, 8, COAL)
      }
      b.sphere(0.04, 0.01, 0.02, 0.075, 0.07, 0.075, WHITE)
      ;['#d2352f', '#e8b33a', '#2f8a53'].forEach((color, i) => b.box(0.24, 0.05, -0.08 + i * 0.085, 0.045, 0.075, 0.07, col(color)))
      b.box(-0.2, 0.06, -0.1, 0.075, 0.02, 0.32, WHITE, { x: 0.2, y: 0.12 })
    })
  }

  // Kopfteil mit Christbaum und fünf Kerzen
  const headZ = -LENGTH / 2 - 0.04
  solid.box(0, 1.33, headZ, WIDTH + 0.14, 0.62, 0.14, [RED_DARK, RED])
  solid.box(0, 1.33, headZ + 0.072, WIDTH + 0.02, 0.5, 0.01, NIGHT)
  solid.box(0, 1.665, headZ, WIDTH + 0.18, 0.06, 0.2, col(SNOW))
  for (let tier = 0; tier < 3; tier++) solid.box(0, 1.17 + tier * 0.1, headZ + 0.085, 0.34 - tier * 0.095, 0.085, 0.012, PINE)
  const star = { phase: 1, twinkle: 0.35, interior: 0 }
  glow.star(0, 1.48, headZ + 0.1, 0.065, 0.028, 5, GOLD, star)
  halo.billboard(0, 1.48, headZ + 0.12, 0.42, 0.42, GOLD.clone().multiplyScalar(0.4), star)
  const colors = BULB_COLORS.multi.map((color) => col(color))
  ;[[-0.12, 1.2], [0.12, 1.2], [-0.07, 1.3], [0.07, 1.3], [0, 1.385]].forEach(([x, y], i) => bulb(x, y, headZ + 0.1, 0.02, colors[i % colors.length], i * 9))
  for (let i = 0; i < 9; i++) {
    const x = (i / 8 - 0.5) * (WIDTH + 0.06)
    for (const y of [1.06, 1.605]) bulb(x, y, headZ + 0.085, 0.017, colors[i % colors.length], i * 5 + y * 10)
  }
  // Lämpchen auf den Seitenleisten und Lichter im Spielfeld
  for (const b of [glow]) {
    b.within(tilt, () => {
      for (let i = 0; i < 8; i++) {
        for (const x of [-1, 1]) bulb(x * (WIDTH / 2 + 0.015), 0.12, (i / 7 - 0.5) * LENGTH * 0.94, 0.016, colors[(i + (x > 0 ? 2 : 0)) % colors.length], i * 7 + x * 3)
      }
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.15 + i * 0.175)
        bulb(Math.cos(a) * 0.12, 0.018, 0.22 - Math.sin(a) * 0.1, 0.017, colors[i % colors.length], i * 13)
      }
    })
  }

  const group = new THREE.Group()
  group.name = 'pinball-machine'
  const geometries = [solid.batch.build('lit'), glow.batch.build('glow'), halo.batch.build('glow')]
  const glowMaterial = createGlowMaterial(time)
  glowMaterial.side = THREE.DoubleSide
  const haloMaterial = createGlowMaterial(time, { halo: true })
  group.add(new THREE.Mesh(geometries[0], solidMaterial), new THREE.Mesh(geometries[1], glowMaterial), new THREE.Mesh(geometries[2], haloMaterial))

  const ballGeometry = new THREE.SphereGeometry(0.024, 12, 8)
  const ballMaterial = new THREE.MeshPhongMaterial({ color: '#dfe6f7', shininess: 120, specular: '#ffffff', emissive: '#5a6488' })
  const ball = new THREE.Mesh(ballGeometry, ballMaterial)
  const curve = new THREE.CatmullRomCurve3(
    PATH.map(([x, u]) => new THREE.Vector3(x, 0.036, (0.5 - u) * LENGTH).applyMatrix4(tilt)), true, 'centripetal',
  )
  group.add(ball)

  return {
    group,
    center: new THREE.Vector3(0, 1.1, -0.1),
    update(now) {
      // Oben langsam, unten schnell – wie eine echte Kugel am Hang.
      const t = (now / 3.4) % 1
      curve.getPointAt((t + 0.11 * Math.sin(t * Math.PI * 2) + 1) % 1, ball.position)
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose()
      glowMaterial.dispose()
      haloMaterial.dispose()
      ballGeometry.dispose()
      ballMaterial.dispose()
    },
  }
}
