import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createCalendar, fetchSnow } from '../api/client.ts'
import type { CalendarAdmin, CalendarMode, SnowLocation } from '../api/types.ts'
import { TOTAL_DAYS, berlinToday } from '../lib/calendar.ts'
import { GATE_DAY } from '../lib/places.ts'
import { emptyProgress } from '../lib/storage.ts'
import { adminUrl, calendarUrl, ownStreet, printUrl, rememberCalendar } from '../lib/route.ts'
import { frameShot } from '../state/flow.ts'
import type { CameraShot } from '../state/flow.ts'
import { useStore } from '../state/store.ts'
import { SnowOMeter } from '../ui/SnowOMeter.tsx'
import { StreetCanvas } from '../ui/StreetCanvas.tsx'
import { CopyField, ModeChoice, PlacePicker, ShareButton } from './fields.tsx'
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
/** Für wen die Straße ist: für mich selbst oder als Geschenk. */
type Audience = 'me' | 'gift'

/** Die Schritte – wer sich selbst eine Straße baut, braucht keinen Gruß an sich selbst. */
function stepsFor(audience: Audience): Step[] {
  return audience === 'me'
    ? ['welcome', 'name', 'place', 'mode', 'review', 'done']
    : ['welcome', 'name', 'greeting', 'place', 'mode', 'review', 'done']
}

/**
 * Zu jedem Schritt ein anderer Blick – ein Gang die Straße entlang: vom Waldrand übers Schild
 * und von schräg oben an den Häusern vorbei bis vors (noch geschlossene) Tor.
 */
const SHOTS: Record<Step, CameraShot> = {
  // Über die ganze Straße bis zum Anfang – vom Tor-Ende aus.
  welcome: { day: 22, view: { day: 22, toward: -1 } },
  // Ganz am Anfang zwischen den Tannen, die Straße hinunter.
  name: { day: 1, view: { spot: 'forest' } },
  // Am Schild steht jetzt der Name – der Blick zurück in den Wald.
  greeting: { day: 1, view: { spot: 'sign' } },
  // Von der Wiese aus über die ersten Häuser, mit viel Himmel für den Schnee.
  place: { day: 6, view: { day: 5, toward: 1, height: 8, across: 26, reach: 14, aim: 6 } },
  // Weiter die Straße hinauf, tief über den Türen mit ihren Geschenken.
  mode: { day: 12, view: { day: 11, toward: 1, height: 7, across: 14, reach: 9 } },
  // Vom Ende aus zurück über die ganze Straße.
  review: { day: 22, view: { spot: 'end' } },
  // Vor dem Tor – dahinter wartet der Weihnachtsmarkt bis zum 24.
  done: { day: GATE_DAY },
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

/**
 * Startseite: Luftbild der Straße, „Weihnachtsstraße“ als Überschrift und die Wahl – für mich oder
 * für jemand anderen. Danach Schritt für Schritt einrichten, die Straße läuft dahinter mit.
 */
export default function CreatePage() {
  const [step, setStep] = useState<Step>('welcome')
  const [audience, setAudience] = useState<Audience>('gift')
  const forMe = audience === 'me'
  const steps = stepsFor(audience)
  /** Schritte mit Fortschrittspunkt (ohne Startseite und Abschluss). */
  const counting = steps.slice(1, -1)
  const [recipientName, setRecipientName] = useState('')
  const [greeting, setGreeting] = useState('')
  const [snow, setSnow] = useState<SnowLocation>(HAMBURG)
  /** Ein Ort wurde ausgesucht – ab dann steht das Schnee-o-Meter oben rechts, wie im Kalender. */
  const [placeChosen, setPlaceChosen] = useState(false)
  const [mode, setMode] = useState<CalendarMode>('physical')
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<Created | null>(null)
  const snowPercent = useStore((state) => state.snow?.probability ?? null)
  const [own] = useState(loadOwnCalendars)
  // Wer von der eigenen Straße hierher kam, findet auch wieder zurück.
  const [street] = useState(ownStreet)
  const [scannedDay] = useState(() => Number(new URLSearchParams(window.location.search).get('gescannt')) || null)
  const card = useRef<HTMLElement>(null)

  useEffect(prepareStreet, [])

  useEffect(() => {
    frameShot(SHOTS[step])
    // Der neue Schritt bekommt den Fokus – mit Tastatur und Screenreader geht es nahtlos weiter.
    card.current?.querySelector<HTMLElement>('input, textarea, [data-autofocus]')?.focus({ preventScroll: true })
  }, [step])

  // Steht der Name fest (ab dem Gruß), kommt er aufs Straßenschild am Anfang.
  const named = steps.indexOf(step) > steps.indexOf('name')
  useEffect(() => {
    useStore.setState({ signName: named ? recipientName.trim() : '' })
  }, [named, recipientName])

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

  const index = steps.indexOf(step)
  const go = (next: Step) => {
    setError(null)
    setStep(next)
  }
  const back = () => go(steps[Math.max(index - 1, 0)])
  const next = () => go(steps[Math.min(index + 1, steps.length - 1)])
  const start = (choice: Audience) => {
    setAudience(choice)
    go('name')
  }

  async function create() {
    setBusy(true)
    setError(null)
    try {
      const result = await createCalendar({
        recipientName,
        greeting: forMe ? '' : greeting,
        mode,
        snow,
        turnstileToken: token ?? undefined,
      })
      rememberOwnCalendar({
        id: result.id,
        adminToken: result.adminToken,
        recipientName: result.calendar.recipientName,
        createdAt: result.calendar.createdAt,
        forMe,
      })
      // Die eigene Straße: Ab jetzt führt die Startseite auf diesem Gerät dorthin.
      if (forMe) rememberCalendar(result.id)
      setCreated(result)
      // Die Straße bleibt, wie sie ist: Was die Häuser freischalten (Glühweinstand, Staffelei …),
      // soll die beschenkte Person selbst entdecken.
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
  const title = step === 'welcome' ? 'Weihnachtsstraße' : name ? `${name}s Weihnachtsstraße` : 'Deine Weihnachtsstraße'
  const them = forMe ? 'dich' : name || 'sie'

  let content: ReactNode
  switch (step) {
    case 'welcome':
      content = (
        <>
          <p className="wizard__text">
            24 Häuser, 24 kleine Spiele und jeden Tag eine neue Überraschung. Für wen soll die Straße sein?
          </p>
          <div className="wizard__choices">
            <button type="button" className="choice" data-autofocus="" onClick={() => start('me')}>
              <strong>Für mich</strong>
              <span>Meine eigene Straße durch den Advent</span>
            </button>
            <button type="button" className="choice" onClick={() => start('gift')}>
              <strong>Für jemand anderen</strong>
              <span>Als Geschenk – mit Gruß und auf Wunsch mit echten Boxen</span>
            </button>
          </div>
          {scannedDay && (
            <p className="wizard__notice">
              Du hast den Code von Haus {scannedDay} gescannt. Öffne zuerst den Link zu deinem Kalender – das Haus
              wartet dort schon auf dich.
            </p>
          )}
        </>
      )
      break
    case 'name':
      content = (
        <>
          <h2>{forMe ? 'Wie heißt du?' : 'Für wen ist die Straße?'}</h2>
          <input
            aria-label={forMe ? 'Dein Name' : 'Name der beschenkten Person'}
            required
            maxLength={60}
            placeholder={forMe ? 'Dein Name' : 'z. B. Mia'}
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
          <h2>Wo schneit es für {them}?</h2>
          <PlacePicker
            value={snow}
            onChange={(place) => {
              setSnow(place)
              setPlaceChosen(true)
            }}
          />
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
              <dd>{forMe ? `Dich (${name})` : name}</dd>
            </div>
            {!forMe && greeting.trim() && (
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
      content = created && <Done created={created} forMe={forMe} />
      break
  }

  const counted = counting.indexOf(step)
  // Nach dem Ort (ausgesucht oder einfach weiter mit dem Vorschlag) bleibt das Schnee-o-Meter sichtbar.
  const showMeter = placeChosen || index > steps.indexOf('place')

  return (
    <main className="wizard">
      <StreetCanvas />
      <div className="wizard__shade" aria-hidden="true" />

      {showMeter && (
        <div className="wizard__meter">
          <SnowOMeter myLocation={false} />
        </div>
      )}

      <header
        className="wizard__title"
        data-meter={showMeter ? '' : undefined}
        data-hero={step === 'welcome' ? '' : undefined}
      >
        <h1>{title}</h1>
        {step === 'welcome' && <p>Ein Adventskalender zum Spazierengehen</p>}
        {!forMe && greeting.trim() && step !== 'welcome' && step !== 'name' && <p>{greeting.trim()}</p>}
      </header>

      <section ref={card} className="wizard__card" aria-label="Kalender einrichten" key={step}>
        {counted >= 0 && (
          <ol className="wizard__dots" aria-label={`Schritt ${counted + 1} von ${counting.length}`}>
            {counting.map((entry, position) => (
              <li key={entry} data-state={position < counted ? 'done' : position === counted ? 'current' : 'todo'} />
            ))}
          </ol>
        )}
        <form className="wizard__form" onSubmit={submit}>
          {content}
          {step !== 'done' && step !== 'welcome' && (
            <div className="wizard__nav">
              {index > 0 && (
                <button type="button" className="button button--quiet" onClick={back} disabled={busy}>
                  Zurück
                </button>
              )}
              <button
                type="submit"
                className="button"
                data-autofocus={step === 'mode' || step === 'review' ? '' : undefined}
                disabled={
                  !canContinue || busy || (step === 'review' && turnstileEnabled && !token)
                }
              >
                {step === 'review' ? (busy ? 'Wird gebaut …' : 'Straße bauen') : 'Weiter'}
              </button>
            </div>
          )}
        </form>
        {step === 'welcome' && street && (
          <a className="wizard__back" href={`/c/${street}`}>
            ← Zurück zu deiner Straße
          </a>
        )}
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

function Done({ created, forMe }: { created: Created; forMe: boolean }) {
  const { id, adminToken, calendar } = created
  const link = calendarUrl(id)
  const print =
    calendar.mode === 'physical' ? (
      <p className="wizard__text">
        Jetzt noch die 24 bunten Plättchen drucken (je 2,5 cm) und auf die Boxen 1–24 kleben.{' '}
        <a href={printUrl(id, adminToken)} target="_blank" rel="noopener">
          Druckbogen öffnen
        </a>
      </p>
    ) : (
      <p className="wizard__text">Ab dem 1. Dezember öffnet sich jeden Tag ein Haus von selbst.</p>
    )
  const admin = (
    <CopyField
      label="Dein Verwaltungs-Link"
      value={adminUrl(id, adminToken)}
      hint="Damit änderst du später alles. Gut aufheben, er lässt sich nicht wiederherstellen."
    />
  )

  if (forMe) {
    return (
      <>
        <p className="wizard__eyebrow">Geschafft 🎄</p>
        <h2>Deine Straße steht!</h2>
        <a className="button" href={link}>
          Zu deiner Straße
        </a>
        {print}
        <CopyField label="Link zu deiner Straße – auch für deine anderen Geräte" value={link} />
        {admin}
      </>
    )
  }

  return (
    <>
      <p className="wizard__eyebrow">Geschafft 🎄</p>
      <h2>{calendar.recipientName}s Straße steht!</h2>
      <CopyField label="Link zum Verschenken" value={link} />
      <ShareButton url={link} recipientName={calendar.recipientName} />
      {admin}
      {print}
      <a className="link" href={link}>
        Straße ansehen
      </a>
    </>
  )
}
