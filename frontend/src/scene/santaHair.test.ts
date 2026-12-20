import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { applyPreset, DECO_KINDS, overgrown, toggleDeco, zoneIds } from '../minigames/games/barber/model.ts'
import { forEachPuff, MAX_PUFFS } from '../minigames/games/barber/strands.ts'
import { col, SNOW, SNOW_GROUND } from './palette.ts'
import { createHairRig } from './santaHair.ts'
import { buildStandingSanta, SANTA_HEAD_Y } from './sleigh.ts'

/** Reihenfolgeabhängige Prüfsumme – erkennt jede Änderung an Formen, Lage oder Farbe. */
function fingerprint(geometry: THREE.BufferGeometry): string {
  const pos = geometry.getAttribute('position')
  const color = geometry.getAttribute('color')
  let a = 0
  let b = 0
  let c = 0
  let d = 0
  for (let i = 0; i < pos.count; i++) {
    a += pos.getX(i) * (1 + (i % 7))
    b += pos.getY(i) * (1 + (i % 5))
    c += pos.getZ(i) * (1 + (i % 3))
    d += color.getX(i) + color.getY(i) * 2 + color.getZ(i) * 3
  }
  return [pos.count, geometry.getIndex()!.count, a.toFixed(4), b.toFixed(4), c.toFixed(4), d.toFixed(4)].join(' ')
}

const isSnow = (r: number, g: number, b: number) =>
  [col(SNOW), col(SNOW_GROUND)].some((snow) => Math.hypot(r - snow.r, g - snow.g, b - snow.b) < 0.002)

describe('Santas Frisur auf dem Markt', () => {
  it('Santa ohne Frisur bleibt unverändert', () => {
    // Vor dem Umbau eingefroren – der Weihnachtsmann ohne Barbershop sieht aus wie immer.
    expect(fingerprint(buildStandingSanta())).toBe('16163 22572 1378.4514 20039.1635 4022.9398 53061.3061')
  })

  it('mit Frisur: kahler Kopf, keine Mütze auf dem Kopf – sie steckt in der linken Hand', () => {
    const styled = buildStandingSanta({ classicHair: false, hat: 'hand' })
    const pos = styled.getAttribute('position')
    let left = 0
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = [pos.getX(i), pos.getY(i)]
      if (Math.abs(x) < 0.3) expect(y, 'nichts über dem Kopf').toBeLessThan(SANTA_HEAD_Y + 0.24)
      if (x < -0.45 && y < 0) left++
    }
    expect(left).toBeGreaterThan(500)
    const bald = buildStandingSanta({ classicHair: false, hat: 'none' })
    expect(bald.getAttribute('position').count).toBeLessThan(buildStandingSanta().getAttribute('position').count)
    // Sitzend: gleicher Oberkörper, andere Beine.
    expect(buildStandingSanta({ classicHair: false, hat: 'none', pose: 'sitting' }).getAttribute('position').count).toBeGreaterThan(0)
  })

  it('das Rig zeigt genau die Bäusche der Frisur', () => {
    const rig = createHairRig(new THREE.MeshLambertMaterial({ vertexColors: true }))
    const mesh = rig.group.children[0] as THREE.InstancedMesh
    for (const h of [overgrown(), applyPreset('wikinger'), applyPreset('glatze')]) {
      rig.set(h)
      let count = 0
      forEachPuff(h, () => count++)
      expect(mesh.count).toBe(count)
      expect(mesh.count).toBeLessThanOrEqual(MAX_PUFFS)
      expect(mesh.boundingSphere).not.toBeNull()
    }
    rig.dispose()
  })

  it('Schmuck wird nur neu gebaut, wenn er sich ändert', () => {
    const rig = createHairRig(new THREE.MeshLambertMaterial({ vertexColors: true }))
    const h = overgrown()
    rig.set(h)
    expect(rig.group.children).toHaveLength(1)
    DECO_KINDS.forEach((kind, i) => toggleDeco(h, zoneIds('beard')[i * 3], kind))
    rig.set(h)
    const decorations = rig.group.children[1] as THREE.Mesh
    expect(decorations).toBeDefined()
    rig.set(h)
    expect(rig.group.children[1]).toBe(decorations)
    h.len[0] = 0
    rig.set(h)
    expect(rig.group.children[1]).toBe(decorations)
    rig.dispose()
  })

  it('Haar und Schmuck tauen nie wie Schnee', () => {
    const rig = createHairRig(new THREE.MeshLambertMaterial({ vertexColors: true }))
    const h = overgrown()
    DECO_KINDS.forEach((kind, i) => toggleDeco(h, zoneIds('beard')[i * 3], kind))
    rig.set(h)
    for (const child of rig.group.children) {
      const color = (child as THREE.Mesh).geometry.getAttribute('color')
      for (let i = 0; i < color.count; i++) expect(isSnow(color.getX(i), color.getY(i), color.getZ(i))).toBe(false)
    }
    const puff = (rig.group.children[0] as THREE.Mesh).geometry.getAttribute('color')
    for (let i = 0; i < puff.count; i++) expect([puff.getX(i), puff.getY(i), puff.getZ(i)]).toEqual([1, 1, 1])
    rig.dispose()
  })
})
