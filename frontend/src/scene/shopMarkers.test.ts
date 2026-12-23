import { describe, expect, it } from 'vitest'
import { buy, emptyShop, exchangeAll } from '../lib/shop.ts'
import type { Shop, ShopItem } from '../lib/shop.ts'
import { offerAt } from './shopMarkers.ts'

const after = (...items: ShopItem[]): Shop => items.reduce((shop, item) => buy(shop, item)!, exchangeAll(emptyShop(), 200))

describe('Schilder an den Buden', () => {
  it('hängen an jeder Bude, solange es dort noch etwas Neues gibt', () => {
    const shop = emptyShop()
    expect((['gluehwein', 'lebkuchen', 'oreMountains', 'stars'] as const).map((stall) => offerAt(stall, shop)))
      .toEqual(['round', 'heart', 'nutcrackers', 'baubleAndStars'])
  })

  it('verschwinden nach dem Kauf – nur an der jeweiligen Bude', () => {
    const shop = after('heart')
    expect(offerAt('lebkuchen', shop)).toBeNull()
    expect(offerAt('gluehwein', shop)).toBe('round')
  })

  it('zeigen am Sternestand nur noch, was fehlt', () => {
    expect(offerAt('stars', after('bauble'))).toBe('stars')
    expect(offerAt('stars', after('stars'))).toBe('bauble')
    expect(offerAt('stars', after('stars', 'bauble'))).toBeNull()
  })

  it('bleiben an der Wechselstube immer hängen: Feuerwerk gibt es beliebig oft', () => {
    expect(offerAt('exchange', after('round', 'heart', 'stars', 'nutcrackers', 'bauble', 'fireworks', 'nuts'))).toBe('treats')
  })
})
