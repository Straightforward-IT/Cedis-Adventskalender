/**
 * Geräusche des Frostflippers, komplett im Browser erzeugt (Web Audio) – es wird nichts geladen.
 * Der Ton darf erst nach der ersten Berührung starten; vorher und ohne Web Audio bleibt es still.
 */
export class PinballSound {
  enabled: boolean
  private context: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly last = new Map<string, number>()

  constructor(enabled: boolean) {
    this.enabled = enabled
  }

  /** Bei einer Berührung oder einem Tastendruck aufrufen. */
  wake(): void {
    if (!this.enabled) return
    if (!this.context) {
      try {
        this.context = new AudioContext()
      } catch {
        this.enabled = false
        return
      }
      const limiter = this.context.createDynamicsCompressor()
      this.out = this.context.createGain()
      this.out.gain.value = 0.34
      this.out.connect(limiter).connect(this.context.destination)
      const length = Math.floor(this.context.sampleRate * 0.5)
      this.noise = this.context.createBuffer(1, length, this.context.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    if (on) this.wake()
    else void this.context?.suspend().catch(() => {})
  }

  dispose(): void {
    void this.context?.close().catch(() => {})
    this.context = null
  }

  flipper(): void {
    this.thump(190, 70, 0.05, 0.5)
    this.hiss(1800, 0.025, 0.25)
  }

  hit(force: number): void {
    if (!this.pause('hit', 0.03)) return
    const v = Math.min(1, force / 260)
    this.tone(1150 + Math.random() * 250, 0.03 + v * 0.04, 0.05 + v * 0.16, 'triangle')
    this.hiss(3200, 0.02, v * 0.18)
  }

  bumper(index: number): void {
    this.thump(150, 60, 0.09, 0.6)
    this.bell([784, 988, 1175][index % 3], 0.35, 0.3)
  }

  sling(): void {
    this.thump(240, 110, 0.06, 0.45)
    this.hiss(1200, 0.03, 0.3)
  }

  target(): void {
    this.hiss(900, 0.06, 0.4)
    this.bell(1319, 0.3, 0.22)
  }

  lane(): void {
    this.bell(1047, 0.4, 0.25)
    this.bell(1568, 0.5, 0.18, 0.07)
  }

  spinner(): void {
    if (this.pause('spinner', 0.03)) this.tone(2100, 0.025, 0.09, 'square')
  }

  ramp(): void {
    // Schellengeläut
    for (let i = 0; i < 6; i++) this.bell(2350 + (i % 2) * 280, 0.14, 0.13, i * 0.085)
  }

  igloo(): void {
    ;[523, 659, 784, 1047].forEach((f, i) => this.bell(f, 0.4, 0.2, i * 0.09))
  }

  eject(): void {
    this.thump(300, 90, 0.1, 0.55)
  }

  launch(power: number): void {
    this.thump(120 + power * 60, 50, 0.12, 0.6)
    this.hiss(700 + power * 1500, 0.22, 0.2)
  }

  /** Eine Kerze geht an: die ersten Töne von „Jingle Bells“. */
  task(): void {
    this.tune([[659, 0], [659, 0.16], [659, 0.32], [659, 0.6], [659, 0.76], [659, 0.92]])
  }

  /** Alle Kerzen brennen: der ganze Refrain. */
  party(): void {
    const e = 659, g = 784, c = 523, d = 587, f = 698
    this.tune([
      [e, 0], [e, 0.17], [e, 0.34], [e, 0.68], [e, 0.85], [e, 1.02], [e, 1.36], [g, 1.53], [c, 1.7], [d, 1.96], [e, 2.04],
      [f, 2.72], [f, 2.89], [f, 3.06], [f, 3.32], [f, 3.4], [e, 3.57], [e, 3.74], [e, 3.98], [e, 4.08],
      [g, 4.25], [g, 4.42], [f, 4.59], [d, 4.76], [c, 4.93],
    ])
  }

  drain(): void {
    ;[392, 330, 262].forEach((f, i) => this.tone(f, 0.22, 0.16, 'triangle', i * 0.16))
  }

  saved(): void {
    this.tone(523, 0.1, 0.16, 'triangle')
    this.tone(784, 0.16, 0.16, 'triangle', 0.1)
  }

  // ------------------------------------------------------------- Bausteine

  private get ready(): AudioContext | null {
    return this.enabled && this.context?.state === 'running' ? this.context : null
  }

  /** Verhindert, dass dasselbe Geräusch zu dicht aufeinander folgt. */
  private pause(key: string, gap: number): boolean {
    const now = this.context?.currentTime ?? 0
    if (now - (this.last.get(key) ?? -1) < gap) return false
    this.last.set(key, now)
    return true
  }

  private tune(notes: readonly (readonly [frequency: number, at: number])[]): void {
    for (const [frequency, at] of notes) this.bell(frequency, 0.45, 0.26, at)
  }

  private envelope(context: AudioContext, at: number, length: number, volume: number): GainNode {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    gain.connect(this.out!)
    return gain
  }

  private tone(frequency: number, length: number, volume: number, type: OscillatorType, delay = 0): void {
    const context = this.ready
    if (!context) return
    const at = context.currentTime + delay
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.value = frequency
    oscillator.connect(this.envelope(context, at, length, volume))
    oscillator.start(at)
    oscillator.stop(at + length + 0.02)
  }

  /** Glöckchen: Grundton plus zwei unharmonische Obertöne. */
  private bell(frequency: number, length: number, volume: number, delay = 0): void {
    this.tone(frequency, length, volume, 'sine', delay)
    this.tone(frequency * 2.76, length * 0.5, volume * 0.35, 'sine', delay)
    this.tone(frequency * 5.4, length * 0.25, volume * 0.14, 'sine', delay)
  }

  /** Dumpfer Schlag einer Spule. */
  private thump(from: number, to: number, length: number, volume: number): void {
    const context = this.ready
    if (!context) return
    const at = context.currentTime
    const oscillator = context.createOscillator()
    oscillator.frequency.setValueAtTime(from, at)
    oscillator.frequency.exponentialRampToValueAtTime(to, at + length)
    oscillator.connect(this.envelope(context, at, length, volume))
    oscillator.start(at)
    oscillator.stop(at + length + 0.02)
  }

  private hiss(frequency: number, length: number, volume: number): void {
    const context = this.ready
    if (!context || !this.noise || volume < 0.005) return
    const at = context.currentTime
    const source = context.createBufferSource()
    source.buffer = this.noise
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    source.connect(filter).connect(this.envelope(context, at, length, volume))
    source.start(at, Math.random() * 0.2, length + 0.02)
  }
}
