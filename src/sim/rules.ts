import { distance, inside, mid, type Entity, type Point } from '../shared/model.ts'
import { attack, buildings, crowding, immunity, isBuilding, moles, regen, richSeam, spirits, swords } from '../shared/balance.ts'
import type { Game, Player } from './game.ts'

// Maths shared by step (what happens) and view (what a player sees), so the two cannot drift apart.
export function stat(u: Entity) {
  return (isBuilding(u.kind) ? buildings[u.kind] : u.kind === 'Mole' ? moles : swords)[u.level - 1]
}

// Other owners' Mints near a Mint, or other living Gnomes near a Tower. Both cut output.
export function crowd(g: Game, a: Entity) {
  if (a.kind === 'Mint')
    return g.units.filter((v) => v.kind === 'Mint' && v.owner !== a.owner && distance(mid(v), mid(a)) <= crowding.range).length
  if (a.kind === 'Tower') {
    const owner = g.players[a.owner]
    return g.players.filter((q) => q.id && q !== owner && !q.death && distance(mid(q.unit), mid(a)) <= crowding.range).length
  }
  return 0
}

// Output multiplier from living Spirits. list is the Spirits of this tick.
export function auraOf(list: Entity[], a: Entity) {
  return list.some((v) => distance(mid(a), mid(v)) <= spirits.aura) ? spirits.auraBonus : 1
}

export function attackDamage(p: Player) {
  return attack.damage + p.bonus('Claw')
}

// Seconds between a hunter's blows: Bracers shortens the delay, Hex adds back part of it.
export function attackDelay(p: Player, u: Entity, t: number) {
  const delay = attack.delay / (1 + p.bonus('Bracers') / 100)
  return delay + Math.min(delay, Math.max(0, ((u.hex ?? 0) - t) / 2))
}

// Hunter HP per second: Helmet, plus a share of max HP at the Pit. max is the unit's max HP.
export function regenRate(g: Game, p: Player, max: number) {
  return p.bonus('Helmet') + (g.atPit(p) ? max * regen.pit : 0)
}

// Time a hunter is immune to a Snare or Hex until. Boots and Cloak add to it.
export function immuneUntil(p: Player, t: number) {
  return t + immunity.base + Math.max(0, p.boots - 1) * immunity.perBoots + p.bonus('Cloak')
}

// Output multiplier for a mine: a rich seam ('$') doubles it.
export function seamRate(g: Game, mine: Point) {
  return g.w.rows[mine.y][mine.x] === '$' ? richSeam : 1
}

// Nearest free tile next to a box, measured from near. undefined when the box has no free ring.
export function freeTilesAround(g: Game, box: Entity, near: Point): Point | undefined {
  const points: Point[] = []
  for (let y = box.y - 1; y <= box.y + box.size; y++)
    for (let x = box.x - 1; x <= box.x + box.size; x++)
      if (g.grid.fits(x, y, 1) && !g.units.some((a) => inside({ x, y }, a))) points.push({ x, y })
  return points.sort((a, b) => distance(a, near) - distance(b, near))[0]
}
