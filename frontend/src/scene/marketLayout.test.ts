import { describe, expect, it } from 'vitest'
import { MARKET_LOOP, MARKET_STATIONS, adjacentShopWalk, nearestShopWalk } from './marketLayout.ts'

const bank = 6.62 // Wechselstube, die erste nach dem Tor
const ore = 12.24 // danach die Erzgebirge-Bude
const mulled = MARKET_LOOP - 9.03 // Glühweinstand, die letzte vor dem Tor

describe('Einrasten an den Haltepunkten', () => {
  it('rastet an der nächsten Bude ein – und an der Toröffnung, wenn die näher ist', () => {
    expect(nearestShopWalk(1)).toBeCloseTo(0, 1)
    expect(nearestShopWalk(5)).toBeCloseTo(bank, 1)
    expect(nearestShopWalk(11)).toBeCloseTo(ore, 1)
    expect(nearestShopWalk(MARKET_LOOP - 1)).toBeCloseTo(MARKET_LOOP, 1)
    expect(nearestShopWalk(MARKET_LOOP - 6)).toBeCloseTo(mulled, 1)
  })

  it('geht Schritt für Schritt über das Tor hinweg im Kreis', () => {
    expect(adjacentShopWalk(mulled, 1)).toBeCloseTo(MARKET_LOOP, 1)
    expect(adjacentShopWalk(0, 1)).toBeCloseTo(bank, 1)
    expect(adjacentShopWalk(bank, 1)).toBeCloseTo(ore, 1)
    expect(adjacentShopWalk(0, -1)).toBeCloseTo(mulled - MARKET_LOOP, 1)
    expect(adjacentShopWalk(ore, -1)).toBeCloseTo(bank, 1)
    expect(adjacentShopWalk(bank, -1)).toBeCloseTo(0, 1)
  })

  it('landet immer genau an einem Haltepunkt', () => {
    const stops = MARKET_STATIONS.map((station) => (station.angle === 0 ? 0 : (2 * Math.PI - station.angle) * (MARKET_LOOP / (2 * Math.PI))))
    for (let walk = -MARKET_LOOP; walk < 2 * MARKET_LOOP; walk += 0.7) {
      const target = ((nearestShopWalk(walk) % MARKET_LOOP) + MARKET_LOOP) % MARKET_LOOP
      expect(stops.some((stop) => Math.abs(stop - target) < 1e-6 || Math.abs(stop - target - MARKET_LOOP) < 1e-6)).toBe(true)
    }
  })
})
