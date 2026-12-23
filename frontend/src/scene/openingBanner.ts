import * as THREE from 'three'
import { Builder } from './batch.ts'
import { createGlowMaterial } from './materials.ts'
import type { TimeUniform } from './materials.ts'
import { BULB_COLORS, col } from './palette.ts'

/**
 * „Neueröffnung!“: ein Stoffbanner quer über der Fassade, das auf ein frisch eingezogenes Minispiel
 * aufmerksam macht – rot mit goldenem Rand, blinkende Lämpchen ringsum, leicht im Wind.
 * Ursprung: Mitte des Banners, an der Hauswand (das Banner hängt bei +z davor).
 */
export interface OpeningBanner {
  group: THREE.Group
  update(time: number): void
  dispose(): void
}

export const BANNER_HEIGHT = 0.62
const FONT = '"Fredoka Variable", "Fredoka", ui-rounded, system-ui, sans-serif'
const DEPTH = 0.16
const COLUMNS = 20
const GOLD = col('#e8b04a')
const ROPE = col('#d9c39a')

function paint(canvas: HTMLCanvasElement): void {
  const { width: w, height: h } = canvas
  const ctx = canvas.getContext('2d')!
  const cloth = ctx.createLinearGradient(0, 0, 0, h)
  cloth.addColorStop(0, '#cf3a34')
  cloth.addColorStop(1, '#a5262b')
  ctx.fillStyle = cloth
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#f3c55c'
  ctx.lineWidth = h * 0.035
  ctx.strokeRect(h * 0.075, h * 0.075, w - h * 0.15, h - h * 0.15)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const text = (label: string, y: number, size: number, weight: number, color: string, room: number) => {
    ctx.font = `${weight} ${size}px ${FONT}`
    const fit = Math.min(1, (w * room) / ctx.measureText(label).width)
    ctx.font = `${weight} ${size * fit}px ${FONT}`
    ctx.fillStyle = color
    ctx.fillText(label, w / 2, y)
  }
  text('Neueröffnung!', h * 0.4, h * 0.5, 700, '#fff6e2', 0.8)
  text('Hier wird jetzt geflippert', h * 0.76, h * 0.235, 600, '#ffe0a0', 0.72)

  // Links und rechts ein Goldstern
  ctx.fillStyle = '#f3c55c'
  for (const x of [h * 0.42, w - h * 0.42]) {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = h * (i % 2 ? 0.075 : 0.17)
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2
      ctx.lineTo(x + Math.cos(a) * r, h * 0.48 + Math.sin(a) * r)
    }
    ctx.fill()
  }
}

export function createOpeningBanner(width: number, time: TimeUniform, solidMaterial: THREE.Material): OpeningBanner {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round((1024 * BANNER_HEIGHT) / width)
  paint(canvas)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  // Ist die Schrift noch nicht geladen, wird das Banner danach noch einmal beschriftet.
  let disposed = false
  document.fonts?.load(`700 60px ${FONT}`).then(() => {
    if (disposed) return
    paint(canvas)
    texture.needsUpdate = true
  }, () => {})

  const cloth = new THREE.PlaneGeometry(width, BANNER_HEIGHT, COLUMNS, 1)
  const clothMaterial = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, color: new THREE.Color(0.93, 0.9, 0.9) })
  const group = new THREE.Group()
  group.name = 'opening-banner'
  const sheet = new THREE.Mesh(cloth, clothMaterial)
  sheet.position.z = DEPTH
  group.add(sheet)

  const solid = new Builder()
  const glow = new Builder()
  const halfW = width / 2
  const halfH = BANNER_HEIGHT / 2
  // Stange oben, daran hängt der Stoff; Halter in der Wand
  solid.box(0, halfH + 0.015, DEPTH, width + 0.12, 0.035, 0.035, GOLD)
  for (const side of [-1, 1]) {
    solid.sphere(side * (halfW + 0.07), halfH + 0.015, DEPTH, 0.04, 0.04, 0.04, GOLD)
    solid.box(side * (halfW - 0.12), halfH + 0.015, DEPTH / 2, 0.03, 0.03, DEPTH, ROPE)
  }
  const colors = BULB_COLORS.multi.map((color) => col(color))
  const count = Math.round(width / 0.2)
  for (let i = 0; i <= count; i++) {
    const x = (i / count - 0.5) * width
    glow.bulb(x, halfH + 0.045, DEPTH + 0.03, 0.032, colors[i % colors.length], { phase: i * 7, twinkle: 0.8, interior: 0 })
  }
  const solidGeometry = solid.batch.build('lit')
  const glowGeometry = glow.batch.build('glow')
  const glowMaterial = createGlowMaterial(time)
  group.add(new THREE.Mesh(solidGeometry, solidMaterial), new THREE.Mesh(glowGeometry, glowMaterial))

  const positions = cloth.getAttribute('position') as THREE.BufferAttribute
  return {
    group,
    update(now) {
      // Oben fest an der Stange, unten bauscht sich der Stoff ein wenig im Wind (nie bis in die Wand).
      for (let i = 0; i <= COLUMNS; i++) {
        const wave = Math.sin(now * 1.7 + i * 0.55) * 0.6 + Math.sin(now * 1.1 - i * 0.3) * 0.4
        positions.setZ(COLUMNS + 1 + i, 0.025 + wave * 0.03)
      }
      positions.needsUpdate = true
    },
    dispose() {
      disposed = true
      cloth.dispose()
      clothMaterial.dispose()
      texture.dispose()
      solidGeometry.dispose()
      glowGeometry.dispose()
      glowMaterial.dispose()
    },
  }
}
