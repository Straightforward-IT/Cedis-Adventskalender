/**
 * Stollen-Bergbau (Haus 17): Unter dem Haus steckt ein riesiger Christstollen in der Erde.
 * Man gräbt sich von der Lorenbahn aus Block für Block hinein, sammelt Rosinen und stößt
 * ganz unten auf den Marzipankern. Verlieren kann man nicht.
 *
 * Das Raster: Spalte 0 … COLS−1 von links nach rechts, Zeile 0 … ROWS−1 von oben nach unten.
 * Über Zeile 0 liegt der Stollengang mit der Lore – von dort aus beginnt das Graben.
 */

export const COLS = 9
export const ROWS = 16
/** So viele Rosinen müssen in die Lore. Im Kuchen stecken ein paar mehr. */
export const GOAL = 10

export type Kind = 'sugar' | 'dough' | 'peel' | 'almond' | 'raisin' | 'marzipan' | 'bone' | 'burrow' | 'floor'

/**
 * Der Querschnitt durch den Stollen.
 *   s Puderzuckerkruste · . Teig · p Zitronat/Orangeat · a Mandel · r Rosine
 *   b Rentierskelett (bleibt in der Wand) · h Bau des Osterhasen (hohl)
 *   f festgetretener Boden unter dem Bau (bleibt, damit der Hase nicht hinunterpurzelt) · m Marzipankern
 */
const LAYOUT = [
  'sssssssss',
  '..p....a.',
  '.r...p...',
  '....a..r.',
  'p.r......',
  '.....bbb.',
  '..a..bbbr',
  '.r...p...',
  '...r..a..',
  'p......r.',
  'hhh..p...',
  'hhh.r..a.',
  'fff....r.',
  '.r..a.p..',
  '...mmm.r.',
  '.a.mmmr..',
] as const

const KIND: Record<string, Kind> = {
  s: 'sugar', '.': 'dough', p: 'peel', a: 'almond', r: 'raisin', b: 'bone', h: 'burrow', f: 'floor', m: 'marzipan',
}

/** So oft muss man zuschlagen. Der Marzipankern ist ein Stück – alle Treffer zählen zusammen. */
export const HITS: Record<Kind, number> = {
  sugar: 1, dough: 1, raisin: 1, peel: 2, almond: 3, marzipan: 4, bone: Infinity, floor: Infinity, burrow: 0,
}

export const KINDS: readonly Kind[] = LAYOUT.flatMap((row) => [...row].map((ch) => KIND[ch]))

export const index = (col: number, row: number) => row * COLS + col
export const colOf = (i: number) => i % COLS
export const rowOf = (i: number) => Math.floor(i / COLS)

/** Alle Felder einer Sorte (z. B. die sechs des Marzipankerns). */
export const cellsOf = (kind: Kind) => KINDS.flatMap((k, i) => (k === kind ? [i] : []))

export const TOTAL_RAISINS = cellsOf('raisin').length

export interface Mine {
  /** Ausgehöhlt (gegraben – oder der Bau des Osterhasen). */
  open: boolean[]
  /** Treffer, die ein Feld schon abbekommen hat. */
  hits: number[]
  /** Treffer auf den Marzipankern. */
  coreHits: number
  raisins: number
  marzipan: boolean
  /** Schon entdeckt: das Rentierskelett in der Wand, der schlafende Osterhase. */
  bones: boolean
  bunny: boolean
}

export type Discovery = 'bones' | 'bunny'

export type DigResult =
  | { ok: false; reason: 'open' | 'far' | 'bone' | 'floor' }
  | {
      ok: true
      kind: Kind
      /** Ist das Feld (bzw. der ganze Marzipankern) jetzt durch? */
      broke: boolean
      /** Wie viele Schläge noch fehlen. */
      left: number
      /** Felder, die dabei frei wurden (beim Bau des Osterhasen auch der ganze Bau). */
      opened: number[]
      raisin: boolean
      marzipan: boolean
      discovered: Discovery[]
    }

function neighbours(i: number): number[] {
  const c = colOf(i)
  const r = rowOf(i)
  const out: number[] = []
  if (c > 0) out.push(i - 1)
  if (c < COLS - 1) out.push(i + 1)
  if (r > 0) out.push(i - COLS)
  if (r < ROWS - 1) out.push(i + COLS)
  return out
}

/**
 * Welche offenen Felder mit dem Gang verbunden sind – nur von dort aus kommt man weiter.
 * Der Bau des Osterhasen ist zwar hohl, liegt aber abgeschlossen im Teig, bis man hineingräbt.
 */
export function reachable(mine: Mine): boolean[] {
  const seen = new Array<boolean>(KINDS.length).fill(false)
  const queue: number[] = []
  for (let c = 0; c < COLS; c++) {
    if (mine.open[c]) {
      seen[c] = true
      queue.push(c)
    }
  }
  while (queue.length) {
    const i = queue.pop()!
    for (const n of neighbours(i)) {
      if (!seen[n] && mine.open[n]) {
        seen[n] = true
        queue.push(n)
      }
    }
  }
  return seen
}

/** Grenzt das Feld an den Gang (oder liegt es in Zeile 0 direkt unter den Schienen)? */
export function canReach(mine: Mine, i: number, reach = reachable(mine)): boolean {
  if (mine.open[i]) return false
  if (rowOf(i) === 0) return true
  return neighbours(i).some((n) => reach[n])
}

/**
 * Wie weit das Licht der Grubenlampe reicht: 0 = direkt am Gang, 1 = eins dahinter,
 * Infinity = im Dunkeln. Rosinen sieht man bis zur Entfernung 2 schimmern.
 */
export function lightDistance(mine: Mine, reach = reachable(mine)): number[] {
  const dist = new Array<number>(KINDS.length).fill(Infinity)
  const queue: number[] = []
  for (let i = 0; i < KINDS.length; i++) {
    if (reach[i]) {
      dist[i] = 0
      queue.push(i)
    } else if (rowOf(i) === 0) {
      // Die oberste Kruste liegt direkt unter dem Gang.
      dist[i] = 1
      queue.push(i)
    }
  }
  // Breitensuche über 8 Nachbarn – Licht fällt auch schräg.
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]
    const c = colOf(i)
    const r = rowOf(i)
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nc = c + dc
        const nr = r + dr
        if ((dc === 0 && dr === 0) || nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue
        const n = index(nc, nr)
        if (dist[n] <= dist[i] + 1) continue
        dist[n] = dist[i] + 1
        queue.push(n)
      }
    }
  }
  return dist
}

export function createMine(): Mine {
  return {
    open: KINDS.map((k) => k === 'burrow'),
    hits: KINDS.map(() => 0),
    coreHits: 0,
    raisins: 0,
    marzipan: false,
    bones: false,
    bunny: false,
  }
}

function discover(mine: Mine): Discovery[] {
  const found: Discovery[] = []
  const reach = reachable(mine)
  if (!mine.bunny && cellsOf('burrow').some((i) => reach[i])) {
    mine.bunny = true
    found.push('bunny')
  }
  if (!mine.bones) {
    const light = lightDistance(mine, reach)
    if (cellsOf('bone').some((i) => light[i] <= 1)) {
      mine.bones = true
      found.push('bones')
    }
  }
  return found
}

/** Ein Schlag mit der Spitzhacke auf Feld `i`. */
export function dig(mine: Mine, i: number): DigResult {
  const kind = KINDS[i]
  if (mine.open[i]) return { ok: false, reason: 'open' }
  if (!canReach(mine, i)) return { ok: false, reason: 'far' }
  if (kind === 'bone' || kind === 'floor') return { ok: false, reason: kind }

  if (kind === 'marzipan') {
    mine.coreHits++
    const left = Math.max(0, HITS.marzipan - mine.coreHits)
    if (left > 0) return { ok: true, kind, broke: false, left, opened: [], raisin: false, marzipan: false, discovered: [] }
    const opened = cellsOf('marzipan')
    for (const n of opened) mine.open[n] = true
    mine.marzipan = true
    return { ok: true, kind, broke: true, left: 0, opened, raisin: false, marzipan: true, discovered: discover(mine) }
  }

  mine.hits[i]++
  const left = Math.max(0, HITS[kind] - mine.hits[i])
  if (left > 0) return { ok: true, kind, broke: false, left, opened: [], raisin: false, marzipan: false, discovered: [] }
  mine.open[i] = true
  const raisin = kind === 'raisin'
  if (raisin) mine.raisins++
  const discovered = discover(mine)
  const opened = [i]
  if (discovered.includes('bunny')) opened.push(...cellsOf('burrow'))
  return { ok: true, kind, broke: true, left: 0, opened, raisin, marzipan: false, discovered }
}

export function isDone(mine: Mine): boolean {
  return mine.raisins >= GOAL && mine.marzipan
}

// ------------------------------------------------------------ Zwischenstand

export interface Saved {
  /** Gegrabene Felder (ohne den Bau, der ohnehin hohl ist). */
  dug: number[]
}

export function serialize(mine: Mine): Saved {
  return { dug: mine.open.flatMap((open, i) => (open && KINDS[i] !== 'burrow' ? [i] : [])) }
}

/** Stellt einen gemerkten Stand wieder her – Unbrauchbares wird still übergangen. */
export function restoreMine(saved: unknown): Mine {
  const mine = createMine()
  const dug = (saved as Partial<Saved> | null | undefined)?.dug
  if (!Array.isArray(dug)) return mine
  for (const i of dug) {
    if (!Number.isInteger(i) || i < 0 || i >= KINDS.length) continue
    const kind = KINDS[i]
    if (HITS[kind] === Infinity || kind === 'burrow' || mine.open[i]) continue
    mine.open[i] = true
    mine.hits[i] = HITS[kind]
    if (kind === 'raisin') mine.raisins++
    if (kind === 'marzipan') {
      mine.marzipan = true
      mine.coreHits = HITS.marzipan
    }
  }
  if (mine.marzipan) for (const i of cellsOf('marzipan')) mine.open[i] = true
  discover(mine)
  return mine
}

export function hasProgress(mine: Mine): boolean {
  return mine.open.some((open, i) => open && KINDS[i] !== 'burrow')
}
