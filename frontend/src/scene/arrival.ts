import * as THREE from 'three'
import type { Pose } from './cameraRig.ts'
import { FOREST_ROAD_LENGTH, forestGround, forestRoadPoint } from './forestRoad.ts'
import { ROAD_CENTER_Z, ROAD_START_X } from './world.ts'

/** Augenhöhe über der Fahrbahn bei der Ankunft – etwa wie aus einem Schlitten. */
const EYE = 2.4
/** So weit vor sich (Anteil des Wegs) schaut man beim Fahren. */
const LOOK_AHEAD = 0.05
/** Öffnungswinkel unterwegs – etwas weiter als an den Fassaden, damit der Wald ringsum mitkommt. */
export const ARRIVAL_FOV = 58

/**
 * Der Weg der Ankunft: aus dem Wald die Waldstraße hinunter, um die Kurven, am Schild vorbei
 * bis an den Anfang der Häuserzeile. Von dort übernimmt die gewohnte Straßenansicht.
 */
export function createArrivalPath(): THREE.CatmullRomCurve3 {
  const points: THREE.Vector3[] = []
  for (let distance = FOREST_ROAD_LENGTH * 0.92; distance > 0; distance -= 4) {
    const { x, z } = forestRoadPoint(distance)
    points.push(new THREE.Vector3(x, forestGround(x, z) + EYE, z))
  }
  points.push(new THREE.Vector3(ROAD_START_X, EYE, ROAD_CENTER_Z))
  points.push(new THREE.Vector3(ROAD_START_X + 8, EYE, ROAD_CENTER_Z + 0.4))
  points.push(new THREE.Vector3(ROAD_START_X + 15, EYE + 0.3, ROAD_CENTER_Z + 1))
  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}

const ahead = new THREE.Vector3()

/** Pose auf dem Weg: `progress` 0 = tief im Wald, 1 = am Anfang der Häuserzeile. */
export function arrivalPose(path: THREE.CatmullRomCurve3, progress: number, out: Pose): void {
  const u = THREE.MathUtils.clamp(progress, 0, 1)
  path.getPointAt(u, out.position)
  if (u + LOOK_AHEAD <= 1) path.getPointAt(u + LOOK_AHEAD, ahead)
  else path.getTangentAt(u, ahead).multiplyScalar(8).add(out.position)
  // Ein klein wenig nach unten schauen – auf die Straße vor sich, nicht in den Himmel.
  out.target.copy(ahead)
  out.target.y -= 0.4
  out.fov = ARRIVAL_FOV
}
