import * as THREE from 'three'
import type { Builder } from '../../../scene/batch.ts'
import { col } from '../../../scene/palette.ts'
import type { DecoKind } from './model.ts'

/*
 * Schmuck für Santas Haare: hängt an einer Haarspitze (Ursprung) – Kugeln, Glöckchen und
 * Lebkuchenherz baumeln an einem kurzen Faden darunter, Schleife und Stern sitzen direkt dran.
 * Alles etwa so groß wie eine Walnuss. Nie die Schneefarben aus palette.ts (sonst „tauen“ sie).
 */

const GOLD = col('#e8b04a')
const GOLD_LIGHT = col('#f6d27a')
const RED = col('#d33b33')
const RED_DARK = col('#a62a24')
const BLUE = col('#3f6fb5')
const WHITE = col('#fff8ee')
const BROWN = col('#8a4f2a')
const THREAD = col('#d8c8a0')

/** Kurzer Faden von der Spitze nach unten; liefert die Höhe, an der das Schmuckstück hängt. */
function thread(b: Builder, length: number): number {
  b.box(0, -length / 2, 0, 0.004, length, 0.004, THREAD)
  return -length
}

function ball(b: Builder, color: THREE.Color): void {
  const y = thread(b, 0.018) - 0.026
  b.sphere(0, y, 0, 0.026, 0.026, 0.026, color)
  b.cylinder(0, y + 0.028, 0, 0.008, 0.008, 0.008, 8, GOLD)
  // Glanzpunkt
  b.sphere(-0.009, y + 0.009, 0.019, 0.006, 0.006, 0.004, WHITE)
}

const DECORATIONS: Record<DecoKind, (b: Builder) => void> = {
  ballRed: (b) => ball(b, RED),
  ballGold: (b) => ball(b, GOLD),
  ballBlue: (b) => ball(b, BLUE),
  bell: (b) => {
    const y = thread(b, 0.012) - 0.022
    b.cylinder(0, y, 0, 0.03, 0.012, 0.04, 12, GOLD)
    b.sphere(0, y + 0.02, 0, 0.012, 0.01, 0.012, GOLD)
    b.cylinder(0, y - 0.02, 0, 0.032, 0.032, 0.006, 12, GOLD_LIGHT)
    b.sphere(0, y - 0.027, 0, 0.008, 0.008, 0.008, RED_DARK)
  },
  bow: (b) => {
    for (const side of [-1, 1]) {
      b.within(new THREE.Matrix4().makeRotationZ(side * 0.5).setPosition(side * 0.022, 0, 0.004), () => {
        b.sphere(0, 0, 0, 0.024, 0.014, 0.008, RED)
      })
      b.box(side * 0.008, -0.022, 0.004, 0.008, 0.03, 0.004, RED_DARK, { z: side * 0.35 })
    }
    b.sphere(0, 0, 0.006, 0.009, 0.009, 0.009, RED_DARK)
  },
  star: (b) => {
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2
      b.box(Math.sin(angle) * 0.016, Math.cos(angle) * 0.016, 0, 0.012, 0.03, 0.008, GOLD, { z: -angle })
    }
    b.sphere(0, 0, 0, 0.013, 0.013, 0.01, GOLD_LIGHT)
  },
  cane: (b) => {
    // Zuckerstange: rot-weiß geringelt, oben ein Haken
    for (let i = 0; i < 5; i++) b.cylinder(0, -0.008 - i * 0.012, 0, 0.007, 0.007, 0.012, 8, i % 2 ? WHITE : RED)
    b.within(new THREE.Matrix4().setPosition(0.012, 0, 0), () => b.torus(0, 0, 0, 0.012, 0.006, RED))
  },
  heart: (b) => {
    const y = thread(b, 0.014) - 0.028
    for (const side of [-1, 1]) b.sphere(side * 0.013, y + 0.008, 0, 0.018, 0.018, 0.008, BROWN)
    b.box(0, y - 0.006, 0, 0.026, 0.026, 0.016, BROWN, { z: Math.PI / 4 })
    // Zuckerguss-Rand vorn
    b.box(0, y + 0.002, 0.009, 0.03, 0.004, 0.002, WHITE)
  },
}

export function decorationOf(kind: DecoKind): (b: Builder) => void {
  return DECORATIONS[kind]
}

/** Für die Knöpfe im Spiel: Emoji und Name je Schmuckstück. */
export const DECO_LABELS: Record<DecoKind, { icon: string; label: string }> = {
  ballRed: { icon: '🔴', label: 'Rote Kugel' },
  ballGold: { icon: '🟡', label: 'Goldkugel' },
  ballBlue: { icon: '🔵', label: 'Blaue Kugel' },
  bell: { icon: '🔔', label: 'Glöckchen' },
  bow: { icon: '🎀', label: 'Schleife' },
  star: { icon: '⭐', label: 'Stern' },
  cane: { icon: '🍭', label: 'Zuckerstange' },
  heart: { icon: '🤎', label: 'Lebkuchenherz' },
}
