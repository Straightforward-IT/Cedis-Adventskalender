import * as THREE from 'three'
import { GATE_DAY, SKI_HOUSE_DAY, TREE_PLACE } from '../lib/places.ts'
import { Builder } from './batch.ts'
import {
  approachThroughGap,
  aerialPose,
  blendPoses,
  computePose,
  spotPose,
  createPose,
  endTurn,
  gateStopX,
  maxPanX,
  minPanX,
  treeStopX,
  visibleWidth,
} from './cameraRig.ts'
import type { Entrance, OverviewShot, StreetEnd } from './cameraRig.ts'
import { FlyCamera } from './flyCamera.ts'
import { arrivalPose, createArrivalPath } from './arrival.ts'
import { createCakeConveyor } from './cakeConveyor.ts'
import { buildBalconyCat } from './cat.ts'
import type { CakeConveyor } from './cakeConveyor.ts'
import { buildEaselFrame, createPicture, loadSvgTexture } from './easel.ts'
import { buildPeekingElf } from './elf.ts'
import { PEEKING_ELF_GEAR, createElfGear } from './elfGear.ts'
import type { ElfGear } from './elfGear.ts'
import { createChimneyFlames, createFireplaceWindow } from './fireplace.ts'
import type { ChimneyFlames, Fireplace } from './fireplace.ts'
import { buildGingerbreadHouse, GINGER_SCALE } from './gingerbreadHouse.ts'
import type { GingerbreadDesign } from './gingerbreadHouse.ts'
import { buildGableReindeer } from './reindeer.ts'
import { createMeadowHerd } from './meadowReindeer.ts'
import type { MeadowHerd } from './meadowReindeer.ts'
import { buildLightChain } from './lightChain.ts'
import { createGluehweinStand, GLUEHWEIN_STAND_Z, standOffset } from './gluehweinStand.ts'
import { buildEntrancePresents } from './presentStacks.ts'
import { HoopShot } from './hoopShot.ts'
import { createSantaWindows } from './santaWindows.ts'
import { createFrostedWindows } from './frostedWindows.ts'
import type { FrostedWindows } from './frostedWindows.ts'
import { createPaperSnowflakes } from './paperSnowflakes.ts'
import { createSnowGlobe } from './snowGlobe.ts'
import { createStollenWindow } from './stollenWindow.ts'
import { createBarberPole } from './barberPole.ts'
import type { BarberPole } from './barberPole.ts'
import { createPinballMachine } from './pinballMachine.ts'
import type { PinballMachine } from './pinballMachine.ts'
import { createOpeningBanner } from './openingBanner.ts'
import type { OpeningBanner } from './openingBanner.ts'
import { createMailbox } from './mailbox.ts'
import type { Mailbox } from './mailbox.ts'
import type { StollenWindow } from './stollenWindow.ts'
import type { StreetSnowGlobe } from './snowGlobe.ts'
import type { Shop, ShopItem } from '../lib/shop.ts'
import { listenShake, requestMotion } from '../lib/shake.ts'
import type { PaperSnowflakes } from './paperSnowflakes.ts'
import type { SantaWindows } from './santaWindows.ts'
import { buildHoop, GARAGE_PLAQUE } from './garage.ts'
import { buildSleighWithSanta } from './sleigh.ts'
import { buildSquirrel } from './squirrel.ts'
import { SquirrelQueue } from './squirrelQueue.ts'
import { GateLock } from './gateLock.ts'
import { createKeyEnvironment } from './goldenKey.ts'
import { createEnvironment, streetLanternXs } from './environment.ts'
import type { Environment } from './environment.ts'
import { GATE_FOCUS, GATE_HEIGHT, GATE_WIDTH, buildGate } from './gate.ts'
import { buildHouse } from './houseBuilder.ts'
import { createMarket } from './market.ts'
import { NameTags } from './nameTags.ts'
import type { InspectAction, InspectButton } from './market.ts'
import type { Market } from './market.ts'
import type { BoardStats } from './textures.ts'
import { MARKET_LOOP, MARKET_WALK_RADIUS, adjacentShopWalk, marketAngle, nearestShopWalk, stationLabel } from './marketLayout.ts'
import type { HouseAnchors, ShowcaseWindow } from './houseBuilder.ts'
import {
  DOOR_HEIGHT,
  DOOR_WIDTH,
  GARAGE_AFTER_DAY,
  GROUND_FLOOR,
  STREET_SEED,
  UPPER_FLOOR,
  columnX,
  createStreetLayout,
  ridgeHeight,
} from './houseSpec.ts'
import type { Plot, StreetLayout } from './houseSpec.ts'
import { attachGestures } from './input.ts'
import { createGlowMaterial, createSolidMaterial, SNOW_DEPTH, SNOW_REFILL, SNOW_THAW, STRING_LIGHTS, STRINGS_OFF, STRINGS_ON } from './materials.ts'
import type { TimeUniform } from './materials.ts'
import { SKY, col } from './palette.ts'
import { createSmoke, createSnowfall, createSnowLift } from './particles.ts'
import type { Smoke, SnowLift, Snowfall } from './particles.ts'
import { PHOTO_RADIUS, haloOf } from './props.ts'
import { createSkiHalfpipe } from './skiHalfpipe.ts'
import { createSky } from './sky.ts'
import type { Sky } from './sky.ts'
import {
  createDoorLightTexture,
  createNumberAtlas,
  createSoftEdgeTexture,
  createSparkleTexture,
  loadPhotoTexture,
} from './textures.ts'
import type { NumberAtlas, WishNote } from './textures.ts'
import { ROAD_CENTER_Z, SIGN_HALF_WIDTH, SIGN_Z, TREE_HEIGHT, TREE_Z } from './world.ts'

export interface HouseState {
  /** Bewohnt: Die Fenster leuchten, die Lichterketten funkeln, der Schornstein raucht. */
  awake: boolean
  /** Mit dem QR-Schlüssel aufgeschlossen: Die Tür bleibt offen und der Eingang leuchtet. */
  opened: boolean
  /** Ein Stern schwebt über dem Haus: Hier gibt es heute etwas zu entdecken. */
  marked: boolean
}

/** −1 = Blick zurück zum Anfang der Straße, 0 = geradeaus, 1 = Blick die Straße entlang zum Baum. */
export type LookDirection = -1 | 0 | 1

export interface StreetSceneOptions {
  canvas: HTMLCanvasElement
  /** Ein Haus (1–23) oder das Tor (24) wurde angetippt. */
  onHouseTap(day: number): void
  /** Tippen oder Wischen neben das gerade angeflogene Ziel. */
  onBackgroundTap(): void
  /** Wo die Kamera gerade steht: vor einem Tag (1–24) oder – als `TREE_PLACE` – vor dem Weihnachtsbaum. */
  onPlaceChange(place: number): void
  onLookChange(direction: LookDirection): void
  onInteract(): void
  /** Ein Eichhörnchen auf der Straße wurde mit einem Schneeball getroffen. */
  onSquirrelHit?(): void
  /** Die Kamera zoomt auf ein Objekt (mit dessen Namen) – oder wieder zurück (null). */
  /** Was gerade herangeholt ist (null: nichts) – samt den Knöpfen, die es anbietet. */
  /** `nameKey`: Unter diesem Schlüssel speichert man einen eigenen Namen für das Tier (null: nicht benennbar). */
  onInspectChange?(inspect: { label: string; speech: boolean; nameKey: string | null; actions: InspectButton[] } | null): void
  /** Auf dem Weihnachtsmarkt: vor welcher Bude man gerade steht (null: am Baum oder dazwischen). */
  onMarketSpotChange?(label: string | null): void
  /** Auf dem Markt: Schaut die Kamera gerade zum Baum (true) oder hinaus zu den Buden? */
  onMarketViewChange?(towardTree: boolean): void
  /** Auf dem Markt etwas kaufen – liefert, ob die Münzen gereicht haben. */
  onBuy?(item: ShopItem, color: number): boolean
  /** An der Wechselstube: alle getroffenen Eichhörnchen eintauschen. */
  onExchange?(): void
  /** Am Briefkasten: „Wunschzettel schreiben“ gedrückt. */
  onWriteWish?(): void
  /** Am Wunschbrett: „Alle Wunschzettel lesen“ gedrückt. */
  onReadWishes?(): void
}

/** So weit hebt sich die Kamera für den Blick auf den Mond – über alle Dächer hinweg. */
const MOON_LIFT = new THREE.Vector3(0, 14, 3)
/** Luft links neben dem Straßenschild, wenn die Kamera ganz am Anfang steht. */
const SIGN_MARGIN = 0.35
/** Easter Egg nach Santa Bibber: So lange braucht der Schlitten quer übers Bild – und so lange wartet er, bis man sich umgedreht hat. */
const FLYBY_SECONDS = 4.6
const FLYBY_DELAY = 0.7
/** Flugbahn: so weit hinter dem Baum und so hoch über seiner Spitze. */
const FLYBY_BEHIND_TREE = 4
const FLYBY_ABOVE_TREE = 3.5
const CAMERA_NEAR = 0.8
const GAP_NEAR = 0.25

/** Ein Objekt auf der Straße, das man antippen und aus der Nähe ansehen kann. */
/** Aus dieser Höhe fallen die Geschenke von Haus 23 – und so schnell. */
const PRESENT_DROP_HEIGHT = 14
const PRESENT_GRAVITY = 24
/** Nach dem Schütteln an der Schneekugel bleibt der Schnee so lange (s) in der Luft … */
const SNOW_STIR_HOLD = 8
/** … und braucht so lange (s), bis er wieder überall liegt – auf dem Boden wie auf den Dächern. */
const SNOW_SETTLE = 30

interface Inspectable {
  id: string
  label: string
  /** `label` ist gesprochen: erscheint als Sprechblase. */
  speech?: boolean
  object: THREE.Object3D
  /** Liegt es hinter einem Haus? Dann zählt der Tipp nur, wenn kein Haus davor ist. */
  hidden?: boolean
  /** Fährt durch die Lücke, sobald die Kamera an der Laterne vorbei ist. */
  throughGap?: boolean
  /**
   * Um so viele Meter zählt ein Treffer als näher – für kleine Tiere auf großen Dingen
   * (das Eichhörnchen im Baum soll gewinnen, auch wenn der Tipp den Baum zuerst streift).
   */
  pickBonus?: number
  /** Wird betrachtet (true) – oder nicht mehr (false). */
  focus?(on: boolean): void
  /** Was man damit tun kann, solange man es betrachtet (Knöpfe unter dem Namen). */
  actions?(): InspectAction[]
  /** Ein Tier, dem man einen eigenen Namen geben kann (gespeichert unter seiner `id`). */
  nameable?: boolean
  /** So weit über dem Tier schwebt sein Namensschild (sonst wird es ausgemessen). */
  tagLift?: number
  /** Wohin die Kamera fliegt (Weltkoordinaten) – jedes Bild neu, denn manches bewegt sich. */
  view(out: { position: THREE.Vector3; target: THREE.Vector3; fov: number }): void
}

/** Eichhörnchen auf der Straße: kleiner als im Spiel, etwa einen Meter hoch. */
const CRITTER_SCALE = 0.75
/** Die Wiese gegenüber: im Park hinter dem Zaun (z = 12,5) – die Rentiere laufen nicht auf den Gehweg. */
const MEADOW_NEAR_Z = 13.5
const MEADOW_FAR_Z = 16.5
/**
 * Lichterketten-Auftritt: Wartezeit, bis der Blick beim Baum ist, und Takt von Haus zu Haus –
 * er beginnt mit `REVEAL_STEP` Sekunden und wird mit jedem Haus um `REVEAL_SPEEDUP` schneller.
 */
const REVEAL_DELAY = 1.3
/** Farbe des Sternblitzes, der kurz die Straße erhellt. */
const FLASH_COLOR = new THREE.Color('#ffe6b0')
const REVEAL_STEP = 0.32
const REVEAL_SPEEDUP = 1.1
/** Nach dem letzten Licht (und dem Sternblitz) noch so lange staunen, bevor der Blick zurückgeht. */
const REVEAL_LINGER = 2.6

type CritterState = 'waiting' | 'rising' | 'up' | 'ducking' | 'hit'

type Ease = (t: number) => number
const easeInOut: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** Weicher als `easeInOut`: für lange Kamerafahrten, bei denen sich der Blick weit dreht. */
const easeSine: Ease = (t) => 0.5 - Math.cos(Math.PI * t) / 2
const easeIn: Ease = (t) => t * t
const easeOutBack: Ease = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2

/** Eine Zahl, die sich über die Zeit auf einen Zielwert zubewegt. */
class Animated {
  value: number
  private from = 0
  private to = 0
  private elapsed = 0
  private duration = 0
  private ease = easeInOut
  private finish: (() => void) | null = null

  constructor(value: number) {
    this.value = value
  }

  get moving(): boolean {
    return this.duration > 0
  }

  set(value: number): void {
    this.value = value
    this.stop()
  }

  /** Das Versprechen erfüllt sich am Ziel – oder sobald die Bewegung abgelöst wird. */
  animate(to: number, duration: number, ease: Ease = easeInOut, delay = 0): Promise<void> {
    this.stop()
    this.from = this.value
    this.to = to
    this.elapsed = -delay
    this.duration = Math.max(duration, 1e-3)
    this.ease = ease
    return new Promise((resolve) => {
      this.finish = resolve
    })
  }

  update(dt: number): void {
    if (this.duration <= 0) return
    this.elapsed += dt
    const t = Math.min(Math.max(this.elapsed / this.duration, 0), 1)
    this.value = this.from + (this.to - this.from) * this.ease(t)
    if (t >= 1) this.stop()
  }

  private stop(): void {
    this.duration = 0
    const finish = this.finish
    this.finish = null
    finish?.()
  }
}

type PhotoMesh = THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>

interface Door {
  pivot: THREE.Group
  /** Drehung um das Scharnier, wenn die Tür ganz offen steht. */
  swing: number
  /** Warmer Lichtschein auf der Innenseite – wird heller, je weiter die Tür aufsteht. */
  shine?: THREE.MeshBasicMaterial
}

interface DoorLight {
  group: THREE.Group
  portal: THREE.Mesh
  flare: THREE.ShaderMaterial
}

/** Ein Ziel auf der Straße: eines der 23 Häuser – oder das Tor am 24. */
interface Stop {
  day: number
  group: THREE.Group
  /** Haustür bzw. die beiden Torflügel. */
  doors: Door[]
  entrance: Entrance
  /** Standort der Kamera auf der Straße vor diesem Ziel. */
  panX(): number
  /** Alle leuchtenden Materialien – sie teilen sich den Wert „wach“. */
  materials: THREE.ShaderMaterial[]
  /** Die vier Adventskerzen (links nach rechts) – wie viele brennen, hängt vom Datum ab. */
  candles: THREE.Group[] | null
  bounds: THREE.Box3
  /** Wo der Stern für „heute“ schwebt. */
  marker: THREE.Vector3
  /**
   * Wo das Selfie hängt (im Koordinatensystem der Gruppe): bei Häusern mitten im
   * hell erleuchteten Türrahmen, beim Tor im Kranz am linken Pfeiler.
   */
  photoAnchor: { x: number; y: number; z: number }
  /** Mitte des Kranzes oben an der Fassade (im Koordinatensystem der Gruppe) – dort hängt das Giebel-Rentier. */
  wreathAnchor: { x: number; y: number; z: number }
  /** Größe des Selfies relativ zu `PHOTO_RADIUS` – in der Tür etwas kleiner als im Kranz. */
  photoScale: number
  /** Hausnummernschilder (im Koordinatensystem der Gruppe). */
  plaques: { x: number; y: number; z: number; radius: number }[]
  /** Schornsteinöffnung, falls vorhanden. */
  smokeOrigin: THREE.Vector3 | null
  /** Hinter einer Haustür leuchtet es hell; durch das Gittertor sieht man hindurch. */
  opaqueDoor: boolean
  opened: boolean
  heldDoor: Animated
  entranceLight: DoorLight | null
  power: Animated
  powerTarget: number
  appliedPower: number
  chimney: number | null
  photo: PhotoMesh | null
  photoUrl: string | null
  photoPop: Animated
}

const MAX_PIXEL_RATIO = 2
/** Negativ dreht das Türblatt vom linken Scharnier nach vorn (+z) aus der Fassade heraus. */
const DOOR_SWING = -1.9
const FLAT = { x: -Math.PI / 2 }

/**
 * Die Weihnachtsstraße als 3D-Szene: baut Häuser, Tor und Umgebung, bewegt die
 * Kamera und meldet Berührungen. Sie weiß nichts von Kalender, Schlüsseln oder
 * React – das steuert die Oberfläche über die öffentlichen Methoden.
 */
export class StreetScene {
  readonly layout: StreetLayout = createStreetLayout(STREET_SEED)
  /** Wo Laternen vor den Häuserlücken stehen – an ihnen fährt der Blick durch die Lücke vorbei. */
  private readonly lanternXs = streetLanternXs(this.layout)

  private readonly options: StreetSceneOptions
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  /** Namensschilder über Tieren, denen der Besucher einen Namen gegeben hat. */
  private readonly nameTags = new NameTags(this.scene)
  /** Die benennbaren Tiere, die gerade da sind – nicht jedes Bild neu gesucht. */
  private nameable: { id: string; object: THREE.Object3D; lift?: number }[] = []
  private nameableAge = Infinity
  private readonly camera = new THREE.PerspectiveCamera(38, 1, CAMERA_NEAR, 700)
  private readonly time: TimeUniform = { value: 0 }
  private readonly solidMaterial = createSolidMaterial()
  private readonly photoGeometry = new THREE.CircleGeometry(PHOTO_RADIUS, 40)
  /** Weicher Rand fürs Selfie in der Haustür – geteilt von allen Häusern. */
  private readonly photoFade = createSoftEdgeTexture()
  private readonly streetEnd: StreetEnd = {
    lastHouseX: this.layout.plots[this.layout.plots.length - 1].x,
    gateX: this.layout.gateX,
    treeX: this.layout.treeX,
  }

  /** Die Häuser 1–23 und als letztes das Tor. */
  private readonly stops: Stop[]
  private readonly gate: Stop
  private readonly environment: Environment
  /** Der Weihnachtsmarkt rund um den Baum – er öffnet mit dem Tor. */
  private readonly market: Market
  private marketSpot: string | null = null
  private readonly sky: Sky
  /** Himmels- und Mondlicht – beim Sternblitz kurz heller und wärmer. */
  private readonly skyLight = new THREE.HemisphereLight('#b9c6ff', '#f6dccb', 2.4)
  private readonly moonlight = new THREE.DirectionalLight('#dfe5ff', 1.5)
  private readonly snowfall: Snowfall
  /** Beim Schütteln der Schneekugel: Schnee, der von der Straße aufsteigt und um die Kugel wirbelt. */
  private readonly snowLift: SnowLift
  /** Wie kräftig der Schnee gerade aufsteigt (0 … 1) – folgt dem Schütteln. */
  private liftLevel = 0
  /** Nach einem Tipp auf die Kugel steigt der Schnee so lange (s) mit voller Kraft auf. */
  private liftBurst = 0
  private readonly globePosition = new THREE.Vector3()
  private readonly smoke: Smoke
  private readonly atlas: NumberAtlas
  private readonly marker: THREE.Sprite
  private readonly doorLight: THREE.Group
  private readonly doorPortal: THREE.Mesh
  private readonly doorFlare: THREE.ShaderMaterial
  private readonly disposables: { dispose(): void }[] = []
  private readonly cleanups: (() => void)[] = []

  private width = 1
  private height = 1
  private pixelRatio = 1
  private lastFrame = 0
  private running = false
  private disposed = false
  private slowFrames = { time: 0, count: 0, warmup: 60 }

  // Kamera
  private panX = 0
  private velocity = 0
  private readonly panTween = new Animated(0)
  private readonly turn = new Animated(0)
  /** Auf dem Rundgang: 0 = Blick zu den Buden, 1 = Blick zurück auf den Baum. */
  private readonly marketTree = new Animated(1)
  /**
   * Gewählter Blick auf dem Markt (Ziel von `marketTree`). Nur der Knopf wechselt ihn – mit einer
   * Ausnahme: Wer von der Straße kommt, sieht erst den Baum; beim ersten Weitergehen geht der
   * Blick zu den Buden (`marketEntry`).
   */
  private marketFacesTree = true
  private marketEntry = true
  /**
   * Auf dem Weihnachtsmarkt ist man in einer eigenen Zone: Wischen führt immer im Kreis um den
   * Baum. Hinaus geht es nur übers Tor (antippen) oder über die Leiste unten.
   */
  private inMarket = false
  /** Gerade auf dem Weg aus dem Markt hinaus – solange zählt der Ankunftsort nicht als Eintritt. */
  private leavingMarket = false
  private marketTowardTree = true
  private readonly focus = new Animated(0)
  private readonly enter = new Animated(0)
  private readonly doorOpen = new Animated(0)
  /** Gemeinsame Form des Lichtscheins auf den Türinnenseiten. */
  private doorShineGeometry: THREE.BufferGeometry | null = null
  private focusDay: number | null = null
  /** Der Eingang, auf den die Kamera gerade zielt – er gleitet seinem Ziel hinterher. */
  private readonly entrance: Entrance = {
    center: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 0, 1),
    width: 3.6,
    height: 5.8,
  }
  private entranceTarget: Entrance = this.entrance
  private escapeDrag = 0
  private flyCamera: FlyCamera | null = null
  /** Wo auf dem Rundgang das Wischen begann – ein Wisch führt höchstens eine Bude weiter. */
  private grabWalk = 0
  private readonly pose = createPose()

  private statesApplied = false
  private markedStop: Stop | null = null
  private enteringStop: Stop | null = null
  private place: number | undefined = undefined
  /** Steht das Tor offen, ist der Weg zum Weihnachtsbaum frei. */
  private gateOpen = false
  private gateKnown = false
  private readonly gateSwing = new Animated(0)
  /** Easter Egg: der Wichtel, der hinter einem gelösten Haus hervorlugt. */
  private elf: { mesh: THREE.Mesh; cornerX: number; day: number } | null = null
  private readonly elfShow = new Animated(0)
  /** Luftblick (z. B. beim Einrichten): 0 = normale Straßenansicht, 1 = ganz von oben. */
  private readonly aerialBlend = new Animated(0)
  private aerialShot: OverviewShot | null = null
  /** Der Luftblick gleitet von Einstellung zu Einstellung, statt zu springen. */
  private readonly aerialView = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 50 }
  private readonly aerialGoal = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 50 }
  /** Ankunft beim ersten Besuch: die Fahrt aus dem Wald in die Straße (null, solange keine läuft). */
  private arrival: { path: THREE.CatmullRomCurve3; progress: Animated; done: () => void } | null = null
  private readonly arrivalView = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 58 }
  /** Woher der Luftblick gerade gleitet – und wie weit (0 … 1) er schon ist. */
  private readonly aerialFrom = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 50 }
  private readonly aerialGlide = new Animated(1)
  private aerialTime = 0
  /** Heranzoomen an ein Easter Egg: 0 = normale Straßenansicht, 1 = ganz nah dran. */
  private readonly inspectBlend = new Animated(0)
  private shop: Shop | null = null
  private elfGear: ElfGear | null = null
  /** Das Objekt, auf das (noch) gezoomt wird – bleibt beim Zurückfliegen bis zum Ende stehen. */
  private inspecting: Inspectable | null = null
  /** true, solange man herangezoomt ist; beim Zurückfliegen schon false. */
  private inspectOpen = false
  private readonly inspectView: { position: THREE.Vector3; target: THREE.Vector3; fov: number; near?: number } = {
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: 38,
  }
  private moonSnowman = false
  /** Easter Egg: das Rentier im Giebel. */
  private reindeer: { group: THREE.Group; day: number } | null = null
  private readonly reindeerShow = new Animated(0)
  /** Easter Egg: Kuchen auf dem Förderband hinter den Schaufenstern. */
  private conveyor: { conveyor: CakeConveyor; stop: Stop } | null = null
  private readonly showcases = new Map<number, ShowcaseWindow[]>()
  /** Kaminfenster (oben rechts) je Haus. */
  private readonly hearths = new Map<number, ShowcaseWindow>()
  /** Balkone (Mitte der Bodenplatte) je Haus. */
  private readonly balconies = new Map<number, THREE.Vector3>()
  /** Easter Egg nach „Durch den Schornstein“: die Katze auf dem Balkon von Haus 12. */
  private balconyCat: { root: THREE.Group; group: THREE.Group; tail: THREE.Mesh; day: number } | null = null
  private presentStacks: { day: number; side: -1 | 1; mesh: THREE.Mesh }[] | null = null
  private presentStacksOn = false
  /** Geschenke fallen vom Himmel: t < 0 heißt, es geht los, sobald man wieder auf der Straße steht. */
  private presentDrop: { t: number; delays: number[] } | null = null
  private readonly doors = new Map<number, number>()
  /** Vordere Dachkante je Haus – für die Lichterkette. */
  private readonly eaves = new Map<number, HouseAnchors['eaves']>()
  /** Nach dem Lichterketten-Schlamassel: die bunte Kette an der Dachkante. */
  private lightChain: { group: THREE.Group; day: number } | null = null
  /** Wo vor jedem Haus ein Glühweinstand neben der Tür Platz hätte (x relativ zur Hausmitte). */
  private readonly standSpots = new Map<number, number>()
  /** Nach dem Glühwein-Fieber: der Glühweinstand auf dem Gehweg vor Haus 13 – ein Wichtel schenkt dort aus. */
  private gluehweinStand: { group: THREE.Group; update(time: number): void; day: number } | null = null
  /** Nach dem Weihnachtskugelball: Korb antippen wirft eine Kugel durch – die Scherben bleiben liegen. */
  private hoopShot: HoopShot | null = null
  /** Großer Auftritt der Lichterketten nach Haus 3: t < 0 = wartet auf die Rückkehr zur Straße. */
  private lightsReveal: { t: number; steps: number[]; times: number[]; starred?: boolean } | null = null
  /** Der Basketballkorb über der Garage – erst ab Tag 14 angeschraubt. */
  private garageHoop: THREE.Group | null = null
  /** Nach dem Plätzchen-Hüpfer: kleiner Santa, der hinter den oberen Fenstern von Haus 15 hüpft. */
  private santaWindows: { windows: SantaWindows; day: number } | null = null
  /** Fenster je Haus – für die vereisten Scheiben von Haus 9. */
  private readonly facadeWindows = new Map<number, HouseAnchors['windows']>()
  /** Vor „Eingeschneit!“: Eisblumen und Schnee auf den Fenstern von Haus 9. */
  private frosted: { windows: FrostedWindows; day: number } | null = null
  /** Nach dem Schneeflocken-Schnitt: die Papierflocken im Fenster von Haus 19. */
  private paperFlakes: { flakes: PaperSnowflakes; day: number } | null = null
  /** Nach der Schneekugel: die Kugel im Fenster von Haus 22. */
  private snowGlobe: { globe: StreetSnowGlobe; day: number } | null = null
  private stollenWindow: { stollen: StollenWindow; day: number } | null = null
  private mailbox: { mailbox: Mailbox; day: number; done: boolean } | null = null
  /** Barbierstange vor dem Haus des Barbershops (nach Haus 20). */
  private barberPole: { pole: BarberPole; day: number } | null = null
  /** Flipperautomat vor dem Haus des Frostflippers (nach Haus 21) und der Rekord darauf. */
  private pinball: { machine: PinballMachine; day: number; best: number } | null = null
  /** „Neueröffnung!“ über der Tür eines Hauses, in das eben erst ein Spiel eingezogen ist. */
  private opening: { banner: OpeningBanner; day: number } | null = null
  /** Eigene Wunschzettel im Briefkasten – und wie viele hineinpassen. */
  private mailboxPosts = { posted: 0, limit: 3 }
  /** Rotes Ausrufezeichen über dem Briefkasten (noch kein Wunschzettel eingeworfen). */
  private mailboxAlert = false
  /** Aufschrift am Sockel der Schneekugel, z. B. „Annas Weihnachtsstraße“. */
  private globeLabel = 'Weihnachtsstraße'
  /** Lauscht aufs Handy, solange die Schneekugel herangeholt ist. */
  private stopGlobeShake: (() => void) | null = null
  /**
   * Wie viel Schnee der Straße gerade in der Luft ist (0 … 1): Schütteln an der Schneekugel
   * wirbelt ihn auf, danach sinkt er langsam zurück auf Dächer und Wege.
   */
  private snowStir = 0
  /** Wie weit der Schnee schon zurückgesunken ist (0 … 1); −1 = er ist noch in der Luft. */
  private snowRefill = -1
  /** So lange (s) bleibt der Schnee nach dem letzten Schütteln noch oben. */
  private snowStirHold = 0
  /** Schneefall laut Wetter – beim Aufwirbeln schneit es zusätzlich. */
  private baseSnowAmount = 0
  /** Nach dem Holzhacken: Wichtel am Kamin und Flammen aus dem Schornstein. */
  private fireplace: { window: Fireplace; flames: ChimneyFlames | null; day: number } | null = null
  /** Das selbst verzierte Lebkuchenhaus im Fenster von Haus 7. */
  private gingerbread: { mesh: THREE.Mesh; key: string } | null = null
  private skiHalfpipe: ReturnType<typeof createSkiHalfpipe> | null = null
  /** Easter Egg aus Haus 11: Der Weihnachtsmann fliegt beim Blick zum Baum darüber hinweg. */
  private flyby: { group: THREE.Group; t: number; active: boolean } | null = null
  private flybyEnabled = false
  /** Easter Egg aus Haus 16: Rudolph und seine Freunde auf der Wiese gegenüber. */
  private meadowHerd: MeadowHerd | null = null
  /** Easter Egg nach Haus 6: Eichhörnchen tauchen auf der Straße auf und lassen sich abwerfen. */
  private critter: {
    group: THREE.Group
    squirrel: THREE.Mesh
    pile: THREE.Mesh
    state: CritterState
    t: number
    stay: number
    wait: number
  } | null = null
  /** Schloss am Tor samt goldenem Schlüssel (Tag 24). */
  private gateLock: GateLock | null = null
  private keyEnvironment: THREE.Texture | null = null
  /** Nahaufnahme des Schlosses, während der Schlüssel hineingleitet (0 = normale Straßenansicht). */
  private readonly keyShot = new Animated(0)
  private readonly keyView = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 38 }
  /** Die Schlange hungriger Eichhörnchen vor dem Tor (am 24., bis das Tor offen ist). */
  private squirrelQueue: SquirrelQueue | null = null
  private critterBall: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null
  /** Staffelei mit dem selbst ausgemalten Bild vor einem Haus. */
  private easel: { group: THREE.Group; picture: THREE.MeshBasicMaterial; day: number; svg: string | null } | null = null

  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly hit = new THREE.Vector3()

  constructor(options: StreetSceneOptions) {
    this.options = options
    this.canvas = options.canvas
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    this.renderer.setPixelRatio(this.pixelRatio)

    this.scene.background = new THREE.Color(SKY.horizon)
    this.scene.fog = new THREE.FogExp2(SKY.horizon, 0.0085)
    this.scene.add(this.skyLight)
    const moonlight = this.moonlight
    moonlight.position.set(-0.4, 0.8, 0.9)
    this.scene.add(moonlight)

    this.gate = this.createGate()
    this.stops = [...this.layout.plots.map((plot) => this.createHouse(plot)), this.gate]
    this.environment = createEnvironment(this.layout, this.solidMaterial, this.time, STREET_SEED)
    this.sky = createSky(this.time)
    this.snowfall = createSnowfall(this.time)
    this.snowLift = createSnowLift(this.time)
    this.smoke = this.createSmoke()
    this.atlas = createNumberAtlas()
    this.market = createMarket({
      treeX: this.layout.treeX,
      gateX: this.layout.gateX,
      solidMaterial: this.solidMaterial,
      time: this.time,
      numbers: this.atlas,
      onTreeTap: () => this.celebrateTree(),
      onReadWishes: () => this.options.onReadWishes?.(),
      onBuy: (item, color) => this.options.onBuy?.(item, color) ?? false,
      onExchange: () => this.options.onExchange?.(),
      onInspectChange: () => this.announceInspect(),
      aspect: () => this.camera.aspect,
      doorStarSpots: () => this.doorStarSpots(),
    })
    this.marker = this.createMarker()
    const doorLight = this.createDoorLight()
    this.doorLight = doorLight.group
    this.doorPortal = doorLight.portal
    this.doorFlare = doorLight.flare

    this.scene.add(
      this.environment.group,
      this.market.group,
      this.sky.group,
      this.snowfall.points,
      this.snowLift.points,
      this.smoke.points,
      this.createPlaques(),
      this.marker,
      this.doorLight,
    )
    this.disposables.push(this.environment, this.market, this.sky, this.snowfall, this.snowLift, this.smoke)

    this.panX = this.layout.plots[0].x
    this.attachInput()
    this.resize()
    const observer = new ResizeObserver(() => this.resize())
    observer.observe(this.canvas)
    this.cleanups.push(() => observer.disconnect())

    // Hausnummern und Straßenschild neu malen, sobald die Schrift da ist.
    void document.fonts
      ?.load('700 100px "Fredoka Variable"')
      .then(() => {
        if (this.disposed) return
        this.atlas.repaint()
        this.environment.repaintText()
        this.market.repaintText()
      })
      .catch(() => undefined)

    this.setPaused(false)
  }

  // ------------------------------------------------------------- Aufbau

  /** Was Häuser und Tor als Ziel gemeinsam haben – noch ohne Licht und Selfie. */
  private blankStop() {
    return {
      opened: false,
      heldDoor: new Animated(0),
      entranceLight: null,
      power: new Animated(0),
      powerTarget: 0,
      appliedPower: -1,
      chimney: null,
      photo: null,
      photoUrl: null,
      photoPop: new Animated(1),
      candles: null,
    }
  }

  private createHouse(plot: Plot): Stop {
    const { spec } = plot
    const geometry = buildHouse(spec)
    const { anchors } = geometry
    const group = new THREE.Group()
    group.position.x = plot.x

    const glow = createGlowMaterial(this.time)
    glow.side = THREE.DoubleSide
    const halo = createGlowMaterial(this.time, { halo: true })
    const materials = [glow, halo]
    group.add(
      new THREE.Mesh(geometry.solid, this.solidMaterial),
      new THREE.Mesh(geometry.glow, glow),
      new THREE.Mesh(geometry.halo, halo),
    )

    const doorPivot = new THREE.Group()
    doorPivot.position.copy(anchors.hinge)
    doorPivot.add(new THREE.Mesh(geometry.door, this.solidMaterial))
    const doorShine = this.createDoorShine()
    doorPivot.add(doorShine.mesh)
    if (geometry.doorGlow) {
      const doorGlow = createGlowMaterial(this.time)
      materials.push(doorGlow)
      doorPivot.add(new THREE.Mesh(geometry.doorGlow, doorGlow))
    }
    group.add(doorPivot)
    this.scene.add(group)

    if (anchors.showcase.length) this.showcases.set(spec.day, anchors.showcase)
    if (anchors.hearth) this.hearths.set(spec.day, anchors.hearth)
    if (anchors.balcony) this.balconies.set(spec.day, anchors.balcony)
    this.eaves.set(spec.day, anchors.eaves)
    this.facadeWindows.set(spec.day, anchors.windows)
    this.standSpots.set(spec.day, standOffset(anchors.doorX, spec.width))
    this.doors.set(spec.day, anchors.doorX)
    let candles: Stop['candles'] = null
    if (geometry.candles) {
      // Kerzen brennen immer hell – auch an Häusern, deren Tag noch nicht gekommen ist.
      const flame = createGlowMaterial(this.time)
      flame.side = THREE.DoubleSide
      const flameHalo = createGlowMaterial(this.time, { halo: true })
      this.disposables.push(flame, flameHalo)
      candles = geometry.candles.map((candle) => {
        const candleGroup = new THREE.Group()
        candleGroup.add(new THREE.Mesh(candle.glow, flame), new THREE.Mesh(candle.halo, flameHalo))
        candleGroup.visible = false
        group.add(candleGroup)
        this.disposables.push(candle.glow, candle.halo)
        return candleGroup
      })
    }
    const half = spec.width / 2
    return {
      ...this.blankStop(),
      candles,
      day: spec.day,
      group,
      doors: [{ pivot: doorPivot, swing: DOOR_SWING, shine: doorShine.material }],
      entrance: {
        center: new THREE.Vector3(plot.x + anchors.doorX, 0, 0),
        normal: new THREE.Vector3(0, 0, 1),
        width: 3.6,
        height: 5.8,
      },
      panX: () => plot.x,
      materials,
      bounds: new THREE.Box3(
        new THREE.Vector3(plot.x - half, 0, -spec.depth),
        new THREE.Vector3(plot.x + half, ridgeHeight(spec) + 0.6, 0.7),
      ),
      marker: new THREE.Vector3(plot.x, anchors.height + 1.2, 0.3),
      // Das Selfie steht im Licht der geöffneten Tür – knapp vor dem Lichtschein (z = 0.5),
      // der es sonst überstrahlen würde.
      photoAnchor: { x: anchors.doorX, y: DOOR_HEIGHT * 0.55, z: 0.6 },
      // Samt weichem Rand innerhalb des Türrahmens – das Foto steht ja ein Stück vor der Tür.
      photoScale: 0.85,
      wreathAnchor: anchors.photo,
      // Haus 14 trägt seine Nummer auch an der Garage nebenan.
      plaques: spec.day === GARAGE_AFTER_DAY
        ? [anchors.plaque, { ...GARAGE_PLAQUE, x: this.layout.garage.x - plot.x + GARAGE_PLAQUE.x }]
        : [anchors.plaque],
      smokeOrigin: anchors.smoke ? anchors.smoke.clone().add(group.position) : null,
      opaqueDoor: true,
    }
  }

  /** Das Tor steht quer über der Straße; seine Vorderseite zeigt die Straße hinunter zu den Häusern. */
  private createGate(): Stop {
    const { gateX } = this.layout
    const geometry = buildGate(STREET_SEED)
    const group = new THREE.Group()
    group.position.set(gateX, 0, ROAD_CENTER_Z)
    group.rotation.y = -Math.PI / 2

    // Das Tor soll schon vom Anfang der Straße zu sehen sein: Seine Lichter dringen durch
    // den Dunst und brennen auch an den Tagen vor dem 24. fast in voller Stärke.
    const glow = createGlowMaterial(this.time, { fogAmount: 0.35, dim: 0.8 })
    glow.side = THREE.DoubleSide
    const halo = createGlowMaterial(this.time, { halo: true, fogAmount: 0.4, dim: 0.8 })
    group.add(
      new THREE.Mesh(geometry.solid, this.solidMaterial),
      new THREE.Mesh(geometry.glow, glow),
      new THREE.Mesh(geometry.halo, halo),
    )
    const doors = geometry.wings.map((wing) => {
      const pivot = new THREE.Group()
      pivot.position.copy(wing.hinge)
      pivot.add(new THREE.Mesh(wing.geometry, this.solidMaterial))
      group.add(pivot)
      return { pivot, swing: wing.swing }
    })
    // Rechts das Schloss mit Schlüsselloch – dort hinein gehört der Schlüssel aus der Nussknacker-Wache.
    const [left, right] = doors.map((door) => door.pivot)
    // Der Schlüssel wird an der Schlossplatte abgeschnitten (siehe GateLock) – das braucht lokales Clipping.
    this.renderer.localClippingEnabled = true
    this.gateLock = new GateLock(group, right, left, () => {
      this.keyEnvironment ??= createKeyEnvironment(this.renderer)
      return this.keyEnvironment
    })
    this.disposables.push(this.gateLock, { dispose: () => this.keyEnvironment?.dispose() })
    this.scene.add(group)

    const half = GATE_WIDTH / 2 + 0.2
    return {
      ...this.blankStop(),
      day: GATE_DAY,
      group,
      doors,
      entrance: {
        center: new THREE.Vector3(gateX, 0, ROAD_CENTER_Z),
        normal: new THREE.Vector3(-1, 0, 0),
        ...GATE_FOCUS,
        through: true,
      },
      panX: () => gateStopX(this.camera.aspect, this.streetEnd),
      materials: [glow, halo],
      bounds: new THREE.Box3(
        new THREE.Vector3(gateX - 0.7, 0, ROAD_CENTER_Z - half),
        new THREE.Vector3(gateX + 0.7, GATE_HEIGHT, ROAD_CENTER_Z + half),
      ),
      marker: new THREE.Vector3(gateX, GATE_HEIGHT + 1.2, ROAD_CENTER_Z),
      photoAnchor: geometry.photo,
      photoScale: 1,
      wreathAnchor: geometry.photo,
      plaques: geometry.plaques,
      smokeOrigin: null,
      opaqueDoor: false,
    }
  }

  private createSmoke(): Smoke {
    const origins: THREE.Vector3[] = []
    for (const stop of this.stops) {
      if (!stop.smokeOrigin) continue
      stop.chimney = origins.length
      origins.push(stop.smokeOrigin)
    }
    return createSmoke(origins, this.time)
  }

  /** Alle Hausnummern in einem einzigen Netz – das Tor trägt seine 24 auf beiden Pfeilern. */
  private createPlaques(): THREE.Mesh {
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    const corner = new THREE.Vector3()
    let count = 0
    for (const stop of this.stops) {
      stop.group.updateMatrixWorld(true)
      const [u0, v0, u1, v1] = this.atlas.cell(stop.day)
      for (const { x, y, z, radius } of stop.plaques) {
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          corner.set(x + dx * radius, y + dy * radius, z).applyMatrix4(stop.group.matrixWorld)
          positions.push(corner.x, corner.y, corner.z)
        }
        uvs.push(u0, v0, u1, v0, u1, v1, u0, v1)
        const first = count * 4
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
        count += 1
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    const material = new THREE.MeshBasicMaterial({
      map: this.atlas.texture,
      alphaTest: 0.5,
      color: '#efe9f3',
    })
    this.disposables.push(geometry, material, this.atlas.texture)
    const plaques = new THREE.Mesh(geometry, material)
    plaques.frustumCulled = false
    return plaques
  }

  private createMarker(): THREE.Sprite {
    const texture = createSparkleTexture()
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: '#ffe7a3',
      depthWrite: false,
      fog: false,
    })
    this.disposables.push(texture, material)
    const marker = new THREE.Sprite(material)
    marker.visible = false
    marker.renderOrder = 6
    return marker
  }

  /** Das Licht hinter der Tür: eine helle Fläche plus Lichthof, der beim Öffnen anschwillt. */
  /**
   * Lichtschein auf der Innenseite der Haustür (Koordinaten des Scharniers): am Scharnier, direkt
   * neben dem hellen Flur, am stärksten, zur Außenkante hin weich auslaufend. Additiv, damit er
   * die Türfarbe nur aufhellt – so gibt es keinen harten Sprung vom Licht zur dunklen Tür.
   */
  private createDoorShine(): { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial } {
    if (!this.doorShineGeometry) {
      const b = new Builder()
      const strips = 12
      const warm = col('#ffcf86')
      for (let i = 0; i < strips; i++) {
        const k = 1 - (i + 0.5) / strips
        const strength = 0.12 + 0.88 * k ** 1.6
        const bottom = warm.clone().multiplyScalar(strength * 0.75)
        const top = warm.clone().multiplyScalar(strength)
        // Rückseite der Tür (z < 0), nach hinten zeigend
        b.quad(((i + 0.5) / strips) * DOOR_WIDTH, DOOR_HEIGHT / 2, -0.034, DOOR_WIDTH / strips + 0.002, DOOR_HEIGHT, [bottom, top], { y: Math.PI })
      }
      this.doorShineGeometry = b.batch.build('glow')
      this.disposables.push(this.doorShineGeometry)
    }
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    })
    this.disposables.push(material)
    return { mesh: new THREE.Mesh(this.doorShineGeometry, material), material }
  }

  private createDoorLight(): DoorLight {
    const texture = createDoorLightTexture()
    const portalGeometry = new THREE.PlaneGeometry(DOOR_WIDTH, DOOR_HEIGHT)
    // Die Lichtfläche schreibt keine Tiefe: Der Schein davor liegt nur 5 mm vor ihr, und mit der
    // gröberen Tiefe mancher Handys verlor er dort mal den Tiefentest, mal nicht – das Licht flackerte.
    // Gezeichnet wird sie nach allem Festen (renderOrder), so verdecken Fassade und Türblatt sie trotzdem richtig.
    const portalMaterial = new THREE.MeshBasicMaterial({ map: texture, fog: false, depthWrite: false })
    const portal = new THREE.Mesh(portalGeometry, portalMaterial)
    portal.renderOrder = 1
    portal.position.set(0, DOOR_HEIGHT / 2, 0.02)

    const builder = new Builder()
    const inside = { phase: 0, twinkle: 0, interior: 1 }
    const warm = col('#ffd98a')
    // Hinter dem Türblatt (zwischen Lichtfläche z 0,02 und Türinnenseite z 0,03): Die aufschwingende
    // Tür verdeckt den Schein in jeder Stellung – so leuchtet ihre Außenseite nicht mit.
    builder.quad(0, 1.15, 0.025, 4.6, 5.4, haloOf(warm, 0.95), undefined, inside)
    builder.quad(0, 0.07, 1.9, 3.6, 4.8, haloOf(warm, 0.7), FLAT, inside)
    const flareGeometry = builder.batch.build('glow')
    const flare = createGlowMaterial(this.time, { halo: true, fogAmount: 0 })
    flare.uniforms.uPower.value = 0

    this.disposables.push(texture, portalGeometry, portalMaterial, flareGeometry, flare)
    const group = new THREE.Group()
    const glow = new THREE.Mesh(flareGeometry, flare)
    glow.renderOrder = 2
    group.add(portal, glow)
    group.visible = false
    return { group, portal, flare }
  }

  // ------------------------------------------------------------ Eingabe

  private get unitsPerPixel(): number {
    // Auf dem Markt: Ein Wisch über gut ein halbes Bild führt zur nächsten Bude.
    if (this.onMarket) {
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect
      return (4 * Math.atan(tanHalf) * MARKET_WALK_RADIUS) / this.width
    }
    // Wer die Straße entlangschaut, geht mit jedem Wisch ein größeres Stück.
    const along = THREE.MathUtils.lerp(
      Math.abs(this.turn.value),
      1,
      endTurn(this.panX, this.camera.aspect, this.streetEnd),
    )
    return (visibleWidth(this.camera.aspect) / this.width) * (1 + 1.4 * along)
  }

  private attachInput(): void {
    const detach = attachGestures(this.canvas, {
      onGrab: () => {
        this.velocity = 0
        this.escapeDrag = 0
        this.grabWalk = this.marketWalk
        this.options.onInteract()
      },
      onPan: (dx) => {
        if (this.locked) return
        if (this.inspectOpen) {
          // Wischen bringt einen zurück auf die Straße.
          this.escapeDrag += Math.abs(dx)
          if (this.escapeDrag > 28) this.stopInspecting()
          return
        }
        if (this.focusDay !== null) {
          // Wer vor einer Haustür weiterwischt, will zurück auf die Straße.
          this.escapeDrag += Math.abs(dx)
          if (this.escapeDrag > 28) this.options.onBackgroundTap()
          return
        }
        this.leaveMarketEntry()
        this.panTween.set(this.panX)
        // Mit Blick auf den Baum läuft der Rundgang andersherum durchs Bild – die Wischrichtung folgt.
        this.panX -= dx * this.unitsPerPixel * this.marketSwipeSign
      },
      onPanEnd: (velocity) => {
        if (this.locked || this.focusDay !== null) return
        this.velocity = THREE.MathUtils.clamp(-velocity * this.unitsPerPixel * this.marketSwipeSign, -70, 70)
        this.snapToStation()
      },
      onTurn: (dx) => {
        if (this.locked || this.focusDay !== null || this.inspectOpen || this.inMarket) return
        this.turn.set(THREE.MathUtils.clamp(this.turn.value - dx / (this.width * 0.55), -1, 1))
      },
      onTurnEnd: () => {
        if (this.locked || this.focusDay !== null || this.marketWalk > 0.05) return
        const target = Math.abs(this.turn.value) < 0.5 ? 0 : this.turn.value < 0 ? -1 : 1
        void this.turn.animate(target, 0.2 + Math.abs(target - this.turn.value) * 0.8)
        this.options.onLookChange(target)
      },
      onTap: (x, y) => {
        if (this.locked) return
        if (this.inspectOpen) {
          // Die herangeholte Schneekugel antippen schüttelt sie – sonst geht es zurück.
          if (this.inspecting?.id === 'snow-globe' && this.snowGlobe && this.hitsObject(x, y, this.snowGlobe.globe.group)) {
            this.snowGlobe.globe.jolt()
            this.stirStreetSnow(0.18)
            this.liftBurst = 1.1
            this.options.onInteract()
            return
          }
          this.stopInspecting()
          return
        }
        if (this.hoopShot?.hits(x, y, this.canvas, this.camera) && this.hoopShot.shoot(this.camera)) {
          this.options.onInteract()
          return
        }
        if (this.throwAtCritter(x, y)) return
        if (this.focusDay === null && this.inspectAt(x, y)) return
        // Im Markt zählt von den Häusern nur das Tor: Antippen führt hinaus auf die Straße.
        if (this.inMarket) {
          if (this.pick(x, y) === GATE_DAY) this.options.onHouseTap(GATE_DAY)
          return
        }
        // Das Ausrufezeichen über dem Briefkasten lockt auch, wenn der Postschalter noch nicht gelöst ist: dann ins Haus.
        const box = this.mailbox
        if (box && !box.done && box.mailbox.alert && this.hitsObject(x, y, box.mailbox.group)) return this.options.onHouseTap(box.day)
        const day = this.pick(x, y)
        if (day !== null) this.options.onHouseTap(day)
        else if (this.focusDay !== null) this.options.onBackgroundTap()
      },
      onHover: (x, y) => {
        const hoop = this.hoopShot?.hits(x, y, this.canvas, this.camera) ?? false
        this.canvas.style.cursor = !this.locked && (hoop || this.pick(x, y) !== null) ? 'pointer' : 'grab'
      },
    })

    const onKey = (event: KeyboardEvent) => {
      // Wer gerade etwas eintippt (z. B. einen Tiernamen), steuert nicht die Kamera.
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return
      if (this.inspectOpen && (event.key === 'Escape' || event.key.startsWith('Arrow'))) {
        this.stopInspecting()
        return
      }
      if (this.locked || this.focusDay !== null || event.target !== document.body) return
      let step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (step === 0) return
      // Auf dem Markt geht es von Bude zu Bude – immer im Kreis.
      if (this.inMarket) {
        this.leaveMarketEntry()
        step *= this.marketSwipeSign
        this.walkMarketTo(adjacentShopWalk(this.marketWalk, step < 0 ? -1 : 1))
        this.options.onInteract()
        return
      }
      // Nach dem Tor kommt – wenn es offen steht – noch der Platz mit dem Baum.
      const next = THREE.MathUtils.clamp((this.place ?? 1) + step, 1, TREE_PLACE)
      if (next === TREE_PLACE) this.goToTree()
      else this.goToHouse(next)
      this.options.onInteract()
    }
    window.addEventListener('keydown', onKey)
    this.cleanups.push(detach, () => window.removeEventListener('keydown', onKey))
  }

  /** Während der Fahrt durch die Tür reagiert die Straße nicht auf Eingaben. */
  private get locked(): boolean {
    return this.enteringStop !== null || this.flyCamera !== null
  }

  private pick(clientX: number, clientY: number): number | null {
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.pointer, this.camera)
    let nearest: Stop | null = null
    let nearestDistance = Infinity
    for (const stop of this.stops) {
      if (!this.raycaster.ray.intersectBox(stop.bounds, this.hit)) continue
      const distance = this.hit.distanceToSquared(this.raycaster.ray.origin)
      if (distance < nearestDistance) {
        nearest = stop
        nearestDistance = distance
      }
    }
    return nearest ? nearest.day : null
  }

  // ------------------------------------------------ Öffentliche Steuerung

  private stop(day: number): Stop {
    return this.stops[THREE.MathUtils.clamp(day, 1, this.stops.length) - 1]
  }

  /**
   * Vor dem geschlossenen Tor ist Schluss; steht es offen, geht es weiter bis zum Baum – und
   * von dort im Kreis über den Weihnachtsmarkt (solange man nicht zurückschaut).
   */
  private clampPan(x: number): number {
    const max = maxPanX(this.camera.aspect, this.streetEnd, this.gateOpen)
    // Im Markt geht es nur im Kreis – auch rückwärts über den Ankunftsort hinaus.
    if (this.inMarket) return THREE.MathUtils.clamp(x, this.treeStop - MARKET_LOOP, this.treeStop + 2 * MARKET_LOOP)
    if (this.gateOpen && this.turn.value >= 0 && x > max) return Math.min(x, max + 2 * MARKET_LOOP)
    // Ganz links soll das Straßenschild samt etwas Luft ins Bild passen – auch im Hochformat.
    const signLeft = this.layout.signX - SIGN_HALF_WIDTH - SIGN_MARGIN
    const min = minPanX(this.camera.aspect, this.layout.cameraMinX, signLeft, SIGN_Z)
    return THREE.MathUtils.clamp(x, min, max)
  }

  /** Standort am Baum, an dem der Rundgang beginnt. */
  private get treeStop(): number {
    return treeStopX(this.streetEnd)
  }

  /** Wie weit man auf dem Weihnachtsmarkt um den Baum herumgegangen ist (Meter, 0 = am Ankunftsort). */
  private get marketWalk(): number {
    return this.gateOpen ? Math.max(0, this.panX - this.treeStop) : 0
  }

  private get onMarket(): boolean {
    return this.gateOpen && this.panX > this.treeStop - 0.01 && this.turn.value >= 0
  }

  /**
   * Auf dem Markt: zum Baum schauen (true) oder hinaus zu den Buden (false). Am Ankunftsort sieht
   * man den Baum ohnehin – dort geht es zur ersten Bude.
   */
  faceMarket(towardTree: boolean): void {
    if (!this.gateOpen || this.locked) return
    this.marketEntry = false
    this.marketFacesTree = towardTree
    void this.marketTree.animate(towardTree ? 1 : 0, 1.1)
    this.options.onInteract()
  }

  /** Im Buden-Blick läuft der Rundgang mit dem Finger, im Baum-Blick andersherum. */
  private get marketSwipeSign(): number {
    return this.inMarket && this.marketFacesTree ? -1 : 1
  }

  /** Von der Straße gekommen und losgegangen: Jetzt schaut man zu den Buden. */
  private leaveMarketEntry(): void {
    if (!this.inMarket || !this.marketEntry) return
    this.marketEntry = false
    this.marketFacesTree = false
    void this.marketTree.animate(0, 0.9)
  }

  /** Geht auf dem Rundgang zu der Stelle `walk` (Meter ab dem Ankunftsort). */
  private walkMarketTo(walk: number): void {
    this.leaveMarketEntry()
    // Rückwärts über den Ankunftsort: erst eine Runde weiterzählen, dann dorthin gehen.
    if (walk < 0) {
      this.panX += MARKET_LOOP
      this.grabWalk += MARKET_LOOP
      this.panTween.set(this.panX)
      walk += MARKET_LOOP
    }
    const distance = Math.abs(walk - this.marketWalk)
    this.panTo(this.treeStop + walk, THREE.MathUtils.clamp(0.5 + distance * 0.04, 0.7, 1.8))
  }

  /**
   * Nach dem Wischen auf dem Markt: zur nächsten Bude in Wischrichtung gleiten – wie beim Blättern.
   * Es rastet immer an einer Bude ein, nie am Ankunftsort beim Tor.
   */
  private snapToStation(): void {
    if (!this.inMarket) return
    const walk = this.marketWalk
    const moved = walk - this.grabWalk
    if (Math.abs(moved) < 0.05 && Math.abs(this.velocity) < 0.5) return
    let target = nearestShopWalk(walk)
    // Langsam losgelassen: die nächste Bude. Nur ein schneller Wisch blättert zur nächsten in
    // Wischrichtung weiter, auch wenn er noch nicht bis zur Hälfte reicht.
    const direction = Math.sign(this.velocity)
    if (Math.abs(this.velocity) > 3 && (target - walk) * direction < 0) {
      target = adjacentShopWalk(walk, direction > 0 ? 1 : -1)
    }
    this.walkMarketTo(target)
  }

  /** Der Baum wurde angetippt: Der Stern blitzt – und nach Haus 11 fliegt Santa vorbei. */
  private celebrateTree(): void {
    if (STRING_LIGHTS.value === STRINGS_ON) this.sky.flashChristmasStar()
    this.flySanta()
  }

  private panTo(x: number, duration?: number): void {
    const target = this.clampPan(x)
    const distance = Math.abs(target - this.panX)
    this.velocity = 0
    this.panTween.set(this.panX)
    void this.panTween.animate(
      target,
      duration ?? THREE.MathUtils.clamp(0.5 + distance * 0.03, 0.6, 2.4),
    )
  }

  /** Richtet die Kamera für Anflug und Eintreten auf den Eingang eines Ziels aus. */
  private aimAt(stop: Stop): void {
    this.entranceTarget = stop.entrance
    this.entrance.through = stop.entrance.through
    if (this.focus.value > 0) return
    // Kein Anflug im Gang: sofort übernehmen statt hinüberzugleiten.
    this.entrance.center.copy(stop.entrance.center)
    this.entrance.normal.copy(stop.entrance.normal)
    this.entrance.width = stop.entrance.width
    this.entrance.height = stop.entrance.height
  }

  /** Fährt die Kamera vor ein Haus (oder das Tor), ohne es anzufliegen. */
  goToHouse(day: number, instant = false): void {
    if (this.inMarket && !instant) return this.leaveMarket(() => this.goToHouse(day))
    if (instant) this.leaveMarketNow()
    const target = this.stop(day).panX()
    if (!instant) return this.panTo(target)
    this.velocity = 0
    this.panX = this.clampPan(target)
    this.panTween.set(this.panX)
  }

  /** Raus aus dem Markt: auf dem kürzeren Weg zurück zum Ankunftsort, dann `then` (z. B. zu einem Haus). */
  private leaveMarket(then: () => void): void {
    const walk = this.marketWalk % MARKET_LOOP
    this.inMarket = false
    this.leavingMarket = true
    // Auf dem Weg hinaus dreht man sich zum Baum – so wie man gekommen ist. Erst wenn beides
    // geschafft ist (Ankunftsort erreicht, Blick auf dem Baum), geht es weiter auf die Straße.
    this.marketFacesTree = true
    const home = walk > MARKET_LOOP / 2 ? MARKET_LOOP : 0
    const distance = Math.abs(home - walk)
    const duration = THREE.MathUtils.clamp(0.5 + distance * 0.03, 0.7, 1.6)
    const turning = this.marketTree.value < 0.99 ? this.marketTree.animate(1, duration) : Promise.resolve()
    this.velocity = 0
    this.panX = this.treeStop + walk
    this.panTween.set(this.panX)
    const walking = distance < 0.3 ? Promise.resolve() : this.panTween.animate(this.treeStop + home, duration)
    void Promise.all([turning, walking]).then(() => {
      this.panX = this.treeStop
      this.panTween.set(this.panX)
      then()
    })
  }

  /** Sofort raus aus dem Markt (Sprung ohne Weg, z. B. beim Start). */
  private leaveMarketNow(): void {
    if (!this.inMarket) return
    this.inMarket = false
    this.leavingMarket = true
  }

  /** Geht durch das offene Tor bis vor den Weihnachtsbaum. */
  goToTree(): void {
    if (!this.gateOpen) return
    // Schon im Markt: auf dem kürzeren Weg zurück zum Ankunftsort, nicht immer rückwärts.
    if (this.inMarket) {
      const walk = this.marketWalk % MARKET_LOOP
      this.walkMarketTo(walk > MARKET_LOOP / 2 ? MARKET_LOOP : 0)
      return
    }
    this.panTo(this.treeStop)
  }

  /**
   * Erster Besuch: Die Kamera kommt aus dem Wald die Waldstraße herunter, um die Kurven und am
   * Schild vorbei, und landet sanft in der Straßenansicht. Erfüllt sich, sobald sie dort steht.
   */
  arrive(seconds = 11): Promise<void> {
    this.arrival?.done()
    return new Promise((resolve) => {
      const progress = new Animated(0)
      this.arrival = { path: createArrivalPath(), progress, done: resolve }
      // Fertig ist die Ankunft erst, wenn sie ganz angekommen ist (siehe updateCamera) –
      // auch wenn sie unterwegs abgekürzt wird.
      void progress.animate(1, seconds, easeSine)
    })
  }

  /** Die Ankunft abkürzen (z. B. beim Antippen): Es geht gleich weiter in die Straßenansicht. */
  skipArrival(): void {
    const arrival = this.arrival
    if (!arrival || arrival.progress.value > 0.92) return
    void arrival.progress.animate(1, 1.6, easeSine)
  }

  get arriving(): boolean {
    return this.arrival !== null
  }

  /** true, solange ein Luftblick oder fester Platz (ganz oder teilweise) im Bild ist. */
  get overviewActive(): boolean {
    return this.aerialBlend.value > 0 || this.aerialBlend.moving
  }

  /** Schreibt den Namen der beschenkten Person über „Weihnachtsstraße“ aufs Schild am Anfang. */
  setSignOwner(owner: string | null): void {
    this.environment.setSignOwner(owner)
  }

  /** Schwebt über die Straße oder an einen festen Platz (mit null zurück auf die Straße). */
  overview(shot: OverviewShot | null): void {
    if (!shot) {
      // Gemächlich zurück auf die Straße – die Straßenansicht wartet schon am Ziel (siehe flow).
      if (this.aerialBlend.value > 0) void this.aerialBlend.animate(0, 4.8, easeSine)
      return
    }
    // Aus der Straßenansicht heraus startet der Luftblick dort, wo er hinsoll – das Überblenden
    // erledigt die Fahrt. Steht er schon, gleitet er von der alten zur neuen Einstellung.
    const fresh = this.aerialBlend.value === 0 && !this.aerialBlend.moving
    this.aerialShot = shot
    if (fresh) {
      this.computeAerialGoal()
      this.aerialView.position.copy(this.aerialGoal.position)
      this.aerialView.target.copy(this.aerialGoal.target)
      this.aerialView.fov = this.aerialGoal.fov
      this.aerialGlide.set(1)
    } else {
      // Ruhig von der jetzigen Einstellung zur neuen gleiten – sanft an- und auslaufend.
      this.aerialFrom.position.copy(this.aerialView.position)
      this.aerialFrom.target.copy(this.aerialView.target)
      this.aerialFrom.fov = this.aerialView.fov
      this.aerialGlide.set(0)
      void this.aerialGlide.animate(1, 3.8, easeSine)
    }
    if (this.aerialBlend.value < 1) void this.aerialBlend.animate(1, 2)
  }

  private computeAerialGoal(): void {
    const shot = this.aerialShot
    if (!shot) return
    if ('spot' in shot) {
      spotPose(shot.spot, this.layout, this.camera.aspect, this.aerialTime, this.aerialGoal)
      return
    }
    // Die Häuser stehen nicht nach Tagen sortiert – das richtige über seine Nummer suchen.
    const plot = this.layout.plots.find((entry) => entry.spec.day === shot.day) ?? this.layout.plots[0]
    aerialPose(shot, plot.x, this.camera.aspect, this.aerialTime, this.aerialGoal)
  }

  /** Fliegt nah an den Eingang heran (oder mit null zurück auf die Straße). */
  focusHouse(day: number | null): void {
    if (day === null) {
      if (this.focusDay === null) return
      this.focusDay = null
      void this.focus.animate(0, 0.8)
      return
    }
    if (this.inMarket) return this.leaveMarket(() => this.focusHouse(day))
    const stop = this.stop(day)
    this.aimAt(stop)
    this.focusDay = day
    this.panTo(stop.panX(), 1)
    void this.focus.animate(1, 1)
    if (this.turn.value !== 0) {
      void this.turn.animate(0, 0.9)
      this.options.onLookChange(0)
    }
  }

  /** Dreht den Blick: die Straße entlang zum Baum (1), zurück zu ihrem Anfang (−1) oder wieder geradeaus (0). */
  look(direction: LookDirection): void {
    if (this.focusDay !== null) return
    // Auf dem Rundgang erst zurück zum Ankunftsort, dann umdrehen.
    const walk = this.marketWalk
    if (direction < 0 && this.inMarket) {
      this.inMarket = false
      this.leavingMarket = true
    }
    if (direction < 0 && walk > 0.05) {
      const home = walk > MARKET_LOOP / 2 ? MARKET_LOOP : 0
      const duration = THREE.MathUtils.clamp(0.5 + Math.abs(home - walk) * 0.03, 0.7, 1.8)
      this.panTo(this.treeStop + home, duration)
      void this.turn.animate(direction, 1.3, easeInOut, duration)
      this.options.onLookChange(direction)
      return
    }
    // Vor dem Tor zeigt die Kamera ohnehin nach vorn – die Kehrtwende beginnt dann ohne Leerlauf.
    const facingGate = endTurn(this.panX, this.camera.aspect, this.streetEnd) >= 1
    if (direction < 0 && this.turn.value > 0 && facingGate) this.turn.set(0)
    void this.turn.animate(direction, 0.5 + Math.abs(direction - this.turn.value) * 0.8)
    this.options.onLookChange(direction)
  }

  /** Zeigt das Aufschließen vor dem Selfie: erst vor die Tür fahren, dann nach außen aufschwingen. */
  async playUnlock(day: number): Promise<void> {
    const stop = this.stop(day)
    if (!stop.opaqueDoor) return
    stop.heldDoor.set(0)
    this.focusHouse(day)
    await this.focus.animate(1, 0.9)
    await stop.heldDoor.animate(1, 1.35)
  }

  /** Öffnet Tür oder Tor und fährt ins gleißende Licht. Erfüllt sich, wenn die Kamera „drin“ ist. */
  /** `onMove` meldet, wann die Kamera wirklich losfährt – erst dann schwillt das Licht an (siehe flow). */
  async playEnter(day: number, onMove?: () => void): Promise<void> {
    const stop = this.stop(day)
    this.enteringStop = stop
    this.focusDay = day
    this.aimAt(stop)
    if (this.focus.value < 1 && !this.focus.moving) void this.focus.animate(1, 0.6)

    const { center, normal } = stop.entrance
    this.doorLight.position.copy(center)
    // Beim Tor liegt die Lichtfläche sonst genau auf den Querstreben der Flügel und flimmert mit
    // ihnen um die Wette – darum ein Stück dahinter: Das Licht scheint durch die Gitterstäbe.
    if (!stop.opaqueDoor) this.doorLight.position.addScaledVector(normal, -0.35)
    this.doorLight.rotation.y = Math.atan2(normal.x, normal.z)
    // Das Tor ist breiter als eine Haustür, und hinter seinen Gitterstäben liegt kein heller Flur.
    this.doorLight.scale.setScalar(stop.opaqueDoor ? 1 : 1.8)
    this.doorPortal.visible = stop.opaqueDoor
    this.doorLight.visible = true
    void this.doorOpen.animate(1, 1.15)
    if (stop.photoUrl) await this.dismissSelfie(stop)
    onMove?.()
    // Vor dem verschlossenen Tor nur ein Stück heranfahren – sonst landet die Kamera mitten in
    // Gitterstäben und Schloss. Den Rest übernimmt das gleißende Licht.
    const closedGate = stop === this.gate && !this.gateOpen
    await this.enter.animate(closedGate ? 0.45 : 1, closedGate ? 1.2 : 1.6, easeIn)
  }

  /**
   * Das Selfie steht in der offenen Tür: Es zeigt sich kurz (ein frisch aufgenommenes ploppt erst
   * auf) und verschwindet dann, bevor die Kamera hindurchfährt. Beim Verlassen ploppt es wieder auf.
   */
  private async dismissSelfie(stop: Stop): Promise<void> {
    const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    // Ein neues Selfie wird noch geladen – kurz darauf warten, aber nicht ewig.
    for (let waited = 0; waited < 1200 && (!stop.photo || stop.photoPop.moving); waited += 50) await pause(50)
    if (!stop.photo || this.enteringStop !== stop) return
    // Erst ansehen lassen (die Tür ist dann auch ganz offen), dann klein werden und weg.
    await stop.photoPop.animate(0, 0.45, easeIn, 0.7)
  }

  /**
   * Stellt die Kamera nach dem Besuch wieder auf die Straße. Wer das letzte
   * Rätsel gelöst hat, steht danach hinter dem Tor – vor dem Weihnachtsbaum.
   */
  finishLeave(day: number): void {
    const stop = this.stop(day)
    const throughGate = stop === this.gate && this.gateOpen
    this.enteringStop = null
    this.focusDay = null
    this.enter.set(0)
    this.focus.set(0)
    this.doorOpen.set(0)
    this.turn.set(0)
    this.doorLight.visible = false
    if (throughGate) this.gateSwing.set(1)
    this.velocity = 0
    this.panX = this.clampPan(throughGate ? this.treeStop : stop.panX())
    this.panTween.set(this.panX)
    this.updateDoors()
    this.options.onLookChange(0)
    // Gerade die Lichterkette entwirrt? Dann zum Baum schauen und zusehen, wie alles angeht.
    if (this.lightsReveal && this.lightsReveal.t < 0) {
      this.lightsReveal.t = 0
      this.look(1)
    }
    // Gerade Geschenke-Tetris gelöst? Dann regnet es jetzt Geschenke vor die Haustüren.
    if (this.presentDrop && this.presentDrop.t < 0) this.startPresentDrop()
    // Das Selfie ploppt noch einmal auf – jetzt sieht man es auch.
    if (stop.photo) {
      stop.photoPop.set(0)
      void stop.photoPop.animate(1, 0.8, easeOutBack, 0.7)
    }
  }

  /**
   * Öffnet das Tor dauerhaft (oder schließt es wieder): Die Flügel schwingen
   * auf, der Weg zum Baum ist frei. Beim ersten Aufruf steht es sofort richtig.
   */
  setGateOpen(open: boolean): void {
    const animate = this.gateKnown && this.running
    this.gateKnown = true
    this.market.setOpen(open, !animate)
    // Bei offenem Tor steckt der Schlüssel im Schloss – auch nach dem Neuladen.
    if (open) this.gateLock?.showInserted()
    else this.gateLock?.remove()
    if (open === this.gateOpen) return
    this.gateOpen = open
    // Die wartenden Eichhörnchen stürmen hinein, sobald sich die Flügel öffnen.
    if (animate && open && this.squirrelQueue?.group.visible) this.squirrelQueue.rush(this.time.value + 0.5)
    if (animate) void this.gateSwing.animate(open ? 1 : 0, 1.6)
    else this.gateSwing.set(open ? 1 : 0)
  }

  /** Ein Zustand pro Tag. Beim ersten Aufruf gehen die Lichter der bewohnten Häuser nacheinander an. */
  setHouseStates(states: readonly HouseState[]): void {
    let marked: Stop | null = null
    for (const [index, stop] of this.stops.entries()) {
      const state = states[index]
      const target = state?.awake ? 1 : 0
      const opened = stop.opaqueDoor && state?.opened === true
      if (opened && !stop.entranceLight) {
        const light = this.createDoorLight()
        light.group.position.copy(stop.entrance.center)
        light.group.rotation.y = Math.atan2(stop.entrance.normal.x, stop.entrance.normal.z)
        stop.entranceLight = light
        this.scene.add(light.group)
      }
      if (!this.statesApplied) stop.heldDoor.set(opened ? 1 : 0)
      else if (opened !== stop.opened) void stop.heldDoor.animate(opened ? 1 : 0, 1.15)
      stop.opened = opened
      if (state?.marked) marked ??= stop
      if (!this.statesApplied) {
        stop.power.set(0)
        if (target === 1) void stop.power.animate(1, 0.9, easeInOut, 0.6 + index * 0.1)
      } else if (target !== stop.powerTarget) {
        void stop.power.animate(target, 1.2)
      }
      stop.powerTarget = target
    }
    this.markedStop = marked
    this.statesApplied = true
    this.updateDoors()
  }

  /**
   * Lässt den Wichtel hinter der rechten Ecke von Haus `day` hervorlugen – oder
   * schickt ihn mit null wieder weg.
   */
  setPeekingElf(day: number | null): void {
    const plotIndex = day === null ? -1 : this.layout.plots.findIndex((plot) => plot.spec.day === day)
    if (plotIndex < 0) {
      if (this.elf) void this.elfShow.animate(0, 0.4, easeIn)
      return
    }
    if (this.elf?.day === day) {
      void this.elfShow.animate(1, 0.9, easeOutBack, 0.4)
      return
    }
    const plot = this.layout.plots[plotIndex]
    const next = this.layout.plots[plotIndex + 1]
    const cornerX = plot.x + plot.spec.width / 2
    // In schmalen Lücken etwas kleiner, damit er nicht im Nachbarhaus steckt.
    const gap = next ? next.x - next.spec.width / 2 - cornerX : 1
    const mesh = this.elf?.mesh ?? new THREE.Mesh(buildPeekingElf(), this.solidMaterial)
    if (!this.elf) {
      this.disposables.push(mesh.geometry)
      this.scene.add(mesh)
    }
    mesh.scale.setScalar(THREE.MathUtils.clamp((gap - 0.05) / 0.6, 0.6, 1.2))
    // Ganz hinter dem Haus: Nur der Kopf lugt an der hinteren rechten Ecke vorbei.
    mesh.position.set(cornerX, 0, -plot.spec.depth - 0.4)
    this.elf = { mesh, cornerX, day: day! }
    this.dressPeekingElf()
    if (!this.statesApplied) this.elfShow.set(1)
    else {
      this.elfShow.set(0)
      void this.elfShow.animate(1, 0.9, easeOutBack, 0.4)
    }
    this.updateElf(0)
  }

  /**
   * Stellt das Lebkuchenhaus (so verziert, wie es im Spiel gebaut wurde) ins mittlere
   * Fenster über der Haustür von Haus `day` – auf die Fensterbank. Mit null verschwindet es wieder.
   */
  setGingerbreadHouse(day: number | null, design: GingerbreadDesign | null = null): void {
    const plot = day === null ? undefined : this.layout.plots.find((p) => p.spec.day === day)
    if (!plot || !design) {
      if (this.gingerbread) this.gingerbread.mesh.visible = false
      return
    }
    const key = `${day}|${JSON.stringify(design)}`
    if (this.gingerbread?.key === key) {
      this.gingerbread.mesh.visible = true
      return
    }
    if (this.gingerbread) {
      this.gingerbread.mesh.removeFromParent()
      this.gingerbread.mesh.geometry.dispose()
    }
    const mesh = new THREE.Mesh(buildGingerbreadHouse(design), this.solidMaterial)
    const spec = plot.spec
    // Erstes Obergeschoss, mittlere Fensterachse; die Fensterbank liegt 0,6 m über dem Geschossboden.
    const floor = Math.min(1, spec.floors - 1)
    const sill = floor === 0 ? 1.05 : GROUND_FLOOR + (floor - 1) * UPPER_FLOOR + 0.6
    const column = Math.floor(spec.columns / 2)
    // Etwas schmaler als das Fenster, damit Süßigkeiten an den Dachenden nicht vom Rahmen verdeckt werden;
    // in der Tiefe flach, damit es nicht aus der Wand ragt.
    const scale = (0.76 / 1.1) * GINGER_SCALE
    mesh.scale.set(scale, scale, scale * 0.35)
    mesh.position.set(columnX(spec, column), sill + 0.03, 0.2)
    this.stop(spec.day).group.add(mesh)
    this.gingerbread = { mesh, key }
  }

  /**
   * Holzhacken geschafft: Hinter dem Fenster oben rechts von Haus `day` wirft ein Wichtel
   * Scheite in den Kamin, und aus dem Schornstein schlagen Flammen. Mit null ist der Kamin aus.
   */
  setFireplace(day: number | null): void {
    const hearth = day === null ? undefined : this.hearths.get(day)
    if (!hearth) {
      if (this.fireplace) {
        this.fireplace.window.group.visible = false
        if (this.fireplace.flames) this.fireplace.flames.points.visible = false
        if (this.inspecting?.id === 'fireplace') this.stopInspecting()
      }
      return
    }
    if (this.fireplace?.day !== day) {
      if (this.fireplace) {
        this.fireplace.window.group.removeFromParent()
        this.fireplace.window.dispose()
        this.fireplace.flames?.points.removeFromParent()
        this.fireplace.flames?.dispose()
      }
      const stop = this.stop(day!)
      const window = createFireplaceWindow(hearth)
      stop.group.add(window.group)
      const flames = stop.smokeOrigin ? createChimneyFlames(stop.smokeOrigin, this.time) : null
      if (flames) this.scene.add(flames.points)
      this.fireplace = { window, flames, day: day! }
      this.disposables.push(window)
      if (flames) this.disposables.push(flames)
    }
    this.fireplace!.window.group.visible = true
    if (this.fireplace!.flames) this.fireplace!.flames.points.visible = true
    this.fireplace!.window.update(this.time.value)
  }

  /**
   * Lichterketten-Schlamassel geschafft: Die entwirrte Kette hängt in bunten Bögen an der
   * Dachkante von Haus `day`. Mit null wird sie wieder abgenommen.
   */
  setLightChain(day: number | null, colors: readonly string[] = []): void {
    const eaves = day === null ? undefined : this.eaves.get(day)
    if (!eaves || !colors.length) {
      if (this.lightChain) this.lightChain.group.visible = false
      if (this.inspecting?.id === 'light-chain') this.stopInspecting()
      return
    }
    if (this.lightChain?.day !== day) {
      if (this.lightChain) this.lightChain.group.removeFromParent()
      const geometry = buildLightChain(eaves, colors)
      const glow = createGlowMaterial(this.time)
      const halo = createGlowMaterial(this.time, { halo: true })
      const group = new THREE.Group()
      group.add(
        new THREE.Mesh(geometry.solid, this.solidMaterial),
        new THREE.Mesh(geometry.glow, glow),
        new THREE.Mesh(geometry.halo, halo),
      )
      this.disposables.push(geometry.solid, geometry.glow, geometry.halo, glow, halo)
      this.stop(day!).group.add(group)
      this.lightChain = { group, day: day! }
    }
    this.lightChain!.group.visible = true
  }

  /** Hinter den oberen Fenstern von Haus `day` hüpft Santa von Keks zu Keks – mit null ist er weg. */
  setSantaWindows(day: number | null): void {
    const windows = day === null ? undefined : this.showcases.get(day)
    if (!windows) {
      if (this.santaWindows) this.santaWindows.windows.group.visible = false
      return
    }
    if (this.santaWindows?.day !== day) {
      if (this.santaWindows) {
        this.santaWindows.windows.group.removeFromParent()
        this.santaWindows.windows.dispose()
      }
      const santa = createSantaWindows(windows)
      this.disposables.push(santa)
      this.stop(day!).group.add(santa.group)
      this.santaWindows = { windows: santa, day: day! }
    }
    this.santaWindows!.windows.group.visible = true
    this.santaWindows!.windows.update(this.time.value)
  }

  /**
   * Schneekugel: Nach dem Lösen steht sie im Fenster von Haus `day` – auf der Fensterbank des
   * Erdgeschossfensters, das der Hausmitte am nächsten liegt. Mit null ist sie weg.
   */
  setSnowGlobe(day: number | null): void {
    const windows = day === null ? undefined : this.facadeWindows.get(day)
    const ground = windows?.filter((w) => w.y < GROUND_FLOOR)
    if (!ground?.length) {
      if (this.snowGlobe) this.snowGlobe.globe.group.visible = false
      if (this.inspecting?.id === 'snow-globe') this.stopInspecting()
      return
    }
    if (this.snowGlobe?.day !== day) {
      if (this.snowGlobe) {
        this.snowGlobe.globe.group.removeFromParent()
        this.snowGlobe.globe.dispose()
      }
      // In der Kugel steht die ganze Straße im Kleinen.
      const globe = createSnowGlobe(this.solidMaterial, {
        houses: this.layout.plots.map((plot) => ({
          x: plot.x,
          spec: plot.spec,
          windows: this.facadeWindows.get(plot.spec.day) ?? [],
          doorX: this.doors.get(plot.spec.day) ?? 0,
        })),
        lanterns: streetLanternXs(this.layout),
        gateX: this.layout.gateX,
        treeX: this.layout.treeX,
      })
      // Vor dem Fenster soll nichts Hohes stehen (Schneemann, Tanne …) – sonst sieht man die Kugel nicht.
      const spec = this.layout.plots.find((p) => p.spec.day === day)?.spec
      const blocked = (x: number) => {
        if (!spec) return false
        const columns = Array.from({ length: spec.columns }, (_, c) => c).filter((c) => c !== spec.door.column)
        const yard = spec.yard[columns.findIndex((c) => Math.abs(columnX(spec, c) - x) < 0.05)] ?? 'none'
        return yard !== 'none' && yard !== 'bush'
      }
      const score = (w: (typeof ground)[number]) => (blocked(w.x) ? 100 : 0) + Math.abs(w.x)
      const window = ground.reduce((best, w) => (score(w) < score(best) ? w : best))
      // Auf dem Holz der Fensterbank, so weit vor der Scheibe, dass die Fenstersprossen dahinter bleiben.
      globe.group.position.set(window.x, window.y - 0.03, 0.17)
      globe.setLabel(this.globeLabel)
      this.disposables.push(globe)
      this.stop(day!).group.add(globe.group)
      this.snowGlobe = { globe, day: day! }
    }
    this.snowGlobe!.globe.group.visible = true
  }

  /**
   * Stollen-Bergbau: Nach dem Lösen steht in Haus `day` ein angeschnittener Christstollen mit
   * Spitzhacke auf der Fensterbank – möglichst im Erdgeschoss nahe der Hausmitte, sonst im
   * ersten Stock, falls im Vorgarten etwas davor steht. Mit null ist er weg.
   */
  setStollenWindow(day: number | null): void {
    const windows = day === null ? undefined : this.facadeWindows.get(day)
    if (!windows?.length) {
      if (this.stollenWindow) this.stollenWindow.stollen.group.visible = false
      if (this.inspecting?.id === 'stollen-window') this.stopInspecting()
      return
    }
    if (this.stollenWindow?.day !== day) {
      if (this.stollenWindow) {
        this.stollenWindow.stollen.group.removeFromParent()
        this.stollenWindow.stollen.dispose()
      }
      const spec = this.layout.plots.find((p) => p.spec.day === day)?.spec
      // Steht im Vorgarten etwas Hohes (Schneemann, Tanne …) vor einem Erdgeschossfenster,
      // sähe man den Stollen nicht – dann lieber ein Stockwerk höher.
      const blocked = (w: (typeof windows)[number]) => {
        if (!spec || w.y >= GROUND_FLOOR) return false
        const columns = Array.from({ length: spec.columns }, (_, c) => c).filter((c) => c !== spec.door.column)
        const yard = spec.yard[columns.findIndex((c) => Math.abs(columnX(spec, c) - w.x) < 0.05)] ?? 'none'
        return yard !== 'none' && yard !== 'bush'
      }
      const floor = (w: (typeof windows)[number]) => (w.y < GROUND_FLOOR ? 0 : 1 + Math.floor((w.y - GROUND_FLOOR) / 2))
      const score = (w: (typeof windows)[number]) => (blocked(w) ? 100 : 0) + floor(w) * 10 + Math.abs(w.x)
      const window = windows.reduce((best, w) => (score(w) < score(best) ? w : best))
      const stollen = createStollenWindow(window.width)
      // Mitten im Fenster auf der Fensterbank, dicht an der Scheibe – nichts ragt über Rahmen oder Bank.
      // Höhe: Oberkante der Schneeschicht auf der Fensterbank (siehe `window` in houseBuilder.ts).
      stollen.group.position.set(window.x, window.y + 0.026, 0.15)
      this.disposables.push(stollen)
      this.stop(day!).group.add(stollen.group)
      this.stollenWindow = { stollen, day: day! }
    }
    this.stollenWindow!.stollen.group.visible = true
  }

  /**
   * Weihnachts-Postschalter: Vor Haus `day` steht am Gehweg ein roter Briefkasten. Solange das
   * Spiel offen ist, quellen Briefe heraus; danach nimmt er eigene Wunschzettel an (siehe
   * `setMailboxPosts`), die Fahne steht oben, und Briefe flattern davon. Mit null ist er weg.
   */
  setMailbox(day: number | null, done: boolean): void {
    const doorX = day === null ? undefined : this.doors.get(day)
    const spec = day === null ? undefined : this.layout.plots.find((p) => p.spec.day === day)?.spec
    if (doorX === undefined || !spec) {
      if (this.mailbox) this.mailbox.mailbox.group.visible = false
      if (this.inspecting?.id === 'mailbox') this.stopInspecting()
      return
    }
    if (this.mailbox?.day !== day) {
      if (this.mailbox) {
        this.mailbox.mailbox.group.removeFromParent()
        this.mailbox.mailbox.dispose()
      }
      const mailbox = createMailbox()
      mailbox.setPosted(this.mailboxPosts.posted, this.mailboxPosts.limit)
      mailbox.setAlert(this.mailboxAlert)
      // Neben der Tür, zur Hausecke hin, vorn am Gehweg – dort steht sonst nichts.
      const side = doorX <= 0 ? -1 : 1
      const limit = spec.width / 2 - 0.35
      mailbox.group.position.set(THREE.MathUtils.clamp(doorX + side * 1.45, -limit, limit), 0, 2.2)
      this.disposables.push(mailbox)
      this.stop(day!).group.add(mailbox.group)
      this.mailbox = { mailbox, day: day!, done }
    }
    this.mailbox!.done = done
    this.mailbox!.mailbox.setDone(done)
    this.mailbox!.mailbox.group.visible = true
    if (!done && this.inspecting?.id === 'mailbox') this.stopInspecting()
  }

  /**
   * Barber Klaus: Nach dem Barbershop steht vor Haus `day` eine Barbierstange auf dem Gehweg
   * (neben der Tür, zur Hausmitte hin). Mit null ist sie weg.
   */
  setBarberPole(day: number | null): void {
    const doorX = day === null ? undefined : this.doors.get(day)
    const spec = day === null ? undefined : this.layout.plots.find((p) => p.spec.day === day)?.spec
    if (doorX === undefined || !spec) {
      if (this.barberPole) this.barberPole.pole.group.visible = false
      return
    }
    if (this.barberPole?.day !== day) {
      if (this.barberPole) {
        this.barberPole.pole.group.removeFromParent()
        this.barberPole.pole.dispose()
      }
      const pole = createBarberPole(this.solidMaterial)
      // Dicht neben der Tür, zur Hausmitte hin und etwas vorn am Gehweg: Die Tännchen links und
      // rechts der Tür, Schneemann und Laterne stehen weiter außen bzw. weiter hinten.
      const side = doorX <= 0 ? 1 : -1
      const limit = spec.width / 2 - 0.35
      pole.group.position.set(THREE.MathUtils.clamp(doorX + side * 0.57, -limit, limit), 0, 2.45)
      this.disposables.push(pole)
      this.stop(day!).group.add(pole.group)
      this.barberPole = { pole, day: day! }
    }
    this.barberPole!.pole.group.visible = true
  }

  /**
   * „Neueröffnung!“: Banner quer über der Fassade von Haus `day`, zwischen Erdgeschoss und erstem
   * Stock – über der Hausnummer, unter den Fensterbänken. Mit null ist es abgehängt.
   */
  setOpeningBanner(day: number | null): void {
    const spec = day === null ? undefined : this.layout.plots.find((p) => p.spec.day === day)?.spec
    if (!spec) {
      if (this.opening) this.opening.banner.group.visible = false
      return
    }
    if (this.opening?.day !== day) {
      if (this.opening) {
        this.opening.banner.group.removeFromParent()
        this.opening.banner.dispose()
      }
      const banner = createOpeningBanner(spec.width - 0.55, this.time, this.solidMaterial)
      banner.group.position.set(0, GROUND_FLOOR + 0.12, 0)
      this.disposables.push(banner)
      this.stop(day!).group.add(banner.group)
      this.opening = { banner, day: day! }
    }
    this.opening!.banner.group.visible = true
  }

  /**
   * Frostflipper: Nach dem Lösen steht vor Haus `day` ein kleiner Flipperautomat auf dem Gehweg,
   * auf der Seite ohne Tür. Antippen holt ihn heran und zeigt den Rekord. Mit null ist er weg.
   */
  setPinballMachine(day: number | null, best = 0): void {
    const doorX = day === null ? undefined : this.doors.get(day)
    if (doorX === undefined) {
      if (this.pinball) this.pinball.machine.group.visible = false
      if (this.inspecting?.id === 'pinball') this.stopInspecting()
      return
    }
    if (this.pinball?.day !== day) {
      if (this.pinball) {
        this.pinball.machine.group.removeFromParent()
        this.pinball.machine.dispose()
      }
      const machine = createPinballMachine(this.time, this.solidMaterial)
      machine.group.position.set(doorX <= 0 ? 0.5 : -0.5, 0, 2)
      this.disposables.push(machine)
      this.stop(day!).group.add(machine.group)
      this.pinball = { machine, day: day!, best }
    }
    this.pinball!.best = best
    this.pinball!.machine.group.visible = true
  }

  /** Wie viele eigene Wunschzettel schon im Briefkasten sind (von höchstens `limit`). */
  setMailboxPosts(posted: number, limit: number): void {
    if (posted === this.mailboxPosts.posted && limit === this.mailboxPosts.limit) return
    this.mailboxPosts = { posted, limit }
    this.mailbox?.mailbox.setPosted(posted, limit)
    if (this.inspecting?.id === 'mailbox') this.announceInspect()
  }

  /** Macht mit einem roten Ausrufezeichen auf den noch unbenutzten Briefkasten aufmerksam. */
  setMailboxAlert(on: boolean): void {
    if (on === this.mailboxAlert) return
    this.mailboxAlert = on
    this.mailbox?.mailbox.setAlert(on)
  }

  /** Ein Wunschzettel wurde eben eingeworfen: Klappe auf, Umschlag hinein. */
  postWish(): void {
    this.mailbox?.mailbox.post()
  }

  /** Die Zettel am Wunschbrett auf dem Weihnachtsmarkt. */
  setWishes(notes: readonly WishNote[], total: number): void {
    this.market.setWishes(notes, total)
    if (this.inspecting?.id === 'market-wishes') this.announceInspect()
  }

  /** Aufschrift für das Messingschild am Sockel der Schneekugel. */
  setSnowGlobeLabel(text: string): void {
    this.globeLabel = text
    this.snowGlobe?.globe.setLabel(text)
  }

  /** Herangeholt: aufs Handy hören (iOS fragt beim ersten Mal – das Antippen ist der Anlass). */
  private listenToGlobe(on: boolean): void {
    this.stopGlobeShake?.()
    this.stopGlobeShake = null
    if (!on) return
    let active = true
    this.stopGlobeShake = () => {
      active = false
    }
    void requestMotion().then((granted) => {
      if (!granted || !active) return
      const stop = listenShake((sample) => this.snowGlobe?.globe.shake(sample.x, sample.y, sample.strength))
      this.stopGlobeShake = () => {
        active = false
        stop()
      }
    })
  }

  /** Wirbelt Schnee der Straße auf (Anteil 0 … 1). */
  private stirStreetSnow(amount: number): void {
    this.snowStir = Math.min(1, this.snowStir + amount)
    this.snowStirHold = SNOW_STIR_HOLD
    // Wer weiter schüttelt, wirbelt auch den schon gelandeten Schnee wieder auf.
    this.snowRefill = -1
    const eased = this.snowStir * this.snowStir * (3 - 2 * this.snowStir)
    SNOW_THAW.value = Math.max(SNOW_THAW.value, eased * 0.9)
    // Was liegen bleibt, wird dünn – überall gleich.
    SNOW_DEPTH.value = Math.min(SNOW_DEPTH.value, 1 - (SNOW_THAW.value / 0.9) * 0.88)
  }

  /** Wie viel Schnee gerade noch in der Luft ist (0 … 1) – so lange schneit es kräftiger. */
  private get airborneSnow(): number {
    if (SNOW_THAW.value === 0) return 0
    return this.snowRefill < 0 ? this.snowStir : this.snowStir * (1 - this.snowRefill)
  }

  /** Kugel wackeln lassen; kräftiges Schütteln hebt den Schnee von Dächern und Wegen. */
  private updateSnowGlobe(dt: number): void {
    const globe = this.snowGlobe?.globe
    let lift = 0
    if (globe?.group.visible) {
      globe.update(dt)
      // Ab etwa sechs m/s² geht es los, mit kräftigem Schütteln ist nach knapp einer Sekunde fast alles oben.
      if (globe.energy > 6) this.stirStreetSnow(Math.min(1, (globe.energy - 6) / 14) * 1.2 * dt)
      lift = Math.min(1, Math.max(0, (globe.energy - 4) / 10))
    }
    // Aufsteigender Schnee: setzt schnell ein und hört nach dem Schütteln sanft auf.
    if (this.liftBurst > 0) {
      this.liftBurst -= dt
      lift = 1
    }
    // Langsam ausklingen: Wer gleich zurück auf die Straße geht, sieht den Schnee noch aufsteigen.
    const rate = lift > this.liftLevel ? 8 : 0.7
    this.liftLevel += (lift - this.liftLevel) * (1 - Math.exp(-rate * dt))
    if (this.liftLevel < 0.002 && lift === 0) this.liftLevel = 0
    if (SNOW_THAW.value === 0) return
    if (this.snowStirHold > 0) {
      this.snowStirHold -= dt
      if (this.snowStirHold <= 0) this.snowRefill = 0
    } else {
      // Danach sinkt der Schnee zurück – wie in der Kugel, überall zugleich: Auf Boden und
      // Dächern liegt erst feiner Puder, dann wird die Schneedecke überall gleichmäßig dicker.
      this.snowRefill += dt / SNOW_SETTLE
      if (this.snowRefill >= 1) {
        this.snowRefill = -1
        this.snowStir = 0
        SNOW_THAW.value = 0
        SNOW_DEPTH.value = 1
      } else {
        SNOW_DEPTH.value = Math.max(SNOW_DEPTH.value, 0.12 + 0.88 * this.snowRefill)
      }
    }
    SNOW_REFILL.value = this.snowRefill
    this.snowfall.setAmount(Math.max(this.baseSnowAmount, this.airborneSnow))
  }

  /** Trifft ein Tipp (Bildschirmkoordinaten) dieses Objekt? */
  private hitsObject(clientX: number, clientY: number, object: THREE.Object3D): boolean {
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    return this.raycaster.intersectObject(object, true).length > 0
  }

  /** Die Fenster von Haus `day` sind vereist und zugeschneit – mit null tauen sie auf. */
  setFrostedWindows(day: number | null): void {
    const windows = day === null ? undefined : this.facadeWindows.get(day)
    if (!windows) {
      if (this.frosted) this.frosted.windows.group.visible = false
      return
    }
    if (this.frosted?.day !== day) {
      if (this.frosted) {
        this.frosted.windows.group.removeFromParent()
        this.frosted.windows.dispose()
      }
      const frosted = createFrostedWindows(windows)
      this.disposables.push(frosted)
      this.stop(day!).group.add(frosted.group)
      this.frosted = { windows: frosted, day: day! }
    }
    this.frosted!.windows.group.visible = true
  }

  /**
   * Schneeflocken-Schnitt: Die selbst geschnittenen Flocken (als SVG-Bild der Scheibe) kleben
   * im größten Fenster von Haus `day`. Mit null verschwinden sie wieder.
   */
  setPaperSnowflakes(day: number | null, svg: string | null = null): void {
    const windows = day === null ? undefined : this.facadeWindows.get(day)
    if (!windows?.length || svg === null) {
      if (this.paperFlakes) this.paperFlakes.flakes.group.visible = false
      if (this.inspecting?.id === 'paper-snowflakes') this.stopInspecting()
      return
    }
    if (this.paperFlakes?.day !== day) {
      if (this.paperFlakes) {
        this.paperFlakes.flakes.group.removeFromParent()
        this.paperFlakes.flakes.dispose()
      }
      const window = windows.reduce((best, w) => (w.width * w.height > best.width * best.height ? w : best))
      const flakes = createPaperSnowflakes(window)
      this.disposables.push(flakes)
      this.stop(day!).group.add(flakes.group)
      this.paperFlakes = { flakes, day: day! }
    }
    this.paperFlakes!.flakes.group.visible = true
    this.paperFlakes!.flakes.show(svg)
  }

  /** Lichterketten an Häusern und Bäumen an- oder ausschalten (an erst nach Haus 3). */
  setStringLights(on: boolean): void {
    // Steht der große Auftritt noch aus oder läuft er gerade, bestimmt er selbst, was leuchtet.
    if (this.lightsReveal) return
    STRING_LIGHTS.value = on ? STRINGS_ON : STRINGS_OFF
    this.sky.setChristmasStar(on)
  }

  /**
   * Haus 3 wurde eben gelöst: Die Ketten bleiben noch aus. Sobald man wieder auf der Straße
   * steht, dreht sich der Blick zum Baum und die Lichter gehen Haus für Haus an – 1 bis 24.
   */
  prepareLightsReveal(): void {
    STRING_LIGHTS.value = STRINGS_OFF
    this.sky.setChristmasStar(false)
    const steps = this.revealSteps()
    // Wann jeder Schritt dran ist: erst gemächlich, dann immer schneller.
    const times: number[] = []
    let at = REVEAL_DELAY
    steps.forEach((_, i) => {
      times.push(at)
      at += REVEAL_STEP / REVEAL_SPEEDUP ** i
    })
    this.lightsReveal = { t: -1, steps, times }
  }

  /** Die Grenzen, bis zu denen nacheinander alles leuchtet: nach jedem Haus, dann Allee, Tor, Platz. */
  private revealSteps(): number[] {
    const { plots } = this.layout
    const steps = plots.map((plot, i) => {
      const next = plots[i + 1]
      return next ? (plot.x + plot.spec.width / 2 + next.x - next.spec.width / 2) / 2 : plot.x + plot.spec.width / 2 + 0.5
    })
    // Die Allee in zwei Schritten, dann das Tor (24), die Laternen am Platz und zuletzt der große Baum
    const end = steps[steps.length - 1]
    const { gateX, treeX } = this.layout
    steps.push(end + (gateX - end) / 2, gateX + 2, treeX - 3, STRINGS_ON)
    return steps
  }

  /** Der Sternblitz erhellt kurz die ganze Straße in warmem Licht. */
  private updateFlashLight(): void {
    const flash = this.sky.flashLight()
    this.skyLight.intensity = 2.4 * (1 + 0.9 * flash)
    this.skyLight.color.set('#b9c6ff').lerp(FLASH_COLOR, flash * 0.8)
    this.moonlight.intensity = 1.5 * (1 + 1.6 * flash)
    this.moonlight.color.set('#dfe5ff').lerp(FLASH_COLOR, flash)
    // Feuerwerk: Jede Rakete taucht Schnee und Dächer kurz in ihre Farbe.
    const { strength, color } = this.market.flash
    if (strength <= 0) return
    this.skyLight.intensity *= 1 + 0.75 * strength
    this.skyLight.color.lerp(color, Math.min(0.6, strength * 0.55))
  }

  private updateLightsReveal(dt: number): void {
    const reveal = this.lightsReveal
    if (!reveal || reveal.t < 0) return
    reveal.t += dt
    let index = -1
    while (index + 1 < reveal.times.length && reveal.t >= reveal.times[index + 1]) index++

    if (index < 0) return
    STRING_LIGHTS.value = reveal.steps[index]
    // Ganz zum Schluss: der große Stern erscheint mit einem Lichtblitz.
    if (index === reveal.steps.length - 1 && !reveal.starred) {
      reveal.starred = true
      this.sky.flashChristmasStar()
    }
    // Kurz bewundern, dann wieder zu den Häusern schauen.
    if (index === reveal.steps.length - 1 && reveal.t > reveal.times[index] + REVEAL_LINGER) {
      STRING_LIGHTS.value = STRINGS_ON
      this.lightsReveal = null
      this.look(0)
    }
  }

  /** Vor Tag 14 hat die Garage noch keinen Korb – im Spiel von Haus 14 wird er angeschraubt. */
  setGarageHoop(visible: boolean): void {
    if (!visible) {
      if (this.garageHoop) this.garageHoop.visible = false
      return
    }
    if (!this.garageHoop) {
      const geometry = buildHoop()
      const glow = createGlowMaterial(this.time)
      const halo = createGlowMaterial(this.time, { halo: true })
      const group = new THREE.Group()
      group.position.x = this.layout.garage.x
      group.add(new THREE.Mesh(geometry.solid, this.solidMaterial), new THREE.Mesh(geometry.glow, glow), new THREE.Mesh(geometry.halo, halo))
      this.disposables.push(geometry.solid, geometry.glow, geometry.halo, glow, halo)
      this.scene.add(group)
      this.garageHoop = group
    }
    this.garageHoop.visible = true
  }

  /** Weihnachtskugelball geschafft: Ab jetzt lässt sich auf der Straße der Korb über der Garage antippen. */
  setHoopShot(enabled: boolean): void {
    if (!enabled) {
      if (this.hoopShot) this.hoopShot.group.visible = false
      return
    }
    if (!this.hoopShot) {
      this.hoopShot = new HoopShot(this.layout.garage.x)
      this.scene.add(this.hoopShot.group)
      this.disposables.push(this.hoopShot)
    }
    this.hoopShot.group.visible = true
  }

  /**
   * Glühwein-Fieber geschafft: Der Glühweinstand steht ab dann dauerhaft auf dem Gehweg vor
   * Haus `day`, neben der Haustür – ein Wichtel steht als Barkeeper dahinter und rührt im Topf.
   * Mit null wird er wieder abgebaut.
   */
  setGluehweinStand(day: number | null): void {
    const offset = day === null ? undefined : this.standSpots.get(day)
    if (offset === undefined) {
      if (this.gluehweinStand) this.gluehweinStand.group.visible = false
      if (this.inspecting?.id === 'gluehwein-stand') this.stopInspecting()
      this.placePresentStacks()
      return
    }
    if (this.gluehweinStand?.day !== day) {
      if (this.gluehweinStand) this.gluehweinStand.group.removeFromParent()
      const stand = createGluehweinStand(this.solidMaterial, this.time, { bartender: true })
      stand.group.position.set(offset, 0, GLUEHWEIN_STAND_Z)
      this.disposables.push(stand)
      this.stop(day!).group.add(stand.group)
      this.gluehweinStand = { group: stand.group, update: stand.update, day: day! }
    }
    this.gluehweinStand!.group.visible = true
    this.placePresentStacks()
  }

  /** Nach dem Wohnzimmer-Abenteuer sitzt die Katze draußen auf dem Balkon von Haus `day` – mit null ist sie wieder drin. */
  setBalconyCat(day: number | null): void {
    const spot = day === null ? undefined : this.balconies.get(day)
    if (!spot) {
      if (this.balconyCat) this.balconyCat.root.visible = false
      if (this.inspecting?.id === 'balcony-cat') this.stopInspecting()
      return
    }
    if (!this.balconyCat) {
      const cat = buildBalconyCat()
      const group = new THREE.Group()
      const tail = new THREE.Mesh(cat.tail, this.solidMaterial)
      tail.position.copy(cat.tailBase)
      group.add(new THREE.Mesh(cat.body, this.solidMaterial), tail)
      this.disposables.push(cat.body, cat.tail)
      // Etwas größer als echt, damit man sie von der Straße aus erkennt – etwas links
      // von der Mitte, damit sie zwischen den Gitterstäben gut zu sehen ist.
      group.scale.setScalar(1.35)
      group.position.set(-0.3, 0, -0.05)
      group.rotation.y = 0.25
      // Unsichtbare Tippfläche über den ganzen Balkon – die Katze allein ist zu klein zum Treffen.
      const hitGeometry = new THREE.BoxGeometry(1.85, 1.2, 1.05)
      const hitbox = new THREE.Mesh(hitGeometry, this.solidMaterial)
      hitbox.position.set(0, 0.5, 0.02)
      hitbox.visible = false
      this.disposables.push(hitGeometry)
      const root = new THREE.Group()
      root.add(group, hitbox)
      this.balconyCat = { root, group, tail, day: day! }
    }
    const cat = this.balconyCat
    cat.root.position.copy(spot)
    if (cat.day !== day || !cat.root.parent) this.stop(day!).group.add(cat.root)
    cat.day = day!
    cat.root.visible = true
  }

  /** Geschenke-Tetris geschafft: Vor jeder Haustür der Straße stapeln sich Geschenke – mit false sind sie wieder weg. */
  setPresentStacks(enabled: boolean): void {
    this.presentStacksOn = enabled
    if (!enabled && this.inspecting?.id.startsWith('present-stack')) this.stopInspecting()
    if (enabled && !this.presentStacks) {
      this.presentStacks = [...this.doors].flatMap(([day, doorX]) =>
        ([-1, 1] as const).map((side) => {
          const geometry = buildEntrancePresents(day, doorX, side)
          this.disposables.push(geometry)
          const mesh = new THREE.Mesh(geometry, this.solidMaterial)
          this.stop(day).group.add(mesh)
          return { day, side, mesh }
        }),
      )
    }
    this.placePresentStacks()
  }

  /**
   * Haus 23 wurde eben gelöst: Die Stapel warten noch hoch über den Dächern. Zurück auf der
   * Straße fallen sie herunter – erst vor den Häusern in der Nähe, dann immer weiter weg.
   */
  preparePresentDrop(): void {
    this.presentDrop = { t: -1, delays: [] }
  }

  private startPresentDrop(): void {
    const drop = this.presentDrop
    if (!drop) return
    drop.t = 0
    drop.delays = (this.presentStacks ?? []).map(({ day, side }) => {
      const doorX = this.stop(day).group.position.x + (this.doors.get(day) ?? 0)
      const jitter = ((day * 7 + (side + 1) * 3) % 10) / 10
      return 0.6 + Math.min(4, Math.abs(doorX - this.panX) * 0.045) + jitter * 0.35
    })
  }

  private updatePresentDrop(dt: number): void {
    const drop = this.presentDrop
    if (!drop || !this.presentStacks) return
    if (drop.t >= 0) drop.t += dt
    let falling = false
    this.presentStacks.forEach(({ mesh }, i) => {
      if (drop.t < 0) {
        mesh.position.y = PRESENT_DROP_HEIGHT * 3
        falling = true
        return
      }
      const since = drop.t - drop.delays[i]
      const landing = Math.sqrt((2 * PRESENT_DROP_HEIGHT) / PRESENT_GRAVITY)
      if (since < landing) {
        // Freier Fall aus dem Nachthimmel …
        mesh.position.y = PRESENT_DROP_HEIGHT - 0.5 * PRESENT_GRAVITY * Math.max(0, since) ** 2
        falling = true
      } else {
        // … und ein kleiner Hopser beim Aufsetzen.
        const after = since - landing
        mesh.position.y = Math.abs(Math.sin(after * 11)) * 0.22 * Math.exp(-after * 6)
        if (after < 1) falling = true
      }
    })
    if (!falling) {
      for (const { mesh } of this.presentStacks) mesh.position.y = 0
      this.presentDrop = null
    }
  }

  /** Steht der Glühweinstand neben einer Tür, bleibt auf seiner Seite der Platz frei. */
  private placePresentStacks(): void {
    const stand = this.gluehweinStand?.group.visible ? this.gluehweinStand : null
    for (const { day, side, mesh } of this.presentStacks ?? []) {
      const blocked = stand?.day === day && Math.sign((this.standSpots.get(day) ?? 0) - (this.doors.get(day) ?? 0)) === side
      mesh.visible = this.presentStacksOn && !blocked
    }
  }

  private updateBalconyCat(): void {
    const cat = this.balconyCat
    if (!cat?.root.visible) return
    const t = this.time.value
    // Schwanz wedelt gemächlich, ab und zu zuckt die Spitze.
    cat.tail.rotation.y = Math.sin(t * 1.3) * 0.45 + Math.max(0, Math.sin(t * 0.37)) ** 8 * Math.sin(t * 14) * 0.25
    cat.tail.rotation.z = Math.sin(t * 0.9) * 0.12
  }

  /** Die Gesamtzahlen aller Straßen auf der Anzeigetafel am Baum. */
  setBoardStats(stats: BoardStats | null): void {
    this.market.setStats(stats)
  }

  /** Die zuletzt fertig gemachte Frisur aus dem Barbershop (Code) – Santa trägt sie auf dem Markt. */
  setSantaHaircut(code: string | null): void {
    this.market.setSantaHaircut(code)
    if (this.inspecting?.id === 'market-santa' && !this.inspectables().some((item) => item.id === 'market-santa')) this.stopInspecting()
  }

  /** Münzen und Einkäufe auf dem Markt: Trophäen schmücken Markt, Tor und Straße. */
  setShop(shop: Shop, squirrels: number): void {
    this.market.setShop(shop, squirrels)
    this.shop = shop
    this.dressPeekingElf()
  }

  /** Auch der Wichtel an der Ecke von Haus 9 bekommt rote Nase und Lebkuchenherz. */
  private dressPeekingElf(): void {
    if (!this.elf || !this.shop) return
    if (!this.elfGear) {
      this.elfGear = createElfGear(this.solidMaterial, null, PEEKING_ELF_GEAR)
      this.elf.mesh.add(this.elfGear.body, this.elfGear.head)
    }
    this.elfGear.set(this.shop.owned.includes('round'), this.shop.owned.includes('heart'))
  }

  /** Aufhängung der Herrnhuter Sterne: über jeder Haustür, an der Fassade. */
  private doorStarSpots(): THREE.Vector3[] {
    return [...this.doors].map(([day, doorX]) => {
      const { x, z } = this.stop(day).group.position
      return new THREE.Vector3(x + doorX, GROUND_FLOOR + 0.72, z + 0.06)
    })
  }

  /** Wer auf dem Weihnachtsmarkt zu Besuch ist, richtet sich nach den gelösten Tagen. */
  setMarketGuests(days: readonly number[]): void {
    this.market.setGuests(new Set(days))
    if (this.inspecting?.id.startsWith('market-')) {
      const still = this.inspectables().some((item) => item.id === this.inspecting?.id)
      if (!still) this.stopInspecting()
    }
  }

  /** Nach Santa Bibber (Haus 11) fliegt der Weihnachtsmann bei jedem Blick zum Baum vorbei. */
  setSantaFlyby(enabled: boolean): void {
    this.flybyEnabled = enabled
    if (!enabled && this.flyby) {
      this.flyby.active = false
      this.flyby.group.visible = false
    }
  }

  /**
   * Schickt den Schlitten einmal von links nach rechts über den Baum – aus Sicht der Kamera,
   * die gerade die Straße entlang zum Baum schaut. Ohne gelöstes Haus 11 passiert nichts.
   */
  flySanta(): void {
    if (!this.flybyEnabled) return
    if (!this.flyby) {
      const group = buildSleighWithSanta(this.solidMaterial)
      group.visible = false
      group.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.geometry) this.disposables.push(mesh.geometry)
      })
      this.scene.add(group)
      this.flyby = { group, t: 0, active: false }
    }
    // Läuft er schon, darf er erst zu Ende fliegen.
    if (this.flyby.active) return
    this.flyby.t = -FLYBY_DELAY
    this.flyby.active = true
  }

  private updateFlyby(dt: number): void {
    const flyby = this.flyby
    if (!flyby?.active) return
    flyby.t += dt
    const u = flyby.t / FLYBY_SECONDS
    flyby.group.visible = u >= 0 && u <= 1
    if (u > 1) {
      flyby.active = false
      return
    }
    if (u < 0) return
    // In echter Entfernung und Größe: knapp hinter dem Baum, ein paar Meter über der Spitze.
    // Er zieht von Bildrand zu Bildrand – je weiter weg, desto länger der Weg.
    const camera = this.camera.position
    const x = this.layout.treeX + FLYBY_BEHIND_TREE
    const distance = Math.max(10, x - camera.x)
    const across = Math.max(14, distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect * 1.15)
    const y = TREE_HEIGHT + FLYBY_ABOVE_TREE + Math.sin(u * Math.PI) * 1.2
    flyby.group.position.set(x, y, TREE_Z - across + u * across * 2)
    // Der Schlitten fährt in +x; gedreht fliegt er nach +z – vom Baum aus gesehen nach rechts.
    flyby.group.rotation.set(Math.sin(this.time.value * 2.4) * 0.05, -Math.PI / 2, Math.sin(this.time.value * 2.4 + 1) * 0.06)
  }

  /** Hinter Haus 8 fährt der Skiwichtel, sobald sein Spiel gelöst ist. */
  setSkiHalfpipe(visible: boolean): void {
    if ((this.skiHalfpipe?.group.visible ?? false) === visible) return
    if (!this.skiHalfpipe) {
      const halfpipe = createSkiHalfpipe(this.solidMaterial)
      halfpipe.group.position.copy(this.environment.halfpipeSite)
      this.scene.add(halfpipe.group)
      this.disposables.push(halfpipe)
      this.skiHalfpipe = halfpipe
    }
    this.skiHalfpipe.group.visible = visible
    this.environment.setHalfpipeClearing(visible)
    if (visible) this.skiHalfpipe.update(this.time.value)
    else if (this.inspecting?.id === 'ski-halfpipe') this.stopInspecting()
  }

  /**
   * Alles, was man nach gelösten Spielen antippen und heranzoomen kann. Neue Easter Eggs
   * aus späteren Spielen bekommen hier einfach einen Eintrag.
   */
  private inspectables(): Inspectable[] {
    const list: Inspectable[] = []
    const world = (object: THREE.Object3D, x = 0, y = 0, z = 0) => object.localToWorld(new THREE.Vector3(x, y, z))
    /** Von vorn auf einen Punkt schauen, aus `distance` Metern, leicht erhöht. */
    const front = (target: THREE.Vector3, distance: number, fov = 38, lift = 0.25) =>
      (out: { position: THREE.Vector3; target: THREE.Vector3; fov: number }) => {
        out.target.copy(target)
        out.position.set(target.x, target.y + lift, target.z + distance)
        out.fov = fov
      }

    const conveyor = this.conveyor
    if (conveyor?.conveyor.group.visible) {
      const box = new THREE.Box3().setFromObject(conveyor.conveyor.group)
      list.push({ id: 'cakes', label: 'Kuchen-Förderband', object: conveyor.conveyor.group, view: front(box.getCenter(new THREE.Vector3()), 4.2) })
    }
    const santaWindows = this.santaWindows
    if (santaWindows?.windows.group.visible) {
      const box = new THREE.Box3().setFromObject(santaWindows.windows.group)
      list.push({ id: 'santa-windows', label: 'Santa hüpft im Obergeschoss', object: santaWindows.windows.group, view: front(box.getCenter(new THREE.Vector3()), 4.2) })
    }
    const reindeer = this.reindeer
    if (reindeer?.group.visible) {
      list.push({ id: 'reindeer', label: 'Rentier im Giebel', object: reindeer.group, view: (out) => front(world(reindeer.group), 3.6, 38, -0.4)(out) })
    }
    const elf = this.elf
    if (elf?.mesh.visible) {
      const plot = this.layout.plots.find((p) => p.spec.day === elf.day)
      const next = this.layout.plots.find((p) => p.spec.day === elf.day + 1)
      const gapX = next ? (elf.cornerX + next.x - next.spec.width / 2) / 2 : elf.cornerX + 0.5
      list.push({
        id: 'elf',
        label: 'Wichtel hinter Haus 9',
        object: elf.mesh,
        hidden: true,
        // Die Lücke ist schmal: ohne kleinere Nahgrenze schneidet die Kamera die Hauswand von Haus 10 an.
        throughGap: true,
        view: (out) => {
          // Durch die Lücke zwischen den Häusern nach hinten schauen – etwas rechts der Mitte,
          // damit der Wichtel hinter der Ecke von Haus 9 zu sehen ist.
          const head = world(elf.mesh, 0.06, 1.05, 0)
          out.target.set(elf.cornerX + 0.1, head.y, head.z)
          out.position.set(gapX + 0.13, 1.5, -(plot?.spec.depth ?? 4) + 2.4)
          out.fov = 42
        },
      })
    }
    const easel = this.easel
    if (easel?.group.visible) {
      list.push({ id: 'easel', label: 'Bild auf der Staffelei', object: easel.group, view: (out) => front(world(easel.group, 0, 1.12, 0.06), 2.3, 38, 0.1)(out) })
    }
    const ginger = this.gingerbread
    if (ginger?.mesh.visible) {
      list.push({ id: 'gingerbread', label: 'Lebkuchenhaus im Fenster', object: ginger.mesh, view: (out) => front(world(ginger.mesh, 0, 110, 0), 1.9, 38, 0.1)(out) })
    }
    const snowGlobe = this.snowGlobe?.globe
    if (snowGlobe?.group.visible) {
      list.push({
        id: 'snow-globe',
        label: 'Die Straße in der Schneekugel – Handy schütteln oder antippen',
        object: snowGlobe.group,
        focus: (on) => this.listenToGlobe(on),
        // Nah heran: Die lange Kugel samt Sockel soll gerade so ins Bild passen.
        view: (out) => {
          const fitWidth = (snowGlobe.width + 0.08) / (2 * Math.tan(THREE.MathUtils.degToRad(38 / 2)) * this.camera.aspect)
          front(world(snowGlobe.center), Math.max(1.3, fitWidth), 38, 0.05)(out)
        },
      })
    }
    const pinball = this.pinball
    if (pinball?.machine.group.visible) {
      const { group, center } = pinball.machine
      list.push({
        id: 'pinball',
        label: pinball.best > 0 ? `Der Frostflipper – dein Rekord: ${pinball.best.toLocaleString('de-DE')} Punkte` : 'Der Frostflipper',
        object: group,
        // Schräg von oben, damit man auf die Spielfläche schaut.
        view: front(world(group, center.x, center.y, center.z), 2.1, 38, 1.15),
      })
    }
    const stollen = this.stollenWindow?.stollen
    if (stollen?.group.visible) {
      list.push({
        id: 'stollen-window',
        label: 'Ein Stollen aus dem Stollen – mit Rosinen und Marzipankern',
        object: stollen.group,
        // Nah heran: Der ganze Teller soll gerade so ins Bild passen.
        view: (out) => {
          const fitWidth = (stollen.width + 0.25) / (2 * Math.tan(THREE.MathUtils.degToRad(38 / 2)) * this.camera.aspect)
          front(world(stollen.group, stollen.center.x, stollen.center.y, stollen.center.z), Math.max(1.2, fitWidth), 38, 0.3)(out)
          // Ein wenig von rechts, damit man auf die Schnittfläche mit Rosinen und Marzipan sieht.
          out.position.x += 0.28
        },
      })
    }
    const mailbox = this.mailbox
    if (mailbox?.done && mailbox.mailbox.group.visible) {
      const box = mailbox.mailbox
      list.push({
        id: 'mailbox',
        label: this.mailboxPosts.posted >= this.mailboxPosts.limit
          ? 'Der Briefkasten zum Weihnachtsmann – deine Wunschzettel sind unterwegs!'
          : 'Der Briefkasten zum Weihnachtsmann',
        object: box.group,
        actions: () => (this.mailboxPosts.posted < this.mailboxPosts.limit && this.options.onWriteWish
          ? [{ id: 'write-wish', label: '✉️ Wunschzettel schreiben', run: () => this.options.onWriteWish?.() }]
          : []),
        // Nah ans Schild heran, etwas über der Bildmitte – unten liegen Name und Knöpfe.
        view: (out) => {
          const fitWidth = 0.7 / (2 * Math.tan(THREE.MathUtils.degToRad(38 / 2)) * this.camera.aspect)
          front(world(box.group, box.center.x, box.center.y - 0.02, box.center.z), Math.max(1.75, fitWidth), 38, 0.3)(out)
        },
      })
    }
    const paperFlakes = this.paperFlakes
    if (paperFlakes?.flakes.group.visible) {
      const pane = paperFlakes.flakes.group.children[0]
      list.push({
        id: 'paper-snowflakes',
        label: 'Schneeflocken im Fenster',
        object: paperFlakes.flakes.group,
        // Gerade vors Fenster: Die ganze Scheibe samt Rahmen soll ins Bild passen – im Hochformat
        // bestimmt die Breite (gut 1,1 m mit Rahmen), wie weit die Kamera zurückbleibt.
        view: (out) => {
          const fitWidth = 1.1 / (2 * Math.tan(THREE.MathUtils.degToRad(38 / 2)) * this.camera.aspect)
          front(world(pane), Math.max(2.6, fitWidth), 38, 0.1)(out)
        },
      })
    }
    const chain = this.lightChain
    if (chain?.group.visible) {
      const box = new THREE.Box3().setFromObject(chain.group)
      list.push({ id: 'light-chain', label: 'Lichterkette an Haus 3', object: chain.group, view: front(box.getCenter(new THREE.Vector3()), 6.5, 40, -0.6) })
    }
    const stand = this.gluehweinStand
    if (stand?.group.visible) {
      list.push({ id: 'gluehwein-stand', label: 'Glühweinstand vor Haus 13', object: stand.group, view: (out) => front(world(stand.group, 0, 1.6, 0), 5.5, 40, -0.2)(out) })
    }
    const balconyCat = this.balconyCat
    if (balconyCat?.root.visible) {
      list.push({
        id: 'balcony-cat',
        label: 'Katze auf dem Balkon',
        nameable: true,
        object: balconyCat.root,
        view: (out) => front(world(balconyCat.group, 0, 0.3, 0), 2.4, 38, 0.15)(out),
      })
    }
    for (const { day, side, mesh } of this.presentStacks ?? []) {
      if (!mesh.visible) continue
      const door = this.doors.get(day) ?? 0
      list.push({
        id: `present-stack-${day}${side < 0 ? 'l' : 'r'}`,
        label: `Geschenke vor Haus ${day}`,
        object: mesh,
        view: (out) => front(world(mesh, door, 0.5, 1.1), 6, 38, 0.3)(out),
      })
    }
    const fireplace = this.fireplace
    if (fireplace?.window.group.visible) {
      list.push({
        id: 'fireplace',
        label: 'Wichtel am Kamin',
        object: fireplace.window.group,
        view: (out) => front(world(fireplace.window.group.children[0]), 2.6, 38, 0.1)(out),
      })
    }
    const halfpipe = this.skiHalfpipe
    if (halfpipe?.group.visible) {
      list.push({
        id: 'ski-halfpipe',
        label: 'Wichtel auf der Halfpipe',
        object: halfpipe.group,
        hidden: true,
        throughGap: true,
        view: (out) => {
          const target = world(halfpipe.group, 0, 1.06, 0)
          const left = this.stop(SKI_HOUSE_DAY).bounds
          const right = this.stop(SKI_HOUSE_DAY + 1).bounds
          const cameraZ = Math.max(left.min.z, right.min.z) + 0.93
          // Beide Wände bleiben an der hinteren Kante der Lücke im Vordergrund.
          out.target.copy(target)
          out.position.set(target.x, 1.59, cameraZ)
          // Halfpipe samt Plattformen links und rechts (je gut 1,9 m von der Mitte) soll ins Bild passen.
          const fitPipe = THREE.MathUtils.radToDeg(2 * Math.atan(2.25 / ((cameraZ - target.z) * this.camera.aspect)))
          out.fov = THREE.MathUtils.clamp(fitPipe, 48, 104)
        },
      })
    }
    const herd = this.meadowHerd
    if (herd?.group.visible) {
      herd.deer.forEach((deer, index) => {
        list.push({
          id: `meadow-reindeer-${index}`,
          label: index === 0 ? 'Rudolph auf der Wiese' : 'Rentier aus dem Wimmelbild',
          nameable: true,
          object: deer,
          // Die Rentiere laufen weiter herum – die Kamera folgt ihnen von der Straße aus.
          view: (out) => {
            const target = world(deer, 0.15, 1.1, 0)
            out.target.copy(target)
            out.position.set(target.x - 1.2, target.y + 0.5, target.z - 4.4)
            out.fov = 38
          },
        })
      })
    }
    if (this.gateOpen) list.push(...this.market.inspectables(this.camera.position))
    if (this.moonSnowman) {
      const moon = this.sky.moon
      list.push({
        id: 'moon',
        label: 'Mondstaub-Mann auf dem Mond',
        object: moon,
        view: (out) => {
          // Über die Dächer schweben, zum Mond hochschauen und weit hineinzoomen.
          // Der Himmel wandert mit der Kamera – der Mond bleibt in derselben Richtung.
          out.position.copy(this.pose.position).add(MOON_LIFT)
          out.target.copy(out.position).add(moon.position)
          out.fov = 7
        },
      })
    }
    return list
  }

  /** Wurde ein Easter Egg angetippt? Dann fliegt die Kamera hin. */
  private inspectAt(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const ray = this.raycaster.ray
    // Wie weit ist das nächste Haus entfernt? Was dahinter liegt, ist verdeckt.
    let houseDistance = Infinity
    for (const stop of this.stops) {
      if (ray.intersectBox(stop.bounds, this.hit)) houseDistance = Math.min(houseDistance, this.hit.distanceTo(ray.origin))
    }
    let best: { item: Inspectable; distance: number } | null = null
    for (const item of this.inspectables()) {
      const hits = this.raycaster.intersectObject(item.object, true)
      // Der Mond ist ein Bild am Himmel: Für ihn reicht ein Tipp in seine Nähe.
      let distance = hits[0]?.distance ?? Infinity
      if (!hits.length && item.id === 'moon') {
        const center = this.camera.position.clone().add(this.sky.moon.position)
        if (ray.distanceToPoint(center) < 12) distance = 1e5
      }
      if (!Number.isFinite(distance)) continue
      if (item.hidden && houseDistance < distance) continue
      distance -= item.pickBonus ?? 0
      if (!best || distance < best.distance) best = { item, distance }
    }
    if (!best) return false
    this.startInspecting(best.item)
    return true
  }

  private startInspecting(item: Inspectable): void {
    this.holdMeadowReindeer(item)
    if (this.inspectOpen && this.inspecting !== item) this.inspecting?.focus?.(false)
    item.focus?.(true)
    this.inspecting = item
    this.inspectOpen = true
    this.escapeDrag = 0
    this.velocity = 0
    if (item.throughGap) this.panTween.set(this.panX)
    void this.inspectBlend.animate(1, 1.1, easeInOut)
    this.announceInspect()
    this.options.onInteract()
  }

  /** Die Namen, die der Besucher Tieren gegeben hat (Tier → Name). */
  setAnimalNames(names: Record<string, string>): void {
    this.nameTags.setNames(names)
  }

  private updateNameTags(dt: number): void {
    this.nameableAge += dt
    if (this.nameableAge > 0.4) {
      this.nameableAge = 0
      this.nameable = this.inspectables()
        .filter((item) => item.nameable)
        .map(({ id, object, tagLift }) => ({ id, object, lift: tagLift }))
    }
    this.nameTags.update(this.nameable, this.camera)
  }

  /** Meldet Name und Knöpfe des herangeholten Dings an die Oberfläche. */
  private announceInspect(): void {
    // Name und Knöpfe können sich ändern (z. B. „Mitfahren“ → „Aussteigen“) – frisch nachschlagen.
    if (this.inspectOpen && this.inspecting) {
      const id = this.inspecting.id
      this.inspecting = this.inspectables().find((item) => item.id === id) ?? this.inspecting
    }
    const item = this.inspectOpen ? this.inspecting : null
    this.options.onInspectChange?.(
      item
        ? { label: item.label, speech: item.speech ?? false, nameKey: item.nameable ? item.id : null, actions: (item.actions?.() ?? []).map(({ id, label, price, swatch }) => ({ id, label, price, swatch })) }
        : null,
    )
  }

  /** Ein Knopf des herangeholten Dings wurde gedrückt. */
  runInspectAction(id: string): void {
    if (!this.inspectOpen || !this.inspecting) return
    this.inspecting.actions?.().find((action) => action.id === id)?.run()
    this.announceInspect()
    this.options.onInteract()
  }

  /** Zurück zur normalen Straßenansicht. */
  stopInspecting(): void {
    if (!this.inspectOpen) return
    this.inspectOpen = false
    this.holdMeadowReindeer(null)
    this.inspecting?.focus?.(false)
    const leaving = this.inspecting
    void this.inspectBlend.animate(0, 0.9, easeInOut).then(() => {
      if (!this.inspectOpen && this.inspecting === leaving) this.inspecting = null
    })
    this.options.onInspectChange?.(null)
  }

  /**
   * Der goldene Schlüssel schwebt ans Tor, gleitet ins Schlüsselloch und dreht sich – die Kamera
   * geht dafür nah heran. Erfüllt sich nach dem Klick; danach fährt die Kamera wieder zurück, damit
   * man das Tor aufschwingen und die Eichhörnchen hineinstürmen sieht (siehe `setGateOpen`).
   */
  async playGateKey(): Promise<void> {
    const lock = this.gateLock
    if (!lock || lock.playing || this.gateOpen) return
    this.stopInspecting()
    this.focusHouse(GATE_DAY)
    void this.focus.animate(1, 0.6)
    void this.keyShot.animate(1, 1.4, easeInOut)
    await lock.insert()
    void this.keyShot.animate(0, 1.8, easeInOut, 0.15)
  }

  /** Zeigt (oder versteckt) die Schlange wartender Eichhörnchen vor dem Tor. */
  setSquirrelQueue(enabled: boolean): void {
    if (enabled && !this.squirrelQueue) {
      this.squirrelQueue = new SquirrelQueue(this.solidMaterial, this.layout.gateX, ROAD_CENTER_Z)
      this.scene.add(this.squirrelQueue.group)
      this.disposables.push(this.squirrelQueue)
    }
    // Wer gerade durchs Tor stürmt, läuft zu Ende – danach blendet sich die Schlange selbst aus.
    if (this.squirrelQueue && !this.squirrelQueue.rushing) this.squirrelQueue.group.visible = enabled
  }

  /** Schaltet die Eichhörnchen auf der Straße ein oder aus. */
  setSquirrels(enabled: boolean): void {
    if (!enabled) {
      if (this.critter) this.critter.group.visible = false
      this.critter = null
      return
    }
    if (this.critter) return
    const squirrel = new THREE.Mesh(buildSquirrel(), this.solidMaterial)
    squirrel.scale.setScalar(CRITTER_SCALE)
    const pile = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#f3f6ff' }))
    pile.scale.set(1, 0.55, 1)
    const group = new THREE.Group()
    group.add(squirrel, pile)
    group.visible = false
    this.scene.add(group)
    this.disposables.push(squirrel.geometry, pile.geometry, pile.material as THREE.Material)
    this.critter = { group, squirrel, pile, state: 'waiting', t: 0, stay: 0, wait: 4 + Math.random() * 4 }
  }

  /** Trifft der Tipp ein Eichhörnchen, fliegt ein Schneeball los – dann zählt der Tipp nicht fürs Haus. */
  private throwAtCritter(clientX: number, clientY: number): boolean {
    const critter = this.critter
    if (!critter || (critter.state !== 'rising' && critter.state !== 'up') || this.critterBall) return false
    const rect = this.canvas.getBoundingClientRect()
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const center = critter.group.position.clone().add(new THREE.Vector3(0, critter.squirrel.position.y + 0.6 * CRITTER_SCALE, 0))
    // Großzügig: Auf dem Handy ist so ein Eichhörnchen klein.
    if (!this.raycaster.ray.intersectsSphere(new THREE.Sphere(center, 0.75 * CRITTER_SCALE + 0.25))) return false
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#3a4060' }))
    const from = this.camera.localToWorld(new THREE.Vector3(0.3, -0.45, -0.8))
    mesh.position.copy(from)
    this.scene.add(mesh)
    this.critterBall = { mesh, from, to: center, t: 0 }
    critter.stay = Math.max(critter.stay, critter.t + 0.5)
    this.options.onInteract()
    return true
  }

  /** Auftauchen, neugierig schauen, abtauchen – und irgendwann woanders wieder. */
  private updateCritter(dt: number): void {
    const critter = this.critter
    if (!critter) return
    critter.t += dt
    const { squirrel, pile, group } = critter

    const ball = this.critterBall
    if (ball) {
      ball.t = Math.min(1, ball.t + dt / 0.32)
      ball.mesh.position.lerpVectors(ball.from, ball.to, ball.t)
      ball.mesh.position.y += Math.sin(ball.t * Math.PI) * 0.4
      if (ball.t >= 1) {
        this.scene.remove(ball.mesh)
        ball.mesh.geometry.dispose()
        ;(ball.mesh.material as THREE.Material).dispose()
        this.critterBall = null
        if (critter.state === 'rising' || critter.state === 'up' || critter.state === 'ducking') {
          critter.state = 'hit'
          critter.t = 0
          this.options.onSquirrelHit?.()
        }
      }
    }

    // Ist man weitergegangen, taucht es ab und kommt bald im neuen Ausschnitt wieder.
    const outOfView = Math.abs(group.position.x - this.panX) > visibleWidth(this.camera.aspect) * 0.55
    if ((critter.state === 'rising' || critter.state === 'up') && outOfView) {
      this.resetCritter()
      critter.wait = 2 + Math.random() * 2
      return
    }

    switch (critter.state) {
      case 'waiting': {
        critter.wait -= dt
        // Nur auftauchen, wenn man gerade gemütlich vor den Häusern steht.
        const calm = !this.locked && this.focusDay === null && !this.inspectOpen && this.inspectBlend.value === 0 && Math.abs(this.turn.value) < 0.15 && this.enter.value === 0
        if (critter.wait > 0 || !calm) return
        const spread = visibleWidth(this.camera.aspect) * 0.34
        group.position.set(this.panX + (Math.random() * 2 - 1) * spread, 0, 1.55 + Math.random() * 0.5)
        group.rotation.y = (Math.random() - 0.5) * 0.6
        group.visible = true
        squirrel.rotation.set(0, 0, 0)
        critter.state = 'rising'
        critter.t = 0
        critter.stay = 3.2 + Math.random() * 2
        break
      }
      case 'rising': {
        const k = Math.min(1, critter.t / 0.35)
        pile.scale.set(k, 0.55 * k, k)
        squirrel.position.y = -1.3 * CRITTER_SCALE * (1 - k)
        if (k >= 1) { critter.state = 'up'; critter.t = 0 }
        break
      }
      case 'up':
        squirrel.rotation.z = Math.sin(this.time.value * 4) * 0.08
        if (critter.t >= critter.stay) { critter.state = 'ducking'; critter.t = 0 }
        break
      case 'ducking': {
        const k = Math.min(1, critter.t / 0.3)
        squirrel.position.y = -1.3 * CRITTER_SCALE * k
        pile.scale.set(1 - k * 0.999, 0.55 * (1 - k * 0.999), 1 - k * 0.999)
        if (k >= 1) this.resetCritter()
        break
      }
      case 'hit': {
        // Rückwärts in den Schnee plumpsen
        const k = Math.min(1, critter.t / 0.8)
        squirrel.rotation.x = -k * 1.5
        squirrel.position.y = Math.sin(k * Math.PI) * 0.35 - k * k * 1.2 * CRITTER_SCALE
        pile.scale.set(1 - k * 0.999, 0.55 * (1 - k * 0.999), 1 - k * 0.999)
        if (k >= 1) this.resetCritter()
        break
      }
    }
  }

  private resetCritter(): void {
    const critter = this.critter!
    critter.state = 'waiting'
    critter.t = 0
    critter.wait = 9 + Math.random() * 12
    critter.group.visible = false
    critter.squirrel.rotation.set(0, 0, 0)
  }

  /**
   * Lässt Rudolph und die fünf Rentiere aus dem Wimmelbild von Haus `day` auf der Wiese
   * gegenüber den Häusern umherstreifen – rechts, wenn man zum Baum schaut. Mit null verschwinden sie.
   */
  setMeadowReindeer(day: number | null): void {
    const plot = day === null ? undefined : this.layout.plots.find((p) => p.spec.day === day)
    if (!plot) {
      if (this.meadowHerd) this.meadowHerd.group.visible = false
      if (this.inspecting?.id.startsWith('meadow-reindeer')) this.stopInspecting()
      return
    }
    if (!this.meadowHerd) {
      // Etwas voraus: Wer vor Haus 16 zum Baum schaut, sieht sie rechts auf der Wiese grasen.
      const maxX = Math.min(plot.x + 40, this.layout.gateX - 3)
      this.meadowHerd = createMeadowHerd(this.solidMaterial, this.time, {
        minX: Math.max(plot.x + 14, this.layout.cameraMinX),
        maxX,
        minZ: MEADOW_NEAR_Z,
        maxZ: MEADOW_FAR_Z,
      })
      this.disposables.push(this.meadowHerd)
      this.scene.add(this.meadowHerd.group)
    }
    this.meadowHerd.group.visible = true
  }

  /** Das betrachtete Rentier der Herde bleibt stehen und schaut zur Kamera. */
  private holdMeadowReindeer(item: Inspectable | null): void {
    const prefix = 'meadow-reindeer-'
    this.meadowHerd?.hold(item?.id.startsWith(prefix) ? Number(item.id.slice(prefix.length)) : null)
  }

  /** Setzt das Rentier mittig in den Giebel von Haus `day` – oder nimmt es mit null wieder weg. */
  setGableReindeer(day: number | null): void {
    if (day === null) {
      if (this.reindeer) void this.reindeerShow.animate(0, 0.4, easeIn)
      return
    }
    if (!this.reindeer || this.reindeer.day !== day) {
      if (!this.reindeer) {
        const geometry = buildGableReindeer()
        const halo = createGlowMaterial(this.time, { halo: true })
        const group = new THREE.Group()
        group.add(new THREE.Mesh(geometry.solid, this.solidMaterial), new THREE.Mesh(geometry.halo, halo))
        this.disposables.push(geometry.solid, geometry.halo, halo)
        this.reindeer = { group, day }
      }
      this.reindeer.day = day
      this.stop(day).group.add(this.reindeer.group)
    }
    if (!this.statesApplied) this.reindeerShow.set(1)
    else void this.reindeerShow.animate(1, 0.9, easeOutBack, 0.5)
    this.updateReindeer(0)
  }

  /** Lässt hinter den Schaufenstern von Haus `day` Kuchen vorbeifahren – oder hält das Band mit null an. */
  setCakeConveyor(day: number | null): void {
    const windows = day === null ? undefined : this.showcases.get(day)
    if (!windows) {
      if (this.conveyor) this.conveyor.conveyor.group.visible = false
      return
    }
    if (this.conveyor?.stop.day !== day) {
      if (this.conveyor) {
        this.conveyor.stop.group.remove(this.conveyor.conveyor.group)
        this.conveyor.conveyor.dispose()
      }
      const conveyor = createCakeConveyor(windows)
      this.disposables.push(conveyor)
      const stop = this.stop(day!)
      stop.group.add(conveyor.group)
      this.conveyor = { conveyor, stop }
    }
    this.conveyor!.conveyor.group.visible = true
    this.conveyor!.conveyor.update(this.time.value)
  }

  /**
   * Stellt eine Staffelei mit dem Bild (SVG-Text) vor Haus `day` – zwischen die beiden
   * Fensterachsen ohne Tür. Mit null verschwindet sie wieder.
   */
  setEasel(day: number | null, svg: string | null = null): void {
    if (day === null || svg === null) {
      if (this.easel) this.easel.group.visible = false
      return
    }
    if (!this.easel) {
      const frame = buildEaselFrame()
      const picture = createPicture()
      const group = new THREE.Group()
      group.add(new THREE.Mesh(frame, this.solidMaterial), picture.mesh)
      this.disposables.push(frame, picture.mesh.geometry, picture.material)
      this.easel = { group, picture: picture.material, day, svg: null }
    }
    const easel = this.easel
    const plot = this.layout.plots.find((p) => p.spec.day === day)
    if (!plot) return
    if (easel.day !== day || !easel.group.parent) {
      const spec = plot.spec
      const free = Array.from({ length: spec.columns }, (_, c) => c).filter((c) => c !== spec.door.column)
      const x = free.length >= 2 ? (columnX(spec, free[0]) + columnX(spec, free[1])) / 2 : columnX(spec, free[0])
      // Etwas zur Seite der Tür abgewandt, damit sie Schneemann & Co. nicht verdeckt.
      const away = free.length >= 2 ? -0.16 : 0
      easel.group.position.set(x + away, 0, 1.2)
      easel.group.rotation.y = 0.12
      easel.group.scale.setScalar(1.3)
      this.stop(day).group.add(easel.group)
      easel.day = day
    }
    easel.group.visible = true
    if (easel.svg === svg) return
    easel.svg = svg
    loadSvgTexture(svg)
      .then((texture) => {
        if (this.disposed || easel.svg !== svg) {
          texture.dispose()
          return
        }
        easel.picture.map?.dispose()
        easel.picture.map = texture
        easel.picture.needsUpdate = true
      })
      .catch((error: unknown) => console.warn(error))
  }

  /** Zündet an allen Adventskränzen die ersten `count` Kerzen an (0–4). */
  setAdventCandles(count: number): void {
    for (const stop of this.stops) {
      stop.candles?.forEach((candle, index) => {
        candle.visible = index < count
      })
    }
  }

  /** Mondphase am Himmel: 0 = Neumond, 0,5 = Vollmond. */
  /** Easter Egg: der Mondstaub-Mann aus Haus 5 steht auf dem Mond. */
  setMoonSnowman(visible: boolean): void {
    this.moonSnowman = visible
    this.sky.setMoonSnowman(visible)
  }

  setMoonPhase(phase: number): void {
    this.sky.setMoonPhase(phase)
  }

    /** Zeigt ein Selfie (Data-URL) im Kranz von Haus oder Tor – oder entfernt es mit null. */
  setSelfie(day: number, dataUrl: string | null): void {
    const stop = this.stop(day)
    if (stop.photoUrl === dataUrl) return
    stop.photoUrl = dataUrl
    if (dataUrl === null) {
      this.market.setSelfie(day, null)
      if (stop.photo) {
        stop.group.remove(stop.photo)
        stop.photo.material.map?.dispose()
        stop.photo.material.dispose()
        stop.photo = null
      }
      return
    }
    loadPhotoTexture(dataUrl)
      .then((texture) => {
        if (this.disposed || stop.photoUrl !== dataUrl) {
          texture.dispose()
          return
        }
        if (stop.photo) {
          stop.photo.material.map?.dispose()
          stop.photo.material.map = texture
        } else {
          // In der Haustür verschwimmt das Foto zum Rand hin im Licht; am Tor sitzt es fest im Kranz.
          const material = stop.opaqueDoor
            ? new THREE.MeshBasicMaterial({
                map: texture,
                alphaMap: this.photoFade,
                transparent: true,
                depthWrite: false,
                color: '#fff6ea',
              })
            : new THREE.MeshBasicMaterial({ map: texture, color: '#f4eef6' })
          stop.photo = new THREE.Mesh(this.photoGeometry, material)
          // Erst nach dem Lichtschein hinter der Tür zeichnen (renderOrder 2, der es sonst überstrahlt),
          // aber vor Schnee und Funkeln (renderOrder 5 und mehr), die davor fallen.
          if (stop.opaqueDoor) stop.photo.renderOrder = 3
          const { x, y, z } = stop.photoAnchor
          stop.photo.position.set(x, y, z)
          stop.group.add(stop.photo)
        }
        // Auf dem Weihnachtsmarkt hängt das Selfie zusätzlich an der Erinnerungswand.
        this.market.setSelfie(day, texture)
        stop.photoPop.set(0)
        void stop.photoPop.animate(1, 0.7, easeOutBack)
      })
      .catch(() => undefined)
  }

  /** 0 = ein paar Flocken, 1 = dichtes Schneetreiben. */
  setSnowAmount(amount: number): void {
    this.baseSnowAmount = amount
    this.snowfall.setAmount(Math.max(amount, this.airborneSnow))
  }

  /** Hält die Darstellung an, solange die Straße nicht zu sehen ist (z. B. im Haus). */
  /** Nur für die Dev-Vorschau: frei durch die Szene fliegen (Steuerung siehe `FlyCamera`). */
  setFreeFly(on: boolean): boolean {
    if (on === (this.flyCamera !== null)) return on
    if (on) {
      this.camera.fov = 60
      this.camera.near = 0.1
      this.camera.updateProjectionMatrix()
      this.flyCamera = new FlyCamera(this.canvas, this.camera)
    } else {
      this.flyCamera?.dispose()
      this.flyCamera = null
    }
    return on
  }

  get freeFly(): boolean {
    return this.flyCamera !== null
  }

  setPaused(paused: boolean): void {
    if (this.disposed || this.running === !paused) return
    this.running = !paused
    this.lastFrame = 0
    this.renderer.setAnimationLoop(paused ? null : this.frame)
  }

  /** Anzahl der Zeichenaufrufe im letzten Bild – zum Prüfen der Leistung. */
  get drawCalls(): number {
    return this.renderer.info.render.calls
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.easel?.picture.map?.dispose()
    this.running = false
    this.renderer.setAnimationLoop(null)
    for (const cleanup of this.cleanups) cleanup()
    this.flyCamera?.dispose()
    this.stopGlobeShake?.()
    SNOW_THAW.value = 0
    SNOW_REFILL.value = -1
    SNOW_DEPTH.value = 1
    for (const stop of this.stops) {
      stop.group.traverse((object) => {
        if (object instanceof THREE.Mesh && object.geometry !== this.photoGeometry) object.geometry.dispose()
      })
      for (const material of stop.materials) material.dispose()
      stop.photo?.material.map?.dispose()
      stop.photo?.material.dispose()
    }
    for (const item of this.disposables) item.dispose()
    this.nameTags.dispose()
    this.photoGeometry.dispose()
    this.photoFade.dispose()
    this.solidMaterial.dispose()
    this.renderer.dispose()
  }

  // ------------------------------------------------------------ Schleife

  private resize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (width === 0 || height === 0) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.sky.setPixelRatio(this.pixelRatio)
  }

  private readonly frame = (now: number): void => {
    const dt = this.lastFrame === 0 ? 1 / 60 : Math.min((now - this.lastFrame) / 1000, 0.1)
    this.lastFrame = now
    this.time.value += dt

    this.updateCamera(dt)
    this.updateDoors()
    this.updateStops(dt)
    this.updateMarker()
    this.updateElf(dt)
    this.updateCritter(dt)
    if (this.squirrelQueue?.group.visible) this.squirrelQueue.update(this.time.value)
    this.gateLock?.update(dt, this.time.value)
    this.updateReindeer(dt)
    if (this.meadowHerd?.group.visible) this.meadowHerd.update(dt)
    this.updateFlyby(dt)
    this.updateBalconyCat()
    if (this.conveyor?.conveyor.group.visible) this.conveyor.conveyor.update(this.time.value)
    if (this.skiHalfpipe?.group.visible) this.skiHalfpipe.update(this.time.value)
    if (this.fireplace?.window.group.visible) this.fireplace.window.update(this.time.value)
    if (this.gluehweinStand?.group.visible) this.gluehweinStand.update(this.time.value)
    this.hoopShot?.update(dt)
    this.updateLightsReveal(dt)
    this.updatePresentDrop(dt)
    this.updateSnowGlobe(dt)
    if (this.santaWindows?.windows.group.visible) this.santaWindows.windows.update(this.time.value)
    if (this.mailbox?.mailbox.group.visible) this.mailbox.mailbox.update(this.time.value)
    if (this.barberPole?.pole.group.visible) this.barberPole.pole.update(this.time.value)
    if (this.pinball?.machine.group.visible) this.pinball.machine.update(this.time.value)
    if (this.opening?.banner.group.visible) this.opening.banner.update(this.time.value)
    // Der Markt bewegt sich nur, wenn man in seiner Nähe ist.
    if (this.market.filming || this.camera.position.x > this.layout.gateX - 60) this.market.update(dt, this.camera.position)

    const pixelsPerUnit =
      (this.height * this.pixelRatio) /
      (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))
    this.fireplace?.flames?.update(pixelsPerUnit)
    this.sky.follow(this.camera, this.time.value)
    this.updateFlashLight()
    this.snowfall.update(this.camera, pixelsPerUnit, this.pixelRatio)
    if (this.snowGlobe) this.snowGlobe.globe.center.getWorldPosition(this.globePosition)
    this.snowLift.update(this.camera, pixelsPerUnit, this.pixelRatio, this.globePosition, this.liftLevel)
    this.smoke.update(pixelsPerUnit)

    this.updateNameTags(dt)
    this.renderer.render(this.scene, this.camera)
    this.watchPerformance(dt)
  }

  private updateCamera(dt: number): void {
    if (this.panTween.moving) {
      this.panTween.update(dt)
      this.panX = this.panTween.value
    } else if (Math.abs(this.velocity) > 0.02) {
      this.panX += this.velocity * dt
      this.velocity *= Math.exp(-dt * 4.2)
    }
    const clamped = this.clampPan(this.panX)
    if (clamped !== this.panX) {
      this.panX = clamped
      this.velocity = 0
    }
    // Eine ganze Runde um den Baum führt wieder an den Ankunftsort.
    if (this.gateOpen && !this.panTween.moving) {
      // Beim Umrechnen um eine ganze Runde rückt auch der Startpunkt des Wischens mit –
      // sonst sähe ein Wisch über den Ankunftsort hinweg wie einer in die Gegenrichtung aus
      // und die Kamera schnappte zurück.
      while (this.panX >= this.treeStop + MARKET_LOOP) {
        this.panX -= MARKET_LOOP
        this.grabWalk -= MARKET_LOOP
      }
      // Rückwärts über den Ankunftsort: weiter im Kreis statt zurück auf die Straße.
      if (this.inMarket) {
        while (this.panX < this.treeStop) {
          this.panX += MARKET_LOOP
          this.grabWalk += MARKET_LOOP
        }
      }
    }
    if (this.gateOpen && !this.leavingMarket && !this.inMarket && this.panX >= this.treeStop - 0.01) {
      // Angekommen: erst der Blick auf den Baum.
      this.inMarket = true
      this.marketEntry = true
      this.marketFacesTree = true
      this.marketTree.set(1)
    }
    if (this.leavingMarket && !this.panTween.moving && this.panX < this.treeStop - 0.5) this.leavingMarket = false

    this.turn.update(dt)
    this.marketTree.update(dt)
    this.focus.update(dt)
    this.enter.update(dt)
    this.doorOpen.update(dt)
    this.gateSwing.update(dt)

    const { entrance, entranceTarget } = this
    const follow = 1 - Math.exp(-dt * 7)
    entrance.center.lerp(entranceTarget.center, follow)
    entrance.normal.lerp(entranceTarget.normal, follow).normalize()
    entrance.width += (entranceTarget.width - entrance.width) * follow
    entrance.height += (entranceTarget.height - entrance.height) * follow

    computePose(
      {
        x: this.panX,
        turn: this.turn.value,
        focus: this.focus.value,
        enter: this.enter.value,
        entrance,
        aspect: this.camera.aspect,
        end: this.streetEnd,
        orbit: marketAngle(this.marketWalk),
        marketTree: this.inMarket || this.leavingMarket ? this.marketTree.value : undefined,
      },
      this.pose,
    )
    this.aerialBlend.update(dt)
    if (this.aerialBlend.value > 0 && this.aerialShot) {
      this.aerialTime += dt
      this.computeAerialGoal()
      this.aerialGlide.update(dt)
      const { aerialView: view, aerialGoal: goal } = this
      if (this.aerialGlide.value < 1) blendPoses(this.aerialFrom, goal, this.aerialGlide.value, view)
      else {
        view.position.copy(goal.position)
        view.target.copy(goal.target)
        view.fov = goal.fov
      }
      // Zwischen Straßenansicht und Luftblick – mit Drehen statt Ziehen des Blickpunkts.
      blendPoses(this.pose, view, this.aerialBlend.value, this.pose)
    } else if (this.aerialShot && !this.aerialBlend.moving) {
      this.aerialShot = null
    }
    if (this.arrival) {
      // Unterwegs aus dem Wald – auf dem letzten Stück in die gewohnte Straßenansicht überblenden.
      this.arrival.progress.update(dt)
      const progress = this.arrival.progress.value
      arrivalPose(this.arrival.path, progress, this.arrivalView)
      const landing = THREE.MathUtils.smoothstep(progress, 0.68, 1)
      blendPoses(this.arrivalView, this.pose, landing, this.pose)
      if (progress >= 1 && !this.arrival.progress.moving) {
        const { done } = this.arrival
        this.arrival = null
        done()
      }
    }
    this.inspectBlend.update(dt)
    const blend = this.inspectBlend.value
    if (blend > 0 && this.inspecting) {
      // Zwischen Straßenansicht und Nahaufnahme überblenden.
      this.inspectView.near = undefined
      this.inspecting.view(this.inspectView)
      if (this.inspecting.throughGap) {
        // Nur wo vor der Lücke wirklich eine Laterne steht, fährt die Kamera an ihr vorbei.
        const gapX = this.inspectView.position.x
        const lantern = this.lanternXs.some((x) => Math.abs(x - gapX) < 0.9)
        approachThroughGap(this.pose, this.inspectView, blend, lantern)
      } else if (this.market.filming) {
        // Eine Kamerafahrt kann weit weg führen – hin und zurück wird gedreht statt geschwenkt.
        blendPoses(this.pose, this.inspectView, blend, this.pose)
      } else {
        this.pose.position.lerp(this.inspectView.position, blend)
        this.pose.target.lerp(this.inspectView.target, blend)
        this.pose.fov += (this.inspectView.fov - this.pose.fov) * blend
      }
    }
    this.keyShot.update(dt)
    if (this.keyShot.value > 0 && this.gateLock) {
      // Nahaufnahme des Schlosses beim Aufschließen.
      this.gateLock.view(this.keyView)
      const shot = this.keyShot.value
      this.pose.position.lerp(this.keyView.position, shot)
      this.pose.target.lerp(this.keyView.target, shot)
      this.pose.fov += (this.keyView.fov - this.pose.fov) * shot
    }
    if (this.flyCamera) {
      this.flyCamera.update(dt)
      this.camera.updateProjectionMatrix()
      return
    }
    this.camera.position.copy(this.pose.position)
    this.camera.fov = this.pose.fov
    const closeUp = this.inspecting?.throughGap ? GAP_NEAR : (this.inspecting ? this.inspectView.near : undefined) ?? CAMERA_NEAR
    this.camera.near = THREE.MathUtils.lerp(THREE.MathUtils.lerp(CAMERA_NEAR, closeUp, blend), GAP_NEAR, this.keyShot.value)
    this.camera.lookAt(this.pose.target)
    this.camera.updateProjectionMatrix()

    const place = this.findPlace()
    if (place !== this.place) {
      this.place = place
      this.options.onPlaceChange(place)
    }
    const spot = place === TREE_PLACE ? stationLabel(this.marketWalk % MARKET_LOOP) : null
    if (spot !== this.marketSpot) {
      this.marketSpot = spot
      this.options.onMarketSpotChange?.(spot)
    }
    const towardTree = this.marketFacesTree
    if (towardTree !== this.marketTowardTree) {
      this.marketTowardTree = towardTree
      this.options.onMarketViewChange?.(towardTree)
    }
  }

  /** Besuchte Häuser behalten offene Türen und Licht; das Tor folgt seiner eigenen Freischaltung. */
  private updateDoors(): void {
    const entering = this.enteringStop
    const opening = entering ? this.doorOpen.value : 0
    this.doorFlare.uniforms.uPower.value = Math.max(opening, entering?.heldDoor.value ?? 0)
    for (const stop of this.stops) {
      const held = stop === this.gate ? this.gateSwing.value : stop.heldDoor.value
      // Das Tor bleibt beim Hineingehen zu – aufschließen kann es erst der Schlüssel aus der Nussknacker-Wache.
      const amount = Math.max(held, stop === entering && stop !== this.gate ? opening : 0)
      for (const door of stop.doors) {
        door.pivot.rotation.y = amount * door.swing
        // Das Licht aus dem Flur fällt auf die Innenseite der aufschwingenden Tür.
        if (door.shine) door.shine.opacity = Math.min(1, amount * 1.15) * 0.8
      }
      if (stop.entranceLight) {
        // Beim Betreten übernimmt der gemeinsame Effekt, damit sich das Licht nicht verdoppelt.
        stop.entranceLight.group.visible = amount > 0 && stop !== entering
        stop.entranceLight.flare.uniforms.uPower.value = amount
      }
    }
  }

  /** Der Ort, an dem die Kamera steht: der nächstgelegene Tag – oder der Platz mit dem Baum. */
  private findPlace(): number {
    // Hinter dem Tor gehört der Standort zu keinem Tag mehr.
    if (this.panX > (this.gate.panX() + treeStopX(this.streetEnd)) / 2) return TREE_PLACE
    let nearest = this.stops[0]
    let shortest = Infinity
    for (const stop of this.stops) {
      const distance = Math.abs(stop.panX() - this.panX)
      if (distance < shortest) {
        nearest = stop
        shortest = distance
      }
    }
    return nearest.day
  }

  private updateStops(dt: number): void {
    for (const stop of this.stops) {
      stop.heldDoor.update(dt)
      stop.power.update(dt)
      if (stop.power.value !== stop.appliedPower) {
        stop.appliedPower = stop.power.value
        for (const material of stop.materials) material.uniforms.uPower.value = stop.power.value
        if (stop.chimney !== null) this.smoke.setStrength(stop.chimney, stop.power.value)
      }
      if (stop.photo) {
        stop.photoPop.update(dt)
        // Hinter einer Haustür ist das Selfie nur zu sehen, solange sie offen steht.
        stop.photo.visible = !stop.opaqueDoor || stop.heldDoor.value > 0.5
        stop.photo.scale.setScalar(Math.max(stop.photoPop.value * stop.photoScale, 0.001))
      }
    }
  }

  /** Lugt hervor, zieht ab und zu blitzschnell den Kopf ein – und schaut dann wieder. */
  private updateElf(dt: number): void {
    const elf = this.elf
    if (!elf) return
    this.elfShow.update(dt)
    const shown = this.elfShow.value
    elf.mesh.visible = shown > 0.001
    if (!elf.mesh.visible) return
    const cycle = (this.time.value % 7) / 7
    // 0 = ganz draußen, 1 = hinter der Ecke versteckt
    const duck = cycle < 0.78 ? 0 : cycle < 0.82 ? (cycle - 0.78) / 0.04 : cycle < 0.92 ? 1 : 1 - (cycle - 0.92) / 0.08
    const scale = elf.mesh.scale.x
    elf.mesh.position.x = elf.cornerX - (1 - shown + duck * 0.9) * 0.45 * scale
    elf.mesh.rotation.z = Math.sin(this.time.value * 1.3) * 0.06 - 0.08
  }

  /** Mittig im Giebel, an der Stelle des Kranzes – das Selfie steht ja unten in der Tür. */
  private updateReindeer(dt: number): void {
    const reindeer = this.reindeer
    if (!reindeer) return
    this.reindeerShow.update(dt)
    const shown = this.reindeerShow.value
    reindeer.group.visible = shown > 0.001
    if (!reindeer.group.visible) return
    const { x, y } = this.stop(reindeer.day).wreathAnchor
    const scale = 1.4
    reindeer.group.position.set(x, y, 0.08)
    reindeer.group.scale.setScalar(Math.max(shown, 0.001) * scale)
    reindeer.group.rotation.z = Math.sin(this.time.value * 0.9) * 0.07
  }

  private updateMarker(): void {
    const stop = this.markedStop
    this.marker.visible = stop !== null && this.enter.value === 0
    if (!stop) return
    const time = this.time.value
    this.marker.position.copy(stop.marker)
    this.marker.position.y += Math.sin(time * 2) * 0.14
    this.marker.scale.setScalar(2 + Math.sin(time * 3.1) * 0.16)
  }

  /** Ruckelt es dauerhaft, wird die Auflösung etwas gesenkt. */
  private watchPerformance(dt: number): void {
    const stats = this.slowFrames
    if (stats.warmup > 0) {
      stats.warmup -= 1
      return
    }
    stats.time += dt
    stats.count += 1
    if (stats.count < 90) return
    const average = stats.time / stats.count
    stats.time = 0
    stats.count = 0
    if (average > 1 / 42 && this.pixelRatio > 1.5) {
      this.pixelRatio = Math.max(1.5, this.pixelRatio - 0.25)
      this.renderer.setPixelRatio(this.pixelRatio)
      this.resize()
      stats.warmup = 30
    }
  }
}
