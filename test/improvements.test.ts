import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { hz, start } from '../src/shared/balance.ts'
import { distance, mid, type World } from '../src/shared/model.ts'
import { TEXT } from '../src/shared/text.ts'

function arena(gnomes = 1) {
  const w: World = {
    name: 'Test arena', w: 40, h: 40,
    rows: Array.from({ length: 40 }, () => '.'.repeat(40)),
    heights: Array.from({ length: 40 }, () => '.'.repeat(40)),
    pit: { x: 2, y: 2, size: 12 },
    plots: [{ id: 1, gold: false, gate: { x: 18, y: 17 }, stand: { x: 20, y: 20 }, door: { x: 18, y: 18 }, outward: { x: -1, y: 0 }, home: { x: 22, y: 20 }, towers: [{ x: 20, y: 17 }], market: { x: 22, y: 25 } }],
    spawns: [{ x: 20, y: 20 }], mines: [],
  }
  if (gnomes > 1) {
    w.plots.push({ ...w.plots[0], id: 2 })
    w.spawns.push({ x: 34, y: 34 })
  }
  const g = new Game(w, { map: 0, hunt: true, gnomes, support: 'Snare', mobility: 'Blink' })
  for (const p of g.players) p.bot = false
  g.tick = start * hz - 1
  g.step()
  const [r, p] = g.players
  p.spells = ['Snare', 'Blink', 'Hex']
  function run(seconds: number) {
    for (let i = 0; i < Math.round(seconds * hz); i++) g.step()
  }
  return { g, r, p, run }
}

test('Stopped Fiend acquires a nearby visible Gnome and deals damage without a target command', () => {
  const { g, r, p, run } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  g.command(r, { action: 'stop' })
  run(0.1)
  assert.equal(r.order?.target, p.id)
  run(1.5)
  assert.ok(p.unit.hp < p.unit.max)
})

test('Purchasing a Pauldron immediately fills the Fiend health to its new maximum', () => {
  const { g, r } = arena()
  r.gold = 100
  r.unit.hp = 100
  g.command(r, { action: 'buy', key: 'Pauldron', tier: 1 })
  assert.equal(r.unit.max, 750)
  assert.equal(r.unit.hp, 750)
})

test('Snare channels, travels, and misses a Fiend that leaves the impact area', () => {
  const { g, r, p, run } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  g.command(r, { action: 'move', x: 4, y: 20 })
  g.command(p, { action: 'spell', key: 'Snare', x: 16, y: 20 })
  assert.equal(p.unit.cast?.key, 'Snare')
  run(0.95)
  assert.ok(p.unit.cast)
  assert.equal(r.unit.stun, 0)
  run(0.05)
  assert.ok(g.view(p.id).shots.some((shot) => shot.spell === 'Snare'))
  run(0.8)
  assert.equal(r.unit.stun, 0)
})

test('Blink and Recall take a full cast time before relocating the caster', () => {
  const { g, r, p, run } = arena()
  const prior = { x: p.unit.x, y: p.unit.y }
  g.command(p, { action: 'spell', key: 'Blink', x: 22, y: 22 })
  run(0.95)
  assert.deepEqual({ x: p.unit.x, y: p.unit.y }, prior)
  run(0.05)
  assert.equal(p.unit.x, 22)
  assert.equal(p.unit.y, 22)
  Object.assign(r.unit, { x: 16, y: 16 })
  g.command(r, { action: 'spell', key: 'Recall' })
  assert.ok(!g.atPit(r))
  run(0.95)
  assert.ok(!g.atPit(r))
  run(0.05)
  assert.ok(g.atPit(r))
})

test('Blink refuses fogged ground until an ally sees it, and Long Blink ignores fog', () => {
  const { g, p, run } = arena(2)
  const ally = g.players[2]
  const dest = { x: 26, y: 20 }
  const casting = () => p.unit.cast?.key
  for (let y = 16; y < 25; y++) g.w.heights[y] = '.'.repeat(23) + 'HHHHHHH' + '.'.repeat(10)
  g.command(p, { action: 'spell', key: 'Blink', ...dest })
  assert.equal(casting(), undefined)
  assert.equal(p.notice, TEXT.game.blinkFog)
  p.spells.push('Long Blink')
  g.command(p, { action: 'spell', key: 'Long Blink', ...dest })
  assert.equal(casting(), 'Long Blink')
  p.unit.cast = undefined
  Object.assign(ally.unit, { x: 28, y: 20 })
  g.command(p, { action: 'spell', key: 'Blink', ...dest })
  run(1)
  assert.equal(p.unit.x, dest.x)
})

test('Low ground cannot see a higher Gnome while an observer above can see below', () => {
  const { g, r, p } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  for (let y = 19; y < 22; y++) g.w.heights[y] = '.'.repeat(19) + 'HHH' + '.'.repeat(18)
  assert.ok(distance(mid(r.unit), mid(p.unit)) < 9)
  assert.equal(g.visible(r, p.unit), false)
  assert.equal(g.visible(p, r.unit), true)
})

test('Low ground sees only the foot of a ramp, and the ramp sees all the high ground', () => {
  const { g, r, p } = arena()
  // Low ground up to x 15, a walled ramp at 16 to 18, then high ground.
  g.w.heights = g.w.rows.map((_, y) => '.'.repeat(16) + (y >= 18 && y < 22 ? 'RRR' : '...') + 'H'.repeat(21))
  g.w.rows = g.w.rows.map((row, y) => (y >= 18 && y < 22 ? row : '.'.repeat(16) + '###' + '.'.repeat(21)))
  const sees = (from: number, to: number) => {
    Object.assign(r.unit, { x: from, y: 19 })
    Object.assign(p.unit, { x: to, y: 20 })
    return g.visible(r, p.unit)
  }
  assert.deepEqual([15, 16, 17, 18, 19].map((x) => sees(13, x)), [true, true, false, false, false])
  assert.deepEqual([13, 16, 18, 19, 20, 22].map((x) => sees(16, x)), [true, true, true, true, true, true])
  assert.deepEqual([13, 16, 19, 22].map((x) => sees(20, x)), [true, true, true, true])
  // The wall beside the ramp does not reveal the high ground behind it.
  Object.assign(r.unit, { x: 13, y: 15 })
  Object.assign(p.unit, { x: 19, y: 15 })
  assert.equal(g.visible(r, p.unit), false)
  // A gate across the ramp is seen from below, with its damage, whichever tile holds its middle.
  Object.assign(r.unit, { x: 13, y: 19 })
  p.gold = 100
  g.command(p, { action: 'build', key: 'Wall', x: 16, y: 18 })
  const wall = g.own(p, 'Wall')[0]
  g.hurt(r, wall, 1)
  const view = g.view(r.id)
  assert.ok(view.units.some((u) => u.id === wall.id && !u.ghost))
  assert.equal(view.hits.length, 1)
  assert.ok(view.events.some((e) => e.kind === 'damage' && e.entityId === wall.id))
})

test('Damage and Pit healing produce scrolling events for the correct player', () => {
  const { g, r, p, run } = arena()
  const previous = r.unit.hp
  g.hurt(p, r.unit, 30)
  assert.equal(r.unit.hp, previous - 30)
  assert.ok(g.view(r.id).events.some((event) => event.kind === 'damage' && event.text === '-30'))
  run(0.5)
  assert.ok(r.unit.hp > previous - 30)
  assert.ok(g.view(r.id).events.some((event) => event.kind === 'heal' && event.text.startsWith('+')))
})

test('A Gnome kill shows its gold over the body to the Fiend only', () => {
  const { g, r, p } = arena(2)
  const bounties = (id: number) => g.view(id).events.filter((event) => event.kind === 'bounty')
  const { x, y } = mid(p.unit)
  g.defeat(p)
  g.revive(p, 'Hound', true)
  assert.deepEqual(bounties(r.id).map((e) => [e.x, e.y, e.text]), [[x, y, '+200g']])
  assert.equal(bounties(p.id).length, 0, 'a Hound earns nothing, so he sees nothing')
  assert.equal(bounties(2).length, 0)
  g.defeat(g.players[2])
  assert.equal(bounties(r.id).length, 1, 'the last kill pays nothing')
})

test('Market transaction records signed gold and crystal changes', () => {
  const { g, p, run } = arena(2)
  p.gold = 1000
  g.command(p, { action: 'build', key: 'Market', x: 22, y: 20 })
  run(5)
  const market = g.own(p, 'Market')[0]
  assert.ok(market)
  g.command(p, { action: 'trade', key: 'buy', id: market.id })
  assert.ok(g.view(p.id).events.some((event) => event.kind === 'buy' && event.text === '+10c -155g'))
  assert.ok(g.view(2).events.some((event) => event.kind === 'buy' && event.text === '+10c -155g'))
  g.command(p, { action: 'trade', key: 'sell', id: market.id })
  assert.ok(g.view(p.id).events.some((event) => event.kind === 'sell' && event.text === '-10c +150g'))
})

test('Spirit spawns near the Pit, stays concealed from the hunter for ten seconds, and respawns', () => {
  const { g, r, p, run } = arena(2)
  g.defeat(p, false)
  g.revive(p, 'Spirit', true)
  assert.equal(p.unit.kind, 'Spirit')
  assert.ok(distance(mid(p.unit), mid(g.w.pit)) < g.w.pit.size)
  assert.equal(p.unit.hidden, g.t + 10)
  assert.equal(g.visible(r, p.unit), false)
  run(10)
  assert.equal(g.visible(r, p.unit), true)
  g.defeat(p)
  run(60)
  assert.equal(p.unit.kind, 'Spirit')
  assert.equal(p.unit.hp, 25)
  assert.equal(p.unit.hidden, g.t + 10)
})

test('An uphill tower stays hidden until it fires at a hunter below', () => {
  const { g, r, p, run } = arena()
  p.gold = 100
  g.command(p, { action: 'build', key: 'Tower', x: 20, y: 17 })
  const tower = g.own(p, 'Tower')[0]
  assert.ok(tower)
  for (let y = 16; y < 20; y++) g.w.heights[y] = '.'.repeat(19) + 'HHHH' + '.'.repeat(17)
  Object.assign(r.unit, { x: 16, y: 18 })
  r.unit.stun = g.t + 10
  assert.equal(g.visible(r, tower), false)
  run(5)
  assert.ok(r.unit.hp < r.unit.max)
  assert.equal(g.visible(r, tower), true)
})

test('Visible Fiend inspection includes equipment and basic combat and movement stats', () => {
  const { g, r, p } = arena()
  r.gold = 200
  g.command(r, { action: 'buy', key: 'Claw' })
  g.command(r, { action: 'buy', key: 'Pauldron' })
  Object.assign(r.unit, { x: 15, y: 20 })
  const view = g.view(p.id)
  const unit = view.units.find((a) => a.id === r.id)
  assert.ok(unit)
  assert.equal(unit.attackDamage, 7)
  assert.ok(unit.attackRate && unit.attackRate > 0)
  assert.ok(unit.moveSpeed && unit.moveSpeed > 0)
  assert.equal(unit.armor, 0)
  assert.equal(unit.regenRate, 0)
  assert.deepEqual(view.fiendItems?.map((item) => item.name), ['Claw', 'Pauldron'])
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

test('Inspecting a temporary Barrier does not break the player snapshot', () => {
  const { g, p } = arena()
  p.spells.push('Barrier')
  g.command(p, { action: 'spell', key: 'Barrier', x: 22, y: 20 })
  assert.ok(g.view(p.id).units.some((a) => a.kind === 'Barrier'))
})

test('Repeated move orders do not slow a unit or make it jump', () => {
  const { g, p } = arena()
  const at = () => p.unit.motion ?? mid(p.unit)
  for (let i = 0; i < 2 * hz; i++) {
    const before = at()
    g.command(p, { action: 'move', x: 35, y: 20 })
    g.step()
    assert.ok(at().x >= before.x)
  }
  assert.ok(at().x - 20.5 > 5.5, 'about 3 tiles per second')
  // Turning around between two tiles must not jump.
  g.command(p, { action: 'move', x: 20, y: 30 })
  for (let i = 0; i < hz; i++) {
    const before = at()
    g.step()
    assert.ok(distance(before, at()) < 0.35)
  }
  assert.ok(p.unit.y > 20)
})

test('A wall placed on the step in progress still blocks a new move order', () => {
  const { g, p, run } = arena()
  g.command(p, { action: 'move', x: 25, y: 20 })
  run(0.1)
  g.grid.mark({ x: 21, y: 20, size: 1 }, 99)
  g.command(p, { action: 'move', x: 26, y: 20 })
  run(0.1)
  assert.equal(p.unit.x, 20)
  run(3)
  assert.equal(p.unit.x, 26)
})

test('A unit walks straight to its goal at any angle', () => {
  const { g, p, run } = arena()
  g.command(p, { action: 'move', x: 30, y: 22 })
  for (let i = 0; i < 3 * hz; i++) {
    g.step()
    const at = p.unit.motion!
    assert.ok(Math.abs(at.y - 20.5 - (at.x - 20.5) / 5) < 1e-6)
    assert.ok(Math.abs(p.unit.facing!.y / p.unit.facing!.x - 0.2) < 1e-6)
  }
  run(1)
  assert.deepEqual([p.unit.x, p.unit.y, p.unit.motion], [30, 22, undefined])
})

test('Straight lines go around walls without touching them, for small and wide bodies', () => {
  for (const wide of [false, true]) {
    const { g, r, p } = arena()
    const u = (wide ? r : p).unit
    if (wide) Object.assign(u, { x: 20, y: 24 })
    for (let y = 14; y < 28; y++) g.grid.mark({ x: 25, y, size: 1 }, 99)
    g.command(wide ? r : p, { action: 'move', x: 30, y: 21 })
    for (let i = 0; i < 12 * hz; i++) {
      g.step()
      const at = u.motion ?? mid(u), half = u.size / 2 - 1e-5
      for (const x of [at.x - half, at.x, at.x + half])
        for (const y of [at.y - half, at.y, at.y + half]) assert.ok(g.grid.fits(Math.floor(x), Math.floor(y), 1))
    }
    assert.deepEqual([u.x, u.y], [30, 21])
  }
})

test('A straight line needs the whole body to pass', () => {
  const { g } = arena()
  g.grid.mark({ x: 21, y: 20, size: 1 }, 99)
  const clear = (x: number, y: number, size: number, to: [number, number]) =>
    g.grid.clearLine({ x, y, size }, { x: to[0], y: to[1] })
  assert.ok(!clear(20, 20, 1, [21, 21]), 'corner cut')
  assert.ok(!clear(20, 20, 1, [25, 20]))
  assert.ok(clear(20, 21, 1, [25, 21]), 'brushing the wall')
  assert.ok(clear(20.5, 21, 1, [25, 23]))
  assert.ok(!clear(18, 19, 2, [25, 19]), 'wide body')
  assert.ok(clear(18, 18, 2, [25, 18]))
  assert.ok(clear(22, 25, 1, [22, 15]))
  assert.ok(!clear(21, 25, 1, [21, 15]))
})

test('A stun between two tiles holds the unit in place, and it walks on after', () => {
  const { g, p, run } = arena()
  g.command(p, { action: 'move', x: 30, y: 22 })
  run(0.5)
  const at = { ...p.unit.motion! }
  p.unit.stun = g.t + 1
  run(0.5)
  assert.deepEqual(p.unit.motion, at)
  run(5)
  assert.deepEqual([p.unit.x, p.unit.y], [30, 22])
})

test('A move order right after a teleport starts from the new place', () => {
  const { g, p, run } = arena(2)
  const friend = g.players[2].unit
  p.spells.push('Rally')
  g.command(p, { action: 'move', x: 30, y: 22 })
  run(0.3)
  assert.ok(p.unit.motion)
  g.command(p, { action: 'spell', key: 'Rally', id: friend.id })
  g.command(p, { action: 'move', x: 30, y: 30 })
  g.step()
  assert.ok(distance(p.unit.motion!, mid(friend)) < 0.3)
})

test('Player motion exposes fractional positions and keeps the last direction while stopped', () => {
  const { g, p, run } = arena()
  g.command(p, { action: 'move', x: 25, y: 20 })
  run(0.05)
  assert.ok(p.unit.motion)
  assert.ok(p.unit.motion.x > 20.5 && p.unit.motion.x < 21.5)
  assert.deepEqual(p.unit.facing, { x: 1, y: 0 })
  g.command(p, { action: 'stop' })
  run(0.05)
  assert.equal(p.unit.motion, undefined)
  assert.deepEqual(p.unit.facing, { x: 1, y: 0 })
})
