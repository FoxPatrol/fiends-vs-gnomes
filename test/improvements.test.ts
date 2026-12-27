import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { hz, start } from '../src/shared/balance.ts'
import { distance, mid, type World } from '../src/shared/model.ts'

function arena(wardens = 1) {
  const w: World = {
    name: 'Test arena', w: 40, h: 40,
    rows: Array.from({ length: 40 }, () => '.'.repeat(40)),
    heights: Array.from({ length: 40 }, () => '.'.repeat(40)),
    den: { x: 2, y: 2, size: 12 },
    plots: [{ id: 1, gold: false, gate: { x: 18, y: 17 }, stand: { x: 20, y: 20 }, door: { x: 18, y: 18 }, outward: { x: -1, y: 0 }, home: { x: 22, y: 20 }, towers: [{ x: 20, y: 17 }], market: { x: 22, y: 25 } }],
    spawns: [{ x: 20, y: 20 }], mines: [],
  }
  if (wardens > 1) {
    w.plots.push({ ...w.plots[0], id: 2 })
    w.spawns.push({ x: 34, y: 34 })
  }
  const g = new Game(w, { map: 0, hunt: true, wardens, support: 'Snare', mobility: 'Blink' })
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

test('Stopped Ravager acquires a nearby visible Warden and deals damage without a target command', () => {
  const { g, r, p, run } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  g.command(r, { action: 'stop' })
  run(0.1)
  assert.equal(r.order?.target, p.id)
  run(1.5)
  assert.ok(p.unit.hp < p.unit.max)
})

test('Purchasing a Heart immediately fills the Ravager health to its new maximum', () => {
  const { g, r } = arena()
  r.gold = 100
  r.unit.hp = 100
  g.command(r, { action: 'buy', key: 'Heart', tier: 1 })
  assert.equal(r.unit.max, 750)
  assert.equal(r.unit.hp, 750)
})

test('Snare channels, travels, and misses a Ravager that leaves the impact area', () => {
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
  assert.ok(!g.atDen(r))
  run(0.95)
  assert.ok(!g.atDen(r))
  run(0.05)
  assert.ok(g.atDen(r))
})

test('Low ground cannot see a higher Warden while an observer above can see below', () => {
  const { g, r, p } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  g.w.heights[20] = '.'.repeat(20) + 'H' + '.'.repeat(19)
  assert.ok(distance(mid(r.unit), mid(p.unit)) < 9)
  assert.equal(g.visible(r, p.unit), false)
  assert.equal(g.visible(p, r.unit), true)
})

test('Damage and Den healing produce scrolling events for the correct player', () => {
  const { g, r, p, run } = arena()
  const previous = r.unit.hp
  g.hurt(p, r.unit, 30)
  assert.equal(r.unit.hp, previous - 30)
  assert.ok(g.view(r.id).events.some((event) => event.kind === 'damage' && event.text === '-30'))
  run(0.5)
  assert.ok(r.unit.hp > previous - 30)
  assert.ok(g.view(r.id).events.some((event) => event.kind === 'heal' && event.text.startsWith('+')))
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

test('Shade spawns near the Den, stays concealed from the hunter for ten seconds, and respawns', () => {
  const { g, r, p, run } = arena(2)
  g.defeat(p, false)
  g.revive(p, 'Shade', true)
  assert.equal(p.unit.kind, 'Shade')
  assert.ok(distance(mid(p.unit), mid(g.w.den)) < g.w.den.size)
  assert.equal(p.unit.hidden, g.t + 10)
  assert.equal(g.visible(r, p.unit), false)
  run(10)
  assert.equal(g.visible(r, p.unit), true)
  g.defeat(p)
  run(60)
  assert.equal(p.unit.kind, 'Shade')
  assert.equal(p.unit.hp, 25)
  assert.equal(p.unit.hidden, g.t + 10)
})

test('An uphill tower stays hidden until it fires at a hunter below', () => {
  const { g, r, p, run } = arena()
  p.gold = 100
  g.command(p, { action: 'build', key: 'Tower', x: 20, y: 17 })
  const tower = g.own(p, 'Tower')[0]
  assert.ok(tower)
  for (let y = 17; y < 19; y++) g.w.heights[y] = '.'.repeat(20) + 'HH' + '.'.repeat(18)
  Object.assign(r.unit, { x: 16, y: 18 })
  r.unit.stun = g.t + 10
  assert.equal(g.visible(r, tower), false)
  run(5)
  assert.ok(r.unit.hp < r.unit.max)
  assert.equal(g.visible(r, tower), true)
})

test('Visible Ravager inspection includes equipment and basic combat and movement stats', () => {
  const { g, r, p } = arena()
  r.gold = 200
  g.command(r, { action: 'buy', key: 'Blade' })
  g.command(r, { action: 'buy', key: 'Heart' })
  Object.assign(r.unit, { x: 15, y: 20 })
  const view = g.view(p.id)
  const unit = view.units.find((a) => a.id === r.id)
  assert.ok(unit)
  assert.equal(unit.attackDamage, 7)
  assert.ok(unit.attackRate && unit.attackRate > 0)
  assert.ok(unit.moveSpeed && unit.moveSpeed > 0)
  assert.equal(unit.armor, 0)
  assert.equal(unit.regenRate, 0)
  assert.deepEqual(view.ravagerItems?.map((item) => item.name), ['Blade', 'Heart'])
})

test('Crowded Hearth exposes effective production and the original five-percent penalty', () => {
  const { g, p, run } = arena(2)
  const ally = g.players[2]
  Object.assign(p.unit, { x: 20, y: 20 })
  Object.assign(ally.unit, { x: 28, y: 20 })
  g.command(p, { action: 'build', key: 'Hearth', x: 22, y: 20 })
  g.command(ally, { action: 'build', key: 'Hearth', x: 30, y: 20 })
  run(5)
  const hearth = g.view(p.id).units.find((a) => a.owner === p.id && a.kind === 'Hearth')
  assert.ok(hearth)
  assert.equal(hearth.incomePenalty, 0.05)
  assert.equal(hearth.incomeRate, 0.95)
  assert.equal(p.income, 0.95)
})

test('Inspecting a temporary Barrier does not break the player snapshot', () => {
  const { g, p } = arena()
  p.spells.push('Barrier')
  g.command(p, { action: 'spell', key: 'Barrier', x: 22, y: 20 })
  assert.ok(g.view(p.id).units.some((a) => a.kind === 'Barrier'))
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
