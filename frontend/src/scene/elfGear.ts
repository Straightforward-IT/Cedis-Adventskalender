import * as THREE from 'three'
import { createRandom, hashSeed } from '../lib/rng.ts'
import { Builder } from './batch.ts'
import { HEAD_ABOVE_NECK, NECK } from './elf.ts'
import { buildMug } from './gluehweinStand.ts'
import { addGingerbreadHeart } from './marketStalls.ts'
import type { TimeUniform } from './materials.ts'
import { col } from './palette.ts'

/**
 * Was die Wichtel nach einem Einkauf auf dem Markt tragen: nach der Lokalrunde einen dampfenden
 * Becher und eine rote Nase, nach dem Lebkuchenherz ein Herz am roten Band um den Hals.
 */
export interface ElfGear {
  /** Becher und Herz – gehört an den Körper (Ursprung am Boden, wie beim Wichtel). */
  body: THREE.Group
  /** Rote Nase – gehört an den Kopf (Ursprung am Hals). */
  head: THREE.Group
  set(round: boolean, heart: boolean): void
}

type Spot = readonly [x: number, y: number, z: number]

export interface ElfGearOptions {
  /** Wo der Becher sitzt (Standard: linke Hand; null: hat schon einen oder keine Hand frei). */
  mug?: Spot | null
  nose?: Spot
  heart?: Spot
}

/** Der Wichtel, der um die Ecke lugt (`buildPeekingElf`), hat Kopf und Bauch woanders – und keine Hand frei. */
export const PEEKING_ELF_GEAR: ElfGearOptions = { mug: null, nose: [0.12, 0.965, 0.315], heart: [0.02, 0.58, 0.25] }

interface Parts { mug: THREE.BufferGeometry; steam: THREE.BufferGeometry; nose: THREE.BufferGeometry; heart: THREE.BufferGeometry }
let shared: Parts | null = null

function parts(): Parts {
  if (shared) return shared
  const nose = new Builder()
  nose.sphere(0, 0, 0, 0.066, 0.058, 0.055, col('#e2342c'))
  nose.sphere(-0.02, 0.022, 0.044, 0.016, 0.014, 0.01, col('#ffc9c0'))
  // Vom Glühwein glühen auch die Bäckchen.
  for (const side of [-1, 1]) nose.sphere(side * 0.15, -0.045, -0.055, 0.056, 0.04, 0.03, col('#f0695e'))

  const heart = new Builder()
  const size = 0.32
  const builders = { solid: heart, glow: new Builder(), halo: new Builder(), rnd: createRandom(hashSeed('wichtelherz')) }
  addGingerbreadHeart(builders, 0, 0, 0, size, false)
  // Das Band läuft über beide Schultern in den Nacken.
  const ribbon = col('#d2333b')
  for (const side of [-1, 1]) heart.box(side * 0.105, 0.17, -0.02, 0.022, 0.2, 0.014, ribbon, { z: -side * 0.5, x: -0.22 })

  // Dampf: ein paar Wölkchen, deren Weg der Shader aus der Zeit rechnet
  const steam = new THREE.BufferGeometry()
  const corners: number[] = []
  const seeds: number[] = []
  const puffs = 5
  for (let i = 0; i < puffs; i++) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      corners.push(x, y, 0)
      seeds.push(i / puffs)
    }
  }
  steam.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  steam.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))
  steam.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 0.5)

  shared = { mug: buildMug(), steam, nose: nose.batch.build('lit'), heart: heart.batch.build('lit') }
  for (const geometry of Object.values(shared)) geometry.userData.shared = true
  return shared
}

/** Weicher Dampf über einem Becher. */
export function createSteamMaterial(time: TimeUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aSeed;
      varying vec2 vCorner;
      varying float vAlpha;
      void main() {
        float phase = modelMatrix[3][0] * 0.7 + modelMatrix[3][2] * 0.4;
        float life = fract(uTime * 0.32 + aSeed + fract(phase));
        vec4 mv = modelViewMatrix * vec4(sin(life * 6.0 + aSeed * 40.0) * 0.03 * life, 0.02 + life * 0.42, 0.0, 1.0);
        mv.xy += position.xy * (0.035 + life * 0.09);
        vCorner = position.xy;
        vAlpha = sin(3.1416 * life) * 0.34;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vCorner;
      varying float vAlpha;
      void main() {
        float soft = max(0.0, 1.0 - dot(vCorner, vCorner));
        gl_FragColor = linearToOutputTexel(vec4(0.93, 0.93, 1.0, soft * soft * vAlpha));
      }
    `,
    transparent: true,
    depthWrite: false,
  })
}

/** Ohne `steam` dampft der Becher nicht (und es gibt keinen – z. B. für den Wichtel an der Hausecke). */
export function createElfGear(material: THREE.Material, steam: THREE.Material | null, options: ElfGearOptions = {}): ElfGear {
  const { mug, steam: puffs, nose, heart } = parts()
  const body = new THREE.Group()
  const head = new THREE.Group()
  const roundParts: THREE.Object3D[] = []

  const mugAt = options.mug === undefined ? ([-0.28, 0.47, 0.2] as const) : options.mug
  if (mugAt) {
    const cup = new THREE.Group()
    cup.position.set(...mugAt)
    cup.scale.setScalar(1.25)
    cup.add(new THREE.Mesh(mug, material))
    if (steam) {
      const mesh = new THREE.Mesh(puffs, steam)
      mesh.position.y = 0.14
      mesh.renderOrder = 2
      cup.add(mesh)
    }
    body.add(cup)
    roundParts.push(cup)
  }
  const red = new THREE.Mesh(nose, material)
  red.position.set(...(options.nose ?? [0, HEAD_ABOVE_NECK - 0.03, 0.268]))
  head.add(red)
  roundParts.push(red)

  const cookie = new THREE.Mesh(heart, material)
  cookie.position.set(...(options.heart ?? [0, 0.66, 0.262]))
  cookie.rotation.x = -0.1
  body.add(cookie)

  const set = (round: boolean, wearsHeart: boolean) => {
    for (const part of roundParts) part.visible = round
    cookie.visible = wearsHeart
  }
  set(false, false)
  return { body, head, set }
}

/** Ausstattung für einen Wichtel ohne bewegliche Teile (`buildStandingElf`): alles hängt an seinem Mesh. */
export function dressStandingElf(mesh: THREE.Object3D, material: THREE.Material, steam: THREE.Material | null): ElfGear {
  const gear = createElfGear(material, steam)
  gear.head.position.y = NECK
  mesh.add(gear.body, gear.head)
  return gear
}
