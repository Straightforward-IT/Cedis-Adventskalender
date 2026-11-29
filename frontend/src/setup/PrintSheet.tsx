import { useEffect, useState } from 'react'
import { fetchAdmin } from '../api/client.ts'
import type { CalendarAdmin } from '../api/types.ts'
import { patternSvg } from '../lib/doorPattern.ts'
import { adminTokenFromHash } from '../lib/route.ts'
import { explainError } from './helpers.ts'
import './print.css'

/** Druckbogen: 24 bunte Plättchen à 2,5 cm – für alle Kalender gleich. */
export default function PrintSheet({ id }: { id: string }) {
  const [calendar, setCalendar] = useState<CalendarAdmin | null>(null)
  const [token] = useState(() => adminTokenFromHash())
  const [error, setError] = useState<string | null>(token ? null : 'Im Link fehlt der Verwaltungs-Schlüssel.')

  useEffect(() => {
    if (!token) return
    let cancelled = false
    fetchAdmin(id, token)
      .then(({ calendar: loaded }) => {
        if (!cancelled) setCalendar(loaded)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(explainError(caught))
      })
    return () => {
      cancelled = true
    }
  }, [id, token])

  if (error) return <main className="print-page"><p>{error}</p></main>
  if (!calendar) return <main className="print-page"><p>Druckbogen wird erstellt …</p></main>

  const cells = calendar.patterns.map((pattern, index) => {
    const day = index + 1
    const code = calendar.keys[index]
    return { day, svg: patternSvg(pattern, `${day === 24 ? 'Tor' : day} · ${code}`) }
  })

  return (
    <main className="print-page">
      <header className="print-page__header">
        <div>
          <h1>Plättchen für {calendar.recipientName}</h1>
          <p>
            In Farbe und mit 100 % Skalierung drucken, die 2,5-cm-Plättchen an der feinen Linie ausschneiden
            und auf die Boxen 1–24 kleben (die erste Zahl unten auf dem Plättchen ist das Haus). Gescannt wird in der
            Weihnachtsstraße über „Code scannen“. Die Plättchen sind für jede Weihnachtsstraße gleich.
          </p>
        </div>
        <button type="button" className="button" onClick={() => window.print()}>
          Drucken
        </button>
      </header>
      <section className="sheet">
        {cells.map((cell) => (
          <figure key={cell.day} aria-label={cell.day === 24 ? 'Tor' : `Haus ${cell.day}`}>
            <div className="sheet__code" dangerouslySetInnerHTML={{ __html: cell.svg }} />
          </figure>
        ))}
      </section>
    </main>
  )
}
