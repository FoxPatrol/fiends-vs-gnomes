import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import { carts, hz, spirits, jump } from '../src/shared/balance.ts'
import { distance, gap } from '../src/shared/model.ts'
const w = loadMap(0)
const config = { map: 0, wardens: 3, hunt: false, support: 'Snare', mobility: 'Blink' }
function match(n = 3) {
  const g = new Game(w, { ...config, wardens: n }, 47)
  const [r, p, q] = g.players
  for (const a of g.players) a.bot = false
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) g.step()
  }
  const enter = (role: string) => {
    run(spirits.unlock)
    g.hurt(r, p.unit, 99)
    g.step()
    g.command(p, { action: 'revive', key: role })
  }
  return { g, r, p, q, run, enter }
}
test('Pre-5:00 death removes the base, holds the seat and permits exactly one later choice', () => {
  const { g, p, q, r, run } = match(2)
  Object.assign(p.unit, p.plot.stand)
  g.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  run(50)
  g.hurt(r, p.unit, 20)
  g.step()
  const death = p.death
  assert.ok(p.waiting)
  assert.equal(g.own(p).length, 0)
  g.command(p, { action: 'revive', key: 'Thrall' })
  assert.ok(p.waiting)
  run(250)
  g.command(p, { action: 'revive', key: 'Shade' })
  g.command(p, { action: 'revive', key: 'Thrall' })
  assert.equal(p.unit.kind, 'Shade')
  assert.equal(g.view().remaining, 1)
  g.hurt(r, p.unit, 100)
  g.step()
  assert.equal(p.respawn, g.t + 60)
  run(59)
  assert.ok(!g.byId(p.id))
  run(1)
  assert.equal(g.byId(p.id)?.hp, 25)
  assert.equal(p.death, death)
  g.hurt(r, q.unit, 20)
  g.step()
  assert.equal(g.winner, 'Ravager')
})
test('Shade magic, tower aura, visibility, no economy or construction', () => {
  const { g, p, r, q, run, enter } = match()
  Object.assign(q.unit, p.plot.stand)
  g.command(q, { action: 'build', key: 'Tower', ...p.plot.towers[0] })
  enter('Shade')
  Object.assign(p.unit, p.plot.stand)
  Object.assign(r.unit, p.plot.gate)
  g.command(p, { action: 'spell', key: 'Hex', id: r.id, x: r.unit.x, y: r.unit.y })
  run(1)
  g.command(p, { action: 'spell', key: 'Surge', id: g.own(q, 'Tower')[0].id })
  run(1)
  g.command(p, { action: 'spell', key: 'Veil' })
  g.command(p, { action: 'spell', key: 'Haste' })
  assert.ok((r.unit.hex ?? 0) > g.t && (r.unit.hex ?? 0) <= g.t + 6)
  assert.ok(!g.visible(r, p.unit))
  assert.equal(p.cooldown.Veil, g.t + 45)
  assert.equal(p.unit.haste, g.t + 10)
  g.command(p, { action: 'build', key: 'Hearth', ...p.plot.home })
  run(0.8)
  assert.equal(g.own(p).length, 1)
  assert.equal(p.gold, 0)
  assert.ok(r.unit.hp < 500 && r.unit.hp > 490)
})
test('Shade bonus to crystal income expires when leaving the mining area', () => {
  const { g, p, q, run, enter } = match()
  Object.assign(q.unit, p.plot.stand)
  q.gold = 3000
  g.command(q, { action: 'build', key: 'Depot', ...p.plot.home })
  enter('Shade')
  g.command(q, { action: 'train', key: 'Mote', tier: 2, id: g.own(q, 'Depot')[0].id })
  run(15)
  const m = g.own(q, 'Mote')[0]
  Object.assign(p.unit, { x: m.x, y: m.y })
  g.step()
  const boosted = q.mining
  Object.assign(p.unit, g.den())
  g.step()
  assert.ok(q.mining > 0)
  assert.equal(boosted, 1.1 * q.mining)
})
test('Thrall shares hunter vision, equipment, donations, recall and a 60s respawn', () => {
  const { g, p, r, q, run, enter } = match()
  Object.assign(q.unit, p.plot.stand)
  enter('Thrall')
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
  g.command(p, { action: 'buy', key: 'Blade' })
  assert.equal(g.view().attack, 7)
  Object.assign(p.unit, p.plot.gate)
  Object.assign(r.unit, q.unit)
  assert.ok(g.visible(r, q.unit))
  g.command(r, { action: 'target', id: p.id })
  assert.ok(!r.order)
  g.command(p, { action: 'spell', key: 'Recall' })
  run(1)
  assert.ok(g.atDen(p))
  g.hurt(q, p.unit, 500)
  g.step()
  run(60)
  assert.equal(p.unit.hp, 350)
  assert.equal(g.view().attack, 7)
  assert.ok(p.cooldown.Recall > g.t)
  g.hurt(q, r.unit, 9999)
  g.step()
  assert.equal(g.winner, 'Wardens')
})
test('Two Thrall slots stay reserved across deaths, towers target visible hunters', () => {
  const { g, r, p, q, run } = match(4)
  const defender = g.players[4]
  Object.assign(defender.unit, p.plot.stand)
  g.command(defender, { action: 'build', key: 'Tower', ...p.plot.towers[0] })
  run(300)
  for (const player of [p, q, g.players[3]]) {
    g.hurt(r, player.unit, 20)
    g.step()
    g.command(player, { action: 'revive', key: 'Thrall' })
  }
  assert.equal(g.thralls, 2)
  assert.ok(g.players[3].waiting)
  Object.assign(p.unit, p.plot.gate)
  g.step()
  assert.equal(p.unit.hp, 349)
  g.hurt(defender, p.unit, 400)
  g.step()
  g.command(g.players[3], { action: 'revive', key: 'Thrall' })
  assert.ok(g.players[3].waiting)
})
test('Depot offers one of each cart size, consumes gold and validates ownership', () => {
  const { g, p, q, run } = match()
  Object.assign(p.unit, p.plot.stand)
  g.command(p, { action: 'build', key: 'Depot', ...p.plot.home })
  assert.equal(g.own(p, 'Depot').length, 0)
  p.gold = 40000
  g.command(p, { action: 'build', key: 'Depot', ...p.plot.home })
  run(5)
  const depot = g.own(p, 'Depot')[0]
  for (let tier = 1; tier <= 3; tier++) {
    const order = { action: 'train', key: 'Cart', tier, id: depot.id }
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
test('Cart boards five Wardens, rejects hijack, jumps, drives, and ejects on destruction', () => {
  const { p, q, g, r, run } = match(7)
  const den = g.den()
  g.makeCart(p, p.unit, 1, true)
  const cart = g.own(p, 'Cart')[0]
  for (const a of g.players.slice(1)) {
    Object.assign(a.unit, { x: cart.x, y: cart.y })
    g.command(a, { action: 'cart', key: 'board', id: cart.id })
  }
  assert.equal(cart.passengers?.length, 5)
  assert.equal(g.view().remaining, 7)
  assert.equal(g.byId(p.id), undefined)
  const dest = { x: cart.x + 3, y: cart.y + 3 }
  const order = { action: 'cart', key: 'jump', id: cart.id, ...dest }
  g.command(q, order)
  assert.ok(!cart.jumpAt)
  g.command(p, { ...order, x: cart.x + 11 })
  assert.ok(!cart.jumpAt)
  g.command(p, order)
  assert.equal(cart.jumpAt, g.t + jump.cooldown)
  g.command(p, { ...order, ...den })
  assert.equal(distance(cart, dest), 0)
  g.command(p, { action: 'cart', key: 'drive', id: cart.id, ...den })
  run(6)
  assert.equal(distance(cart, den), 0)
  assert.equal(distance(p.unit, cart), 0)
  g.command(q, { action: 'cart', key: 'exit', id: cart.id })
  assert.ok(g.byId(q.id))
  assert.equal(gap(q.unit, cart), 0)
  g.hurt(r, cart, 999)
  g.step()
  for (const a of g.players.slice(1)) {
    assert.ok(!a.riding)
    assert.ok(g.byId(a.id))
  }
  assert.ok(!g.byId(cart.id))
  assert.equal(g.winner, '')
})
test('Bots build a working economy on every starting plot', () => {
  for (const index of [0, 1, 2]) {
    const world = loadMap(index)
    for (const plot of world.plots) {
      const g = new Game(world, { ...config, map: index, hunt: true, wardens: 1 }, 9999)
      const bot = g.players[1]
      bot.plot = plot
      for (let i = 0; i < 280 * hz; i++) g.step()
      assert.ok(g.own(bot, 'Market').length, world.name + ' #' + plot.id + ' ' + bot.notice)
    }
  }
})
