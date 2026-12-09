import * as THREE from 'three'
import { Builder } from '../../../scene/batch.ts'
import { createEmojiTexture } from '../../../scene/gluehweinStand.ts'
import { createStreetLayout, STREET_SEED } from '../../../scene/houseSpec.ts'
import { col, SNOW } from '../../../scene/palette.ts'
import { createNightStreet, disposeScene } from '../chimney/nightStreet.ts'
import {
  buildBunny, buildLantern, buildLore, buildNest, buildPickaxe, buildReindeerSkeleton, createCrumbTexture,
  createGlowTexture, createSignTexture, LORE_LOAD_Y,
} from './art.ts'
import { cellsOf, COLS, colOf, HITS, KINDS, lightDistance, reachable, ROWS, rowOf } from './model.ts'
import type { Kind, Mine } from './model.ts'

export type Stage = 'intro' | 'play' | 'done'

export interface StollenCallbacks {
  onStage(stage: Stage): void
}

const HOUSE_DAY = 17

// ------------------------------------------------------------------ Unter Tage

/** Mitte von Feld (c, r): Spalten nebeneinander um x = 0, Zeile 0 direkt unter dem Gang (y = 0). */
const cellX = (c: number) => c - (COLS - 1) / 2
const cellY = (r: number) => -r - 0.5
/** Kuchen, der links, rechts und unten über das Spielfeld hinausgeht (nicht abbaubar). */
const FRAME_SIDE = 5
const FRAME_BOTTOM = 2
/** Hier parkt die Lore auf dem Gleisende links vom Spielfeld. */
const LORE_X = -5.35
const LORE_START_X = -17
const GALLERY_HEIGHT = 2.6
/** Ausschnitt im Spiel: Blickpunkt x, Kamera-Abstand, Höhe über dem Blickpunkt. */
const VIEW_X = -0.55
const VIEW_DISTANCE = 10.5
const VIEW_RISE = 1.8
const FOCUS_TOP = -1.2
const FOCUS_BOTTOM = -ROWS + 3.4

const COLOR: Record<Kind, string> = {
  sugar: '#f8f3ec',
  dough: '#eab979',
  peel: '#e6b373',
  almond: '#e8b676',
  raisin: '#e7b475',
  marzipan: '#f3df9f',
  bone: '#c08f58',
  floor: '#9a6a3e',
  burrow: '#eab979',
}
const FRAME_COLOR = '#d29d62'
const CRUST_COLOR = '#a8632c'
/** Helligkeit nach Entfernung zur Grubenlampe (siehe `lightDistance`). */
const BRIGHTNESS = [1, 0.8, 0.52, 0.34, 0.24]
const DARK = 0.18

/** Wie lange der Vorspann oben auf der Straße dauert (Sekunden). */
const SURFACE_TIME = 7.4
/** Oben im Garten: Mundloch links hinter dem Haus, Lore wartet rechts davon (x relativ zur Hausmitte). */
const SURFACE_MOUTH_X = -1.2
const SURFACE_LORE_X = 2.2

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const clamp01 = (t: number) => THREE.MathUtils.clamp(t, 0, 1)

/**
 * Versenkt alle Tannen (Instanzen) in einem Rechteck (Weltkoordinaten) im Boden – so entsteht
 * im Vorspann Platz für den Stolleneingang, ohne die echte Straße zu verändern.
 */
function clearForest(scene: THREE.Scene, area: { x0: number; x1: number; z0: number; z1: number }): void {
  scene.updateMatrixWorld(true)
  const local = new THREE.Matrix4()
  const world = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const sunk = new THREE.Matrix4().makeTranslation(0, -200, 0)
  scene.traverse((object) => {
    if (!(object instanceof THREE.InstancedMesh)) return
    let changed = false
    for (let i = 0; i < object.count; i++) {
      object.getMatrixAt(i, local)
      position.setFromMatrixPosition(world.multiplyMatrices(object.matrixWorld, local))
      if (position.x < area.x0 || position.x > area.x1 || position.z < area.z0 || position.z > area.z1 || position.y < -50) continue
      object.setMatrixAt(i, sunk)
      changed = true
    }
    if (changed) {
      object.instanceMatrix.needsUpdate = true
      object.computeBoundingSphere()
    }
  })
}

/** Kleiner, fester Zufall je Feld – damit Rosinen und Mandeln immer am selben Fleck stecken. */
function hash(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

interface Speck {
  cell: number
  matrix: THREE.Matrix4
  raisin: boolean
}

interface Crumb {
  position: THREE.Vector3
  velocity: THREE.Vector3
  spin: THREE.Vector3
  life: number
}

interface Flight {
  mesh: THREE.Mesh
  from: THREE.Vector3
  to: THREE.Vector3
  t: number
}

/**
 * Stollen-Bergbau in 3D. Vorspann: Blick auf Haus 17, über das Dach in den Garten dahinter,
 * wo das Mundloch des Stollens im Schneehügel liegt – mit der Lore hinein. Unter Tage steht man
 * vor dem Querschnitt eines riesigen Christstollens und gräbt sich Block für Block hinein.
 */
export class StollenScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera = new THREE.PerspectiveCamera(48, 4 / 3, 0.1, 400)
  private readonly canvas: HTMLCanvasElement
  private readonly fade: HTMLElement
  private readonly mine: () => Mine
  private readonly callbacks: StollenCallbacks
  private readonly observer: ResizeObserver
  private readonly time = { value: 0 }
  private readonly raycaster = new THREE.Raycaster()
  private readonly textures: THREE.Texture[] = []

  // Oberwelt (nur im Vorspann)
  private surface: THREE.Scene | null = null
  private surfaceLore: THREE.Mesh | null = null
  private depth = 4.2
  private roof = 8

  // Unter Tage
  private readonly world = new THREE.Scene()
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true })
  private readonly blocks: THREE.InstancedMesh
  private readonly frame: THREE.InstancedMesh
  private readonly specks: THREE.InstancedMesh
  private readonly speckList: Speck[] = []
  private readonly crumbs: THREE.InstancedMesh
  private readonly crumbList: Crumb[] = []
  private readonly lore = new THREE.Group()
  private readonly loreLoad: THREE.Mesh[] = []
  private readonly pickPivot = new THREE.Group()
  private readonly lamp = new THREE.PointLight('#ffd08f', 14, 8, 1.4)
  private readonly cursor: THREE.LineSegments
  private readonly bones = new THREE.Group()
  private readonly burrow = new THREE.Group()
  private readonly bunnyEars = new THREE.Group()
  private readonly snore: THREE.Sprite
  private readonly core = new THREE.Group()
  private readonly coreGlow: THREE.Sprite
  private readonly raisinGeometry = new THREE.SphereGeometry(1, 10, 8)
  private readonly raisinMaterial = new THREE.MeshLambertMaterial({ color: '#40202c' })
  private readonly flights: Flight[] = []
  private readonly shake = new Map<number, number>()

  private stage: Stage = 'intro'
  private stageTime = 0
  private frameId = 0
  private last = 0
  private disposed = false
  private light: number[] = []
  private focus = new THREE.Vector2(VIEW_X, FOCUS_TOP)
  private focusTarget = FOCUS_TOP
  private focusXTarget = VIEW_X
  private pan = 0
  private lampTarget = new THREE.Vector3(0, 0.5, 1.4)
  private swing = -1
  private swingAt = new THREE.Vector3()
  private landed = 0
  private coreTime = -1
  private earTwitch = -1
  private cursorCell: number | null = null
  private finishTime = 0

  constructor(canvas: HTMLCanvasElement, fade: HTMLElement, mine: () => Mine, callbacks: StollenCallbacks, skipIntro: boolean) {
    this.canvas = canvas
    this.fade = fade
    this.mine = mine
    this.callbacks = callbacks
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1))

    const crumb = createCrumbTexture()
    this.textures.push(crumb)
    const box = new THREE.BoxGeometry(0.98, 0.98, 1)
    this.blocks = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ map: crumb }), COLS * ROWS)
    const frameCount = (COLS + 2 * FRAME_SIDE) * (ROWS + FRAME_BOTTOM) - COLS * ROWS
    this.frame = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ map: crumb }), frameCount)
    this.specks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial(), 6 * COLS * ROWS)
    this.crumbs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 80)
    this.cursor = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.04)),
      new THREE.LineBasicMaterial({ color: '#ffd45e', transparent: true, opacity: 0.9 }),
    )
    this.snore = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture(createEmojiTexture('💤')), transparent: true, depthWrite: false }))
    this.coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.texture(createGlowTexture()), color: '#ffe7a6', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.buildWorld()

    if (skipIntro) this.startPlay()
    else this.buildSurface()

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
    this.refresh()
    this.frameId = requestAnimationFrame(this.tick)
    if (import.meta.env.DEV) Object.assign(window, { __stollen: this, __stollenAll: [...((window as { __stollenAll?: unknown[] }).__stollenAll ?? []), this] })
    queueMicrotask(() => {
      if (!this.disposed) this.callbacks.onStage(this.stage)
    })
  }

  // --------------------------------------------------------------- Steuerung

  skipIntro(): void {
    if (this.stage === 'intro') this.startPlay()
  }

  /** Was liegt unter dem Finger: ein Feld des Kuchens oder der Osterhase? */
  pick(clientX: number, clientY: number): { cell: number } | { bunny: true } | null {
    const rect = this.canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(pointer, this.camera)
    if (this.burrow.visible) {
      const sphere = new THREE.Sphere(new THREE.Vector3(cellX(1) + 0.3, cellY(11) - 0.2, 0.1), 0.95)
      if (this.raycaster.ray.intersectsSphere(sphere)) return { bunny: true }
    }
    const mine = this.mine()
    for (const hit of this.raycaster.intersectObject(this.blocks, false)) {
      const cell = hit.instanceId
      if (cell === undefined || !Number.isFinite(hit.distance)) continue
      // Ausgehöhlte Felder sind unsichtbar – durch sie hindurch zielt man auf die Rückwand.
      if (mine.open[cell] && (KINDS[cell] !== 'burrow' || mine.bunny)) continue
      return { cell }
    }
    return null
  }

  /** Feld unter dem Zeiger markieren (oder mit den Pfeiltasten wandern). */
  setCursor(cell: number | null): void {
    this.cursorCell = cell
  }

  get cursorAt(): number | null {
    return this.cursorCell
  }

  /** Die Ansicht mit dem Finger hoch- und runterschieben (Pixel). */
  panBy(pixels: number): void {
    const visible = 2 * VIEW_DISTANCE * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const dy = (pixels / Math.max(1, this.canvas.clientHeight)) * visible
    this.pan = THREE.MathUtils.clamp(this.focusTarget + this.pan + dy, FOCUS_BOTTOM, FOCUS_TOP) - this.focusTarget
  }

  /** Ein Schlag auf Feld `cell`: Hacke schwingen, Krümel fliegen lassen, ggf. Rosine einsammeln. */
  struck(cell: number, broke: boolean, raisin: boolean): void {
    const x = cellX(colOf(cell))
    const y = cellY(rowOf(cell))
    const core = KINDS[cell] === 'marzipan'
    this.swing = 0
    this.swingAt.set(x, y, 0.55)
    this.shake.set(cell, 0.25)
    this.spray(x, y, KINDS[cell], broke ? 14 : 6)
    this.focusTarget = THREE.MathUtils.clamp(y + 0.8, FOCUS_BOTTOM, FOCUS_TOP)
    this.focusXTarget = VIEW_X + (x - VIEW_X) * 0.35
    this.pan = 0
    this.lampTarget.set(x, y + 0.2, 1.5)
    if (raisin) {
      const mesh = new THREE.Mesh(this.raisinGeometry, this.raisinMaterial)
      mesh.scale.set(0.16, 0.11, 0.1)
      mesh.position.set(x, y, 0.6)
      this.world.add(mesh)
      const slot = this.loreLoad[Math.min(this.loreLoad.length - 1, this.landed + this.flights.length)]
      const to = slot.getWorldPosition(new THREE.Vector3())
      this.flights.push({ mesh, from: mesh.position.clone(), to, t: 0 })
    }
    if (core && broke) {
      this.coreTime = 0
      for (const i of cellsOf('marzipan')) this.spray(cellX(colOf(i)), cellY(rowOf(i)), 'marzipan', 10)
    }
    this.refresh()
  }

  /** Der Osterhase dreht im Schlaf die Ohren. */
  pokeBunny(): void {
    this.earTwitch = 0
  }

  /** Alles gefunden: Die Lampen gehen an, die Kamera tritt zurück und zeigt den ganzen Stollen. */
  finish(): void {
    if (this.stage === 'done') return
    this.stage = 'done'
    this.stageTime = 0
    this.finishTime = 0
    this.cursorCell = null
    this.refresh()
    this.callbacks.onStage('done')
  }

  /** Nach dem Wiederherstellen eines Spielstands: Lore füllen, Ansicht ans tiefste Loch. */
  restore(): void {
    const mine = this.mine()
    this.landed = Math.min(this.loreLoad.length, mine.raisins)
    let deepest = -1
    mine.open.forEach((open, i) => {
      if (open && KINDS[i] !== 'burrow' && rowOf(i) > deepest) deepest = rowOf(i)
    })
    if (deepest >= 0) this.focusTarget = THREE.MathUtils.clamp(cellY(deepest) + 0.8, FOCUS_BOTTOM, FOCUS_TOP)
    this.focus.y = this.focusTarget
    if (mine.marzipan) this.coreTime = 10
    this.refresh()
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.observer.disconnect()
    if (this.surface) disposeScene(this.surface)
    disposeScene(this.world)
    this.raisinGeometry.dispose()
    this.raisinMaterial.dispose()
    for (const texture of this.textures) texture.dispose()
    this.renderer.dispose()
  }

  // ------------------------------------------------------------------ Aufbau

  private texture<T extends THREE.Texture>(texture: T): T {
    this.textures.push(texture)
    return texture
  }

  /** Oberwelt: die nächtliche Straße, dahinter im Garten von Haus 17 das Mundloch des Stollens. */
  private buildSurface(): void {
    const { scene, home } = createNightStreet(HOUSE_DAY, this.time)
    const plot = createStreetLayout(STREET_SEED).plots.find((p) => p.spec.day === HOUSE_DAY)!
    this.depth = plot.spec.depth
    this.roof = home.height
    // Hinter dem Haus beginnt gleich der Wald. Für den Vorspann (nur in dieser Szene) wird dort
    // eine kleine Lichtung freigeräumt: Das Gleis läuft quer hinter dem Haus entlang (−x) und
    // verschwindet links in einem Schneehügel.
    clearForest(scene, { x0: -8.5, x1: 7.5, z0: -this.depth - 7.5, z1: -this.depth })
    const zr = this.railZ()
    const mouth = SURFACE_MOUTH_X

    const b = new Builder()
    const snow = col(SNOW)
    const wood = col('#7a5236')
    const woodDark = col('#54382a')
    const iron = col('#3a3d4e')
    // Hölzerner Türstock vor dem Mundloch
    for (const side of [-1, 1]) {
      b.box(mouth + 0.08, 1.1, zr + side * 0.92, 0.24, 2.2, 0.24, wood, { x: side * 0.05 })
      b.box(mouth + 0.08, 0.04, zr + side * 0.92, 0.36, 0.08, 0.36, woodDark)
    }
    b.box(mouth + 0.08, 2.3, zr, 0.3, 0.26, 2.4, wood)
    // Verschneite Wangen links und rechts, damit das Mundloch sauber im Hügel sitzt
    for (const side of [-1, 1]) b.box(mouth - 0.6, 1.0, zr + side * 1.2, 1.2, 2.0, 0.4, [col('#dfe6f8'), snow])
    b.box(mouth + 0.1, 2.47, zr, 0.4, 0.1, 2.5, snow)
    // Gleis aus dem Berg bis zum Prellbock
    const end = SURFACE_LORE_X + 1.6
    for (let x = mouth - 0.3; x < end; x += 0.5) b.box(x, 0.03, zr, 0.14, 0.06, 0.95, woodDark)
    for (const z of [-0.32, 0.32]) b.box((mouth - 0.3 + end) / 2, 0.08, zr + z, end - mouth + 0.3, 0.06, 0.06, iron)
    b.box(end + 0.05, 0.3, zr, 0.18, 0.18, 1.0, col('#c4463c'))
    for (const z of [-0.4, 0.4]) b.box(end + 0.05, 0.2, zr + z, 0.14, 0.4, 0.14, woodDark)
    // Ein paar Grubenhölzer, an die Hauswand gelehnt
    for (let k = 0; k < 4; k++) b.box(end - 0.4 - k * 0.22, 0.85, -this.depth - 0.18, 0.12, 1.8, 0.12, k % 2 ? wood : woodDark, { x: 0.18 })
    scene.add(new THREE.Mesh(b.batch.build('lit'), this.material))

    // Der Schneehügel, in den der Stollen führt
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshLambertMaterial({ color: '#eef2ff' }))
    hill.scale.set(3.6, 2.8, 2.1)
    hill.position.set(mouth - 3.6, -0.35, zr - 0.2)
    scene.add(hill)
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.15), new THREE.MeshBasicMaterial({ color: '#0b0705' }))
    hole.rotation.y = Math.PI / 2
    hole.position.set(mouth, 1.07, zr)
    scene.add(hole)

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.53),
      new THREE.MeshLambertMaterial({ map: this.texture(createSignTexture('Stollen 17')) }),
    )
    sign.rotation.set(0, Math.PI / 2, 0)
    sign.position.set(mouth + 0.13, 2.82, zr)
    scene.add(sign)

    const lantern = new THREE.Mesh(buildLantern(), this.material)
    lantern.position.set(mouth + 0.3, 2.15, zr + 0.98)
    scene.add(lantern)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture(createGlowTexture()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    glow.position.set(mouth + 0.32, 1.88, zr + 0.98)
    glow.scale.setScalar(1.1)
    scene.add(glow)
    const light = new THREE.PointLight('#ffc977', 8, 9, 1.4)
    light.position.set(mouth + 0.7, 1.85, zr + 0.6)
    scene.add(light)

    const lore = new THREE.Mesh(buildLore(), this.material)
    lore.position.set(SURFACE_LORE_X, 0.05, zr)
    scene.add(lore)
    this.surfaceLore = lore
    this.surface = scene
  }

  /** Unter Tage: der Stollenquerschnitt, darüber der Gang mit Schienen, Lore und Laternen. */
  private buildWorld(): void {
    const scene = this.world
    scene.background = new THREE.Color('#0e0907')
    scene.fog = new THREE.Fog('#0e0907', 13, 32)
    scene.add(new THREE.HemisphereLight('#ffe2b8', '#2a1a10', 1.15))
    scene.add(this.lamp)

    // Die abbaubaren Blöcke
    this.blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < COLS * ROWS; i++) this.blocks.setColorAt(i, new THREE.Color(COLOR[KINDS[i]]))
    scene.add(this.blocks)

    // Kuchen rundherum (nicht abbaubar)
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    let n = 0
    for (let r = 0; r < ROWS + FRAME_BOTTOM; r++) {
      for (let c = -FRAME_SIDE; c < COLS + FRAME_SIDE; c++) {
        if (c >= 0 && c < COLS && r < ROWS) continue
        matrix.makeTranslation(cellX(c), cellY(r), 0)
        this.frame.setMatrixAt(n, matrix)
        const edge = Math.max(-c, c - COLS + 1, r - ROWS + 1)
        if (r === 0) color.set(COLOR.sugar)
        else if (r >= ROWS + FRAME_BOTTOM - 1) color.set(CRUST_COLOR)
        else color.set(FRAME_COLOR)
        color.multiplyScalar(r === 0 ? 0.62 : THREE.MathUtils.lerp(0.3, 0.16, clamp01((edge - 1) / FRAME_SIDE)))
        this.frame.setColorAt(n, color)
        n++
      }
    }
    scene.add(this.frame)

    // Rückwand hinter gegrabenen Löchern: tieferer Teig
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS, ROWS),
      new THREE.MeshLambertMaterial({ map: this.texture(createCrumbTexture()), color: '#9c6a3a' }),
    )
    ;(back.material.map as THREE.Texture).repeat.set(COLS / 2, ROWS / 2)
    back.position.set(0, -ROWS / 2, -0.5)
    scene.add(back)

    // Einschlüsse: Rosinen, Zitronat, Mandeln
    for (let i = 0; i < KINDS.length; i++) this.addSpecks(i)
    this.specks.count = this.speckList.length
    for (let s = 0; s < this.speckList.length; s++) this.specks.setMatrixAt(s, this.speckList[s].matrix)
    this.specks.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(this.specks)

    this.crumbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.crumbs.count = 0
    scene.add(this.crumbs)

    this.buildGallery()
    this.buildBones()
    this.buildBurrow()
    this.buildCore()

    // Spitzhacke: Drehpunkt am Griffende
    const pick = new THREE.Mesh(buildPickaxe(), this.material)
    pick.position.y = 0.75
    this.pickPivot.add(pick)
    this.pickPivot.visible = false
    scene.add(this.pickPivot)

    this.cursor.visible = false
    scene.add(this.cursor)
  }

  private addSpecks(i: number): void {
    const kind = KINDS[i]
    const x = cellX(colOf(i))
    const y = cellY(rowOf(i))
    const add = (dx: number, dy: number, sx: number, sy: number, rot: number, hex: string, raisin = false) => {
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x + dx, y + dy, 0.49),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rot)),
        new THREE.Vector3(sx, sy, Math.min(sx, sy) * 0.7),
      )
      this.specks.setColorAt(this.speckList.length, new THREE.Color(hex))
      this.speckList.push({ cell: i, matrix, raisin })
    }
    const h = (salt: number) => hash(i, salt)
    if (kind === 'raisin') {
      add((h(1) - 0.5) * 0.3, (h(2) - 0.5) * 0.3, 0.2, 0.13, h(3) * 3, '#3e1e2b', true)
      add((h(4) - 0.5) * 0.6, (h(5) - 0.5) * 0.6, 0.09, 0.07, h(6) * 3, '#57293a', true)
    } else if (kind === 'peel') {
      for (let k = 0; k < 4; k++) add((h(k + 1) - 0.5) * 0.7, (h(k + 7) - 0.5) * 0.7, 0.1, 0.08, h(k + 3) * 3, k % 2 ? '#7fae4a' : '#e8892e')
    } else if (kind === 'almond') {
      add((h(1) - 0.5) * 0.3, (h(2) - 0.5) * 0.3, 0.22, 0.11, h(3) * 3, '#f4e4c0')
      add((h(4) - 0.5) * 0.6, (h(5) - 0.5) * 0.6, 0.16, 0.08, h(6) * 3, '#efd9ad')
    } else if (kind === 'dough' && h(9) < 0.35) {
      // Ab und zu ein kleines Stück Orangeat im Teig – nur Deko
      add((h(1) - 0.5) * 0.7, (h(2) - 0.5) * 0.7, 0.06, 0.05, h(3) * 3, '#e8892e')
    } else if (kind === 'sugar') {
      add((h(1) - 0.5) * 0.7, 0.36, 0.16, 0.06, 0, '#ffffff')
    }
  }

  private buildGallery(): void {
    const scene = this.world
    const b = new Builder()
    const rock = col('#4a3426')
    const earth = col('#33241a')
    const wood = col('#7a5236')
    const woodDark = col('#54382a')
    const iron = col('#3a3d4e')
    const left = -20
    const right = cellX(COLS + FRAME_SIDE) + 0.5
    // Rückwand und Decke des Gangs
    b.box((left + right) / 2, GALLERY_HEIGHT / 2, -0.55, right - left, GALLERY_HEIGHT, 0.1, [col('#3e2b20'), rock])
    b.box((left + right) / 2, GALLERY_HEIGHT + 0.6, 0, right - left, 1.2, 1.2, earth)
    // Stempel und Kappen
    for (let x = left + 1; x < right; x += 3.4) {
      b.box(x, GALLERY_HEIGHT / 2, -0.38, 0.2, GALLERY_HEIGHT, 0.2, wood)
      b.box(x, GALLERY_HEIGHT - 0.1, 0, 0.24, 0.2, 1.1, woodDark)
    }
    b.box((left + right) / 2, GALLERY_HEIGHT - 0.06, 0.42, right - left, 0.16, 0.16, woodDark)
    // Gleis bis zum Prellbock links vom Kuchen
    const end = LORE_X + 0.75
    for (let x = left; x < end; x += 0.55) b.box(x, 0.03, 0, 0.13, 0.06, 0.92, woodDark)
    for (const z of [-0.3, 0.3]) b.box((left + end) / 2, 0.09, z, end - left, 0.06, 0.06, iron)
    b.box(end + 0.05, 0.32, 0, 0.18, 0.18, 0.9, col('#c4463c'))
    for (const z of [-0.32, 0.32]) b.box(end + 0.05, 0.2, z, 0.14, 0.4, 0.14, woodDark)
    scene.add(new THREE.Mesh(b.batch.build('lit'), this.material))

    // Laternen am Längsbalken
    const glowTexture = this.texture(createGlowTexture())
    const lanternGeometry = buildLantern()
    for (const [x, lit] of [[-12, false], [-6.6, true], [-1.6, false], [2.6, true], [7.4, false]] as const) {
      const lantern = new THREE.Mesh(lanternGeometry, this.material)
      lantern.position.set(x, GALLERY_HEIGHT - 0.14, 0.42)
      scene.add(lantern)
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
      glow.position.set(x, GALLERY_HEIGHT - 0.42, 0.46)
      glow.scale.setScalar(1.3)
      scene.add(glow)
      if (lit) {
        const light = new THREE.PointLight('#ffc977', 7, 7, 1.5)
        light.position.set(x, GALLERY_HEIGHT - 0.6, 1.0)
        scene.add(light)
      }
    }

    // Die Lore mit Platz für die Rosinen
    const lore = new THREE.Mesh(buildLore(), this.material)
    this.lore.add(lore)
    for (let k = 0; k < 12; k++) {
      const raisin = new THREE.Mesh(this.raisinGeometry, this.raisinMaterial)
      const layer = Math.floor(k / 6)
      const slot = k % 6
      raisin.position.set(-0.32 + (slot % 3) * 0.32 + layer * 0.12, LORE_LOAD_Y - 0.2 + layer * 0.11, (Math.floor(slot / 3) - 0.5) * 0.3)
      raisin.scale.set(0.17, 0.11, 0.12)
      raisin.rotation.set(hash(k, 1) * 3, hash(k, 2) * 3, hash(k, 3) * 3)
      raisin.visible = false
      this.lore.add(raisin)
      this.loreLoad.push(raisin)
    }
    this.lore.position.set(LORE_X, 0.06, 0)
    scene.add(this.lore)
  }

  private buildBones(): void {
    const cells = cellsOf('bone')
    const cx = cells.reduce((s, i) => s + cellX(colOf(i)), 0) / cells.length
    const cy = cells.reduce((s, i) => s + cellY(rowOf(i)), 0) / cells.length
    const skeleton = new THREE.Mesh(buildReindeerSkeleton(), this.material)
    skeleton.scale.setScalar(0.78)
    skeleton.position.set(cx - 0.2, cy - 0.05, 0.52)
    skeleton.rotation.z = -0.06
    this.bones.add(skeleton)
    this.bones.visible = false
    this.world.add(this.bones)
  }

  private buildBurrow(): void {
    const cells = cellsOf('burrow')
    const cx = cells.reduce((s, i) => s + cellX(colOf(i)), 0) / cells.length
    const bottom = Math.min(...cells.map((i) => cellY(rowOf(i)))) - 0.5
    const cols = new Set(cells.map(colOf)).size
    const rows = new Set(cells.map(rowOf)).size
    // Erdige Höhle hinter dem Teig
    const cave = new THREE.Mesh(
      new THREE.PlaneGeometry(cols, rows),
      new THREE.MeshLambertMaterial({ map: this.texture(createCrumbTexture()), color: '#a0714a' }),
    )
    cave.position.set(cx, bottom + rows / 2, -0.47)
    this.burrow.add(cave)
    const nest = new THREE.Mesh(buildNest(), this.material)
    nest.position.set(cx, bottom, 0)
    nest.scale.setScalar(1.15)
    this.burrow.add(nest)
    const { body, ears } = buildBunny()
    const bunny = new THREE.Group()
    bunny.add(new THREE.Mesh(body, this.material))
    this.bunnyEars.add(new THREE.Mesh(ears, this.material))
    this.bunnyEars.position.set(0.3, 0.44, 0.02)
    bunny.add(this.bunnyEars)
    bunny.position.set(cx + 0.2, bottom + 0.02, 0.05)
    bunny.scale.setScalar(1.5)
    // Ein Teelicht im Bau, damit man den Hasen auch im Dunkeln sieht
    const candle = new THREE.PointLight('#ffc27a', 3, 3.5, 1.6)
    candle.position.set(cx - 1.1, bottom + 0.9, 0.6)
    this.burrow.add(candle)
    bunny.name = 'bunny'
    this.burrow.add(bunny)
    this.snore.scale.setScalar(0.4)
    this.burrow.add(this.snore)
    this.burrow.visible = false
    this.world.add(this.burrow)
  }

  private buildCore(): void {
    const cells = cellsOf('marzipan')
    const cx = cells.reduce((s, i) => s + cellX(colOf(i)), 0) / cells.length
    const cy = cells.reduce((s, i) => s + cellY(rowOf(i)), 0) / cells.length
    const b = new Builder()
    b.cylinder(0, 0, 0, 0.5, 0.5, 2.3, 24, [col('#e9cf86'), col('#f8e8b8')], { z: Math.PI / 2 })
    b.cylinder(1.16, 0, 0, 0.46, 0.46, 0.04, 24, col('#f1d98f'), { z: Math.PI / 2 })
    b.cylinder(-1.16, 0, 0, 0.46, 0.46, 0.04, 24, col('#f1d98f'), { z: Math.PI / 2 })
    const roll = new THREE.Mesh(b.batch.build('lit'), this.material)
    this.core.add(roll)
    this.coreGlow.scale.setScalar(4)
    this.coreGlow.position.z = -0.3
    this.core.add(this.coreGlow)
    this.core.position.set(cx, cy, 0)
    this.core.visible = false
    this.world.add(this.core)
  }

  // ----------------------------------------------------------- Spielablauf

  private startPlay(): void {
    this.stage = 'play'
    this.stageTime = 0
    this.fade.style.opacity = '0'
    if (this.surface) {
      disposeScene(this.surface)
      this.surface = null
      this.surfaceLore = null
    }
    this.lore.position.x = LORE_X
    this.callbacks.onStage('play')
  }

  /** Farben, Sichtbarkeit und Licht nach dem aktuellen Stand neu setzen. */
  private refresh(): void {
    const mine = this.mine()
    const reach = reachable(mine)
    this.light = lightDistance(mine, reach)
    const done = this.stage === 'done'
    const color = new THREE.Color()
    for (let i = 0; i < KINDS.length; i++) {
      const kind = KINDS[i]
      const d = this.light[i]
      const brightness = done ? 0.95 : d < BRIGHTNESS.length ? BRIGHTNESS[d] : DARK
      // Der Bau sieht wie Teig aus, solange man ihn nicht gefunden hat.
      color.set(COLOR[kind]).multiplyScalar(brightness)
      this.blocks.setColorAt(i, color)
      this.blockMatrix(i, 0)
    }
    this.blocks.instanceMatrix.needsUpdate = true
    if (this.blocks.instanceColor) this.blocks.instanceColor.needsUpdate = true

    const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
    this.speckList.forEach((speck, s) => {
      const visible = !mine.open[speck.cell] && (!speck.raisin || done || this.light[speck.cell] <= 2)
      this.specks.setMatrixAt(s, visible ? speck.matrix : hidden)
    })
    this.specks.instanceMatrix.needsUpdate = true

    this.bones.visible = mine.bones || done
    this.burrow.visible = mine.bunny
    if (mine.marzipan) this.core.visible = true
  }

  private blockMatrix(i: number, wobble: number): void {
    const mine = this.mine()
    const matrix = new THREE.Matrix4()
    if (mine.open[i] && (KINDS[i] !== 'burrow' || mine.bunny)) {
      matrix.makeScale(0, 0, 0)
    } else {
      const kind = KINDS[i]
      const damage = kind === 'marzipan' ? mine.coreHits / HITS.marzipan : kind === 'burrow' || HITS[kind] === Infinity ? 0 : mine.hits[i] / HITS[kind]
      const s = 1 - damage * 0.12
      matrix.compose(
        new THREE.Vector3(cellX(colOf(i)) + wobble * 0.06, cellY(rowOf(i)), damage * -0.06),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, damage * 0.08 * (hash(i, 4) - 0.5) + wobble * 0.05)),
        new THREE.Vector3(s, s, 1),
      )
    }
    this.blocks.setMatrixAt(i, matrix)
  }

  private spray(x: number, y: number, kind: Kind, count: number): void {
    for (let k = 0; k < count; k++) {
      if (this.crumbList.length >= 80) this.crumbList.shift()
      this.crumbList.push({
        position: new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, 0.55),
        velocity: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5 + 0.5, Math.random() * 2 + 0.6),
        spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0),
        life: 0.7 + Math.random() * 0.4,
      })
      this.crumbs.setColorAt(this.crumbList.length - 1, new THREE.Color(COLOR[kind]))
    }
    if (this.crumbs.instanceColor) this.crumbs.instanceColor.needsUpdate = true
  }

  // ------------------------------------------------------------ Bild für Bild

  private readonly tick = (now: number): void => {
    if (this.disposed) return
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60
    this.last = now
    this.time.value += dt
    this.stageTime += dt

    if (this.stage === 'intro') this.updateIntro()
    else if (this.stage === 'play') this.updatePlay(dt)
    else this.updateDone(dt)

    this.updateEffects(dt)
    this.renderer.render(this.surface && this.stage === 'intro' && this.stageTime < SURFACE_TIME ? this.surface : this.world, this.camera)
    this.frameId = requestAnimationFrame(this.tick)
  }

  private updateIntro(): void {
    const t = this.stageTime
    if (t < SURFACE_TIME && this.surface) {
      this.updateSurface(t)
      return
    }
    // Unter Tage: Die Lore rollt den Gang entlang bis ans Gleisende, dann tritt die Kamera zurück.
    const u = t - SURFACE_TIME
    this.fade.style.opacity = String(1 - clamp01(u / 0.8))
    const ride = easeOutCubic(clamp01(u / 2.6))
    this.lore.position.x = THREE.MathUtils.lerp(LORE_START_X, LORE_X, ride)
    const follow = new THREE.Vector3(this.lore.position.x - 2.6, 1.5, 2.6)
    const followLook = new THREE.Vector3(this.lore.position.x + 3, 0.6, 0)
    const k = easeInOut(clamp01((u - 1.9) / 1.6))
    const play = this.viewPosition(FOCUS_TOP)
    const position = follow.lerp(play.position, k)
    const look = followLook.lerp(play.look, k)
    this.camera.position.copy(position)
    this.camera.lookAt(look)
    if (u > 3.6) this.startPlay()
  }

  /** Vorspann oben: Haus 17 von vorn, übers Dach in den Garten, mit der Lore hinein in den Berg. */
  private updateSurface(t: number): void {
    const back = -this.depth
    const zr = this.railZ()
    const h = this.roof
    const seat = new THREE.Vector3(SURFACE_LORE_X + 2.1, 1.75, zr)
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3.0, 13),
      new THREE.Vector3(1.0, h + 2.6, 2.5),
      new THREE.Vector3(3.6, h + 1.2, back - 2.4),
      seat,
    ])
    const looks = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.4, 0),
      new THREE.Vector3(0, h - 0.4, back - 6),
      new THREE.Vector3(SURFACE_MOUTH_X - 0.5, 1.2, zr),
      new THREE.Vector3(SURFACE_MOUTH_X - 2, 0.95, zr),
    ])
    const fly = easeInOut(clamp01((t - 0.9) / 3.8))
    const ride = clamp01((t - 5.1) / (SURFACE_TIME - 5.1)) ** 2
    const position = path.getPoint(fly)
    const look = looks.getPoint(fly)
    // Einsteigen und losrollen – hinein in den Hügel
    const travel = ride * (SURFACE_LORE_X - SURFACE_MOUTH_X + 2.4)
    position.x -= travel
    look.x -= travel
    position.y -= ride * 0.7
    if (this.surfaceLore) this.surfaceLore.position.x = SURFACE_LORE_X - travel
    this.camera.position.copy(position)
    this.camera.lookAt(look)
    this.fade.style.opacity = String(clamp01((t - (SURFACE_TIME - 0.7)) / 0.6))
  }

  /** Das Gleis hinter dem Haus: mittig zwischen Rückwand und Waldrand. */
  private railZ(): number {
    return -this.depth - 2.1
  }

  private viewPosition(focusY: number, focusX = VIEW_X): { position: THREE.Vector3; look: THREE.Vector3 } {
    return {
      position: new THREE.Vector3(focusX, focusY + VIEW_RISE, VIEW_DISTANCE),
      look: new THREE.Vector3(focusX, focusY, 0),
    }
  }

  private updatePlay(dt: number): void {
    const target = THREE.MathUtils.clamp(this.focusTarget + this.pan, FOCUS_BOTTOM, FOCUS_TOP)
    this.focus.y += (target - this.focus.y) * Math.min(1, dt * 5)
    this.focus.x += (this.focusXTarget - this.focus.x) * Math.min(1, dt * 3)
    const view = this.viewPosition(this.focus.y, this.focus.x)
    this.camera.position.copy(view.position)
    this.camera.lookAt(view.look)
    this.lamp.position.lerp(this.lampTarget, Math.min(1, dt * 6))

    this.cursor.visible = this.cursorCell !== null
    if (this.cursorCell !== null) {
      const c = this.cursorCell
      this.cursor.position.set(cellX(colOf(c)), cellY(rowOf(c)), 0)
      const open = this.mine().open[c] && (KINDS[c] !== 'burrow' || this.mine().bunny)
      ;(this.cursor.material as THREE.LineBasicMaterial).opacity = open ? 0.25 : 0.55 + Math.sin(this.time.value * 6) * 0.3
    }
  }

  private updateDone(dt: number): void {
    this.finishTime += dt
    const k = easeInOut(clamp01(this.finishTime / 3.2))
    const from = this.viewPosition(this.focus.y, this.focus.x)
    const position = from.position.lerp(new THREE.Vector3(VIEW_X, -ROWS / 2 + 1.2, 26), k)
    const look = from.look.lerp(new THREE.Vector3(VIEW_X, -ROWS / 2 + 0.6, 0), k)
    this.camera.position.copy(position)
    this.camera.lookAt(look)
    const fog = this.world.fog as THREE.Fog
    fog.far = THREE.MathUtils.lerp(32, 70, k)
    fog.near = THREE.MathUtils.lerp(13, 40, k)
    this.lamp.intensity = THREE.MathUtils.lerp(14, 0, k)
    this.cursor.visible = false
  }

  private updateEffects(dt: number): void {
    const t = this.time.value

    // Spitzhacke: ausholen, zuschlagen, zurück
    if (this.swing >= 0) {
      this.swing += dt
      const s = this.swing
      const strike = s < 0.11 ? easeInOut(s / 0.11) : s < 0.17 ? 1 : 1 - easeInOut(clamp01((s - 0.17) / 0.22))
      this.pickPivot.visible = s < 1.4
      this.pickPivot.position.set(this.swingAt.x + 0.58, this.swingAt.y - 0.5, 0.95)
      this.pickPivot.rotation.z = THREE.MathUtils.lerp(-0.25, 0.75, strike)
      this.pickPivot.rotation.y = -0.35
      if (s >= 1.4) this.swing = -1
    }

    // Wackeln getroffener Blöcke
    if (this.shake.size) {
      for (const [cell, left] of this.shake) {
        const rest = left - dt
        this.blockMatrix(cell, rest > 0 ? Math.sin(rest * 70) * rest * 4 : 0)
        if (rest > 0) this.shake.set(cell, rest)
        else this.shake.delete(cell)
      }
      this.blocks.instanceMatrix.needsUpdate = true
    }

    // Krümel
    const matrix = new THREE.Matrix4()
    const quaternion = new THREE.Quaternion()
    const euler = new THREE.Euler()
    for (let k = this.crumbList.length - 1; k >= 0; k--) {
      const crumb = this.crumbList[k]
      crumb.life -= dt
      if (crumb.life <= 0) {
        this.crumbList.splice(k, 1)
        continue
      }
      crumb.velocity.y -= 9 * dt
      crumb.position.addScaledVector(crumb.velocity, dt)
    }
    this.crumbList.forEach((crumb, k) => {
      euler.set(crumb.spin.x * crumb.life, crumb.spin.y * crumb.life, 0)
      const size = 0.09 * Math.min(1, crumb.life * 3)
      matrix.compose(crumb.position, quaternion.setFromEuler(euler), new THREE.Vector3(size, size, size))
      this.crumbs.setMatrixAt(k, matrix)
    })
    this.crumbs.count = this.crumbList.length
    this.crumbs.instanceMatrix.needsUpdate = true

    // Rosinen fliegen in die Lore
    for (let k = this.flights.length - 1; k >= 0; k--) {
      const flight = this.flights[k]
      flight.t += dt / 0.9
      const u = clamp01(flight.t)
      const p = flight.mesh.position.lerpVectors(flight.from, flight.to, easeInOut(u))
      p.y += Math.sin(u * Math.PI) * 1.6
      p.z += Math.sin(u * Math.PI) * 0.8
      flight.mesh.rotation.z += dt * 12
      if (flight.t >= 1) {
        this.world.remove(flight.mesh)
        this.flights.splice(k, 1)
        this.landed++
      }
    }
    this.loreLoad.forEach((raisin, k) => {
      raisin.visible = k < this.landed
    })

    // Der Marzipankern: auftauchen, leuchten, schweben
    if (this.coreTime >= 0) {
      this.coreTime += dt
      const grow = easeOutBack(clamp01(this.coreTime / 0.8))
      this.core.visible = true
      this.core.scale.setScalar(Math.max(0.01, grow))
      this.core.position.z = 0.3 + Math.sin(t * 1.6) * 0.06
      this.core.rotation.x = Math.sin(t * 0.9) * 0.12
      this.coreGlow.material.opacity = 0.55 + Math.sin(t * 3) * 0.2
    }

    // Der schlafende Osterhase: atmen, schnarchen, Ohren zucken
    if (this.burrow.visible) {
      const bunny = this.burrow.getObjectByName('bunny')
      if (bunny) bunny.scale.set(1.5, 1.5 + Math.sin(t * 1.8) * 0.06, 1.5)
      const phase = (t * 0.45) % 1
      this.snore.position.set(bunny ? bunny.position.x + 0.7 + phase * 0.4 : 0, (bunny?.position.y ?? 0) + 1.0 + phase * 0.6, 0.4)
      this.snore.material.opacity = Math.sin(phase * Math.PI)
      this.snore.scale.setScalar(0.25 + phase * 0.25)
      let twitch = 0
      if (this.earTwitch >= 0) {
        this.earTwitch += dt
        twitch = Math.sin(this.earTwitch * 30) * Math.max(0, 1 - this.earTwitch / 0.8) * 0.4
        if (this.earTwitch > 0.8) this.earTwitch = -1
      }
      this.bunnyEars.rotation.z = Math.sin(t * 0.7) * 0.03 + twitch
    }
  }

  private resize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }
}
