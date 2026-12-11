import { describe, expect, it } from 'vitest'
import { hasMinigame, minigameFor } from '../../registry.ts'
import { clueFor, createOrders, freshGame, GIFTS, mismatches, nextStep, ORDER_COUNT, restoreGame, startGame, updateGame } from './model.ts'
import type { Order, PostState } from './model.ts'

const orders = createOrders(18)

function pack(state: PostState, order: Order, ribbon = 'candy'): PostState {
  state = updateGame(state, { type: 'take', gift: order.gift }, orders)
  state = updateGame(state, { type: 'wrap', paper: order.paper }, orders)
  state = updateGame(state, { type: 'tie', ribbon }, orders)
  state = updateGame(state, { type: 'label', name: order.name }, orders)
  return updateGame(state, { type: 'stamp', stamp: order.stamp }, orders)
}

describe('Weihnachts-Postschalter', () => {
  it('wohnt in Haus 18 auf der breiten Bühne', () => {
    expect(hasMinigame(18)).toBe(true)
    expect(minigameFor(18).layout).toBe('wide')
  })

  it('würfelt fünf feste Briefe mit verschiedener Kundschaft aus', () => {
    expect(createOrders(18)).toEqual(orders)
    expect(orders).toHaveLength(ORDER_COUNT)
    expect(new Set(orders.map((order) => order.customer)).size).toBe(ORDER_COUNT)
    expect(new Set(orders.map((order) => order.stamp)).size).toBe(ORDER_COUNT)
    for (const order of orders) {
      expect(order.names).toHaveLength(3)
      expect(new Set(order.names).size).toBe(3)
      expect(order.names).toContain(order.name)
    }
  })

  it('versteckt für jedes geprüfte Feld einen Hinweis im Brief oder am Schalter', () => {
    for (const day of [1, 7, 18, 24]) {
      for (const order of createOrders(day)) {
        for (const field of ['gift', 'paper', 'name', 'stamp'] as const) {
          expect(clueFor(order, field).text.length, `${day} ${field}`).toBeGreaterThan(0)
        }
      }
    }
  })

  it('wird von Brief zu Brief kniffliger', () => {
    const [first, , third, fourth, fifth] = orders
    // Brief 1 nennt alles beim Namen.
    expect(clueFor(first, 'gift').text).toContain(GIFTS.find((gift) => gift.value === first.gift)!.a)
    expect(first.name).toBe(first.sender)
    // Brief 3: „bloß kein …“ und ein Geschwisterkind als falsche Fährte.
    expect(clueFor(third, 'gift').text).toContain('bloß')
    expect(third.letter.some((line) => line.text.includes('schreibt selber'))).toBe(true)
    // Brief 4 sagt das „bloß kein …“ erst am Schalter.
    expect(clueFor(fourth, 'gift').spoken).toBe(true)
    // Brief 5 ist fürs Geschwisterkind, und die Farbe ändert sich am Schalter.
    expect(fifth.name).not.toBe(fifth.sender)
    expect(clueFor(fifth, 'paper').spoken).toBe(true)
  })

  it('packt nur in der richtigen Reihenfolge', () => {
    const state = freshGame()
    expect(updateGame(state, { type: 'wrap', paper: 'red' }, orders)).toBe(state)
    expect(updateGame(state, { type: 'take', gift: 'toString' }, orders)).toBe(state)
    const taken = updateGame(state, { type: 'take', gift: 'sled' }, orders)
    expect(nextStep(taken.parcel)).toBe('paper')
    expect(updateGame(taken, { type: 'label', name: orders[0].name }, orders)).toBe(taken)
    const wrapped = updateGame(taken, { type: 'wrap', paper: 'blue' }, orders)
    // Eingepackt ist eingepackt: Das Geschenk tauscht man nur nach dem Auspacken.
    expect(updateGame(wrapped, { type: 'take', gift: 'drum' }, orders)).toBe(wrapped)
    expect(updateGame(wrapped, { type: 'label', name: 'Unbekannt' }, orders)).toBe(wrapped)
    expect(updateGame(wrapped, { type: 'unpack' }, orders).parcel.gift).toBeNull()
  })

  it('nimmt nur ein passendes Päckchen an und meldet, was nicht stimmt', () => {
    const order = orders[0]
    const wrongPaper = order.paper === 'red' ? 'green' : 'red'
    let state = pack(freshGame(), { ...order, paper: wrongPaper })
    expect(mismatches(state.parcel, order)).toEqual(['paper'])
    expect(updateGame(state, { type: 'serve' }, orders).served).toBe(false)
    state = pack(freshGame(), order, 'gold')
    expect(mismatches(state.parcel, order)).toEqual([])
    expect(updateGame(state, { type: 'serve' }, orders).served).toBe(true)
  })

  it('bedient alle fünf und fängt nach dem Lösen von vorne an', () => {
    let state = freshGame()
    for (const [index, order] of orders.entries()) {
      state = updateGame(pack(state, order), { type: 'serve' }, orders)
      expect(state.served).toBe(true)
      if (index < orders.length - 1) state = updateGame(state, { type: 'next-order' }, orders)
    }
    expect(state.orderIndex).toBe(ORDER_COUNT - 1)
    expect(startGame(state, orders, true)).toEqual(freshGame())
    expect(startGame(state, orders, false)).toEqual(state)
  })

  it('stellt Spielstände wieder her und verwirft kaputte', () => {
    const half = updateGame(updateGame(freshGame(2), { type: 'take', gift: 'teddy' }, orders), { type: 'wrap', paper: 'gold' }, orders)
    expect(restoreGame(JSON.parse(JSON.stringify(half)), orders)).toEqual(half)
    expect(restoreGame({ ...half, parcel: { ...half.parcel, gift: null } }, orders)).toEqual(freshGame(2))
    expect(restoreGame({ ...half, served: true }, orders)).toEqual(freshGame(2))
    expect(restoreGame({ version: 1, orderIndex: 9, parcel: {}, served: false }, orders)).toEqual(freshGame())
    expect(restoreGame('kaputt', orders)).toEqual(freshGame())
  })
})
