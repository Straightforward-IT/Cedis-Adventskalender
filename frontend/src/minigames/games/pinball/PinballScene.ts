import * as THREE from 'three'
import { createRandom } from '../../../lib/rng.ts'
import { Builder } from '../../../scene/batch.ts'
import { buildHouse } from '../../../scene/houseBuilder.ts'
import { createStreetLayout, STREET_SEED } from '../../../scene/houseSpec.ts'
import { createGlowMaterial, createSolidMaterial } from '../../../scene/materials.ts'
import { col, SNOW } from '../../../scene/palette.ts'
import { addFir, addGiftPile, addSnowman } from '../../../scene/props.ts'
import { createMoonTexture } from '../../../scene/textures.ts'
import { disposeScene } from '../chimney/nightStreet.ts'
import {
  at, BALL_GEOMETRY, buildBumperRing, buildFlipper, buildPlunger, buildPresent, buildRamp, buildSnowman, buildStar, buildStatics,
  buildTree, CANDLE_COLORS, CANDLES, createBallTexture, createGlowTexture, createIgloo, createPlayfield, createSleighDecal,
  createSpinnerTexture, Inserts, railBulbs, slab, TREE,
} from './art.ts'
import type { LightKey } from './art.ts'
import { isLit, TASKS } from './model.ts'
import type { Outcome, Task } from './model.ts'
import type { Ball, PhysicsEvent } from './physics.ts'
import type { Session } from './session.ts'
import type { PinballSound } from './sound.ts'
import { BUMPERS, FLIPPER, GATE, IGLOO, LANE, LANES, RAMP, railAt, SLING, SPINNER, TARGET_X, TARGETS, TILT } from './table.ts'
import type { Vec2 } from './table.ts'

export type Stage = 'intro' | 'play'

export interface PinballCallbacks {
  onStage(stage: Stage): void
  /** Nach jedem Bild, in dem etwas passiert ist. */
  onOutcomes(outcomes: readonly Outcome[]): void
  /** Wie weit der Abschuss gezogen ist und ob eine Kugel darauf wartet. */
  onPlunger(pull: number | null, waiting: boolean): void
}

/** Platz, den die Anzeigen am Rand brauchen (Pixel). */
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

const INTRO_TIME = 4.2
const FOV = 30
/** Diese Punkte des Geräts müssen immer im Bild sein (Tischkoordinaten). */
const FRAME: readonly THREE.Vector3[] = [
  at(-25, -6.5, 4), at(29, -6.5, 4), at(-25.5, 50, 4), at(29.5, 50, 4), at(-20, 104, 5), at(24, 104, 5), at(TREE.x, TREE.y, TREE.h + 27.5),
]
const SPARKS = 220
const FLAKES = 420

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

interface Present {
  mesh: THREE.Mesh
  drop: number
}

interface Snowman {
  group: THREE.Group
  ring: THREE.MeshStandardMaterial
  hit: number
}

/** Der Frostflipper in 3D. Physik und Regeln laufen in der `Session`, hier wird gezeichnet und animiert. */
export class PinballScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 5, 4000)
  private readonly table = new THREE.Group()
  private readonly canvas: HTMLCanvasElement
  private readonly session: Session
  private readonly sound: PinballSound
  private readonly callbacks: PinballCallbacks
  private readonly observer: ResizeObserver
  private readonly time = { value: 0 }
  private readonly textures: THREE.Texture[] = []
  private readonly calm: boolean

  private readonly inserts = new Inserts()
  private readonly balls = new Map<number, THREE.Mesh>()
  private readonly ballGeometry = BALL_GEOMETRY()
  private readonly ballMaterial: THREE.MeshStandardMaterial
  private readonly flippers: THREE.Mesh[] = []
  private readonly snowmen: Snowman[] = []
  private readonly presents: Present[] = []
  private readonly slings: { mesh: THREE.Mesh; t: number }[] = []
  private readonly plunger: THREE.Mesh
  private readonly spinner = new THREE.Group()
  private readonly gate: THREE.Mesh
  private readonly iglooGlow: THREE.MeshBasicMaterial
  private readonly flames: { flame: THREE.Mesh; glow: THREE.Sprite }[] = []
  private readonly star: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly starGlow: THREE.Sprite
  private readonly treeLight: THREE.PointLight

  private readonly sparks: { geometry: THREE.BufferGeometry; velocity: Float32Array; life: Float32Array; color: Float32Array; next: number }
  private readonly flakes: THREE.Points

  private stage: Stage
  private stageTime = 0
  private readonly pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), shiftX: 0, shiftY: 0 }
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private flash = new Map<LightKey, number>()
  private party = 0
  private shake = 0
  private frame = 0
  private last = 0
  private disposed = false
  private plungerKick = 0
  private lastPlunger = ''
  /** Gleitender Mittelwert der Bilddauer – auf schwachen Geräten wird gröber gezeichnet. */
  private pace = 1 / 60
  private paceTime = 0

  constructor(canvas: HTMLCanvasElement, session: Session, sound: PinballSound, callbacks: PinballCallbacks, skipIntro: boolean, calm: boolean) {
    this.canvas = canvas
    this.session = session
    this.sound = sound
    this.callbacks = callbacks
    this.calm = calm
    this.stage = skipIntro ? 'play' : 'intro'
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.scene.background = new THREE.Color('#161b48')
    this.scene.fog = new THREE.Fog('#161b48', 520, 2100)
    this.scene.environment = this.buildEnvironment()
    this.scene.environmentIntensity = 0.55
    this.table.rotation.x = TILT
    this.scene.add(this.table)

    this.addLights()
    this.addBackdrop()
    this.ballMaterial = this.addBallMaterial()
    this.addStatics()
    this.iglooGlow = this.addIgloo()
    this.addMovingParts()
    this.plunger = this.solidMesh(buildPlunger(), this.gloss())
    this.gate = this.addGate()
    const tree = this.addTree()
    this.star = tree.star
    this.starGlow = tree.starGlow
    this.treeLight = tree.light
    this.addVillage()
    this.sparks = this.addSparks()
    this.flakes = this.addFlakes()

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
    this.frame = requestAnimationFrame(this.tick)
    if (import.meta.env.DEV) Object.assign(window, { __pinball: this })
    queueMicrotask(() => {
      if (!this.disposed) this.callbacks.onStage(this.stage)
    })
  }

  // --------------------------------------------------------------- Steuerung

  skipIntro(): void {
    if (this.stage !== 'intro') return
    this.stage = 'play'
    this.stageTime = 0
    this.callbacks.onStage('play')
  }

  setInsets(insets: Insets): void {
    this.insets = insets
    this.resize()
  }

  /** Der Tisch wackelt beim Rütteln mit. */
  rattle(): void {
    this.shake = 1
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.scene.environment?.dispose()
    disposeScene(this.scene)
    this.ballGeometry.dispose()
    this.ballMaterial.dispose()
    for (const texture of this.textures) texture.dispose()
    this.renderer.dispose()
  }

  // ------------------------------------------------------------------ Aufbau

  private matte(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.7 })
  }

  private gloss(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 })
  }

  private metal(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.9, envMapIntensity: 1.6 })
  }

  private solidMesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = this.table): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  /** Was sich in Kugel und Lack spiegelt: Nachthimmel, Mond, bunte Lichterketten, darunter blaues Eis. */
  private buildEnvironment(): THREE.Texture {
    const room = new THREE.Scene()
    const add = (geometry: THREE.BufferGeometry, color: string, power: number, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
      mesh.position.set(x, y, z)
      mesh.lookAt(0, 0, 0)
      room.add(mesh)
    }
    const sky = new THREE.SphereGeometry(50, 32, 16)
    const colors: number[] = []
    const p = sky.getAttribute('position')
    const [low, mid, high] = [col('#2c6da6'), col('#8fa4e0'), col('#20275e')]
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 50
      if (y < 0) c.lerpColors(mid, low, Math.min(1, -y * 2.5))
      else c.lerpColors(mid, high, Math.min(1, y * 1.8))
      colors.push(c.r, c.g, c.b)
    }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    room.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
    add(new THREE.PlaneGeometry(14, 14), '#fff4d8', 9, -14, 34, 10)
    add(new THREE.PlaneGeometry(30, 3), '#ffd9a0', 6, 0, 20, -34)
    ;['#ff6156', '#ffcb52', '#5fdc8f', '#63b8ff', '#ff6156', '#ffcb52'].forEach((color, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.4
      add(new THREE.SphereGeometry(1.6, 12, 8), color, 12, Math.cos(a) * 34, 12, Math.sin(a) * 34)
    })
    const generator = new THREE.PMREMGenerator(this.renderer)
    const target = generator.fromScene(room, 0.012)
    generator.dispose()
    disposeScene(room)
    return target.texture
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight('#aebcff', '#5b7fb8', 1.15))
    const moon = new THREE.DirectionalLight('#fff0d6', 2.5)
    // Licht von links hinten oben: Schatten fallen weich nach rechts vorn.
    moon.position.set(-62, 150, -30)
    moon.target.position.set(2, 0, -50)
    moon.castShadow = true
    moon.shadow.mapSize.set(2048, 2048)
    moon.shadow.bias = -0.0006
    moon.shadow.normalBias = 0.12
    moon.shadow.radius = 3
    Object.assign(moon.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 40, far: 300 })
    this.scene.add(moon, moon.target)
  }

  private addStatics(): void {
    const field = createPlayfield()
    const sleigh = createSleighDecal()
    this.textures.push(field.texture, sleigh.texture)
    this.table.add(field.mesh, sleigh.mesh, this.inserts.group)
    const statics = buildStatics()
    this.solidMesh(statics.matte, this.matte())
    this.solidMesh(statics.gloss, this.gloss())
    this.solidMesh(statics.metal, this.metal())

    const ramp = buildRamp()
    const ice = new THREE.Mesh(ramp.ice, new THREE.MeshStandardMaterial({
      color: '#a9dcff', roughness: 0.08, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6,
    }))
    ice.renderOrder = 2
    this.table.add(ice)
    this.solidMesh(ramp.matte, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }))
    this.solidMesh(ramp.metal, this.metal())

    // Lämpchen auf den Seitenleisten und entlang der Rodelbahn
    const bulbs = railBulbs()
    for (let s = 4; s < RAMP.length; s += 5) {
      const { p, n } = railAt(RAMP, s)
      const side = Math.round(s / 5) % 2 ? 1 : -1
      bulbs.push({ x: p[0] + n[0] * side * (s < 24 ? 3.2 : 1.9), y: p[1] + n[1] * side * (s < 24 ? 3.2 : 1.9), h: p[2] + (s < 24 ? 2.75 : 1.75), color: CANDLE_COLORS[Math.round(s / 5) % 5] })
    }
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length)
    const matrix = new THREE.Matrix4()
    bulbs.forEach((bulb, i) => {
      dots.setMatrixAt(i, matrix.setPosition(at(bulb.x, bulb.y, bulb.h)))
      dots.setColorAt(i, new THREE.Color(bulb.color).lerp(new THREE.Color('#ffffff'), 0.25))
    })
    this.table.add(dots)

    // Gummibänder der Schleudern und ihr kurzer Ausschlag
    const rubber = new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.5 })
    for (const side of [1, -1]) {
      const [top, back, tip] = SLING.map(([x, y]): Vec2 => [x * side, y])
      for (const [a, b] of [[top, back], [back, tip], [top, tip]] as const) {
        const path = new THREE.LineCurve3(at(a[0], a[1], 1.35), at(b[0], b[1], 1.35))
        this.solidMesh(new THREE.TubeGeometry(path, 1, 0.45, 8), rubber)
      }
      const mid: Vec2 = [(top[0] + tip[0]) / 2, (top[1] + tip[1]) / 2]
      const length = Math.hypot(tip[0] - top[0], tip[1] - top[1])
      const out: Vec2 = [(-(tip[1] - top[1]) / length) * side, ((tip[0] - top[0]) / length) * side]
      const bow = new THREE.QuadraticBezierCurve3(at(top[0], top[1], 1.35), at(mid[0] + out[0] * 2.6, mid[1] + out[1] * 2.6, 1.35), at(tip[0], tip[1], 1.35))
      const mesh = this.solidMesh(new THREE.TubeGeometry(bow, 16, 0.45, 8), rubber)
      mesh.visible = false
      this.slings.push({ mesh, t: 0 })
    }
  }

  private addIgloo(): THREE.MeshBasicMaterial {
    const igloo = createIgloo()
    this.textures.push(...igloo.textures)
    this.table.add(igloo.group)
    return igloo.glow
  }

  private addBallMaterial(): THREE.MeshStandardMaterial {
    const map = createBallTexture()
    this.textures.push(map)
    return new THREE.MeshStandardMaterial({ map, metalness: 1, roughness: 0.12, envMapIntensity: 3.6, emissive: '#aebbe0', emissiveIntensity: 0.28 })
  }

  private addMovingParts(): void {
    const gloss = this.gloss()
    const matte = this.matte()
    const flipper = buildFlipper()
    for (const side of [1, -1]) {
      const mesh = this.solidMesh(flipper, gloss)
      mesh.position.copy(at(FLIPPER.x * side, FLIPPER.y))
      this.flippers.push(mesh)
    }

    const ringGeometry = buildBumperRing()
    BUMPERS.forEach(([x, y], i) => {
      const group = new THREE.Group()
      group.position.copy(at(x, y))
      const ring = new THREE.MeshStandardMaterial({ color: '#b98cff', emissive: '#a86bff', emissiveIntensity: 0.4, roughness: 0.3 })
      const base = new THREE.Mesh(ringGeometry, ring)
      const body = new THREE.Group()
      this.solidMesh(buildSnowman(i), matte, body)
      group.add(base, body)
      this.table.add(group)
      this.snowmen.push({ group: body, ring, hit: 0 })
    })

    TARGETS.forEach((y, i) => {
      const mesh = this.solidMesh(buildPresent(i), gloss)
      mesh.position.copy(at(TARGET_X, y))
      this.presents.push({ mesh, drop: this.session.world.targets[i] ? 0 : 1 })
    })

    const map = createSpinnerTexture()
    this.textures.push(map)
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(SPINNER.to - SPINNER.from - 0.5, 2.7, 0.14),
      new THREE.MeshStandardMaterial({ map, metalness: 0.3, roughness: 0.35 }),
    )
    plate.castShadow = true
    this.spinner.add(plate)
    this.spinner.position.copy(at((SPINNER.from + SPINNER.to) / 2, SPINNER.y, 3))
    this.table.add(this.spinner)
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, SPINNER.to - SPINNER.from, 8).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#e8b04a', metalness: 0.9, roughness: 0.3 }),
    )
    axle.position.copy(this.spinner.position)
    this.table.add(axle)
  }

  private addGate(): THREE.Mesh {
    const { a, b, r } = GATE
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const length = Math.hypot(dx, dy)
    const plate = new THREE.Shape()
    plate.moveTo(0, -r)
    plate.lineTo(length, -r)
    plate.lineTo(length, r)
    plate.lineTo(0, r)
    const mesh = this.solidMesh(slab(plate, 0.4, 2.3, 0.05), new THREE.MeshStandardMaterial({ color: '#ffd98a', metalness: 0.8, roughness: 0.3 }))
    mesh.position.copy(at(a[0], a[1]))
    mesh.rotation.y = Math.atan2(dy, dx)
    return mesh
  }

  private addTree(): { star: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; starGlow: THREE.Sprite; light: THREE.PointLight } {
    this.solidMesh(buildTree(), this.matte())
    const glowTexture = createGlowTexture()
    this.textures.push(glowTexture)
    const sprite = (color: string, size: number, position: THREE.Vector3) => {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
      glow.scale.setScalar(size)
      glow.position.copy(position)
      this.table.add(glow)
      return glow
    }
    const flameGeometry = new THREE.SphereGeometry(0.62, 12, 10).scale(1, 1.75, 1)
    CANDLES.forEach(([x, y, h], i) => {
      const flame = new THREE.Mesh(flameGeometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(CANDLE_COLORS[i]).lerp(new THREE.Color('#ffffff'), 0.45), toneMapped: false }))
      flame.position.copy(at(x, y, h + 3.3))
      this.table.add(flame)
      this.flames.push({ flame, glow: sprite(CANDLE_COLORS[i], 9, at(x, y - 0.5, h + 3.3)) })
    })
    const star = new THREE.Mesh(buildStar(), new THREE.MeshStandardMaterial({ color: '#8d8262', emissive: '#ffc93c', emissiveIntensity: 0, metalness: 0.5, roughness: 0.35 }))
    star.position.copy(at(TREE.x, TREE.y, TREE.h + TREE.height + 1))
    this.table.add(star)
    const light = new THREE.PointLight('#ffd08a', 0, 90, 1.6)
    light.position.copy(at(TREE.x, TREE.y - 12, 26))
    this.table.add(light)
    return { star, starGlow: sprite('#ffd257', 22, at(TREE.x, TREE.y - 0.5, TREE.h + TREE.height + 1)), light }
  }

  /** Vier Häuser der echten Weihnachtsstraße als Miniaturen neben dem Baum – darunter natürlich Haus 21. */
  private addVillage(): void {
    const layout = createStreetLayout(STREET_SEED)
    const solid = createSolidMaterial()
    const glow = createGlowMaterial(this.time, { fogAmount: 0 })
    glow.side = THREE.DoubleSide
    for (const [day, x, y, turn] of [[20, -20.5, 116, 0.2], [19, -9.8, 121, 0.08], [21, 14, 120.5, -0.08], [22, 24.8, 116, -0.2]] as const) {
      const spec = layout.plots.find((plot) => plot.spec.day === day)?.spec
      if (!spec) continue
      const house = buildHouse(spec)
      const group = new THREE.Group()
      const door = new THREE.Mesh(house.door, solid)
      door.position.copy(house.anchors.hinge)
      group.add(new THREE.Mesh(house.solid, solid), new THREE.Mesh(house.glow, glow), door)
      house.halo.dispose()
      house.doorGlow?.dispose()
      const scale = Math.min(10.4 / (spec.width + 0.8), 17 / house.anchors.height)
      group.scale.setScalar(scale)
      group.position.copy(at(x, y, 4.2))
      group.rotation.y = turn
      this.table.add(group)
    }
  }

  /** Der Garten hinter Haus 21: Schnee, Tannen, Schneemänner, Geschenke, Mond und Sterne. */
  private addBackdrop(): void {
    const garden = new THREE.Group()
    garden.position.y = -80
    garden.scale.setScalar(100)
    // Draußen ist es Nacht: Alles rund ums Gerät liegt im blauen Mondlicht, hell ist nur der Tisch.
    const dusk = new THREE.Color('#7480b4')
    const solid = createSolidMaterial()
    solid.color.copy(dusk)
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.moonlitSnow() }))
    garden.add(ground)
    const rnd = createRandom(21)
    const builders = { solid: new Builder(), glow: new Builder(), halo: new Builder(), rnd }
    const lights = ['#ff6156', '#ffcb52', '#5fdc8f', '#63b8ff'].map((c) => col(c))
    for (const [x, z, h, lit] of [
      [-2.5, -2.6, 1.7, 1], [2.7, -2.7, 1.9, 1], [-3.2, -1, 1.8, 0], [3.3, -1.2, 1.7, 0], [-1.3, -4.2, 2.1, 0], [1.4, -4.4, 2.3, 0],
      [-4.2, -3.6, 2.5, 1], [4.4, -3.8, 2.4, 1], [0.1, -6, 3, 1], [-2.8, -5.6, 2.7, 0], [3, -5.8, 2.6, 0], [-5.6, -5.2, 3, 0], [5.8, -5.4, 2.9, 0],
    ] as const) addFir(builders, x, z, h, lit ? { lights, star: h > 2.8 } : {})
    // Kleine Tannen gleich neben dem Gerät: Von oben sieht man sie links und rechts.
    for (const [x, z, h] of [
      [-1.15, -1.45, 0.8], [-1.6, -0.95, 0.7], [-1.15, -0.55, 0.5], [-1.75, -0.25, 0.65], [1.25, -1.5, 0.8], [1.65, -0.8, 0.7], [1.2, -0.5, 0.5], [1.85, -0.2, 0.6],
    ] as const) addFir(builders, x, z, h)
    for (let i = 0; i < 40; i++) {
      const a = Math.PI * (1 + rnd.next())
      const d = rnd.range(8, 16)
      addFir(builders, Math.cos(a) * d, Math.sin(a) * d, rnd.range(2.6, 4.4))
    }
    addSnowman(builders, -1.75, -1.6, col('#d2352f'), 0.7)
    addSnowman(builders, 1.7, -1.9, col('#2f8a53'), 0.62)
    addGiftPile(builders, 1.3, -0.95, 0.4)
    addGiftPile(builders, -1.25, -0.5, 0.45)
    for (let i = 0; i < 16; i++) builders.solid.sphere(rnd.range(-4, 4), -0.05, rnd.range(-12, -7), rnd.range(0.6, 1.4), rnd.range(0.1, 0.24), rnd.range(0.3, 0.8), col(SNOW))
    garden.add(new THREE.Mesh(builders.solid.batch.build('lit'), solid), new THREE.Mesh(builders.glow.batch.build('glow'), createGlowMaterial(this.time)), new THREE.Mesh(builders.halo.batch.build('glow'), createGlowMaterial(this.time, { halo: true })))
    this.scene.add(garden)

    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: createMoonTexture(0.5), fog: false, depthWrite: false }))
    moon.position.set(420, 640, -1900)
    moon.scale.setScalar(330)
    this.scene.add(moon)
    const stars: number[] = []
    for (let i = 0; i < 500; i++) {
      const y = 0.04 + rnd.next() * 0.96
      const a = rnd.range(0, Math.PI * 2)
      const flat = Math.sqrt(1 - y * y)
      stars.push(Math.cos(a) * flat * 3000, y * 3000, Math.sin(a) * flat * 3000)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3))
    this.scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#fff8e6', size: 2, sizeAttenuation: false, fog: false })))
  }

  /** Schneeboden: rund ums Gerät fällt warmes Licht, nach außen wird es Nacht. */
  private moonlitSnow(): THREE.Texture {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    const c = canvas.getContext('2d')
    if (c) {
      c.fillStyle = '#141a45'
      c.fillRect(0, 0, 1024, 1024)
      // 1024 Pixel sind 80 Meter; das Gerät steht in der Mitte.
      const pool = c.createRadialGradient(512, 505, 2, 512, 505, 52)
      pool.addColorStop(0, '#8d8fc4')
      pool.addColorStop(0.3, '#5660a4')
      pool.addColorStop(0.65, '#2b3470')
      pool.addColorStop(1, 'rgb(20 26 69 / 0)')
      c.fillStyle = pool
      c.fillRect(0, 0, 1024, 1024)
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)
    return texture
  }

  private addSparks(): PinballScene['sparks'] {
    const geometry = new THREE.BufferGeometry()
    const position = new Float32Array(SPARKS * 3).fill(-999)
    const shown = new Float32Array(SPARKS * 3)
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(shown, 3))
    const map = createGlowTexture()
    this.textures.push(map)
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 2.1, map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }))
    points.frustumCulled = false
    this.table.add(points)
    return { geometry, velocity: new Float32Array(SPARKS * 3), life: new Float32Array(SPARKS), color: new Float32Array(SPARKS * 3), next: 0 }
  }

  private addFlakes(): THREE.Points {
    const position = new Float32Array(FLAKES * 3)
    for (let i = 0; i < FLAKES; i++) {
      position[i * 3] = (Math.random() - 0.5) * 420
      position[i * 3 + 1] = Math.random() * 260 - 70
      position[i * 3 + 2] = Math.random() * -420 + 90
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    const map = createGlowTexture()
    this.textures.push(map)
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.9, map, color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }))
    points.frustumCulled = false
    this.scene.add(points)
    return points
  }

  // ------------------------------------------------------------ Bild für Bild

  private readonly tick = (now: number): void => {
    if (this.disposed) return
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60
    this.last = now
    this.keepPace(dt)
    this.time.value += dt
    this.stageTime += dt

    if (this.stage === 'intro' && this.stageTime >= INTRO_TIME) this.skipIntro()
    if (this.stage === 'play') this.play(dt)
    this.animate(dt)
    this.updateLights(dt)
    this.updateSparks(dt)
    this.updateFlakes(dt)
    this.placeCamera(dt)
    this.renderer.render(this.scene, this.camera)
    this.frame = requestAnimationFrame(this.tick)
  }

  /** Ruckelt es anhaltend, wird die Auflösung stufenweise gesenkt – flüssig ist hier wichtiger als scharf. */
  private keepPace(dt: number): void {
    this.pace += (dt - this.pace) * 0.04
    this.paceTime += dt
    const ratio = this.renderer.getPixelRatio()
    if (this.paceTime < 3 || this.pace < 1 / 42 || ratio <= 1) return
    this.paceTime = 0
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.35))
    this.resize()
  }

  private play(dt: number): void {
    const { events, outcomes } = this.session.update(dt)
    for (const event of events) this.react(event)
    for (const outcome of outcomes) this.celebrate(outcome)
    if (outcomes.length > 0) this.callbacks.onOutcomes(outcomes)
    const { pull, canLaunch } = this.session
    const state = `${pull === null ? '-' : pull.toFixed(2)}${canLaunch}`
    if (state !== this.lastPlunger) {
      this.lastPlunger = state
      this.callbacks.onPlunger(pull, canLaunch)
    }
  }

  private react(event: PhysicsEvent): void {
    const { sound } = this
    switch (event.type) {
      case 'bumper': {
        this.snowmen[event.index].hit = 1
        this.flash.set(`snowman${event.index}`, 1)
        sound.bumper(event.index)
        const [x, y] = BUMPERS[event.index]
        this.burst(x, y, 6, 10, '#ffffff', 34)
        break
      }
      case 'sling':
        this.slings[event.side].t = 0.09
        sound.sling()
        break
      case 'target':
        sound.target()
        this.burst(TARGET_X - 1, TARGETS[event.index], 3, 16, '#ffd257', 38)
        break
      case 'lane':
        sound.lane()
        this.flash.set(`lane${event.index}`, 1)
        this.burst(LANES[event.index], 86, 2, 8, '#ff8a7a', 24)
        break
      case 'spinner':
        sound.spinner()
        this.flash.set('spinner', 1)
        break
      case 'orbit':
        this.flash.set(event.side === 0 ? 'orbit0' : 'orbit1', 1)
        sound.lane()
        break
      case 'ramp': {
        sound.ramp()
        const { p } = railAt(RAMP, 27)
        this.burst(p[0], p[1], p[2] + 3, 26, '#bfe6ff', 40)
        break
      }
      case 'igloo':
        sound.igloo()
        this.burst(IGLOO.x, IGLOO.y - 4, 3, 14, '#ffb45a', 26)
        break
      case 'eject':
        sound.eject()
        break
      case 'launched':
        this.plungerKick = 1
        sound.launch(0.6)
        break
      case 'hit':
      case 'flipperHit':
        sound.hit(event.force)
        break
      default:
        break
    }
  }

  private celebrate(outcome: Outcome): void {
    const { sound } = this
    if (outcome.type === 'task') {
      sound.task()
      const [x, y, h] = CANDLES[TASKS.findIndex((t) => t.id === outcome.task)]
      this.burst(x, y, h + 3, 40, '#ffe6a8', 46)
    } else if (outcome.type === 'party') {
      sound.party()
      this.party = 9
      this.burst(TREE.x, TREE.y, TREE.h + TREE.height, 70, '#ffd257', 70)
    } else if (outcome.type === 'skill') {
      sound.ramp()
      this.burst(2, 86, 3, 30, '#ffd257', 50)
    } else if (outcome.type === 'saved') sound.saved()
    else if (outcome.type === 'ballLost' || outcome.type === 'roundOver') sound.drain()
  }

  private animate(dt: number): void {
    const { world } = this.session
    // Kugeln
    const seen = new Set<number>()
    for (const ball of world.balls) {
      seen.add(ball.id)
      this.moveBall(ball, dt)
    }
    for (const [id, mesh] of this.balls) {
      if (seen.has(id)) continue
      this.table.remove(mesh)
      this.balls.delete(id)
    }
    // Flipperfinger
    this.flippers[0].rotation.y = world.flippers[0].angle
    this.flippers[1].rotation.y = Math.PI - world.flippers[1].angle
    // Schneemänner federn und wackeln
    for (const snowman of this.snowmen) {
      snowman.hit = Math.max(0, snowman.hit - dt * 3.2)
      const k = snowman.hit
      const bounce = Math.sin(k * 14) * k
      snowman.group.scale.set(1 + bounce * 0.1, 1 - bounce * 0.16, 1 + bounce * 0.1)
      snowman.group.rotation.z = Math.sin(k * 11) * k * 0.12
      snowman.ring.emissiveIntensity = 0.35 + k * 2.6
    }
    // Geschenke klappen weg und kommen wieder
    this.presents.forEach((present, i) => {
      const goal = world.targets[i] ? 0 : 1
      present.drop += Math.sign(goal - present.drop) * Math.min(Math.abs(goal - present.drop), dt * (goal ? 9 : 3.5))
      present.mesh.position.y = -4.7 * present.drop
      present.mesh.visible = present.drop < 0.98
    })
    for (const sling of this.slings) {
      sling.t = Math.max(0, sling.t - dt)
      sling.mesh.visible = sling.t > 0
    }
    // Drehkreuz, Klappe, Abschuss
    this.spinner.rotation.x = world.spinner.angle
    const passing = world.balls.some((b) => b.inLane && b.y > 62)
    this.gate.scale.y += ((passing ? 0.12 : 1) - this.gate.scale.y) * Math.min(1, dt * 22)
    this.plungerKick = Math.max(0, this.plungerKick - dt * 9)
    const back = (this.session.pull ?? 0) * 4.2 - this.plungerKick * 0.8
    this.plunger.position.copy(at(LANE.x, LANE.floor - back))
  }

  private moveBall(ball: Ball, dt: number): void {
    let mesh = this.balls.get(ball.id)
    if (!mesh) {
      mesh = new THREE.Mesh(this.ballGeometry, this.ballMaterial)
      mesh.castShadow = true
      this.table.add(mesh)
      this.balls.set(ball.id, mesh)
    }
    mesh.position.copy(at(ball.x, ball.y, ball.z))
    mesh.visible = ball.state !== 'held'
    // Drall aus der Physik (Tischachsen → three.js)
    const spin = new THREE.Vector3(ball.wx, ball.wz, -ball.wy)
    const speed = spin.length()
    if (speed > 0.01) mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(spin.divideScalar(speed), Math.min(speed * dt, 1.3))).normalize()
  }

  private updateLights(dt: number): void {
    const { game, saving } = this.session
    const t = this.time.value
    this.party = Math.max(0, this.party - dt)
    for (const [key, level] of this.flash) this.flash.set(key, Math.max(0, level - dt * 2.8))
    const blink = (speed: number, phase = 0) => 0.5 + 0.5 * Math.sin(t * speed + phase)
    const show = (key: LightKey, level: number) => {
      const wave = this.party > 0 ? blink(9, key.length * 2.1 + key.charCodeAt(key.length - 1) * 1.7) : 0
      this.inserts.set(key, Math.min(1, Math.max(level, wave, this.flash.get(key) ?? 0)))
    }
    const attract = game.over
    /** Offene Aufgabe: Licht lockt. Erledigt: leuchtet ruhig. */
    const lure = (task: Task, phase = 0) => (isLit(game, task) ? 0.75 : attract ? blink(3, phase) * 0.6 : 0.15 + blink(5, phase) * 0.8)

    LANES.forEach((_, i) => {
      const skill = game.skillLane === i && !attract
      show(`lane${i}`, skill ? (Math.sin(t * 14) > 0 ? 1 : 0.1) : isLit(game, 'lanes') || game.lanes[i] ? 1 : 0.08)
    })
    TARGETS.forEach((_, i) => show(`present${i}`, isLit(game, 'presents') ? 0.75 : game.presents[i] ? 1 : lure('presents', -i * 0.9) * 0.7))
    BUMPERS.forEach((_, i) => show(`snowman${i}`, isLit(game, 'snowmen') ? 0.6 : lure('snowmen', i * 2.1) * 0.5))
    show('sled', lure('sled'))
    show('sled2', lure('sled', -0.9))
    show('igloo', lure('igloo'))
    show('orbit0', 0.15 + blink(2.4) * 0.3)
    show('orbit1', 0.15 + blink(2.4, 1) * 0.3)
    show('spinner', 0.2)
    show('star', game.done ? 0.8 + blink(4) * 0.2 : 0)
    const remaining = game.saveUntil - this.session.world.time
    show('save', saving ? (remaining < 4 ? (Math.sin(t * 12) > 0 ? 1 : 0.1) : 0.6 + blink(5) * 0.4) : 0)

    TASKS.forEach((task, i) => {
      const lit = isLit(game, task.id)
      show(`candle${i}`, lit ? 1 : 0.05 + (game.tasks[task.id] / task.goal) * 0.35)
      const { flame, glow } = this.flames[i]
      flame.visible = lit
      glow.visible = lit
      const flicker = 1 + Math.sin(t * 9 + i * 2) * 0.07 + Math.sin(t * 23 + i) * 0.04
      flame.scale.set(1, flicker, 1)
      glow.material.opacity = 0.75 * flicker
    })
    const starGoal = game.done ? 1.6 + blink(4) * 0.8 : 0
    this.star.material.emissiveIntensity += (starGoal - this.star.material.emissiveIntensity) * Math.min(1, dt * 4)
    this.star.rotation.y = game.done ? Math.sin(t * 1.4) * 0.5 : 0
    this.starGlow.visible = game.done
    this.starGlow.material.opacity = 0.55 + blink(4) * 0.3
    const lit = TASKS.filter((task) => isLit(game, task.id)).length
    this.treeLight.intensity = lit * 70 + (game.done ? 130 : 0)

    const guest = this.session.world.balls.some((b) => b.state === 'held')
    const warm = guest ? 1.5 + Math.sin(t * 18) * 0.5 : 0.75 + blink(1.6) * 0.12
    this.iglooGlow.color.set('#ffb45a').multiplyScalar(warm)
  }

  /** Glitzer, der aufstiebt und verglüht. */
  private burst(x: number, y: number, h: number, count: number, color: string, speed: number): void {
    const s = this.sparks
    const c = new THREE.Color(color)
    const position = s.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let k = 0; k < (this.calm ? Math.ceil(count / 3) : count); k++) {
      const i = s.next
      s.next = (s.next + 1) % SPARKS
      position.setXYZ(i, x, h, -y)
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.35 + Math.random() * 0.65)
      s.velocity.set([Math.cos(a) * v * 0.7, (0.35 + Math.random() * 0.65) * v, Math.sin(a) * v * 0.7], i * 3)
      s.color.set([c.r, c.g, c.b], i * 3)
      s.life[i] = 1
    }
  }

  private updateSparks(dt: number): void {
    const s = this.sparks
    const position = s.geometry.getAttribute('position') as THREE.BufferAttribute
    const shown = s.geometry.getAttribute('color') as THREE.BufferAttribute
    for (let i = 0; i < SPARKS; i++) {
      if (s.life[i] <= 0) continue
      s.life[i] = Math.max(0, s.life[i] - dt * 1.5)
      s.velocity[i * 3 + 1] -= 70 * dt
      position.setXYZ(
        i, position.getX(i) + s.velocity[i * 3] * dt, Math.max(0.3, position.getY(i) + s.velocity[i * 3 + 1] * dt), position.getZ(i) + s.velocity[i * 3 + 2] * dt,
      )
      const k = s.life[i] ** 1.5
      shown.setXYZ(i, s.color[i * 3] * k, s.color[i * 3 + 1] * k, s.color[i * 3 + 2] * k)
    }
    position.needsUpdate = true
    shown.needsUpdate = true
  }

  private updateFlakes(dt: number): void {
    const position = this.flakes.geometry.getAttribute('position') as THREE.BufferAttribute
    const t = this.time.value
    for (let i = 0; i < FLAKES; i++) {
      let y = position.getY(i) - (11 + (i % 7) * 1.6) * dt
      if (y < -75) y = 190
      position.setY(i, y)
      position.setX(i, position.getX(i) + Math.sin(t * 0.7 + i) * 4 * dt)
    }
    position.needsUpdate = true
  }

  // ------------------------------------------------------------------ Kamera

  private placeCamera(dt: number): void {
    const { camera, pose } = this
    let blend = 1
    if (this.stage === 'intro') blend = easeInOut(THREE.MathUtils.clamp((this.stageTime - 1) / (INTRO_TIME - 1.1), 0, 1))
    if (blend >= 1) {
      camera.position.copy(pose.position)
      camera.quaternion.copy(pose.quaternion)
    } else {
      // Vorspann: tief über dem Schnee auf Baum und Dorf blicken, dann über das Gerät steigen.
      const start = new THREE.Vector3(-34, 46, 118)
      const look = new THREE.Vector3(TREE.x, 28, -TREE.y)
      const from = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(start, look, new THREE.Vector3(0, 1, 0)))
      camera.position.lerpVectors(start, pose.position, blend)
      camera.quaternion.slerpQuaternions(from, pose.quaternion, blend)
    }
    this.shake = Math.max(0, this.shake - dt * 3.5)
    if (this.shake > 0 && !this.calm) {
      camera.position.x += Math.sin(this.time.value * 70) * this.shake * 0.9
      camera.position.y += Math.cos(this.time.value * 59) * this.shake * 0.5
    }
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] += pose.shiftX * blend
    camera.projectionMatrix.elements[9] += pose.shiftY * blend
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }

  /**
   * Sucht den Blick, bei dem das ganze Gerät möglichst groß zwischen die Anzeigen passt: auf dem
   * Handy steiler von oben (füllt das Hochformat), auf breiten Bildschirmen flacher.
   */
  private fitCamera(width: number, height: number): void {
    const { camera, insets, pose } = this
    camera.aspect = width / height
    this.table.updateMatrixWorld(true)
    const points = FRAME.map((p) => p.clone().applyMatrix4(this.table.matrixWorld))
    const roomX = (2 * Math.max(80, width - insets.left - insets.right)) / width
    const roomY = (2 * Math.max(80, height - insets.top - insets.bottom)) / height
    const target = at(2, 50).applyMatrix4(this.table.matrixWorld)
    const projected = new THREE.Vector3()
    for (let pitch = 48; pitch <= 72; pitch += 2) {
      const a = THREE.MathUtils.degToRad(pitch) - TILT
      const direction = new THREE.Vector3(0, Math.sin(a), Math.cos(a))
      let distance = 250
      let box = new THREE.Box2()
      let tight = 1
      for (let i = 0; i < 24; i++) {
        camera.position.copy(target).addScaledVector(direction, distance)
        camera.lookAt(target)
        camera.updateMatrixWorld(true)
        camera.updateProjectionMatrix()
        box = new THREE.Box2()
        for (const p of points) {
          projected.copy(p).project(camera)
          box.expandByPoint(new THREE.Vector2(projected.x, projected.y))
        }
        tight = (box.max.y - box.min.y) / roomY / ((box.max.x - box.min.x) / roomX)
        distance *= THREE.MathUtils.clamp(Math.max((box.max.x - box.min.x) / roomX, (box.max.y - box.min.y) / roomY), 0.6, 1.6)
      }
      pose.position.copy(camera.position)
      pose.quaternion.copy(camera.quaternion)
      const centerX = (insets.left - insets.right) / width
      const centerY = (insets.bottom - insets.top) / height
      // Verschiebung im Bild: ndc = (p · clip) / w mit w = −z
      pose.shiftX = (box.min.x + box.max.x) / 2 - centerX
      pose.shiftY = (box.min.y + box.max.y) / 2 - centerY
      // Sobald die Höhe das Bild begrenzt, würde ein steilerer Blick das Gerät nur kleiner machen.
      if (tight >= 0.97) break
    }
  }

  private resize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    this.fitCamera(width, height)
  }
}
