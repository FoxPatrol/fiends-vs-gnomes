import test from 'node:test'
import assert from 'node:assert/strict'
import { hz } from '../src/shared/balance.ts'
import { distance, mid, structure, type Box, type Entity } from '../src/shared/model.ts'
import type { Game } from '../src/sim/game.ts'
import { entity } from '../src/sim/player.ts'
import { arena } from './setup.ts'

const box = (u: Entity): Box => {
  const c = u.motion ?? mid(u)
  return { x: c.x - u.size / 2, y: c.y - u.size / 2, size: u.size }
}
// Tiles that two units share along their thinner side.
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.size - b.x, b.x + b.size - a.x, a.y + a.size - b.y, b.y + b.size - a.y)
// Plays on, and fails when any two units ever share ground.
function runApart(g: Game, seconds: number) {
  for (let i = 0; i < seconds * hz; i++) {
    g.step()
    const units = g.units.filter((u) => !structure(u))
    for (const [j, a] of units.entries())
      for (const b of units.slice(j + 1))
        assert.ok(overlap(box(a), box(b)) < 0.01, `${a.kind} ${a.id} in ${b.kind} ${b.id} at ${g.t}`)
  }
}
const put = (g: Game, owner: number, kind: 'Mole' | 'Sellsword', x: number, y: number) => {
  const u = entity(g.nextId++, owner, kind, { x, y }, 1, 50)
  g.units.push(u)
  return u
}
// A corridor one tile high along row 22.
const corridor = (g: Game) => {
  for (let x = 15; x < 35; x++) for (const y of [21, 23]) g.grid.mark({ x, y, size: 1 }, 99)
}

test('A unit walks around one that stands in its way', () => {
  for (const who of ['Gnome', 'Fiend']) {
    const { g, p, q, r } = arena(2)
    const walker = who === 'Gnome' ? p : r
    Object.assign(p.unit, { x: 38, y: 38 })
    // An idle Fiend goes after Gnomes, not Spirits.
    Object.assign(q.unit, { x: 24, y: 22, kind: 'Spirit' })
    Object.assign(r.unit, { x: 4, y: 34 })
    Object.assign(walker.unit, { x: 18, y: 22 })
    g.command(walker, { action: 'move', x: 30, y: 22 })
    runApart(g, 6)
    assert.deepEqual([walker.unit.x, walker.unit.y], [30, 22], who)
  }
})

test('Two units that walk head-on pass each other', () => {
  const { g, p, q } = arena(2)
  Object.assign(p.unit, { x: 18, y: 22 })
  Object.assign(q.unit, { x: 30, y: 22 })
  g.command(p, { action: 'move', x: 30, y: 22 })
  g.command(q, { action: 'move', x: 18, y: 22 })
  runApart(g, 7)
  assert.deepEqual([p.unit.x, q.unit.x], [30, 18])
})

test('A unit that plugs a corridor holds others back, who wait a moment and then give up', () => {
  for (const leaves of [true, false]) {
    const { g, p, q } = arena(2)
    corridor(g)
    // The long way round is shut too.
    for (let y = 0; y < 40; y++) if (y !== 22) g.grid.mark({ x: 25, y, size: 1 }, 99)
    Object.assign(p.unit, { x: 16, y: 22 })
    Object.assign(q.unit, { x: 24, y: 22 })
    g.command(p, { action: 'move', x: 34, y: 22 })
    runApart(g, 4)
    assert.equal(p.unit.x, 23)
    assert.ok(p.order, 'still wants to pass')
    if (leaves) g.command(q, { action: 'move', x: 38, y: 25 })
    runApart(g, 9)
    assert.equal(p.unit.x, leaves ? 34 : 23)
    assert.equal(p.order, undefined)
  }
})

test('Stealth passes through units, and leaves without getting stuck when it ends on one', () => {
  const { g, p, q, run } = arena(2)
  corridor(g)
  Object.assign(p.unit, { x: 16, y: 22, hidden: g.t + 60, stealthKind: 'Veil' })
  Object.assign(q.unit, { x: 24, y: 22 })
  g.command(p, { action: 'move', x: 34, y: 22 })
  run(6)
  assert.equal(p.unit.x, 34)
  Object.assign(p.unit, { x: 24, y: 22, hidden: 0, motion: undefined })
  g.command(p, { action: 'move', x: 30, y: 22 })
  run(4)
  assert.equal(p.unit.x, 30)
  // Two that idle on one tile when it ends step apart on their own.
  Object.assign(q.unit, { x: 30, y: 22 })
  run(1)
  assert.ok(distance(p.unit, q.unit) >= 1)
})

test('A group sent to one tile settles around it', () => {
  const { g, p } = arena()
  Object.assign(p.unit, { x: 34, y: 34 })
  const squad = Array.from({ length: 10 }, (_, i) => put(g, p.id, 'Sellsword', 15 + (i % 5), 24 + Math.floor(i / 5)))
  for (const u of squad) g.command(p, { action: 'send', id: u.id, x: 30, y: 24 })
  runApart(g, 12)
  for (const u of squad) assert.ok(distance(u, { x: 30, y: 24 }) < 5)
  assert.equal(g.patrol.size, 0, 'nobody keeps pushing')
})

test('Moles share out a seam: those with no room at a crystal take the next one', () => {
  const { g, p } = arena()
  g.w.rows[22] = '.'.repeat(31) + '***' + '.'.repeat(6)
  for (const x of [31, 32, 33]) {
    g.w.mines.push({ x, y: 22 })
    g.grid.terrain[x + 22 * g.w.w] = 0
  }
  // Only the row under the seam is open.
  for (let x = 29; x < 36; x++) g.grid.mark({ x, y: 21, size: 1 }, 99)
  g.grid.mark({ x: 30, y: 22, size: 1 }, 99)
  const moles = Array.from({ length: 5 }, (_, i) => put(g, p.id, 'Mole', 20 + i, 26))
  for (const u of moles) g.command(p, { action: 'mine', id: u.id, x: 31, y: 22 })
  runApart(g, 20)
  for (const u of moles) {
    const mine = g.workers.get(u.id)!
    assert.ok(Math.max(Math.abs(u.x - mine.x), Math.abs(u.y - mine.y)) <= 1, 'mole ' + u.id)
  }
})

test('Teleports, returns and exits land beside whoever stands there', () => {
  const { g, p, q, r } = arena(2)
  Object.assign(r.unit, { x: 34, y: 4 })
  Object.assign(q.unit, { x: 25, y: 20 })
  g.command(p, { action: 'spell', key: 'Blink', x: 25, y: 20 })
  runApart(g, 1.2)
  assert.equal(distance(p.unit, q.unit), 1)
  // Something waits on the arrival tile of the Pit.
  Object.assign(q.unit, g.pit())
  g.command(r, { action: 'spell', key: 'Recall' })
  runApart(g, 1.2)
  assert.ok(distance(r.unit, g.pit()) < 4)
})

test('Two that attack one building from the same tile spread out along it', () => {
  const { g, p, r, q, build, run } = arena(2)
  q.gold = 1e6
  Object.assign(q.unit, { x: 28, y: 28 })
  const market = build('Market', { x: 24, y: 24 }, q)
  market.hp = market.max = 1e6
  Object.assign(q.unit, { x: 38, y: 2 })
  Object.assign(p.unit, { x: 22, y: 24, kind: 'Hound', size: 2 })
  Object.assign(r.unit, { x: 22, y: 24 })
  for (const hunter of [p, r]) g.command(hunter, { action: 'target', id: market.id })
  run(2)
  assert.ok(overlap(box(p.unit), box(r.unit)) < 0.01)
  const hp = market.hp
  run(3)
  for (const hunter of [p, r]) assert.equal(hunter.order?.target, market.id)
  assert.ok(market.hp <= hp - 20, 'both still hit it')
})
