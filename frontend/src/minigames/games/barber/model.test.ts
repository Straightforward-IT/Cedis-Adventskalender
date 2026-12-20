import { describe, expect, it } from 'vitest'
import { createRandom, hashSeed } from '../../../lib/rng.ts'
import { hasMinigame, minigameFor } from '../../registry.ts'
import {
  applyPreset,
  BARBER_DAY,
  canFinish,
  clip,
  cloneHaircut,
  decodeHaircut,
  DECO_KINDS,
  DECO_MIN,
  DYES,
  encodeHaircut,
  finishedHaircut,
  keepFinished,
  MAX_DECOS,
  MIN_REMOVED,
  nextFreeTip,
  overgrown,
  PRESETS,
  regrow,
  removedPercent,
  removedShare,
  restoreBarber,
  serializeBarber,
  setDye,
  setForm,
  snipAt,
  startVisit,
  STEP,
  toggleDeco,
  trimZone,
  TUFT_COUNT,
  tufts,
  verdict,
  withMirrors,
  mirrorOf,
  toggleDecoMirrored,
  zoneIds,
} from './model.ts'
import type { Form, Haircut } from './model.ts'

/** Eine zufällige, aber gültige Frisur. */
function randomHaircut(seed: number): Haircut {
  const rng = createRandom(seed)
  const random = () => rng.next()
  const h = overgrown()
  for (const tuft of tufts()) {
    h.len[tuft.id] = Math.floor(random() * (tuft.grown + 1))
    h.form[tuft.id] = Math.floor(random() * 4) as Form
    h.dye[tuft.id] = Math.floor(random() * DYES.length)
  }
  for (let k = 0; k < 30; k++) toggleDeco(h, Math.floor(random() * TUFT_COUNT), DECO_KINDS[Math.floor(random() * DECO_KINDS.length)])
  return h
}

describe('Barber Klaus', () => {
  it('wohnt in Haus 20', () => {
    expect(BARBER_DAY).toBe(20)
    expect(hasMinigame(20)).toBe(true)
    expect(minigameFor(20).title).toBe('Barber Klaus')
    expect(minigameFor(20).layout).toBe('wide')
  })

  it('hat genau 152 Büschel in festen Partien', () => {
    const list = tufts()
    expect(list).toHaveLength(TUFT_COUNT)
    expect(list.map((tuft) => tuft.id)).toEqual(list.map((_, i) => i))
    expect(zoneIds('top')).toHaveLength(35)
    expect(zoneIds('sides')).toHaveLength(47)
    expect(zoneIds('beard')).toHaveLength(60)
    expect(zoneIds('mustache')).toHaveLength(10)
    for (const tuft of list) {
      expect(Number.isInteger(tuft.theta)).toBe(true)
      expect(tuft.grown).toBeLessThanOrEqual(38)
    }
    // Wer das ändert, macht alte Spielstände ungültig (Code-Präfix „B1“ → „B2“).
    const fingerprint = list.map((tuft) => `${tuft.zone[0]}${tuft.theta}:${tuft.phi.toFixed(2)}:${tuft.grown}`).join('|')
    expect(hashSeed(fingerprint)).toBe(350455628)
    expect(list.reduce((sum, tuft) => sum + tuft.grown, 0)).toBe(4276)
  })

  it('Wurzeln liegen auf dem Kopf, nicht in Augen oder Mund', () => {
    for (const tuft of tufts()) {
      const [x, y, z] = tuft.root
      expect((x / 0.21) ** 2 + (y / 0.21) ** 2 + (z / 0.2) ** 2).toBeCloseTo(1, 9)
      if (z > 0) {
        for (const eye of [-0.075, 0.075]) expect(Math.abs(x - eye) < 0.05 && Math.abs(y - 0.04) < 0.05).toBe(false)
        expect(Math.abs(x) < 0.04 && Math.abs(y + 0.1) < 0.02).toBe(false)
      }
    }
  })

  it('jedes Büschel hat ein passendes Gegenstück auf der anderen Seite', () => {
    let centered = 0
    for (const tuft of tufts()) {
      const twin = tufts()[mirrorOf(tuft.id)]
      expect(mirrorOf(twin.id)).toBe(tuft.id)
      expect(twin.zone).toBe(tuft.zone)
      expect(twin.grown).toBe(tuft.grown)
      expect(twin.fringe).toBe(tuft.fringe)
      expect(Math.hypot(twin.root[0] + tuft.root[0], twin.root[1] - tuft.root[1], twin.root[2] - tuft.root[2])).toBeLessThan(1e-9)
      if (twin.id === tuft.id) {
        centered++
        expect(Math.abs(tuft.root[0])).toBeLessThan(1e-9)
      } else {
        expect(Math.sign(twin.root[0])).toBe(-Math.sign(tuft.root[0]))
      }
    }
    // Scheitel, vorn/hinten auf den Ringen um den Kopf, Kinnmitte
    expect(centered).toBeGreaterThan(0)
    expect(withMirrors([mirrorOf(90), 90]).sort()).toEqual([90, mirrorOf(90)].sort())
  })

  it('symmetrisch: Schmuck kommt und geht auf beiden Seiten', () => {
    const h = overgrown()
    const side = zoneIds('beard').find((id) => mirrorOf(id) !== id)!
    const twin = mirrorOf(side)
    expect(toggleDecoMirrored(h, side, 'bell')).toBe('added')
    expect(h.decos).toEqual([{ tuft: Math.min(side, twin), kind: 'bell' }, { tuft: Math.max(side, twin), kind: 'bell' }])
    expect(toggleDecoMirrored(h, twin, 'star')).toBe('replaced')
    expect(h.decos.map((deco) => deco.kind)).toEqual(['star', 'star'])
    expect(toggleDecoMirrored(h, side, 'star')).toBe('removed')
    expect(h.decos).toEqual([])
    // Gegenstück zu kurz: nur eine Seite
    h.len[twin] = 0
    expect(toggleDecoMirrored(h, side, 'bow')).toBe('added')
    expect(h.decos).toEqual([{ tuft: side, kind: 'bow' }])
    // Mitte: ihr eigenes Gegenstück, nur einmal
    const center = tufts().find((tuft) => mirrorOf(tuft.id) === tuft.id && tuft.zone === 'beard')!
    expect(toggleDecoMirrored(overgrown(), center.id, 'heart')).toBe('added')
  })

  it('frisch gewachsen ist nichts ab', () => {
    expect(removedShare(overgrown())).toBe(0)
    expect(canFinish(overgrown())).toBe(false)
  })

  it('Schere kürzt nur, nie länger', () => {
    const h = overgrown()
    expect(snipAt(h, 0, 5.4 * STEP).tufts).toEqual([0])
    expect(h.len[0]).toBe(5)
    expect(snipAt(h, 0, 10 * STEP).tufts).toEqual([])
    expect(h.len[0]).toBe(5)
    snipAt(h, 0, 0)
    expect(h.len[0]).toBe(0)
    expect(snipAt(h, 999, 0).tufts).toEqual([])
  })

  it('Rasierer ist idempotent und reihenfolgeunabhängig; Stoppeln bleiben ≥ 1', () => {
    const a = overgrown()
    const b = overgrown()
    clip(a, [1, 2, 3, 80], 1)
    clip(b, [80, 3, 2, 1], 1)
    clip(b, [1, 2, 3, 80], 1)
    expect(a).toEqual(b)
    expect(a.len[1]).toBe(1)
    clip(a, [1], 7)
    expect(a.len[1]).toBe(1)
  })

  it('Haarwasser lässt alles nachwachsen; Färben und Formen wirken nur auf Haar', () => {
    const h = overgrown()
    clip(h, [5], 0)
    expect(setDye(h, [5, 6], 3).tufts).toEqual([6])
    expect(setForm(h, [5, 6], 2).tufts).toEqual([6])
    expect(regrow(h, [5, 6]).tufts).toEqual([5])
    expect(h.len[5]).toBe(tufts()[5].grown)
    expect(setDye(h, [5], 99).tufts).toEqual([])
  })

  describe('Mindestmenge', () => {
    const shaved = (zones: string[], guard = 0) => {
      const h = overgrown()
      for (const tuft of tufts()) if (zones.includes(tuft.zone)) h.len[tuft.id] = Math.min(guard, tuft.grown)
      return h
    }

    it('Glatze allein oder rasierter Bart allein reichen', () => {
      expect(removedShare(shaved(['top', 'sides']))).toBeCloseTo(0.45, 9)
      expect(canFinish(shaved(['top', 'sides']))).toBe(true)
      expect(canFinish(shaved(['beard']))).toBe(true)
    })

    it('nur die Seiten kahl reicht nicht – mit halbem Schnurrbart schon', () => {
      const mohawk = shaved(['sides'])
      expect(canFinish(mohawk)).toBe(false)
      for (const id of zoneIds('mustache')) mohawk.len[id] = Math.floor(tufts()[id].grown / 2)
      expect(canFinish(mohawk)).toBe(true)
    })

    it('Farbe und Schmuck zählen nicht; alles ab ist 100 %', () => {
      const h = overgrown()
      setDye(h, zoneIds('top'), 4)
      setForm(h, zoneIds('beard'), 3)
      toggleDeco(h, zoneIds('beard')[0], 'bell')
      expect(removedShare(h)).toBe(0)
      expect(removedShare(shaved(['top', 'sides', 'beard', 'mustache']))).toBeCloseTo(1, 9)
      expect(removedPercent(shaved(['top', 'sides', 'beard', 'mustache']))).toBe(100)
    })

    it('wächst mit jedem Schnitt, nie zurück', () => {
      const rng = createRandom(7)
      const random = () => rng.next()
      const h = overgrown()
      let last = 0
      for (let k = 0; k < 400; k++) {
        snipAt(h, Math.floor(random() * TUFT_COUNT), random() * 0.5)
        const share = removedShare(h)
        expect(share).toBeGreaterThanOrEqual(last - 1e-12)
        last = share
      }
    })

    it('genau an der Grenze ist fertig', () => {
      expect(MIN_REMOVED).toBe(0.3)
      // Alles um 30 % kürzen (wo es glatt aufgeht): Seiten und Oberkopf je 24 → 16,8 ist nicht ganzzahlig,
      // also über die Summe: das Ergebnis muss die Grenze treffen oder knapp darüber liegen.
      const h = overgrown()
      trimZone(h, 'top')
      trimZone(h, 'sides')
      trimZone(h, 'beard')
      trimZone(h, 'mustache')
      expect(removedShare(h)).toBeGreaterThan(0.25)
      const rng = createRandom(3)
      const random = () => rng.next()
      while (!canFinish(h)) snipAt(h, Math.floor(random() * TUFT_COUNT), random() * 0.4)
      expect(removedShare(h)).toBeGreaterThanOrEqual(MIN_REMOVED - 1e-9)
    })
  })

  it('Schmuck: hinzufügen, abnehmen, ersetzen, voll bei 16, zu kurz; fällt beim Kürzen ab', () => {
    const h = overgrown()
    const beard = zoneIds('beard')
    expect(toggleDeco(h, beard[0], 'bell')).toBe('added')
    expect(toggleDeco(h, beard[0], 'star')).toBe('replaced')
    expect(h.decos).toEqual([{ tuft: beard[0], kind: 'star' }])
    expect(toggleDeco(h, beard[0], 'star')).toBe('removed')
    expect(h.decos).toEqual([])
    for (let k = 0; k < MAX_DECOS; k++) expect(toggleDeco(h, beard[k], 'ballRed')).toBe('added')
    expect(toggleDeco(h, beard[20], 'ballRed')).toBe('full')
    expect(h.decos.map((deco) => deco.tuft)).toEqual([...h.decos.map((deco) => deco.tuft)].sort((a, b) => a - b))
    const change = clip(h, [beard[0], beard[1]], DECO_MIN - 1)
    expect(change.dropped.map((deco) => deco.tuft)).toEqual([beard[0], beard[1]])
    expect(h.decos).toHaveLength(MAX_DECOS - 2)
    expect(toggleDeco(h, beard[0], 'ballRed')).toBe('tooShort')
    const free = nextFreeTip(h, 'beard')
    expect(free).not.toBeNull()
    expect(h.decos.some((deco) => deco.tuft === free)).toBe(false)
    expect(nextFreeTip(Object.assign(overgrown(), { len: overgrown().len.map(() => 0) }), 'top')).toBeNull()
  })

  it('alle Ideen erfüllen die Mindestmenge', () => {
    for (const name of PRESETS) {
      const h = applyPreset(name)
      expect(canFinish(h), name).toBe(true)
      for (const tuft of tufts()) expect(h.len[tuft.id]).toBeLessThanOrEqual(tuft.grown)
      expect(decodeHaircut(encodeHaircut(h))).toEqual(h)
    }
  })

  describe('Code', () => {
    it('hin und zurück, kanonisch und kurz', () => {
      const samples = [overgrown(), ...PRESETS.map(applyPreset), ...Array.from({ length: 200 }, (_, i) => randomHaircut(i + 1))]
      for (const h of samples) {
        const code = encodeHaircut(h)
        expect(code).toHaveLength(2 + 2 * TUFT_COUNT + 1 + 3 * h.decos.length)
        const back = decodeHaircut(code)
        expect(back).toEqual(h)
        expect(encodeHaircut(back!)).toBe(code)
      }
      const full = randomHaircut(99)
      while (full.decos.length < MAX_DECOS) toggleDeco(full, nextFreeTip(full, 'beard') ?? nextFreeTip(full, 'top')!, 'heart')
      const save = serializeBarber(full, full)
      expect(JSON.stringify(save).length).toBeLessThan(1024)
    })

    it('lehnt Unsinn ab, ohne zu werfen', () => {
      const good = encodeHaircut(applyPreset('wikinger'))
      const body = 2 + 2 * TUFT_COUNT
      const swap = (at: number, char: string) => good.slice(0, at) + char + good.slice(at + 1)
      const bad: unknown[] = [
        null, 7, {}, [], '', 'B2' + good.slice(2), good.slice(0, -1), good + 'A', swap(5, '!'),
        swap(2, '_'), // Länge 63 > volle Länge
        swap(3, 'M'), // Farbe 12
        swap(3, '_'), // Form 3, Farbe 15
        good.slice(0, body) + '.AAI', // Schmuck-Art 8
        good.slice(0, body) + '.CYA', // Büschel 152
        good.slice(0, body) + '.BJABJA', // doppelt
        good.slice(0, body) + '.BKABJA', // unsortiert
      ]
      for (const value of bad) expect(decodeHaircut(value), String(value).slice(0, 12)).toBeNull()
      const short = overgrown()
      short.len[0] = 1
      expect(decodeHaircut(encodeHaircut(short).slice(0, body) + '.AAA')).toBeNull()
      const many = encodeHaircut(overgrown()).slice(0, body) + '.' + Array.from({ length: 17 }, (_, i) => 'A' + 'ABCDEFGHIJKLMNOPQ'[i] + 'A').join('')
      expect(decodeHaircut(many)).toBeNull()
    })
  })

  describe('Spielstand', () => {
    const cut = applyPreset('punk')
    const done = applyPreset('glatze')

    it('restoreBarber übersteht Unsinn', () => {
      expect(restoreBarber(undefined)).toEqual({ cut: null, done: null })
      expect(restoreBarber('x')).toEqual({ cut: null, done: null })
      expect(restoreBarber({ v: 2, cut: encodeHaircut(cut), done: null })).toEqual({ cut: null, done: null })
      expect(restoreBarber({ v: 1, cut: 'kaputt', done: encodeHaircut(done) })).toEqual({ cut: null, done })
      expect(restoreBarber(serializeBarber(cut, done))).toEqual({ cut, done })
    })

    it('finishedHaircut liest nur die fertige Frisur', () => {
      expect(finishedHaircut(serializeBarber(cut, null))).toBeNull()
      expect(finishedHaircut(serializeBarber(null, done))).toBe(encodeHaircut(done))
      expect(finishedHaircut({ v: 1, done: 'B1kaputt' })).toBeNull()
    })

    it('keepFinished bewahrt die letzte Frisur', () => {
      const old = serializeBarber(null, done)
      expect(keepFinished(old, serializeBarber(cut, null))).toEqual({ v: 1, cut: encodeHaircut(cut), done: encodeHaircut(done) })
      expect(keepFinished(old, serializeBarber(null, cut))).toEqual(serializeBarber(null, cut))
      expect(keepFinished({ v: 1, done: 'kaputt' }, serializeBarber(cut, null))).toEqual(serializeBarber(cut, null))
      expect(keepFinished(old, undefined)).toBeUndefined()
      expect(keepFinished(undefined, serializeBarber(cut, null))).toEqual(serializeBarber(cut, null))
    })

    it('startVisit', () => {
      const none = { cut: null, done: null }
      expect(startVisit({ cut, done }, true, done, false)).toMatchObject({ stage: 'play', resumed: true, cut, offerLast: done })
      expect(startVisit({ cut, done: null }, false, null, false)).toMatchObject({ stage: 'play', offerLast: null })
      expect(startVisit({ cut: null, done }, false, done, false)).toMatchObject({ stage: 'done', cut: done })
      const replay = startVisit({ cut: null, done }, true, done, false)
      expect(replay).toMatchObject({ stage: 'intro', cut: overgrown(), offerLast: done, resumed: false })
      expect(startVisit(none, true, done, true)).toMatchObject({ stage: 'play', offerLast: done })
      expect(startVisit(none, false, null, false)).toMatchObject({ stage: 'intro', offerLast: null })
      // Die Frisur im Ergebnis ist eine Kopie – Schneiden ändert nicht den Spielstand.
      const visit = startVisit({ cut, done: null }, false, null, false)
      visit.cut.len[0] = 0
      expect(cut.len[0]).not.toBe(0)
    })
  })

  it('Urteil', () => {
    const scalp = [...zoneIds('top'), ...zoneIds('sides')]
    const bald = overgrown()
    clip(bald, scalp, 0)
    expect(verdict(bald)).toBe('Blank poliert wie eine Christbaumkugel!')
    expect(verdict(applyPreset('irokese'))).toBe('Rock’n’Roll, Rudolph!')
    const colorful = overgrown()
    zoneIds('beard').forEach((id, i) => setDye(colorful, [id], i % 5))
    expect(verdict(colorful)).toBe('So bunt wie ein Christbaum!')
    const shaven = overgrown()
    clip(shaven, zoneIds('beard'), 0)
    expect(verdict(shaven)).toBe('Glatt rasiert – die Rentiere werden staunen!')
    expect(verdict(applyPreset('wikinger'))).toBe('Ein echter Wikinger-Weihnachtsmann!')
    const shiny = cloneHaircut(overgrown())
    for (let k = 0; k < 8; k++) toggleDeco(shiny, zoneIds('beard')[k], 'star')
    expect(verdict(shiny)).toBe('Schmuck am Mann – der Glanz des Jahres!')
    expect(verdict(overgrown())).toBe('Schick, schick – wie aus dem Ei gepellt!')
  })
})

describe('Ideen sind spiegelgleich', () => {
  it('jede Idee sieht links wie rechts aus', () => {
    for (const name of PRESETS) {
      const h = applyPreset(name)
      for (const tuft of tufts()) {
        const twin = mirrorOf(tuft.id)
        expect([h.len[twin], h.form[twin], h.dye[twin]], `${name} ${tuft.id}`).toEqual([h.len[tuft.id], h.form[tuft.id], h.dye[tuft.id]])
      }
    }
  })
})
