import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col } from './palette.ts'

/**
 * Nach Stollen-Bergbau (Haus 17) steht auf der Fensterbank ein angeschnittener Christstollen:
 * der typische Laib mit eingeschlagener Teigfalte, dick mit Puderzucker, an den Flanken schaut
 * die goldbraune Kruste durch. Rechts ist er angeschnitten (Rosinen, Zitronat, Marzipankern),
 * daneben steht eine Scheibe, und oben steckt noch die kleine Spitzhacke.
 * Ursprung: Mitte der Fensterbank, Vorderseite zeigt nach +z.
 */
export interface StollenWindow {
  group: THREE.Group
  /** Mitte des Stollens (lokal in `group`) – dorthin schaut die Kamera beim Heranholen. */
  center: THREE.Vector3
  /** Breite samt Teller in Metern. */
  width: number
  dispose(): void
}

const SUGAR = col('#fbf8f2')
const CRUST = col('#c07a38')
const CRUST_DARK = col('#8f5223')
const CRUMB = col('#ecc487')
const CRUMB_EDGE = col('#d9a463')
const RAISIN = col('#3d1c26')
const PEEL = col('#e8892e')
const CITRON = col('#8dba52')
const MARZIPAN = col('#f3e2a6')
const PLATE = col('#f4f1ee')
const PLATE_RIM = col('#3f8a4f')
const WOOD = col('#8a5a36')
const IRON = col('#5b5f73')

/**
 * Querschnitt des Laibs (z nach vorn, y nach oben, Meter): flacher Boden, vorn ein niedriger
 * Wulst, dahinter die höhere, eingeschlagene Teigfalte – getrennt durch eine flache Kerbe.
 */
const PROFILE_POINTS: readonly [z: number, y: number][] = [
  [0.0, -0.002],
  [0.06, 0.0],
  [0.072, 0.016],
  [0.07, 0.038],
  [0.058, 0.054],
  [0.038, 0.061],
  [0.02, 0.058],
  [0.006, 0.064],
  [-0.012, 0.081],
  [-0.032, 0.09],
  [-0.052, 0.084],
  [-0.066, 0.063],
  [-0.073, 0.036],
  [-0.071, 0.013],
  [-0.06, 0.0],
]

/** Ein Stollen ist höher, als das Profil oben notiert ist – so lässt es sich leichter anpassen. */
const HEIGHT = 1.3

/** Grundmaße (Meter, vor dem Vergrößern). */
const PLATE_HALF = 0.3
const PLATE_DEPTH = 0.088
/** Der Laib reicht von LEFT bis zur Schnittkante CUT, rechts daneben steht eine Scheibe. */
const LEFT = -0.28
const CUT = 0.075
/** Auf dieser Länge rundet sich das linke Ende ab. */
const TAPER = 0.1
const SLICE_THICKNESS = 0.024

/** Fester Zufall, damit der Stollen jedes Mal gleich aussieht. */
function hash(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Das Profil als glatter, geschlossener Linienzug (Boden flach). */
function sampleProfile(count: number): THREE.Vector2[] {
  const curve = new THREE.CatmullRomCurve3(
    PROFILE_POINTS.map(([z, y]) => new THREE.Vector3(z, y * HEIGHT, 0)),
    true,
    'centripetal',
  )
  return curve.getSpacedPoints(count).slice(0, count).map((p) => new THREE.Vector2(p.x, Math.max(0, p.y)))
}

const PROFILE = sampleProfile(56)
const TOP = Math.max(...PROFILE.map((p) => p.y))
/** Ungefähre Mitte des Querschnitts – dort liegt der Marzipankern. */
const CORE = new THREE.Vector2(-0.008, 0.036 * HEIGHT)

/** Puderzucker oben, goldbraune Kruste an den Flanken, dunkler am Boden. */
function coatColor(y: number, noise: number, out: THREE.Color): THREE.Color {
  const h = y / TOP
  const sugar = THREE.MathUtils.smoothstep(h + (noise - 0.5) * 0.32, 0.32, 0.58)
  out.copy(CRUST).lerp(CRUST_DARK, 1 - THREE.MathUtils.smoothstep(h, 0.02, 0.16))
  return out.lerp(SUGAR, sugar)
}

/** Nach außen zeigende Normale des Profils an Punkt i (in z/y). */
function profileNormal(i: number): THREE.Vector2 {
  const a = PROFILE[(i - 1 + PROFILE.length) % PROFILE.length]
  const b = PROFILE[(i + 1) % PROFILE.length]
  const n = new THREE.Vector2(b.y - a.y, -(b.x - a.x)).normalize()
  // Richtung prüfen: von der Mitte weg
  const p = PROFILE[i]
  if (n.dot(new THREE.Vector2(p.x - CORE.x, p.y - CORE.y)) < 0) n.negate()
  return n
}

/** Wie stark der Querschnitt an Stelle x geschrumpft ist (links rundet er sich ab). */
function taper(x: number): { z: number; y: number } {
  const u = THREE.MathUtils.clamp((x - LEFT) / TAPER, 0, 1)
  const s = Math.sqrt(1 - (1 - u) ** 2)
  return { z: 0.45 + 0.55 * s, y: s }
}

/** Der Laib: das Profil entlang x gezogen, mit leicht unregelmäßiger Oberfläche. */
function buildLoaf(): THREE.BufferGeometry {
  const rings = 30
  const m = PROFILE.length
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const color = new THREE.Color()
  for (let j = 0; j < rings; j++) {
    const x = LEFT + (CUT - LEFT) * (j / (rings - 1))
    const scale = taper(x)
    for (let i = 0; i < m; i++) {
      const p = PROFILE[i]
      const n = profileNormal(i)
      // Kleine Dellen, damit er nicht wie aus der Form aussieht (am Boden und an der Schnittkante keine)
      const bump = p.y > 0.004 && j < rings - 1 ? (hash(i * 53 + j, 3) - 0.5) * 0.004 : 0
      positions.push(x, (p.y + n.y * bump) * scale.y, (p.x + n.x * bump) * scale.z)
      coatColor(p.y, hash(i * 7 + j * 13, 1), color)
      colors.push(color.r, color.g, color.b)
    }
  }
  for (let j = 0; j < rings - 1; j++) {
    for (let i = 0; i < m; i++) {
      const a = j * m + i
      const b = j * m + ((i + 1) % m)
      const c = (j + 1) * m + i
      const d = (j + 1) * m + ((i + 1) % m)
      indices.push(a, c, b, b, c, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** Fläche in Form des Profils (in der xy-Ebene, zeigt nach +z), optional zur Mitte hin geschrumpft. */
function profileShape(shrink = 1, mirror = false): THREE.Shape {
  const points = PROFILE.map((p) => {
    const q = new THREE.Vector2(CORE.x + (p.x - CORE.x) * shrink, CORE.y + (p.y - CORE.y) * shrink)
    return new THREE.Vector2(mirror ? -q.x : q.x, q.y)
  })
  return new THREE.Shape(points)
}

/** Zucker- bzw. Krustenfarbe je Eckpunkt nach der Höhe (y). */
function paintByHeight(geometry: THREE.BufferGeometry, salt: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  const color = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    coatColor(position.getY(i), hash(i, salt), color)
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

function solidColor(geometry: THREE.BufferGeometry, paint: THREE.Color): THREE.BufferGeometry {
  const colors = new Float32Array(geometry.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 3) colors.set([paint.r, paint.g, paint.b], i)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

/** Liegt (z, y) innerhalb des (geschrumpften) Profils? */
function inside(point: THREE.Vector2, shrink: number): boolean {
  const poly = PROFILE.map((p) => new THREE.Vector2(CORE.x + (p.x - CORE.x) * shrink, CORE.y + (p.y - CORE.y) * shrink))
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

/**
 * Das Innere an einer Schnittfläche: Krume, der längliche Marzipankern und Rosinen, Zitronat,
 * Orangeat. Gezeichnet in der xy-Ebene bei z = `at`, Blick aus +z; `mirror` spiegelt x.
 */
function crumbDetails(b: Builder, at: number, salt: number, mirror: boolean): void {
  const sx = mirror ? -1 : 1
  b.box(sx * CORE.x, CORE.y, at + 0.0012, 0.05, 0.03, 0.002, MARZIPAN)
  b.sphere(sx * (CORE.x - 0.025), CORE.y, at + 0.0012, 0.009, 0.015, 0.001, MARZIPAN)
  b.sphere(sx * (CORE.x + 0.025), CORE.y, at + 0.0012, 0.009, 0.015, 0.001, MARZIPAN)
  let placed = 0
  for (let k = 0; k < 80 && placed < 16; k++) {
    const p = new THREE.Vector2(-0.07 + hash(k, salt) * 0.14, 0.006 + hash(k, salt + 1) * 0.08 * HEIGHT)
    if (!inside(p, 0.84)) continue
    if (Math.abs(p.x - CORE.x) < 0.038 && Math.abs(p.y - CORE.y) < 0.022) continue
    const kind = placed % 6
    const paint = kind === 4 ? PEEL : kind === 5 ? CITRON : RAISIN
    const size = kind < 4 ? 0.0048 + hash(k, salt + 2) * 0.0026 : 0.0042
    b.sphere(sx * p.x, p.y, at + 0.0015, size * (1.1 + hash(k, salt + 3) * 0.4), size, 0.0012, paint)
    placed++
  }
}

/**
 * `width`: Breite der Fensteröffnung. Der Stollen wird so groß, dass der Teller knapp hineinpasst –
 * nichts ragt über den Rahmen hinaus.
 */
export function createStollenWindow(width: number): StollenWindow {
  const scale = THREE.MathUtils.clamp((width * 0.86) / (2 * PLATE_HALF + 0.02), 0.8, 1.6)
  const { group: stollen, dispose: disposeStollen } = createStollen({ pick: true })

  // Der Teller (Oberkante y = 0) steht auf der Fensterbank, der Stollen liegt darauf.
  // Etwas größer als echt – sonst erkennt man ihn von der Straße aus nicht.
  stollen.scale.setScalar(scale)
  stollen.position.y = 0.016 * scale

  const group = new THREE.Group()
  group.add(stollen)

  // Unsichtbare, großzügige Trefferfläche: Von der Straße aus ist der Stollen nur ein paar
  // Pixel groß – antippen soll man ihn trotzdem.
  const plateWidth = 2 * PLATE_HALF * scale
  const hitGeometry = new THREE.BoxGeometry(plateWidth + 0.1, 0.5, 0.4)
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false })
  const hit = new THREE.Mesh(hitGeometry, hitMaterial)
  hit.position.set(0, 0.2, 0.05)
  group.add(hit)
  return {
    group,
    center: new THREE.Vector3(-0.02 * scale, 0.07 * scale, 0),
    width: plateWidth,
    dispose: () => {
      disposeStollen()
      hitGeometry.dispose()
      hitMaterial.dispose()
    },
  }
}

/**
 * Der angeschnittene Stollen auf seinem ovalen Teller, in Originalgröße (Teller gut 60 cm breit,
 * Unterkante des Tellers bei y = −0,016). `pick`: die kleine Spitzhacke aus dem Bergbau-Spiel
 * steckt in der Teigfalte; `rim`: Farbe des Tellerrands (sonst grün). Auch die Lebkuchenbude auf dem
 * Weihnachtsmarkt legt einen aus – dort mit rotem Rand.
 */
export function createStollen({ pick: withPick, rim = PLATE_RIM }: { pick: boolean; rim?: THREE.Color }): { group: THREE.Group; dispose(): void } {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  const geometries: THREE.BufferGeometry[] = []
  const stollen = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4) => {
    if (matrix) geometry.applyMatrix4(matrix)
    geometries.push(geometry)
    stollen.add(new THREE.Mesh(geometry, material))
  }

  // Der Laib
  add(buildLoaf())

  // Schnittfläche rechts: außen eine dünne Zucker-/Krustenkante, innen die Krume
  const cutFace = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(CUT, 0, 0)
  add(paintByHeight(new THREE.ShapeGeometry(profileShape(1, true), 6), 2), cutFace)
  add(solidColor(new THREE.ShapeGeometry(profileShape(0.9, true), 6), CRUMB_EDGE), cutFace.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0005)))
  add(solidColor(new THREE.ShapeGeometry(profileShape(0.84, true), 6), CRUMB), cutFace.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.001)))

  // Eine Scheibe steht aufrecht rechts daneben, die Schnittfläche zur Straße
  const sliceMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(CUT + 0.098, 0, 0.012),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, -0.22, 0)),
    new THREE.Vector3(1, 1, 1),
  )
  const sliceBody = new THREE.ExtrudeGeometry(profileShape(), { depth: SLICE_THICKNESS, bevelEnabled: false, curveSegments: 6 })
  sliceBody.translate(0, 0, -SLICE_THICKNESS / 2)
  add(paintByHeight(sliceBody, 4), sliceMatrix)
  const sliceFront = new THREE.Matrix4().makeTranslation(0, 0, SLICE_THICKNESS / 2)
  add(solidColor(new THREE.ShapeGeometry(profileShape(0.9), 6), CRUMB_EDGE), sliceMatrix.clone().multiply(sliceFront).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0005)))
  add(solidColor(new THREE.ShapeGeometry(profileShape(0.84), 6), CRUMB), sliceMatrix.clone().multiply(sliceFront).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.001)))

  const b = new Builder()
  // Ovaler Teller
  b.within(new THREE.Matrix4().makeScale(1, 1, PLATE_DEPTH / PLATE_HALF), () => {
    b.cylinder(0, -0.008, 0, PLATE_HALF, PLATE_HALF + 0.01, 0.016, 32, PLATE)
    b.within(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => b.torus(0, 0, 0, PLATE_HALF, 0.011, rim))
  })
  // Rosinen, Zitronat und Marzipan an beiden Schnittflächen
  b.within(cutFace, () => crumbDetails(b, 0.001, 11, true))
  b.within(sliceMatrix.clone().multiply(sliceFront), () => crumbDetails(b, 0.001, 23, false))
  // Ein paar Rosinen schauen an den Flanken aus dem Teig
  for (let k = 0; k < 16; k++) {
    const i = Math.floor(hash(k, 31) * PROFILE.length)
    const p = PROFILE[i]
    if (p.y < 0.008 || p.y / TOP > 0.62) continue
    const x = LEFT + TAPER * 0.8 + hash(k, 32) * (CUT - LEFT - TAPER * 0.8 - 0.02)
    const s = taper(x)
    const n = profileNormal(i)
    b.sphere(x, p.y * s.y + n.y * 0.002, p.x * s.z + n.x * 0.002, 0.009, 0.006, 0.006, RAISIN)
  }
  // Puderzuckerstaub auf dem Teller
  for (let k = 0; k < 14; k++) {
    const x = LEFT - 0.01 + hash(k, 41) * (CUT - LEFT + 0.2)
    const z = (hash(k, 42) - 0.5) * 0.14
    b.disc(x, 0.0012, z, 0.006 + hash(k, 43) * 0.008, SUGAR, { segments: 8, rotation: { x: -Math.PI / 2 } })
  }
  // Die kleine Spitzhacke steckt schräg in der Teigfalte
  if (withPick) addPick(b)
  add(b.batch.build('lit'))
  return {
    group: stollen,
    dispose: () => {
      for (const geometry of geometries) geometry.dispose()
      material.dispose()
    },
  }
}

function addPick(b: Builder): void {
  const pick = new THREE.Matrix4().compose(
    // Die Spitze der Hacke sitzt knapp unter der Oberkante der Teigfalte.
    new THREE.Vector3(LEFT + 0.17, TOP - 0.004, -0.03),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, 0.6)),
    new THREE.Vector3(1, 1, 1),
  )
  b.within(pick, () => {
    b.cylinder(0, 0.075, 0, 0.0075, 0.0065, 0.14, 6, WOOD)
    b.box(0, 0.006, 0, 0.024, 0.022, 0.02, IRON)
    b.cylinder(-0.042, -0.004, 0, 0.011, 0.003, 0.064, 6, IRON, { z: Math.PI / 2 + 0.35 })
    b.cylinder(0.042, -0.004, 0, 0.011, 0.004, 0.06, 6, IRON, { z: -Math.PI / 2 - 0.35 })
  })
}
