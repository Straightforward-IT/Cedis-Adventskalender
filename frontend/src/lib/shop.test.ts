import { describe, expect, it } from 'vitest'
import {
  BAUBLE_COLORS, buy, coinsOf, emptyShop, exchangeable, exchangeAll, hasGoldenSquirrel, MAX_BAUBLES, mergeShop, parseShop, PRICES, TROPHIES,
  WELCOME_COINS,
} from './shop.ts'
import type { Shop } from './shop.ts'

const rich = (): Shop => exchangeAll(emptyShop(), 200)

describe('Münzen auf dem Weihnachtsmarkt', () => {
  it('beginnt mit dem Begrüßungsgeschenk und tauscht jedes Eichhörnchen genau einmal', () => {
    let shop = emptyShop()
    expect(coinsOf(shop)).toBe(WELCOME_COINS)
    expect(exchangeable(shop, 7)).toBe(7)
    shop = exchangeAll(shop, 7)
    expect(coinsOf(shop)).toBe(WELCOME_COINS + 7)
    expect(exchangeable(shop, 7)).toBe(0)
    expect(coinsOf(exchangeAll(shop, 7))).toBe(WELCOME_COINS + 7)
    expect(exchangeable(shop, 9)).toBe(2)
  })

  it('verkauft nichts, wofür die Münzen nicht reichen', () => {
    expect(buy(emptyShop(), 'nutcrackers')).toBeNull()
    let shop: Shop | null = emptyShop()
    for (let i = 0; i < WELCOME_COINS; i++) shop = buy(shop!, 'ride')
    expect(coinsOf(shop!)).toBe(0)
    expect(buy(shop!, 'ride')).toBeNull()
  })

  it('verkauft jede Trophäe nur einmal und höchstens zwölf Kugeln', () => {
    const heart = buy(rich(), 'heart')!
    expect(coinsOf(heart)).toBe(coinsOf(rich()) - PRICES.heart)
    expect(buy(heart, 'heart')).toBeNull()
    let shop = rich()
    for (let i = 0; i < MAX_BAUBLES; i++) shop = buy(shop, 'bauble', i % BAUBLE_COLORS.length)!
    expect(shop.baubles).toHaveLength(MAX_BAUBLES)
    expect(buy(shop, 'bauble', 0)).toBeNull()
    expect(buy(rich(), 'bauble', 99)).toBeNull()
  })

  it('verleiht das goldene Eichhörnchen erst, wenn wirklich alles da ist', () => {
    let shop = rich()
    for (const trophy of TROPHIES) {
      expect(hasGoldenSquirrel(shop)).toBe(false)
      shop = buy(shop, trophy)!
    }
    expect(hasGoldenSquirrel(shop)).toBe(false)
    expect(hasGoldenSquirrel(buy(shop, 'bauble', 1)!)).toBe(true)
  })

  it('verliert beim Abgleich zweier Geräte keinen Kauf', () => {
    const phone = buy(buy(exchangeAll(emptyShop(), 20), 'heart')!, 'bauble', 2)!
    const laptop = buy(exchangeAll(emptyShop(), 12), 'round')!
    for (const merged of [mergeShop(phone, laptop), mergeShop(laptop, phone)]) {
      expect(merged).toEqual({ exchanged: 20, spent: 0, owned: ['round', 'heart'], baubles: [2] })
    }
    expect(mergeShop(phone, emptyShop())).toEqual(phone)
  })

  it('verkraftet kaputte Stände', () => {
    for (const bad of [undefined, null, 5, 'x', [], { exchanged: -3, spent: NaN, owned: 'heart', baubles: [9, 'x', -1] }]) {
      expect(parseShop(bad)).toEqual(emptyShop())
    }
    expect(parseShop({ exchanged: 4, owned: ['heart', 'heart', 'schloss'], baubles: [1, 77, 2] })).toEqual({
      exchanged: 4, spent: 0, owned: ['heart'], baubles: [1, 2],
    })
  })
})
