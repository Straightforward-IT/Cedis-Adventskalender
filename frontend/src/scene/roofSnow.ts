import * as THREE from 'three'
import type { Point } from './batch.ts'

type Vec = readonly [number, number]
type Vec3 = readonly [number, number, number]

/** Ein Punkt im Querschnitt der Schneedecke. */
interface Station {
  point: Vec
  /** Nur auf der Oberseite: Flächennormale nach außen (entlang ihr wird für die runden Kanten eingezogen). */
  normal?: Vec
  /** Wohin der Punkt bei hauchdünner Decke rückt (knapp über der Dachhaut). */
  rest: Vec
}

/** Feinheit der Rundung über First und Knicke (Winkel je Stück). */
const ARC_STEP = Math.PI / 12
/** Stücke der halbrunden Nase an der Traufe. */
const NOSE_STEPS = 8
/** Viertelkreis an Vorder- und Rückkante: 0 = Oberseite, π/2 = Stirnfläche. */
const ROUNDING = [0, Math.PI / 4, Math.PI / 2]

const along = (origin: Vec, dir: Vec, distance: number): Vec => [
  origin[0] + dir[0] * distance,
  origin[1] + dir[1] * distance,
]
const heading = ([x, y]: Vec): number => Math.atan2(y, x)

/**
 * Umriss der Schneedecke über dem Profil, im Uhrzeigersinn: erst die Oberseite von der linken
 * Traufnase über First und Knicke bis zur rechten, dann die Unterseite auf der Dachhaut zurück.
 */
function crossSection(profile: readonly Point[], lift: number, depth: number): Station[] {
  // Die Nase hängt etwas über die Kante der Dachhaut herab.
  const droop = Math.min(depth * 0.35, lift * 0.6)
  const nose = (depth + droop) / 2
  const top = lift + depth
  const last = profile.length - 1
  const dirs: Vec[] = []
  for (let i = 0; i < last; i++) {
    const dx = profile[i + 1][0] - profile[i][0]
    const dy = profile[i + 1][1] - profile[i][1]
    const length = Math.hypot(dx, dy)
    dirs.push([dx / length, dy / length])
  }
  // Außen liegt links der Laufrichtung (wie bei `Builder.slab`).
  const normals = dirs.map(([x, y]): Vec => [-y, x])

  const upper: Station[] = []
  const lower: Station[] = []
  const fixed = (point: Vec): Station => ({ point, rest: point })
  const arc = (center: Vec, radius: number, from: number, sweep: number, steps: number, rest: (normal: Vec) => Vec) => {
    for (let k = 0; k <= steps; k++) {
      const angle = from + (sweep * k) / steps
      const normal: Vec = [Math.cos(angle), Math.sin(angle)]
      upper.push({ point: along(center, normal, radius), normal, rest: rest(normal) })
    }
  }

  // Linke Traufe: von unten um die Nase herum hinauf auf die Dachfläche.
  const leftCorner = along(profile[0], normals[0], lift)
  arc(along(profile[0], normals[0], top - nose), nose, heading(normals[0]) + Math.PI, -Math.PI, NOSE_STEPS, () => leftCorner)
  lower.push(fixed(along(leftCorner, dirs[0], nose)))

  for (let i = 1; i < last; i++) {
    const [before, after] = [normals[i - 1], normals[i]]
    const [a, b] = [dirs[i - 1], dirs[i]]
    const turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])
    const point = profile[i]
    if (turn < -1e-3) {
      // First oder Knick: Die Decke läuft rund darüber, statt dass zwei Platten aneinanderstoßen.
      arc(point, top, heading(before), turn, Math.ceil(-turn / ARC_STEP), (normal) => along(point, normal, lift))
      lower.push(fixed(along(point, before, lift)), fixed(along(point, after, lift)))
    } else {
      // Kehle (oder gerade weiter): auf Gehrung.
      const sum: Vec = [before[0] + after[0], before[1] + after[1]]
      const length = Math.hypot(sum[0], sum[1])
      const bisector: Vec = [sum[0] / length, sum[1] / length]
      const stretch = 1 / Math.cos(turn / 2)
      upper.push({
        point: along(point, bisector, top * stretch),
        normal: bisector,
        rest: along(point, bisector, lift * stretch),
      })
      lower.push(fixed(along(point, bisector, lift * stretch)))
    }
  }

  // Rechte Traufe: über die Nase hinunter.
  const end = profile[last]
  const rightCorner = along(end, normals[last - 1], lift)
  lower.push(fixed(along(rightCorner, dirs[last - 1], -nose)))
  arc(along(end, normals[last - 1], top - nose), nose, heading(normals[last - 1]), -Math.PI, NOSE_STEPS, () => rightCorner)

  return [...upper, ...lower.reverse()]
}

/**
 * Schneedecke über einem Dachprofil – aus einem Guss: Über First und Knicke läuft sie rund
 * weiter, an den Traufen rollt sie sich als dicke Nase über die Kante, vorn und hinten sind
 * die Kanten weich gerundet.
 *
 * Das Profil läuft wie bei `Builder.slab` so, dass außen links der Laufrichtung liegt. Der
 * Schnee liegt auf einer `lift` dicken Dachhaut und ist `depth` dick; er reicht in der Tiefe
 * von `zFront` bis `zBack`. Jeder Eckpunkt trägt im Attribut `collapse` den Punkt knapp über
 * der Dachhaut, auf den er bei hauchdünner Decke zurückweicht (siehe `SNOW_DEPTH`).
 */
export function roofSnowGeometry(
  profile: readonly Point[],
  lift: number,
  depth: number,
  zFront: number,
  zBack: number,
): THREE.BufferGeometry {
  const loop = crossSection(profile, lift, depth)
  const count = loop.length
  const sign = zFront > zBack ? 1 : -1
  const round = Math.min(depth * 0.4, Math.abs(zFront - zBack) / 4)
  // Ringe von vorn nach hinten: Stirnfläche, Rundung, Oberseite … Oberseite, Rundung, Stirnfläche.
  const ring = (z: number, angle: number, facing: number) => ({
    z: z - facing * round * (1 - Math.sin(angle)),
    inset: round * (1 - Math.cos(angle)),
    cos: Math.cos(angle),
    nz: facing * Math.sin(angle),
  })
  const rings = [
    ...[...ROUNDING].reverse().map((angle) => ring(zFront, angle, sign)),
    ...ROUNDING.map((angle) => ring(zBack, angle, -sign)),
  ]
  const placed = (station: Station, inset: number): Vec =>
    station.normal ? along(station.point, station.normal, -inset) : station.point

  const positions: number[] = []
  const normals: number[] = []
  const collapse: number[] = []
  const indices: number[] = []
  const vertex = (point: Vec, z: number, normal: Vec3, rest: Vec): number => {
    positions.push(point[0], point[1], z)
    normals.push(...normal)
    collapse.push(rest[0], rest[1], z)
    return positions.length / 3 - 1
  }
  const corner = (id: number) => [positions[id * 3], positions[id * 3 + 1], positions[id * 3 + 2]]
  /** Dreieck, so herum gewickelt, dass es nach `facing` zeigt (Rückseiten werden nicht gezeichnet). */
  const triangle = (a: number, b: number, c: number, facing: Vec3) => {
    const [pa, pb, pc] = [corner(a), corner(b), corner(c)]
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return
    if (n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2] < 0) indices.push(a, c, b)
    else indices.push(a, b, c)
  }
  const quad = (a: number, b: number, c: number, d: number, facing: Vec3) => {
    triangle(a, b, c, facing)
    triangle(a, c, d, facing)
  }

  // Oberseite mit weichen Normalen – ein Eckpunkt je Ring und Station.
  const grid = rings.map((r) =>
    loop.map((station) =>
      station.normal
        ? vertex(
            placed(station, r.inset),
            r.z,
            [station.normal[0] * r.cos, station.normal[1] * r.cos, r.nz],
            station.rest,
          )
        : -1,
    ),
  )

  // Der Umriss läuft im Uhrzeigersinn, außen liegt also links jeder Kante.
  let area = 0
  for (let j = 0; j < count; j++) {
    const [p, q] = [loop[j].point, loop[(j + 1) % count].point]
    area += p[0] * q[1] - q[0] * p[1]
  }
  const outside = area < 0 ? 1 : -1

  for (let r = 0; r < rings.length - 1; r++) {
    const [near, far] = [rings[r], rings[r + 1]]
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count
      const [a, b] = [loop[j], loop[k]]
      if (a.normal && b.normal) {
        const ids = [grid[r][j], grid[r][k], grid[r + 1][k], grid[r + 1][j]] as const
        const sum = (axis: number) => ids.reduce((total, id) => total + normals[id * 3 + axis], 0)
        quad(...ids, [sum(0), sum(1), sum(2)])
      } else {
        // Unterseite (liegt fast überall auf der Dachhaut): flach schattiert. An den runden
        // Stirnkanten ist das Viereck verdreht, daher die Normale aus seinen Diagonalen.
        const corners = [
          [...placed(a, near.inset), near.z],
          [...placed(b, near.inset), near.z],
          [...placed(b, far.inset), far.z],
          [...placed(a, far.inset), far.z],
        ]
        const u = [0, 1, 2].map((axis) => corners[2][axis] - corners[0][axis])
        const v = [0, 1, 2].map((axis) => corners[3][axis] - corners[1][axis])
        const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        // … und zwar die, die vom Schnee wegzeigt (außen liegt links der Kante a → b).
        const away = (b.point[0] - a.point[0]) * cross[1] - (b.point[1] - a.point[1]) * cross[0]
        const scale = (away * outside < 0 ? -1 : 1) / Math.hypot(cross[0], cross[1], cross[2])
        const normal: Vec3 = [cross[0] * scale, cross[1] * scale, cross[2] * scale]
        quad(
          vertex(placed(a, near.inset), near.z, normal, a.rest),
          vertex(placed(b, near.inset), near.z, normal, b.rest),
          vertex(placed(b, far.inset), far.z, normal, b.rest),
          vertex(placed(a, far.inset), far.z, normal, a.rest),
          normal,
        )
      }
    }
  }

  // Stirnflächen vorn und hinten
  for (const [r, nz] of [
    [0, sign],
    [rings.length - 1, -sign],
  ] as const) {
    const outline = loop.map((station) => placed(station, rings[r].inset))
    const normal: Vec3 = [0, 0, nz]
    const ids = loop.map((station, j) => vertex(outline[j], rings[r].z, normal, station.rest))
    const faces = THREE.ShapeUtils.triangulateShape(
      outline.map(([x, y]) => new THREE.Vector2(x, y)),
      [],
    )
    for (const [a, b, c] of faces) triangle(ids[a], ids[b], ids[c], normal)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('collapse', new THREE.Float32BufferAttribute(collapse, 3))
  geometry.setIndex(indices)
  return geometry
}
