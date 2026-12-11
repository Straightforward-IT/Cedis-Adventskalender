import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col, SNOW } from './palette.ts'

/**
 * Der Briefkasten vom Weihnachts-Postschalter (Haus 18): ein roter Kasten auf einem Holzpfosten
 * am Gehweg. Solange das Spiel offen ist, quellen Briefe aus der Klappe und die Fahne ist unten.
 * Nach dem Lösen steht die Fahne oben, ab und zu flattert ein Brief Richtung Nordpol davon, und
 * vorn am Pfosten hängt der letzte Wunschzettel mit dem Stempel „Erledigt“.
 * Ursprung: Fuß des Pfostens auf dem Boden, die Klappe zeigt nach +z (zur Straße).
 */
export interface Mailbox {
  group: THREE.Group
  /** Wohin die Kamera beim Heranholen schaut (lokal in `group`): mitten auf den Wunschzettel. */
  center: THREE.Vector3
  setDone(done: boolean): void
  update(time: number): void
  dispose(): void
}

const RED = col('#c23a33')
const RED_DARK = col('#8f2622')
const WOOD = col('#7a4f2e')
const WOOD_DARK = col('#5a3820')
const BRASS = col('#e0b44c')
const PAPER = col('#fbf6ea')
const PAPER_SHADE = col('#e6dccb')
const FLAG = col('#f2c14e')

const POST_HEIGHT = 0.92
const BOX_WIDTH = 0.28
const BOX_LENGTH = 0.5
const BOX_HEIGHT = 0.18
const ROOF = BOX_WIDTH / 2
const BOX_Y = POST_HEIGHT + 0.02
const FRONT_Z = BOX_LENGTH / 2
const NOTE_WIDTH = 0.26
const NOTE_HEIGHT = 0.43
const NOTE_Y = 0.6
const FLY_PERIOD = 7

/** Der Wunschzettel als Bild: Kinderschrift auf Linienpapier, darüber der rote Erledigt-Stempel. */
function drawNote(lines: readonly string[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 520
  canvas.height = 860
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fffaf0'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.strokeStyle = '#c4d5ea'
  g.lineWidth = 2
  for (let y = 92; y < canvas.height; y += 40) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(canvas.width, y)
    g.stroke()
  }
  g.strokeStyle = '#e8a0a0'
  g.beginPath()
  g.moveTo(44, 0)
  g.lineTo(44, canvas.height)
  g.stroke()

  g.fillStyle = '#22427a'
  g.font = '500 27px "Fredoka Variable", "Fredoka", ui-rounded, sans-serif'
  g.textBaseline = 'alphabetic'
  let y = 84
  const maxWidth = canvas.width - 80
  for (const [index, line] of lines.entries()) {
    const words = line.split(' ')
    let current = ''
    const flush = (text: string, right = false) => {
      if (y > canvas.height - 200) return
      g.fillText(text, right ? canvas.width - 40 - g.measureText(text).width : 58, y)
      y += 40
    }
    for (const word of words) {
      const next = current ? `${current} ${word}` : word
      if (g.measureText(next).width > maxWidth && current) {
        flush(current)
        current = word
      } else current = next
    }
    if (current) flush(current, index === lines.length - 1)
  }

  // Der Stempel vom Postschalter.
  g.save()
  g.translate(150, Math.min(y + 70, canvas.height - 100))
  g.rotate(-0.2)
  g.strokeStyle = '#b02f2fdd'
  g.fillStyle = '#b02f2fdd'
  g.lineWidth = 6
  g.beginPath()
  g.arc(0, 0, 92, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2.5
  g.beginPath()
  g.arc(0, 0, 76, 0, Math.PI * 2)
  g.stroke()
  g.textAlign = 'center'
  g.font = '700 34px "Fredoka Variable", "Fredoka", ui-rounded, sans-serif'
  g.fillText('ERLEDIGT', 0, 4)
  g.font = '700 46px "Fredoka Variable", "Fredoka", ui-rounded, sans-serif'
  g.fillText('✓', 0, 52)
  g.font = '600 15px "Fredoka Variable", "Fredoka", ui-rounded, sans-serif'
  g.fillText('POSTSCHALTER 18', 0, -36)
  g.restore()
  return canvas
}

/** Kasten, Pfosten und Schnee – alles, was sich nicht bewegt. */
function buildBody(): THREE.BufferGeometry {
  const b = new Builder()
  // Pfosten mit Fuß im Schnee.
  b.box(0, POST_HEIGHT / 2, 0, 0.09, POST_HEIGHT, 0.09, [WOOD_DARK, WOOD])
  b.box(0, BOX_Y - 0.03, 0, 0.18, 0.04, 0.3, WOOD)
  b.sphere(0, 0.02, 0, 0.26, 0.09, 0.22, col(SNOW))
  // Der Kasten: unten ein Quader, oben ein halber liegender Zylinder.
  const bottom = BOX_Y + BOX_HEIGHT / 2
  b.box(0, bottom, 0, BOX_WIDTH, BOX_HEIGHT, BOX_LENGTH, RED)
  b.cylinder(0, BOX_Y + BOX_HEIGHT, 0, ROOF, ROOF, BOX_LENGTH, 20, RED, { x: Math.PI / 2 })
  // Rückwand und Rahmen der Klappe.
  b.cylinder(0, BOX_Y + BOX_HEIGHT, -FRONT_Z - 0.006, ROOF + 0.012, ROOF + 0.012, 0.014, 20, RED_DARK, { x: Math.PI / 2 })
  b.box(0, bottom, -FRONT_Z - 0.006, BOX_WIDTH + 0.024, BOX_HEIGHT, 0.014, RED_DARK)
  // Schneehaube.
  b.sphere(0, BOX_Y + BOX_HEIGHT + ROOF - 0.01, -0.02, BOX_WIDTH * 0.42, 0.05, BOX_LENGTH * 0.5, col(SNOW))
  // Messingschild mit Posthorn-Andeutung an der Seite.
  b.box(-BOX_WIDTH / 2 - 0.004, bottom + 0.02, -0.04, 0.008, 0.08, 0.16, BRASS)
  b.box(-BOX_WIDTH / 2 - 0.009, bottom + 0.02, -0.04, 0.004, 0.03, 0.08, RED_DARK)
  // Drehpunkt der Fahne.
  b.cylinder(BOX_WIDTH / 2 + 0.012, bottom + 0.03, 0.1, 0.018, 0.018, 0.024, 10, BRASS, { z: Math.PI / 2 })
  return b.batch.build('lit')
}

/** Die Klappe vorn – dreht sich um ihre Unterkante nach vorn auf. */
function buildDoor(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(0, BOX_HEIGHT / 2, 0.008, BOX_WIDTH + 0.02, BOX_HEIGHT, 0.016, RED_DARK)
  b.cylinder(0, BOX_HEIGHT, 0.008, ROOF + 0.01, ROOF + 0.01, 0.016, 20, RED_DARK, { x: Math.PI / 2 })
  b.box(0, BOX_HEIGHT + ROOF * 0.55, 0.024, 0.06, 0.022, 0.02, BRASS)
  return b.batch.build('lit')
}

/** Die Fahne – dreht sich um den Messingknopf an der Seite. */
function buildFlag(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(0.008, 0, -0.11, 0.012, 0.022, 0.24, WOOD_DARK)
  b.box(0.008, 0.035, -0.2, 0.014, 0.09, 0.07, FLAG)
  return b.batch.build('lit')
}

/** Ein Stapel Briefe, der aus der Klappe ragt (solange das Spiel noch offen ist). */
function buildPile(): THREE.BufferGeometry {
  const b = new Builder()
  for (let i = 0; i < 4; i++) {
    b.box(-0.06 + i * 0.04, BOX_Y + 0.05 + i * 0.022, FRONT_Z + 0.02 - i * 0.01, 0.16, 0.006, 0.12, i % 2 ? PAPER_SHADE : PAPER, { y: (i - 1.5) * 0.25, x: -0.15 })
  }
  b.box(0.02, BOX_Y + 0.17, FRONT_Z + 0.04, 0.14, 0.006, 0.1, PAPER, { y: 0.4, x: -0.5 })
  return b.batch.build('lit')
}

/** Ein kleiner Umschlag, der davonflattert. */
function buildEnvelope(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(0, 0, 0, 0.13, 0.085, 0.006, PAPER)
  b.box(0, 0.016, 0.004, 0.09, 0.004, 0.002, PAPER_SHADE, { z: 0.5 })
  b.box(0, 0.016, 0.004, 0.09, 0.004, 0.002, PAPER_SHADE, { z: -0.5 })
  b.box(0.04, -0.022, 0.004, 0.024, 0.024, 0.002, RED)
  return b.batch.build('lit')
}

export function createMailbox(noteLines: readonly string[]): Mailbox {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  const geometries = [buildBody(), buildDoor(), buildFlag(), buildPile(), buildEnvelope()]
  const [bodyGeometry, doorGeometry, flagGeometry, pileGeometry, envelopeGeometry] = geometries

  const group = new THREE.Group()
  group.add(new THREE.Mesh(bodyGeometry, material))

  const door = new THREE.Mesh(doorGeometry, material)
  door.position.set(0, BOX_Y, FRONT_Z)
  group.add(door)

  const flagPivot = new THREE.Group()
  flagPivot.position.set(BOX_WIDTH / 2 + 0.02, BOX_Y + BOX_HEIGHT / 2 + 0.03, 0.1)
  flagPivot.add(new THREE.Mesh(flagGeometry, material))
  group.add(flagPivot)

  const pile = new THREE.Mesh(pileGeometry, material)
  group.add(pile)

  // Der Wunschzettel vorn am Pfosten, mit einer Reißzwecke festgemacht.
  const texture = new THREE.CanvasTexture(drawNote(noteLines))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const noteGeometry = new THREE.PlaneGeometry(NOTE_WIDTH, NOTE_HEIGHT)
  const noteMaterial = new THREE.MeshLambertMaterial({ map: texture })
  const note = new THREE.Mesh(noteGeometry, noteMaterial)
  note.position.set(0, NOTE_Y, 0.052)
  note.rotation.z = 0.04
  group.add(note)
  const pinGeometry = new THREE.SphereGeometry(0.012, 10, 8)
  const pinMaterial = new THREE.MeshLambertMaterial({ color: col('#d24a45') })
  const pin = new THREE.Mesh(pinGeometry, pinMaterial)
  pin.position.set(0, NOTE_Y + NOTE_HEIGHT / 2 - 0.025, 0.06)
  group.add(pin)

  const envelopes = Array.from({ length: 3 }, (_, i) => {
    const envelope = new THREE.Mesh(envelopeGeometry, material)
    envelope.userData.phase = i / 3
    envelope.visible = false
    group.add(envelope)
    return envelope
  })

  // Unsichtbare, großzügige Trefferfläche um Kasten und Zettel.
  const hitGeometry = new THREE.BoxGeometry(0.6, 1.5, 0.8)
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false })
  const hit = new THREE.Mesh(hitGeometry, hitMaterial)
  hit.position.set(0, 0.75, 0.05)
  group.add(hit)

  let done = false
  const setDone = (value: boolean) => {
    done = value
    pile.visible = !value
    note.visible = value
    pin.visible = value
    // Fahne oben heißt: Hier ist Post abgeholt worden. Unten liegt sie waagerecht am Kasten.
    flagPivot.rotation.x = value ? Math.PI / 2 : 0
    door.rotation.x = value ? 0 : 0.55
    for (const envelope of envelopes) envelope.visible = value
  }
  setDone(false)

  return {
    group,
    center: new THREE.Vector3(0, NOTE_Y + 0.04, 0.05),
    setDone,
    update(time) {
      if (!done) {
        // Die Fahne wackelt ein bisschen im Wind.
        flagPivot.rotation.x = Math.sin(time * 1.7) * 0.04
        return
      }
      flagPivot.rotation.x = Math.PI / 2 + Math.sin(time * 2.3) * 0.05
      for (const envelope of envelopes) {
        // Jeder Brief: aus der Klappe hoch, flatternd Richtung Nordpol (nach hinten und oben), dann weg.
        const t = (time / FLY_PERIOD + envelope.userData.phase) % 1
        const fly = Math.min(1, t / 0.55)
        envelope.visible = t < 0.55
        if (!envelope.visible) continue
        const rise = fly * fly
        envelope.position.set(
          Math.sin(fly * 9 + envelope.userData.phase * 6) * 0.12 * fly,
          BOX_Y + BOX_HEIGHT + 0.08 + rise * 3.2,
          FRONT_Z - 0.1 - rise * 2.2,
        )
        envelope.rotation.set(Math.sin(fly * 14) * 0.5, fly * 4, Math.sin(fly * 11) * 0.4)
        const scale = fly < 0.1 ? fly / 0.1 : 1 - Math.max(0, fly - 0.8) / 0.2
        envelope.scale.setScalar(Math.max(0.01, scale))
      }
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose()
      material.dispose()
      texture.dispose()
      noteGeometry.dispose()
      noteMaterial.dispose()
      pinGeometry.dispose()
      pinMaterial.dispose()
      hitGeometry.dispose()
      hitMaterial.dispose()
    },
  }
}
