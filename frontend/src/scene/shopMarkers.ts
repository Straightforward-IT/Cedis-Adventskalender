import * as THREE from 'three'
import { unbought } from '../lib/shop.ts'
import type { Shop } from '../lib/shop.ts'
import { Builder } from './batch.ts'
import { buildAcornCoin } from './exchangeBooth.ts'
import { STALL } from './marketStalls.ts'
import { col } from './palette.ts'
import { haloOf } from './props.ts'
import { OFFER_ASPECT, OFFERS, createOfferTexture } from './textures.ts'
import type { Offer } from './textures.ts'

/**
 * Hier gibt es noch etwas Neues: Vorn an der Bude hängt ein rotes Schild mit Ware und Preis
 * (auch auf dem Handy immer im Bild), über dem Dach dreht sich eine große Münze (von Weitem zu
 * sehen). Beides verschwindet, sobald man alles gekauft hat, was es dort nur einmal gibt.
 */

export type MarkedStall = 'gluehwein' | 'lebkuchen' | 'stars' | 'oreMountains' | 'exchange'

/** Wo das Schild (Mitte) und die Münze sitzen, in den Koordinaten der Bude: Theke nach +z. */
const LAYOUT: Record<MarkedStall, { sign: [number, number, number]; width: number; coin: [number, number, number] | null }> = {
  gluehwein: { sign: [0, 0.4, 0.06], width: 2, coin: [0, 4.05, -1] },
  lebkuchen: { sign: [0, 0.47, STALL.depth / 2 + 0.07], width: 2.2, coin: [0, STALL.ridge + 1.5, 0.4] },
  stars: { sign: [0, 0.47, STALL.depth / 2 + 0.07], width: 2.2, coin: [0, STALL.ridge + 1.5, 0.4] },
  oreMountains: { sign: [0, 0.47, STALL.depth / 2 + 0.07], width: 2.2, coin: [0, STALL.ridge + 1.5, 0.4] },
  // Über der Wechselstube dreht sich schon ihre eigene Münze.
  exchange: { sign: [0, 0.55, 0.7], width: 1.6, coin: null },
}

/** Welches Schild gehört an diese Bude? null: Hier ist alles gekauft. */
export function offerAt(stall: MarkedStall, shop: Shop): Offer | null {
  const missing = unbought(shop)
  switch (stall) {
    case 'gluehwein':
      return missing.includes('round') ? 'round' : null
    case 'lebkuchen':
      return missing.includes('heart') ? 'heart' : null
    case 'oreMountains':
      return missing.includes('nutcrackers') ? 'nutcrackers' : null
    case 'stars':
      if (missing.includes('bauble') && missing.includes('stars')) return 'baubleAndStars'
      if (missing.includes('stars')) return 'stars'
      return missing.includes('bauble') ? 'bauble' : null
    // Nüsse und Feuerwerk gibt es immer wieder.
    case 'exchange':
      return 'treats'
  }
}

export interface ShopMarkers {
  set(shop: Shop): void
  update(dt: number, time: number): void
  repaint(): void
  dispose(): void
}

/** `holders`: je Bude eine Gruppe, deren Ursprung am Boden der Bude liegt. */
export function createShopMarkers(
  holders: Record<MarkedStall, THREE.Object3D>,
  gold: THREE.Material,
  haloMaterial: THREE.Material,
): ShopMarkers {
  const painted = createOfferTexture()
  const signMaterial = new THREE.MeshBasicMaterial({ map: painted.texture, alphaTest: 0.5, color: '#fff3e2' })
  const coinGeometry = buildAcornCoin()
  // Jedes Angebot ist ein eigener Ausschnitt derselben Textur.
  const signGeometries = new Map(OFFERS.map((offer, index) => {
    const geometry = new THREE.PlaneGeometry(1, 1 / OFFER_ASPECT)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (index + 1 - uv.getY(i)) / OFFERS.length)
    return [offer, geometry]
  }))
  const signGlow = new Builder()
  signGlow.billboard(0, 0, -0.02, 1.7, 0.95, haloOf(col('#ffb347'), 0.15), { phase: 0, twinkle: 0, interior: 0 })
  const signGlowGeometry = signGlow.batch.build('glow')
  const coinGlow = new Builder()
  coinGlow.billboard(0, 0, 0, 2.6, 2.6, haloOf(col('#ffb02e'), 0.2), { phase: 2, twinkle: 0.2, interior: 0 })
  const coinGlowGeometry = coinGlow.batch.build('glow')

  const markers = (Object.keys(LAYOUT) as MarkedStall[]).map((stall, index) => {
    const { sign: at, width, coin: coinAt } = LAYOUT[stall]
    const sign = new THREE.Group()
    sign.position.set(...at)
    const plate = new THREE.Mesh(signGeometries.get(OFFERS[0]), signMaterial)
    sign.add(plate, new THREE.Mesh(signGlowGeometry, haloMaterial))
    holders[stall].add(sign)
    let coin: THREE.Group | null = null
    if (coinAt) {
      coin = new THREE.Group()
      coin.position.set(...coinAt)
      coin.add(new THREE.Mesh(coinGeometry, gold), new THREE.Mesh(coinGlowGeometry, haloMaterial))
      holders[stall].add(coin)
    }
    return { stall, index, sign, plate, width, coin, coinY: coinAt?.[1] ?? 0, wanted: false, shown: 0 }
  })

  return {
    set(shop) {
      for (const marker of markers) {
        const offer = offerAt(marker.stall, shop)
        marker.wanted = offer !== null
        if (offer) marker.plate.geometry = signGeometries.get(offer)!
      }
    },
    update(dt, time) {
      for (const { wanted, index, sign, width, coin, coinY, ...rest } of markers) {
        const marker = markers[index]
        // Wächst beim Öffnen des Markts heran und schrumpft nach dem Kauf weg.
        marker.shown = THREE.MathUtils.clamp(rest.shown + (wanted ? dt : -dt) * 2.2, 0, 1)
        const size = THREE.MathUtils.smootherstep(marker.shown, 0, 1)
        sign.visible = size > 0.01
        // Zweimal kurz „hüpfen“, dann Ruhe – so fällt das Schild auf, ohne zu nerven.
        const beat = (time * 0.4 + index * 0.17) % 1
        const nudge = beat < 0.3 ? Math.abs(Math.sin((beat / 0.3) * Math.PI * 2)) * 0.05 : 0
        sign.scale.setScalar(Math.max(1e-4, size * width * (1 + nudge)))
        if (!coin) continue
        coin.visible = sign.visible
        coin.scale.setScalar(Math.max(1e-4, size * 1.25))
        coin.rotation.y = time * 1.3 + index
        coin.position.y = coinY + Math.sin(time * 1.8 + index) * 0.08
      }
    },
    repaint: painted.repaint,
    dispose() {
      for (const geometry of [coinGeometry, signGlowGeometry, coinGlowGeometry, ...signGeometries.values()]) geometry.dispose()
      signMaterial.dispose()
      painted.texture.dispose()
    },
  }
}
