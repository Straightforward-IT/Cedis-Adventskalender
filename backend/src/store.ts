import { MongoClient } from 'mongodb'
import type { Collection } from 'mongodb'
import { emptyProgress, mergeProgress, parseShop } from './calendars.ts'
import type { CalendarPatch, CalendarRecord, ProgressData } from './calendars.ts'
import type { WishRecord, WishStatus } from './wishes.ts'

/**
 * Ablage der Kalender und Spielstände.
 */
export interface CalendarStore {
  /** false, wenn die ID schon vergeben ist. */
  create(record: CalendarRecord): Promise<boolean>
  get(id: string): Promise<CalendarRecord | null>
  update(id: string, patch: CalendarPatch): Promise<CalendarRecord | null>
  getProgress(id: string): Promise<ProgressData | null>
  /** Führt den Stand mit dem gespeicherten zusammen und liefert das Ergebnis. */
  mergeProgress(id: string, incoming: ProgressData): Promise<ProgressData>
  /** Rohdaten für die Statistikseite. */
  stats(): Promise<StatsSource>
  addWish(wish: WishRecord): Promise<void>
  /** Wunschzettel, neueste zuerst – wahlweise nur einer Straße und/oder mit bestimmtem Status. */
  wishes(filter: WishFilter): Promise<WishRecord[]>
  setWishStatus(id: string, status: WishStatus): Promise<WishRecord | null>
  ping(): Promise<boolean>
  close(): Promise<void>
}

export interface WishFilter {
  calendarId?: string
  status?: WishStatus | WishStatus[]
  limit: number
}

function matchesWish(wish: WishRecord, filter: WishFilter): boolean {
  if (filter.calendarId !== undefined && wish.calendarId !== filter.calendarId) return false
  if (filter.status === undefined) return true
  return Array.isArray(filter.status) ? filter.status.includes(wish.status) : wish.status === filter.status
}

/** Alle Kalender (ohne Verwaltungs-Schlüssel) und alle Spielstände – für die Statistikseite. */
export interface StatsSource {
  calendars: Omit<CalendarRecord, 'adminTokenHash'>[]
  progress: (ProgressData & { id: string; updatedAt: Date | null })[]
}

/** Der Verwaltungs-Schlüssel (auch als Hash) verlässt den Server nie über die Statistik. */
function withoutToken(record: CalendarRecord): Omit<CalendarRecord, 'adminTokenHash'> {
  const copy: Partial<CalendarRecord> = { ...record }
  delete copy.adminTokenHash
  return copy as Omit<CalendarRecord, 'adminTokenHash'>
}

const clone = <T>(value: T): T => structuredClone(value)

/** Für Tests und für die lokale Entwicklung ohne MONGODB_URI. */
export function createMemoryStore(): CalendarStore {
  const calendars = new Map<string, CalendarRecord>()
  const progress = new Map<string, ProgressData>()
  const wishes: WishRecord[] = []
  return {
    async create(record) {
      if (calendars.has(record.id)) return false
      calendars.set(record.id, clone(record))
      return true
    },
    async get(id) {
      const record = calendars.get(id)
      return record ? clone(record) : null
    },
    async update(id, patch) {
      const record = calendars.get(id)
      if (!record) return null
      const next = { ...record, ...clone(patch) }
      calendars.set(id, next)
      return clone(next)
    },
    async getProgress(id) {
      const stored = progress.get(id)
      return stored ? clone(stored) : null
    },
    async mergeProgress(id, incoming) {
      const merged = mergeProgress(progress.get(id) ?? emptyProgress(), incoming)
      progress.set(id, clone(merged))
      return merged
    },
    async stats() {
      return {
        calendars: [...calendars.values()].map((record) => withoutToken(clone(record))),
        progress: [...progress].map(([id, p]) => ({ ...clone(p), id, updatedAt: null })),
      }
    },
    async addWish(wish) {
      wishes.push(clone(wish))
    },
    async wishes(filter) {
      return wishes
        .filter((wish) => matchesWish(wish, filter))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, filter.limit)
        .map(clone)
    },
    async setWishStatus(id, status) {
      const wish = wishes.find((entry) => entry.id === id)
      if (!wish) return null
      wish.status = status
      return clone(wish)
    },
    async ping() {
      return true
    },
    async close() {},
  }
}

interface CalendarDoc extends Omit<CalendarRecord, 'id' | 'rewards'> {
  _id: string
  rewards: Record<string, string>
}

interface ProgressDoc extends Omit<ProgressData, 'keys' | 'completed' | 'games'> {
  _id: string
  keys: Record<string, string>
  completed: Record<string, string>
  games: Record<string, unknown>
  updatedAt: Date
}

interface WishDoc extends Omit<WishRecord, 'id'> {
  _id: string
}

function toWish(doc: WishDoc): WishRecord {
  const { _id, ...rest } = doc
  return { ...rest, id: _id }
}

function toRecord(doc: CalendarDoc): CalendarRecord {
  const { _id, ...rest } = doc
  return { ...rest, id: _id, rewards: rest.rewards ?? {} }
}

function toProgress(doc: ProgressDoc): ProgressData {
  return {
    keys: doc.keys ?? {},
    completed: doc.completed ?? {},
    games: doc.games ?? {},
    hintSeen: doc.hintSeen === true,
    squirrels: doc.squirrels ?? 0,
    names: doc.names ?? {},
    // Stände von vor den Münzen haben noch keine Einkäufe.
    shop: parseShop(doc.shop),
  }
}

/**
 * Verbindet sich im Hintergrund: Ist die Datenbank beim Start nicht erreichbar, läuft der Server
 * trotzdem (der bisherige Kalender braucht sie nicht), und jede Anfrage versucht es erneut.
 */
export function createMongoStore(uri: string): CalendarStore {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000, appName: 'weihnachtsstrasse' })
  client.connect().catch((error: unknown) => {
    console.error('MongoDB nicht erreichbar:', error instanceof Error ? error.message : error)
  })
  // Ohne Datenbanknamen in der URI nicht in „test“ schreiben.
  const db = client.db(new URL(uri.replace(/^mongodb(\+srv)?:/, 'http:')).pathname.slice(1) || 'adventskalender')
  const calendars: Collection<CalendarDoc> = db.collection('calendars')
  const progress: Collection<ProgressDoc> = db.collection('progress')
  const wishes: Collection<WishDoc> = db.collection('wishes')
  wishes.createIndex({ status: 1, createdAt: -1 }).catch(() => undefined)
  wishes.createIndex({ calendarId: 1, createdAt: -1 }).catch(() => undefined)

  return {
    async create(record) {
      const { id, ...rest } = record
      try {
        await calendars.insertOne({ ...rest, _id: id })
        return true
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return false
        throw error
      }
    },
    async get(id) {
      const doc = await calendars.findOne({ _id: id })
      return doc ? toRecord(doc) : null
    },
    async update(id, patch) {
      // Nur erlaubte Felder.
      const allowed: Partial<CalendarDoc> = {}
      if (patch.recipientName !== undefined) allowed.recipientName = patch.recipientName
      if (patch.greeting !== undefined) allowed.greeting = patch.greeting
      if (patch.mode !== undefined) allowed.mode = patch.mode
      if (patch.snow !== undefined) allowed.snow = patch.snow
      if (patch.rewards !== undefined) allowed.rewards = patch.rewards
      const doc = await calendars.findOneAndUpdate({ _id: id }, { $set: allowed }, { returnDocument: 'after' })
      return doc ? toRecord(doc) : null
    },
    async getProgress(id) {
      const doc = await progress.findOne({ _id: id })
      return doc ? toProgress(doc) : null
    },
    async mergeProgress(id, incoming) {
      // Zwei Geräte gleichzeitig: mit Versionsprüfung wiederholen, bis nichts verloren geht.
      for (let attempt = 0; attempt < 5; attempt++) {
        const doc = await progress.findOne({ _id: id })
        const merged = mergeProgress(doc ? toProgress(doc) : emptyProgress(), incoming)
        const updatedAt = new Date()
        if (!doc) {
          try {
            await progress.insertOne({ _id: id, ...merged, updatedAt })
            return merged
          } catch (error) {
            if ((error as { code?: number }).code === 11000) continue
            throw error
          }
        }
        const result = await progress.updateOne(
          { _id: id, updatedAt: doc.updatedAt },
          { $set: { ...merged, updatedAt } },
        )
        if (result.matchedCount === 1) return merged
      }
      throw new Error('Fortschritt konnte nicht gespeichert werden (zu viele gleichzeitige Änderungen)')
    },
    async stats() {
      const [calendarDocs, progressDocs] = await Promise.all([
        calendars.find({}, { projection: { adminTokenHash: 0 } }).sort({ createdAt: -1 }).toArray(),
        progress.find({}).toArray(),
      ])
      return {
        calendars: calendarDocs.map((doc) => withoutToken(toRecord(doc))),
        progress: progressDocs.map((doc) => ({ ...toProgress(doc), id: doc._id, updatedAt: doc.updatedAt ?? null })),
      }
    },
    async addWish(wish) {
      const { id, ...rest } = wish
      await wishes.insertOne({ ...rest, _id: id })
    },
    async wishes(filter) {
      const query: Record<string, unknown> = {}
      if (filter.calendarId !== undefined) query.calendarId = filter.calendarId
      if (filter.status !== undefined) query.status = Array.isArray(filter.status) ? { $in: filter.status } : filter.status
      const docs = await wishes.find(query).sort({ createdAt: -1 }).limit(filter.limit).toArray()
      return docs.map(toWish)
    },
    async setWishStatus(id, status) {
      const doc = await wishes.findOneAndUpdate({ _id: id }, { $set: { status } }, { returnDocument: 'after' })
      return doc ? toWish(doc) : null
    },
    async ping() {
      try {
        await db.command({ ping: 1 })
        return true
      } catch {
        return false
      }
    },
    async close() {
      await client.close()
    },
  }
}

/**
 * Hängt den bisherigen Einzel-Kalender als festen Eintrag davor. Er liegt nicht in der
 * Datenbank und läuft deshalb auch ohne sie weiter.
 */
export function withLegacyCalendar(store: CalendarStore, legacy: CalendarRecord | null): CalendarStore {
  if (!legacy) return store
  return {
    ...store,
    async create(record) {
      return record.id === legacy.id ? false : store.create(record)
    },
    async get(id) {
      return id === legacy.id ? clone(legacy) : store.get(id)
    },
    async update(id, patch) {
      return id === legacy.id ? null : store.update(id, patch)
    },
  }
}
