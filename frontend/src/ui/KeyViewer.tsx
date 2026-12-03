import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { createGoldenKey, createKeyEnvironment, KEY_LENGTH, KeySpin } from '../scene/goldenKey.ts'

/**
 * Der goldene Schlüssel als kleines 3D-Schaustück: Er schwebt, dreht sich langsam und
 * lässt sich mit Finger oder Maus in alle Richtungen drehen.
 */
export function KeyViewer({ label, className }: { label: string; className?: string }) {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = host.current
    if (!element) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      // Ohne WebGL bleibt nur der Lichtschein – das Spiel ist trotzdem gelöst.
      return
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    const canvas = renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.touchAction = 'none'
    element.appendChild(canvas)

    const scene = new THREE.Scene()
    const environment = createKeyEnvironment(renderer)
    scene.environment = environment
    scene.add(new THREE.AmbientLight('#fff4dc', 0.4))
    const sun = new THREE.DirectionalLight('#fff1c8', 1.6)
    sun.position.set(2, 3, 4)
    scene.add(sun)

    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60)
    camera.position.set(0, 0, 9)
    const key = createGoldenKey()
    const holder = new THREE.Group()
    holder.add(key.group)
    scene.add(holder)

    const spin = new KeySpin()
    const resize = () => {
      const width = element.clientWidth || 1
      const height = element.clientHeight || 1
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      // Der Schlüssel soll sich ganz drehen können, ohne an den Rand zu stoßen.
      const visibleHeight = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const room = Math.min(visibleHeight * camera.aspect, visibleHeight * 1.7)
      holder.scale.setScalar((room * 0.5) / KEY_LENGTH)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()

    const onDown = (event: PointerEvent) => {
      event.stopPropagation()
      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        // Ohne Capture endet das Drehen eben am Rand.
      }
      spin.down(event.pointerId, event.clientX, event.clientY)
    }
    const onMove = (event: PointerEvent) => spin.move(event.pointerId, event.clientX, event.clientY)
    const onUp = (event: PointerEvent) => spin.up(event.pointerId)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)

    let frame = 0
    let last = 0
    let time = 0
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
      last = now
      time += dt
      spin.step(dt)
      spin.apply(key.group)
      key.group.position.y = Math.sin(time * 1.6) * 0.06
      key.gem.emissiveIntensity = 1 + Math.sin(time * 3) * 0.5
      renderer.render(scene, camera)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      key.dispose()
      environment.dispose()
      renderer.dispose()
      canvas.remove()
    }
  }, [])

  return <div ref={host} className={className} role="img" aria-label={label} style={className ? undefined : { width: '100%', height: '100%' }} />
}
