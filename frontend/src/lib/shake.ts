/**
 * Schütteln erkennen: Aus den Beschleunigungswerten des Handys wird eine Schüttelprobe –
 * Richtung auf dem Bildschirm und Stärke. Ruhig gehaltene Handys liefern Stärke 0.
 * iOS fragt vorher um Erlaubnis; das muss direkt aus einem Tippen heraus passieren.
 */

export interface ShakeSample {
  /** Richtung der Beschleunigung auf dem Bildschirm (x nach rechts, y nach unten), Länge 1 oder 0. */
  x: number
  y: number
  /** Stärke in m/s² oberhalb des Zitterns einer ruhigen Hand. */
  strength: number
}

/** So viel Beschleunigung (m/s²) zählt noch nicht als Schütteln. */
export const SHAKE_NOISE = 2.5

interface PermissionApi {
  requestPermission?: () => Promise<'granted' | 'denied' | 'default'>
}

const motionApi = () =>
  typeof window !== 'undefined' && 'DeviceMotionEvent' in window
    ? (window.DeviceMotionEvent as unknown as PermissionApi)
    : null

/** Kennt der Browser Bewegungssensoren? (Am Rechner meist ja – es kommen aber nie Werte.) */
export const motionAvailable = () => motionApi() !== null

/** Muss vor dem Lauschen gefragt werden (iOS)? */
export const motionNeedsPermission = () => typeof motionApi()?.requestPermission === 'function'

/** Erlaubnis holen. Direkt aus einem Tippen heraus aufrufen, sonst lehnt iOS ab. */
export async function requestMotion(): Promise<boolean> {
  const api = motionApi()
  if (!api) return false
  if (!api.requestPermission) return true
  try {
    return (await api.requestPermission.call(window.DeviceMotionEvent)) === 'granted'
  } catch {
    return false
  }
}

/** Geräte-Achsen (x rechts, y oben im Hochformat) → Bildschirm (x rechts, y unten), je nach Drehung. */
export function toScreen(ax: number, ay: number, angle: number): [number, number] {
  switch (((Math.round(angle / 90) % 4) + 4) % 4) {
    case 1:
      return [-ay, -ax]
    case 2:
      return [-ax, ay]
    case 3:
      return [ay, ax]
    default:
      return [ax, -ay]
  }
}

/** Eine Messung (ohne Schwerkraft, m/s²) → Schüttelprobe. */
export function shakeSample(ax: number, ay: number, az: number, angle = 0): ShakeSample {
  const strength = Math.max(0, Math.hypot(ax, ay, az) - SHAKE_NOISE)
  const [sx, sy] = toScreen(ax, ay, angle)
  const flat = Math.hypot(sx, sy)
  return strength > 0 && flat > 1e-6 ? { x: sx / flat, y: sy / flat, strength } : { x: 0, y: 0, strength }
}

export interface GravityFilter {
  x: number
  y: number
  z: number
  ready: boolean
}

export const createGravityFilter = (): GravityFilter => ({ x: 0, y: 0, z: 0, ready: false })

/**
 * Manche Geräte liefern nur Werte samt Schwerkraft. Die Schwerkraft ändert sich langsam:
 * Ein träger Mittelwert schätzt sie, der Rest ist die Bewegung der Hand.
 */
export function withoutGravity(filter: GravityFilter, x: number, y: number, z: number, dt: number): [number, number, number] {
  if (!filter.ready) {
    Object.assign(filter, { x, y, z, ready: true })
    return [0, 0, 0]
  }
  const follow = 1 - Math.exp(-dt * 2.5)
  filter.x += (x - filter.x) * follow
  filter.y += (y - filter.y) * follow
  filter.z += (z - filter.z) * follow
  return [x - filter.x, y - filter.y, z - filter.z]
}

/** Lauscht auf Bewegungen des Handys. Liefert die Funktion zum Aufhören. */
export function listenShake(onShake: (sample: ShakeSample) => void): () => void {
  if (!motionAvailable()) return () => undefined
  const filter = createGravityFilter()
  let last = 0
  const handle = (event: DeviceMotionEvent) => {
    const dt = last ? Math.min(0.1, Math.max(0.001, (event.timeStamp - last) / 1000)) : 1 / 60
    last = event.timeStamp
    const angle = screen.orientation?.angle ?? 0
    const plain = event.acceleration
    if (plain && plain.x !== null && plain.y !== null) {
      onShake(shakeSample(plain.x, plain.y, plain.z ?? 0, angle))
      return
    }
    const raw = event.accelerationIncludingGravity
    if (!raw || raw.x === null || raw.y === null) return
    const [x, y, z] = withoutGravity(filter, raw.x, raw.y, raw.z ?? 0, dt)
    onShake(shakeSample(x, y, z, angle))
  }
  window.addEventListener('devicemotion', handle)
  return () => window.removeEventListener('devicemotion', handle)
}
