import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { Grid, loadMap } from '../src/sim/map.ts'
import { buildings, hz, spirits, start, type BuildingKind } from '../src/shared/balance.ts'
import { mid, overlaps, distance, type Command, type Config, type Point } from '../src/shared/model.ts'
const worlds = [0, 1, 2].map(loadMap)
const defaults: Config = { map: 0, gnomes: 1, support: 'Snare', mobility: 'Blink', hunt: false }
function fixture(hunt = false, gnomes = 1) {
  const g = new Game(worlds[0], { ...defaults, hunt, gnomes }, 49)
  for (const player of g.players) player.bot = false
  const p = g.players[1],
    r = g.fiend,
    site = p.plot
  Object.assign(p.unit, site.stand)
  // Low ground below the ramp: from the ramp an idle Fiend sees the Gnome and attacks.
  const foot = { x: site.gate.x + 2 * site.outward.x, y: site.gate.y + 2 * site.outward.y }
  const build = (key: BuildingKind, pos: Point) => {
    g.command(p, { action: 'build', key, ...pos })
    return g.own(p, key).at(-1)!
  }
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * hz); i++) g.step()
  }
  return { g, p, r, site, foot, build, run }
}
test('Every marked gate seals its plot for a two-tile hunter and leaves a back door', () => {
  for (const w of worlds) {
    const grid = new Grid(w)
    for (const plot of w.plots) {
      const dest = { ...plot.stand, size: 1 },
        gate = { ...plot.gate, size: 2 }
      const pit = { x: w.pit.x + 5, y: w.pit.y + 5, size: 2 }
      assert.equal(grid.path(pit, dest).score, 0, w.name + ' ' + plot.id)
      grid.mark(gate, 77)
      assert.ok(grid.path(pit, dest).score > 0)
      assert.equal(grid.path({ ...pit, size: 1 }, dest).score, 0)
      grid.mark(gate, 0)
      const boxes = [gate, { ...plot.home, size: 4 }, ...plot.towers.map((a) => ({ ...a, size: 2 }))]
      for (const [i, b] of boxes.entries()) {
        assert.ok(!boxes.slice(i + 1).some((a) => overlaps(a, b)))
        assert.ok(distance(mid(dest), mid(b)) <= 8)
      }
    }
  }
})
test('A group upgrade starts only the own Walls, each once, and charges each once', () => {
  const { g, p, site, build, run } = fixture(false, 2)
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
  const { g, p, r, site, build, run } = fixture()
  const refunds = (id: number) => g.view(id).events.filter((e) => e.kind === 'sell').map((e) => e.text)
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
  const { g, p, site, build } = fixture()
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
test('Fiend is absent for 40s and auto-attacks a gate blocking an order', () => {
  const { g, r, site, run, build } = fixture(true)
  const wall = build('Wall', site.gate)
  run(start - 0.05)
  assert.equal(g.byId(0), undefined)
  run(0.05)
  assert.ok(g.byId(0))
  g.command(r, { action: 'move', ...site.stand })
  run(10)
  assert.ok(wall.hp < wall.max)
  run(22)
  assert.equal(wall.hp, 0)
  assert.equal(r.damage, 60)
  // Income stops at 60.5 s, when the Fiend kills the Gnome behind the gate.
  assert.equal(r.gold, 40 + 31 + 40)
})
test('Overkill and armour only pay actual damage, killing a Gnome pays nothing', () => {
  const { g, r, p, site, build } = fixture()
  const b = build('Wall', site.gate)
  b.level = 6
  g.hurt(r, b, 10)
  assert.equal(r.gold, 49.8)
  g.hurt(r, b, 100)
  assert.equal(r.gold, 90)
  g.hurt(r, p.unit, 99)
  g.step()
  assert.equal(r.gold, 90)
  assert.equal(g.winner, 'Fiend')
  assert.equal(g.own(p).length, 0)
})
test('Wall repairs cap at one full and one half rate', () => {
  const { g, site, build, run } = fixture(false, 3)
  const b = build('Wall', site.gate)
  run(5)
  b.hp = 10
  for (const player of g.players.slice(1)) {
    Object.assign(player.unit, { x: b.x - 1, y: b.y })
    g.command(player, { action: 'target', id: b.id })
  }
  run(1)
  assert.ok(Math.abs(b.hp - 11.875) < 1e-6)
})
test('Tower can kill the hunter on the same tick as the last Gnome dies', () => {
  const { g, p, r, site, run, build } = fixture()
  build('Tower', site.towers[0])
  run(start)
  Object.assign(r.unit, site.gate)
  p.unit.hp = 5
  r.unit.hp = 1
  Object.assign(p.unit, { x: site.gate.x - 1, y: site.gate.y })
  g.command(r, { action: 'target', id: p.id })
  g.step()
  assert.equal(p.death, r.death)
  assert.equal(g.winner, 'Gnomes')
})
test('Fog hides an unseen base, remembers only its last sighting and forgets on a revisit', () => {
  const { g, p, r, site, run, build } = fixture(true)
  const a = build('Mint', site.home)
  run(start)
  assert.deepEqual(
    g.view().units.map((u) => u.id),
    [0],
  )
  Object.assign(r.unit, site.stand)
  assert.equal(g.view().units.length, 3)
  Object.assign(r.unit, g.pit())
  g.command(p, { action: 'sell', id: a.id })
  run(2)
  assert.ok(g.view().units.some((u) => u.id === a.id && u.ghost))
  assert.ok(!g.view().units.some((u) => u.id === p.id))
  Object.assign(r.unit, site.stand)
  assert.ok(!g.view().units.some((u) => u.id === a.id))
})
test('Snare immunity, invisibility, charges and cooldowns', () => {
  const { g, p, r, foot, run } = fixture(false, 2)
  run(start)
  Object.assign(r.unit, foot)
  Object.assign(g.players[2].unit, p.unit)
  const cmd: Command = { action: 'spell', key: 'Snare', x: r.unit.x, y: r.unit.y }
  g.command(p, cmd)
  run(1)
  assert.ok(g.shots.some((shot) => shot.spell === 'Snare'))
  g.command(g.players[2], cmd)
  run(1)
  assert.ok(r.unit.stun > g.t)
  const firstStun = r.unit.stun
  g.command(g.players[2], cmd)
  run(1)
  assert.equal(r.unit.stun, firstStun)
  run(5)
  g.command(r, { action: 'spell', key: 'Silent Claws' })
  g.command(r, { action: 'spell', key: 'Silent Claws' })
  assert.equal(r.claws, 2)
  assert.ok(!g.view().units.some((a) => a.owner === 0))
  run(15)
  assert.ok(g.view().units.some((a) => a.owner === 0))
})
test('Market, crystal mining, training and shaft income', () => {
  const { g, p, run, build, site } = fixture()
  p.gold = 5000
  const market = build('Market', site.market)
  const burrow = build('Burrow', site.home)
  run(5)
  g.command(p, { action: 'trade', key: 'buy', id: market.id })
  assert.equal(g.price, 160)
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
test('Pit purchases use six slots and fully refund, crystal is one-way', () => {
  const { g, r, run, site } = fixture(true)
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
  g.command(r, { action: 'sellItem' })
  assert.equal(r.items.length, 5)
})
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
    const g = new Game(worlds[map], { ...defaults, hunt: true, map, gnomes }, seed)
    g.fiend.bot = true
    while (!g.winner && g.t < 1500) g.step()
    assert.ok(g.winner, worlds[map].name)
    results.add(g.winner)
  }
  assert.deepEqual(results, new Set(['Gnomes', 'Fiend']))
})
test('Solo test tools pause bots independently and keep granted gold out of match earnings', () => {
  const g = new Game(worlds[0], { ...defaults, hunt: true })
  g.practiceTool('bots')
  g.practiceTool('funds')
  for (let i = 0; i < 30 * hz; i++) g.step()
  assert.equal(g.fiend.gold, 1040)
  assert.equal(g.fiend.earned, 0)
  assert.equal(g.own(g.players[1]).length, 1)
  g.practiceTool('bots')
  for (let i = 0; i < 30 * hz; i++) g.step()
  assert.ok(g.own(g.players[1], 'Tower').length)
  assert.equal(g.view().practice, true)
  assert.equal(g.view().botsPaused, false)
})
test('Large trades charge the sum of sequential lot prices and respect the floor', () => {
  const { p, build, site, g, run } = fixture()
  p.gold = 5000
  const market = build('Market', site.market)
  run(5)
  const before = p.gold
  const cmd: Command = { action: 'trade', key: 'buy', id: market.id, tier: 2 }
  g.command(p, cmd)
  assert.equal(p.gold, before - 4050)
  assert.equal(p.crystal, 200)
  assert.equal(g.price, 255)
  g.command(p, { ...cmd, key: 'sell' })
  assert.equal(p.gold, before - 100)
  assert.equal(p.crystal, 0)
  assert.equal(g.price, 155)
})
test('Ward protects for six seconds, Surge multiplies income, Barrier expires', () => {
  const { p, build, site, g, r, run } = fixture()
  const h = build('Mint', site.home)
  run(5)
  p.spells = ['Ward', 'Surge', 'Barrier']
  g.command(p, { action: 'spell', key: 'Ward', id: h.id })
  run(1)
  g.hurt(r, h, 50)
  assert.equal(h.hp, h.max)
  g.command(p, { action: 'spell', key: 'Surge', id: h.id })
  run(1)
  g.command(p, { action: 'spell', key: 'Barrier', ...site.gate })
  run(1)
  assert.equal(p.income, 1.5)
  assert.equal(g.own(p, 'Barrier').length, 1)
  run(6)
  assert.equal(g.own(p, 'Barrier').length, 0)
  assert.equal(p.income, 1)
  g.hurt(r, h, 5)
  assert.equal(h.hp, 5)
})
test('Short Blink rejects a long jump and repeated casts', () => {
  const { p, g, site } = fixture()
  g.command(p, { action: 'spell', key: 'Blink', ...g.pit() })
  assert.equal(p.unit.x, site.stand.x)
  g.command(p, { action: 'spell', key: 'Blink', ...site.gate })
  for (let i = 0; i < hz; i++) g.step()
  assert.equal(p.unit.x, site.gate.x)
  g.command(p, { action: 'spell', key: 'Blink', ...site.stand })
  assert.equal(p.unit.x, site.gate.x)
})
test('The Fiend moves at 5.25 on every map and at 7 in Prowl', () => {
  for (const w of worlds) {
    const g = new Game(w, defaults, 49)
    assert.equal(g.moveSpeed(g.fiend), 5.25)
    g.fiend.unit.hidden = g.t + 10
    g.fiend.unit.stealthKind = 'Prowl'
    assert.equal(g.moveSpeed(g.fiend), 7)
    g.fiend.unit.hidden = 0
    assert.equal(g.moveSpeed(g.fiend), 5.25)
  }
})
test('Watch Lantern reveals Prowl to a tower and the Gnome', () => {
  const { p, site, foot, g, r, run, build } = fixture()
  p.gold = p.crystal = 1000
  build('Library', site.home)
  build('Tower', site.towers[0])
  run(start)
  Object.assign(r.unit, foot)
  g.command(r, { action: 'spell', key: 'Prowl' })
  run(1)
  assert.equal(r.unit.hp, 500)
  build('Lantern', site.towers[1])
  run(5)
  assert.equal(r.unit.hp, 499)
  assert.ok(g.view().units.some((a) => a.id === 0))
})
test('Diagonals follow a direct line without crossing corners, for both sizes', () => {
  const grid = new Grid({ ...worlds[0], w: 12, h: 12, rows: Array(12).fill('.'.repeat(12)) })
  for (const size of [1, 2]) {
    const from = { x: 1, y: 1, size }
    const dest = { x: 8, y: 8, size }
    const route = grid.path(from, dest)
    assert.equal(route.path.length, 7)
    assert.deepEqual(route.path[0], { x: 2, y: 2 })
    assert.ok(route.path.every((step) => step.x === step.y))
    grid.mark({ x: 1 + size, y: 1, size: 1 }, 91)
    assert.deepEqual(grid.path(from, dest).path[0], { x: 1, y: 2 })
    grid.mark({ x: 1 + size, y: 1, size: 1 }, 0)
    const shallow = grid.path(from, { x: 9, y: 5, size })
    assert.equal(shallow.path.length, 8)
    for (const step of shallow.path) assert.ok(Math.abs((step.x - 1) / 2 + 1 - step.y) <= 0.5)
  }
})
test('Diagonal steps take longer than a straight step at the same speed', () => {
  const { g, p, run } = fixture()
  const start = g.pit()
  Object.assign(p.unit, start)
  g.command(p, { action: 'move', x: start.x + 1, y: start.y + 1 })
  run(0.2)
  assert.ok(p.unit.motion, 'still on the way')
  run(0.1)
  assert.equal(p.unit.motion, undefined)
  assert.equal(p.unit.x, start.x + 1)
  assert.equal(p.unit.y, start.y + 1)
})
test('Towers go silent throughout their upgrade and attack at the new level on completion', () => {
  const { g, r, p, site, foot, build, run } = fixture()
  const tower = build('Tower', site.towers[0])
  run(start)
  Object.assign(r.unit, foot)
  p.gold = 100
  g.command(p, { action: 'upgrade', id: tower.id })
  assert.equal(tower.finish, g.t + 4)
  run(3.95)
  assert.equal(g.shots.length, 0)
  assert.equal(r.unit.hp, r.unit.max)
  g.step()
  assert.equal(tower.level, 2)
  assert.equal(r.unit.hp, r.unit.max - 2)
})
test('Gnome inventory inspection ends as soon as the Fiend disappears', () => {
  const { g, p, r, site, run } = fixture()
  run(start)
  r.gold = 1000
  g.command(r, { action: 'buy', key: 'Claw', tier: 1 })
  assert.equal(g.view(p.id).fiendItems, undefined)
  Object.assign(r.unit, site.gate)
  assert.equal(g.view(p.id).fiendItems?.[0].name, 'Claw')
  assert.equal(g.view(p.id).items.length, 0)
  r.unit.hidden = g.t + 3
  assert.equal(g.view(p.id).fiendItems, undefined)
})
test("A Hound gets the Fiend's items, also while his ally is hidden", () => {
  const HIDDEN_SECONDS = 3
  // A second Gnome keeps the match going after the first one dies.
  const { g, p, r, site, run } = fixture(false, 2)
  run(spirits.unlock)
  g.hurt(r, p.unit, 99)
  g.step()
  g.command(p, { action: 'revive', key: 'Hound' })
  r.gold = 1000
  g.command(r, { action: 'buy', key: 'Claw', tier: 1 })
  Object.assign(r.unit, site.stand)
  Object.assign(p.unit, site.stand)
  assert.equal(g.view(p.id).fiendItems?.[0].name, 'Claw')
  assert.equal(g.view(r.id).fiendItems, undefined)
  r.unit.hidden = g.t + HIDDEN_SECONDS
  assert.equal(g.view(p.id).fiendItems?.[0].name, 'Claw')
})
test('Demolition stays solid for two seconds and cannot refund a building lost in combat', () => {
  const { g, r, p, site, build, run } = fixture()
  const wall = build('Wall', site.gate)
  const gold = p.gold
  g.command(p, { action: 'sell', id: wall.id })
  run(1)
  g.command(p, { action: 'sell', id: wall.id })
  assert.equal(wall.demolishAt, 2)
  assert.equal(g.grid.fits(wall.x, wall.y, 1), false)
  g.hurt(r, wall, 500)
  run(1.5)
  assert.equal(g.grid.fits(wall.x, wall.y, 1), true)
  assert.equal(p.gold, gold)
})
test('Damage numbers report damage after armour, stack, survive a lethal blow and omit hidden attacker coordinates', () => {
  const { g, r, p, site, build, run } = fixture()
  const wall = build('Wall', site.gate)
  wall.level = 6
  run(start)
  r.unit.hidden = g.t + 10
  g.hurt(r, wall, 10)
  g.hurt(r, wall, 500)
  g.step()
  const hits = g.view(p.id).hits
  assert.equal(hits.length, 2)
  assert.equal(hits[0].amount, 9.8)
  assert.equal(hits[1].amount, 40.2)
  assert.equal(hits[0].x, mid(wall).x)
  assert.equal(g.byId(wall.id), undefined)
  assert.deepEqual(g.view(r.id).hits, [])
  run(1)
  assert.equal(g.view(p.id).hits.length, 0)
})
test('Prototype names as keys change nothing and do not throw', () => {
  const { g, p, r, site, run } = fixture()
  p.gold = 5000
  const gold = p.gold,
    units = g.own(p).length
  for (const key of ['constructor', '__proto__']) {
    for (const action of ['build', 'spell', 'buy', 'train', 'trade'] as const) {
      for (const who of [p, r]) {
        const cmd: Command = { action, key, tier: 1, x: site.gate.x, y: site.gate.y, id: who.unit.id }
        assert.doesNotThrow(() => g.command(who, cmd))
      }
    }
  }
  run(1)
  assert.equal(p.gold, gold)
  assert.equal(g.own(p).length, units)
})
