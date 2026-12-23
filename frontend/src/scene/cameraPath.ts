import * as THREE from 'three'

/** Ein Haltepunkt einer Kamerafahrt: Zu dieser Zeit (Sekunden) steht die Kamera hier und schaut dorthin. */
export interface CameraKey {
  t: number
  position: THREE.Vector3
  target: THREE.Vector3
  fov: number
}

export interface CameraFrame {
  position: THREE.Vector3
  target: THREE.Vector3
  fov: number
}

/**
 * Weicher Verlauf durch die Werte `v` zu den Zeiten `t` (monotone kubische Kurve): kein Ruck an
 * den Haltepunkten, kein Überschwingen, und gleiche Werte hintereinander bleiben wirklich stehen.
 */
function smooth(t: readonly number[], v: readonly number[], i: number, u: number): number {
  const slope = (k: number) => (v[k + 1] - v[k]) / (t[k + 1] - t[k])
  const tangent = (k: number) => {
    if (k <= 0 || k >= v.length - 1) return 0
    const before = slope(k - 1)
    const after = slope(k)
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  }
  const h = t[i + 1] - t[i]
  const u2 = u * u
  const u3 = u2 * u
  return (
    (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * tangent(i) +
    (3 * u2 - 2 * u3) * v[i + 1] + (u3 - u2) * h * tangent(i + 1)
  )
}

const look = new THREE.Vector3()

/**
 * Kamera zur Zeit `t` auf der Fahrt durch `keys`. Die Blickrichtung wird gedreht statt verschoben –
 * so kann die Kamera auch umkehren, ohne durch ihren eigenen Blickpunkt zu fahren.
 */
export function sampleCameraPath(keys: readonly CameraKey[], t: number, out: CameraFrame): void {
  const times = keys.map((key) => key.t)
  const time = THREE.MathUtils.clamp(t, times[0], times[times.length - 1])
  let i = 0
  while (i < keys.length - 2 && time > times[i + 1]) i++
  const u = (time - times[i]) / (times[i + 1] - times[i])

  const yaw: number[] = []
  const pitch: number[] = []
  const reach: number[] = []
  for (const key of keys) {
    look.subVectors(key.target, key.position)
    const length = look.length() || 1
    let angle = Math.atan2(look.x, look.z)
    // Immer auf dem kürzesten Weg weiterdrehen.
    const last = yaw[yaw.length - 1]
    if (last !== undefined) angle = last + Math.atan2(Math.sin(angle - last), Math.cos(angle - last))
    yaw.push(angle)
    pitch.push(Math.asin(THREE.MathUtils.clamp(look.y / length, -1, 1)))
    reach.push(length)
  }
  const of = (values: number[]) => smooth(times, values, i, u)
  const y = of(yaw)
  const p = of(pitch)
  const r = of(reach)
  out.position.set(of(keys.map((k) => k.position.x)), of(keys.map((k) => k.position.y)), of(keys.map((k) => k.position.z)))
  out.target.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(r).add(out.position)
  out.fov = of(keys.map((k) => k.fov))
}
