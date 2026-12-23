import { ApiError, fetchCalendar, fetchOwnWishes, fetchSnow, fetchWishes, findDoor, postWish, setCalendarId, syncProgress, unlockHouse } from '../api/client.ts'
import type { SnowLocation, UnlockResult } from '../api/types.ts'
import {
  DEFAULT_CALENDAR_YEAR,
  TOTAL_DAYS,
  berlinToday,
  formatDay,
  unlockedDaysOn,
} from '../lib/calendar.ts'
import { BARBER_DAY, GATE_DAY, isGate, placeName, placeTitle } from '../lib/places.ts'
import { isDevPreview } from '../lib/devPreview.ts'
import { rememberCalendar, takePendingToken } from '../lib/route.ts'
import { giftedCalendars } from '../setup/myCalendars.ts'
import {
  loadProgress,
  loadSelfies,
  mergeProgress,
  parseProgress,
  saveProgress,
  storeSelfie,
  selectCalendarStorage,
  MAX_ANIMAL_NAME,
} from '../lib/storage.ts'
import { buy, exchangeAll } from '../lib/shop.ts'
import type { ShopItem } from '../lib/shop.ts'
import type { Progress } from '../lib/storage.ts'
import { extractToken, normalizeKey, parseDoorCode, parseToken } from '../lib/token.ts'
import type { DoorToken } from '../lib/token.ts'
import { keepFinished } from '../minigames/games/barber/model.ts'
import { minigameFor } from '../minigames/registry.ts'
import type { OverviewShot } from '../scene/cameraRig.ts'
import type { LookDirection, StreetScene } from '../scene/StreetScene.ts'
import { gateOpened, houseStatus, isGateOpen, useStore, withGateOpen } from './store.ts'

/*
 * Die Abläufe der App: laden, Haus auswählen, Schlüssel prüfen, Selfie,
 * eintreten und wieder gehen. Die Oberfläche ruft nur diese Funktionen auf.
 */

const { getState, setState } = useStore

/** Dauer der Lichtblende zurück auf die Straße (passt zur Überblendung `.light` in interior.css). */
const LEAVE_FADE_MS = 450
/** Spätestens dann ist das Tor auf – auch wenn die Schlüssel-Animation hängen bleibt. */
const GATE_KEY_TIMEOUT_MS = 9000
/** So lange bleibt die Karte des Tors weg, während es aufschwingt und die Eichhörnchen hineinstürmen. */
const GATE_RUSH_MS = 3200
const ENTER_TIMEOUT_MS = 5000
const SNOW_REFRESH_MS = 30 * 60_000

let scene: StreetScene | null = null

/** Die 3D-Szene meldet sich hier an, sobald sie steht (und mit null wieder ab). */
export function attachScene(next: StreetScene | null): void {
  scene = next
  if (next && pendingShot) applyShot(next, pendingShot)
}

/** Ein Kamerablick für die Einrichtung: vor ein Haus, nah an eine Tür, oder zum Baum. */
export interface CameraShot {
  day?: number
  /** Von schräg oben über die Straße oder von einem festen Platz aus, statt aus Augenhöhe. */
  view?: OverviewShot
  look?: LookDirection
  /** Nah an den Eingang dieses Hauses heran. */
  focus?: number
  /** Durchs (offene) Tor bis zum Weihnachtsbaum. */
  tree?: boolean
  /** Der Weihnachtsmann fliegt vorbei. */
  santa?: boolean
}

let pendingShot: CameraShot | null = null

function applyShot(target: StreetScene, shot: CameraShot): void {
  // Vom Luftblick zurück auf die Straße: Die Straßenansicht springt gleich ans Ziel, und der
  // Luftblick blendet langsam dorthin über – eine einzige ruhige Fahrt statt zwei Bewegungen.
  const landing = !shot.view && target.overviewActive
  target.overview(shot.view ?? null)
  if (shot.focus !== undefined) {
    target.focusHouse(shot.focus)
    return
  }
  target.focusHouse(null)
  if (shot.tree) target.goToTree()
  else if (shot.day !== undefined) target.goToHouse(shot.day, landing)
  target.look(shot.look ?? 0)
  if (shot.santa) target.flySanta()
}

/** Fährt die Kamera zu einem Blick – auch wenn die Szene noch lädt (dann sobald sie steht). */
export function frameShot(shot: CameraShot): void {
  pendingShot = shot
  if (scene) applyShot(scene, shot)
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function updateProgress(change: (progress: Progress) => Progress): void {
  const progress = change(getState().progress)
  setState({ progress })
  if (!isDevPreview()) {
    saveProgress(progress)
    scheduleSync()
  }
}

// ------------------------------------------------------------ Abgleich

/*
 * Der Fortschritt liegt lokal (sofort, auch offline) und auf dem Server (für andere Geräte).
 * Nach jeder Änderung wird kurz gewartet und dann der ganze Stand geschickt; der Server führt
 * ihn mit dem gespeicherten zusammen und schickt das Ergebnis zurück.
 */
const SYNC_DELAY_MS = 1200
const SYNC_RETRY_MS = 30_000
let syncTimer: ReturnType<typeof setTimeout> | undefined
let syncing = false
let syncAgain = false
let syncEnabled = false

function scheduleSync(delay = SYNC_DELAY_MS): void {
  if (!syncEnabled) return
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => void pushProgress(), delay)
}

async function pushProgress(): Promise<void> {
  if (syncing) {
    syncAgain = true
    return
  }
  syncing = true
  try {
    const remote = parseProgress(await syncProgress(getState().progress))
    // Während der Anfrage kann sich lokal etwas getan haben – das bleibt erhalten.
    const current = getState().progress
    const merged = mergeProgress(remote, current)
    if (JSON.stringify(merged) !== JSON.stringify(current)) {
      setState({ progress: merged })
      saveProgress(merged)
    }
  } catch {
    scheduleSync(SYNC_RETRY_MS)
  } finally {
    syncing = false
    if (syncAgain) {
      syncAgain = false
      scheduleSync(0)
    }
  }
}

// --------------------------------------------------------------- Start

/** Der Schlüssel aus dem QR-Code-Link soll nicht in Adresszeile und Verlauf stehen bleiben. */
function takeTokenFromAddress(): DoorToken | null {
  const url = new URL(window.location.href)
  const raw = url.searchParams.get('k')
  if (raw === null) return null
  url.searchParams.delete('k')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  return parseToken(raw)
}

let statusTimer: ReturnType<typeof setTimeout> | undefined
let statusRequest: Promise<void> | null = null
/** Hat der Besucher die Straße schon selbst bewegt? Dann fährt die Kamera nicht mehr von allein. */
let interacted = false

async function loadStatus(): Promise<void> {
  // Ein schlafender Server braucht manchmal mehrere Anläufe.
  for (const pause of [0, 2500, 6000]) {
    if (pause > 0) await wait(pause)
    try {
      const { calendar, status } = await fetchCalendar()
      const before = getState()
      setState({
        calendar,
        mode: calendar.mode,
        today: status.today,
        calendarYear: status.calendarYear,
        unlockedDays: status.unlockedDays,
        synced: true,
      })
      if (!before.calendar) {
        // Ab jetzt öffnen gescannte QR-Codes auf diesem Gerät diesen Kalender.
        // (Wer einen hier verschenkten Kalender nur ansieht, macht ihn nicht zur eigenen Straße.)
        if (!giftedCalendars().includes(calendar.id)) rememberCalendar(calendar.id)
        // Erst jetzt steht der Ort fest – und der Server kennt den Kalender.
        syncEnabled = true
        void pushProgress()
        void refreshSnow()
      }
      // Wich die Geräteuhr vom Server ab, steht die Kamera noch vor dem falschen Haus.
      const moved = status.unlockedDays !== before.unlockedDays
      // Während der Begrüßung bleibt sie vor Haus 1 – danach geht es ohnehin vors Haus von heute.
      if (moved && !interacted && before.phase === 'street' && before.focusedDay === null && !before.welcome) {
        scene?.goToHouse(Math.min(Math.max(status.unlockedDays, 1), TOTAL_DAYS))
      }
      clearTimeout(statusTimer)
      if (status.nextUnlockAt) {
        // Um Mitternacht öffnet das nächste Haus – dann nachfragen, auch wenn die App offen bleibt.
        const untilUnlock = Date.parse(status.nextUnlockAt) - Date.parse(status.serverTime)
        const delay = Math.min(Math.max(untilUnlock + 1500, 5000), 6 * 3_600_000)
        statusTimer = setTimeout(() => void refreshStatus(), delay)
      }
      return
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setState({ calendarMissing: true })
        return
      }
      // nächster Versuch
    }
  }
}

function refreshStatus(): Promise<void> {
  statusRequest ??= loadStatus().finally(() => {
    statusRequest = null
  })
  return statusRequest
}

// ------------------------------------------------------- Schnee-o-Meter

/** Merkt sich auf diesem Gerät, dass der eigene Standort fürs Schnee-o-Meter genutzt werden darf. */
const MY_LOCATION_KEY = 'weihnachtsstrasse:standort'
let myLocation: SnowLocation | null = null

function rememberMyLocation(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(MY_LOCATION_KEY, '1')
    else localStorage.removeItem(MY_LOCATION_KEY)
  } catch {
    // dann eben nur für diese Sitzung
  }
}

function wantsMyLocation(): boolean {
  try {
    return localStorage.getItem(MY_LOCATION_KEY) === '1'
  } catch {
    return false
  }
}

function currentPosition(): Promise<SnowLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Kein Standort verfügbar'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      // Grob genügt – auf ca. 1 km gerundet, genauer verlässt der Standort das Gerät nie.
      (position) =>
        resolve({
          label: 'deinem Ort',
          lat: Math.round(position.coords.latitude * 100) / 100,
          lon: Math.round(position.coords.longitude * 100) / 100,
        }),
      reject,
      { enableHighAccuracy: false, maximumAge: 60 * 60_000, timeout: 15_000 },
    )
  })
}

async function refreshSnow(): Promise<void> {
  const location = myLocation ?? getState().calendar?.snow ?? null
  try {
    setState({ snow: await fetchSnow(location) })
  } catch {
    // Das Schnee-o-Meter zeigt dann einfach keinen Wert.
  }
}

/** Auf Wunsch (Knopf im Schnee-o-Meter): Schneechance am eigenen Standort. Fragt den Browser um Erlaubnis. */
export async function enableMyLocation(): Promise<boolean> {
  try {
    myLocation = await currentPosition()
  } catch {
    showToast('Ohne Standort bleibt das Schnee-o-Meter beim Ort des Kalenders.')
    return false
  }
  rememberMyLocation(true)
  setState({ usingMyLocation: true })
  await refreshSnow()
  return true
}

export function forgetMyLocation(): void {
  myLocation = null
  rememberMyLocation(false)
  setState({ usingMyLocation: false })
  void refreshSnow()
}

/** Hat der Besucher den Standort schon einmal erlaubt, wird er ohne erneute Nachfrage genutzt. */
async function restoreMyLocation(): Promise<void> {
  if (!wantsMyLocation()) return
  try {
    const permission = await navigator.permissions?.query({ name: 'geolocation' })
    if (permission && permission.state !== 'granted') return
    myLocation = await currentPosition()
    setState({ usingMyLocation: true })
    if (getState().calendar) void refreshSnow()
  } catch {
    // dann der Ort des Kalenders
  }
}

// --------------------------------------------------------------- Start

let started = false

/** Startet den Kalender mit dieser ID. `legacy`: der bisherige Einzel-Kalender. */
export function bootstrap(calendarId: string, legacy = false): void {
  if (isDevPreview()) return
  if (started) return
  started = true

  setCalendarId(calendarId)
  selectCalendarStorage(calendarId, legacy)
  welcomeKey = `weihnachtsstrasse:willkommen:${calendarId}`

  const today = berlinToday(new Date())
  setState({
    progress: loadProgress(),
    today,
    unlockedDays: unlockedDaysOn(today, DEFAULT_CALENDAR_YEAR),
    pendingToken: takeTokenFromAddress() ?? takePendingToken(),
  })
  // Zum allerersten Mal hier (und nicht über einen gescannten Code): erst ankommen, dann begrüßen.
  const { progress, pendingToken } = getState()
  if (!pendingToken && isFirstVisit(progress)) setState({ welcome: 'arriving' })
  void loadSelfies().then((stored) => setState((state) => ({ selfies: { ...stored, ...state.selfies } })))
  void refreshStatus()
  void restoreMyLocation()

  setInterval(() => void refreshSnow(), SNOW_REFRESH_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Beim Wegwechseln sofort sichern statt auf den Timer zu warten.
      if (syncTimer !== undefined) scheduleSync(0)
      return
    }
    void refreshStatus()
    // Was auf anderen Geräten passiert ist, mitnehmen.
    scheduleSync(0)
  })
}

// ------------------------------------------------------------- Begrüßung

let welcomeKey: string | null = null

function welcomed(): boolean {
  try {
    return welcomeKey !== null && localStorage.getItem(welcomeKey) !== null
  } catch {
    return false
  }
}

/** Noch nie hier gewesen: keine Begrüßung gesehen, kein Haus geöffnet, noch nicht gewischt. */
export function isFirstVisit(progress: Progress, seen = welcomed()): boolean {
  return !seen && !progress.hintSeen && Object.keys(progress.completed).length === 0 && Object.keys(progress.keys).length === 0
}

/** Die Ankunft ist vorbei (oder wurde übersprungen): jetzt die Begrüßung zeigen. */
export function arrived(): void {
  if (getState().welcome === 'arriving') setState({ welcome: 'card' })
}

/** Während der Fahrt aus dem Wald: abkürzen. */
export function skipArrival(): void {
  scene?.skipArrival()
  if (!scene) arrived()
}

/** Begrüßung schließen – danach geht es vor das Haus von heute. */
export function closeWelcome(): void {
  try {
    if (welcomeKey) localStorage.setItem(welcomeKey, new Date().toISOString())
  } catch {
    // privater Modus: dann eben beim nächsten Mal noch einmal
  }
  const { unlockedDays } = getState()
  setState({ welcome: null, welcomeShown: true })
  if (unlockedDays > 1) scene?.goToHouse(Math.min(unlockedDays, TOTAL_DAYS))
}

// ------------------------------------------------------------- Straße

export function dismissHint(): void {
  interacted = true
  if (!getState().progress.hintSeen) updateProgress((progress) => ({ ...progress, hintSeen: true }))
}

export function showToast(text: string): void {
  setState({ toast: { id: Date.now(), text } })
}

/** Ein Haus antippen: Die Kamera fliegt zur Tür, die Karte des Hauses erscheint. */
export function selectHouse(day: number): void {
  const state = getState()
  if (state.phase !== 'street' || state.modal !== null || state.welcome !== null) return
  dismissHint()
  if (state.focusedDay === day) return
  setState({ focusedDay: day, notice: null })
  scene?.focusHouse(day)
}

export function closeHouse(): void {
  if (getState().phase !== 'street') return
  setState({ focusedDay: null, notice: null, modal: null })
  scene?.focusHouse(null)
}

/** Die Kamera fährt vor ein Haus. Ohne 3D-Szene öffnet sich stattdessen gleich dessen Karte. */
export function visitHouse(day: number): void {
  dismissHint()
  if (scene) scene.goToHouse(day)
  else selectHouse(day)
}

/** Durch das offene Tor bis vor den Weihnachtsbaum gehen. */
export function visitTree(): void {
  closeHouse()
  scene?.goToTree()
}

/** Gibt einem Tier einen eigenen Namen (leer: Name wieder entfernen). */
export function nameAnimal(key: string, name: string): void {
  const clean = name.trim().slice(0, MAX_ANIMAL_NAME)
  updateProgress((progress) => ({ ...progress, names: { ...progress.names, [key]: clean } }))
}

// ------------------------------------------------------------- Wunschzettel

/** Holt die eigenen und die freigegebenen Wunschzettel (Fehler: dann bleibt der alte Stand). */
export async function loadWishes(): Promise<void> {
  const [own, shared] = await Promise.allSettled([fetchOwnWishes(), fetchWishes()])
  setState((state) => ({
    wishes: {
      own: own.status === 'fulfilled' ? own.value.wishes : state.wishes.own,
      limit: own.status === 'fulfilled' ? own.value.limit : state.wishes.limit,
      shared: shared.status === 'fulfilled' ? shared.value : state.wishes.shared,
      loaded: state.wishes.loaded || own.status === 'fulfilled',
    },
  }))
}

/** Am Briefkasten: das Schreibpapier hervorholen. */
export function openWishWriter(): void {
  setState({ modal: { kind: 'wishWrite' } })
  void loadWishes()
}

/** Am Wunschbrett: alle Zettel lesen. */
export function openWishBoard(): void {
  setState({ modal: { kind: 'wishBoard' } })
}

/** Wirft den Zettel ein. Liefert eine Fehlermeldung – oder null, wenn er im Kasten ist. */
export async function sendWish(input: { name: string; text: string }): Promise<string | null> {
  const result = await postWish(input)
  if (!result.ok) {
    switch (result.reason) {
      case 'too_many':
        void loadWishes()
        return 'Der Briefkasten ist voll – mehr Wunschzettel passen aus deiner Straße nicht hinein.'
      case 'invalid':
        return 'Da stimmt etwas mit dem Zettel nicht. Ist er vielleicht leer oder zu lang?'
      case 'rate_limited':
        return 'Das waren gerade sehr viele Briefe. Warte bitte einen Moment.'
      case 'offline':
        return 'Die Post ist gerade nicht erreichbar. Versuch es gleich noch einmal.'
    }
  }
  setState((state) => ({ modal: null, wishes: { ...state.wishes, own: [result.wish, ...state.wishes.own] } }))
  scene?.postWish()
  showToast('Dein Wunschzettel ist unterwegs zum Weihnachtsmann! ✉️')
  return null
}

/** Auf dem Weihnachtsmarkt: zwischen Blick auf den Baum und Blick zu den Buden wechseln. */
/** Ein Knopf am herangeholten Ding (z. B. am Riesenrad) wurde gedrückt. */
export function runInspectAction(id: string): void {
  scene?.runInspectAction(id)
}

export function toggleMarketView(): void {
  dismissHint()
  scene?.faceMarket(!getState().marketTowardTree)
}

/**
 * Der Knopf zum Umschauen. Bei den Häusern wechselt er zwischen dem Blick auf
 * die Fassaden und dem die Straße entlang zum Baum. Am Tor schaut die Kamera
 * ohnehin zum Baum – dort dreht er sie zurück zur Straße und wieder nach vorn.
 */
export function toggleLook(): void {
  dismissHint()
  const { look, place } = getState()
  const atEnd = place !== null && place >= GATE_DAY
  // „Zum Baum schauen“: Nach Santa Bibber fliegt dann der Weihnachtsmann darüber hinweg.
  const towardTree = atEnd ? look < 0 : look === 0
  if (atEnd) scene?.look(look < 0 ? 0 : -1)
  else scene?.look(look === 0 ? 1 : 0)
  if (towardTree) scene?.flySanta()
}

// ----------------------------------------------------------- Schlüssel

export function openScanner(day: number): void {
  setState({ modal: { kind: 'scan', day }, notice: null })
}

export function openSelfie(day: number): void {
  setState({ modal: { kind: 'selfie', day, enterAfter: false } })
}

export function closeModal(): void {
  setState({ modal: null })
}

function explain(result: Exclude<UnlockResult, { ok: true }>, day: number): string {
  switch (result.reason) {
    case 'locked':
      return `Nicht so schnell! ${placeTitle(day)} öffnet erst am ${formatDay(day)}.`
    case 'invalid_key':
      return `Dieser Code passt nicht ${isGate(day) ? 'zum Tor' : `zu Haus ${day}`}. Hast du die richtige Box erwischt?`
    case 'rate_limited':
      return 'Das waren zu viele Versuche. Warte bitte einen Moment.'
    case 'offline':
      return 'Die Weihnachtsstraße ist gerade nicht erreichbar. Versuch es gleich noch einmal.'
  }
}

/** Probiert den Schlüssel aus, zeigt das Öffnen und bietet danach Selfie und Eintreten an. */
export async function submitToken(token: DoorToken): Promise<void> {
  const { day, key } = token
  if (getState().phase !== 'street' || getState().verifyingDay !== null) return
  setState({ modal: null, pendingToken: null })
  selectHouse(day)

  const known = getState().progress.keys[day] === key
  if (!known) {
    setState({ verifyingDay: day, notice: null })
    const result = await unlockHouse(day, key)
    if (!result.ok) {
      setState({
        verifyingDay: null,
        notice: { day, tone: result.reason === 'locked' ? 'info' : 'error', text: explain(result, day) },
        // Ohne Verbindung bleibt der Schlüssel in der Hand – für den nächsten Versuch.
        pendingToken: result.reason === 'offline' ? token : null,
      })
      return
    }
    updateProgress((progress) => ({ ...progress, keys: { ...progress.keys, [day]: key } }))
    // Der Server hat das Haus geöffnet – dann ist dieser Tag auf jeden Fall erreicht.
    setState((state) => ({ unlockedDays: Math.max(state.unlockedDays, day) }))
    showToast('Der Schlüssel passt!')
    try {
      // Die Öffnung bleibt sichtbar, bevor Selfie oder Innenraum die Straße verdecken.
      if (scene) await Promise.race([scene.playUnlock(day), wait(ENTER_TIMEOUT_MS)])
    } finally {
      setState({ verifyingDay: null })
    }
  }

  if (getState().phase !== 'street') return
  selectHouse(day)
  if (known || getState().selfies[day]) await enterHouse(day)
  else setState({ modal: { kind: 'selfie', day, enterAfter: true } })
}

/**
 * Ein Farbmuster oder dreistelliger Code: Der Server sagt, zu welchem Haus er gehört – dann geht
 * es weiter wie mit einem Schlüssel.
 */
async function submitDoor(door: { code: string } | { pattern: string }, expectedDay: number): Promise<void> {
  if (getState().phase !== 'street' || getState().verifyingDay !== null) return
  setState({ modal: null, verifyingDay: expectedDay, notice: null })
  const result = await findDoor(door, expectedDay)
  setState({ verifyingDay: null })
  if (!result.ok) {
    const day = result.reason === 'locked' ? result.day : expectedDay
    selectHouse(day)
    setState({ notice: { day, tone: result.reason === 'locked' ? 'info' : 'error', text: explain(result, day) } })
    return
  }
  if (result.day !== expectedDay) {
    showToast(`Das ist der Code für ${placeName(result.day)} – ich bringe dich hin.`)
    visitHouse(result.day)
  }
  await submitToken({ day: result.day, key: result.code })
}

/** Ein im Scanner erkanntes Farbmuster. */
export function submitPattern(pattern: string, expectedDay: number): void {
  void submitDoor({ pattern }, expectedDay)
}

/** Text aus dem Scanner. Liefert false, wenn darin kein Türschlüssel steckt. */
export function submitScan(text: string, expectedDay: number): boolean {
  const code = parseDoorCode(text)
  if (code) {
    void submitDoor({ code }, expectedDay)
    return true
  }
  const token = extractToken(text)
  if (!token) return false
  if (token.day !== expectedDay) {
    showToast(`Das ist der Schlüssel für ${placeName(token.day)} – ich bringe dich hin.`)
  }
  void submitToken(token)
  return true
}

/** Abgetippter Code (drei Ziffern – oder der lange Schlüssel alter QR-Codes), falls die Kamera nicht will. */
export function submitTypedKey(day: number, input: string): void {
  const code = parseDoorCode(input)
  if (code) void submitDoor({ code }, day)
  else void submitToken({ day, key: normalizeKey(input) })
}

// -------------------------------------------------------------- Selfie

/** Schließt den Selfie-Schritt ab – mit Foto oder (null) ohne. */
export function finishSelfie(dataUrl: string | null): void {
  const modal = getState().modal
  if (modal?.kind !== 'selfie') return
  if (dataUrl) {
    setState((state) => ({ selfies: { ...state.selfies, [modal.day]: dataUrl } }))
    if (!isDevPreview()) void storeSelfie(modal.day, dataUrl)
  }
  setState({ modal: null })
  if (modal.enterAfter) void enterHouse(modal.day)
}

// ------------------------------------------------------------ Im Haus

/** Die Tür geht auf, die Kamera fährt ins Licht, dann erscheint das Innere des Hauses. */
export async function enterHouse(day: number): Promise<void> {
  const state = getState()
  const needsKey = state.mode !== 'digital' && !state.progress.keys[day]
  if (state.phase !== 'street' || state.verifyingDay !== null || needsKey || day > state.unlockedDays) return
  if (minigameFor(day).layout === 'outdoor') {
    scene?.setPaused(true)
    setState({ phase: 'inside', insideDay: day, focusedDay: day, modal: null, notice: null })
    return
  }
  setState({ phase: 'opening', focusedDay: day, modal: null, notice: null })
  // Die Kamerafahrt dauert gut anderthalb Sekunden. Sollte sie hängen bleiben
  // (etwa weil der Browser das Zeichnen pausiert), geht es trotzdem weiter.
  // Das Licht schwillt erst an, wenn die Kamera losfährt (vorher verschwindet ggf. noch das Selfie).
  const flash = () => setState({ doorFlash: true })
  if (!scene) flash()
  await Promise.race([scene ? scene.playEnter(day, flash) : wait(900), wait(ENTER_TIMEOUT_MS)])
  setState({ phase: 'inside', insideDay: day, doorFlash: false })
  scene?.setPaused(true)
}

export async function leaveHouse(): Promise<void> {
  const { phase, insideDay } = getState()
  if (phase !== 'inside' || insideDay === null) return
  setState({ phase: 'leaving' })
  await wait(LEAVE_FADE_MS)
  scene?.finishLeave(insideDay)
  scene?.setPaused(false)
  setState({ phase: 'street', insideDay: null, focusedDay: null })
}

export function completeGame(day: number): void {
  if (getState().progress.completed[day]) return
  updateProgress((progress) => ({
    ...progress,
    completed: { ...progress.completed, [day]: new Date().toISOString() },
  }))
}

/** Aus der Nahaufnahme eines Easter Eggs zurück auf die Straße. */
export function stopInspecting(): void {
  scene?.stopInspecting()
}

/** Ein Eichhörnchen auf der Straße wurde mit einem Schneeball getroffen. */
export function hitSquirrel(): void {
  updateProgress((progress) => ({ ...progress, squirrels: progress.squirrels + 1 }))
}

/** Wechselstube: Jedes noch nicht eingetauschte Eichhörnchen wird eine Münze – gezählt bleibt es trotzdem. */
export function exchangeSquirrels(): void {
  updateProgress((progress) => ({ ...progress, shop: exchangeAll(progress.shop, progress.squirrels) }))
}

/** Kauft etwas auf dem Weihnachtsmarkt. Liefert false, wenn die Münzen nicht reichen. */
export function purchase(item: ShopItem, color = 0): boolean {
  const shop = buy(getState().progress.shop, item, color)
  if (!shop) return false
  updateProgress((progress) => ({ ...progress, shop }))
  return true
}

export function saveGameState(day: number, gameState: unknown): void {
  updateProgress((progress) => {
    // Ein neuer Spielstand am Tor darf das schon aufgeschlossene Tor nicht wieder zusperren –
    // und ein neuer Haarschnitt (Haus 20) nicht Santas zuletzt fertig gemachte Frisur löschen.
    const next = isGate(day) && gateOpened(progress.games[day])
      ? withGateOpen(gameState, true)
      : day === BARBER_DAY ? keepFinished(progress.games[day], gameState) : gameState
    return { ...progress, games: { ...progress.games, [day]: next } }
  })
}

// ------------------------------------------------------------ Das Tor

/**
 * Den goldenen Schlüssel ins Tor stecken – geht erst, wenn die Nussknacker-Wache gelöst ist.
 * Auf der Straße schwebt er ans Schloss und dreht sich; danach schwingt das Tor auf, und die
 * Eichhörnchen stürmen hinein.
 */
export async function openGateKey(): Promise<void> {
  const state = getState()
  if (state.phase !== 'street' || houseStatus(state, GATE_DAY) !== 'completed' || isGateOpen(state)) return
  // Solange der Schlüssel unterwegs ist, bleibt die Karte des Tors aus dem Bild.
  setState({ modal: { kind: 'gateKey' }, notice: null })
  try {
    if (scene) await Promise.race([scene.playGateKey(), wait(GATE_KEY_TIMEOUT_MS)])
  } finally {
    updateProgress((progress) => ({
      ...progress,
      games: { ...progress.games, [GATE_DAY]: withGateOpen(progress.games[GATE_DAY], true) },
    }))
  }
  // Erst zuschauen, wie das Tor aufschwingt und die Eichhörnchen hineinstürmen – dann kommt die Karte zurück.
  await wait(scene ? GATE_RUSH_MS : 0)
  if (getState().modal?.kind === 'gateKey') setState({ modal: null })
}
