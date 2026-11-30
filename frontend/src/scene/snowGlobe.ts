import * as THREE from 'three'
import { createRandom } from '../lib/rng.ts'
import { createGlobe, FLOOR, INNER, stepGlobe } from '../minigames/games/snowglobe/model.ts'
import type { Globe } from '../minigames/games/snowglobe/model.ts'
import { Builder } from './batch.ts'
import type { Paint } from './batch.ts'
import { GATE_HEIGHT, GATE_WIDTH } from './gate.ts'
import type { WindowRect } from './houseBuilder.ts'
import { bodyHeight, DOOR_HEIGHT, DOOR_WIDTH, isFrontGable, ridgeHeight } from './houseSpec.ts'
import type { HouseSpec } from './houseSpec.ts'
import { GOLD, IRON, PINE, SNOW, WOOD_DARK, col } from './palette.ts'
import { PLAZA_RADIUS, ROAD_CENTER_Z, ROAD_WIDTH, STREET_LANTERN_Z, TREE_HEIGHT, TREE_Z } from './world.ts'

/**
 * Die Schneekugel aus Haus 22 steht nach dem Lösen im Fenster – eine lang gezogene Kugel, in
 * der die ganze Weihnachtsstraße im Kleinen steht: alle Häuser in ihren Farben, Laternen, das
 * Tor und der große Baum. Antippen holt sie heran; wer dann das Handy schüttelt (oder sie
 * antippt), wirbelt den Schnee in ihr auf – mit derselben Rechnung wie im Spiel.
 *
 * Ursprung: Mitte des Sockels am Boden, Vorderseite +z. Maße in Metern.
 */

/** Halbachsen der Glaskugel: lang, flach, nicht allzu tief. */
const A = 0.42
const B = 0.14
const C = 0.12
/** Mitte der Glaskugel über dem Tisch. */
const CENTER_Y = 0.19
/**
 * Boden der kleinen Straße – genau dort bleiben im Spiel die Flocken liegen. Bis hierher reicht
 * der Holzsockel: Das Glas darunter steckt im Holz, die Straße steht direkt auf dem Sockel.
 */
const GROUND_Y = CENTER_Y - FLOOR * 0.95 * B + 0.004
/** Querschnitt der Kugel in Bodenhöhe. */
const GROUND_SPAN = Math.sqrt(1 - ((GROUND_Y - CENTER_Y) / B) ** 2)
/** Die Schneedecke reicht bis ans Glas … */
const GROUND_RX = A * GROUND_SPAN * 0.995
const GROUND_RZ = C * GROUND_SPAN * 0.995
/** … der Sockel umschließt es oben knapp und wird nach unten breiter. */
const STAND_TOP_RX = A * GROUND_SPAN * 1.02
const STAND_TOP_RZ = C * GROUND_SPAN * 1.02
const STAND_FLARE = 1.12
/** Sockel-Halbachsen in der Höhe `y` (vom Tisch aus). */
const standAt = (y: number) => {
  const shrink = 1 - (1 - 1 / STAND_FLARE) * (y / GROUND_Y)
  return { rx: STAND_TOP_RX * STAND_FLARE * shrink, rz: STAND_TOP_RZ * STAND_FLARE * shrink }
}
/** Messingschild vorn am Sockel (Breite, Höhe in Metern). */
const PLAQUE = { width: 0.34, height: 0.046 }
/** Rückwand in der Kugel, knapp vor der Fensterscheibe (relativ zur Kugelmitte). */
const BACKDROP_Z = -0.047
/** Was von der echten Straße in die Tiefe mitkommt: Hausrückseiten bis zur anderen Straßenseite. */
const STREET_BACK = -8.5
const STREET_FRONT = 8.5
/**
 * Wie bei echten Schneekugeln ist die Spielzeugstraße höher und tiefer als maßstabsgetreu –
 * sonst wären die Häuser in der langen Kugel nur ein schmaler Streifen.
 */
const TALLER = 1.7
const DEEPER = 1.3
const FLAKES = 220
/** Bildschirm-Beschleunigung der wackelnden Kugel → Schüttelstärke (wie im Spiel). */
const SPRING_SCALE = 0.2

export interface MiniHouse {
  /** Mitte des Hauses entlang der Straße (Welt-x). */
  x: number
  spec: HouseSpec
  /** Fenster der Fassade, relativ zur Hausmitte. */
  windows: readonly WindowRect[]
  /** Mitte der Haustür, relativ zur Hausmitte. */
  doorX: number
}

/** Was von der Straße in die Kugel kommt. */
export interface MiniStreet {
  houses: readonly MiniHouse[]
  lanterns: readonly number[]
  gateX: number
  treeX: number
}

export interface StreetSnowGlobe {
  group: THREE.Group
  /** Mitte der Glaskugel – dorthin schaut die Kamera. */
  center: THREE.Object3D
  /** Breite der Kugel samt Sockel – damit die Kamera weiß, wie weit sie zurückbleiben muss. */
  readonly width: number
  /** Handy geschüttelt: Richtung auf dem Bildschirm (x rechts, y unten), Stärke in m/s². */
  shake(x: number, y: number, strength: number): void
  /** Ein kurzer Ruck, z. B. beim Antippen. */
  jolt(): void
  /** Aufschrift des Messingschilds am Sockel. */
  setLabel(text: string): void
  /** Wie kräftig die Kugel gerade geschüttelt wird (Stärke wie beim Handy). */
  readonly energy: number
  update(dt: number): void
  dispose(): void
}

/** Nachthimmel für die Rückwand: oben dunkel, unten heller. */
function backdropGradient(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, 64)
  gradient.addColorStop(0, '#1f275a')
  gradient.addColorStop(1, '#5a70b4')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 4, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** Runde, weiche Flocke als Punkt-Textur. */
function flakeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.9)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 32, 32)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const matrix = new THREE.Matrix4()
const position = new THREE.Vector3()
const scale = new THREE.Vector3()
const quaternion = new THREE.Quaternion()
const ALONG_X = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0))
const NO_TURN = new THREE.Quaternion()

/**
 * Elliptische Scheibe (liegender Zylinder mit den Halbachsen rx, rz unten) um (x, y, z).
 * `taper` < 1 macht sie nach oben schmaler.
 */
function ellipse(b: Builder, x: number, y: number, z: number, rx: number, rz: number, height: number, paint: Paint, taper = 1): void {
  b.within(matrix.compose(position.set(x, y, z), NO_TURN, scale.set(rx, height, rz)).clone(), () => {
    b.cylinder(0, 0, 0, 1, taper, 1, 64, paint)
  })
}

/**
 * Dreiecksprisma als Satteldach: Grundlinie auf `baseY`, First `height` darüber. `alongX`:
 * First entlang der Straße (Traufe vorn), sonst Giebel nach vorn.
 */
function prism(b: Builder, x: number, baseY: number, z: number, width: number, height: number, length: number, alongX: boolean, paint: Paint): void {
  // Ein Zylinder mit drei Ecken ist ein Prisma: Spitze bei y = 1, Grundlinie bei −0,5, 1,73 breit.
  position.set(x, baseY + (0.5 * height) / 1.5, z)
  quaternion.copy(alongX ? ALONG_X : NO_TURN)
  scale.set(width / Math.sqrt(3), height / 1.5, length)
  b.within(matrix.compose(position, quaternion, scale).clone(), () => {
    b.cylinder(0, 0, 0, 1, 1, 1, 3, paint, { x: -Math.PI / 2 })
  })
}

/**
 * Die Straße im Kleinen: Feste Teile kommen in `solid` (beleuchtet, Schnee taut wie draußen),
 * Licht – Fenster, Laternen, der Stern – in `light` (leuchtet von selbst).
 */
function buildMiniStreet(street: MiniStreet, solid: Builder, light: Builder): number {
  const first = street.houses[0]
  const startX = first ? first.x - first.spec.width / 2 - 1.5 : 0
  const endX = street.treeX + PLAZA_RADIUS
  const midX = (startX + endX) / 2
  const midZ = (STREET_BACK + STREET_FRONT) / 2
  const roadEnd = street.gateX + 2
  const roadFront = ROAD_CENTER_Z + ROAD_WIDTH / 2
  // Maßstab: Die Straße füllt die Kugel von einem Ende zum anderen – aber jede Ecke, jeder
  // First und der Baum müssen im Glas bleiben. Notfalls wird alles etwas kleiner.
  const insideGlass = (x: number, y: number, z: number) => (x / A) ** 2 + ((y - CENTER_Y) / B) ** 2 + (z / C) ** 2 <= 0.94
  const fits = (size: number) => {
    const X = (x: number) => (x - midX) * size
    const Y = (y: number) => GROUND_Y + y * size * TALLER
    const Z = (z: number) => (z - midZ) * size * DEEPER
    const points: [number, number, number][] = [
      [X(startX), Y(0), Z(roadFront)],
      [X(roadEnd), Y(0), Z(roadFront)],
      [X(street.treeX + PLAZA_RADIUS), Y(0), Z(TREE_Z)],
      [X(street.treeX), Y(TREE_HEIGHT * 1.1), Z(TREE_Z)],
      [X(street.gateX), Y(GATE_HEIGHT), Z(ROAD_CENTER_Z + GATE_WIDTH / 2)],
    ]
    for (const { x, spec } of street.houses) {
      for (const side of [-1, 1]) {
        const hx = X(x + (side * (spec.width + 0.5)) / 2)
        const top = Y(ridgeHeight(spec) + 0.6)
        points.push([hx, Y(0), Z(-spec.depth - 0.3)], [hx, top, Z(-spec.depth / 2)], [hx, Y(bodyHeight(spec)), Z(0.3)])
      }
    }
    return points.every(([x, y, z]) => insideGlass(x, y, z))
  }
  let s = (GROUND_RX * 1.95) / (endX - startX)
  while (!fits(s) && s > 1e-4) s *= 0.98
  const sy = s * TALLER
  const sz = s * DEEPER
  const X = (x: number) => (x - midX) * s
  const Y = (y: number) => GROUND_Y + y * sy
  const Z = (z: number) => (z - midZ) * sz
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint, into = solid) =>
    into.box(X(x), Y(y), Z(z), w * s, h * sy, d * sz, paint)

  // Boden bis ans Glas: Wiese unter einer Schneedecke (die beim Schütteln wegfliegt),
  // darauf Straße und Platz
  ellipse(solid, 0, GROUND_Y - 0.002, 0, GROUND_RX, GROUND_RZ, 0.004, col('#56644a'))
  ellipse(solid, 0, GROUND_Y + 0.0008, 0, GROUND_RX * 0.99, GROUND_RZ * 0.99, 0.0016, col(SNOW))
  box((startX + roadEnd) / 2, 0.06, ROAD_CENTER_Z, roadEnd - startX, 0.12, ROAD_WIDTH, col('#cdd4ea'))
  ellipse(solid, X(street.treeX), Y(0.06), Z(TREE_Z), PLAZA_RADIUS * s, PLAZA_RADIUS * sz, 0.12 * sy, col('#cdd4ea'))


  const snow = col(SNOW)
  const windowLight = col('#ffd98a')
  for (const { x, spec, windows, doorX } of street.houses) {
    const body = bodyHeight(spec)
    const depth = spec.depth
    box(x, body / 2, -depth / 2, spec.width, body, depth, col(spec.wall.color))
    // Dach samt Schneehaube – die Giebelseiten bleiben bunt
    const roofColor = col(spec.roof.color)
    if (spec.roof.type === 'flat') {
      box(x, body + 0.15, -depth / 2, spec.width + 0.3, 0.3, depth + 0.3, roofColor)
      box(x, body + 0.42, -depth / 2, spec.width, 0.25, depth, snow)
    } else if (spec.roof.type === 'hip') {
      solid.pyramid(X(x), Y(body), Z(-depth / 2), (spec.width + 0.5) * s, spec.roof.height * sy, (depth + 0.5) * sz, roofColor)
      solid.pyramid(X(x), Y(body + 0.18), Z(-depth / 2), (spec.width + 0.3) * s, spec.roof.height * 0.92 * sy, (depth + 0.3) * sz, snow)
    } else {
      const front = isFrontGable(spec.roof.type)
      const across = front ? (spec.width + 0.5) * s : (depth + 0.5) * sz
      const along = front ? (depth + 0.4) * sz : (spec.width + 0.4) * s
      prism(solid, X(x), Y(body), Z(-depth / 2), across, spec.roof.height * sy, along, !front, roofColor)
      prism(solid, X(x), Y(body + spec.roof.height * 0.16), Z(-depth / 2), across * 1.02, spec.roof.height * 0.9 * sy, along * 0.86, !front, snow)
    }
    // Tür und hell erleuchtete Fenster
    box(x + doorX, DOOR_HEIGHT / 2, 0.05, DOOR_WIDTH, DOOR_HEIGHT, 0.1, col(spec.door.color))
    for (const w of windows) {
      light.box(X(x + w.x), Y(w.y + w.height / 2), Z(0.06), w.width * s, w.height * sy, 0.04 * sz, windowLight)
    }
  }

  // Laternen mit warmem Licht
  const iron = col(IRON)
  const lantern = col('#ffc977')
  for (const lx of street.lanterns) {
    box(lx, 1.6, STREET_LANTERN_Z, 0.16, 3.2, 0.16, iron)
    light.sphere(X(lx), Y(3.35), Z(STREET_LANTERN_Z), 0.32 * s, 0.32 * sy, 0.32 * sz, lantern)
  }

  // Das Tor quer über der Straße, dahinter der große Baum mit Stern
  for (const side of [-1, 1]) {
    box(street.gateX, 2.2, ROAD_CENTER_Z + side * GATE_WIDTH * 0.43, 0.8, 4.4, 0.8, col('#b4403a'))
  }
  box(street.gateX, GATE_HEIGHT - 0.4, ROAD_CENTER_Z, 0.6, 0.6, GATE_WIDTH, col('#2f5a49'))
  box(street.gateX, GATE_HEIGHT - 0.02, ROAD_CENTER_Z, 0.62, 0.2, GATE_WIDTH * 0.96, snow)
  const tiers = 4
  for (let tier = 0; tier < tiers; tier++) {
    const base = (tier * TREE_HEIGHT * 0.8) / tiers
    const radius = 3.6 * (1 - tier / (tiers + 0.6))
    solid.cone(X(street.treeX), Y(base), Z(TREE_Z), radius * s, (TREE_HEIGHT * 0.42) * sy, 10, col(PINE[tier % PINE.length]))
    solid.cone(X(street.treeX), Y(base + TREE_HEIGHT * 0.2), Z(TREE_Z), radius * 0.6 * s, (TREE_HEIGHT * 0.25) * sy, 10, snow)
  }
  light.sphere(X(street.treeX), Y(TREE_HEIGHT * 1.05), Z(TREE_Z), 0.55 * s, 0.55 * sy, 0.55 * sz, col(GOLD))
  return s
}

/**
 * Holzsockel mit Goldband – lang gezogen wie die Kugel. Er reicht bis zum Boden der Straße,
 * ist oben genau so groß wie das Glas dort und wird nach unten breiter.
 */
function buildStand(b: Builder): void {
  const bottom = standAt(0)
  ellipse(b, 0, (GROUND_Y - 0.001) / 2, 0, bottom.rx, bottom.rz, GROUND_Y - 0.001, col(WOOD_DARK), 1 / STAND_FLARE)
  const band = standAt(0.016)
  ellipse(b, 0, 0.016, 0, band.rx * 1.006, band.rz * 1.02, 0.01, col(GOLD))
}

/** Text fürs Schild: so groß wie möglich, aber nicht breiter als das Schild. */
function drawPlaque(canvas: HTMLCanvasElement, text: string): void {
  const ctx = canvas.getContext('2d')!
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  const brass = ctx.createLinearGradient(0, 0, 0, height)
  brass.addColorStop(0, '#f7df9a')
  brass.addColorStop(0.5, '#e4bf62')
  brass.addColorStop(1, '#c99a3f')
  ctx.fillStyle = brass
  ctx.beginPath()
  ctx.roundRect(2, 2, width - 4, height - 4, height * 0.22)
  ctx.fill()
  ctx.strokeStyle = 'rgba(90, 60, 25, 0.55)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(12, 12, width - 24, height - 24, height * 0.16)
  ctx.stroke()
  let size = height * 0.56
  const font = (px: number) => `600 ${px}px "Fredoka Variable", "Fredoka", ui-rounded, system-ui, sans-serif`
  ctx.font = font(size)
  const room = width * 0.88
  const measured = ctx.measureText(text).width
  if (measured > room) size *= room / measured
  ctx.font = font(size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255, 245, 215, 0.6)'
  ctx.fillText(text, width / 2, height / 2 + 3)
  ctx.fillStyle = '#4a2f22'
  ctx.fillText(text, width / 2, height / 2)
}

/** Fläche des Schilds: gebogen wie die Vorderseite des Sockels und genauso geneigt. */
function plaqueGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(PLAQUE.width, PLAQUE.height, 24, 2)
  const positions = geometry.getAttribute('position')
  const middle = GROUND_Y * 0.5
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const y = middle + positions.getY(i)
    const { rx, rz } = standAt(y)
    positions.setXYZ(i, x, y, rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) + 0.0015)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Glas: fast durchsichtig, zum Rand hin heller – so sieht man, wo die Kugel aufhört. */
const GLASS_VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`
const GLASS_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uEdge;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float rim = pow(1.0 - facing, 2.5);
  // Ganz am Rand eine feine dunklere Linie: Dort hört das Glas sichtbar auf.
  float edge = smoothstep(0.55, 0.9, rim);
  gl_FragColor = vec4(mix(uColor, uEdge, edge), 0.05 + 0.62 * rim + 0.25 * edge);
  #include <colorspace_fragment>
}
`

export function createSnowGlobe(solidMaterial: THREE.Material, street: MiniStreet): StreetSnowGlobe {
  const random = createRandom(2212)
  const rnd = () => random.next()
  const globe: Globe = createGlobe(rnd, FLAKES)
  // Jede Flocke treibt in ihrer eigenen Tiefe der Kugel – immer vor der Rückwand.
  const depth = globe.flakes.map(() => rnd())

  const group = new THREE.Group()
  /** Alles, was beim Schütteln wackelt. */
  const body = new THREE.Group()
  group.add(body)

  const solidBuilder = new Builder()
  const lightBuilder = new Builder()
  buildStand(solidBuilder)
  buildMiniStreet(street, solidBuilder, lightBuilder)
  const solid = solidBuilder.batch.build('lit')
  const lights = lightBuilder.batch.build('lit')
  const lightMaterial = new THREE.MeshBasicMaterial({ vertexColors: true })
  body.add(new THREE.Mesh(solid, solidMaterial), new THREE.Mesh(lights, lightMaterial))

  const positions = new Float32Array(FLAKES * 3)
  const flakeGeometry = new THREE.BufferGeometry()
  flakeGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const texture = flakeTexture()
  const flakeMaterial = new THREE.PointsMaterial({
    color: '#ffffff',
    map: texture,
    size: 0.011,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
  })
  const flakes = new THREE.Points(flakeGeometry, flakeMaterial)
  flakes.frustumCulled = false
  flakes.renderOrder = 2
  body.add(flakes)

  // Nachtblauer Hintergrund in der Kugel – davor heben sich Häuser und Flocken ab, auch vor dem
  // hellen Fenster. Eine Scheibe statt der Kugelrückseite: Die läge hinter der Fensterscheibe.
  const backdropTexture = backdropGradient()
  const backdropGeometry = new THREE.CircleGeometry(1, 64)
  const backdropMaterial = new THREE.MeshBasicMaterial({ map: backdropTexture })
  const backdrop = new THREE.Mesh(backdropGeometry, backdropMaterial)
  const backdropSpan = Math.sqrt(1 - (BACKDROP_Z / C) ** 2) * 0.99
  backdrop.scale.set(A * backdropSpan, B * backdropSpan, 1)
  backdrop.position.set(0, CENTER_Y, BACKDROP_Z)
  body.add(backdrop)

  const glassGeometry = new THREE.SphereGeometry(1, 64, 32)
  const glassMaterial = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#eef4ff') }, uEdge: { value: new THREE.Color('#7f8fb3') } },
    vertexShader: GLASS_VERTEX,
    fragmentShader: GLASS_FRAGMENT,
    transparent: true,
    depthWrite: false,
  })
  const glass = new THREE.Mesh(glassGeometry, glassMaterial)
  glass.scale.set(A, B, C)
  glass.position.y = CENTER_Y
  glass.renderOrder = 3
  body.add(glass)

  // Lichtreflexe oben links auf dem Glas
  const glintGeometry = new THREE.CircleGeometry(1, 20)
  const glintMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false })
  for (const [x, y, w, turn] of [[-0.25, 0.1, 0.07, 0.18], [0.2, 0.115, 0.03, -0.12]] as const) {
    const glint = new THREE.Mesh(glintGeometry, glintMaterial)
    glint.scale.set(w, 0.009, 1)
    glint.rotation.z = turn
    const zOnGlass = C * Math.sqrt(Math.max(0, 1 - (x / A) ** 2 - (y / B) ** 2))
    glint.position.set(x, CENTER_Y + y, zOnGlass + 0.003)
    glint.renderOrder = 4
    body.add(glint)
  }

  // Messingschild mit dem Namen der Straße
  const plaqueCanvas = document.createElement('canvas')
  plaqueCanvas.width = 1024
  plaqueCanvas.height = Math.round((1024 * PLAQUE.height) / PLAQUE.width)
  const plaqueTexture = new THREE.CanvasTexture(plaqueCanvas)
  plaqueTexture.colorSpace = THREE.SRGBColorSpace
  plaqueTexture.anisotropy = 4
  const plaqueShape = plaqueGeometry()
  // Etwas gedämpft, damit das Schild in der Nacht nicht wie ein Bildschirm leuchtet.
  const plaqueMaterial = new THREE.MeshBasicMaterial({ map: plaqueTexture, color: new THREE.Color(0.86, 0.84, 0.8) })
  body.add(new THREE.Mesh(plaqueShape, plaqueMaterial))
  let label = ''
  const setLabel = (text: string) => {
    label = text
    drawPlaque(plaqueCanvas, text)
    plaqueTexture.needsUpdate = true
  }
  setLabel('Weihnachtsstraße')
  // Die runde Schrift lädt der Browser nach – danach das Schild noch einmal beschriften.
  void document.fonts?.ready.then(() => setLabel(label))

  const center = new THREE.Object3D()
  center.position.y = CENTER_Y
  group.add(center)

  // Wackeln wie im Spiel: eine Feder zieht die Kugel zurück in die Mitte.
  const offset = { x: 0, y: 0 }
  const velocity = { x: 0, y: 0 }
  let motion: [number, number] = [0, 0]
  let energy = 0
  let flip = 1

  const writePositions = () => {
    globe.flakes.forEach((flake, i) => {
      const x = flake.x * 0.95
      const y = flake.y * 0.95
      const front = C * 0.9 * Math.sqrt(Math.max(0, INNER * INNER - x * x - y * y))
      const back = BACKDROP_Z + 0.008
      positions[i * 3] = x * A
      positions[i * 3 + 1] = CENTER_Y - y * B
      positions[i * 3 + 2] = back + depth[i] * Math.max(0, front - back)
    })
    flakeGeometry.getAttribute('position').needsUpdate = true
  }
  writePositions()

  return {
    group,
    center,
    width: A * 2.1,
    get energy() {
      return energy
    },
    shake(x, y, strength) {
      if (strength <= 0) return
      const push: [number, number] = [x * strength, y * strength]
      if (Math.hypot(...push) > Math.hypot(...motion) * 0.8) motion = push
      velocity.x += x * Math.min(strength, 25) * 0.05
      velocity.y += y * Math.min(strength, 25) * 0.05
    },
    setLabel(text) {
      if (text !== label) setLabel(text)
    },
    jolt() {
      flip = -flip
      velocity.x += flip * 8
      velocity.y += (rnd() - 0.5) * 4
    },
    update(dt) {
      const ax = -160 * offset.x - 7 * velocity.x
      const ay = -160 * offset.y - 7 * velocity.y
      velocity.x += ax * dt
      velocity.y += ay * dt
      offset.x += velocity.x * dt
      offset.y += velocity.y * dt
      const decay = Math.exp(-10 * dt)
      motion = [motion[0] * decay, motion[1] * decay]
      const push: [number, number] = [ax * SPRING_SCALE + motion[0], ay * SPRING_SCALE + motion[1]]
      energy = Math.min(40, Math.hypot(...push))
      stepGlobe(globe, dt, push, rnd)
      writePositions()
      body.position.set(offset.x * 0.035, -offset.y * 0.035, 0)
      body.rotation.z = -offset.x * 0.05
    },
    dispose() {
      solid.dispose()
      lights.dispose()
      lightMaterial.dispose()
      flakeGeometry.dispose()
      flakeMaterial.dispose()
      texture.dispose()
      backdropGeometry.dispose()
      backdropMaterial.dispose()
      backdropTexture.dispose()
      glassGeometry.dispose()
      glassMaterial.dispose()
      glintGeometry.dispose()
      glintMaterial.dispose()
      plaqueShape.dispose()
      plaqueMaterial.dispose()
      plaqueTexture.dispose()
    },
  }
}
