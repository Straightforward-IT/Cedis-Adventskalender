import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { createRandom } from '../../../lib/rng.ts'
import { listenShake, motionAvailable, motionNeedsPermission, requestMotion } from '../../../lib/shake.ts'
import type { ShakeSample } from '../../../lib/shake.ts'
import type { MinigameProps } from '../../types.ts'
import { allFlying, createGlobe, FLOOR, FLOOR_HALF, progress, restHeight, restoreState, stepGlobe } from './model.ts'
import type { Globe, SnowglobeState } from './model.ts'
import './snowglobe.css'

/** Wie weit sich die Kugel mit dem Finger verschieben lässt (Anteil des Radius). */
const MAX_OFFSET = 0.32
/** Bildschirm-Beschleunigung der Kugel (Radien/s²) → Schüttelstärke wie beim Handy. */
const DRAG_SCALE = 0.2
const MAX_PUSH = 40

interface Sim {
  globe: Globe
  rnd: () => number
  /** Verschiebung der Kugel auf dem Bildschirm (in Radien) und ihre Geschwindigkeit. */
  offset: { x: number; y: number }
  velocity: { x: number; y: number }
  drag: { id: number; startX: number; startY: number; x: number; y: number } | null
  /** Schütteln vom Handy (klingt schnell ab). */
  motion: [number, number]
  /** Zuletzt kräftig geschüttelt (Sekunden seit Spielbeginn). */
  lastShake: number
}

function createSim(): Sim {
  const random = createRandom(Math.floor(Math.random() * 2 ** 31))
  const rnd = () => random.next()
  return {
    globe: createGlobe(rnd),
    rnd,
    offset: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    drag: null,
    motion: [0, 0],
    lastShake: -10,
  }
}

/** Ein Bild der Schneekugel; Breite und Höhe in CSS-Pixeln. */
function draw(ctx: CanvasRenderingContext2D, sim: Sim, width: number, height: number, font: string): void {
  const R = width * 0.36
  const tilt = sim.offset.x * 0.22
  const cx = width / 2 + sim.offset.x * R
  const cy = height * 0.41 + sim.offset.y * R
  ctx.clearRect(0, 0, width, height)

  // Schatten auf dem Tisch
  ctx.fillStyle = 'rgb(60 40 30 / 0.16)'
  ctx.beginPath()
  ctx.ellipse(width / 2 + sim.offset.x * R * 0.5, height * 0.41 + R * 1.36, R * 0.95, R * 0.12, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(tilt)

  // Sockel aus dunklem Holz mit Goldband
  const top = R * 0.78
  const bottom = R * 1.32
  const wood = ctx.createLinearGradient(-R, 0, R, 0)
  wood.addColorStop(0, '#4a2f22')
  wood.addColorStop(0.45, '#7a4e34')
  wood.addColorStop(1, '#3d271c')
  ctx.fillStyle = wood
  ctx.beginPath()
  ctx.moveTo(-R * 0.66, top)
  ctx.lineTo(R * 0.66, top)
  ctx.quadraticCurveTo(R * 0.86, (top + bottom) / 2, R * 0.82, bottom)
  ctx.lineTo(-R * 0.82, bottom)
  ctx.quadraticCurveTo(-R * 0.86, (top + bottom) / 2, -R * 0.66, top)
  ctx.fill()
  ctx.fillStyle = '#e2b24f'
  ctx.fillRect(-R * 0.74, top + R * 0.12, R * 1.48, R * 0.07)
  ctx.fillStyle = '#f2d27e'
  ctx.beginPath()
  ctx.roundRect(-R * 0.2, top + R * 0.27, R * 0.4, R * 0.16, R * 0.04)
  ctx.fill()
  ctx.fillStyle = '#6a4430'
  ctx.font = `600 ${Math.round(R * 0.12)}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('22', 0, top + R * 0.355)

  // Inneres der Kugel
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, R * 0.985, 0, Math.PI * 2)
  ctx.clip()
  const water = ctx.createLinearGradient(0, -R, 0, R)
  water.addColorStop(0, '#26306a')
  water.addColorStop(1, '#5d74b8')
  ctx.fillStyle = water
  ctx.fillRect(-R, -R, R * 2, R * 2)

  // Schneeboden: je mehr Flocken fliegen, desto dünner liegt der Schnee
  const flakes = sim.globe.flakes
  const resting = flakes.length ? flakes.filter((f) => f.resting).length / flakes.length : 0
  ctx.beginPath()
  ctx.moveTo(-R, R)
  for (let i = 0; i <= 24; i++) {
    const x = -FLOOR_HALF + (2 * FLOOR_HALF * i) / 24
    const y = FLOOR + 0.04 - (FLOOR + 0.04 - restHeight(x, 0) + 0.04) * resting
    ctx.lineTo(x * R, y * R)
  }
  ctx.lineTo(R, R)
  ctx.closePath()
  const ground = ctx.createLinearGradient(0, FLOOR * R - R * 0.15, 0, R)
  ground.addColorStop(0, '#f6f9ff')
  ground.addColorStop(1, '#c9d5f0')
  ctx.fillStyle = ground
  ctx.fill()

  // Kleines Haus und Tanne
  const base = (FLOOR + 0.02) * R
  ctx.fillStyle = '#c4463c'
  ctx.fillRect(-R * 0.42, base - R * 0.26, R * 0.34, R * 0.26)
  ctx.fillStyle = '#5b4b58'
  ctx.beginPath()
  ctx.moveTo(-R * 0.47, base - R * 0.25)
  ctx.lineTo(-R * 0.25, base - R * 0.43)
  ctx.lineTo(-R * 0.03, base - R * 0.25)
  ctx.fill()
  ctx.strokeStyle = '#f6f9ff'
  ctx.lineWidth = R * 0.035
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-R * 0.45, base - R * 0.27)
  ctx.lineTo(-R * 0.25, base - R * 0.43)
  ctx.lineTo(-R * 0.05, base - R * 0.27)
  ctx.stroke()
  ctx.fillStyle = '#ffd27a'
  ctx.fillRect(-R * 0.37, base - R * 0.19, R * 0.08, R * 0.08)
  ctx.fillStyle = '#5d4033'
  ctx.fillRect(-R * 0.2, base - R * 0.15, R * 0.07, R * 0.15)
  for (const [w, y] of [[0.17, 0], [0.13, 0.11], [0.09, 0.21]] as const) {
    ctx.fillStyle = '#2f6650'
    ctx.beginPath()
    ctx.moveTo(R * (0.3 - w), base - R * y)
    ctx.lineTo(R * 0.3, base - R * (y + 0.2))
    ctx.lineTo(R * (0.3 + w), base - R * y)
    ctx.fill()
  }
  ctx.fillStyle = '#f2c14e'
  ctx.beginPath()
  ctx.arc(R * 0.3, base - R * 0.42, R * 0.025, 0, Math.PI * 2)
  ctx.fill()

  // Flocken: liegende etwas blasser, fliegende hell
  const scale = R / 150
  for (const flake of flakes) {
    ctx.fillStyle = flake.resting ? 'rgb(255 255 255 / 0.55)' : 'rgb(255 255 255 / 0.95)'
    ctx.beginPath()
    ctx.arc(flake.x * R, flake.y * R, (1.1 + flake.size * 1.3) * scale, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Glas: heller Rand und Lichtreflexe
  const glass = ctx.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.3, 0, 0, R)
  glass.addColorStop(0, 'rgb(255 255 255 / 0)')
  glass.addColorStop(0.85, 'rgb(255 255 255 / 0.06)')
  glass.addColorStop(1, 'rgb(255 255 255 / 0.28)')
  ctx.fillStyle = glass
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgb(255 255 255 / 0.55)'
  ctx.lineWidth = Math.max(1.5, R * 0.012)
  ctx.stroke()
  ctx.strokeStyle = 'rgb(255 255 255 / 0.6)'
  ctx.lineWidth = R * 0.05
  ctx.beginPath()
  ctx.arc(0, 0, R * 0.82, Math.PI * 1.12, Math.PI * 1.42)
  ctx.stroke()
  ctx.fillStyle = 'rgb(255 255 255 / 0.55)'
  ctx.beginPath()
  ctx.ellipse(R * 0.42, -R * 0.5, R * 0.07, R * 0.035, -0.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

const coarsePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

export default function SnowglobeGame({ savedState: stored, saveState, completedBefore, onComplete }: MinigameProps) {
  // Ein schon gelöstes Haus wird wiederholt: Ein fertiger Spielstand beginnt von vorn, ein
  // halb gespielter Wiederholungsversuch geht weiter.
  const [savedState] = useState(() => (completedBefore && restoreState(stored).solved ? undefined : stored))
  const [state, setState] = useState<SnowglobeState>(() => restoreState(savedState))
  /** Anzeige: Prozent der Flocken in der Luft. */
  const [percent, setPercent] = useState(0)
  /** Schnee sinkt gerade – man hat aufgehört zu schütteln. */
  const [sinking, setSinking] = useState(false)
  const [motion, setMotion] = useState<'off' | 'on' | 'denied'>('off')
  const canvas = useRef<HTMLCanvasElement>(null)
  const sim = useRef<Sim | null>(null)
  /** Richtung des nächsten Rucks beim Schüttel-Knopf. */
  const flip = useRef(1)
  const touch = coarsePointer()
  const askForMotion = touch && motionNeedsPermission()

  const save = useEffectEvent(saveState)
  useEffect(() => { save(state) }, [state])

  const onSolved = useEffectEvent(() => {
    setState((s) => (s.solved ? s : { solved: true, best: 1 }))
  })
  const onProgress = useEffectEvent((value: number, isSinking: boolean) => {
    const next = Math.round(value * 100)
    setPercent((p) => (p === next ? p : next))
    setSinking((s) => (s === isSinking ? s : isSinking))
    // Bestwert nur in Zehnerschritten merken – sonst würde jedes Bild gespeichert.
    const bucket = Math.floor(value * 10) / 10
    setState((s) => (bucket > s.best ? { ...s, best: bucket } : s))
  })

  // Physik und Zeichnen in einer Schleife
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const ctx = element.getContext('2d')
    if (!ctx) return
    const current = (sim.current ??= createSim())
    let frame = 0
    let last = 0
    let size = { width: 0, height: 0 }
    const font = getComputedStyle(element).getPropertyValue('--font-display').trim() || 'sans-serif'

    const resize = () => {
      const width = element.clientWidth
      const height = element.clientHeight
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      element.width = Math.round(width * ratio)
      element.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      size = { width, height }
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)

    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
      last = now
      const { offset, velocity, drag } = current
      // Feder: Mit dem Finger folgt die Kugel straff, losgelassen schwingt sie zurück.
      const target = drag ? { x: drag.x, y: drag.y } : { x: 0, y: 0 }
      const stiffness = drag ? 420 : 160
      const damping = drag ? 30 : 7
      const ax = stiffness * (target.x - offset.x) - damping * velocity.x
      const ay = stiffness * (target.y - offset.y) - damping * velocity.y
      velocity.x += ax * dt
      velocity.y += ay * dt
      offset.x += velocity.x * dt
      offset.y += velocity.y * dt

      const decay = Math.exp(-10 * dt)
      current.motion = [current.motion[0] * decay, current.motion[1] * decay]
      let px = ax * DRAG_SCALE + current.motion[0]
      let py = ay * DRAG_SCALE + current.motion[1]
      const strength = Math.hypot(px, py)
      if (strength > MAX_PUSH) {
        px *= MAX_PUSH / strength
        py *= MAX_PUSH / strength
      }
      stepGlobe(current.globe, dt, [px, py], current.rnd)
      if (Math.hypot(px, py) > 6) current.lastShake = current.globe.time

      if (size.width > 0) draw(ctx, current, size.width, size.height, font)
      const share = progress(current.globe)
      onProgress(share, share > 0 && current.globe.time - current.lastShake > 0.7)
      if (allFlying(current.globe)) onSolved()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  // Handy schütteln: Auf Android geht es sofort los, iOS fragt erst (siehe Knopf).
  const onShake = useEffectEvent((sample: ShakeSample) => {
    const current = sim.current
    if (!current || sample.strength <= 0) return
    const push: [number, number] = [sample.x * sample.strength, sample.y * sample.strength]
    if (Math.hypot(...push) > Math.hypot(...current.motion) * 0.8) current.motion = push
    // Die Kugel ruckelt auf dem Bildschirm mit.
    current.velocity.x += sample.x * Math.min(sample.strength, 25) * 0.05
    current.velocity.y += sample.y * Math.min(sample.strength, 25) * 0.05
  })
  useEffect(() => {
    if (motion !== 'on' && (askForMotion || !motionAvailable())) return
    return listenShake(onShake)
  }, [motion, askForMotion])

  const enableMotion = async () => {
    setMotion((await requestMotion()) ? 'on' : 'denied')
  }

  /* ------------------------------------------------------------ Zeiger & Tasten */

  const radiusPx = () => (canvas.current?.clientWidth ?? 300) * 0.36

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = sim.current
    if (!current) return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Ohne Capture geht es auch.
    }
    current.drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: current.offset.x, y: current.offset.y }
    current.drag.startX -= current.offset.x * radiusPx()
    current.drag.startY -= current.offset.y * radiusPx()
  }

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = sim.current
    const drag = current?.drag
    if (!current || !drag || drag.id !== event.pointerId) return
    const r = radiusPx()
    let x = (event.clientX - drag.startX) / r
    let y = (event.clientY - drag.startY) / r
    const length = Math.hypot(x, y)
    if (length > MAX_OFFSET) {
      x *= MAX_OFFSET / length
      y *= MAX_OFFSET / length
    }
    current.drag = { ...drag, x, y }
  }

  const onPointerUp = () => {
    if (sim.current) sim.current.drag = null
  }

  /** Ein Ruck – für Tastatur und den Schüttel-Knopf. Abwechselnd hin und her. */
  const jolt = (dx: number, dy: number) => {
    const current = sim.current
    if (!current) return
    current.velocity.x += dx * 5
    current.velocity.y += dy * 5
  }
  const joltButton = () => {
    flip.current = -flip.current
    jolt(flip.current, (Math.random() - 0.5) * 0.6)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const direction: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    }
    const step = direction[event.key]
    if (step) {
      event.preventDefault()
      jolt(...step)
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      joltButton()
    }
  }

  /* ------------------------------------------------------------ Texte */

  const solved = state.solved
  let status: string
  let tone: 'hint' | 'done' | undefined
  if (percent === 100) {
    status = 'Alle Flocken tanzen! ❄️'
    tone = 'done'
  } else if (solved) {
    status = 'Geschafft! Schüttel ruhig weiter – oder öffne deine Überraschung.'
    tone = 'done'
  } else if (sinking && percent > 15) {
    status = 'Nicht aufhören – sonst sinkt der Schnee wieder!'
    tone = 'hint'
  } else if (percent > 0) {
    status = 'Weiter so! Alle Flocken müssen gleichzeitig fliegen.'
  } else {
    status = touch
      ? 'Schüttel dein Handy – oder zieh die Kugel kräftig hin und her.'
      : 'Zieh die Kugel mit der Maus kräftig hin und her – oder nimm die Pfeiltasten.'
  }

  return (
    <div className="globe">
      <div
        className="globe__stage"
        tabIndex={0}
        role="group"
        aria-label={`Schneekugel, ${percent} Prozent der Flocken in der Luft. Mit den Pfeiltasten schütteln.`}
        onKeyDown={onKeyDown}
      >
        <canvas
          ref={canvas}
          className="globe__canvas"
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>

      <div className="globe__meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Flocken in der Luft">
        <div className="globe__fill" style={{ width: `${percent}%` }} data-full={percent === 100} />
        <span className="globe__value">{percent} % in der Luft</span>
      </div>

      <p className="globe__status" role="status" data-tone={tone}>{status}</p>

      <div className="globe__actions">
        {askForMotion && motion === 'off' && (
          <button type="button" className="button" onClick={() => void enableMotion()}>
            <span aria-hidden="true">📱</span> Handy-Schütteln einschalten
          </button>
        )}
        {motion === 'denied' && <p className="globe__note">Ohne Bewegungssensor geht es mit dem Finger: Kugel hin und her ziehen.</p>}
        {(solved || completedBefore) && (
          <button type="button" className="button" onClick={onComplete}>
            {completedBefore ? 'Überraschung noch einmal ansehen' : 'Fertig – Überraschung öffnen'}
          </button>
        )}
        {!touch && (
          <button type="button" className="button button--quiet" onClick={joltButton}>
            Schütteln
          </button>
        )}
      </div>
    </div>
  )
}
