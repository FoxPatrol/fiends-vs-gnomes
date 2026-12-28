import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import { carts, gear, hz, moleCap, spirits, jump } from '../src/shared/balance.ts'
import { distance, gap, type Command, type Config } from '../src/shared/model.ts'
const w = loadMap(0)
const config: Config = { map: 0, gnomes: 3, hunt: false, support: 'Snare', mobility: 'Blink' }
const HIDDEN_SECONDS = 10
function match(n = 3) {
  const g = new Game(w, { ...config, gnomes: n }, 47)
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
  g.command(p, { action: 'revive', key: 'Hound' })
  assert.ok(p.waiting)
  run(250)
  g.command(p, { action: 'revive', key: 'Spirit' })
  g.command(p, { action: 'revive', key: 'Hound' })
  assert.equal(p.unit.kind, 'Spirit')
  assert.equal(g.view().remaining, 1)
  g.hurt(r, p.unit, 100)
  g.step()
  assert.equal(p.respawn, g.t + 60)
  run(59)
  assert.ok(!g.byId(p.id))
  run(1)
  assert.equal(g.byId(p.id)?.hp, q.unit.max)
  assert.equal(p.death, death)
  g.hurt(r, q.unit, 20)
  g.step()
  assert.equal(g.winner, 'Fiend')
})
test('Top bar stats show each role, Hound look and waiting state to every viewer', () => {
  const { g, p, q, r, run } = match(3)
  const stats = () => g.view(q.id).stats
  assert.equal(stats()[p.id].role, 'Gnome')
  assert.equal(stats()[p.id].waiting, false)
  run(spirits.unlock)
  g.hurt(r, p.unit, 99)
  g.step()
  assert.equal(stats()[p.id].role, 'Gnome')
  assert.equal(stats()[p.id].waiting, true)
  g.command(p, { action: 'revive', key: 'Hound' })
  assert.equal(stats()[p.id].role, 'Hound')
  assert.equal(typeof stats()[p.id].look, 'number')
  assert.equal(stats()[p.id].waiting, false)
  g.hurt(r, p.unit, 9999)
  g.step()
  assert.equal(stats()[p.id].role, 'Hound')
  assert.equal(stats()[p.id].waiting, true)
  g.hurt(r, q.unit, 99)
  g.step()
  g.command(q, { action: 'revive', key: 'Spirit' })
  assert.equal(stats()[q.id].role, 'Spirit')
  assert.equal(stats()[q.id].look, undefined)
  assert.equal(stats()[q.id].waiting, false)
})
test('Mole cap is 15 plus 5 per Granary', () => {
  assert.equal(moleCap(0), 15)
  assert.equal(moleCap(2), 25)
})
test('Spirit magic, tower aura, visibility, no economy or construction', () => {
  const { g, p, r, q, run, enter } = match()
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
  assert.ok(!g.visible(r, p.unit))
  assert.equal(p.unit.haste, g.t + 10)
  g.command(p, { action: 'build', key: 'Mint', ...p.plot.home })
  run(0.8)
  assert.equal(g.own(p).length, 1)
  assert.equal(p.gold, 0)
  assert.ok(r.unit.hp < 500 && r.unit.hp > 490)
})
test('Spirit bonus to crystal income expires when leaving the mining area', () => {
  const { g, p, q, run, enter } = match()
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
test('Hound shares hunter vision, equipment, donations, recall and a 60s respawn', () => {
  const { g, p, r, q, run, enter } = match()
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
  assert.ok(g.visible(r, q.unit))
  g.command(r, { action: 'target', id: p.id })
  assert.ok(!r.order)
  g.command(p, { action: 'spell', key: 'Recall' })
  run(1)
  assert.ok(g.atPit(p))
  g.hurt(q, p.unit, 500)
  g.step()
  run(60)
  assert.equal(p.unit.hp, 350)
  assert.equal(g.view().attack, 7)
  assert.ok((p.cooldown.Recall ?? 0) > g.t)
  g.hurt(q, r.unit, 9999)
  g.step()
  assert.equal(g.winner, 'Gnomes')
})
test("A Hound's items reach only the players who see him", () => {
  const { g, p, q, r, enter } = match()
  enter('Hound')
  p.gold = gear.Claw[0].g + gear.Bracers[0].g
  g.command(p, { action: 'buy', key: 'Claw' })
  g.command(p, { action: 'buy', key: 'Bracers' })
  const hound = () => g.view(q.id).units.find((a) => a.id === p.unit.id)
  Object.assign(q.unit, p.plot.stand)
  Object.assign(p.unit, p.plot.stand)
  assert.deepEqual(hound()?.items?.map((i) => i.name), ['Claw', 'Bracers'])
  Object.assign(p.unit, g.players[3].plot.stand)
  assert.ok(!g.visible(q, p.unit))
  assert.equal(hound(), undefined)
  assert.ok(!JSON.stringify(g.view(q.id)).includes('"Claw"'))
  Object.assign(p.unit, p.plot.stand)
  p.unit.hidden = g.t + HIDDEN_SECONDS
  assert.equal(hound(), undefined)
  assert.ok(!JSON.stringify(g.view(q.id)).includes('"Claw"'))
  const fiend = (seat: typeof r) => g.view(seat.id).units.find((a) => a.id === r.unit.id)
  assert.deepEqual(g.view(r.id).units.find((a) => a.id === p.unit.id)?.items?.map((i) => i.name), ['Claw', 'Bracers'])
  assert.ok(fiend(r))
  for (const seat of g.players) assert.equal(fiend(seat)?.items, undefined)
})
test('Three Hound slots and looks stay reserved across deaths, towers target visible hunters', () => {
  const { g, r, p, q, run } = match(5)
  const late = g.players[4]
  const defender = g.players[5]
  const looks = () => [p, q, g.players[3]].map((player) => player.unit.look)
  Object.assign(defender.unit, p.plot.stand)
  g.command(defender, { action: 'build', key: 'Tower', ...p.plot.towers[0] })
  run(300)
  for (const player of [p, q, g.players[3], late]) {
    g.hurt(r, player.unit, 20)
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
  g.hurt(defender, p.unit, 400)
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
test('Burrow offers one of each cart size, consumes gold and validates ownership', () => {
  const { g, p, q, run } = match()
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
test('Cart boards five Gnomes, rejects hijack, jumps, drives, and ejects on destruction', () => {
  const { p, q, g, r, run } = match(7)
  const pit = g.pit()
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
      const g = new Game(world, { ...config, map: index, hunt: true, gnomes: 1 }, 9999)
      const bot = g.players[1]
      bot.plot = plot
      for (let i = 0; i < 280 * hz; i++) g.step()
      assert.ok(g.own(bot, 'Market').length, world.name + ' #' + plot.id + ' ' + bot.notice)
    }
  }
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
  g.hurt(r, wall, 1)
  assert.equal(g.view(q.id).message, before)
  g.hurt(r, wall, 1e6)
  assert.equal(g.view(q.id).message, 'Wall destroyed!')
  assert.equal(g.view(q.id).refused, 0)
})
