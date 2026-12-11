import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { MinigameProps } from '../../types.ts'
import { Courier, Customer, GiftArt, PaperRoll, ParcelArt, RubberStamp, Spool } from './art.tsx'
import type { Mood } from './art.tsx'
import {
  canChange, CHECKED_LABELS, clueFor, createOrders, CUSTOMERS, giftOf, GIFTS, isComplete, mismatches, nextStep,
  paperOf, PAPERS, ribbonOf, RIBBONS, stampOf, STAMPS, startGame, updateGame,
} from './model.ts'
import type { CheckedField, PostAction, Step } from './model.ts'
import './post.css'

type Reaction = { kind: 'happy' } | { kind: 'upset'; errors: CheckedField[] }

const TOOL_LABELS: Record<Step, string> = { gift: 'Geschenk', paper: 'Papier', ribbon: 'Schleife', name: 'Anhänger', stamp: 'Stempel' }
const THANKS = ['Genau so hab ich mir das gewünscht! Danke!', 'Juhu! Das ist perfekt!', 'Wie schön eingepackt! Danke schön!', 'Oh, das wird eine Freude! Tschüss!', 'Hurra! Frohe Weihnachten!']
const HAPPY_TIME = 1500

function Bell() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17h14l-1.6-2.2V11a5.4 5.4 0 0 0-10.8 0v3.8Z" fill="currentColor" /><path d="M10 19.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="2" fill="none" /><circle cx="12" cy="4.5" r="1.4" fill="currentColor" /></svg>
}

function Turn() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v5h-5" /></svg>
}

function Check() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
}

function PostHorn() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M6 20h22a8 8 0 0 1 0 16H18a5 5 0 0 1 0-10h9" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M28 20l14-9v24l-14-6Z" fill="currentColor" />
      <path d="M3 17v6" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function ToolIcon({ step }: { step: Step }) {
  if (step === 'gift') return <GiftArt gift="teddy" />
  if (step === 'paper') return <PaperRoll color="#c8443f" dark="#9b2f2d" />
  if (step === 'ribbon') return <Spool color="#efc65a" stripe="#c39232" />
  if (step === 'name') return <svg className="post-tool-art" viewBox="0 0 60 40" aria-hidden="true"><path d="M8 10h34l12 10-12 10H8Z" fill="#fbf3dd" stroke="#c8b08a" strokeWidth="2" /><circle cx="44" cy="20" r="2.4" fill="#c8b08a" /><path d="M14 20h20" stroke="#2b4a7a" strokeWidth="2.4" strokeLinecap="round" /></svg>
  return <RubberStamp label="Post" />
}

export default function PostGame({ day, savedState, saveState, completedBefore, onComplete }: MinigameProps) {
  const orders = useMemo(() => createOrders(day), [day])
  const [state, setState] = useState(() => startGame(savedState, orders, completedBefore))
  const [view, setView] = useState<'counter' | 'shelf'>('counter')
  const [chosenTool, setChosenTool] = useState<Step | null>(null)
  const [reaction, setReaction] = useState<Reaction | null>(null)
  const [showHelp, setShowHelp] = useState(false)
  // Der Wunschzettel liegt als Overlay obenauf, sobald jemand an den Schalter kommt – zuklappen spart Platz.
  const [letterOpen, setLetterOpen] = useState(() => !state.served)
  const letterRef = useRef<HTMLDivElement>(null)
  const letterClose = useRef<HTMLButtonElement>(null)
  const letterButton = useRef<HTMLButtonElement>(null)
  const drawerHeading = useRef<HTMLHeadingElement>(null)
  const shelfHeading = useRef<HTMLHeadingElement>(null)
  const save = useEffectEvent(saveState)
  useEffect(() => { save(state) }, [state])

  useEffect(() => {
    if (reaction?.kind !== 'happy') return
    const timeout = window.setTimeout(() => {
      setState((current) => updateGame(current, { type: 'serve' }, orders))
      setReaction(null)
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : HAPPY_TIME)
    return () => window.clearTimeout(timeout)
  }, [reaction, orders])

  useEffect(() => {
    if (!letterOpen) return
    letterRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    letterClose.current?.focus({ preventScroll: true })
  }, [letterOpen, state.orderIndex])

  const order = orders[state.orderIndex]
  const { parcel, served } = state
  const last = state.orderIndex === orders.length - 1
  const finished = served && last
  const tool = chosenTool && canChange(parcel, chosenTool) ? chosenTool : nextStep(parcel)
  const busy = reaction !== null || served
  const done = state.orderIndex + Number(served)
  const waiting = orders.slice(state.orderIndex + 1)
  const mood: Mood = reaction?.kind === 'happy' || served ? 'happy' : reaction?.kind === 'upset' ? 'upset' : 'waiting'
  const wrongLines = reaction?.kind === 'upset' ? reaction.errors.filter((field) => !clueFor(order, field).spoken) : []

  const act = (action: PostAction) => {
    setState((current) => updateGame(current, action, orders))
    setChosenTool(null)
  }
  const focusDrawer = () => requestAnimationFrame(() => drawerHeading.current?.focus({ preventScroll: true }))
  const turn = (to: 'counter' | 'shelf') => {
    setView(to)
    requestAnimationFrame(() => (to === 'shelf' ? shelfHeading.current : drawerHeading.current)?.focus({ preventScroll: true }))
  }
  const take = (gift: string) => {
    act({ type: 'take', gift })
    turn('counter')
  }
  const handOver = () => {
    if (busy || !isComplete(parcel)) return
    const errors = mismatches(parcel, order)
    setReaction(errors.length ? { kind: 'upset', errors } : { kind: 'happy' })
    // Steht der Fehler im Brief, kommt der Brief mit der roten Stelle gleich wieder hoch.
    if (errors.some((field) => !clueFor(order, field).spoken)) setLetterOpen(true)
  }
  const closeLetter = () => {
    setLetterOpen(false)
    requestAnimationFrame(() => letterButton.current?.focus({ preventScroll: true }))
  }
  const repack = () => {
    act({ type: 'unpack' })
    setReaction(null)
    focusDrawer()
  }
  const next = () => {
    act({ type: 'next-order' })
    setLetterOpen(true)
  }

  let speech = order.speech.text
  if (reaction?.kind === 'upset') {
    const clue = clueFor(order, reaction.errors[0])
    speech = clue.spoken ? `Hmm … ich hab doch gesagt: „${clue.text}“` : `Hmm … ${CHECKED_LABELS[reaction.errors[0]]} passt nicht. Guck mal, im Brief steht doch: „${clue.text}“`
  } else if (reaction?.kind === 'happy' || served) speech = THANKS[state.orderIndex % THANKS.length]
  if (finished) speech = 'Fünf Päckchen? Prima, die bringe ich heute Nacht noch zum Nordpol!'

  const toolDone = (step: Step) => parcel[step] !== null

  return (
    <div className="post" aria-label="Postschalter-Spiel">
      <header className="post__top">
        <div className="post__brand">
          <span className="post__horn"><PostHorn /></span>
          <div><span className="post__eyebrow">Weihnachtsstraße 18 · Schalter geöffnet</span><h3>Der Weihnachts-Postschalter</h3></div>
        </div>
        <div className="post__top-right">
          <div className="post__served" aria-label={`${done} von ${orders.length} bedient`}>
            {orders.map((entry, index) => <span key={index} data-done={index < done} title={entry.sender}>{index < done ? <Check /> : '✉'}</span>)}
          </div>
          <button type="button" className="post__help-button" aria-label="Spielanleitung" aria-expanded={showHelp} aria-controls="post-help" onClick={() => setShowHelp(!showHelp)}>?</button>
        </div>
      </header>

      {showHelp && <div id="post-help" className="post__help"><strong>So läuft’s am Schalter</strong><p>Lies den Wunschzettel genau – und hör zu, was die Kundschaft am Schalter noch sagt. Dreh dich zum Regal um und hol das richtige Geschenk. Dann einpacken, Schleife drum, den richtigen Namen auf den Anhänger und den Wohnort stempeln. Die Schleife darfst du dir aussuchen. Passt etwas nicht, zeigt dir die Kundschaft, wo es steht. Fünf zufriedene Kunden öffnen deine Überraschung.</p></div>}

      <div className="post-room" data-view={view}>
        <div className="post-room__flip">
          <section className="post-front" aria-label="Schalter" inert={view === 'shelf'}>
            <div className="post-hall">
              <div className="post-hall__sign" aria-hidden="true"><span>✦</span> POST <span>✦</span></div>
              <div className="post-hall__window" aria-hidden="true">
                <div className="post-hall__snow" />
                <div className="post-hall__street" />
                <div className="post-queue">
                  {waiting.map((entry, index) => <div key={entry.sender} className="post-queue__person" style={{ '--i': index } as CSSProperties}><Customer kind={entry.customer} mood="waiting" /></div>)}
                </div>
              </div>
              <div className="post-hall__lamp" aria-hidden="true" />
              <div className="post-booth" data-mood={mood} data-leaving={served && !finished}>
                <div className="post-booth__customer" key={finished ? 'courier' : state.orderIndex}>
                  {finished ? <Courier /> : <Customer kind={order.customer} mood={mood} />}
                </div>
                <div className="post-booth__glass" aria-hidden="true"><span>Schalter 1</span></div>
                <p className="post-bubble" role="status" data-tone={reaction?.kind ?? (served ? 'happy' : 'talk')} key={speech}>
                  <span className="visually-hidden">{finished ? 'Der Postbote' : `${order.sender}, ${CUSTOMERS[order.customer].label},`} sagt: </span>{speech}
                </p>
              </div>
            </div>

            <div className="post-counter">
              <div className="post-mat">
                <div className="post-mat__pad" data-empty={!parcel.gift} data-happy={reaction?.kind === 'happy'} data-upset={reaction?.kind === 'upset'}>
                  {!served && (
                    <button ref={letterButton} type="button" className="post-letter-card" aria-label={`Wunschzettel von ${order.sender} lesen`} aria-haspopup="dialog" data-wrong={wrongLines.length > 0} onClick={() => setLetterOpen(true)}>
                      <span aria-hidden="true"><i /><i /><i /><i /></span>
                      <strong>Wunschzettel</strong>
                    </button>
                  )}
                  {served ? <span className="post-mat__gone">Unterwegs zum Nordpol ✦</span> : <ParcelArt parcel={parcel} gift={parcel.gift} />}
                  {!parcel.gift && !served && <span className="post-mat__hint">Hier kommt das Päckchen hin</span>}
                </div>
                <p className="visually-hidden" aria-live="polite">
                  {parcel.gift ? `Päckchen: ${giftOf(parcel.gift)?.label}${parcel.paper ? `, in ${paperOf(parcel.paper)?.label}` : ''}${parcel.ribbon ? `, Schleife ${ribbonOf(parcel.ribbon)?.label}` : ''}${parcel.name ? `, Anhänger ${parcel.name}` : ''}${parcel.stamp ? `, Stempel ${stampOf(parcel.stamp)?.label}` : ''}.` : ''}
                </p>
              </div>

              <nav className="post-tools" aria-label="Werkzeuge auf der Theke">
                {(['gift', 'paper', 'ribbon', 'name', 'stamp'] as Step[]).map((step) => (
                  <button
                    type="button"
                    key={step}
                    className="post-tool"
                    aria-pressed={tool === step && !busy}
                    data-done={toolDone(step)}
                    disabled={busy || !canChange(parcel, step)}
                    onClick={() => { setChosenTool(step); if (step === 'gift') turn('shelf'); else focusDrawer() }}
                  >
                    <ToolIcon step={step} />
                    <span>{TOOL_LABELS[step]}</span>
                    {toolDone(step) && <i><Check /></i>}
                  </button>
                ))}
              </nav>
            </div>
          </section>

          <section className="post-shelf" aria-label="Geschenkregal" inert={view === 'counter'}>
            <div className="post-shelf__head">
              <h4 ref={shelfHeading} tabIndex={-1}>Das Geschenkregal</h4>
              <button type="button" className="post-button post-button--ghost" onClick={() => turn('counter')}><Turn /> Zurück zur Theke</button>
            </div>
            <div className="post-shelf__grid">
              {GIFTS.map((gift) => (
                <button type="button" key={gift.value} className="post-shelf__slot" aria-pressed={parcel.gift === gift.value} onClick={() => take(gift.value)}>
                  <GiftArt gift={gift.value} />
                  <span>{gift.label}</span>
                </button>
              ))}
            </div>
            <p className="post-shelf__note">Lies noch mal nach: <em>{clueFor(order, 'gift').text}</em></p>
          </section>
        </div>
      </div>

      <section className="post-drawer" aria-label="Schublade">
        {finished ? (
          <div className="post-drawer__done">
            <div><span className="post__eyebrow">Feierabend am Schalter</span><h4 ref={drawerHeading} tabIndex={-1}>Fünf Päckchen, fünfmal Freude!</h4><p>Der Postbote holt den Sack ab – und für dich liegt auch noch etwas bereit.</p></div>
            <button type="button" className="post-button post-button--primary" onClick={onComplete}>Überraschung öffnen</button>
          </div>
        ) : served ? (
          <div className="post-drawer__done">
            <div><span className="post__eyebrow">{done} von {orders.length} bedient</span><h4 ref={drawerHeading} tabIndex={-1}>{order.sender} ist glücklich!</h4><p>Draußen wartet schon die nächste Kundschaft.</p></div>
            <button type="button" className="post-button post-button--primary" onClick={next}><Bell /> Nächste, bitte!</button>
          </div>
        ) : reaction?.kind === 'upset' ? (
          <div className="post-drawer__done" data-tone="upset">
            <div><span className="post__eyebrow">Das passt noch nicht</span><h4 ref={drawerHeading} tabIndex={-1}>{reaction.errors.map((field) => CHECKED_LABELS[field]).join(', ')} {reaction.errors.length === 1 ? 'stimmt' : 'stimmen'} nicht</h4><p>Lies den Brief noch einmal – die rote Stelle hilft dir.</p></div>
            <button type="button" className="post-button post-button--primary" onClick={repack}>Auspacken und neu packen</button>
          </div>
        ) : reaction?.kind === 'happy' ? (
          <div className="post-drawer__done"><div><span className="post__eyebrow">Übergeben</span><h4 ref={drawerHeading} tabIndex={-1}>Alles richtig!</h4></div></div>
        ) : (
          <>
            <div className="post-drawer__head">
              <h4 ref={drawerHeading} tabIndex={-1}>
                {tool === 'gift' ? 'Was wünscht sich die Kundschaft?' : tool === 'paper' ? 'Welches Geschenkpapier?' : tool === 'ribbon' ? 'Welche Schleife? Such dir eine aus!' : tool === 'name' ? 'Wer bekommt das Päckchen?' : tool === 'stamp' ? 'Wohin geht die Reise?' : 'Fertig gepackt!'}
              </h4>
              {parcel.gift && <button type="button" className="post-button post-button--ghost" onClick={repack}>Auspacken</button>}
            </div>
            {tool === 'gift' && (view === 'shelf'
              ? <div className="post-drawer__row"><p>Tippe im Regal auf das passende Geschenk.</p></div>
              : <div className="post-drawer__row"><p>Das Geschenk holst du aus dem Regal hinter dir.</p><button type="button" className="post-button post-button--primary" onClick={() => turn('shelf')}><Turn /> Zum Regal umdrehen</button></div>)}
            {tool === 'paper' && <div className="post-options" role="group" aria-label="Geschenkpapier">{PAPERS.map((paper) => <button type="button" key={paper.value} className="post-option" aria-pressed={parcel.paper === paper.value} onClick={() => act({ type: 'wrap', paper: paper.value })}><PaperRoll color={paper.color} dark={paper.dark} /><span>{paper.label}</span></button>)}</div>}
            {tool === 'ribbon' && <div className="post-options" role="group" aria-label="Schleife">{RIBBONS.map((ribbon) => <button type="button" key={ribbon.value} className="post-option" aria-pressed={parcel.ribbon === ribbon.value} onClick={() => act({ type: 'tie', ribbon: ribbon.value })}><Spool color={ribbon.color} stripe={ribbon.stripe} /><span>{ribbon.label}</span></button>)}</div>}
            {tool === 'name' && <div className="post-options" role="group" aria-label="Name auf dem Anhänger">{order.names.map((name) => <button type="button" key={name} className="post-option post-option--tag" aria-pressed={parcel.name === name} onClick={() => act({ type: 'label', name })}><span className="post-tag">{name}</span></button>)}</div>}
            {tool === 'stamp' && <div className="post-options" role="group" aria-label="Stempel">{STAMPS.map((stamp) => <button type="button" key={stamp.value} className="post-option" aria-pressed={parcel.stamp === stamp.value} onClick={() => act({ type: 'stamp', stamp: stamp.value })}><RubberStamp label={stamp.label} /><span>{stamp.label}</span></button>)}</div>}
            {tool === null && <div className="post-drawer__row"><p>Alles drauf? Dann ab über die Theke damit.</p><button type="button" className="post-button post-button--primary" onClick={handOver}><Bell /> Päckchen übergeben</button></div>}
          </>
        )}
      </section>
      {letterOpen && !served && (
        <div className="post-letter-overlay" role="dialog" aria-modal="true" aria-label={`Wunschzettel von ${order.sender}`} onKeyDown={(event) => { if (event.key === 'Escape') closeLetter() }} onClick={(event) => { if (event.target === event.currentTarget) closeLetter() }}>
          <div ref={letterRef} className="post-letter-sheet">
            <p className="post-letter-sheet__speech" data-tone={reaction?.kind ?? 'talk'}><strong>{order.sender} sagt:</strong> {speech}</p>
            <article className="post-letter" key={`letter-${state.orderIndex}`}>
              <span className="post-letter__stamp" aria-hidden="true">✦</span>
              {order.letter.map((line, index) => (
                <p key={index} data-wrong={line.field !== undefined && wrongLines.includes(line.field as CheckedField)} data-sign={index === order.letter.length - 1}>{line.text}</p>
              ))}
            </article>
            <button ref={letterClose} type="button" className="post-button post-button--primary" onClick={closeLetter}><Check /> Gelesen</button>
          </div>
        </div>
      )}
    </div>
  )
}
