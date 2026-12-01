import * as THREE from 'three'

const FONT = '"Fredoka Variable", "Fredoka", ui-rounded, system-ui, sans-serif'
/** So hoch ist ein Namensschild in der Nähe (Meter); weiter weg wächst es etwas mit. */
const TAG_HEIGHT = 0.3
/** Weiter weg zeigt sich kein Schild – sonst wimmelt es auf der Straße. */
const MAX_DISTANCE = 32

interface Tag {
  name: string
  sprite: THREE.Sprite
  texture: THREE.CanvasTexture
  /** Wie weit über dem Ursprung des Tiers das Schild schwebt. */
  lift: number | null
}

/** Ein Schild wie in der Nahaufnahme: cremefarben, roter Rand, Pfote und Name. */
function paintTag(name: string): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')!
  const height = 112
  context.font = `700 60px ${FONT}`
  const label = `🐾 ${name}`
  const width = Math.ceil(context.measureText(label).width) + 72
  canvas.width = width
  canvas.height = height
  context.font = `700 60px ${FONT}`
  context.fillStyle = '#c2483c'
  context.beginPath()
  context.roundRect(0, 0, width, height, 34)
  context.fill()
  context.fillStyle = '#fbf3e4'
  context.beginPath()
  context.roundRect(7, 7, width - 14, height - 14, 28)
  context.fill()
  context.fillStyle = '#4b332b'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(label, width / 2, height / 2 + 4)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, aspect: width / height }
}

const position = new THREE.Vector3()
const box = new THREE.Box3()
const part = new THREE.Box3()

/** Wie weit reicht das Sichtbare des Tiers nach oben? (Unsichtbare Tippflächen zählen nicht.) */
function visibleTop(object: THREE.Object3D): number {
  box.makeEmpty()
  object.updateWorldMatrix(true, true)
  object.traverseVisible((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const material = mesh.material as THREE.Material | THREE.Material[]
    if (!Array.isArray(material) && !material.visible) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    part.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld)
    box.union(part)
  })
  return box.isEmpty() ? object.getWorldPosition(new THREE.Vector3()).y + 0.5 : box.max.y
}

/**
 * Namensschilder über Tieren, denen der Besucher einen Namen gegeben hat. Sie schweben über dem
 * Tier, folgen ihm, wenn es sich bewegt, und zeigen sich nur in der Nähe.
 */
export class NameTags {
  private readonly group = new THREE.Group()
  private readonly tags = new Map<string, Tag>()
  private names: Record<string, string> = {}

  constructor(scene: THREE.Scene) {
    this.group.name = 'Namensschilder'
    scene.add(this.group)
  }

  /** Die Namen aus dem Fortschritt (Tier → Name; leer = kein Schild). */
  setNames(names: Record<string, string>): void {
    this.names = names
    for (const [id, tag] of this.tags) {
      if ((names[id] ?? '').trim() !== tag.name) this.remove(id)
    }
  }

  /** Jedes Bild: Schilder über die benennbaren Tiere setzen, die gerade da sind. */
  /** `lift`: so weit über dem Tier schwebt das Schild (sonst wird das Sichtbare ausgemessen). */
  update(animals: readonly { id: string; object: THREE.Object3D; lift?: number }[], camera: THREE.Camera): void {
    const present = new Set<string>()
    for (const { id, object, lift } of animals) {
      const name = (this.names[id] ?? '').trim()
      if (!name) continue
      present.add(id)
      let tag = this.tags.get(id)
      if (!tag) {
        const { texture, aspect } = paintTag(name)
        // Immer obenauf – sonst verschwände das Schild halb hinter einem Budenschild oder Zweig.
        const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false })
        const sprite = new THREE.Sprite(material)
        sprite.renderOrder = 10
        sprite.userData.aspect = aspect
        this.group.add(sprite)
        tag = { name, sprite, texture, lift: null }
        this.tags.set(id, tag)
      }
      object.getWorldPosition(position)
      if (tag.lift === null) {
        // Einmal ausmessen, wie hoch das Tier ist – darüber schwebt das Schild.
        tag.lift = lift ?? Math.max(0.25, visibleTop(object) - position.y) + 0.1
      }
      position.y += tag.lift
      const distance = camera.position.distanceTo(position)
      tag.sprite.visible = distance < MAX_DISTANCE
      const height = Math.max(TAG_HEIGHT, distance * 0.028)
      tag.sprite.position.copy(position)
      tag.sprite.position.y += height / 2
      tag.sprite.scale.set(height * (tag.sprite.userData.aspect as number), height, 1)
    }
    for (const [id, tag] of this.tags) if (!present.has(id)) tag.sprite.visible = false
  }

  private remove(id: string): void {
    const tag = this.tags.get(id)
    if (!tag) return
    this.group.remove(tag.sprite)
    tag.texture.dispose()
    tag.sprite.material.dispose()
    this.tags.delete(id)
  }

  dispose(): void {
    for (const id of [...this.tags.keys()]) this.remove(id)
    this.group.removeFromParent()
  }
}
