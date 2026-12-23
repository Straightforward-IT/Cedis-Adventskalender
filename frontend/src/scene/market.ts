import * as THREE from 'three'
import { createRandom, hashSeed } from '../lib/rng.ts'
import { BAUBLE_COLORS, MAX_BAUBLES, PRICES, emptyShop, exchangeable, hasGoldenSquirrel } from '../lib/shop.ts'
import type { Shop, ShopItem, Trophy } from '../lib/shop.ts'
import { TOTAL_DAYS } from '../lib/calendar.ts'
import { Builder } from './batch.ts'
import { sampleCameraPath } from './cameraPath.ts'
import type { CameraKey } from './cameraPath.ts'
import { GREY_COAT, TUXEDO_COAT, buildBalconyCat } from './cat.ts'
import type { CatCoat } from './cat.ts'
import { buildPeekingElf, createElf } from './elf.ts'
import type { ElfRig } from './elf.ts'
import { PEEKING_ELF_GEAR, createElfGear, createSteamMaterial, dressStandingElf } from './elfGear.ts'
import type { ElfGear, ElfGearOptions } from './elfGear.ts'
import { addStreetLantern } from './environment.ts'
import { BOOTH, ROCKET_CRATE, addExchangeBooth, createBanker } from './exchangeBooth.ts'
import { FIREWORKS, createFireworks } from './fireworks.ts'
import { BEFORE_GATE, createGateGuards } from './gateGuards.ts'
import { buildMug, createGluehweinStand } from './gluehweinStand.ts'
import { createMeadowHerd } from './meadowReindeer.ts'
import type { MeadowHerd } from './meadowReindeer.ts'
import {
  FERRIS_WHEEL,
  FOREST_DEER,
  MARKET_CLEARING,
  MARKET_PATH_HALF_WIDTH,
  MARKET_WALK_RADIUS,
  facingOutward,
  outward,
} from './marketLayout.ts'
import { createCarousel, createFerrisWheel, createTrain } from './marketRides.ts'
import {
  INSIDE,
  STALL,
  addGingerbreadGoods,
  STOLLEN_ON_COUNTER,
  addOreMountainGoods,
  addStall,
  addStarGoods,
  marketBulb,
} from './marketStalls.ts'
import type { StallStyle } from './marketStalls.ts'
import { BAUBLE_FLIGHT, baubleSpot, createDoorStars, createGoldMaterial, createGoldenSquirrel, createTreeBaubles } from './marketTrophies.ts'
import type { DoorStars } from './marketTrophies.ts'
import { createGlowMaterial } from './materials.ts'
import type { TimeUniform } from './materials.ts'
import { BERRY, BULB_COLORS, GOLD, IRON, PINE, SNOW, WOOD, WOOD_DARK, col } from './palette.ts'
import { addFir, addGift, addSnowman, addWallLantern, decoGlow, haloOf } from './props.ts'
import type { Builders } from './props.ts'
import { decodeHaircut } from '../minigames/games/barber/model.ts'
import { createHairRig } from './santaHair.ts'
import type { HairRig } from './santaHair.ts'
import { SANTA_WISDOM, createEnlightenment } from './santaWisdom.ts'
import { buildSleigh, buildStandingSanta, SANTA_HEAD_Y } from './sleigh.ts'
import { createStollen } from './stollenWindow.ts'
import { createShopMarkers } from './shopMarkers.ts'
import { buildSquirrel } from './squirrel.ts'
import { PYRAMID, createSquirrelPyramid } from './squirrelPyramid.ts'
import { STATS_BOARD_ASPECT, WISH_BOARD_ASPECT, createMarketSigns, createStatsBoardTexture, createWishBoardTexture } from './textures.ts'
import type { BoardStats, NumberAtlas, WishNote } from './textures.ts'
import { ROAD_WIDTH, TREE_HEIGHT, TREE_Z } from './world.ts'

/*
 * Der Weihnachtsmarkt rund um den großen Baum – das Ziel der Straße. Die Buden stehen mit dem
 * Rücken zum Baum im Kreis, dazwischen drehen sich Karussell und Eisenbahn, über allem spannt
 * sich ein Lichterzelt vom Baumwipfel bis zu den Masten am Rand. Er schläft, bis am 24. das
 * Tor aufgeht. Wer unterwegs geholfen hat, trifft hier alte Bekannte wieder.
 */

const TAU = Math.PI * 2
const FLAT = { x: -Math.PI / 2 }
const deg = (value: number) => (value * Math.PI) / 180

/**
 * Wo was steht: Winkel auf dem Rundgang und Abstand vom Baum. Buden und Fahrgeschäfte stehen
 * außen am Rundweg und kehren ihm (und dem Baum) ihre Vorderseite zu.
 */
const SPOTS = {
  gluehwein: { angle: deg(45), radius: 15.6 },
  carousel: { angle: deg(90), radius: 15.4 },
  lebkuchen: { angle: deg(135), radius: 15.3 },
  sleigh: { angle: deg(180), radius: 15.4 },
  stars: { angle: deg(225), radius: 15.3 },
  wall: { angle: deg(270), radius: 15.0 },
  oreMountains: { angle: deg(299), radius: 15.3 },
  wheel: { angle: FERRIS_WHEEL.angle, radius: FERRIS_WHEEL.radius },
  /** Anzeigetafel mit den Gesamtzahlen – neben dem Baum, zum Ankunftsort gedreht. */
  board: { angle: deg(11), radius: 6.6 },
  /** Das Wunschbrett – rechts neben Santas Bühne (vom Baum aus gesehen), zum Baum gedreht. */
  wishes: { angle: deg(164.5), radius: 15.4 },
  /** Die Wechselstube – die erste Bude nach dem Tor, zum Rundweg gedreht. */
  exchange: { angle: deg(327), radius: 13.15 },
  /** Hier bauen die Eichhörnchen ihre Pyramide. */
  pyramid: { angle: deg(313), radius: 7.7 },
} as const
/** Das Wunschbrett: Breite und Unterkante der Pinnwand. */
const WISH_BOARD = { width: 1.9, bottom: 0.7 }
/** Die Anzeigetafel: Breite und Unterkante der Tafel. */
const BOARD = { width: 1.9, bottom: 1.4 }
/** Auf diesem Geschenk sitzt nach Haus 12 die Katze – mit Abstand zum Gleis. */
const CAT_GIFT_RADIUS = 3.0
/** Die kleine Eisenbahn fährt auf diesem Kreis um den Baum. */
const TRACK_RADIUS = 4.9
/** Hier schlendern Wichtel um den Markt. */
const STROLL_RADIUS = 11.9
/** So weit (Winkel) reicht der Holzsteg zu beiden Seiten der Straßenachse – Fahrbahn samt Bordstein. */
const DECK_ANGLE = Math.asin((ROAD_WIDTH / 2 + 0.6) / MARKET_WALK_RADIUS)
/** Oberkante der Bohlen. */
const DECK_HEIGHT = 0.15
/** Wie hoch steht, wer bei `angle` über den Rundweg läuft? Am Steg ein kurzer Tritt hinauf. */
function walkHeight(angle: number): number {
  const ramp = 0.3 / MARKET_WALK_RADIUS
  const off = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)))
  const t = Math.min(1, Math.max(0, (DECK_ANGLE + ramp - off) / ramp))
  return DECK_HEIGHT * t * t * (3 - 2 * t)
}
/** Masten des Lichterzelts. */
const POLE_RADIUS = 17.8
const POLE_HEIGHT = 4.9
/** Auf der Theke der Erzgebirge-Bude (in ihrer Lage) sitzt eine graue Katze auf einem Kissen. */
const COUNTER_CAT = { x: -0.88, z: STALL.depth / 2 + 0.1, y: STALL.counter + 0.035 + 0.05 }
/**
 * Ein Eichhörnchen turnt rund um den Baum über seine zweite Zweigetage – mitten im Bild, wo
 * man es auch auf dem Handy über den Knöpfen sieht. Die Etage ist ein Kegel ab 2,5 m Höhe mit
 * 2,72 m Radius und 2,7 m Höhe (siehe `addChristmasTree`), es sitzt knapp innerhalb des Randes.
 */
const HOPPER = { radius: 2.47, y: 2.5 + 2.7 * (1 - 2.47 / 2.72) + 0.03, time: 0.3, length: 0.34, height: 0.18 }

/** Nahaufnahme von Santas Frisur: Blickpunkt und Kamera relativ zu seinem Standplatz. */
const SANTA_LOOK = { target: new THREE.Vector3(0, 0.3, 0), camera: new THREE.Vector3(0, 0.56, 3.3) }

/** Welche Gäste nach welchem gelösten Haus auf dem Markt auftauchen. */
const GUEST_DAYS = {
  reindeer: 2,
  moonman: 5,
  squirrel: 6,
  peekingElf: 9,
  santa: 11,
  cat: 12,
} as const

const STALL_STYLES: Record<'lebkuchen' | 'stars' | 'oreMountains', StallStyle> = {
  lebkuchen: { wall: '#8a5a3a', roof: '#7b3b34', lights: BULB_COLORS.multi },
  stars: { wall: '#5d6f8a', roof: '#3f4a6b', lights: ['#fff1c4', '#ffd27a'] },
  oreMountains: { wall: '#6f7f5a', roof: '#4a3b52', lights: BULB_COLORS.redgreen },
}

const SIGNS = [
  { text: 'Lebkuchen', color: '#8a4f2a' },
  { text: 'Sterne & Kugeln', color: '#2f4f7a' },
  { text: 'Erzgebirge', color: '#2f6650' },
  { text: 'Erinnerungen', color: '#7b3b34' },
  { text: 'Riesenrad', color: '#b4403a' },
  { text: 'Wechselstube', color: '#7b3b34' },
] as const

export interface MarketView {
  position: THREE.Vector3
  target: THREE.Vector3
  fov: number
  /** Wie nah vor der Kamera noch gezeichnet wird – beim Mitfahren viel näher als sonst. */
  near?: number
}

/** Etwas auf dem Markt, das man antippen und heranholen kann. */
/**
 * Etwas, das man mit einem herangeholten Ding tun kann – erscheint als Knopf unter seinem Namen
 * (z. B. „Schneller drehen“ am Riesenrad). `run` darf die Liste ändern; sie wird danach neu gelesen.
 */
/** Ein Knopf am herangeholten Ding. */
export interface InspectAction {
  id: string
  label: string
  /** Kostet so viele Münzen. */
  price?: number
  /** Farbauswahl: Der Knopf ist ein Punkt in dieser Farbe. */
  swatch?: string
  run(): void
}
/** Was die Bedienoberfläche davon braucht. */
export type InspectButton = Omit<InspectAction, 'run'>

export interface MarketInspectable {
  id: string
  label: string
  /** `label` ist gesprochen: erscheint als Sprechblase. */
  speech?: boolean
  /** Ein Tier, dem man einen eigenen Namen geben kann (gespeichert unter seiner `id`). */
  nameable?: boolean
  /** So weit über dem Tier schwebt sein Namensschild (sonst wird es ausgemessen). */
  tagLift?: number
  object: THREE.Object3D
  view(out: MarketView): void
  /** Was man damit tun kann, solange man es betrachtet. */
  actions?(): InspectAction[]
  /** Um so viele Meter zählt ein Treffer als näher (kleines Tier auf großem Ding). */
  pickBonus?: number
  /** Wird betrachtet (true) – oder nicht mehr (false). */
  focus?(on: boolean): void
}

export interface MarketOptions {
  treeX: number
  gateX: number
  solidMaterial: THREE.Material
  time: TimeUniform
  /** Die Hausnummern – für die Erinnerungswand. */
  numbers: NumberAtlas
  /** Der Baum wurde angetippt. */
  onTreeTap?(): void
  /** Am Wunschbrett: „Alle lesen“ gedrückt. */
  onReadWishes?(): void
  /** Etwas kaufen (bei Kugeln mit Farbe). Liefert, ob die Münzen gereicht haben. */
  onBuy?(item: ShopItem, color: number): boolean
  /** Alle noch nicht eingetauschten Eichhörnchen zu Münzen machen. */
  onExchange?(): void
  /** Name oder Knöpfe des herangeholten Dings haben sich von selbst geändert (eine Kamerafahrt ist zu Ende). */
  onInspectChange?(): void
  /** Seitenverhältnis des Bilds – im Hochformat brauchen Kamerafahrten mehr Abstand. */
  aspect?(): number
  /** Wo die Herrnhuter Sterne hängen: an der Hauswand über jeder Haustür. */
  doorStarSpots?(): THREE.Vector3[]
}

export interface Market {
  group: THREE.Group
  /** `viewer`: Standort der Kamera – Wichtel in der Nähe schauen zu ihr. */
  update(dt: number, viewer?: THREE.Vector3): void
  /** Am 24. öffnet der Markt: Lichter gehen an, alles dreht sich. */
  setOpen(open: boolean, immediate: boolean): void
  /** Die gelösten Tage – danach richten sich die Gäste. */
  setGuests(days: ReadonlySet<number>): void
  /** Die Gesamtzahlen aller Straßen für die Anzeigetafel (null: noch nicht geladen). */
  setStats(stats: BoardStats | null): void
  /**
   * Die zuletzt fertig gemachte Frisur aus dem Barbershop (Haus 20) als Code – oder null. Mit Frisur
   * steht Santa kahl mit seinen neuen Haaren da (die Mütze in der Hand) und ist immer zu Besuch.
   */
  setSantaHaircut(code: string | null): void
  /** Die Zettel am Wunschbrett (die ersten sechs hängen dran) – `total`: wie viele es insgesamt sind. */
  setWishes(notes: readonly WishNote[], total: number): void
  /** Ein Selfie für die Erinnerungswand (null: wieder die Hausnummer). */
  setSelfie(day: number, texture: THREE.Texture | null): void
  /** Einkäufe auf dem Markt und die Zahl der getroffenen Eichhörnchen (für die Wechselstube). */
  setShop(shop: Shop, squirrels: number): void
  /** Läuft gerade eine Kamerafahrt? Dann muss sich der Markt auch aus der Ferne weiterbewegen. */
  readonly filming: boolean
  /** Der Himmel blitzt im Feuerwerk auf: Stärke (0 … ~1) und Farbe. */
  readonly flash: { strength: number; color: THREE.Color }
  /** Was man antippen kann – `viewer` ist der Standort der Kamera. */
  inspectables(viewer: THREE.Vector3): MarketInspectable[]
  repaintText(): void
  dispose(): void
}

function createBuilders(seed: string): Builders {
  return { solid: new Builder(), glow: new Builder(), halo: new Builder(), rnd: createRandom(hashSeed('weihnachtsmarkt', seed)) }
}

/** Alles, was `build` anlegt, landet verschoben und gedreht in allen drei Sammlern. */
function inside(b: Builders, matrix: THREE.Matrix4, build: () => void): void {
  b.solid.within(matrix, () => b.glow.within(matrix, () => b.halo.within(matrix, build)))
}

export function createMarket(options: MarketOptions): Market {
  const { treeX, solidMaterial, time } = options
  const center = new THREE.Vector3(treeX, 0, TREE_Z)
  const group = new THREE.Group()
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const textures: THREE.Texture[] = []

  const glowMaterial = createGlowMaterial(time, { dim: 0.14, fogAmount: 0.55 })
  glowMaterial.side = THREE.DoubleSide
  const haloMaterial = createGlowMaterial(time, { halo: true, dim: 0.14, fogAmount: 0.65 })
  const rideMaterials = { solid: solidMaterial, glow: glowMaterial, halo: haloMaterial }
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false })
  materials.push(glowMaterial, haloMaterial, hitMaterial)

  /** Weltpunkt im Abstand `radius` vom Baum in Richtung `angle`. */
  const at = (angle: number, radius: number, y = 0) => {
    const { x, z } = outward(angle)
    return new THREE.Vector3(center.x + x * radius, y, center.z + z * radius)
  }
  /** Lage eines Objekts dort, die Vorderseite (+z) vom Baum weg – `turn` dreht zusätzlich. */
  const spot = (angle: number, radius: number, turn = 0) => {
    const position = at(angle, radius)
    return new THREE.Matrix4().makeRotationY(facingOutward(angle) + turn).setPosition(position)
  }
  const place = (object: THREE.Object3D, angle: number, radius: number, turn = 0) => {
    object.position.copy(at(angle, radius))
    object.rotation.y = facingOutward(angle) + turn
    return object
  }
  const meshOf = (geometry: THREE.BufferGeometry, material: THREE.Material = solidMaterial) => {
    geometries.push(geometry)
    return new THREE.Mesh(geometry, material)
  }
  /** Feste Teile eines kleinen Sammlers als Meshes (Flächen, Lichter, Lichthöfe). */
  const toMeshesOf = (builders: Builders) => {
    const meshes: THREE.Mesh[] = [meshOf(builders.solid.batch.build('lit'))]
    if (!builders.glow.batch.isEmpty) meshes.push(meshOf(builders.glow.batch.build('glow'), glowMaterial))
    if (!builders.halo.batch.isEmpty) meshes.push(meshOf(builders.halo.batch.build('glow'), haloMaterial))
    return meshes
  }
  const hitbox = (width: number, height: number, depth: number, y = height / 2) => {
    const geometry = new THREE.BoxGeometry(width, height, depth)
    geometry.translate(0, y, 0)
    return meshOf(geometry, hitMaterial)
  }

  // ------------------------------------------------------------ Feste Bauten
  const b = createBuilders('platz')
  const { solid, glow, halo, rnd } = b

  // Festgetretener Schnee auf dem ganzen Markt
  const floor = new THREE.CircleGeometry(14.6, 64)
  solid.shape(floor, center.x, 0.007, center.z, 1, col('#dfe4f3'), FLAT)
  floor.dispose()


  /** Lage des Schilds „Riesenrad“ am Holzbogen über dem Stichweg (Vorderseite zum Rundweg). */
  const wheelSign = spot(FERRIS_WHEEL.angle, 0)

  // ------------------------------------------------------------ Rundweg aus Hackschnitzeln
  // Auf ihm geht man um den Baum; ein Stichweg führt zum Riesenrad vor der Waldkante.
  {
    const wood = createRandom(hashSeed('markt-weg'))
    const BED = col('#5e4430')
    const CHIPS = ['#8a5f3b', '#a37448', '#6e4a2e', '#b88a57', '#7a5334', '#c49a66', '#936843'].map((hex) => col(hex))
    const LOGS = ['#7a5236', '#6a4630', '#85593a', '#5f4030'].map((hex) => col(hex))
    const snowCap = col(SNOW)
    const pathRadius = MARKET_WALK_RADIUS
    const inner = pathRadius - MARKET_PATH_HALF_WIDTH
    const outer = pathRadius + MARKET_PATH_HALF_WIDTH
    const wheelDir = FERRIS_WHEEL.angle
    const plazaZ = FERRIS_WHEEL.radius - FERRIS_WHEEL.plazaShift
    const { plazaRadius } = FERRIS_WHEEL
    const spurHalf = FERRIS_WHEEL.pathHalfWidth
    const spurFrom = outer - 0.4
    const spurTo = plazaZ - plazaRadius + 0.6

    /** Ein Häufchen Hackschnitzel an Ort und Stelle (x, z in der aktuellen Lage). */
    const chip = (x: number, z: number) => {
      const length = wood.range(0.12, 0.28)
      const width = wood.range(0.05, 0.1)
      const height = wood.range(0.018, 0.034)
      solid.box(x, 0.026 + height / 2, z, length, height, width, wood.pick(CHIPS), {
        x: wood.range(-0.25, 0.25),
        y: wood.range(0, Math.PI),
        z: wood.range(-0.25, 0.25),
      })
    }
    /** Ein Holzscheit des Wegrands samt Schneehäubchen; `tangent` dreht es entlang des Rands. */
    const log = (x: number, z: number, tangent: number, length: number) => {
      const thick = wood.range(0.15, 0.2)
      solid.box(x, thick / 2 - 0.01, z, length, thick, thick * 1.05, wood.pick(LOGS), { y: tangent })
      if (wood.chance(0.75)) solid.box(x, thick - 0.005, z, length * 0.86, 0.045, thick * 0.78, snowCap, { y: tangent })
    }

    // Rundweg: Bett, Schnitzel, Einfassung innen und außen (am Stichweg offen). Direkt hinter
    // dem Tor kreuzt er die Straße – dort trägt ihn ein gebogener Holzsteg.
    const ring = new THREE.RingGeometry(inner, outer, 120)
    solid.shape(ring, center.x, 0.024, center.z, 1, BED, FLAT)
    ring.dispose()
    const deckAngle = DECK_ANGLE
    const onDeck = (angle: number) => Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < deckAngle
    for (let i = 0, count = Math.round(Math.PI * (outer * outer - inner * inner) * 8); i < count; i++) {
      const radius = Math.sqrt(wood.range(inner * inner, outer * outer))
      const angle = wood.range(0, TAU)
      if (onDeck(angle)) continue
      const p = at(angle, radius)
      chip(p.x, p.z)
    }

    // Holzsteg über die Straße: Bohlen quer zur Laufrichtung, darunter drei gebogene Balken
    {
      const deck = DECK_HEIGHT
      const width = outer - inner + 0.1
      const planks = Math.round((2 * deckAngle * pathRadius) / 0.26)
      for (const radius of [inner + 0.25, pathRadius, outer - 0.25]) {
        const pieces = 12
        for (let i = 0; i < pieces; i++) {
          const angle = -deckAngle + ((i + 0.5) / pieces) * 2 * deckAngle
          const p = at(angle, radius, 0.05)
          solid.box(p.x, p.y, p.z, (2 * deckAngle * radius) / pieces + 0.02, 0.1, 0.14, col(WOOD_DARK), { y: facingOutward(angle) })
        }
      }
      for (let i = 0; i < planks; i++) {
        const angle = -deckAngle + ((i + 0.5) / planks) * 2 * deckAngle
        const p = at(angle, pathRadius, deck - 0.025)
        const plank = (2 * deckAngle * pathRadius) / planks - 0.035
        solid.box(p.x, p.y, p.z, plank, 0.05, width, wood.pick(LOGS), { y: facingOutward(angle), z: wood.range(-0.015, 0.015) })
        // Hier und da liegt am Rand etwas Schnee auf den Bohlen.
        if (wood.chance(0.35)) {
          const length = wood.range(0.15, 0.45)
          const edge = wood.chance(0.5) ? inner + length / 2 : outer - length / 2
          const q = at(angle, edge, deck + 0.008)
          solid.box(q.x, q.y, q.z, plank * wood.range(0.4, 0.7), 0.016, length, snowCap, { y: facingOutward(angle) })
        }
      }
      // Stirnbretter, wo der Steg auf die Hackschnitzel trifft, und Laternen an seinen Enden
      for (const side of [-1, 1]) {
        const angle = side * deckAngle
        const p = at(angle, pathRadius, deck / 2)
        solid.box(p.x, p.y, p.z, 0.05, deck, width + 0.04, col(WOOD_DARK), { y: facingOutward(angle) })
        const lamp = at(side * (deckAngle + 0.05), inner - 0.45)
        addStreetLantern({ ...b, rnd: wood }, lamp.x, lamp.z)
      }
    }

    // Bänke am Innenrand, zwischen den Stationen – mit Blick auf die Buden
    for (const degrees of [22.5, 67.5, 157.5, 284.5]) {
      solid.within(spot(deg(degrees), inner - 0.75, Math.PI), () => {
        const seat = col(WOOD)
        const dark = col(WOOD_DARK)
        for (const x of [-0.7, 0.7]) {
          solid.box(x, 0.22, 0, 0.08, 0.44, 0.42, dark)
          solid.box(x, 0.65, 0.2, 0.08, 0.5, 0.08, dark)
        }
        for (const z of [-0.14, 0, 0.14]) solid.box(0, 0.46, z, 1.7, 0.05, 0.12, seat)
        for (const y of [0.68, 0.84]) solid.box(0, y, 0.23, 1.7, 0.1, 0.04, seat, { x: -0.12 })
        solid.box(wood.range(-0.3, 0.3), 0.5, 0, wood.range(0.5, 1.1), 0.03, 0.36, snowCap)
      })
    }
    for (const [radius, side] of [[inner - 0.1, -1], [outer + 0.1, 1]] as const) {
      const count = Math.round((TAU * radius) / 0.95)
      for (let i = 0; i < count; i++) {
        const angle = ((i + wood.range(-0.06, 0.06)) / count) * TAU
        const gap = Math.atan2(Math.sin(angle - wheelDir), Math.cos(angle - wheelDir))
        if (side > 0 && Math.abs(gap) < (spurHalf + 0.45) / radius) continue
        if (onDeck(angle)) continue
        const p = at(angle, radius)
        log(p.x, p.z, facingOutward(angle), (TAU * radius) / count + 0.05)
      }
    }

    // Stichweg und Platz vorm Riesenrad (in dessen Lage: +z führt vom Baum weg)
    inside(b, spot(wheelDir, 0), () => {
      solid.box(0, 0.0125, (spurFrom + spurTo) / 2, spurHalf * 2, 0.023, spurTo - spurFrom + 0.4, BED)
      const plaza = new THREE.CircleGeometry(plazaRadius, 48)
      solid.shape(plaza, 0, 0.0245, plazaZ, 1, BED, FLAT)
      plaza.dispose()
      const spurArea = spurHalf * 2 * (spurTo - spurFrom)
      for (let i = 0, count = Math.round(spurArea * 8); i < count; i++) {
        chip(wood.range(-spurHalf, spurHalf), wood.range(spurFrom, spurTo))
      }
      for (let i = 0, count = Math.round(Math.PI * plazaRadius * plazaRadius * 8); i < count; i++) {
        const r = plazaRadius * Math.sqrt(wood.range(0, 1))
        const a = wood.range(0, TAU)
        chip(Math.sin(a) * r, plazaZ + Math.cos(a) * r)
      }
      // Einfassung des Platzes – zum Stichweg hin (a = π) offen
      const count = Math.round((TAU * plazaRadius) / 0.95)
      for (let i = 0; i < count; i++) {
        const a = ((i + wood.range(-0.06, 0.06)) / count) * TAU
        if (Math.abs(a - Math.PI) < (spurHalf + 0.45) / plazaRadius) continue
        log(Math.sin(a) * plazaRadius, plazaZ + Math.cos(a) * plazaRadius, a, (TAU * plazaRadius) / count + 0.05)
      }
      // Einfassung des Stichwegs
      for (const side of [-1, 1]) {
        const length = spurTo - spurFrom
        const pieces = Math.max(2, Math.round(length / 0.95))
        for (let i = 0; i < pieces; i++) {
          log(side * (spurHalf + 0.1), spurFrom + ((i + 0.5) / pieces) * length, Math.PI / 2, length / pieces + 0.05)
        }
      }
      // Holzbogen über dem Stichweg mit Lichterbogen und Schild – das Tor zum Riesenrad
      {
        const archZ = (spurFrom + spurTo) / 2 + 0.3
        const postX = spurHalf + 0.3
        const height = 2.7
        for (const side of [-1, 1]) {
          solid.box(side * postX, height / 2, archZ, 0.18, height, 0.18, col(WOOD_DARK))
          solid.box(side * postX, height + 0.04, archZ, 0.26, 0.08, 0.26, snowCap)
        }
        solid.box(0, height - 0.12, archZ, postX * 2 + 0.5, 0.2, 0.22, col(WOOD))
        solid.box(0, height - 0.01, archZ, postX * 2 + 0.4, 0.05, 0.18, snowCap)
        // Schild unter dem Balken (zum Rundweg hin)
        for (const side of [-1, 1]) solid.box(side * 0.6, height - 0.33, archZ - 0.08, 0.02, 0.22, 0.02, col(IRON))
        solid.box(0, height - 0.6, archZ - 0.08, 1.8, 0.52, 0.06, col(WOOD))
        // Die Schrift kommt mit den übrigen Schildern (siehe „Schilder“), hier nur die Lage.
        wheelSign.multiply(new THREE.Matrix4().makeTranslation(0, height - 0.6, archZ - 0.115).multiply(new THREE.Matrix4().makeRotationY(Math.PI)))
        // Lichterbogen: Lämpchen über dem Balken, von Pfosten zu Pfosten
        const bulbs = { ...b, rnd: wood }
        const lights = BULB_COLORS.multi.map(col)
        for (let i = 0; i <= 14; i++) {
          const t = i / 14
          const x = -postX + t * postX * 2
          const y = height + 0.15 + Math.sin(t * Math.PI) * 0.55
          marketBulb(bulbs, x, y, archZ, lights[i % lights.length], 0.07, 0.5)
        }
        for (const side of [-1, 1]) {
          for (let i = 1; i < 5; i++) marketBulb(bulbs, side * (postX + 0.1), (height * i) / 5, archZ - 0.1, col('#ffd27a'), 0.06, 0.3)
        }
      }
      // Laternen rund um den Platz – sie beleuchten Rad und Wartende
      for (const a of [Math.PI - 0.62, Math.PI + 0.62, Math.PI / 2 + 0.15, -Math.PI / 2 - 0.15]) {
        addStreetLantern({ ...b, rnd: wood }, Math.sin(a) * (plazaRadius + 0.55), plazaZ + Math.cos(a) * (plazaRadius + 0.55))
      }
      // Lichterkette rund um den Platz auf niedrigen Pfosten an der Einfassung
      {
        const posts = 16
        const ring = plazaRadius + 0.3
        const lights = BULB_COLORS.gold.map(col)
        const postAngle = (k: number) => ((k + 0.5) / posts) * TAU
        const open = (a: number) => Math.abs(a - Math.PI) < (spurHalf + 0.6) / ring
        for (let k = 0; k < posts; k++) {
          const a = postAngle(k)
          if (open(a)) continue
          solid.box(Math.sin(a) * ring, 0.45, plazaZ + Math.cos(a) * ring, 0.09, 0.9, 0.09, col(WOOD_DARK))
          const next = postAngle(k + 1)
          if (open(next)) continue
          for (let j = 1; j < 6; j++) {
            const t = j / 6
            const a2 = a + (next - a) * t
            const y = 0.88 - Math.sin(t * Math.PI) * 0.22
            marketBulb({ ...b, rnd: wood }, Math.sin(a2) * ring, y, plazaZ + Math.cos(a2) * ring, lights[j % lights.length], 0.055, 0.35)
          }
        }
      }
    })
  }

  // Geschenke rund um den Stamm – unter den Zweigen kleine, außen herum größere
  for (let i = 0; i < 26; i++) {
    const angle = ((i + rnd.range(-0.25, 0.25)) / 26) * TAU
    const position = at(angle, rnd.range(2.45, 3.05))
    const size = rnd.range(0.4, 0.66)
    addGift(b, position.x, 0, position.z, size, size * rnd.range(0.6, 0.95), size)
  }
  for (let i = 0; i < 16; i++) {
    // Auf der Parkseite liegen schon die Geschenke des Baums – hier der Rest des Kreises.
    const angle = deg(166) + (i / 15) * deg(160) + rnd.range(-0.05, 0.05)
    const reach = rnd.range(3.55, 4.3)
    const size = rnd.range(0.5, 0.9)
    // Nicht aufs Schotterbett der Eisenbahn
    // Mit Abstand zum Gleis – wer mit der Bahn fährt, soll nicht durch Geschenke fahren.
    const position = at(angle, Math.min(reach - 0.6, TRACK_RADIUS - 1.5 - size * 0.72))
    addGift(b, position.x, 0, position.z, size, size * rnd.range(0.6, 1), size)
    if (rnd.chance(0.35)) addGift(b, position.x + rnd.range(-0.05, 0.05), size * 0.8, position.z, size * 0.55, size * 0.45, size * 0.55)
  }
  // Vorn, im Blick vom Tor: ein Turm aus Geschenken und ein großes mit Schleife
  {
    const tower = at(deg(11), 2.85)
    let y = 0
    for (const size of [0.86, 0.66, 0.48, 0.3]) {
      addGift(b, tower.x, y, tower.z, size, size * 0.62, size)
      y += size * 0.62
    }
    const big = at(deg(334), 2.8)
    addGift(b, big.x, 0, big.z, 0.95, 0.75, 0.95)
    const small = at(deg(0.5), 3.0)
    addGift(b, small.x, 0, small.z, 0.5, 0.36, 0.5)
    addGift(b, small.x, 0.36, small.z, 0.32, 0.24, 0.32)
  }
  // Das Geschenk, auf dem nach Haus 12 die Katze sitzt
  const catSpot = at(deg(349), CAT_GIFT_RADIUS)
  solid.box(catSpot.x, 0.21, catSpot.z, 0.62, 0.42, 0.56, col('#efe2cb'), { y: facingOutward(deg(349)) })
  solid.box(catSpot.x, 0.21, catSpot.z, 0.64, 0.44, 0.12, col(BERRY), { y: facingOutward(deg(349)) })
  solid.box(catSpot.x, 0.21, catSpot.z, 0.12, 0.44, 0.58, col(BERRY), { y: facingOutward(deg(349)) })

  // Gleis der Eisenbahn: Schotterbett, Holzschwellen, Schienen mit Fuß und Kopf, zwei Signale
  {
    const track = createRandom(hashSeed('markt-gleis'))
    const gauge = 0.23
    const ballast = new THREE.RingGeometry(TRACK_RADIUS - 0.5, TRACK_RADIUS + 0.5, 96)
    solid.shape(ballast, center.x, 0.012, center.z, 1, col('#9c96a6'), FLAT)
    ballast.dispose()
    for (const radius of [TRACK_RADIUS - 0.5, TRACK_RADIUS + 0.5]) {
      // Schotter fällt zu den Rändern leicht ab
      inside(b, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(center.x, 0.012, center.z), () => {
        solid.torus(0, 0, 0, radius, 0.03, col('#8a8494'))
      })
    }
    for (let i = 0; i < 220; i++) {
      const angle = track.range(0, TAU)
      const p = at(angle, TRACK_RADIUS + track.range(-0.45, 0.45), 0)
      const size = track.range(0.03, 0.06)
      solid.box(p.x, 0.014 + size / 3, p.z, size, size / 1.5, size * 0.8, col(track.pick(['#7d7787', '#b0aabb', '#6c6676'])), { y: track.range(0, TAU) })
    }
    const sleepers = 110
    for (let i = 0; i < sleepers; i++) {
      const angle = ((i + track.range(-0.05, 0.05)) / sleepers) * TAU
      const p = at(angle, TRACK_RADIUS, 0.022)
      const wood = track.pick(['#5a3b2b', '#4d3226', '#634230'])
      solid.box(p.x, p.y, p.z, 0.7, 0.03, 0.1, col(wood), { y: facingOutward(angle) + Math.PI / 2 })
      // Kleine Platten, auf denen die Schienen liegen
      for (const offset of [-gauge, gauge]) {
        const plate = at(angle, TRACK_RADIUS + offset, 0.04)
        solid.box(plate.x, plate.y, plate.z, 0.11, 0.008, 0.12, col('#5d5866'), { y: facingOutward(angle) + Math.PI / 2 })
      }
    }
    const steel = col('#a9b0c2')
    const shine = col('#d9deea')
    const segments = 144
    for (const offset of [-gauge, gauge]) {
      const radius = TRACK_RADIUS + offset
      const chord = 2 * radius * Math.sin(Math.PI / segments) + 0.004
      for (let i = 0; i < segments; i++) {
        const angle = ((i + 0.5) / segments) * TAU
        const tangent = facingOutward(angle)
        const foot = at(angle, radius, 0.049)
        solid.box(foot.x, foot.y, foot.z, chord, 0.01, 0.05, steel, { y: tangent })
        const web = at(angle, radius, 0.058)
        solid.box(web.x, web.y, web.z, chord, 0.012, 0.016, steel, { y: tangent })
        const head = at(angle, radius, 0.068)
        solid.box(head.x, head.y, head.z, chord, 0.01, 0.034, shine, { y: tangent })
      }
    }
    // Zwei Signale am Gleis, mit roter und grüner Lampe
    for (const degrees of [150, 330]) {
      const angle = deg(degrees)
      const p = at(angle, TRACK_RADIUS + 1.25)
      solid.box(p.x, 0.5, p.z, 0.06, 1.0, 0.06, col('#3b3540'))
      solid.box(p.x, 0.98, p.z, 0.16, 0.34, 0.1, col('#2b2b33'), { y: facingOutward(angle) })
      const light = { ...decoGlow(track, 0.1), interior: 1 }
      const toward = outward(angle)
      for (const [dy, color] of [[0.07, '#ff5a4a'], [-0.07, '#6fe08a']] as const) {
        const x = p.x + toward.x * 0.06
        const z = p.z + toward.z * 0.06
        glow.bulb(x, 0.98 + dy, z, 0.035, col(color), light)
        halo.billboard(x, 0.98 + dy, z, 0.3, 0.3, haloOf(col(color), 0.4), light)
      }
    }
  }

  // Die drei Buden mit ihren Waren
  for (const [key, addGoods] of [
    ['lebkuchen', addGingerbreadGoods],
    ['stars', addStarGoods],
    ['oreMountains', addOreMountainGoods],
  ] as const) {
    const { angle, radius } = SPOTS[key]
    inside(b, spot(angle, radius, Math.PI), () => {
      addStall(b, STALL_STYLES[key])
      addGoods(b)
    })
  }

  // Auf der Theke der Lebkuchenbude: ein angeschnittener Stollen (wie der aus Haus 17, ohne Spitzhacke) auf einer Tortenplatte
  const counterStollen = createStollen({ pick: false, rim: col('#b4403a') })
  {
    const { x, z, scale, turn, stand } = STOLLEN_ON_COUNTER
    const holder = place(new THREE.Group(), SPOTS.lebkuchen.angle, SPOTS.lebkuchen.radius, Math.PI)
    counterStollen.group.scale.setScalar(scale)
    counterStollen.group.position.set(x, STALL.counter + stand + 0.016 * scale, z)
    counterStollen.group.rotation.y = turn
    holder.add(counterStollen.group)
    group.add(holder)
  }

  // Lichterzelt: Ketten vom Wipfel zu den Masten am Rand, dazu ein Ring von Mast zu Mast
  // Die Masten stehen zwischen den Stationen – so läuft keine Kette mitten durchs Bild.
  // (der letzte zwischen Erzgebirge-Bude und Wechselstube).
  const poleAngles = [...Array.from({ length: 11 }, (_, i) => deg(56.25 + i * 22.5)), deg(313)]
  const top = (angle: number) => at(angle, 0.45, TREE_HEIGHT - 1.05)
  const chain = (from: THREE.Vector3, to: THREE.Vector3, sag: number, colors: readonly THREE.Color[], spacing = 0.55) => {
    const count = Math.max(2, Math.round(from.distanceTo(to) / spacing))
    for (let i = 1; i < count; i++) {
      const t = i / count
      const point = from.clone().lerp(to, t)
      point.y -= sag * 4 * t * (1 - t)
      marketBulb(b, point.x, point.y, point.z, colors[i % colors.length], 0.075, 0.5)
    }
  }
  const warmChain = BULB_COLORS.warm.map(col)
  const multiChain = BULB_COLORS.multi.map(col)
  const poleTops = poleAngles.map((angle) => at(angle, POLE_RADIUS, POLE_HEIGHT))
  poleAngles.forEach((angle, index) => {
    const pole = poleTops[index]
    solid.cylinder(pole.x, 0.15, pole.z, 0.2, 0.2, 0.3, 8, col(IRON))
    solid.cylinder(pole.x, POLE_HEIGHT / 2, pole.z, 0.07, 0.06, POLE_HEIGHT, 6, col(IRON))
    // Tannengirlande, die sich um den Mast windet
    for (let i = 0; i < 14; i++) {
      const turn = i * 0.9
      solid.sphere(pole.x + Math.cos(turn) * 0.1, 0.6 + i * 0.28, pole.z + Math.sin(turn) * 0.1, 0.11, 0.1, 0.11, col(PINE[i % PINE.length]))
    }
    const star = { ...decoGlow(rnd, 0.3), interior: 1 }
    const facing = new THREE.Matrix4().makeRotationY(facingOutward(angle)).setPosition(pole.x, POLE_HEIGHT + 0.35, pole.z)
    glow.within(facing, () => glow.star(0, 0, 0, 0.32, 0.13, 5, col(GOLD), star))
    glow.within(facing.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), () => glow.star(0, 0, 0, 0.32, 0.13, 5, col(GOLD), star))
    halo.billboard(pole.x, POLE_HEIGHT + 0.35, pole.z, 1.8, 1.8, haloOf(col(GOLD), 0.5), star)
    chain(top(angle), pole, 0.9, index % 2 ? multiChain : warmChain)
    if (index > 0) chain(poleTops[index - 1], pole, 0.7, BULB_COLORS.gold.map(col), 0.6)
  })
  // Zwei Ketten über dem Eingang – vom Wipfel zu den Pfeilern des Tors
  for (const side of [-1, 1]) {
    const pillar = new THREE.Vector3(options.gateX + 0.35, 4.75, TREE_Z + side * 2.75)
    const angle = Math.atan2(pillar.z - center.z, -(pillar.x - center.x))
    chain(top(angle), pillar, 0.8, warmChain)
  }

  // Laternen zwischen den Stationen (die übrigen stehen schon seit jeher am Platz)
  for (const angle of [deg(67.5), deg(112.5)]) {
    const position = at(angle, 13.8)
    addStreetLantern(b, position.x, position.z)
  }

  // Feuerschalen zum Händewärmen
  const fireSpots = [deg(112.5), deg(247.5)]
  for (const angle of fireSpots) {
    const position = at(angle, 9.0)
    const iron = col(IRON)
    for (let leg = 0; leg < 3; leg++) {
      const a = (leg / 3) * TAU
      solid.box(position.x + Math.cos(a) * 0.3, 0.22, position.z + Math.sin(a) * 0.3, 0.05, 0.46, 0.05, iron, { x: Math.sin(a) * 0.3, z: -Math.cos(a) * 0.3 })
    }
    solid.cylinder(position.x, 0.55, position.z, 0.3, 0.48, 0.2, 14, iron)
    solid.cylinder(position.x, 0.66, position.z, 0.44, 0.44, 0.02, 14, col('#3a2a22'))
    for (let log = 0; log < 3; log++) {
      solid.box(position.x, 0.7, position.z, 0.62, 0.09, 0.09, col(WOOD), { y: (log * Math.PI) / 3 })
    }
    for (let flame = 0; flame < 6; flame++) {
      const a = (flame / 6) * TAU
      const height = rnd.range(0.35, 0.72)
      const light = { phase: rnd.range(0, 60), twinkle: 0.55, interior: 1 }
      const color = col(flame % 2 ? '#ffd35a' : '#ff8a3a')
      glow.cylinder(position.x + Math.cos(a) * 0.12, 0.72 + height / 2, position.z + Math.sin(a) * 0.12, 0.11, 0, height, 6, color, undefined, light)
    }
    const fire = { phase: rnd.range(0, 60), twinkle: 0.3, interior: 1 }
    halo.billboard(position.x, 1.05, position.z, 2.6, 2.6, haloOf(col('#ff9a4a'), 0.55), fire)
    halo.quad(position.x, 0.05, position.z, 5, 5, haloOf(col('#ff9a4a'), 0.32), FLAT, fire)
  }

  // Schneemänner am Eingang
  for (const [angle, accent] of [[deg(33), '#3f7a5f'], [deg(313), BERRY]] as const) {
    const position = at(angle, 13.7)
    addSnowman(b, position.x, position.z, col(accent), 1.15)
  }

  // Geschmückte Tannen am Rand der Lichtung
  for (let i = 0; i < 14; i++) {
    const angle = deg(48) + (i / 13) * deg(264) + rnd.range(-0.06, 0.06)
    const position = at(angle, MARKET_CLEARING - rnd.range(0.8, 2))
    const lights = i % 3 === 0 ? multiChain : warmChain
    const height = rnd.range(4, 6)
    // Dort, wo der Weg zum Riesenrad die Lichtung verlässt, bleibt die Tanne weg.
    if (Math.abs(Math.atan2(Math.sin(angle - FERRIS_WHEEL.angle), Math.cos(angle - FERRIS_WHEEL.angle))) < 0.17) continue
    addFir(b, position.x, position.z, height, { lights, star: true })
  }

  // Erinnerungswand: 24 Kränze für die Selfies aller Tage
  const wall = SPOTS.wall
  const wallFrames: THREE.Vector3[] = []
  inside(b, spot(wall.angle, wall.radius, Math.PI), () => {
    const wood = col(WOOD)
    const dark = col(WOOD_DARK)
    for (const side of [-1, 1]) {
      solid.box(side * 1.75, 2.55, -0.06, 0.16, 5.1, 0.16, dark)
      addWallLantern(b, side * 1.75, 2.9, 0.08)
    }
    solid.box(0, 2.5, -0.08, 3.4, 4.0, 0.1, wood)
    solid.box(0, 2.5, -0.02, 3.2, 3.8, 0.02, col('#2f4f45'))
    solid.box(0, 0.47, -0.02, 3.5, 0.1, 0.18, dark)
    solid.box(0, 4.52, -0.02, 3.5, 0.1, 0.18, dark)
    // Dach mit Schnee und Lichterkette
    for (const sideRoof of [-1, 1]) {
      const outer: [number, number] = [sideRoof * 2.05, 5.05]
      const ridge: [number, number] = [0, 5.55]
      const [from, to] = sideRoof < 0 ? [outer, ridge] : [ridge, outer]
      solid.slab(from, to, 0.07, 0.35, -0.3, col('#7b3b34'))
      solid.slab(from, to, 0.09, 0.37, -0.32, col(SNOW), 0.06)
    }
    solid.box(-0.0, 4.82, -0.06, 3.5, 0.55, 0.08, dark)
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const x = -2.0 + t * 4
      marketBulb(b, x, 5.02 - (1 - Math.abs(x) / 2.05) * 0.5 + 0.02 - Math.sin(t * Math.PI * 4) ** 2 * 0.06, 0.4, multiChain[i % multiChain.length], 0.055)
    }
    for (let day = 1; day <= TOTAL_DAYS; day++) {
      const column = (day - 1) % 4
      const row = Math.floor((day - 1) / 4)
      const x = -1.05 + column * 0.7
      const y = 4.08 - row * 0.62
      solid.torus(x, y, 0.03, 0.25, 0.05, col(PINE[day % 3]))
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i - 1) * 0.35
        solid.sphere(x + Math.cos(a) * 0.25, y + Math.sin(a) * 0.25, 0.08, 0.035, 0.035, 0.035, col(BERRY))
      }
      wallFrames.push(new THREE.Vector3(x, y, 0.06))
    }
    halo.quad(0, 0.05, 1.6, 5, 3.2, haloOf(col('#ffd27a'), 0.3), FLAT, INSIDE)
  })

  inside(b, spot(SPOTS.exchange.angle, SPOTS.exchange.radius, Math.PI), () => addExchangeBooth(b))

  // Ein Kissen auf der Theke der Erzgebirge-Bude – der Stammplatz der grauen Katze
  inside(b, spot(SPOTS.oreMountains.angle, SPOTS.oreMountains.radius, Math.PI), () => {
    const { x, z, y } = COUNTER_CAT
    solid.box(x, y - 0.025, z, 0.42, 0.05, 0.36, col(BERRY), { y: 0.25 })
    solid.box(x, y - 0.022, z, 0.44, 0.04, 0.07, col(GOLD), { y: 0.25 })
  })

  // Anzeigetafel neben dem Baum: zwei Pfosten, ein Dächlein mit Schnee und Lichtern
  const boardSpot = at(SPOTS.board.angle, SPOTS.board.radius)
  const boardFacing = at(0, MARKET_WALK_RADIUS).sub(boardSpot)
  const boardMatrix = new THREE.Matrix4().makeRotationY(Math.atan2(boardFacing.x, boardFacing.z)).setPosition(boardSpot)
  const boardHeight = BOARD.width / STATS_BOARD_ASPECT
  const boardTop = BOARD.bottom + boardHeight
  inside(b, boardMatrix, () => {
    const dark = col(WOOD_DARK)
    const half = BOARD.width / 2
    for (const side of [-1, 1]) {
      solid.box(side * (half + 0.06), (boardTop + 0.35) / 2, -0.06, 0.12, boardTop + 0.35, 0.12, dark)
    }
    solid.box(0, BOARD.bottom + boardHeight / 2, -0.04, BOARD.width + 0.04, boardHeight + 0.04, 0.06, dark)
    for (const side of [-1, 1]) {
      const outer: [number, number] = [side * (half + 0.3), boardTop + 0.2]
      const ridge: [number, number] = [0, boardTop + 0.62]
      const [from, to] = side < 0 ? [outer, ridge] : [ridge, outer]
      solid.slab(from, to, 0.06, 0.24, -0.2, col('#7b3b34'))
      solid.slab(from, to, 0.08, 0.26, -0.22, col(SNOW), 0.05)
    }
    for (let i = 0; i <= 10; i++) {
      const x = -half - 0.2 + (i / 10) * (BOARD.width + 0.4)
      marketBulb(b, x, boardTop + 0.16 + (1 - Math.abs(x) / (half + 0.3)) * 0.38, 0.12, multiChain[i % multiChain.length], 0.045)
    }
    halo.quad(0, 0.05, 1.0, 3.4, 2.4, haloOf(col('#ffd27a'), 0.25), FLAT, INSIDE)
  })

  const staticMeshes = [
    meshOf(solid.batch.build('lit')),
    meshOf(glow.batch.build('glow'), glowMaterial),
    meshOf(halo.batch.build('glow'), haloMaterial),
  ]
  group.add(...staticMeshes)

  // ------------------------------------------------------------ Schilder
  const signs = createMarketSigns(SIGNS)
  textures.push(signs.texture)
  const signMaterial = new THREE.MeshBasicMaterial({ map: signs.texture, alphaTest: 0.5, color: '#efe6d8' })
  materials.push(signMaterial)
  const signPlacements: { matrix: THREE.Matrix4; width: number; height: number; index: number }[] = [
    { matrix: spot(SPOTS.lebkuchen.angle, SPOTS.lebkuchen.radius, Math.PI), width: 2.3, height: 0.4, index: 0 },
    { matrix: spot(SPOTS.stars.angle, SPOTS.stars.radius, Math.PI), width: 2.3, height: 0.4, index: 1 },
    { matrix: spot(SPOTS.oreMountains.angle, SPOTS.oreMountains.radius, Math.PI), width: 2.3, height: 0.4, index: 2 },
  ]
  const signY = (STALL.header + STALL.eave) / 2
  const signGeometry = quadSheet(
    signPlacements.map(({ matrix, width, height, index }) => ({
      matrix: matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, signY, STALL.depth / 2 + 0.006)),
      width,
      height,
      uv: signs.cell(index),
    })).concat([{
      matrix: spot(wall.angle, wall.radius, Math.PI).multiply(new THREE.Matrix4().makeTranslation(0, 4.82, -0.01)),
      width: 2.2,
      height: 0.55,
      uv: signs.cell(3),
    }, {
      matrix: wheelSign,
      width: 1.64,
      height: 0.41,
      uv: signs.cell(4),
    }, {
      matrix: spot(SPOTS.exchange.angle, SPOTS.exchange.radius, Math.PI).multiply(new THREE.Matrix4().makeTranslation(0, BOOTH.sign.y, BOOTH.depth / 2 + 0.008)),
      width: BOOTH.sign.width,
      height: BOOTH.sign.height,
      uv: signs.cell(5),
    }]),
  )
  group.add(meshOf(signGeometry, signMaterial))

  // ------------------------------------------------------------ Anzeigetafel: die Zahlen
  const board = createStatsBoardTexture()
  textures.push(board.texture)
  const boardMaterial = new THREE.MeshBasicMaterial({ map: board.texture, color: '#efe6d8' })
  materials.push(boardMaterial)
  group.add(
    meshOf(
      quadSheet([{
        matrix: boardMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, BOARD.bottom + boardHeight / 2, 0.002)),
        width: BOARD.width,
        height: boardHeight,
        uv: [0, 0, 1, 1],
      }]),
      boardMaterial,
    ),
  )
  const boardHit = hitbox(BOARD.width + 0.4, boardTop + 0.7, 0.5)
  boardHit.applyMatrix4(boardMatrix)
  group.add(boardHit)

  // ------------------------------------------------------------ Erinnerungswand: Nummern und Selfies
  const wallMatrix = spot(wall.angle, wall.radius, Math.PI)
  const numberMaterial = new THREE.MeshBasicMaterial({ map: options.numbers.texture, alphaTest: 0.5, color: '#efe9f3' })
  materials.push(numberMaterial)
  const numberGeometry = quadSheet(
    wallFrames.map((frame, index) => ({
      matrix: wallMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(frame.x, frame.y, frame.z)),
      width: 0.4,
      height: 0.4,
      uv: options.numbers.cell(index + 1),
    })),
  )
  group.add(meshOf(numberGeometry, numberMaterial))
  const photoGeometry = new THREE.CircleGeometry(0.2, 32)
  geometries.push(photoGeometry)
  const photos = new Map<number, THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>>()

  // ------------------------------------------------------------ Glühweinstand mit Wichtel
  const stand = createGluehweinStand(solidMaterial, time, { bartender: true })
  place(stand.group, SPOTS.gluehwein.angle, SPOTS.gluehwein.radius, Math.PI)
  group.add(stand.group)
  const standHit = hitbox(3.8, 4.5, 3, 1.8)
  standHit.position.z = -1
  stand.group.add(standHit)

  // ------------------------------------------------------------ Fahrgeschäfte
  const carousel = createCarousel(rideMaterials)
  carousel.group.position.copy(at(SPOTS.carousel.angle, SPOTS.carousel.radius))
  carousel.group.scale.setScalar(0.9)
  group.add(carousel.group)

  const wheel = createFerrisWheel(rideMaterials)
  /** Mitfahren im Riesenrad: in Gondel 6 (gegenüber dem Mondstaub-Mann), mit sanftem Ein- und Aussteigen. */
  const RIDE_GONDOLA = 6
  const ride = { on: false, blend: 0 }
  const ridePosition = new THREE.Vector3()
  const rideTarget = new THREE.Vector3()
  /** Mitfahren in Eisenbahn und Karussell – genauso: einsteigen, mitfahren, aussteigen. */
  const trainRide = { on: false, blend: 0 }
  const carouselRide = { on: false, blend: 0 }
  /** Blendet den Blick vom Betrachten zum Mitfahren über (`blend` 0 … 1). */
  const blendRide = (out: MarketView, state: { blend: number }, seat: (position: THREE.Vector3, target: THREE.Vector3) => void, fov: number) => {
    if (state.blend <= 0) return
    seat(ridePosition, rideTarget)
    const blend = THREE.MathUtils.smootherstep(state.blend, 0, 1)
    out.position.lerp(ridePosition, blend)
    out.target.lerp(rideTarget, blend)
    out.fov += (fov - out.fov) * blend
    // Mitten im Fahrgeschäft: Was direkt vor einem ist (Lok, Gondel, Rentier), soll nicht weggeschnitten werden.
    out.near = THREE.MathUtils.lerp(out.near ?? 0.8, 0.12, blend)
  }
  /** Eine Fahrt kostet eine Münze; aussteigen darf man umsonst. */
  const rideButtons = (state: { on: boolean }): InspectAction[] =>
    state.on
      ? [{ id: 'leave', label: 'Aussteigen', run: () => (state.on = false) }]
      : [{ id: 'ride', label: 'Mitfahren', price: PRICES.ride, run: () => void (state.on = buy('ride')) }]
  // Das Rad zeigt mit seiner Vorderseite zum Baum.
  place(wheel.group, SPOTS.wheel.angle, SPOTS.wheel.radius, Math.PI)
  group.add(wheel.group)
  const wheelHit = hitbox(12, 14, 2.4, 6.8)
  wheel.group.add(wheelHit)

  const train = createTrain(rideMaterials, TRACK_RADIUS)
  train.group.position.copy(center)
  group.add(train.group)

  // ------------------------------------------------------------ Santas Schlitten
  // Auf einer Bühne: Santas Schlitten, davor Platz für die Rentiere, ringsum Geschenke
  const STAGE = { length: 5.4, depth: 2.6, height: 0.5 }
  const sleighSpot = place(new THREE.Group(), SPOTS.sleigh.angle, SPOTS.sleigh.radius, Math.PI)
  const sleigh = meshOf(buildSleigh(false))
  sleigh.position.set(-0.7, STAGE.height, -0.25)
  sleighSpot.add(sleigh)
  {
    const stage = createBuilders('schlitten')
    const { solid: s2, rnd: r2 } = stage
    const half = STAGE.length / 2
    s2.box(0, STAGE.height / 2, 0, STAGE.length, STAGE.height, STAGE.depth, col(WOOD))
    for (let x = -half + 0.3; x < half; x += 0.3) s2.box(x, STAGE.height / 2, STAGE.depth / 2 + 0.005, 0.02, STAGE.height - 0.06, 0.02, col(WOOD_DARK))
    s2.box(0, STAGE.height + 0.01, 0, STAGE.length - 0.3, 0.02, STAGE.depth - 0.4, col('#9c2f2a'))
    // Abschlusskante knapp unter der Bühnenoberfläche – nicht in gleicher Höhe, sonst flimmert es von oben.
    s2.box(0, STAGE.height - 0.045, 0, STAGE.length + 0.08, 0.06, STAGE.depth + 0.08, col(WOOD_DARK))
    // Tannengirlande mit Lämpchen an der Bühnenkante
    const lights = BULB_COLORS.multi.map(col)
    for (let i = 0; i <= 28; i++) {
      const t = i / 28
      const x = -half + t * STAGE.length
      const y = STAGE.height - 0.1 - Math.sin(t * Math.PI * 6) ** 2 * 0.12
      s2.sphere(x, y, STAGE.depth / 2 + 0.06, 0.09, 0.08, 0.06, col(PINE[i % PINE.length]))
      if (i % 2 === 0) marketBulb(stage, x, y - 0.06, STAGE.depth / 2 + 0.12, lights[(i / 2) % lights.length], 0.05)
    }
    // Stufen in der Mitte
    s2.box(0, 0.12, STAGE.depth / 2 + 0.25, 1.1, 0.24, 0.5, col(WOOD_DARK))
    // Geschenke hinter dem Schlitten und an den Ecken
    for (let i = 0; i < 8; i++) {
      const size = r2.range(0.32, 0.6)
      addGift(stage, -2.2 + r2.range(-0.25, 0.3), STAGE.height, -0.5 + r2.range(-0.5, 0.6), size, size * 0.8, size)
    }
    addGift(stage, 2.35, STAGE.height, 0.75, 0.55, 0.45, 0.55)
    addGift(stage, 2.35, STAGE.height + 0.45, 0.75, 0.36, 0.3, 0.36)
    addGift(stage, -1.2, 0, STAGE.depth / 2 + 0.35, 0.5, 0.42, 0.5)
    // Lichterkette am Schlitten
    for (let i = 0; i <= 10; i++) marketBulb(stage, -1.5 + i * 0.16, STAGE.height + 0.88 + Math.sin(i * 0.8) * 0.03, 0.25, lights[i % lights.length], 0.045)
    stage.halo.quad(0, 0.05, 1.8, 7, 4.5, haloOf(col('#ffd27a'), 0.3), FLAT, INSIDE)
    stage.halo.billboard(-0.6, 1.6, 0.2, 5.5, 3.2, haloOf(col('#ffd27a'), 0.12), INSIDE)
    sleighSpot.add(meshOf(s2.batch.build('lit')), meshOf(stage.glow.batch.build('glow'), glowMaterial), meshOf(stage.halo.batch.build('glow'), haloMaterial))
  }
  const sleighHit = hitbox(STAGE.length, 2.4, STAGE.depth)
  sleighSpot.add(sleighHit)
  group.add(sleighSpot)

  // ------------------------------------------------------------ Wunschbrett neben der Bühne
  const wishSpot = spot(SPOTS.wishes.angle, SPOTS.wishes.radius, Math.PI)
  const wishHeight = WISH_BOARD.width / WISH_BOARD_ASPECT
  const wishTop = WISH_BOARD.bottom + wishHeight
  {
    const pinboard = createBuilders('wunschbrett')
    inside(pinboard, wishSpot, () => {
      const dark = col(WOOD_DARK)
      const half = WISH_BOARD.width / 2
      for (const side of [-1, 1]) {
        pinboard.solid.box(side * (half + 0.06), (wishTop + 0.3) / 2, -0.06, 0.12, wishTop + 0.3, 0.12, dark)
        pinboard.solid.sphere(side * (half + 0.06), 0.03, -0.06, 0.2, 0.07, 0.18, col(SNOW))
      }
      pinboard.solid.box(0, WISH_BOARD.bottom + wishHeight / 2, -0.04, WISH_BOARD.width + 0.04, wishHeight + 0.04, 0.06, dark)
      // Schneehaube und Tannengirlande obendrauf
      pinboard.solid.box(0, wishTop + 0.08, -0.04, WISH_BOARD.width + 0.36, 0.08, 0.3, col(WOOD))
      pinboard.solid.sphere(0, wishTop + 0.14, -0.04, half + 0.18, 0.06, 0.17, col(SNOW))
      const lights = BULB_COLORS.multi.map(col)
      for (let i = 0; i <= 12; i++) {
        const x = -half - 0.1 + (i / 12) * (WISH_BOARD.width + 0.2)
        const y = wishTop + 0.02 - Math.sin((i / 12) * Math.PI * 4) ** 2 * 0.06
        pinboard.solid.sphere(x, y, 0.06, 0.08, 0.07, 0.05, col(PINE[i % PINE.length]))
        if (i % 2 === 0) marketBulb(pinboard, x, y - 0.05, 0.1, lights[(i / 2) % lights.length], 0.04)
      }
      pinboard.halo.quad(0, 0.05, 0.9, 3.2, 2.2, haloOf(col('#ffd27a'), 0.22), FLAT, INSIDE)
    })
    group.add(...toMeshesOf(pinboard))
  }
  const wishBoard = createWishBoardTexture()
  textures.push(wishBoard.texture)
  const wishMaterial = new THREE.MeshBasicMaterial({ map: wishBoard.texture, color: '#efe6d8' })
  materials.push(wishMaterial)
  group.add(
    meshOf(
      quadSheet([{
        matrix: wishSpot.clone().multiply(new THREE.Matrix4().makeTranslation(0, WISH_BOARD.bottom + wishHeight / 2, 0.002)),
        width: WISH_BOARD.width,
        height: wishHeight,
        uv: [0, 0, 1, 1],
      }]),
      wishMaterial,
    ),
  )
  const wishHit = hitbox(WISH_BOARD.width + 0.4, wishTop + 0.4, 0.5)
  wishHit.applyMatrix4(wishSpot)
  group.add(wishHit)
  let wishTotal = 0

  const santa = new THREE.Group()
  const classicSanta = meshOf(buildStandingSanta())
  santa.add(classicSanta)
  /** Wo Santa auf der Bühne steht (er hüpft etwas darüber) – in den Koordinaten von `sleighSpot`. */
  const santaBase = new THREE.Vector3(1.05, STAGE.height + 0.86, 0.8)
  santa.position.copy(santaBase)
  santa.visible = false
  sleighSpot.add(santa)
  // Nach dem Barbershop (Haus 20): kahler Kopf mit der Frisur aus dem Spiel, die Mütze in der
  // linken Hand. Alles wird erst gebaut, wenn es eine Frisur gibt.
  let styledSanta: THREE.Mesh | null = null
  let santaHair: HairRig | null = null
  const santaHit = hitbox(0.9, 1.9, 0.8, 0)
  santaHit.position.set(0, 0.15, 0)
  santa.add(santaHit)
  let haircut: string | null = null
  let haircutInput: string | null | undefined
  /** Beim Heranholen dreht sich Santa einmal stolz um sich selbst (Startzeit, −1: gerade nicht). */
  let santaSpin = -1
  const SANTA_SPIN_SECONDS = 4

  let herd: MeadowHerd | null = null
  // Ein paar Rentiere grasen auf kleinen Lichtungen im Wald rund um den Markt.
  const forestDeer = FOREST_DEER.map(({ angle, radius, count }) => {
    const deer = createMeadowHerd(solidMaterial, time, { minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4 }, count, { rudolph: false })
    deer.group.position.copy(at(angle, radius))
    group.add(deer.group)
    return deer
  })

  // ------------------------------------------------------------ Wichtel: Verkäufer und Spaziergänger
  /** Alle Wichtel atmen, blinzeln und schauen sich um; die Verkäufer winken, wenn man vor ihrer Bude ankommt. */
  const elves: { rig: ElfRig; greets: boolean; since: number }[] = []
  /** Becher, rote Nasen und Lebkuchenherzen aller Wichtel – sichtbar nach dem Kauf. */
  const gear: ElfGear[] = []
  const steamMaterial = createSteamMaterial(time)
  materials.push(steamMaterial)
  const dress = (rig: ElfRig, extras?: ElfGearOptions) => {
    const wear = createElfGear(solidMaterial, steamMaterial, extras)
    rig.root.add(wear.body)
    rig.head.add(wear.head)
    gear.push(wear)
  }
  const elfOf = (look: number, greets = false, extras?: ElfGearOptions) => {
    const rig = createElf(look, solidMaterial, elves.length * 3 + look)
    dress(rig, extras)
    elves.push({ rig, greets, since: -1 })
    return rig.root
  }
  const elfWorld = new THREE.Vector3()

  const sellers: THREE.Object3D[] = []
  for (const [key, look] of [['lebkuchen', 1], ['stars', 2], ['oreMountains', 0]] as const) {
    const { angle, radius } = SPOTS[key]
    const seller = new THREE.Group()
    const elf = elfOf(look, true)
    elf.scale.setScalar(0.85)
    seller.add(elf)
    seller.position.set(key === 'stars' ? -0.55 : 0.55, 0.5, -0.25)
    const holder = place(new THREE.Group(), angle, radius, Math.PI)
    holder.add(seller)
    group.add(holder)
    sellers.push(seller)
  }
  // Ein Wichtel wärmt sich am Feuer die Hände.
  {
    const warmer = place(new THREE.Group(), fireSpots[0], 9.0)
    const facing = new THREE.Group()
    facing.position.set(0.75, 0, 0)
    facing.rotation.y = -Math.PI / 2
    const body = new THREE.Group()
    body.add(elfOf(3))
    facing.add(body)
    warmer.add(facing)
    group.add(warmer)
    sellers.push(body)
  }

  const mugGeometry = buildMug()
  geometries.push(mugGeometry)
  const props = createBuilders('mitbringsel')
  // Luftballon an langer Schnur, Papierlaterne am Stab
  props.solid.box(-0.28, 1.15, 0.12, 0.01, 1.2, 0.01, col('#f3ead9'))
  props.solid.sphere(-0.28, 1.95, 0.12, 0.2, 0.24, 0.2, col('#d33b33'))
  props.solid.sphere(-0.35, 2.03, 0.27, 0.04, 0.05, 0.03, col('#ffd0c8'))
  const balloonGeometry = props.solid.batch.build('lit')
  geometries.push(balloonGeometry)
  const lanternProps = createBuilders('laterne')
  lanternProps.solid.cylinder(0.3, 0.95, 0.3, 0.015, 0.015, 1.0, 6, col(WOOD_DARK), { x: 0.45 })
  const lanternLight = { phase: 3, twinkle: 0.2, interior: 1 }
  lanternProps.glow.sphere(0.3, 1.25, 0.58, 0.12, 0.14, 0.12, col('#ffb35a'))
  lanternProps.halo.billboard(0.3, 1.25, 0.58, 1.1, 1.1, haloOf(col('#ffb35a'), 0.55), lanternLight)
  const lanternMeshes = () => [
    meshOf(lanternProps.solid.batch.build('lit')),
    meshOf(lanternProps.glow.batch.build('glow'), glowMaterial),
    meshOf(lanternProps.halo.batch.build('glow'), haloMaterial),
  ]
  const giftProp = createBuilders('geschenk')
  addGift(giftProp, 0, 0.42, 0.24, 0.34, 0.28, 0.3)
  const giftGeometry = giftProp.solid.batch.build('lit')
  geometries.push(giftGeometry)

  const walkers: { look: number; direction: number; angle: number; speed: number; gear: ElfGearOptions; extra: () => THREE.Object3D[] }[] = [
    { look: 0, direction: 1, angle: 0.7, speed: 0.55, gear: { mug: null }, extra: () => [withMug()] },
    { look: 1, direction: -1, angle: 2.3, speed: 0.48, gear: { mug: [0.28, 0.47, 0.2] }, extra: () => [new THREE.Mesh(balloonGeometry, solidMaterial)] },
    { look: 2, direction: 1, angle: 3.9, speed: 0.5, gear: {}, extra: lanternMeshes },
    { look: 3, direction: -1, angle: 5.2, speed: 0.6, gear: { heart: [0, 0.57, 0.41] }, extra: () => [new THREE.Mesh(giftGeometry, solidMaterial)] },
  ]
  const strollers = walkers.map((walker) => {
    const root = new THREE.Group()
    const body = new THREE.Group()
    body.add(elfOf(walker.look, false, walker.gear), ...walker.extra())
    body.scale.setScalar(0.92)
    root.add(body)
    group.add(root)
    return { ...walker, root, body, stride: walker.angle * 7 }
  })
  // Ein Eichhörnchen mit Kakao (und Sahne!) hüpft am Innenrand des Rundwegs entlang.
  const cocoaGeometry = buildSquirrel('cocoa')
  geometries.push(cocoaGeometry)
  const cocoaSquirrel = { root: new THREE.Group(), body: new THREE.Mesh(cocoaGeometry, solidMaterial), angle: 1.2, hop: 0, pause: 0 }
  cocoaSquirrel.body.scale.setScalar(0.42)
  cocoaSquirrel.root.add(cocoaSquirrel.body)
  group.add(cocoaSquirrel.root)
  const updateCocoaSquirrel = (dt: number, t: number) => {
    const s = cocoaSquirrel
    // Hüpft ein Stück, bleibt stehen, nippt am Kakao, hüpft weiter.
    if (s.pause > 0) {
      s.pause -= dt
      s.hop = 0
      s.body.rotation.x = Math.max(0, Math.sin(t * 2.4)) ** 6 * -0.35
    } else {
      s.hop += dt * 2.6
      s.angle -= (dt * 0.55) / 10.6
      if (s.hop > 12 + Math.sin(t) * 4) {
        s.hop = 0
        s.pause = 2.5
      }
      s.body.rotation.x = 0
    }
    s.root.position.copy(at(s.angle, 10.6))
    s.root.position.y += walkHeight(s.angle)
    // Läuft in Laufrichtung des Rundgangs (zu kleiner werdenden Winkeln) – das Gesicht zeigt nach vorn.
    s.root.rotation.y = facingOutward(s.angle) - Math.PI / 2
    s.body.position.y = Math.abs(Math.sin(s.hop * Math.PI)) * 0.1
  }

  function withMug() {
    const mug = new THREE.Mesh(mugGeometry, solidMaterial)
    mug.scale.setScalar(1.4)
    mug.position.set(0.27, 0.45, 0.19)
    return mug
  }

  // ------------------------------------------------------------ Marktbewohner: Katzen und Eichhörnchen
  // Sie wohnen hier – anders als die Gäste aus den Häusern sind sie immer da, sobald der Markt offen ist.
  interface MarketCat {
    root: THREE.Group
    tail: THREE.Object3D
    phase: number
    /** Wird gerade betrachtet – dann wedelt der Schwanz aufgeregt. */
    excited: boolean
  }
  const marketCat = (coat: CatCoat, phase: number, scale: number, freePaw = false): MarketCat & { body: THREE.Group; paw: THREE.Group | null } => {
    const parts = buildBalconyCat(coat, { freePaw })
    geometries.push(parts.body, parts.tail)
    const tail = new THREE.Mesh(parts.tail, solidMaterial)
    tail.position.copy(parts.tailBase)
    const body = new THREE.Group()
    body.add(new THREE.Mesh(parts.body, solidMaterial), tail)
    let paw: THREE.Group | null = null
    if (parts.paw && parts.pawBase) {
      geometries.push(parts.paw)
      paw = new THREE.Group()
      paw.position.copy(parts.pawBase)
      paw.add(new THREE.Mesh(parts.paw, solidMaterial))
      body.add(paw)
    }
    body.scale.setScalar(scale)
    const root = new THREE.Group()
    root.add(body)
    return { root, tail, phase, excited: false, body, paw }
  }

  // Graue Katze auf ihrem Kissen auf der Theke der Erzgebirge-Bude
  const counterCat = marketCat(GREY_COAT, 0, 1.4)
  counterCat.root.position.set(COUNTER_CAT.x, COUNTER_CAT.y, COUNTER_CAT.z)
  counterCat.root.rotation.y = 0.3
  // Die Tippfläche reicht nach vorn über die der Bude hinaus.
  const counterCatHit = hitbox(0.8, 0.85, 1.4)
  counterCatHit.position.z = 0.45
  counterCat.root.add(counterCatHit)
  const counterCatHolder = place(new THREE.Group(), SPOTS.oreMountains.angle, SPOTS.oreMountains.radius, Math.PI)
  counterCatHolder.add(counterCat.root)
  group.add(counterCatHolder)

  // Schwarz-weiße Katze hat sich in die mittlere Kugelkiste der Sternenbude gesetzt – wie Katzen eben sind.
  const boxCat = marketCat(TUXEDO_COAT, 2.3, 1.35, true)
  boxCat.root.position.set(0.05, STALL.counter + 0.13, STALL.depth / 2 + 0.11)
  // Seitlich zum Betrachter (etwas zu uns gedreht): Man sieht sie im Profil nach der Kugel angeln –
  // mit der freien Pfote auf unserer Seite.
  boxCat.root.rotation.y = -1.2
  const boxCatHit = hitbox(0.8, 0.85, 1.4)
  boxCatHit.position.z = 0.45
  boxCat.root.add(boxCatHit)
  const boxCatHolder = place(new THREE.Group(), SPOTS.stars.angle, SPOTS.stars.radius, Math.PI)
  boxCatHolder.add(boxCat.root)
  group.add(boxCatHolder)
  const cats = [counterCat, boxCat]

  // Vor ihr baumelt eine Kugel an einem langen Faden vom Vordach – und sie kann nicht widerstehen.
  // Die Kugel ist ein Pendel (Winkel um x und z), die Katze haut ab und zu mit der Pfote danach.
  // (In ihrer Lage: Sie schaut nach +z, die Kugel hängt vor ihr ein Stück über Kopfhöhe der Pfote.)
  const toy = { pivot: new THREE.Group(), swingX: 0, swingZ: 0, speedX: 0, speedZ: 0, length: 0.8, next: 1.5, swat: -1, gaze: 0 }
  {
    toy.pivot.position.set(0.06, 0.55 + toy.length, 0.24)
    const ball = createBuilders('katzenkugel')
    ball.solid.box(0, -toy.length / 2, 0, 0.008, toy.length, 0.008, col('#d8c8a0'))
    ball.solid.cylinder(0, -toy.length + 0.075, 0, 0.02, 0.02, 0.03, 6, col(GOLD))
    ball.solid.sphere(0, -toy.length, 0, 0.068, 0.068, 0.068, col('#c4463c'))
    ball.solid.sphere(-0.024, -toy.length + 0.024, 0.05, 0.012, 0.012, 0.007, col('#ffffff'))
    toy.pivot.add(...toMeshesOf(ball))
    boxCat.root.add(toy.pivot)
  }
  /**
   * Die Katze spielt: Sie richtet sich auf, streckt eine Pfote nach oben zur Kugel und tapst
   * zwei, drei Mal dagegen – die Kugel schwingt weg und zurück, der Blick folgt ihr.
   */
  const updateCatToy = (dt: number) => {
    // Pendel mit etwas Dämpfung
    const stiffness = 9.8 / toy.length
    for (const axis of ['X', 'Z'] as const) {
      const angle = `swing${axis}` as const
      const speed = `speed${axis}` as const
      toy[speed] += (-stiffness * toy[angle] - 0.9 * toy[speed]) * dt
      toy[angle] += toy[speed] * dt
    }
    toy.pivot.rotation.set(toy.swingX, 0, toy.swingZ)

    // Wann gehauen wird: öfter, wenn man sie gerade betrachtet
    toy.next -= dt
    if (toy.next <= 0 && toy.swat < 0) {
      toy.swat = 0
      toy.next = boxCat.excited ? 1.4 + Math.random() * 1.2 : 2.6 + Math.random() * 3
    }
    let raise = 0
    let swipe = 0
    if (toy.swat >= 0) {
      toy.swat += dt
      const s = toy.swat
      // 0 … 0,3 s: Pfote hoch, dann bis 1,2 s ein paar Hiebe, danach wieder runter
      raise = s < 0.3 ? s / 0.3 : s < 1.2 ? 1 : Math.max(0, 1 - (s - 1.2) / 0.35)
      if (s > 0.3 && s < 1.2) {
        const phase = (s - 0.3) * 9
        swipe = Math.sin(phase)
        // Ganz oben trifft die Pfote die Kugel und stupst sie von sich weg.
        const before = Math.sin(phase - dt * 9)
        if (before < 0.95 && swipe >= 0.95) {
          toy.speedX -= 1.3 + Math.random() * 0.7
          toy.speedZ += (Math.random() - 0.5) * 0.8
        }
      }
      if (s > 1.6) toy.swat = -1
    }
    const paw = boxCat.paw
    if (paw) {
      // Hoch und nach vorn gestreckt, beim Tapsen ein Stück auf und ab
      paw.rotation.x = -(2.45 + swipe * 0.25) * raise
      paw.rotation.z = 0
      // Katzen machen sich lang: Das Bein streckt sich, wenn sie nach oben angeln.
      paw.scale.y = 1 + 0.55 * raise
    }
    // Sie richtet sich auf und lehnt sich etwas zurück; der Blick folgt der schwingenden Kugel.
    toy.gaze += (-toy.swingX * 0.6 - toy.gaze) * (1 - Math.exp(-dt * 6))
    boxCat.body.rotation.x = -0.18 * raise + toy.gaze * 0.3
    boxCat.body.rotation.y = toy.swingZ * 0.4
    boxCat.body.position.y = 0.04 * raise
  }

  const squirrelGeometry = buildSquirrel()
  geometries.push(squirrelGeometry)

  // Am Glühweinstand wartet ein Eichhörnchen auf der Theke auf seinen Kakao – wie im Spiel aus Haus 13.
  const counterSquirrel = new THREE.Group()
  const counterBody = new THREE.Mesh(squirrelGeometry, solidMaterial)
  counterBody.scale.setScalar(0.42)
  counterSquirrel.add(counterBody)
  const counterMug = new THREE.Mesh(mugGeometry, solidMaterial)
  counterMug.scale.setScalar(1.25)
  counterMug.position.set(0.24, 0, 0.12)
  counterMug.rotation.y = -0.6
  counterSquirrel.add(counterMug)
  const counterHit = hitbox(0.6, 0.65, 1.3)
  counterHit.position.z = 0.45
  counterSquirrel.add(counterHit)
  counterSquirrel.position.set(-0.58, 0.99, -0.1)
  counterSquirrel.rotation.y = -0.2
  stand.group.add(counterSquirrel)

  // Im Baum turnt ein Eichhörnchen von Zweig zu Zweig und schaut sich zwischendurch um.
  const hopRnd = createRandom(hashSeed('weihnachtsmarkt', 'hopser'))
  const hopperBody = new THREE.Group()
  const hopperMesh = new THREE.Mesh(squirrelGeometry, solidMaterial)
  hopperMesh.scale.setScalar(0.55)
  hopperBody.add(hopperMesh)
  const hopperRoot = new THREE.Group()
  hopperRoot.add(hopperBody, hitbox(0.95, 0.85, 0.95))
  group.add(hopperRoot)
  const hopper = {
    angle: 0,
    direction: 1 as 1 | -1,
    hopping: false,
    timer: 2.5,
    hopsLeft: 0,
    hop: 0,
    yaw: facingOutward(0),
    held: false,
  }

  // Noch drei Eichhörnchen: eins fährt Riesenrad, eins sitzt oben auf der Lebkuchenbude,
  // eins reist auf den Geschenken im Anhänger der Eisenbahn mit.
  const squirrelOf = (scale: number) => {
    const root = new THREE.Group()
    const body = new THREE.Group()
    body.add(new THREE.Mesh(squirrelGeometry, solidMaterial))
    body.scale.setScalar(scale)
    root.add(body)
    return { root, body }
  }
  // Ein Pärchen in der Gondel gegenüber der des Mondstaub-Manns: nebeneinander auf der Bank,
  // ein wenig einander zugewandt.
  const wheelCouple = [-1, 1].map((side) => {
    const squirrel = squirrelOf(0.25)
    squirrel.root.position.set(side * 0.17, -0.87, -0.02)
    squirrel.root.rotation.y = -side * 0.45
    wheel.passengers[6].add(squirrel.root)
    return squirrel
  })
  const roofSquirrel = squirrelOf(0.36)
  // Oben auf dem First der Lebkuchenbude, ein Stück hinter der Giebelzier
  roofSquirrel.root.position.set(0.15, STALL.ridge + 0.13, -0.25)
  const roofHolder = place(new THREE.Group(), SPOTS.lebkuchen.angle, SPOTS.lebkuchen.radius, Math.PI)
  roofHolder.add(roofSquirrel.root)
  group.add(roofHolder)
  const trainSquirrel = squirrelOf(0.22)
  // Ganz hinten im letzten Wagen, hinter dem Schneemann auf dem Schnee – mit Blick in Fahrtrichtung
  trainSquirrel.root.position.set(-0.24, 0.42, 0)
  trainSquirrel.root.rotation.y = Math.PI / 2
  train.passenger.add(trainSquirrel.root)
  const driverSquirrel = squirrelOf(0.2)
  // Lokführer: steht im Führerstand auf einer Kiste und schaut vorn aus dem Fenster
  driverSquirrel.root.position.set(-0.25, 0.42, 0.1)
  driverSquirrel.root.rotation.y = Math.PI / 2
  const crateGeometry = new THREE.BoxGeometry(0.14, 0.12, 0.14)
  const crateColor = new THREE.Color('#8a5a3b')
  crateGeometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: crateGeometry.attributes.position.count }, () => [crateColor.r, crateColor.g, crateColor.b]).flat(), 3))
  geometries.push(crateGeometry)
  const driverCrate = new THREE.Mesh(crateGeometry, solidMaterial)
  driverCrate.position.set(-0.25, 0.36, 0.1)
  train.cab.add(driverCrate, driverSquirrel.root)
  const travellers = [...wheelCouple, roofSquirrel, trainSquirrel, driverSquirrel]

  const residents = [counterCat.root, boxCat.root, counterSquirrel, hopperRoot, ...travellers.map((s) => s.root)]

  const updateResidents = (dt: number, t: number) => {
    // Die drei Ausflügler: knabbern, schauen sich um, hüpfen ab und zu auf der Stelle.
    travellers.forEach(({ body }, index) => {
      const phase = t + index * 2.3
      // Das Pärchen schaut gemeinsam in die Ferne und lehnt sich ab und zu aneinander.
      if (index < 2) {
        const side = index === 0 ? -1 : 1
        const snuggle = Math.max(0, Math.sin(t * 0.5)) ** 4
        body.rotation.y = Math.sin(t * 0.35) * 0.25
        body.rotation.z = -side * 0.18 * snuggle
        body.position.y = 0
        return
      }
      body.rotation.y = Math.sin(phase * 0.6) * 0.5
      body.rotation.x = Math.max(0, Math.sin(phase * 2.1)) ** 6 * -0.18
      body.position.y = Math.max(0, Math.sin(phase * 0.9)) ** 14 * 0.06
    })
    for (const cat of cats) {
      const speed = cat.excited ? 3.2 : 1.3
      cat.tail.rotation.y = Math.sin(t * speed + cat.phase) * (cat.excited ? 0.6 : 0.45) + Math.max(0, Math.sin(t * 0.37 + cat.phase)) ** 8 * Math.sin(t * 14) * 0.25
      cat.tail.rotation.z = Math.sin(t * 0.9 + cat.phase) * 0.12
    }
    // Das Thekenhörnchen trippelt und hüpft ab und zu ungeduldig.
    const fidget = Math.max(0, Math.sin(t * 0.9)) ** 12
    counterBody.position.y = Math.abs(Math.sin(t * 9)) * fidget * 0.08
    counterBody.rotation.z = Math.sin(t * 1.7) * 0.07
    counterBody.rotation.y = Math.sin(t * 0.5) * 0.35

    // Das Baumhörnchen
    const h = hopper
    if (h.hopping && !h.held) {
      h.hop += dt / HOPPER.time
      h.angle = (h.angle + (h.direction * HOPPER.length * dt) / (HOPPER.time * HOPPER.radius)) % TAU
      if (h.hop >= 1) {
        h.hop = 0
        h.hopsLeft -= 1
        if (h.hopsLeft <= 0) {
          h.hopping = false
          h.timer = hopRnd.range(1.4, 3.6)
        }
      }
    } else if (!h.held) {
      h.hop = 0
      h.timer -= dt
      if (h.timer <= 0) {
        h.hopping = true
        h.hopsLeft = hopRnd.int(3, 8)
        if (hopRnd.chance(0.4)) h.direction = h.direction > 0 ? -1 : 1
      }
    }
    const k = h.hopping && !h.held ? h.hop : 0
    hopperBody.position.y = Math.sin(k * Math.PI) * HOPPER.height
    hopperBody.rotation.x = h.hopping && !h.held ? -Math.cos(k * Math.PI) * 0.3 : 0
    // Beim Hüpfen schaut es in Laufrichtung, im Sitzen zu dir und ein wenig umher.
    const target = h.hopping && !h.held
      ? Math.atan2(h.direction * Math.sin(h.angle), h.direction * Math.cos(h.angle))
      : facingOutward(h.angle) + (h.held ? 0 : Math.sin(t * 0.8) * 0.55)
    let turn = (target - h.yaw) % TAU
    if (turn > Math.PI) turn -= TAU
    if (turn < -Math.PI) turn += TAU
    h.yaw += turn * Math.min(1, dt * 9)
    hopperRoot.position.copy(at(h.angle, HOPPER.radius, HOPPER.y))
    hopperRoot.rotation.y = h.yaw
  }

  // ------------------------------------------------------------ Gäste aus den Häusern
  const catParts = buildBalconyCat()
  geometries.push(catParts.body, catParts.tail)
  const cat = new THREE.Group()
  const catTail = new THREE.Mesh(catParts.tail, solidMaterial)
  catTail.position.copy(catParts.tailBase)
  cat.add(new THREE.Mesh(catParts.body, solidMaterial), catTail)
  cat.scale.setScalar(1.6)
  const catRoot = place(new THREE.Group(), deg(349), CAT_GIFT_RADIUS)
  catRoot.position.y = 0.43
  catRoot.add(cat, hitbox(0.8, 0.9, 0.7))
  catRoot.visible = false
  group.add(catRoot)

  const snowmanBuilder = createBuilders('mondstaub')
  addSnowman(snowmanBuilder, 0, 0, col('#6aa8e0'), 0.3)
  const moonDust = { phase: 1, twinkle: 0.8, interior: 0 }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    snowmanBuilder.halo.billboard(Math.cos(a) * 0.3, 0.3 + (i % 3) * 0.12, Math.sin(a) * 0.3, 0.22, 0.22, haloOf(col('#fff1b0'), 0.7), { ...moonDust, phase: i * 7 })
  }
  const moonman = new THREE.Group()
  moonman.add(meshOf(snowmanBuilder.solid.batch.build('lit')), meshOf(snowmanBuilder.halo.batch.build('glow'), haloMaterial))
  moonman.position.set(0, -1.01, 0)
  moonman.visible = false
  wheel.passenger.add(moonman)

  const peekingElf = meshOf(buildPeekingElf())
  const peekHolder = place(new THREE.Group(), wall.angle, wall.radius, Math.PI)
  peekingElf.scale.setScalar(1.05)
  peekingElf.position.set(1.83, 0, -0.55)
  peekingElf.visible = false
  peekHolder.add(peekingElf)
  group.add(peekHolder)

  // Unsichtbare Tippflächen für die Buden, die Wand und den Baum
  const stallHits = (['lebkuchen', 'stars', 'oreMountains'] as const).map((key) => {
    const { angle, radius } = SPOTS[key]
    const mesh = hitbox(STALL.width + 0.4, STALL.ridge + 1.5, STALL.depth + 0.8)
    place(mesh, angle, radius, Math.PI)
    group.add(mesh)
    return mesh
  })
  const wallHit = hitbox(3.6, 5.6, 0.6)
  place(wallHit, wall.angle, wall.radius, Math.PI)
  group.add(wallHit)
  const treeHitGeometry = new THREE.CylinderGeometry(1.2, 3.4, TREE_HEIGHT + 0.6, 12)
  treeHitGeometry.translate(0, (TREE_HEIGHT + 0.6) / 2, 0)
  const treeHit = meshOf(treeHitGeometry, hitMaterial)
  treeHit.position.copy(center)
  group.add(treeHit)

  // ------------------------------------------------------------ Zustand
  let power = 0
  let targetPower = 0
  let guests = new Set<number>()
  /** Santa ist da, wenn er nach Haus 11 zu Besuch kommt – oder seine neue Frisur zeigen will. */
  const updateSantaVisible = () => {
    santa.visible = guests.has(GUEST_DAYS.santa) || haircut !== null
  }
  const applyPower = () => {
    for (const material of [glowMaterial, haloMaterial]) material.uniforms.uPower.value = power
    const open = power > 0.4
    for (const walker of strollers) walker.root.visible = open
    cocoaSquirrel.root.visible = open
    for (const resident of residents) resident.visible = open
  }
  applyPower()

  const updateStrollers = (dt: number, t: number, viewer?: THREE.Vector3) => {
    for (const walker of strollers) {
      walker.angle += (walker.direction * walker.speed * dt) / STROLL_RADIUS
      walker.stride += walker.speed * dt * 6.5
      const radius = STROLL_RADIUS + Math.sin(walker.angle * 3 + walker.look) * 0.25
      const position = at(walker.angle, radius)
      walker.root.position.copy(position)
      walker.root.position.y += walkHeight(walker.angle)
      // Bei einer Kamerafahrt läuft niemand direkt durchs Bild.
      walker.root.visible = !(shot && viewer && walker.root.position.distanceTo(viewer) < 2.3)
      const heading = { x: Math.sin(walker.angle) * walker.direction, z: Math.cos(walker.angle) * walker.direction }
      walker.root.rotation.y = Math.atan2(heading.x, heading.z)
      walker.body.position.y = Math.abs(Math.sin(walker.stride)) * 0.06
      walker.body.rotation.z = Math.sin(walker.stride) * 0.05
      walker.body.rotation.y = Math.sin(t * 0.4 + walker.look) * 0.15
    }
  }

  /** Blick auf etwas – von innen (`side` = −1, vom Rundweg aus auf eine Bude) oder von außen (1). */
  const inspectView = (target: THREE.Vector3, angle: number, distance: number, lift: number, fov = 40, side = -1) => (out: MarketView) => {
    const { x, z } = outward(angle)
    out.target.copy(target)
    out.position.set(target.x + side * x * distance, target.y + lift, target.z + side * z * distance)
    out.fov = fov
  }

  // ------------------------------------------------------------ Einkaufen: Trophäen, Pyramide, Feuerwerk
  const gold = createGoldMaterial()
  materials.push(gold)
  const boothMatrix = spot(SPOTS.exchange.angle, SPOTS.exchange.radius, Math.PI)
  const banker = createBanker(solidMaterial, gold)
  banker.group.applyMatrix4(boothMatrix)
  group.add(banker.group)
  const boothHit = hitbox(BOOTH.width + 0.5, 4, BOOTH.depth + 0.7)
  const crateHit = hitbox(0.8, 1.1, 0.7)
  crateHit.position.set(ROCKET_CRATE.x, 0, ROCKET_CRATE.z)
  boothHit.add(crateHit)
  boothHit.applyMatrix4(boothMatrix)
  group.add(boothHit)

  // Wichtel ohne eigene Gelenke: im Karussell, auf der Lok, hinter dem Stand
  for (const rider of [carousel.rider, train.driver]) gear.push(dressStandingElf(rider, solidMaterial, steamMaterial))
  if (stand.bartender) dress(stand.bartender, { heart: [0, 0.66, 0.285] })
  {
    const wear = createElfGear(solidMaterial, null, PEEKING_ELF_GEAR)
    peekingElf.add(wear.body, wear.head)
    gear.push(wear)
  }

  const STALL_ANGLE = SPOTS.stars.angle
  const baubles = createTreeBaubles((index) => {
    const { angle, radius, y } = baubleSpot(index, STALL_ANGLE)
    return at(angle, radius, y)
  }, solidMaterial, haloMaterial)
  const guards = createGateGuards(options.gateX, solidMaterial)
  // Vor dem Tor leuchtet es unabhängig davon, ob der Markt schon wach ist.
  const goldenHalo = createGlowMaterial(time, { halo: true, fogAmount: 0.6 })
  materials.push(goldenHalo)
  const golden = createGoldenSquirrel(solidMaterial, gold, goldenHalo)
  golden.group.position.set(options.gateX - 1.5, 0, TREE_Z + 5.7)
  golden.group.rotation.y = -Math.PI / 2
  const goldenHit = hitbox(1.4, 2.6, 1.4)
  golden.group.add(goldenHit)
  const pyramid = createSquirrelPyramid(solidMaterial)
  place(pyramid.group, SPOTS.pyramid.angle, SPOTS.pyramid.radius)
  const fireworks = createFireworks()
  group.add(baubles.group, guards.group, golden.group, pyramid.group, fireworks.points)
  const holder = (key: 'gluehwein' | 'lebkuchen' | 'stars' | 'oreMountains' | 'exchange') => {
    const spotGroup = place(new THREE.Group(), SPOTS[key].angle, SPOTS[key].radius, Math.PI)
    group.add(spotGroup)
    return spotGroup
  }
  const markers = createShopMarkers({
    gluehwein: holder('gluehwein'),
    lebkuchen: holder('lebkuchen'),
    stars: holder('stars'),
    oreMountains: holder('oreMountains'),
    exchange: holder('exchange'),
  }, gold, haloMaterial)
  markers.set(emptyShop())
  const enlightenment = createEnlightenment()
  /** Wie oft nach dem Geschenk gefragt wurde – und welche Antwort gerade im Raum steht. */
  let giftQuestions = 0
  let wisdom: string | null = null
  const askForGift = () => {
    wisdom = SANTA_WISDOM[giftQuestions % SANTA_WISDOM.length]
    giftQuestions++
    enlightenment.begin()
  }
  const hush = () => {
    wisdom = null
    enlightenment.end()
  }
  const santaActions = (): InspectAction[] =>
    santa.visible ? [{ id: 'gift', label: 'Und … mein Geschenk?', run: askForGift }] : []
  /** Die Sterne hängen entlang der ganzen Straße – sie werden erst gebaut, wenn sie jemand kauft. */
  let doorStars: DoorStars | null = null

  let shop = emptyShop()
  let squirrelsHit = 0
  /** Wird gerade gekauft: Diese Trophäe erscheint mit Auftritt statt einfach dazustehen. */
  let buying: ShopItem | null = null
  /** Das goldene Eichhörnchen ist verdient, sein Auftritt kommt nach der laufenden Kamerafahrt. */
  let goldenWaiting = false

  /** Eine Kamerafahrt: `keys` liegen zwischen dem Blick auf die Bude am Anfang und am Ende. */
  interface Shot {
    label: string
    end: number
    t: number
    keys(base: CameraKey): CameraKey[]
  }
  let shot: Shot | null = null
  const film = (label: string, end: number, keys: Shot['keys']) => {
    shot = { label, end, t: 0, keys }
  }
  /** 0 im Querformat, 1 auf einem hochkant gehaltenen Telefon. */
  const portrait = () => THREE.MathUtils.clamp((1.1 - (options.aspect?.() ?? 1.6)) / 0.6, 0, 1)
  /** So weit vor dem Tor muss die Kamera stehen, damit beide Nussknacker ganz im Bild sind. */
  const guardsDistance = (fov: number) =>
    Math.max(7.2, 2.9 / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (options.aspect?.() ?? 1.6)))
  const shotKeys = (running: Shot, view: MarketView): CameraKey[] => {
    const base: CameraKey = { t: 0, position: view.position.clone(), target: view.target.clone(), fov: view.fov }
    // Im Hochformat weitet sich der Blick, damit links und rechts nichts abgeschnitten wird.
    const wider = 13 * portrait()
    const keys = running.keys(base).map((k) => (k.fov === base.fov ? k : { ...k, fov: Math.min(80, k.fov + wider) }))
    return [base, ...keys, { ...base, t: running.end }]
  }
  const filmed = (view: (out: MarketView) => void) => (out: MarketView) => {
    view(out)
    if (shot) sampleCameraPath(shotKeys(shot, out), shot.t, out)
  }
  const key = (t: number, position: THREE.Vector3, target: THREE.Vector3, fov = 46): CameraKey => ({ t, position, target, fov })
  const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

  /** Das goldene Eichhörnchen erscheint – mit eigener Kamerafahrt vor das Tor. */
  const revealGolden = () => {
    goldenWaiting = false
    golden.show(3.9)
    const { x, z } = golden.group.position
    const statue = point(x, 1.55, z)
    film('Das goldene Eichhörnchen – du hast alles!', 12, () => [
      key(1.9, point(options.gateX + 3, 8, 7), point(options.gateX - 9, 2, 8.5), 52),
      // Von der Wiese aus – auf der Straßenseite stünde eine Tanne im Bild.
      key(4, point(x - 4.6, 2.6, z + 3.6), statue),
      key(8.2, point(x - 4.1, 1.9, z + 1.7), statue, 42),
      key(10.1, point(options.gateX + 2.5, 7, 6), point(options.gateX + 10, 2, 5), 52),
    ])
  }
  const cut = () => {
    if (!shot) return
    shot = null
    if (goldenWaiting) {
      goldenWaiting = false
      golden.show(null)
    }
  }

  /** Die Kamera läuft vor dem nächsten spazierenden Wichtel her und zeigt, was er Neues trägt. */
  const filmStroller = (label: string, from: number) => {
    const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
    // Am Tor (Winkel 0) stünden die offenen Torflügel im Bild – dort lieber ein anderer Wichtel.
    const detour = (walker: (typeof strollers)[number]) =>
      apart(walker.angle, from) + (apart(walker.angle + walker.direction * 0.4, 0) < 0.65 ? 10 : 0)
    const walker = strollers.reduce((best, next) => (detour(next) < detour(best) ? next : best))
    film(label, 8.2, (base) => {
      const ahead = at(walker.angle + walker.direction * (0.25 + 0.05 * portrait()), STROLL_RADIUS - 0.35, 1.35 + walkHeight(walker.angle))
      const face = at(walker.angle, STROLL_RADIUS, 0.95 + walkHeight(walker.angle))
      return [{ ...base, t: 1.4 }, key(3.2, ahead, face, 38), key(6.4, ahead, face, 38)]
    })
  }

  const filmFireworks = () => {
    const { ignite, finale, end } = FIREWORKS
    const pad = point(ROCKET_CRATE.x, ROCKET_CRATE.y + 0.25, ROCKET_CRATE.z).applyMatrix4(boothMatrix)
    const front = (x: number, y: number, z: number) => point(x, y, z).applyMatrix4(boothMatrix)
    const sky = (y: number) => point(center.x, y, center.z)
    const turn = (degrees: number, radius: number, y: number) => at(deg(degrees), radius, y)
    const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const path: Shot['keys'] = calm
      ? () => [key(2.4, turn(336, 26, 9), sky(16), 66), key(end - 2, turn(336, 26, 9), sky(16), 66)]
      : () => [
          // An der Kiste: Die Zündschnur zischt …
          key(1.3, front(ROCKET_CRATE.x + 0.5, 1.15, 2.3), pad, 40),
          key(ignite - 0.1, front(ROCKET_CRATE.x + 0.35, 1.0, 2.0), pad, 38),
          // … der ersten Rakete nach in den Himmel …
          key(ignite + 1.5, turn(331, 13.6, 3.2), sky(19), 62),
          key(ignite + 3.2, turn(329, 19, 8), sky(18), 64),
          // … im weiten Bogen hoch über dem Markt …
          key(9.5, turn(318, 29, 15), sky(16.5), 62),
          key(14.5, turn(278, 31, 18), sky(17), 60),
          key(18.6, turn(243, 31, 19.5), sky(17), 60),
          // … und hinunter neben den Baum: Das Finale explodiert genau über einem.
          key(finale - 0.6, turn(268, 13.5, 2.4), sky(16.5), 72),
          key(finale + 2.6, turn(282, 12.6, 1.6), sky(16.5), 74),
          key(end - 2.4, turn(300, 13, 1.8), sky(15.5), 72),
        ]
    film('Feuerwerk über dem Weihnachtsmarkt', end, path)
    // Herz, Stern und Tannenbaum sollen zur Kamera zeigen, wo sie dann gerade ist.
    const start: MarketView = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 42 }
    boothView(start)
    const keys = shotKeys(shot!, start)
    const eye: MarketView = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 42 }
    fireworks.start(
      {
        center,
        pad,
        facing: (t) => {
          sampleCameraPath(keys, t + 0.6, eye)
          return Math.atan2(eye.position.x - center.x, eye.position.z - center.z)
        },
      },
      hashSeed('feuerwerk', Math.floor(time.value * 1000)),
    )
  }

  /** Kauft etwas und setzt es in Szene. Liefert, ob die Münzen gereicht haben. */
  const buy = (item: ShopItem, color = 0): boolean => {
    buying = item
    const paid = options.onBuy?.(item, color) ?? false
    buying = null
    if (!paid) return false
    const { gateX } = options
    switch (item) {
      case 'round':
        filmStroller('Lokalrunde – prost!', SPOTS.gluehwein.angle)
        break
      case 'heart':
        filmStroller('Ein Herz für alle Wichtel', SPOTS.lebkuchen.angle)
        break
      case 'bauble': {
        const { angle, radius, y } = baubleSpot(shop.baubles.length - 1, STALL_ANGLE)
        const hang = at(angle, radius, y - 0.4)
        const { delay, duration } = BAUBLE_FLIGHT
        // Um den Baum herum statt mittendurch
        const turn = Math.atan2(Math.sin(angle - STALL_ANGLE), Math.cos(angle - STALL_ANGLE))
        film('Deine Kugel hängt am großen Baum', delay + duration + 4.6, () => [
          key(delay + duration * 0.55, at(STALL_ANGLE + turn * 0.55, 10.4, 3.2), at(STALL_ANGLE + turn * 0.8, radius, y + 0.8), 48),
          key(delay + duration + 0.3, at(STALL_ANGLE + turn + 0.12, radius + 4.4, y + 0.5), hang, 42),
          key(delay + duration + 2.6, at(STALL_ANGLE + turn - 0.06, radius + 3.9, y + 0.3), hang, 40),
        ])
        break
      }
      case 'nutcrackers': {
        // Übers Tor hinweg nach draußen – von dort sieht man sie im Gleichschritt herausmarschieren.
        const away = guardsDistance(46 + 13 * portrait())
        const post = point(gateX - BEFORE_GATE, 1.45, TREE_Z)
        film('Zwei Nussknacker bewachen jetzt das Tor', 12.4, () => [
          key(1.7, point(gateX + 3.4, 8, 3.2), point(gateX - 10, 2, 4.6), 52),
          key(3.7, point(gateX - away - 2.4, 2.8, 5.6), post, 48),
          key(6.4, point(gateX - away, 1.9, 5.5), post, 46),
          key(9.4, point(gateX - away + 0.7, 1.7, 5.5), post, 46),
          key(10.9, point(gateX + 2.2, 2.6, 5.5), point(gateX + 9, 2, 3), 50),
        ])
        break
      }
      case 'stars': {
        const spots = options.doorStarSpots?.() ?? []
        const last = Math.max(...spots.map(({ x }) => x))
        const first = last - 66
        film('Über jeder Haustür leuchtet jetzt ein Stern', 18.4, () => [
          key(1.9, point(gateX + 6, 12, 4), point(gateX - 22, 3, 3), 52),
          key(5.2, point(first - 5, 5, 9), point(first + 5, 3.1, 0.5), 50),
          key(6.4, point(first - 2, 3.3, 8.4), point(first + 5.5, 3, 0.4), 50),
          key(14, point(last - 3, 3.3, 8.4), point(last + 4.5, 3, 0.4), 50),
          key(16, point(gateX - 5, 9, 6), point(gateX + 8, 4, 4.5), 52),
        ])
        break
      }
      case 'nuts': {
        pyramid.start(hashSeed('nuesse', Math.floor(time.value * 1000)))
        const { angle, radius } = SPOTS.pyramid
        const eye = (distance: number, y: number, side = 0) => at(angle + side, radius + distance, y)
        film('Eine Tüte Nüsse für alle!', PYRAMID.end, () => [
          key(1.5, eye(5.7, 2.6, 0.06), at(angle, radius, 0.7), 50),
          key(PYRAMID.ready, eye(5.2, 2.3, -0.02), at(angle, radius, 1.05), 48),
          key(PYRAMID.tumble + 0.6, eye(4.9, 2.1, -0.08), at(angle, radius, 1.05), 48),
          key(PYRAMID.end - 1.6, eye(5.6, 2.4, -0.04), at(angle, radius, 0.8), 50),
        ])
        break
      }
      case 'fireworks':
        filmFireworks()
        break
      case 'ride':
        break
    }
    return true
  }

  const boothView = inspectView(at(SPOTS.exchange.angle, SPOTS.exchange.radius - 0.2, 1.62), SPOTS.exchange.angle, 4.1, 0.12, 44)

  const applyShop = (next: Shop) => {
    const first = shop.baubles.length === 0 && next.baubles.length > 1
    shop = next
    markers.set(next)
    const has = (trophy: Trophy) => next.owned.includes(trophy)
    for (const wear of gear) wear.set(has('round'), has('heart'))
    const stall = at(SPOTS.stars.angle, SPOTS.stars.radius - 1.1, 1.5)
    baubles.set(next.baubles, buying === 'bauble' && !first ? stall : null)

    if (!has('nutcrackers')) guards.group.visible = false
    else if (!guards.group.visible) guards.show(buying === 'nutcrackers' ? 6.4 : null)

    if (has('stars') && !doorStars) {
      const spots = options.doorStarSpots?.() ?? []
      if (spots.length > 0) {
        doorStars = createDoorStars(spots, time, solidMaterial)
        group.add(doorStars.group)
        const last = Math.max(...spots.map(({ x }) => x))
        doorStars.show(buying === 'stars' ? { from: last - 64, to: last + 8, delay: 5.6, seconds: 7.6 } : null)
      }
    }
    if (doorStars) doorStars.group.visible = has('stars')

    if (!hasGoldenSquirrel(next)) {
      golden.group.visible = false
      goldenWaiting = false
    } else if (!golden.group.visible && !goldenWaiting) {
      if (buying) goldenWaiting = true
      else golden.show(null)
    }
  }

  const updateShop = (dt: number, t: number) => {
    banker.update(dt, t)
    markers.update(dt, t)
    baubles.update(dt, t)
    guards.update(dt)
    golden.update(dt, t)
    pyramid.update(dt)
    fireworks.update(dt)
    doorStars?.update(dt)
    if (!shot) return
    shot.t += dt
    if (shot.t < shot.end) return
    shot = null
    if (goldenWaiting) revealGolden()
    options.onInspectChange?.()
  }

  return {
    group,
    get filming() {
      return shot !== null
    },
    get flash() {
      return { strength: fireworks.flash, color: fireworks.flashColor }
    },
    setShop(next, squirrels) {
      squirrelsHit = squirrels
      applyShop(next)
    },
    update(dt, viewer) {
      const t = time.value
      updateShop(dt, t)
      if (power !== targetPower) {
        power = targetPower > power ? Math.min(targetPower, power + dt * 0.45) : Math.max(targetPower, power - dt * 0.8)
        applyPower()
      }
      carousel.update(dt, t, power)
      wheel.update(dt, t, power)
      // Ein- und Aussteigen: die Kamera gleitet in die Gondel bzw. wieder hinaus.
      for (const state of [ride, trainRide, carouselRide]) {
        state.blend = THREE.MathUtils.clamp(state.blend + (state.on ? dt : -dt) / 1.6, 0, 1)
      }
      train.update(dt, t, power)
      stand.update(t)
      if (power > 0.4) {
        updateStrollers(dt, t, viewer)
        updateResidents(dt, t)
        updateCocoaSquirrel(dt, t)
        updateCatToy(dt)
      }
      for (const elf of elves) {
        if (elf.greets && viewer) {
          elf.rig.root.getWorldPosition(elfWorld)
          const near = elfWorld.distanceTo(viewer) < 8.5
          if (near && elf.since < 0) elf.since = t
          if (!near) elf.since = -1
          // Kurz winken, wenn man ankommt – dann wieder an die Arbeit.
          elf.rig.waving = near && t - elf.since < 2.6
        }
        elf.rig.update(t, viewer)
      }
      sellers.forEach((seller, index) => {
        seller.rotation.y = Math.sin(t * 0.45 + index * 1.7) * 0.35
        seller.rotation.z = Math.sin(t * 1.1 + index) * 0.04
        const hop = Math.max(0, Math.sin(t * 0.7 + index * 2.1)) ** 14
        seller.position.y = (index < 3 ? 0.5 : 0) + hop * 0.1
      })
      if (santa.visible) {
        let spin = 0
        if (santaSpin >= 0) {
          const progress = (t - santaSpin) / SANTA_SPIN_SECONDS
          if (progress >= 1 || progress < 0) santaSpin = -1
          else spin = THREE.MathUtils.smootherstep(progress, 0, 1) * TAU
        }
        // Spricht er Weises, wird er ganz ruhig und schwebt ein Stück über der Bühne.
        const calm = enlightenment.update(dt)
        const lively = 1 - calm
        santa.rotation.z = Math.sin(t * 2.2) * 0.1 * lively
        santa.rotation.y = Math.sin(t * 0.6) * 0.3 * lively + spin
        santa.position.y = santaBase.y + Math.abs(Math.sin(t * 2.2)) * 0.05 * lively + calm * (0.2 + Math.sin(t * 1.1) * 0.035)
      }
      if (catRoot.visible) {
        catTail.rotation.y = Math.sin(t * 1.3) * 0.45 + Math.max(0, Math.sin(t * 0.37)) ** 8 * Math.sin(t * 14) * 0.25
        catTail.rotation.z = Math.sin(t * 0.9) * 0.12
      }
      if (peekingElf.visible) {
        const cycle = (t % 6) / 6
        const duck = cycle < 0.75 ? 0 : cycle < 0.8 ? (cycle - 0.75) / 0.05 : cycle < 0.9 ? 1 : 1 - (cycle - 0.9) / 0.1
        peekingElf.position.x = 1.83 - duck * 0.45
        peekingElf.rotation.z = Math.sin(t * 1.3) * 0.06 - 0.08
      }
      if (moonman.visible) moonman.rotation.y = Math.sin(t * 0.8) * 0.5
      if (herd?.group.visible) herd.update(dt)
      for (const deer of forestDeer) deer.update(dt)
    },
    setOpen(open, immediate) {
      targetPower = open ? 1 : 0
      if (immediate) {
        power = targetPower
        applyPower()
      }
    },
    setGuests(days) {
      guests = new Set(days)
      updateSantaVisible()
      catRoot.visible = guests.has(GUEST_DAYS.cat)
      carousel.squirrel.visible = guests.has(GUEST_DAYS.squirrel)
      moonman.visible = guests.has(GUEST_DAYS.moonman)
      peekingElf.visible = guests.has(GUEST_DAYS.peekingElf)
      const reindeer = guests.has(GUEST_DAYS.reindeer)
      if (reindeer && !herd) {
        // Rudolph und ein Freund warten vor dem Schlitten – sie dürfen sich ein wenig die Beine vertreten.
        herd = createMeadowHerd(solidMaterial, time, { minX: 1.6, maxX: 2.6, minZ: -0.6, maxZ: -0.1 }, 2)
        herd.group.position.y = STAGE.height
        herd.group.scale.setScalar(0.85)
        sleighSpot.add(herd.group)
      }
      if (herd) herd.group.visible = reindeer
    },
    setSelfie(day, texture) {
      const existing = photos.get(day)
      if (!texture) {
        if (existing) {
          existing.removeFromParent()
          existing.material.dispose()
          photos.delete(day)
        }
        return
      }
      if (existing) {
        existing.material.map = texture
        existing.material.needsUpdate = true
        return
      }
      const frame = wallFrames[day - 1]
      if (!frame) return
      const photo = new THREE.Mesh(photoGeometry, new THREE.MeshBasicMaterial({ map: texture, color: '#f4eef6' }))
      photo.applyMatrix4(wallMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(frame.x, frame.y, frame.z + 0.012)))
      group.add(photo)
      photos.set(day, photo)
    },
    inspectables(viewer) {
      if (power < 0.4) return []
      const list: MarketInspectable[] = []
      const from = new THREE.Vector3(viewer.x - center.x, 0, viewer.z - center.z).normalize()
      const stallTarget = (angle: number, radius: number) => at(angle, radius - 0.6, 1.75)
      list.push({
        id: 'market-tree',
        label: 'Der Weihnachtsbaum',
        object: treeHit,
        view: (out) => {
          // Von unten am Baum hinauf zum Stern – unter dem Lichterzelt hindurch.
          out.target.set(center.x, TREE_HEIGHT - 2.4, center.z)
          out.position.set(center.x + from.x * 10.5, 1.6, center.z + from.z * 10.5)
          out.fov = 52
        },
        focus: (on) => {
          if (on) options.onTreeTap?.()
        },
      })
      list.push({
        id: 'market-gluehwein',
        label: shop.owned.includes('round') ? 'Glühweinstand – heute auf deine Kosten!' : 'Glühweinstand',
        object: stand.group,
        view: inspectView(at(SPOTS.gluehwein.angle, SPOTS.gluehwein.radius + 0.4, 1.7), SPOTS.gluehwein.angle, 5.2, 0.1),
        actions: () => trophy('round', 'Lokalrunde für alle'),
      })
      const carouselView = inspectView(at(SPOTS.carousel.angle, SPOTS.carousel.radius, 2.2), SPOTS.carousel.angle, 6.4, 0.4, 44)
      list.push({
        id: 'market-carousel',
        label: 'Kinderkarussell – hui!',
        object: carousel.group,
        view: (out) => {
          carouselView(out)
          blendRide(out, carouselRide, (position, target) => carousel.rideView?.(position, target), 64)
        },
        focus: (on) => {
          if (on) carousel.boost()
          else carouselRide.on = false
        },
        actions: () => rideButtons(carouselRide),
      })
      /** Kaufknopf für eine Trophäe – solange man sie noch nicht hat. */
      const trophy = (item: Trophy, label: string): InspectAction[] =>
        shop.owned.includes(item) ? [] : [{ id: item, label, price: PRICES[item], run: () => void buy(item) }]
      const goods = {
        lebkuchen: () => trophy('heart', 'Herz für alle Wichtel'),
        oreMountains: () => trophy('nutcrackers', 'Zwei Nussknacker fürs Tor'),
        stars: () => [
          ...(shop.baubles.length < MAX_BAUBLES
            ? BAUBLE_COLORS.map(({ name, color }, index) => ({
                id: `bauble-${index}`, label: `Kugel für den Baum in ${name}`, price: PRICES.bauble, swatch: color, run: () => void buy('bauble', index),
              }))
            : []),
          ...trophy('stars', 'Sterne über alle Haustüren'),
        ],
      }
      const stallLabels = { lebkuchen: 'Lebkuchenbude', stars: 'Sterne & Kugeln', oreMountains: 'Erzgebirge-Bude' } as const
      ;(['lebkuchen', 'stars', 'oreMountains'] as const).forEach((key, index) => {
        const { angle, radius } = SPOTS[key]
        list.push({
          id: `market-${key}`,
          label: stallLabels[key],
          object: stallHits[index],
          view: inspectView(stallTarget(angle, radius), angle, 4.4, 0.15),
          actions: () => goods[key](),
        })
      })
      list.push({
        id: 'market-board',
        label: 'Anzeigetafel',
        object: boardHit,
        view: (out) => {
          const front = new THREE.Vector3(0, 0, 1).transformDirection(boardMatrix)
          out.target.set(boardSpot.x, BOARD.bottom + boardHeight / 2 + 0.1, boardSpot.z)
          out.position.copy(out.target).addScaledVector(front, 4.2)
          out.position.y += 0.15
          out.fov = 42
        },
      })
      list.push({
        id: 'market-wishes',
        label: wishTotal > 0 ? `Das Wunschbrett – ${wishTotal} Wunschzettel` : 'Das Wunschbrett',
        object: wishHit,
        view: (out) => {
          const front = new THREE.Vector3(0, 0, 1).transformDirection(wishSpot)
          const position = new THREE.Vector3().setFromMatrixPosition(wishSpot)
          out.target.set(position.x, WISH_BOARD.bottom + wishHeight / 2 - 0.12, position.z)
          out.position.copy(out.target).addScaledVector(front, 3.3)
          out.position.y += 0.1
          out.fov = 42
        },
        actions: () => (wishTotal > 0 && options.onReadWishes
          ? [{ id: 'read-wishes', label: 'Alle Wunschzettel lesen', run: () => options.onReadWishes?.() }]
          : []),
      })
      list.push({
        id: 'market-wall',
        label: photos.size >= TOTAL_DAYS ? 'Alle 24 Erinnerungen!' : 'Deine Erinnerungswand',
        object: wallHit,
        view: inspectView(at(wall.angle, wall.radius, 2.5), wall.angle, 5.4, 0, 44),
      })
      if (santa.visible) {
        list.push({
          id: 'market-santa',
          label: wisdom ?? (haircut ? 'Santa mit frischer Frisur – vom Barber Klaus!' : 'Santa ist da!'),
          speech: wisdom !== null,
          actions: santaActions,
          // Die ganze Bühne gehört ihm: Ein Tipp auf Schlitten, Rentiere oder Geschenke führt auch zu Santa.
          object: sleighSpot,
          view: (out) => {
            // Von der festen Standhöhe aus, nicht vom Hüpfen – sonst wackelt die Kamera mit.
            out.target.copy(santaBase).add(SANTA_LOOK.target)
            out.position.copy(santaBase).add(SANTA_LOOK.camera)
            sleighSpot.localToWorld(out.target)
            sleighSpot.localToWorld(out.position)
            out.fov = 34
          },
          focus: (on) => {
            hush()
            if (on && haircut) santaSpin = time.value
          },
        })
      } else {
        // Noch ohne Santa steht hier nur sein Schlitten.
        list.push({
          id: 'market-sleigh',
          label: 'Santas Schlitten',
          object: sleighSpot,
          view: inspectView(at(SPOTS.sleigh.angle, SPOTS.sleigh.radius - 0.4, 1.4), SPOTS.sleigh.angle, 5.6, 0.5, 44),
        })
      }
      list.push({
        id: 'market-wheel',
        label: ride.on ? 'Riesenrad – hoch über dem Markt' : 'Riesenrad',
        object: wheel.group,
        view: (out) => {
          // Vor dem Rad stehen …
          const hub = at(SPOTS.wheel.angle, SPOTS.wheel.radius, 7.4)
          const toward = at(SPOTS.wheel.angle, SPOTS.wheel.radius - 15, 3.4)
          out.target.copy(hub)
          out.position.copy(toward)
          out.fov = 58
          if (ride.blend <= 0) return
          // … oder in der Gondel sitzen und über den Markt zum Baum schauen.
          wheel.seat(RIDE_GONDOLA, ridePosition)
          rideTarget.set(center.x, 3.2, center.z)
          const blend = THREE.MathUtils.smootherstep(ride.blend, 0, 1)
          out.position.lerp(ridePosition, blend)
          out.target.lerp(rideTarget, blend)
          out.fov += (62 - out.fov) * blend
        },
        focus: (on) => {
          if (!on) ride.on = false
        },
        actions: () => rideButtons(ride),
      })
      list.push({
        id: 'market-train',
        label: 'Die Weihnachtsbahn – tuut tuut!',
        object: train.group,
        view: (out) => {
          out.target.set(center.x + from.x * TRACK_RADIUS, 0.55, center.z + from.z * TRACK_RADIUS)
          out.position.set(center.x + from.x * 8.6, 2.0, center.z + from.z * 8.6)
          out.fov = 48
          blendRide(out, trainRide, (position, target) => train.rideView?.(position, target), 66)
        },
        focus: (on) => {
          if (on) train.boost()
          else trainRide.on = false
        },
        actions: () =>
          trainRide.on
            ? [{ id: 'whistle', label: 'Volle Fahrt!', run: () => train.boost() }, ...rideButtons(trainRide)]
            : rideButtons(trainRide),
      })
      /** Nah heran an ein Tier: von außen auf Augenhöhe, `lift` über seinem Fuß. */
      /** `side`: −1 = vom Rundweg aus (Tiere an den Buden), 1 = von außen (das Eichhörnchen im Baum). */
      const critterView = (object: THREE.Object3D, angle: () => number, lift: number, distance: number, fov = 36, side = -1) => (out: MarketView) => {
        object.getWorldPosition(out.target)
        out.target.y += lift
        const { x, z } = outward(angle())
        out.position.set(out.target.x + side * x * distance, out.target.y + 0.45, out.target.z + side * z * distance)
        out.fov = fov
      }
      const excite = (cat: MarketCat) => (on: boolean) => {
        cat.excited = on
      }
      list.push({
        id: 'market-cat-counter',
        label: 'Graue Katze auf der Theke',
        nameable: true,
        object: counterCat.root,
        view: critterView(counterCat.root, () => SPOTS.oreMountains.angle, 0.4, 2.6),
        focus: excite(counterCat),
      })
      list.push({
        id: 'market-cat-box',
        label: 'Katze in der Kugelkiste',
        nameable: true,
        // Ihr Spielzeug baumelt an einem langen Faden – das Schild gehört über die Ohren.
        tagLift: 0.95,
        object: boxCat.root,
        view: critterView(boxCat.root, () => SPOTS.stars.angle, 0.35, 2.6),
        focus: excite(boxCat),
      })
      list.push({
        id: 'market-squirrel-cocoa',
        label: 'Ein Kakao fürs Eichhörnchen, bitte!',
        object: counterSquirrel,
        view: critterView(counterSquirrel, () => SPOTS.gluehwein.angle, 0.3, 2.6),
      })
      wheelCouple.forEach((squirrel, index) => {
        list.push({
          id: index === 0 ? 'market-squirrel-wheel' : 'market-squirrel-wheel-2',
          label: 'Eichhörnchen-Pärchen im Riesenrad',
          object: squirrel.root,
          nameable: true,
          pickBonus: 2,
          view: (out) => {
            // Beide im Bild: auf die Mitte der Bank schauen
            wheel.passengers[6].getWorldPosition(out.target)
            out.target.y -= 0.7
            // Gerade von vorn (von der Seite des Baums) in die Gondel schauen
            const { x, z } = outward(SPOTS.wheel.angle)
            out.position.set(out.target.x - x * 3.2, out.target.y + 0.35, out.target.z - z * 3.2)
            out.fov = 32
          },
        })
      })
      list.push({
        id: 'market-squirrel-roof',
        label: 'Eichhörnchen auf dem Budendach',
        object: roofSquirrel.root,
        nameable: true,
        pickBonus: 1,
        view: critterView(roofSquirrel.root, () => SPOTS.lebkuchen.angle, 0.25, 3.2, 38),
      })
      list.push({
        id: 'market-squirrel-train',
        label: 'Eichhörnchen fährt Eisenbahn',
        object: trainSquirrel.root,
        nameable: true,
        pickBonus: 1,
        view: (out) => {
          trainSquirrel.root.getWorldPosition(out.target)
          out.target.y += 0.15
          const { x, z } = { x: out.target.x - center.x, z: out.target.z - center.z }
          const length = Math.hypot(x, z) || 1
          out.position.set(out.target.x + (x / length) * 2.2, out.target.y + 0.8, out.target.z + (z / length) * 2.2)
          out.fov = 36
        },
      })
      list.push({
        id: 'market-squirrel-driver',
        label: 'Eichhörnchen als Lokführer',
        object: driverSquirrel.root,
        nameable: true,
        pickBonus: 1,
        view: (out) => {
          driverSquirrel.root.getWorldPosition(out.target)
          out.target.y += 0.15
          const { x, z } = { x: out.target.x - center.x, z: out.target.z - center.z }
          const length = Math.hypot(x, z) || 1
          out.position.set(out.target.x + (x / length) * 2.2, out.target.y + 0.8, out.target.z + (z / length) * 2.2)
          out.fov = 36
        },
      })
      list.push({
        id: 'market-squirrel-hopper',
        label: 'Eichhörnchen im Weihnachtsbaum',
        nameable: true,
        object: hopperRoot,
        view: critterView(hopperRoot, () => hopper.angle, 0.3, 2.6, 40, 1),
        // Es sitzt im Baum – wer es antippt, streift fast immer zuerst die Tippfläche des Baums.
        pickBonus: 2,
        focus: (on) => {
          hopper.held = on
        },
      })
      if (catRoot.visible) {
        list.push({
          id: 'market-cat',
          label: 'Katze auf den Geschenken',
          object: catRoot,
          view: inspectView(at(deg(349), CAT_GIFT_RADIUS, 0.8), deg(349), 2.6, 0.25, 40, 1),
        })
      }
      if (carousel.squirrel.visible) {
        list.push({
          id: 'market-squirrel',
          label: 'Eichhörnchen fährt Karussell',
          object: carousel.squirrel,
          view: (out) => {
            carousel.squirrel.getWorldPosition(out.target)
            const { x, z } = outward(SPOTS.carousel.angle)
            out.position.set(out.target.x - x * 4.2, out.target.y + 0.9, out.target.z - z * 4.2)
            out.fov = 38
          },
        })
      }
      if (moonman.visible) {
        list.push({
          id: 'market-moonman',
          label: 'Mondstaub-Mann im Riesenrad',
          object: moonman,
          view: (out) => {
            moonman.getWorldPosition(out.target)
            out.target.y += 0.3
            const toward = at(SPOTS.wheel.angle, SPOTS.wheel.radius - 5, 0)
            out.position.set(toward.x, out.target.y + 0.6, toward.z)
            out.fov = 34
          },
        })
      }
      if (peekingElf.visible) {
        list.push({
          id: 'market-elf',
          label: 'Wichtel hinter der Erinnerungswand',
          object: peekingElf,
          view: (out) => {
            peekingElf.getWorldPosition(out.target)
            out.target.y = 1.05
            const { x, z } = outward(wall.angle)
            out.position.set(out.target.x - x * 3.2, 1.4, out.target.z - z * 3.2)
            out.fov = 38
          },
        })
      }
      if (herd?.group.visible) {
        herd.deer.forEach((deer, index) => {
          list.push({
            id: `market-reindeer-${index}`,
            label: index === 0 ? 'Rudolph am Schlitten' : 'Rentier am Schlitten',
            nameable: true,
            object: deer,
            view: (out) => {
              deer.getWorldPosition(out.target)
              out.target.y = 1.5
              const { x, z } = outward(SPOTS.sleigh.angle)
              out.position.set(out.target.x - x * 4.2, 2.0, out.target.z - z * 4.2)
              out.fov = 40
            },
            focus: (on) => herd?.hold(on ? index : null),
          })
        })
      }
      const waiting = exchangeable(shop, squirrelsHit)
      list.push({
        id: 'market-exchange',
        label: 'Wechselstube: 1 Eichhörnchen = 1 Münze',
        object: boothHit,
        view: boothView,
        focus: (on) => {
          if (on) banker.cheer()
        },
        actions: () => [
          ...(waiting > 0
            ? [{
                id: 'exchange',
                label: `${waiting} Eichhörnchen eintauschen`,
                run: () => {
                  options.onExchange?.()
                  banker.cheer()
                },
              }]
            : []),
          { id: 'nuts', label: 'Tüte Nüsse', price: PRICES.nuts, run: () => void buy('nuts') },
          { id: 'fireworks', label: 'Feuerwerk', price: PRICES.fireworks, run: () => void buy('fireworks') },
        ],
      })
      if (guards.group.visible) {
        list.push({
          id: 'market-guards',
          label: 'Die Nussknacker-Wache – klack, klack!',
          object: guards.hit,
          view: (out) => {
            // Immer von der Straße aus, beide im Profil.
            out.fov = 46 + 13 * portrait()
            out.target.set(options.gateX - BEFORE_GATE, 1.45, TREE_Z)
            out.position.set(options.gateX - guardsDistance(out.fov), 1.8, TREE_Z)
          },
          focus: (on) => {
            if (on) guards.greet()
          },
        })
      }
      if (golden.group.visible) {
        list.push({
          id: 'market-golden',
          label: 'Das goldene Eichhörnchen – für die besten Kunden',
          object: goldenHit,
          pickBonus: 1,
          view: (out) => {
            const { x, z } = golden.group.position
            out.target.set(x, 1.5, z)
            out.position.set(x - 4.1, 2, z + 1.9)
            out.fov = 42
          },
        })
      }
      // Während einer Kamerafahrt gehört das Bild ihr: kein Knopf, eigene Überschrift.
      return list.map((item) => ({
        ...item,
        label: shot?.label ?? item.label,
        view: filmed(item.view),
        focus: (on: boolean) => {
          // Auch wer mittendrin „Zurück“ tippt, beendet die Kamerafahrt.
          cut()
          item.focus?.(on)
        },
        actions: () => (shot ? [] : item.actions?.() ?? []),
      }))
    },
    setSantaHaircut(code) {
      if (code === haircutInput) return
      haircutInput = code
      const cut = code ? decodeHaircut(code) : null
      haircut = cut ? code : null
      if (cut) {
        if (!styledSanta) {
          styledSanta = meshOf(buildStandingSanta({ classicHair: false, hat: 'hand' }))
          santa.add(styledSanta)
        }
        if (!santaHair) {
          // Die Haare sitzen in der Kopfmitte und schwanken mit Santa mit.
          santaHair = createHairRig(solidMaterial, { detail: 0 })
          santaHair.group.position.set(0, SANTA_HEAD_Y, 0)
          santa.add(santaHair.group)
        }
        santaHair.set(cut)
      }
      classicSanta.visible = !cut
      if (styledSanta) styledSanta.visible = Boolean(cut)
      if (santaHair) santaHair.group.visible = Boolean(cut)
      updateSantaVisible()
    },
    setStats: board.set,
    setWishes(notes, total) {
      wishTotal = total
      wishBoard.set(notes)
    },
    repaintText() {
      signs.repaint()
      board.repaint()
      wishBoard.repaint()
      markers.repaint()
    },
    dispose() {
      for (const part of [banker, markers, baubles, guards, golden, pyramid, fireworks, enlightenment]) part.dispose()
      doorStars?.dispose()
      santaHair?.dispose()
      counterStollen.dispose()
      herd?.dispose()
      for (const deer of forestDeer) deer.dispose()
      stand.dispose()
      carousel.dispose()
      wheel.dispose()
      train.dispose()
      for (const photo of photos.values()) photo.material.dispose()
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) material.dispose()
      for (const texture of textures) texture.dispose()
    },
  }
}

/** Viele Rechtecke mit Texturausschnitten in einer Geometrie – Schilder, Hausnummern. */
function quadSheet(quads: readonly { matrix: THREE.Matrix4; width: number; height: number; uv: readonly [number, number, number, number] }[]): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const corner = new THREE.Vector3()
  quads.forEach(({ matrix, width, height, uv: [u0, v0, u1, v1] }, index) => {
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corner.set((dx * width) / 2, (dy * height) / 2, 0).applyMatrix4(matrix)
      positions.push(corner.x, corner.y, corner.z)
    }
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1)
    const first = index * 4
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}
