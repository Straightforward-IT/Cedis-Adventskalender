import * as THREE from 'three'
import { createRandom } from '../lib/rng.ts'
import { Builder } from './batch.ts'
import { col } from './palette.ts'
import { buildSquirrel } from './squirrel.ts'

/**
 * Eine Tüte Nüsse auf dem Markt: Zehn Eichhörnchen flitzen herbei, klettern aufeinander zu einer
 * Pyramide (4 – 3 – 2 – 1), wackeln, jubeln, purzeln herunter und sausen wieder davon.
 */
export interface SquirrelPyramid {
  group: THREE.Group
  readonly running: boolean
  start(seed: number): void
  update(dt: number): void
  dispose(): void
}

const ROWS = [4, 3, 2, 1] as const
const SCALE = 0.46
const STEP_X = 0.42
const STEP_Y = 0.5
/** Zeitplan: Klettern beginnt, Pyramide steht, sie purzelt, alle sind weg. */
export const PYRAMID = { climb: 2.7, ready: 5.6, tumble: 9.6, end: 13 }

export function createSquirrelPyramid(material: THREE.Material): SquirrelPyramid {
  const group = new THREE.Group()
  group.visible = false
  const geometry = buildSquirrel()

  // Die Tüte: rot-weiß gestreift, oben quellen Haselnüsse heraus, ein paar liegen davor.
  const b = new Builder()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    b.box(Math.cos(a) * 0.17, 0.2, Math.sin(a) * 0.17, 0.095, 0.4, 0.03, col(i % 2 ? '#c4463c' : '#fff6e6'), { y: -a + Math.PI / 2 })
  }
  const nut = (x: number, y: number, z: number, r = 0.055) => {
    b.sphere(x, y, z, r, r * 1.08, r, col('#a3672f'))
    b.sphere(x, y + r * 0.6, z, r * 0.75, r * 0.5, r * 0.75, col('#d9b27a'))
  }
  for (let i = 0; i < 12; i++) nut(Math.cos(i * 2.4) * 0.11 * Math.sqrt(i / 12) * 1.3, 0.4 + (i < 5 ? 0.05 : 0), Math.sin(i * 2.4) * 0.11 * Math.sqrt(i / 12) * 1.3)
  for (const [x, z] of [[0.3, 0.12], [0.36, -0.05], [-0.28, 0.2], [0.22, 0.3]] as const) nut(x, 0.055, z)
  const bagGeometry = b.batch.build('lit')
  const bag = new THREE.Mesh(bagGeometry, material)
  bag.position.set(1.25, 0, 0.55)
  group.add(bag)

  const members = ROWS.flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => ({ row, home: new THREE.Vector3((i - (count - 1) / 2) * STEP_X, row * STEP_Y, 0) })),
  ).map((spot, index) => {
    const root = new THREE.Group()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.scale.setScalar(SCALE)
    root.add(mesh)
    group.add(root)
    return { ...spot, index, root, mesh, enter: new THREE.Vector3(), wait: new THREE.Vector3(), leave: new THREE.Vector3(), delay: 0 }
  })

  let t = -1
  const from = new THREE.Vector3()
  /** Rennt in Sprüngen von a nach b (s = 0 … 1) und schaut dabei nach vorn. */
  const run = (member: (typeof members)[number], a: THREE.Vector3, target: THREE.Vector3, s: number, hops: number) => {
    const { root } = member
    root.position.lerpVectors(a, target, s)
    root.position.y += Math.abs(Math.sin(s * hops * Math.PI)) * 0.2
    root.rotation.set(0, Math.atan2(target.x - a.x, target.z - a.z), 0)
  }

  return {
    group,
    get running() {
      return t >= 0
    },
    start(seed) {
      const rnd = createRandom(seed)
      t = 0
      group.visible = true
      for (const member of members) {
        const side = member.index % 2 ? 1 : -1
        member.enter.set(side * rnd.range(4.5, 7), 0, rnd.range(-1.5, 2.2))
        member.leave.set(-side * rnd.range(5, 7.5), 0, rnd.range(-1.8, 2.4))
        member.delay = 0.3 + member.index * 0.09 + rnd.range(0, 0.15)
        // Die oberen Reihen warten erst seitlich vor der Pyramide.
        if (member.row === 0) member.wait.copy(member.home)
        else member.wait.set(side * (1.25 + (member.index % 3) * 0.34), 0, 0.15 + (member.index % 4) * 0.16)
      }
    },
    update(dt) {
      if (t < 0) return
      t += dt
      bag.scale.setScalar(THREE.MathUtils.smoothstep(t, 0, 0.35) * (1 - THREE.MathUtils.smoothstep(t, PYRAMID.end - 1, PYRAMID.end - 0.4)))
      const cheer = t > PYRAMID.ready && t < PYRAMID.tumble
      // Je länger sie steht, desto mehr wackelt die Pyramide.
      const wobble = cheer ? Math.sin(t * 5) * 0.03 * (1 + (t - PYRAMID.ready) * 0.75) : 0
      for (const member of members) {
        const { root, mesh, home, row, index } = member
        const climbAt = PYRAMID.climb + (index - ROWS[0]) * 0.45
        mesh.scale.set(SCALE, SCALE, SCALE)
        root.visible = true
        if (t < member.delay) root.visible = false
        else if (t < member.delay + 1.5) run(member, member.enter, member.wait, (t - member.delay) / 1.5, 6)
        else if (t < PYRAMID.tumble) {
          root.rotation.set(0, 0, 0)
          root.position.copy(row === 0 ? home : member.wait)
          if (row > 0 && t > climbAt) {
            const s = Math.min(1, (t - climbAt) / 0.5)
            root.position.lerpVectors(member.wait, home, THREE.MathUtils.smoothstep(s, 0, 1))
            root.position.y += Math.sin(s * Math.PI) * 0.55
            root.rotation.x = s < 1 ? s * Math.PI * 2 : 0
            // Beim Landen federn alle ein wenig ein.
            const since = t - climbAt - 0.5
            if (since > 0) mesh.scale.y = SCALE * (1 - Math.exp(-since * 9) * Math.cos(since * 24) * 0.16)
          } else if (row > 0) root.position.y += Math.max(0, Math.sin(t * 7 + index)) * 0.06
          root.position.x += wobble * row * 0.55
          root.rotation.z = -wobble * (row + 0.6)
          if (cheer) {
            root.rotation.y = Math.sin(t * 3 + index * 1.3) * 0.3
            if (row === 3) root.position.y += Math.abs(Math.sin(t * 5.2)) * 0.3
          }
        } else {
          // Purzeln: im Bogen herunter, dann ab in den Wald
          const s = (t - PYRAMID.tumble - (3 - row) * 0.09) / 0.7
          from.set(home.x * 2.6 + (index % 2 ? 0.4 : -0.4) * row, 0, 0.5 + row * 0.4)
          if (s < 1) {
            const u = Math.max(0, s)
            root.position.lerpVectors(home, from, u)
            root.position.y = home.y * (1 - u * u) + Math.sin(u * Math.PI) * 0.35
            root.rotation.set(u * Math.PI * 2 * (row > 0 ? 1 : 0), 0, 0)
          } else run(member, from, member.leave, Math.min(1, (s - 1) * 0.42), 7)
          const gone = THREE.MathUtils.smoothstep(t, PYRAMID.end - 0.7, PYRAMID.end)
          mesh.scale.setScalar(SCALE * (1 - gone))
        }
      }
      if (t > PYRAMID.end) {
        t = -1
        group.visible = false
      }
    },
    dispose() {
      geometry.dispose()
      bagGeometry.dispose()
    },
  }
}
