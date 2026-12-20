import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col } from './palette.ts'

/**
 * Easter Egg nach Barber Klaus (Haus 20): Vor dem Haus steht eine Barbierstange auf dem Gehweg –
 * weiß mit rot-grünen Streifen, die sich langsam nach oben schrauben, oben und unten Goldkugeln.
 * Ursprung: Fuß auf dem Boden, die Stange steht senkrecht.
 */
export interface BarberPole {
  group: THREE.Group
  update(time: number): void
  dispose(): void
}

const POLE_RADIUS = 0.07
const POLE_BOTTOM = 0.48
const POLE_TOP = 1.38
const TURNS = 2.5
const SEGMENTS = 48

const WHITE = col('#fbfbf7')
const RED = col('#c8312b')
const GREEN = col('#2f7a45')
const GOLD = col('#e8b04a')
const METAL = col('#5b5f73')
const METAL_DARK = col('#3a3f4a')

/** Ständer, Stange und Kappen – alles, was sich nicht dreht. */
function buildStand(): THREE.BufferGeometry {
  const b = new Builder()
  b.cylinder(0, 0.03, 0, 0.16, 0.16, 0.06, 16, METAL_DARK)
  b.cylinder(0, 0.07, 0, 0.11, 0.14, 0.04, 16, METAL)
  b.cylinder(0, (0.09 + POLE_BOTTOM) / 2, 0, 0.03, 0.03, POLE_BOTTOM - 0.09, 10, METAL)
  // Fassung unten und oben, dazwischen die weiße Stange
  b.cylinder(0, POLE_BOTTOM - 0.02, 0, 0.09, 0.09, 0.05, 16, GOLD)
  b.cylinder(0, (POLE_BOTTOM + POLE_TOP) / 2, 0, POLE_RADIUS, POLE_RADIUS, POLE_TOP - POLE_BOTTOM, 18, WHITE)
  b.cylinder(0, POLE_TOP + 0.02, 0, 0.09, 0.09, 0.05, 16, GOLD)
  b.sphere(0, POLE_TOP + 0.1, 0, 0.075, 0.075, 0.075, GOLD)
  b.sphere(0, POLE_BOTTOM - 0.07, 0, 0.05, 0.04, 0.05, GOLD)
  return b.batch.build('lit')
}

/** Zwei Streifen, die sich um die Stange winden – rot und grün, gegeneinander versetzt. */
function buildStripes(): THREE.BufferGeometry {
  const b = new Builder()
  const height = POLE_TOP - POLE_BOTTOM
  const rise = height / (TURNS * 2 * Math.PI)
  const position = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const outward = new THREE.Vector3()
  const across = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  for (const [offset, color] of [[0, RED], [Math.PI, GREEN]] as const) {
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS
      const angle = offset + t * TURNS * 2 * Math.PI
      outward.set(Math.sin(angle), 0, Math.cos(angle))
      position.copy(outward).multiplyScalar(POLE_RADIUS + 0.002).setY(POLE_BOTTOM + t * height)
      tangent.set(Math.cos(angle) * POLE_RADIUS, rise, -Math.sin(angle) * POLE_RADIUS).normalize()
      across.crossVectors(tangent, outward).normalize()
      matrix.makeBasis(tangent, across, outward).setPosition(position)
      b.within(matrix, () => b.sphere(0, 0, 0, 0.045, 0.022, 0.006, color))
    }
  }
  return b.batch.build('lit')
}

export function createBarberPole(material: THREE.Material): BarberPole {
  const stand = buildStand()
  const stripes = buildStripes()
  const group = new THREE.Group()
  group.name = 'barber-pole'
  group.add(new THREE.Mesh(stand, material))
  const spinner = new THREE.Mesh(stripes, material)
  group.add(spinner)
  return {
    group,
    update(time) {
      spinner.rotation.y = -time * 1.2
    },
    dispose() {
      stand.dispose()
      stripes.dispose()
    },
  }
}
