import * as THREE from 'three'

/** „Und … mein Geschenk?“ – Santa antwortet gelassen wie ein Mönch. Jede Nachfrage bringt die nächste Weisheit. */
export const SANTA_WISDOM = [
  'Vierundzwanzig Türen hast du geöffnet. Und du fragst noch nach dem Geschenk?',
  'Wer die Hände aufhält, kann niemanden umarmen.',
  'Die Schneeflocke fragt nicht, wo sie landet. Und doch landet sie weich.',
  'Ein leerer Strumpf hat Platz für alles.',
  'Das Geschenk ist wie das Eichhörnchen: Jagst du es, läuft es davon. Sitzt du still, klaut es deine Nüsse.',
  'Ho. … Ho. … Ho.',
] as const

export interface Enlightenment {
  /** Eine neue Weisheit: Die Klangschale ertönt, und Santa wird ruhig. */
  begin(): void
  end(): void
  /** Liefert, wie weit Santa entrückt ist (0 … 1). */
  update(dt: number): number
  dispose(): void
}

/** Santas Moment der Ruhe und der Ton der Klangschale. */
export function createEnlightenment(): Enlightenment {
  let context: AudioContext | null = null
  /** Eine Klangschale: wenige, leicht verstimmte Teiltöne, die lange ausklingen. */
  const bowl = () => {
    try {
      context ??= new AudioContext()
    } catch {
      return
    }
    if (context.state === 'suspended') void context.resume().catch(() => {})
    const now = context.currentTime + 0.02
    for (const [frequency, volume, seconds] of [[196, 0.12, 5.5], [197.3, 0.1, 5.5], [533, 0.05, 3.6], [1012, 0.022, 2]] as const) {
      const tone = context.createOscillator()
      const gain = context.createGain()
      tone.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
      tone.connect(gain).connect(context.destination)
      tone.start(now)
      tone.stop(now + seconds + 0.05)
    }
  }

  let active = false
  let calm = 0
  return {
    begin() {
      active = true
      bowl()
    },
    end() {
      active = false
    },
    update(dt) {
      calm = THREE.MathUtils.clamp(calm + (active ? dt / 1.4 : -dt / 0.8), 0, 1)
      return THREE.MathUtils.smootherstep(calm, 0, 1)
    },
    dispose() {
      void context?.close().catch(() => {})
      context = null
    },
  }
}
