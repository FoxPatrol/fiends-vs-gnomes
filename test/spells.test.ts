import test from 'node:test'
import assert from 'node:assert/strict'
import { gear, hz, scans, start } from '../src/shared/balance.ts'
import { distance, gap, overlaps, type Command } from '../src/shared/model.ts'
import { TEXT } from '../src/shared/text.ts'
import { arena, match } from './setup.ts'
import { hurt } from '../src/sim/combat.ts'
import { makeCart } from '../src/sim/economy.ts'
import { defeat } from '../src/sim/afterlife.ts'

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

test('Snare immunity, invisibility, charges and cooldowns', () => {
  const { g, p, r, foot, run } = match(2)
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
  assert.equal(g.view(r.id).units.find((a) => a.id === r.id)?.immuneUntil, r.immune)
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

test('Blink and Recall take a full cast time before relocating the caster', () => {
  const { g, r, p, run } = arena()
  const prior = { x: p.unit.x, y: p.unit.y }
  g.command(p, { action: 'spell', key: 'Blink', x: 22, y: 22 })
  run(0.95)
  assert.deepEqual({ x: p.unit.x, y: p.unit.y }, prior)
  run(0.05)
  assert.deepEqual(g.view(p.id).units.find((a) => a.id === p.id)?.arrival, { key: 'Blink', t: g.t })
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

test('Short Blink rejects a long jump and repeated casts', () => {
  const { p, g, site } = match()
  g.command(p, { action: 'spell', key: 'Blink', ...g.pit() })
  assert.equal(p.unit.x, site.stand.x)
  g.command(p, { action: 'spell', key: 'Blink', ...site.gate })
  for (let i = 0; i < hz; i++) g.step()
  assert.equal(p.unit.x, site.gate.x)
  g.command(p, { action: 'spell', key: 'Blink', ...site.stand })
  assert.equal(p.unit.x, site.gate.x)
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

test('Ward protects for six seconds, Surge multiplies income, Barrier expires', () => {
  const { p, build, site, g, r, run } = match()
  const h = build('Mint', site.home)
  run(5)
  p.spells = ['Ward', 'Surge', 'Barrier']
  g.command(p, { action: 'spell', key: 'Ward', id: h.id })
  run(1)
  hurt(g, r, h, 50)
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
  hurt(g, r, h, 5)
  assert.equal(h.hp, 5)
})

test('Rally lands after three seconds where the ally stands by then', () => {
  const { g, p, run } = arena(2)
  const friend = g.players[2].unit
  p.spells.push('Rally')
  g.command(p, { action: 'spell', key: 'Rally', id: friend.id })
  run(2.95)
  assert.deepEqual([p.unit.x, p.unit.y], [20, 20])
  Object.assign(friend, { x: 30, y: 28 })
  run(0.05)
  assert.equal(gap(p.unit, friend), 0)
  assert.ok(!overlaps(p.unit, friend), 'beside the ally, not inside')
  assert.equal(p.cooldown.Rally, g.t + 60)
})

test('A cast that loses its target or ground keeps the cooldown free and says so', () => {
  const { g, p, run } = arena(2)
  const friend = g.players[2]
  p.spells.push('Rally', 'Barrier')
  g.command(p, { action: 'spell', key: 'Rally', id: friend.id })
  run(1)
  defeat(g, friend)
  g.units = g.units.filter((u) => u !== friend.unit)
  run(2)
  assert.deepEqual([p.unit.x, p.unit.y], [20, 20])
  assert.equal(p.cooldown.Rally, undefined)
  assert.equal(p.notice, TEXT.game.castFailed('Rally'))
  g.command(p, { action: 'spell', key: 'Barrier', x: 22, y: 20 })
  Object.assign(p.unit, { x: 22, y: 20 })
  run(1)
  assert.equal(g.own(p, 'Barrier').length, 0)
  assert.equal(p.cooldown.Barrier, undefined)
  g.command(p, { action: 'spell', key: 'Blink', x: 25, y: 20 })
  g.grid.mark({ x: 25, y: 20, size: 1 }, 99)
  run(1)
  assert.equal(p.unit.x, 22)
  assert.equal(p.cooldown.Blink, undefined)
  assert.equal(p.unit.arrival, undefined)
  const fiend = g.fiend.unit
  Object.assign(fiend, { x: 18, y: 20 })
  g.command(p, { action: 'spell', key: 'Hex', id: fiend.id })
  assert.equal(p.unit.cast?.key, 'Hex')
  g.fiend.immune = g.t + 10
  run(1)
  assert.equal(p.cooldown.Hex, undefined)
  assert.equal(p.notice, TEXT.game.castFailed('Hex'))
})

test('Scan reveals after its cast with the radius and cooldown of the Boots, and a stun stops it', () => {
  const { g, r, run } = arena()
  r.items.push({ ...gear.Boots[scans.boots], name: 'Boots', level: 9, slot: 0 })
  r.spells = ['Scan']
  const scan: Command = { action: 'spell', key: 'Scan', x: 34, y: 34 }
  g.command(r, scan)
  run(0.5)
  r.unit.stun = g.t + 0.2
  run(1)
  assert.equal(r.scan, undefined)
  g.command(r, scan)
  assert.equal(r.scan, undefined)
  run(1)
  assert.deepEqual(r.scan, { x: 34.5, y: 34.5, radius: 14, end: g.t + 12 })
  assert.equal(r.cooldown.Scan, g.t + 30)
})

test('Boarding a cart stops a cast', () => {
  const { g, p, run } = arena(2)
  p.spells.push('Rally')
  makeCart(g, p, p.unit, 1, true)
  const cart = g.own(p, 'Cart')[0]
  g.command(p, { action: 'spell', key: 'Rally', id: g.players[2].id })
  assert.ok(p.unit.cast)
  g.command(p, { action: 'cart', key: 'board', id: cart.id })
  assert.equal(p.riding, cart.id)
  run(4)
  g.command(p, { action: 'cart', key: 'exit', id: cart.id })
  run(0.1)
  assert.ok(distance(p.unit, cart) < 2)
})

test('Prototype names as keys change nothing and do not throw', () => {
  const { g, p, r, site, run } = match()
  p.gold = 5000
  const gold = p.gold,
    units = g.own(p).length
  for (const key of ['constructor', '__proto__']) {
    for (const action of ['build', 'spell', 'buy', 'train', 'trade'] as const) {
      for (const who of [p, r]) {
        // A hostile key on purpose: the server must refuse it, not throw.
        const cmd = { action, key, tier: 1, x: site.gate.x, y: site.gate.y, id: who.unit.id } as Command
        assert.doesNotThrow(() => g.command(who, cmd))
      }
    }
  }
  run(1)
  assert.equal(p.gold, gold)
  assert.equal(g.own(p).length, units)
})
