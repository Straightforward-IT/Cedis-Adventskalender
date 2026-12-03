import { describe, expect, it } from 'vitest'
import { emptyProgress } from '../src/calendars.ts'
import { HAMBURG } from '../src/snow.ts'
import { buildStats } from '../src/stats.ts'

const calendar = (id: string, mode: 'physical' | 'digital', createdAt: string) => ({
  id,
  recipientName: `Name ${id}`,
  greeting: '',
  mode,
  year: 2026,
  snow: HAMBURG,
  rewards: { 1: 'Hallo', 2: ' ' },
  createdAt: new Date(createdAt),
})

describe('buildStats', () => {
  it('zählt Kalender, geöffnete und gelöste Häuser und listet jeden Kalender', () => {
    const now = new Date('2026-12-05T10:00:00Z')
    const stats = buildStats(
      {
        calendars: [
          calendar('neu', 'physical', '2026-12-04T23:30:00Z'), // in Berlin schon der 5.
          calendar('alt', 'digital', '2026-11-01T08:00:00Z'),
        ],
        progress: [
          { ...emptyProgress(), id: 'neu', keys: { 1: 'a', 2: 'b' }, completed: { 1: 'x', 3: 'y' }, squirrels: 3, names: { fox: 'Fritz', owl: '' }, updatedAt: now },
          { ...emptyProgress(), id: 'alt', updatedAt: null },
        ],
      },
      now,
    )
    expect(stats.calendars).toMatchObject({ total: 2, physical: 1, digital: 1, today: 1, last7Days: 1 })
    expect(stats.activeCalendars).toBe(1)
    expect(stats.housesOpened).toBe(3)
    expect(stats.housesCompleted).toBe(2)
    expect(stats.createdPerDay.at(-1)).toEqual({ date: '2026-12-05', count: 1 })
    expect(stats.list.map((entry) => entry.id)).toEqual(['neu', 'alt'])
    expect(stats.list[0]).toMatchObject({
      recipientName: 'Name neu',
      location: HAMBURG,
      customRewards: 1,
      opened: [1, 2, 3],
      completed: [1, 3],
      animalNames: { fox: 'Fritz' },
      lastActivity: now.toISOString(),
    })
    expect(stats.list[0]).not.toHaveProperty('adminTokenHash')
  })
})
