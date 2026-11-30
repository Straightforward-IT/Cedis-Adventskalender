import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col } from './palette.ts'

/** Fellfarben einer Katze. */
export interface CatCoat {
  fur: string
  stripe: string
  chest: string
  eyes: string
}

/** Die orange Getigerte aus Haus 12. */
export const GINGER_COAT: CatCoat = { fur: '#e0883a', stripe: '#b9612a', chest: '#fff4e6', eyes: '#3f8a4f' }
/** Graue Getigerte mit Bernsteinaugen. */
export const GREY_COAT: CatCoat = { fur: '#8e8f9c', stripe: '#5f606e', chest: '#f4f1ec', eyes: '#d9a326' }
/** Schwarz mit weißem Lätzchen und weißen Pfoten. */
export const TUXEDO_COAT: CatCoat = { fur: '#2c2729', stripe: '#211d1f', chest: '#fbf7f2', eyes: '#8fc94f' }

/**
 * Easter Egg aus Haus 12 („Durch den Schornstein“): die orange getigerte Katze aus dem
 * Wohnzimmer, jetzt draußen auf dem Balkon. Ursprung am Boden unter ihr, sie schaut
 * zur Straße (+z). Der Schwanz ist ein eigenes Teil, damit er hin und her wedeln kann –
 * sein Ursprung liegt am Ansatz. Mit `coat` bekommt sie ein anderes Fell.
 */
export function buildBalconyCat(
  coat: CatCoat = GINGER_COAT,
  options: { freePaw?: boolean } = {},
): {
  body: THREE.BufferGeometry
  tail: THREE.BufferGeometry
  tailBase: THREE.Vector3
  /** Mit `freePaw`: die rechte Vorderpfote als eigenes Teil (Ursprung an der Schulter, hängt nach unten). */
  paw?: THREE.BufferGeometry
  pawBase?: THREE.Vector3
} {
  const b = new Builder()
  const fur = col(coat.fur)
  const stripe = col(coat.stripe)
  const white = col(coat.chest)
  const green = col(coat.eyes)
  const dark = col('#1d1410')
  const pink = col('#e26b6b')

  // Sitzender Körper mit Hinterbeinen, weißer Brust und Pfoten
  b.sphere(0, 0.16, -0.02, 0.13, 0.17, 0.14, fur)
  for (const side of [-1, 1]) b.sphere(side * 0.085, 0.08, -0.04, 0.07, 0.08, 0.1, fur)
  b.sphere(0, 0.19, 0.08, 0.075, 0.11, 0.06, white)
  for (const side of options.freePaw ? [-1] : [-1, 1]) {
    b.cylinder(side * 0.045, 0.07, 0.09, 0.026, 0.024, 0.13, 8, fur)
    b.sphere(side * 0.045, 0.015, 0.105, 0.032, 0.02, 0.04, white)
  }
  // Die freie Pfote: Bein von der Schulter abwärts, unten das weiße Pfötchen
  let paw: THREE.BufferGeometry | undefined
  if (options.freePaw) {
    const p = new Builder()
    p.sphere(0, 0, 0, 0.03, 0.03, 0.03, fur)
    p.cylinder(0, -0.075, 0.01, 0.027, 0.024, 0.15, 8, fur)
    p.sphere(0, -0.155, 0.025, 0.032, 0.022, 0.04, white)
    paw = p.batch.build('lit')
  }
  for (const y of [0.12, 0.19, 0.25]) b.box(0, y, -0.15, 0.12, 0.018, 0.02, stripe)

  // Kopf mit Ohren, Schnauze, grünen Augen
  b.sphere(0, 0.38, 0.03, 0.1, 0.09, 0.09, fur)
  for (const side of [-1, 1]) {
    b.cone(side * 0.058, 0.43, 0.02, 0.034, 0.075, 6, fur)
    b.cone(side * 0.058, 0.435, 0.032, 0.02, 0.05, 6, col('#f2a6a0'))
    b.sphere(side * 0.038, 0.395, 0.105, 0.019, 0.023, 0.012, green)
    b.sphere(side * 0.038, 0.395, 0.114, 0.007, 0.018, 0.006, dark)
  }
  b.sphere(0, 0.35, 0.1, 0.048, 0.036, 0.03, white)
  b.sphere(0, 0.365, 0.128, 0.011, 0.008, 0.006, pink)
  for (const x of [-0.03, 0, 0.03]) b.box(x, 0.455, 0.06, 0.012, 0.035, 0.01, stripe)

  // Schwanz: vom Ansatz hinten nach außen und wieder nach oben geschwungen
  const t = new Builder()
  const points = [
    [0, 0, 0],
    [0.08, 0.0, -0.04],
    [0.16, 0.03, -0.02],
    [0.2, 0.1, 0.02],
    [0.2, 0.18, 0.05],
  ] as const
  for (let i = 1; i < points.length; i++) {
    const [x0, y0, z0] = points[i - 1]
    const [x1, y1, z1] = points[i]
    const from = new THREE.Vector3(x0, y0, z0)
    const to = new THREE.Vector3(x1, y1, z1)
    const mid = from.clone().add(to).multiplyScalar(0.5)
    const dir = to.clone().sub(from)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    t.within(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)), () => {
      t.cylinder(0, 0, 0, 0.028, 0.025, dir.length() + 0.02, 8, i === points.length - 1 ? stripe : fur)
    })
    t.sphere(x1, y1, z1, 0.026, 0.026, 0.026, i === points.length - 1 ? stripe : fur)
  }

  return {
    body: b.batch.build('lit'),
    tail: t.batch.build('lit'),
    tailBase: new THREE.Vector3(0.06, 0.05, -0.12),
    paw,
    pawBase: paw ? new THREE.Vector3(0.045, 0.165, 0.08) : undefined,
  }
}
