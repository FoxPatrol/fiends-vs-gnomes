import { carts, jump } from '../shared/balance.ts'
import { distance, gap, inside, type Entity, type Point } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import type { Game } from './game.ts'
import type { Player } from './player.ts'
import { followPatrol, sendTo } from './movement.ts'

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
  // Or the cast would finish the moment the rider leaves.
  p.unit.cast = undefined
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

// The orders a Gnome can give a cart. Any other key does nothing.
const cartOrders = ['exit', 'board', 'load', 'unload', 'stop', 'drive', 'jump'] as const
export type CartOrder = (typeof cartOrders)[number]
export const isCartOrder = (key: string): key is CartOrder => cartOrders.some((name) => name === key)

export function cartOrder(g: Game, p: Player, cart: Entity, key: CartOrder, dest?: Point) {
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
  if (key === 'stop') {
    g.patrol.delete(cart.id)
    cart.motion = undefined
  }
  if (key === 'drive' && dest) sendTo(g, cart, dest)
  if (key === 'jump' && dest) {
    if ((cart.jumpAt ?? 0) > g.t) return p.tell('Jump is recharging', g.t)
    if (
      distance(cart, dest) > jump.range ||
      !g.grid.fits(dest.x, dest.y, 1) ||
      g.units.some((u) => inside(dest, u))
    )
      return p.tell('Choose open ground within ' + jump.range + ' tiles', g.t)
    g.patrol.delete(cart.id)
    cart.motion = undefined
    cart.facing = { x: dest.x - cart.x, y: dest.y - cart.y }
    cart.x = dest.x
    cart.y = dest.y
    cart.jumpAt = g.t + jump.cooldown
  }
}

export function drive(g: Game, cart: Entity) {
  followPatrol(g, cart)
  for (const id of cart.passengers ?? []) {
    const u = g.players[id].unit
    u.x = cart.x
    u.y = cart.y
  }
}
