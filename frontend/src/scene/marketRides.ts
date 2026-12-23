import * as THREE from 'three'
import { createRandom, hashSeed } from '../lib/rng.ts'
import { Builder } from './batch.ts'
import { buildStandingElf } from './elf.ts'
import { INSIDE, marketBulb } from './marketStalls.ts'
import { BERRY, BULB_COLORS, GOLD, PINE, SNOW, WOOD_DARK, col } from './palette.ts'
import { addGift, addSnowman, decoGlow, haloOf } from './props.ts'
import type { Builders } from './props.ts'
import { buildSquirrel } from './squirrel.ts'

/*
 * Fahrgeschäfte des Weihnachtsmarkts: Kinderkarussell, Riesenrad und die kleine Eisenbahn,
 * die um den Baum fährt. Alle drehen sich nur, solange der Markt geöffnet ist (`power`).
 */

export interface RideMaterials {
  solid: THREE.Material
  glow: THREE.Material
  halo: THREE.Material
}

export interface Ride {
  group: THREE.Group
  update(dt: number, time: number, power: number): void
  /** Antippen: Für ein paar Sekunden geht es schneller. */
  boost(): void
  /** Mitfahren: wo man sitzt und wohin man schaut (Weltkoordinaten), jedes Bild neu. */
  rideView?(position: THREE.Vector3, target: THREE.Vector3): void
  dispose(): void
}

const TAU = Math.PI * 2
const FLAT = { x: -Math.PI / 2 }
const UP = new THREE.Vector3(0, 1, 0)

function createBuilders(seed: string): Builders {
  return { solid: new Builder(), glow: new Builder(), halo: new Builder(), rnd: createRandom(hashSeed('markt', seed)) }
}

/** Macht aus den Sammlern Netze (leere werden übersprungen) und merkt sich die Geometrien zum Aufräumen. */
function toMeshes(b: Builders, materials: RideMaterials, geometries: THREE.BufferGeometry[]): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  for (const [builder, kind, material] of [
    [b.solid, 'lit', materials.solid],
    [b.glow, 'glow', materials.glow],
    [b.halo, 'glow', materials.halo],
  ] as const) {
    if (builder.batch.isEmpty) continue
    const geometry = builder.batch.build(kind)
    geometries.push(geometry)
    meshes.push(new THREE.Mesh(geometry, material))
  }
  return meshes
}

/** Ein Stab von a nach b. */
function rod(b: Builder, from: THREE.Vector3, to: THREE.Vector3, radius: number, color: THREE.Color, segments = 6): void {
  const direction = to.clone().sub(from)
  const length = direction.length()
  const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
  const middle = from.clone().add(to).multiplyScalar(0.5)
  b.cylinder(middle.x, middle.y, middle.z, radius, radius, length, segments, color, { x: rotation.x, y: rotation.y, z: rotation.z })
}

/** Beschleunigt kurz und lässt dann langsam nach. */
class Boost {
  private left = 0
  trigger(): void {
    this.left = 5
  }
  factor(dt: number): number {
    this.left = Math.max(0, this.left - dt)
    return 1 + 2.4 * Math.min(1, this.left / 1.5)
  }
}

// --------------------------------------------------------------- Karussell

const CAROUSEL = { radius: 2.3, canopy: 3.05, poles: 1.7 }

/** Sitz-Rentier, schaut nach +x; Ursprung an der Stange in Sattelhöhe. */
function addSeatReindeer(b: Builder, fur: THREE.Color, saddle: THREE.Color): void {
  const dark = col('#3a2418')
  const antler = col('#e3c39c')
  b.sphere(0, 0, 0, 0.36, 0.17, 0.15, fur)
  b.cylinder(0.27, 0.15, 0, 0.07, 0.06, 0.3, 8, fur, { z: -0.6 })
  b.sphere(0.42, 0.33, 0, 0.11, 0.09, 0.09, fur)
  b.sphere(0.53, 0.3, 0, 0.06, 0.05, 0.05, col('#e3c39c'))
  b.sphere(0.59, 0.31, 0, 0.03, 0.03, 0.03, col(BERRY))
  for (const side of [-1, 1]) {
    b.sphere(0.46, 0.37, side * 0.06, 0.018, 0.022, 0.012, dark)
    b.cylinder(0.38, 0.5, side * 0.06, 0.015, 0.012, 0.18, 6, antler, { x: side * 0.4 })
    b.cylinder(0.42, 0.56, side * 0.11, 0.012, 0.01, 0.1, 6, antler, { z: -0.8 })
    // Galopp: Vorderbeine nach vorn, Hinterbeine nach hinten
    b.cylinder(0.25, -0.2, side * 0.08, 0.035, 0.03, 0.34, 6, fur, { z: 0.8 })
    b.cylinder(-0.25, -0.2, side * 0.08, 0.035, 0.03, 0.34, 6, fur, { z: -0.8 })
    b.sphere(0.38, -0.32, side * 0.08, 0.04, 0.03, 0.04, dark)
    b.sphere(-0.38, -0.32, side * 0.08, 0.04, 0.03, 0.04, dark)
  }
  // Sattel hinter der Stange; wo die Stange durch den Körper geht, sitzen Messingmanschetten.
  b.box(-0.17, 0.16, 0, 0.24, 0.05, 0.3, saddle)
  b.box(-0.17, 0.13, 0, 0.28, 0.02, 0.33, col(GOLD))
  b.cylinder(0, 0.17, 0, 0.055, 0.055, 0.05, 10, col(GOLD))
  b.cylinder(0, -0.16, 0, 0.055, 0.055, 0.05, 10, col(GOLD))
  for (const side of [-1, 1]) b.box(-0.17, -0.02, side * 0.17, 0.02, 0.26, 0.012, col('#3a2418'))
  b.sphere(-0.37, 0.06, 0, 0.05, 0.05, 0.05, col('#fff8ee'))
}

/** Sitz-Schlitten, fährt nach +x. */
function addSeatSleigh(b: Builder, paint: THREE.Color): void {
  const gold = col(GOLD)
  b.box(0, 0, 0, 0.62, 0.3, 0.44, paint)
  b.box(-0.28, 0.2, 0, 0.1, 0.45, 0.44, paint)
  b.sphere(0.3, 0.06, 0, 0.1, 0.18, 0.22, paint)
  b.box(0, 0.16, 0, 0.62, 0.03, 0.46, gold)
  for (const side of [-1, 1]) {
    b.box(0, -0.24, side * 0.17, 0.72, 0.03, 0.03, gold)
    b.cylinder(0.38, -0.17, side * 0.17, 0.025, 0.025, 0.16, 6, gold, { z: 0.6 })
    for (const x of [-0.2, 0.2]) b.box(x, -0.18, side * 0.17, 0.03, 0.12, 0.03, gold)
  }
  b.box(-0.04, 0.12, 0, 0.36, 0.06, 0.36, col('#7b3b34'))
}

/** Sitz als großes Geschenk. */
function addSeatPresent(b: Builder): void {
  b.box(0, 0, 0, 0.5, 0.42, 0.42, col('#3f7a5f'))
  b.box(0, 0, 0, 0.1, 0.44, 0.44, col(BERRY))
  b.box(0, 0, 0, 0.52, 0.44, 0.1, col(BERRY))
  b.sphere(-0.06, 0.25, 0, 0.09, 0.05, 0.05, col(BERRY))
  b.sphere(0.06, 0.25, 0, 0.09, 0.05, 0.05, col(BERRY))
}

export interface Carousel extends Ride {
  /** Easter Egg nach der Schneeballschlacht: das Eichhörnchen auf dem ersten Rentier. */
  squirrel: THREE.Object3D
  /** Der Wichtel im roten Schlitten. */
  rider: THREE.Object3D
}

export function createCarousel(materials: RideMaterials): Carousel {
  const geometries: THREE.BufferGeometry[] = []
  const group = new THREE.Group()
  const red = col('#c4463c')
  const cream = col('#fff2dc')
  const gold = col(GOLD)
  const warm = col('#ffd58a')

  // Fester Unterbau mit Stufe und Lichtschein auf dem Boden
  const base = createBuilders('karussell-sockel')
  base.solid.cylinder(0, 0.09, 0, 2.55, 2.55, 0.18, 36, col('#7b3b34'))
  base.solid.cylinder(0, 0.185, 0, 2.47, 2.47, 0.02, 36, gold)
  base.halo.quad(0, 0.04, 0, 10, 10, haloOf(warm, 0.34), FLAT, INSIDE)
  group.add(...toMeshes(base, materials, geometries))

  const rotor = new THREE.Group()
  const b = createBuilders('karussell')
  const { solid, glow, halo } = b
  const { radius, canopy, poles } = CAROUSEL
  solid.cylinder(0, 0.25, 0, radius, radius, 0.12, 36, col('#e9d8bf'))
  for (let i = 0; i < 12; i++) {
    solid.disc(0, 0.312, 0, radius - 0.06, i % 2 ? red : cream, { segments: 3, start: (i * TAU) / 12, length: TAU / 12, rotation: FLAT })
  }
  solid.cylinder(0, 0.27, 0, radius + 0.03, radius + 0.03, 0.08, 36, gold)
  // Mittelsäule mit Spiegeln, die von innen leuchten
  solid.cylinder(0, 1.68, 0, 0.42, 0.42, 2.74, 12, red)
  for (const y of [0.42, 2.95]) solid.cylinder(0, y, 0, 0.47, 0.47, 0.12, 12, gold)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU
    glow.box(Math.cos(angle) * 0.43, 1.68, -Math.sin(angle) * 0.43, 0.22, 1.5, 0.02, [col('#ffe6b0'), col('#bfe3ff')], { y: angle + Math.PI / 2 }, INSIDE)
  }
  // Dach aus rot-weißen Bahnen
  for (let i = 0; i < 12; i++) {
    // Ohne Bodendeckel: Der läge genau auf der Dachunterseite und flimmerte mit ihr.
    const cone = new THREE.ConeGeometry(2.75, 1.1, 2, 1, true, (i * TAU) / 12, TAU / 12)
    solid.shape(cone, 0, canopy + 0.55, 0, 1, i % 2 ? red : cream)
    cone.dispose()
  }
  solid.disc(0, canopy, 0, 2.74, col('#6b3130'), { segments: 24, rotation: { x: Math.PI / 2 } })
  solid.cone(0, canopy + 1.05, 0, 0.18, 0.45, 8, gold)
  const topLight = { ...decoGlow(b.rnd, 0.3), interior: 1 }
  glow.star(0, canopy + 1.72, 0, 0.26, 0.11, 5, gold, topLight)
  glow.star(0, canopy + 1.72, 0, 0.26, 0.11, 5, gold, topLight)
  halo.billboard(0, canopy + 1.72, 0, 1.6, 1.6, haloOf(gold, 0.5), topLight)
  // Behang mit Bogenkante und Lämpchen ringsum
  const bulbs = BULB_COLORS.multi.map(col)
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * TAU
    const x = Math.cos(angle)
    const z = -Math.sin(angle)
    solid.box(x * 2.74, canopy - 0.12, z * 2.74, 0.72, 0.26, 0.04, i % 2 ? gold : red, { y: angle + Math.PI / 2 })
    solid.sphere(x * 2.74, canopy - 0.25, z * 2.74, 0.16, 0.09, 0.04, i % 2 ? red : gold)
    marketBulb(b, x * 2.8, canopy - 0.36, z * 2.8, bulbs[i % bulbs.length], 0.06, 0.5)
  }
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) / 12) * TAU
    for (let step = 1; step <= 3; step++) {
      const t = step / 4
      const r = 2.78 * (1 - t)
      marketBulb(b, Math.cos(angle) * r, canopy + 1.1 * t + 0.04, -Math.sin(angle) * r, col('#ffe2a0'), 0.05, 0.35)
    }
  }
  // Messingstangen – nur die Rentiere hängen an Stangen; Schlitten und Geschenk stehen auf dem Boden.
  for (let i = 0; i < 6; i += 2) {
    const angle = (i / 6) * TAU
    solid.cylinder(Math.cos(angle) * poles, (canopy + 0.32) / 2, -Math.sin(angle) * poles, 0.035, 0.035, canopy - 0.32, 8, gold)
  }
  rotor.add(...toMeshes(b, materials, geometries))

  // Sitze, die an den Stangen auf und ab schwingen
  const seats: THREE.Group[] = []
  const paints = [col('#9a6a44'), col('#c4463c'), col('#f3ead9'), null, col('#9a6a44'), col('#3a6ea5')]
  paints.forEach((paint, index) => {
    const seatBuilder = new Builder()
    if (index === 3) addSeatPresent(seatBuilder)
    else if (index === 1 || index === 5) addSeatSleigh(seatBuilder, paint!)
    else addSeatReindeer(seatBuilder, paint!, index === 2 ? col('#3a6ea5') : red)
    const geometry = seatBuilder.batch.build('lit')
    geometries.push(geometry)
    const seat = new THREE.Group()
    seat.add(new THREE.Mesh(geometry, materials.solid))
    const angle = (index / 6) * TAU
    // Schlitten (Kufen 0,255 unter der Mitte) und Geschenk stehen auf der Bühne (Oberkante 0,312).
    const floorY = index === 3 ? 0.53 : 0.57
    seat.position.set(Math.cos(angle) * poles, index % 2 === 0 ? 1 : floorY, -Math.sin(angle) * poles)
    seat.rotation.y = angle + Math.PI / 2
    rotor.add(seat)
    seats.push(seat)
  })

  // Ein Wichtel fährt im roten Schlitten mit.
  const elfGeometry = buildStandingElf(2)
  geometries.push(elfGeometry)
  const rider = new THREE.Mesh(elfGeometry, materials.solid)
  rider.scale.setScalar(0.5)
  rider.position.set(-0.05, -0.12, 0)
  rider.rotation.y = Math.PI / 2
  seats[1].add(rider)

  const squirrelGeometry = buildSquirrel()
  geometries.push(squirrelGeometry)
  const squirrel = new THREE.Mesh(squirrelGeometry, materials.solid)
  squirrel.scale.setScalar(0.44)
  squirrel.position.set(-0.19, 0.17, 0)
  squirrel.rotation.y = Math.PI / 2
  squirrel.visible = false
  seats[0].add(squirrel)

  group.add(rotor)
  const boost = new Boost()
  let spin = 0
  return {
    group,
    squirrel,
    rider,
    rideView(position, target) {
      // Auf dem weißen Rentier: knapp hinter dem Sattel sitzen und in Fahrtrichtung schauen.
      seats[2].localToWorld(position.set(-0.3, 0.78, 0))
      seats[2].localToWorld(target.set(3.5, 0.35, 0))
    },
    update(dt, time, power) {
      spin += dt * 0.5 * power * boost.factor(dt)
      rotor.rotation.y = spin
      seats.forEach((seat, index) => {
        // Rentiere galoppieren an ihren Stangen auf und ab, Schlitten und Geschenk schaukeln nur.
        if (index % 2 === 0) seat.position.y = 1 + 0.16 * Math.sin(spin * 5 + (index * TAU) / 3)
        else seat.rotation.z = Math.sin(spin * 4 + index) * 0.04
      })
      rider.rotation.z = Math.sin(time * 3) * 0.06
    },
    boost: () => boost.trigger(),
    dispose() {
      for (const geometry of geometries) geometry.dispose()
    },
  }
}

// --------------------------------------------------------------- Riesenrad

const WHEEL = { hub: 7.4, rim: 5.3, gondolas: 12 }
const GONDOLA_COLORS = ['#c4463c', '#3f7a5f', '#d9a441', '#3a6ea5', '#b77fb0', '#e07a3a']

/** Offene Gondel, die am Drehpunkt (Ursprung) hängt. Weiß – die Farbe kommt pro Gondel dazu. */
function buildGondola(): THREE.BufferGeometry {
  const b = new Builder()
  const white = col('#ffffff')
  const pale = col('#e8e4ee')
  const dark = col('#3b3540')
  b.cylinder(0, 0, 0, 0.06, 0.06, 0.95, 8, dark, { x: Math.PI / 2 })
  b.box(0, -0.2, 0, 0.05, 0.4, 0.05, dark)
  b.pyramid(0, -0.46, 0, 0.98, 0.18, 0.86, white)
  b.box(0, -0.47, 0, 0.98, 0.06, 0.86, pale)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.42, -0.75, sz * 0.36, 0.04, 0.56, 0.04, dark)
  b.box(0, -1.04, 0, 0.9, 0.06, 0.78, dark)
  b.box(0, -0.92, 0.38, 0.9, 0.2, 0.03, white)
  b.box(0, -0.92, -0.38, 0.9, 0.2, 0.03, white)
  b.box(0.44, -0.92, 0, 0.03, 0.2, 0.78, white)
  b.box(-0.44, -0.92, 0, 0.03, 0.2, 0.78, white)
  b.box(0, -0.88, 0, 0.5, 0.06, 0.4, pale)
  return b.batch.build('lit')
}

export interface FerrisWheel extends Ride {
  /** Fährt in der ersten Gondel mit – dort sitzt nach Haus 5 der Mondstaub-Mann. */
  passenger: THREE.Group
  /** Je Gondel eine Gruppe, die mitfährt (Ursprung am Drehpunkt der Gondel, hängt senkrecht). */
  passengers: THREE.Group[]
  /** Wo man in Gondel `index` sitzt (Weltkoordinaten, Augenhöhe) – zum Mitfahren. */
  seat(index: number, out: THREE.Vector3): THREE.Vector3
}

export function createFerrisWheel(materials: RideMaterials): FerrisWheel {
  const geometries: THREE.BufferGeometry[] = []
  const group = new THREE.Group()
  const { hub, rim } = WHEEL
  const steel = col('#e9e4f0')
  const red = col('#b4403a')
  const gold = col(GOLD)

  // Gestell: zwei A-Böcke, Achse, Plattform mit Lichtern
  const frame = createBuilders('riesenrad-gestell')
  frame.solid.box(0, 0.15, 0, 7.6, 0.3, 3.2, col('#6b3130'))
  frame.solid.box(0, 0.31, 0, 7.7, 0.04, 3.3, gold)
  for (const side of [-1, 1]) {
    const top = new THREE.Vector3(0, hub, side * 0.72)
    for (const lean of [-1, 1]) rod(frame.solid, new THREE.Vector3(lean * 3.1, 0.3, side * 1.3), top, 0.11, steel, 8)
    rod(frame.solid, new THREE.Vector3(-1.75, 3.6, side * 1.0), new THREE.Vector3(1.75, 3.6, side * 1.0), 0.06, steel)
  }
  frame.solid.cylinder(0, hub, 0, 0.16, 0.16, 1.7, 12, col('#8a8496'), { x: Math.PI / 2 })
  const warmBulbs = BULB_COLORS.gold.map(col)
  for (let i = 0; i <= 18; i++) marketBulb(frame, -3.7 + (i / 18) * 7.4, 0.42, 1.62, warmBulbs[i % 2], 0.07, 0.3)
  frame.halo.quad(0, 0.05, 1.5, 12, 7, haloOf(col('#ffcf8a'), 0.3), FLAT, INSIDE)
  group.add(...toMeshes(frame, materials, geometries))

  // Das Rad selbst: zwei Felgen, Speichen, Lichter
  const rotor = new THREE.Group()
  rotor.position.y = hub
  const b = createBuilders('riesenrad')
  const ring = (radius: number, z: number, thickness: number, color: THREE.Color) => {
    const segments = 36
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * TAU
      const a1 = ((i + 1) / segments) * TAU
      b.solid.slab([Math.cos(a0) * radius, Math.sin(a0) * radius], [Math.cos(a1) * radius, Math.sin(a1) * radius], thickness, z + 0.05, z - 0.05, color)
    }
  }
  const multi = BULB_COLORS.multi.map(col)
  for (const z of [-0.5, 0.5]) {
    ring(rim, z, 0.14, red)
    ring(rim * 0.62, z, 0.08, steel)
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * TAU
      rod(b.solid, new THREE.Vector3(0, 0, z * 1.3), new THREE.Vector3(Math.cos(angle) * rim, Math.sin(angle) * rim, z), 0.035, steel)
    }
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * TAU
      marketBulb(b, Math.cos(angle) * (rim + 0.1), Math.sin(angle) * (rim + 0.1), z * 1.12, multi[i % multi.length], 0.08, 0.6)
    }
  }
  for (let i = 0; i < 16; i++) {
    const angle = ((i + 0.5) / 16) * TAU
    for (let step = 1; step <= 3; step++) {
      const r = (rim * step) / 4
      marketBulb(b, Math.cos(angle) * r, Math.sin(angle) * r, 0.62, col('#ffe2a0'), 0.065, 0.25)
    }
    b.solid.box(Math.cos(angle) * rim, Math.sin(angle) * rim, 0, 0.06, 0.06, 1.0, steel)
  }
  const rosette = { ...decoGlow(b.rnd, 0.2), interior: 1 }
  for (const z of [-0.72, 0.72]) {
    b.glow.star(0, 0, z, 0.9, 0.38, 8, gold, rosette)
    b.halo.billboard(0, 0, z * 1.1, 3.2, 3.2, haloOf(gold, 0.42), rosette)
  }
  b.halo.billboard(0, 0, 0, rim * 2.8, rim * 2.8, haloOf(col('#ff9fd0'), 0.07), rosette)
  rotor.add(...toMeshes(b, materials, geometries))
  group.add(rotor)

  // Gondeln hängen immer senkrecht – eine Instanz je Gondel.
  const gondolaGeometry = buildGondola()
  geometries.push(gondolaGeometry)
  const gondolas = new THREE.InstancedMesh(gondolaGeometry, materials.solid, WHEEL.gondolas)
  const tint = new THREE.Color()
  for (let i = 0; i < WHEEL.gondolas; i++) gondolas.setColorAt(i, tint.set(GONDOLA_COLORS[i % GONDOLA_COLORS.length]))
  gondolas.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, hub, 0), rim + 2)
  group.add(gondolas)

  const passengers = Array.from({ length: WHEEL.gondolas }, () => {
    const rider = new THREE.Group()
    group.add(rider)
    return rider
  })
  const passenger = passengers[0]

  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const axis = new THREE.Vector3(0, 0, 1)
  const one = new THREE.Vector3(1, 1, 1)
  const boost = new Boost()
  let spin = 0
  const place = (time: number) => {
    rotor.rotation.z = spin
    for (let i = 0; i < WHEEL.gondolas; i++) {
      const angle = spin + (i / WHEEL.gondolas) * TAU
      position.set(Math.cos(angle) * rim, hub + Math.sin(angle) * rim, 0)
      rotation.setFromAxisAngle(axis, Math.sin(time * 1.3 + i * 1.7) * 0.05)
      gondolas.setMatrixAt(i, matrix.compose(position, rotation, one))
      passengers[i].position.copy(position)
      passengers[i].quaternion.copy(rotation)
    }
    gondolas.instanceMatrix.needsUpdate = true
  }
  place(0)
  return {
    group,
    passenger,
    passengers,
    update(dt, time, power) {
      spin -= dt * 0.11 * power * boost.factor(dt)
      place(time)
    },
    boost: () => boost.trigger(),
    seat(index, out) {
      const angle = spin + (index / WHEEL.gondolas) * TAU
      // Die Gondel hängt unter ihrem Drehpunkt; man sitzt mit den Augen knapp über der Brüstung.
      out.set(Math.cos(angle) * rim, hub + Math.sin(angle) * rim - 0.62, 0)
      return group.localToWorld(out)
    },
    dispose() {
      gondolas.dispose()
      for (const geometry of geometries) geometry.dispose()
    },
  }
}

// --------------------------------------------------------------- Eisenbahn

/** Wagen auf dem Kreis: Winkel und Abstand der Wagen (Bogenmaß) – die Lok vorn. */
const CARS = [0, -0.24, -0.46, -0.68, -0.9]

function carMatrix(angle: number, radius: number): THREE.Matrix4 {
  // Ein Wagen, der nach +x schaut, fährt mit wachsendem Winkel gegen den Uhrzeigersinn (von oben).
  return new THREE.Matrix4().makeRotationY(angle + Math.PI / 2).setPosition(Math.cos(angle) * radius, 0, -Math.sin(angle) * radius)
}

/** Halbe Länge der Wagen (Lok mit Puffern, Tender, Anhänger) – dort sitzen die Kupplungen. */
const CAR_FRONT = [0.62, 0.31, 0.37, 0.37, 0.37]
const CAR_REAR = [0.57, 0.31, 0.37, 0.37, 0.37]

/** Kupplungsstange vom vorderen Ende eines Wagens zum hinteren Ende des Wagens davor (Wagen-Koordinaten). */
function addCoupling(b: Builders, index: number, radius: number): void {
  const mine = carMatrix(CARS[index], radius).invert()
  const ahead = carMatrix(CARS[index - 1], radius).premultiply(mine)
  const from = new THREE.Vector3(CAR_FRONT[index], 0.19, 0)
  const to = new THREE.Vector3(-CAR_REAR[index - 1], 0.19, 0).applyMatrix4(ahead)
  const mid = from.clone().add(to).multiplyScalar(0.5)
  const delta = to.clone().sub(from)
  const iron = col('#2b2b33')
  b.solid.box(mid.x, mid.y, mid.z, delta.length() + 0.04, 0.05, 0.05, iron, { y: Math.atan2(-delta.z, delta.x) })
  for (const end of [from, to]) b.solid.sphere(end.x, end.y, end.z, 0.045, 0.045, 0.045, col(GOLD))
}

function addWheels(b: Builder, xs: readonly number[]): void {
  for (const side of [-1, 1]) {
    for (const x of xs) {
      b.cylinder(x, 0.12, side * 0.23, 0.11, 0.11, 0.05, 12, col('#c4463c'), { x: Math.PI / 2 })
      b.sphere(x, 0.12, side * 0.26, 0.035, 0.035, 0.02, col(GOLD))
    }
  }
}

function addLocomotive(b: Builders): void {
  const { solid, glow, halo, rnd } = b
  const green = col('#2f6f56')
  const black = col('#2b2b33')
  const red = col('#c4463c')
  const gold = col(GOLD)
  solid.box(0, 0.19, 0, 1.02, 0.1, 0.44, black)
  addWheels(solid, [-0.3, 0.04, 0.32])
  solid.cylinder(0.16, 0.4, 0, 0.18, 0.18, 0.64, 14, green, { z: Math.PI / 2 })
  for (const x of [-0.06, 0.18, 0.42]) solid.cylinder(x, 0.4, 0, 0.187, 0.187, 0.03, 14, gold, { z: Math.PI / 2 })
  solid.cylinder(0.49, 0.4, 0, 0.17, 0.17, 0.04, 14, black, { z: Math.PI / 2 })
  solid.cylinder(0.36, 0.66, 0, 0.06, 0.09, 0.22, 10, black)
  solid.cylinder(0.36, 0.78, 0, 0.1, 0.1, 0.04, 10, gold)
  solid.sphere(0.08, 0.6, 0, 0.08, 0.07, 0.08, gold)
  // Offener Führerstand: Brüstung, Eckpfosten und Dach – man sieht, wer drinnen lenkt.
  solid.box(-0.33, 0.25, 0, 0.36, 0.02, 0.44, col(WOOD_DARK))
  solid.box(-0.17, 0.54, 0, 0.04, 0.56, 0.46, red)
  for (const side of [-1, 1]) {
    solid.box(-0.35, 0.38, side * 0.21, 0.32, 0.26, 0.04, red)
    solid.box(-0.49, 0.64, side * 0.21, 0.04, 0.36, 0.04, red)
    solid.box(-0.35, 0.51, side * 0.215, 0.32, 0.025, 0.05, gold)
  }
  for (const side of [-1, 1]) solid.box(-0.14, 0.6, side * 0.12, 0.01, 0.14, 0.12, col('#ffe6b0'))
  solid.box(-0.33, 0.84, 0, 0.48, 0.05, 0.54, black)
  solid.box(0.57, 0.14, 0, 0.1, 0.1, 0.4, red, { z: 0.5 })
  const lamp = col('#fff3c4')
  const light = { phase: rnd.range(0, 60), twinkle: 0, interior: 1 }
  glow.box(0.53, 0.56, 0, 0.06, 0.09, 0.1, lamp, undefined, light)
  halo.billboard(0.56, 0.56, 0, 0.9, 0.9, haloOf(lamp, 0.6), light)
  halo.quad(1.3, 0.04, 0, 1.6, 0.9, haloOf(lamp, 0.25), FLAT, light)
}

function addTender(b: Builders): void {
  b.solid.box(0, 0.19, 0, 0.62, 0.1, 0.44, col('#2b2b33'))
  addWheels(b.solid, [-0.18, 0.18])
  b.solid.box(0, 0.36, 0, 0.6, 0.26, 0.44, col('#c4463c'))
  b.solid.sphere(0, 0.5, 0, 0.27, 0.07, 0.19, col('#2b2b33'))
}

function addWagon(b: Builders, kind: number): void {
  const { solid } = b
  const paint = col(['#3a6ea5', '#d9a441', '#3f7a5f'][kind % 3])
  solid.box(0, 0.19, 0, 0.74, 0.1, 0.44, col('#2b2b33'))
  addWheels(solid, [-0.22, 0.22])
  solid.box(0, 0.3, 0, 0.72, 0.12, 0.44, paint)
  for (const side of [-1, 1]) solid.box(0, 0.42, side * 0.21, 0.72, 0.14, 0.03, paint)
  solid.box(0.35, 0.42, 0, 0.03, 0.14, 0.44, paint)
  solid.box(-0.35, 0.42, 0, 0.03, 0.14, 0.44, paint)
  if (kind === 0) {
    addGift(b, -0.15, 0.36, 0, 0.3, 0.26, 0.3)
    addGift(b, 0.17, 0.36, 0.02, 0.24, 0.2, 0.24)
    addGift(b, 0.15, 0.56, 0, 0.16, 0.14, 0.16)
  } else if (kind === 1) {
    solid.cylinder(0, 0.42, 0, 0.04, 0.04, 0.1, 6, col(WOOD_DARK))
    for (let tier = 0; tier < 3; tier++) solid.cone(0, 0.45 + tier * 0.15, 0, 0.24 - tier * 0.06, 0.28, 8, col(PINE[tier]))
    const bulbs = BULB_COLORS.multi.map(col)
    for (let i = 0; i < 9; i++) {
      const y = 0.52 + i * 0.045
      const r = 0.2 - i * 0.018
      marketBulb(b, Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r, bulbs[i % bulbs.length], 0.025, 0.6)
    }
    solid.star(0, 1.0, 0, 0.07, 0.03, 5, col(GOLD))
  } else {
    solid.sphere(0, 0.42, 0, 0.34, 0.1, 0.2, col(SNOW))
    addSnowman(b, 0, 0, col(BERRY), 0.32)
  }
}

export interface Train extends Ride {
  /** Fährt im letzten Wagen (dem mit dem Schneemann) mit – Ursprung am Wagenboden, Blick nach vorn (+x). */
  passenger: THREE.Group
  /** Der Führerstand der Lok – Ursprung am Lokboden, Blick nach vorn (+x). */
  cab: THREE.Group
  /** Der Wichtel, der die Lok heizt. */
  driver: THREE.Object3D
}

export function createTrain(materials: RideMaterials, radius: number): Train {
  const geometries: THREE.BufferGeometry[] = []
  const group = new THREE.Group()
  const rotor = new THREE.Group()
  const b = createBuilders('eisenbahn')
  CARS.forEach((angle, index) => {
    const lift = new THREE.Matrix4().makeTranslation(0, 0.06, 0)
    b.solid.within(carMatrix(angle, radius).multiply(lift), () => {
      // Die Glüh-Sammler teilen sich dieselbe Lage.
      b.glow.within(carMatrix(angle, radius).multiply(lift), () => {
        b.halo.within(carMatrix(angle, radius).multiply(lift), () => {
          if (index === 0) addLocomotive(b)
          else if (index === 1) addTender(b)
          else addWagon(b, index - 2)
          if (index > 0) addCoupling(b, index, radius)
        })
      })
    })
  })
  rotor.add(...toMeshes(b, materials, geometries))

  // Der Lokführer ist ein Wichtel – und aus dem Schornstein steigen Dampfwölkchen.
  const cab = new THREE.Group()
  cab.applyMatrix4(carMatrix(CARS[0], radius))
  const elfGeometry = buildStandingElf(3)
  geometries.push(elfGeometry)
  const driver = new THREE.Mesh(elfGeometry, materials.solid)
  driver.scale.setScalar(0.34)
  // Der Wichtel heizt hinten links – vorn rechts am Fenster lenkt ein Eichhörnchen.
  driver.position.set(-0.4, 0.2, -0.1)
  driver.rotation.y = Math.PI / 2
  cab.add(driver)
  const puffGeometry = new THREE.IcosahedronGeometry(1, 1)
  geometries.push(puffGeometry)
  const puffMaterial = new THREE.MeshLambertMaterial({ color: '#f4f6ff', emissive: '#3a3f5a' })
  const puffs = Array.from({ length: 4 }, () => {
    const puff = new THREE.Mesh(puffGeometry, puffMaterial)
    cab.add(puff)
    return puff
  })
  rotor.add(cab)
  const passenger = new THREE.Group()
  passenger.applyMatrix4(carMatrix(CARS[CARS.length - 1], radius).multiply(new THREE.Matrix4().makeTranslation(0, 0.06, 0)))
  rotor.add(passenger)
  group.add(rotor)

  const boost = new Boost()
  let spin = 0
  let chuff = 0
  const carSpot = (offset: number, height: number, out: THREE.Vector3) => {
    const angle = offset + rotor.rotation.y
    out.set(Math.cos(angle) * radius, height, -Math.sin(angle) * radius)
    return group.localToWorld(out)
  }
  return {
    group,
    passenger,
    cab,
    driver,
    rideView(position, target) {
      // Auf dem Tender sitzen (er hat keine Ladung im Weg): vorn dampft die Lok, dahinter die Strecke.
      carSpot(CARS[1], 1.45, position)
      carSpot(CARS[0] + 0.95, 0.7, target)
    },
    update(dt, time, power) {
      const speed = 0.3 * power * boost.factor(dt)
      spin += dt * speed
      chuff += dt * (0.6 + speed * 2.6)
      rotor.rotation.y = spin
      puffs.forEach((puff, index) => {
        const t = (chuff * 0.8 + index / puffs.length) % 1
        puff.visible = power > 0.05
        puff.position.set(0.36 - t * 0.5, 0.92 + t * 0.55, Math.sin(t * 5 + index) * 0.05)
        puff.scale.setScalar(Math.max(0.001, Math.sin(Math.PI * t) * (0.07 + t * 0.08)))
      })
      driver.position.y = 0.2 + Math.abs(Math.sin(time * 4)) * 0.02
    },
    boost: () => boost.trigger(),
    dispose() {
      puffMaterial.dispose()
      for (const geometry of geometries) geometry.dispose()
    },
  }
}
