import { DEFAULT_CALENDAR_YEAR, TOTAL_DAYS } from '../lib/calendar.ts'
import { PREVIEW_KEY } from '../lib/devPreview.ts'
import { BARBER_DAY, TREE_PLACE } from '../lib/places.ts'
import { emptyProgress } from '../lib/storage.ts'
import { applyPreset, serializeBarber } from '../minigames/games/barber/model.ts'
import { polar, RADIUS, stampCut } from '../minigames/games/snowflake/model.ts'
import type { Cut } from '../minigames/games/snowflake/model.ts'
import { useStore } from '../state/store.ts'
import type { AppState } from '../state/store.ts'
import { parsePreviewRoute } from './routes.ts'
import type { PreviewRoute } from './routes.ts'

const decemberDate = (day: number) => `${DEFAULT_CALENDAR_YEAR}-12-${String(day).padStart(2, '0')}`

/** Ein fertig ausgemaltes Rentier für die Staffelei vor Haus 4. */
const SAMPLE_COLORING = {
  colors: {
    sky: 13, stars: 8, ground: 0, antlers: 2, tail: 1, legs: 3, hooves: 13, body: 3, spots: 1,
    blanket: 4, blanketBorder: 8, ears: 3, earsInner: 5, head: 3, muzzle: 1, nose: 4,
    hat: 4, hatStripes: 0, brim: 0, pompom: 0, ornament: 12, ornamentBand: 8, ornamentCap: 15,
  },
}

/** Zackenrand außen: abwechselnd tiefe und flache Kerben über den ganzen Keil. */
function crown(depth: number, teeth: number): Cut {
  const inner = Array.from({ length: 2 * teeth + 1 }, (_, i) => polar(-20 + (40 * i) / (2 * teeth), i % 2 ? RADIUS - depth : RADIUS))
  const outer = [polar(20, 1250), polar(0, 1250), polar(-20, 1250)]
  return [...inner, ...outer].flatMap(([x, y]) => [Math.round(x), Math.round(y)])
}

/** Drei geschnittene Papierflocken für das Fenster von Haus 19. */
const SAMPLE_SNOWFLAKES = {
  flakes: [
    {
      paper: 'white',
      cuts: [crown(110, 3), stampCut('heart', 0, -640, 80), stampCut('circle', ...polar(15, 420), 70), stampCut('triangle', ...polar(-15, 780), 90), stampCut('circle', 0, 0, 130)],
    },
    {
      paper: 'ice',
      cuts: [crown(70, 5), stampCut('star', 0, -760, 90), stampCut('heart', ...polar(-15, 520), 80), stampCut('circle', ...polar(15, 260), 60)],
    },
    {
      paper: 'white',
      cuts: [crown(150, 2), stampCut('circle', ...polar(-15, 600), 110), stampCut('star', ...polar(15, 360), 80), stampCut('heart', 0, -800, 60)],
    },
  ],
  draft: null,
}

/** Eine fertige Frisur aus dem Barbershop (Haus 20) – Santa trägt sie auf dem Markt. */
const SAMPLE_HAIRCUT = serializeBarber(null, applyPreset('punk'))

/** Spielstände, die nach dem Lösen auf der Straße sichtbar werden. */
const SOLVED_GAMES: Partial<Record<number, unknown>> = { 4: SAMPLE_COLORING, 19: SAMPLE_SNOWFLAKES, 21: { v: 1, best: 187_650 }, [BARBER_DAY]: SAMPLE_HAIRCUT }

/** Die Tage 1 bis `lastDay` gelten als erledigt: Schlüssel, Abschluss und ggf. der gelöste Spielstand. Selfies gibt es keine. */
function completeThrough(state: AppState, lastDay: number, timestamp: string): void {
  for (let n = 1; n <= lastDay; n++) {
    state.progress.keys[n] = PREVIEW_KEY
    state.progress.completed[n] = timestamp
    if (SOLVED_GAMES[n] !== undefined) state.progress.games[n] = structuredClone(SOLVED_GAMES[n])
  }
}

export function initializePreview(): void {
  useStore.setState(createPreviewState(parsePreviewRoute(new URL(window.location.href))), true)
}

/** Frische Beispieldaten im Arbeitsspeicher; liest weder Fortschritt noch Selfies des Besuchers. */
export function createPreviewState(route: PreviewRoute): AppState {
  const timestamp = `${DEFAULT_CALENDAR_YEAR}-12-24T12:00:00.000Z`
  const state: AppState = {
    ...useStore.getInitialState(),
    progress: { ...emptyProgress(), hintSeen: true },
    selfies: {},
    today: `${DEFAULT_CALENDAR_YEAR}-12-24`,
    unlockedDays: TOTAL_DAYS,
    synced: true,
    place: 1,
    snow: {
      location: 'Hamburg',
      date: `${DEFAULT_CALENDAR_YEAR}-12-24`,
      probability: 65,
      snowfallCm: 2.4,
      temperatureMin: -3,
      temperatureMax: 1,
      method: 'ensemble',
      updatedAt: timestamp,
    },
  }
  for (let day = 1; day <= TOTAL_DAYS; day++) state.progress.keys[day] = PREVIEW_KEY
  if (route.kind !== 'screen') return state

  const { screen, day } = route
  // Heute ist der gewählte Tag: Was davor lag, ist geschafft – samt den
  // Spielständen, die die Straße schmücken. Spätere Häuser schlafen noch.
  const simulatedDay = screen === 'tree' ? TOTAL_DAYS : day
  state.today = decemberDate(simulatedDay)
  state.unlockedDays = simulatedDay
  for (let n = simulatedDay + 1; n <= TOTAL_DAYS; n++) delete state.progress.keys[n]
  completeThrough(state, simulatedDay - 1, timestamp)
  state.place = day
  state.moonDate = decemberDate(route.moonDay)
  if (screen === 'tree') {
    state.place = TREE_PLACE
    completeThrough(state, TOTAL_DAYS, timestamp)
    // Am Baum ist auch der goldene Schlüssel schon im Tor gewesen.
    state.progress.games[TOTAL_DAYS] = { wave: 8, wood: 0, crackers: [], gateOpen: true }
    // Genug Eichhörnchen, um in der Wechselstube alles auszuprobieren.
    state.progress.squirrels = 90
  }
  if (screen === 'house' || screen === 'scanner' || screen === 'selfie') state.focusedDay = day
  if (screen === 'house') {
    if (route.status === 'locked') {
      state.unlockedDays = day - 1
      state.today = day === 1 ? `${DEFAULT_CALENDAR_YEAR}-11-30` : decemberDate(day - 1)
    }
    if (route.status === 'locked' || route.status === 'available') delete state.progress.keys[day]
    if (route.status === 'completed') {
      state.progress.completed[day] = timestamp
      // Gelöst heißt auch: Was das Spiel auf der Straße hinterlässt, ist schon da.
      if (SOLVED_GAMES[day] !== undefined) state.progress.games[day] = structuredClone(SOLVED_GAMES[day])
    }
  }
  if (screen === 'scanner') {
    delete state.progress.keys[day]
    state.modal = { kind: 'scan', day }
  }
  if (screen === 'selfie') state.modal = { kind: 'selfie', day, enterAfter: true }
  if (screen === 'game' || screen === 'reward') {
    state.phase = 'inside'
    state.insideDay = day
    if (route.completedBefore || screen === 'reward') state.progress.completed[day] = timestamp
    // Barbershop als Wiederholung: Santa hat schon eine Frisur – man kann an ihr weiterschneiden.
    if (route.completedBefore && day === BARBER_DAY) state.progress.games[day] = structuredClone(SAMPLE_HAIRCUT)
  }
  return state
}
