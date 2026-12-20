import { BARBER_DAY } from '../../../lib/places.ts'

/*
 * Barber Klaus (Haus 20): Santa hat sich ein ganzes Jahr lang nicht die Haare schneiden lassen.
 *
 * Seine Haare sind 152 Büschel an festen Stellen auf dem Kopf (Oberkopf, Seiten und Hinterkopf,
 * Bart, Schnurrbart). Je Büschel merken wir uns die Länge in Stufen von 1,25 cm, die Form
 * (glatt, Gel, Locken, Zopf) und die Farbe; dazu bis zu 16 Schmuckstücke an Haarspitzen.
 * Daraus baut `strands.ts` die Haare – im Spiel genauso wie später beim Weihnachtsmann auf dem
 * Markt. Nur die Mindestmenge zählt: Insgesamt muss ein gutes Stück ab, alles andere ist frei.
 *
 * Diese Datei kommt ohne three aus: Straße, Ablauf und Vorschau binden sie ins Hauptpaket ein.
 */

export { BARBER_DAY }

/** Länge einer Stufe in Metern. */
export const STEP = 0.0125
/** So viel muss insgesamt ab (gewichtet nach Partien, siehe `removedShare`). */
export const MIN_REMOVED = 0.3
export const MAX_DECOS = 16
/** Schmuck hält erst ab dieser Länge (Stufen). */
export const DECO_MIN = 2
/** Rückgängig reicht so weit zurück (nie gespeichert). */
export const UNDO_LIMIT = 30

export type Zone = 'top' | 'sides' | 'beard' | 'mustache'
export const ZONES: readonly Zone[] = ['top', 'sides', 'beard', 'mustache']

/** 0 glatt, 1 Gel, 2 Locken (am Schnurrbart: gezwirbelt), 3 Zopf. */
export type Form = 0 | 1 | 2 | 3
export const FORM_COUNT = 4

export const DECO_KINDS = ['ballRed', 'ballGold', 'ballBlue', 'bell', 'bow', 'star', 'cane', 'heart'] as const
export type DecoKind = (typeof DECO_KINDS)[number]

export interface Decoration {
  tuft: number
  kind: DecoKind
}

/**
 * Haarfarben. `colors`: eine Farbe – oder ein Muster, das entlang des Büschels wechselt
 * (Zuckerstange: abwechselnd je Haarbausch; Regenbogen: Farbton entlang der Länge).
 */
export interface Dye {
  label: string
  colors: readonly string[]
  pattern?: 'stripes' | 'rainbow'
}

export const DYES: readonly Dye[] = [
  { label: 'Naturweiß', colors: ['#fff8ee'] },
  { label: 'Silber', colors: ['#c9ccd6'] },
  { label: 'Weihnachtsrot', colors: ['#d33b33'] },
  { label: 'Tannengrün', colors: ['#2f7a45'] },
  { label: 'Gold', colors: ['#f2c14e'] },
  { label: 'Himmelblau', colors: ['#63b8ff'] },
  { label: 'Rosa', colors: ['#f08bb0'] },
  { label: 'Lila', colors: ['#8a5ab5'] },
  { label: 'Schoko', colors: ['#6b4129'] },
  { label: 'Mitternacht', colors: ['#2a3350'] },
  { label: 'Zuckerstange', colors: ['#d33b33', '#fff8ee'], pattern: 'stripes' },
  { label: 'Regenbogen', colors: ['#e5484d', '#f2c14e', '#46a758', '#3e8ed0', '#8e4ec6'], pattern: 'rainbow' },
]

// ------------------------------------------------------------------ Die Büschel

/**
 * Wo die Büschel wachsen – fest eingetragen, nie aus Fließkommazahlen errechnet: Die Nummer eines
 * Büschels steckt im Spielstand. Wer hier etwas ändert, macht alte Spielstände ungültig (dann
 * müsste der Code-Präfix auf „B2“ wechseln, und „B1“ bleibt lesbar).
 *
 * Je Zeile: Partie, Polarwinkel θ (Grad, 0 = Scheitel), Azimut φ von … bis (Grad; 0 = Gesicht,
 * positiv zur Seite +x), Anzahl, volle Länge G (Stufen), Breite (m), Ponyfransen?
 * Die Büschel einer Zeile verteilen sich gleichmäßig: φ = von + (bis − von)·(k + ½)/Anzahl.
 */
const TUFT_TABLE: readonly (readonly [Zone, number, number, number, number, number, number, boolean])[] = [
  ['top', 0, 0, 0, 1, 24, 0.028, false],
  ['top', 16, -180, 180, 6, 24, 0.028, false],
  ['top', 32, -180, 180, 12, 24, 0.028, false],
  ['top', 48, -40, 40, 4, 18, 0.028, true],
  ['top', 48, 40, 320, 12, 24, 0.028, false],
  ['sides', 64, 50, 310, 14, 24, 0.028, false],
  ['sides', 80, 62, 298, 12, 24, 0.028, false],
  ['sides', 96, 78, 282, 10, 24, 0.028, false],
  ['sides', 112, 105, 255, 7, 22, 0.028, false],
  ['sides', 126, 130, 230, 4, 20, 0.028, false],
  ['beard', 100, 45, 80, 3, 30, 0.034, false],
  ['beard', 100, -80, -45, 3, 30, 0.034, false],
  ['beard', 112, 28, 95, 4, 38, 0.034, false],
  ['beard', 112, -95, -28, 4, 38, 0.034, false],
  ['beard', 124, 22, 100, 5, 38, 0.034, false],
  ['beard', 124, -100, -22, 5, 38, 0.034, false],
  ['beard', 136, -105, 105, 12, 38, 0.034, false],
  ['beard', 148, -105, 105, 11, 38, 0.034, false],
  ['beard', 160, -100, 100, 9, 38, 0.034, false],
  ['beard', 172, -90, 90, 4, 38, 0.034, false],
  ['mustache', 108, 8, 40, 5, 13, 0.02, false],
  ['mustache', 108, -40, -8, 5, 13, 0.02, false],
]

/** Kopf als Ellipsoid (Halbachsen in m) – genau der Kopf des Weihnachtsmanns auf dem Markt. */
export const HEAD_RADII = [0.21, 0.21, 0.2] as const

export interface Tuft {
  id: number
  zone: Zone
  /** Ponyfransen: hängen über die Augen, solange sie lang sind. */
  fringe: boolean
  theta: number
  phi: number
  /** Volle Länge in Stufen. */
  grown: number
  /** Dicke des Büschels (m). */
  width: number
  /** Wurzel auf dem Kopf und Richtung nach außen (kopflokal, Mitte des Kopfes = 0). */
  root: readonly [number, number, number]
  normal: readonly [number, number, number]
}

let tuftList: Tuft[] | null = null

/** Alle Büschel in fester Reihenfolge (die Nummer ist der Index). */
export function tufts(): readonly Tuft[] {
  if (tuftList) return tuftList
  const list: Tuft[] = []
  const [rx, ry, rz] = HEAD_RADII
  for (const [zone, theta, from, to, count, grown, width, fringe] of TUFT_TABLE) {
    for (let k = 0; k < count; k++) {
      const phi = from + ((to - from) * (k + 0.5)) / count
      const t = (theta * Math.PI) / 180
      const p = (phi * Math.PI) / 180
      const root = [rx * Math.sin(t) * Math.sin(p), ry * Math.cos(t), rz * Math.sin(t) * Math.cos(p)] as const
      const nx = root[0] / (rx * rx)
      const ny = root[1] / (ry * ry)
      const nz = root[2] / (rz * rz)
      const length = Math.hypot(nx, ny, nz)
      list.push({ id: list.length, zone, fringe, theta, phi, grown, width, root, normal: [nx / length, ny / length, nz / length] })
    }
  }
  tuftList = list
  return list
}

export const TUFT_COUNT = 152

const idsByZone = new Map<Zone, number[]>()

/** Die Nummern aller Büschel einer Partie. */
export function zoneIds(zone: Zone): readonly number[] {
  let ids = idsByZone.get(zone)
  if (!ids) {
    ids = tufts().filter((tuft) => tuft.zone === zone).map((tuft) => tuft.id)
    idsByZone.set(zone, ids)
  }
  return ids
}

let mirrors: number[] | null = null

/**
 * Das Gegenstück eines Büschels auf der anderen Kopfseite (links ↔ rechts). Büschel genau in der
 * Mitte (Scheitel, Kinnmitte) sind ihr eigenes Gegenstück. Die Tabelle oben ist dafür spiegelgleich
 * angelegt; ein Test prüft, dass jedes Gegenstück genau passt.
 */
export function mirrorOf(id: number): number {
  if (!mirrors) {
    const list = tufts()
    mirrors = list.map((tuft) => {
      let best = tuft.id
      let bestDistance = Infinity
      for (const other of list) {
        if (other.zone !== tuft.zone) continue
        const distance = Math.hypot(other.root[0] + tuft.root[0], other.root[1] - tuft.root[1], other.root[2] - tuft.root[2])
        if (distance < bestDistance) {
          bestDistance = distance
          best = other.id
        }
      }
      return best
    })
  }
  return mirrors[id] ?? id
}

/** Die Büschel samt ihrer Gegenstücke (jedes nur einmal). */
export function withMirrors(ids: Iterable<number>): number[] {
  const all = new Set<number>()
  for (const id of ids) {
    all.add(id)
    all.add(mirrorOf(id))
  }
  return [...all]
}

// ------------------------------------------------------------------ Eine Frisur

export interface Haircut {
  /** Länge je Büschel in Stufen (0 … volle Länge). */
  len: number[]
  form: Form[]
  /** Index in `DYES`. */
  dye: number[]
  /** Höchstens ein Schmuckstück je Büschel, nach Büschel sortiert. */
  decos: Decoration[]
}

/** Ein Jahr nicht beim Friseur: alles in voller Länge, naturweiß, glatt, ohne Schmuck. */
export function overgrown(): Haircut {
  const list = tufts()
  return {
    len: list.map((tuft) => tuft.grown),
    form: list.map(() => 0 as Form),
    dye: list.map(() => 0),
    decos: [],
  }
}

export function cloneHaircut(h: Haircut): Haircut {
  return { len: [...h.len], form: [...h.form], dye: [...h.dye], decos: h.decos.map((deco) => ({ ...deco })) }
}

/** Was eine Aktion verändert hat: betroffene Büschel und herabgefallener Schmuck. */
export interface Change {
  tufts: number[]
  dropped: Decoration[]
}

const none = (): Change => ({ tufts: [], dropped: [] })

/** Schmuck an zu kurzen Büscheln fällt herunter – wird zurückgegeben, damit er sichtbar runterkullert. */
export function pruneDecos(h: Haircut): Decoration[] {
  const dropped = h.decos.filter((deco) => h.len[deco.tuft] < DECO_MIN)
  if (dropped.length) h.decos = h.decos.filter((deco) => h.len[deco.tuft] >= DECO_MIN)
  return dropped
}

function shorten(h: Haircut, ids: Iterable<number>, length: (current: number, id: number) => number): Change {
  const changed: number[] = []
  for (const id of ids) {
    const next = Math.max(0, Math.min(h.len[id], length(h.len[id], id)))
    if (next !== h.len[id]) {
      h.len[id] = next
      changed.push(id)
    }
  }
  return { tufts: changed, dropped: changed.length ? pruneDecos(h) : [] }
}

/** Schere: Büschel `id` wird an der Stelle `s` (m entlang des Büschels) abgeschnitten. */
export function snipAt(h: Haircut, id: number, s: number): Change {
  const at = Math.floor(s / STEP + 1e-9)
  if (!(id >= 0 && id < h.len.length) || !Number.isFinite(at)) return none()
  return shorten(h, [id], () => at)
}

/** Rasierer mit Aufsatz: alles auf höchstens `guard` Stufen. Egal in welcher Reihenfolge, egal wie oft. */
export function clip(h: Haircut, ids: Iterable<number>, guard: number): Change {
  return shorten(h, ids, () => guard)
}

/** Spitzen schneiden: eine ganze Partie um ein Viertel kürzer. */
export function trimZone(h: Haircut, zone: Zone): Change {
  return shorten(h, zoneIds(zone), (current) => Math.floor((current * 3) / 4))
}

/** Haarwasser: wo es hinkommt, wächst alles wieder in voller Länge. */
export function regrow(h: Haircut, ids: Iterable<number>): Change {
  const list = tufts()
  const changed: number[] = []
  for (const id of ids) {
    if (h.len[id] !== list[id].grown) {
      h.len[id] = list[id].grown
      changed.push(id)
    }
  }
  return { tufts: changed, dropped: [] }
}

/** Kamm: Form ändern – nur wo Haare sind. */
export function setForm(h: Haircut, ids: Iterable<number>, form: Form): Change {
  const changed: number[] = []
  for (const id of ids) {
    if (h.len[id] > 0 && h.form[id] !== form) {
      h.form[id] = form
      changed.push(id)
    }
  }
  return { tufts: changed, dropped: [] }
}

/** Farbe – nur wo Haare sind. */
export function setDye(h: Haircut, ids: Iterable<number>, dye: number): Change {
  const changed: number[] = []
  if (!(dye >= 0 && dye < DYES.length)) return { tufts: changed, dropped: [] }
  for (const id of ids) {
    if (h.len[id] > 0 && h.dye[id] !== dye) {
      h.dye[id] = dye
      changed.push(id)
    }
  }
  return { tufts: changed, dropped: [] }
}

export type DecoResult = 'added' | 'removed' | 'replaced' | 'full' | 'tooShort'

/** Schmuck an die Spitze von `id` hängen; dasselbe nochmal nimmt ihn ab, ein anderes ersetzt ihn. */
export function toggleDeco(h: Haircut, id: number, kind: DecoKind): DecoResult {
  const existing = h.decos.find((deco) => deco.tuft === id)
  if (existing) {
    if (existing.kind === kind) {
      h.decos = h.decos.filter((deco) => deco !== existing)
      return 'removed'
    }
    existing.kind = kind
    return 'replaced'
  }
  if (!(h.len[id] >= DECO_MIN)) return 'tooShort'
  if (h.decos.length >= MAX_DECOS) return 'full'
  h.decos = [...h.decos, { tuft: id, kind }].sort((a, b) => a.tuft - b.tuft)
  return 'added'
}

/**
 * Schmuck symmetrisch: Was an `id` passiert (dranhängen, tauschen, abnehmen), passiert auch am
 * Gegenstück – soweit dort Platz ist und das Haar lang genug.
 */
export function toggleDecoMirrored(h: Haircut, id: number, kind: DecoKind): DecoResult {
  const result = toggleDeco(h, id, kind)
  const twin = mirrorOf(id)
  if (twin === id) return result
  const there = h.decos.find((deco) => deco.tuft === twin)
  if ((result === 'added' || result === 'replaced') && there?.kind !== kind) toggleDeco(h, twin, kind)
  else if (result === 'removed' && there?.kind === kind) toggleDeco(h, twin, kind)
  return result
}

/** Die nächste freie Haarspitze einer Partie für Schmuck (fest gewählt, nicht zufällig) – oder null. */
export function nextFreeTip(h: Haircut, zone: Zone): number | null {
  const taken = new Set(h.decos.map((deco) => deco.tuft))
  const candidates = zoneIds(zone).filter((id) => h.len[id] >= DECO_MIN && !taken.has(id))
  if (!candidates.length) return null
  return candidates[(h.decos.length * 7) % candidates.length]
}

// ------------------------------------------------------------------ Mindestmenge

/** So viel zählt jede Partie zur Mindestmenge (zusammen 1). */
const SHARE = { scalp: 0.45, beard: 0.45, mustache: 0.1 } as const

/**
 * Wie viel insgesamt ab ist (0 … 1): je Partie der abgeschnittene Anteil ihrer vollen Länge,
 * gewichtet – Kopfhaar 45 %, Bart 45 %, Schnurrbart 10 %. Form, Farbe und Schmuck zählen nicht.
 */
export function removedShare(h: Haircut): number {
  const list = tufts()
  const sums = { scalp: [0, 0], beard: [0, 0], mustache: [0, 0] }
  for (const tuft of list) {
    const part = tuft.zone === 'top' || tuft.zone === 'sides' ? sums.scalp : sums[tuft.zone]
    part[0] += h.len[tuft.id]
    part[1] += tuft.grown
  }
  return (Object.keys(SHARE) as (keyof typeof SHARE)[]).reduce(
    (total, key) => total + SHARE[key] * (1 - sums[key][0] / sums[key][1]),
    0,
  )
}

export function canFinish(h: Haircut): boolean {
  return removedShare(h) >= MIN_REMOVED - 1e-9
}

/** Für die Anzeige: ganze Prozent, nie aufgerundet. */
export function removedPercent(h: Haircut): number {
  return Math.floor(removedShare(h) * 100 + 1e-9)
}

// ------------------------------------------------------------------ Ideen

export const PRESETS = ['irokese', 'wikinger', 'zwirbel', 'glatze', 'punk'] as const
export type Preset = (typeof PRESETS)[number]

export const PRESET_LABELS: Record<Preset, string> = {
  irokese: 'Irokese in Weihnachtsrot',
  wikinger: 'Wikinger mit Zöpfen',
  zwirbel: 'Goldener Zwirbelbart',
  glatze: 'Glatze mit Glöckchenbart',
  punk: 'Weihnachts-Punk',
}

/** Eine fertige Frisur-Idee – immer von ganz vorn (ausgewachsen), damit sie genau so aussieht. */
export function applyPreset(name: Preset): Haircut {
  const h = overgrown()
  const list = tufts()
  const set = (zone: Zone | 'scalp', len: number, form: Form = 0, dye = 0) => {
    for (const tuft of list) {
      if (zone === 'scalp' ? tuft.zone !== 'top' && tuft.zone !== 'sides' : tuft.zone !== zone) continue
      h.len[tuft.id] = Math.min(len, tuft.grown)
      h.form[tuft.id] = form
      h.dye[tuft.id] = dye
    }
  }
  const decorate = (zone: Zone, kinds: readonly DecoKind[]) => {
    for (const kind of kinds) {
      const id = nextFreeTip(h, zone)
      if (id !== null) toggleDeco(h, id, kind)
    }
  }
  switch (name) {
    case 'irokese':
      set('top', 99, 1, 2)
      set('sides', 0)
      set('beard', 6)
      set('mustache', 6)
      break
    case 'wikinger':
      set('top', 10)
      set('sides', 12, 3)
      set('beard', 26, 3)
      set('mustache', 8)
      decorate('beard', ['ballGold', 'ballGold'])
      break
    case 'zwirbel':
      set('scalp', 4)
      set('beard', 3)
      set('mustache', 13, 2, 4)
      break
    case 'glatze':
      set('scalp', 0)
      set('beard', 30)
      set('mustache', 10)
      decorate('beard', ['bell', 'bell', 'bell'])
      break
    case 'punk':
      set('top', 99, 1)
      // Rot und Grün im Wechsel – spiegelgleich (das Gegenstück bekommt dieselbe Farbe)
      for (const id of zoneIds('top')) h.dye[id] = Math.min(id, mirrorOf(id)) % 2 ? 2 : 3
      set('sides', 1)
      set('beard', 8, 1, 7)
      set('mustache', 4)
      break
  }
  return h
}

// ------------------------------------------------------------------ Urteil

/** Was Santa im Spiegel zu seiner neuen Frisur sagt (die erste passende Zeile gewinnt). */
export function verdict(h: Haircut): string {
  const list = tufts()
  const scalp = list.filter((tuft) => tuft.zone === 'top' || tuft.zone === 'sides')
  const beard = zoneIds('beard')
  const top = zoneIds('top').filter((id) => h.len[id] > 0)
  const sides = zoneIds('sides')
  if (scalp.filter((tuft) => h.len[tuft.id] === 0).length >= 0.8 * scalp.length) return 'Blank poliert wie eine Christbaumkugel!'
  if (top.length && top.filter((id) => h.form[id] === 1).length * 2 > top.length && sides.filter((id) => h.len[id] <= 3).length >= 0.7 * sides.length) {
    return 'Rock’n’Roll, Rudolph!'
  }
  if (new Set(list.filter((tuft) => h.len[tuft.id] > 0).map((tuft) => h.dye[tuft.id])).size >= 4) return 'So bunt wie ein Christbaum!'
  if (beard.every((id) => h.len[id] === 0)) return 'Glatt rasiert – die Rentiere werden staunen!'
  if (list.filter((tuft) => h.len[tuft.id] > 0 && h.form[tuft.id] === 3).length >= 10) return 'Ein echter Wikinger-Weihnachtsmann!'
  if (h.decos.length >= 8) return 'Schmuck am Mann – der Glanz des Jahres!'
  return 'Schick, schick – wie aus dem Ei gepellt!'
}

// ------------------------------------------------------------------ Code für den Spielstand

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const PREFIX = 'B1'

/**
 * Eine Frisur als kurzer Text (355 Zeichen bei 16 Schmuckstücken): „B1“, je Büschel ein Zeichen
 * Länge und eines für Form·16 + Farbe, ein Punkt, dann je Schmuckstück drei Zeichen.
 */
export function encodeHaircut(h: Haircut): string {
  let code = PREFIX
  for (let i = 0; i < TUFT_COUNT; i++) code += ALPHABET[h.len[i]] + ALPHABET[h.form[i] * 16 + h.dye[i]]
  code += '.'
  for (const deco of [...h.decos].sort((a, b) => a.tuft - b.tuft)) {
    code += ALPHABET[deco.tuft >> 6] + ALPHABET[deco.tuft & 63] + ALPHABET[DECO_KINDS.indexOf(deco.kind)]
  }
  return code
}

/** Liest einen Code – streng: alles Unstimmige ergibt null (wirft nie). */
export function decodeHaircut(value: unknown): Haircut | null {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return null
  const dot = PREFIX.length + TUFT_COUNT * 2
  if (value.length < dot + 1 || value[dot] !== '.' || (value.length - dot - 1) % 3 !== 0) return null
  const digit = (i: number) => ALPHABET.indexOf(value[i])
  const list = tufts()
  const h: Haircut = { len: [], form: [], dye: [], decos: [] }
  for (let i = 0; i < TUFT_COUNT; i++) {
    const len = digit(PREFIX.length + i * 2)
    const look = digit(PREFIX.length + i * 2 + 1)
    if (len < 0 || look < 0 || len > list[i].grown) return null
    const form = Math.floor(look / 16)
    const dye = look % 16
    if (form >= FORM_COUNT || dye >= DYES.length) return null
    h.len.push(len)
    h.form.push(form as Form)
    h.dye.push(dye)
  }
  const count = (value.length - dot - 1) / 3
  if (count > MAX_DECOS) return null
  let last = -1
  for (let k = 0; k < count; k++) {
    const at = dot + 1 + k * 3
    const high = digit(at)
    const low = digit(at + 1)
    const kind = digit(at + 2)
    if (high < 0 || low < 0 || kind < 0 || kind >= DECO_KINDS.length) return null
    const tuft = high * 64 + low
    if (tuft >= TUFT_COUNT || tuft <= last || h.len[tuft] < DECO_MIN) return null
    last = tuft
    h.decos.push({ tuft, kind: DECO_KINDS[kind] })
  }
  return h
}

// ------------------------------------------------------------------ Spielstand

/**
 * Gespeichert wird `{ v: 1, cut, done }`: `cut` ist die Frisur, an der gerade geschnitten wird,
 * `done` die zuletzt fertig gemachte – die trägt Santa auf dem Weihnachtsmarkt. `done` geht nie
 * verloren (siehe `keepFinished`), auch nicht bei einer abgebrochenen Wiederholung.
 */
export interface BarberSave {
  v: 1
  cut: string | null
  done: string | null
}

export function serializeBarber(cut: Haircut | null, done: Haircut | null): BarberSave {
  return { v: 1, cut: cut ? encodeHaircut(cut) : null, done: done ? encodeHaircut(done) : null }
}

export function restoreBarber(value: unknown): { cut: Haircut | null; done: Haircut | null } {
  if (!value || typeof value !== 'object') return { cut: null, done: null }
  const saved = value as Partial<Record<'v' | 'cut' | 'done', unknown>>
  if (saved.v !== 1) return { cut: null, done: null }
  return { cut: decodeHaircut(saved.cut), done: decodeHaircut(saved.done) }
}

/** Die zuletzt fertig gemachte Frisur aus einem Spielstand (als sauberer Code) – oder null. */
export function finishedHaircut(value: unknown): string | null {
  const done = restoreBarber(value).done
  return done ? encodeHaircut(done) : null
}

/**
 * Beim Speichern: Hat der neue Stand keine fertige Frisur, bleibt die bisherige erhalten.
 * So kann ein angefangener oder abgebrochener neuer Schnitt Santas Frisur nie löschen.
 */
export function keepFinished(previous: unknown, next: unknown): unknown {
  if (!next || typeof next !== 'object' || Array.isArray(next)) return next
  const kept = finishedHaircut(previous)
  if (!kept || decodeHaircut((next as { done?: unknown }).done)) return next
  return { ...(next as Record<string, unknown>), done: kept }
}

export type Stage = 'intro' | 'play' | 'reveal' | 'done'

export interface Visit {
  cut: Haircut
  stage: Stage
  /** Gibt es schon eine fertige Frisur, darf man jederzeit an ihr weiterschneiden statt von vorn. */
  offerLast: Haircut | null
  /** Ein angefangener Schnitt geht weiter. */
  resumed: boolean
}

/**
 * Wie ein Besuch beginnt: Ein angefangener Schnitt geht weiter. Wurde „Fertig“ gedrückt, die
 * Überraschung aber noch nicht geöffnet, steht Santa fertig da. Sonst ist alles nachgewachsen.
 */
export function startVisit(saved: { cut: Haircut | null; done: Haircut | null }, completedBefore: boolean, latestDone: Haircut | null, reducedMotion: boolean): Visit {
  const last = latestDone ?? saved.done
  if (saved.cut) return { cut: cloneHaircut(saved.cut), stage: 'play', offerLast: last ? cloneHaircut(last) : null, resumed: true }
  if (saved.done && !completedBefore) return { cut: cloneHaircut(saved.done), stage: 'done', offerLast: null, resumed: false }
  return { cut: overgrown(), stage: reducedMotion ? 'play' : 'intro', offerLast: last ? cloneHaircut(last) : null, resumed: false }
}
