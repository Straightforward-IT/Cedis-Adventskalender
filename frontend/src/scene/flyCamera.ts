import * as THREE from 'three'

/**
 * Freiflug für die Dev-Vorschau: Die Kamera fliegt frei durch die Szene.
 *
 *   Maus ziehen        umsehen
 *   W A S D / Pfeile   vor, links, zurück, rechts (in Blickrichtung)
 *   E oder Leertaste   hoch
 *   Q oder C           runter
 *   Shift              schneller
 *   Mausrad            Fluggeschwindigkeit
 */
export class FlyCamera {
  private yaw = 0
  private pitch = 0
  private speed = 8
  private readonly keys = new Set<string>()
  private readonly forward = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly cleanups: (() => void)[] = []

  private readonly canvas: HTMLElement
  private readonly camera: THREE.PerspectiveCamera

  constructor(canvas: HTMLElement, camera: THREE.PerspectiveCamera) {
    this.canvas = canvas
    this.camera = camera
    // Aus der aktuellen Blickrichtung weiterfliegen, damit es keinen Sprung gibt.
    const euler = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(camera.quaternion)
    this.yaw = euler.y
    this.pitch = euler.x

    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement | Window,
      type: K | string,
      handler: (event: never) => void,
      options?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, handler as EventListener, options)
      this.cleanups.push(() => target.removeEventListener(type, handler as EventListener, options))
    }

    let dragging = false
    on(canvas, 'pointerdown', (event: PointerEvent) => {
      dragging = true
      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        // Zeiger ist schon weg.
      }
      canvas.style.cursor = 'grabbing'
    })
    on(canvas, 'pointermove', (event: PointerEvent) => {
      if (!dragging) return
      this.yaw -= event.movementX * 0.003
      this.pitch = THREE.MathUtils.clamp(this.pitch - event.movementY * 0.003, -1.55, 1.55)
    })
    const release = () => {
      dragging = false
      canvas.style.cursor = 'crosshair'
    }
    on(canvas, 'pointerup', release)
    on(canvas, 'pointercancel', release)
    on(canvas, 'wheel', (event: WheelEvent) => {
      this.speed = THREE.MathUtils.clamp(this.speed * Math.exp(-event.deltaY * 0.001), 0.5, 120)
    }, { passive: true })
    on(window, 'keydown', (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return
      this.keys.add(event.code)
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault()
    })
    on(window, 'keyup', (event: KeyboardEvent) => this.keys.delete(event.code))
    on(window, 'blur', () => this.keys.clear())
    canvas.style.cursor = 'crosshair'
  }

  update(dt: number): void {
    const down = (...codes: string[]) => codes.some((code) => this.keys.has(code))
    const axis = (positive: string[], negative: string[]) => Number(down(...positive)) - Number(down(...negative))

    this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'))
    this.camera.getWorldDirection(this.forward)
    this.right.crossVectors(this.forward, this.camera.up).normalize()

    const speed = this.speed * (down('ShiftLeft', 'ShiftRight') ? 3 : 1) * dt
    const ahead = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'])
    const side = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft'])
    const lift = axis(['KeyE', 'Space'], ['KeyQ', 'KeyC'])
    this.camera.position
      .addScaledVector(this.forward, ahead * speed)
      .addScaledVector(this.right, side * speed)
      .addScaledVector(THREE.Object3D.DEFAULT_UP, lift * speed)
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup()
    this.keys.clear()
    this.canvas.style.cursor = 'grab'
  }
}
