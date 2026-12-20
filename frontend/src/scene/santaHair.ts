import * as THREE from 'three'
import { decorationOf } from '../minigames/games/barber/decorations.ts'
import type { Haircut } from '../minigames/games/barber/model.ts'
import { forEachPuff, MAX_PUFFS, tipOf } from '../minigames/games/barber/strands.ts'
import { Batch, Builder } from './batch.ts'
import { col } from './palette.ts'

/**
 * Santas Haare als Bausatz für die Szene – im Barbershop (Haus 20) genauso wie beim Weihnachtsmann
 * auf dem Markt. Die Gruppe sitzt in der Mitte seines Kopfes (Kopf-Koordinaten wie in `strands.ts`).
 * Alle Haarbäusche sind Instanzen einer weißen Kugel; die Farbe steckt je Instanz in `instanceColor`.
 */
export interface HairRig {
  group: THREE.Group
  /** Neue Frisur zeigen. Schmuck wird nur neu gebaut, wenn er sich wirklich geändert hat. */
  set(h: Haircut): void
  dispose(): void
}

export interface HairRigOptions {
  /** Rundheit der Bäusche: 1 aus der Nähe (im Barbershop), 0 von Weitem (auf dem Markt). */
  detail?: 0 | 1
}

const IDENTITY = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)

/** Eine weiße Kugel mit runden Normalen, durch `Batch` – so hat sie alle Attribute des Standardmaterials. */
function createPuffGeometry(detail: 0 | 1): THREE.BufferGeometry {
  const sphere = new THREE.IcosahedronGeometry(1, detail)
  const positions = sphere.getAttribute('position')
  sphere.setAttribute('normal', positions.clone())
  const batch = new Batch()
  batch.add(sphere, IDENTITY, col('#ffffff'))
  sphere.dispose()
  return batch.build('lit')
}

export function createHairRig(material: THREE.Material, { detail = 0 }: HairRigOptions = {}): HairRig {
  const group = new THREE.Group()
  group.name = 'santa-hair'
  const puff = createPuffGeometry(detail)
  const mesh = new THREE.InstancedMesh(puff, material, MAX_PUFFS)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  // Farbpuffer vor dem ersten Bild anlegen, sonst fehlt dem Shader die Instanzfarbe.
  const white = new THREE.Color(1, 1, 1)
  for (let i = 0; i < MAX_PUFFS; i++) mesh.setColorAt(i, white)
  mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage)
  mesh.count = 0
  // Antippen läuft nicht über die Haare (der Schlitten auf dem Markt prüft rekursiv).
  mesh.raycast = () => {}
  group.add(mesh)

  let decorations: THREE.Mesh | null = null
  let decorationKey = ''
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const quaternion = new THREE.Quaternion()
  const color = new THREE.Color()

  const buildDecorations = (h: Haircut) => {
    // Schmuck hängt an Spitzen: Er ändert sich mit dem Schmuck selbst und mit Länge und Form seiner Büschel.
    const key = h.decos.map((deco) => `${deco.tuft}:${deco.kind}:${h.len[deco.tuft]}:${h.form[deco.tuft]}`).join('|')
    if (key === decorationKey) return
    decorationKey = key
    if (decorations) {
      group.remove(decorations)
      decorations.geometry.dispose()
      decorations = null
    }
    if (!h.decos.length) return
    const b = new Builder()
    for (const deco of h.decos) {
      const tip = tipOf(h, deco.tuft)
      b.within(new THREE.Matrix4().makeTranslation(...tip.position), () => decorationOf(deco.kind)(b))
    }
    decorations = new THREE.Mesh(b.batch.build('lit'), material)
    decorations.raycast = () => {}
    group.add(decorations)
  }

  return {
    group,
    set(h) {
      let n = 0
      forEachPuff(h, (p) => {
        if (n >= MAX_PUFFS) return
        position.set(p.position[0], p.position[1], p.position[2])
        tangent.set(p.tangent[0], p.tangent[1], p.tangent[2])
        quaternion.setFromUnitVectors(UP, tangent.lengthSq() > 1e-12 ? tangent.normalize() : UP)
        scale.set(p.scale[0], p.scale[1], p.scale[2])
        mesh.setMatrixAt(n, matrix.compose(position, quaternion, scale))
        // Die Farben sind sRGB (wie die Farbknöpfe) – three rechnet linear.
        mesh.setColorAt(n, color.setRGB(p.color[0], p.color[1], p.color[2], THREE.SRGBColorSpace))
        n++
      })
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
      mesh.computeBoundingSphere()
      buildDecorations(h)
    },
    dispose() {
      mesh.dispose()
      puff.dispose()
      decorations?.geometry.dispose()
    },
  }
}
