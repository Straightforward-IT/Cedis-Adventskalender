import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { MinigameProps } from '../../types.ts'
import { COLS, colOf, dig, GOAL, hasProgress, index, isDone, KINDS, restoreMine, ROWS, rowOf, serialize } from './model.ts'
import type { DigResult } from './model.ts'
import { StollenScene } from './StollenScene.ts'
import type { Stage } from './StollenScene.ts'
import './stollen.css'

type Tone = 'info' | 'good' | 'bad'

/** Ab so vielen Pixeln wird aus einem Tipp ein Schieben der Ansicht. */
const DRAG = 8

const schlag = (n: number) => (n === 1 ? 'ein Schlag' : `${n} Schläge`)

export default function StollenGame({ savedState: stored, saveState, completedBefore, onComplete }: MinigameProps) {
  // Ein schon gelöstes Haus wird wiederholt: Ein fertiger Spielstand beginnt von vorn, ein
  // halb gespielter Wiederholungsversuch geht weiter.
  const [savedState] = useState(() => (completedBefore && isDone(restoreMine(stored)) ? undefined : stored))
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const fade = useRef<HTMLDivElement>(null)
  const scene = useRef<StollenScene | null>(null)
  const mine = useRef(restoreMine(savedState))
  const [resumed] = useState(() => hasProgress(mine.current))
  const [stage, setStage] = useState<Stage>(resumed ? 'play' : 'intro')
  const [, setTick] = useState(0)
  const [message, setMessage] = useState<{ text: string; tone: Tone; key: number } | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; lastY: number; moved: boolean } | null>(null)

  const say = (text: string, tone: Tone = 'info') => setMessage((m) => ({ text, tone, key: (m?.key ?? 0) + 1 }))

  useEffect(() => {
    if (!canvas.current || !fade.current) return
    const instance = new StollenScene(canvas.current, fade.current, () => mine.current, { onStage: setStage }, resumed)
    scene.current = instance
    if (resumed) instance.restore()
    if (isDone(mine.current)) instance.finish()
    return () => {
      instance.dispose()
      scene.current = null
    }
    // Die Szene entsteht einmal pro Besuch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Mausrad und Touchpad schieben die Ansicht hoch und runter. Der Listener ist nicht passiv,
  // damit dabei nicht die ganze Seite mitscrollt.
  const stageRef = useRef(stage)
  stageRef.current = stage
  useEffect(() => {
    const element = view.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (stageRef.current !== 'play' || !scene.current) return
      event.preventDefault()
      const pixels = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaMode === 2 ? event.deltaY * element.clientHeight : event.deltaY
      scene.current.panBy(-pixels)
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  const m = mine.current
  const playing = stage === 'play' && !isDone(m)

  const report = (result: Extract<DigResult, { ok: true }>) => {
    if (result.discovered.includes('bunny')) {
      say('Pssst! Hier hält der Osterhase Winterschlaf – mitsamt seinen Eiern. Bloß nicht wecken!', 'good')
    } else if (result.discovered.includes('bones')) {
      say('Huch – ein Rentierskelett in der Wand! Das liegt wohl schon seit vielen Weihnachten hier.', 'good')
    } else if (result.marzipan) {
      say(m.raisins >= GOAL
        ? 'Der Marzipankern! Glück auf!'
        : `Der Marzipankern ist geborgen! Jetzt fehlen noch ${GOAL - m.raisins} Rosinen.`, 'good')
    } else if (result.raisin) {
      say(m.raisins === GOAL && !m.marzipan
        ? 'Zehn Rosinen in der Lore! Jetzt ganz nach unten zum Marzipankern.'
        : `Eine Rosine! ${Math.min(m.raisins, GOAL)} von ${GOAL} in der Lore.`, 'good')
    } else if (!result.broke) {
      const text = result.kind === 'peel'
        ? `Zähes Zitronat – noch ${schlag(result.left)}.`
        : result.kind === 'almond'
          ? `Eine harte Mandel – noch ${schlag(result.left)}.`
          : `Der Marzipankern! Er sitzt fest – noch ${schlag(result.left)}.`
      say(text)
    } else if (message?.tone === 'bad') {
      setMessage(null)
    }
  }

  const digAt = (cell: number) => {
    if (!playing) return
    const result = dig(m, cell)
    if (!result.ok) {
      if (result.reason === 'bone') say('Rentierknochen! Die lassen wir lieber in Ruhe in der Wand.', 'bad')
      else if (result.reason === 'floor') say('Das ist der Boden vom Hasenbau – der bleibt, sonst purzelt der Osterhase hinunter.', 'bad')
      else if (result.reason === 'far' || KINDS[cell] === 'burrow') say('Da kommst du noch nicht hin – grab dich vom Gang aus heran.', 'bad')
      return
    }
    scene.current?.struck(cell, result.broke, result.raisin)
    if (result.broke) saveState(serialize(m))
    report(result)
    if (isDone(m)) {
      say('Lore voller Rosinen und der Marzipankern geborgen – Glück auf! ⛏️', 'good')
      scene.current?.finish()
    }
    setTick((n) => n + 1)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (stage !== 'play') return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, lastY: event.clientY, moved: false }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d && d.id === event.pointerId) {
      if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) > DRAG) {
        d.moved = true
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      if (d.moved) {
        scene.current?.panBy(event.clientY - d.lastY)
        d.lastY = event.clientY
      }
      return
    }
    if (event.pointerType === 'mouse' && playing) {
      const hit = scene.current?.pick(event.clientX, event.clientY)
      scene.current?.setCursor(hit && 'cell' in hit ? hit.cell : null)
    }
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (!d || d.id !== event.pointerId || d.moved || !playing) return
    const hit = scene.current?.pick(event.clientX, event.clientY)
    if (!hit) return
    if ('bunny' in hit) {
      scene.current?.pokeBunny()
      say('„Ist schon Ostern?“, nuschelt der Hase – und schläft weiter. Zzz …')
      return
    }
    digAt(hit.cell)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!playing || !scene.current) return
    const at = scene.current.cursorAt ?? index(Math.floor(COLS / 2), 0)
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      const c = Math.min(COLS - 1, Math.max(0, colOf(at) + move[0]))
      const r = Math.min(ROWS - 1, Math.max(0, rowOf(at) + move[1]))
      scene.current.setCursor(index(c, r))
      setTick((n) => n + 1)
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      scene.current.panBy((event.key === 'PageUp' ? 1 : -1) * event.currentTarget.clientHeight * 0.4)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (scene.current.cursorAt === null) scene.current.setCursor(at)
      else digAt(at)
    }
  }

  const done = stage === 'done' || isDone(m)
  const status = done
    ? 'Lore voller Rosinen und der Marzipankern geborgen – Glück auf! ⛏️'
    : message?.text ?? (stage === 'intro'
      ? 'Hinter Haus 17 geht es hinab in den Stollen …'
      : `Tippe Blöcke am Gang an, um dich durch den Stollen zu graben – ziehen oder scrollen schiebt die Ansicht. Finde ${GOAL} Rosinen und ganz unten den Marzipankern.`)

  return (
    <div className="stollen" data-stage={stage}>
      <div
        ref={view}
        className="stollen__view"
        role="application"
        tabIndex={0}
        aria-label="Stollen-Querschnitt: Tippe einen Block am Gang an, um ihn abzubauen. Ziehen oder Scrollen schiebt die Ansicht, Pfeiltasten wählen einen Block, Eingabetaste gräbt."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !drag.current) scene.current?.setCursor(null) }}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvas} className="stollen__canvas" />
        <div ref={fade} className="stollen__fade" aria-hidden="true" />

        {stage !== 'intro' && (
          <div className="stollen__score" aria-label={`${Math.min(m.raisins, GOAL)} von ${GOAL} Rosinen, Marzipankern ${m.marzipan ? 'gefunden' : 'noch nicht gefunden'}`}>
            <span className="stollen__chip" data-full={m.raisins >= GOAL}>
              <span aria-hidden="true">🍇</span>
              <span key={m.raisins} className="stollen__count">{Math.min(m.raisins, GOAL)}</span>
              <span className="stollen__goal">/ {GOAL}</span>
            </span>
            <span className="stollen__chip" data-full={m.marzipan}>
              {m.marzipan && <span aria-hidden="true">✨</span>} Marzipan{m.marzipan ? '' : ' ?'}
            </span>
          </div>
        )}

        {stage === 'intro' && (
          <button type="button" className="stollen__skip" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => scene.current?.skipIntro()}>
            Überspringen ›
          </button>
        )}
      </div>

      <p className="stollen__hint" role="status" data-tone={done ? 'good' : message?.tone ?? 'info'} key={message?.key}>{status}</p>

      {done && (
        <button type="button" className="button" onClick={onComplete}>
          {completedBefore ? 'Überraschung noch einmal ansehen' : 'Überraschung öffnen'}
        </button>
      )}
    </div>
  )
}
