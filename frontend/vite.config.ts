import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Vorerst ist die Dev-Vorschau (/dev) auch im veröffentlichten Build erreichbar.
// Abschalten: diese Zeile löschen – oder beim Bauen VITE_DEV_PREVIEW=false setzen.
process.env.VITE_DEV_PREVIEW ??= 'true'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    // In der Entwicklung läuft das Backend lokal; im Betrieb zeigt VITE_API_URL auf Heroku.
    proxy: {
      '/api': process.env.BACKEND_URL ?? 'http://localhost:2412',
      // Für /dev/stats: die Zahlen der Produktion auch lokal ansehen (ohne CORS-Freigabe für localhost).
      '/prod-api': {
        target: process.env.PROD_BACKEND_URL ?? 'https://cedis-adventskalender-2500ece77636.herokuapp.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/prod-api/, '/api'),
      },
    },
    // Erlaubt das Testen auf dem Handy über einen Cloudflare-Tunnel (siehe README).
    allowedHosts: ['.trycloudflare.com'],
  },
  build: {
    // Nicht „assets“: Unter den alten Adressen haben manche Browser fälschlich index.html gespeichert
    // (siehe public/_headers) – neue Adressen holen sie da wieder heraus.
    assetsDir: 'static',
    // three.js steckt im Chunk der 3D-Szene, der neben der Oberfläche nachgeladen wird.
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
