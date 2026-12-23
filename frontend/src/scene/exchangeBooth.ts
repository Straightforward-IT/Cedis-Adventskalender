import * as THREE from 'three'
import { Builder } from './batch.ts'
import { BERRY, BULB_COLORS, GOLD, SNOW, WOOD, WOOD_DARK, col, shade } from './palette.ts'
import { addBulb, addWallLantern, haloOf } from './props.ts'
import type { Builders } from './props.ts'
import { buildSquirrel } from './squirrel.ts'

/**
 * Die Wechselstube gleich hinter dem Tor: Ein Eichhörnchen mit Zylinder und Monokel tauscht
 * getroffene Artgenossen gegen Münzen. Neben dem Tresen steht die Kiste mit den Raketen.
 * Ursprung am Boden, die Vorderseite zeigt nach +z.
 */
export const BOOTH = { width: 2, depth: 1.25, counter: 1.02, sign: { y: 2.2, width: 1.86, height: 0.42 } }
/** Aus dieser Kiste startet die erste Rakete des Feuerwerks. */
export const ROCKET_CRATE = { x: -1.42, y: 0.62, z: 0.35 }

const INSIDE = { phase: 0, twinkle: 0, interior: 1 }

function addCoinStack(b: Builder, x: number, y: number, z: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const shift = Math.sin(i * 2.3 + x * 9) * 0.008
    b.cylinder(x + shift, y + 0.012 + i * 0.024, z - shift, 0.062, 0.062, 0.02, 16, col(i % 2 ? '#f2c14e' : '#dfa52f'))
  }
}

export function addExchangeBooth(b: Builders): void {
  const { solid, glow, halo } = b
  const { width: W, depth: D, counter: C } = BOOTH
  const green = '#2d5a49'
  const wall = col(green)
  const plank = shade(green, 0.06)
  const gold = col(GOLD)
  const dark = col(WOOD_DARK)
  const front = D / 2
  const back = -D / 2
  const eave = 2.42

  solid.box(0, 0.06, 0, W + 0.16, 0.12, D + 0.16, dark)
  solid.box(0, eave / 2, back + 0.05, W, eave, 0.1, wall)
  for (const side of [-1, 1]) {
    solid.box(side * (W / 2 - 0.05), eave / 2, 0, 0.1, eave, D, wall)
    // Säulen wie bei einer kleinen Bank
    solid.cylinder(side * (W / 2 - 0.08), 0.12 + (eave - 0.12) / 2, front + 0.04, 0.075, 0.085, eave - 0.12, 14, col('#f1e8d8'))
    for (const y of [0.2, eave - 0.08]) solid.box(side * (W / 2 - 0.08), y, front + 0.04, 0.23, 0.12, 0.23, gold)
  }
  // Tresen mit Kassettenfront und Messingkante
  solid.box(0, C / 2, front - 0.06, W, C, 0.12, wall)
  for (const x of [-0.56, 0, 0.56]) {
    solid.box(x, 0.55, front + 0.006, 0.46, 0.62, 0.02, plank)
    solid.sphere(x, 0.55, front + 0.02, 0.05, 0.05, 0.02, gold)
  }
  solid.box(0, C, front + 0.06, W + 0.06, 0.07, 0.42, col(WOOD))
  solid.box(0, C + 0.012, front + 0.275, W + 0.07, 0.05, 0.02, gold)
  solid.box(0, 2.2, front - 0.06, W, 0.46, 0.12, wall)

  // Warmes Licht und ein Regal voller Geldsäcke
  glow.quad(0, 1.5, back + 0.11, W - 0.2, 1.1, [col('#ffd48a'), col('#f0a24c')], undefined, INSIDE)
  for (const side of [-1, 1]) glow.quad(side * (W / 2 - 0.11), 1.5, 0, D - 0.2, 1.1, [col('#ffd48a'), col('#f0a24c')], { y: -side * Math.PI / 2 }, INSIDE)
  halo.billboard(0, 1.5, front - 0.2, W + 0.6, 1.7, haloOf(col('#ffcf85'), 0.2), INSIDE)
  halo.quad(0, 0.05, front + 1.1, W + 1.8, 2.6, haloOf(col('#ffcf85'), 0.3), { x: -Math.PI / 2 }, INSIDE)
  solid.box(0, 1.62, back + 0.24, W - 0.24, 0.04, 0.24, dark)
  for (const [x, s] of [[-0.72, 1], [-0.42, 0.8], [0.44, 0.85], [0.74, 1]] as const) {
    solid.sphere(x, 1.64 + 0.11 * s, back + 0.24, 0.13 * s, 0.13 * s, 0.11 * s, col('#c8a875'))
    solid.cone(x, 1.64 + 0.2 * s, back + 0.24, 0.06 * s, 0.09 * s, 8, col('#c8a875'))
    solid.cylinder(x, 1.64 + 0.215 * s, back + 0.24, 0.045 * s, 0.045 * s, 0.02, 8, col(BERRY))
  }

  // Auf dem Tresen: Münztürme, Waage, Glöckchen
  addCoinStack(solid, -0.8, C + 0.035, front + 0.1, 7)
  addCoinStack(solid, -0.66, C + 0.035, front + 0.14, 4)
  addCoinStack(solid, -0.72, C + 0.035, front - 0.02, 9)
  addCoinStack(solid, 0.84, C + 0.035, front + 0.14, 5)
  const sx = 0.55
  const sy = C + 0.035
  solid.cylinder(sx, sy + 0.015, front + 0.08, 0.09, 0.1, 0.03, 14, gold)
  solid.cylinder(sx, sy + 0.17, front + 0.08, 0.012, 0.016, 0.3, 8, gold)
  solid.box(sx, sy + 0.32, front + 0.08, 0.34, 0.014, 0.014, gold, { z: 0.12 })
  for (const side of [-1, 1]) {
    const px = sx + side * 0.165
    const py = sy + 0.32 + side * 0.02
    solid.box(px, py - 0.06, front + 0.08, 0.005, 0.12, 0.005, gold)
    solid.cylinder(px, py - 0.125, front + 0.08, 0.065, 0.04, 0.02, 12, gold)
    if (side < 0) solid.sphere(px, py - 0.09, front + 0.08, 0.034, 0.038, 0.034, col('#a3672f'))
    else solid.cylinder(px, py - 0.1, front + 0.08, 0.035, 0.035, 0.016, 12, col('#f2c14e'))
  }

  // Dach mit Schnee und Lichterkette
  const slope = (3.02 - eave) / (W / 2)
  const over = 0.24
  for (const side of [-1, 1]) {
    const outer: [number, number] = [side * (W / 2 + over), eave - over * slope]
    const ridge: [number, number] = [0, 3.02]
    const [from, to] = side < 0 ? [outer, ridge] : [ridge, outer]
    solid.slab(from, to, 0.07, front + 0.4, back - 0.14, col('#7b3b34'))
    solid.slab(from, to, 0.1, front + 0.42, back - 0.16, col(SNOW), 0.065)
  }
  solid.polygon([[-W / 2, eave], [W / 2, eave], [0, 3.02]], front - 0.03, wall)
  solid.polygon([[-W / 2, eave], [W / 2, eave], [0, 3.02]], back + 0.03, wall, { flip: true })
  solid.box(0, 3.12, (front - back) / 2 - 0.3, 0.2, 0.1, D + 0.56, col(SNOW))
  const bulbs = BULB_COLORS.gold.map((hex) => col(hex))
  for (let i = 0; i <= 12; i++) {
    const x = -W / 2 - 0.18 + (i / 12) * (W + 0.36)
    addBulb(b, x, 3.02 - Math.abs(x) * slope - 0.07, front + 0.43, bulbs[i % bulbs.length], 0.045)
  }
  for (const side of [-1, 1]) addWallLantern(b, side * (W / 2 + 0.02), 1.75, front + 0.1)

  // Die Raketenkiste
  const { x: cx, z: cz } = ROCKET_CRATE
  solid.box(cx, 0.22, cz, 0.62, 0.44, 0.5, col(WOOD))
  for (const y of [0.1, 0.34]) solid.box(cx, y, cz, 0.65, 0.05, 0.53, dark)
  const papers = ['#d33b33', '#2f7fe0', '#f0b429', '#2fa05a', '#a45be0', '#d33b33']
  papers.forEach((hex, i) => {
    const rx = cx - 0.2 + (i % 3) * 0.2
    const rz = cz - 0.11 + Math.floor(i / 3) * 0.22
    const top = 0.62 + (i % 2) * 0.09
    const lean = { z: (1 - (i % 3)) * 0.07 }
    solid.cylinder(rx, top - 0.16, rz, 0.012, 0.012, 0.5, 5, col('#d9c39a'), lean)
    solid.cylinder(rx, top, rz, 0.05, 0.05, 0.26, 12, col(hex), lean)
    solid.cylinder(rx, top + 0.02, rz, 0.052, 0.052, 0.035, 12, col('#fff4dd'), lean)
    solid.cone(rx - (1 - (i % 3)) * 0.009, top + 0.13, rz, 0.062, 0.12, 12, gold)
  })
}

export interface Banker {
  group: THREE.Group
  /** Freut sich: hüpft und lüpft den Zylinder. */
  cheer(): void
  update(dt: number, time: number): void
  dispose(): void
}

/** Eine große Münze mit einer Eichel auf beiden Seiten, Mitte im Ursprung (für `createGoldMaterial`). */
export function buildAcornCoin(): THREE.BufferGeometry {
  const coin = new Builder()
  const white = col('#ffffff')
  coin.within(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => coin.cylinder(0, 0, 0, 0.3, 0.3, 0.07, 32, white))
  coin.torus(0, 0, 0.036, 0.265, 0.02, white)
  coin.torus(0, 0, -0.036, 0.265, 0.02, white)
  for (const side of [-1, 1]) {
    coin.sphere(0, -0.03, side * 0.035, 0.09, 0.12, 0.03, white)
    coin.sphere(0, 0.06, side * 0.04, 0.11, 0.055, 0.035, white)
    coin.box(0, 0.13, side * 0.036, 0.025, 0.06, 0.02, white)
  }
  return coin.batch.build('lit')
}

/** Der Bankier hinter dem Tresen und die große Münze, die sich über dem Giebel dreht. */
export function createBanker(material: THREE.Material, gold: THREE.Material): Banker {
  const group = new THREE.Group()
  const squirrel = new THREE.Group()
  squirrel.position.set(-0.08, 0.66, -0.12)
  squirrel.scale.setScalar(0.78)
  const furGeometry = buildSquirrel()
  squirrel.add(new THREE.Mesh(furGeometry, material))

  const dress = new Builder()
  const black = col('#26232e')
  // Monokel mit Kettchen, Fliege und Weste
  dress.torus(0.088, 0.93, 0.212, 0.07, 0.01, col(GOLD))
  for (let i = 0; i < 7; i++) dress.sphere(0.15 + Math.sin(i * 0.5) * 0.02, 0.9 - i * 0.045, 0.2 - i * 0.004, 0.008, 0.008, 0.008, col(GOLD))
  for (const side of [-1, 1]) dress.cylinder(side * 0.055, 0.7, 0.2, 0.012, 0.055, 0.09, 10, col(BERRY), { z: -side * Math.PI / 2 })
  dress.sphere(0, 0.7, 0.215, 0.028, 0.03, 0.025, col('#8f2a26'))
  const dressGeometry = dress.batch.build('lit')
  squirrel.add(new THREE.Mesh(dressGeometry, material))

  const hat = new Builder()
  hat.cylinder(0, 0.01, 0, 0.21, 0.21, 0.022, 22, black)
  hat.cylinder(0, 0.16, 0, 0.145, 0.13, 0.29, 22, black)
  hat.cylinder(0, 0.05, 0, 0.134, 0.134, 0.05, 22, col(BERRY))
  const hatGeometry = hat.batch.build('lit')
  const topHat = new THREE.Mesh(hatGeometry, material)
  topHat.position.set(0, 1.06, 0.0)
  squirrel.add(topHat)

  const coinGeometry = buildAcornCoin()
  const bigCoin = new THREE.Mesh(coinGeometry, gold)
  bigCoin.position.set(0, 3.6, 0.3)
  group.add(squirrel, bigCoin)

  let joy = 0
  return {
    group,
    cheer() {
      joy = 1.6
    },
    update(dt, time) {
      joy = Math.max(0, joy - dt)
      const active = joy > 0 ? Math.min(1, joy * 3) : 0
      squirrel.position.y = 0.66 + Math.abs(Math.sin(time * 9)) * 0.14 * active + Math.sin(time * 1.9) * 0.008
      squirrel.rotation.y = Math.sin(time * 0.6) * 0.28 * (1 - active)
      squirrel.rotation.z = Math.sin(time * 1.3) * 0.025
      topHat.position.y = 1.06 + active * 0.2
      topHat.rotation.z = active * -0.35
      bigCoin.rotation.y = time * (1.1 + active * 5)
      bigCoin.position.y = 3.6 + Math.sin(time * 1.6) * 0.05
    },
    dispose() {
      for (const geometry of [furGeometry, dressGeometry, hatGeometry, coinGeometry]) geometry.dispose()
    },
  }
}
