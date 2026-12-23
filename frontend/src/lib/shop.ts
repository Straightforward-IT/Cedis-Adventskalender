/**
 * Einkaufen auf dem Weihnachtsmarkt: Getroffene Eichhörnchen werden an der Wechselstube zu Münzen,
 * Münzen zu Fahrten, Feuerwerk und Trophäen, die Markt und Straße dauerhaft verändern.
 *
 * Gespeichert werden nur Dinge, die ausschließlich wachsen (eingetauscht, ausgegeben, gekauft).
 * So lassen sich zwei Geräte zusammenführen, ohne dass ein Kauf verloren geht; der Kontostand
 * wird daraus berechnet. Dieselben Regeln stehen im Backend (`calendars.ts`).
 */

export const TROPHIES = ['round', 'heart', 'nutcrackers', 'stars'] as const
export type Trophy = (typeof TROPHIES)[number]
/** Einmaliges Vergnügen – beliebig oft. */
export type Treat = 'ride' | 'nuts' | 'fireworks'
export type ShopItem = Trophy | Treat | 'bauble'

export const PRICES: Record<ShopItem, number> = {
  ride: 1, bauble: 2, nuts: 2, fireworks: 3, round: 5, heart: 5, stars: 8, nutcrackers: 10,
}

/** So viele Münzen schenkt der Bankier jedem zur Begrüßung. */
export const WELCOME_COINS = 3
export const MAX_BAUBLES = 12

export const BAUBLE_COLORS = [
  { name: 'Rot', color: '#d8362f' },
  { name: 'Gold', color: '#f0b429' },
  { name: 'Grün', color: '#2fa05a' },
  { name: 'Blau', color: '#2f7fe0' },
  { name: 'Lila', color: '#a45be0' },
  { name: 'Silber', color: '#dfe6f2' },
] as const

export interface Shop {
  /** So viele Eichhörnchen wurden schon eingetauscht (1 Eichhörnchen = 1 Münze). */
  exchanged: number
  /** Münzen, die für Fahrten, Nüsse und Feuerwerk draufgingen. */
  spent: number
  owned: Trophy[]
  /** Farben (Index in `BAUBLE_COLORS`) der Kugeln am großen Baum, in Kaufreihenfolge. */
  baubles: number[]
}

export const emptyShop = (): Shop => ({ exchanged: 0, spent: 0, owned: [], baubles: [] })

const count = (value: unknown): number =>
  Number.isInteger(value) && (value as number) > 0 ? Math.min(value as number, 1_000_000) : 0

/** Prüft einen Stand von außen und verwirft alles Unbekannte. */
export function parseShop(value: unknown): Shop {
  if (value === null || typeof value !== 'object') return emptyShop()
  const data = value as Partial<Record<keyof Shop, unknown>>
  const owned = Array.isArray(data.owned) ? data.owned : []
  const baubles = Array.isArray(data.baubles) ? data.baubles : []
  return {
    exchanged: count(data.exchanged),
    spent: count(data.spent),
    owned: TROPHIES.filter((trophy) => owned.includes(trophy)),
    baubles: baubles.filter((c): c is number => Number.isInteger(c) && c >= 0 && c < BAUBLE_COLORS.length).slice(0, MAX_BAUBLES),
  }
}

export function mergeShop(remote: Shop, local: Shop): Shop {
  return {
    exchanged: Math.max(remote.exchanged, local.exchanged),
    spent: Math.max(remote.spent, local.spent),
    owned: TROPHIES.filter((trophy) => remote.owned.includes(trophy) || local.owned.includes(trophy)),
    baubles: local.baubles.length >= remote.baubles.length ? local.baubles : remote.baubles,
  }
}

export function coinsOf(shop: Shop): number {
  const trophies = shop.owned.reduce((sum, trophy) => sum + PRICES[trophy], 0)
  return Math.max(0, WELCOME_COINS + shop.exchanged - shop.spent - trophies - shop.baubles.length * PRICES.bauble)
}

/** So viele getroffene Eichhörnchen warten noch aufs Eintauschen. */
export const exchangeable = (shop: Shop, squirrels: number): number => Math.max(0, squirrels - shop.exchanged)

export const exchangeAll = (shop: Shop, squirrels: number): Shop => ({ ...shop, exchanged: Math.max(shop.exchanged, squirrels) })

/** Kauft etwas – oder gibt null zurück, wenn die Münzen nicht reichen oder es das schon gibt. */
export function buy(shop: Shop, item: ShopItem, color = 0): Shop | null {
  if (coinsOf(shop) < PRICES[item]) return null
  if (item === 'bauble') {
    if (shop.baubles.length >= MAX_BAUBLES || !BAUBLE_COLORS[color]) return null
    return { ...shop, baubles: [...shop.baubles, color] }
  }
  if (item === 'ride' || item === 'nuts' || item === 'fireworks') return { ...shop, spent: shop.spent + PRICES[item] }
  if (shop.owned.includes(item)) return null
  return { ...shop, owned: TROPHIES.filter((trophy) => trophy === item || shop.owned.includes(trophy)) }
}

/** Was man noch nie gekauft hat: fehlende Trophäen – und die erste Kugel für den Baum. */
export const unbought = (shop: Shop): (Trophy | 'bauble')[] => [
  ...TROPHIES.filter((trophy) => !shop.owned.includes(trophy)),
  ...(shop.baubles.length === 0 ? (['bauble'] as const) : []),
]

/** Alle Trophäen gekauft und mindestens eine Kugel am Baum? Dann gibt es das goldene Eichhörnchen. */
export const hasGoldenSquirrel = (shop: Shop): boolean => unbought(shop).length === 0
