import { useEffect, useRef, useState } from 'react'
import { fetchSummary } from '../api/client.ts'
import { LiveBoard, ownCounts } from '../lib/boardStats.ts'
import { TOTAL_DAYS } from '../lib/calendar.ts'
import { adventCandles } from '../lib/advent.ts'
import { isDevPreview } from '../lib/devPreview.ts'
import { eveningMoonPhase } from '../lib/moon.ts'
import { boardWishes } from '../lib/wishes.ts'
import { BARBER_DAY, GATE_DAY, SKI_HOUSE_DAY, streetName, TREE_PLACE } from '../lib/places.ts'
import { finishedHaircut } from '../minigames/games/barber/model.ts'
import { artworkSvg, isComplete, restoreColoring } from '../minigames/games/coloring/artwork.ts'
import { isBuilt, restoreState as restoreGingerbread } from '../minigames/games/gingerbread/model.ts'
import { LAMP_COLORS } from '../minigames/games/lights/model.ts'
import { bestScore } from '../minigames/games/pinball/model.ts'
import { restoreState as restoreSnowflakes, windowSvg } from '../minigames/games/snowflake/model.ts'
import type { StreetScene } from '../scene/StreetScene.ts'
import { arrived, attachScene, closeHouse, dismissHint, exchangeSquirrels, hitSquirrel, purchase, loadWishes, openWishBoard, openWishWriter, selectHouse } from '../state/flow.ts'
import { highlightedDay, houseStatus, isGateOpen, useStore } from '../state/store.ts'
import type { AppState } from '../state/store.ts'

// Die 3D-Szene (samt three.js) ist der dickste Brocken der App. Sie wird parallel
// nachgeladen, damit Titel und Bedienelemente sofort erscheinen.
/** Das Haus, aus dessen Fenster der Wichtel ertappt wurde (Spiel „Eingeschneit!“). */
const ELF_DAY = 9
/** So oft holt die Anzeigetafel am Baum die Zahlen der anderen Straßen (der Server rechnet sie alle 20 s neu). */
const BOARD_REFRESH_MS = 30_000
/** Spuren im Schnee: Das Rentier aus dem Punktebild zieht in den Giebel. */
const REINDEER_DAY = 2
/** Weihnachtsbäckerei: Hinter den Fenstern läuft danach das Kuchenband. */
const BAKERY_DAY = 1
/** Malstunde: Das fertige Bild kommt auf die Staffelei. */
const EASEL_DAY = 4
/** Mondstaub-Mann: Danach steht er auf dem Mond am Himmel. */
const MOON_DAY = 5
/** Schneeballschlacht: Danach lassen sich auf der Straße Eichhörnchen abwerfen. */
const SQUIRREL_DAY = 6
/** Lebkuchenhaus: Das fertige Haus steht danach im Fenster. */
const GINGER_DAY = 7
/** Lichterketten-Schlamassel: Danach leuchten alle Lichterketten, die entwirrte hängt an Haus 3. */
const LIGHTS_DAY = 3
/** Holz hacken: Danach brennt in Haus 10 der Kamin, und der Schornstein spuckt Flammen. */
const FIREWOOD_DAY = 10
/** Santa Bibber: Danach fliegt der Weihnachtsmann bei jedem Blick zum Baum vorbei. */
const SANTA_DAY = 11
/** Durch den Schornstein: Danach sitzt die Katze auf dem Balkon von Haus 12. */
const CHIMNEY_DAY = 12
const TETRIS_DAY = 23
/** Glühwein-Fieber: Danach steht der Glühweinstand auf dem Gehweg vor Haus 13. */
const GLUEHWEIN_DAY = 13
/** Weihnachtskugelball: Danach lässt sich auf der Straße der Korb antippen – die Scherben bleiben liegen. */
const HOOP_DAY = 14
/** Plätzchen-Hüpfer: Danach hüpft Santa hinter den oberen Fenstern von Haus 15. */
const JUMP_DAY = 15
/** Rentiere gesucht!: Danach streifen Rudolph und die fünf gefundenen Rentiere über die Wiese gegenüber. */
const MEADOW_REINDEER_DAY = 16
/** Schneeflocken-Schnitt: Danach kleben die selbst geschnittenen Flocken im Fenster von Haus 19. */
const SNOWFLAKE_DAY = 19
/** Frostflipper: Danach steht das Gerät als kleiner Automat vor Haus 21 und zeigt den Rekord. */
const PINBALL_DAY = 21
/** Schneekugel: Danach steht die Kugel im Fenster von Haus 22 – antippen und schütteln. */
const SNOWGLOBE_DAY = 22
/** Nach Stollen-Bergbau steht ein angeschnittener Stollen im Fenster von Haus 17. */
const STOLLEN_DAY = 17
/** Weihnachts-Postschalter: Danach nimmt der Briefkasten davor eigene Wunschzettel an. */
const POST_DAY = 18
/** So oft holt das Wunschbrett die freigegebenen Zettel (der Server rechnet sie alle 20 s neu). */
const WISHES_REFRESH_MS = 60_000

const sceneModule = import('../scene/StreetScene.ts')

/**
 * Wurde das Spiel dieses Hauses eben gelöst – drinnen, gerade jetzt? Nur dann gibt es nach der
 * Rückkehr auf die Straße den großen Auftritt. Ein Wechsel des Status allein genügt nicht: Beim
 * Öffnen der App steht der Modus („nur digital“) erst fest, wenn der Server antwortet – bis dahin
 * gelten bereits gelöste Häuser ohne Schlüssel als „available“, danach als „completed“.
 */
function solvedJustNow(state: AppState, previous: AppState | null, day: number): boolean {
  return state.insideDay === day && Boolean(state.progress.completed[day]) && !previous?.progress.completed[day]
}

/** Hält die Szene mit dem Zustand der App im Gleichschritt. Liefert die Funktion zum Abmelden. */
function syncScene(scene: StreetScene): () => void {
  const apply = (state: AppState, previous: AppState | null) => {
    if (state.progress.names !== previous?.progress.names) scene.setAnimalNames(state.progress.names)
    if (state.progress.shop !== previous?.progress.shop || state.progress.squirrels !== previous?.progress.squirrels) {
      scene.setShop(state.progress.shop, state.progress.squirrels)
    }
    if (
      state.unlockedDays !== previous?.unlockedDays ||
      state.progress !== previous?.progress ||
      // Der Modus kommt erst mit dem Kalender vom Server – „nur digital“ braucht keine Schlüssel.
      state.mode !== previous?.mode ||
      state.festiveLights !== previous?.festiveLights
    ) {
      const marked = highlightedDay(state)
      scene.setHouseStates(
        Array.from({ length: TOTAL_DAYS }, (_, index) => ({
          awake: houseStatus(state, index + 1) !== 'locked',
          opened: ['unlocked', 'completed'].includes(houseStatus(state, index + 1)),
          marked: index + 1 === marked,
        })),
      )
      // Ist das letzte Rätsel gelöst, steht das Tor offen – der Weg zum Baum ist frei.
      // Erst der goldene Schlüssel öffnet es (nach der Nussknacker-Wache, auf der Straße).
      scene.setGateOpen(isGateOpen(state))
      // Am 24. wartet davor eine lange Schlange hungriger Eichhörnchen – bis das Tor aufgeht und sie hineinstürmen.
      scene.setSquirrelQueue(state.unlockedDays >= GATE_DAY && !isGateOpen(state))
      // Easter Egg: Der ertappte Wichtel aus Haus 9 lugt danach hinter dessen Ecke hervor.
      scene.setPeekingElf(houseStatus(state, ELF_DAY) === 'completed' ? ELF_DAY : null)
      // Bis „Eingeschneit!“ gelöst ist, sind die Fenster von Haus 9 vereist und zugeschneit.
      scene.setFrostedWindows(houseStatus(state, ELF_DAY) === 'completed' ? null : ELF_DAY)
      // Rentier aus Haus 2 im Giebel, Kuchen-Förderband hinter den Fenstern von Haus 1.
      scene.setGableReindeer(houseStatus(state, REINDEER_DAY) === 'completed' ? REINDEER_DAY : null)
      scene.setCakeConveyor(houseStatus(state, BAKERY_DAY) === 'completed' ? BAKERY_DAY : null)
      // Das selbst ausgemalte Rentier steht auf einer Staffelei vor Haus 4.
      const painted = restoreColoring(state.progress.games[EASEL_DAY])
      scene.setEasel(
        houseStatus(state, EASEL_DAY) === 'completed' && isComplete(painted) ? EASEL_DAY : null,
        isComplete(painted) ? artworkSvg(painted) : null,
      )
      // Der Mondstaub-Mann aus Haus 5 steht danach oben auf dem Mond.
      scene.setMoonSnowman(houseStatus(state, MOON_DAY) === 'completed')
      // Nach der Schneeballschlacht tauchen immer wieder Eichhörnchen auf der Straße auf.
      scene.setSquirrels(houseStatus(state, SQUIRREL_DAY) === 'completed')
      // Das selbst verzierte Lebkuchenhaus steht im mittleren Fenster von Haus 7.
      const ginger = restoreGingerbread(state.progress.games[GINGER_DAY])
      scene.setGingerbreadHouse(
        houseStatus(state, GINGER_DAY) === 'completed' && isBuilt(ginger.placed) ? GINGER_DAY : null,
        { icing: ginger.icing, candies: ginger.candies },
      )
      scene.setSkiHalfpipe(houseStatus(state, SKI_HOUSE_DAY) === 'completed')
      scene.setSnowGlobe(houseStatus(state, SNOWGLOBE_DAY) === 'completed' ? SNOWGLOBE_DAY : null)
      scene.setStollenWindow(houseStatus(state, STOLLEN_DAY) === 'completed' ? STOLLEN_DAY : null)
      // Vor Haus 18 steht immer der Briefkasten – nach dem Postschalter nimmt er Wunschzettel an.
      scene.setMailbox(POST_DAY, houseStatus(state, POST_DAY) === 'completed')
      // Die drei Papierflocken aus Haus 19 kleben an dessen Fensterscheibe.
      const snowflakes = houseStatus(state, SNOWFLAKE_DAY) === 'completed'
        ? restoreSnowflakes(state.progress.games[SNOWFLAKE_DAY]).flakes
        : []
      scene.setPaperSnowflakes(
        snowflakes.some(Boolean) ? SNOWFLAKE_DAY : null,
        snowflakes.some(Boolean) ? windowSvg(snowflakes) : null,
      )
      // Erst nach dem Lichterketten-Schlamassel leuchten überall in der Straße Lichterketten.
      // Wurde es eben gelöst, gehen sie nach der Rückkehr auf die Straße Haus für Haus an.
      // Beim Einrichten (festiveLights) brennen sie von Anfang an – ohne den großen Auftritt.
      const lightsSolved = houseStatus(state, LIGHTS_DAY) === 'completed'
      const lightsOn = state.festiveLights || lightsSolved
      const justSolved = lightsSolved && solvedJustNow(state, previous, LIGHTS_DAY)
      if (justSolved && !state.festiveLights) scene.prepareLightsReveal()
      else scene.setStringLights(lightsOn)
      scene.setLightChain(houseStatus(state, LIGHTS_DAY) === 'completed' ? LIGHTS_DAY : null, LAMP_COLORS)
      scene.setGluehweinStand(houseStatus(state, GLUEHWEIN_DAY) === 'completed' ? GLUEHWEIN_DAY : null)
      // Den Korb schraubt erst das Spiel von Haus 14 an: Er hängt, sobald das Haus aufgeschlossen ist.
      scene.setGarageHoop(['unlocked', 'completed'].includes(houseStatus(state, HOOP_DAY)))
      scene.setHoopShot(houseStatus(state, HOOP_DAY) === 'completed')
      scene.setMeadowReindeer(houseStatus(state, MEADOW_REINDEER_DAY) === 'completed' ? MEADOW_REINDEER_DAY : null)
      scene.setSantaWindows(houseStatus(state, JUMP_DAY) === 'completed' ? JUMP_DAY : null)
      scene.setFireplace(houseStatus(state, FIREWOOD_DAY) === 'completed' ? FIREWOOD_DAY : null)
      scene.setSantaFlyby(houseStatus(state, SANTA_DAY) === 'completed')
      scene.setBalconyCat(houseStatus(state, CHIMNEY_DAY) === 'completed' ? CHIMNEY_DAY : null)
      // Nach Geschenke-Tetris stapeln sich vor allen Haustüren Geschenke.
      // Eben erst gelöst? Dann fallen sie nach der Rückkehr vom Himmel.
      const presentsOn = houseStatus(state, TETRIS_DAY) === 'completed'
      if (presentsOn && solvedJustNow(state, previous, TETRIS_DAY)) scene.preparePresentDrop()
      scene.setPresentStacks(presentsOn)
      // Auf dem Weihnachtsmarkt hinter dem Tor feiern alle mit, denen man unterwegs geholfen hat.
      scene.setMarketGuests(
        Array.from({ length: TOTAL_DAYS }, (_, index) => index + 1).filter((day) => houseStatus(state, day) === 'completed'),
      )
      // Barber Klaus: Santa trägt auf dem Markt die zuletzt fertig gemachte Frisur, vor Haus 20
      // dreht sich eine Barbierstange. Beides ändert sich nur, wenn sich der Code ändert.
      const barberDone = houseStatus(state, BARBER_DAY) === 'completed'
      scene.setSantaHaircut(barberDone ? finishedHaircut(state.progress.games[BARBER_DAY]) : null)
      scene.setBarberPole(barberDone ? BARBER_DAY : null)
      // Der Frostflipper zog erst nach dem 21. ein: Wer Haus 21 vorher besucht hat, fand nur den
      // Platzhalter, und das Haus gilt als gelöst. Deshalb zählt hier, ob schon geflippert wurde.
      const pinballBest = bestScore(state.progress.games[PINBALL_DAY])
      const pinballStatus = houseStatus(state, PINBALL_DAY)
      scene.setOpeningBanner(pinballStatus !== 'locked' && pinballBest === 0 ? PINBALL_DAY : null)
      scene.setPinballMachine(pinballStatus === 'completed' && pinballBest > 0 ? PINBALL_DAY : null, pinballBest)
    }
    // Wer noch keinen Wunschzettel eingeworfen hat, sieht über dem Briefkasten ein rotes Ausrufezeichen.
    // Erst wenn der Server die eigenen Zettel geliefert hat – sonst blitzt es bei allen kurz auf.
    scene.setMailboxAlert(state.wishes.loaded && state.wishes.own.length === 0 && houseStatus(state, POST_DAY) !== 'locked')
    // Das Schild am Sockel der Schneekugel trägt den Namen der beschenkten Person.
    if (state.calendar?.recipientName !== previous?.calendar?.recipientName || !previous) {
      scene.setSnowGlobeLabel(streetName(state.calendar?.recipientName))
    }
    if (state.selfies !== previous?.selfies) {
      for (let day = 1; day <= TOTAL_DAYS; day++) scene.setSelfie(day, state.selfies[day] ?? null)
    }
    // Der Mond zeigt die echte Phase am Abend des heutigen Tages.
    if (state.today !== previous?.today || state.moonDate !== previous?.moonDate) {
      scene.setMoonPhase(eveningMoonPhase(state.moonDate ?? state.today))
      // Adventskerzen nach Datum – in der Dev-Vorschau nach dem gewählten Tag.
      scene.setAdventCandles(adventCandles(state.moonDate ?? state.today))
    }
    if (state.snow !== previous?.snow) scene.setSnowAmount((state.snow?.probability ?? 0) / 100)
    // Wem die Straße gehört, steht auch auf dem Schild am Anfang: „Mias“ über „Weihnachtsstraße“.
    const owner = (state.signName ?? state.calendar?.recipientName ?? '').trim()
    const previousOwner = previous ? (previous.signName ?? previous.calendar?.recipientName ?? '').trim() : null
    if (owner !== previousOwner) scene.setSignOwner(owner ? `${owner}s` : null)
  }
  apply(useStore.getState(), null)
  return useStore.subscribe(apply)
}

/** Ladetexte, die während des Aufbaus der Straße nacheinander erscheinen. */
const LOADING_TEXTS = [
  'Die Straße wird geschmückt …',
  'Die Eichhörnchen werden gefüttert …',
  'Die Lichter werden angeknipst …',
  'Die Rentiere werden gestreichelt …',
  'Die Geschenke werden verpackt …',
  'Der Schnee wird verteilt …',
  'Der Kakao wird gekocht …',
  'Die Kekse werden gebacken …',
]
/** Wie lange ein Ladetext stehen bleibt, bevor der nächste kommt. */
const LOADING_TEXT_INTERVAL_MS = 2200
/** Mindestdauer, in der der Ladetext auch nach dem Laden der Straße sichtbar bleibt. */
const LOADING_MIN_DURATION_MS = 1500

/** Die Leinwand mit der 3D-Straße. */
export function StreetCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const failed = useStore((state) => state.sceneFailed)
  const [loadingIndex, setLoadingIndex] = useState(() => Math.floor(Math.random() * LOADING_TEXTS.length))
  const [minLoadingTimeElapsed, setMinLoadingTimeElapsed] = useState(false)
  const revealed = ready && minLoadingTimeElapsed
  const showLoading = !failed && !revealed

  useEffect(() => {
    const timer = window.setTimeout(() => setMinLoadingTimeElapsed(true), LOADING_MIN_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!showLoading) return
    const timer = window.setInterval(() => {
      setLoadingIndex((index) => (index + 1) % LOADING_TEXTS.length)
    }, LOADING_TEXT_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [showLoading])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let shutDown: (() => void) | undefined

    sceneModule
      .then(({ StreetScene }) => {
        if (cancelled) return
        const scene = new StreetScene({
          canvas,
          onHouseTap: selectHouse,
          onBackgroundTap: closeHouse,
          onPlaceChange: (place) => useStore.setState({ place }),
          onLookChange: (look) => useStore.setState({ look }),
          onInteract: dismissHint,
          onSquirrelHit: hitSquirrel,
          onInspectChange: (inspect) =>
            useStore.setState({
              inspecting: inspect?.label ?? null,
              inspectSpeech: inspect?.speech ?? false,
              inspectNameKey: inspect?.nameKey ?? null,
              inspectActions: inspect?.actions ?? [],
            }),
          onMarketViewChange: (marketTowardTree) => useStore.setState({ marketTowardTree }),
          onMarketSpotChange: (marketSpot) =>
            useStore.setState((state) => ({ marketSpot, marketStrolled: state.marketStrolled || marketSpot !== null })),
          onWriteWish: openWishWriter,
          onReadWishes: openWishBoard,
          onBuy: purchase,
          onExchange: exchangeSquirrels,
        })

        // Start vor dem Haus von heute – oder vor dem, dessen QR-Code gerade gescannt wurde.
        const { pendingToken, unlockedDays, focusedDay, insideDay, place, welcome } = useStore.getState()
        // Erster Besuch: Die Fahrt aus dem Wald endet vor Haus 1, am Anfang der Straße.
        const startDay = (welcome === 'arriving' ? 1 : null) ?? pendingToken?.day ?? focusedDay ?? insideDay
          ?? (place === TREE_PLACE ? GATE_DAY : place)
          ?? Math.min(Math.max(unlockedDays, 1), TOTAL_DAYS)
        scene.goToHouse(startDay, true)
        const unsubscribe = syncScene(scene)
        attachScene(scene)
        if (pendingToken) selectHouse(pendingToken.day)
        else if (focusedDay !== null) scene.focusHouse(focusedDay)
        if (place === TREE_PLACE) scene.goToTree()
        if (insideDay !== null) scene.setPaused(true)
        // Anzeigetafel am Baum: Gesamtzahlen aller Straßen. Eigene Treffer zählen sofort mit,
        // die der anderen kommen mit dem nächsten Abruf (solange die Seite sichtbar ist).
        const board = new LiveBoard()
        const loadBoard = () => {
          if (document.visibilityState === 'hidden') return
          fetchSummary()
            .then((summary) => {
              if (!cancelled) scene.setBoardStats(board.fromServer(summary, ownCounts(useStore.getState().progress)))
            })
            .catch(() => undefined)
        }
        loadBoard()
        const boardTimer = window.setInterval(loadBoard, BOARD_REFRESH_MS)
        document.addEventListener('visibilitychange', loadBoard)
        const unsubscribeBoard = useStore.subscribe((state, previous) => {
          if (state.progress === previous.progress) return
          const totals = board.fromOwn(ownCounts(state.progress))
          if (totals) scene.setBoardStats(totals)
        })
        // Wunschzettel: eigene im Briefkasten, alle (freigegebenen) am Wunschbrett auf dem Markt.
        const showWishes = ({ wishes }: AppState) => {
          const list = boardWishes(wishes.own, wishes.shared)
          scene.setWishes(list, list.length)
          scene.setMailboxPosts(wishes.own.length, wishes.limit)
        }
        showWishes(useStore.getState())
        const unsubscribeWishes = useStore.subscribe((state, previous) => {
          if (state.wishes !== previous.wishes) showWishes(state)
        })
        const refreshWishes = () => {
          if (document.visibilityState !== 'hidden') void loadWishes()
        }
        refreshWishes()
        const wishTimer = window.setInterval(refreshWishes, WISHES_REFRESH_MS)
        if (welcome === 'arriving') {
          // Wer weniger Bewegung möchte, bekommt die Begrüßung ohne die Fahrt aus dem Wald.
          const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          if (calm) arrived()
          else void scene.arrive().then(arrived)
        }
        // Nur in der Entwicklung: Zugriff auf Szene und Zustand aus der Browser-Konsole.
        if (import.meta.env.DEV || isDevPreview()) Object.assign(window, { __street: scene, __store: useStore })

        shutDown = () => {
          window.clearInterval(boardTimer)
          window.clearInterval(wishTimer)
          unsubscribeWishes()
          document.removeEventListener('visibilitychange', loadBoard)
          unsubscribeBoard()
          unsubscribe()
          attachScene(null)
          scene.dispose()
        }
        setReady(true)
      })
      .catch((error: unknown) => {
        // Kein WebGL oder die Szene ließ sich nicht laden – die App bleibt über die Leiste bedienbar.
        console.error('Die 3D-Straße konnte nicht gestartet werden:', error)
        if (!cancelled) useStore.setState({ sceneFailed: true })
      })

    return () => {
      cancelled = true
      shutDown?.()
    }
  }, [])

  return (
    <>
      <canvas
        ref={canvasRef}
        className="street"
        data-ready={revealed}
        role="img"
        aria-label="Verschneite Weihnachtsstraße mit geschmückten Häusern und dem Tor zum Weihnachtsbaum"
      />
      {showLoading && (
        <p className="street__loading" role="status">
          {LOADING_TEXTS[loadingIndex]}
        </p>
      )}
    </>
  )
}
