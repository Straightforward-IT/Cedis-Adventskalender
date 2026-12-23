import * as THREE from 'three'
import { Builder } from './batch.ts'
import { BERRY, GOLD, SNOW, col } from './palette.ts'
import { ROAD_CENTER_Z } from './world.ts'

/**
 * Zwei mannshohe Nussknacker aus dem Erzgebirge stehen reglos im Tor, jeder mit dem Rücken zu
 * seinem Pfosten, und schauen einander an. Beim Kauf marschieren sie vom Markt her auf ihren Posten; danach rühren sie
 * sich nur noch, wenn man sie antippt.
 */
export interface GateGuards {
  group: THREE.Group
  /** Antippbare Fläche über beiden. */
  hit: THREE.Object3D
  /** `arrive`: in so vielen Sekunden am Posten ankommen (null: einfach da sein). */
  show(arrive: number | null): void
  /** Kurz salutieren und mit dem Kiefer klappern. */
  greet(): void
  update(dt: number): void
  dispose(): void
}

/** Abstand vor der Tormitte und von der Straßenmitte: zwischen den Pfosten, die Durchfahrt bleibt frei. */
export const BEFORE_GATE = 0.3
const ASIDE = 1.68
const SCALE = 0.88
/** Die Stiefelsohlen liegen in den Koordinaten der Figur so hoch. */
const SOLE = 0.2
/** So lange und so weit marschieren sie beim Kauf. */
const MARCH = { seconds: 3.2, distance: 4.6 }
/** Oberkante des Holzstegs, über den sie dabei steigen, und wo er liegt (hinter der Tormitte). */
const DECK = { height: 0.15, from: 0.75, to: 3.25 }
const GREETING_SECONDS = 3.4
const SHOULDER = new THREE.Vector3(-0.44, 1.72, 0)
const UPPER_ARM = 0.42

const SKIN = '#f1c9a5'
const WHITE = '#fff8ee'
const BLACK = '#232029'

function addArm(b: Builder, coat: THREE.Color, part: 'upper' | 'fore'): void {
  const gold = col(GOLD)
  if (part === 'upper') {
    b.sphere(0, 0, 0, 0.125, 0.12, 0.13, coat)
    b.cylinder(0, -UPPER_ARM / 2, 0, 0.09, 0.1, UPPER_ARM, 12, coat)
    b.sphere(0, -UPPER_ARM, 0, 0.09, 0.09, 0.09, coat)
  } else {
    b.cylinder(0, -0.2, 0, 0.085, 0.09, 0.36, 12, coat)
    b.cylinder(0, -0.36, 0, 0.105, 0.105, 0.09, 12, col(WHITE))
    b.cylinder(0, -0.31, 0, 0.108, 0.108, 0.025, 12, gold)
    b.sphere(0, -0.47, 0, 0.085, 0.11, 0.06, col(WHITE))
    b.sphere(0.07, -0.43, 0.02, 0.03, 0.055, 0.03, col(WHITE))
  }
}

function buildBody(coatHex: string): THREE.BufferGeometry {
  const b = new Builder()
  const coat = col(coatHex)
  const gold = col(GOLD)
  const white = col(WHITE)
  const black = col(BLACK)
  const skin = col(SKIN)
  // Stiefel und weiße Hose
  for (const side of [-1, 1]) {
    b.cylinder(side * 0.17, 0.48, 0, 0.13, 0.14, 0.5, 14, black)
    b.sphere(side * 0.17, 0.29, 0.08, 0.14, 0.09, 0.22, black)
    b.cylinder(side * 0.17, 0.74, 0, 0.145, 0.145, 0.05, 14, gold)
    b.cylinder(side * 0.17, 0.9, 0, 0.14, 0.15, 0.36, 14, white)
  }
  // Rock mit Schößen, Gürtel, Knopfleisten und Schulterstücken
  b.cylinder(0, 1.1, 0, 0.4, 0.34, 0.28, 20, coat)
  b.cylinder(0, 0.97, 0, 0.405, 0.405, 0.03, 20, gold)
  b.cylinder(0, 1.5, 0, 0.32, 0.38, 0.6, 20, coat)
  b.cylinder(0, 1.24, 0, 0.35, 0.35, 0.09, 20, black)
  b.box(0, 1.24, 0.345, 0.15, 0.11, 0.03, gold)
  for (const y of [1.38, 1.51, 1.64]) {
    const z = 0.325 + (y - 1.2) * 0.085
    b.box(0, y, z, 0.32, 0.025, 0.02, gold)
    for (const x of [-0.16, 0, 0.16]) b.sphere(x, y, z + 0.012 - Math.abs(x) * 0.16, 0.034, 0.034, 0.02, gold)
  }
  b.cylinder(0, 1.8, 0, 0.36, 0.28, 0.06, 20, coat)
  for (const side of [-1, 1]) {
    b.cylinder(side * 0.42, 1.84, 0, 0.15, 0.14, 0.05, 14, gold)
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI
      b.box(side * (0.42 + Math.cos(a) * 0.135), 1.78, Math.sin(a) * 0.135, 0.022, 0.1, 0.022, gold)
    }
  }
  // Linker Arm hält eine riesige Zuckerstange wie eine Lanze
  b.within(new THREE.Matrix4().makeTranslation(0.44, 1.72, 0), () => {
    b.within(new THREE.Matrix4().makeRotationZ(0.14), () => {
      addArm(b, coat, 'upper')
      b.within(new THREE.Matrix4().makeRotationX(-1.15).setPosition(0, -UPPER_ARM, 0), () => addArm(b, coat, 'fore'))
    })
  })
  const caneX = 0.52
  const caneZ = 0.45
  const stripes = 17
  for (let i = 0; i < stripes; i++) b.cylinder(caneX, SOLE + 0.063 + i * 0.1275, caneZ, 0.055, 0.055, 0.1285, 12, i % 2 ? white : col(BERRY))
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI
    b.sphere(caneX - 0.17 + Math.cos(a) * 0.17, 2.38 + Math.sin(a) * 0.17, caneZ, 0.057, 0.057, 0.057, i % 2 ? col(BERRY) : white)
  }

  // Kopf: Haare, Gesicht, Schnurrbart, obere Zahnreihe (der Unterkiefer ist ein eigenes Teil)
  b.cylinder(0, 1.88, 0, 0.17, 0.17, 0.1, 14, gold)
  b.cylinder(0, 2.14, 0, 0.27, 0.26, 0.46, 20, skin)
  b.sphere(0, 2.12, -0.1, 0.33, 0.3, 0.24, white)
  for (const side of [-1, 1]) {
    b.sphere(side * 0.285, 2.06, -0.02, 0.075, 0.2, 0.13, white)
    b.sphere(side * 0.1, 2.24, 0.245, 0.058, 0.064, 0.03, col('#ffffff'))
    b.sphere(side * 0.1, 2.235, 0.27, 0.034, 0.04, 0.016, col('#3a6ea5'))
    b.sphere(side * 0.1, 2.235, 0.283, 0.018, 0.022, 0.008, black)
    b.sphere(side * 0.1 - 0.012, 2.25, 0.29, 0.008, 0.008, 0.004, col('#ffffff'))
    b.box(side * 0.105, 2.325, 0.258, 0.12, 0.034, 0.03, black, { z: side * 0.16 })
    b.sphere(side * 0.165, 2.13, 0.215, 0.052, 0.045, 0.03, col('#ef8f86'))
    b.sphere(side * 0.09, 2.085, 0.275, 0.1, 0.034, 0.035, black)
    b.sphere(side * 0.185, 2.105, 0.25, 0.035, 0.035, 0.028, black)
  }
  b.sphere(0, 2.155, 0.29, 0.046, 0.05, 0.055, col('#e98a72'))
  b.box(0, 2.035, 0.262, 0.2, 0.035, 0.02, col('#fffdf5'))
  b.box(0, 1.985, 0.235, 0.22, 0.09, 0.02, col('#5a1f22'))

  // Hoher Hut mit goldenem Band, Kokarde und Federbusch, obenauf Schnee
  b.cylinder(0, 2.385, 0, 0.315, 0.315, 0.05, 22, gold)
  b.cylinder(0, 2.62, 0, 0.29, 0.31, 0.46, 22, black)
  b.cylinder(0, 2.85, 0, 0.32, 0.32, 0.04, 22, gold)
  b.sphere(0, 2.87, 0, 0.3, 0.07, 0.3, col(SNOW))
  b.sphere(0, 2.62, 0.29, 0.09, 0.09, 0.03, gold)
  b.sphere(0, 2.62, 0.312, 0.05, 0.05, 0.02, col(BERRY))
  for (let i = 0; i < 5; i++) b.sphere(0, 2.76 + i * 0.09, 0.3 - i * 0.012, 0.06 - i * 0.006, 0.075, 0.055, i % 2 ? white : col(BERRY))
  b.cylinder(0, 2.45, 0.13, 0.3, 0.3, 0.03, 20, black)
  return b.batch.build('lit')
}

/** Der Unterkiefer mit Zähnen und langem weißem Bart; Ursprung im Scharnier hinter dem Mund. */
function buildJaw(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(0, -0.03, 0.245, 0.2, 0.035, 0.024, col('#fffdf5'))
  b.box(0, -0.075, 0.235, 0.22, 0.07, 0.05, col(SKIN))
  b.sphere(0, -0.17, 0.235, 0.16, 0.15, 0.07, col(WHITE))
  for (const [x, y] of [[-0.07, -0.29], [0.07, -0.29], [0, -0.34]] as const) b.sphere(x, y, 0.245, 0.055, 0.09, 0.045, col(WHITE))
  return b.batch.build('lit')
}

export function createGateGuards(gateX: number, material: THREE.Material): GateGuards {
  const group = new THREE.Group()
  group.visible = false
  const geometries: THREE.BufferGeometry[] = []
  const meshOf = (geometry: THREE.BufferGeometry) => {
    geometries.push(geometry)
    return new THREE.Mesh(geometry, material)
  }
  const jawGeometry = buildJaw()
  geometries.push(jawGeometry)

  const guards = ([[-1, '#c4463c'], [1, '#2f5f9e']] as const).map(([side, coat]) => {
    const root = new THREE.Group()
    root.position.set(gateX - BEFORE_GATE, 0, ROAD_CENTER_Z + side * ASIDE)
    // Spiegelbildlich: Beide halten die Zuckerstange auf der Marktseite.
    root.scale.set(-side * SCALE, SCALE, SCALE)
    const body = new THREE.Group()
    root.add(body)
    body.add(meshOf(buildBody(coat)))
    const jaw = new THREE.Mesh(jawGeometry, material)
    jaw.position.y = 2.02
    body.add(jaw)
    const shoulder = new THREE.Group()
    shoulder.position.copy(SHOULDER)
    const upper = new Builder()
    addArm(upper, col(coat), 'upper')
    const fore = new Builder()
    addArm(fore, col(coat), 'fore')
    const elbow = new THREE.Group()
    elbow.position.y = -UPPER_ARM
    elbow.add(meshOf(fore.batch.build('lit')))
    shoulder.add(meshOf(upper.batch.build('lit')), elbow)
    body.add(shoulder)
    group.add(root)
    return { side, root, body, jaw, shoulder, elbow }
  })

  const hitGeometry = new THREE.BoxGeometry(1, 2.6, 1.1)
  hitGeometry.translate(0, 1.3, 0)
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false })
  const hit = new THREE.Group()
  for (const guard of guards) {
    const mesh = new THREE.Mesh(hitGeometry, hitMaterial)
    mesh.position.copy(guard.root.position)
    hit.add(mesh)
  }
  group.add(hit)

  /** Sekunden bis zur Ankunft am Posten (negativ: schon da); null: steht einfach da. */
  let arriving: number | null = null
  /** Seit wann sie grüßen (Sekunden) – danach stehen sie wieder still. */
  let greeting = GREETING_SECONDS

  const pose = () => {
    const left = arriving === null ? 0 : Math.max(0, arriving)
    for (const guard of guards) {
      guard.root.visible = left < MARCH.seconds
      const way = left / MARCH.seconds
      const steps = left * 7.5
      // Zackiger Gleichschritt: auf und ab, von einem Bein aufs andere.
      const back = way * MARCH.distance
      const onDeck = THREE.MathUtils.smoothstep(back, DECK.from - 0.3, DECK.from) * (1 - THREE.MathUtils.smoothstep(back, DECK.to, DECK.to + 0.3))
      guard.root.position.x = gateX - BEFORE_GATE + back
      guard.root.position.y = -SOLE * SCALE + onDeck * DECK.height + (left > 0 ? Math.abs(Math.sin(steps)) * 0.09 : 0)
      // Durch das Tor gehen sie dichter beieinander und treten erst am Ende an den Pfosten.
      guard.root.position.z = ROAD_CENTER_Z + guard.side * (ASIDE - 0.45 * THREE.MathUtils.smoothstep(way, 0, 0.3))
      // Marschiert wird zur Straße hin; am Posten wenden sie sich nach innen, einander zu.
      const inward = guard.side < 0 ? 0 : -Math.PI
      guard.root.rotation.y = THREE.MathUtils.lerp(inward, -Math.PI / 2, THREE.MathUtils.smoothstep(way, 0, 0.16))
      guard.body.rotation.z = left > 0 ? Math.sin(steps) * 0.05 : 0

      const salute = THREE.MathUtils.smoothstep(greeting, 0.1, 0.4) * (1 - THREE.MathUtils.smoothstep(greeting, GREETING_SECONDS - 0.5, GREETING_SECONDS))
      guard.shoulder.rotation.set(-0.12 * salute, 0, -0.1 - 1.42 * salute)
      guard.elbow.rotation.set(-0.15 * salute, 0, -2.3 * salute)
      // Klack, klack: Der Kiefer klappert zum Gruß.
      const clack = greeting > 0.6 && greeting < 2.2 ? Math.max(0, Math.sin((greeting - 0.6) * 15.7)) : 0
      guard.jaw.position.y = 2.02 - clack * 0.075
    }
  }
  pose()

  return {
    group,
    hit,
    show(arrive) {
      group.visible = true
      arriving = arrive
      greeting = GREETING_SECONDS
      pose()
    },
    greet() {
      if (arriving === null) greeting = 0
    },
    update(dt) {
      if (!group.visible || (arriving === null && greeting >= GREETING_SECONDS)) return
      if (arriving !== null) {
        arriving -= dt
        if (arriving <= 0) {
          // Angekommen: einmal grüßen, dann stillgestanden.
          arriving = null
          greeting = 0
        }
      } else greeting = Math.min(GREETING_SECONDS, greeting + dt)
      pose()
    },
    dispose() {
      for (const geometry of [...geometries, hitGeometry]) geometry.dispose()
      hitMaterial.dispose()
    },
  }
}
