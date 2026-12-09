import * as THREE from 'three'
import { Builder } from '../../../scene/batch.ts'
import { col } from '../../../scene/palette.ts'

/**
 * Die Modelle für Stollen-Bergbau. Alles steckt in Eckpunktfarben und wird mit einem
 * einfachen `MeshLambertMaterial({ vertexColors: true })` gezeichnet.
 */

const WOOD = col('#8a5a36')
const WOOD_DARK = col('#5e3b24')
const IRON = col('#3a3d4e')
const IRON_LIGHT = col('#6b7085')
const BONE = col('#efe6d0')
const BONE_SHADE = col('#d6c9ab')

/** Länge der Lore entlang x, Mitte der Ladefläche bei y = LORE_LOAD_Y. */
export const LORE_LENGTH = 1.15
export const LORE_LOAD_Y = 0.62

/** Die Lore: Holzkasten mit Eisenbeschlägen auf vier Rädern. Fährt entlang x. */
export function buildLore(): THREE.BufferGeometry {
  const b = new Builder()
  const l = LORE_LENGTH
  const w = 0.78
  // Boden und Wände (leicht nach außen geneigt)
  b.box(0, 0.3, 0, l - 0.16, 0.08, w - 0.12, WOOD_DARK)
  for (const side of [-1, 1]) {
    b.box(0, 0.55, side * (w / 2 - 0.04), l, 0.5, 0.07, WOOD, { x: side * 0.12 })
    b.box(side * (l / 2 - 0.04), 0.55, 0, 0.07, 0.5, w, WOOD, { z: -side * 0.12 })
  }
  // Eisenbänder
  for (const y of [0.36, 0.78]) {
    for (const side of [-1, 1]) {
      b.box(0, y, side * (w / 2 + 0.01 + (y - 0.3) * 0.12), l + 0.04, 0.05, 0.03, IRON, { x: side * 0.12 })
      b.box(side * (l / 2 + 0.01 + (y - 0.3) * 0.12), y, 0, 0.03, 0.05, w + 0.04, IRON, { z: -side * 0.12 })
    }
  }
  // Räder
  for (const x of [-0.34, 0.34]) {
    for (const z of [-0.3, 0.3]) {
      b.cylinder(x, 0.14, z, 0.14, 0.14, 0.06, 14, IRON, { x: Math.PI / 2 })
      b.cylinder(x, 0.14, z + Math.sign(z) * 0.035, 0.05, 0.05, 0.03, 8, IRON_LIGHT, { x: Math.PI / 2 })
    }
  }
  b.box(0, 0.2, 0, l - 0.3, 0.08, 0.5, IRON)
  return b.batch.build('lit')
}

/** Die Spitzhacke – der Stiel zeigt nach unten, der Kopf liegt quer (entlang x). */
export function buildPickaxe(): THREE.BufferGeometry {
  const b = new Builder()
  b.cylinder(0, -0.35, 0, 0.035, 0.03, 0.8, 8, WOOD)
  b.box(0, 0.06, 0, 0.12, 0.12, 0.1, IRON)
  b.cylinder(0.22, 0.04, 0, 0.05, 0.012, 0.36, 8, IRON_LIGHT, { z: Math.PI / 2 + 0.25 })
  b.cylinder(-0.2, 0.04, 0, 0.05, 0.02, 0.32, 8, IRON_LIGHT, { z: -Math.PI / 2 - 0.25 })
  return b.batch.build('lit')
}

/**
 * Ein Rentierskelett, seitlich liegend, etwa 3 × 2 Meter groß. Ursprung in der Mitte,
 * es liegt flach in der xy-Ebene und schaut nach +z. Der Kopf zeigt nach rechts.
 */
export function buildReindeerSkeleton(): THREE.BufferGeometry {
  const b = new Builder()
  // Wirbelsäule
  for (let i = 0; i < 11; i++) {
    const x = -1.05 + i * 0.2
    b.sphere(x, 0.25 + Math.sin(i * 0.35) * 0.06, 0, 0.09, 0.07, 0.06, i % 2 ? BONE : BONE_SHADE)
  }
  // Rippen
  for (let i = 0; i < 6; i++) {
    const x = -0.45 + i * 0.16
    b.box(x, -0.02, 0, 0.05, 0.52 - Math.abs(i - 2.5) * 0.06, 0.05, BONE, { z: 0.25 })
  }
  // Becken und Schwanz
  b.sphere(-1.05, 0.18, 0, 0.2, 0.15, 0.06, BONE_SHADE)
  b.box(-1.35, 0.32, 0, 0.3, 0.05, 0.04, BONE, { z: 0.5 })
  // Beine – angewinkelt, als ob es schläft
  const leg = (x: number, tilt: number) => {
    b.box(x, -0.42, 0, 0.06, 0.5, 0.05, BONE, { z: tilt })
    b.box(x + Math.sin(tilt) * 0.5 + 0.08, -0.78, 0, 0.05, 0.38, 0.05, BONE_SHADE, { z: tilt - 0.9 })
    b.sphere(x + Math.sin(tilt) * 0.25, -0.18, 0, 0.06, 0.06, 0.05, BONE)
  }
  leg(-0.95, 0.35)
  leg(-0.75, 0.1)
  leg(0.3, -0.25)
  leg(0.5, -0.5)
  // Hals und Schädel
  for (let i = 0; i < 4; i++) b.sphere(1.12 + i * 0.12, 0.33 + i * 0.07, 0, 0.065, 0.06, 0.05, BONE)
  b.sphere(1.62, 0.66, 0, 0.2, 0.15, 0.08, BONE)
  b.box(1.86, 0.6, 0, 0.32, 0.12, 0.07, BONE, { z: -0.25 })
  b.sphere(1.6, 0.68, 0.06, 0.05, 0.05, 0.03, col('#3b2a1f'))
  // Geweih
  const antler = (x0: number, lean: number) => {
    b.box(x0 - 0.05, 0.98, 0, 0.05, 0.5, 0.04, BONE, { z: lean })
    b.box(x0 - 0.16, 1.14, 0, 0.04, 0.24, 0.04, BONE, { z: lean + 0.8 })
    b.box(x0 + 0.04, 1.2, 0, 0.04, 0.22, 0.04, BONE, { z: lean - 0.7 })
    b.box(x0 - 0.12, 0.9, 0, 0.04, 0.18, 0.04, BONE, { z: lean + 1.1 })
  }
  antler(1.56, 0.35)
  antler(1.7, 0.1)
  return b.batch.build('lit')
}

/** Der schlafende Osterhase, eingerollt. Ursprung am Boden unter seiner Mitte, Blick nach +z. */
export function buildBunny(): { body: THREE.BufferGeometry; ears: THREE.BufferGeometry } {
  const fur = col('#c99a6b')
  const light = col('#f2e4cf')
  const pink = col('#e9a3a8')
  const dark = col('#3b2a22')
  const b = new Builder()
  b.sphere(-0.12, 0.34, 0, 0.5, 0.34, 0.36, fur)
  b.sphere(-0.1, 0.28, 0.16, 0.34, 0.22, 0.24, light)
  b.sphere(-0.6, 0.38, 0, 0.13, 0.13, 0.13, col('#fbf6ee'))
  // Kopf auf den Pfoten
  b.sphere(0.4, 0.26, 0.1, 0.27, 0.23, 0.25, fur)
  b.sphere(0.58, 0.2, 0.24, 0.11, 0.09, 0.09, light)
  b.sphere(0.66, 0.23, 0.31, 0.03, 0.025, 0.02, pink)
  // Geschlossene Augen
  b.box(0.48, 0.32, 0.31, 0.09, 0.018, 0.02, dark, { z: -0.25 })
  // Pfoten
  b.sphere(0.5, 0.06, 0.3, 0.12, 0.06, 0.1, light)
  b.sphere(0.28, 0.06, 0.34, 0.12, 0.06, 0.1, light)
  const body = b.batch.build('lit')

  // Die Ohren liegen nach hinten – Drehpunkt am Kopf, damit sie zucken können.
  const e = new Builder()
  e.sphere(-0.24, 0.04, 0.05, 0.3, 0.07, 0.1, fur)
  e.sphere(-0.22, 0.06, 0.12, 0.24, 0.04, 0.04, pink)
  e.sphere(-0.26, -0.02, -0.1, 0.28, 0.07, 0.09, fur)
  const ears = e.batch.build('lit')
  return { body, ears }
}

/** Bemalte Ostereier und ein Strohbett für den Bau. Ursprung am Boden, Mitte. */
export function buildNest(): THREE.BufferGeometry {
  const b = new Builder()
  const straw = [col('#d9b45a'), col('#c49a42'), col('#e8c977')]
  for (let i = 0; i < 26; i++) {
    const x = -1.2 + (i % 13) * 0.2
    b.box(x, 0.04, (i < 13 ? 0.12 : -0.15), 0.36, 0.03, 0.04, straw[i % 3], { y: (i * 0.7) % 1.2 - 0.6, z: ((i * 0.37) % 0.3) - 0.15 })
  }
  const eggs: [number, number, string, string][] = [
    [-1.05, 0.2, '#e86a7a', '#ffd166'],
    [-0.8, 0.28, '#6fb3e0', '#ffffff'],
    [1.0, 0.18, '#8fcf6b', '#f7f3e8'],
    [1.2, 0.3, '#f2c14e', '#c4463c'],
  ]
  for (const [x, z, a, stripe] of eggs) {
    b.sphere(x, 0.14, z, 0.1, 0.14, 0.1, col(a))
    b.box(x, 0.15, z + 0.085, 0.16, 0.03, 0.03, col(stripe))
  }
  // Ein kleiner Korb
  b.cylinder(-0.95, 0.12, -0.05, 0.2, 0.24, 0.22, 12, col('#a8742f'))
  b.torus(-0.95, 0.38, -0.05, 0.18, 0.02, col('#8b5b22'))
  return b.batch.build('lit')
}

/** Eine Grubenlaterne: Eisengestell mit Glas. Ursprung am Haken oben. */
export function buildLantern(): THREE.BufferGeometry {
  const b = new Builder()
  b.torus(0, -0.04, 0, 0.05, 0.012, IRON)
  b.cylinder(0, -0.12, 0, 0.1, 0.06, 0.06, 8, IRON)
  b.cylinder(0, -0.27, 0, 0.09, 0.09, 0.24, 8, col('#ffd27a'))
  b.cylinder(0, -0.41, 0, 0.11, 0.11, 0.05, 8, IRON)
  return b.batch.build('lit')
}

/**
 * Feine Krümelstruktur für den Teig: helle Grundfarbe mit Poren und Sprenkeln. Wird mit der
 * Blockfarbe eingefärbt.
 */
export function createCrumbTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, size, size)
    let seed = 17
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * size
      const y = rnd() * size
      const r = 0.8 + rnd() * 2.6
      const shade = rnd() < 0.75 ? `rgba(120,80,40,${0.12 + rnd() * 0.2})` : `rgba(255,250,235,${0.4 + rnd() * 0.4})`
      context.fillStyle = shade
      context.beginPath()
      context.ellipse(x, y, r, r * (0.5 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2)
      context.fill()
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

/** Holzschild „Stollen 17“ über dem Mundloch. */
export function createSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#6b4329'
    context.beginPath()
    context.roundRect(6, 6, 500, 148, 22)
    context.fill()
    context.strokeStyle = 'rgba(40,20,10,0.45)'
    context.lineWidth = 3
    for (let y = 36; y < 150; y += 30) {
      context.beginPath()
      context.moveTo(16, y)
      context.bezierCurveTo(160, y - 6, 340, y + 6, 496, y)
      context.stroke()
    }
    context.fillStyle = '#fff1d6'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = '600 74px "Fredoka Variable", "Fredoka", system-ui, sans-serif'
    context.fillText(text, 256, 84, 470)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Weicher, runder Lichtfleck für Laternen und Funkeln. */
export function createGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 31)
    gradient.addColorStop(0, 'rgba(255,240,200,1)')
    gradient.addColorStop(0.35, 'rgba(255,200,120,0.45)')
    gradient.addColorStop(1, 'rgba(255,180,90,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, 64, 64)
  }
  return new THREE.CanvasTexture(canvas)
}
