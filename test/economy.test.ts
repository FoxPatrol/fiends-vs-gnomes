import test from 'node:test'
import assert from 'node:assert/strict'
import {
  builder,
  bulk,
  limits,
  market,
  moleCap,
  buildings,
  carts,
  crystalPrice,
  gear,
  gifts,
  start,
} from '../src/shared/balance.ts'
import { distance, mid, shopCounter, type Command, type Fields, type Point } from '../src/shared/model.ts'
import { nameOf, TEXT } from '../src/shared/text.ts'
import { arena, match } from './setup.ts'
import { hurt } from '../src/sim/combat.ts'

const FUNDS = 1e9
const HOME = { x: 22, y: 20 }
const RIVAL_HOME = { x: 12, y: 22 }
const RIVAL_UNIT = { x: 12, y: 18 }
const SITE = { x: 16, y: 22 }
const FAR_SITE = { x: 4, y: 36 }
const BESIDE_FAR_SITE = { x: 6, y: 36 }
const FAR_GNOME = { x: 36, y: 4 }
const MINE = { x: 30, y: 22 }
const SHAFT_TIER = 2
const LOW_TIER = 0
const HIGH_TIER = 99
const SEND_TO = { x: 30, y: 30 }
const SEND_SECONDS = 8
const ARRIVED = 1.5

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
  assert.equal(g.view(p.id).events.find((e) => e.kind === 'sell')?.entityId, a.id)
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
  const armadillo = g.own(p, 'Builder').at(-1)!
  g.command(p, { action: 'build', key: 'Shaft', tier: 1, id: armadillo.id, ...site.towers[0] })
  assert.ok(g.own(p, 'Shaft').at(-1))
  run(5)
  assert.equal(p.income, 1)
})

// A Burrow with a ready Armadillo and a Mole, one still training, and a rival Burrow with a ready Armadillo.
function shaftScene() {
  const all = arena(2)
  const { g, p, q, run, build } = all
  p.gold = p.crystal = q.gold = q.crystal = FUNDS
  Object.assign(q.unit, RIVAL_UNIT)
  const rival = build('Burrow', RIVAL_HOME, q)
  const burrow = build('Burrow', HOME)
  run(buildings.Burrow[0].seconds)
  g.command(q, { action: 'train', key: 'Builder', id: rival.id })
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  const armadillo = g.own(p, 'Builder').at(-1)!
  const rivalArmadillo = g.own(q, 'Builder').at(-1)!
  run(builder.seconds)
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  const training = g.own(p, 'Builder').at(-1)!
  g.w.mines.push(MINE)
  g.command(p, { action: 'train', key: 'Mole', tier: 1, id: burrow.id })
  const mole = g.own(p, 'Mole').at(-1)!
  return { ...all, burrow, armadillo, training, mole, rivalArmadillo }
}
type Scene = ReturnType<typeof shaftScene>
type Attempt = { id?: number; tier: number; site: { x: number; y: number }; gnome?: { x: number; y: number } }
const REFUSALS: [string, (s: Scene) => Partial<Attempt>][] = [
  ['no id', () => ({ id: undefined })],
  ["another player's Armadillo", (s) => ({ id: s.rivalArmadillo.id })],
  ['own Mole', (s) => ({ id: s.mole.id })],
  ['own Burrow', (s) => ({ id: s.burrow.id })],
  ['an Armadillo still training', (s) => ({ id: s.training.id })],
  ['a site out of reach of the Armadillo', () => ({ site: FAR_SITE, gnome: BESIDE_FAR_SITE })],
  [`tier ${LOW_TIER}`, () => ({ tier: LOW_TIER })],
  [`tier ${HIGH_TIER}`, () => ({ tier: HIGH_TIER })],
]
for (const [name, pick] of REFUSALS) {
  test(`A Shaft is refused with ${name}: no charge, no Shaft, no Armadillo lost`, () => {
    const s = shaftScene()
    const { g, p, armadillo } = s
    const { id, tier, site, gnome } = { id: armadillo.id, tier: SHAFT_TIER, site: SITE, ...pick(s) }
    if (gnome) Object.assign(p.unit, gnome)
    const before = { gold: p.gold, crystal: p.crystal }
    g.command(p, { action: 'build', key: 'Shaft', tier, id, ...site })
    assert.equal(p.gold, before.gold)
    assert.equal(p.crystal, before.crystal)
    assert.deepEqual(g.own(p, 'Shaft'), [])
    assert.ok(g.own(p, 'Builder').includes(armadillo))
    assert.deepEqual(g.view(p.id).digs, [])
  })
}

test('A Shaft far from the Gnome but in reach of the Armadillo is built at its tier and uses the Armadillo up', () => {
  const { g, p, armadillo } = shaftScene()
  Object.assign(p.unit, FAR_GNOME)
  const before = p.crystal
  g.command(p, { action: 'build', key: 'Shaft', tier: SHAFT_TIER, id: armadillo.id, ...SITE })
  const shaft = g.own(p, 'Shaft').at(-1)!
  assert.equal(shaft.level, SHAFT_TIER)
  assert.equal(p.crystal, before - buildings.Shaft[SHAFT_TIER - 1].c)
  assert.ok(!g.own(p, 'Builder').includes(armadillo))
})

test('Training stops at limits.Builder, with no charge', () => {
  const { g, p, burrow } = shaftScene()
  for (let n = g.own(p, 'Builder').length; n < limits.Builder; n++)
    g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  const crystal = p.crystal
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  assert.equal(g.own(p, 'Builder').length, limits.Builder)
  assert.equal(p.crystal, crystal)
  assert.equal(p.notice, TEXT.game.limitReached('Builder'))
})

test('send moves a trained Armadillo to the tile', () => {
  const { g, p, run, armadillo } = shaftScene()
  g.command(p, { action: 'send', id: armadillo.id, ...SEND_TO })
  run(SEND_SECONDS)
  assert.ok(distance(armadillo, SEND_TO) < ARRIVED)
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
  assert.ok(!g.view(p.id).events.some((e) => e.kind === 'sell'))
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

test('Gold that is picked up, given or paid for an item shows over its giver, to the receiver only', () => {
  const { g, r, p, q, skipTo } = arena(2)
  skipTo(Math.max(g.t, gifts.from))
  // The gold texts each seat gets from one action.
  const texts = (act: () => void) => {
    g.events = []
    act()
    return [r, p, q].map((seat) =>
      g
        .view(seat.id)
        .events.filter((e) => e.kind === 'gold' || e.kind === 'sell')
        .map((e) => [e.text, e.x, e.y]),
    )
  }
  const drop = (at: Point, cache: boolean) => {
    g.drops = [{ x: Math.floor(at.x), y: Math.floor(at.y), value: 10, cache }]
    return [['+10g', Math.floor(at.x) + 0.5, Math.floor(at.y) + 0.5]]
  }
  const step = () => g.step()
  const loose = drop(p.unit, false)
  assert.deepEqual(texts(step), [[], loose, []], 'loose gold')
  const cache = drop(mid(r.unit), true)
  assert.deepEqual(texts(step), [cache, [], []], 'a cache')
  p.gold = gifts.gold
  const { x, y } = mid(p.unit)
  const give = () => g.command(p, { action: 'give', id: q.id, key: 'gold' })
  assert.deepEqual(texts(give), [[], [], [['+100g', x, y]]], 'a gift')
  r.gold = 1e4
  g.command(r, { action: 'buy', key: 'Claw' })
  const counter = shopCounter(g.w.pit)
  const sell = () => g.command(r, { action: 'sellItem', tier: 1 })
  assert.deepEqual(texts(sell), [[[`+${gear.Claw[0].g}g`, counter.x, counter.y]], [], []], 'a sold item')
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

test('New Moles, Sellswords and Carts walk to the waypoint of their building, which only its owner sets and sees', () => {
  const { g, p, q, r, build, run } = arena(2)
  g.w.rows[22] = '.'.repeat(31) + '*' + '.'.repeat(8)
  g.w.mines.push({ x: 31, y: 22 })
  p.gold = p.crystal = 1e9
  const hall = build('Hall', { x: 22, y: 17 }),
    burrow = build('Burrow', { x: 22, y: 22 }),
    wall = build('Wall', { x: 17, y: 23 })
  run(20)
  const point = (a: { id: number }, x: number, y: number, by = p) =>
    g.command(by, { action: 'waypoint', id: a.id, x, y })
  const train = (key: Fields['train']['key'], id: number) => {
    g.command(p, { action: 'train', key, id, tier: 1 })
    return g.units.at(-1)!
  }
  point(hall, 30, 30, q)
  point(hall, 40, 30)
  point(wall, 30, 30)
  assert.equal(hall.waypoint, undefined, 'not by another player, nor off the map')
  assert.equal(wall.waypoint, undefined, 'a Wall makes no units')

  g.command(p, { action: 'waypoint', ids: [hall.id, burrow.id], x: 28, y: 30 })
  const units = [train('Sellsword', hall.id), train('Mole', burrow.id), train('Cart', burrow.id)]
  assert.deepEqual(
    units.map((a) => a.kind),
    ['Sellsword', 'Mole', 'Cart'],
  )
  run(8)
  for (const a of units) assert.ok(distance(a, { x: 28, y: 30 }) < 1.5, a.kind)
  assert.equal(p.mining, 0)

  // Beside the Hall, so the Fiend sees it.
  Object.assign(r.unit, { x: 24, y: 15 })
  const seenBy = (seat: number) => g.view(seat).units.find((a) => a.id === hall.id)!
  assert.deepEqual(seenBy(p.id).waypoint, { x: 28, y: 30 })
  assert.equal(seenBy(q.id).waypoint, undefined)
  assert.equal(seenBy(r.id).waypoint, undefined)
  Object.assign(r.unit, { x: 3, y: 36 })

  point(burrow, 31, 22)
  train('Mole', burrow.id)
  run(5)
  assert.ok(p.mining > 0, 'a waypoint on a crystal makes a new Mole mine it')

  point(burrow, burrow.x + 1, burrow.y + 1)
  assert.equal(burrow.waypoint, undefined, 'a point inside the building removes it')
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

test('Spawn and Recall reach both services, while the well and counter have independent ranges', () => {
  const { g, r, run } = arena()
  const u = r.unit
  r.gold = 1e6
  const buy = () => g.command(r, { action: 'buy', key: 'Claw' })
  u.hp = 100
  buy()
  run(1)
  assert.equal(u.hp, 150)
  assert.equal(r.items.length, 1)
  // Three tiles east of the well, still inside the Pit.
  Object.assign(u, { x: 10, y: 7 })
  buy()
  g.command(r, { action: 'sellItem', tier: 1 })
  g.command(r, { action: 'crystal' })
  run(1)
  assert.equal(u.hp, 200)
  assert.equal(r.items.length, 1)
  assert.equal(r.crystal, 0)
  // At the west end of the counter, outside healing range.
  Object.assign(u, { x: 3, y: 5 })
  buy()
  run(1)
  assert.equal(r.items.length, 2)
  assert.equal(u.hp, 200)
  Object.assign(u, { x: 12, y: 12 })
  buy()
  run(1)
  assert.equal(r.items.length, 2)
  assert.equal(u.hp, 200)
  g.command(r, { action: 'spell', key: 'Recall' })
  run(2)
  buy()
  assert.equal(r.items.length, 3)
  assert.ok(u.hp > 200)
})

test('Trade and well range use the moving center, including the boundary', () => {
  const { g, r } = arena()
  const u = r.unit
  r.gold = 1000
  const buy = () => g.command(r, { action: 'buy', key: 'Claw' })
  const rate = () => g.view(r.id).units.find((a) => a.id === u.id)?.regenRate
  // The rounded tile stays fixed as the hunter crosses each limit.
  Object.assign(u, { x: 10, y: 7, motion: { x: 10.5, y: 7.75 } })
  buy()
  assert.equal(r.items.length, 1)
  u.motion = { x: 10.51, y: 7.75 }
  buy()
  assert.equal(r.items.length, 1)
  Object.assign(u, { x: 11, y: 7, motion: { x: 12, y: 8 } })
  assert.equal(rate(), 50)
  u.motion = { x: 12.01, y: 8 }
  assert.equal(rate(), 0)
})

test('A Hound can buy while healing and cannot refill at the counter alone', () => {
  const { g, p, enter, run } = match(2)
  enter('Hound')
  p.gold = 1000
  p.unit.hp = 100
  g.command(p, { action: 'buy', key: 'Claw' })
  run(1)
  assert.equal(p.items.length, 1)
  assert.equal(p.unit.hp, 135)
  Object.assign(p.unit, { x: g.w.pit.x + 1, y: g.w.pit.y + 2 })
  g.command(p, { action: 'buy', key: 'Pauldron' })
  assert.equal(p.items.length, 2)
  assert.equal(p.unit.hp, 135)
})
