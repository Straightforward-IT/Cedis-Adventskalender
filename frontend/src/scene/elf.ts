import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col, shade } from './palette.ts'

/**
 * Zipfelmütze: eine weiche, runde Krempe und ein Zipfel, der sich nach oben verjüngt und zur
 * Seite (`tilt` < 0: nach +x, > 0: nach −x) umknickt – mit Bommel an der Spitze.
 */
export function addElfHat(
  b: Builder, x: number, y: number, z: number, felt: THREE.Color, shadow: THREE.Color, tilt = -0.45,
  bobble: THREE.Color = col('#e8b04a'),
): void {
  const white = col('#fff8ee')
  // Krempe: ein dicker, runder Wulst
  b.cylinder(x, y + 0.19, z, 0.26, 0.26, 0.1, 20, white)
  b.within(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y + 0.19, z), () => {
    b.torus(0, 0, 0, 0.265, 0.06, white)
  })

  // Zipfel aus mehreren Stücken entlang einer Kurve – unten gerade, oben umgeknickt
  const pieces = 6
  const length = 0.78
  const bend = -Math.sign(tilt || -1) * 1.25
  let px = x
  let py = y + 0.22
  let angle = -tilt * 0.25
  for (let i = 0; i < pieces; i++) {
    const t0 = i / pieces
    const t1 = (i + 1) / pieces
    const r0 = 0.255 * (1 - t0) ** 1.15 + 0.03 * t0
    const r1 = 0.255 * (1 - t1) ** 1.15 + 0.03 * t1
    const next = -tilt * 0.25 + bend * t1 ** 1.8
    const mid = (angle + next) / 2
    const step = length / pieces
    const dx = Math.sin(mid) * step
    const dy = Math.cos(mid) * step
    const paint: readonly [THREE.Color, THREE.Color] = i === 0 ? [shadow, felt] : [felt, felt]
    b.cylinder(px + dx / 2, py + dy / 2, z, r0, r1, step * 1.04, 16, paint, { z: -mid })
    // Rundes Gelenk, damit zwischen den Stücken keine Kante klafft
    if (i < pieces - 1) b.sphere(px + dx, py + dy, z, r1, r1, r1, felt)
    px += dx
    py += dy
    angle = next
  }
  b.sphere(px, py, z, 0.085, 0.085, 0.085, bobble)
}

/**
 * Easter Egg: der Wichtel aus Haus 9, der hinter der Hausecke hervorlugt.
 * Ursprung (0, 0, 0) liegt 0,4 m hinter der hinteren rechten Hausecke am Boden; der Kopf ragt nach rechts (+x)
 * um die Ecke und schaut zur Straße (+z). Was links von x = 0 liegt, verdeckt das Haus.
 */
export function buildPeekingElf(): THREE.BufferGeometry {
  const b = new Builder()
  const skin = col('#f6c9a3')
  const ear = col('#efb88f')
  const hat = col('#3f8a4f')
  const hatDark = col('#2f6d3d')
  const white = col('#fff8ee')
  const dark = col('#3a2418')

  const hx = 0.06
  const hy = 1.0

  // Kopf, Wange, Nase
  b.sphere(hx, hy, 0, 0.3, 0.29, 0.28, skin)
  b.sphere(hx + 0.17, hy - 0.08, 0.2, 0.06, 0.05, 0.03, col('#ec8f80'))
  b.sphere(hx + 0.06, hy - 0.03, 0.28, 0.055, 0.05, 0.05, col('#e88f73'))

  // Spitzes Ohr, schräg nach oben hinten
  b.cylinder(hx + 0.32, hy + 0.08, -0.04, 0.07, 0, 0.26, 8, ear, { z: -0.85, x: -0.25 })

  // Große, neugierige Augen
  for (const [x, z] of [[hx + 0.14, 0.22], [hx - 0.06, 0.25]] as const) {
    b.sphere(x, hy + 0.06, z, 0.075, 0.09, 0.05, white)
    b.sphere(x + 0.015, hy + 0.05, z + 0.035, 0.045, 0.055, 0.02, col('#5a8a4a'))
    b.sphere(x + 0.017, hy + 0.05, z + 0.05, 0.024, 0.03, 0.012, dark)
    // Glanzlicht – ohne wirkt der Blick leer
    b.sphere(x + 0.002, hy + 0.078, z + 0.058, 0.014, 0.014, 0.008, col('#ffffff'))
    // Hochgezogene Augenbraue: neugierig
    b.box(x, hy + 0.175, z - 0.01, 0.09, 0.022, 0.03, col('#b4562b'), { z: 0.12 })
  }
  // Verschmitztes Lächeln
  for (let i = 0; i <= 8; i++) {
    const dx = -0.06 + (i / 8) * 0.12
    b.sphere(hx + 0.08 + dx, hy - 0.13 + (dx / 0.06) ** 2 * 0.03 + dx * 0.15, 0.245, 0.012, 0.011, 0.01, col('#7a2e2a'))
  }

  // Mütze mit Krempe und goldenem Bommel, leicht zur Seite gekippt
  addElfHat(b, hx, hy, 0, hat, hatDark)

  // Körper im grünen Kittel – steht hinter dem Haus, nur die Schulter schaut hervor
  b.cylinder(-0.08, 0.36, 0, 0.26, 0.18, 0.72, 12, [hatDark, hat])
  b.cylinder(-0.08, 0.74, 0, 0.2, 0.2, 0.08, 12, white)

  // Finger, die sich an der hinteren Hauskante festhalten
  for (const y of [0.62, 0.7, 0.78]) b.sphere(0.03, y, 0.36, 0.045, 0.035, 0.05, skin)

  return b.batch.build('lit')
}

/** Kittel- und Mützenfarben der Wichtel, die am Glühweinstand anstehen. */
const ELF_OUTFITS = [
  ['#3f8a4f', '#2f6d3d'],
  ['#c4463c', '#95302a'],
  ['#3a6ea5', '#2a5282'],
  ['#d9a441', '#ad7f2c'],
] as const
/** Haar- und Augenfarben – jeder Wichtel sieht ein bisschen anders aus. */
const HAIR = ['#b4562b', '#6b4226', '#e0b54e', '#8a3a22'] as const
const IRIS = ['#5a8a4a', '#6b4a2e', '#4a78b0', '#7a5a2e'] as const

const SKIN = '#f6c9a3'
const WHITE = '#fff8ee'
const DARK = '#2e1c14'

/** Höhe des Halses (Drehpunkt des Kopfes) und Abstand der Kopfmitte darüber. */
export const NECK = 0.9
export const HEAD_ABOVE_NECK = 0.2
/** Schulter des rechten Arms (Drehpunkt beim Winken). */
const SHOULDER = new THREE.Vector3(0.18, 0.83, 0)

const wrap = (look: number, count: number) => ((look % count) + count) % count

/** Ein Punkt auf der Gesichtsfläche des Kopfes (Ellipsoid mit den Halbachsen 0,27 / 0,26 / 0,25). */
function onFace(x: number, y: number, lift = 0.004): number {
  return 0.25 * Math.sqrt(Math.max(0, 1 - (x / 0.27) ** 2 - (y / 0.26) ** 2)) + lift
}

/**
 * Kopf eines Wichtels um seine Mitte: Augen mit Iris und Glanzlicht, Augenbrauen, Stupsnase,
 * Bäckchen, ein Lächeln (je nach `look` anders), Haarbüschel und Mütze. Schaut nach +z.
 */
function addElfHead(b: Builder, look: number): void {
  const [felt, feltDark] = ELF_OUTFITS[wrap(look, ELF_OUTFITS.length)].map(col)
  const skin = col(SKIN)
  const hair = col(HAIR[wrap(look, HAIR.length)])

  b.sphere(0, 0, 0, 0.27, 0.26, 0.25, skin)
  // Ohren mit rosa Innenseite
  for (const side of [-1, 1]) {
    b.cylinder(side * 0.3, 0.06, -0.02, 0.06, 0, 0.24, 8, col('#efb88f'), { z: -side * 1.05 })
    b.cylinder(side * 0.29, 0.065, 0.005, 0.032, 0, 0.17, 6, col('#f2a7a0'), { z: -side * 1.05 })
  }
  // Augenbrauen: schmal, innen etwas angehoben – freundlich-neugierig
  const brow = shade(HAIR[wrap(look, HAIR.length)], -0.18)
  for (const side of [-1, 1]) {
    b.box(side * 0.098, 0.135, onFace(side * 0.098, 0.135, 0.004), 0.085, 0.016, 0.02, brow, { z: -side * 0.18, y: side * 0.25 })
    // Bäckchen: klein und zart
    b.sphere(side * 0.155, -0.07, onFace(side * 0.155, -0.07, -0.022), 0.045, 0.03, 0.025, col('#f4a39a'))
  }
  // Sommersprossen bei jedem zweiten Wichtel
  if (look % 2 === 1) {
    for (const side of [-1, 1]) {
      for (const [dx, dy] of [[0.02, 0.02], [0.05, 0], [0.035, -0.03]] as const) {
        const x = side * (0.11 + dx)
        const y = -0.03 + dy
        b.sphere(x, y, onFace(x, y), 0.007, 0.007, 0.004, col('#d39a78'))
      }
    }
  }
  b.sphere(0, -0.03, 0.255, 0.05, 0.044, 0.045, col('#ef9a80'))

  // Mund: eine flache Form, die der Wölbung des Gesichts folgt – geschlossenes Lächeln oder
  // fröhlich offen (ein „D“ mit Zunge, beim Dritten mit Zähnchen).
  const mood = wrap(look, 3)
  const mouthY = -0.125
  b.within(new THREE.Matrix4().makeRotationX(0.42).setPosition(0, mouthY, onFace(0, mouthY, 0.006)), () => {
    const half = { start: Math.PI, length: Math.PI, segments: 14 }
    if (mood === 0) {
      // Geschlossenes Lächeln: ein schmaler Bogen
      b.within(new THREE.Matrix4().makeScale(1, 0.55, 1), () => {
        b.disc(0, 0.012, 0, 0.06, col('#8a3a34'), half)
        b.disc(0, 0.032, 0.002, 0.06, skin, half)
      })
    } else {
      const width = mood === 2 ? 0.068 : 0.058
      b.within(new THREE.Matrix4().makeScale(1, 0.75, 1), () => {
        b.disc(0, 0, 0, width, col('#6a2326'), half)
        b.disc(0, -width * 0.62, 0.002, width * 0.55, col('#e8848c'), { start: 0, length: Math.PI, segments: 10 })
      })
      if (mood === 2) b.quad(0, -0.008, 0.003, width * 1.3, 0.016, col('#fffaf2'))
    }
  })

  // Haarbüschel unter der Mütze – an den Seiten und hinten, vorn eine kleine Strähne
  for (let i = 0; i < 7; i++) {
    const angle = Math.PI * 0.45 + (i / 6) * Math.PI * 1.1
    const x = Math.sin(angle) * 0.24
    const z = Math.cos(angle) * 0.22
    b.sphere(x, 0.12 - (i % 2) * 0.025, z, 0.06, 0.05, 0.055, hair)
  }
  b.sphere(-0.07, 0.16, 0.19, 0.05, 0.028, 0.035, hair)

  addElfHat(b, 0, 0, 0, felt, feltDark, look % 2 === 0 ? -0.45 : 0.45)
}

/** Höhe der Augenmitte über der Kopfmitte. */
const EYE_Y = 0.035

/**
 * Beide Augen um ihre gemeinsame Mitte (Kopfmitte + `EYE_Y`): Weiß, Iris, Pupille und zwei
 * Glanzlichter. Zum Blinzeln wird dieses Teil senkrecht zusammengedrückt.
 */
function addElfEyes(b: Builder, look: number): void {
  const iris = col(IRIS[wrap(look, IRIS.length)])
  for (const side of [-1, 1]) {
    const x = side * 0.092
    b.sphere(x, 0, 0.2, 0.068, 0.082, 0.05, col(WHITE))
    b.sphere(x + side * 0.004, -0.008, 0.236, 0.047, 0.056, 0.022, iris)
    b.sphere(x + side * 0.004, -0.01, 0.253, 0.026, 0.031, 0.012, col(DARK))
    b.sphere(x - 0.016, 0.018, 0.262, 0.015, 0.015, 0.008, col('#ffffff'))
    b.sphere(x + 0.02, -0.03, 0.259, 0.007, 0.007, 0.005, col('#ffffff'))
  }
}

/** Geschlossene Augen: zwei nach unten gebogene Wimpernstriche (nur beim Blinzeln zu sehen). */
function addElfClosedEyes(b: Builder): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const t = i / 4 - 0.5
      const x = side * 0.092 + t * 0.11
      const y = -0.012 - (t * t - 0.25) * 0.06
      b.sphere(x, y, onFace(x, y + EYE_Y, 0.004), 0.016, 0.008, 0.006, col(DARK))
    }
  }
}

/** Rechter Arm um die Schulter (Ursprung): hängt schräg nach vorn, die Hand vor dem Bauch. */
function addElfArm(b: Builder, look: number, side: number): void {
  const [felt] = ELF_OUTFITS[wrap(look, ELF_OUTFITS.length)].map(col)
  const sx = side * SHOULDER.x
  b.cylinder(side * 0.23 - sx, 0.68 - SHOULDER.y, 0.04, 0.06, 0.07, 0.34, 8, felt, { z: side * 0.35, x: -0.35 })
  b.cylinder(side * 0.268 - sx, 0.555 - SHOULDER.y, 0.115, 0.07, 0.07, 0.04, 8, col(WHITE), { z: side * 0.35, x: -0.35 })
  b.sphere(side * 0.27 - sx, 0.53 - SHOULDER.y, 0.13, 0.06, 0.055, 0.06, col(SKIN))
}

/** Körper ohne Kopf und – wenn `rightArm` fehlt – ohne rechten Arm. Ursprung am Boden. */
function addElfBody(b: Builder, look: number, rightArm: boolean): void {
  const [felt, feltDark] = ELF_OUTFITS[wrap(look, ELF_OUTFITS.length)].map(col)
  const white = col(WHITE)
  const boot = col('#5a3524')
  const legs = col('#e9e2d0')
  for (const side of [-1, 1]) {
    b.sphere(side * 0.11, 0.06, 0.05, 0.09, 0.07, 0.15, boot)
    b.cone(side * 0.11, 0.05, 0.2, 0.04, 0.12, 6, boot)
    b.sphere(side * 0.11, 0.17, 0.25, 0.025, 0.025, 0.025, col('#f2c14e'))
    b.cylinder(side * 0.1, 0.24, 0, 0.065, 0.07, 0.3, 8, legs)
    for (const y of [0.17, 0.27, 0.37]) b.cylinder(side * 0.1, y, 0, 0.071, 0.071, 0.035, 8, col('#c4463c'))
    b.cylinder(side * 0.1, 0.2, 0, 0.068, 0.068, 0.05, 8, felt)
  }
  b.cylinder(0, 0.6, 0, 0.3, 0.19, 0.5, 14, [feltDark, felt])
  b.cylinder(0, 0.53, 0, 0.255, 0.25, 0.07, 14, col('#3a2418'))
  b.box(0, 0.53, 0.25, 0.09, 0.07, 0.03, col('#f2c14e'))
  b.cylinder(0, 0.86, 0, 0.21, 0.21, 0.07, 14, white)
  for (const [y, z] of [[0.66, 0.232], [0.76, 0.212]] as const) b.sphere(0, y, z, 0.025, 0.025, 0.015, col('#f2c14e'))
  for (const side of rightArm ? [-1, 1] : [-1]) {
    b.within(new THREE.Matrix4().makeTranslation(side * SHOULDER.x, SHOULDER.y, SHOULDER.z), () => addElfArm(b, look, side))
  }
}

/**
 * Ein ganzer Wichtel, der aufrecht steht – z. B. als Kundschaft am Glühweinstand.
 * Ursprung am Boden zwischen den Füßen, er schaut nach +z. Etwa 1,7 m bis zum Mützenbommel.
 * `look` wählt Kittel, Mütze, Haare, Augenfarbe und Gesichtsausdruck. (Ohne Bewegung – für
 * bewegte Wichtel siehe `createElf`.)
 */
export function buildStandingElf(look = 0): THREE.BufferGeometry {
  const b = new Builder()
  addElfBody(b, look, true)
  b.within(new THREE.Matrix4().makeTranslation(0, NECK + HEAD_ABOVE_NECK, 0), () => addElfHead(b, look))
  b.within(new THREE.Matrix4().makeTranslation(0, NECK + HEAD_ABOVE_NECK + EYE_Y, 0), () => addElfEyes(b, look))
  return b.batch.build('lit')
}

interface ElfParts {
  body: THREE.BufferGeometry
  head: THREE.BufferGeometry
  eyes: THREE.BufferGeometry
  closed: THREE.BufferGeometry
  arm: THREE.BufferGeometry
}
const partsCache = new Map<number, ElfParts>()

function elfParts(look: number): ElfParts {
  let parts = partsCache.get(look)
  if (!parts) {
    const build = (add: (b: Builder) => void) => {
      const b = new Builder()
      add(b)
      return b.batch.build('lit')
    }
    const lift = new THREE.Matrix4().makeTranslation(0, HEAD_ABOVE_NECK, 0)
    parts = {
      body: build((b) => addElfBody(b, look, false)),
      head: build((b) => b.within(lift, () => addElfHead(b, look))),
      eyes: build((b) => addElfEyes(b, look)),
      closed: build((b) => addElfClosedEyes(b)),
      arm: build((b) => addElfArm(b, look, 1)),
    }
    for (const geometry of Object.values(parts)) geometry.userData.shared = true
    partsCache.set(look, parts)
  }
  return parts
}

export interface ElfRig {
  /** Ursprung am Boden zwischen den Füßen, schaut nach +z. */
  root: THREE.Group
  /** Der Kopf (Ursprung am Hals) – z. B. für eine rote Nase. */
  head: THREE.Group
  /** Winkt mit dem rechten Arm (z. B. wenn man vor seiner Bude steht). */
  waving: boolean
  /** Atmen, Blinzeln, Umschauen – und zum Betrachter schauen, wenn er nah genug ist. */
  update(time: number, viewer?: THREE.Vector3 | null): void
}

const viewerLocal = new THREE.Vector3()
const headWorld = new THREE.Vector3()

/**
 * Ein lebendiger Wichtel: Er atmet, blinzelt, schaut sich um, dreht den Kopf zum Betrachter,
 * wenn der vorbeikommt, und kann winken. Die Teile teilen sich je `look` eine Geometrie.
 */
export function createElf(look: number, material: THREE.Material, seed = look): ElfRig {
  const parts = elfParts(look)
  const root = new THREE.Group()
  const body = new THREE.Mesh(parts.body, material)
  root.add(body)
  const head = new THREE.Group()
  head.position.y = NECK
  const eyes = new THREE.Mesh(parts.eyes, material)
  const closed = new THREE.Mesh(parts.closed, material)
  eyes.position.y = closed.position.y = HEAD_ABOVE_NECK + EYE_Y
  closed.visible = false
  head.add(new THREE.Mesh(parts.head, material), eyes, closed)
  root.add(head)
  const shoulder = new THREE.Group()
  shoulder.position.copy(SHOULDER)
  shoulder.add(new THREE.Mesh(parts.arm, material))
  root.add(shoulder)

  // Jeder Wichtel hat seinen eigenen Takt.
  const phase = ((seed * 7.31) % 1) * 20 + seed * 1.7
  const blinkEvery = 3.2 + ((seed * 3.7) % 1) * 2.4
  let last = -1
  let yaw = 0
  let pitch = 0
  let raise = 0

  const rig: ElfRig = {
    root,
    head,
    waving: false,
    update(time, viewer) {
      const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, time - last))
      last = time
      const follow = 1 - Math.exp(-dt * 5)

      // Blinzeln – ab und zu doppelt
      const cycle = (time + phase) % blinkEvery
      const blinking = cycle < 0.12 || (seed % 3 === 0 && cycle > 0.3 && cycle < 0.4)
      eyes.visible = !blinking
      closed.visible = blinking

      // Atmen
      const breath = Math.sin(time * 1.7 + phase)
      body.scale.set(1 + breath * 0.008, 1 + breath * 0.012, 1 + breath * 0.008)
      head.position.y = NECK + breath * 0.008

      // Wohin der Kopf schaut: zum Betrachter, wenn er nah ist – sonst gemütlich umher.
      let targetYaw = Math.sin(time * 0.45 + phase) * 0.4 + Math.sin(time * 0.17 + phase * 2) * 0.2
      let targetPitch = Math.sin(time * 0.31 + phase) * 0.08
      if (viewer) {
        head.getWorldPosition(headWorld)
        if (headWorld.distanceTo(viewer) < 9) {
          viewerLocal.copy(viewer)
          root.worldToLocal(viewerLocal)
          viewerLocal.y -= NECK + HEAD_ABOVE_NECK
          if (viewerLocal.z > -0.5) {
            targetYaw = THREE.MathUtils.clamp(Math.atan2(viewerLocal.x, viewerLocal.z), -1.0, 1.0)
            targetPitch = THREE.MathUtils.clamp(-Math.atan2(viewerLocal.y, Math.hypot(viewerLocal.x, viewerLocal.z)), -0.35, 0.3)
          }
        }
      }
      yaw += (targetYaw - yaw) * follow
      pitch += (targetPitch - pitch) * follow
      head.rotation.set(pitch, yaw, Math.sin(time * 0.7 + phase) * 0.05, 'YXZ')

      // Winken: Arm hoch und hin und her
      raise += ((rig.waving ? 1 : 0) - raise) * (1 - Math.exp(-dt * 4))
      shoulder.rotation.z = raise * (2.3 + Math.sin(time * 9 + phase) * 0.35)
      shoulder.rotation.x = -raise * 0.3
    },
  }
  return rig
}
