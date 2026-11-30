import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Point } from './batch.ts'
import { roofSnowGeometry } from './roofSnow.ts'

const GABLE: Point[] = [
  [-2.6, 3.8],
  [0, 6.2],
  [2.6, 3.8],
]
const GAMBREL: Point[] = [
  [-2.4, 3],
  [-1.3, 4.6],
  [0, 5.4],
  [1.3, 4.6],
  [2.4, 3],
]

describe('roofSnowGeometry', () => {
  for (const [name, profile] of [
    ['Satteldach', GABLE],
    ['Mansarddach', GAMBREL],
  ] as const) {
    const geometry = roofSnowGeometry(profile, 0.14, 0.24, 0.35, -6)
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const index = geometry.getIndex()!
    const corner = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i))

    it(`ist beim ${name} geschlossen – ohne Löcher und Spalten`, () => {
      const key = (v: Vector3) => [v.x, v.y, v.z].map((n) => n.toFixed(4)).join('|')
      const edges = new Map<string, number>()
      for (let i = 0; i < index.count; i += 3) {
        for (const [a, b] of [
          [i, i + 1],
          [i + 1, i + 2],
          [i + 2, i],
        ]) {
          const edge = [key(corner(a)), key(corner(b))].sort().join('–')
          edges.set(edge, (edges.get(edge) ?? 0) + 1)
        }
      }
      expect([...edges.values()].every((uses) => uses === 2)).toBe(true)
    })

    it(`zeigt beim ${name} mit allen Dreiecken nach außen`, () => {
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)]
        const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
        for (let k = 0; k < 3; k++) {
          const smooth = new Vector3().fromBufferAttribute(normal, index.getX(i + k))
          expect(face.dot(smooth)).toBeGreaterThan(0.5)
        }
      }
    })

    it(`liegt beim ${name} auf dem Dach und weicht beim Tauen zur Dachhaut zurück`, () => {
      const collapse = geometry.getAttribute('collapse')
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const ridge = Math.max(...profile.map(([, y]) => y))
      expect(box.max.y).toBeGreaterThan(ridge + 0.14 + 0.23)
      expect(box.max.y).toBeLessThanOrEqual(ridge + 0.14 + 0.24 + 1e-5)
      for (let i = 0; i < position.count; i++) {
        const target = new Vector3().fromBufferAttribute(collapse, i)
        const point = new Vector3().fromBufferAttribute(position, i)
        expect(target.z).toBe(point.z)
        // Kein Punkt rückt weiter, als der Schnee (samt herabhängender Nase) dick ist.
        expect(target.distanceTo(point)).toBeLessThan(0.24 * 1.4)
      }
    })
  }
})
