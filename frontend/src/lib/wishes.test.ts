import { describe, expect, it } from 'vitest'
import { boardWishes, initialOf } from './wishes.ts'

const wish = (id: string, text = id) => ({ id, name: '', text, createdAt: '2026-12-12T10:00:00Z' })

describe('boardWishes', () => {
  it('zeigt die eigenen zuerst und jeden Zettel nur einmal', () => {
    const own = [{ ...wish('a'), status: 'pending' as const }, { ...wish('b'), status: 'approved' as const }]
    const shared = [wish('x'), wish('b'), wish('y')]
    const list = boardWishes(own, shared)
    expect(list.map((entry) => entry.id)).toEqual(['a', 'b', 'x', 'y'])
    expect(list.map((entry) => [entry.own, entry.pending])).toEqual([[true, true], [true, false], [false, false], [false, false]])
  })
})

describe('initialOf', () => {
  it('kürzt auf den Anfangsbuchstaben', () => {
    expect(initialOf('mia')).toBe('M.')
    expect(initialOf('  Opa Heinz')).toBe('O.')
    expect(initialOf('Ölaf')).toBe('Ö.')
    expect(initialOf('')).toBe('')
  })

  it('kürzt auch auf dem Brett', () => {
    const list = boardWishes([{ id: 'a', name: 'Mia', text: 'x', createdAt: '', status: 'pending' }], [{ id: 'b', name: 'Jonas', text: 'y', createdAt: '' }])
    expect(list.map((wish) => wish.name)).toEqual(['M.', 'J.'])
  })
})
