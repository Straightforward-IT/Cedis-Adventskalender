import * as THREE from 'three'
import { Builder } from './batch.ts'
import { col, SNOW } from './palette.ts'

/**
 * Der Briefkasten vom Weihnachts-Postschalter (Haus 18): ein roter Kasten auf einem Holzpfosten
 * am Gehweg. Solange das Spiel offen ist, quellen Briefe aus der Klappe und die Fahne ist unten.
 * Nach dem Lösen nimmt er eigene Wunschzettel an: Vorn am Pfosten hängt das Schild „Hier
 * einwerfen!“ mit einem Häkchen je eingeworfenem Zettel, die Fahne steht oben, und ab und zu
 * flattert ein Brief Richtung Nordpol davon. Wer noch nie einen Zettel eingeworfen hat, sieht
 * darüber ein rotes Ausrufezeichen schweben.
 * Ursprung: Fuß des Pfostens auf dem Boden, die Klappe zeigt nach +z (zur Straße).
 */
export interface Mailbox {
  group: THREE.Group
  /** Wohin die Kamera beim Heranholen schaut (lokal in `group`): mitten aufs Schild. */
  center: THREE.Vector3
  setDone(done: boolean): void
  /** So viele eigene Zettel sind schon eingeworfen (von höchstens `limit`). */
  setPosted(posted: number, limit: number): void
  /** Rotes Ausrufezeichen über dem Kasten: Hier war man noch nicht. */
  setAlert(on: boolean): void
  readonly alert: boolean
  /** Ein Zettel wird eingeworfen: Die Klappe geht auf, der Umschlag rutscht hinein. */
  post(): void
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
/** Unterkante des Ausrufezeichens – mit Luft über der Schneehaube. */
const ALERT_Y = BOX_Y + BOX_HEIGHT + ROOF + 0.26

/** Schild vorn am Pfosten: „Wunschzettel an den Weihnachtsmann – hier einwerfen“, darunter, was schon drin ist. */
function drawSign(canvas: HTMLCanvasElement, posted: number, limit: number): void {
  canvas.width = 520
  canvas.height = 860
  const g = canvas.getContext('2d')!
  const font = (weight: number, size: number) => `${weight} ${size}px "Fredoka Variable", "Fredoka", ui-rounded, sans-serif`
  g.fillStyle = '#fffaf0'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.strokeStyle = '#c23a33'
  g.lineWidth = 14
  g.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'

  g.fillStyle = '#b02f2f'
  g.font = font(700, 70)
  g.fillText('Wunsch-', canvas.width / 2, 130)
  g.fillText('zettel', canvas.width / 2, 205)
  g.fillStyle = '#22427a'
  g.font = font(500, 36)
  g.fillText('an den', canvas.width / 2, 262)
  g.fillText('Weihnachtsmann', canvas.width / 2, 306)

  // Ein Umschlag mit Herz
  g.save()
  g.translate(canvas.width / 2, 430)
  g.rotate(-0.08)
  g.fillStyle = '#f2e6cf'
  g.strokeStyle = '#8a6a44'
  g.lineWidth = 6
  g.beginPath()
  g.rect(-130, -80, 260, 160)
  g.fill()
  g.stroke()
  g.beginPath()
  g.moveTo(-130, -80)
  g.lineTo(0, 15)
  g.lineTo(130, -80)
  g.stroke()
  g.fillStyle = '#c23a33'
  g.beginPath()
  g.moveTo(0, 46)
  g.bezierCurveTo(-46, 14, -26, -22, 0, 0)
  g.bezierCurveTo(26, -22, 46, 14, 0, 46)
  g.fill()
  g.restore()

  g.fillStyle = '#b02f2f'
  g.font = font(700, 50)
  g.fillText(posted >= limit ? 'Danke!' : 'Hier einwerfen!', canvas.width / 2, 600)

  // Was schon im Kasten ist: ein Häkchen je Zettel
  g.fillStyle = '#22427a'
  g.font = font(500, 32)
  const status = posted === 0 ? 'Noch leer' : posted >= limit ? 'Alle Zettel sind unterwegs' : `${posted} von ${limit} eingeworfen`
  g.fillText(status, canvas.width / 2, 680, canvas.width - 80)
  for (let i = 0; i < limit; i++) {
    const x = canvas.width / 2 + (i - (limit - 1) / 2) * 90
    g.strokeStyle = '#22427a'
    g.lineWidth = 5
    g.strokeRect(x - 26, 722, 52, 52)
    if (i < posted) {
      g.strokeStyle = '#2f8a4f'
      g.lineWidth = 9
      g.beginPath()
      g.moveTo(x - 16, 748)
      g.lineTo(x - 3, 762)
      g.lineTo(x + 20, 730)
      g.stroke()
    }
  }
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

/**
 * Das Ausrufezeichen: rundum gleich, damit man es auch schräg von der Straße aus erkennt. `rim` bläst
 * die Form auf – so entsteht der weiße Rand, der es von der roten Hauswand abhebt. Ursprung: unten.
 */
function buildAlert(rim: number): THREE.BufferGeometry {
  const b = new Builder()
  const white = col('#ffffff')
  b.sphere(0, 0.12, 0, 0.12 + rim, 0.12 + rim, 0.12 + rim, white)
  b.cylinder(0, 0.62, 0, 0.165 + rim, 0.08 + rim, 0.56, 20, white)
  b.sphere(0, 0.9, 0, 0.165 + rim, 0.1 + rim, 0.165 + rim, white)
  b.sphere(0, 0.34, 0, 0.08 + rim, 0.05 + rim, 0.08 + rim, white)
  return b.batch.build('lit')
}

export function createMailbox(): Mailbox {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  const geometries = [buildBody(), buildDoor(), buildFlag(), buildPile(), buildEnvelope(), buildAlert(0), buildAlert(0.045)]
  const [bodyGeometry, doorGeometry, flagGeometry, pileGeometry, envelopeGeometry, alertGeometry, rimGeometry] = geometries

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

  // Das Schild vorn am Pfosten, mit einer Reißzwecke festgemacht.
  const signCanvas = document.createElement('canvas')
  let posted = 0
  let limit = 3
  drawSign(signCanvas, posted, limit)
  const texture = new THREE.CanvasTexture(signCanvas)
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

  // Der Umschlag, der beim Einwerfen in die Klappe rutscht.
  const posting = new THREE.Mesh(envelopeGeometry, material)
  posting.visible = false
  group.add(posting)
  let postRequested = false
  let postStart = -1
  const POST_SECONDS = 1.4

  // Leuchtet von selbst – auf der dunklen Straße soll es auffallen. Hängt nur in der Gruppe,
  // solange man es sieht: Sonst träfe ein Tipp in die Luft über dem Kasten.
  const alertMaterial = new THREE.MeshLambertMaterial({ color: '#d3201c', emissive: '#c4120f' })
  // Der Rand zeigt nur seine Rückseite: Er schaut ringsum hervor, verdeckt aber nichts.
  const rimMaterial = new THREE.MeshBasicMaterial({ color: '#fff6e8', side: THREE.BackSide })
  const alertMark = new THREE.Group()
  alertMark.add(new THREE.Mesh(alertGeometry, alertMaterial), new THREE.Mesh(rimGeometry, rimMaterial))
  let alert = false
  let alertSize = 0
  let lastTime: number | null = null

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
    setPosted(count, max) {
      if (count === posted && max === limit) return
      posted = count
      limit = max
      drawSign(signCanvas, posted, limit)
      texture.needsUpdate = true
    },
    get alert() {
      return alert
    },
    setAlert(on) {
      alert = on
      if (on) group.add(alertMark)
    },
    post() {
      postRequested = true
    },
    update(time) {
      const dt = lastTime === null ? 0 : THREE.MathUtils.clamp(time - lastTime, 0, 0.1)
      lastTime = time
      if (alertMark.parent) {
        alertSize = THREE.MathUtils.clamp(alertSize + (alert ? dt : -dt) / 0.45, 0, 1)
        if (!alert && alertSize === 0) alertMark.removeFromParent()
        // Schwebt sanft auf und ab und hüpft alle paar Sekunden zweimal: „Hierher!“
        const beat = time % 3.6
        const hop = beat < 0.9 ? Math.abs(Math.sin((beat / 0.9) * Math.PI * 2)) : 0
        alertMark.position.y = ALERT_Y + Math.sin(time * 2.1) * 0.035 + hop * 0.12
        alertMark.rotation.z = Math.sin(time * 1.6) * 0.07
        const size = Math.max(1e-3, THREE.MathUtils.smoothstep(alertSize, 0, 1))
        alertMark.scale.set(size * (1 - hop * 0.05), size * (1 + hop * 0.07), size * (1 - hop * 0.05))
      }
      if (postRequested) {
        postRequested = false
        postStart = time
      }
      if (postStart >= 0) {
        // Klappe auf, Umschlag schwebt heran und rutscht hinein, Klappe zu.
        const t = (time - postStart) / POST_SECONDS
        if (t >= 1 || t < 0) {
          postStart = -1
          posting.visible = false
          door.rotation.x = done ? 0 : 0.55
        } else {
          const open = Math.sin(Math.min(1, t / 0.85) * Math.PI)
          door.rotation.x = open * 1.1
          const slide = THREE.MathUtils.smoothstep(t, 0.1, 0.75)
          posting.visible = t < 0.75
          posting.position.set(0, BOX_Y + 0.17 + (1 - slide) * 0.12, FRONT_Z + 0.45 - slide * 0.55)
          posting.rotation.set(-Math.PI / 2 + 0.3 * (1 - slide), 0, Math.sin(t * 12) * 0.1 * (1 - slide))
          posting.scale.setScalar(1 - slide * 0.3)
        }
      }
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
      alertMaterial.dispose()
      rimMaterial.dispose()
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
