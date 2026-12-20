import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { occluded } from './BarberScene.ts'
import { SANTA_HEAD_Y } from './strands.ts'

/** Kopf-Koordinaten: Kopfmitte 0, Santa schaut nach +z; die winkende Hand liegt bei (0,62, −0,04, 0,08). */
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

describe('Antippen: was verdeckt ist, wird nicht getroffen', () => {
  it('Haar hinter der winkenden Hand ist von der Seite verdeckt, freies Haar nicht', () => {
    const eye = v(2.5, 0, 0.1)
    // Hinter der Hand (vom Auge aus gesehen) liegt der Bart
    expect(occluded(eye, v(0.2, -0.04, 0.08))).toBe(true)
    // Über der Hand vorbei ist frei
    expect(occluded(eye, v(0.25, 0.3, 0.05))).toBe(false)
  })

  it('der Hinterkopf ist von vorn verdeckt, Haar vor dem Gesicht nicht', () => {
    const eye = v(0, 0.1, 2)
    expect(occluded(eye, v(0, 0.05, -0.23))).toBe(true)
    expect(occluded(eye, v(0.05, -0.2, 0.3))).toBe(false)
  })

  it('Haar, das auf Arm oder Bauch liegt, verdeckt sich nicht selbst', () => {
    // Knapp über dem Oberarm (Kapsel ~0,14 m) und vor dem Bauch
    expect(occluded(v(0.5, 1.5, 0.3), v(0.45, -0.1, 0.02))).toBe(false)
    expect(occluded(v(0, -0.4, 2), v(0, -SANTA_HEAD_Y, 0.47))).toBe(false)
  })
})
