import { describe, expect, it } from 'vitest'
import { emptyProgress } from '../lib/storage.ts'
import { isFirstVisit } from './flow.ts'

describe('Begrüßung beim ersten Besuch', () => {
  it('gibt es nur, solange noch nichts passiert ist', () => {
    expect(isFirstVisit(emptyProgress(), false)).toBe(true)
    expect(isFirstVisit(emptyProgress(), true)).toBe(false)
    expect(isFirstVisit({ ...emptyProgress(), hintSeen: true }, false)).toBe(false)
    expect(isFirstVisit({ ...emptyProgress(), completed: { 1: '2026-12-01T08:00:00Z' } }, false)).toBe(false)
    expect(isFirstVisit({ ...emptyProgress(), keys: { 1: 'ABC' } }, false)).toBe(false)
  })
})
