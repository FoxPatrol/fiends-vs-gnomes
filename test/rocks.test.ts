import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadMap } from '../src/sim/map.ts'
import { Terrain } from '../src/client/terrain.ts'
import { rocks, dressing, type Rock } from '../src/client/rocks.ts'
import { BASALT, DRESSING } from '../src/client/consts.ts'
import { maps } from '../src/shared/balance.ts'
import { distance, mid, type Point, type World } from '../src/shared/model.ts'

const BIG_SIZE = 2
const RAMP_CLEARANCE = BASALT.bigClear
const PIT_CLEARANCE = DRESSING.pitClear
const MIN_OPEN_SIDES = BASALT.lowOpen
const MIN_SCALE_Y = 0.5
const MAX_SCALE_Y = 1.4
const MIN_DRESSING = 100
const MAX_DRESSING = 2500
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

const worlds = maps.map((_, index) => loadMap(index))

function eachMap(title: string, check: (w: World, ground: Terrain) => void) {
  for (const w of worlds) test(`${title}: ${w.name}`, () => check(w, new Terrain(w)))
}
// Blackbriar Basin and Drowned Reach are walled by pines and water, and have no rock at all.
const hasRock = (w: World) => w.rows.some((row) => row.includes('#'))
const key = (p: Point) => `${p.x},${p.y}`
function footprint(rock: Rock) {
  const tiles: Point[] = []
  for (let dy = 0; dy < rock.size; dy++)
    for (let dx = 0; dx < rock.size; dx++) tiles.push({ x: rock.tile.x + dx, y: rock.tile.y + dy })
  return tiles
}

eachMap('Every wall tile is covered by exactly one rock, and no rock covers open ground', (w, ground) => {
  const cover = new Map<string, number>()
  for (const rock of rocks(w, ground))
    for (const t of footprint(rock)) {
      assert.equal(w.rows[t.y]?.[t.x], '#', `${rock.name} at ${key(rock.tile)} covers non-wall tile ${key(t)}`)
      cover.set(key(t), (cover.get(key(t)) ?? 0) + 1)
    }
  for (const [y, row] of w.rows.entries())
    for (const [x, ch] of [...row].entries())
      if (ch === '#')
        assert.equal(
          cover.get(key({ x, y })) ?? 0,
          1,
          `wall tile ${key({ x, y })} covered ${cover.get(key({ x, y })) ?? 0} times`,
        )
})

eachMap('basalt-big is the only 2x2 rock, and no ramp is near it', (w, ground) => {
  const all = rocks(w, ground)
  for (const rock of all)
    assert.equal(
      rock.size === BIG_SIZE,
      rock.name === 'basalt-big',
      `${rock.name} at ${key(rock.tile)} has size ${rock.size}`,
    )
  const big = all.filter((rock) => rock.name === 'basalt-big')
  assert.equal(big.length > 0, hasRock(w), `${w.name} has ${big.length} basalt-big rocks`)
  for (const rock of big)
    for (const t of footprint(rock))
      for (let dy = -RAMP_CLEARANCE; dy <= RAMP_CLEARANCE; dy++)
        for (let dx = -RAMP_CLEARANCE; dx <= RAMP_CLEARANCE; dx++) {
          const near = { x: t.x + dx, y: t.y + dy }
          assert.notEqual(
            w.heights[near.y]?.[near.x],
            'R',
            `basalt-big at ${key(rock.tile)} has ramp tile ${key(near)} near ${key(t)}`,
          )
        }
})

eachMap('basalt-low has open ground on at least two sides', (w, ground) => {
  const low = rocks(w, ground).filter((rock) => rock.name === 'basalt-low')
  assert.equal(low.length > 0, hasRock(w), `${w.name} has ${low.length} basalt-low rocks`)
  for (const rock of low) {
    // Off the map counts as wall, so an edge rock needs open ground on the map.
    const open = NEIGHBOURS.filter(([dx, dy]) => (w.rows[rock.tile.y + dy]?.[rock.tile.x + dx] ?? '#') !== '#').length
    assert.ok(open >= MIN_OPEN_SIDES, `basalt-low at ${key(rock.tile)} has ${open} open sides`)
  }
})

eachMap('Belt rocks are scaled between half and 1.4 tall', (w, ground) => {
  for (const rock of rocks(w, ground)) {
    if (rock.name === 'boulder') continue
    const s = rock.place.scaleY
    assert.ok(
      typeof s === 'number' && s >= MIN_SCALE_Y && s <= MAX_SCALE_Y,
      `${rock.name} at ${key(rock.tile)} has scaleY ${s}`,
    )
  }
})

eachMap('Dressing stands on open floor away from the Pit, and moon flowers only on plots', (w, ground) => {
  const pieces = dressing(w, ground)
  const pit = mid(w.pit)
  for (const piece of pieces) {
    const t = { x: Math.floor(piece.place.x), y: Math.floor(piece.place.y) }
    const at = `${piece.name} at ${key(piece.place)} on tile ${key(t)}`
    assert.equal(w.rows[t.y]?.[t.x], '.', `${at} is not open floor`)
    assert.notEqual(w.heights[t.y]?.[t.x], 'R', `${at} is on a ramp`)
    assert.ok(distance(pit, piece.place) > PIT_CLEARANCE, `${at} is too close to the Pit`)
    if (piece.name === 'moon-flowers') assert.equal(w.heights[t.y]?.[t.x], 'H', `${at} is not on a plot`)
  }
  // Last, so a bad piece is named before the count.
  assert.ok(
    pieces.length >= MIN_DRESSING && pieces.length <= MAX_DRESSING,
    `${w.name} has ${pieces.length} dressing pieces`,
  )
})

eachMap('Same input gives the same rocks and dressing twice', (w, ground) => {
  assert.deepEqual(rocks(w, ground), rocks(w, ground))
  assert.deepEqual(dressing(w, ground), dressing(w, ground))
})
