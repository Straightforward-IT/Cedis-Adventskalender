/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Adresse des Backends, z. B. https://meine-app.herokuapp.com. Leer = gleiche Herkunft. */
  readonly VITE_API_URL?: string
  /** Aktiviert /dev auch in einem ausdrücklich dafür gebauten Vorschau-Build. */
  readonly VITE_DEV_PREVIEW?: string
  /** ID des bisherigen Einzel-Kalenders (Standard: weihnachtsstrasse). Leer = keiner. */
  readonly VITE_LEGACY_CALENDAR_ID?: string
  /** Öffentlicher Schlüssel für Cloudflare Turnstile beim Anlegen. Leer = ohne Prüfung. */
  readonly VITE_TURNSTILE_SITEKEY?: string
  /** Öffentliche Adresse des Frontends für Links und QR-Codes, z. B. https://adventskalender.bleck.it. */
  readonly VITE_PUBLIC_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
