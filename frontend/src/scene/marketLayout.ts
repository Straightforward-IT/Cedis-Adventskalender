/**
 * Der Weihnachtsmarkt rund um den großen Baum (hinter dem Tor). Ein Rundweg aus Hackschnitzeln
 * führt um den Baum, außen an ihm stehen die Buden und Fahrgeschäfte mit der Vorderseite zum Weg.
 * Am Ankunftsort schaut man auf den Baum, unterwegs dreht sich der Blick zu den Buden hinaus.
 *
 * Winkel zählen ab dem Ankunftsort am Tor (0), zuerst zur Parkseite (+z). Der Ort zum Winkel
 * `a` liegt vom Baum aus in Richtung (−cos a, sin a) in der x-z-Ebene. Gelaufen wird andersherum
 * (zu kleiner werdenden Winkeln): Weil man unterwegs hinaus zu den Buden schaut, zieht die Straße
 * beim Wischen dann wie gewohnt in Wischrichtung vorbei.
 */

/** So weit vom Baum entfernt verläuft der Rundgang. */
export const MARKET_WALK_RADIUS = 11.5
/** Länge eines ganzen Rundgangs in Metern. */
export const MARKET_LOOP = 2 * Math.PI * MARKET_WALK_RADIUS
/** Bis zu diesem Abstand vom Baum ist der Wald für den Markt gerodet. */
export const MARKET_CLEARING = 20.5

const degrees = (value: number) => (value * Math.PI) / 180

/** Der Rundweg aus Hackschnitzeln: so breit (halb) liegt er um den Rundgang herum. */
export const MARKET_PATH_HALF_WIDTH = 1.2
/**
 * Das Riesenrad steht außerhalb des Rundwegs in einer eigenen Lichtung, die ein Stichweg mit dem
 * Rundweg verbindet. Winkel und Abstand gelten für das Rad selbst; der Platz davor ist ein Kreis,
 * der ein Stück zum Baum hin verschoben liegt (dort stehen die Wartenden).
 */
export const FERRIS_WHEEL = {
  angle: degrees(200),
  radius: 27,
  plazaRadius: 6.4,
  plazaShift: 1.5,
  /** Bis zu diesem Abstand vom Rad ist der Wald gerodet. */
  clearing: 10.2,
  pathHalfWidth: 1.45,
}

export interface MarketStation {
  angle: number
  /** Was man hier sieht – null am Ankunftsort, wo der Baum selbst die Hauptrolle spielt. */
  label: string | null
}

export const MARKET_STATIONS: readonly MarketStation[] = [
  { angle: 0, label: null },
  { angle: degrees(45), label: 'Glühweinstand' },
  { angle: degrees(90), label: 'Kinderkarussell' },
  { angle: degrees(135), label: 'Lebkuchenbude' },
  { angle: degrees(180), label: 'Santas Schlitten' },
  // Durch den Holzbogen auf den Platz mit dem Riesenrad (siehe `FERRIS_WHEEL`)
  { angle: FERRIS_WHEEL.angle, label: 'Riesenrad' },
  { angle: degrees(225), label: 'Sterne & Kugeln' },
  { angle: degrees(270), label: 'Erinnerungswand' },
  // Ab hier gleichmäßig verteilt: Zwischen Wand, Bude, Wechselstube und Tor bleibt überall gleich viel Luft.
  { angle: degrees(299), label: 'Erzgebirge-Bude' },
  // Gleich hinter dem Tor: Hier werden getroffene Eichhörnchen zu Münzen.
  { angle: degrees(327), label: 'Wechselstube' },
]

/** Winkel auf dem Rundgang nach `walk` Metern. */
export function marketAngle(walk: number): number {
  return -walk / MARKET_WALK_RADIUS
}

/** Laufstrecke vom Ankunftsort bis zu diesem Winkel (in Laufrichtung, 0 … eine Runde). */
function walkTo(angle: number): number {
  return angle === 0 ? 0 : (2 * Math.PI - angle) * MARKET_WALK_RADIUS
}

/** Richtung vom Baum zum Ort mit diesem Winkel – dorthin zeigen auch die Fronten der Buden. */
export function outward(angle: number): { x: number; z: number } {
  return { x: -Math.cos(angle), z: Math.sin(angle) }
}

/** Drehung um die Hochachse, mit der die Vorderseite (+z) eines Objekts vom Baum weg zeigt. */
export function facingOutward(angle: number): number {
  return Math.atan2(-Math.cos(angle), Math.sin(angle))
}

/** Die Laufstrecke (in Metern) jeder Station – samt dem Ankunftsort nach einer ganzen Runde. */
const STATION_WALKS = [...MARKET_STATIONS.map((station) => walkTo(station.angle)).sort((a, b) => a - b), MARKET_LOOP]
/** Name je Laufstrecke einer Station. */
const LABELS = new Map(MARKET_STATIONS.map((station) => [walkTo(station.angle), station.label]))

/** Die Station, die einer Laufstrecke am nächsten liegt (als Laufstrecke; der Ankunftsort ist 0 oder eine ganze Runde). */
export function nearestStationWalk(walk: number): number {
  let best = 0
  for (const candidate of STATION_WALKS) {
    if (Math.abs(candidate - walk) < Math.abs(best - walk)) best = candidate
  }
  return best
}

/** Nächste (`step` = 1) oder vorige (−1) Station von hier aus, ohne die aktuelle. */
export function adjacentStationWalk(walk: number, step: 1 | -1): number {
  const tolerance = 0.5
  if (step > 0) return STATION_WALKS.find((candidate) => candidate > walk + tolerance) ?? MARKET_LOOP
  return [...STATION_WALKS].reverse().find((candidate) => candidate < walk - tolerance) ?? 0
}

/** Laufstrecken aller Haltepunkte: Buden, Fahrgeschäfte und die Toröffnung am Ankunftsort. */
const SHOP_WALKS = MARKET_STATIONS.map((station) => walkTo(station.angle))
  .sort((a, b) => a - b)

/** Alle Lagen der Buden eine Runde davor, in dieser und eine Runde danach – für den Weg über den Ankunftsort. */
const shopCandidates = () => [-1, 0, 1].flatMap((lap) => SHOP_WALKS.map((walk) => walk + lap * MARKET_LOOP))

/**
 * Der Haltepunkt (Bude, Fahrgeschäft oder Toröffnung), der einer Laufstrecke am nächsten liegt.
 * Über den Ankunftsort hinweg kann das Ergebnis unter 0 oder über einer Runde liegen.
 */
export function nearestShopWalk(walk: number): number {
  let best = SHOP_WALKS[0]
  for (const candidate of shopCandidates()) {
    if (Math.abs(candidate - walk) < Math.abs(best - walk)) best = candidate
  }
  return best
}

/** Nächster (`step` = 1) oder voriger (−1) Haltepunkt von hier aus, ohne den aktuellen – auch über den Ankunftsort. */
export function adjacentShopWalk(walk: number, step: 1 | -1): number {
  const tolerance = 0.5
  const candidates = shopCandidates()
  if (step > 0) return Math.min(...candidates.filter((candidate) => candidate > walk + tolerance))
  return Math.max(...candidates.filter((candidate) => candidate < walk - tolerance))
}

/**
 * Lichtungen im Wald rund um den Markt, auf denen ein paar Rentiere grasen (zwischen den
 * Stationen, hinter den Buden – im Buden-Blick sieht man sie dahinter durch die Bäume).
 */
export const FOREST_DEER = [
  { angle: degrees(112.5), radius: 24, count: 2 },
  { angle: degrees(157), radius: 24.5, count: 3 },
  { angle: degrees(247.5), radius: 24, count: 2 },
] as const
/** So weit rund um jede Rentier-Lichtung wachsen keine Bäume. */
export const FOREST_DEER_CLEARING = 4.2

/** Name der Station, vor der man gerade steht (sonst null). */
export function stationLabel(walk: number): string | null {
  const nearest = nearestStationWalk(walk)
  if (Math.abs(nearest - walk) > 2.2) return null
  return LABELS.get(nearest === MARKET_LOOP ? 0 : nearest) ?? null
}
