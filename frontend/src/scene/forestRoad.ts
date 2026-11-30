import * as THREE from 'three'
import type { Random } from '../lib/rng.ts'
import type { Builder } from './batch.ts'
import { SNOW, SNOW_GROUND, col } from './palette.ts'
import { addMound } from './props.ts'
import type { Builders } from './props.ts'
import { ROAD_CENTER_Z, ROAD_START_X, ROAD_WIDTH } from './world.ts'

/**
 * Am Anfang der Straße hört die Fahrbahn nicht einfach auf: Sie führt weiter in den Wald,
 * steigt sanft den Hang hinauf, schwingt erst nach rechts, dann nach links und verschwindet
 * zwischen den Tannen. Zu sehen ist sie beim Blick zurück. Punkte (x, z) entlang der Mitte –
 * so gewählt, dass die Kurven auch im Hochformat zwischen Bildrand und Straßenschild bleiben.
 */
const CENTER_LINE: readonly (readonly [x: number, z: number])[] = [
  [ROAD_START_X, ROAD_CENTER_Z],
  [-20, 5.2],
  [-26, 3.9],
  [-32, 2.8],
  [-38, 3],
  [-44, 4.9],
  [-49, 7.5],
  [-53, 10.4],
  [-57, 13.6],
  [-60, 17.2],
  [-62, 21.5],
]

/** So hoch steigt der Waldboden hinter dem Anfang der Straße an. */
const RISE = 4.2

/**
 * Höhe des Waldbodens: Ab dem Anfang der Straße steigt das Gelände zu einem bewaldeten Hang an.
 * So liegt die Straße in der Ferne nicht als dünner Strich am Horizont, sondern windet sich
 * sichtbar hinauf. Weit draußen (hinter den Hügeln) und zu den Seiten läuft der Hang wieder aus.
 */
export function forestGround(x: number, z: number): number {
  const { smoothstep } = THREE.MathUtils
  const along = smoothstep(-x, -ROAD_START_X + 2, 62) * (1 - smoothstep(-x, 115, 150))
  const across = 1 - smoothstep(Math.abs(z - ROAD_CENTER_Z), 40, 62)
  return RISE * along * across
}

const HALF_WIDTH = ROAD_WIDTH / 2
/** Breite des Schneewalls, den der Räumdienst an beiden Rändern aufgeschoben hat. */
const BANK_WIDTH = 1.5
/** Abstand der Stützpunkte entlang der Straße (Meter). */
const STEP = 0.8

interface Sample {
  x: number
  z: number
  /** Waagerechte Normale nach links (beim Blick zurück) – am Anfang zeigt sie zum Park (+z). */
  nx: number
  nz: number
  /** Weg entlang der Straße vom Ende der Häuserzeile aus. */
  distance: number
}

const samples: Sample[] = (() => {
  const curve = new THREE.CatmullRomCurve3(
    CENTER_LINE.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  )
  const length = curve.getLength()
  const count = Math.ceil(length / STEP)
  const point = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const result: Sample[] = []
  for (let i = 0; i <= count; i++) {
    const u = i / count
    curve.getPointAt(u, point)
    curve.getTangentAt(u, tangent)
    result.push({ x: point.x, z: point.z, nx: tangent.z, nz: -tangent.x, distance: u * length })
  }
  return result
})()

const spacing = samples[1].distance
export const FOREST_ROAD_LENGTH = samples[samples.length - 1].distance

/** Ein Punkt neben der Straße: `distance` Meter weit hinein, `offset` Meter nach links (negativ: rechts). */
export function forestRoadPoint(distance: number, offset = 0): { x: number; z: number } {
  const index = THREE.MathUtils.clamp(Math.round(distance / spacing), 0, samples.length - 1)
  const { x, z, nx, nz } = samples[index]
  return { x: x + nx * offset, z: z + nz * offset }
}

function distanceToCenter(x: number, z: number): number {
  // Die Waldstraße liegt ganz links vom Anfang der Häuserzeile.
  if (x > ROAD_START_X + 10) return Infinity
  let nearest = Infinity
  for (const sample of samples) nearest = Math.min(nearest, Math.hypot(x - sample.x, z - sample.z))
  return nearest
}

/** Ragen die Zweige einer Tanne dieser Höhe hier nicht auf die Fahrbahn? */
export function clearOfForestRoad(x: number, z: number, height: number): boolean {
  return distanceToCenter(x, z) >= HALF_WIDTH + 0.6 + height * 0.3
}

type Profile = readonly (readonly [offset: number, y: number])[]

/**
 * Ein Band entlang der Straße. `profile` liefert für jeden Stützpunkt den Querschnitt –
 * Abstand zur Mitte (aufsteigend, links positiv) und Höhe.
 */
function addBand(solid: Builder, paint: THREE.Color, profile: (sample: Sample) => Profile): void {
  const positions: number[] = []
  let columns = 0
  for (const sample of samples) {
    const row = profile(sample)
    columns = row.length
    for (const [offset, y] of row) {
      const x = sample.x + sample.nx * offset
      const z = sample.z + sample.nz * offset
      positions.push(x, forestGround(x, z) + y, z)
    }
  }
  const indices: number[] = []
  for (let row = 0; row < samples.length - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column
      const next = a + columns
      // Entlang der Straße × nach links = nach oben – die Flächen zeigen zum Himmel.
      indices.push(a, next, a + 1, a + 1, next, next + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  solid.shape(geometry, 0, 0, 0, 1, paint)
  geometry.dispose()
}

/** Wo der Waldhang liegt: Dort (und nur dort) trägt er den Schnee – die flache Decke spart ihn aus. */
export const HILLSIDE = { startX: ROAD_START_X - 2, endX: -160, minZ: ROAD_CENTER_Z - 64, maxZ: ROAD_CENTER_Z + 64 }

/** Der ansteigende Waldboden; an seinen Rändern liegt er genau auf Höhe der flachen Schneedecke. */
function addHillside(solid: Builder): void {
  // Die erste Reihe liegt einen Meter unter der flachen Decke (knapp darunter) – so ist die Naht
  // zwischen beiden überdeckt und nirgends schimmert ein Spalt.
  const xs: number[] = [HILLSIDE.startX + 1]
  for (let x = HILLSIDE.startX - 1; x >= HILLSIDE.endX; x -= x > -70 ? 2 : 6) xs.push(x)
  if (xs[xs.length - 1] !== HILLSIDE.endX) xs.push(HILLSIDE.endX)
  const zs: number[] = []
  for (let z = HILLSIDE.minZ; z <= HILLSIDE.maxZ; z += 4) zs.push(z)
  const positions: number[] = []
  for (const x of xs) for (const z of zs) positions.push(x, forestGround(x, z) - (x > HILLSIDE.startX ? 0.012 : 0), z)
  const indices: number[] = []
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const a = i * zs.length + j
      const next = a + zs.length
      // x nimmt ab, z nimmt zu: (−x) × (+z) zeigt nach oben.
      indices.push(a, next, a + 1, a + 1, next, next + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // Boden-Schnee: Taut er (Schneekugel, Haus 22), kommt darunter Gras zum Vorschein.
  solid.shape(geometry, 0, 0, 0, 1, col(SNOW_GROUND))
  geometry.dispose()
}

/** Ein Schneehaufen, der auf dem Waldboden liegt. */
function addDrift({ solid }: Builders, x: number, z: number, rx: number, ry: number, rz: number): void {
  solid.sphere(x, forestGround(x, z), z, rx, ry, rz, col(SNOW))
}

/** Hang, Fahrbahn, Fahrspuren und Schneewälle der Waldstraße, dazu ein paar Schneehaufen am Rand. */
export function addForestRoad(builders: Builders): void {
  const { solid, rnd } = builders
  addHillside(solid)
  const flat = (from: number, to: number, y: number): Profile => [
    [from, y],
    [to, y],
  ]
  addBand(solid, col('#cdd4ea'), () => flat(-HALF_WIDTH, HALF_WIDTH, 0.012))
  for (const track of [-0.8, 0.8]) {
    addBand(solid, col('#bcc5df'), () => flat(track - 0.12, track + 0.12, 0.022))
  }

  // Die Schneewälle wachsen aus den Bordsteinen heraus und sind mal höher, mal flacher.
  const phase = rnd.range(0, Math.PI * 2)
  const bank = (distance: number, side: number) =>
    THREE.MathUtils.smoothstep(distance, 0, 4) *
    (0.95 + 0.2 * Math.sin(distance * 0.45 + phase + side) + 0.1 * Math.sin(distance * 1.3 + side * 2))
  const peak = 0.38
  addBand(solid, col(SNOW), ({ distance }) => {
    const height = peak * bank(distance, 1)
    return [
      [HALF_WIDTH, 0.03],
      [HALF_WIDTH + 0.25, height * 0.65],
      [HALF_WIDTH + 0.65, height],
      [HALF_WIDTH + 1.05, height * 0.6],
      [HALF_WIDTH + BANK_WIDTH, -0.02],
    ]
  })
  addBand(solid, col(SNOW), ({ distance }) => {
    const height = peak * bank(distance, -1)
    return [
      [-HALF_WIDTH - BANK_WIDTH, -0.02],
      [-HALF_WIDTH - 1.05, height * 0.6],
      [-HALF_WIDTH - 0.65, height],
      [-HALF_WIDTH - 0.25, height * 0.65],
      [-HALF_WIDTH, 0.03],
    ]
  })

  // Wo die Bordsteine der Häuserzeile enden, liegt ein Haufen Schnee darüber.
  for (const side of [-1, 1]) {
    addMound(builders, ROAD_START_X - 0.3, ROAD_CENTER_Z + side * HALF_WIDTH, 0.9, 0.32, 0.75)
  }
  for (let distance = 3; distance < FOREST_ROAD_LENGTH; distance += rnd.range(2.5, 6)) {
    const side = rnd.chance(0.5) ? 1 : -1
    const { x, z } = forestRoadPoint(distance, side * (HALF_WIDTH + BANK_WIDTH + rnd.range(0.2, 2.6)))
    addDrift(builders, x, z, rnd.range(0.5, 1.3), rnd.range(0.14, 0.36), rnd.range(0.4, 1))
  }
}

/** Wo am Anfang der Waldstraße Laternen stehen – rechts am Rand, auf der Seite der Häuser. */
export function forestRoadLanterns(): { x: number; y: number; z: number }[] {
  return [7, 18, 29].map((distance) => {
    const { x, z } = forestRoadPoint(distance, -(HALF_WIDTH + 0.45))
    return { x, y: forestGround(x, z), z }
  })
}

/**
 * Tannen, die die Straße säumen, und dahinter ein dichter Wald, in dem sie verschwindet.
 * Bleiben stets neben der Fahrbahn.
 */
export function forestRoadTrees(rnd: Random): { x: number; z: number; height: number }[] {
  const trees: { x: number; z: number; height: number }[] = []
  const plant = (x: number, z: number, height: number) => {
    if (clearOfForestRoad(x, z, height)) trees.push({ x, z, height })
  }
  for (let distance = 7; distance < FOREST_ROAD_LENGTH; distance += rnd.range(1.8, 3)) {
    for (const side of [-1, 1]) {
      const height = rnd.range(4.4, 8.4)
      const offset = HALF_WIDTH + 0.8 + height * 0.3 + rnd.range(0, 1.4)
      const near = forestRoadPoint(distance + rnd.range(-0.6, 0.6), side * offset)
      plant(near.x, near.z, height)
      if (rnd.chance(0.75)) {
        const behind = forestRoadPoint(distance + rnd.range(-1, 1), side * (offset + rnd.range(2.2, 4.5)))
        plant(behind.x, behind.z, rnd.range(5, 9.5))
      }
    }
  }
  // Weiter draußen, wo die Straße verschwindet, wird der Wald dicht.
  for (let i = 0; i < 120; i++) plant(rnd.range(-84, -50), rnd.range(-34, 30), rnd.range(5, 10))
  return trees
}
