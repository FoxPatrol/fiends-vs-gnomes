import { ownedSpeed, repair, shotSpeed } from '../shared/balance.ts'
import { type Point, type Entity, mid, distance, gap, overlaps, hunter, structure } from '../shared/model.ts'
import { dt } from './consts.ts'
import { attackDamage, attackDelay, moveSpeed } from './rules.ts'
import { boardCart } from './transport.ts'
import type { Player } from './player.ts'
import { hurt } from './combat.ts'
import { visible } from './view.ts'
import { TEXT } from '../shared/text.ts'
import type { Game } from './game.ts'

// Slides any unit along its path at any angle, and stops early next to a target. True while it is on the way.
function walk(g: Game, u: Entity, path: Point[], speed: number, target?: Entity) {
  // The true position can lie between tiles. `u.x` and `u.y` hold the nearest tile.
  const half = u.size / 2
  let at = u.motion ? { x: u.motion.x - half, y: u.motion.y - half, size: u.size } : { x: u.x, y: u.y, size: u.size }
  let left = speed * dt
  while (true) {
    // Skip every path tile that a straight line makes pointless.
    while (path.length > 1 && g.grid.clearLine(at, path[1])) path.shift()
    if (!path.length && target && gap(u, target) <= 0) return false
    const clear = path.length > 0 && g.grid.clearLine(at, path[0])
    if (!clear && at.x === u.x && at.y === u.y) return false
    // With no clear way on, line up with the tile the unit already holds. That is always safe.
    const next = clear ? path[0] : { x: u.x, y: u.y }
    const length = distance(at, next)
    u.facing = { x: (next.x - at.x) / length, y: (next.y - at.y) / length }
    if (left < length) {
      at.x += u.facing.x * left
      at.y += u.facing.y * left
      u.x = Math.round(at.x)
      u.y = Math.round(at.y)
      u.motion = { x: at.x + half, y: at.y + half }
      return true
    }
    left -= length
    at = { ...at, ...next }
    Object.assign(u, next)
    u.motion = undefined
    if (clear) path.shift()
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
    return
  }
  // Hold the exact spot, so the unit walks on from there.
  if (u.stun > t || u.cast) return
  let target = g.byId(o.target)
  if (
    o.target !== undefined &&
    (!target || target !== o.goal || (p.hunter && hunter(target)) || !visible(g, p, target))
  ) {
    p.order = undefined
    u.motion = undefined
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
    o.path = route.score && p.hunter ? g.grid.path(u, dest, !!target, true).path : route.path
    o.version = g.grid.version
    o.lastX = dest.x
    o.lastY = dest.y
  }
  if (walk(g, u, o.path, moveSpeed(g, p), target)) return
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
export function followPatrol(g: Game, a: Entity) {
  const o = g.patrol.get(a.id)
  if (!o) return
  if (o.version !== g.grid.version) {
    o.path = g.grid.path(a, o.goal, o.adjacent).path
    o.version = g.grid.version
  }
  if (!walk(g, a, o.path, ownedSpeed[a.kind] ?? 0)) g.patrol.delete(a.id)
}
