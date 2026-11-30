import * as THREE from 'three'
import { loadSvgTexture } from './easel.ts'
import type { WindowRect } from './houseBuilder.ts'

/**
 * Schneeflocken-Schnitt (Haus 19): Die selbst geschnittenen Papierflocken kleben innen an der
 * Scheibe. Eine durchsichtige Fläche vor dem Glas (z 0,09) und hinter den Sprossen (z 0,1)
 * trägt das Bild aus dem Spiel – so laufen die Sprossen über das Papier wie in echt.
 */

/** Pixel der Textur: das Scheibenbild aus dem Spiel (288 × 468) anderthalbfach. */
const TEXTURE = { width: 432, height: 702 }

export interface PaperSnowflakes {
  group: THREE.Group
  /** Zeigt dieses Scheibenbild (SVG-Text); dasselbe Bild wird nicht neu geladen. */
  show(svg: string): void
  dispose(): void
}

export function createPaperSnowflakes(window: WindowRect): PaperSnowflakes {
  // Leicht gedämpft, damit das Papier vor dem warmen Fensterlicht nicht grell leuchtet.
  // Unsichtbar, bis die Textur geladen ist.
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.9, 0.9, 0.93),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: true,
  })
  const geometry = new THREE.PlaneGeometry(window.width, window.height)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(window.x, window.y + window.height / 2, 0.095)
  mesh.renderOrder = 1
  const group = new THREE.Group()
  group.add(mesh)

  let current: string | null = null
  let disposed = false

  return {
    group,
    show(svg) {
      if (svg === current) return
      current = svg
      loadSvgTexture(svg, TEXTURE.width, TEXTURE.height)
        .then((texture) => {
          if (disposed || current !== svg) {
            texture.dispose()
            return
          }
          material.map?.dispose()
          material.map = texture
          material.opacity = 1
          material.needsUpdate = true
        })
        .catch((error: unknown) => console.warn(error))
    },
    dispose() {
      disposed = true
      material.map?.dispose()
      material.dispose()
      geometry.dispose()
    },
  }
}
