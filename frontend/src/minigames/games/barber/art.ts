import * as THREE from 'three'
import { Builder } from '../../../scene/batch.ts'
import { addElfHat } from '../../../scene/elf.ts'
import { col } from '../../../scene/palette.ts'

/*
 * Der Barbershop „Barber Klaus“ in Haus 20: Schachbrettboden, Holzvertäfelung, Spiegel mit
 * Goldrahmen, Regal mit Haarwasser, Fenster in die Schneenacht, Garderobe mit Santas Zipfelmütze,
 * eine Barbierstange an der Wand – und in der Mitte der drehbare Friseurstuhl.
 * Santa schaut nach +z (zur Kamera), die Rückwand liegt bei z = BACK_WALL. Boden bei y = 0.
 */

export const BACK_WALL = -1.7
export const SIDE_WALL = 2.4
/** Bauchmitte des sitzenden Santa über dem Boden (Füße auf der Fußstütze). */
export const SANTA_BODY_Y = 0.98
/** Wo die Mütze an der Garderobe hängt (Spitze des Ständers). */
export const HAT_STAND = new THREE.Vector3(-1.55, 0, -1.05)

const WOOD = col('#7a4f2e')
const WOOD_DARK = col('#5a3820')
const WALLPAPER = col('#f4e6c8')
const WALLPAPER_STRIPE = col('#e9d3a8')
const TILE_RED = col('#9c2f2a')
const TILE_CREAM = col('#f4ead6')
const GOLD = col('#e8b04a')
const CHROME = col('#c9ced8')
const CHROME_DARK = col('#8d93a3')
const LEATHER = col('#b4312b')
const LEATHER_DARK = col('#86231f')
const GLASS = col('#bcd7ee')
const NIGHT = col('#22264f')

/** Raum ohne Stuhl: alles, was sich nicht bewegt. */
export function buildSalon(): THREE.BufferGeometry {
  const b = new Builder()
  const depth = 5
  // Schachbrettboden
  for (let i = -5; i < 5; i++) {
    for (let j = 0; j < 9; j++) {
      const z = BACK_WALL + 0.25 + j * 0.5
      b.box(i * 0.5 + 0.25, -0.02, z, 0.5, 0.04, 0.5, (i + j) % 2 ? TILE_RED : TILE_CREAM)
    }
  }
  // Rückwand: unten Holz, oben gestreifte Tapete, dazwischen eine Leiste
  for (let x = -SIDE_WALL; x < SIDE_WALL; x += 0.3) {
    b.box(x + 0.15, 1.95, BACK_WALL, 0.3, 2.1, 0.04, Math.round(x / 0.3) % 2 ? WALLPAPER : WALLPAPER_STRIPE)
  }
  b.box(0, 0.45, BACK_WALL + 0.02, SIDE_WALL * 2, 0.9, 0.06, [WOOD_DARK, WOOD])
  b.box(0, 0.92, BACK_WALL + 0.05, SIDE_WALL * 2, 0.06, 0.08, WOOD_DARK)
  b.box(0, 3.0, BACK_WALL + 0.05, SIDE_WALL * 2, 0.08, 0.1, WOOD_DARK)
  // Seitenwände (nur ein Stück, damit man beim Drehen nicht ins Leere schaut)
  for (const side of [-1, 1]) {
    b.box(side * SIDE_WALL, 1.5, BACK_WALL + depth / 2 - 0.4, 0.06, 3.1, depth - 0.8, WALLPAPER)
    b.box(side * (SIDE_WALL - 0.03), 0.45, BACK_WALL + depth / 2 - 0.4, 0.06, 0.9, depth - 0.8, [WOOD_DARK, WOOD])
  }

  // Spiegel mit Goldrahmen hinter dem Stuhl
  b.box(0, 1.85, BACK_WALL + 0.05, 1.34, 1.04, 0.05, GOLD)
  b.box(0, 1.85, BACK_WALL + 0.08, 1.2, 0.9, 0.02, [col('#9fc0de'), GLASS])
  b.box(-0.35, 2.1, BACK_WALL + 0.095, 0.08, 0.5, 0.005, col('#e5f0fa'), { z: -0.6 })
  b.box(-0.2, 2.05, BACK_WALL + 0.095, 0.04, 0.35, 0.005, col('#e5f0fa'), { z: -0.6 })
  // Ablage unter dem Spiegel: Kamm, Schere, Pinsel, Haarwasser
  b.box(0, 1.25, BACK_WALL + 0.18, 1.4, 0.05, 0.3, WOOD)
  for (const [x, h, color] of [[-0.5, 0.24, '#3f8a4f'], [-0.38, 0.18, '#3f6fb5'], [0.42, 0.22, '#c4463c'], [0.53, 0.16, '#e8b04a']] as const) {
    b.cylinder(x, 1.28 + h / 2, BACK_WALL + 0.2, 0.045, 0.045, h, 10, col(color))
    b.cylinder(x, 1.28 + h + 0.03, BACK_WALL + 0.2, 0.018, 0.018, 0.06, 8, CHROME)
  }
  b.box(0.05, 1.29, BACK_WALL + 0.22, 0.3, 0.02, 0.05, col('#2b211d'))
  b.sphere(0.25, 1.32, BACK_WALL + 0.22, 0.05, 0.05, 0.05, col('#fff8ee'))
  b.cylinder(0.25, 1.3, BACK_WALL + 0.22, 0.022, 0.022, 0.1, 8, WOOD_DARK)

  // Fenster links: Schneenacht mit Mond
  const wx = -1.55
  b.box(wx, 1.9, BACK_WALL + 0.04, 0.9, 1.0, 0.05, WOOD_DARK)
  b.box(wx, 1.9, BACK_WALL + 0.07, 0.78, 0.88, 0.02, [col('#3a3f7a'), NIGHT])
  b.box(wx, 1.9, BACK_WALL + 0.09, 0.04, 0.88, 0.02, WOOD_DARK)
  b.box(wx, 1.9, BACK_WALL + 0.09, 0.78, 0.04, 0.02, WOOD_DARK)
  b.sphere(wx + 0.22, 2.17, BACK_WALL + 0.085, 0.07, 0.07, 0.01, col('#fff1c4'))
  b.box(wx, 1.5, BACK_WALL + 0.085, 0.78, 0.08, 0.01, col('#e9eef8'))
  b.box(wx, 1.38, BACK_WALL + 0.12, 1.0, 0.05, 0.16, WOOD)

  // Regal rechts mit Haarwasser-Flaschen
  const sx = 1.55
  for (const y of [1.55, 2.0]) {
    b.box(sx, y, BACK_WALL + 0.16, 1.0, 0.04, 0.26, WOOD)
    ;['#3f8a4f', '#c4463c', '#3f6fb5', '#e8b04a', '#8a5ab5'].forEach((color, i) => {
      const h = 0.14 + ((i * 37) % 5) * 0.025
      b.cylinder(sx - 0.38 + i * 0.19, y + 0.02 + h / 2, BACK_WALL + 0.16, 0.045, 0.04, h, 10, col(color))
      b.sphere(sx - 0.38 + i * 0.19, y + 0.04 + h, BACK_WALL + 0.16, 0.025, 0.02, 0.025, CHROME)
    })
  }

  // Garderobe hinten links – dort hängt Santas Mütze, solange er im Stuhl sitzt
  const stand = HAT_STAND
  b.cylinder(stand.x, 0.04, stand.z, 0.24, 0.26, 0.06, 16, WOOD_DARK)
  b.cylinder(stand.x, 0.85, stand.z, 0.035, 0.035, 1.6, 10, WOOD)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    b.cylinder(stand.x + Math.cos(a) * 0.1, 1.5, stand.z + Math.sin(a) * 0.1, 0.018, 0.012, 0.22, 6, WOOD_DARK, { x: Math.sin(a) * 0.7, z: -Math.cos(a) * 0.7 })
  }
  // Ein kleiner Tannenbaum in der Ecke rechts
  for (let i = 0; i < 4; i++) {
    b.cylinder(1.75, 0.35 + i * 0.32, -1.15, 0.42 - i * 0.09, 0.12 - i * 0.02, 0.42, 10, col(i % 2 ? '#2f6650' : '#3f7f5f'))
  }
  b.box(1.75, 0.12, -1.15, 0.36, 0.24, 0.36, col('#c4463c'))
  for (const [x, y, z, color] of [[1.6, 0.6, -0.85, '#e8b04a'], [1.9, 0.9, -0.95, '#c4463c'], [1.72, 1.15, -0.9, '#63b8ff']] as const) {
    b.sphere(x, y, z, 0.045, 0.045, 0.045, col(color))
  }
  b.sphere(1.75, 1.66, -1.15, 0.06, 0.06, 0.06, GOLD)
  return b.batch.build('lit')
}

/** Der Friseurstuhl: Chromfuß, roter Lederbezug, Arm- und Fußstützen. Dreht sich mit Santa. */
export function buildChair(): THREE.BufferGeometry {
  const b = new Builder()
  b.cylinder(0, 0.03, 0, 0.42, 0.45, 0.06, 24, CHROME_DARK)
  b.cylinder(0, 0.22, 0, 0.08, 0.1, 0.36, 16, CHROME)
  b.cylinder(0, 0.4, 0, 0.32, 0.22, 0.04, 20, CHROME_DARK)
  // Sitz und Rückenlehne
  b.box(0, 0.47, 0.06, 0.78, 0.12, 0.7, [LEATHER_DARK, LEATHER])
  b.box(0, 0.8, -0.5, 0.74, 0.62, 0.12, [LEATHER_DARK, LEATHER])
  b.box(0, 1.12, -0.5, 0.78, 0.05, 0.14, CHROME)
  // Armlehnen auf Chromstützen
  for (const side of [-1, 1]) {
    b.box(side * 0.46, 0.7, 0.05, 0.1, 0.06, 0.56, LEATHER)
    b.cylinder(side * 0.46, 0.58, 0.25, 0.02, 0.02, 0.2, 8, CHROME)
    b.cylinder(side * 0.46, 0.58, -0.15, 0.02, 0.02, 0.2, 8, CHROME)
  }
  // Fußstütze unter den Stiefeln
  b.box(0, 0.08, 0.5, 0.6, 0.03, 0.22, CHROME)
  b.cylinder(0, 0.25, 0.42, 0.02, 0.02, 0.36, 8, CHROME, { x: 0.5 })
  return b.batch.build('lit')
}

/** Santas Mütze an der Garderobe (Krempe oben auf dem Ständer, Zipfel hängt herunter). */
export function buildHookedHat(): THREE.BufferGeometry {
  const b = new Builder()
  const red = col('#d33b33')
  const redDark = col('#a62a24')
  const fur = col('#fff8ee')
  b.within(new THREE.Matrix4().makeTranslation(HAT_STAND.x, 1.66, HAT_STAND.z).multiply(new THREE.Matrix4().makeScale(0.6, 0.6, 0.6)), () => {
    addElfHat(b, 0, -0.19, 0, red, redDark, 0.7, fur)
  })
  return b.batch.build('lit')
}

/** Barbierstange an der Wand: Gehäuse fest, die Streifen drehen sich (eigene Geometrie). */
export function buildWallPole(): { frame: THREE.BufferGeometry; stripes: THREE.BufferGeometry } {
  const frame = new Builder()
  for (const y of [-0.42, 0.42]) {
    frame.cylinder(0, y, 0, 0.1, 0.1, 0.06, 16, GOLD)
    frame.sphere(0, y + Math.sign(y) * 0.07, 0, 0.06, 0.06, 0.06, GOLD)
  }
  frame.box(0, 0, -0.12, 0.05, 0.7, 0.08, CHROME_DARK)
  frame.box(0, 0.32, -0.07, 0.04, 0.04, 0.1, CHROME_DARK)
  frame.box(0, -0.32, -0.07, 0.04, 0.04, 0.1, CHROME_DARK)
  const stripes = new Builder()
  stripes.cylinder(0, 0, 0, 0.075, 0.075, 0.8, 20, col('#fbfbf7'))
  for (let i = 0; i < 34; i++) {
    const t = i / 34
    for (const [offset, color] of [[0, '#c8312b'], [Math.PI, '#2f7a45']] as const) {
      const a = t * Math.PI * 4 + offset
      stripes.sphere(Math.cos(a) * 0.072, -0.38 + t * 0.76, Math.sin(a) * 0.072, 0.03, 0.022, 0.012, col(color))
    }
  }
  return { frame: frame.batch.build('lit'), stripes: stripes.batch.build('lit') }
}

/** Schild über dem Spiegel: „Barber Klaus“ in Gold auf Rot. */
export function createSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const g = canvas.getContext('2d')!
  g.fillStyle = '#7b2420'
  g.beginPath()
  g.roundRect(0, 0, 512, 128, 26)
  g.fill()
  g.strokeStyle = '#e8b04a'
  g.lineWidth = 8
  g.beginPath()
  g.roundRect(10, 10, 492, 108, 20)
  g.stroke()
  g.fillStyle = '#f6d27a'
  g.font = '700 64px "Fredoka Variable", "Fredoka", ui-rounded, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('✂ Barber Klaus ✂', 256, 68, 470)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
