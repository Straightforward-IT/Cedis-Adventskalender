import type { OwnWish, Wish } from '../api/types.ts'

/** Ein Zettel, wie ihn Wunschbrett und Leseansicht zeigen. */
export interface BoardWish extends Wish {
  own: boolean
  pending: boolean
}

/** Am Wunschbrett steht nur der Anfangsbuchstabe: „Mia“ → „M.“ (leer bleibt leer). */
export function initialOf(name: string): string {
  const first = [...name.trim()][0]
  return first ? `${first.toLocaleUpperCase('de-DE')}.` : ''
}

/**
 * Alle Zettel fürs Wunschbrett – unterschrieben nur mit dem Anfangsbuchstaben: die eigenen zuerst (auch die, die der Weihnachtsmann noch nicht
 * gelesen hat), danach die freigegebenen aller Straßen – jeder nur einmal.
 */
export function boardWishes(own: readonly OwnWish[], shared: readonly Wish[]): BoardWish[] {
  const ownIds = new Set(own.map((wish) => wish.id))
  return [
    ...own.map((wish) => ({ ...wish, name: initialOf(wish.name), own: true, pending: wish.status === 'pending' })),
    ...shared.filter((wish) => !ownIds.has(wish.id)).map((wish) => ({ ...wish, name: initialOf(wish.name), own: false, pending: false })),
  ]
}
