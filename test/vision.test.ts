import test from 'node:test'
import assert from 'node:assert/strict'
import { builder, buildings, drops, durations, gear, scans, spells, start } from '../src/shared/balance.ts'
import { distance, mid, type Command } from '../src/shared/model.ts'
import { arena, match } from './setup.ts'
import { visible } from '../src/sim/view.ts'
import { hurt } from '../src/sim/combat.ts'

const HIDDEN_SECONDS = 10

test('Only witnesses still in sight see a dig, with no Shaft coordinates', () => {
  for (const witnessed of [true, false]) {
    const { g, p, build, run } = arena()
    p.gold = buildings.Burrow[0].g
    p.crystal = builder.c + buildings.Shaft[0].c
    const burrow = build('Burrow', p.plot.home)
    run(buildings.Burrow[0].seconds)
    g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
    run(builder.seconds)
    const armadillo = g.own(p, 'Builder')[0]
    const far = { ...g.pit() }
    const near = { x: armadillo.x, y: armadillo.y }
    Object.assign(g.fiend.unit, witnessed ? near : far)
    const cue = { id: armadillo.id, t: g.t }
    g.command(p, { action: 'build', key: 'Shaft', tier: 1, id: armadillo.id, ...p.plot.towers[0] })
    assert.deepEqual(g.view(p.id).digs, [cue])
    Object.assign(g.fiend.unit, near)
    assert.deepEqual(g.view(g.fiend.id).digs, witnessed ? [cue] : [])
    Object.assign(g.fiend.unit, far)
    assert.deepEqual(g.view(g.fiend.id).digs, [])
    run(builder.seconds)
    assert.deepEqual(g.view(p.id).digs, [])
  }
})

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
  p.spells.push('Veil')
  g.command(p, { action: 'spell', key: 'Veil' })
  assert.equal(p.unit.stealthKind, 'Veil')
  assert.deepEqual(g.view(r.id).silhouettes, [])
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
  assert.equal(g.view(p.id).silhouettes?.length, 1)
  build('Lantern', site.towers[1])
  run(5)
  assert.equal(r.unit.hp, 499)
  assert.deepEqual(g.view(p.id).silhouettes, [])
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
  assert.equal(seenBy(2).x, 17.5)
  assert.equal(seenBy(2).radius, 2)
  // The Fiend sees the wind-up, but never the area.
  assert.equal(seenBy(0).key, 'Snare')
  assert.equal(seenBy(0).x, undefined)
  assert.equal(seenBy(0).radius, undefined)
  // Nor does a Gnome learn what the Fiend scans, even where he sees the spot.
  r.unit.cast = { key: 'Scan', start: g.t, end: g.t + 1, x: 20.5, y: 20.5, radius: 13 }
  const scan = g.view(1).units.find((u) => u.id === 0)!.cast!
  assert.equal(scan.key, 'Scan')
  assert.equal(scan.x, undefined)
  assert.equal(scan.radius, undefined)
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

// Fiend and Gnome spots for the tests below. The Fiend sees 9 tiles, a Gnome 8.
const FIEND_AT = { x: 20, y: 22 }
const GNOME_AT = { x: 20, y: 20 }
const ROW_Y = 22
const NEAR_X = 22
const NEARER_X = 24
const FAR_X = 34
const FARTHER_X = 36
const TOWER_AT = { x: 20, y: 17 }
const BLINK_TILES = 3
const SHOT_LENGTH = 2
const HIT_DAMAGE = 1
const OWN_GOLD = 300
const OTHER_GOLD = 500
const OTHER_CRYSTAL = 50
const NOTICE = 'Your Mint is ready'
type Arena = ReturnType<typeof arena>

test('The Fiend view is the same wherever an unseen Gnome stands', () => {
  // Two copies of one match, so any difference comes from where the Gnome is.
  const seen = (x: number, hidden: boolean) => {
    const { g, r, p } = arena()
    Object.assign(r.unit, FIEND_AT)
    Object.assign(p.unit, { x, y: ROW_Y, hidden: hidden ? g.t + HIDDEN_SECONDS : 0 })
    return JSON.stringify(g.view(r.id))
  }
  assert.equal(seen(FARTHER_X, false), seen(FAR_X, false), 'out of sight')
  assert.equal(seen(NEAR_X, true), seen(NEARER_X, true), 'hidden beside the Fiend')
  assert.notEqual(seen(NEAR_X, false), seen(NEARER_X, false), 'seen')
})

test('The Fiend view is the same whether an unseen Gnome casts Blink or not', () => {
  const seen = (x: number, hidden: boolean, cast: boolean) => {
    const { g, r, p } = arena()
    Object.assign(r.unit, FIEND_AT)
    Object.assign(p.unit, { x, y: ROW_Y, hidden: hidden ? g.t + HIDDEN_SECONDS : 0 })
    if (cast) g.command(p, { action: 'spell', key: 'Blink', x: x - BLINK_TILES, y: ROW_Y })
    return JSON.stringify(g.view(r.id))
  }
  assert.equal(seen(FARTHER_X, false, true), seen(FARTHER_X, false, false), 'out of sight')
  assert.equal(seen(NEAR_X, true, true), seen(NEAR_X, true, false), 'hidden beside the Fiend')
  assert.notEqual(seen(NEAR_X, false, true), seen(NEAR_X, false, false), 'seen casting')
})

test('A shot reaches the Fiend view only when one of its ends is in his sight', () => {
  const sent = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const { g, r } = arena()
    Object.assign(r.unit, FIEND_AT)
    g.shots.push({ a, b, hunt: false, t: g.t })
    return g.view(r.id).shots.length
  }
  assert.equal(sent({ x: FARTHER_X, y: ROW_Y }, { x: FARTHER_X + SHOT_LENGTH, y: ROW_Y }), 0, 'both ends out of sight')
  assert.equal(sent({ x: FARTHER_X, y: ROW_Y }, { x: NEAR_X, y: ROW_Y }), 1, 'far end out, near end in sight')
  assert.equal(sent({ x: NEAR_X, y: ROW_Y }, { x: FARTHER_X, y: ROW_Y }), 1, 'near end in, far end out of sight')
})

test('Damage text and hit markers on a building show only in the Fiend sight', () => {
  const hit = (x: number) => {
    const { g, r, p } = arena()
    p.gold = buildings.Tower[0].g
    g.command(p, { action: 'build', key: 'Tower', x: TOWER_AT.x, y: TOWER_AT.y })
    const tower = g.own(p, 'Tower')[0]
    Object.assign(r.unit, { x, y: ROW_Y })
    hurt(g, r, tower, HIT_DAMAGE)
    const view = g.view(r.id)
    return {
      hits: view.hits.length,
      text: view.events.some((e) => e.kind === 'damage' && e.entityId === tower.id),
    }
  }
  assert.deepEqual(hit(FARTHER_X), { hits: 0, text: false }, 'out of sight')
  assert.deepEqual(hit(NEAR_X), { hits: 1, text: true }, 'in sight')
})

test('Gnome trade events never reach the Fiend, and the bounty never reaches a Gnome', () => {
  const { g, r, p, q, build, run } = arena(2)
  p.gold = 1000
  const market = build('Market', p.plot.market)
  run(buildings.Market[0].seconds)
  g.command(p, { action: 'trade', key: 'buy', id: market.id })
  assert.ok(
    g.view(p.id).events.some((e) => e.kind === 'buy'),
    'the Gnome sees his own trade',
  )
  assert.ok(!g.view(r.id).events.some((e) => e.kind === 'buy' || e.kind === 'sell'), 'the Fiend does not')
  hurt(g, r, q.unit, 99)
  g.step()
  assert.ok(
    g.view(r.id).events.some((e) => e.kind === 'bounty'),
    'the Fiend sees the bounty',
  )
  assert.ok(!g.view(p.id).events.some((e) => e.kind === 'bounty'), 'the Gnome does not')
})

test("A Gnome's view does not change when another player's private state changes", () => {
  // Each change runs in its own copy of the match, so only the change differs.
  const view = (change: (m: Arena) => void) => {
    const m = arena(2)
    Object.assign(m.r.unit, m.g.pit())
    Object.assign(m.p.unit, GNOME_AT)
    change(m)
    return JSON.stringify(m.g.view(m.p.id))
  }
  const before = view(() => {})
  const changes: [string, (m: Arena) => void][] = [
    ['gold', ({ q }) => (q.gold = OTHER_GOLD)],
    ['crystal', ({ q }) => (q.crystal = OTHER_CRYSTAL)],
    ['cooldown', ({ q, g }) => (q.cooldown.Snare = g.t + spells.Snare.cooldown)],
    [
      'order',
      ({ q, g }) => {
        g.command(q, { action: 'move', x: FARTHER_X, y: ROW_Y })
        assert.ok(q.order, 'the move order is set')
      },
    ],
    ['notice', ({ q, g }) => q.tell(NOTICE, g.t)],
    [
      'items',
      ({ r, g }) => {
        r.gold = OTHER_GOLD
        g.command(r, { action: 'buy', key: 'Claw', tier: 1 })
        assert.equal(r.items.length, 1, 'the Fiend bought a Claw')
      },
    ],
    [
      'scan',
      ({ r, g }) => {
        r.scan = { x: FIEND_AT.x, y: FIEND_AT.y, radius: scans.radius[0], end: g.t + durations.Scan }
      },
    ],
  ]
  for (const [name, change] of changes) assert.equal(view(change), before, `${name} of another player`)
  // Control: the Gnome's own gold does show.
  assert.notEqual(
    view(({ p }) => (p.gold = OWN_GOLD)),
    before,
    'own gold',
  )
})

test('Drops out of sight are not sent, and drops in sight are', () => {
  const sent = (x: number) => {
    const { g, r, p } = arena()
    Object.assign(r.unit, FIEND_AT)
    Object.assign(p.unit, GNOME_AT)
    // A match starts with loose gold on the map, so keep only this one.
    g.drops = [{ x, y: ROW_Y, value: drops.value, cache: false }]
    return [g.view(r.id).drops.length, g.view(p.id).drops.length]
  }
  assert.deepEqual(sent(FARTHER_X), [0, 0], 'out of sight for both sides')
  assert.deepEqual(sent(NEAR_X), [1, 1], 'in sight for both sides')
})

test('Stealth spells show only a silhouette within enemy sight', () => {
  for (const key of ['Prowl', 'Silent Claws', 'Veil'] as const) {
    const { g, r, p } = arena()
    Object.assign(r.unit, FIEND_AT)
    Object.assign(p.unit, GNOME_AT)
    const [caster, viewer] = key === 'Veil' ? [p, r] : [r, p]
    caster.spells.push(key)
    g.command(caster, { action: 'spell', key })
    const { id, kind, x, y, size } = caster.unit
    const view = g.view(viewer.id)
    assert.deepEqual(view.silhouettes, [{ id, kind, x, y, size, stealthStart: g.t }])
    assert.ok(!view.units.some((u) => u.id === id))
    assert.ok(!visible(g, viewer, caster.unit))
    assert.deepEqual(g.view(caster.id).silhouettes, [])
    caster.unit.x = FARTHER_X
    assert.deepEqual(g.view(viewer.id).silhouettes, [])
    caster.unit.x = x
    caster.unit.hidden = g.t
    assert.deepEqual(g.view(viewer.id).silhouettes, [])
    assert.ok(g.view(viewer.id).units.some((u) => u.id === id))
  }
})
