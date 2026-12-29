import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../src/shared/balance.ts'
import { mid } from '../src/shared/model.ts'
import { arena, match } from './setup.ts'
import { hurt } from '../src/sim/combat.ts'
import { defeat, revive } from '../src/sim/afterlife.ts'

test('Fiend is absent for 40s and auto-attacks a gate blocking an order', () => {
  const { g, r, site, run, build } = match(1, true)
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
  // Income stops when the Fiend kills the Gnome behind the gate.
  assert.equal(r.gold, 40 + 30 + 40)
})

test('Stopped Fiend acquires a nearby visible Gnome and deals damage without a target command', () => {
  const { g, r, p, run } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  g.command(r, { action: 'stop' })
  run(0.1)
  assert.equal(r.order?.target, p.id)
  run(1.5)
  assert.ok(p.unit.hp < p.unit.max)
})

test('Overkill and armour only pay actual damage, killing a Gnome pays nothing', () => {
  const { g, r, p, site, build } = match()
  const b = build('Wall', site.gate)
  b.level = 6
  hurt(g, r, b, 10)
  assert.equal(r.gold, 49.8)
  hurt(g, r, b, 100)
  assert.equal(r.gold, 90)
  hurt(g, r, p.unit, 99)
  g.step()
  assert.equal(r.gold, 90)
  assert.equal(g.winner, 'Fiend')
  assert.equal(g.own(p).length, 0)
})

test('Wall repairs cap at one full and one half rate', () => {
  const { g, site, build, run } = match(3)
  const b = build('Wall', site.gate)
  run(5)
  b.hp = 10
  for (const [i, player] of g.players.slice(1).entries()) {
    Object.assign(player.unit, { x: b.x - 1, y: b.y + i })
    g.command(player, { action: 'target', id: b.id })
  }
  run(1)
  assert.ok(Math.abs(b.hp - 11.875) < 1e-6)
})

test('Tower can kill the hunter on the same tick as the last Gnome dies', () => {
  const { g, p, r, site, run, build } = match()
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

test('Towers go silent throughout their upgrade and attack at the new level on completion', () => {
  const { g, r, p, site, foot, build, run } = match()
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

test('Damage and Pit healing produce scrolling events for the correct player', () => {
  const { g, r, p, run } = arena()
  const previous = r.unit.hp
  hurt(g, p, r.unit, 30)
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
  defeat(g, p)
  revive(g, p, 'Hound', true)
  assert.deepEqual(
    bounties(r.id).map((e) => [e.x, e.y, e.text]),
    [[x, y, '+200g']],
  )
  assert.equal(bounties(p.id).length, 0, 'a Hound earns nothing, so he sees nothing')
  assert.equal(bounties(2).length, 0)
  defeat(g, g.players[2])
  assert.equal(bounties(r.id).length, 1, 'the last kill pays nothing')
})

test('Damage numbers report damage after armour, stack and survive a lethal blow by a hidden attacker', () => {
  const { g, r, p, site, build, run } = match()
  const wall = build('Wall', site.gate)
  wall.level = 6
  run(start)
  r.unit.hidden = g.t + 10
  hurt(g, r, wall, 10)
  hurt(g, r, wall, 500)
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
