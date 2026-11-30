import { useEffect, useRef } from 'react'
import { GATE_DAY } from '../lib/places.ts'
import { arrived, closeWelcome, skipArrival } from '../state/flow.ts'
import { useStore } from '../state/store.ts'
import { IconDoor, IconGate, IconStar } from './icons.tsx'
import './welcome.css'

/**
 * Erster Besuch: Während die Kamera aus dem Wald in die Straße fährt, steht nur der Titel da
 * (und ein „Überspringen“). Danach die Begrüßung – wer die Straße verschenkt hat, was einen
 * erwartet und wie sich die Straße im Dezember verändert.
 */
export function Welcome() {
  const welcome = useStore((state) => state.welcome)
  const sceneFailed = useStore((state) => state.sceneFailed)
  const name = useStore((state) => state.calendar?.recipientName.trim() ?? '')
  const greeting = useStore((state) => state.calendar?.greeting.trim() ?? '')
  const button = useRef<HTMLButtonElement>(null)

  // Ohne 3D-Straße gibt es keine Fahrt – gleich begrüßen.
  useEffect(() => {
    if (welcome === 'arriving' && sceneFailed) arrived()
  }, [welcome, sceneFailed])

  useEffect(() => {
    if (welcome === 'card') button.current?.focus({ preventScroll: true })
  }, [welcome])

  if (welcome === 'arriving') {
    return (
      <div className="arrival">
        <p className="arrival__title">{name ? `${name}s Weihnachtsstraße` : 'Die Weihnachtsstraße'}</p>
        <button type="button" className="chip arrival__skip" onClick={skipArrival}>
          Überspringen
        </button>
      </div>
    )
  }
  if (welcome !== 'card') return null

  return (
    <section className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <p className="welcome__eyebrow">Willkommen in der Weihnachtsstraße</p>
      <h2 id="welcome-title">{name ? `Hallo ${name}!` : 'Schön, dass du da bist!'}</h2>
      {greeting && <blockquote className="welcome__greeting">{greeting}</blockquote>}
      <ul className="welcome__points">
        <li>
          <IconDoor />
          <span>
            24 Häuser und viel zu entdecken. Bis Heiligabend hast du jeden Tag die Gelegenheit ein neues Haus zu
            betreten.
          </span>
        </li>
        <li>
          <IconStar />
          <span>
            Mit jeder abgeschlossenen Aufgabe verändert sich die Straße: Lichter gehen an, Gäste ziehen ein, und
            manches Geheimnis versteckt sich zwischen den Häusern.
          </span>
        </li>
        <li>
          <IconGate />
          <span>Am {GATE_DAY}. Dezember öffnet sich das Tor am Ende der Straße ... wer weiß was es da noch zu finden gibt.</span>
        </li>
      </ul>
      <button ref={button} type="button" className="button" onClick={closeWelcome}>
        Los geht's
      </button>
    </section>
  )
}
