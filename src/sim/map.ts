import { readFileSync } from 'node:fs'
import { maps } from '../shared/balance.ts'
import { walkable, distance, mid, overlaps, legalGround, type Point, type Box, type World } from '../shared/model.ts'

export function loadMap(index: number): World {
  const name = maps[index],
    file = 'maps/' + name.toLowerCase().replaceAll(' ', '-')
  const rows = readFileSync(file + '.txt', 'utf8')
    .trim()
    .split(/\r?\n/)
  const { den: pit, sites } = JSON.parse(readFileSync(file + '.json', 'utf8'))
  const w: World = {
    name,
    rows,
    heights: [],
    w: rows[0].length,
    h: rows.length,
    pit: { x: pit[0], y: pit[1], size: pit[2] },
    plots: [],
    spawns: [],
    mines: [],
  }
  for (const [y, row] of rows.entries())
    for (const [x, ch] of [...row].entries()) {
      if (ch === 'S') w.spawns.push({ x, y })
      if (ch === '*' || ch === '$') w.mines.push({ x, y })
    }
  const heights = rows.map((row) => [...row].map((c) => ('*$'.includes(c) ? 'H' : '.')) as string[])
  for (const {
    id,
    gold,
    door: [x, y],
    outward: [dx, dy],
  } of sites) {
    const at = (d: number, a: number) => ({
      x: x + d * dx + a * Math.abs(dy),
      y: y + d * dy + a * Math.abs(dx),
    })
    const p = at(1, 1),
      q = at(2, 2)
    const gate = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y) }
    const stand = at(-2, 1)
    // Flood the room behind the threshold to keep suggested footprints inside it.
    const room = new Set<number>(),
      tiles = [stand],
      blocked = new Set([0, 1, 2, 3].map((i) => at(0, i)).map((p) => p.x + p.y * w.w))
    for (const a of tiles) {
      for (const [x, y] of [
        [a.x - 1, a.y],
        [a.x + 1, a.y],
        [a.x, a.y - 1],
        [a.x, a.y + 1],
      ]) {
        const k = x + y * w.w
        if (rows[y]?.[x] === '.' && !blocked.has(k) && !room.has(k)) {
          room.add(k)
          tiles.push({ x, y })
        }
      }
    }
    const used: Box[] = [{ ...stand, size: 1 }]
    function spot(size: number, ideal: Point) {
      const b = tiles
        .map(({ x, y }) => ({ x, y, size }))
        .filter(
          (b) =>
            legalGround(w, b) &&
            !used.some((u) => overlaps(u, b)) &&
            room.has(b.x + size - 1 + (b.y + size - 1) * w.w) &&
            room.has(b.x + size - 1 + b.y * w.w) &&
            room.has(b.x + (b.y + size - 1) * w.w),
        )
        .sort((a, b) => distance(mid(a), ideal) - distance(mid(b), ideal))[0]
      if (!b) throw Error('Missing build spot ' + name + id)
      used.push(b)
      return { x: b.x, y: b.y }
    }
    const towers = [spot(2, mid({ ...at(-1, 0), size: 1 })), spot(2, mid({ ...at(-1, 3), size: 1 }))]
    const home = spot(4, at(-6, 2)),
      market = spot(4, mid({ ...stand, size: 1 }))
    for (const a of tiles) heights[a.y][a.x] = 'H'
    for (let d = 0; d < 3; d++)
      for (let n = 0; n < 4; n++) {
        const a = at(d, n)
        heights[a.y][a.x] = 'R'
      }
    w.plots.push({ id, gold, gate, stand, home, towers, market, door: { x, y }, outward: { x: dx, y: dy } })
  }
  w.heights = heights.map((row) => row.join(''))
  return w
}

// Eight-direction A* search over top-left positions. A blocked order still gets as close as possible.
export class Grid {
  w: number
  h: number
  terrain: Uint8Array
  occupancy: Int32Array
  via: Int32Array
  cost: Int32Array
  version = 0
  constructor(world: World) {
    this.w = world.w
    this.h = world.h
    // Static obstacles must still block a hunter looking for a route through destructible walls.
    this.terrain = new Uint8Array(this.w * this.h)
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) this.terrain[x + y * this.w] = +walkable(world, x, y)
    this.occupancy = new Int32Array(this.w * this.h)
    this.via = new Int32Array(this.w * this.h)
    this.cost = new Int32Array(this.w * this.h)
  }
  mark(b: Box, id: number) {
    for (let y = b.y; y < b.y + b.size; y++)
      for (let x = b.x; x < b.x + b.size; x++) this.occupancy[x + y * this.w] = id
    this.version++
  }
  fits(x: number, y: number, s: number, ignore = false) {
    if (x < 0 || y < 0 || x + s > this.w || y + s > this.h) return false
    for (let j = 0; j < s; j++)
      for (let i = 0; i < s; i++) {
        const k = x + i + (y + j) * this.w
        if (!this.terrain[k] || (!ignore && this.occupancy[k])) return false
      }
    return true
  }
  // Check both swept edges as well as the destination for wide diagonal steps.
  blockedStep(from: Box, next: Point): Box | undefined {
    const size = from.size
    if (from.x !== next.x && from.y !== next.y) {
      if (!this.fits(from.x, next.y, size)) return { x: from.x, y: next.y, size }
      if (!this.fits(next.x, from.y, size)) return { x: next.x, y: from.y, size }
    }
    if (!this.fits(next.x, next.y, size)) return { ...next, size }
  }
  // True when a body slides straight to a tile without touching a blocked one. It may start between tiles.
  clearLine(from: Box, to: Point) {
    const { x, y, size } = from,
      dx = to.x - x,
      dy = to.y - y,
      slack = 1e-6 // Rounding must not turn a wall the body only brushes into a hit.
    for (let row = Math.floor(Math.min(y, to.y) + slack); row < Math.max(y, to.y) + size - slack; row++) {
      // The part of the slide during which the body overlaps this row. A level slide divides by zero: all of it.
      const a = (row - size - y) / dy,
        b = (row + 1 - y) / dy
      const enter = x + dx * Math.max(0, Math.min(a, b)),
        leave = x + dx * Math.min(1, Math.max(a, b))
      for (let col = Math.floor(Math.min(enter, leave) + slack); col < Math.max(enter, leave) + size - slack; col++)
        if (!this.fits(col, row, 1)) return false
    }
    return true
  }
  // Like path, with other units as solid obstacles on every tile they touch.
  pathAround(bodies: Box[], from: Box, goal: Box, adjacent = false, ignore = false) {
    const taken: number[] = []
    for (const b of bodies)
      for (let y = Math.floor(b.y); y < b.y + b.size; y++)
        for (let x = Math.floor(b.x); x < b.x + b.size; x++) {
          const k = x + y * this.w
          if (this.terrain[k]) taken.push(k)
          this.terrain[k] = 0
        }
    const route = this.path(from, goal, adjacent, ignore)
    for (const k of taken) this.terrain[k] = 1
    return route
  }
  path(from: Box, goal: Box, adjacent = false, ignore = false) {
    const { w, cost, via } = this,
      size = from.size
    const start = from.x + from.y * w
    // A* to a point or to any cell touching the target. Octile distance
    // measures diagonals at 14 and cardinal steps at 10.
    const minX = goal.x - (adjacent ? size : 0),
      maxX = goal.x + (adjacent ? goal.size : 0)
    const minY = goal.y - (adjacent ? size : 0),
      maxY = goal.y + (adjacent ? goal.size : 0)
    function estimate(x: number, y: number) {
      const dx = Math.max(0, minX - x, x - maxX),
        dy = Math.max(0, minY - y, y - maxY)
      return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy)
    }
    type Node = { id: number; priority: number; g: number; h: number }
    const open: Node[] = []
    function offer(id: number, g: number, x: number, y: number) {
      const h = estimate(x, y)
      // Prefer steps along the direct line among equally short paths.
      const deviation = Math.abs((x - from.x) * (goal.y - from.y) - (y - from.y) * (goal.x - from.x))
      const priority = g + h + deviation / (w * cost.length)
      let i = open.length
      while (i > 0) {
        const parent = (i - 1) >> 1
        if (open[parent].priority <= priority) break
        open[i] = open[parent]
        i = parent
      }
      open[i] = { id, priority, g, h }
    }
    function pop() {
      const root = open[0],
        last = open.pop()!
      if (open.length) {
        let i = 0
        while (i * 2 + 1 < open.length) {
          let child = i * 2 + 1
          if (child + 1 < open.length && open[child + 1].priority < open[child].priority) child++
          if (last.priority <= open[child].priority) break
          open[i] = open[child]
          i = child
        }
        open[i] = last
      }
      return root
    }
    cost.fill(0x7fffffff)
    cost[start] = 0
    offer(start, 0, from.x, from.y)
    let best = start,
      score = Infinity
    while (open.length) {
      const { id, g, h } = pop()
      if (cost[id] !== g) continue
      const x = id % w,
        y = Math.floor(id / w)
      if (h < score || (h === score && g < cost[best])) {
        best = id
        score = h
        if (!h) break
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const n = id + dx + w * dy
          const next = g + (dx && dy ? 14 : 10)
          if (next >= cost[n] || !this.fits(x + dx, y + dy, size, ignore)) continue
          if (dx && dy && (!this.fits(x + dx, y, size, ignore) || !this.fits(x, y + dy, size, ignore))) continue
          cost[n] = next
          via[n] = id
          offer(n, next, x + dx, y + dy)
        }
    }
    const path: Point[] = []
    for (let i = best; i !== start; i = via[i]) path.push({ x: i % w, y: Math.floor(i / w) })
    return { path: path.reverse(), score: score / 10 }
  }
}
