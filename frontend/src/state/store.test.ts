import { describe, expect, it } from 'vitest'
import { emptyProgress } from '../lib/storage.ts'
import { gateOpened, highlightedDay, houseStatus, isGateOpen, withGateOpen } from './store.ts'

const calendar = (unlockedDays: number, keys: number[] = [], completed: number[] = []) => ({
  unlockedDays,
  progress: {
    ...emptyProgress(),
    keys: Object.fromEntries(keys.map((day) => [day, 'SCHLUESSEL'])),
    completed: Object.fromEntries(completed.map((day) => [day, '2026-12-01T00:00:00.000Z'])),
  },
})

describe('houseStatus', () => {
  it('durchläuft verschlossen, wartet auf Schlüssel, aufgeschlossen, besucht', () => {
    expect(houseStatus(calendar(4), 5)).toBe('locked')
    expect(houseStatus(calendar(5), 5)).toBe('available')
    expect(houseStatus(calendar(5, [5]), 5)).toBe('unlocked')
    expect(houseStatus(calendar(5, [5], [5]), 5)).toBe('completed')
  })

  it('hält künftige Häuser verschlossen, selbst wenn schon ein Schlüssel vorliegt', () => {
    expect(houseStatus(calendar(4, [9]), 9)).toBe('locked')
  })
})

describe('highlightedDay', () => {
  it('ist das Haus von heute, bis es gelöst wurde', () => {
    expect(highlightedDay(calendar(0))).toBeNull()
    expect(highlightedDay(calendar(7))).toBe(7)
    expect(highlightedDay(calendar(7, [7]))).toBe(7)
    expect(highlightedDay(calendar(7, [7], [7]))).toBeNull()
  })
})

describe('houseStatus ohne QR-Codes', () => {
  it('öffnet Häuser allein nach dem Datum', () => {
    const state = { unlockedDays: 5, progress: emptyProgress(), mode: 'digital' as const }
    expect(houseStatus(state, 5)).toBe('unlocked')
    expect(houseStatus(state, 6)).toBe('locked')
    expect(houseStatus({ ...state, progress: { ...emptyProgress(), completed: { 5: 'x' } } }, 5)).toBe('completed')
  })
})

describe('Das Tor', () => {
  const solved = () => ({ ...calendar(24, [24], [24]), mode: 'physical' as const })

  it('bleibt nach der Nussknacker-Wache zu, bis der Schlüssel steckt', () => {
    const state = solved()
    expect(houseStatus(state, 24)).toBe('completed')
    expect(isGateOpen(state)).toBe(false)
    state.progress.games[24] = withGateOpen({ wave: 8 }, true)
    expect(isGateOpen(state)).toBe(true)
  })

  it('geht ohne gelöste Nussknacker-Wache nicht auf', () => {
    const state = { ...calendar(24, [24]), mode: 'physical' as const }
    state.progress.games[24] = { gateOpen: true }
    expect(isGateOpen(state)).toBe(false)
  })

  it('merkt sich das offene Tor im Spielstand, ohne ihn zu verändern', () => {
    expect(withGateOpen({ wave: 8, wood: 1 }, true)).toEqual({ wave: 8, wood: 1, gateOpen: true })
    expect(withGateOpen({ wave: 8, gateOpen: true }, false)).toEqual({ wave: 8 })
    expect(gateOpened(undefined)).toBe(false)
    expect(gateOpened('kaputt')).toBe(false)
  })
})
