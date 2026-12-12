import { useEffect, useRef, useState } from 'react'
import { boardWishes } from '../lib/wishes.ts'
import { closeModal, sendWish } from '../state/flow.ts'
import { useStore } from '../state/store.ts'
import './wishes.css'

/** Muss zum Server passen (backend/src/wishes.ts). Unterschrieben wird mit dem Namen der Straße. */
const MAX_TEXT = 240
const MAX_NAME = 30

/** Escape schließt – wie ein Tipp daneben. */
function useEscape(onEscape: () => void): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onEscape()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onEscape])
}

/**
 * Die Briefmarke vom Nordpol: Winternacht mit Mond, vor dem Santas Schlitten vorbeizieht,
 * darunter verschneite Hügel, ein Tannenbaum mit Stern und ein Häuschen mit Licht im Fenster.
 */
function StampArt() {
  return (
    <svg className="wish-stamp__art" viewBox="0 0 60 74" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="stamp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2556" />
          <stop offset="0.6" stopColor="#3e3a7d" />
          <stop offset="1" stopColor="#8a6aa8" />
        </linearGradient>
        <radialGradient id="stamp-glow">
          <stop offset="0" stopColor="#fff1c9" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff1c9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="60" height="74" fill="url(#stamp-sky)" />

      {/* Sterne */}
      <g fill="#fff4dd">
        <circle cx="8" cy="20" r="0.6" />
        <circle cx="20" cy="9" r="0.5" />
        <circle cx="26" cy="18" r="0.45" />
        <circle cx="54" cy="34" r="0.5" />
        <circle cx="12" cy="31" r="0.4" />
        <path d="M27 4.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" />
      </g>

      {/* Mond mit Schlitten davor */}
      <circle cx="41" cy="20" r="16" fill="url(#stamp-glow)" />
      <circle cx="41" cy="20" r="10" fill="#fff1c9" />
      <circle cx="44" cy="16" r="1.6" fill="#f3dfa6" />
      <circle cx="38" cy="25" r="1.1" fill="#f3dfa6" />
      <g fill="#1b2556" stroke="#1b2556" strokeLinecap="round">
        <ellipse cx="44.6" cy="19.6" rx="2.6" ry="1.2" stroke="none" />
        <circle cx="47.6" cy="18.3" r="0.9" stroke="none" />
        <path d="M47.4 17.6l-.5-1.5M47.9 17.6l.6-1.4M43.4 20.4l-.6 1.6M45.6 20.4l.5 1.6" strokeWidth="0.45" fill="none" />
        <path d="M37.6 20.2h4.6" strokeWidth="0.35" fill="none" />
        <path d="M31.5 20.6h5.2q1 0 1.3-1.6h-1.3l-.7 1h-3.6z" stroke="none" />
        <circle cx="34" cy="18.7" r="1.1" stroke="none" />
        <path d="M30.8 22.1h7q1.1 0 1.4-1.1" strokeWidth="0.45" fill="none" />
      </g>

      {/* Hügel im Schnee */}
      <path d="M0 47q18-9 36-3t24-3v33H0z" fill="#c9d6f2" />
      <path d="M0 53q14-6 30-1t30-4v26H0z" fill="#f4f8ff" />

      {/* Tannenbaum mit Stern und Kugeln */}
      <g>
        <rect x="15.2" y="49" width="1.6" height="3" fill="#6b4a30" />
        <path d="M16 31l-6 9h3.2l-4.6 6.5h3.6L7.6 51h16.8l-4.6-4.5h3.6L18.8 40H22z" fill="#2f6650" />
        <path d="M16 31l-3 4.5h6z" fill="#3f7f5f" />
        <circle cx="13.4" cy="44" r="0.8" fill="#e8b04a" />
        <circle cx="18.8" cy="47.6" r="0.8" fill="#c2483c" />
        <circle cx="17" cy="38.6" r="0.7" fill="#c2483c" />
        <circle cx="11.6" cy="49.4" r="0.7" fill="#fff4dd" />
        <path d="M16 27.4l.9 1.9 2 .2-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.2z" fill="#ffd27a" />
      </g>

      {/* Häuschen mit Licht */}
      <g>
        <rect x="38" y="44" width="11" height="8" fill="#8a4f2a" />
        <path d="M36.6 44.6l7.9-6.2 7.9 6.2z" fill="#b4403a" />
        <path d="M36.4 44.4l8.1-6.4 8.1 6.4-1.2.6-6.9-5.4-6.9 5.4z" fill="#fff" />
        <rect x="40" y="46" width="3" height="3" rx="0.4" fill="#ffd27a" />
        <rect x="45" y="47" width="2.4" height="5" rx="0.4" fill="#5a3820" />
        <rect x="46.8" y="37.4" width="1.6" height="3.4" fill="#5a3820" />
      </g>

      {/* Wert und Band unten */}
      <text x="4.5" y="11" className="wish-stamp__value">24</text>
      <rect y="61" width="60" height="13" fill="#b4403a" />
      <text x="30" y="70.4" textAnchor="middle" className="wish-stamp__label">NORDPOL</text>
      <rect x="1.2" y="1.2" width="57.6" height="71.6" fill="none" stroke="#fff4dd" strokeOpacity="0.55" strokeWidth="0.6" />
    </svg>
  )
}

/** Am Briefkasten vor Haus 18: einen Wunschzettel schreiben und einwerfen. */
export function WishWriter() {
  const recipientName = useStore((state) => state.calendar?.recipientName ?? '')
  const { own, limit, loaded } = useStore((state) => state.wishes)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [stamped, setStamped] = useState(false)
  const [error, setError] = useState('')
  const textRef = useRef<HTMLTextAreaElement>(null)
  useEscape(closeModal)

  useEffect(() => {
    textRef.current?.focus()
  }, [])

  const left = Math.max(0, limit - own.length)
  const full = loaded && left === 0
  const ready = Boolean(text.trim()) && !full
  /** Schritt 1: Briefmarke aufkleben. Schritt 2: ab in den Briefkasten. */
  const send = async () => {
    if (sending || !ready) return
    if (!stamped) {
      setStamped(true)
      return
    }
    setSending(true)
    setError('')
    const problem = await sendWish({ name: recipientName.trim().slice(0, MAX_NAME), text: text.trim() })
    // Bei Erfolg ist das Fenster schon zu. Die Marke bleibt kleben – einfach noch einmal einwerfen.
    if (problem) {
      setError(problem)
      setSending(false)
    }
  }

  return (
    <div className="wish-overlay" onClick={(event) => event.target === event.currentTarget && closeModal()}>
      <form
        className="wish-letter"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wish-letter-title"
        onSubmit={(event) => {
          event.preventDefault()
          void send()
        }}
      >
        <div className="wish-letter__head">
          <h2 id="wish-letter-title">Lieber Weihnachtsmann,</h2>
          <span className="wish-letter__stamp" data-stamped={stamped || undefined} aria-hidden="true">
            {stamped ? (
              <>
                <span className="wish-stamp">
                  <StampArt />
                </span>
                <svg className="wish-postmark" viewBox="0 0 78 40">
                  <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  <circle cx="20" cy="20" r="12.5" fill="none" stroke="currentColor" strokeWidth="0.8" />
                  <text x="20" y="18.5" textAnchor="middle">NORDPOL</text>
                  <text x="20" y="26" textAnchor="middle">24.12.</text>
                  <path d="M40 12q4-3 8 0t8 0 8 0 8 0M40 20q4-3 8 0t8 0 8 0 8 0M40 28q4-3 8 0t8 0 8 0 8 0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </>
            ) : (
              'Brief\u00ADmarke'
            )}
          </span>
        </div>
        <label className="wish-letter__text">
          <span className="visually-hidden">Dein Wunsch</span>
          <textarea
            ref={textRef}
            value={text}
            maxLength={MAX_TEXT}
            rows={5}
            placeholder="ich wünsche mir …"
            disabled={full}
            onChange={(event) => setText(event.target.value)}
          />
          <span className="wish-letter__count" aria-live="polite">{text.length}/{MAX_TEXT}</span>
        </label>
        <p className="wish-letter__sign">
          Viele Grüße{recipientName ? ',' : '!'}
          {recipientName && <span>{recipientName}</span>}
        </p>
        {full && (
          <p className="wish-letter__hint">
            Du hast schon {limit} Wunschzettel eingeworfen – mehr passen aus deiner Straße nicht in den Briefkasten.
          </p>
        )}
        {error && <p className="wish-letter__error" role="alert">{error}</p>}

        <div className="wish-letter__actions">
          <button type="submit" className="button" disabled={sending || !ready}>
            {!stamped ? 'Briefmarke aufkleben' : sending ? 'Ab in den Kasten …' : 'In den Briefkasten werfen'}
          </button>
          <button type="button" className="button button--quiet" onClick={closeModal}>
            {full ? 'Schließen' : 'Abbrechen'}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Am Wunschbrett auf dem Markt: alle Zettel in Ruhe lesen. */
export function WishBoardView() {
  const { own, shared } = useStore((state) => state.wishes)
  const list = boardWishes(own, shared)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEscape(closeModal)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  return (
    <div className="wish-overlay" onClick={(event) => event.target === event.currentTarget && closeModal()}>
      <section className="wish-board" role="dialog" aria-modal="true" aria-labelledby="wish-board-title">
        <header className="wish-board__header">
          <h2 id="wish-board-title">Das Wunschbrett</h2>
          <p>{list.length === 1 ? 'Ein Wunschzettel' : `${list.length} Wunschzettel`} an den Weihnachtsmann</p>
        </header>
        <ul className="wish-board__list">
          {list.map((wish) => (
            <li key={wish.id} className="wish-note" data-own={wish.own || undefined}>
              <p className="wish-note__text">{wish.text}</p>
              <p className="wish-note__name">– {wish.name || 'ohne Namen'}</p>
              {wish.own && (
                <p className="wish-note__tag" data-pending={wish.pending || undefined}>
                  {wish.pending ? '✉ Deiner – der Weihnachtsmann liest ihn noch' : '★ Deiner – hängt in allen Straßen'}
                </p>
              )}
            </li>
          ))}
        </ul>
        <footer className="wish-board__footer">
          <button ref={closeRef} type="button" className="button" onClick={closeModal}>
            Schließen
          </button>
        </footer>
      </section>
    </div>
  )
}
