import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col, GOLD } from './palette.ts'
import { buildSquirrel } from './squirrel.ts'

/*
 * Am 24. drängelt sich vor dem Tor eine lange Schlange hungriger Eichhörnchen: Sie wollen alle
 * hinein – ein Vorgeschmack auf die Nussknacker-Wache, das letzte Rätsel. Ein paar tragen die
 * grüne Holzfäller-Mütze, und mittendrin ragt das Mega-Hörnchen mit seiner Krone heraus.
 * Sind alle satt (das Tor ist offen), verschwindet die Schlange.
 */

const COUNT = 16
const SPACING = 0.78
const SCALE = 0.62
const MEGA_INDEX = 5
const MEGA_SCALE = 1.7

/** Grüne Mütze mit rotem Band – wie im Spiel. */
function buildHat(): THREE.BufferGeometry {
  const b = new Builder()
  b.cylinder(0, 1.06, 0.01, 0.2, 0.17, 0.08, 14, col('#c8333a'))
  b.cone(0, 1.09, 0.01, 0.18, 0.24, 14, col('#2f7a4c'))
  b.sphere(0, 1.34, 0.01, 0.05, 0.05, 0.05, col('#f3f6ff'))
  return b.batch.build('lit')
}

/** Goldene Krone für das Mega-Hörnchen. */
function buildCrown(): THREE.BufferGeometry {
  const b = new Builder()
  const gold = col(GOLD)
  b.cylinder(0, 1.1, 0.01, 0.15, 0.15, 0.08, 16, gold)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    b.cone(Math.cos(a) * 0.13, 1.13, 0.01 + Math.sin(a) * 0.13, 0.04, 0.13, 6, gold)
  }
  b.sphere(0, 1.15, 0.16, 0.03, 0.03, 0.02, col('#c4102a'))
  return b.batch.build('lit')
}

interface Waiting {
  group: THREE.Group
  base: number
  phase: number
  /** Wie ungeduldig es hüpft. */
  hop: number
  /** Wo es in der Schlange steht – von hier aus stürmt es los. */
  start: THREE.Vector3
  /** Zum Hineinstürmen: Verzögerung, Tempo, Ziel hinter dem Tor. */
  delay: number
  speed: number
  lane: number
  endZ: number
  endX: number
  scale: number
}

export class SquirrelQueue {
  readonly group = new THREE.Group()
  private readonly waiting: Waiting[] = []
  private readonly geometries: THREE.BufferGeometry[]
  private readonly gateX: number
  private readonly roadZ: number
  /** Seit wann sie durchs offene Tor stürmen (Szenenzeit) – null, solange sie warten. */
  private rushStart: number | null = null

  /**
   * `gateX`: wo das Tor quer über der Straße steht; die Schlange reicht von dort nach −x zurück.
   * `roadZ`: Straßenmitte.
   */
  constructor(material: THREE.Material, gateX: number, roadZ: number) {
    const body = buildSquirrel()
    const hat = buildHat()
    const crown = buildCrown()
    this.geometries = [body, hat, crown]
    this.gateX = gateX
    this.roadZ = roadZ

    for (let i = 0; i < COUNT; i++) {
      const mega = i === MEGA_INDEX
      const scale = SCALE * (mega ? MEGA_SCALE : 1)
      const one = new THREE.Group()
      one.add(new THREE.Mesh(body, material))
      if (mega) one.add(new THREE.Mesh(crown, material))
      else if (i % 4 === 2) one.add(new THREE.Mesh(hat, material))
      one.scale.setScalar(scale)
      // Ein bisschen Schlangenlinie, wie Wartende eben stehen – das Mega-Hörnchen braucht Platz.
      const x = gateX - 1.6 - i * SPACING - (i > MEGA_INDEX ? 0.5 : i === MEGA_INDEX ? 0.25 : 0)
      // Vorne direkt vor dem Tor, nach hinten am linken Straßenrand – so bleibt der Blick aufs Tor frei.
      const z = roadZ - 1.35 * Math.min(1, i / 3) + Math.sin(i * 1.3) * 0.2
      one.position.set(x, 0, z)
      // Blick zum Tor (+x)
      one.rotation.y = Math.PI / 2
      this.group.add(one)
      const r = (n: number) => (Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1
      this.waiting.push({
        group: one,
        base: Math.PI / 2,
        phase: i * 1.7,
        hop: mega ? 0 : 0.6 + ((i * 37) % 10) / 10,
        start: one.position.clone(),
        // Die Vorderen zuerst, das Mega-Hörnchen gemächlich hinterher.
        delay: i * 0.14 + (mega ? 0.4 : 0),
        speed: mega ? 3.2 : 4.6 + Math.abs(r(1)) * 1.2,
        lane: (Math.abs(r(2)) - 0.5) * 2.2,
        endZ: roadZ + (Math.abs(r(3)) - 0.5) * 7,
        endX: gateX + 5 + Math.abs(r(4)) * 7,
        scale,
      })
    }
    this.group.visible = false
  }

  /** Stürmt durchs (gerade aufschwingende) Tor – kurz danach sind alle hinter dem Tor verschwunden. */
  rush(start: number): void {
    if (this.rushStart === null) this.rushStart = start
  }

  /** Laufen sie gerade (oder sind sie schon durch)? Dann nicht einfach ausblenden. */
  get rushing(): boolean {
    return this.rushStart !== null
  }

  update(time: number): void {
    if (this.rushStart !== null) {
      this.updateRush(time - this.rushStart)
      return
    }
    for (const w of this.waiting) {
      // Umschauen – manche drehen sich kurz nach hinten, ob es endlich weitergeht.
      const look = Math.sin(time * 0.6 + w.phase)
      w.group.rotation.y = w.base + look * 0.6 + (look > 0.8 ? (look - 0.8) * 9 : 0)
      // Ungeduldiges Hüpfen auf der Stelle
      const jump = Math.max(0, Math.sin(time * (2.2 + w.hop) + w.phase)) ** 8
      w.group.position.y = jump * 0.22 * w.hop
      if (w.hop === 0) w.group.rotation.z = Math.sin(time * 1.4) * 0.05
    }
  }

  private updateRush(elapsed: number): void {
    let running = 0
    for (const w of this.waiting) {
      const e = elapsed - w.delay
      if (e < 0) {
        // Gleich geht's los: ganz aufgeregt auf der Stelle hüpfen.
        w.group.position.y = Math.abs(Math.sin((elapsed + w.phase) * 9)) * 0.18
        running++
        continue
      }
      const x = w.start.x + e * w.speed
      // Erst in die Torlücke einfädeln, hinter dem Tor auseinanderlaufen.
      const toGate = THREE.MathUtils.clamp((x - w.start.x) / Math.max(0.5, this.gateX - 0.5 - w.start.x), 0, 1)
      const beyond = THREE.MathUtils.clamp((x - this.gateX) / Math.max(1, w.endX - this.gateX), 0, 1)
      const gapZ = this.roadZ + w.lane
      const z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(w.start.z, gapZ, toGate), w.endZ, beyond)
      const prevZ = w.group.position.z
      w.group.position.set(x, Math.abs(Math.sin(e * 13 + w.phase)) * (w.hop === 0 ? 0.15 : 0.3), z)
      w.group.rotation.set(0, Math.PI / 2 - Math.atan2(z - prevZ, w.speed / 60) * 0.6, 0)
      // Angekommen: im Gewusel hinter dem Tor verschwinden.
      const vanish = THREE.MathUtils.clamp((x - w.endX) / 1.5, 0, 1)
      w.group.scale.setScalar(w.scale * (1 - vanish))
      w.group.visible = vanish < 1
      if (vanish < 1) running++
    }
    if (running === 0) this.group.visible = false
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose()
  }
}
