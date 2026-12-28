import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../../src/sim/game.ts'
import { hz } from '../../src/shared/balance.ts'
import { config, worlds } from '../setup.ts'

test('Seeded headless matches reach both outcomes', () => {
  const results = new Set<string>()
  for (const [map, gnomes, seed] of [
    [0, 1, 10],
    [0, 3, 10],
    [0, 3, 128],
    [1, 4, 10],
    [2, 6, 10],
    [0, 2, 4712],
    [1, 4, 1820366],
  ]) {
    const g = new Game(worlds[map], { ...config, hunt: true, map, gnomes }, seed)
    g.fiend.bot = true
    while (!g.winner && g.t < 1500) g.step()
    assert.ok(g.winner, worlds[map].name)
    results.add(g.winner)
  }
  assert.deepEqual(results, new Set(['Gnomes', 'Fiend']))
})

test('Bots build a working economy on every starting plot', () => {
  for (const index of [0, 1, 2]) {
    const world = worlds[index]
    for (const plot of world.plots) {
      const g = new Game(world, { ...config, map: index, hunt: true, gnomes: 1 }, 9999)
      const bot = g.players[1]
      bot.plot = plot
      for (let i = 0; i < 280 * hz; i++) g.step()
      assert.ok(g.own(bot, 'Market').length, world.name + ' #' + plot.id + ' ' + bot.notice)
    }
  }
})
