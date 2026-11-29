import { useEffect, useRef } from 'react'

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITEKEY ?? ''
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string
  remove(id: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let loading: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile fehlt')))
    script.onerror = () => reject(new Error('Turnstile lässt sich nicht laden'))
    document.head.append(script)
  })
  return loading
}

export const turnstileEnabled = SITE_KEY !== ''

/** Bot-Schutz von Cloudflare beim Anlegen. Ohne Site-Key (lokal) wird nichts angezeigt. */
export function Turnstile({ onToken }: { onToken(token: string | null): void }) {
  const box = useRef<HTMLDivElement>(null)
  const callback = useRef(onToken)
  useEffect(() => {
    callback.current = onToken
  }, [onToken])

  useEffect(() => {
    if (!turnstileEnabled || !box.current) return
    let widget: string | null = null
    let cancelled = false
    void loadTurnstile().then((api) => {
      if (cancelled || !box.current) return
      widget = api.render(box.current, {
        sitekey: SITE_KEY,
        language: 'de',
        callback: (token: string) => callback.current(token),
        'expired-callback': () => callback.current(null),
        'error-callback': () => callback.current(null),
      })
    })
    return () => {
      cancelled = true
      if (widget) window.turnstile?.remove(widget)
    }
  }, [])

  return turnstileEnabled ? <div ref={box} className="turnstile" /> : null
}
