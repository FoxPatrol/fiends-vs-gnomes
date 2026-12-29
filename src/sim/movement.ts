import { mineReach, ownedSpeed, repair, shotSpeed } from '../shared/balance.ts'
import { type Box, type Point, type Entity, mid, distance, gap, overlaps, hunter, structure } from '../shared/model.ts'
import { AVOID, dt } from './consts.ts'
import { attackDamage, attackDelay, moveSpeed, seamRate } from './rules.ts'
import { boardCart } from './transport.ts'
import type { Player } from './player.ts'
import { hurt } from './combat.ts'
import { visible } from './view.ts'
import { TEXT } from '../shared/text.ts'
import type { Game } from './game.ts'

// The exact box of a unit, which can lie between tiles.
function body(u: Entity): Box {
  return u.motion ? { x: u.motion.x - u.size / 2, y: u.motion.y - u.size / 2, size: u.size } : u
}
// The units that u cannot walk through. Stealth passes both ways, or a bump would give a hidden unit away.
function obstacles(g: Game, u: Entity): Entity[] {
  if (u.hidden > g.t) return []
  return g.units.filter((a) => a !== u && !structure(a) && a.hp > 0 && a.hidden <= g.t)
}
// True when a body that sets off for a point soon hits another. Two that already overlap may only move apart.
function bumps(from: Box, to: Point, other: Box, look = AVOID.look) {
  const length = distance(from, to),
    part = length > look ? look / length : 1
  let enter = -Infinity,
    leave = Infinity
  for (const axis of ['x', 'y'] as const) {
    const step = (to[axis] - from[axis]) * part,
      slack = 1e-6 // Bodies that only touch do not collide.
    const low = other[axis] - from.size + slack - from[axis],
      high = other[axis] + other.size - slack - from[axis]
    if (step) {
      enter = Math.max(enter, Math.min(low / step, high / step))
      leave = Math.min(leave, Math.max(low / step, high / step))
    } else if (low >= 0 || high <= 0) return false
  }
  if (enter >= leave || enter > 1 || leave < 0) return false
  if (enter >= 0) return true
  const a = mid(from),
    b = mid(other)
  return (to.x - from.x) * (b.x - a.x) + (to.y - from.y) * (b.y - a.y) > 0
}
// The nearest tile to `at`, on the same side of walls, where a unit stands clear of all others, and next to `beside`.
// `at` itself when there is none.
export function landing(g: Game, u: Entity, at: Point, beside?: Box): Point {
  const others = obstacles(g, u).map(body),
    tiles = [{ x: at.x, y: at.y }],
    seen = new Set([at.x + at.y * g.w.w])
  for (const a of tiles) {
    // Every tile around a target can be taken. Do not search the whole map for one each tick.
    if (beside && distance(a, at) > AVOID.crowd) break
    const box = { ...a, size: u.size }
    if (!others.some((b) => overlaps(box, b)) && (!beside || gap(box, beside) === 0)) return a
    for (const [dx, dy] of [
      // Up first: from the Pit's arrival tile that stays in reach of both the shop and the well.
      [0, -1],
      [-1, 0],
      [1, 0],
      [0, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const next = { x: a.x + dx, y: a.y + dy },
        k = next.x + next.y * g.w.w
      if (seen.has(k) || g.grid.blockedStep(box, next)) continue
      seen.add(k)
      tiles.push(next)
    }
  }
  return tiles[0]
}
// Where a standing unit must step to, when stealth or a stop left it on top of another. An idle one makes way for a busy
// one, and otherwise the higher id does. One at work stays next to its target.
function aside(g: Game, u: Entity, target?: Entity): Point | undefined {
  const here = body(u)
  const busy = (a: Entity) => g.patrol.has(a.id) || (a.id === a.owner && !!g.players[a.owner].order)
  const yields = (a: Entity) => (busy(a) === !!target ? a.id < u.id : !target)
  if (!obstacles(g, u).some((a) => yields(a) && overlaps(here, body(a)))) return
  const spot = landing(g, u, u, target)
  return distance(spot, u) ? spot : undefined
}
type Trip = { goal: Box; path: Point[]; breach?: boolean; detourAt?: number; blockedAt?: number }
// Replaces the path with one around the units nearby. False when there is none, or it is too soon to search again.
function detour(g: Game, at: Box, o: Trip, adjacent: boolean, near: Box[]) {
  if ((o.detourAt ?? 0) > g.t) return false
  o.detourAt = g.t + AVOID.wait
  // Paths start on a tile, so first step to one that the body already touches.
  const start = [Math.floor(at.x), Math.ceil(at.x)]
    .flatMap((x) => [Math.floor(at.y), Math.ceil(at.y)].map((y) => ({ x, y })))
    .sort((a, b) => distance(a, at) - distance(b, at))
    .find((a) => !near.some((b) => bumps(at, a, b)))
  if (!start) return false
  const { path, score } = g.grid.pathAround(near, { ...start, size: at.size }, o.goal, adjacent, o.breach)
  // A far end means that units plug the only way: wait for them there.
  if (score && distance(path.at(-1) ?? start, o.path.at(-1) ?? start) > AVOID.crowd) return false
  o.path = distance(start, at) ? [start, ...path] : path
  o.detourAt = g.t + AVOID.retry
  return true
}
// Slides any unit along its path at any angle, around other units, and stops early next to a target.
// True while it is on the way, also while it waits a moment for others to clear it.
function walk(g: Game, u: Entity, o: Trip, speed: number, adjacent: boolean, target?: Entity) {
  // The true position can lie between tiles. `u.x` and `u.y` hold the nearest tile.
  const half = u.size / 2
  const { x, y } = body(u)
  let at = { x, y, size: u.size }
  let left = speed * dt
  const near = obstacles(g, u)
    .map(body)
    .filter((b) => gap(at, b) < AVOID.near)
  const bumped = (to: Point, look?: number) => near.some((b) => bumps(at, to, b, look))
  while (true) {
    // Skip every path tile that a straight line makes pointless.
    while (o.path.length > 1 && g.grid.clearLine(at, o.path[1]) && !bumped(o.path[1])) o.path.shift()
    if (!o.path.length && target && gap(u, target) <= 0) return false
    const clear = o.path.length > 0 && g.grid.clearLine(at, o.path[0])
    if (!clear && at.x === u.x && at.y === u.y) return false
    // With no clear way on, line up with the tile the unit already holds. No wall is ever in that way.
    const next = clear ? o.path[0] : { x: u.x, y: u.y }
    if (bumped(next)) {
      if (target && gap(u, target) <= 0) return false
      if (detour(g, at, o, adjacent, near)) continue
      // With no way around, walk on until they touch.
      if (bumped(next, left)) {
        o.blockedAt ??= g.t
        return g.t - o.blockedAt < AVOID.patience
      }
    }
    o.blockedAt = undefined
    const length = distance(at, next)
    if (length) u.facing = { x: (next.x - at.x) / length, y: (next.y - at.y) / length }
    if (left < length) {
      at.x += u.facing!.x * left
      at.y += u.facing!.y * left
      u.x = Math.round(at.x)
      u.y = Math.round(at.y)
      u.motion = { x: at.x + half, y: at.y + half }
      return true
    }
    left -= length
    at = { ...at, ...next }
    Object.assign(u, next)
    u.motion = undefined
    if (clear) o.path.shift()
  }
}
// Walks a player's unit to its goal, then boards, repairs or attacks what stands there.
export function followOrder(g: Game, p: Player, repairs: Map<Entity, number>) {
  const u = p.unit,
    o = p.order,
    t = g.t
  u.repairing = undefined
  if (!o) {
    u.motion = undefined
    const spot = aside(g, u)
    if (spot) g.order(p, { ...spot, size: u.size })
    return
  }
  // Hold the exact spot, so the unit walks on from there.
  if (u.stun > t || u.cast) {
    o.blockedAt = undefined
    return
  }
  let target = g.byId(o.target)
  if (
    o.target !== undefined &&
    (!target || target !== o.goal || (p.hunter && hunter(target)) || !visible(g, p, target))
  ) {
    p.order = undefined
    u.motion = undefined
    if (o.sweep) g.order(p, o.sweep, 'Moving', undefined, o.queue, o.sweep)
    return
  }
  const dest = target ?? o.goal
  if (
    o.version !== g.grid.version ||
    o.lastX === undefined ||
    o.lastY === undefined ||
    distance(dest, { x: o.lastX, y: o.lastY }) >= 1
  ) {
    const route = g.grid.path(u, dest, !!target)
    // If a wall seals the destination, follow the unobstructed route up to the breach.
    o.breach = route.score > 0 && p.hunter
    o.path = o.breach ? g.grid.path(u, dest, !!target, true).path : route.path
    o.version = g.grid.version
    o.lastX = dest.x
    o.lastY = dest.y
  }
  if (walk(g, u, o, moveSpeed(g, p), !!target, target)) return
  const step = o.path.length && g.grid.blockedStep(u, o.path[0])
  if (step) target = g.units.find((a) => structure(a) && overlaps(a, step))
  if (!target || gap(u, target) > 0) {
    p.order = undefined
    u.motion = undefined
    const [next, ...rest] = o.queue
    if (next) g.order(p, next, 'Moving', undefined, rest)
    return
  }
  if (o.action === 'Boarding') {
    p.order = undefined
    if (!boardCart(g, target, p)) p.tell(TEXT.game.unableToBoard, t)
    return
  }
  if (target.id === o.target) {
    const spot = aside(g, u, target)
    if (spot) o.path = [spot]
  }
  if (!p.hunter) {
    if (target.ready > t) return
    u.facing = { x: mid(target).x - mid(u).x, y: mid(target).y - mid(u).y }
    const count = repairs.get(target) || 0
    if (count < repair.workers && target.hp > 0) {
      u.repairing = target.hp < target.max
      target.hp = Math.min(target.max, target.hp + target.max * dt * (count ? repair.second : repair.first))
      repairs.set(target, count + 1)
    }
  } else if (p.attackAt <= t) {
    u.facing = { x: mid(target).x - mid(u).x, y: mid(target).y - mid(u).y }
    if (p.silent <= t) u.hidden = 0
    hurt(g, p, target, attackDamage(p))
    g.shots.push({ a: mid(u), b: mid(target), hunt: true, t, fiend: u.kind === 'Fiend', speed: shotSpeed })
    p.attackAt = t + attackDelay(p, u, t)
  }
}
export function sendTo(g: Game, a: Entity, dest: Point, adjacent = false) {
  g.patrol.set(a.id, { goal: { ...dest, size: 1 }, adjacent, path: [], version: -1 })
}
export function sendToMine(g: Game, worker: Entity, dest: Point) {
  g.workers.set(worker.id, dest)
  sendTo(g, worker, dest, true)
}
// Sends a Mole back to its crystal, or to the nearest one with room when others fill the tiles around it.
export function resumeMining(g: Game, worker: Entity, mine: Point) {
  const others = obstacles(g, worker).map(body)
  const room = (a: Point) => {
    for (let y = a.y - 1; y <= a.y + 1; y++)
      for (let x = a.x - 1; x <= a.x + 1; x++)
        if (g.grid.fits(x, y, 1) && !others.some((b) => overlaps({ x, y, size: 1 }, b))) return true
    return false
  }
  const rich = (a: Point) => +(seamRate(g, a) === seamRate(g, mine))
  const next = g.w.mines
    .filter((a) => distance(a, mine) < mineReach)
    .sort((a, b) => rich(b) - rich(a) || distance(a, mine) - distance(b, mine))
    .find(room)
  sendToMine(g, worker, next ?? mine)
}
// A Mole sent to a crystal, or right beside one, mines it. Anywhere else it walks there and waits.
export function sendMole(g: Game, worker: Entity, pos: Point) {
  const seam = g.w.mines
    .filter((a) => gap({ ...pos, size: 1 }, { ...a, size: 1 }) === 0)
    .sort((a, b) => distance(a, pos) - distance(b, pos))[0]
  if (seam) return sendToMine(g, worker, seam)
  g.workers.delete(worker.id)
  sendTo(g, worker, pos)
}
export function followPatrol(g: Game, a: Entity) {
  const o = g.patrol.get(a.id)
  if (!o) {
    const spot = structure(a) ? undefined : aside(g, a)
    if (spot) sendTo(g, a, spot)
    return
  }
  if (o.version !== g.grid.version) {
    o.path = g.grid.path(a, o.goal, o.adjacent).path
    o.version = g.grid.version
  }
  if (!walk(g, a, o, ownedSpeed[a.kind] ?? 0, o.adjacent)) g.patrol.delete(a.id)
}
