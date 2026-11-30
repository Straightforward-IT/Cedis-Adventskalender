import { describe, expect, it } from 'vitest'
import { streetName } from './places.ts'

describe('Name der Straße', () => {
  it('hängt an den Namen ein s an', () => {
    expect(streetName('Anna')).toBe('Annas Weihnachtsstraße')
    expect(streetName('  Cedric ')).toBe('Cedrics Weihnachtsstraße')
  })

  it('setzt bei s, ß, x und z einen Apostroph', () => {
    expect(streetName('Klaus')).toBe('Klaus’ Weihnachtsstraße')
    expect(streetName('Max')).toBe('Max’ Weihnachtsstraße')
    expect(streetName('Fritz')).toBe('Fritz’ Weihnachtsstraße')
  })

  it('kommt ohne Namen aus', () => {
    expect(streetName(undefined)).toBe('Weihnachtsstraße')
    expect(streetName('   ')).toBe('Weihnachtsstraße')
  })
})
