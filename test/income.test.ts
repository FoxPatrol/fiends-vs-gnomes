import test from 'node:test'
import assert from 'node:assert/strict'
import { incomeTexts } from '../src/client/income.ts'
import { match } from './setup.ts'

test('Income text shows what was paid each second, to the Gnomes only', () => {
  const { g, p, r, build, run, site } = match()
  p.gold = 5000
  p.crystal = 100
  // The labels of one second, and the gold and crystal paid in it.
  const second = (seat = p.id) => {
    const { gold, crystal } = p
    const labels = Array.from({ length: 20 }, () => {
      const before = g.view(seat)
      run(0.05)
      return incomeTexts(before, g.view(seat))
    }).flat()
    return { labels: labels.map((n) => n.label).sort(), gold: p.gold - gold, crystal: p.crystal - crystal }
  }
  const mint = build('Mint', site.home)
  const burrow = build('Burrow', site.market)
  run(5)
  g.command(p, { action: 'train', key: 'Mole', tier: 2, id: burrow.id })
  g.command(p, { action: 'train', key: 'Mole', tier: 2, id: burrow.id })
  assert.equal(g.own(p, 'Mole').length, 2)
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  run(25)
  const apprentice = g.own(p, 'Builder').at(-1)!
  g.command(p, { action: 'build', key: 'Shaft', tier: 1, id: apprentice.id, ...site.towers[0] })
  run(5)
  assert.deepEqual(
    second(),
    { labels: ['+0.25c', '+0.25c', '+1g', '+1g'], gold: 2, crystal: 0.5 },
    'each Mole shows its own',
  )
  assert.deepEqual(second(r.id).labels, [], 'the Fiend sees none')
  mint.surge = g.t + 5
  assert.deepEqual(second().labels, ['+0.25c', '+0.25c', '+1.5g', '+1g'])
  g.command(p, { action: 'sell', id: mint.id })
  assert.deepEqual(second().labels, ['+0.25c', '+0.25c', '+1g'], 'a building being sold pays nothing')
})
