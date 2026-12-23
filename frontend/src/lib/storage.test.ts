import { describe, expect, it } from 'vitest'
import { emptyShop } from './shop.ts'
import { emptyProgress, loadProgress, mergeProgress, saveProgress, selectCalendarStorage } from './storage.ts'
import type { Progress } from './storage.ts'
import { applyPreset, serializeBarber } from '../minigames/games/barber/model.ts'

/** Minimaler Ersatz für localStorage. */
function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  }
}

const KEY = 'weihnachtsstrasse:v1'

describe('Fortschritt speichern', () => {
  it('übersteht Speichern und Laden unverändert', () => {
    const storage = fakeStorage()
    const progress: Progress = {
      keys: { 3: 'ABCDEFGHJK', 12: 'GX3MP45A2Q' },
      completed: { 3: '2026-12-03T18:00:00.000Z' },
      games: { 3: { moves: 7, solved: [1, 2] } },
      hintSeen: true,
      squirrels: 5,
      names: { 'market-cat-box': 'Oskar' },
      shop: { exchanged: 4, spent: 1, owned: ['heart'], baubles: [2, 0] },
    }
    saveProgress(progress, storage)
    expect(loadProgress(storage)).toEqual(progress)
  })

  it('beginnt leer, wenn nichts oder Unlesbares gespeichert ist', () => {
    expect(loadProgress(fakeStorage())).toEqual(emptyProgress())
    expect(loadProgress(fakeStorage({ [KEY]: '{kaputt' }))).toEqual(emptyProgress())
    expect(loadProgress(fakeStorage({ [KEY]: 'null' }))).toEqual(emptyProgress())
    expect(loadProgress(null)).toEqual(emptyProgress())
  })

  it('übernimmt nur gültige Tage und Schlüssel', () => {
    const stored = JSON.stringify({
      keys: { 0: 'X', 5: 'WZ861Q6B7G', 25: 'Y', 7: 42, abc: 'Z' },
      completed: { 5: '2026-12-05T10:00:00.000Z', 6: null },
      hintSeen: 'ja',
      squirrels: -3,
      names: { 'balcony-cat': '  Minka  ', 'Böse Kennung!': 'X', 'market-cat-box': 7 },
    })
    expect(loadProgress(fakeStorage({ [KEY]: stored }))).toEqual({
      keys: { 5: 'WZ861Q6B7G' },
      completed: { 5: '2026-12-05T10:00:00.000Z' },
      games: {},
      hintSeen: false,
      squirrels: 0,
      names: { 'balcony-cat': 'Minka' },
      shop: emptyShop(),
    })
  })

  it('wirft nicht, wenn der Speicher voll oder gesperrt ist', () => {
    const storage = fakeStorage()
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    expect(() => saveProgress(emptyProgress(), storage)).not.toThrow()
  })
})

describe('mergeProgress', () => {
  it('vereinigt zwei Geräte ohne Verlust', () => {
    const remote = { ...emptyProgress(), keys: { 1: 'A' }, completed: { 1: '2026-12-01' }, squirrels: 4 }
    const local = { ...emptyProgress(), keys: { 2: 'B' }, completed: { 1: '2026-12-03', 2: '2026-12-02' }, hintSeen: true }
    expect(mergeProgress(remote, local)).toEqual({
      keys: { 1: 'A', 2: 'B' },
      completed: { 1: '2026-12-01', 2: '2026-12-02' },
      games: {},
      hintSeen: true,
      squirrels: 4,
      names: {},
      shop: emptyShop(),
    })
  })

  it('übernimmt Tiernamen – der von diesem Gerät gewinnt, auch ein geleerter', () => {
    const remote = { ...emptyProgress(), names: { 'market-cat-box': 'Oskar', 'balcony-cat': 'Minka' } }
    const local = { ...emptyProgress(), names: { 'market-cat-box': 'Socke', 'balcony-cat': '' } }
    expect(mergeProgress(remote, local).names).toEqual({ 'market-cat-box': 'Socke', 'balcony-cat': '' })
  })

  it('behält Santas fertige Frisur (Haus 20), auch wenn dieses Gerät nur einen angefangenen Schnitt hat', () => {
    const finished = serializeBarber(null, applyPreset('glatze'))
    const started = serializeBarber(applyPreset('punk'), null)
    const remote = { ...emptyProgress(), games: { 20: finished } }
    const local = { ...emptyProgress(), games: { 20: started } }
    expect(mergeProgress(remote, local).games[20]).toEqual({ ...started, done: finished.done })
    const newer = serializeBarber(null, applyPreset('wikinger'))
    expect(mergeProgress(remote, { ...emptyProgress(), games: { 20: newer } }).games[20]).toEqual(newer)
  })
})

describe('selectCalendarStorage', () => {
  it('übernimmt beim bisherigen Kalender den alten Stand einmalig', () => {
    const storage = fakeStorage({ 'weihnachtsstrasse:v1': JSON.stringify({ hintSeen: true }) })
    selectCalendarStorage('weihnachtsstrasse', true, storage)
    expect(loadProgress(storage).hintSeen).toBe(true)
    selectCalendarStorage('neuerkalender', false, storage)
    expect(loadProgress(storage).hintSeen).toBe(false)
  })
})
