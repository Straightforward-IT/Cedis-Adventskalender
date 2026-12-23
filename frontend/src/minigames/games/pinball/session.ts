import { apply, isLit, newRound, PARTY_BALLS, shiftLanes, startParty } from './model.ts'
import type { Game, Outcome } from './model.ts'
import { PinballWorld } from './physics.ts'
import type { PhysicsEvent } from './physics.ts'
import { TARGET_X } from './table.ts'

/** So lange zieht man den Abschuss, bis die Feder ganz gespannt ist (Sekunden). */
export const PULL_TIME = 1.1

export interface Tick {
  events: PhysicsEvent[]
  outcomes: Outcome[]
}

/**
 * Ein laufendes Spiel: verbindet Physik und Regeln und kümmert sich um alles, was am echten Gerät
 * die Mechanik erledigt – Kugeln nachlegen, Kugelretter, Geschenke wieder aufstellen, Multiball.
 */
export class Session {
  readonly world: PinballWorld
  readonly game: Game
  /** Wie weit der Abschuss gerade gezogen ist (0 … 1), null = losgelassen. */
  pull: number | null = null
  private feedIn: number | null = 0.2
  /** Gerettete Kugeln, die von selbst wieder abgeschossen werden. */
  private rescued = 0
  private autoLaunch = 0
  /** Der letzte Abschuss kam vom Kugelretter: Der verlängert die Schonzeit nicht, sonst ginge nie eine Kugel verloren. */
  private launchedByRescue = false
  private restock: number | null = null
  private readonly random: () => number

  constructor(game: Game, seed = 21, random: () => number = Math.random) {
    this.game = game
    this.world = new PinballWorld(seed)
    this.random = random
    game.presents.forEach((down, i) => { this.world.targets[i] = !down })
  }

  /** Wartet eine Kugel darauf, dass man sie abschießt? */
  get canLaunch(): boolean {
    return !this.game.over && this.rescued === 0 && this.world.waiting !== null
  }

  get saving(): boolean {
    return this.world.time < this.game.saveUntil && this.world.balls.some((b) => !b.inLane)
  }

  flip(side: 0 | 1, down: boolean): void {
    if (down && !this.world.flippers[side].pressed) shiftLanes(this.game, side === 0 ? -1 : 1)
    this.world.press(side, down)
  }

  startPull(): void {
    if (this.canLaunch && this.pull === null) this.pull = 0
  }

  /** Loslassen: Die Feder schießt die Kugel hinauf. */
  releasePull(): boolean {
    const power = this.pull
    this.pull = null
    if (power === null || !this.canLaunch || !this.world.launch(power)) return false
    this.launchedByRescue = false
    return true
  }

  cancelPull(): void {
    this.pull = null
  }

  nextRound(): void {
    if (!this.game.over) return
    newRound(this.game)
    this.feedIn = 0.3
  }

  update(dt: number): Tick {
    const { world, game } = this
    if (this.pull !== null) this.pull = Math.min(1, this.pull + dt / PULL_TIME)
    this.feedBalls(dt)
    this.restockPresents(dt)

    const events = world.advance(dt)
    const outcomes: Outcome[] = []
    // Mehrere Kugeln können im selben Bild verloren gehen – jede sieht nur, was nach ihr noch da ist.
    let drains = events.filter((e) => e.type === 'drain').length
    for (const event of events) {
      if (event.type === 'drain') drains--
      if (event.type === 'launched' && this.launchedByRescue) continue
      const inPlay = world.balls.filter((b) => !b.inLane).length + drains + this.rescued
      for (const outcome of apply(game, event, world.time, inPlay)) {
        outcomes.push(outcome)
        if (outcome.type === 'saved') this.rescued++
        else if (outcome.type === 'ballLost') this.feedIn = 0.9
        else if (outcome.type === 'resetPresents') this.restock = 1
        else if (outcome.type === 'party') {
          for (let i = 0; i < PARTY_BALLS; i++) world.spawnInIgloo(1.6 + i * 1.3)
          startParty(game, world.time)
        }
      }
    }
    return { events, outcomes }
  }

  private feedBalls(dt: number): void {
    const { world, game } = this
    const laneFree = !world.balls.some((b) => b.inLane)
    if (this.feedIn !== null) {
      this.feedIn -= dt
      if (this.feedIn <= 0 && laneFree) {
        this.feedIn = null
        world.feed()
        const open = game.lanes.flatMap((lit, i) => (lit && !isLit(game, 'lanes') ? [] : [i]))
        game.skillLane = open[Math.floor(this.random() * open.length)] ?? 1
      }
      return
    }
    if (this.rescued === 0) return
    if (laneFree) {
      world.feed()
      this.autoLaunch = 0.7
      return
    }
    this.autoLaunch -= dt
    if (this.autoLaunch <= 0 && world.launch(0.45 + this.random() * 0.4)) {
      this.rescued--
      this.launchedByRescue = true
      this.autoLaunch = 1
    }
  }

  private restockPresents(dt: number): void {
    if (this.restock === null) return
    this.restock -= dt
    if (this.restock > 0) return
    // Nicht mitten in eine Kugel hinein aufstellen.
    if (this.world.balls.some((b) => Math.abs(b.x - TARGET_X) < 3 && b.y > 43 && b.y < 63)) return
    this.restock = null
    this.world.resetTargets()
  }
}
