import * as THREE from 'three'
import { TOTAL_DAYS } from '../lib/calendar.ts'
import { PRICES } from '../lib/shop.ts'

const DISPLAY_FONT = '"Fredoka Variable", "Fredoka", ui-rounded, system-ui, sans-serif'

/** Eine auf ein Canvas gemalte Textur, die sich neu zeichnen lässt (z. B. wenn die Schrift geladen ist). */
export interface PaintedTexture {
  texture: THREE.CanvasTexture
  repaint(): void
}

function paintedTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): PaintedTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const repaint = () => {
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, width, height)
      draw(context)
    }
    texture.needsUpdate = true
  }
  repaint()
  return { texture, repaint }
}

const ATLAS_SIZE = 1024
const ATLAS_GRID = 5
const CELL = ATLAS_SIZE / ATLAS_GRID

function drawNumberPlates(context: CanvasRenderingContext2D): void {
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (let day = 1; day <= TOTAL_DAYS; day++) {
    const cx = ((day - 1) % ATLAS_GRID) * CELL + CELL / 2
    const cy = Math.floor((day - 1) / ATLAS_GRID) * CELL + CELL / 2
    const radius = CELL / 2 - 4

    context.fillStyle = '#fff4dd'
    context.beginPath()
    context.arc(cx, cy, radius, 0, Math.PI * 2)
    context.fill()

    context.strokeStyle = '#b4403a'
    context.lineWidth = 11
    context.beginPath()
    context.arc(cx, cy, radius - 13, 0, Math.PI * 2)
    context.stroke()

    context.fillStyle = '#4b2a26'
    context.font = `700 ${day < 10 ? 122 : 106}px ${DISPLAY_FONT}`
    context.fillText(String(day), cx, cy + 7)
  }
}

export interface NumberAtlas extends PaintedTexture {
  /** Ausschnitt der Textur für eine Hausnummer: [u0, v0, u1, v1]. */
  cell(day: number): [number, number, number, number]
}

/** Alle 24 Hausnummern-Schilder in einer Textur. */
export function createNumberAtlas(): NumberAtlas {
  const painted = paintedTexture(ATLAS_SIZE, ATLAS_SIZE, drawNumberPlates)
  painted.texture.anisotropy = 4
  return {
    ...painted,
    cell(day) {
      const column = (day - 1) % ATLAS_GRID
      const row = Math.floor((day - 1) / ATLAS_GRID)
      return [
        column / ATLAS_GRID,
        1 - (row + 1) / ATLAS_GRID,
        (column + 1) / ATLAS_GRID,
        1 - row / ATLAS_GRID,
      ]
    },
  }
}

/** Straßenschild am Anfang der Straße. */
export interface SignTexture extends PaintedTexture {
  /** Wem die Straße gehört – steht dann klein über dem Straßennamen („Mias“). null = nur der Name. */
  setOwner(owner: string | null): void
}

export function createSignTexture(text: string): SignTexture {
  let owner: string | null = null
  const painted = paintedTexture(1024, 256, (context) => {
    context.fillStyle = '#2f6650'
    context.beginPath()
    context.roundRect(8, 8, 1008, 240, 44)
    context.fill()
    context.strokeStyle = '#fff4dd'
    context.lineWidth = 10
    context.beginPath()
    context.roundRect(26, 26, 972, 204, 30)
    context.stroke()
    context.fillStyle = '#fff4dd'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    if (owner) {
      context.font = `600 64px ${DISPLAY_FONT}`
      context.fillStyle = '#f2c14e'
      context.fillText(owner, 512, 82, 860)
      context.fillStyle = '#fff4dd'
      context.font = `600 96px ${DISPLAY_FONT}`
      context.fillText(text, 512, 164, 900)
    } else {
      context.font = `600 112px ${DISPLAY_FONT}`
      context.fillText(text, 512, 136, 900)
    }
  })
  painted.texture.anisotropy = 4
  return {
    ...painted,
    setOwner(next) {
      if (next === owner) return
      owner = next
      painted.repaint()
    },
  }
}

export interface MarketSign {
  text: string
  /** Grundfarbe des Schilds. */
  color: string
}

/** Alle Schilder des Weihnachtsmarkts auf einer Textur – so teilen sie sich ein einziges Netz. */
export interface SignAtlas extends PaintedTexture {
  /** Texturausschnitt [u0, v0, u1, v1] des Schilds Nummer `index`. */
  cell(index: number): [number, number, number, number]
}

export function createMarketSigns(signs: readonly MarketSign[]): SignAtlas {
  const width = 1024
  const row = 256
  const painted = paintedTexture(width, row * signs.length, (context) => {
    signs.forEach(({ text, color }, index) => {
      const top = index * row
      context.fillStyle = color
      context.beginPath()
      context.roundRect(8, top + 8, width - 16, row - 16, 40)
      context.fill()
      context.strokeStyle = '#fff4dd'
      context.lineWidth = 9
      context.beginPath()
      context.roundRect(26, top + 26, width - 52, row - 52, 28)
      context.stroke()
      // Kleine Sterne links und rechts neben der Schrift
      context.fillStyle = '#f2c14e'
      for (const x of [74, width - 74]) {
        context.beginPath()
        for (let i = 0; i < 10; i++) {
          const angle = -Math.PI / 2 + (i * Math.PI) / 5
          const radius = i % 2 === 0 ? 30 : 12
          context.lineTo(x + Math.cos(angle) * radius, top + row / 2 + Math.sin(angle) * radius)
        }
        context.fill()
      }
      context.fillStyle = '#fff4dd'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.font = `600 104px ${DISPLAY_FONT}`
      context.fillText(text, width / 2, top + row / 2 + 8, width - 220)
    })
  })
  painted.texture.anisotropy = 4
  return {
    ...painted,
    cell(index) {
      const count = signs.length
      return [0, 1 - (index + 1) / count, 1, 1 - index / count]
    },
  }
}

/** Was auf einem Angebotsschild steht (siehe `shopMarkers.ts`). */
export const OFFERS = ['round', 'heart', 'nutcrackers', 'baubleAndStars', 'bauble', 'stars', 'treats'] as const
export type Offer = (typeof OFFERS)[number]

const OFFER_LINES: Record<Offer, readonly (readonly [string, number])[]> = {
  round: [['Lokalrunde', PRICES.round]],
  heart: [['Lebkuchenherz', PRICES.heart]],
  nutcrackers: [['Nussknacker', PRICES.nutcrackers]],
  baubleAndStars: [['Baumkugel', PRICES.bauble], ['Haustür-Sterne', PRICES.stars]],
  bauble: [['Baumkugel', PRICES.bauble]],
  stars: [['Haustür-Sterne', PRICES.stars]],
  treats: [['Tüte Nüsse', PRICES.nuts], ['Feuerwerk', PRICES.fireworks]],
}

const OFFER_WIDTH = 1024
const OFFER_ROW = 300
/** Breite zu Höhe eines Angebotsschilds. */
export const OFFER_ASPECT = OFFER_WIDTH / OFFER_ROW

/** Alle Angebotsschilder untereinander: goldenes „Neu!“, Ware, Münze und Preis. */
export function createOfferTexture(): PaintedTexture {
  const painted = paintedTexture(OFFER_WIDTH, OFFER_ROW * OFFERS.length, (context) => {
    context.textBaseline = 'middle'
    OFFERS.forEach((offer, index) => {
      const top = index * OFFER_ROW
      context.fillStyle = '#c4302b'
      context.beginPath()
      context.roundRect(6, top + 6, OFFER_WIDTH - 12, OFFER_ROW - 12, 54)
      context.fill()
      context.strokeStyle = '#ffd36b'
      context.lineWidth = 13
      context.beginPath()
      context.roundRect(20, top + 20, OFFER_WIDTH - 40, OFFER_ROW - 40, 42)
      context.stroke()

      // „Neu!“ nur bei Dingen, die man genau einmal kauft
      const isNew = offer !== 'treats'
      const left = isNew ? 262 : 62
      if (isNew) {
        context.save()
        context.translate(148, top + OFFER_ROW / 2)
        context.rotate(-0.13)
        context.fillStyle = '#ffd36b'
        context.beginPath()
        for (let i = 0; i < 28; i++) {
          const angle = (i * Math.PI) / 14
          const radius = i % 2 === 0 ? 104 : 90
          context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
        }
        context.fill()
        context.fillStyle = '#8f1f1c'
        context.textAlign = 'center'
        context.font = `700 76px ${DISPLAY_FONT}`
        context.fillText('Neu!', 0, 5)
        context.restore()
      }

      const lines = OFFER_LINES[offer]
      const size = lines.length > 1 ? 86 : 98
      lines.forEach(([label, price], line) => {
        const y = top + OFFER_ROW / 2 + (line - (lines.length - 1) / 2) * 104 + 4
        const right = OFFER_WIDTH - 62
        context.font = `700 ${size}px ${DISPLAY_FONT}`
        context.fillStyle = '#fff6e2'
        context.textAlign = 'right'
        context.fillText(String(price), right, y)
        const coinX = right - context.measureText(String(price)).width - 52
        context.textAlign = 'left'
        context.fillText(label, left, y, coinX - 56 - left)
        for (const [radius, color] of [[40, '#a86a10'], [35, '#f6c445'], [26, '#e0a126']] as const) {
          context.fillStyle = color
          context.beginPath()
          context.arc(coinX, y - 4, radius, 0, Math.PI * 2)
          context.fill()
        }
        context.fillStyle = '#7a4c12'
        context.beginPath()
        context.ellipse(coinX, y + 3, 11, 14, 0, 0, Math.PI * 2)
        context.fill()
        context.beginPath()
        context.ellipse(coinX, y - 11, 15, 7, 0, 0, Math.PI * 2)
        context.fill()
      })
    })
  })
  painted.texture.anisotropy = 8
  return painted
}

/** Die Gesamtzahlen auf der Anzeigetafel am Weihnachtsbaum (null: noch nicht geladen). */
export interface BoardStats {
  streets: number
  doorsOpened: number
  squirrels: number
}

export interface StatsBoardTexture extends PaintedTexture {
  set(stats: BoardStats | null): void
}

/** Breite zu Höhe der Anzeigetafel. */
export const STATS_BOARD_ASPECT = 1024 / 720

/** Tafel mit Kreide-Optik: Überschrift und drei Zeilen „Was – wie viele“. */
export function createStatsBoardTexture(): StatsBoardTexture {
  let stats: BoardStats | null = null
  const width = 1024
  const height = 720
  const format = (value: number | undefined) => (value === undefined ? '…' : value.toLocaleString('de-DE'))
  const painted = paintedTexture(width, height, (context) => {
    // Grüne Tafel mit Holzrahmen
    context.fillStyle = '#6b4a30'
    context.beginPath()
    context.roundRect(0, 0, width, height, 34)
    context.fill()
    const board = context.createLinearGradient(0, 0, 0, height)
    board.addColorStop(0, '#2f5547')
    board.addColorStop(1, '#244238')
    context.fillStyle = board
    context.beginPath()
    context.roundRect(34, 34, width - 68, height - 68, 18)
    context.fill()

    context.textBaseline = 'middle'
    context.fillStyle = '#f2c14e'
    context.textAlign = 'center'
    context.font = `600 74px ${DISPLAY_FONT}`
    context.fillText('Alle Straßen zusammen', width / 2, 126, width - 160)
    context.strokeStyle = 'rgba(255, 244, 221, 0.55)'
    context.lineWidth = 5
    context.setLineDash([18, 14])
    context.beginPath()
    context.moveTo(110, 198)
    context.lineTo(width - 110, 198)
    context.stroke()
    context.setLineDash([])

    const rows: [string, number | undefined][] = [
      ['Straßen gebaut', stats?.streets],
      ['Türchen geöffnet', stats?.doorsOpened],
      ['Eichhörnchen getroffen', stats?.squirrels],
    ]
    rows.forEach(([label, value], index) => {
      const y = 300 + index * 130
      context.fillStyle = '#fff4dd'
      context.textAlign = 'left'
      context.font = `500 60px ${DISPLAY_FONT}`
      context.fillText(label, 100, y, 560)
      context.fillStyle = '#ffd27a'
      context.textAlign = 'right'
      context.font = `700 84px ${DISPLAY_FONT}`
      context.fillText(format(value), width - 100, y, 280)
    })
  })
  painted.texture.anisotropy = 4
  return {
    ...painted,
    set(next) {
      stats = next
      painted.repaint()
    },
  }
}

/** Ein Zettel am Wunschbrett. `own`: aus der eigenen Straße, `pending`: noch nicht freigegeben. */
export interface WishNote {
  id: string
  name: string
  text: string
  own: boolean
  pending: boolean
}

export interface WishBoardTexture extends PaintedTexture {
  set(notes: readonly WishNote[]): void
}

/** Breite zu Höhe des Wunschbretts – und wie viele Zettel daran Platz haben. */
export const WISH_BOARD_ASPECT = 1024 / 800
export const WISH_BOARD_SLOTS = 6

/** Bricht `text` in höchstens `maxLines` Zeilen um; was nicht passt, endet mit „…“. */
function wrapLines(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = []
  let cut = false
  for (const paragraph of text.split('\n')) {
    let current = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word
      if (context.measureText(next).width <= maxWidth) {
        current = next
        continue
      }
      if (current) lines.push(current)
      // Ein einzelnes überlanges Wort wird hart umbrochen.
      let rest = word
      while (context.measureText(rest).width > maxWidth && rest.length > 1) {
        let end = rest.length - 1
        while (end > 1 && context.measureText(rest.slice(0, end)).width > maxWidth) end--
        lines.push(rest.slice(0, end))
        rest = rest.slice(end)
      }
      current = rest
    }
    lines.push(current)
  }
  if (lines.length > maxLines) {
    lines.length = maxLines
    cut = true
  }
  if (cut) {
    let last = lines[maxLines - 1]
    while (last && context.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[maxLines - 1] = `${last.trimEnd()}…`
  }
  return lines
}

/** Kleine, feste Schräglage je Zettel – sieht angepinnt aus und wackelt nicht beim Neuzeichnen. */
function tiltOf(id: string): number {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return ((((hash >>> 0) % 1000) / 1000) - 0.5) * 0.12
}

const NOTE_PAPERS = ['#fffaf0', '#fdf1d6', '#eef6ff', '#fdeeee', '#f1f8ec']

/** Pinnwand aus Kork: oben das rote Band, darunter bis zu sechs angepinnte Wunschzettel. */
export function createWishBoardTexture(): WishBoardTexture {
  let notes: readonly WishNote[] = []
  const width = 1024
  const height = 800
  const painted = paintedTexture(width, height, (context) => {
    // Holzrahmen und Kork
    context.fillStyle = '#6b4a30'
    context.beginPath()
    context.roundRect(0, 0, width, height, 30)
    context.fill()
    context.fillStyle = '#c3935f'
    context.fillRect(30, 30, width - 60, height - 60)
    // Korkkrümel – fest verteilt, nicht zufällig bei jedem Zeichnen
    for (let i = 0; i < 900; i++) {
      const x = 30 + ((i * 97.13) % (width - 60))
      const y = 30 + ((i * 61.77 + (i % 7) * 13) % (height - 60))
      context.fillStyle = i % 3 === 0 ? 'rgba(90, 55, 25, 0.28)' : 'rgba(255, 235, 200, 0.18)'
      context.fillRect(x, y, 3 + (i % 3), 3 + (i % 2))
    }

    // Rotes Band mit der Überschrift
    context.fillStyle = '#b4403a'
    context.beginPath()
    context.moveTo(70, 52)
    context.lineTo(width - 70, 52)
    context.lineTo(width - 92, 96)
    context.lineTo(width - 70, 140)
    context.lineTo(70, 140)
    context.lineTo(92, 96)
    context.closePath()
    context.fill()
    context.fillStyle = '#ffe7a8'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = `600 52px ${DISPLAY_FONT}`
    context.fillText('Wunschzettel an den Weihnachtsmann', width / 2, 98, width - 230)

    if (notes.length === 0) {
      context.fillStyle = '#fffaf0'
      context.save()
      context.translate(width / 2, 450)
      context.rotate(-0.03)
      context.fillRect(-300, -150, 600, 300)
      context.fillStyle = '#22427a'
      context.font = `500 40px ${DISPLAY_FONT}`
      const lines = wrapLines(context, 'Noch hängt hier nichts. Schreib den ersten Wunschzettel – am Briefkasten vor Haus 18!', 520, 5)
      lines.forEach((line, index) => context.fillText(line, 0, (index - (lines.length - 1) / 2) * 52))
      context.restore()
      return
    }

    const columns = 3
    const cellWidth = (width - 100) / columns
    const cellHeight = 300
    notes.slice(0, WISH_BOARD_SLOTS).forEach((note, index) => {
      const cx = 50 + cellWidth * ((index % columns) + 0.5)
      const cy = 178 + cellHeight * (Math.floor(index / columns) + 0.5)
      const noteWidth = cellWidth - 34
      const noteHeight = cellHeight - 30
      context.save()
      context.translate(cx, cy)
      context.rotate(tiltOf(note.id))
      context.shadowColor = 'rgba(40, 20, 5, 0.4)'
      context.shadowBlur = 14
      context.shadowOffsetY = 6
      context.fillStyle = NOTE_PAPERS[index % NOTE_PAPERS.length]
      context.fillRect(-noteWidth / 2, -noteHeight / 2, noteWidth, noteHeight)
      context.shadowColor = 'transparent'

      // Reißzwecke
      context.fillStyle = note.own ? '#e0b44c' : '#d24a45'
      context.beginPath()
      context.arc(0, -noteHeight / 2 + 16, 11, 0, Math.PI * 2)
      context.fill()

      const left = -noteWidth / 2 + 20
      const textWidth = noteWidth - 40
      context.textAlign = 'left'
      context.textBaseline = 'alphabetic'
      context.fillStyle = '#22427a'
      context.font = `500 30px ${DISPLAY_FONT}`
      const lines = wrapLines(context, note.text, textWidth, note.own ? 3 : 5)
      lines.forEach((line, row) => context.fillText(line, left, -noteHeight / 2 + 66 + row * 37))

      context.textAlign = 'right'
      context.fillStyle = '#7b3b34'
      context.font = `600 28px ${DISPLAY_FONT}`
      context.fillText(note.name ? `– ${note.name}` : '– ohne Namen', noteWidth / 2 - 18, noteHeight / 2 - 20, textWidth)

      if (note.own) {
        // Eigene Zettel: goldenes Fähnchen oben links
        context.textAlign = 'left'
        context.fillStyle = note.pending ? '#5d6f8a' : '#2f6650'
        context.beginPath()
        context.roundRect(-noteWidth / 2 + 12, noteHeight / 2 - 92, noteWidth - 24, 36, 10)
        context.fill()
        context.fillStyle = '#fff4dd'
        context.font = `600 22px ${DISPLAY_FONT}`
        context.fillText(note.pending ? '✉ Deiner – wird noch gelesen' : '★ Deiner – hängt bei allen', -noteWidth / 2 + 24, noteHeight / 2 - 66, noteWidth - 48)
      }
      context.restore()
    })
  })
  painted.texture.anisotropy = 4
  return {
    ...painted,
    set(next) {
      notes = next
      painted.repaint()
    },
  }
}

/**
 * Mond in seiner Phase (0 = Neumond, 0,5 = Vollmond). Zunehmend leuchtet – wie bei uns
 * auf der Nordhalbkugel – die rechte Seite, abnehmend die linke. Der dunkle Teil schimmert
 * ganz schwach (Erdschein), damit man die Scheibe noch ahnt.
 */
export function createMoonTexture(phase = 0.5, snowman = false): THREE.CanvasTexture {
  const lit = (1 - Math.cos(2 * Math.PI * phase)) / 2
  // Gezeichnet wird immer in 256er-Koordinaten. Steht der Mondstaub-Mann drauf, kann man
  // nah heranzoomen – dann wird dieselbe Zeichnung achtmal so fein gemalt, damit sie scharf bleibt.
  const size = snowman ? 2048 : 256
  return paintedTexture(size, size, (context) => {
    context.scale(size / 256, size / 256)
    const cx = 128
    const cy = 128
    const r = 46

    // Der Lichthof wächst mit dem beleuchteten Anteil.
    const glow = 0.15 + 0.85 * lit
    const halo = context.createRadialGradient(cx, cy, 40, cx, cy, 128)
    halo.addColorStop(0, `rgba(255, 244, 214, ${0.55 * glow})`)
    halo.addColorStop(0.4, `rgba(255, 236, 200, ${0.16 * glow})`)
    halo.addColorStop(1, 'rgba(255, 236, 200, 0)')
    context.fillStyle = halo
    context.fillRect(0, 0, 256, 256)

    // Erdschein auf der ganzen Scheibe
    context.fillStyle = 'rgba(190, 200, 240, 0.16)'
    context.beginPath()
    context.arc(cx, cy, r, 0, Math.PI * 2)
    context.fill()

    // Beleuchteter Teil: Rand auf der hellen Seite, zurück über die Schattengrenze (halbe Ellipse).
    const waxing = phase < 0.5
    const crescent = lit < 0.5
    const terminator = r * Math.abs(Math.cos(2 * Math.PI * phase))
    const top = -Math.PI / 2
    const bottom = Math.PI / 2
    context.beginPath()
    context.arc(cx, cy, r, top, bottom, !waxing)
    // Sichel: Grenze wölbt sich zur hellen Seite; dreiviertel voll: zur dunklen.
    const viaRight = waxing === crescent
    context.ellipse(cx, cy, Math.max(terminator, 0.01), r, 0, bottom, viaRight ? top : Math.PI * 1.5, viaRight)
    context.closePath()
    context.save()
    context.clip()

    context.fillStyle = '#fff8e4'
    context.fillRect(cx - r, cy - r, 2 * r, 2 * r)
    context.fillStyle = 'rgba(226, 208, 190, 0.5)'
    for (const [x, y, size] of [
      [112, 114, 9],
      [142, 138, 12],
      [136, 106, 6],
      [112, 146, 5],
    ]) {
      context.beginPath()
      context.arc(x, y, size, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
    if (snowman) {
      // Er steht nahe am oberen linken Rand und zeigt – wie auf einer echten Kugel – vom
      // Mondmittelpunkt weg nach außen; so wirkt er, als stünde er auf der Oberfläche.
      const angle = -0.55
      context.save()
      context.translate(cx + Math.sin(angle) * r * 0.62, cy - Math.cos(angle) * r * 0.62)
      context.rotate(angle)
      paintMoonSnowman(context, 0, 0)
      context.restore()
    }
  }).texture
}

/**
 * Der Mondstaub-Mann aus Haus 5: steht auf der Mondscheibe, mit Astronautenhelm.
 * `(x, y)` ist der Punkt, auf dem er steht.
 */
function paintMoonSnowman(context: CanvasRenderingContext2D, x: number, y: number): void {
  const balls = [
    [y - 6, 7.5],
    [y - 16.5, 5.5],
    [y - 24.5, 4],
  ] as const
  context.save()
  // Etwas größer gezeichnet, damit man ihn am Himmel auch erkennt.
  context.translate(x, y)
  context.scale(1.5, 1.5)
  context.translate(-x, -y)
  context.lineCap = 'round'
  // Stockarme
  context.strokeStyle = '#6b4129'
  context.lineWidth = 1.4
  context.beginPath()
  context.moveTo(x - 5, balls[1][0]); context.lineTo(x - 11, balls[1][0] - 5)
  context.moveTo(x + 5, balls[1][0]); context.lineTo(x + 11, balls[1][0] - 5)
  context.stroke()
  for (const [by, br] of balls) {
    context.fillStyle = '#f1f2f6'
    context.strokeStyle = 'rgba(80, 86, 110, 0.55)'
    context.lineWidth = 1
    context.beginPath()
    context.arc(x, by, br, 0, Math.PI * 2)
    context.fill()
    context.stroke()
  }
  // Münzaugen und -knöpfe
  context.fillStyle = '#e8b04a'
  for (const [dx, dy] of [[-1.5, -25.5], [1.5, -25.5], [0, -17.5], [0, -15]]) {
    context.beginPath()
    context.arc(x + dx, y + dy, 0.9, 0, Math.PI * 2)
    context.fill()
  }
  // Helm: Glaskugel mit Kragen und Antenne
  const [hy, hr] = balls[2]
  context.fillStyle = 'rgba(190, 225, 255, 0.35)'
  context.strokeStyle = 'rgba(235, 245, 255, 0.95)'
  context.lineWidth = 1.2
  context.beginPath()
  context.arc(x, hy, hr * 1.45, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.fillStyle = '#ffffff'
  context.fillRect(x - hr * 1.2, hy + hr * 1.05, hr * 2.4, 1.6)
  context.strokeStyle = '#ffffff'
  context.lineWidth = 0.8
  context.beginPath()
  context.moveTo(x + 2.5, hy - hr * 1.4); context.lineTo(x + 3.5, hy - hr * 1.4 - 3.5)
  context.stroke()
  context.fillStyle = '#ff4a3d'
  context.beginPath()
  context.arc(x + 3.5, hy - hr * 1.4 - 4, 1, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

/** Funkelnder Stern mit vier Strahlen. */
export function createSparkleTexture(): THREE.CanvasTexture {
  return paintedTexture(256, 256, (context) => {
    const glow = context.createRadialGradient(128, 128, 0, 128, 128, 128)
    glow.addColorStop(0, 'rgba(255, 252, 235, 1)')
    glow.addColorStop(0.12, 'rgba(255, 238, 180, 0.75)')
    glow.addColorStop(0.45, 'rgba(255, 214, 130, 0.16)')
    glow.addColorStop(1, 'rgba(255, 214, 130, 0)')
    context.fillStyle = glow
    context.fillRect(0, 0, 256, 256)

    context.translate(128, 128)
    context.fillStyle = 'rgba(255, 250, 228, 0.92)'
    for (let ray = 0; ray < 4; ray++) {
      context.rotate(Math.PI / 2)
      context.beginPath()
      context.moveTo(0, -8)
      context.quadraticCurveTo(40, -3, 124, 0)
      context.quadraticCurveTo(40, 3, 0, 8)
      context.fill()
    }
  }).texture
}

/** Das gleißende Licht hinter einer sich öffnenden Haustür. */
export function createDoorLightTexture(): THREE.CanvasTexture {
  return paintedTexture(128, 256, (context) => {
    const gradient = context.createRadialGradient(64, 150, 6, 64, 140, 150)
    gradient.addColorStop(0, '#fffdf2')
    gradient.addColorStop(0.45, '#fff0bf')
    gradient.addColorStop(1, '#ffc56b')
    context.fillStyle = gradient
    context.fillRect(0, 0, 128, 256)
  }).texture
}

/**
 * Weiche Blende fürs Selfie in der Tür (als `alphaMap`): innen deckend, zum Rand hin
 * sanft durchsichtig – so verschwimmt das Foto im Licht der Tür statt als Scheibe davor zu kleben.
 */
export function createSoftEdgeTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (context) {
    const half = size / 2
    const gradient = context.createRadialGradient(half, half, 0, half, half, half)
    gradient.addColorStop(0, '#fff')
    gradient.addColorStop(0.42, '#fff')
    gradient.addColorStop(0.6, '#d9d9d9')
    gradient.addColorStop(0.75, '#808080')
    gradient.addColorStop(0.88, '#2e2e2e')
    gradient.addColorStop(1, '#000')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  }
  // Reine Maskendaten – ohne Farbraum, sonst würde der Verlauf verzerrt.
  return new THREE.CanvasTexture(canvas)
}

/** Lädt ein Selfie (Data-URL) als Textur. */
export function loadPhotoTexture(dataUrl: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const texture = new THREE.Texture(image)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.needsUpdate = true
      resolve(texture)
    }
    image.onerror = () => reject(new Error('Selfie konnte nicht geladen werden'))
    image.src = dataUrl
  })
}
