/**
 * Klang des Feuerwerks, komplett im Browser erzeugt (Web Audio): Zündschnur, Pfeifen, dumpfer Knall
 * aus der Ferne, Knistern. Startet nur nach einem Tastendruck; ohne Web Audio bleibt es still.
 */
export class FireworksSound {
  private context: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null

  wake(): void {
    if (!this.context) {
      try {
        this.context = new AudioContext()
      } catch {
        return
      }
      this.out = this.context.createGain()
      this.out.gain.value = 0.3
      this.out.connect(this.context.createDynamicsCompressor()).connect(this.context.destination)
      const length = Math.floor(this.context.sampleRate * 1.6)
      this.noise = this.context.createBuffer(1, length, this.context.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
  }

  dispose(): void {
    void this.context?.close().catch(() => {})
    this.context = null
  }

  fuse(): void {
    this.hiss('highpass', 4200, 4200, 1.5, 0.14)
  }

  whistle(): void {
    const { context, out } = this
    if (!context || !out) return
    const now = context.currentTime
    const tone = context.createOscillator()
    const gain = context.createGain()
    const pitch = 700 + Math.random() * 500
    tone.frequency.setValueAtTime(pitch, now)
    tone.frequency.exponentialRampToValueAtTime(pitch * 2.1, now + 0.9)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.12)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1)
    tone.connect(gain).connect(out)
    tone.start(now)
    tone.stop(now + 1.05)
    this.hiss('bandpass', 1400, 2600, 0.9, 0.12)
  }

  /** Dumpfer Knall mit Nachhall – der Schall braucht einen Moment bis zum Boden. */
  boom(size: number): void {
    const { context, out } = this
    if (!context || !out) return
    const at = context.currentTime + 0.07
    const tone = context.createOscillator()
    const gain = context.createGain()
    tone.frequency.setValueAtTime(105, at)
    tone.frequency.exponentialRampToValueAtTime(34, at + 0.35)
    gain.gain.setValueAtTime(Math.min(1.1, 0.8 * size), at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6)
    tone.connect(gain).connect(out)
    tone.start(at)
    tone.stop(at + 0.65)
    this.hiss('lowpass', 1500, 160, 1.3, Math.min(1, 0.7 * size), 0.07)
  }

  crackle(): void {
    for (let i = 0; i < 16; i++) this.hiss('highpass', 2600, 2600, 0.02, 0.1 + Math.random() * 0.16, 0.9 + Math.random() * 1.2)
  }

  private hiss(type: BiquadFilterType, from: number, to: number, seconds: number, volume: number, delay = 0): void {
    const { context, out, noise } = this
    if (!context || !out || !noise) return
    const at = context.currentTime + delay
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(to, at + seconds)
    const gain = context.createGain()
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    source.connect(filter).connect(gain).connect(out)
    source.start(at, Math.random() * Math.max(0, 1.6 - seconds))
    source.stop(at + seconds + 0.02)
  }
}
