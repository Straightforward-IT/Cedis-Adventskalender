import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useStore } from '../../../state/store.ts'
import type { MinigameProps } from '../../types.ts'
import { BALLS_PER_ROUND, formatScore, isFresh, isLit, litCount, POINTS, replay, restore, serialize, TASKS } from './model.ts'
import type { Outcome, Task } from './model.ts'
import { PinballScene } from './PinballScene.ts'
import type { Stage } from './PinballScene.ts'
import { Session } from './session.ts'
import { PinballSound } from './sound.ts'
import './pinball.css'

type Action = 'left' | 'right' | 'plunger' | 'nudge'

const KEYS: Readonly<Record<string, Action>> = {
  ArrowLeft: 'left', KeyA: 'left', ShiftLeft: 'left',
  ArrowRight: 'right', KeyD: 'right', ShiftRight: 'right',
  Space: 'plunger', ArrowDown: 'plunger', KeyS: 'plunger',
  ArrowUp: 'nudge', KeyW: 'nudge',
}

/** Frühestens nach dieser Zeit darf man wieder rütteln (Millisekunden). */
const NUDGE_PAUSE = 900
const MESSAGE_TIME = 2600

interface Message {
  text: string
  big: boolean
  key: number
}

/** Was die Anzeige zu einem Fortschritt sagt. */
function progressText(task: Task, count: number, goal: number): string | null {
  const left = goal - count
  switch (task) {
    case 'lanes': return left === 1 ? 'Ho! Ho! Noch eine Gasse' : `Ho! Noch ${left} Gassen`
    case 'presents': return left === 1 ? 'Noch ein Geschenk!' : `Noch ${left} Geschenke`
    case 'sled': return 'Huiii! Noch eine Rodelfahrt'
    case 'igloo': return 'Aufgewärmt! Noch einmal ins Iglu'
    case 'snowmen': return count % 5 === 0 ? `Noch ${left} Schneemann-Rempler` : null
  }
}

export default function PinballGame({ day, savedState: stored, saveState, completedBefore, onComplete }: MinigameProps) {
  const [{ session, sound, skipIntro }] = useState(() => {
    // Beim Wiederholen gehen die Kerzen aus, Rekord und Tonwahl bleiben. „Noch einmal spielen“ reicht
    // keinen Spielstand herein, deshalb kommt der Rekord dann direkt aus dem Fortschritt.
    const saved = stored ?? (completedBefore ? useStore.getState().progress.games[day] : undefined)
    const again = completedBefore && restore(saved).game.done
    const { game, sound: audible } = again ? replay(saved) : restore(saved)
    return {
      session: new Session(game, Math.floor(Math.random() * 1e9)),
      sound: new PinballSound(audible),
      skipIntro: !isFresh(game),
    }
  })
  const { game } = session
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const hud = useRef<HTMLDivElement>(null)
  const power = useRef<HTMLElement>(null)
  const scene = useRef<PinballScene | null>(null)
  const pointers = useRef(new Map<number, 0 | 1>())
  const held = useRef(new Set<string>())
  const lastNudge = useRef(0)
  const messageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const [stage, setStage] = useState<Stage>(skipIntro ? 'play' : 'intro')
  const [, redraw] = useState(0)
  const [waiting, setWaiting] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const [record, setRecord] = useState(false)
  const [audible, setAudible] = useState(sound.enabled)
  const [keyboard] = useState(() => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false)

  const save = useEffectEvent(() => saveState(serialize(game, sound.enabled)))

  const say = (text: string, big = false) => {
    clearTimeout(messageTimer.current)
    setMessage((m) => ({ text, big, key: (m?.key ?? 0) + 1 }))
    messageTimer.current = setTimeout(() => setMessage(null), big ? MESSAGE_TIME * 1.5 : MESSAGE_TIME)
  }

  const onOutcomes = useEffectEvent((outcomes: readonly Outcome[]) => {
    let keep = false
    let text: string | null = null
    let big = false
    /** Große Nachrichten verdrängen kleine aus demselben Bild. */
    const offer = (value: string | null, loud = false) => {
      if (value && (loud || !big)) {
        text = value
        big = loud
      }
    }
    for (const outcome of outcomes) {
      if (outcome.type === 'points') continue
      if (outcome.type === 'progress') {
        const { goal } = TASKS.find((t) => t.id === outcome.task)!
        offer(progressText(outcome.task, game.tasks[outcome.task], goal))
      } else if (outcome.type === 'task') {
        const { name, icon } = TASKS.find((t) => t.id === outcome.task)!
        offer(`${icon} ${name} geschafft – Kerze ${litCount(game)} von ${TASKS.length} brennt!`, true)
        navigator.vibrate?.(60)
      } else if (outcome.type === 'party') offer('🌟 Alle Kerzen brennen – Multiball!', true)
      else if (outcome.type === 'skill') offer(`Volltreffer! +${formatScore(POINTS.skill)}`, true)
      else if (outcome.type === 'saved') offer('Kugelretter – die gibt’s zurück!')
      else if (outcome.type === 'ballLost') offer(outcome.left === 1 ? 'Letzte Kugel dieser Runde' : `Noch ${outcome.left} Kugeln`)
      else if (outcome.type === 'roundOver') setRecord(outcome.record)
      keep ||= outcome.type !== 'resetPresents' && outcome.type !== 'saved' && outcome.type !== 'skill'
    }
    if (text) say(text, big)
    if (keep) save()
    redraw((n) => n + 1)
  })

  useEffect(() => {
    if (!canvas.current) return
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const instance = new PinballScene(canvas.current, session, sound, {
      onStage: setStage,
      onOutcomes: (outcomes) => onOutcomes(outcomes),
      onPlunger: (pull, ready) => {
        setWaiting(ready)
        if (power.current) power.current.style.height = `${(pull ?? 0) * 100}%`
      },
    }, skipIntro, calm)
    scene.current = instance
    view.current?.focus({ preventScroll: true })
    return () => {
      instance.dispose()
      scene.current = null
    }
  }, [session, sound, skipIntro])

  useEffect(() => () => {
    clearTimeout(messageTimer.current)
    sound.dispose()
  }, [sound])

  // Der Flipper soll frei neben oder unter den Anzeigen stehen.
  useEffect(() => {
    const root = view.current
    const panel = hud.current
    if (!root || !panel) return
    const measure = () => {
      const area = root.getBoundingClientRect()
      const box = panel.getBoundingClientRect()
      const wide = getComputedStyle(panel).getPropertyValue('--wide').trim() === '1'
      scene.current?.setInsets(wide
        ? { top: 10, right: 10, bottom: 10, left: 10 }
        : { top: box.bottom - area.top + 6, right: 0, bottom: 8, left: 0 })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    observer.observe(panel)
    measure()
    return () => observer.disconnect()
  }, [stage])

  const nudge = () => {
    const now = performance.now()
    if (stage !== 'play' || now - lastNudge.current < NUDGE_PAUSE) return
    lastNudge.current = now
    session.world.nudge((Math.random() < 0.5 ? -1 : 1) * 24, 34)
    scene.current?.rattle()
    navigator.vibrate?.(30)
  }

  const flip = (side: 0 | 1, down: boolean) => {
    if (down && !session.world.flippers[side].pressed) sound.flipper()
    session.flip(side, down)
  }

  const act = useEffectEvent((action: Action, down: boolean) => {
    if (down) sound.wake()
    if (stage !== 'play') return
    if (action === 'nudge') {
      if (down) nudge()
    } else if (action === 'plunger') {
      if (down) session.startPull()
      else session.releasePull()
    } else flip(action === 'left' ? 0 : 1, down)
  })

  const releaseAll = useEffectEvent(() => {
    held.current.clear()
    pointers.current.clear()
    session.cancelPull()
    session.flip(0, false)
    session.flip(1, false)
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = KEYS[event.code]
      if (!action || event.metaKey || event.ctrlKey || event.altKey) return
      const down = event.type === 'keydown'
      // Auf einem Knopf gehört die Leertaste dem Knopf.
      if (down && event.code === 'Space' && event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      if (down ? held.current.has(event.code) : !held.current.delete(event.code)) return
      if (down) held.current.add(event.code)
      // Zwei Tasten für denselben Finger: Er fällt erst, wenn beide los sind.
      else if ([...held.current].some((code) => KEYS[code] === action)) return
      act(action, down)
    }
    const stop = () => releaseAll()
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', stop)
    }
  }, [])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    sound.wake()
    if (stage !== 'play' || event.button > 0) return
    const area = event.currentTarget.getBoundingClientRect()
    const side = event.clientX < area.left + area.width / 2 ? 0 : 1
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Ohne Capture endet der Druck eben, wenn der Finger die Fläche verlässt.
    }
    pointers.current.set(event.pointerId, side)
    if (side === 1) session.startPull()
    flip(side, true)
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const side = pointers.current.get(event.pointerId)
    if (side === undefined) return
    pointers.current.delete(event.pointerId)
    if ([...pointers.current.values()].includes(side)) return
    if (side === 1) session.releasePull()
    flip(side, false)
  }

  const toggleSound = () => {
    const on = !sound.enabled
    sound.setEnabled(on)
    setAudible(on)
    saveState(serialize(game, on))
    view.current?.focus({ preventScroll: true })
  }

  const nextRound = () => {
    session.nextRound()
    setRecord(false)
    redraw((n) => n + 1)
    view.current?.focus({ preventScroll: true })
  }

  const surprise = (
    <button type="button" className="button pinball__surprise" onClick={onComplete}>
      {completedBefore ? 'Zur Überraschung' : 'Überraschung öffnen'}
    </button>
  )

  return (
    <div className="pinball" data-stage={stage}>
      <div
        ref={view}
        className="pinball__view"
        role="application"
        tabIndex={-1}
        aria-label="Flipperautomat. Linke und rechte Pfeiltaste oder linke und rechte Bildschirmhälfte bewegen die Flipperfinger. Leertaste halten und loslassen schießt die Kugel ab, Pfeil nach oben rüttelt."
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
        onContextMenu={(event) => event.preventDefault()}
      >
        <canvas ref={canvas} className="pinball__canvas" />
      </div>

      {stage === 'intro' && (
        <button type="button" className="pinball__skip" onClick={() => { sound.wake(); scene.current?.skipIntro() }}>Überspringen ›</button>
      )}

      <div ref={hud} className="pinball__hud" hidden={stage === 'intro'}>
        <div className="pinball__board">
          <div className="pinball__score" aria-label={`${game.score} Punkte`}>
            <strong>{formatScore(game.score)}</strong>
            <small>{game.best > 0 ? `Rekord ${formatScore(Math.max(game.best, game.score))}` : 'Punkte'}</small>
          </div>
          <div className="pinball__balls" role="img" aria-label={`Noch ${game.balls} von ${BALLS_PER_ROUND} Kugeln`}>
            {Array.from({ length: BALLS_PER_ROUND }, (_, i) => <i key={i} data-left={i < game.balls} />)}
          </div>
          <div className="pinball__tools">
            <button type="button" onClick={() => { nudge(); view.current?.focus({ preventScroll: true }) }} title="Am Tisch rütteln (Pfeil nach oben)" aria-label="Am Tisch rütteln">
              <span aria-hidden="true">🫨</span>
            </button>
            <button type="button" onClick={toggleSound} aria-pressed={audible} title={audible ? 'Ton aus' : 'Ton an'} aria-label={audible ? 'Ton ausschalten' : 'Ton einschalten'}>
              <span aria-hidden="true">{audible ? '🔔' : '🔕'}</span>
            </button>
          </div>
        </div>

        <ul className="pinball__tasks" aria-label="Aufgaben">
          {TASKS.map((task) => {
            const lit = isLit(game, task.id)
            const count = game.tasks[task.id]
            return (
              <li key={task.id}>
                <button
                  type="button"
                  data-lit={lit}
                  style={{ '--candle': task.color, '--part': count / task.goal } as React.CSSProperties}
                  aria-label={`${task.name}: ${lit ? 'geschafft' : `${count} von ${task.goal}. ${task.hint}.`}`}
                  onClick={() => {
                    say(lit ? `${task.icon} ${task.name}: geschafft!` : `${task.icon} ${task.hint}`)
                    view.current?.focus({ preventScroll: true })
                  }}
                >
                  <span className="pinball__icon" aria-hidden="true">{lit ? '🕯️' : task.icon}</span>
                  <span className="pinball__task">
                    <b>{task.name}</b>
                    <small>{lit ? 'Die Kerze brennt!' : task.hint}</small>
                  </span>
                  <span className="pinball__count">{lit ? '✓' : `${count}/${task.goal}`}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {game.done && !game.over && surprise}
      </div>

      {stage === 'play' && !game.over && (
        <div className="pinball__message" role="status">
          {message
            ? <span key={message.key} data-big={message.big}>{message.text}</span>
            : waiting && <span>{keyboard ? 'Leertaste halten und loslassen' : 'Rechts halten und loslassen'}</span>}
        </div>
      )}

      {stage === 'play' && waiting && !game.over && (
        <div className="pinball__launch">
          <div className="pinball__power" aria-hidden="true"><i ref={power} /></div>
        </div>
      )}

      {game.over && (
        <div className="pinball__card">
          <h3>{record ? 'Neuer Rekord!' : 'Runde vorbei'}</h3>
          <p className="pinball__final">{formatScore(game.score)}</p>
          <p>
            {game.done
              ? 'Alle fünf Kerzen brennen. Spiel weiter, so lange du magst!'
              : litCount(game) > 0
                ? `${litCount(game)} von ${TASKS.length} Kerzen brennen schon – und sie bleiben an.`
                : 'Drei neue Kugeln liegen bereit. Dein Fortschritt am Baum bleibt.'}
          </p>
          {game.done && surprise}
          <button type="button" className={game.done ? 'button button--quiet' : 'button'} autoFocus onClick={nextRound}>Neue Runde</button>
        </div>
      )}
    </div>
  )
}
