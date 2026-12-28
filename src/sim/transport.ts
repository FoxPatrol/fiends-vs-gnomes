import { carts, jump } from '../shared/balance.ts'
import { distance, gap, inside, type Entity, type Point } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import type { Game, Player } from './game.ts'

// A rider keeps their player slot, but only the cart can be targeted in the world.
export function boardCart(g: Game, cart: Entity, p: Player) {
  const seats = cart.passengers
  if (
    !seats ||
    p.unit.kind !== 'Gnome' ||
    p.death ||
    p.riding ||
    gap(p.unit, cart) > 0 ||
    seats.length >= carts[cart.level - 1].seats
  )
    return false
  seats.push(p.id)
  p.riding = cart.id
  p.unit.motion = undefined
  p.order = undefined
  g.units = g.units.filter((u) => u !== p.unit)
  return true
}

export function disembark(g: Game, cart: Entity, only?: number) {
  const riders = cart.passengers
  if (!riders) return
  for (const id of [...riders]) {
    if (only !== undefined && id !== only) continue
    const p = g.players[id]
    const points = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]
    const pos = points
      .map(([x, y]) => ({ x: cart.x + x, y: cart.y + y }))
      .find((a) => g.grid.fits(a.x, a.y, 1) && !g.units.some((u) => inside(a, u)))
    p.unit.x = pos?.x ?? cart.x
    p.unit.y = pos?.y ?? cart.y
    p.riding = undefined
    riders.splice(riders.indexOf(id), 1)
    if (!p.death) g.units.push(p.unit)
  }
}

export function cartOrder(g: Game, p: Player, cart: Entity, key: string, dest?: Point) {
  if (cart.kind !== 'Cart' || !cart.passengers || cart.hp <= 0 || p.unit.kind !== 'Gnome') return
  if (key === 'exit' && p.riding === cart.id) return disembark(g, cart, p.id)
  if (key === 'board') {
    if (p.riding) return
    if (gap(p.unit, cart) > 0) g.order(p, cart, 'Boarding', cart.id)
    else if (!boardCart(g, cart, p)) p.tell('Cart full', g.t)
    return
  }
  if (cart.owner !== p.id) return
  if (key === 'load') {
    const n = cart.passengers.length
    for (const other of g.players) if (other.bot || other === p) boardCart(g, cart, other)
    if (n === cart.passengers.length) p.tell(TEXT.game.bringCart, g.t)
  }
  if (key === 'unload') disembark(g, cart)
  if (key === 'stop') g.patrol.delete(cart.id)
  if (key === 'drive' && dest) g.patrol.set(cart.id, g.grid.path(cart, { ...dest, size: 1 }).path)
  if (key === 'jump' && dest) {
    if ((cart.jumpAt ?? 0) > g.t) return p.tell('Jump is recharging', g.t)
    if (
      distance(cart, dest) > jump.range ||
      !g.grid.fits(dest.x, dest.y, 1) ||
      g.units.some((u) => inside(dest, u))
    )
      return p.tell('Choose open ground within ' + jump.range + ' tiles', g.t)
    g.patrol.delete(cart.id)
    cart.x = dest.x
    cart.y = dest.y
    cart.jumpAt = g.t + jump.cooldown
  }
}

export function drive(g: Game, cart: Entity) {
  const path = g.patrol.get(cart.id)
  if (path?.length && g.canAdvance(cart, path[0], 4)) {
    const next = path.shift()!
    if (!g.grid.blockedStep(cart, next)) Object.assign(cart, next)
    else g.patrol.delete(cart.id)
  }
  for (const id of cart.passengers ?? []) {
    const u = g.players[id].unit
    u.x = cart.x
    u.y = cart.y
  }
}
