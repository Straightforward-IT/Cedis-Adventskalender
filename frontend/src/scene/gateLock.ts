import * as THREE from 'three'
import { createGoldenKey, KEY_TIP } from './goldenKey.ts'
import type { GoldenKey } from './goldenKey.ts'

/*
 * Das Schloss am Tor (Tag 24) und der goldene Schlüssel, der hineingehört.
 *
 * Das Schloss hängt am rechten Torflügel, ein Gegenstück am linken. Nach der Nussknacker-Wache
 * schwebt der Schlüssel des Mega-Hörnchens heran, richtet sich aus, gleitet ins Schlüsselloch und
 * dreht sich – klick. Danach bleibt er stecken und schwingt mit dem Flügel auf.
 *
 * Alle Angaben in den Koordinaten des Tors: Breite entlang x, Vorderseite +z (zur Straße).
 */

/**
 * Mitte des Schlosskastens. Vorn sitzt die Platte mit dem Schlüsselloch (z 0,15); der Kasten reicht
 * tief nach hinten durch die Gitterstäbe – darin verschwindet der Schlüssel samt Bart.
 */
const PLATE_FRONT = 0.15
const PLATE_DEPTH = 0.26
const LOCK = new THREE.Vector3(0.12, 1.32, PLATE_FRONT - PLATE_DEPTH / 2)
/** Das Schlüsselloch sitzt etwas über der Plattenmitte. */
const HOLE = new THREE.Vector3(LOCK.x, LOCK.y + 0.04, PLATE_FRONT)
/** So groß steckt der Schlüssel im Schloss (Länge gut 80 cm – gut sichtbar, das Tor ist groß). */
const KEY_SCALE = 0.34

/** So tief steckt die Spitze im Schloss – genug, dass auch der Bart ganz darin verschwindet. */
const INSERT_DEPTH = 0.22

/**
 * Ablauf in Sekunden: drehend heranschweben und dabei ausrichten, kurz innehalten, langsam
 * hineinschieben, drehen, kurz halten.
 */
const APPROACH = 2.2
const PAUSE = 0.5
const PUSH = 1.2
const TURN = 0.9
const HOLD = 0.5
/** Wie oft er sich beim Heranschweben noch um sich selbst dreht. */
const SPINS = 1.5

/** Vor dem Schlüsselloch: Hier hält er kurz inne, bevor er hineingeschoben wird. */
const FRONT = HOLE.clone().add(new THREE.Vector3(0, 0, 0.3))
const INSIDE = HOLE.clone().add(new THREE.Vector3(0, 0, -INSERT_DEPTH))
/** Der Weg heran: von schräg oben bis vor das Loch. */
const PATH = new THREE.CatmullRomCurve3([
  HOLE.clone().add(new THREE.Vector3(1.0, 0.7, 1.6)),
  HOLE.clone().add(new THREE.Vector3(0.3, 0.16, 0.8)),
  FRONT,
])

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3
const FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)

export class GateLock {
  private readonly gold: THREE.MeshStandardMaterial
  private readonly dark = new THREE.MeshBasicMaterial({ color: '#120c08' })
  private readonly geometries: THREE.BufferGeometry[] = []
  private key: GoldenKey | null = null
  /** Lage und Größe des Schlüssels (im Tor, später am Flügel). */
  private readonly mount = new THREE.Group()
  /** Drehung beim Heranschweben. */
  private readonly spinner = new THREE.Group()
  private play: { t: number; done: () => void } | null = null
  /**
   * Alles vom Schlüssel hinter der Schlossplatte wird weggeschnitten – sonst schauen Spitze und
   * Bart beim Drehen seitlich aus dem Schlosskasten heraus. Die Ebene wandert mit dem Flügel.
   */
  private readonly clip = new THREE.Plane()
  private readonly clipPoint = new THREE.Vector3()
  private readonly clipNormal = new THREE.Vector3()
  private flash = 0
  private readonly gate: THREE.Group
  private readonly right: THREE.Group
  private readonly environment: () => THREE.Texture

  /**
   * `gate`: die Gruppe des Tors; `right`/`left`: die Drehpunkte der Flügel (Kinder von `gate`).
   * `environment`: Spiegelung für das Gold des Schlüssels – wird erst gebraucht, wenn er kommt.
   */
  constructor(gate: THREE.Group, right: THREE.Group, left: THREE.Group, environment: () => THREE.Texture) {
    this.gate = gate
    this.right = right
    this.environment = environment
    this.gold = new THREE.MeshStandardMaterial({ color: '#f2b833', metalness: 0.75, roughness: 0.32, emissive: '#ffb020', emissiveIntensity: 0 })

    const lock = new THREE.Group()
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      this.geometries.push(geometry)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(x, y, z)
      lock.add(mesh)
      return mesh
    }
    add(new THREE.BoxGeometry(0.3, 0.46, PLATE_DEPTH), this.gold, 0, 0, 0)
    add(new THREE.SphereGeometry(0.07, 16, 12), this.gold, 0, 0.27, 0)
    const rim = add(new THREE.TorusGeometry(0.06, 0.016, 10, 28), this.gold, 0, 0.04, PLATE_DEPTH / 2 + 0.002)
    rim.scale.z = 0.6
    add(new THREE.CircleGeometry(0.042, 20), this.dark, 0, 0.04, PLATE_DEPTH / 2 + 0.004)
    add(new THREE.PlaneGeometry(0.032, 0.1), this.dark, 0, -0.03, PLATE_DEPTH / 2 + 0.004)
    for (const x of [-0.1, 0.1]) {
      for (const y of [-0.18, 0.18]) add(new THREE.SphereGeometry(0.02, 10, 8), this.gold, x, y, PLATE_DEPTH / 2)
    }
    // In die Koordinaten des rechten Flügels – so schwingt das Schloss mit auf.
    lock.position.copy(LOCK).sub(right.position)
    right.add(lock)

    // Gegenstück am linken Flügel, in das der Riegel greift.
    const strikeGeometry = new THREE.BoxGeometry(0.14, 0.34, 0.08)
    this.geometries.push(strikeGeometry)
    const strike = new THREE.Mesh(strikeGeometry, this.gold)
    strike.position.set(-0.09, LOCK.y, 0.1).sub(left.position)
    left.add(strike)

    this.mount.add(this.spinner)
    this.mount.visible = false
    gate.add(this.mount)
  }

  /** Läuft gerade die Schlüssel-Szene? */
  get playing(): boolean {
    return this.play !== null
  }

  /** Schwebt heran, steckt und dreht sich. Erfüllt sich, wenn das Schloss geklickt hat. */
  insert(): Promise<void> {
    this.ensureKey()
    this.gate.attach(this.mount)
    this.mount.visible = true
    this.mount.scale.setScalar(0.001)
    return new Promise((resolve) => {
      this.play = { t: 0, done: resolve }
    })
  }

  /** Ohne Animation: Der Schlüssel steckt schon (z. B. nach dem Neuladen bei offenem Tor). */
  showInserted(): void {
    if (this.play) return
    this.ensureKey()
    this.placeInLock(1)
    // Direkt in die Koordinaten des Flügels (wie das Schloss selbst) – egal, wie weit er schon
    // offen ist. `attach` würde die Lage vor dem geschlossenen Tor behalten: Wird das bei offenem
    // Tor erneut aufgerufen (jede Änderung am Spielstand), schwebte der Schlüssel sonst in der Luft.
    this.right.add(this.mount)
    this.mount.position.copy(INSIDE).sub(this.right.position)
    this.mount.quaternion.copy(FACING)
    this.mount.visible = true
  }

  /** Schlüssel wieder weg (Tor zu – etwa in der Vorschau beim Zurücksetzen). */
  remove(): void {
    if (this.play) return
    this.mount.visible = false
  }

  /** Nahaufnahme des Schlosses, in Weltkoordinaten – leicht von rechts, damit man den Schlüssel einfahren sieht. */
  view(out: { position: THREE.Vector3; target: THREE.Vector3; fov: number }): void {
    out.position.set(HOLE.x + 1.1, HOLE.y + 0.45, HOLE.z + 2.3)
    out.target.set(HOLE.x - 0.05, HOLE.y - 0.05, HOLE.z + 0.25)
    this.gate.localToWorld(out.position)
    this.gate.localToWorld(out.target)
    out.fov = 38
  }

  update(dt: number, time: number): void {
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 1.2)
      this.gold.emissiveIntensity = this.flash
    }
    if (this.key) this.key.gem.emissiveIntensity = 1 + Math.sin(time * 3) * 0.5
    if (this.mount.visible) {
      // Ebene der Schlossplatte (Vorderseite), in Weltkoordinaten – der Flügel kann sich drehen.
      this.right.updateWorldMatrix(true, false)
      this.clipPoint.set(HOLE.x, HOLE.y, PLATE_FRONT).sub(this.right.position)
      this.right.localToWorld(this.clipPoint)
      this.clipNormal.set(0, 0, 1).transformDirection(this.right.matrixWorld)
      this.clip.setFromNormalAndCoplanarPoint(this.clipNormal, this.clipPoint)
    }
    const play = this.play
    if (!play) return
    play.t += dt
    const t = play.t
    const key = this.key!

    const pushAt = APPROACH + PAUSE
    const turnAt = pushAt + PUSH
    if (t < APPROACH) {
      // Drehend heranschweben; die Drehung läuft aus, bis er gerade vor dem Loch steht.
      const u = ease(t / APPROACH)
      const aligned = THREE.MathUtils.smootherstep(u, 0, 0.92)
      this.mount.position.copy(PATH.getPoint(u))
      this.mount.scale.setScalar(KEY_SCALE * easeOut(Math.min(1, t / 0.9)))
      this.mount.quaternion.copy(new THREE.Quaternion()).slerp(FACING, aligned)
      this.spinner.rotation.set(0.25 * (1 - aligned), SPINS * Math.PI * 2 * (1 - aligned), 0)
      // Die Spitze wandert in den Drehpunkt – am Ende zeigt genau sie aufs Loch.
      key.group.position.set(-KEY_TIP.x * aligned, 0, 0)
      key.group.rotation.set(0, 0, 0)
    } else if (t < pushAt) {
      // Kurz innehalten, ganz leicht schwebend.
      this.placeInLock(0)
      this.mount.position.copy(FRONT)
      this.mount.position.y += Math.sin((t - APPROACH) * Math.PI / PAUSE) * 0.006
    } else if (t < turnAt) {
      // Langsam hineinschieben.
      this.placeInLock(0)
      this.mount.position.copy(FRONT).lerp(INSIDE, ease((t - pushAt) / PUSH))
    } else if (t < turnAt + TURN) {
      const k = (t - turnAt) / TURN
      this.placeInLock(ease(Math.min(1, k / 0.8)))
      if (k >= 0.8 && this.flash === 0 && this.gold.emissiveIntensity === 0) this.flash = 1.4
    } else {
      this.placeInLock(1)
      if (t >= turnAt + TURN + HOLD) {
        // Ab jetzt hängt der Schlüssel am rechten Flügel und schwingt mit ihm auf.
        this.right.attach(this.mount)
        this.play = null
        play.done()
      }
    }
  }

  /** Schlüssel steckt im Schloss; `turned` 0 … 1 = wie weit er schon gedreht ist. */
  private placeInLock(turned: number): void {
    const key = this.key!
    if (this.mount.parent !== this.gate) this.gate.attach(this.mount)
    this.spinner.quaternion.identity()
    this.mount.quaternion.copy(FACING)
    this.mount.scale.setScalar(KEY_SCALE)
    this.mount.position.copy(INSIDE)
    key.group.position.set(-KEY_TIP.x, 0, 0)
    key.group.rotation.set(-Math.PI / 2 * turned, 0, 0)
  }

  private ensureKey(): void {
    if (this.key) return
    this.key = createGoldenKey()
    const environment = this.environment()
    this.key.group.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) {
        object.material.clippingPlanes = [this.clip]
        object.material.envMap = environment
        object.material.needsUpdate = true
      }
    })
    this.gold.envMap = environment
    this.gold.needsUpdate = true
    this.spinner.add(this.key.group)
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose()
    this.gold.dispose()
    this.dark.dispose()
    this.key?.dispose()
  }
}
