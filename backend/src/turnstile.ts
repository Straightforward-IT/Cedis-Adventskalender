/** Prüft, ob ein Mensch den Kalender anlegt. */
export type HumanVerifier = (token: string, ip: string | undefined) => Promise<boolean>

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/** Cloudflare Turnstile. Ohne Geheimnis (lokale Entwicklung) wird jede Anfrage durchgelassen. */
export function createTurnstileVerifier(secret: string | null, fetchImpl: typeof fetch = fetch): HumanVerifier {
  if (!secret) return async () => true
  return async (token, ip) => {
    if (!token || token.length > 4096) return false
    const form = new URLSearchParams({ secret, response: token })
    if (ip) form.set('remoteip', ip)
    try {
      const response = await fetchImpl(VERIFY_URL, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(8000),
      })
      const body = (await response.json()) as { success?: unknown }
      return body.success === true
    } catch (error) {
      console.error('Turnstile:', error instanceof Error ? error.message : error)
      return false
    }
  }
}
