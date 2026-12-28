import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Terrain, rampPoint, buildGrid, fitsBuilding } from '../src/client/terrain.ts'
import { hz, rebuildDelay } from '../src/shared/balance.ts'
import { mid } from '../src/shared/model.ts'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
test('Every high plot slopes down through a four-wide ramp to the lane', () => {
  for (const w of [0, 1, 2].map(loadMap)) {
    const ground = new Terrain(w)
    for (const plot of w.plots) {
      assert.ok(ground.at(plot.stand.x + 0.5, plot.stand.y + 0.5) > 1)
      for (let j = 0.5; j < 4; j++) {
        let last = Infinity
        for (let d = 0; d <= 3; d++) {
          const { x, y } = rampPoint(plot, d, j)
          const h = ground.at(x, y)
          assert.ok(h < last)
          if (d === 3) assert.equal(h, 0)
          last = h
        }
      }
    }
  }
})
test('The placement preview agrees with the server and excludes occupied cells', () => {
  const w = loadMap(0)
  const game = new Game(w, { map: 0, gnomes: 1, hunt: false, support: 'Ward', mobility: 'Blink' })
  const p = game.players[1]
  Object.assign(p.unit, p.plot.stand)
  const center = mid(p.unit)
  game.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  const wall = game.own(p, 'Wall')[0]
  assert.ok(wall)
  for (const size of [1, 2, 4]) {
    const grid = buildGrid(w, game.units, center, 8, size)
    assert.ok(!grid.has(wall.x + wall.y * w.w))
    assert.ok(!grid.has(p.unit.x + p.unit.y * w.w))
    assert.ok(grid.has(p.plot.home.x + p.plot.home.y * w.w))
    for (let x = p.unit.x - 8; x <= p.unit.x + 5; x++)
      for (let y = p.unit.y - 8; y <= p.unit.y + 5; y++) {
        const b = { x, y, size }
        assert.equal(
          fitsBuilding(w, game.units, center, 8, b),
          game.free(b) && Math.hypot(center.x - mid(b).x, center.y - mid(b).y) <= 8,
        )
      }
  }
})
test('A destroyed building blocks its spot for one second, in the preview and on the server', () => {
  const w = loadMap(0)
  const game = new Game(w, { map: 0, gnomes: 1, hunt: false, support: 'Ward', mobility: 'Blink' })
  for (const player of game.players) player.bot = false
  const p = game.players[1]
  Object.assign(p.unit, p.plot.stand)
  p.gold = 100
  const box = { ...p.plot.gate, size: 2 }
  const build = () => game.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  const fits = () => {
    const s = game.view(1)
    return fitsBuilding(w, [...s.units, ...s.rubble], mid(p.unit), 8, box)
  }
  build()
  game.hurt(game.fiend, game.own(p, 'Wall')[0], Infinity)
  for (let i = 0; i < rebuildDelay * hz - 1; i++) game.step()
  build()
  assert.equal(game.own(p, 'Wall').length, 0)
  assert.equal(fits(), false)
  assert.deepEqual(game.view(0).rubble, [])
  game.step()
  assert.equal(fits(), true)
  build()
  assert.equal(game.own(p, 'Wall').length, 1)
  // Selling leaves the spot free at once.
  game.command(p, { action: 'sell', id: game.own(p, 'Wall')[0].id })
  while (game.own(p, 'Wall').length) game.step()
  assert.equal(fits(), true)
})
