import { describe, expect, it } from 'vitest'
import { LiveBoard } from './boardStats.ts'

describe('LiveBoard', () => {
  it('zählt eigene Treffer sofort zu den Serverzahlen dazu', () => {
    const board = new LiveBoard()
    expect(board.fromOwn({ doorsOpened: 1, squirrels: 2 })).toBeNull()
    expect(board.fromServer({ streets: 10, doorsOpened: 4, squirrels: 3 }, { doorsOpened: 1, squirrels: 2 })).toEqual({
      streets: 10,
      doorsOpened: 4,
      squirrels: 3,
    })
    expect(board.fromOwn({ doorsOpened: 2, squirrels: 5 })).toEqual({ streets: 10, doorsOpened: 5, squirrels: 6 })
  })

  it('springt nicht zurück, wenn der Server einen Treffer noch nicht kennt', () => {
    const board = new LiveBoard()
    board.fromServer({ streets: 10, doorsOpened: 4, squirrels: 3 }, { doorsOpened: 1, squirrels: 0 })
    board.fromOwn({ doorsOpened: 1, squirrels: 2 })
    // Alter Stand vom Server, der eigene Stand ist aber schon bei 2.
    expect(board.fromServer({ streets: 10, doorsOpened: 4, squirrels: 3 }, { doorsOpened: 1, squirrels: 2 }).squirrels).toBe(5)
    // Jetzt kennt der Server die Treffer – und andere haben auch getroffen.
    expect(board.fromServer({ streets: 11, doorsOpened: 4, squirrels: 7 }, { doorsOpened: 1, squirrels: 2 })).toEqual({
      streets: 11,
      doorsOpened: 4,
      squirrels: 7,
    })
  })
})
