import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { KeyViewer } from '../../../ui/KeyViewer.tsx'
import type { MinigameProps } from '../../types.ts'
import { drawWorld, fedEffects, logEffect, sparkleBurst, stepEffects } from './draw.ts'
import type { Scene, View } from './draw.ts'
import { CRACKER, createWorld, HEIGHT, LAST_WAVE, place, placeProblem, restore, snapshot, startWave, step, WAVES, WIDTH } from './model.ts'
import type { PlaceProblem, Stage, World } from './model.ts'
import './nutcracker.css'

const PROBLEM_TEXT: Record<Exclude<PlaceProblem, null>, string> = {
  wood: 'Kein Holz mehr! Füttere die Holzhörnchen mit der grünen Mütze – sie lassen ein Scheit fallen.',
  path: 'Nicht mitten auf den Weg – stell den Nussknacker an den Rand.',
  far: 'Von dort erreicht er keinen Weg. Etwas näher ran!',
  edge: 'Da ist kein Platz.',
  crowded: 'Da steht schon ein Nussknacker.',
}

function waveLabel(world: World): string {
  if (world.stage === 'done') return 'Geschafft!'
  const shown = Math.min(world.wave + 1, LAST_WAVE)
  return `Welle ${shown} / ${LAST_WAVE}`
}

export default function NutcrackerGame({ savedState: stored, saveState, completedBefore, onComplete }: MinigameProps) {
  // Ein schon gelöstes Haus wird wiederholt: Ein fertiger Spielstand beginnt von vorn, ein
  // halb gespielter Wiederholungsversuch geht weiter.
  const [savedState] = useState(() => (completedBefore && (restore(stored)?.wave ?? 0) >= LAST_WAVE ? undefined : stored))
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World>(createWorld(restore(savedState)))
  const scene = useRef<Scene>({ ghost: null, selected: null, effects: [] })
  const [stage, setStage] = useState<Stage>(world.current.stage)
  const [wood, setWood] = useState(world.current.wood)
  const [wave, setWave] = useState(world.current.wave)
  const [message, setMessage] = useState<string | null>(null)
  const [keyShown, setKeyShown] = useState(world.current.key)
  /** Beim allerersten Besuch: kurz erklären, worum es geht. */
  const [intro, setIntro] = useState(() => savedState === undefined && !completedBefore)

  const sync = () => {
    const w = world.current
    setStage(w.stage)
    setWood(w.wood)
    setWave(w.wave)
  }

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    let frame = 0
    let last = 0
    const view: View = { width: 0, height: 0, scale: 1 }

    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      view.width = element.clientWidth * ratio
      view.height = element.clientHeight * ratio
      view.scale = view.width / WIDTH
      element.width = view.width
      element.height = view.height
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()

    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
      last = now
      const w = world.current
      for (let rest = dt; rest > 1e-6; rest -= 1 / 120) {
        const events = step(w, Math.min(rest, 1 / 120))
        for (const fed of events.fed) scene.current.effects.push(...fedEffects(fed.x, fed.y, fed.kind))
        for (const log of events.wood) {
          scene.current.effects.push(logEffect(log.x, log.y))
          setWood(w.wood)
          setMessage('Ein Holzscheit! Tippe neben den Weg, um einen neuen Nussknacker aufzustellen. 🪵')
        }
        if (events.key) {
          scene.current.effects.push(...sparkleBurst(events.key.x, events.key.y))
          setMessage('Das Mega-Hörnchen ist pappsatt – und lässt etwas Glänzendes fallen … ✨')
        }
        if (events.waveDone) {
          saveState(snapshot(w))
          sync()
          if (w.stage === 'done') {
            window.setTimeout(() => setKeyShown(true), 900)
          } else {
            const next = WAVES[w.wave]
            setMessage(next.mega
              ? 'Psst … der Boden bebt. Etwas sehr Großes und sehr Hungriges kommt. Stell alle Nussknacker auf!'
              : `Alle satt! Welle ${w.wave} geschafft. Stell Nussknacker auf und starte die nächste Welle.`)
          }
        }
      }
      scene.current.effects = stepEffects(scene.current.effects, dt)
      if (view.width) drawWorld(context, view, w, scene.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    if (import.meta.env.DEV) Object.assign(window, { __nutcracker: world })

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
    // Spielwelt und Schleife entstehen einmal pro Besuch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toWorld = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    }
  }

  const crackerAt = (x: number, y: number) =>
    world.current.crackers.find((c) => Math.hypot(c.x - x, c.y - 0.6 - y) < 0.7)

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return
    const { x, y } = toWorld(event)
    const w = world.current
    if (w.stage === 'done' || w.wood < 1 || crackerAt(x, y)) {
      scene.current.ghost = null
      return
    }
    scene.current.ghost = { x, y, ok: placeProblem(w, x, y) === null }
  }

  const onPointerLeave = () => {
    scene.current.ghost = null
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const w = world.current
    if (w.stage === 'done') return
    const { x, y } = toWorld(event)
    const hit = crackerAt(x, y)
    if (hit) {
      scene.current.selected = scene.current.selected === hit.id ? null : hit.id
      return
    }
    scene.current.selected = null
    const problem = placeProblem(w, x, y)
    if (problem) {
      setMessage(PROBLEM_TEXT[problem])
      if (event.pointerType !== 'mouse') {
        // Auf dem Handy kurz zeigen, wo es nicht geht.
        scene.current.ghost = { x, y, ok: false }
        window.setTimeout(() => {
          if (scene.current.ghost?.ok === false) scene.current.ghost = null
        }, 700)
      }
      return
    }
    place(w, x, y)
    scene.current.selected = w.crackers[w.crackers.length - 1].id
    if (event.pointerType === 'mouse') scene.current.ghost = null
    setWood(w.wood)
    saveState(snapshot(w))
    setMessage(w.wood > 0 ? `Steht! Noch ${w.wood} Holz übrig.` : w.stage === 'build' ? 'Bereit? Dann los mit der Welle!' : 'Steht! Weiter füttern …')
  }

  const onStartWave = () => {
    if (startWave(world.current)) {
      scene.current.selected = null
      setStage('wave')
      setMessage(WAVES[world.current.wave].mega ? 'Da kommt es: das Mega-Hörnchen! Es braucht 50 Nüsse …' : 'Die Eichhörnchen kommen!')
    }
  }

  const done = stage === 'done'
  const nextIsMega = !done && WAVES[wave]?.mega
  const hint = message ?? (wave === 0 && stage === 'build'
    ? 'Tippe neben den Weg, um deine zwei Nussknacker aufzustellen. Dann starte die erste Welle!'
    : 'Füttere alle Eichhörnchen, bis sie satt sind.')

  return (
    <div className="nutcracker" data-stage={stage}>
      <div
        className="nutcracker__view"
        role="application"
        aria-label={`Nussknacker-Wache: Tippe neben den Weg, um einen Nussknacker aufzustellen. Er wirft Haselnüsse bis ${CRACKER.range.toFixed(1).replace('.', ',')} Schritte weit.`}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerUp={onPointerUp}
      >
        <canvas ref={canvas} className="nutcracker__canvas" />
        <div className="nutcracker__hud">
          <span className="nutcracker__chip" aria-label={`${wood} Holz`}>
            <span aria-hidden="true">🪵</span>
            <span key={wood} className="nutcracker__count">{wood}</span>
          </span>
          <span className="nutcracker__chip nutcracker__chip--wave" data-mega={nextIsMega || undefined}>{waveLabel(world.current)}</span>
        </div>
        {intro && (
          <div className="nutcracker__intro" onPointerUp={(event) => event.stopPropagation()} onPointerMove={(event) => event.stopPropagation()}>
            <div className="nutcracker__intro-card" role="dialog" aria-labelledby="nutcracker-intro-title">
              <strong id="nutcracker-intro-title">Die Eichhörnchen haben Hunger! 🐿️</strong>
              <p>Die ganze Schlange vor dem Tor will hinein – aber erst, wenn alle satt sind. Stell Nussknacker neben den Weg: Sie werfen Haselnüsse, bis jedes Eichhörnchen satt ist.</p>
              <ul>
                <li><b>Flitzer</b> – eine Nuss reicht.</li>
                <li><b>Holzhörnchen</b> (grüne Mütze) – 5 Nüsse, dafür gibt’s Holz für einen neuen Nussknacker.</li>
                <li><b>Mega-Hörnchen</b> – 50 Nüsse … und es hütet den Schlüssel zum Tor.</li>
              </ul>
              <button type="button" className="button" onClick={() => setIntro(false)}>Los geht’s!</button>
            </div>
          </div>
        )}
        {done && keyShown && (
          <div className="nutcracker__key" onPointerUp={(event) => event.stopPropagation()}>
            <KeyViewer label="Der legendäre goldene Zuckerstangen-Schlüssel – zum Drehen ziehen" />
          </div>
        )}
      </div>

      {stage === 'build' && !intro && (
        <button type="button" className="button nutcracker__go" onClick={onStartWave}>
          {nextIsMega ? 'Mega-Welle starten!' : wave === 0 ? 'Erste Welle starten' : 'Nächste Welle'}
        </button>
      )}

      <p className="nutcracker__hint" role="status" data-done={done}>
        {done ? 'Der legendäre Zuckerstangen-Schlüssel! Dreh ihn mit dem Finger – zurück auf der Straße passt er ins Tor. 🗝️🎄' : hint}
      </p>

      {done && (
        <button type="button" className="button" onClick={onComplete}>
          {completedBefore ? 'Überraschung noch einmal ansehen' : 'Überraschung öffnen'}
        </button>
      )}
    </div>
  )
}
