import test from 'node:test'
import assert from 'node:assert/strict'
import { Grid } from '../src/sim/map.ts'
import { fiendSpeed, gnomeSpeed, hz, ownedSpeed, quick, start } from '../src/shared/balance.ts'
import { distance, mid, overlaps, type Command } from '../src/shared/model.ts'
import { arena, match, worlds } from './setup.ts'
import { moveSpeed } from '../src/sim/rules.ts'
import { makeCart } from '../src/sim/economy.ts'
import { TEXT } from '../src/shared/text.ts'
import { MAX_QUEUE } from '../src/sim/consts.ts'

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

test('Prowl, Haste, Fleet and the head start set the speed, and end with it', () => {
  const { g, r, p, skipTo } = arena()
  const walk = gnomeSpeed.base
  assert.equal(moveSpeed(g, r), fiendSpeed.base)
  Object.assign(r.unit, { hidden: g.t + 10, stealthKind: 'Prowl' })
  assert.equal(moveSpeed(g, r), fiendSpeed.prowl)
  r.unit.hidden = 0
  assert.equal(moveSpeed(g, r), fiendSpeed.base)
  assert.equal(moveSpeed(g, p), walk)
  p.unit.haste = g.t + 10
  assert.equal(moveSpeed(g, p), walk * quick.gnome)
  p.unit.haste = 0
  p.spells.push('Fleet')
  assert.equal(moveSpeed(g, p), walk * quick.gnome)
  p.spells.pop()
  skipTo(start / 2)
  assert.equal(moveSpeed(g, p), walk + gnomeSpeed.headStart)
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

test('A diagonal step takes the time of its length', () => {
  const { g, p, run } = match()
  const pit = g.pit()
  Object.assign(p.unit, pit)
  g.command(p, { action: 'move', x: pit.x + 1, y: pit.y + 1 })
  run(0.2)
  assert.ok(p.unit.motion, 'still on the way')
  run(0.1)
  assert.equal(p.unit.motion, undefined)
  assert.equal(p.unit.x, pit.x + 1)
  assert.equal(p.unit.y, pit.y + 1)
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
      const at = u.motion ?? mid(u),
        half = u.size / 2 - 1e-5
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

test('Moles, Sellswords and Carts glide like players, and go around a wall built on their way', () => {
  for (const [kind, speed] of Object.entries(ownedSpeed)) {
    const { g, p } = arena()
    if (kind === 'Mole') g.w.rows[22] = '.'.repeat(31) + '*' + '.'.repeat(8)
    makeCart(g, p, p.unit, 1, true)
    const u = g.own(p, 'Cart')[0]
    if (kind !== 'Cart') Object.assign(u, { kind, passengers: undefined })
    Object.assign(u, { x: 20, y: 22 })
    const x = kind === 'Mole' ? 31 : 30
    const modes: Record<typeof kind, 'cart' | 'mine' | 'send'> = { Cart: 'cart', Mole: 'mine', Sellsword: 'send' }
    g.command(p, { action: modes[kind], key: 'drive', id: u.id, x, y: 22 } as Command)
    let before = mid(u)
    for (let i = 0; i < 6 * hz; i++) {
      if (i === 10) for (let y = 19; y < 26; y++) g.grid.mark({ x: 26, y, size: 1 }, 99)
      g.step()
      const at = u.motion ?? mid(u)
      const moved = distance(before, at)
      assert.ok(moved <= speed / hz + 1e-6, kind + ' jumped')
      if (i < 40) assert.ok(moved > speed / hz / 2, kind + ' paused')
      assert.ok(g.grid.fits(u.x, u.y, 1), kind + ' in the wall')
      before = at
    }
    assert.ok(distance(u, { x, y: 22 }) < 1.5, kind + ' arrived')
    assert.equal(u.motion, undefined)
    if (kind === 'Mole') assert.ok(p.mining > 0)
  }
})

test('A Cart stopped or jumping between two tiles does not keep its old spot', () => {
  const { g, p, run } = arena()
  makeCart(g, p, p.unit, 1, true)
  const cart = g.own(p, 'Cart')[0]
  const order = { action: 'cart' as const, id: cart.id, x: 30, y: 30 }
  g.command(p, { ...order, key: 'drive' })
  run(0.35)
  assert.ok(cart.motion)
  g.command(p, { ...order, key: 'stop' })
  assert.equal(cart.motion, undefined)
  g.command(p, { ...order, key: 'drive' })
  run(0.35)
  assert.ok(cart.motion)
  g.command(p, { ...order, key: 'jump', x: 26, y: 26 })
  run(0.1)
  assert.deepEqual([cart.x, cart.y, cart.motion], [26, 26, undefined])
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
  run(3)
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

test('Queued moves run in order, and any new order drops them', () => {
  const { g, p, run } = arena()
  const at = () => [p.unit.x, p.unit.y]
  // With nothing to wait for, a queued move starts at once.
  g.command(p, { action: 'move', x: 20, y: 17, queue: true })
  g.command(p, { action: 'move', x: 17, y: 17, queue: true })
  g.command(p, { action: 'move', x: 23, y: 17, queue: true })
  assert.deepEqual(g.view(p.id).queue, [mid({ x: 17, y: 17, size: 1 }), mid({ x: 23, y: 17, size: 1 })])
  assert.deepEqual(g.view(0).queue, [])
  const stops: string[] = []
  for (let i = 0; i < 6 * hz; i++) {
    g.step()
    if (!p.unit.motion && stops.at(-1) !== String(at())) stops.push(String(at()))
  }
  assert.deepEqual(stops, ['20,17', '17,17', '23,17'])
  assert.equal(p.order, undefined)

  g.command(p, { action: 'move', x: 23, y: 20 })
  g.command(p, { action: 'move', x: 30, y: 20, queue: true })
  g.command(p, { action: 'move', x: 20, y: 20 })
  run(4)
  assert.deepEqual(at(), [20, 20])

  g.command(p, { action: 'move', x: 23, y: 20 })
  g.command(p, { action: 'move', x: 30, y: 20, queue: true })
  g.command(p, { action: 'stop' })
  const held = at()
  run(1)
  assert.deepEqual(at(), held)
})

test('The move queue has a cap', () => {
  const { g, p } = arena()
  for (let i = 0; i < MAX_QUEUE + 5; i++) g.command(p, { action: 'move', x: 25, y: 20, queue: true })
  assert.equal(p.order?.queue.length, MAX_QUEUE)
  assert.equal(p.notice, TEXT.game.routeFull)
})

test('A stop that cannot be reached does not end the route', () => {
  const { g, p, run } = arena()
  for (let x = 24; x <= 26; x++)
    for (let y = 19; y <= 21; y++) if (x !== 25 || y !== 20) g.grid.mark({ x, y, size: 1 }, 99)
  g.command(p, { action: 'move', x: 25, y: 20 })
  g.command(p, { action: 'move', x: 20, y: 17, queue: true })
  run(6)
  assert.deepEqual([p.unit.x, p.unit.y], [20, 17])
})
