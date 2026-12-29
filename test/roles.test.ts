import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { hz, jump, spirits } from '../src/shared/balance.ts'
import { distance, gap, mid, type Command } from '../src/shared/model.ts'
import { arena, config, match, worlds } from './setup.ts'
import { visible } from '../src/sim/view.ts'
import { hurt } from '../src/sim/combat.ts'
import { moveSpeed } from '../src/sim/rules.ts'
import { makeCart } from '../src/sim/economy.ts'
import { defeat, revive } from '../src/sim/afterlife.ts'

test('Pre-5:00 death removes the base, holds the seat and permits exactly one later choice', () => {
  const { g, p, q, r, run } = match(2)
  g.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  run(50)
  hurt(g, r, p.unit, 20)
  g.step()
  const death = p.death
  assert.ok(p.waiting)
  assert.equal(g.own(p).length, 0)
  g.command(p, { action: 'revive', key: 'Hound' })
  assert.ok(p.waiting)
  run(250)
  g.command(p, { action: 'revive', key: 'Spirit' })
  g.command(p, { action: 'revive', key: 'Hound' })
  assert.equal(p.unit.kind, 'Spirit')
  assert.equal(g.view().remaining, 1)
  hurt(g, r, p.unit, 100)
  g.step()
  assert.equal(p.respawn, g.t + 60)
  run(59)
  assert.ok(!g.byId(p.id))
  run(1)
  assert.equal(g.byId(p.id)?.hp, q.unit.max)
  assert.equal(p.death, death)
  hurt(g, r, q.unit, 20)
  g.step()
  assert.equal(g.winner, 'Fiend')
})

test('Top bar stats show each role, Hound look and waiting state to every viewer', () => {
  const { g, p, q, r, skipTo } = match(3)
  const stats = () => g.view(q.id).stats
  assert.equal(stats()[p.id].role, 'Gnome')
  assert.equal(stats()[p.id].waiting, false)
  skipTo(spirits.unlock)
  hurt(g, r, p.unit, 99)
  g.step()
  assert.equal(stats()[p.id].role, 'Gnome')
  assert.equal(stats()[p.id].waiting, true)
  g.command(p, { action: 'revive', key: 'Hound' })
  assert.equal(stats()[p.id].role, 'Hound')
  assert.equal(typeof stats()[p.id].look, 'number')
  assert.equal(stats()[p.id].waiting, false)
  hurt(g, r, p.unit, 9999)
  g.step()
  assert.equal(stats()[p.id].role, 'Hound')
  assert.equal(stats()[p.id].waiting, true)
  hurt(g, r, q.unit, 99)
  g.step()
  g.command(q, { action: 'revive', key: 'Spirit' })
  assert.equal(stats()[q.id].role, 'Spirit')
  assert.equal(stats()[q.id].look, undefined)
  assert.equal(stats()[q.id].waiting, false)
})

test('Spirit magic, tower aura, visibility, no economy or construction', () => {
  const { g, p, r, q, run, enter } = match(3)
  Object.assign(q.unit, p.plot.stand)
  g.command(q, { action: 'build', key: 'Tower', ...p.plot.towers[0] })
  enter('Spirit')
  Object.assign(p.unit, p.plot.stand)
  Object.assign(r.unit, p.plot.gate)
  g.command(p, { action: 'spell', key: 'Hex', id: r.id, x: r.unit.x, y: r.unit.y })
  run(1)
  g.command(p, { action: 'spell', key: 'Surge', id: g.own(q, 'Tower')[0].id })
  run(1)
  g.command(p, { action: 'spell', key: 'Veil' })
  assert.equal(p.cooldown.Veil, g.t + 45)
  g.command(p, { action: 'spell', key: 'Haste' })
  run(1)
  assert.ok((r.unit.hex ?? 0) > g.t && (r.unit.hex ?? 0) <= g.t + 6)
  assert.ok(!visible(g, r, p.unit))
  assert.equal(p.unit.haste, g.t + 10)
  g.command(p, { action: 'build', key: 'Mint', ...p.plot.home })
  run(0.8)
  assert.equal(g.own(p).length, 1)
  assert.equal(p.gold, 0)
  assert.ok(r.unit.hp < 500 && r.unit.hp > 490)
})

test('Spirit bonus to crystal income expires when leaving the mining area', () => {
  const { g, p, q, run, enter } = match(3)
  Object.assign(q.unit, p.plot.stand)
  q.gold = 3000
  g.command(q, { action: 'build', key: 'Burrow', ...p.plot.home })
  enter('Spirit')
  g.command(q, { action: 'train', key: 'Mole', tier: 2, id: g.own(q, 'Burrow')[0].id })
  run(15)
  const m = g.own(q, 'Mole')[0]
  Object.assign(p.unit, { x: m.x, y: m.y })
  g.step()
  const boosted = q.mining
  Object.assign(p.unit, g.pit())
  g.step()
  assert.ok(q.mining > 0)
  assert.equal(boosted, 1.1 * q.mining)
})

test('Spirit spawns near the Pit, stays concealed from the hunter for ten seconds, and respawns', () => {
  const { g, r, p, run } = arena(2)
  defeat(g, p, false)
  revive(g, p, 'Spirit', true)
  assert.equal(p.unit.kind, 'Spirit')
  assert.ok(distance(mid(p.unit), mid(g.w.pit)) < g.w.pit.size)
  assert.equal(p.unit.hidden, g.t + 10)
  assert.equal(visible(g, r, p.unit), false)
  run(10)
  assert.equal(visible(g, r, p.unit), true)
  defeat(g, p)
  run(60)
  assert.equal(p.unit.kind, 'Spirit')
  assert.equal(p.unit.hidden, g.t + 10)
  const gnome = g.players[2]
  gnome.spells = [] // Bot seats may hold Fleet, which is faster.
  assert.equal(p.unit.hp, gnome.unit.hp)
  assert.equal(p.unit.max, gnome.unit.max)
  assert.equal(moveSpeed(g, p), moveSpeed(g, gnome), 'Spawn stealth gives no extra speed')
  g.command(p, { action: 'spell', key: 'Veil' })
  assert.equal(moveSpeed(g, p), moveSpeed(g, gnome) * 1.5)
})

test('Hound shares hunter vision, equipment, donations, recall and a 60s respawn', () => {
  const { g, p, r, q, run, enter } = match(3)
  Object.assign(q.unit, p.plot.stand)
  enter('Hound')
  assert.equal(p.unit.size, 2)
  assert.equal(p.unit.hp, 350)
  assert.equal(g.view().hunter, true)
  assert.ok(!g.view().units.some((a) => a.owner === q.id))
  r.gold = 100
  r.crystal = 1
  g.command(r, { action: 'give', id: p.id, key: 'gold' })
  g.command(r, { action: 'give', id: p.id, key: 'resource' })
  assert.equal(p.gold, 140)
  assert.equal(p.crystal, 1)
  g.command(p, { action: 'buy', key: 'Claw' })
  assert.equal(g.view().attack, 7)
  Object.assign(p.unit, p.plot.gate)
  Object.assign(r.unit, q.unit)
  assert.ok(visible(g, r, q.unit))
  g.command(r, { action: 'stop' }) // Clear any target acquired on release before testing friendly fire.
  g.command(r, { action: 'target', id: p.id })
  assert.ok(!r.order)
  g.command(p, { action: 'spell', key: 'Recall' })
  run(1)
  assert.ok(g.atPit(p))
  hurt(g, q, p.unit, 500)
  g.step()
  run(60)
  assert.equal(p.unit.hp, 350)
  assert.equal(g.view().attack, 7)
  assert.ok((p.cooldown.Recall ?? 0) > g.t)
  hurt(g, q, r.unit, 9999)
  g.step()
  assert.equal(g.winner, 'Gnomes')
})

test('Three Hound slots and looks stay reserved across deaths, towers target visible hunters', () => {
  const { g, r, p, q, run, skipTo } = match(5)
  const late = g.players[4]
  const defender = g.players[5]
  const looks = () => [p, q, g.players[3]].map((player) => player.unit.look)
  Object.assign(defender.unit, p.plot.stand)
  g.command(defender, { action: 'build', key: 'Tower', ...p.plot.towers[0] })
  skipTo(spirits.unlock)
  for (const player of [p, q, g.players[3], late]) {
    hurt(g, r, player.unit, 20)
    g.step()
    g.command(player, { action: 'revive', key: 'Hound' })
  }
  assert.equal(g.hounds, 3)
  assert.ok(late.waiting)
  assert.deepEqual(looks().sort(), [0, 1, 2])
  const kept = p.unit.look
  assert.equal(g.view(r.id).units.find((a) => a.id === q.unit.id)?.look, q.unit.look)
  Object.assign(p.unit, p.plot.gate)
  g.step()
  assert.equal(p.unit.hp, 349)
  hurt(g, defender, p.unit, 400)
  g.step()
  g.command(late, { action: 'revive', key: 'Hound' })
  assert.ok(late.waiting)
  run(spirits.respawn)
  assert.ok(g.byId(p.id))
  assert.equal(p.unit.look, kept)
  g.command(late, { action: 'revive', key: 'Spirit' })
  assert.equal(late.unit.kind, 'Spirit')
  assert.equal(late.unit.look, undefined)
})

test('Cart boards five Gnomes, rejects hijack, jumps, drives, and ejects on destruction', () => {
  const { p, q, g, r, run } = match(7)
  const pit = g.pit()
  makeCart(g, p, p.unit, 1, true)
  const cart = g.own(p, 'Cart')[0]
  for (const a of g.players.slice(1)) {
    Object.assign(a.unit, { x: cart.x, y: cart.y })
    g.command(a, { action: 'cart', key: 'board', id: cart.id })
  }
  assert.equal(cart.passengers?.length, 5)
  assert.equal(g.view().remaining, 7)
  assert.equal(g.byId(p.id), undefined)
  const dest = { x: cart.x + 3, y: cart.y + 3 }
  const order: Command = { action: 'cart', key: 'jump', id: cart.id, ...dest }
  g.command(q, order)
  assert.ok(!cart.jumpAt)
  g.command(p, { ...order, x: cart.x + 11 })
  assert.ok(!cart.jumpAt)
  g.command(p, order)
  assert.equal(cart.jumpAt, g.t + jump.cooldown)
  g.command(p, { ...order, ...pit })
  assert.equal(distance(cart, dest), 0)
  g.command(p, { action: 'cart', key: 'drive', id: cart.id, ...pit })
  run(6)
  assert.equal(distance(cart, pit), 0)
  assert.equal(distance(p.unit, cart), 0)
  g.command(q, { action: 'cart', key: 'exit', id: cart.id })
  assert.ok(g.byId(q.id))
  assert.equal(gap(q.unit, cart), 0)
  hurt(g, r, cart, 999)
  g.step()
  for (const a of g.players.slice(1)) {
    assert.ok(!a.riding)
    assert.ok(g.byId(a.id))
  }
  assert.ok(!g.byId(cart.id))
  assert.equal(g.winner, '')
})

test('A refused order stamps refused for that seat only, and news does not', () => {
  const { g, p, q, r, run } = match(2)
  run(1)
  g.command(p, { action: 'build', key: 'Wall', x: 0, y: 0 })
  assert.ok(g.view(p.id).message)
  assert.equal(g.view(p.id).refused, g.t)
  assert.equal(g.view(q.id).refused, 0)
  Object.assign(q.unit, q.plot.stand)
  g.command(q, { action: 'build', key: 'Wall', ...q.plot.gate })
  const wall = g.own(q, 'Wall')[0]
  const before = g.view(q.id).message
  hurt(g, r, wall, 1)
  assert.equal(g.view(q.id).message, before)
  hurt(g, r, wall, 1e6)
  assert.equal(g.view(q.id).message, 'Wall destroyed!')
  assert.equal(g.view(q.id).refused, 0)
})

test('Solo test tools pause bots independently and keep granted gold out of match earnings', () => {
  const g = new Game(worlds[0], { ...config, hunt: true })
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

test('A fallen Gnome stays at the death site through revival and respects hunter sight and stealth', () => {
  const { g, r, p, q, skipTo } = arena(2)
  const spot = mid(p.unit)
  p.unit.hidden = g.t + 1
  defeat(g, p)
  const body = { ...spot, owner: p.id, t: g.t }
  assert.deepEqual(g.view(q.id).bodies, [body])
  Object.assign(r.unit, spot)
  assert.deepEqual(g.view(r.id).bodies, [])
  skipTo(spirits.unlock)
  revive(g, p, 'Spirit')
  assert.equal(p.unit.kind, 'Spirit')
  assert.deepEqual(g.view(r.id).bodies, [body])
  Object.assign(r.unit, { x: 1, y: 1 })
  assert.deepEqual(g.view(r.id).bodies, [])
  defeat(g, p)
  assert.deepEqual(g.view(q.id).bodies, [body])
})

test('Only witnesses and allies see the fallen Fiend, without a target or gear', () => {
  const { g, r, p } = arena(1)
  Object.assign(r.unit, { x: 1, y: 1 })
  defeat(g, r)
  assert.deepEqual(g.view(r.id).fiendBody, mid(r.unit))
  assert.equal(g.view(p.id).fiendBody, undefined)
  Object.assign(r.unit, mid(p.unit))
  r.unit.hidden = g.t + 1
  assert.equal(g.view(p.id).fiendBody, undefined)
  r.unit.hidden = 0
  const view = g.view(p.id)
  assert.deepEqual(view.fiendBody, mid(r.unit))
  assert.equal(view.fiendItems, undefined)
  assert.ok(!view.units.some((a) => a.id === r.id))
})
