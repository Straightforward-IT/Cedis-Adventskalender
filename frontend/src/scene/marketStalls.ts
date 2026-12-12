import * as THREE from 'three'
import type { Glow } from './batch.ts'
import { BERRY, GOLD, IRON, PINE, SNOW, WOOD, WOOD_DARK, col, shade } from './palette.ts'
import { addBulb, decoGlow, haloOf } from './props.ts'
import type { Builders } from './props.ts'

/*
 * Die Buden des Weihnachtsmarkts. Jede wird in eigenen Koordinaten gebaut: Ursprung am Boden
 * in der Mitte, die Theke zeigt nach +z (vom Baum weg, zum Rundgang), die Rückwand zum Baum.
 * Der Giebel zeigt nach vorn – mit Lichterkette an beiden Dachkanten.
 */

export const STALL = {
  width: 3.2,
  depth: 2,
  /** Höhe der Seitenwände (Traufe). */
  eave: 2.5,
  ridge: 3.55,
  /** Oberkante der Theke. */
  counter: 1.08,
  /** Unterkante der Blende über der Öffnung – darauf sitzt das Schild. */
  header: 2.06,
}

const OVERHANG = 0.28

/** Unterseite des Dachs an der Stelle x (vorn unter dem Vordach) – dort hängen Herzen und Sterne. */
export function roofUnderside(x: number): number {
  const { width: W, eave: E, ridge: R } = STALL
  const slope = (R - E) / (W / 2)
  const eaveY = E - OVERHANG * slope
  return R - (Math.min(Math.abs(x), W / 2 + OVERHANG) / (W / 2 + OVERHANG)) * (R - eaveY) - 0.1
}

/** Licht aus dem Inneren der Bude – es brennt erst, wenn der Markt öffnet. */
export const INSIDE: Glow = { phase: 0, twinkle: 0, interior: 1 }
const FLAT = { x: -Math.PI / 2 }
const WARM = '#ffd58a'
const WARM_DEEP = '#ffb45c'

export interface StallStyle {
  wall: string
  roof: string
  /** Farben der Lämpchen an den Dachkanten. */
  lights: readonly string[]
}

/** Ein Lämpchen, das zum Markt gehört (nicht zu den Lichterketten der Häuser). */
export function marketBulb(b: Builders, x: number, y: number, z: number, color: THREE.Color, size = 0.06, twinkle = 0.45): void {
  addBulb(b, x, y, z, color, size, twinkle, false)
}

/** Holzbude mit Giebel nach vorn, beleuchtetem Inneren, Theke, Schneedach und Lichterkette. */
export function addStall(b: Builders, style: StallStyle): void {
  const { solid, glow, halo } = b
  const { width: W, depth: D, eave: E, ridge: R, counter: C, header: H } = STALL
  const wall = col(style.wall)
  const plank = shade(style.wall, -0.07)
  const dark = col(WOOD_DARK)
  const roof = col(style.roof)
  const snow = col(SNOW)
  const front = D / 2
  const back = -D / 2

  // Sockel, Rückwand mit Bretterfugen (zum Baum hin), Seitenwände
  solid.box(0, 0.07, 0, W + 0.12, 0.14, D + 0.12, dark)
  solid.box(0, E / 2, back + 0.05, W, E, 0.1, wall)
  for (let x = -W / 2 + 0.3; x < W / 2 - 0.1; x += 0.3) solid.box(x, E / 2, back - 0.004, 0.025, E - 0.12, 0.02, plank)
  for (const side of [-1, 1]) {
    solid.box(side * (W / 2 - 0.05), E / 2, 0, 0.1, E, D, wall)
    for (let z = back + 0.3; z < front - 0.1; z += 0.3) solid.box(side * (W / 2 + 0.004), E / 2, z, 0.02, E - 0.12, 0.025, plank)
  }
  // Giebeldreiecke vorn und hinten
  solid.polygon([[-W / 2, E], [W / 2, E], [0, R]], front - 0.04, wall)
  solid.polygon([[-W / 2, E], [W / 2, E], [0, R]], back + 0.04, wall, { flip: true })
  for (let x = -W / 2 + 0.3; x < W / 2 - 0.1; x += 0.3) {
    const top = E + (R - E) * (1 - Math.abs(x) / (W / 2)) - 0.06
    solid.box(x, (E + top) / 2, front - 0.03, 0.025, top - E, 0.02, plank)
  }

  // Vorderseite: Theke unten, Blende oben, Eckpfosten
  solid.box(0, C / 2, front - 0.06, W, C, 0.12, wall)
  for (let x = -W / 2 + 0.25; x < W / 2 - 0.1; x += 0.25) solid.box(x, C / 2, front + 0.004, 0.022, C - 0.1, 0.02, plank)
  solid.box(0, C, front + 0.12, W + 0.12, 0.07, 0.5, dark)
  solid.box(0, (H + E) / 2, front - 0.06, W, E - H, 0.12, wall)
  for (const side of [-1, 1]) solid.box(side * (W / 2 - 0.02), E / 2, front - 0.02, 0.16, E, 0.16, dark)

  // Warmes Licht im Inneren: Rückwand und Seiten leuchten, davor fällt Licht auf den Schnee.
  const inside: readonly [THREE.Color, THREE.Color] = [col(WARM), col(WARM_DEEP)]
  const openingHeight = H - C
  const openingY = (H + C) / 2
  glow.quad(0, openingY, back + 0.11, W - 0.2, openingHeight + 0.2, inside, undefined, INSIDE)
  for (const side of [-1, 1]) {
    glow.quad(side * (W / 2 - 0.11), openingY, 0, D - 0.2, openingHeight + 0.2, inside, { y: -side * Math.PI / 2 }, INSIDE)
  }
  glow.quad(0, H - 0.02, 0, W - 0.2, D - 0.2, col('#ffe6b0'), { x: Math.PI / 2 }, INSIDE)
  halo.billboard(0, openingY, front - 0.25, W + 0.8, 1.9, haloOf(col(WARM), 0.2), INSIDE)
  halo.quad(0, 0.055, front + 1.5, W + 2.4, 3.4, haloOf(col(WARM), 0.32), FLAT, INSIDE)

  // Dach: zwei Flächen vom Giebel aus, vorn weit über die Theke gezogen, mit dicker Schneedecke
  const overhang = OVERHANG
  const slope = (R - E) / (W / 2)
  const eaveY = E - overhang * slope
  const zFront = front + 0.55
  const zBack = back - 0.22
  for (const side of [-1, 1]) {
    const outer: [number, number] = [side * (W / 2 + overhang), eaveY]
    const ridge: [number, number] = [0, R]
    const [from, to] = side < 0 ? [outer, ridge] : [ridge, outer]
    solid.slab(from, to, 0.08, zFront, zBack, roof)
    solid.slab(from, to, 0.1, zFront + 0.02, zBack - 0.02, snow, 0.07)
  }
  solid.box(0, R + 0.12, (zFront + zBack) / 2, 0.22, 0.12, zFront - zBack + 0.04, snow)
  // Schneewülste an der Traufe
  for (const side of [-1, 1]) {
    for (let z = zBack + 0.2; z < zFront; z += 0.42) {
      solid.sphere(side * (W / 2 + overhang - 0.04), eaveY + 0.08, z, 0.13, 0.08, 0.24, snow)
    }
  }

  // Tannengirlande und Lichterkette an beiden vorderen Dachkanten, ein Stern auf der Spitze
  const lights = style.lights.map(col)
  const steps = 12
  for (const side of [-1, 1]) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = side * t * (W / 2 + overhang)
      const y = R - t * (R - eaveY) - 0.1
      solid.sphere(x, y, zFront + 0.02, 0.09, 0.08, 0.07, col(PINE[i % PINE.length]))
      if (i % 2 === 0 && i > 0) marketBulb(b, x, y - 0.1, zFront + 0.08, lights[(i / 2 + (side > 0 ? 1 : 0)) % lights.length])
    }
  }
  const star = decoGlow(b.rnd, 0.25)
  glow.star(0, R + 0.38, zFront + 0.02, 0.24, 0.1, 5, col(GOLD), star)
  halo.billboard(0, R + 0.38, zFront + 0.05, 1.4, 1.4, haloOf(col(GOLD), 0.45), star)

  // Kleine Girlande mit Lämpchen an der Thekenkante
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const x = -W / 2 + t * W
    const y = C - 0.08 - Math.sin(t * Math.PI * 4) ** 2 * 0.12
    solid.sphere(x, y, front + 0.38, 0.08, 0.07, 0.06, col(PINE[i % PINE.length]))
    if (i % 2 === 1) marketBulb(b, x, y - 0.06, front + 0.44, lights[i % lights.length], 0.045)
  }
  for (const side of [-1, 1]) {
    solid.box(side * (W / 2 - 0.1), C - 0.02, front + 0.42, 0.14, 0.1, 0.05, col(BERRY), { z: 0.5 })
    solid.box(side * (W / 2 - 0.1), C - 0.02, front + 0.42, 0.14, 0.1, 0.05, col(BERRY), { z: -0.5 })
  }

  // Hinten (zum Baum hin): Lämpchen unter der Traufe, damit es auch dort gemütlich aussieht
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    marketBulb(b, -W / 2 + t * W, E - 0.12 - Math.sin(t * Math.PI * 3) ** 2 * 0.1, back - 0.08, lights[i % lights.length], 0.05)
  }
}

/** Herz in der x-y-Ebene, das nach +z zeigt (Raute plus zwei Kreise). */
/** Punkt auf dem Umriss eines Herzens der Breite ≈ 1 (Mitte im Ursprung), `t` von 0 bis 2π. */
function heartPoint(t: number, scale = 1): [number, number] {
  const x = 16 * Math.sin(t) ** 3
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
  return [(x / 32) * scale, ((y + 2.5) / 32) * scale]
}

/** Ein Herz aus Teig: ausgestochen und an den Kanten weich gebacken (Vorderseite bei z = 0). */
const HEART_COOKIE = (() => {
  const shape = new THREE.Shape()
  const steps = 48
  for (let i = 0; i < steps; i++) {
    const [x, y] = heartPoint((i / steps) * Math.PI * 2)
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  })
  geometry.translate(0, 0, -0.075)
  geometry.computeVertexNormals()
  return geometry
})()

const DOUGH = '#8a4a24'
const ICING = '#fff6ea'

/**
 * Lebkuchenherz wie vom Weihnachtsmarkt: dunkler Teig, ringsum ein gespritzter Zuckergussrand,
 * in der Mitte ein weißes Schriftband mit roter „Schrift“, oben Zuckerblüten mit Blättchen.
 */
export function addGingerbreadHeart(b: Builders, x: number, y: number, z: number, size: number, ribbon = true): void {
  const { solid, rnd } = b
  const icing = col(ICING)
  solid.shape(HEART_COOKIE, x, y, z, size, col(DOUGH))
  const front = z + 0.002
  // Gespritzter Rand: kleine Tupfen dicht an dicht, knapp innerhalb der Kante
  const dots = 34
  for (let i = 0; i < dots; i++) {
    const [dx, dy] = heartPoint((i / dots) * Math.PI * 2, 0.86)
    solid.sphere(x + dx * size, y + dy * size, front, size * 0.022, size * 0.022, 0.008, icing)
  }
  // Schriftband mit Schwänzchen und roter Schrift
  const bandY = y - size * 0.02
  solid.box(x, bandY, front, size * 0.5, size * 0.13, 0.008, icing)
  for (const side of [-1, 1]) {
    solid.box(x + side * size * 0.27, bandY - size * 0.025, front - 0.001, size * 0.09, size * 0.1, 0.008, icing, { z: side * 0.35 })
  }
  const script = col(['#c4463c', '#d94f6b', '#b23a48'][rnd.int(0, 2)])
  const letters = 7
  for (let i = 0; i < letters; i++) {
    const lx = x - size * 0.19 + (i / (letters - 1)) * size * 0.38
    solid.box(lx, bandY + (i % 2 ? 0.006 : -0.006) * size * 4, front + 0.005, size * 0.065, size * 0.018, 0.004, script, { z: i % 2 ? 0.7 : -0.7 })
  }
  // Zuckerblüten auf den beiden Bögen, unten ein Herzchen
  const petals = ['#f29bb7', '#f2c14e', '#ffffff']
  for (const side of [-1, 1]) {
    const fx = x + side * size * 0.24
    const fy = y + size * 0.2
    const petal = col(petals[rnd.int(0, petals.length - 1)])
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + 0.3
      solid.sphere(fx + Math.cos(angle) * size * 0.04, fy + Math.sin(angle) * size * 0.04, front + 0.003, size * 0.03, size * 0.03, 0.008, petal)
    }
    solid.sphere(fx, fy, front + 0.006, size * 0.022, size * 0.022, 0.008, col('#f2c14e'))
    for (const leaf of [-1, 1]) {
      solid.box(fx + leaf * size * 0.075, fy - size * 0.05, front, size * 0.07, size * 0.03, 0.006, col('#5fa36f'), { z: leaf * -0.6 })
    }
  }
  solid.sphere(x, y - size * 0.2, front + 0.003, size * 0.035, size * 0.03, 0.008, col('#c4463c'))
  if (ribbon) {
    const top = y + size * 0.34
    const length = Math.max(0.2, roofUnderside(x) - top)
    solid.box(x, top + length / 2, z - 0.06, 0.02, length, 0.01, col(BERRY))
    solid.box(x - 0.04, top + 0.02, z + 0.01, 0.07, 0.04, 0.01, col(BERRY), { z: 0.5 })
    solid.box(x + 0.04, top + 0.02, z + 0.01, 0.07, 0.04, 0.01, col(BERRY), { z: -0.5 })
    solid.sphere(x, top + 0.02, z + 0.015, 0.018, 0.018, 0.01, col(BERRY))
  }
}

/** Lebkuchenmännchen (Höhe ≈ `size`) mit Zuckerguss-Gesicht, -Bündchen und bunten Knöpfen. */
function addGingerbreadMan(b: Builders, x: number, y: number, z: number, size: number, tilt = 0): void {
  const { solid } = b
  const dough = col('#a35a2b')
  const icing = col(ICING)
  const depth = 0.035
  const front = z + depth / 2 + 0.002
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  /** Punkt im Männchen (Ursprung am Bauch) → Welt, leicht geneigt. */
  const p = (u: number, v: number): [number, number] => [x + (u * cos - v * sin) * size, y + (u * sin + v * cos) * size]
  const disc = (u: number, v: number, r: number) => {
    const [px, py] = p(u, v)
    solid.cylinder(px, py, z, r * size, r * size, depth, 14, dough, { x: Math.PI / 2 })
  }
  const limb = (u0: number, v0: number, u1: number, v1: number, r: number) => {
    const [x0, y0] = p(u0, v0)
    const [x1, y1] = p(u1, v1)
    solid.box((x0 + x1) / 2, (y0 + y1) / 2, z, Math.hypot(x1 - x0, y1 - y0), 2 * r * size, depth, dough, { z: Math.atan2(y1 - y0, x1 - x0) })
    disc(u1, v1, r)
  }
  const dot = (u: number, v: number, r: number, color: THREE.Color) => {
    const [px, py] = p(u, v)
    solid.sphere(px, py, front, r * size, r * size, 0.006, color)
  }
  const zigzag = (u: number, v: number, angle: number, width: number) => {
    for (let i = 0; i < 3; i++) {
      const offset = (i - 1) * width * 0.33
      const [px, py] = p(u + Math.cos(angle) * offset, v + Math.sin(angle) * offset)
      solid.box(px, py, front, width * 0.42 * size, 0.012 * size, 0.004, icing, { z: angle + tilt + (i % 2 ? 0.9 : -0.9) })
    }
  }
  disc(0, 0.3, 0.12)
  limb(0, 0.16, 0, -0.04, 0.1)
  for (const side of [-1, 1]) {
    limb(side * 0.05, 0.14, side * 0.22, 0.06, 0.05)
    limb(side * 0.05, -0.04, side * 0.11, -0.25, 0.055)
    zigzag(side * 0.2, 0.07, Math.PI / 2 - side * 0.45, 0.1)
    zigzag(side * 0.105, -0.22, Math.PI / 2 + side * 0.25, 0.11)
    dot(side * 0.045, 0.33, 0.016, icing)
  }
  for (let i = 0; i < 3; i++) dot(-0.04 + i * 0.04, 0.255 - Math.abs(i - 1) * 0.012, 0.01, icing)
  const buttons = [col('#c4463c'), col('#5fa36f'), col('#c4463c')]
  buttons.forEach((color, i) => dot(0, 0.12 - i * 0.065, 0.02, color))
}

const UP = new THREE.Vector3(0, 1, 0)
const quaternion = new THREE.Quaternion()
const euler = new THREE.Euler()

/** Leuchtender Herrnhuter Stern: ein Kern mit vierzehn Zacken in alle Richtungen. */
export function addHerrnhutStar(b: Builders, x: number, y: number, z: number, size: number, color: THREE.Color, hangTo = y + size + 0.4): void {
  const { glow, halo, solid, rnd } = b
  const light = { ...decoGlow(rnd, 0.12), interior: 1 }
  const directions: [number, number, number][] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ]
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) directions.push([sx, sy, sz])
  const core = size * 0.16
  const length = size * 0.42
  glow.sphere(x, y, z, core * 1.15, core * 1.15, core * 1.15, color)
  for (const [dx, dy, dz] of directions) {
    const direction = new THREE.Vector3(dx, dy, dz).normalize()
    quaternion.setFromUnitVectors(UP, direction)
    euler.setFromQuaternion(quaternion)
    const reach = core + length / 2
    glow.cylinder(
      x + direction.x * reach,
      y + direction.y * reach,
      z + direction.z * reach,
      size * 0.12,
      0,
      length,
      5,
      color,
      { x: euler.x, y: euler.y, z: euler.z },
      light,
    )
  }
  const top = y + size * 0.55
  if (hangTo > top) solid.box(x, (top + hangTo) / 2, z, 0.015, hangTo - top, 0.015, col(IRON))
  halo.billboard(x, y, z, size * 3.4, size * 3.4, haloOf(color, 0.42), light)
}

/** Nussknacker zum Hinstellen (Ursprung am Boden, schaut nach +z), etwa `height` hoch. */
export function addNutcracker(b: Builders, x: number, yBase: number, z: number, height: number, coat = '#c4463c'): void {
  const { solid } = b
  const s = height / 0.62
  const black = col('#232029')
  const white = col('#fff8ee')
  const red = col(coat)
  const gold = col(GOLD)
  const skin = col('#f1c9a5')
  const y = (value: number) => yBase + value * s
  solid.box(x, y(0.02), z, 0.18 * s, 0.04 * s, 0.14 * s, col(WOOD_DARK))
  for (const side of [-1, 1]) {
    solid.cylinder(x + side * 0.04 * s, y(0.08), z, 0.03 * s, 0.03 * s, 0.1 * s, 8, black)
    solid.cylinder(x + side * 0.04 * s, y(0.18), z, 0.032 * s, 0.032 * s, 0.1 * s, 8, white)
    solid.cylinder(x + side * 0.1 * s, y(0.3), z, 0.025 * s, 0.025 * s, 0.14 * s, 8, red)
    solid.sphere(x + side * 0.1 * s, y(0.22), z, 0.025 * s, 0.025 * s, 0.025 * s, white)
  }
  solid.cylinder(x, y(0.32), z, 0.075 * s, 0.07 * s, 0.18 * s, 12, red)
  solid.cylinder(x, y(0.25), z, 0.077 * s, 0.077 * s, 0.025 * s, 12, black)
  solid.box(x, y(0.25), z + 0.075 * s, 0.03 * s, 0.022 * s, 0.01 * s, gold)
  for (const dy of [0.29, 0.33, 0.37]) solid.sphere(x, y(dy), z + 0.07 * s, 0.009 * s, 0.009 * s, 0.006 * s, gold)
  solid.cylinder(x, y(0.45), z, 0.06 * s, 0.06 * s, 0.1 * s, 12, skin)
  solid.sphere(x, y(0.41), z + 0.035 * s, 0.055 * s, 0.045 * s, 0.035 * s, white)
  solid.box(x, y(0.43), z + 0.062 * s, 0.05 * s, 0.012 * s, 0.006 * s, col('#fffaf2'))
  solid.sphere(x, y(0.465), z + 0.062 * s, 0.012 * s, 0.012 * s, 0.01 * s, col('#e88f73'))
  for (const side of [-1, 1]) solid.sphere(x + side * 0.022 * s, y(0.48), z + 0.055 * s, 0.009 * s, 0.009 * s, 0.006 * s, black)
  solid.cylinder(x, y(0.56), z, 0.065 * s, 0.062 * s, 0.13 * s, 12, black)
  solid.cylinder(x, y(0.51), z, 0.066 * s, 0.066 * s, 0.02 * s, 12, gold)
  solid.sphere(x + 0.03 * s, y(0.64), z, 0.022 * s, 0.035 * s, 0.022 * s, col(BERRY))
}

/** Schwibbogen aus dem Erzgebirge: Bogen mit sieben Kerzen (Ursprung mittig am Fuß, schaut nach +z). */
export function addCandleArch(b: Builders, x: number, yBase: number, z: number, width: number): void {
  const { solid, glow, halo, rnd } = b
  const wood = col('#3b2518')
  const half = width / 2
  const rise = width * 0.42
  const base = yBase + 0.05
  solid.box(x, yBase + 0.025, z, width + 0.08, 0.05, 0.1, wood)
  const segments = 14
  const at = (t: number): [number, number] => {
    const angle = Math.PI * (1 - t)
    return [x + Math.cos(angle) * half, base + Math.sin(angle) * rise]
  }
  for (let i = 0; i < segments; i++) solid.slab(at(i / segments), at((i + 1) / segments), 0.045, z + 0.02, z - 0.02, wood)
  // Kleine Szene im Bogen: Tannen und ein Häuschen als Scherenschnitt
  for (const dx of [-0.55, 0.5]) solid.cone(x + dx * half, base, z, 0.06 * width, 0.22 * width, 6, wood)
  solid.box(x, base + 0.05 * width, z, 0.16 * width, 0.1 * width, 0.03, wood)
  solid.pyramid(x, base + 0.1 * width, z, 0.2 * width, 0.08 * width, 0.03, wood)
  const flame = col('#ffb342')
  for (let i = 0; i < 7; i++) {
    const [cx, cy] = at((i + 0.5) / 7)
    const light = { ...decoGlow(rnd, 0.22), interior: 1 }
    solid.cylinder(cx, cy + 0.06, z, 0.018, 0.018, 0.1, 8, col('#fff3dc'))
    glow.cylinder(cx, cy + 0.14, z, 0.016, 0, 0.06, 6, flame, undefined, light)
    halo.billboard(cx, cy + 0.14, z + 0.02, 0.32, 0.36, haloOf(flame, 0.4), light)
  }
}

/** Christbaumkugel, die von oben an einem Faden hängt. */
export function addHangingBauble(b: Builders, x: number, y: number, z: number, radius: number, color: THREE.Color, string = 0.3): void {
  b.solid.sphere(x, y, z, radius, radius, radius, color)
  b.solid.cylinder(x, y + radius + 0.02, z, radius * 0.3, radius * 0.3, 0.04, 6, col(GOLD))
  b.solid.box(x, y + radius + 0.04 + string / 2, z, 0.01, string, 0.01, col('#d8c8a0'))
  b.solid.sphere(x - radius * 0.35, y + radius * 0.35, z + radius * 0.75, radius * 0.18, radius * 0.18, radius * 0.1, col('#ffffff'))
}

/** Mitte der Lebkuchen-Theke: Hier liegt ein angeschnittener Stollen (eigenes Modell, siehe market.ts). */
export const STOLLEN_ON_COUNTER = { x: -0.04, z: STALL.depth / 2 + 0.14, scale: 1.2, turn: -0.12, stand: 0.13 }

/** Waren der Lebkuchenbude: Herzen am Vordach, Stapel auf der Theke, ein großes Herz im Giebel. */
export function addGingerbreadGoods(b: Builders): void {
  const { solid, rnd } = b
  const { depth: D, counter: C, header: H, eave: E } = STALL
  const front = D / 2
  for (const [x, size] of [[-1.22, 0.42], [-0.72, 0.36], [0.72, 0.36], [1.22, 0.42]] as const) {
    addGingerbreadHeart(b, x, H - 0.4 - rnd.range(0, 0.08), front + 0.1, size)
  }
  addGingerbreadHeart(b, 0, E + 0.38, front - 0.01, 0.62, false)

  // Elisenlebkuchen auf der Theke: runde Stapel – mit Schokolade, mit Zuckerguss und mit Mandeln
  const base = col('#7a4220')
  const wafer = col('#f3e7cf')
  const almond = col('#e9cf9f')
  const toppings = [col('#3e2418'), col(ICING), col('#9a5a2e')]
  for (const [x, count, kind] of [[-1.18, 4, 0], [-0.64, 3, 1], [1.1, 5, 2]] as const) {
    for (let i = 0; i < count; i++) {
      const y = C + 0.03 + i * 0.05
      const cx = x + rnd.range(-0.02, 0.02)
      const cz = front + 0.12 + rnd.range(-0.015, 0.015)
      solid.cylinder(cx, y - 0.012, cz, 0.135, 0.135, 0.008, 16, wafer)
      solid.cylinder(cx, y + 0.006, cz, 0.125, 0.118, 0.03, 16, base)
      solid.cylinder(cx, y + 0.024, cz, 0.12, 0.112, 0.008, 16, toppings[kind])
      if (i === count - 1 && kind === 2) {
        for (let k = 0; k < 6; k++) {
          const angle = (k / 6) * Math.PI * 2 + 0.3
          const r = k === 0 ? 0 : 0.065
          solid.sphere(cx + Math.cos(angle) * r, y + 0.03, cz + Math.sin(angle) * r, 0.028, 0.012, 0.016, almond)
        }
      }
      if (i === count - 1 && kind === 0) {
        for (let k = 0; k < 3; k++) solid.box(cx, y + 0.03, cz - 0.05 + k * 0.05, 0.16, 0.006, 0.01, col(ICING), { y: 0.4 })
      }
    }
  }
  // Tortenplatte mit Fuß für den Stollen: weiß mit Goldrand
  {
    const { x, z, stand } = STOLLEN_ON_COUNTER
    solid.cylinder(x, C + 0.01, z, 0.12, 0.14, 0.02, 20, col('#e7ecf5'))
    solid.cylinder(x, C + stand / 2, z, 0.035, 0.05, stand - 0.02, 14, col('#e7ecf5'))
    // Die Platte ist oval wie der Stollenteller – so ragt sie nicht über die Thekenkante.
    solid.within(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeScale(1, 1, 0.42)), () => {
      solid.cylinder(0, C + stand - 0.008, 0, 0.4, 0.38, 0.016, 28, col('#f4f1ee'))
      solid.cylinder(0, C + stand - 0.016, 0, 0.41, 0.41, 0.006, 28, col(GOLD))
    })
  }
  // Teller mit Dominosteinen: Schokolade außen, innen Lebkuchen, Gelee und Marzipan
  // (in der Mitte der Theke liegt der Stollen auf einer Tortenplatte – siehe STOLLEN_ON_COUNTER)
  solid.cylinder(0.62, C + 0.02, front + 0.14, 0.2, 0.17, 0.025, 20, col('#e7ecf5'))
  solid.cylinder(0.62, C + 0.034, front + 0.14, 0.2, 0.2, 0.004, 20, col('#c9d2e4'))
  const layers = [col('#7a4220'), col('#b0353a'), col('#f1d9a6')]
  for (let i = 0; i < 7; i++) {
    const angle = (i / 6) * Math.PI * 2
    const r = i === 6 ? 0 : 0.105
    const px = 0.62 + Math.cos(angle) * r
    const pz = front + 0.14 + Math.sin(angle) * r
    const turn = angle + rnd.range(-0.3, 0.3)
    solid.box(px, C + 0.07, pz, 0.065, 0.065, 0.065, col('#3e2418'), { y: turn })
    // Angebissen? Nein – aber an einem sieht man die Schichten.
    if (i === 6) layers.forEach((layer, k) => solid.box(px + 0.0335, C + 0.05 + k * 0.016, pz, 0.002, 0.014, 0.058, layer))
  }

  // Lebkuchenmännchen an der Rückwand, an einer Schnur aufgereiht
  const z = -D / 2 + 0.14
  const lineY = H - 0.25
  solid.box(0, lineY, z - 0.01, 2.6, 0.012, 0.012, col(BERRY))
  for (const [x, tilt] of [[-1.0, 0.08], [-0.35, -0.06], [0.35, 0.07], [1.0, -0.05]] as const) {
    solid.box(x, lineY - 0.06, z - 0.005, 0.01, 0.12, 0.01, col(BERRY))
    addGingerbreadMan(b, x, H - 0.52, z, 0.56, tilt)
  }
}

/** Waren von „Sterne & Kugeln“: leuchtende Herrnhuter Sterne, Kugeln in Kisten und am Vordach. */
export function addStarGoods(b: Builders): void {
  const { solid, rnd } = b
  const { depth: D, counter: C, header: H, eave: E } = STALL
  const front = D / 2
  addHerrnhutStar(b, -1.0, H - 0.32, front + 0.35, 0.42, col('#fff1cf'), roofUnderside(-1.0))
  addHerrnhutStar(b, 1.0, H - 0.26, front + 0.35, 0.38, col('#ff7a66'), roofUnderside(1.0))
  addHerrnhutStar(b, 0, E + 0.42, front + 0.12, 0.5, col('#ffd760'), roofUnderside(0))
  const colors = ['#c4463c', '#3f7a5f', '#f2c14e', '#6f9bc2', '#b77fb0', '#e7ecf5'].map(col)
  // Kisten voller Kugeln auf der Theke
  for (const crateX of [-0.95, 0.05, 0.95]) {
    solid.box(crateX, C + 0.06, front + 0.12, 0.58, 0.12, 0.38, col(WOOD))
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 4; column++) {
        const color = colors[(column + row * 2 + Math.round(crateX * 3) + 6) % colors.length]
        solid.sphere(crateX - 0.21 + column * 0.14, C + 0.16, front + 0.03 + row * 0.16, 0.065, 0.065, 0.065, color)
      }
    }
  }
  // Kugeln vor der Rückwand und am Vordach
  for (let i = 0; i < 9; i++) {
    addHangingBauble(b, -1.2 + i * 0.3, H - 0.38 - (i % 2) * 0.18, -D / 2 + 0.25, 0.07, colors[i % colors.length], 0.2 + (i % 2) * 0.18)
  }
  // Die Mitte bleibt frei – dort sitzt die Katze in der Kugelkiste.
  const frontBaubles = [-0.95, -0.7, 0.42, 0.67, 0.92]
  for (let i = 0; i < 5; i++) {
    const x = frontBaubles[i]
    const y = H - 0.2 - rnd.range(0, 0.12)
    addHangingBauble(b, x, y, front + 0.42, 0.06, colors[(i + 2) % colors.length], roofUnderside(x) - y - 0.1)
  }
}

/** Waren der Erzgebirge-Bude: Schwibbogen, Nussknacker, hängende Holzsterne. */
export function addOreMountainGoods(b: Builders): void {
  const { solid } = b
  const { depth: D, counter: C, header: H, eave: E } = STALL
  const front = D / 2
  addCandleArch(b, 0, C + 0.035, front + 0.16, 1.1)
  addNutcracker(b, -1.2, C + 0.035, front + 0.14, 0.62)
  addNutcracker(b, 1.2, C + 0.035, front + 0.14, 0.62, '#2f6f56')
  // Links neben dem Schwibbogen ist Platz – dort sitzt die graue Marktkatze auf ihrem Kissen.
  // Holzsterne hängen im Licht
  const pale = col('#e8c590')
  for (const [x, y] of [[-0.95, H - 0.42], [-0.35, H - 0.28], [0.35, H - 0.36], [0.95, H - 0.26]] as const) {
    solid.star(x, y, -D / 2 + 0.3, 0.13, 0.055, 5, pale)
    solid.box(x, y + 0.24, -D / 2 + 0.3, 0.01, 0.22, 0.01, col('#d8c8a0'))
  }
  // Im Giebel: ein Schwibbogen in groß
  addCandleArch(b, 0, E + 0.02, front + 0.02, 1.5)
}
