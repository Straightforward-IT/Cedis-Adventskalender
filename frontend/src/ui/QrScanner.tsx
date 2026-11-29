import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { readPattern } from '../lib/doorPattern.ts'
import { placeName } from '../lib/places.ts'
import { closeModal, submitPattern, submitScan, submitTypedKey } from '../state/flow.ts'
import { IconClose } from './icons.tsx'

const NOT_A_KEY = 'Das ist kein Türchen-Code. Such das bunte Plättchen auf der Box.'
/** Pause zwischen zwei Erkennungsversuchen – schont den Akku, reicht für flüssiges Scannen. */
const SCAN_INTERVAL_MS = 120
/** Nur die Mitte des Bildes (wo der Rahmen ist) wird ausgewertet – schneller und genauer. */
const CROP = 0.7
/** Jedes wievielte Bild zusätzlich nach alten QR-Codes durchsucht wird (die sind langsamer zu lesen). */
const QR_EVERY = 4

/** Der QR-Leser (WebAssembly) wird erst geladen, wenn er gebraucht wird – nur alte Boxen tragen QR-Codes. */
const qrReader = () => import('../lib/barcode.ts')

/**
 * Das bunte Plättchen der Box als Schlüssel: Kamera draufhalten. Falls die Kamera nicht will,
 * lässt es sich fotografieren oder der dreistellige Code abtippen, der klein darauf steht.
 */
export default function QrScanner({ day }: { day: number }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  // Ohne Kamera-Schnittstelle (unsichere Verbindung, alter Browser) gleich Foto und Eintippen anbieten.
  const [camera, setCamera] = useState<'starting' | 'scanning' | 'unavailable'>(() =>
    'mediaDevices' in navigator ? 'starting' : 'unavailable',
  )
  const [hint, setHint] = useState<string | null>(null)
  const [typing, setTyping] = useState(false)
  const [code, setCode] = useState('')

  useEffect(() => {
    const video = videoRef.current
    if (!video || !('mediaDevices' in navigator)) return
    let done = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })

    let frame = 0
    let previous: string | null = null
    /** Schon beim Server nachgefragte Muster – jedes nur einmal, das schont das Anfrage-Limit. */
    const asked = new Set<string>()

    const scanFrame = async () => {
      if (done || !context) return
      const width = video.videoWidth
      const height = video.videoHeight
      if (width > 0 && height > 0) {
        const size = Math.round(Math.min(width, height) * CROP)
        canvas.width = size
        canvas.height = size
        context.drawImage(video, (width - size) / 2, (height - size) / 2, size, size, 0, 0, size, size)
        const image = context.getImageData(0, 0, size, size)
        const pattern = readPattern(image)
        // Zweimal hintereinander dasselbe gelesen – dann ist es kein Zufallstreffer im Wackeln.
        if (pattern && pattern === previous && !asked.has(pattern)) {
          asked.add(pattern)
          done = true
          submitPattern(pattern, day)
          return
        }
        previous = pattern
        frame++
        if (!pattern && frame % QR_EVERY === 0) {
          try {
            const text = await (await qrReader()).decode(image)
            if (done) return
            if (text !== null) {
              if (submitScan(text, day)) {
                done = true
                return
              }
              setHint(NOT_A_KEY)
            }
          } catch {
            // Einzelbild nicht lesbar – nächster Versuch
          }
        }
      }
      timer = setTimeout(() => void scanFrame(), SCAN_INTERVAL_MS)
    }

    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        // Hohe Auflösung: Die Codes sind nur 2,5 cm groß.
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      .then(async (media) => {
        if (done) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        video.srcObject = media
        await video.play()
        setCamera('scanning')
        void scanFrame()
      })
      .catch(() => {
        if (!done) setCamera('unavailable')
      })

    return () => {
      done = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [day])

  const scanPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      // Erst das Farbmuster (Plättchen in der Bildmitte), dann ein alter QR-Code.
      const bitmap = await createImageBitmap(file)
      const size = Math.min(bitmap.width, bitmap.height)
      const crop = Math.round(size * CROP)
      const canvas = document.createElement('canvas')
      // Große Fotos verkleinern – das Plättchen bleibt trotzdem gut lesbar.
      const scale = Math.min(1, 900 / crop)
      canvas.width = canvas.height = Math.round(crop * scale)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Kein Zeichenbereich')
      context.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, canvas.width, canvas.height)
      const pattern = readPattern(context.getImageData(0, 0, canvas.width, canvas.height))
      if (pattern) {
        submitPattern(pattern, day)
        return
      }
      const text = await (await qrReader()).decode(file)
      if (text === null) setHint('Auf dem Foto war kein Plättchen zu erkennen. Fotografiere es mittig und aus der Nähe.')
      else if (!submitScan(text, day)) setHint(NOT_A_KEY)
    } catch {
      setHint('Das Foto ließ sich nicht lesen. Versuch es noch einmal.')
    }
  }

  const submitCode = (event: FormEvent) => {
    event.preventDefault()
    if (code.trim()) submitTypedKey(day, code)
  }

  const title = `Schlüssel für ${placeName(day)}`

  return (
    <div className="camera" role="dialog" aria-modal="true" aria-label={title}>
      <video ref={videoRef} className="camera__video" playsInline muted />
      <div className="camera__shade" aria-hidden="true" />

      <header className="camera__header">
        <h2>{title}</h2>
        <p>
          {camera === 'unavailable'
            ? 'Die Kamera lässt sich nicht öffnen. Fotografiere das Plättchen auf der Box oder tippe die drei Ziffern ein.'
            : `Halte das bunte Plättchen von Box ${day} mittig in den Rahmen.`}
        </p>
        <button type="button" className="camera__close" aria-label="Abbrechen" onClick={closeModal}>
          <IconClose />
        </button>
      </header>

      <div className="camera__frame" data-state={camera} aria-hidden="true" />

      <footer className="camera__footer">
        {hint && (
          <p className="camera__hint" role="status">
            {hint}
          </p>
        )}
        {typing ? (
          <form className="camera__form" onSubmit={submitCode}>
            <label htmlFor="door-code">Die drei Ziffern auf dem Plättchen</label>
            <input
              id="door-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="123"
              maxLength={16}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
            />
            <button type="submit" className="button" disabled={!code.trim()}>
              Aufschließen
            </button>
          </form>
        ) : (
          <div className="camera__choices">
            {camera === 'unavailable' && (
              <label className="button">
                Plättchen fotografieren
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="visually-hidden"
                  onChange={(event) => void scanPhoto(event)}
                />
              </label>
            )}
            <button type="button" className="button button--ghost" onClick={() => setTyping(true)}>
              Code eintippen
            </button>
          </div>
        )}
      </footer>
    </div>
  )
}
