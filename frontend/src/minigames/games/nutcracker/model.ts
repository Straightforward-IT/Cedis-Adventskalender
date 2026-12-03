/**
 * Nussknacker-Wache (das Tor, Tag 24): Hungrige Eichhörnchen flitzen über den verschneiten Weg.
 * Nussknacker am Wegesrand schießen ihnen Haselnüsse zu, bis sie satt sind.
 *
 * Drei Sorten Eichhörnchen:
 *   - Flitzer   – eine Nuss macht satt.
 *   - Holzhörnchen – fünf Nüsse, lässt dann ein Holzscheit fallen: Daraus wird ein neuer Nussknacker.
 *   - Mega-Hörnchen – fünfzig Nüsse, lässt dann den legendären Zuckerstangen-Schlüssel fallen.
 *
 * Verlieren gibt es nicht: Wer hungrig am Ende des Wegs ankommt, rennt einfach noch eine Runde.
 * Satt bleibt satt – jede Welle endet, sobald alle ihre Eichhörnchen satt sind.
 *
 * Welt in Spieleinheiten: x von 0 bis `WIDTH`, y von 0 bis `HEIGHT` (nach unten). Zeit in Sekunden.
 */

export const WIDTH = 16
export const HEIGHT = 9

/** Der Weg: läuft links aus dem Wald herein und rechts wieder hinaus. */
export const PATH: readonly (readonly [number, number])[] = [
  [-1, 2.2],
  [4, 2.2],
  [4, 6.8],
  [8.5, 6.8],
  [8.5, 2.4],
  [12.5, 2.4],
  [12.5, 6.6],
  [17, 6.6],
]
/** Halbe Wegbreite plus etwas Abstand – näher darf kein Nussknacker stehen. */
export const PATH_CLEARANCE = 0.95

export type SquirrelKind = 'small' | 'wood' | 'mega'

export const SQUIRREL: Record<SquirrelKind, { need: number; speed: number; radius: number }> = {
  small: { need: 1, speed: 3.1, radius: 0.34 },
  wood: { need: 5, speed: 2.1, radius: 0.46 },
  mega: { need: 50, speed: 1.5, radius: 0.85 },
}

export const CRACKER = {
  /** So weit reicht ein Wurf. */
  range: 2.6,
  /** Sekunden zwischen zwei Nüssen. */
  reload: 1.5,
  /** Kein Nussknacker steht näher als das am nächsten. */
  spacing: 0.9,
  radius: 0.42,
}
export const NUT_SPEED = 13
/** Mit so viel Holz geht's los – genug für zwei Nussknacker. */
export const START_WOOD = 2
/** Wie lange ein sattes Eichhörnchen noch zufrieden auf dem Weg sitzt, bevor es heimhoppelt. */
export const FULL_LINGER = 1.3

/** Die Wellen: so viele Flitzer, Holzhörnchen und (am Ende) das Mega-Hörnchen. */
export const WAVES: readonly { small: number; wood: number; mega?: boolean }[] = [
  { small: 8, wood: 0 },
  { small: 12, wood: 1 },
  { small: 16, wood: 2 },
  { small: 22, wood: 2 },
  { small: 28, wood: 3 },
  { small: 44, wood: 3 },
  { small: 56, wood: 3 },
  { small: 40, wood: 2, mega: true },
]
export const LAST_WAVE = WAVES.length

export interface Squirrel {
  id: number
  kind: SquirrelKind
  /** Strecke entlang des Wegs. */
  s: number
  eaten: number
  /** Nüsse, die schon unterwegs zu ihm sind – damit niemand mehr bekommt als er braucht. */
  incoming: number
  /** Wie oft es schon hungrig ans Wegende kam. */
  laps: number
  /** Sekunden seit es satt ist (null = noch hungrig). */
  fullFor: number | null
}

export interface Cracker {
  id: number
  x: number
  y: number
  cooldown: number
  /** Blickrichtung (Radiant) – zeigt auf das letzte Ziel. */
  aim: number
  /** Sekunden seit dem letzten Wurf – für das Kiefer-Klappern. */
  sinceShot: number
}

export interface Nut {
  id: number
  x: number
  y: number
  target: number
  /** Sekunden ohne Ziel – dann kullert sie weg. */
  lost: number
}

export type Stage = 'build' | 'wave' | 'done'

export interface World {
  stage: Stage
  /** Abgeschlossene Wellen. */
  wave: number
  wood: number
  crackers: Cracker[]
  squirrels: Squirrel[]
  nuts: Nut[]
  /** Noch nicht losgelaufene Eichhörnchen der aktuellen Welle, in Reihenfolge. */
  queue: SquirrelKind[]
  spawnIn: number
  time: number
  nextId: number
  /** Liegt der Zuckerstangen-Schlüssel schon da? */
  key: boolean
}

export interface StepEvents {
  fed: { x: number; y: number; kind: SquirrelKind }[]
  wood: { x: number; y: number }[]
  key: { x: number; y: number } | null
  waveDone: boolean
}

export interface Saved {
  wave: number
  wood: number
  crackers: { x: number; y: number }[]
}

// ---------- Weg ----------

const SEGMENTS = PATH.slice(1).map((b, i) => {
  const a = PATH[i]
  return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) }
})
export const PATH_LENGTH = SEGMENTS.reduce((sum, seg) => sum + seg.length, 0)

/** Punkt und Laufrichtung auf dem Weg nach Strecke `s`. */
export function pointAt(s: number): { x: number; y: number; dir: number } {
  let rest = Math.max(0, s)
  for (const seg of SEGMENTS) {
    if (rest <= seg.length) {
      const t = rest / seg.length
      return {
        x: seg.a[0] + (seg.b[0] - seg.a[0]) * t,
        y: seg.a[1] + (seg.b[1] - seg.a[1]) * t,
        dir: Math.atan2(seg.b[1] - seg.a[1], seg.b[0] - seg.a[0]),
      }
    }
    rest -= seg.length
  }
  const last = SEGMENTS[SEGMENTS.length - 1]
  return { x: last.b[0], y: last.b[1], dir: Math.atan2(last.b[1] - last.a[1], last.b[0] - last.a[0]) }
}

function distanceToSegment(x: number, y: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t))
}

export function distanceToPath(x: number, y: number): number {
  return Math.min(...SEGMENTS.map((seg) => distanceToSegment(x, y, seg.a, seg.b)))
}

/** Feld für Holz und Wellen-Knopf oben links – da steht kein Nussknacker. */
const HUD_CORNER = { x: 3.4, y: 1.1 }

export type PlaceProblem = 'wood' | 'path' | 'far' | 'edge' | 'crowded' | null

/** Warum hier (noch) kein Nussknacker stehen kann – oder null, wenn es passt. */
export function placeProblem(world: World, x: number, y: number): PlaceProblem {
  if (world.stage === 'done') return 'edge'
  const m = CRACKER.radius + 0.1
  if (x < m || x > WIDTH - m || y < m + 0.2 || y > HEIGHT - m) return 'edge'
  if (x < HUD_CORNER.x && y < HUD_CORNER.y) return 'edge'
  const toPath = distanceToPath(x, y)
  if (toPath < PATH_CLEARANCE) return 'path'
  // Zu weit weg, um je ein Eichhörnchen zu erreichen – sonst könnte das Spiel hängen bleiben.
  if (toPath > CRACKER.range - 0.1) return 'far'
  if (world.crackers.some((c) => Math.hypot(c.x - x, c.y - y) < CRACKER.spacing)) return 'crowded'
  if (world.wood < 1) return 'wood'
  return null
}

// ---------- Welt ----------

export function createWorld(saved?: Saved): World {
  const world: World = {
    stage: 'build',
    wave: 0,
    wood: START_WOOD,
    crackers: [],
    squirrels: [],
    nuts: [],
    queue: [],
    spawnIn: 0,
    time: 0,
    nextId: 1,
    key: false,
  }
  if (!saved) return world
  world.wave = Math.min(saved.wave, LAST_WAVE)
  world.wood = saved.wood
  for (const spot of saved.crackers) world.crackers.push(newCracker(world, spot.x, spot.y))
  if (world.wave >= LAST_WAVE) {
    world.stage = 'done'
    world.key = true
  }
  return world
}

/** Gespeicherten Stand prüfen – Unsinn ergibt einen frischen Start. */
export function restore(saved: unknown): Saved | undefined {
  if (!saved || typeof saved !== 'object') return undefined
  const s = saved as Partial<Saved>
  if (typeof s.wave !== 'number' || typeof s.wood !== 'number' || !Array.isArray(s.crackers)) return undefined
  const crackers = s.crackers.filter(
    (c): c is { x: number; y: number } => !!c && typeof c.x === 'number' && typeof c.y === 'number' && Number.isFinite(c.x) && Number.isFinite(c.y),
  )
  return {
    wave: Math.max(0, Math.min(LAST_WAVE, Math.floor(s.wave))),
    wood: Math.max(0, Math.floor(s.wood)),
    crackers,
  }
}

export function snapshot(world: World): Saved {
  return { wave: world.wave, wood: world.wood, crackers: world.crackers.map((c) => ({ x: c.x, y: c.y })) }
}

function newCracker(world: World, x: number, y: number): Cracker {
  return { id: world.nextId++, x, y, cooldown: 0, aim: Math.PI / 2, sinceShot: 9 }
}

/** Einen Nussknacker aufstellen – kostet ein Holzscheit. */
export function place(world: World, x: number, y: number): boolean {
  if (placeProblem(world, x, y) !== null) return false
  world.wood -= 1
  world.crackers.push(newCracker(world, x, y))
  return true
}

/** Die Eichhörnchen einer Welle, gut gemischt: Holzhörnchen verteilt, das Mega-Hörnchen in der Mitte. */
export function waveQueue(index: number): SquirrelKind[] {
  const wave = WAVES[index]
  const queue: SquirrelKind[] = Array.from({ length: wave.small }, () => 'small')
  for (let i = 0; i < wave.wood; i++) {
    const at = Math.round(((i + 1) * queue.length) / (wave.wood + 1))
    queue.splice(at, 0, 'wood')
  }
  if (wave.mega) queue.splice(Math.floor(queue.length / 2), 0, 'mega')
  return queue
}

export function startWave(world: World): boolean {
  if (world.stage !== 'build' || world.wave >= LAST_WAVE) return false
  world.stage = 'wave'
  world.queue = waveQueue(world.wave)
  world.spawnIn = 0
  return true
}

function spawnGap(kind: SquirrelKind, waveIndex: number): number {
  if (kind === 'mega') return 2.4
  if (kind === 'wood') return 1.1
  // Spätere Wellen kommen dichter.
  return Math.max(0.24, 0.6 - waveIndex * 0.05)
}


function hungry(sq: Squirrel): boolean {
  return sq.fullFor === null
}

/** Bekommt dieses Eichhörnchen noch eine Nuss, die es braucht? */
function wantsNut(sq: Squirrel): boolean {
  return hungry(sq) && sq.eaten + sq.incoming < SQUIRREL[sq.kind].need
}

function pickTarget(world: World, x: number, y: number, range: number): Squirrel | undefined {
  let best: Squirrel | undefined
  let bestProgress = -Infinity
  for (const sq of world.squirrels) {
    if (!wantsNut(sq) || sq.s < 0) continue
    const p = squirrelPosition(sq)
    if (Math.hypot(p.x - x, p.y - y) > range + SQUIRREL[sq.kind].radius) continue
    // Wer schon am weitesten ist (auch über Runden), wird zuerst gefüttert.
    const progress = sq.laps * PATH_LENGTH + sq.s
    if (progress > bestProgress) {
      best = sq
      bestProgress = progress
    }
  }
  return best
}

/** Die Welt um `dt` Sekunden weiterdrehen. */
export function step(world: World, dt: number): StepEvents {
  const events: StepEvents = { fed: [], wood: [], key: null, waveDone: false }
  world.time += dt
  for (const c of world.crackers) c.sinceShot += dt
  if (world.stage !== 'wave') {
    // Satte Eichhörnchen hoppeln auch nach der Welle noch heim.
    lingerAndClear(world, dt)
    return events
  }

  // Nachschub
  world.spawnIn -= dt
  if (world.queue.length && world.spawnIn <= 0) {
    const kind = world.queue.shift()!
    world.squirrels.push({ id: world.nextId++, kind, s: 0, eaten: 0, incoming: 0, laps: 0, fullFor: null })
    world.spawnIn = spawnGap(world.queue[0] ?? kind, world.wave)
  }

  // Laufen – wer hungrig ans Ende kommt, rennt noch eine Runde.
  for (const sq of world.squirrels) {
    if (!hungry(sq)) continue
    sq.s += SQUIRREL[sq.kind].speed * dt
    if (sq.s >= PATH_LENGTH) {
      sq.s -= PATH_LENGTH
      sq.laps += 1
    }
  }

  // Werfen
  for (const c of world.crackers) {
    c.cooldown = Math.max(0, c.cooldown - dt)
    if (c.cooldown > 0) continue
    const target = pickTarget(world, c.x, c.y, CRACKER.range)
    if (!target) continue
    const p = squirrelPosition(target)
    c.aim = Math.atan2(p.y - c.y, p.x - c.x)
    c.cooldown = CRACKER.reload
    c.sinceShot = 0
    target.incoming += 1
    world.nuts.push({ id: world.nextId++, x: c.x + Math.cos(c.aim) * 0.3, y: c.y - 0.35, target: target.id, lost: 0 })
  }

  // Nüsse fliegen ihrem Eichhörnchen hinterher.
  const byId = new Map(world.squirrels.map((sq) => [sq.id, sq]))
  world.nuts = world.nuts.filter((nut) => {
    const sq = byId.get(nut.target)
    if (!sq || !hungry(sq)) {
      // Ziel ist schon satt: Die Nuss sucht sich ein anderes hungriges Maul in der Nähe.
      const next = pickTarget(world, nut.x, nut.y, 2.2)
      if (next) {
        next.incoming += 1
        nut.target = next.id
        return true
      }
      nut.lost += dt
      return nut.lost < 0.4
    }
    const p = squirrelPosition(sq)
    const dx = p.x - nut.x
    const dy = p.y - nut.y
    const dist = Math.hypot(dx, dy)
    const move = NUT_SPEED * dt
    if (dist <= move + SQUIRREL[sq.kind].radius * 0.6) {
      sq.incoming = Math.max(0, sq.incoming - 1)
      sq.eaten += 1
      if (sq.eaten >= SQUIRREL[sq.kind].need) {
        sq.fullFor = 0
        sq.incoming = 0
        events.fed.push({ x: p.x, y: p.y, kind: sq.kind })
        if (sq.kind === 'wood') {
          world.wood += 1
          events.wood.push({ x: p.x, y: p.y })
        }
        if (sq.kind === 'mega') {
          world.key = true
          events.key = { x: p.x, y: p.y }
        }
      }
      return false
    }
    nut.x += (dx / dist) * move
    nut.y += (dy / dist) * move
    return true
  })

  lingerAndClear(world, dt)

  if (!world.queue.length && world.squirrels.every((sq) => !hungry(sq))) {
    world.wave += 1
    world.nuts = []
    world.stage = world.wave >= LAST_WAVE ? 'done' : 'build'
    events.waveDone = true
  }
  return events
}

function lingerAndClear(world: World, dt: number): void {
  for (const sq of world.squirrels) if (sq.fullFor !== null) sq.fullFor += dt
  world.squirrels = world.squirrels.filter((sq) => sq.fullFor === null || sq.fullFor < FULL_LINGER)
}

export function squirrelPosition(sq: Squirrel): { x: number; y: number; dir: number } {
  return pointAt(sq.s)
}
