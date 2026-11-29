/**
 * Der Weihnachtsmarkt rund um den großen Baum (hinter dem Tor). Man geht im Kreis um den
 * Baum herum, der Blick bleibt dabei immer auf ihn gerichtet: Jede Station zeigt vorn eine
 * Bude oder ein Fahrgeschäft – und dahinter ragt leuchtend der Baum auf.
 *
 * Winkel zählen ab dem Ankunftsort am Tor (0) in Laufrichtung, zuerst zur Parkseite (+z).
 * Der Ort zum Winkel `a` liegt vom Baum aus in Richtung (−cos a, sin a) in der x-z-Ebene.
 */

/** So weit vom Baum entfernt verläuft der Rundgang. */
export const MARKET_WALK_RADIUS = 15.5
/** Länge eines ganzen Rundgangs in Metern. */
export const MARKET_LOOP = 2 * Math.PI * MARKET_WALK_RADIUS
/** Bis zu diesem Abstand vom Baum ist der Wald für den Markt gerodet. */
export const MARKET_CLEARING = 20.5

const degrees = (value: number) => (value * Math.PI) / 180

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
  { angle: degrees(225), label: 'Sterne & Kugeln' },
  { angle: degrees(270), label: 'Erinnerungswand' },
  { angle: degrees(315), label: 'Erzgebirge-Bude' },
]

/** Winkel auf dem Rundgang nach `walk` Metern. */
export function marketAngle(walk: number): number {
  return walk / MARKET_WALK_RADIUS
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
const STATION_WALKS = [...MARKET_STATIONS.map((station) => station.angle * MARKET_WALK_RADIUS), MARKET_LOOP]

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

/** Name der Station, vor der man gerade steht (sonst null). */
export function stationLabel(walk: number): string | null {
  const nearest = nearestStationWalk(walk)
  if (Math.abs(nearest - walk) > 2.2) return null
  const index = STATION_WALKS.indexOf(nearest)
  return MARKET_STATIONS[index % MARKET_STATIONS.length].label
}
