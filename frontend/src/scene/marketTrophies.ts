import * as THREE from 'three'
import { BAUBLE_COLORS } from '../lib/shop.ts'
import { createRandom, hashSeed } from '../lib/rng.ts'
import { Builder } from './batch.ts'
import { createGlowMaterial } from './materials.ts'
import type { TimeUniform } from './materials.ts'
import { GOLD, IRON, SNOW, STONE, col } from './palette.ts'
import { haloOf } from './props.ts'
import { buildSquirrel } from './squirrel.ts'

/*
 * Trophäen vom Weihnachtsmarkt, die Markt und Straße dauerhaft verändern: Kugeln am großen Baum,
 * Herrnhuter Sterne über den Haustüren und – wer alles hat – das goldene Eichhörnchen vor dem Tor.
 */

/** Poliertes Gold: glänzt auch im Dunkeln ein wenig. */
export function createGoldMaterial(): THREE.MeshPhongMaterial {
  return new THREE.MeshPhongMaterial({ color: '#c98a1c', specular: '#c9b277', shininess: 60, emissive: '#2e1c02' })
}

const ease = (t: number) => THREE.MathUtils.smootherstep(t, 0, 1)
/** Aufploppen mit kleinem Überschwinger. */
const pop = (t: number) => {
  const x = THREE.MathUtils.clamp(t, 0, 1) - 1
  return 1 + 2.4 * x * x * x + 1.4 * x * x
}

// ------------------------------------------------------------ Kugeln am großen Baum

const RADIUS = 0.27
/** Diese Kugel fliegt nach dem Kauf erst nach so vielen Sekunden los – und ist so lange unterwegs. */
export const BAUBLE_FLIGHT = { delay: 0.5, duration: 2.1 }

/** Wo Kugel Nummer `index` hängt: Winkel um den Baum, Abstand und Höhe – unter dem Rand eines Zweigkranzes. */
export function baubleSpot(index: number, firstAngle: number): { angle: number; radius: number; y: number } {
  const tier = [1, 2, 0, 3][index % 4]
  return { angle: firstAngle + index * 2.39996, radius: 3.3 - tier * 0.58 - 0.12, y: 0.9 + tier * 1.6 - 0.14 }
}

export interface TreeBaubles {
  group: THREE.Group
  /** `flyFrom`: Die letzte Kugel kommt von dort angeflogen (sonst hängen alle sofort). */
  set(colors: readonly number[], flyFrom: THREE.Vector3 | null): void
  update(dt: number, time: number): void
  dispose(): void
}

export function createTreeBaubles(
  place: (index: number) => THREE.Vector3, material: THREE.Material, haloMaterial: THREE.Material,
): TreeBaubles {
  const group = new THREE.Group()
  const geometries: THREE.BufferGeometry[] = []
  const models = new Map<number, { solid: THREE.BufferGeometry; halo: THREE.BufferGeometry }>()
  const model = (color: number) => {
    let found = models.get(color)
    if (!found) {
      const paint = col(BAUBLE_COLORS[color].color)
      const b = new Builder()
      // Ursprung an der Öse: So kann die Kugel am Zweig pendeln.
      b.cylinder(0, -0.02, 0, 0.012, 0.012, 0.2, 5, col('#d8c8a0'))
      b.cylinder(0, -0.13, 0, 0.07, 0.07, 0.08, 10, col(GOLD))
      b.sphere(0, -0.17 - RADIUS, 0, RADIUS, RADIUS, RADIUS, paint)
      const band = paint.clone().lerp(col('#ffffff'), 0.55)
      b.within(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -0.17 - RADIUS, 0), () => b.torus(0, 0, 0, RADIUS * 0.985, 0.022, band))
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        b.sphere(Math.cos(a) * RADIUS * 0.9, -0.17 - RADIUS * 0.62, Math.sin(a) * RADIUS * 0.9, 0.028, 0.028, 0.028, col(GOLD))
        // Glanzlicht auf jeder Seite – die Kugel sieht man von überall
        if (i % 2) b.sphere(Math.cos(a) * RADIUS * 0.74, -0.17 - RADIUS * 0.36, Math.sin(a) * RADIUS * 0.74, 0.05, 0.06, 0.05, col('#ffffff'))
      }
      const h = new Builder()
      h.billboard(0, -0.17 - RADIUS, 0, 1.5, 1.5, haloOf(paint, 0.4), { phase: color * 2.1, twinkle: 0.5, interior: 1 })
      found = { solid: b.batch.build('lit'), halo: h.batch.build('glow') }
      geometries.push(found.solid, found.halo)
      models.set(color, found)
    }
    return found
  }

  const baubles: { root: THREE.Group; color: number; home: THREE.Vector3; from: THREE.Vector3 | null; age: number }[] = []
  return {
    group,
    set(colors, flyFrom) {
      while (baubles.length > colors.length) baubles.pop()!.root.removeFromParent()
      colors.forEach((color, index) => {
        const known = baubles[index]
        if (known?.color === color) return
        known?.root.removeFromParent()
        const { solid, halo } = model(color)
        const root = new THREE.Group()
        root.add(new THREE.Mesh(solid, material), new THREE.Mesh(halo, haloMaterial))
        const home = place(index)
        root.position.copy(home)
        const from = flyFrom && index === colors.length - 1 ? flyFrom.clone() : null
        root.visible = !from
        group.add(root)
        baubles[index] = { root, color, home, from, age: from ? 0 : 99 }
      })
    },
    update(dt, time) {
      baubles.forEach((bauble, index) => {
        const { root, home, from } = bauble
        if (from) {
          bauble.age += dt
          const s = THREE.MathUtils.clamp((bauble.age - BAUBLE_FLIGHT.delay) / BAUBLE_FLIGHT.duration, 0, 1)
          root.visible = bauble.age > BAUBLE_FLIGHT.delay
          root.position.lerpVectors(from, home, ease(s))
          root.position.y += Math.sin(s * Math.PI) * 3.2
          root.rotation.y = (1 - s) * 14
          root.scale.setScalar(0.35 + 0.65 * ease(Math.min(1, s * 1.6)))
          if (s >= 1) {
            bauble.from = null
            bauble.age = 0
          }
          return
        }
        bauble.age += dt
        // Schwingt nach dem Aufhängen aus, danach wiegt sie sich nur noch leicht.
        const swing = Math.sin(bauble.age * 6) * Math.exp(-bauble.age * 1.1) * 0.7
        root.rotation.set(Math.sin(time * 1.1 + index) * 0.03, index, swing + Math.sin(time * 0.9 + index * 2) * 0.03)
      })
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose()
    },
  }
}

// ------------------------------------------------------------ Herrnhuter Sterne über den Haustüren

export interface DoorStars {
  group: THREE.Group
  /** Von `from` bis `to` (Welt-x) geht in `seconds` ein Stern nach dem anderen an; null: alle sofort. */
  show(sweep: { from: number; to: number; delay: number; seconds: number } | null): void
  update(dt: number): void
  dispose(): void
}

const STAR_COLORS = ['#ffd24a', '#fff3d6', '#ff6a4a', '#ffd24a', '#fff3d6'] as const

/** `doors`: Aufhängung an der Hauswand über jeder Tür (Weltkoordinaten, die Straße liegt bei +z). */
export function createDoorStars(doors: readonly THREE.Vector3[], time: TimeUniform, solidMaterial: THREE.Material): DoorStars {
  const rnd = createRandom(hashSeed('tuersterne'))
  const solid = new Builder()
  const glow = new Builder()
  const halo = new Builder()
  const iron = col(IRON)
  const up = new THREE.Vector3(0, 1, 0)
  const directions: THREE.Vector3[] = []
  for (const axis of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) directions.push(new THREE.Vector3(...axis))
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) directions.push(new THREE.Vector3(x, y, z).normalize())
  const size = 0.62
  doors.forEach((door, index) => {
    const color = col(STAR_COLORS[index % STAR_COLORS.length])
    // Leuchtet erst, wenn die Grenze beim Anknipsen vorbeigezogen ist (`string`).
    const light = { phase: rnd.range(0, 6), twinkle: 0.1, interior: 1, string: true }
    const z = door.z + 0.62
    const y = door.y - 0.42
    // Geschwungener Ausleger an der Wand
    solid.box(door.x, door.y, door.z + 0.33, 0.03, 0.03, 0.66, iron)
    solid.box(door.x, door.y - 0.12, door.z + 0.02, 0.09, 0.36, 0.03, iron)
    solid.box(door.x, door.y - 0.13, door.z + 0.17, 0.022, 0.022, 0.38, iron, { x: -0.75 })
    solid.box(door.x, door.y - 0.08, z, 0.012, 0.16, 0.012, iron)
    const core = size * 0.17
    glow.sphere(door.x, y, z, core * 1.2, core * 1.2, core * 1.2, color)
    for (const [i, direction] of directions.entries()) {
      const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction))
      const length = size * (i < 6 ? 0.44 : 0.36)
      const reach = core * 0.8 + length / 2
      const shade = color.clone().multiplyScalar(i % 2 ? 0.86 : 1)
      glow.cylinder(door.x + direction.x * reach, y + direction.y * reach, z + direction.z * reach, size * 0.115, 0, length, 5, shade, { x: euler.x, y: euler.y, z: euler.z }, light)
    }
    halo.billboard(door.x, y, z, 2.3, 2.3, haloOf(color, 0.42), light)
  })

  const limit: THREE.IUniform<number> = { value: 1e9 }
  const glowMaterial = createGlowMaterial(time, { fogAmount: 0.5 })
  const haloMaterial = createGlowMaterial(time, { halo: true, fogAmount: 0.6 })
  for (const material of [glowMaterial, haloMaterial]) material.uniforms.uStrings = limit
  const meshes = [
    new THREE.Mesh(solid.batch.build('lit'), solidMaterial),
    new THREE.Mesh(glow.batch.build('glow'), glowMaterial),
    new THREE.Mesh(halo.batch.build('glow'), haloMaterial),
  ]
  const group = new THREE.Group()
  group.visible = false
  for (const mesh of meshes) mesh.frustumCulled = false
  group.add(...meshes)

  let sweep: { from: number; to: number; delay: number; seconds: number; t: number } | null = null
  return {
    group,
    show(next) {
      group.visible = true
      sweep = next && { ...next, t: 0 }
      limit.value = next ? next.from : 1e9
    },
    update(dt) {
      if (!sweep) return
      sweep.t += dt
      const s = (sweep.t - sweep.delay) / sweep.seconds
      if (s < 0) return
      limit.value = THREE.MathUtils.lerp(sweep.from, sweep.to, s)
      if (s >= 1) {
        limit.value = 1e9
        sweep = null
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose()
      glowMaterial.dispose()
      haloMaterial.dispose()
    },
  }
}

// ------------------------------------------------------------ Das goldene Eichhörnchen

export interface GoldenSquirrel {
  group: THREE.Group
  show(delay: number | null): void
  update(dt: number, time: number): void
  dispose(): void
}

/** Statue auf einem Marmorsockel (Ursprung am Boden, schaut nach +z). */
export function createGoldenSquirrel(solidMaterial: THREE.Material, gold: THREE.Material, haloMaterial: THREE.Material): GoldenSquirrel {
  const group = new THREE.Group()
  group.visible = false
  const base = new Builder()
  const marble = col('#efe6da')
  base.box(0, 0.12, 0, 1.3, 0.24, 1.3, col(STONE))
  base.box(0, 0.5, 0, 0.95, 0.56, 0.95, marble)
  base.box(0, 0.82, 0, 1.12, 0.1, 1.12, col(STONE))
  for (const [x, z] of [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] as const) base.sphere(x, 0.24, z, 0.22, 0.09, 0.22, col(SNOW))
  base.box(0, 0.52, 0.48, 0.62, 0.26, 0.02, col(GOLD))
  base.star(0, 0.52, 0.495, 0.09, 0.04, 5, col('#7a4c12'))
  for (const x of [-0.2, 0.2]) base.star(x, 0.52, 0.495, 0.055, 0.024, 5, col('#7a4c12'))
  const baseGeometry = base.batch.build('lit')
  const squirrelGeometry = buildSquirrel()
  const statue = new THREE.Mesh(squirrelGeometry, gold)
  statue.position.y = 0.87
  statue.scale.setScalar(1.15)

  const shine = new Builder()
  shine.billboard(0, 1.65, 0, 4.2, 4.2, haloOf(col('#ffb02e'), 0.13), { phase: 1, twinkle: 0.15, interior: 0 })
  for (const [i, [x, y, z]] of ([[0.35, 2.15, 0.2], [-0.3, 1.9, 0.3], [0.2, 1.35, 0.45], [-0.25, 2.35, -0.3], [0.05, 1.7, 0.42]] as const).entries()) {
    shine.billboard(x, y, z, 0.34, 0.34, haloOf(col('#fff3cf'), 0.7), { phase: i * 11.3, twinkle: 1, interior: 0 })
  }
  const shineGeometry = shine.batch.build('glow')
  group.add(new THREE.Mesh(baseGeometry, solidMaterial), statue, new THREE.Mesh(shineGeometry, haloMaterial))

  let age = 99
  return {
    group,
    show(delay) {
      group.visible = true
      age = delay === null ? 99 : -delay
      group.scale.setScalar(delay === null ? 1 : 1e-4)
    },
    update(dt, time) {
      if (!group.visible) return
      if (age < 4) {
        age += dt
        group.scale.setScalar(Math.max(1e-4, pop(age / 0.8)))
        // Dreht sich beim Erscheinen einmal feierlich um sich selbst.
        statue.rotation.y = (1 - ease(THREE.MathUtils.clamp(age / 2.6, 0, 1))) * Math.PI * 4
      }
      statue.position.y = 0.87 + Math.sin(time * 1.2) * 0.004
    },
    dispose() {
      for (const geometry of [baseGeometry, squirrelGeometry, shineGeometry]) geometry.dispose()
    },
  }
}
