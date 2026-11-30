import { CRACKER, distanceToPath, FULL_LINGER, HEIGHT, PATH, SQUIRREL, squirrelPosition, WIDTH } from './model.ts'
import type { Cracker, Nut, Squirrel, World } from './model.ts'

/** `scale` Pixel pro Spieleinheit. */
export interface View {
  width: number
  height: number
  scale: number
}

export interface Ghost {
  x: number
  y: number
  ok: boolean
}

/** Kleine Effekte: Herzchen, Krümel, Holzscheit, Schlüssel-Funkeln. */
export interface Effect {
  kind: 'heart' | 'crumb' | 'log' | 'sparkle'
  x: number
  y: number
  vx: number
  vy: number
  t: number
  life: number
  color?: string
}

export interface Scene {
  ghost: Ghost | null
  selected: number | null
  effects: Effect[]
}

// ---------- feste Deko ----------

function hash(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** Tannen auf freiem Schnee – weg vom Weg, außerhalb der Ecke für Holz & Welle. */
const TREES = (() => {
  const trees: { x: number; y: number; size: number }[] = []
  for (let i = 0; trees.length < 16 && i < 400; i++) {
    const x = 0.4 + hash(i) * (WIDTH - 0.8)
    const y = 0.6 + hash(i + 99) * (HEIGHT - 0.8)
    if (distanceToPath(x, y) < 2.6) continue
    if (x < 3.6 && y < 1.4) continue
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < 1.3)) continue
    trees.push({ x, y, size: 0.8 + hash(i + 7) * 0.5 })
  }
  return trees.sort((a, b) => a.y - b.y)
})()

const SNOW_DOTS = Array.from({ length: 90 }, (_, i) => ({ x: hash(i + 500) * WIDTH, y: hash(i + 900) * HEIGHT, r: 0.02 + hash(i + 40) * 0.04 }))

// ---------- Zeichnen ----------

export function drawWorld(ctx: CanvasRenderingContext2D, view: View, world: World, scene: Scene): void {
  const u = view.scale
  ctx.save()
  ctx.clearRect(0, 0, view.width, view.height)
  ctx.scale(u, u)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  drawGround(ctx)
  drawPath(ctx)

  // Reichweiten
  const selected = world.crackers.find((c) => c.id === scene.selected)
  if (selected) drawRange(ctx, selected.x, selected.y, 'rgb(255 255 255 / 0.22)', 'rgb(255 255 255 / 0.7)')
  if (scene.ghost) {
    const g = scene.ghost
    drawRange(ctx, g.x, g.y, g.ok ? 'rgb(255 255 255 / 0.22)' : 'rgb(210 58 58 / 0.18)', g.ok ? 'rgb(255 255 255 / 0.75)' : 'rgb(210 58 58 / 0.75)')
  }

  // Alles mit Füßen auf dem Boden – von hinten (oben) nach vorne (unten) zeichnen.
  type Thing = { y: number; draw: () => void }
  const things: Thing[] = []
  for (const tree of TREES) things.push({ y: tree.y, draw: () => drawTree(ctx, tree.x, tree.y, tree.size) })
  for (const c of world.crackers) things.push({ y: c.y, draw: () => drawCracker(ctx, c, 1) })
  for (const sq of world.squirrels) {
    if (sq.s <= 0.01 && sq.fullFor === null) continue
    const p = squirrelPosition(sq)
    things.push({ y: p.y, draw: () => drawSquirrel(ctx, sq, world.time) })
  }
  if (scene.ghost) {
    const g = scene.ghost
    things.push({ y: g.y, draw: () => drawCracker(ctx, { x: g.x, y: g.y, aim: Math.PI / 2, sinceShot: 9 }, g.ok ? 0.65 : 0.35) })
  }
  things.sort((a, b) => a.y - b.y)
  for (const thing of things) thing.draw()

  for (const nut of world.nuts) drawNut(ctx, nut, world.time)
  drawEffects(ctx, scene.effects)

  ctx.restore()
}

function drawGround(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  g.addColorStop(0, '#eef4fb')
  g.addColorStop(1, '#d7e4f2')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.fillStyle = 'rgb(160 185 215 / 0.35)'
  for (const d of SNOW_DOTS) {
    ctx.beginPath()
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function tracePath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  PATH.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
}

function drawPath(ctx: CanvasRenderingContext2D): void {
  tracePath(ctx)
  ctx.strokeStyle = '#b9a07c'
  ctx.lineWidth = 1.45
  ctx.stroke()
  tracePath(ctx)
  ctx.strokeStyle = '#dccaa8'
  ctx.lineWidth = 1.2
  ctx.stroke()
  // Pfotenspuren in der Mitte
  tracePath(ctx)
  ctx.setLineDash([0.08, 0.42])
  ctx.strokeStyle = 'rgb(140 110 75 / 0.45)'
  ctx.lineWidth = 0.13
  ctx.stroke()
  ctx.setLineDash([])
}

function drawRange(ctx: CanvasRenderingContext2D, x: number, y: number, fill: string, stroke: string): void {
  ctx.beginPath()
  ctx.arc(x, y, CRACKER.range, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.setLineDash([0.18, 0.14])
  ctx.strokeStyle = stroke
  ctx.lineWidth = 0.05
  ctx.stroke()
  ctx.setLineDash([])
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.beginPath()
  ctx.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgb(70 90 130 / 0.22)'
  ctx.fill()
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  shadow(ctx, x, y, 0.45 * size)
  ctx.fillStyle = '#6b4a2e'
  ctx.fillRect(x - 0.08 * size, y - 0.25 * size, 0.16 * size, 0.25 * size)
  for (let i = 0; i < 3; i++) {
    const top = y - (0.55 + i * 0.4) * size - 0.25 * size
    const half = (0.55 - i * 0.13) * size
    ctx.beginPath()
    ctx.moveTo(x, top - 0.35 * size)
    ctx.lineTo(x + half, top + 0.45 * size)
    ctx.lineTo(x - half, top + 0.45 * size)
    ctx.closePath()
    ctx.fillStyle = i % 2 ? '#2f7a4c' : '#296b43'
    ctx.fill()
    // Schnee auf den Zweigen
    ctx.beginPath()
    ctx.moveTo(x - half * 0.85, top + 0.4 * size)
    ctx.quadraticCurveTo(x, top + 0.25 * size, x + half * 0.85, top + 0.4 * size)
    ctx.strokeStyle = '#f7fbff'
    ctx.lineWidth = 0.07 * size
    ctx.stroke()
  }
}

/** Ein Nussknacker: rote Uniform, hoher Hut, weißer Bart und ein Kiefer, der beim Werfen klappert. */
export function drawCracker(ctx: CanvasRenderingContext2D, c: Pick<Cracker, 'x' | 'y' | 'aim' | 'sinceShot'>, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(c.x, c.y)
  shadow(ctx, 0, 0.02, 0.38)
  const facing = Math.cos(c.aim) < 0 ? -1 : 1
  ctx.scale(facing, 1)
  const recoil = c.sinceShot < 0.12 ? 0.05 : 0

  // Stiefel & Beine
  ctx.fillStyle = '#1d1d2b'
  ctx.fillRect(-0.17, -0.12, 0.13, 0.12)
  ctx.fillRect(0.04, -0.12, 0.13, 0.12)
  ctx.fillStyle = '#f1ecdf'
  ctx.fillRect(-0.15, -0.34, 0.11, 0.24)
  ctx.fillRect(0.04, -0.34, 0.11, 0.24)
  // Uniform
  ctx.fillStyle = '#c8333a'
  ctx.beginPath()
  ctx.roundRect(-0.22, -0.78, 0.44, 0.48, 0.08)
  ctx.fill()
  ctx.fillStyle = '#1d1d2b'
  ctx.fillRect(-0.22, -0.4, 0.44, 0.07)
  ctx.fillStyle = '#f2c14e'
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.arc(0, -0.7 + i * 0.1, 0.025, 0, Math.PI * 2)
    ctx.fill()
  }
  // Wurfarm
  ctx.save()
  ctx.translate(0.2, -0.68)
  ctx.rotate(c.sinceShot < 0.18 ? -1.2 : 0.25)
  ctx.fillStyle = '#c8333a'
  ctx.fillRect(-0.05, 0, 0.1, 0.28)
  ctx.fillStyle = '#f1d3b5'
  ctx.beginPath()
  ctx.arc(0, 0.3, 0.05, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Kopf
  ctx.fillStyle = '#f1d3b5'
  ctx.beginPath()
  ctx.roundRect(-0.17, -1.08, 0.34, 0.32, 0.06)
  ctx.fill()
  ctx.fillStyle = '#1d1d2b'
  ctx.beginPath()
  ctx.arc(0.06, -0.98, 0.025, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e88d8d'
  ctx.beginPath()
  ctx.arc(0.12, -0.92, 0.03, 0, Math.PI * 2)
  ctx.fill()
  // Bart & Kiefer (klappt beim Werfen auf)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(-0.19, -0.88 + recoil, 0.38, 0.16, 0.06)
  ctx.fill()
  ctx.fillStyle = '#1d1d2b'
  ctx.fillRect(-0.02, -0.89, 0.16, 0.025 + recoil)
  // Hut
  ctx.fillStyle = '#1d1d2b'
  ctx.beginPath()
  ctx.roundRect(-0.17, -1.42, 0.34, 0.36, 0.04)
  ctx.fill()
  ctx.fillStyle = '#f2c14e'
  ctx.fillRect(-0.17, -1.14, 0.34, 0.05)
  ctx.fillStyle = '#c8333a'
  ctx.beginPath()
  ctx.arc(0, -1.42, 0.06, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

const FUR: Record<Squirrel['kind'], { fur: string; belly: string; tail: string }> = {
  small: { fur: '#c86a2c', belly: '#f3d2a6', tail: '#d9783a' },
  wood: { fur: '#8a5230', belly: '#e9c79b', tail: '#9c5e36' },
  mega: { fur: '#b1452a', belly: '#f6d9a8', tail: '#c9553a' },
}

function drawSquirrel(ctx: CanvasRenderingContext2D, sq: Squirrel, time: number): void {
  const { radius, need } = SQUIRREL[sq.kind]
  const p = squirrelPosition(sq)
  const full = sq.fullFor !== null
  const look = FUR[sq.kind]
  const scale = radius / 0.34
  // Hoppeln beim Laufen, ein zufriedener Luftsprung wenn satt.
  const hop = full ? Math.abs(Math.sin((sq.fullFor ?? 0) * 7)) * 0.35 : Math.abs(Math.sin(time * (sq.kind === 'mega' ? 6 : 11) + sq.id)) * 0.12 * scale
  const facing = Math.cos(p.dir) < -0.1 ? -1 : 1

  ctx.save()
  ctx.globalAlpha = full ? Math.max(0, 1 - (sq.fullFor ?? 0) / FULL_LINGER) : 1
  ctx.translate(p.x, p.y + 0.18 * scale)
  shadow(ctx, 0, 0, 0.32 * scale)
  ctx.translate(0, -hop)
  ctx.scale(facing * scale, scale)

  // Schwanz
  ctx.beginPath()
  ctx.moveTo(-0.18, -0.12)
  ctx.bezierCurveTo(-0.62, -0.1, -0.62, -0.72, -0.3, -0.78)
  ctx.bezierCurveTo(-0.08, -0.82, -0.12, -0.56, -0.28, -0.56)
  ctx.bezierCurveTo(-0.4, -0.5, -0.3, -0.24, -0.08, -0.22)
  ctx.closePath()
  ctx.fillStyle = look.tail
  ctx.fill()
  // Körper (satt = runder Bauch)
  const belly = full ? 1.18 : 1 + (sq.eaten / need) * 0.15
  ctx.beginPath()
  ctx.ellipse(0, -0.22, 0.22 * belly, 0.2, 0, 0, Math.PI * 2)
  ctx.fillStyle = look.fur
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(0.06, -0.18, 0.12 * belly, 0.12, 0, 0, Math.PI * 2)
  ctx.fillStyle = look.belly
  ctx.fill()
  // Kopf
  ctx.beginPath()
  ctx.arc(0.2, -0.44, 0.14, 0, Math.PI * 2)
  ctx.fillStyle = look.fur
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0.12, -0.54)
  ctx.lineTo(0.15, -0.68)
  ctx.lineTo(0.22, -0.56)
  ctx.fill()
  // Auge – satt: zufrieden geschlossen
  ctx.strokeStyle = '#1d1d2b'
  ctx.fillStyle = '#1d1d2b'
  ctx.lineWidth = 0.025
  if (full) {
    ctx.beginPath()
    ctx.arc(0.25, -0.46, 0.035, Math.PI * 1.1, Math.PI * 1.9)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.arc(0.25, -0.47, 0.03, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(0.34, -0.42, 0.025, 0, Math.PI * 2)
  ctx.fill()

  if (sq.kind === 'wood') {
    // Holzfäller-Mütze und ein Scheit auf dem Rücken
    ctx.fillStyle = '#2f7a4c'
    ctx.beginPath()
    ctx.arc(0.2, -0.53, 0.11, Math.PI, 0)
    ctx.fill()
    ctx.fillStyle = '#c8333a'
    ctx.fillRect(0.09, -0.54, 0.22, 0.04)
    ctx.fillStyle = '#7a4a26'
    ctx.beginPath()
    ctx.roundRect(-0.24, -0.42, 0.28, 0.1, 0.04)
    ctx.fill()
    ctx.fillStyle = '#d6aa72'
    ctx.beginPath()
    ctx.ellipse(-0.24, -0.37, 0.025, 0.05, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  if (sq.kind === 'mega') {
    // Krone
    ctx.fillStyle = '#f2c14e'
    ctx.beginPath()
    ctx.moveTo(0.09, -0.55)
    ctx.lineTo(0.09, -0.7)
    ctx.lineTo(0.15, -0.62)
    ctx.lineTo(0.2, -0.74)
    ctx.lineTo(0.25, -0.62)
    ctx.lineTo(0.31, -0.7)
    ctx.lineTo(0.31, -0.55)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // Sättigungs-Balken für die Großen
  if (!full && need > 1) {
    const w = 0.7 * scale * (sq.kind === 'mega' ? 1.4 : 1)
    const x = p.x - w / 2
    const y = p.y - 0.95 * scale
    ctx.fillStyle = 'rgb(29 29 43 / 0.55)'
    ctx.beginPath()
    ctx.roundRect(x, y, w, 0.13, 0.06)
    ctx.fill()
    ctx.fillStyle = sq.kind === 'mega' ? '#f2c14e' : '#7fc97f'
    ctx.beginPath()
    ctx.roundRect(x + 0.02, y + 0.02, (w - 0.04) * (sq.eaten / need), 0.09, 0.045)
    ctx.fill()
  }
}

function drawNut(ctx: CanvasRenderingContext2D, nut: Nut, time: number): void {
  ctx.save()
  ctx.translate(nut.x, nut.y)
  ctx.rotate(time * 14 + nut.id)
  ctx.globalAlpha = 1 - nut.lost / 0.4
  ctx.fillStyle = '#8b5a2b'
  ctx.beginPath()
  ctx.ellipse(0, 0.02, 0.09, 0.1, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#c99a5b'
  ctx.beginPath()
  ctx.ellipse(0, -0.06, 0.08, 0.04, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawEffects(ctx: CanvasRenderingContext2D, effects: Effect[]): void {
  for (const e of effects) {
    const k = e.t / e.life
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - k)
    ctx.translate(e.x, e.y)
    if (e.kind === 'heart') {
      const s = 0.12 + k * 0.05
      ctx.fillStyle = '#e0475a'
      ctx.beginPath()
      ctx.moveTo(0, s * 0.9)
      ctx.bezierCurveTo(-s * 1.6, -s * 0.2, -s * 0.6, -s * 1.3, 0, -s * 0.4)
      ctx.bezierCurveTo(s * 0.6, -s * 1.3, s * 1.6, -s * 0.2, 0, s * 0.9)
      ctx.fill()
    } else if (e.kind === 'crumb') {
      ctx.fillStyle = e.color ?? '#c99a5b'
      ctx.beginPath()
      ctx.arc(0, 0, 0.04, 0, Math.PI * 2)
      ctx.fill()
    } else if (e.kind === 'log') {
      ctx.globalAlpha = 1
      ctx.rotate(e.t * 6)
      ctx.fillStyle = '#7a4a26'
      ctx.beginPath()
      ctx.roundRect(-0.22, -0.08, 0.44, 0.16, 0.07)
      ctx.fill()
      ctx.fillStyle = '#d6aa72'
      ctx.beginPath()
      ctx.ellipse(0.22, 0, 0.04, 0.08, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillStyle = e.color ?? '#fff6c8'
      ctx.rotate(e.t * 4)
      ctx.beginPath()
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2)
        ctx.moveTo(0, 0)
        ctx.lineTo(0.03, 0.03)
        ctx.lineTo(0, 0.14)
        ctx.lineTo(-0.03, 0.03)
      }
      ctx.fill()
    }
    ctx.restore()
  }
}

/** Neue Effekte, wenn ein Eichhörnchen satt wird. */
export function fedEffects(x: number, y: number, kind: Squirrel['kind']): Effect[] {
  const count = kind === 'mega' ? 18 : kind === 'wood' ? 6 : 3
  const out: Effect[] = []
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6
    const v = 1 + Math.random() * 1.5
    out.push({ kind: i % 3 ? 'crumb' : 'heart', x, y: y - 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.9 + Math.random() * 0.4 })
  }
  return out
}

/** Das Holzscheit fliegt zur Holzanzeige oben links. */
export function logEffect(x: number, y: number): Effect {
  const life = 0.9
  return { kind: 'log', x, y: y - 0.3, vx: (1.4 - x) / life, vy: (0.55 - y) / life - 2.5, t: 0, life }
}

export function sparkleBurst(x: number, y: number): Effect[] {
  return Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2
    const v = 1.5 + Math.random() * 2
    return { kind: 'sparkle' as const, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 1.2 + Math.random() * 0.6, color: i % 2 ? '#fff6c8' : '#ff9aa8' }
  })
}

export function stepEffects(effects: Effect[], dt: number): Effect[] {
  for (const e of effects) {
    e.t += dt
    e.x += e.vx * dt
    e.y += e.vy * dt
    if (e.kind === 'log') e.vy += 5 * dt
    else if (e.kind === 'crumb') e.vy += 6 * dt
    else e.vy *= 0.96
  }
  return effects.filter((e) => e.t < e.life)
}
