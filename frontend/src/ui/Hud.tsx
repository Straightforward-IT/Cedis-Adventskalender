import { useState } from 'react'
import type { CSSProperties } from 'react'
import { TOTAL_DAYS, formatDay, sleepsUntil } from '../lib/calendar.ts'
import { GATE_DAY, TREE_PLACE, isGate, placeName, placeTitle } from '../lib/places.ts'
import { nameAnimal, runInspectAction, stopInspecting, toggleLook, toggleMarketView, visitHouse, visitTree } from '../state/flow.ts'
import type { InspectButton } from '../scene/market.ts'
import { coinsOf, exchangeable } from '../lib/shop.ts'
import { MAX_ANIMAL_NAME } from '../lib/storage.ts'
import { houseStatus, isGateOpen, useStore } from '../state/store.ts'
import type { HouseStatus } from '../state/store.ts'
import { SnowOMeter } from './SnowOMeter.tsx'
import { SquirrelHead } from './SquirrelHead.tsx'
import { IconArrows, IconCoin, IconGift, IconHouses, IconStar, IconTree } from './icons.tsx'

const DAYS = Array.from({ length: TOTAL_DAYS }, (_, index) => index + 1)

const STATUS_LABELS: Record<HouseStatus, string> = {
  locked: 'noch verschlossen',
  available: 'wartet auf seinen Schlüssel',
  unlocked: 'aufgeschlossen',
  completed: 'besucht',
}

function statusLabel(day: number, status: HouseStatus, gateOpen: boolean): string {
  if (isGate(day) && status === 'completed') return gateOpen ? 'steht offen' : 'wartet auf den goldenen Schlüssel'
  return STATUS_LABELS[status]
}

/** Ist heute einer der 24 Tage des Kalenders? Dann liefert das den Tag, sonst null. */
function adventDay(today: string, calendarYear: number): number | null {
  const [year, month, day] = today.split('-').map(Number)
  return year === calendarYear && month === 12 && day <= TOTAL_DAYS ? day : null
}

function subtitle(today: string, calendarYear: number, unlockedDays: number): string {
  if (!today) return ''
  if (unlockedDays === 0) {
    const sleeps = sleepsUntil(1, today, calendarYear)
    return sleeps === 1 ? 'Morgen öffnet das erste Haus' : `Noch ${sleeps}-mal schlafen`
  }
  const day = adventDay(today, calendarYear)
  return day === null ? 'Frohe Weihnachten!' : `Heute ist der ${formatDay(day)}`
}

/** 24 Punkte – 23 Häuser und als Stern das Tor. Zeigt den Fortschritt und wo man gerade steht. */
function ProgressStrip() {
  const unlockedDays = useStore((state) => state.unlockedDays)
  const progress = useStore((state) => state.progress)
  const mode = useStore((state) => state.mode)
  const place = useStore((state) => state.place)

  const gateOpen = isGateOpen({ unlockedDays, progress, mode })
  const atMarket = place === TREE_PLACE

  return (
    <nav className="strip" aria-label="Häuser und Tor der Weihnachtsstraße">
      <div className="strip__street">
      {DAYS.map((day) => {
        const status = houseStatus({ unlockedDays, progress, mode }, day)
        const near = day === place
        return (
          <button
            key={day}
            type="button"
            className="strip__dot"
            data-status={status}
            data-near={near}
            data-gate={isGate(day) ? '' : undefined}
            aria-label={`${placeTitle(day)}, ${statusLabel(day, status, gateOpen)}`}
            aria-current={near ? 'location' : undefined}
            onClick={() => visitHouse(day)}
          >
            {near && <span className="strip__number">{day}</span>}
          </button>
        )
      })}
      </div>
      {/* Eigene Zone hinter dem Tor: der Weihnachtsmarkt rund um den Baum */}
      <button
        type="button"
        className="strip__market"
        data-near={atMarket}
        data-open={gateOpen}
        disabled={!gateOpen}
        aria-label={gateOpen ? 'Weihnachtsmarkt am Baum' : 'Weihnachtsmarkt – öffnet sich mit dem Tor'}
        aria-current={atMarket ? 'location' : undefined}
        onClick={visitTree}
      >
        <IconTree />
      </button>
    </nav>
  )
}

/** Nach der Schneeballschlacht: wie viele Eichhörnchen auf der Straße schon getroffen wurden. */
function SquirrelCount() {
  const count = useStore((state) => state.progress.squirrels)
  const unlocked = useStore((state) => Boolean(state.progress.completed[6]))
  if (!unlocked && count === 0) return null
  return (
    <div className="chip squirrels" role="status" aria-label={`${count} Eichhörnchen auf der Straße getroffen`}>
      <SquirrelHead className="squirrels__head" />
      <span key={count} className="squirrels__count">×{count}</span>
    </div>
  )
}

/** Münzen für den Weihnachtsmarkt. */
function Coins({ count }: { count: number }) {
  return (
    <div className="chip coins" role="status" aria-label={count === 1 ? 'Eine Münze' : `${count} Münzen`}>
      <IconCoin />
      <span key={count} className="squirrels__count">{count}</span>
    </div>
  )
}

/**
 * Was man hier kaufen kann. Reichen die Münzen nicht, bleibt der Knopf blass – und darunter steht,
 * wie man an neue kommt.
 */
function InspectShop({ actions, coins }: { actions: InspectButton[]; coins: number }) {
  const swatches = actions.filter((action) => action.swatch)
  const price = (value: number) => (
    <span className="price">
      <IconCoin />
      {value}
    </span>
  )
  return (
    <>
      {swatches.length > 0 && (
        <div className="chip swatches" role="group" aria-label="Kugel für den großen Baum">
          <span className="swatches__label">Kugel {price(swatches[0].price ?? 0)}</span>
          {swatches.map((action) => (
            <button
              key={action.id}
              type="button"
              className="swatch"
              style={{ '--swatch': action.swatch } as CSSProperties}
              aria-label={action.label}
              disabled={coins < (action.price ?? 0)}
              onClick={() => runInspectAction(action.id)}
            />
          ))}
        </div>
      )}
      {actions.filter((action) => !action.swatch).map((action) => (
        <button
          key={action.id}
          type="button"
          className="chip chip--action"
          disabled={coins < (action.price ?? 0)}
          onClick={() => runInspectAction(action.id)}
        >
          {action.label}
          {action.price !== undefined && price(action.price)}
        </button>
      ))}
    </>
  )
}

/**
 * Die Nahaufnahme, immer in derselben Ordnung: oben die Beschreibung, darunter die Aktionen –
 * bei Tieren das Namensschild (antippen zum Umbenennen), „Namen geben“ oder das Feld zum
 * Eintippen –, ganz unten „Zurück“.
 */
function InspectPanel({ label, nameKey, backLabel }: { label: string; nameKey: string | null; backLabel: string }) {
  const actions = useStore((state) => state.inspectActions)
  const speech = useStore((state) => state.inspectSpeech)
  const name = useStore((state) => (nameKey ? state.progress.names[nameKey] ?? '' : ''))
  const coins = useStore((state) => coinsOf(state.progress.shop))
  const shopping = actions.some((action) => action.price !== undefined)
  const short = shopping && actions.some((action) => (action.price ?? 0) > coins)
  const canExchange = useStore((state) => exchangeable(state.progress.shop, state.progress.squirrels) > 0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const startEditing = () => {
    setDraft(name)
    setEditing(true)
  }
  const save = () => {
    if (nameKey) nameAnimal(nameKey, draft)
    setEditing(false)
  }
  const giveName = nameKey !== null && !name && !editing
  const showName = nameKey !== null && Boolean(name) && !editing

  return (
    <div className="inspect" role="status">
      {/* Bezeichnung */}
      <span className="inspect__head">
        {speech ? <span className="inspect__speech">„{label}“</span> : <span className="inspect__label">{label}</span>}
        {shopping && <Coins count={coins} />}
      </span>

      {/* Aktionen */}
      {editing ? (
        <form
          className="inspect__name inspect__name--edit"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <span aria-hidden="true">🐾</span>
          <input
            autoFocus
            value={draft}
            maxLength={MAX_ANIMAL_NAME}
            placeholder="Name"
            aria-label="Name für das Tier"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setEditing(false)
            }}
          />
          <button type="submit" className="inspect__save">Fertig</button>
        </form>
      ) : (
        (actions.length > 0 || giveName || showName) && (
          <div className="inspect__actions">
            {showName && (
              <button type="button" className="inspect__name" onClick={startEditing} aria-label={`${name} – Namen ändern`}>
                <span aria-hidden="true">🐾</span> {name} <span className="inspect__edit" aria-hidden="true">✎</span>
              </button>
            )}
            <InspectShop actions={actions} coins={coins} />
            {giveName && (
              <button type="button" className="chip chip--action" onClick={startEditing}>
                <span aria-hidden="true">🐾</span> Namen geben
              </button>
            )}
          </div>
        )
      )}

      {short && (
        <span className="inspect__hint">
          {canExchange
            ? 'Tausch deine Eichhörnchen an der Wechselstube in Münzen.'
            : 'Zu wenig Münzen? Triff Eichhörnchen auf der Straße!'}
        </span>
      )}

      {/* Zurück */}
      <button type="button" className="chip" onClick={stopInspecting}>
        {backLabel}
      </button>
    </div>
  )
}

/** Alles, was über der Straße liegt: Titel, Schnee-o-Meter, Fortschritt und Blickwechsel. */
export function Hud() {
  const visible = useStore(
    (state) =>
      state.phase === 'street' &&
      state.focusedDay === null &&
      state.modal === null &&
      state.inspecting === null &&
      state.welcome === null,
  )
  const inspecting = useStore((state) => state.inspecting)
  const coins = useStore((state) => coinsOf(state.progress.shop))
  const inspectNameKey = useStore((state) => state.inspectNameKey)
  const today = useStore((state) => state.today)
  const calendarYear = useStore((state) => state.calendarYear)
  const unlockedDays = useStore((state) => state.unlockedDays)
  const hintSeen = useStore((state) => state.progress.hintSeen)
  const place = useStore((state) => state.place)
  const look = useStore((state) => state.look)
  const sceneFailed = useStore((state) => state.sceneFailed)
  const recipientName = useStore((state) => state.calendar?.recipientName ?? '')
  const greeting = useStore((state) => state.calendar?.greeting ?? '')
  // Der Gruß stand schon in der Begrüßung – nicht noch einmal über der Straße.
  const welcomeShown = useStore((state) => state.welcomeShown)
  const marketSpot = useStore((state) => state.marketSpot)
  const marketStrolled = useStore((state) => state.marketStrolled)
  const marketTowardTree = useStore((state) => state.marketTowardTree)
  const todaysHouse = adventDay(today, calendarYear) === null ? null : unlockedDays

  // Am Tor schaut die Kamera ohnehin zum Baum – dort dreht der Knopf den Blick zurück zur Straße.
  const atEnd = place !== null && place >= GATE_DAY
  const turned = atEnd ? look < 0 : look !== 0
  const towardsTree = atEnd ? turned : !turned

  return (
    <>
    {inspecting && (
      <InspectPanel
        key={`${inspecting}|${inspectNameKey ?? ''}`}
        label={inspecting}
        nameKey={inspectNameKey}
        backLabel={place === TREE_PLACE ? '← Zurück zum Markt' : '← Zurück zur Straße'}
      />
    )}
    <div className="hud" data-visible={visible} inert={!visible}>
      <header className="hud__top">
        <div className="hud__title">
          <h1>{recipientName ? `${recipientName}s Weihnachtsstraße` : 'Weihnachtsstraße'}</h1>
          <p>
            {place === TREE_PLACE
              ? (marketSpot ?? 'Frohe Weihnachten!')
              : subtitle(today, calendarYear, unlockedDays)}
          </p>
        </div>
        <div className="hud__chips">
          <SquirrelCount />
          {place === TREE_PLACE && <Coins count={coins} />}
          <SnowOMeter />
        </div>
      </header>

      {sceneFailed ? (
        <p className="hud__notice">
          Die Straße lässt sich gerade nicht in 3D zeigen. Über die Punkte unten erreichst du
          trotzdem jedes Haus und das Tor.
        </p>
      ) : place === TREE_PLACE && !marketStrolled && look === 0 ? (
        <p className="hud__hint">
          <IconArrows />
          Wische, um über den Markt zu bummeln
        </p>
      ) : (
        !hintSeen && (
          <>
            {greeting && !welcomeShown && <p className="hud__greeting">{greeting}</p>}
            <p className="hud__hint">
              <IconArrows />
              Wische, um die Straße entlangzugehen
            </p>
          </>
        )
      )}

      <footer className="hud__bottom">
        <div className="hud__row">
          {todaysHouse ? (
            <button type="button" className="chip" onClick={() => visitHouse(todaysHouse)}>
              <IconStar />
              <span>
                <span className="chip__wide">Heute: </span>
                {placeName(todaysHouse)}
              </span>
            </button>
          ) : (
            <span />
          )}
          {/* Wer selbst eine Straße verschenken möchte, kommt hier zum Einrichten (`?neu` verhindert die Umleitung zurück). */}
          <a className="chip chip--gift" href="/?neu" aria-label="Eine eigene Weihnachtsstraße verschenken">
            <IconGift />
            <span className="chip__label">Verschenken</span>
          </a>
          {!sceneFailed && place === TREE_PLACE ? (
            // Auf dem Markt: Blick zwischen Baum und Buden wechseln
            <button type="button" className="chip" aria-pressed={!marketTowardTree} onClick={toggleMarketView}>
              {marketTowardTree ? <IconHouses /> : <IconTree />}
              {marketTowardTree ? (
                <span>
                  Zu den Ständen<span className="chip__wide"> schauen</span>
                </span>
              ) : (
                <span>
                  Zum Baum<span className="chip__wide"> schauen</span>
                </span>
              )}
            </button>
          ) : !sceneFailed && (
            <button type="button" className="chip" aria-pressed={turned} onClick={toggleLook}>
              {towardsTree ? <IconTree /> : <IconHouses />}
              {towardsTree ? (
                <span>
                  Zum Baum<span className="chip__wide"> schauen</span>
                </span>
              ) : atEnd ? (
                'Zurückschauen'
              ) : (
                'Zu den Häusern'
              )}
            </button>
          )}
        </div>
        <ProgressStrip />
      </footer>
    </div>
    </>
  )
}
