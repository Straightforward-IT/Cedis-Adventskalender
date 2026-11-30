import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { createRandom } from '../../../lib/rng.ts'
import type { MinigameProps } from '../../types.ts'
import {
  analyze, COPIES, COPY_TRANSFORMS, copyMirrored, copyTurn, CREASE_PATH, cutPath, FLAKE_COUNT, flapPath, FOLDS,
  foldLayers, foldProgress, foldTransform, freshDraft, GLASS, HALF_ANGLE, hitsPaper, isDecorated, makeCut, MAX_CUTS, MIN_CUTS,
  nextFreeSlot, onPaper, PAPERS, paperById, polar, restoreState, sectorPath, SLOTS, slotTransform, splitLayers,
  stampCut, STAMPS, stickCheck, WEDGE_PATH, WEDGE_TURN,
} from './model.ts'
import type { Cut, Flake, PaperId, Point, SnowflakeState, Stamp } from './model.ts'
import './snowflake.css'

const BOARD = { width: 400, height: 560 }
/** Wo die Scheibe im Fensterrahmen liegt. */
const GLASS_AT = { x: 56, y: 40 }

type Phase = 'window' | 'fold' | 'cut' | 'unfold'
type Tool = 'free' | Stamp

interface View {
  x: number
  y: number
  /** Drehung in Grad – beim Schneiden steht der Keil damit aufrecht. */
  turn: number
  scale: number
}

/** Wo das Papier auf dem Brett liegt: erst das ganze Blatt, dann groß der Keil, dann die offene Flocke. */
const VIEWS: Record<Exclude<Phase, 'window'>, View> = {
  fold: { x: 200, y: 282, turn: 0, scale: 0.17 },
  cut: { x: 200, y: 530, turn: WEDGE_TURN, scale: 0.48 },
  unfold: { x: 200, y: 272, turn: WEDGE_TURN, scale: 0.18 },
}
const viewCss = ({ x, y, turn, scale }: View) => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`

/** Dauer einer ganzen Faltung. */
const FOLD_MS = 340
/** Die Lagen fächern nacheinander auf … */
const FAN_DELAY = 450
const FAN_STEP = 45
/** … danach fallen lose Schnipsel heraus. */
const DROP_AT = 1800

const CLOSED_COPY = 'rotate(0deg) scale(1, 1)'
const openCopy = (k: number) => `rotate(${copyTurn(k)}deg) scale(${copyMirrored(k) ? -1 : 1}, 1)`

const EMPTY: Cut[] = []

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function initialPhase(state: SnowflakeState): Phase {
  if (!state.draft) return 'window'
  return state.draft.folds < FOLDS.length ? 'fold' : 'cut'
}

/** Ein Keil samt Maske: Schnitte (und ggf. herausfallende Stücke) fehlen. `only` zeigt nur diese Stücke. */
const WedgeSymbol = memo(function WedgeSymbol({ id, cuts, only, without }: {
  id: string
  cuts: readonly Cut[]
  only?: string
  without?: string
}) {
  return (
    <>
      <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x={-1100} y={-1100} width={2200} height={2200}>
        {only !== undefined
          ? <path d={only} fill="#fff" />
          : <rect x={-1100} y={-1100} width={2200} height={2200} fill="#fff" />}
        <g fill="#000">
          {cuts.map((cut, i) => <path key={i} d={cutPath(cut)} />)}
          {without && <path d={without} />}
        </g>
      </mask>
      <g id={id} mask={`url(#${id}-m)`}>
        <path d={WEDGE_PATH} />
        <path d={CREASE_PATH} className="sf-crease" />
      </g>
    </>
  )
})

/** Eine fertige Flocke – zwölfmal derselbe Keil, mit leichtem Schatten auf der Scheibe. */
const FlakeArt = memo(function FlakeArt({ id, flake }: { id: string; flake: Flake }) {
  const { fallenPath } = analyze(flake.cuts)
  const paper = paperById(flake.paper)
  const copies = COPY_TRANSFORMS.map((t) => <use key={t} href={`#${id}`} transform={t} />)
  return (
    <g>
      <defs><WedgeSymbol id={id} cuts={flake.cuts} without={fallenPath} /></defs>
      <g fill={paper.shade} opacity={0.45} transform="translate(16 22)">{copies}</g>
      <g fill={paper.color}>{copies}</g>
    </g>
  )
})

/** Schneeflocken vor dem Fenster – immer dieselben, damit nichts flackert. */
const SNOW = (() => {
  const rnd = createRandom(19)
  return Array.from({ length: 34 }, () => ({ x: rnd.range(4, GLASS.width - 4), y: rnd.range(0, GLASS.height), r: rnd.range(1.2, 3) }))
})()

function WindowScene({ flakes, draftSlot, nextSlot, justStuck, onSlot }: {
  flakes: readonly (Flake | null)[]
  draftSlot: number | null
  nextSlot: number
  justStuck: number | null
  onSlot(slot: number): void
}) {
  const onKey = (event: KeyboardEvent, slot: number) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSlot(slot)
  }
  const { width, height } = GLASS
  return (
    <g>
      <rect width={BOARD.width} height={BOARD.height} fill="url(#sf-wall)" />
      <rect x={GLASS_AT.x - 16} y={GLASS_AT.y - 16} width={width + 32} height={height + 32} rx="8" className="sf-frame" />
      <g transform={`translate(${GLASS_AT.x} ${GLASS_AT.y})`}>
        <rect width={width} height={height} fill="url(#sf-night)" />
        <circle cx="226" cy="70" r="22" fill="#fdf3d0" opacity="0.9" />
        <circle cx="226" cy="70" r="38" fill="#fdf3d0" opacity="0.12" />
        <g clipPath="url(#sf-glass)">
          <g className="sf-snow" aria-hidden="true">
            {SNOW.map((flake, i) => <circle key={i} cx={flake.x} cy={flake.y} r={flake.r} />)}
            {SNOW.map((flake, i) => <circle key={`b${i}`} cx={flake.x} cy={flake.y - height} r={flake.r} />)}
          </g>
        </g>
        {/* Dächer gegenüber */}
        <path
          d={`M0 ${height}V404l34-26 34 26v-8h26v-22l30-22 30 22v40h22l40-30 40 30v-14h32V${height}Z`}
          fill="#151a3e"
        />
        <path d="M0 404l34-26 34 26M94 374l30-22 30 22M176 410l40-30 40 30" fill="none" stroke="#e9f0ff" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
        {[[22, 420], [48, 432], [112, 392], [132, 412], [204, 424], [228, 424], [270, 440]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="9" height="11" rx="1.5" fill="#f6c66a" opacity="0.85" />
        ))}
        <rect x={width / 2 - 4} width="8" height={height} className="sf-muntin" />
        {/* Querholz wie am Fenster von Haus 19 auf der Straße */}
        <rect y={height * 0.38 - 4} width={width} height="8" className="sf-muntin" />
        <path d={`M20 0L96 0L0 ${height * 0.36}V${height * 0.2}Z`} fill="#fff" opacity="0.05" />

        {SLOTS.map((slot, i) => {
          const flake = flakes[i]
          const label = flake ? `Flocke ${i + 1} neu schneiden` : `Flocke ${i + 1} schneiden`
          return (
            <g
              key={i}
              className={flake ? 'sf-slot' : 'sf-slot sf-slot--empty'}
              data-new={justStuck === i}
              data-next={!flake && nextSlot === i}
              role="button"
              tabIndex={0}
              aria-label={label}
              onClick={() => onSlot(i)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {flake ? (
                <g transform={slotTransform(i)}><FlakeArt id={`sf-slot-${i}`} flake={flake} /></g>
              ) : (
                <>
                  <circle cx={slot.x} cy={slot.y} r={slot.r} className="sf-slot__ring" />
                  <text x={slot.x} y={slot.y} className="sf-slot__mark">{draftSlot === i ? '✂' : '+'}</text>
                </>
              )}
            </g>
          )
        })}
      </g>
      {/* Fensterbank mit zwei Kerzen */}
      <rect x="26" y={GLASS_AT.y + height + 8} width="348" height="22" rx="5" className="sf-sill" />
      {[296, 326].map((x, i) => (
        <g key={x} className="sf-candle" style={{ animationDelay: `${i * 0.7}s` }}>
          <circle cx={x} cy={GLASS_AT.y + height - 26} r="22" fill="url(#sf-candle-glow)" />
          <rect x={x - 5} y={GLASS_AT.y + height - 18} width="10" height="26" rx="2" fill="#f5eee0" />
          <ellipse cx={x} cy={GLASS_AT.y + height - 25} rx="3.6" ry="7" fill="#ffcf5a" />
        </g>
      ))}
    </g>
  )
}

/** Gebogener Pfeil über der Klappe: so herum wird gefaltet (Brett-Koordinaten). */
function FoldArrow({ from, to }: { from: Point; to: Point }) {
  const [x0, y0] = from
  const [x1, y1] = to
  const length = Math.hypot(x1 - x0, y1 - y0)
  // Seitlich ausbeulen, damit der Pfeil nicht genau über der Falz liegt
  const cx = (x0 + x1) / 2 - ((y1 - y0) / length) * length * 0.28
  const cy = (y0 + y1) / 2 + ((x1 - x0) / length) * length * 0.28
  const angle = (Math.atan2(y1 - cy, x1 - cx) * 180) / Math.PI
  return (
    <g className="sf-arrow" aria-hidden="true">
      <path d={`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`} />
      <path d="M0 0L-14 -8L-14 8Z" transform={`translate(${x1} ${y1}) rotate(${angle})`} className="sf-arrow__head" />
    </g>
  )
}

const toBoard = (view: View, [x, y]: Point): Point => [view.x + x * view.scale, view.y + y * view.scale]

function StampIcon({ stamp }: { stamp: Stamp }) {
  return (
    <svg viewBox="-80 -80 160 160" aria-hidden="true">
      <path d={cutPath(stampCut(stamp, 0, 0, 64))} />
    </svg>
  )
}

export default function SnowflakeGame({ savedState, saveState, completedBefore, onComplete }: MinigameProps) {
  const [state, setState] = useState<SnowflakeState>(() => restoreState(savedState))
  const [phase, setPhase] = useState<Phase>(() => initialPhase(state))
  /** Fortschritt der laufenden Faltung (0 … 1). */
  const [progress, setProgress] = useState(0)
  const [tool, setTool] = useState<Tool>('free')
  const [trace, setTrace] = useState<Point[] | null>(null)
  const [stampAt, setStampAt] = useState<Point | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [unfold, setUnfold] = useState<'closed' | 'open' | 'dropped'>('closed')
  const [justStuck, setJustStuck] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const foldDrag = useRef<{ start: Point; moved: boolean; progress: number } | null>(null)
  const gesture = useRef<{ tool: Tool; points: Point[] } | null>(null)
  const animation = useRef<{ frame: number; running: boolean }>({ frame: 0, running: false })

  const save = useEffectEvent(saveState)
  useEffect(() => { save(state) }, [state])
  useEffect(() => {
    if (!message) return
    const timeout = window.setTimeout(() => setMessage(null), 2600)
    return () => window.clearTimeout(timeout)
  }, [message])
  useEffect(() => {
    const current = animation.current
    return () => cancelAnimationFrame(current.frame)
  }, [])

  // Aufklappen: erst den Keil liegen lassen, dann auffächern, dann fallen die losen Schnipsel.
  useEffect(() => {
    if (phase !== 'unfold') return
    if (reducedMotion()) {
      const frame = requestAnimationFrame(() => setUnfold('dropped'))
      return () => cancelAnimationFrame(frame)
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setUnfold('open'))
    })
    const drop = window.setTimeout(() => setUnfold('dropped'), DROP_AT)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(drop)
    }
  }, [phase])

  const draft = state.draft
  const paper = paperById(draft?.paper ?? 'white')
  const cuts = draft?.cuts ?? EMPTY
  const analysis = useMemo(() => analyze(cuts), [cuts])
  const check = useMemo(() => stickCheck(cuts), [cuts])
  const folds = draft?.folds ?? 0
  const layers = useMemo(() => foldLayers(folds), [folds])
  const step = phase === 'fold' && folds < FOLDS.length ? FOLDS[folds] : null
  const split = useMemo(() => (step ? splitLayers(layers, step) : null), [layers, step])
  const decorated = isDecorated(state)
  const freeSlot = nextFreeSlot(state.flakes)
  const anyStuck = state.flakes.some((flake) => flake !== null)

  /* ------------------------------------------------------------ Falten */

  const finishFold = (after: number) => {
    setProgress(0)
    setState((s) => (s.draft ? { ...s, draft: { ...s.draft, folds: after } } : s))
    if (after === FOLDS.length) {
      setPhase('cut')
      setTool('free')
    }
  }

  const animateFold = (from: number, to: number) => {
    if (!draft || animation.current.running) return
    const after = draft.folds + 1
    const duration = (reducedMotion() ? 90 : FOLD_MS) * Math.abs(to - from)
    const start = performance.now()
    animation.current.running = true
    const tick = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 2
      setProgress(from + (to - from) * eased)
      if (t < 1) {
        animation.current.frame = requestAnimationFrame(tick)
        return
      }
      animation.current.running = false
      if (to === 1) finishFold(after)
    }
    animation.current.frame = requestAnimationFrame(tick)
  }

  /* ------------------------------------------------------------ Zeiger */

  const viewPoint = (view: View, event: { clientX: number; clientY: number }): Point => {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return [0, 0]
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    // Beim Schneiden heben sich die Drehung des Bretts und die Rückdrehung des Keils auf.
    return [(p.x - view.x) / view.scale, (p.y - view.y) / view.scale]
  }

  const capture = (event: PointerEvent) => {
    try {
      svg.current?.setPointerCapture(event.pointerId)
    } catch {
      // Ohne Capture geht es auch.
    }
  }

  const addCut = (cut: Cut) => {
    if (cuts.length >= MAX_CUTS) {
      setMessage('Genug geschnitten – klapp die Flocke auf!')
      return
    }
    if (!hitsPaper(analysis, cut)) {
      setMessage('Daneben – der Schnitt muss ins Papier.')
      return
    }
    setState((s) => (s.draft ? { ...s, draft: { ...s.draft, cuts: [...s.draft.cuts, cut] } } : s))
  }

  // Die laufende Geste steht im Ref, damit schnell aufeinanderfolgende Ereignisse nicht auf
  // das nächste Rendern warten müssen; der Zustand daneben ist nur fürs Bild.
  const onPointerDown = (event: PointerEvent) => {
    if (phase === 'fold' && step && !animation.current.running) {
      event.preventDefault()
      capture(event)
      foldDrag.current = { start: viewPoint(VIEWS.fold, event), moved: false, progress: 0 }
    } else if (phase === 'cut') {
      event.preventDefault()
      capture(event)
      const p = viewPoint(VIEWS.cut, event)
      gesture.current = { tool, points: [p] }
      if (tool === 'free') setTrace([p])
      else setStampAt(p)
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    const drag = foldDrag.current
    const cutting = gesture.current
    if (phase === 'fold' && step && drag) {
      const [x, y] = viewPoint(VIEWS.fold, event)
      const offset: Point = [x - drag.start[0], y - drag.start[1]]
      if (Math.hypot(...offset) * VIEWS.fold.scale > 6) drag.moved = true
      if (drag.moved) {
        drag.progress = foldProgress(step, offset)
        setProgress(drag.progress)
      }
    } else if (phase === 'cut' && cutting) {
      const p = viewPoint(VIEWS.cut, event)
      if (cutting.tool !== 'free') {
        cutting.points = [p]
        setStampAt(p)
        return
      }
      const last = cutting.points[cutting.points.length - 1]
      if (cutting.points.length < 800 && Math.hypot(p[0] - last[0], p[1] - last[1]) >= 5) {
        cutting.points = [...cutting.points, p]
        setTrace(cutting.points)
      }
    }
  }

  const onPointerUp = () => {
    const drag = foldDrag.current
    const cutting = gesture.current
    foldDrag.current = null
    gesture.current = null
    setTrace(null)
    setStampAt(null)
    if (phase === 'fold' && drag) {
      animateFold(drag.progress, !drag.moved || drag.progress >= 0.4 ? 1 : 0)
    } else if (cutting?.tool === 'free') {
      const cut = makeCut(cutting.points)
      if (cut) addCut(cut)
      else setMessage('Umfahre mit dem Finger, was wegsoll.')
    } else if (cutting) {
      const [x, y] = cutting.points[0]
      addCut(stampCut(cutting.tool, x, y))
    }
  }

  const onPointerCancel = () => {
    const drag = foldDrag.current
    foldDrag.current = null
    gesture.current = null
    if (drag) animateFold(drag.progress, 0)
    setTrace(null)
    setStampAt(null)
  }

  /* ------------------------------------------------------------ Aktionen */

  const chooseTool = (next: Tool, event: MouseEvent) => {
    setTool(next)
    // Per Tastatur ausgelöst (kein Mausklick): gleich irgendwo ins Papier stempeln.
    if (event.detail !== 0 || next === 'free') return
    const rnd = createRandom(Math.floor(Math.random() * 2 ** 31))
    for (let attempt = 0; attempt < 30; attempt++) {
      const [x, y] = polar(rnd.range(-12, 12), rnd.range(250, 950))
      const cut = stampCut(next, x, y)
      if (hitsPaper(analysis, cut)) {
        addCut(cut)
        return
      }
    }
  }

  const startDraft = (slot: number) => {
    const resume = state.draft?.slot === slot ? state.draft : null
    const next = resume ?? freshDraft(slot, state.draft?.paper ?? 'white')
    setState((s) => ({ ...s, draft: next }))
    setPhase(next.folds < FOLDS.length ? 'fold' : 'cut')
    setProgress(0)
    setJustStuck(null)
    setMessage(state.flakes[slot] && !resume ? 'Die alte Flocke bleibt hängen, bis die neue fertig ist.' : null)
  }

  const choosePaper = (id: PaperId) => {
    setState((s) => (s.draft ? { ...s, draft: { ...s.draft, paper: id } } : s))
  }

  const undo = () => {
    setState((s) => (s.draft ? { ...s, draft: { ...s.draft, cuts: s.draft.cuts.slice(0, -1) } } : s))
    setPhase('cut')
  }

  const newSheet = () => {
    if (!draft) return
    setState((s) => ({ ...s, draft: freshDraft(draft.slot, draft.paper) }))
    setPhase('fold')
    setProgress(0)
  }

  const openUp = () => {
    setUnfold('closed')
    setTrace(null)
    setStampAt(null)
    setPhase('unfold')
  }

  const stick = () => {
    if (!draft || check !== 'ok') return
    setState((s) => {
      const flakes = [...s.flakes]
      flakes[draft.slot] = { paper: draft.paper, cuts: draft.cuts }
      return { flakes, draft: null }
    })
    setJustStuck(draft.slot)
    setPhase('window')
    setMessage(null)
  }

  /* ------------------------------------------------------------ Texte */

  const revealed = unfold === 'dropped'
  const left = FLAKE_COUNT - state.flakes.filter(Boolean).length
  let status: string
  let tone: 'hint' | 'done' | undefined
  if (phase === 'window') {
    status = decorated
      ? 'Das Fenster ist geschmückt! ❄️'
      : `${justStuck !== null ? 'Klebt! ' : ''}Noch ${left === 1 ? 'eine Flocke' : `${left} Flocken`} fürs Fenster.`
    tone = decorated ? 'done' : undefined
  } else if (phase === 'fold') {
    status = step?.hint ?? ''
  } else if (phase === 'cut') {
    const missing = MIN_CUTS - cuts.length
    status = cuts.length === 0
      ? 'Schneide Formen in den Keil: Umfahre mit dem Finger, was wegsoll – oder nimm einen Stempel.'
      : missing > 0
        ? `Schön! Noch ${missing === 1 ? 'ein Schnitt' : `${missing} Schnitte`} – an den Kanten wird es besonders hübsch.`
        : 'Klapp die Flocke auf, wenn du magst – oder schneide weiter.'
  } else if (!revealed) {
    status = 'Aufklappen …'
  } else {
    const fell = analysis.fallenPath !== ''
    status = {
      ok: `${fell ? 'Ein paar Schnipsel sind herausgefallen. ' : ''}Wunderschön! Ab ans Fenster?`,
      fewCuts: 'Noch etwas schlicht – schneid noch ein paar Formen hinein.',
      apart: 'Oh! Die Flocke ist zerfallen – an einer Falzkante hängt nichts mehr.',
      thin: 'Da ist kaum noch Papier übrig.',
    }[check]
    tone = check === 'ok' ? 'done' : 'hint'
  }
  if (message) {
    status = message
    tone = 'hint'
  }

  /* ------------------------------------------------------------ Bild */

  const traceD = trace && trace.length > 1 ? `M${trace.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z` : null
  const stampD = stampAt && tool !== 'free' ? cutPath(stampCut(tool, stampAt[0], stampAt[1])) : null
  const arrow = step && progress === 0 ? flapPath(step) : null
  const squash = Math.cos(Math.PI * progress)
  const showPapers = phase === 'fold' && folds === 0 && progress === 0
  const firstEver = !anyStuck && !completedBefore

  const ariaLabel = {
    window: `Fenster mit ${FLAKE_COUNT - left} von ${FLAKE_COUNT} Schneeflocken`,
    fold: `Papier, ${folds} von ${FOLDS.length} Mal gefaltet`,
    cut: `Gefaltetes Papier mit ${cuts.length} Schnitten`,
    unfold: 'Aufgeklappte Schneeflocke',
  }[phase]

  return (
    <div className="sf" data-phase={phase}>
      <div className="sf__board">
        <svg
          ref={svg}
          viewBox={`0 0 ${BOARD.width} ${BOARD.height}`}
          role="group"
          aria-label={ariaLabel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <defs>
            <linearGradient id="sf-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f6e7cc" />
              <stop offset="1" stopColor="#ebd2aa" />
            </linearGradient>
            <linearGradient id="sf-night" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1a1f48" />
              <stop offset="1" stopColor="#3a4987" />
            </linearGradient>
            <pattern id="sf-mat" width="25" height="25" patternUnits="userSpaceOnUse">
              <rect width="25" height="25" fill="#2f6b5c" />
              <path d="M25 0V25H0" fill="none" stroke="#fff" strokeOpacity="0.1" strokeWidth="1" />
            </pattern>
            <radialGradient id="sf-candle-glow">
              <stop offset="0" stopColor="#ffd77a" stopOpacity="0.6" />
              <stop offset="1" stopColor="#ffd77a" stopOpacity="0" />
            </radialGradient>
            <clipPath id="sf-glass"><rect width={GLASS.width} height={GLASS.height} /></clipPath>
            <filter id="sf-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0d2a22" floodOpacity="0.35" />
            </filter>
            {phase === 'cut' && <WedgeSymbol id="sf-draft" cuts={cuts} />}
            {phase === 'unfold' && <WedgeSymbol id="sf-kept" cuts={cuts} without={analysis.fallenPath} />}
            {phase === 'unfold' && analysis.fallenPath && <WedgeSymbol id="sf-fallen" cuts={cuts} only={analysis.fallenPath} />}
          </defs>

          {phase === 'window' ? (
            <WindowScene
              flakes={state.flakes}
              draftSlot={draft?.slot ?? null}
              nextSlot={freeSlot}
              justStuck={justStuck}
              onSlot={startDraft}
            />
          ) : (
            <>
              <rect width={BOARD.width} height={BOARD.height} fill="url(#sf-mat)" />
              <path d="M0 18H400M18 0V560" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.5" />
              <g filter="url(#sf-shadow)">
                <g className="sf-view" style={{ transform: viewCss(VIEWS[phase]) }}>
                  {phase === 'fold' && (
                    <>
                      {(split?.rest ?? layers).map(([a, b], i) => (
                        <path key={`r${i}`} d={sectorPath(a, b)} fill={paper.color} className="sf-layer" />
                      ))}
                      {step && split && (
                        <g transform={foldTransform(step.line, progress)}>
                          {split.flap.map(([a, b], i) => (
                            <g key={`f${i}`}>
                              <path d={sectorPath(a, b)} fill={paper.color} className="sf-layer" />
                              <path d={sectorPath(a, b)} fill="#1d3048" opacity={0.22 * (1 - Math.abs(squash)) + (squash < 0 ? 0.05 : 0)} />
                            </g>
                          ))}
                        </g>
                      )}
                      {step && progress === 0 && [step.line, step.line + 180].filter((angle) => onPaper(angle, layers)).map((angle) => {
                        const [x, y] = polar(angle, 1060)
                        return <path key={angle} d={`M0 0L${x} ${y}`} className="sf-foldline" />
                      })}
                    </>
                  )}
                  {phase === 'cut' && (
                    <g transform={`rotate(${-WEDGE_TURN})`}>
                      <use href="#sf-draft" fill={paper.shade} transform="translate(12 9)" />
                      <use href="#sf-draft" fill={paper.color} className="sf-wedge" />
                      {/* Beim allerersten Schnitt: ein Vorschlag an der rechten Falzkante */}
                      {firstEver && cuts.length === 0 && !trace && (
                        <circle cx={polar(HALF_ANGLE, 620)[0]} cy={polar(HALF_ANGLE, 620)[1]} r="80" className="sf-ghost" />
                      )}
                      {traceD && <path d={traceD} className="sf-trace" />}
                      {stampD && <path d={stampD} className="sf-trace" />}
                    </g>
                  )}
                  {phase === 'unfold' && (
                    <g transform={`rotate(${-WEDGE_TURN})`} fill={paper.color}>
                      {Array.from({ length: COPIES }, (_, k) => (
                        <g
                          key={k}
                          className="sf-copy"
                          style={{ transform: unfold === 'closed' ? CLOSED_COPY : openCopy(k), transitionDelay: `${FAN_DELAY + k * FAN_STEP}ms` }}
                        >
                          <use href="#sf-kept" />
                        </g>
                      ))}
                      {analysis.fallenPath && (
                        <g className="sf-fall" data-dropped={unfold === 'dropped'}>
                          {Array.from({ length: COPIES }, (_, k) => (
                            <g
                              key={k}
                              className="sf-copy"
                              style={{ transform: unfold === 'closed' ? CLOSED_COPY : openCopy(k), transitionDelay: `${FAN_DELAY + k * FAN_STEP}ms` }}
                            >
                              <use href="#sf-fallen" />
                            </g>
                          ))}
                        </g>
                      )}
                    </g>
                  )}
                </g>
              </g>
              {arrow && <FoldArrow from={toBoard(VIEWS.fold, arrow.from)} to={toBoard(VIEWS.fold, arrow.to)} />}
              {(trace || stampAt) && (
                <text
                  x={toBoard(VIEWS.cut, (trace ?? [stampAt!])[(trace?.length ?? 1) - 1])[0]}
                  y={toBoard(VIEWS.cut, (trace ?? [stampAt!])[(trace?.length ?? 1) - 1])[1]}
                  className="sf-scissors"
                  aria-hidden="true"
                >
                  ✂️
                </text>
              )}
            </>
          )}
        </svg>
      </div>

      <p className="sf__status" role="status" data-tone={tone}>{status}</p>

      {showPapers && (
        <div className="sf__papers" role="radiogroup" aria-label="Papier wählen">
          {PAPERS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={paper.id === p.id}
              aria-label={p.label}
              className="sf__paper"
              style={{ background: p.color }}
              onClick={() => choosePaper(p.id)}
            />
          ))}
        </div>
      )}

      {phase === 'cut' && (
        <div className="sf__tools" role="radiogroup" aria-label="Schere oder Stempel">
          <button type="button" role="radio" aria-checked={tool === 'free'} className="sf__tool" onClick={(e) => chooseTool('free', e)}>
            <span aria-hidden="true">✂️</span> Freihand
          </button>
          {STAMPS.map((stamp) => (
            <button
              key={stamp.id}
              type="button"
              role="radio"
              aria-checked={tool === stamp.id}
              aria-label={`Stempel ${stamp.label}`}
              className="sf__tool sf__tool--stamp"
              onClick={(e) => chooseTool(stamp.id, e)}
            >
              <StampIcon stamp={stamp.id} />
            </button>
          ))}
        </div>
      )}

      <div className="sf__actions">
        {phase === 'window' && (
          <>
            {decorated ? (
              <button type="button" className="button" onClick={onComplete}>
                {completedBefore ? 'Überraschung noch einmal ansehen' : 'Fertig – Überraschung öffnen'}
              </button>
            ) : (
              <button type="button" className="button" onClick={() => startDraft(draft?.slot ?? freeSlot)}>
                {draft ? `Weiter an Flocke ${draft.slot + 1}` : 'Nächste Flocke falten'}
              </button>
            )}
            {decorated && draft && (
              <button type="button" className="button button--quiet" onClick={() => startDraft(draft.slot)}>
                Weiter an der neuen Flocke
              </button>
            )}
          </>
        )}
        {phase === 'fold' && (
          <>
            <button type="button" className="button" onClick={() => animateFold(progress, 1)}>
              <span aria-hidden="true">📄</span> Falten
            </button>
            {anyStuck && (
              <button type="button" className="button button--quiet" onClick={() => setPhase('window')}>Zum Fenster</button>
            )}
          </>
        )}
        {phase === 'cut' && (
          <>
            <button type="button" className="button" disabled={cuts.length === 0} onClick={openUp}>
              <span aria-hidden="true">❄️</span> Aufklappen
            </button>
            {cuts.length > 0 && (
              <button type="button" className="button button--quiet" onClick={undo}>Rückgängig</button>
            )}
            <button type="button" className="button button--quiet" onClick={newSheet}>Neues Blatt</button>
            {anyStuck && (
              <button type="button" className="button button--quiet" onClick={() => setPhase('window')}>Zum Fenster</button>
            )}
          </>
        )}
        {phase === 'unfold' && revealed && (
          <>
            {check === 'ok' && <button type="button" className="button" onClick={stick}>Ans Fenster kleben</button>}
            {(check === 'apart' || check === 'thin') && (
              <button type="button" className="button" onClick={undo}>Letzten Schnitt zurücknehmen</button>
            )}
            <button
              type="button"
              className={check === 'fewCuts' ? 'button' : 'button button--quiet'}
              onClick={() => setPhase('cut')}
            >
              Weiterschneiden
            </button>
          </>
        )}
      </div>
    </div>
  )
}
