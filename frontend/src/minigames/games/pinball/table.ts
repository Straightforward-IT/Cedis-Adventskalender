/**
 * Der Spieltisch des Frostflippers: Maße, Wände und Ziele an einem Ort. Physik (`physics.ts`) und
 * Grafik (`PinballScene.ts`) lesen beide von hier – was man sieht, ist genau das, woran die Kugel abprallt.
 *
 * Koordinaten in Zentimetern, wie bei einem echten Flipper: x nach rechts (0 = Mitte zwischen den
 * Flipperfingern), y die Spielfläche hinauf, z senkrecht aus ihr heraus. Die Kugel misst 27 mm.
 */

export type Vec2 = readonly [x: number, y: number]
export type Vec3 = readonly [x: number, y: number, z: number]

export const BALL_R = 1.35
/** Neigung der Spielfläche – 6,5° sind auch bei echten Geräten üblich. */
export const TILT = (6.5 * Math.PI) / 180

export const LEFT = -23
export const RIGHT = 23
/** Abschussbahn rechts neben dem Spielfeld. */
export const LANE = { left: 23.6, right: 27, x: 25.3, floor: 8, top: 70.3 } as const
/** Der große Bogen oben. */
export const ARCH = { x: 2, y: 75, r: 25 } as const
/** Unterhalb dieser Linie ist die Kugel weg. */
export const DRAIN_Y = 1.5

/** Wie sich eine Oberfläche anfühlt: Rückprall bei sanftem Stoß und Reibung. */
export interface Surface {
  bounce: number
  grip: number
}

export const SURFACES = {
  wood: { bounce: 0.42, grip: 0.14 },
  metal: { bounce: 0.34, grip: 0.08 },
  rubber: { bounce: 0.76, grip: 0.45 },
  target: { bounce: 0.38, grip: 0.2 },
  ice: { bounce: 0.18, grip: 0.1 },
} as const satisfies Record<string, Surface>

/** Wozu eine Wand gehört – die Grafik baut sie danach verschieden. */
export type WallKind = 'side' | 'guide' | 'apron' | 'divider' | 'post' | 'igloo' | 'ramp' | 'sling' | 'floor' | 'bank' | 'drift'

/** Eine Wand mit runden Enden (Kapsel) – zwei gleiche Punkte ergeben einen Pfosten. */
export interface Wall {
  a: Vec2
  b: Vec2
  r: number
  surface: Surface
  kind: WallKind
  /** Schlagkantige Seite einer Schleuder: 0 = links, 1 = rechts. */
  sling?: 0 | 1
}

const wall = (kind: WallKind, a: Vec2, b: Vec2, r: number, surface: Surface, sling?: 0 | 1): Wall => ({ kind, a, b, r, surface, sling })

const chain = (kind: WallKind, points: readonly Vec2[], r: number, surface: Surface): Wall[] =>
  points.slice(1).map((b, i) => wall(kind, points[i], b, r, surface))

const mirror = ([x, y]: Vec2): Vec2 => [-x, y]

// --------------------------------------------------------------- Flipperfinger

export const FLIPPER = {
  /** Drehpunkt (links; rechts gespiegelt). */
  x: -9.4,
  y: 13,
  /** Abstand vom Drehpunkt zur Mitte der runden Spitze. */
  length: 7.3,
  baseR: 1.15,
  tipR: 0.62,
  rest: (-29 * Math.PI) / 180,
  up: (25 * Math.PI) / 180,
} as const

// ----------------------------------------------------------------- Rodelbahn

/** Verlauf der Rodelbahn (Boden der Rinne): hinauf, oben links herum und als Drahtbahn zurück zur Einlaufbahn. */
const RAMP_POINTS: readonly Vec3[] = [
  [-10.4, 46, 0],
  [-11.3, 51, 1.1],
  [-12.3, 56.5, 3.9],
  [-13.3, 62, 6.8],
  [-14.3, 67, 8.7],
  [-16.2, 70.8, 9.3],
  [-18.9, 71.6, 9.3],
  [-20.9, 69.2, 9.1],
  [-21.3, 64, 8.6],
  [-21.1, 56, 7.7],
  [-20.4, 48, 6.6],
  [-18.9, 41, 5.4],
  [-17.4, 35.5, 4.2],
]
/** Halbe lichte Breite der Rinne. */
export const RAMP_HALF = 2.75

export interface RailSample {
  p: Vec3
  /** Laufrichtung (Einheitsvektor). */
  t: Vec3
  /** Quer nach links, in der Ebene. */
  n: Vec2
  /** Krümmung in der Ebene (positiv: Linkskurve). */
  k: number
}

export interface Rail {
  length: number
  step: number
  samples: readonly RailSample[]
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
}

/** Glatte Kurve durch die Punkte, in gleich langen Schritten abgetastet. */
function buildRail(points: readonly Vec3[], step = 0.25): Rail {
  const dense: Vec3[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const p = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
    for (let k = 0; k < 60; k++) {
      dense.push([0, 1, 2].map((c) => catmullRom(p[0][c], p[1][c], p[2][c], p[3][c], k / 60)) as unknown as Vec3)
    }
  }
  dense.push(points[points.length - 1])
  const even: Vec3[] = [dense[0]]
  let carry = 0
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1]
    const b = dense[i]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    let at = step - carry
    while (at <= d) {
      const f = at / d
      even.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f])
      at += step
    }
    carry = d - (at - step)
  }
  const samples = even.map((p, i): RailSample => {
    const a = even[Math.max(0, i - 1)]
    const b = even[Math.min(even.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const t: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]
    const flat = Math.hypot(t[0], t[1])
    const before = Math.atan2(p[1] - a[1], p[0] - a[0])
    const after = Math.atan2(b[1] - p[1], b[0] - p[0])
    const turn = i === 0 || i === even.length - 1 ? 0 : Math.atan2(Math.sin(after - before), Math.cos(after - before))
    return { p, t, n: [-t[1] / flat, t[0] / flat], k: turn / step }
  })
  return { length: (even.length - 1) * step, step, samples }
}

export const RAMP: Rail = buildRail(RAMP_POINTS)

/** Zustand der Bahn an Stelle `s` (cm ab Einfahrt). */
export function railAt(rail: Rail, s: number): RailSample {
  const f = Math.min(rail.samples.length - 1.001, Math.max(0, s / rail.step))
  const i = Math.floor(f)
  const u = f - i
  const a = rail.samples[i]
  const b = rail.samples[i + 1]
  const mix = (x: number, y: number) => x + (y - x) * u
  return {
    p: [mix(a.p[0], b.p[0]), mix(a.p[1], b.p[1]), mix(a.p[2], b.p[2])],
    t: [mix(a.t[0], b.t[0]), mix(a.t[1], b.t[1]), mix(a.t[2], b.t[2])],
    n: [mix(a.n[0], b.n[0]), mix(a.n[1], b.n[1])],
    k: mix(a.k, b.k),
  }
}

/** Oben angekommen – ab hier zählt die Fahrt. */
export const RAMP_TOP = RAMP.samples.reduce((best, sample, i) => (sample.p[2] > RAMP.samples[best].p[2] ? i : best), 0) * RAMP.step
/** Bis hierhin ist die Bahn eine breite Rinne aus Eis, danach zwei Drähte. */
export const CHUTE_END = RAMP_TOP - 5

/** Wo die Rinne so hoch liegt, dass die Kugel auf der Spielfläche darunter durchpasst. */
const RAMP_CLEAR = RAMP.samples.findIndex((sample) => sample.p[2] > 3.1) * RAMP.step

/** Spitze am oberen Ende der Rampenwände: Von dort rollt die Kugel vorbei statt liegen zu bleiben. */
const RAMP_TIP: Vec2 = (() => {
  const { p, t } = railAt(RAMP, RAMP_CLEAR)
  return [p[0] + t[0] * 4, p[1] + t[1] * 4]
})()

function rampWalls(): Wall[] {
  const offset = (s: number, side: number): Vec2 => {
    const { p, n } = railAt(RAMP, s)
    return [p[0] + n[0] * side * (RAMP_HALF + 0.3), p[1] + n[1] * side * (RAMP_HALF + 0.3)]
  }
  const end = RAMP_CLEAR
  return [
    ...chain('ramp', [offset(0, 1), offset(end / 2, 1), offset(end, 1), RAMP_TIP], 0.3, SURFACES.metal),
    ...chain('ramp', [offset(0, -1), offset(end / 2, -1), offset(end, -1), RAMP_TIP], 0.3, SURFACES.metal),
  ]
}

// --------------------------------------------------------------------- Ziele

export const BUMPER_R = 3.1
/** Drei Schneemänner – wer sie anrempelt, wird zurückgeschubst. */
export const BUMPERS: readonly Vec2[] = [[-3.6, 73.5], [8.8, 74.5], [2.9, 65.5]]

/** Das Iglu: Kugel rollt hinein, wärmt sich kurz auf und kommt wieder heraus. */
export const IGLOO = { x: 4.4, y: 51, r: 3.9, opening: (54 * Math.PI) / 180 } as const

/** Vier Geschenke zum Umwerfen. */
export const TARGET_X = 16.6
export const TARGET_HALF = 1.75
export const TARGETS: readonly number[] = [47, 51, 55, 59]

/** Obere Gassen HO · HO · HO. */
export const LANES: readonly number[] = [-3.4, 2, 7.4]
export const LANE_Y = 86
const DIVIDERS = [-6.1, -0.7, 4.7, 10.1]

/** Schneeflocken-Drehkreuz in der linken Umlaufbahn. */
export const SPINNER = { y: 64, from: LEFT, to: -18.3 } as const

/** Trennwand zwischen Einlauf- und Auslaufbahn (links; rechts gespiegelt). */
export const GUIDE_X = -19.6
export const SLING: readonly Vec2[] = [[-15.4, 30.5], [-15.4, 22.4], [-11, 19.7]]

function iglooWalls(): Wall[] {
  const points: Vec2[] = []
  const from = -Math.PI / 2 + IGLOO.opening
  const span = Math.PI * 2 - IGLOO.opening * 2
  for (let i = 0; i <= 14; i++) {
    const a = from + (span * i) / 14
    points.push([IGLOO.x + Math.cos(a) * IGLOO.r, IGLOO.y + Math.sin(a) * IGLOO.r])
  }
  return chain('igloo', points, 0.4, SURFACES.ice)
}

function lowerThird(side: 1 | -1): Wall[] {
  const flip = (p: Vec2): Vec2 => (side === 1 ? p : mirror(p))
  const id = side === 1 ? 0 : 1
  const [top, back, tip] = SLING.map(flip)
  return [
    // Führung zwischen Ein- und Auslaufbahn bis an den Flipperfinger
    ...chain('guide', ([[GUIDE_X, 32], [GUIDE_X, 20], [-10.4, 14.55]] as Vec2[]).map(flip), 0.35, SURFACES.metal),
    wall('sling', top, back, 0.5, SURFACES.rubber),
    wall('sling', back, tip, 0.5, SURFACES.rubber),
    wall('sling', top, tip, 0.5, SURFACES.rubber, id),
    // Unter der Auslaufbahn geht es zum Abfluss.
    wall('apron', flip([-23, 14]), flip([-6.5, 3.4]), 0.35, SURFACES.wood),
    wall('apron', flip([-6.5, 3.4]), flip([-6.5, 0]), 0.35, SURFACES.wood),
  ]
}

/**
 * Schneewehen am Rand: Sie lenken Kugeln aus den Umlaufbahnen zur Mitte und decken die
 * Auslaufbahnen von oben ab – hinein kommt man nur von der Seite.
 */
export const DRIFTS: readonly (readonly Vec2[])[] = [
  [[-23.3, 51], [-20.5, 45.5], [-21.3, 36], [-23.3, 34]],
  [[23.3, 47], [20.5, 41.5], [21.3, 36], [23.3, 34]],
]

export const WALLS: readonly Wall[] = [
  // Außenwände
  wall('side', [LEFT - 0.5, 3], [LEFT - 0.5, ARCH.y], 0.5, SURFACES.wood),
  wall('side', [LANE.right + 0.5, 3], [LANE.right + 0.5, ARCH.y], 0.5, SURFACES.wood),
  wall('guide', [23.3, 3], [23.3, LANE.top], 0.3, SURFACES.metal),
  wall('floor', [LANE.left, LANE.floor - 0.4], [LANE.right, LANE.floor - 0.4], 0.4, { bounce: 0.25, grip: 0.3 }),
  ...DRIFTS.flatMap((drift) => chain('drift', drift, 0.3, SURFACES.wood)),
  // Innenwände der Umlaufbahnen
  ...chain('guide', [[-16.6, 55.5], [-18, 62], [-18, 69.5]], 0.3, SURFACES.metal),
  // Von oben rollt die Kugel über diese Schräge an der Rodelbahn vorbei zur Mitte – dahinter gäbe es eine Falle.
  wall('guide', [-18, 69.5], RAMP_TIP, 0.3, SURFACES.metal),
  ...chain('bank', [[18.2, 44.5], [18.2, 64.8], [16.5, 61.4]], 0.3, SURFACES.metal),
  ...rampWalls(),
  ...iglooWalls(),
  ...DIVIDERS.map((x) => wall('divider', [x, 83.8], [x, 88.2], 0.55, SURFACES.rubber)),
  ...lowerThird(1),
  ...lowerThird(-1),
]

/** Einwegklappe am Ende der Abschussbahn: hinauf frei, von oben rollt die Kugel aufs Spielfeld. */
export const GATE: { a: Vec2; b: Vec2; r: number } = { a: [23.3, LANE.top], b: [26.9, 76.6], r: 0.2 }
