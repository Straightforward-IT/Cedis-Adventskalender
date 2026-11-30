/**
 * Schneekugel (Haus 22): Unten in der Kugel liegt der Schnee. Wer sie schüttelt, wirbelt ihn
 * auf – und muss dranbleiben, denn in der zähen Flüssigkeit sinken die Flocken langsam wieder
 * zu Boden. Geschafft ist es, wenn alle Flocken gleichzeitig in der Luft tanzen.
 *
 * Reine Physik ohne Zeichnen: Die Kugel hat den Radius 1, Mitte (0, 0), y zeigt nach unten.
 * Dieselbe Rechnung lässt später die Flocken in der Schneekugel im Fenster von Haus 22 tanzen.
 */

/** So viele Flocken liegen in der Kugel im Spiel. */
export const FLAKE_COUNT = 140
/** Höhe des Schneebodens in der Kugel (y nach unten). */
export const FLOOR = 0.56
/** Innenseite des Glases. */
export const INNER = 0.93
/** Erst ab dieser Schüttelstärke heben Flocken vom Boden ab. */
export const LIFT = 4
/** Ab hier reißt es die Flocken so schnell hoch, wie es nur geht. */
const LIFT_FULL = 18
/** So viele Flocken je Sekunde lösen sich bei vollem Schütteln (Anteil der liegenden). */
const LIFT_RATE = 1.9
/** Ab dieser Schüttelstärke (Anteil von voll) landet beim Schütteln keine Flocke mehr. */
const LANDING_STOP = 0.3
/** Zähigkeit der Flüssigkeit: so schnell geht Schwung verloren (1/s). */
const DRAG = 2.2
/** Sinkgeschwindigkeit einer Flocke in Ruhe (Radien/s). */
const SINK = 0.2

/** Halbe Breite des Schneebodens. */
export const FLOOR_HALF = Math.sqrt(INNER * INNER - FLOOR * FLOOR)

export interface Flake {
  x: number
  y: number
  vx: number
  vy: number
  resting: boolean
  /** So hoch liegt die Flocke auf dem Schneeberg (sie liegen nicht alle exakt auf einer Linie). */
  pile: number
  /** Größe zum Zeichnen (0,6 … 1,4). */
  size: number
  /** Drehung zum Zeichnen und Phase für das Taumeln. */
  turn: number
  spin: number
}

export interface Globe {
  flakes: Flake[]
  /** Wirbel in der Flüssigkeit: lässt die Flocken eine Weile im Kreis treiben. */
  swirl: number
  time: number
}

export type Random = () => number

/** Höhe, auf der eine Flocke liegen bleibt: Der Schnee häuft sich zur Mitte hin etwas an. */
export function restHeight(x: number, pile: number): number {
  const hump = 0.07 * Math.max(0, 1 - (x / FLOOR_HALF) ** 2)
  return FLOOR - hump - pile
}

export function createGlobe(rnd: Random, count: number = FLAKE_COUNT): Globe {
  const flakes = Array.from({ length: count }, (): Flake => {
    const x = (rnd() * 2 - 1) * FLOOR_HALF * 0.92
    const pile = rnd() * 0.05
    return {
      x,
      y: restHeight(x, pile),
      vx: 0,
      vy: 0,
      resting: true,
      pile,
      size: 0.6 + rnd() * 0.8,
      turn: rnd() * Math.PI * 2,
      spin: (rnd() - 0.5) * 6,
    }
  })
  return { flakes, swirl: 0, time: 0 }
}

export const airborne = (globe: Globe) => globe.flakes.filter((flake) => !flake.resting).length

/** Anteil der Flocken in der Luft (0 … 1). */
export const progress = (globe: Globe) => (globe.flakes.length ? airborne(globe) / globe.flakes.length : 0)

/** Fliegen alle Flocken? */
export const allFlying = (globe: Globe) => globe.flakes.length > 0 && globe.flakes.every((flake) => !flake.resting)

/**
 * Einen Zeitschritt rechnen. `push` ist die Beschleunigung, mit der die Kugel gerade bewegt
 * wird (Bildschirmrichtung, Stärke etwa wie m/s² beim Schütteln eines Handys). Die Flüssigkeit
 * bleibt zurück – die Flocken treiben also entgegen der Bewegung.
 */
export function stepGlobe(globe: Globe, dt: number, push: readonly [number, number], rnd: Random): void {
  const strength = Math.hypot(push[0], push[1])
  const lift = Math.min(1, Math.max(0, (strength - LIFT) / (LIFT_FULL - LIFT)))
  const slow = 1 - Math.exp(-DRAG * dt)
  globe.time += dt
  globe.swirl = Math.min(1, globe.swirl * Math.exp(-0.7 * dt) + lift * dt * 1.2)

  for (const flake of globe.flakes) {
    if (flake.resting) {
      if (lift > 0 && rnd() < lift * LIFT_RATE * dt) {
        // Hochgerissen: mal mehr, mal weniger – und ein wenig zur Seite.
        flake.resting = false
        flake.vy = -(0.7 + rnd() * 1.1) * (0.6 + lift * 0.8)
        flake.vx = (rnd() - 0.5) * 1.4 * (0.5 + lift) - push[0] * 0.02
      }
      continue
    }

    // Die Flüssigkeit bleibt hinter der Kugel zurück, dazu ein wenig Durcheinander.
    flake.vx += (-push[0] * 0.05 + (rnd() - 0.5) * strength * 0.12) * dt
    flake.vy += (-push[1] * 0.05 + (rnd() - 0.5) * strength * 0.12) * dt
    // Solange kräftig geschüttelt wird, kommt keine Flocke am Boden zur Ruhe: Der Wirbel dort
    // reißt sie wieder hoch. Wie lange es dauert, bestimmt also das Ablösen vom Schneeboden.
    if (lift > LANDING_STOP && flake.y > restHeight(flake.x, flake.pile) - 0.14 && flake.vy > -0.3) {
      flake.vy = -(0.3 + rnd() * 0.6 * lift)
    }

    // Zähe Flüssigkeit: Schwung geht verloren, übrig bleibt langsames Sinken und Taumeln.
    const r = Math.hypot(flake.x, flake.y)
    const swirlX = r > 1e-3 ? (-flake.y / r) * globe.swirl * 0.5 : 0
    const swirlY = r > 1e-3 ? (flake.x / r) * globe.swirl * 0.5 : 0
    const flutter = Math.sin(globe.time * (1.3 + flake.size) + flake.turn) * 0.06
    flake.vx += (swirlX + flutter - flake.vx) * slow
    flake.vy += (swirlY + SINK * flake.size - flake.vy) * slow

    flake.x += flake.vx * dt
    flake.y += flake.vy * dt
    flake.turn += flake.spin * dt

    // Glas: zurück nach innen, die Bewegung zur Wand hin wird geschluckt.
    const out = Math.hypot(flake.x, flake.y)
    if (out > INNER) {
      const nx = flake.x / out
      const ny = flake.y / out
      flake.x = nx * INNER
      flake.y = ny * INNER
      const toward = flake.vx * nx + flake.vy * ny
      if (toward > 0) {
        flake.vx -= nx * toward * 1.3
        flake.vy -= ny * toward * 1.3
      }
    }

    // Unten angekommen: Die Flocke legt sich auf den Schnee.
    const floor = restHeight(flake.x, flake.pile)
    if (flake.y >= floor && flake.vy >= 0 && Math.abs(flake.x) <= FLOOR_HALF) {
      flake.y = floor
      flake.vx = 0
      flake.vy = 0
      flake.resting = true
    }
  }
}

/* --------------------------------------------------------------------- Spielstand */

export interface SnowglobeState {
  /** Flogen schon einmal alle Flocken gleichzeitig? */
  solved: boolean
  /** Bester Anteil in der Luft (0 … 1) – nur zum Anzeigen. */
  best: number
}

export function restoreState(value: unknown): SnowglobeState {
  const v = value as Partial<Record<keyof SnowglobeState, unknown>> | null
  if (!v || typeof v !== 'object') return { solved: false, best: 0 }
  const best = typeof v.best === 'number' && Number.isFinite(v.best) ? Math.min(1, Math.max(0, v.best)) : 0
  return { solved: v.solved === true, best: v.solved === true ? 1 : best }
}
