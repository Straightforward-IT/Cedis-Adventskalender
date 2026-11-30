import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { fetchAdmin, updateCalendar } from '../api/client.ts'
import type { CalendarAdmin } from '../api/types.ts'
import { TOTAL_DAYS } from '../lib/calendar.ts'
import { adminTokenFromHash, calendarUrl, printUrl } from '../lib/route.ts'
import { CopyField, ModeChoice, PlacePicker, ShareButton } from './fields.tsx'
import { explainError } from './helpers.ts'
import { rememberOwnCalendar } from './myCalendars.ts'
import './setup.css'

const DAYS = Array.from({ length: TOTAL_DAYS }, (_, index) => index + 1)

/** Verwaltung eines Kalenders über den geheimen Link `/c/<id>/verwalten#<token>`. */
export default function AdminPage({ id }: { id: string }) {
  const token = adminTokenFromHash()
  const [saved, setSaved] = useState<CalendarAdmin | null>(null)
  const [draft, setDraft] = useState<CalendarAdmin | null>(null)
  const [error, setError] = useState<string | null>(token ? null : 'Im Link fehlt der Verwaltungs-Schlüssel.')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    fetchAdmin(id, token)
      .then(({ calendar }) => {
        setSaved(calendar)
        setDraft(calendar)
        rememberOwnCalendar({ id, adminToken: token, recipientName: calendar.recipientName, createdAt: calendar.createdAt })
      })
      .catch((caught: unknown) => setError(explainError(caught)))
  }, [id, token])

  if (!draft || !saved) {
    return (
      <main className="setup">
        <div className="setup__card">
          <h1>Kalender verwalten</h1>
          {error ? <p className="setup__error">{error}</p> : <p>Lädt …</p>}
          <a className="link" href="/?neu">
            Neuen Kalender anlegen
          </a>
        </div>
      </main>
    )
  }

  const change = (patch: Partial<CalendarAdmin>) => {
    setDraft({ ...draft, ...patch })
    setNotice(null)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    setBusy(true)
    setError(null)
    try {
      const { calendar } = await updateCalendar(id, token, {
        recipientName: draft.recipientName,
        greeting: draft.greeting,
        mode: draft.mode,
        snow: draft.snow,
        rewards: draft.rewards,
      })
      setSaved(calendar)
      setDraft(calendar)
      setNotice('Gespeichert ✓')
    } catch (caught) {
      setError(explainError(caught))
    } finally {
      setBusy(false)
    }
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)

  return (
    <main className="setup">
      <div className="setup__card">
        <p className="setup__eyebrow">Verwaltung</p>
        <h1>{saved.recipientName}s Weihnachtsstraße</h1>

        <CopyField label="Link für die beschenkte Person" value={calendarUrl(id)} />
        <ShareButton url={calendarUrl(id)} recipientName={saved.recipientName} />

        <div className="setup__next">
          <h2>Plättchen für die Boxen</h2>
          <p>
            {saved.mode === 'physical'
              ? 'Jedes Haus öffnet sich erst, wenn sein Plättchen in der App gescannt wird. Die 24 Plättchen (je 2,5 cm) sind für alle Weihnachtsstraßen gleich und ändern sich nie.'
              : 'Gerade nur digital – die Häuser öffnen sich von selbst. Die Plättchen kannst du trotzdem drucken, falls du später umsteigst; sie sind für alle Kalender gleich.'}
          </p>
          <a className="button button--quiet" href={printUrl(id, token)} target="_blank" rel="noopener">
            Druckbogen öffnen
          </a>
        </div>

        <form onSubmit={(event) => void save(event)}>
          <div className="field">
            <label htmlFor="recipient">Name der beschenkten Person</label>
            <input
              id="recipient"
              required
              maxLength={60}
              value={draft.recipientName}
              onChange={(event) => change({ recipientName: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="greeting">Persönlicher Gruß</label>
            <textarea
              id="greeting"
              maxLength={280}
              rows={3}
              value={draft.greeting}
              onChange={(event) => change({ greeting: event.target.value })}
            />
          </div>
          <PlacePicker value={draft.snow} onChange={(snow) => change({ snow })} />
          <ModeChoice value={draft.mode} onChange={(mode) => change({ mode })} />

          <details className="field rewards">
            <summary>Eigene Belohnungstexte (optional)</summary>
            <p className="field__hint">
              Erscheinen nach jedem gelösten Minispiel. Leer lassen für den Standardtext
              {draft.mode === 'physical' ? ' („Jetzt darfst du Box n öffnen“)' : ''}.
            </p>
            {DAYS.map((day) => (
              <label key={day} className="reward-row">
                <span>{day === TOTAL_DAYS ? 'Tor (24)' : `Haus ${day}`}</span>
                <input
                  maxLength={280}
                  value={draft.rewards[day] ?? ''}
                  onChange={(event) => change({ rewards: { ...draft.rewards, [day]: event.target.value } })}
                />
              </label>
            ))}
          </details>

          {error && (
            <p className="setup__error" role="alert">
              {error}
            </p>
          )}
          {notice && <p className="setup__ok">{notice}</p>}
          <button type="submit" className="button setup__submit" disabled={busy || !dirty || !draft.recipientName.trim()}>
            {busy ? 'Speichert …' : 'Änderungen speichern'}
          </button>
        </form>
      </div>
    </main>
  )
}
