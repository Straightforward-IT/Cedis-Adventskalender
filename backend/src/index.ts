import { createApp } from './app.ts'
import { formatIsoDate } from './calendar.ts'
import { loadConfig } from './config.ts'
import { createSnowService } from './snow.ts'
import { createMemoryStore, createMongoStore } from './store.ts'

const config = loadConfig()

if (!config.mongodbUri && config.isProduction) {
  throw new Error('MONGODB_URI fehlt – ohne Datenbank gingen angelegte Kalender beim Neustart verloren.')
}
const store = config.mongodbUri ? createMongoStore(config.mongodbUri) : createMemoryStore()

const app = createApp({ config, snow: createSnowService(), store })

const server = app.listen(config.port, (error?: Error) => {
  if (error) throw error
  console.log(`Weihnachtsstraße-API läuft auf Port ${config.port} (Kalenderjahr ${config.calendarYear})`)
  if (!config.mongodbUri) {
    console.warn('MONGODB_URI ist nicht gesetzt – Kalender liegen nur im Arbeitsspeicher.')
  }
  if (config.legacyCalendarId) {
    console.log(`Bisheriger Kalender erreichbar unter /c/${config.legacyCalendarId}`)
    if (config.usesDevSecret) {
      console.warn('QR_SECRET ist nicht gesetzt – es wird ein Entwicklungs-Geheimnis verwendet.')
    }
  }
  if (!config.turnstileSecret) {
    console.warn('TURNSTILE_SECRET ist nicht gesetzt – neue Kalender werden ohne Bot-Schutz angelegt.')
  }
  if (config.debugDate) {
    console.warn(`DEBUG_DATE aktiv: Der Server tut so, als wäre heute ${formatIsoDate(config.debugDate)}.`)
  }
})

// Heroku beendet Dynos mit SIGTERM – laufende Anfragen noch sauber beantworten.
process.on('SIGTERM', () => {
  server.close(() => {
    void store.close().finally(() => process.exit(0))
  })
})
