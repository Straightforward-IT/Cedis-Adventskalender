import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useStore } from '../../../state/store.ts'
import type { MinigameProps } from '../../types.ts'
import { BarberScene } from './BarberScene.ts'
import { DECO_LABELS } from './decorations.ts'
import {
  applyPreset,
  BARBER_DAY,
  canFinish,
  clip,
  decodeHaircut,
  DECO_KINDS,
  DYES,
  encodeHaircut,
  MAX_DECOS,
  MIN_REMOVED,
  nextFreeTip,
  PRESET_LABELS,
  PRESETS,
  regrow,
  removedPercent,
  restoreBarber,
  serializeBarber,
  setDye,
  setForm,
  snipAt,
  startVisit,
  toggleDeco,
  toggleDecoMirrored,
  trimZone,
  tufts,
  UNDO_LIMIT,
  verdict,
  withMirrors,
  mirrorOf,
  zoneIds,
} from './model.ts'
import type { Change, DecoKind, Form, Haircut, Stage, Zone } from './model.ts'
import './barber.css'

type Tool = 'scissors' | 'razor' | 'comb' | 'dye' | 'deco'
type Tone = 'info' | 'good' | 'bad'

/** Rasierer-Aufsätze (Stufen à 1,25 cm) – oder Haarwasser zum Nachwachsen. */
const RAZORS: readonly { guard: number | 'regrow'; label: string }[] = [
  { guard: 0, label: 'Blank' },
  { guard: 1, label: 'Stoppeln' },
  { guard: 3, label: 'Kurz' },
  { guard: 7, label: 'Mittel' },
  { guard: 'regrow', label: '🧴 Nachwachsen' },
]
const COMBS: readonly { form: Form; label: string }[] = [
  { form: 0, label: 'Glatt' },
  { form: 1, label: 'Gel-Stacheln' },
  { form: 2, label: 'Locken' },
  { form: 3, label: 'Zopf' },
]
const ZONE_LABELS: Record<Zone, string> = {
  top: 'Oberkopf',
  sides: 'Seiten & Hinten',
  beard: 'Bart',
  mustache: 'Schnurrbart',
}

/** Kleine Symbole für die Werkzeuge (als SVG, damit sie auf jedem Handy gleich aussehen). */
const ICONS: Record<Tool, ReactNode> = {
  scissors: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="3" /><circle cx="18" cy="18" r="3" /><path d="M8.2 16 18 3M15.8 16 6 3" /></svg>
  ),
  razor: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="6" rx="1.5" /><path d="M7 6h10M12 9v12" /></svg>
  ),
  comb: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h18v3H3zM5 11v8M8 11v8M11 11v8M14 11v8M17 11v8M20 11v8" /></svg>
  ),
  dye: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-5 0-9 3.6-9 8 0 3 2.3 4 4.5 3.6 1.6-.3 2.8.9 2.4 2.5-.5 2 .8 3.9 3.1 3.9 4.7 0 8-4 8-9S17.3 3 12 3z" /><circle cx="8" cy="9" r="1.2" /><circle cx="12" cy="7" r="1.2" /><circle cx="16" cy="9" r="1.2" /></svg>
  ),
  deco: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3" /><circle cx="12" cy="13" r="7" /><path d="M7 11c3 2 7 2 10 0" /></svg>
  ),
}

const TOOLS: readonly { id: Tool; label: string }[] = [
  { id: 'scissors', label: 'Schere' },
  { id: 'razor', label: 'Rasierer' },
  { id: 'comb', label: 'Kamm' },
  { id: 'dye', label: 'Farbe' },
  { id: 'deco', label: 'Schmuck' },
]

const HINTS: Record<Tool, string> = {
  scissors: 'Wisch quer über die Haare – wo die Schere sie kreuzt, wird abgeschnitten.',
  razor: 'Fahr über die Haare: Alles wird auf die gewählte Länge gestutzt.',
  comb: 'Streich über die Haare, um sie in Form zu bringen.',
  dye: 'Streich über die Haare, um sie zu färben.',
  deco: 'Tipp auf eine Haarspitze, um Schmuck daranzuhängen – nochmal tippen nimmt ihn ab.',
}
const REGROW_HINT = 'Haarwasser: Wo du drüberstreichst, wächst alles wieder lang.'

/** Ab so vielen Pixeln ist ein Strich ein Strich (kein Tippen). */
const ARM = 8
/** Ein Tipp darf etwas wackeln (Schmuck); erst darüber wird gewischt. */
const TAP = 12
/** Kommt so schnell ein zweiter Finger dazu, war der erste kein Schnitt, sondern der Anfang eines Zooms. */
const SECOND_FINGER_MS = 250

interface Stroke {
  id: number
  touch: boolean
  startX: number
  startY: number
  lastX: number
  lastY: number
  armed: boolean
  downAt: number
  /** Frisur vor dem Strich – für Rückgängig und zum Abbrechen. */
  before: string
  /** Wie lang die Büschel vor dem Strich waren (für die fallenden Schnipsel). */
  from: Map<number, number>
}

interface Gesture {
  kind: 'pinch' | 'turn'
  x: number
  y: number
  distance: number
}

export default function BarberGame({ savedState, saveState, completedBefore, onComplete }: MinigameProps) {
  const [reducedMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  // Die zuletzt fertig gemachte Frisur – auch bei einer Wiederholung, wo `savedState` leer ist.
  const [visit] = useState(() => {
    const latest = restoreBarber(useStore.getState().progress.games[BARBER_DAY]).done
    return startVisit(restoreBarber(savedState), completedBefore, latest, reducedMotion)
  })
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const doneButton = useRef<HTMLButtonElement>(null)
  /** Wohin der Tastaturfokus soll, wenn der Knopf, der ihn hatte, mit dem Abschnitt verschwindet. */
  const focusNext = useRef<'view' | null>(null)
  const fade = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const scene = useRef<BarberScene | null>(null)
  const hair = useRef<Haircut>(visit.cut)
  const undo = useRef<string[]>([])
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const stroke = useRef<Stroke | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const said = useRef(new Set<string>())
  const presetIndex = useRef(0)
  const [stage, setStage] = useState<Stage>(visit.stage)
  const [tool, setTool] = useState<Tool>('scissors')
  const [razor, setRazor] = useState(0)
  const [comb, setComb] = useState<Form>(1)
  const [dye, setDyeIndex] = useState(4)
  const [deco, setDeco] = useState<DecoKind>('ballRed')
  // Die letzte fertige Frisur (als Code) – solange sie sich von der aktuellen unterscheidet, gibt es den Knopf.
  const [offerLast, setOfferLast] = useState(() => (visit.offerLast ? encodeHaircut(visit.offerLast) : null))
  const [message, setMessage] = useState<{ text: string; tone: Tone; key: number } | null>(
    visit.resumed ? { text: 'Weiter geht’s – Santa hat brav stillgehalten.', tone: 'info', key: 0 }
      : visit.offerLast ? { text: 'Ein Jahr später … alles wieder nachgewachsen! Auf dem Weihnachtsmarkt trägt Santa deine letzte Frisur, bis du eine neue fertig machst.', tone: 'info', key: 0 }
        : null,
  )
  const [, setTick] = useState(0)
  const [verdictText, setVerdictText] = useState(() => (visit.stage === 'done' ? verdict(visit.cut) : ''))
  const [topView, setTopView] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const [touchSeen, setTouchSeen] = useState(false)
  /** Symmetrisch (von Anfang an an): Jede Änderung gilt auch für die gespiegelte Strähne. */
  const [symmetric, setSymmetric] = useState(true)
  const both = (ids: Iterable<number>) => (symmetric ? withMirrors(ids) : [...ids])

  const say = (text: string, tone: Tone = 'info') => setMessage((m) => ({ text, tone, key: (m?.key ?? 0) + 1 }))
  const sayOnce = (key: string, text: string, tone: Tone = 'good') => {
    if (said.current.has(key)) return false
    said.current.add(key)
    say(text, tone)
    return true
  }
  const rerender = () => setTick((n) => n + 1)
  const save = () => saveState(serializeBarber(hair.current, null))

  // ------------------------------------------------------------ Szene
  const stageRef = useRef(stage)
  stageRef.current = stage
  useEffect(() => {
    if (!canvas.current || !fade.current) return
    const instance = new BarberScene(canvas.current, fade.current, () => hair.current, { onStage: setStage }, { startStage: visit.stage, reducedMotion })
    scene.current = instance
    return () => {
      // Mitten im Strich verlassen: Was schon geschnitten ist, bleibt.
      const s = stroke.current
      if (s?.armed && encodeHaircut(hair.current) !== s.before) save()
      stroke.current = null
      instance.dispose()
      scene.current = null
    }
    // Die Szene entsteht einmal pro Besuch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Zwei Finger auf dem Touchpad (bzw. Strg + Mausrad) zoomen; das normale Mausrad scrollt weiter
  // die Seite – sonst käme man auf dem Desktop schlecht an die Knöpfe unter dem Bild.
  // Safari soll beim Zoomen nicht die ganze Seite vergrößern.
  useEffect(() => {
    const element = view.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || stageRef.current !== 'play' || !scene.current) return
      event.preventDefault()
      const lines = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY
      scene.current.zoomBy(-lines * 0.01)
      setZoomed(scene.current.zoomed)
    }
    const stop = (event: Event) => event.preventDefault()
    element.addEventListener('wheel', onWheel, { passive: false })
    element.addEventListener('gesturestart', stop)
    element.addEventListener('gesturechange', stop)
    return () => {
      element.removeEventListener('wheel', onWheel)
      element.removeEventListener('gesturestart', stop)
      element.removeEventListener('gesturechange', stop)
    }
  }, [])

  // Verschwindet der Knopf mit dem Fokus (Fertig, Weiterschneiden, Überspringen), landet der Fokus
  // nicht im Nichts: beim Spiegel auf „Überraschung öffnen“, sonst auf dem Bild.
  const stageSeen = useRef(stage)
  useEffect(() => {
    if (stageSeen.current === stage) return
    stageSeen.current = stage
    const active = document.activeElement
    const ours = !active || active === document.body || Boolean(root.current?.contains(active))
    const lost = !active || active === document.body
    if (ours && stage === 'done') doneButton.current?.focus({ preventScroll: true })
    else if (ours && (focusNext.current === 'view' || (stage === 'play' && lost))) view.current?.focus({ preventScroll: true })
    focusNext.current = null
  }, [stage])

  const playing = stage === 'play'
  const h = hair.current
  const percent = removedPercent(h)
  const ready = canFinish(h)

  // ------------------------------------------------------------ Ändern, merken, kommentieren

  /** Vor jeder Aktion: Zustand für Rückgängig merken. */
  const remember = (before: string) => {
    undo.current = [...undo.current.slice(-(UNDO_LIMIT - 1)), before]
  }

  /** Nach jeder Änderung: neu zeichnen, Santa kommentieren lassen. */
  const changed = (changes: { tuft: number; from: number }[], dropped: Change['dropped'], cutSomething: boolean) => {
    scene.current?.refresh(changes, dropped)
    const now = hair.current
    if (cutSomething) sayOnce('first-cut', 'Schnipp! Hihi, das kitzelt!')
    const fringe = tufts().filter((tuft) => tuft.fringe)
    if (fringe.every((tuft) => now.len[tuft.id] <= 6)) sayOnce('see', 'Ho ho ho – ich kann wieder sehen!')
    const scalp = tufts().filter((tuft) => tuft.zone === 'top' || tuft.zone === 'sides')
    if (scalp.filter((tuft) => now.len[tuft.id] === 0).length * 2 > scalp.length) sayOnce('draft', 'Huch, da zieht’s ja am Kopf!')
    if (zoneIds('beard').every((id) => now.len[id] === 0)) sayOnce('beard', 'Mein Bart! … Na gut, jünger seh ich ja aus.')
    if (dropped.length) say('Hoppla, der Schmuck ist runtergekullert!', 'bad')
    if (canFinish(now)) sayOnce('goal', 'Genug ab! Du kannst weiterstylen – oder auf „Fertig“ tippen.')
    rerender()
  }

  /** Eine ganze Aktion auf einmal (Partie, Idee, Rückgängig …): merken, speichern. */
  const act = (run: (h: Haircut) => Change | null, cutSomething = true) => {
    const before = encodeHaircut(hair.current)
    const lengths = [...hair.current.len]
    const change = run(hair.current)
    if (encodeHaircut(hair.current) === before) return
    remember(before)
    const touched = change ? change.tufts : hair.current.len.map((_, i) => i)
    changed(touched.map((tuft) => ({ tuft, from: lengths[tuft] })), change?.dropped ?? [], cutSomething && hair.current.len.some((len, i) => len < lengths[i]))
    save()
  }

  // ------------------------------------------------------------ Werkzeuge

  const radius = (touch: boolean) => (touch ? 26 : 18)

  /** Ein Stück Strich (oder ein Tupfer, wenn a = b) mit dem aktuellen Werkzeug. */
  const apply = (s: Stroke, ax: number, ay: number, bx: number, by: number) => {
    const instance = scene.current
    if (!instance) return
    const now = hair.current
    const lengths = [...now.len]
    let change: Change = { tufts: [], dropped: [] }
    if (tool === 'scissors') {
      for (const cut of instance.slice(ax, ay, bx, by)) {
        // Symmetrisch: das Gegenstück auf derselben Länge abschneiden
        for (const id of symmetric ? new Set([cut.tuft, mirrorOf(cut.tuft)]) : [cut.tuft]) {
          const result = snipAt(now, id, cut.s)
          change = { tufts: [...change.tufts, ...result.tufts], dropped: [...change.dropped, ...result.dropped] }
        }
      }
    } else if (tool === 'razor') {
      const option = RAZORS[razor]
      const ids = both(instance.brush(ax, ay, bx, by, radius(s.touch), option.guard === 'regrow'))
      change = option.guard === 'regrow' ? regrow(now, ids) : clip(now, ids, option.guard)
      if (option.guard === 'regrow' && change.tufts.length && !canFinish(now) && canFinish({ ...now, len: lengths })) {
        say('Das Haarwasser war zu gut – schneid noch ein bisschen ab.', 'bad')
      }
    } else if (tool === 'comb') {
      change = setForm(now, both(instance.brush(ax, ay, bx, by, radius(s.touch), false)), comb)
    } else if (tool === 'dye') {
      change = setDye(now, both(instance.brush(ax, ay, bx, by, radius(s.touch), false)), dye)
    }
    if (!change.tufts.length) return
    for (const tuft of change.tufts) if (!s.from.has(tuft)) s.from.set(tuft, lengths[tuft])
    changed(change.tufts.map((tuft) => ({ tuft, from: lengths[tuft] })), change.dropped, change.tufts.some((tuft) => now.len[tuft] < lengths[tuft]))
  }

  const tapDeco = (x: number, y: number) => {
    const id = scene.current?.tipAt(x, y) ?? null
    if (id === null) {
      say('Tipp direkt auf eine Haarspitze.', 'bad')
      return
    }
    act((now) => {
      const result = symmetric ? toggleDecoMirrored(now, id, deco) : toggleDeco(now, id, deco)
      if (result === 'full') say('Mehr Schmuck passt nicht – ich bin doch kein Weihnachtsbaum!', 'bad')
      else if (result === 'tooShort') say('Das Haar ist zu kurz für Schmuck.', 'bad')
      else if (result === 'added' && !sayOnce('first-deco', 'Klingeling – wie ein Christbaum!')) setMessage(null)
      return { tufts: both([id]), dropped: [] }
    }, false)
  }

  /** Strich zu Ende: merken und speichern, wenn sich etwas geändert hat. */
  const finishStroke = (s: Stroke) => {
    stroke.current = null
    if (encodeHaircut(hair.current) === s.before) return
    remember(s.before)
    save()
    rerender()
  }

  /** Strich verwerfen (es war der Anfang einer Zwei-Finger-Geste). */
  const cancelStroke = (s: Stroke) => {
    stroke.current = null
    const before = decodeHaircut(s.before)
    if (!before || encodeHaircut(hair.current) === s.before) return
    hair.current = before
    scene.current?.refresh()
    rerender()
  }

  // ------------------------------------------------------------ Zeiger

  const local = (event: PointerEvent) => scene.current?.toCanvas(event.clientX, event.clientY) ?? { x: 0, y: 0 }

  const startGesture = () => {
    const [a, b] = [...pointers.current.values()]
    gesture.current = { kind: 'pinch', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!playing || !scene.current) return
    if (event.pointerType === 'touch' && !touchSeen) setTouchSeen(true)
    const at = local(event)
    pointers.current.set(event.pointerId, at)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 2) {
      const s = stroke.current
      if (s) {
        // Zweiter Finger: Kam er gleich, war das kein Schnitt – sonst gilt, was schon geschnitten ist.
        if (!s.armed || event.timeStamp - s.downAt < SECOND_FINGER_MS) cancelStroke(s)
        else finishStroke(s)
      }
      startGesture()
      return
    }
    if (pointers.current.size > 2) return
    // Ein Finger bzw. die linke Maustaste ist immer das Werkzeug – auch wenn der Strich neben dem
    // Haar beginnt (so setzt man Schere und Rasierer an). Gedreht wird mit zwei Fingern, den
    // Pfeilen, der rechten Maustaste, Umschalt + Ziehen – oder beim Schmuck einfach per Wischen.
    const camera = event.button !== 0 || event.shiftKey
    if (camera) {
      gesture.current = { kind: 'turn', x: at.x, y: at.y, distance: 0 }
      return
    }
    stroke.current = {
      id: event.pointerId,
      touch: event.pointerType !== 'mouse',
      startX: at.x,
      startY: at.y,
      lastX: at.x,
      lastY: at.y,
      armed: false,
      downAt: event.timeStamp,
      before: encodeHaircut(hair.current),
      from: new Map(),
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const at = local(event)
    if (event.pointerType === 'mouse' && ring.current) {
      ring.current.style.transform = `translate(${at.x}px, ${at.y}px)`
    }
    if (!pointers.current.has(event.pointerId) || !scene.current) return
    pointers.current.set(event.pointerId, at)
    const g = gesture.current
    if (g?.kind === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const x = (a.x + b.x) / 2
      const y = (a.y + b.y) / 2
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      scene.current.turnBy((x - g.x) * 0.012)
      scene.current.tiltBy((y - g.y) * -0.004)
      scene.current.zoomBy((distance - g.distance) / 220)
      gesture.current = { kind: 'pinch', x, y, distance }
      setZoomed(scene.current.zoomed)
      setTopView(scene.current.topView)
      return
    }
    if (g?.kind === 'turn') {
      scene.current.turnBy((at.x - g.x) * 0.012)
      scene.current.tiltBy((at.y - g.y) * -0.003)
      gesture.current = { ...g, x: at.x, y: at.y }
      setTopView(scene.current.topView)
      return
    }
    const s = stroke.current
    if (!s || s.id !== event.pointerId) return
    if (tool === 'deco') {
      // Schmuck hängt man per Tipp an – wer stattdessen wischt, dreht den Stuhl.
      if (Math.hypot(at.x - s.startX, at.y - s.startY) >= TAP) {
        stroke.current = null
        gesture.current = { kind: 'turn', x: at.x, y: at.y, distance: 0 }
      }
      return
    }
    if (!s.armed) {
      if (Math.hypot(at.x - s.startX, at.y - s.startY) < ARM) return
      s.armed = true
      apply(s, s.startX, s.startY, at.x, at.y)
    } else {
      apply(s, s.lastX, s.lastY, at.x, at.y)
    }
    s.lastX = at.x
    s.lastY = at.y
  }

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointers.current.delete(event.pointerId)) return
    const s = stroke.current
    if (s && s.id === event.pointerId) {
      const at = local(event)
      const tapped = Math.hypot(at.x - s.startX, at.y - s.startY) < TAP
      if (!s.armed && !cancelled && tapped) {
        if (tool === 'deco') tapDeco(s.startX, s.startY)
        else if (tool === 'scissors') say(HINTS.scissors)
        else apply(s, s.startX, s.startY, s.startX, s.startY)
      }
      if (tool !== 'deco') finishStroke(s)
      else stroke.current = null
    }
    if (pointers.current.size === 0) gesture.current = null
    else if (pointers.current.size === 1 && gesture.current?.kind === 'pinch') gesture.current = null
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const instance = scene.current
    if (!playing || !instance) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      doUndo()
      return
    }
    if (event.key === 's' || event.key === 'S') {
      setSymmetric((on) => !on)
      event.preventDefault()
      return
    }
    const index = '12345'.indexOf(event.key)
    if (index >= 0) {
      setTool(TOOLS[index].id)
      return
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') instance.turnStep(event.key === 'ArrowLeft' ? 1 : -1)
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      instance.setTopView(event.key === 'ArrowUp')
      setTopView(event.key === 'ArrowUp')
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      instance.setZoom(event.key === '-' ? 0 : 1)
      setZoomed(event.key !== '-')
    } else return
    event.preventDefault()
  }

  // ------------------------------------------------------------ Knöpfe

  const doUndo = () => {
    const previous = undo.current.pop()
    const restored = previous ? decodeHaircut(previous) : null
    if (!restored) return
    hair.current = restored
    scene.current?.refresh()
    setMessage(null)
    save()
    rerender()
  }

  const applyZone = (zone: Zone) => {
    if (tool === 'deco') {
      if (hair.current.decos.length >= MAX_DECOS) {
        say('Mehr Schmuck passt nicht – ich bin doch kein Weihnachtsbaum!', 'bad')
        return
      }
      const id = nextFreeTip(hair.current, zone)
      if (id === null) {
        say('Da ist kein Haar lang genug für Schmuck.', 'bad')
        return
      }
      act((now) => {
        const result = symmetric ? toggleDecoMirrored(now, id, deco) : toggleDeco(now, id, deco)
        if (result === 'added' && !sayOnce('first-deco', 'Klingeling – wie ein Christbaum!')) setMessage(null)
        return { tufts: both([id]), dropped: [] }
      }, false)
      return
    }
    act((now) => {
      const ids = zoneIds(zone)
      if (tool === 'scissors') return trimZone(now, zone)
      if (tool === 'razor') {
        const option = RAZORS[razor]
        return option.guard === 'regrow' ? regrow(now, ids) : clip(now, ids, option.guard)
      }
      if (tool === 'comb') return setForm(now, ids, comb)
      return setDye(now, ids, dye)
    })
  }

  const tryIdea = () => {
    const name = PRESETS[presetIndex.current % PRESETS.length]
    presetIndex.current++
    act((now) => {
      const idea = applyPreset(name)
      now.len = idea.len
      now.form = idea.form
      now.dye = idea.dye
      now.decos = idea.decos
      return null
    })
    say(`Idee: ${PRESET_LABELS[name]}. Schneid gern weiter!`, 'good')
  }

  const takeLast = () => {
    const last = offerLast ? decodeHaircut(offerLast) : null
    if (!last) return
    act((now) => {
      now.len = last.len
      now.form = last.form
      now.dye = last.dye
      now.decos = last.decos
      return null
    }, false)
    say('Die letzte Frisur ist wieder da – jetzt nachschneiden, wie du magst.', 'good')
    view.current?.focus({ preventScroll: true })
  }

  const finish = () => {
    if (!ready || !scene.current) return
    saveState(serializeBarber(null, hair.current))
    // Ab jetzt ist das die letzte fertige Frisur – auch für „Letzte Frisur weiterschneiden“.
    setOfferLast(encodeHaircut(hair.current))
    setVerdictText(verdict(hair.current))
    setMessage(null)
    // Der Spiegel zeigt Santa von vorn und ganz – Lupe und Draufsicht sind danach aus.
    setZoomed(false)
    setTopView(false)
    focusNext.current = 'view'
    scene.current.reveal()
  }

  const keepCutting = () => {
    save()
    focusNext.current = 'view'
    scene.current?.backToPlay()
    setZoomed(false)
    setTopView(false)
    setMessage(null)
  }

  // ------------------------------------------------------------ Anzeige

  const option = RAZORS[razor]
  const hint = tool === 'razor' && option.guard === 'regrow' ? REGROW_HINT : HINTS[tool]
  const status = stage === 'intro'
    ? 'Ho ho ho! Ein ganzes Jahr nicht beim Friseur – ich seh ja kaum noch was! Schneid mir eine Frisur, wie du magst. Nur ordentlich was ab muss!'
    : stage === 'reveal'
      ? `${verdictText} So zeige ich mich ab jetzt auf dem Weihnachtsmarkt!`
      : stage === 'done'
        ? `${verdictText ? `${verdictText} ` : ''}Ho ho ho – vielen Dank, Barbier! Auf dem Weihnachtsmarkt zeige ich jetzt meine neue Frisur.`
        : message?.text ?? `${hint}${touchSeen ? (tool === 'deco' ? ' Wischen oder zwei Finger drehen den Stuhl.' : ' Zwei Finger oder die Pfeile drehen den Stuhl.') : ''}`
  const tone: Tone = stage === 'done' || stage === 'reveal' ? 'good' : message?.tone ?? 'info'
  const brushing = playing && tool !== 'scissors' && tool !== 'deco'

  return (
    <div ref={root} className="barber" data-stage={stage}>
      <div
        ref={view}
        className="barber__view"
        data-tool={tool}
        role="application"
        tabIndex={0}
        aria-label="Barbierstuhl mit Santa: Mit einem Finger oder der Maus benutzt du das Werkzeug; zwei Finger, die Pfeilknöpfe, die rechte Maustaste oder die Pfeiltasten drehen den Stuhl. Plus und Minus zoomen, die Ziffern 1 bis 5 wählen das Werkzeug, S schaltet die Symmetrie um."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => onPointerEnd(event, false)}
        onPointerCancel={(event) => onPointerEnd(event, true)}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvas} className="barber__canvas" />
        <div ref={fade} className="barber__fade" aria-hidden="true" />
        {brushing && <div ref={ring} className="barber__ring" aria-hidden="true" />}

        {stage !== 'intro' && (
          <span className="barber__meter" data-full={ready} aria-label={`${percent} Prozent abgeschnitten, Ziel ${Math.round(MIN_REMOVED * 100)} Prozent`}>
            <span aria-hidden="true">✂️</span> {Math.min(percent, 100)} % <span className="barber__goal">/ {Math.round(MIN_REMOVED * 100)} %{ready ? ' ✓' : ''}</span>
          </span>
        )}

        {playing && (
          <div className="barber__corner barber__corner--top" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <button type="button" className="barber__round" aria-pressed={zoomed} aria-label="Lupe" onClick={() => {
              scene.current?.setZoom(zoomed ? 0 : 1)
              setZoomed(!zoomed)
            }}>🔍</button>
            <button type="button" className="barber__round barber__round--text" aria-pressed={topView} aria-label="Von oben" onClick={() => {
              scene.current?.setTopView(!topView)
              setTopView(!topView)
            }}>Oben</button>
          </div>
        )}
        {playing && (
          <div className="barber__corner barber__corner--bottom" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <button type="button" className="barber__round" aria-label="Stuhl nach links drehen" onClick={() => scene.current?.turnStep(1)}>↺</button>
            <button type="button" className="barber__round" aria-label="Stuhl nach rechts drehen" onClick={() => scene.current?.turnStep(-1)}>↻</button>
          </div>
        )}
        {playing && (
          <div className="barber__corner barber__corner--right" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="barber__round barber__round--text"
              aria-pressed={symmetric}
              aria-keyshortcuts="S"
              title="Symmetrisch: Was du links machst, passiert auch rechts"
              onClick={() => {
                say(symmetric ? 'Symmetrie aus – jetzt schneidest du jede Seite einzeln.' : 'Symmetrie an – was du auf einer Seite machst, passiert auch auf der anderen.')
                setSymmetric(!symmetric)
              }}
            >
              <span aria-hidden="true">⇆</span> Symmetrisch
            </button>
          </div>
        )}

        {stage === 'intro' && (
          <button type="button" className="barber__skip" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => {
            focusNext.current = 'view'
            scene.current?.skipIntro()
          }}>
            Überspringen ›
          </button>
        )}

      </div>

      {/* Santas Sprechzeile – unter dem Bild, damit sie nie Bart oder Frisur verdeckt. Die Live-Region
          bleibt stehen (nur der Text darin wechselt), damit Bildschirmleser jede Meldung vorlesen. */}
      <p className="barber__status" role="status" data-tone={tone}>
        <span key={stage === 'play' ? message?.key ?? `${tool}-${razor}` : stage} className="barber__status-text">{status}</span>
      </p>

      {(playing || stage === 'intro') && (
        <>
          <div className="barber__tools" role="group" aria-label="Werkzeug">
            {TOOLS.map((entry, i) => (
              <button key={entry.id} type="button" className="barber__tool" aria-pressed={tool === entry.id} aria-keyshortcuts={String(i + 1)} onClick={() => {
                setTool(entry.id)
                setMessage(null)
              }}>
                {ICONS[entry.id]}
                <span>{entry.label}</span>
              </button>
            ))}
          </div>

          <div className="barber__options" role="group" aria-label="Einstellungen">
            {tool === 'razor' && RAZORS.map((entry, i) => (
              <button key={entry.label} type="button" className="barber__chip" aria-pressed={razor === i} onClick={() => setRazor(i)}>{entry.label}</button>
            ))}
            {tool === 'comb' && COMBS.map((entry) => (
              <button key={entry.label} type="button" className="barber__chip" aria-pressed={comb === entry.form} onClick={() => setComb(entry.form)}>{entry.label}</button>
            ))}
            {tool === 'dye' && DYES.map((entry, i) => (
              <button
                key={entry.label}
                type="button"
                className="barber__swatch"
                aria-pressed={dye === i}
                aria-label={entry.label}
                title={entry.label}
                style={{ background: entry.pattern === 'stripes' ? `repeating-linear-gradient(45deg, ${entry.colors[0]} 0 5px, ${entry.colors[1]} 5px 10px)` : entry.pattern === 'rainbow' ? `linear-gradient(90deg, ${entry.colors.join(', ')})` : entry.colors[0] }}
                onClick={() => setDyeIndex(i)}
              />
            ))}
            {tool === 'deco' && DECO_KINDS.map((kind) => (
              <button key={kind} type="button" className="barber__chip barber__chip--icon" aria-pressed={deco === kind} aria-label={DECO_LABELS[kind].label} title={DECO_LABELS[kind].label} onClick={() => setDeco(kind)}>
                {DECO_LABELS[kind].icon}
              </button>
            ))}
            {tool !== 'scissors' && <span className="barber__divider" aria-hidden="true" />}
            <span className="barber__zones-label">{tool === 'scissors' ? 'Spitzen schneiden:' : 'Ganze Partie:'}</span>
            {(Object.keys(ZONE_LABELS) as Zone[]).map((zone) => (
              <button
                key={zone}
                type="button"
                className="barber__chip barber__chip--zone"
                disabled={!playing}
                aria-label={tool === 'scissors' ? `Spitzen schneiden: ${ZONE_LABELS[zone]}` : `${TOOLS.find((entry) => entry.id === tool)!.label} für ${ZONE_LABELS[zone]}`}
                onClick={() => applyZone(zone)}
              >
                {ZONE_LABELS[zone]}
              </button>
            ))}
          </div>

          <div className="barber__actions">
            <button type="button" className="button button--quiet" disabled={!playing || !undo.current.length} onClick={doUndo}>↶ Rückgängig</button>
            <button type="button" className="button button--quiet" disabled={!playing} aria-label="Frisur-Idee ausprobieren" onClick={tryIdea}>🎲 Idee</button>
            {offerLast && playing && offerLast !== encodeHaircut(h) && (
              <button type="button" className="button button--quiet" onClick={takeLast}>Letzte Frisur weiterschneiden</button>
            )}
            <button type="button" className="button" disabled={!playing || !ready} aria-describedby={ready ? undefined : 'barber-goal'} onClick={finish}>
              Fertig – Spiegel her!
            </button>
          </div>
          {!ready && playing && (
            <p id="barber-goal" className="barber__goal-hint">Noch {Math.max(1, Math.round(MIN_REMOVED * 100) - percent)} % – schneid noch ein bisschen ab.</p>
          )}
        </>
      )}

      {stage === 'done' && (
        <div className="barber__actions">
          <button type="button" className="button button--quiet" onClick={keepCutting}>Weiterschneiden</button>
          <button ref={doneButton} type="button" className="button" onClick={onComplete}>
            {completedBefore ? 'Überraschung noch einmal ansehen' : 'Überraschung öffnen'}
          </button>
        </div>
      )}
    </div>
  )
}
