import test from 'node:test'
import assert from 'node:assert/strict'
import { gear, start } from '../src/shared/balance.ts'
import { distance, mid, type Command } from '../src/shared/model.ts'
import { arena, match } from './setup.ts'
import { visible } from '../src/sim/view.ts'
import { hurt } from '../src/sim/combat.ts'

const HIDDEN_SECONDS = 10

test('Fog hides an unseen base, remembers only its last sighting and forgets on a revisit', () => {
  const { g, p, r, site, run, build } = match(1, true)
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

test('Low ground cannot see a higher Gnome while an observer above can see below', () => {
  const { g, r, p } = arena()
  Object.assign(r.unit, { x: 15, y: 20 })
  for (let y = 19; y < 22; y++) g.w.heights[y] = '.'.repeat(19) + 'HHH' + '.'.repeat(18)
  assert.ok(distance(mid(r.unit), mid(p.unit)) < 9)
  assert.equal(visible(g, r, p.unit), false)
  assert.equal(visible(g, p, r.unit), true)
})

test('Low ground sees only the foot of a ramp and a gate across it, and the ramp sees all the high ground', () => {
  const { g, r, p } = arena()
  // Low ground up to x 15, a walled ramp at 16 to 18, then high ground.
  g.w.heights = g.w.rows.map((_, y) => '.'.repeat(16) + (y >= 18 && y < 22 ? 'RRR' : '...') + 'H'.repeat(21))
  g.w.rows = g.w.rows.map((row, y) => (y >= 18 && y < 22 ? row : '.'.repeat(16) + '###' + '.'.repeat(21)))
  const sees = (from: number, to: number) => {
    Object.assign(r.unit, { x: from, y: 19 })
    Object.assign(p.unit, { x: to, y: 20 })
    return visible(g, r, p.unit)
  }
  assert.deepEqual(
    [15, 16, 17, 18, 19].map((x) => sees(13, x)),
    [true, true, false, false, false],
  )
  assert.deepEqual(
    [13, 16, 18, 19, 20, 22].map((x) => sees(16, x)),
    [true, true, true, true, true, true],
  )
  assert.deepEqual(
    [13, 16, 19, 22].map((x) => sees(20, x)),
    [true, true, true, true],
  )
  // The wall beside the ramp does not reveal the high ground behind it.
  Object.assign(r.unit, { x: 13, y: 15 })
  Object.assign(p.unit, { x: 19, y: 15 })
  assert.equal(visible(g, r, p.unit), false)
  // A gate across the ramp is seen from below, with its damage, whichever tile holds its middle.
  Object.assign(r.unit, { x: 13, y: 19 })
  p.gold = 100
  g.command(p, { action: 'build', key: 'Wall', x: 16, y: 18 })
  const wall = g.own(p, 'Wall')[0]
  hurt(g, r, wall, 1)
  const view = g.view(r.id)
  assert.ok(view.units.some((u) => u.id === wall.id && !u.ghost))
  assert.equal(view.hits.length, 1)
  assert.ok(view.events.some((e) => e.kind === 'damage' && e.entityId === wall.id))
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
  assert.equal(visible(g, r, tower), false)
  run(5)
  assert.ok(r.unit.hp < r.unit.max)
  assert.equal(visible(g, r, tower), true)
})

test('Watch Lantern reveals Prowl to a tower and the Gnome', () => {
  const { p, site, foot, g, r, run, build } = match()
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

test('An enemy cast shows without its target, and its spot only where the viewer can see', () => {
  const { g, r, p } = arena(2)
  p.spells.push('Rally', 'Long Blink')
  Object.assign(r.unit, { x: 16, y: 20 })
  const seenBy = (id: number) => g.view(id).units.find((u) => u.id === p.id)!.cast!
  const cast = (command: object) => {
    p.unit.cast = undefined
    g.command(p, { action: 'spell', ...command } as Command)
  }
  cast({ key: 'Rally', id: 2 })
  assert.equal(seenBy(2).target, 2)
  assert.equal(seenBy(0).key, 'Rally')
  assert.equal(seenBy(0).target, undefined)
  cast({ key: 'Long Blink', x: 35, y: 35 })
  assert.equal(seenBy(2).x, 35)
  assert.equal(seenBy(0).x, undefined)
  cast({ key: 'Snare', x: 17, y: 20 })
  assert.equal(seenBy(0).x, 17.5)
  assert.equal(seenBy(0).radius, 2)
})

test('Inspecting a temporary Barrier does not break the player snapshot', () => {
  const { g, p, run } = arena()
  p.spells.push('Barrier')
  g.command(p, { action: 'spell', key: 'Barrier', x: 22, y: 20 })
  run(1)
  assert.ok(g.view(p.id).units.some((a) => a.kind === 'Barrier'))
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
  assert.deepEqual(
    view.fiendItems?.map((item) => item.name),
    ['Claw', 'Pauldron'],
  )
})

test('Gnome inventory inspection ends as soon as the Fiend disappears', () => {
  const { g, p, r, site, run } = match()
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
  // A second Gnome keeps the match going after the first one dies.
  const { g, p, r, site, enter } = match(2)
  enter('Hound')
  r.gold = 1000
  g.command(r, { action: 'buy', key: 'Claw', tier: 1 })
  Object.assign(r.unit, site.stand)
  Object.assign(p.unit, site.stand)
  assert.equal(g.view(p.id).fiendItems?.[0].name, 'Claw')
  assert.equal(g.view(r.id).fiendItems, undefined)
  r.unit.hidden = g.t + HIDDEN_SECONDS
  assert.equal(g.view(p.id).fiendItems?.[0].name, 'Claw')
})

test("A Hound's items reach only the players who see him", () => {
  const { g, p, q, r, enter } = match(3)
  enter('Hound')
  p.gold = gear.Claw[0].g + gear.Bracers[0].g
  g.command(p, { action: 'buy', key: 'Claw' })
  g.command(p, { action: 'buy', key: 'Bracers' })
  const hound = () => g.view(q.id).units.find((a) => a.id === p.unit.id)
  Object.assign(q.unit, p.plot.stand)
  Object.assign(p.unit, p.plot.stand)
  assert.deepEqual(
    hound()?.items?.map((i) => i.name),
    ['Claw', 'Bracers'],
  )
  Object.assign(p.unit, g.players[3].plot.stand)
  assert.ok(!visible(g, q, p.unit))
  assert.equal(hound(), undefined)
  assert.ok(!JSON.stringify(g.view(q.id)).includes('"Claw"'))
  Object.assign(p.unit, p.plot.stand)
  p.unit.hidden = g.t + HIDDEN_SECONDS
  assert.equal(hound(), undefined)
  assert.ok(!JSON.stringify(g.view(q.id)).includes('"Claw"'))
  const fiend = (seat: typeof r) => g.view(seat.id).units.find((a) => a.id === r.unit.id)
  assert.deepEqual(
    g
      .view(r.id)
      .units.find((a) => a.id === p.unit.id)
      ?.items?.map((i) => i.name),
    ['Claw', 'Bracers'],
  )
  assert.ok(fiend(r))
  for (const seat of g.players) assert.equal(fiend(seat)?.items, undefined)
})

test('A snapshot is the same wherever an unseen Fiend stands', () => {
  // Two copies of one match, so any difference comes from where he is.
  const seen = (x: number, hidden: boolean) => {
    const { g, r, p } = arena()
    Object.assign(r.unit, { x, y: 22, facing: { x: 1, y: 0 }, hidden: hidden ? g.t + HIDDEN_SECONDS : 0 })
    return JSON.stringify(g.view(p.id))
  }
  assert.equal(seen(36, false), seen(34, false), 'out of sight')
  assert.equal(seen(24, true), seen(26, true), 'hidden beside a Gnome')
  assert.notEqual(seen(24, false), seen(26, false), 'seen')
})
