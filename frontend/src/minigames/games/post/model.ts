import { createRandom, hashSeed } from '../../../lib/rng.ts'
import type { Random } from '../../../lib/rng.ts'

/**
 * Der Weihnachts-Postschalter: Kundschaft schiebt einen Wunschzettel über die
 * Theke, man liest heraus, was hinein soll, packt ein, beschriftet, stempelt.
 * Alles hier ist reine Logik – die Briefe werden pro Tag fest ausgewürfelt.
 */

export const GIFTS = [
  { value: 'penguin', label: 'Kuschelpinguin', family: 'cuddle', a: 'einen Kuschelpinguin', none: 'keinen Kuschelpinguin' },
  { value: 'teddy', label: 'Teddybär', family: 'cuddle', a: 'einen Teddybären', none: 'keinen Teddybären' },
  { value: 'paints', label: 'Malkasten', family: 'paint', a: 'einen Malkasten', none: 'keinen Malkasten' },
  { value: 'crayons', label: 'Buntstifte', family: 'paint', a: 'Buntstifte', none: 'keine Buntstifte' },
  { value: 'drum', label: 'Trommel', family: 'music', a: 'eine Trommel', none: 'keine Trommel' },
  { value: 'flute', label: 'Blockflöte', family: 'music', a: 'eine Blockflöte', none: 'keine Blockflöte' },
  { value: 'sled', label: 'Schlitten', family: 'snow', a: 'einen Schlitten', none: 'keinen Schlitten' },
  { value: 'skates', label: 'Schlittschuhe', family: 'snow', a: 'Schlittschuhe', none: 'keine Schlittschuhe' },
  { value: 'telescope', label: 'Fernrohr', family: 'sky', a: 'ein Fernrohr', none: 'kein Fernrohr' },
  { value: 'rocket', label: 'Rakete', family: 'sky', a: 'eine Spielzeugrakete', none: 'keine Rakete' },
] as const

const FAMILIES = {
  cuddle: ['was zum Kuscheln für abends im Bett', 'was Weiches zum Knuddeln'],
  paint: ['was zum Malen, für ganz viele Bilder für Oma', 'was, womit man ganz bunte Bilder malt'],
  music: ['was, womit man Musik machen kann', 'was zum Musikmachen für unsere Hausband'],
  snow: ['was für draußen im Schnee', 'was, womit man im Winter draußen ganz schnell wird'],
  sky: ['was mit Sternen und Weltall', 'was für kleine Astronauten'],
} as const

export const PAPERS = [
  { value: 'red', label: 'Rot', color: '#c8443f', dark: '#9b2f2d', riddles: ['die Farbe von Feuerwehrautos', 'die Farbe von reifen Erdbeeren'] },
  { value: 'green', label: 'Grün', color: '#3f8a5a', dark: '#2c6642', riddles: ['die Farbe von Tannennadeln', 'die Farbe von Laubfröschen'] },
  { value: 'blue', label: 'Blau', color: '#3d74b8', dark: '#2b5590', riddles: ['die Farbe vom Meer', 'die Farbe vom Himmel im Sommer'] },
  { value: 'gold', label: 'Gold', color: '#e0ad3c', dark: '#b8862a', riddles: ['die Farbe vom Stern auf der Tannenspitze', 'die Farbe von einem Piratenschatz'] },
  { value: 'purple', label: 'Lila', color: '#8a5aa8', dark: '#683f84', riddles: ['die Farbe von Pflaumen', 'die Farbe von Veilchen'] },
] as const

export const RIBBONS = [
  { value: 'snow', label: 'Schneeweiß', color: '#fbf7ee', stripe: '#d9d3c4' },
  { value: 'candy', label: 'Zuckerstange', color: '#fbf7ee', stripe: '#d24a45' },
  { value: 'gold', label: 'Goldkordel', color: '#efc65a', stripe: '#c39232' },
] as const

export const STAMPS = [
  { value: 'hamburg', label: 'Hamburg', direct: 'in Hamburg', riddles: ['da, wo es ganz oft regnet und alle Fischbrötchen essen', 'gleich beim großen Hafen mit den Containerschiffen'] },
  { value: 'alps', label: 'Alpen', direct: 'in den Alpen', riddles: ['ganz oben in den Bergen, wo die Kühe Glocken umhaben', 'da, wo man im Sommer wandert und im Winter Ski fährt'] },
  { value: 'coast', label: 'Nordsee', direct: 'an der Nordsee', riddles: ['am Meer, gleich neben dem rot-weißen Leuchtturm', 'da, wo das Meer zweimal am Tag einfach wegläuft'] },
  { value: 'forest', label: 'Schwarzwald', direct: 'im Schwarzwald', riddles: ['mitten im Wald, wo es die Kuckucksuhren gibt', 'zwischen ganz vielen Tannen, wo morgens die Rehe vorm Fenster stehen'] },
  { value: 'southpole', label: 'Südpol', direct: 'am Südpol', riddles: ['ganz unten auf der Weltkugel, wo es nur Eis gibt', 'da, wo es noch kälter ist als bei dir am Nordpol'] },
] as const

type Gender = 'f' | 'm'

/** Wer an den Schalter kommt – mit Namen für sich und die Geschwister. */
export const CUSTOMERS = {
  girl: { label: 'ein Mädchen', names: [['Mila', 'f'], ['Frieda', 'f'], ['Ole', 'm'], ['Lotta', 'f']] },
  boy: { label: 'ein Junge', names: [['Jonas', 'm'], ['Emil', 'm'], ['Ida', 'f'], ['Paul', 'm']] },
  penguin: { label: 'ein Pinguin', names: [['Pepe', 'm'], ['Pina', 'f'], ['Pünktchen', 'f'], ['Paco', 'm']] },
  squirrel: { label: 'ein Eichhörnchen', names: [['Krümel', 'm'], ['Haselnuss', 'f'], ['Flitz', 'm'], ['Zimt', 'f']] },
  snowman: { label: 'ein Schneemann', names: [['Knut', 'm'], ['Flocke', 'f'], ['Kalle', 'm'], ['Firn', 'm']] },
  polarbear: { label: 'ein Eisbär', names: [['Bruno', 'm'], ['Tilda', 'f'], ['Brummi', 'm'], ['Nanuk', 'm']] },
} as const satisfies Record<string, { label: string; names: readonly (readonly [string, Gender])[] }>

export type GiftValue = typeof GIFTS[number]['value']
export type PaperValue = typeof PAPERS[number]['value']
export type RibbonValue = typeof RIBBONS[number]['value']
export type StampValue = typeof STAMPS[number]['value']
export type CustomerKind = keyof typeof CUSTOMERS

/** Was die Kundschaft prüft. Die Schleife darf man sich frei aussuchen. */
export const CHECKED = ['gift', 'paper', 'name', 'stamp'] as const
export type CheckedField = typeof CHECKED[number]
export const CHECKED_LABELS: Record<CheckedField, string> = { gift: 'Geschenk', paper: 'Papier', name: 'Anhänger', stamp: 'Stempel' }

export const ORDER_COUNT = 5

export interface Line {
  text: string
  /** Steht hier der Hinweis für dieses Feld? Dann zeigt die Kundschaft bei einem Fehler darauf. */
  field?: CheckedField
}

export interface Order {
  customer: CustomerKind
  /** Wer den Brief schreibt und am Schalter steht. */
  sender: string
  gift: GiftValue
  paper: PaperValue
  stamp: StampValue
  /** Der Name, der auf den Anhänger gehört. */
  name: string
  /** Drei Namen zur Auswahl auf dem Anhänger-Block. */
  names: string[]
  letter: Line[]
  speech: Line
}

export interface Parcel {
  gift: GiftValue | null
  paper: PaperValue | null
  ribbon: RibbonValue | null
  name: string | null
  stamp: StampValue | null
}

export interface PostState {
  version: 1
  orderIndex: number
  parcel: Parcel
  served: boolean
}

export type PostAction =
  | { type: 'take'; gift: string }
  | { type: 'wrap'; paper: string }
  | { type: 'tie'; ribbon: string }
  | { type: 'label'; name: string }
  | { type: 'stamp'; stamp: string }
  | { type: 'unpack' }
  | { type: 'serve' }
  | { type: 'next-order' }

/** Die Schritte in der Reihenfolge, in der die Schublade sie anbietet. */
export const STEPS = ['gift', 'paper', 'ribbon', 'name', 'stamp'] as const
export type Step = typeof STEPS[number]

const EMPTY: Parcel = { gift: null, paper: null, ribbon: null, name: null, stamp: null }

export function giftOf(value: string | null) { return GIFTS.find((gift) => gift.value === value) }
export function paperOf(value: string | null) { return PAPERS.find((paper) => paper.value === value) }
export function ribbonOf(value: string | null) { return RIBBONS.find((ribbon) => ribbon.value === value) }
export function stampOf(value: string | null) { return STAMPS.find((stamp) => stamp.value === value) }

const GREETINGS = ['Lieber Weihnachtsmann,', 'Liber Weihnachtsmann,', 'Hallo lieber Weihnachtsmann!', 'Lieber Weinachtsmann,']
const GOOD = [
  'ich war dieses Jahr fast imer artig.',
  'ich hab dieses Jahr fiel im Haushalt geholfen.',
  'ich hab sogar mein Zimmer aufgeräumt (fast).',
  'ich hab dieses Jahr jeden Tag Zähne geputzt. Ehrlich!',
  'ich hab nur ganz wenig gemeckert dieses Jahr.',
]
const REASONS = ['davon hab ich schon drei', 'das hatte ich letztes Jahr schon', 'das hat Opa schon versprochen', 'das hat der Hund gefressen']
const HELLOS = ['Hallo! Hier ist mein Wunschzettel.', 'Guten Tag! Kann der noch mit zum Nordpol?', 'Hier, bitte! Ganz schön geschrieben, oder?', 'Puh, geschafft! Mein Wunschzettel.']

function shuffle<T>(random: Random, items: readonly T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = random.int(0, i)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const sibling = (gender: Gender, name: string, accusative = false) => gender === 'f'
  ? `meine kleine Schwester ${name}`
  : `${accusative ? 'meinen kleinen' : 'mein kleiner'} Bruder ${name}`

/**
 * Fünf Briefe, jeder etwas kniffliger:
 *   1. alles steht direkt drin,
 *   2. Farbe und Wohnort als Rätsel,
 *   3. dazu „bloß kein …“ und ein Geschwisterkind im Brief,
 *   4. das „bloß kein …“ sagt die Kundschaft erst am Schalter,
 *   5. das Geschenk ist fürs Geschwisterkind, und am Schalter ändert sich die Farbe.
 */
export function createOrders(day: number): Order[] {
  const random = createRandom(hashSeed('post-counter-v1', day))
  const customers = shuffle(random, Object.keys(CUSTOMERS) as CustomerKind[])
  const stamps = shuffle(random, STAMPS)
  const papers = shuffle(random, PAPERS)
  const families = shuffle(random, Object.keys(FAMILIES) as (keyof typeof FAMILIES)[])
  const greetings = shuffle(random, GREETINGS)
  const good = shuffle(random, GOOD)
  const hellos = shuffle(random, HELLOS)

  return Array.from({ length: ORDER_COUNT }, (_, index) => {
    const customer = customers[index]
    // Das Mädchen heißt wie ein Mädchen, der Junge wie ein Junge – die Tiere nehmen's nicht so genau.
    const wantedGender: Gender | null = customer === 'girl' ? 'f' : customer === 'boy' ? 'm' : null
    const pool = shuffle<readonly [string, Gender]>(random, CUSTOMERS[customer].names)
    const own = pool.find(([, gender]) => !wantedGender || gender === wantedGender) ?? pool[0]
    const [other, third] = pool.filter((entry) => entry !== own)
    const [sender, senderGender] = own
    const [brother, brotherGender] = other
    const stamp = stamps[index]
    const paper = papers[index]
    const family = families[index]
    const [wanted, unwanted] = shuffle(random, GIFTS.filter((gift) => gift.family === family))
    const familyText = random.pick(FAMILIES[family])
    const forSibling = index === 4
    const name = forSibling ? brother : sender

    const lines: Line[] = [{ text: greetings[index % greetings.length] }, { text: capitalize(good[index % good.length]) }]
    lines.push(index === 0
      ? { text: `Ich wohne ${stamp.direct}.`, field: 'stamp' }
      : { text: `Ich wohne ${random.pick(stamp.riddles)}.`, field: 'stamp' })
    if (forSibling) lines.push({ text: `Das Geschenk ist diesmal aber nicht für mich, sondern für ${sibling(brotherGender, brother, true)}.`, field: 'name' })
    if (index < 2) lines.push({ text: `Ich wünsche mir ${familyText}, am liebsten ${wanted.a}.`, field: 'gift' })
    else if (index === 3) lines.push({ text: `Ich wünsche mir ${familyText}.` })
    else lines.push({ text: `${forSibling ? `${brotherGender === 'f' ? 'Sie' : 'Er'} wünscht sich` : 'Ich wünsche mir'} ${familyText}. Aber bloß ${unwanted.none}, ${random.pick(REASONS)}!`, field: 'gift' })

    let speech: Line = { text: hellos[index % hellos.length] }
    let finalPaper: PaperValue = paper.value
    if (index === 0) lines.push({ text: `Bitte pack es in ${paper.label} ein.`, field: 'paper' })
    else if (index < 4) lines.push({ text: `Bitte in meiner Lieblingsfarbe einpacken: ${random.pick(paper.riddles)}.`, field: 'paper' })
    else {
      const changed = papers[0]
      lines.push({ text: `Bitte in ${brotherGender === 'f' ? 'ihrer' : 'seiner'} Lieblingsfarbe einpacken: ${random.pick(paper.riddles)}.` })
      finalPaper = changed.value
      speech = { text: `Ach, ${brother} hat es sich anders überlegt: Doch lieber in ${changed.label}!`, field: 'paper' }
    }
    if (index === 3) speech = { text: `Hier, mein Wunschzettel! Und bloß ${unwanted.none} – ${random.pick(REASONS)}!`, field: 'gift' }
    if (index === 2 || index === 3) lines.push({ text: `${capitalize(sibling(brotherGender, brother))} wünscht sich auch was, aber ${brotherGender === 'f' ? 'die' : 'der'} schreibt selber.` })
    lines.push({ text: `${senderGender === 'f' ? 'Deine' : 'Dein'} ${sender}`, field: forSibling ? undefined : 'name' })

    const names = shuffle(random, [sender, brother, third[0]])
    return { customer, sender, gift: wanted.value, paper: finalPaper, stamp: stamp.value, name, names, letter: lines, speech }
  })
}

export function freshGame(orderIndex = 0): PostState {
  return { version: 1, orderIndex, parcel: { ...EMPTY }, served: false }
}

/** Der Schritt, der als nächstes dran ist – oder null, wenn das Päckchen fertig ist. */
export function nextStep(parcel: Parcel): Step | null {
  return STEPS.find((step) => parcel[step] === null) ?? null
}

/** Welche Schritte man gerade (noch) anfassen darf. */
export function canChange(parcel: Parcel, step: Step): boolean {
  switch (step) {
    case 'gift': return parcel.paper === null
    case 'paper': return parcel.gift !== null && parcel.ribbon === null
    case 'ribbon': return parcel.paper !== null
    case 'name': case 'stamp': return parcel.ribbon !== null
  }
}

export function isComplete(parcel: Parcel): boolean {
  return nextStep(parcel) === null
}

export function mismatches(parcel: Parcel, order: Order): CheckedField[] {
  return CHECKED.filter((field) => parcel[field] !== order[field])
}

/** Die Zeile, auf die die Kundschaft bei einem Fehler zeigt. */
export function clueFor(order: Order, field: CheckedField): { text: string; spoken: boolean } {
  if (order.speech.field === field) return { text: order.speech.text, spoken: true }
  const line = order.letter.find((candidate) => candidate.field === field)
  return { text: line?.text ?? '', spoken: false }
}

function validParcel(value: unknown, order: Order): Parcel | null {
  if (!value || typeof value !== 'object') return null
  const saved = value as Record<string, unknown>
  const parcel: Parcel = { ...EMPTY }
  const checks: Record<Step, (candidate: unknown) => boolean> = {
    gift: (candidate) => giftOf(candidate as string) !== undefined,
    paper: (candidate) => paperOf(candidate as string) !== undefined,
    ribbon: (candidate) => ribbonOf(candidate as string) !== undefined,
    name: (candidate) => typeof candidate === 'string' && order.names.includes(candidate),
    stamp: (candidate) => stampOf(candidate as string) !== undefined,
  }
  for (const step of STEPS) {
    const candidate = saved[step]
    if (candidate === null || candidate === undefined) continue
    if (typeof candidate !== 'string' || !checks[step](candidate)) return null
    Object.assign(parcel, { [step]: candidate })
  }
  // Kein Papier ohne Geschenk, keine Schleife ohne Papier, kein Anhänger ohne Schleife.
  if ((parcel.paper && !parcel.gift) || (parcel.ribbon && !parcel.paper) || ((parcel.name || parcel.stamp) && !parcel.ribbon)) return null
  return parcel
}

/** Spielstände sind Browserdaten und können auch aus einer älteren Version stammen. */
export function restoreGame(value: unknown, orders: readonly Order[]): PostState {
  const fallback = freshGame()
  if (!value || typeof value !== 'object') return fallback
  const saved = value as Record<string, unknown>
  if (saved.version !== 1 || !Number.isInteger(saved.orderIndex) || typeof saved.served !== 'boolean') return fallback
  const orderIndex = saved.orderIndex as number
  if (orderIndex < 0 || orderIndex >= orders.length) return fallback
  const parcel = validParcel(saved.parcel, orders[orderIndex])
  if (!parcel) return freshGame(orderIndex)
  if (saved.served && (!isComplete(parcel) || mismatches(parcel, orders[orderIndex]).length > 0)) return freshGame(orderIndex)
  return { version: 1, orderIndex, parcel, served: saved.served }
}

export function startGame(value: unknown, orders: readonly Order[], completedBefore: boolean): PostState {
  const restored = restoreGame(value, orders)
  return completedBefore && restored.served && restored.orderIndex === orders.length - 1 ? freshGame() : restored
}

export function updateGame(state: PostState, action: PostAction, orders: readonly Order[]): PostState {
  if (action.type === 'next-order') {
    return state.served && state.orderIndex < orders.length - 1 ? freshGame(state.orderIndex + 1) : state
  }
  if (state.served) return state
  const { parcel } = state
  const set = (step: Step, value: string, valid: boolean) => valid && canChange(parcel, step)
    ? { ...state, parcel: { ...parcel, [step]: value } }
    : state
  switch (action.type) {
    case 'take': return set('gift', action.gift, giftOf(action.gift) !== undefined)
    case 'wrap': return set('paper', action.paper, paperOf(action.paper) !== undefined)
    case 'tie': return set('ribbon', action.ribbon, ribbonOf(action.ribbon) !== undefined)
    case 'label': return set('name', action.name, orders[state.orderIndex].names.includes(action.name))
    case 'stamp': return set('stamp', action.stamp, stampOf(action.stamp) !== undefined)
    case 'unpack': return freshGame(state.orderIndex)
    case 'serve':
      return isComplete(parcel) && mismatches(parcel, orders[state.orderIndex]).length === 0 ? { ...state, served: true } : state
  }
}
