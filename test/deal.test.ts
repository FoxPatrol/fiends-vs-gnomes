import test from 'node:test'
import assert from 'node:assert/strict'
import { deal } from '../src/client/deal.ts'
import type { Command } from '../src/shared/model.ts'
import type { Player } from '../src/sim/player.ts'
import { market as prices } from '../src/shared/balance.ts'
import { hurt } from '../src/sim/combat.ts'
import { match } from './setup.ts'

// The deal a player hears for what happens between two snapshots, copied as the network would.
function hears(g: ReturnType<typeof match>['g'], p: Player, happens: () => void) {
  const last = structuredClone(g.view(p.id))
  happens()
  return deal(structuredClone(g.view(p.id)), last)
}

test('Items and crystal at the Pit sound like a deal, and a refused one does not', () => {
  const { g, r, skipTo } = match(1, true)
  skipTo(61)
  const order = (c: Command) => hears(g, r, () => g.command(r, c))
  r.gold = 0
  assert.equal(order({ action: 'buy', key: 'Boots', tier: 1 }), undefined)
  r.gold = r.crystal = 100_000
  assert.equal(order({ action: 'buy', key: 'Boots', tier: 1 }), 'buy')
  assert.equal(order({ action: 'crystal', tier: 1 }), 'buy')
  assert.equal(order({ action: 'sellItem', tier: 1 }), 'sell')
})

test('Only the Gnome who trades at the market hears the deal', () => {
  const { g, p, q, site, build, run } = match(2)
  p.gold = p.crystal = 10_000
  const market = build('Market', site.market)
  run(20)
  for (const key of ['buy', 'sell'] as const) {
    const trade = () => g.command(p, { action: 'trade', key, id: market.id, tier: 1 })
    assert.equal(hears(g, p, trade), key)
    assert.equal(hears(g, q, trade), undefined)
  }
  g.price = prices.floor
  assert.equal(
    hears(g, p, () => g.command(p, { action: 'trade', key: 'sell', id: market.id, tier: 1 })),
    'sell',
  )
})

test('A building rings when its sale pays, not when it is ordered or destroyed', () => {
  const { g, r, p, site, build, run } = match()
  p.gold = 1000
  const sold = build('Wall', site.gate)
  run(5)
  assert.equal(
    hears(g, p, () => g.command(p, { action: 'sell', id: sold.id })),
    undefined,
  )
  assert.equal(
    hears(g, p, () => run(2)),
    'sell',
  )
  const lost = build('Wall', site.gate)
  run(5)
  g.command(p, { action: 'sell', id: lost.id })
  assert.equal(
    hears(g, p, () => {
      g.step()
      hurt(g, r, lost, 9999)
      g.step()
    }),
    undefined,
  )
})

test('A sale that its owner does not live to see is silent', () => {
  const { g, r, p, site, build, run, skipTo } = match(2)
  p.gold = 1000
  const wall = build('Wall', site.gate)
  run(5)
  skipTo(61)
  g.command(p, { action: 'sell', id: wall.id })
  assert.equal(
    hears(g, p, () => {
      hurt(g, r, p.unit, 9999)
      g.step()
    }),
    undefined,
  )
  assert.equal(g.byId(wall.id), undefined)
})

test('A trained Mole sounds like a deal', () => {
  const { g, p, site, build, run } = match()
  p.gold = p.crystal = 10_000
  const burrow = build('Burrow', site.home)
  run(30)
  assert.equal(
    hears(g, p, () => g.command(p, { action: 'train', key: 'Mole', id: burrow.id, tier: 1 })),
    'buy',
  )
})
