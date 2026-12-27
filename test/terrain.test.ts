import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Terrain, rampPoint, buildGrid, fitsBuilding } from '../src/client/terrain.ts'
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
  const game = new Game(w, { map: 0, wardens: 1, hunt: false, support: 'Ward', mobility: 'Blink' })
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
