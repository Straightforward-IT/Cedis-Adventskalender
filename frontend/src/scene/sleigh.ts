import * as THREE from 'three'
import { Builder } from './batch.ts'
import { addElfHat } from './elf.ts'
import { col } from './palette.ts'

/** Wo der Weihnachtsmann im Schlitten sitzt (relativ zum Schlitten). */
export const SANTA_SEAT = new THREE.Vector3(-0.15, 1.05, 0)

/**
 * Schlitten mit Sack und zwei Rentieren; fährt in +x-Richtung, Ursprung unter der Sitzbank.
 * Ohne `withReindeer` steht er geparkt da (auf dem Weihnachtsmarkt).
 */
export function buildSleigh(withReindeer = true): THREE.BufferGeometry {
  const b = new Builder()
  const red = col('#c8312b')
  const redDark = col('#9c2420')
  const gold = col('#e8b04a')
  const fur = col('#9a6a44')
  const furDark = col('#7d5233')
  const antler = col('#6b4129')
  const leather = col('#3a2418')

  // Kufen mit vorn eingerollter Spitze
  for (const z of [-0.42, 0.42]) {
    b.box(0, 0.06, z, 2.1, 0.07, 0.07, gold)
    b.cylinder(1.08, 0.24, z, 0.05, 0.05, 0.36, 8, gold, { z: 0.5 })
    b.sphere(1.2, 0.42, z, 0.08, 0.08, 0.08, gold)
    for (const x of [-0.6, 0.5]) b.box(x, 0.2, z, 0.06, 0.28, 0.06, gold)
  }
  // Wanne, hohe Rückenlehne, geschwungene Front
  b.box(0, 0.55, 0, 1.7, 0.5, 0.95, [redDark, red])
  b.box(-0.78, 0.95, 0, 0.18, 0.8, 0.95, [redDark, red])
  b.sphere(0.85, 0.6, 0, 0.18, 0.32, 0.47, red)
  b.box(0, 0.82, 0.48, 1.7, 0.06, 0.03, gold)
  b.box(0, 0.82, -0.48, 1.7, 0.06, 0.03, gold)
  // Geschenkesack hinten: dicker Bauch, oben zugebunden, aus der Öffnung schauen Geschenke heraus
  const sack = col('#8a5a2e')
  const sackDark = col('#6f4522')
  b.sphere(-0.5, 1.06, 0, 0.38, 0.34, 0.36, [sackDark, sack])
  b.sphere(-0.5, 1.3, 0, 0.25, 0.15, 0.24, sack)
  b.cylinder(-0.5, 1.43, 0, 0.1, 0.14, 0.12, 12, sack)
  b.within(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-0.5, 1.45, 0), () => b.torus(0, 0, 0, 0.11, 0.028, gold))
  b.cylinder(-0.5, 1.53, 0, 0.19, 0.1, 0.1, 12, sack)
  for (const [x, y, z, size, turn, tilt, paint] of [
    [-0.45, 1.63, 0.05, 0.17, 0.4, 0.18, '#3f8a4f'],
    [-0.58, 1.6, -0.06, 0.14, -0.3, -0.22, '#3f6fb5'],
  ] as const) {
    b.within(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn, tilt)).setPosition(x, y, z), () => {
      b.box(0, 0, 0, size, size, size, col(paint))
      b.box(0, 0, 0, size * 0.22, size + 0.006, size + 0.006, col('#c4463c'))
      b.box(0, 0, 0, size + 0.006, size + 0.006, size * 0.22, col('#c4463c'))
      for (const side of [-1, 1]) b.sphere(side * size * 0.15, size * 0.55, 0, size * 0.18, size * 0.1, size * 0.1, col('#c4463c'))
    })
  }

  if (!withReindeer) return b.batch.build('lit')

  // Zwei Rentiere im Galopp
  for (const [x, nose] of [[2.3, col('#5b3a26')], [3.6, col('#ff3b2f')]] as const) {
    b.sphere(x, 0.9, 0, 0.5, 0.26, 0.22, fur)
    b.cylinder(x + 0.42, 1.18, 0, 0.1, 0.08, 0.42, 8, fur, { z: -0.7 })
    b.sphere(x + 0.62, 1.38, 0, 0.17, 0.14, 0.13, fur)
    b.sphere(x + 0.78, 1.33, 0, 0.06, 0.06, 0.06, nose)
    for (const z of [-0.08, 0.08]) {
      b.cylinder(x + 0.58, 1.6, z, 0.025, 0.02, 0.36, 6, antler, { x: z * 3 })
      b.cylinder(x + 0.68, 1.68, z * 1.8, 0.02, 0.015, 0.2, 6, antler, { z: -0.8 })
    }
    // Beine weit gestreckt – vorn nach vorn, hinten nach hinten
    for (const z of [-0.12, 0.12]) {
      b.cylinder(x + 0.42, 0.62, z, 0.05, 0.04, 0.5, 6, furDark, { z: 0.7 })
      b.cylinder(x - 0.42, 0.62, z, 0.05, 0.04, 0.5, 6, furDark, { z: -0.7 })
    }
    b.sphere(x - 0.5, 0.98, 0, 0.07, 0.07, 0.07, col('#f3ead9'))
  }
  // Zügel
  b.box(1.85, 0.95, 0, 1.6, 0.03, 0.03, leather)
  b.box(2.95, 0.98, 0, 1.0, 0.03, 0.03, leather)
  return b.batch.build('lit')
}

/** Der Weihnachtsmann allein – Ursprung in der Körpermitte, damit er sich beim Fallen um sich selbst dreht. */
export function buildSanta(): THREE.BufferGeometry {
  const b = new Builder()
  const red = col('#d33b33')
  const redDark = col('#a62a24')
  const white = col('#fff8ee')
  const skin = col('#f6c9a3')
  const black = col('#2b211d')
  b.sphere(0, 0, 0, 0.42, 0.46, 0.38, [redDark, red])
  b.cylinder(0, -0.04, 0, 0.43, 0.43, 0.1, 16, black)
  b.box(0, -0.04, 0.42, 0.14, 0.12, 0.03, col('#e8b04a'))
  b.cylinder(0, 0.08, 0.36, 0.05, 0.05, 0.5, 8, white, { x: 0.3 })
  // Kopf mit Bart, Nase und Augen
  b.sphere(0, 0.62, 0.02, 0.22, 0.22, 0.2, skin)
  b.sphere(0, 0.5, 0.14, 0.22, 0.2, 0.14, white)
  b.sphere(0, 0.62, 0.2, 0.05, 0.045, 0.04, col('#e88f73'))
  for (const x of [-0.08, 0.08]) b.sphere(x, 0.7, 0.18, 0.025, 0.03, 0.02, black)
  // Mütze
  b.cylinder(0, 0.8, 0, 0.23, 0.23, 0.08, 14, white)
  b.cylinder(0.04, 1.0, 0, 0.2, 0.03, 0.4, 12, red, { z: -0.35 })
  b.sphere(0.16, 1.17, 0, 0.07, 0.07, 0.07, white)
  // Arme und Beine, alle von sich gestreckt – er purzelt
  for (const side of [-1, 1]) {
    b.cylinder(side * 0.5, 0.18, 0, 0.1, 0.09, 0.42, 8, red, { z: side * 1.0 })
    b.sphere(side * 0.7, 0.32, 0, 0.1, 0.1, 0.1, white)
    b.cylinder(side * 0.18, -0.5, 0, 0.11, 0.1, 0.4, 8, red, { z: side * 0.25 })
    b.sphere(side * 0.24, -0.74, 0.06, 0.12, 0.1, 0.16, black)
  }
  return b.batch.build('lit')
}

const UP = new THREE.Vector3(0, 1, 0)

/** Ein runder Stab (Ärmel, Bein) von a nach b, an beiden Enden abgerundet. */
function limb(b: Builder, a: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, color: THREE.Color): void {
  const direction = to.clone().sub(a)
  const length = direction.length()
  const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
  const middle = a.clone().add(to).multiplyScalar(0.5)
  b.cylinder(middle.x, middle.y, middle.z, r1, r0, length, 12, color, { x: rotation.x, y: rotation.y, z: rotation.z })
  b.sphere(a.x, a.y, a.z, r0, r0, r0, color)
}

/** Ein weißer Fellring um eine Achse (Bündchen an Ärmel und Stiefel). */
function cuff(b: Builder, at: THREE.Vector3, along: THREE.Vector3, radius: number, tube: number): void {
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), along.clone().normalize())
  b.within(new THREE.Matrix4().compose(at, quaternion, new THREE.Vector3(1, 1, 1)), () => b.torus(0, 0, 0, radius, tube, col('#fff8ee')))
}

/** Kopfmitte des stehenden Weihnachtsmanns über seiner Bauchmitte (siehe `buildStandingSanta`). */
export const SANTA_HEAD_Y = 0.66

export interface StandingSantaOptions {
  /**
   * Die klassischen weißen Haare an Seiten und Hinterkopf, Wuschelbart und Schnurrbart.
   * Ohne sie ist der Kopf kahl – dann trägt er die Frisur aus dem Barbershop (Haus 20).
   */
  classicHair?: boolean
  /** Zipfelmütze auf dem Kopf, in der linken Hand (damit man die Frisur sieht) oder gar nicht. */
  hat?: 'head' | 'hand' | 'none'
  /** Stehend auf der Bühne oder sitzend im Barbierstuhl. Oberkörper, Arme und Kopf bleiben gleich. */
  pose?: 'standing' | 'sitting'
}

/**
 * Der Weihnachtsmann, wie er auf dem Markt auf seiner Bühne steht und winkt – in der Machart der
 * Wichtel: rundes Gesicht mit Brille und Glanz in den Augen, dicker Wuschelbart, Zipfelmütze,
 * Mantel mit Fellbesatz, Fäustlinge und Stiefel. Ursprung in der Bauchmitte (wie `buildSanta`),
 * die Füße stehen 0,86 m darunter; er schaut nach +z.
 */
export function buildStandingSanta({ classicHair = true, hat = 'head', pose = 'standing' }: StandingSantaOptions = {}): THREE.BufferGeometry {
  const b = new Builder()
  const red = col('#d33b33')
  const redDark = col('#a62a24')
  const fur = col('#fff8ee')
  const skin = col('#f6c9a3')
  const black = col('#2b211d')
  const mitten = col('#2f5d3a')
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

  // Beine und Stiefel mit Fellstulpen – stehend gerade, sitzend nach vorn angewinkelt
  for (const side of [-1, 1]) {
    if (pose === 'sitting') {
      const knee = v(side * 0.17, -0.42, 0.42)
      limb(b, v(side * 0.15, -0.36, 0.05), knee, 0.13, 0.12, redDark)
      b.sphere(knee.x, knee.y, knee.z, 0.12, 0.12, 0.12, redDark)
      limb(b, knee, v(side * 0.17, -0.78, 0.46), 0.12, 0.11, redDark)
      b.sphere(side * 0.17, -0.88, 0.52, 0.13, 0.08, 0.19, black)
      b.cylinder(side * 0.17, -0.85, 0.46, 0.12, 0.12, 0.12, 12, black)
      cuff(b, v(side * 0.17, -0.78, 0.46), v(0, 1, 0), 0.12, 0.05)
      continue
    }
    limb(b, v(side * 0.15, -0.38, 0), v(side * 0.16, -0.7, 0.02), 0.12, 0.11, redDark)
    b.sphere(side * 0.16, -0.79, 0.07, 0.13, 0.08, 0.19, black)
    b.cylinder(side * 0.16, -0.76, 0.0, 0.12, 0.12, 0.12, 12, black)
    cuff(b, v(side * 0.16, -0.69, 0.01), v(0, 1, 0), 0.12, 0.05)
  }

  // Mantel: runder Bauch, Saum und Knopfleiste aus Fell, Gürtel mit goldener Schnalle
  b.sphere(0, 0, 0, 0.42, 0.47, 0.39, [redDark, red])
  cuff(b, v(0, -0.36, 0), v(0, 1, 0), 0.27, 0.07)
  for (let i = 0; i <= 9; i++) {
    const y = -0.4 + i * 0.085
    const z = 0.39 * Math.sqrt(Math.max(0, 1 - (y / 0.47) ** 2)) + 0.01
    b.sphere(0, y, z, 0.065, 0.06, 0.04, fur)
  }
  b.cylinder(0, -0.06, 0, 0.428, 0.428, 0.1, 24, black)
  b.box(0, -0.06, 0.42, 0.16, 0.13, 0.03, col('#e8b04a'))
  b.box(0, -0.06, 0.436, 0.09, 0.06, 0.01, black)
  // Kragen aus Fell
  cuff(b, v(0, 0.4, 0.02), v(0, 1, 0.15), 0.2, 0.07)

  // Arme: links locker am Bauch, rechts erhoben zum Winken
  const shoulder = (side: number) => v(side * 0.33, 0.27, 0)
  const hands = [v(-0.5, -0.12, 0.16), v(0.62, 0.62, 0.08)]
  ;[-1, 1].forEach((side, index) => {
    const from = shoulder(side)
    const hand = hands[index]
    const direction = hand.clone().sub(from).normalize()
    const wrist = hand.clone().addScaledVector(direction, -0.1)
    limb(b, from, wrist, 0.12, 0.1, red)
    cuff(b, wrist, direction, 0.1, 0.045)
    b.sphere(hand.x, hand.y, hand.z, 0.095, 0.11, 0.085, mitten)
    // Daumen
    b.sphere(hand.x - side * 0.07, hand.y + 0.03, hand.z + 0.04, 0.04, 0.05, 0.04, mitten)
  })

  // Kopf
  const hy = SANTA_HEAD_Y
  b.sphere(0, hy, 0, 0.21, 0.21, 0.2, skin)
  // Weiße Haare an den Seiten und hinten
  if (classicHair) {
    for (const [x, y, z, r] of [[-0.17, 0.02, -0.04, 0.09], [0.17, 0.02, -0.04, 0.09], [0, 0.03, -0.13, 0.12]] as const) {
      b.sphere(x, hy + y, z, r, r, r, fur)
    }
  }
  // Augen mit Glanzpunkt, darüber buschige Brauen und eine kleine runde Brille
  for (const side of [-1, 1]) {
    const x = side * 0.075
    b.sphere(x, hy + 0.04, 0.17, 0.042, 0.05, 0.03, fur)
    b.sphere(x, hy + 0.035, 0.193, 0.026, 0.032, 0.012, col('#5a3a2a'))
    b.sphere(x, hy + 0.033, 0.203, 0.014, 0.018, 0.006, black)
    b.sphere(x - 0.01, hy + 0.05, 0.207, 0.008, 0.008, 0.004, col('#ffffff'))
    b.sphere(side * 0.085, hy + 0.11, 0.165, 0.055, 0.025, 0.03, fur)
    b.within(new THREE.Matrix4().makeTranslation(x, hy + 0.035, 0.21), () => b.torus(0, 0, 0, 0.05, 0.007, col('#c9a54a')))
    // Rote Bäckchen über dem Bart
    b.sphere(side * 0.12, hy - 0.03, 0.15, 0.05, 0.035, 0.03, col('#ef8f86'))
  }
  b.box(0, hy + 0.035, 0.212, 0.05, 0.008, 0.006, col('#c9a54a'))
  // Knollennase
  b.sphere(0, hy - 0.015, 0.21, 0.045, 0.04, 0.04, col('#ec9a82'))
  // Wuschelbart aus vielen Bällchen, Schnurrbart darüber
  if (classicHair) {
    for (const [x, y, z, r] of [
      [0, -0.12, 0.13, 0.17], [-0.12, -0.08, 0.1, 0.11], [0.12, -0.08, 0.1, 0.11],
      [0, -0.24, 0.13, 0.13], [-0.08, -0.2, 0.12, 0.1], [0.08, -0.2, 0.12, 0.1],
      [0, -0.33, 0.12, 0.08], [-0.16, -0.01, 0.07, 0.07], [0.16, -0.01, 0.07, 0.07],
    ] as const) {
      b.sphere(x, hy + y, z, r, r * 0.95, r * 0.8, fur)
    }
    for (const side of [-1, 1]) {
      b.within(new THREE.Matrix4().makeRotationZ(side * 0.35).setPosition(side * 0.055, hy - 0.06, 0.2), () => {
        b.sphere(0, 0, 0, 0.07, 0.032, 0.035, fur)
      })
    }
  }
  // Lächeln unter dem Schnurrbart
  b.sphere(0, hy - 0.1, 0.205, 0.035, 0.018, 0.012, col('#8a3a34'))

  // Zipfelmütze mit Fellkrempe und weißem Bommel – auf dem Kopf oder in der linken Hand
  if (hat === 'head') {
    b.within(new THREE.Matrix4().makeTranslation(0, hy, 0).multiply(new THREE.Matrix4().makeScale(0.82, 0.9, 0.82)), () => {
      addElfHat(b, 0, -0.04, 0, red, redDark, -0.5, fur)
    })
  } else if (hat === 'hand') {
    b.within(HAT_IN_HAND, () => addElfHat(b, 0, -0.19, 0, red, redDark, -0.5, fur))
  }
  return b.batch.build('lit')
}

/**
 * Die Mütze in der linken Hand: an der Krempe gehalten, umgedreht, der Zipfel baumelt nach
 * außen unten. Die Krempe (Ursprung von `addElfHat(…, −0,19, …)`) sitzt in der Faust.
 */
const HAT_IN_HAND = new THREE.Matrix4()
  .makeTranslation(-0.54, -0.2, 0.22)
  .multiply(new THREE.Matrix4().makeRotationZ(2.6))
  .multiply(new THREE.Matrix4().makeScale(0.55, 0.55, 0.55))

/** Schlitten samt Weihnachtsmann auf der Bank – fliegt in +x-Richtung. */
export function buildSleighWithSanta(material: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const santa = new THREE.Mesh(buildSanta(), material)
  santa.position.copy(SANTA_SEAT)
  santa.rotation.y = Math.PI / 2
  group.add(new THREE.Mesh(buildSleigh(), material), santa)
  return group
}
