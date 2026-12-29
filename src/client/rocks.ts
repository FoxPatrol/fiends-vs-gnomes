import { noise } from './ground.ts'
import type { Terrain } from './terrain.ts'
import type { Place } from './models.ts'
import { BASALT, DRESSING, SCATTER } from './consts.ts'
import type { Point, World } from '../shared/model.ts'

export type Rock = {
  name: 'boulder' | 'basalt' | 'basalt-moss' | 'basalt-big' | 'basalt-low'
  tile: Point
  size: 1 | 2
  place: Place
}
export type Dressing = { name: 'grass-tuft' | 'moon-flowers' | 'pebbles'; place: Place }

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

// A per-tile hash, 0..1. The same answer every time, so the map looks the same on every load.
export function scatter(i: number, j: number) {
  return Math.abs(Math.sin(i * SCATTER.x + j * SCATTER.y) * SCATTER.scale) % 1
}

// Every '#' tile is covered by exactly one rock. `tile` is the rock's top left tile.
export function rocks(w: World, ground: Terrain): Rock[] {
  const out: Rock[] = [],
    taken = new Set<number>()
  const tile = (i: number, j: number) => w.rows[j]?.[i]
  const ramp = (i: number, j: number) => w.heights[j]?.[i] === 'R'
  const rampWithin = (i: number, j: number, reach: number) => {
    for (let dj = -reach; dj <= reach; dj++)
      for (let di = -reach; di <= reach; di++) if (ramp(i + di, j + dj)) return true
    return false
  }
  const cliff = (i: number, j: number) =>
    w.heights
      .slice(Math.max(0, j - BASALT.belt), j + BASALT.belt + 1)
      .some((row) => row.slice(Math.max(0, i - BASALT.belt), i + BASALT.belt + 1).includes('H'))
  for (let j = 0; j < w.h; j++)
    for (let i = 0; i < w.w; i++) {
      if (tile(i, j) !== '#' || taken.has(j * w.w + i)) continue
      const n = scatter(i, j),
        x = i + 0.5,
        y = j + 0.5,
        z = ground.at(x, y),
        turn = n * BASALT.spin,
        origin = { x: i, y: j }
      if (!cliff(i, j)) {
        out.push({ name: 'boulder', tile: origin, size: 1, place: { x, y, z, turn } })
        continue
      }
      // A big rock takes a 2 x 2 block. Blocks start on even tiles, so they never overlap.
      const block = [
        [i, j],
        [i + 1, j],
        [i, j + 1],
        [i + 1, j + 1],
      ]
      if (
        i % 2 === 0 &&
        j % 2 === 0 &&
        block.every(([a, b]) => tile(a, b) === '#' && cliff(a, b)) &&
        noise(i * BASALT.bigNoiseX, j * BASALT.bigNoiseY) > BASALT.bigThreshold &&
        !block.some(([a, b]) => rampWithin(a, b, BASALT.bigClear))
      ) {
        const cx = i + 1,
          cy = j + 1
        out.push({
          name: 'basalt-big',
          tile: origin,
          size: 2,
          place: {
            x: cx,
            y: cy,
            z: ground.at(cx, cy),
            turn: Math.floor(scatter(j, i) * BASALT.quarters) * (Math.PI / 2),
            scaleY: 1 + BASALT.bigJitter * n,
          },
        })
        for (const [a, b] of block) taken.add(b * w.w + a)
        continue
      }
      const height =
        BASALT.minHeight +
        BASALT.heightSpread * noise(i * BASALT.heightScale, j * BASALT.heightScale) +
        BASALT.heightJitter * n
      const moss = noise(i * BASALT.mossScale, j * BASALT.mossScale) > BASALT.mossThreshold
      // Keep the taller columns and their broken feet off the lanterns.
      const rampAt = (dx: number, dy: number) => Number(ramp(i + dx, j + dy))
      const dx = rampAt(-1, 0) - rampAt(1, 0),
        dy = rampAt(0, -1) - rampAt(0, 1)
      if (dx || dy) {
        const px = x + dx * BASALT.setback,
          py = y + dy * BASALT.setback
        out.push({
          name: moss ? 'basalt-moss' : 'basalt',
          tile: origin,
          size: 1,
          place: { x: px, y: py, z: ground.at(px, py), turn, scaleY: Math.min(height, BASALT.shoulderHeight) },
        })
        continue
      }
      const open = SIDES.filter(([a, b]) => tile(i + a, j + b) !== '#').length
      if (open >= BASALT.lowOpen && !rampWithin(i, j, BASALT.lowClear)) {
        out.push({
          name: 'basalt-low',
          tile: origin,
          size: 1,
          place: { x, y, z, turn, scaleY: BASALT.lowMin + BASALT.lowSpread * n },
        })
        continue
      }
      out.push({
        name: moss ? 'basalt-moss' : 'basalt',
        tile: origin,
        size: 1,
        place: { x, y, z, turn, scaleY: height },
      })
    }
  return out
}

// Grass, moon flowers and pebbles on free ground, away from ramps and the Pit. Each piece stays inside its tile.
export function dressing(w: World, ground: Terrain): Dressing[] {
  const out: Dressing[] = [],
    cx = w.pit.x + w.pit.size / 2,
    cy = w.pit.y + w.pit.size / 2
  for (let j = 0; j < w.h; j++)
    for (let i = 0; i < w.w; i++) {
      if (w.rows[j][i] !== '.' || w.heights[j][i] === 'R') continue
      if (SIDES.some(([a, b]) => w.heights[j + b]?.[i + a] === 'R')) continue
      if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= DRESSING.pitClear) continue
      const plot = w.heights[j][i] === 'H',
        // Each draw takes its own index k, so no two decisions or pieces share one.
        draw = (k: number) => scatter(i + k, j - k),
        piece = (name: Dressing['name'], k: number): Dressing => {
          const x = i + DRESSING.inset + DRESSING.span * draw(k),
            y = j + DRESSING.inset + DRESSING.span * draw(k + 1)
          return {
            name,
            place: {
              x,
              y,
              z: ground.at(x, y),
              turn: draw(k + 2) * DRESSING.spin,
              scaleY: DRESSING.minScale + DRESSING.scaleSpread * draw(k + 3),
            },
          }
        },
        patch = noise(i * DRESSING.patch, j * DRESSING.patch)
      if (plot ? patch > DRESSING.grassPlot : patch > DRESSING.grassLane && draw(53) < DRESSING.laneGrass) {
        const tufts = 1 + Math.floor(draw(52) * DRESSING.tufts)
        for (let t = 0; t < tufts; t++) out.push(piece('grass-tuft', 4 * t))
      }
      if (
        plot &&
        noise(i * DRESSING.flowerScale, j * DRESSING.flowerScale) > DRESSING.flowerPatch &&
        draw(50) < DRESSING.flowers
      )
        out.push(piece('moon-flowers', 12))
      if (draw(51) < (plot ? DRESSING.pebblesPlot : DRESSING.pebblesLane)) out.push(piece('pebbles', 16))
    }
  return out
}
