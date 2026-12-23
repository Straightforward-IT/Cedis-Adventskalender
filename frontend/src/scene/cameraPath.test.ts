import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { sampleCameraPath } from './cameraPath.ts'
import type { CameraFrame, CameraKey } from './cameraPath.ts'

const key = (t: number, p: [number, number, number], q: [number, number, number], fov = 40): CameraKey => ({
  t, position: new THREE.Vector3(...p), target: new THREE.Vector3(...q), fov,
})
const frame = (): CameraFrame => ({ position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 0 })

describe('Kamerafahrt', () => {
  const keys = [key(0, [0, 1, 0], [0, 1, 5]), key(2, [4, 6, 0], [4, 1, -8], 60), key(4, [4, 6, 0], [4, 1, -8], 60), key(6, [0, 1, 0], [0, 1, 5])]

  it('trifft jeden Haltepunkt genau und bleibt zwischen gleichen stehen', () => {
    const out = frame()
    for (const k of keys) {
      sampleCameraPath(keys, k.t, out)
      expect(out.position.distanceTo(k.position)).toBeLessThan(1e-6)
      expect(out.target.distanceTo(k.target)).toBeLessThan(1e-6)
      expect(out.fov).toBeCloseTo(k.fov)
    }
    sampleCameraPath(keys, 3, out)
    expect(out.position.distanceTo(keys[1].position)).toBeLessThan(1e-6)
  })

  it('ruckt nicht und schaut beim Umkehren nie durch sich selbst hindurch', () => {
    const last = frame()
    sampleCameraPath(keys, 0, last)
    for (let t = 1 / 60; t <= 6; t += 1 / 60) {
      const out = frame()
      sampleCameraPath(keys, t, out)
      expect(out.position.distanceTo(last.position)).toBeLessThan(0.12)
      expect(out.target.distanceTo(out.position)).toBeGreaterThan(4)
      const before = last.target.clone().sub(last.position).normalize()
      expect(out.target.clone().sub(out.position).normalize().angleTo(before)).toBeLessThan(0.08)
      last.position.copy(out.position)
      last.target.copy(out.target)
    }
  })
})
