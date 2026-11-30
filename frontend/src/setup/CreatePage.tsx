import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createCalendar, fetchSnow } from '../api/client.ts'
import type { CalendarAdmin, CalendarMode, SnowLocation } from '../api/types.ts'
import { TOTAL_DAYS, berlinToday } from '../lib/calendar.ts'
import { emptyProgress } from '../lib/storage.ts'
import { adminUrl, calendarUrl, printUrl } from '../lib/route.ts'
import { frameShot } from '../state/flow.ts'
import type { CameraShot } from '../state/flow.ts'
import { useStore } from '../state/store.ts'
import { StreetCanvas } from '../ui/StreetCanvas.tsx'
import { CopyField, ModeChoice, PlacePicker } from './fields.tsx'
import { HAMBURG, explainError } from './helpers.ts'
import { loadOwnCalendars, rememberOwnCalendar } from './myCalendars.ts'
import { Turnstile, turnstileEnabled } from './Turnstile.tsx'
import './setup.css'
import './wizard.css'

interface Created {
  id: string
  adminToken: string
  calendar: CalendarAdmin
}

type Step = 'welcome' | 'name' | 'greeting' | 'place' | 'mode' | 'review' | 'done'
const STEPS: Step[] = ['welcome', 'name', 'greeting', 'place', 'mode', 'review', 'done']
/** Schritte mit Fortschrittspunkt (ohne Begrüßung und Abschluss). */
const COUNTED: Step[] = ['name', 'greeting', 'place', 'mode', 'review']

/** Zu jedem Schritt ein anderer Blick auf die Straße. */
const SHOTS: Record<Step, CameraShot> = {
  welcome: { day: 1, look: 1 },
  name: { day: 4 },
  greeting: { day: 9 },
  place: { day: 15, look: -1 },
  mode: { focus: 6 },
  review: { day: 24 },
  done: { tree: true, santa: true },
}

/** Die Straße im Hintergrund: alle Häuser wach, Lichterketten an, aber noch zu. */
function prepareStreet() {
  const today = berlinToday(new Date())
  useStore.setState({
    today,
    unlockedDays: TOTAL_DAYS,
    mode: 'physical',
    // Ohne „Hinweis gesehen“ würde das erste Wischen Fortschritt speichern – hier gibt es keinen.
    progress: { ...emptyProgress(), hintSeen: true },
    // Die Kamera startet gleich vor dem ersten Haus statt erst die ganze Straße entlangzufahren.
    place: 1,
    focusedDay: null,
    // Die Lichterketten aus Haus 3 brennen schon – die Straße soll beim Einrichten festlich aussehen.
    festiveLights: true,
  })
}

/** Startseite: Schritt für Schritt eine Weihnachtsstraße für jemanden einrichten – die Straße läuft dahinter mit. */
export default function CreatePage() {
  const [step, setStep] = useState<Step>('welcome')
  const [recipientName, setRecipientName] = useState('')
  const [greeting, setGreeting] = useState('')
  const [snow, setSnow] = useState<SnowLocation>(HAMBURG)
  const [mode, setMode] = useState<CalendarMode>('physical')
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<Created | null>(null)
  const snowPercent = useStore((state) => state.snow?.probability ?? null)
  const [own] = useState(loadOwnCalendars)
  const [scannedDay] = useState(() => Number(new URLSearchParams(window.location.search).get('gescannt')) || null)
  const card = useRef<HTMLElement>(null)

  useEffect(prepareStreet, [])

  useEffect(() => {
    frameShot(SHOTS[step])
    // Der neue Schritt bekommt den Fokus – mit Tastatur und Screenreader geht es nahtlos weiter.
    card.current?.querySelector<HTMLElement>('input, textarea, [data-autofocus]')?.focus({ preventScroll: true })
  }, [step])

  // Schneechance am gewählten Ort – die Straße schneit dann entsprechend.
  useEffect(() => {
    let cancelled = false
    fetchSnow(snow)
      .then((report) => {
        if (!cancelled) useStore.setState({ snow: report })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [snow])

  const index = STEPS.indexOf(step)
  const go = (next: Step) => {
    setError(null)
    setStep(next)
  }
  const back = () => go(STEPS[Math.max(index - 1, 0)])
  const next = () => go(STEPS[Math.min(index + 1, STEPS.length - 1)])

  async function create() {
    setBusy(true)
    setError(null)
    try {
      const result = await createCalendar({ recipientName, greeting, mode, snow, turnstileToken: token ?? undefined })
      rememberOwnCalendar({
        id: result.id,
        adminToken: result.adminToken,
        recipientName: result.calendar.recipientName,
        createdAt: result.calendar.createdAt,
      })
      setCreated(result)
      // Die ganze Straße erwacht: Tor auf, Lichter an, Geschenke vor den Türen.
      const completed: Record<number, string> = {}
      const at = new Date().toISOString()
      for (let day = 1; day <= TOTAL_DAYS; day++) completed[day] = at
      useStore.setState((state) => ({ mode: 'digital', progress: { ...state.progress, completed } }))
      go('done')
    } catch (caught) {
      setError(explainError(caught))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (step === 'review') void create()
    else if (canContinue) next()
  }

  const name = recipientName.trim()
  const canContinue = step !== 'name' || name.length > 0
  const title = name ? `${name}s Weihnachtsstraße` : 'Deine Weihnachtsstraße'

  let content: ReactNode
  switch (step) {
    case 'welcome':
      content = (
        <>
          <p className="wizard__eyebrow">Die Weihnachtsstraße</p>
          <h2>Verschenke einen Adventskalender zum Spazierengehen</h2>
          <p className="wizard__text">
            24 Häuser, 24 Minispiele und jeden Tag eine kleine Überraschung – auf dem Handy. In fünf kurzen Schritten
            baust du eine Straße für jemanden, den du magst.
          </p>
          {scannedDay && (
            <p className="wizard__notice">
              Du hast den QR-Code von Haus {scannedDay} gescannt. Öffne zuerst den Link zu deinem Kalender – das Haus
              wartet dort schon auf dich.
            </p>
          )}
        </>
      )
      break
    case 'name':
      content = (
        <>
          <h2>Für wen ist die Straße?</h2>
          <input
            aria-label="Name der beschenkten Person"
            required
            maxLength={60}
            placeholder="z. B. Mia"
            value={recipientName}
            onChange={(event) => setRecipientName(event.target.value)}
          />
          <p className="wizard__hint">Der Name steht über der Straße – schau nach oben.</p>
        </>
      )
      break
    case 'greeting':
      content = (
        <>
          <h2>Ein paar Worte für {name || 'sie'}?</h2>
          <textarea
            aria-label="Persönlicher Gruß"
            maxLength={280}
            rows={3}
            placeholder="Frohe Weihnachten! Jeden Tag ein kleines Rätsel – viel Spaß."
            value={greeting}
            onChange={(event) => setGreeting(event.target.value)}
          />
          <p className="wizard__hint">Optional. Erscheint beim ersten Öffnen über der Straße.</p>
        </>
      )
      break
    case 'place':
      content = (
        <>
          <h2>Wo schneit es für {name || 'sie'}?</h2>
          <PlacePicker value={snow} onChange={setSnow} />
          {snowPercent !== null && (
            <p className="wizard__hint">
              Heute {snowPercent} % Schneechance in {snow.label} – so viel schneit es auch auf der Straße.
            </p>
          )}
        </>
      )
      break
    case 'mode':
      content = (
        <>
          <h2>Mit echten Geschenken?</h2>
          <ModeChoice value={mode} onChange={setMode} />
        </>
      )
      break
    case 'review':
      content = (
        <>
          <h2>Alles bereit?</h2>
          <dl className="wizard__summary">
            <div>
              <dt>Für</dt>
              <dd>{name}</dd>
            </div>
            {greeting.trim() && (
              <div>
                <dt>Gruß</dt>
                <dd>{greeting.trim()}</dd>
              </div>
            )}
            <div>
              <dt>Schnee aus</dt>
              <dd>{snow.label}</dd>
            </div>
            <div>
              <dt>Türen</dt>
              <dd>{mode === 'physical' ? 'Mit Plättchen & Boxen' : 'Nur digital'}</dd>
            </div>
          </dl>
          <Turnstile onToken={setToken} />
          {error && (
            <p className="setup__error" role="alert">
              {error}
            </p>
          )}
        </>
      )
      break
    case 'done':
      content = created && <Done created={created} />
      break
  }

  const counted = COUNTED.indexOf(step)

  return (
    <main className="wizard">
      <StreetCanvas />
      <div className="wizard__shade" aria-hidden="true" />

      <header className="wizard__title">
        <h1>{title}</h1>
        {greeting.trim() && step !== 'welcome' && step !== 'name' && <p>{greeting.trim()}</p>}
      </header>

      <section ref={card} className="wizard__card" aria-label="Kalender einrichten" key={step}>
        {counted >= 0 && (
          <ol className="wizard__dots" aria-label={`Schritt ${counted + 1} von ${COUNTED.length}`}>
            {COUNTED.map((entry, position) => (
              <li key={entry} data-state={position < counted ? 'done' : position === counted ? 'current' : 'todo'} />
            ))}
          </ol>
        )}
        <form className="wizard__form" onSubmit={submit}>
          {content}
          {step !== 'done' && (
            <div className="wizard__nav">
              {index > 0 && (
                <button type="button" className="button button--quiet" onClick={back} disabled={busy}>
                  Zurück
                </button>
              )}
              <button
                type="submit"
                className="button"
                data-autofocus={step === 'welcome' || step === 'mode' || step === 'review' ? '' : undefined}
                disabled={
                  !canContinue || busy || (step === 'review' && turnstileEnabled && !token)
                }
              >
                {step === 'welcome' ? "Los geht's" : step === 'review' ? (busy ? 'Wird gebaut …' : 'Straße bauen') : 'Weiter'}
              </button>
            </div>
          )}
        </form>
        {step === 'welcome' && own.length > 0 && (
          <details className="wizard__own">
            <summary>Deine Kalender auf diesem Gerät ({own.length})</summary>
            <ul className="own">
              {own.map((entry) => (
                <li key={entry.id}>
                  <strong>{entry.recipientName || entry.id}</strong>
                  <a href={`/c/${entry.id}`}>Kalender</a>
                  <a href={`/c/${entry.id}/verwalten#${entry.adminToken}`}>Verwalten</a>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </main>
  )
}

function Done({ created }: { created: Created }) {
  const { id, adminToken, calendar } = created
  const link = calendarUrl(id)
  const canShare = typeof navigator.share === 'function'
  const share = () => {
    void navigator
      .share({ title: 'Dein Adventskalender', text: `Für ${calendar.recipientName}: deine Weihnachtsstraße 🎄`, url: link })
      .catch(() => {})
  }

  return (
    <>
      <p className="wizard__eyebrow">Geschafft 🎄</p>
      <h2>{calendar.recipientName}s Straße steht!</h2>
      <CopyField label="Link zum Verschenken" value={link} />
      {canShare && (
        <button type="button" className="button" onClick={share}>
          Link teilen …
        </button>
      )}
      <CopyField
        label="Dein Verwaltungs-Link"
        value={adminUrl(id, adminToken)}
        hint="Nur für dich – damit änderst du später alles. Gut aufheben, er lässt sich nicht wiederherstellen."
      />
      {calendar.mode === 'physical' ? (
        <p className="wizard__text">
          Jetzt noch die 24 bunten Plättchen drucken (je 2,5 cm) und auf die Boxen 1–24 kleben.{' '}
          <a href={printUrl(id, adminToken)} target="_blank" rel="noopener">
            Druckbogen öffnen
          </a>
        </p>
      ) : (
        <p className="wizard__text">Ab dem 1. Dezember öffnet sich jeden Tag ein Haus von selbst.</p>
      )}
      <a className="link" href={link}>
        Straße ansehen
      </a>
    </>
  )
}
