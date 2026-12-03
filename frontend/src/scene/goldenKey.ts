import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/*
 * Der legendäre Zuckerstangen-Schlüssel: Das Mega-Hörnchen in Haus 21 lässt ihn fallen,
 * am 24. schließt er das Tor zum Weihnachtsbaum auf.
 *
 * Ein Schlüssel aus Gold: Der Griff ist ein Ring mit Schneeflocke und Rubin, Perlen rundherum
 * und einem Stechpalmenzweig obendrauf. Am Hals eine rote Schleife, um den Schaft windet sich
 * ein rotes Zuckerstangen-Band, unten der gezackte Bart.
 *
 * Lokale Lage: Der Schaft zeigt entlang +x, der Griff liegt in der xy-Ebene (Vorderseite +z).
 * Der Ursprung liegt etwa in der Mitte – so dreht er sich schön um sich selbst.
 */

/** Gesamtlänge vom Griff bis zur Spitze. */
export const KEY_LENGTH = 2.5
/** Spitze und Griffmitte in lokalen Koordinaten. */
export const KEY_TIP = new THREE.Vector3(1.28, 0, 0)
export const KEY_BOW = new THREE.Vector3(-0.78, 0, 0)

export interface GoldenKey {
  group: THREE.Group
  /** Der Rubin – leuchtet beim Aufschließen auf. */
  gem: THREE.MeshStandardMaterial
  dispose(): void
}

export function createGoldenKey(): GoldenKey {
  const group = new THREE.Group()
  group.name = 'golden-key'
  const geometries: THREE.BufferGeometry[] = []
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, place?: (mesh: THREE.Mesh) => void) => {
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    place?.(mesh)
    group.add(mesh)
    return mesh
  }

  const gold = new THREE.MeshStandardMaterial({ color: '#ffc83a', metalness: 1, roughness: 0.24 })
  const brightGold = new THREE.MeshStandardMaterial({ color: '#ffe27a', metalness: 1, roughness: 0.14 })
  const gem = new THREE.MeshStandardMaterial({ color: '#d0102c', metalness: 0.3, roughness: 0.08, emissive: '#5a0010', flatShading: true })
  const candy = new THREE.MeshStandardMaterial({ color: '#d8233a', metalness: 0.15, roughness: 0.35 })
  const ribbon = new THREE.MeshStandardMaterial({ color: '#c4222f', metalness: 0.05, roughness: 0.55, side: THREE.DoubleSide })
  const holly = new THREE.MeshStandardMaterial({ color: '#2f8a4c', metalness: 0.1, roughness: 0.45, side: THREE.DoubleSide })
  const berry = new THREE.MeshStandardMaterial({ color: '#e0283a', metalness: 0.1, roughness: 0.2 })
  const materials = [gold, brightGold, gem, candy, ribbon, holly, berry]

  const bx = KEY_BOW.x

  // ---- Griff: Ring, Schneeflocke, Rubin, Perlen
  add(new THREE.TorusGeometry(0.46, 0.085, 24, 72), gold, (m) => m.position.set(bx, 0, 0))
  add(new THREE.TorusGeometry(0.2, 0.032, 12, 48), brightGold, (m) => m.position.set(bx, 0, 0))
  for (let i = 0; i < 3; i++) {
    add(new THREE.BoxGeometry(0.82, 0.045, 0.05), brightGold, (m) => {
      m.position.set(bx, 0, 0)
      m.rotation.z = (i * Math.PI) / 3
    })
  }
  // Kleine Verästelungen an jedem Strahl der Schneeflocke
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    for (const turn of [-1, 1]) {
      add(new THREE.BoxGeometry(0.12, 0.03, 0.04), brightGold, (m) => {
        m.position.set(bx + Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0)
        m.rotation.z = a + turn * 0.8
        m.translateX(0.04)
      })
    }
  }
  add(new THREE.IcosahedronGeometry(0.12, 0), gem, (m) => {
    m.position.set(bx, 0, 0.03)
    m.scale.set(1, 1, 0.7)
  })
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    // Oben sitzt der Stechpalmenzweig – dort keine Perlen.
    if (Math.abs(a - Math.PI / 2) < 0.45) continue
    add(new THREE.SphereGeometry(0.05, 16, 12), brightGold, (m) => m.position.set(bx + Math.cos(a) * 0.575, Math.sin(a) * 0.575, 0))
  }

  // ---- Stechpalme oben auf dem Griff
  const leaf = new THREE.Shape()
  leaf.moveTo(0, 0)
  leaf.bezierCurveTo(0.08, 0.06, 0.2, 0.08, 0.32, 0)
  leaf.bezierCurveTo(0.2, -0.08, 0.08, -0.06, 0, 0)
  const leafGeometry = new THREE.ExtrudeGeometry(leaf, { depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 })
  geometries.push(leafGeometry)
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(leafGeometry, holly)
    mesh.position.set(bx + side * 0.04, 0.6, 0.02)
    mesh.rotation.z = side > 0 ? 0.45 : Math.PI - 0.45
    group.add(mesh)
  }
  for (const [dx, dy] of [[-0.06, 0.6], [0.06, 0.6], [0, 0.68]]) {
    add(new THREE.SphereGeometry(0.055, 16, 12), berry, (m) => m.position.set(bx + dx, dy, 0.07))
  }

  // ---- Hals: zwei Ringe und eine Kugel
  for (const x of [-0.26, -0.12]) {
    add(new THREE.TorusGeometry(0.1, 0.035, 12, 32), brightGold, (m) => {
      m.position.set(x, 0, 0)
      m.rotation.y = Math.PI / 2
    })
  }
  add(new THREE.SphereGeometry(0.105, 24, 16), gold, (m) => m.position.set(-0.19, 0, 0))

  // ---- Rote Schleife am Hals
  for (const side of [-1, 1]) {
    add(new THREE.TorusGeometry(0.1, 0.03, 10, 28), ribbon, (m) => {
      m.position.set(-0.19 + side * 0.11, 0.1, 0.1)
      m.scale.set(1.2, 0.7, 1)
      m.rotation.z = side * 0.5
    })
    add(new THREE.BoxGeometry(0.05, 0.22, 0.02), ribbon, (m) => {
      m.position.set(-0.19 + side * 0.06, -0.06, 0.1)
      m.rotation.z = side * 0.35
    })
  }
  add(new THREE.SphereGeometry(0.045, 12, 10), ribbon, (m) => m.position.set(-0.19, 0.08, 0.12))

  // ---- Schaft mit Zuckerstangen-Band
  const shaftStart = -0.04
  const shaftEnd = KEY_TIP.x - 0.05
  add(new THREE.CylinderGeometry(0.075, 0.075, shaftEnd - shaftStart, 32), gold, (m) => {
    m.position.set((shaftStart + shaftEnd) / 2, 0, 0)
    m.rotation.z = Math.PI / 2
  })
  const turns = 6
  const helix = new THREE.CatmullRomCurve3(
    Array.from({ length: turns * 16 + 1 }, (_, i) => {
      const t = i / (turns * 16)
      const a = t * turns * Math.PI * 2
      return new THREE.Vector3(0.02 + t * 0.64, Math.cos(a) * 0.078, Math.sin(a) * 0.078)
    }),
  )
  add(new THREE.TubeGeometry(helix, turns * 40, 0.024, 8, false), candy)
  add(new THREE.TorusGeometry(0.085, 0.025, 10, 32), brightGold, (m) => {
    m.position.set(0.7, 0, 0)
    m.rotation.y = Math.PI / 2
  })
  add(new THREE.SphereGeometry(0.09, 24, 16), brightGold, (m) => m.position.copy(KEY_TIP))

  // ---- Bart: gezackt, mit kleinem Sternloch
  const bit = new THREE.Shape()
  const b0 = 0.74
  bit.moveTo(b0, -0.04)
  bit.lineTo(b0, -0.44)
  bit.lineTo(b0 + 0.1, -0.44)
  bit.lineTo(b0 + 0.1, -0.34)
  bit.lineTo(b0 + 0.2, -0.34)
  bit.lineTo(b0 + 0.2, -0.48)
  bit.lineTo(b0 + 0.3, -0.48)
  bit.lineTo(b0 + 0.3, -0.3)
  bit.lineTo(b0 + 0.4, -0.3)
  bit.lineTo(b0 + 0.4, -0.04)
  bit.closePath()
  const hole = new THREE.Path()
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const r = i % 2 ? 0.035 : 0.075
    const x = b0 + 0.2 + Math.cos(a) * r
    const y = -0.19 + Math.sin(a) * r
    if (i === 0) hole.moveTo(x, y)
    else hole.lineTo(x, y)
  }
  bit.holes.push(hole)
  add(new THREE.ExtrudeGeometry(bit, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), gold, (m) => {
    m.position.z = -0.025
  })

  return {
    group,
    gem,
    dispose() {
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) material.dispose()
    },
  }
}

/** Ein weiches Studiolicht als Spiegelung – ohne das sieht Metall stumpf und schwarz aus. */
export function createKeyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const texture = pmrem.fromScene(room, 0.04).texture
  room.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose()
      ;(object.material as THREE.Material).dispose()
    }
  })
  pmrem.dispose()
  return texture
}

/** Ziehen dreht den Schlüssel; losgelassen dreht er mit Schwung weiter und dann gemächlich allein. */
export class KeySpin {
  yaw = 0.5
  pitch = 0.2
  private vyaw = 0
  private vpitch = 0
  private dragging: { id: number; x: number; y: number; t: number } | null = null
  /** Sekunden seit dem letzten Anfassen – danach dreht er sich von selbst. */
  private idle = 9

  private readonly autoSpeed: number

  constructor(autoSpeed = 0.55) {
    this.autoSpeed = autoSpeed
  }

  down(id: number, x: number, y: number): void {
    this.dragging = { id, x, y, t: performance.now() }
    this.vyaw = 0
    this.vpitch = 0
  }

  move(id: number, x: number, y: number): void {
    const d = this.dragging
    if (!d || d.id !== id) return
    const now = performance.now()
    const dt = Math.max(1, now - d.t) / 1000
    const dyaw = (x - d.x) * 0.012
    const dpitch = (y - d.y) * 0.012
    this.yaw += dyaw
    this.pitch = THREE.MathUtils.clamp(this.pitch + dpitch, -1.3, 1.3)
    this.vyaw = dyaw / dt
    this.vpitch = dpitch / dt
    this.dragging = { id, x, y, t: now }
  }

  up(id: number): void {
    if (this.dragging?.id !== id) return
    this.dragging = null
    this.idle = 0
  }

  get held(): boolean {
    return this.dragging !== null
  }

  step(dt: number): void {
    if (this.dragging) return
    this.idle += dt
    this.yaw += this.vyaw * dt
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.vpitch * dt, -1.3, 1.3)
    const damping = Math.exp(-2.6 * dt)
    this.vyaw *= damping
    this.vpitch *= damping
    if (this.idle > 1.2) {
      // Sanft zurück in eine schöne Schräglage, dann langsam weiterdrehen.
      this.yaw += this.autoSpeed * dt * Math.min(1, (this.idle - 1.2) / 1.5)
      this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 1.2)
    }
  }

  apply(object: THREE.Object3D): void {
    object.rotation.set(this.pitch, this.yaw, 0, 'XYZ')
  }
}
