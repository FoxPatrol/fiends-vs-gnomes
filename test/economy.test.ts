import test from 'node:test'
import assert from 'node:assert/strict'
import { bulk, limits, market, moleCap, buildings, carts, crystalPrice, gifts, start } from '../src/shared/balance.ts'
import type { Command, Fields } from '../src/shared/model.ts'
import { nameOf, TEXT } from '../src/shared/text.ts'
import { arena, match } from './setup.ts'
import { hurt } from '../src/sim/combat.ts'

test('A group upgrade starts only the own Walls, each once, and charges each once', () => {
  const { g, p, site, build, run } = match(2)
  const q = g.players[2]
  Object.assign(q.unit, q.plot.stand)
  p.gold = 1000
  q.gold = 1000
  const own = [build('Wall', site.gate), build('Wall', site.towers[0])]
  g.command(q, { action: 'build', key: 'Wall', ...q.plot.gate })
  const foreign = g.own(q, 'Wall').at(-1)!
  run(10)
  const cost = buildings.Wall[own[0].level].g
  const before = p.gold
  g.command(p, { action: 'upgrade', ids: [own[0].id, own[1].id, foreign.id, own[0].id] })
  assert.ok(own[0].finish > 0)
  assert.ok(own[1].finish > 0)
  assert.equal(foreign.finish, 0)
  assert.equal(p.gold, before - 2 * cost)
})

test('Costs, prerequisites, delayed upgrades, income, refunds and Mint cache', () => {
  const { g, p, r, site, build, run } = match()
  const refunds = (id: number) =>
    g
      .view(id)
      .events.filter((e) => e.kind === 'sell')
      .map((e) => e.text)
  const a = build('Mint', site.home)
  assert.equal(p.gold, 30)
  run(4)
  assert.equal(p.gold, 30)
  run(1)
  assert.equal(p.gold, 31)
  p.gold = 100
  const up: Command = { action: 'upgrade', id: a.id }
  g.command(p, up)
  assert.equal(a.finish, 0)
  build('Wall', site.gate)
  run(5)
  g.command(p, up)
  assert.equal(a.level, 1)
  run(5)
  assert.equal(a.level, 2)
  assert.equal(p.income, 2)
  const gold = p.gold
  g.command(r, { action: 'sell', id: a.id })
  assert.ok(g.byId(a.id))
  g.command(p, { action: 'sell', id: a.id })
  run(1.95)
  assert.ok(g.byId(a.id))
  assert.equal(p.gold, gold)
  assert.deepEqual(refunds(p.id), [])
  run(0.05)
  assert.equal(g.byId(a.id), undefined)
  assert.equal(p.gold, gold + 50)
  assert.deepEqual(refunds(p.id), ['+50g'])
  assert.deepEqual(refunds(r.id), [])
  assert.ok(g.drops.some((d) => d.cache && d.value === 25))
})

test('Unbuildable terrain, units, occupied space, distance and affordability are checked', () => {
  const { g, p, site, build } = match()
  build('Wall', p.unit)
  build('Wall', g.pit())
  build('Wall', { x: 0, y: 0 })
  assert.equal(g.own(p).length, 1)
  build('Tower', site.gate)
  build('Wall', site.gate)
  build('Tower', site.towers[0])
  assert.equal(g.own(p).length, 2)
  assert.equal(p.gold, 14)
})

test('Market, crystal mining, training and shaft income', () => {
  const { g, p, q, run, build, site } = match(2)
  p.gold = 5000
  const stall = build('Market', site.market)
  const burrow = build('Burrow', site.home)
  run(5)
  g.command(p, { action: 'trade', key: 'buy', id: stall.id })
  assert.equal(g.price, market.price + market.step)
  // Every Gnome sees the trade.
  for (const seat of [p, q]) assert.ok(g.view(seat.id).events.some((e) => e.kind === 'buy' && e.text === '+10c -155g'))
  assert.equal(p.crystal, 10)
  g.command(p, { action: 'train', key: 'Mole', tier: 2, id: burrow.id })
  run(18)
  assert.ok(p.crystal > 10)
  p.crystal = 33
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  run(5)
  assert.ok(build('Shaft', site.towers[0]))
  run(5)
  assert.equal(p.income, 1)
})

test('Bulk trades charge the sum of ten sequential lot prices', () => {
  const { g, p, site, build, run } = match()
  p.gold = 5000
  const stall = build('Market', site.market)
  run(5)
  const before = p.gold
  // From 155: 10 * 155 + 225. From 205: 10 * 205 - 325.
  const bought = 1775,
    sold = 1725
  const cmd: Command = { action: 'trade', key: 'buy', id: stall.id, tier: 2 }
  g.command(p, cmd)
  assert.equal(p.gold, before - bought)
  assert.equal(p.crystal, 100)
  assert.equal(g.price, 205)
  g.command(p, { ...cmd, key: 'sell' })
  assert.equal(p.gold, before - bought + sold)
  assert.ok(g.view(p.id).events.some((e) => e.kind === 'sell' && e.text === TEXT.combat.sold(100, sold)))
  assert.equal(p.crystal, 0)
  assert.equal(g.price, 155)
})

test('Crowded Mint exposes effective production and the original five-percent penalty', () => {
  const { g, p, run } = arena(2)
  const ally = g.players[2]
  Object.assign(p.unit, { x: 20, y: 20 })
  Object.assign(ally.unit, { x: 28, y: 20 })
  g.command(p, { action: 'build', key: 'Mint', x: 22, y: 20 })
  g.command(ally, { action: 'build', key: 'Mint', x: 30, y: 20 })
  run(5)
  const mint = g.view(p.id).units.find((a) => a.owner === p.id && a.kind === 'Mint')
  assert.ok(mint)
  assert.equal(mint.incomePenalty, 0.05)
  assert.equal(mint.incomeRate, 0.95)
  assert.equal(p.income, 0.95)
})

test('Burrow offers one of each cart size, consumes gold and validates ownership', () => {
  const { g, p, q, run } = match(3)
  Object.assign(p.unit, p.plot.stand)
  g.command(p, { action: 'build', key: 'Burrow', ...p.plot.home })
  assert.equal(g.own(p, 'Burrow').length, 0)
  p.gold = 40000
  g.command(p, { action: 'build', key: 'Burrow', ...p.plot.home })
  run(5)
  const burrow = g.own(p, 'Burrow')[0]
  for (let tier = 1; tier <= 3; tier++) {
    const order: Command = { action: 'train', key: 'Cart', tier, id: burrow.id }
    g.command(p, order)
    g.command(p, order)
    g.command(q, order)
  }
  assert.deepEqual(
    g.own(p, 'Cart').map((c) => c.hp),
    carts.map((c) => c.hp),
  )
  assert.equal(p.gold, 40000 - 256 - 1024 - 4096 - 20480)
  assert.equal(g.own(q, 'Cart').length, 0)
})

test('Demolition stays solid for two seconds and cannot refund a building lost in combat', () => {
  const { g, r, p, site, build, run } = match()
  const wall = build('Wall', site.gate)
  const gold = p.gold
  g.command(p, { action: 'sell', id: wall.id })
  run(1)
  g.command(p, { action: 'sell', id: wall.id })
  assert.equal(wall.demolishAt, 2)
  assert.equal(g.grid.fits(wall.x, wall.y, 1), false)
  hurt(g, r, wall, 500)
  run(1.5)
  assert.equal(g.grid.fits(wall.x, wall.y, 1), true)
  assert.equal(p.gold, gold)
})

test('Pit purchases use six slots and fully refund, crystal is one-way', () => {
  const { g, r, run, site } = match(1, true)
  run(start)
  r.gold = 64600
  g.command(r, { action: 'crystal' })
  assert.equal(r.crystal, 1)
  for (let i = 0; i < 7; i++) g.command(r, { action: 'buy', key: 'Claw' })
  assert.equal(r.bonus('Claw'), 12)
  assert.equal(r.items.length, 6)
  g.command(r, { action: 'sellItem', tier: 3 })
  assert.equal(r.gold, 100)
  Object.assign(r.unit, site.stand)
  g.command(r, { action: 'sellItem' } as Command)
  assert.equal(r.items.length, 5)
})

test('A sold item leaves its slot empty, and the next purchase fills the first empty slot', () => {
  const { g, r } = arena()
  r.gold = 1e4
  const bag = () => Object.fromEntries(r.items.map((i) => [i.slot, i.name]))
  for (const key of ['Claw', 'Bracers', 'Armour'] as const) g.command(r, { action: 'buy', key })
  g.command(r, { action: 'sellItem', tier: 1 })
  assert.deepEqual(bag(), { 1: 'Bracers', 2: 'Armour' })
  const gold = r.gold
  g.command(r, { action: 'sellItem', tier: 1 })
  assert.equal(r.gold, gold, 'an empty slot sells nothing')
  g.command(r, { action: 'buy', key: 'Helmet' })
  assert.deepEqual(bag(), { 0: 'Helmet', 1: 'Bracers', 2: 'Armour' })
})

test('Purchasing a Pauldron immediately fills the Fiend health to its new maximum', () => {
  const { g, r } = arena()
  r.gold = 100
  r.unit.hp = 100
  g.command(r, { action: 'buy', key: 'Pauldron', tier: 1 })
  assert.equal(r.unit.max, 750)
  assert.equal(r.unit.hp, 750)
})

test('Each building stops at its limit', () => {
  const { g, p, build } = arena()
  p.gold = p.crystal = 1e9
  const spots = [
    { x: 22, y: 20 },
    { x: 16, y: 20 },
    { x: 20, y: 15 },
    { x: 20, y: 24 },
  ]
  for (const kind of ['Mint', 'Burrow', 'Granary'] as const) {
    for (const spot of spots) build(kind, spot)
    assert.equal(g.own(p, kind).length, limits[kind], kind)
    assert.equal(p.notice, nameOf(kind) + ' limit reached')
    for (const a of g.own(p, kind)) g.remove(a)
    g.rubble.length = 0
    g.units = g.units.filter((u) => u.hp > 0)
  }
})

test('Sellswords come from a Hall and Moles from a Burrow, up to their limits', () => {
  const { g, p, build, run } = arena()
  g.w.mines.push({ x: 35, y: 20 })
  p.gold = 1e9
  const hall = build('Hall', { x: 22, y: 17 }),
    burrow = build('Burrow', { x: 22, y: 22 })
  run(5)
  const train = (key: Fields['train']['key'], id: number, times: number) => {
    for (let i = 0; i < times; i++) g.command(p, { action: 'train', key, id, tier: 1 })
  }
  train('Sellsword', burrow.id, 1)
  train('Mole', hall.id, 1)
  assert.equal(g.own(p, 'Sellsword').length + g.own(p, 'Mole').length, 0)
  train('Sellsword', hall.id, limits.Sellsword + 1)
  assert.equal(g.own(p, 'Sellsword').length, limits.Sellsword)
  train('Mole', burrow.id, moleCap(0) + 1)
  assert.equal(g.own(p, 'Mole').length, moleCap(0))
  build('Granary', { x: 17, y: 17 })
  run(5)
  train('Mole', burrow.id, moleCap(1))
  assert.equal(g.own(p, 'Mole').length, moleCap(1))
})

const GIFTS = [
  { key: 'gold', stock: 'gold', amount: gifts.gold },
  { key: 'resource', stock: 'crystal', amount: gifts.crystal },
] as const

for (const gift of GIFTS) {
  test(`give ${gift.key} with tier 2 moves bulk gifts`, () => {
    const { g, p, q, run } = match(2)
    run(gifts.from)
    const before = q[gift.stock]
    p[gift.stock] = gift.amount * bulk
    g.command(p, { action: 'give', id: q.id, key: gift.key, tier: 2 })
    assert.equal(q[gift.stock] - before, gift.amount * bulk)
    assert.equal(p[gift.stock], 0)
  })

  test(`give ${gift.key} without tier moves one gift`, () => {
    const { g, p, q, run } = match(2)
    run(gifts.from)
    const before = q[gift.stock]
    p[gift.stock] = gift.amount * bulk
    g.command(p, { action: 'give', id: q.id, key: gift.key })
    assert.equal(q[gift.stock] - before, gift.amount)
    assert.equal(p[gift.stock], gift.amount * (bulk - 1))
  })

  test(`give ${gift.key} with tier 2 and too little stock moves nothing`, () => {
    const { g, p, q, run } = match(2)
    run(gifts.from)
    const before = q[gift.stock]
    p[gift.stock] = gift.amount * bulk - 1
    g.command(p, { action: 'give', id: q.id, key: gift.key, tier: 2 })
    assert.equal(q[gift.stock], before)
    assert.equal(p[gift.stock], gift.amount * bulk - 1)
  })
}

test('Pit crystal with tier 2 buys bulk crystal at bulk times the price', () => {
  const { g, r, run } = match(1, true)
  run(start)
  r.gold = crystalPrice.g * bulk
  g.command(r, { action: 'crystal', tier: 2 })
  assert.equal(r.crystal, bulk)
  assert.equal(r.gold, 0)
})

test('Pit crystal with tier 2 and too little gold buys nothing', () => {
  const { g, r, run } = match(1, true)
  run(start)
  r.gold = crystalPrice.g * bulk - 1
  g.command(r, { action: 'crystal', tier: 2 })
  assert.equal(r.crystal, 0)
  assert.equal(r.gold, crystalPrice.g * bulk - 1)
})

test('Pit crystal without tier buys one crystal', () => {
  const { g, r, run } = match(1, true)
  run(start)
  r.gold = crystalPrice.g * bulk
  g.command(r, { action: 'crystal' })
  assert.equal(r.crystal, 1)
  assert.equal(r.gold, crystalPrice.g * (bulk - 1))
})

test('Building names are distinct, Mint reads Foundry and Wall keeps its name', () => {
  const names = Object.keys(buildings).map(nameOf)
  assert.equal(new Set(names).size, names.length)
  assert.equal(nameOf('Mint'), 'Foundry')
  assert.equal(nameOf('Wall'), 'Wall')
})
