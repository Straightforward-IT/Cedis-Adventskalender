import { useEffect, useId, useRef, useState } from 'react'
import { searchPlaces } from '../api/client.ts'
import type { CalendarMode, SnowLocation } from '../api/types.ts'
import { shareMessage } from './helpers.ts'

/** Ortssuche fürs Schnee-o-Meter. */
export function PlacePicker({ value, onChange }: { value: SnowLocation; onChange(place: SnowLocation): void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<(SnowLocation & { detail: string })[]>([])
  const [searching, setSearching] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef('')

  useEffect(() => () => clearTimeout(timer.current), [])

  function search(text: string) {
    setQuery(text)
    clearTimeout(timer.current)
    const name = text.trim()
    latest.current = name
    if (name.length < 2) {
      setResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    timer.current = setTimeout(() => {
      searchPlaces(name)
        .catch(() => [])
        .then((found) => {
          // Nur die Antwort auf die letzte Eingabe zählt.
          if (latest.current !== name) return
          setResults(found)
          setSearching(false)
        })
    }, 300)
  }

  return (
    <div className="field">
      <label htmlFor={id}>Ort fürs Schnee-o-Meter</label>
      <p className="field__hint">
        Aktuell: <strong>{value.label}</strong>. Die beschenkte Person kann im Kalender auch ihren eigenen
        Standort freigeben.
      </p>
      <input
        id={id}
        type="search"
        placeholder="Stadt suchen …"
        value={query}
        autoComplete="off"
        onChange={(event) => search(event.target.value)}
      />
      {searching && <p className="field__hint">Suche …</p>}
      {results.length > 0 && (
        <ul className="places">
          {results.map((place) => (
            <li key={`${place.lat},${place.lon}`}>
              <button
                type="button"
                onClick={() => {
                  onChange({ label: place.label, lat: place.lat, lon: place.lon })
                  search('')
                }}
              >
                <strong>{place.label}</strong> <span>{place.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const MODES: { value: CalendarMode; title: string; text: string; recommended?: boolean }[] = [
  {
    value: 'digital',
    title: 'Nur digital',
    recommended: true,
    text: 'Kein Basteln nötig: Jeden Tag öffnet sich ein Haus von selbst. Du kannst später jederzeit auf Plättchen & Boxen umsteigen.',
  },
  {
    value: 'physical',
    title: 'Mit Plättchen & Boxen',
    text: 'Du druckst 24 bunte Plättchen (2,5 cm) aus und klebst sie auf echte Geschenk-Boxen. Ein Haus öffnet sich erst, wenn sein Plättchen in der App gescannt wird.',
  },
]

export function ModeChoice({ value, onChange }: { value: CalendarMode; onChange(mode: CalendarMode): void }) {
  return (
    <fieldset className="field modes">
      <legend>Wie soll der Kalender funktionieren?</legend>
      {MODES.map((mode) => (
        <label key={mode.value} className="mode" data-checked={value === mode.value}>
          <input
            type="radio"
            name="mode"
            value={mode.value}
            checked={value === mode.value}
            onChange={() => onChange(mode.value)}
          />
          <span>
            <strong>
              {mode.title}
              {mode.recommended && <em className="mode__badge">Empfohlen</em>}
            </strong>
            <span>{mode.text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export function CopyField({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const id = useId()
  const [copied, setCopied] = useState(false)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="field__hint">{hint}</p>}
      <div className="copy">
        <input id={id} readOnly value={value} onFocus={(event) => event.target.select()} />
        <button
          type="button"
          className="button button--quiet"
          onClick={() => {
            void navigator.clipboard?.writeText(value).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1800)
            })
          }}
        >
          {copied ? 'Kopiert!' : 'Kopieren'}
        </button>
      </div>
    </div>
  )
}

/**
 * Öffnet das Teilen-Menü des Geräts (WhatsApp, Signal, Mail …) mit Nachricht und Link. Wo es das
 * nicht gibt (viele Desktop-Browser), landen Nachricht und Link zusammen in der Zwischenablage.
 */
export function ShareButton({ url, recipientName }: { url: string; recipientName: string }) {
  const [copied, setCopied] = useState(false)
  const text = shareMessage(recipientName)
  const canShare = typeof navigator.share === 'function'

  async function share() {
    if (canShare) {
      try {
        await navigator.share({ title: 'Deine Weihnachtsstraße', text, url })
        return
      } catch (error) {
        // Abgebrochen – nichts zu tun. Bei anderen Fehlern bleibt die Zwischenablage.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    } catch {
      // Ohne Zwischenablage bleibt das Feld mit dem Link zum Markieren.
    }
  }

  return (
    <button type="button" className="button share" onClick={() => void share()}>
      {copied ? 'Nachricht mit Link kopiert!' : canShare ? 'Teilen …' : 'Nachricht mit Link kopieren'}
    </button>
  )
}
