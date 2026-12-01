import { describe, expect, it } from 'vitest'
import { homeRedirect, keepPendingToken, parseRoute, takePendingToken } from './route.ts'

describe('parseRoute', () => {
  it('erkennt Kalender, Verwaltung und Druckbogen', () => {
    expect(parseRoute('/')).toEqual({ page: 'create' })
    expect(parseRoute('/c/abc123def456')).toEqual({ page: 'calendar', id: 'abc123def456' })
    expect(parseRoute('/c/ABC123def456/')).toEqual({ page: 'calendar', id: 'abc123def456' })
    expect(parseRoute('/c/abc123def456/verwalten')).toEqual({ page: 'admin', id: 'abc123def456' })
    expect(parseRoute('/c/abc123def456/druckbogen')).toEqual({ page: 'print', id: 'abc123def456' })
    expect(parseRoute('/c/../etc')).toEqual({ page: 'create' })
  })
})

describe('homeRedirect', () => {
  const at = (href: string) => new URL(href, 'https://adventskalender.bleck.it')

  it('öffnet gescannte Codes im zuletzt genutzten Kalender', () => {
    expect(homeRedirect(at('/?k=5.ABCDEFGHJK'), { last: 'abc123def456', legacyProgress: true, gifts: [] })).toBe(
      '/c/abc123def456?k=5.ABCDEFGHJK',
    )
  })

  it('ohne bekannten Kalender: bisheriger Kalender, falls dessen Fortschritt da ist, sonst Startseite', () => {
    expect(homeRedirect(at('/?k=5.ABCDEFGHJK'), { last: null, legacyProgress: true, gifts: [] })).toBe('/c/weihnachtsstrasse?k=5.ABCDEFGHJK')
    expect(homeRedirect(at('/?k=5.ABCDEFGHJK'), { last: null, legacyProgress: false, gifts: [] })).toBeNull()
  })

  it('führt von der Startseite zur eigenen Straße, sofern es eine gibt', () => {
    expect(homeRedirect(at('/'), { last: 'abc123def456', legacyProgress: false, gifts: [] })).toBe('/c/abc123def456')
    expect(homeRedirect(at('/'), { last: null, legacyProgress: true, gifts: [] })).toBe('/c/weihnachtsstrasse')
    expect(homeRedirect(at('/'), { last: null, legacyProgress: false, gifts: [] })).toBeNull()
  })

  it('verschenkte Kalender sind nicht die eigene Straße', () => {
    expect(homeRedirect(at('/'), { last: 'abc123def456', legacyProgress: false, gifts: ['abc123def456'] })).toBeNull()
    expect(homeRedirect(at('/'), { last: 'abc123def456', legacyProgress: true, gifts: ['abc123def456'] })).toBe(
      '/c/weihnachtsstrasse',
    )
  })

  it('/?neu und Kalender-Adressen bleiben, wo sie sind', () => {
    expect(homeRedirect(at('/?neu'), { last: 'abc123def456', legacyProgress: true, gifts: [] })).toBeNull()
    expect(homeRedirect(at('/c/abc?k=1.X'), { last: 'x', legacyProgress: true, gifts: [] })).toBeNull()
  })
})

describe('gemerkter Code', () => {
  function memory(): Storage {
    const data = new Map<string, string>()
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    } as Storage
  }

  it('wird einmal übergeben und verfällt', () => {
    const store = memory()
    keepPendingToken({ day: 7, key: 'ABCDEFGHJK' }, 1000, store)
    expect(takePendingToken(2000, store)).toEqual({ day: 7, key: 'ABCDEFGHJK' })
    expect(takePendingToken(2000, store)).toBeNull()
    keepPendingToken({ day: 7, key: 'ABCDEFGHJK' }, 0, store)
    expect(takePendingToken(7 * 3_600_000, store)).toBeNull()
  })
})
