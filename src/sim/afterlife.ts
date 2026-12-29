import { start, durations, gnomeHP, startGold, spirits, eliminationGold } from '../shared/balance.ts'
import { type Role, mid } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { dt } from './consts.ts'
import { disembark } from './transport.ts'
import { entity, type Player } from './player.ts'
import { landing } from './movement.ts'
import type { Game } from './game.ts'

// Death, and the return as a Spirit or a Hound.
export function defeat(g: Game, p: Player, reward = true) {
  p.order = undefined
  p.unit.hp = 0
  if (p.riding) {
    const cart = g.units.find((a) => a.id === p.riding)
    if (cart) disembark(g, cart, p.id)
  }
  for (const a of g.own(p)) g.remove(a)
  if (p.unit.kind === 'Spirit' || p.unit.kind === 'Hound') {
    p.respawn = g.t + spirits.respawn
  } else {
    if (p.unit.kind === 'Gnome') g.bodies.push({ unit: p.unit, t: g.t })
    p.death = Math.max(g.t, dt)
    if (p.id) {
      p.gold = p.crystal = 0
      p.spells = []
      if (g.t >= start && g.players.some((q) => q.id && !q.death && q.active) && reward) {
        const bounty = eliminationGold(g.players.length - 1)
        g.fiend.credit(bounty)
        g.event('bounty', mid(p.unit), TEXT.combat.gold(bounty), undefined, g.fiend.id)
        g.fiend.tell(TEXT.game.eliminated(bounty), g.t, true)
      }
    }
  }
}
export function revive(g: Game, p: Player, role: Role, practice = false) {
  if (role !== 'Spirit' && role !== 'Hound') return
  const first = p.waiting
  if (first) {
    if (g.t < spirits.unlock && !practice) return p.tell(TEXT.game.chooseSide, g.t)
    if (role === 'Hound' && g.hounds >= spirits.maxHounds) return p.tell(TEXT.game.houndSlotsTaken, g.t)
    p.spells = role === 'Hound' ? ['Recall'] : ['Hex', 'Veil', 'Surge', 'Haste']
    p.cooldown = {}
    p.gold = role === 'Hound' ? startGold.Hound : 0
    p.memory.clear()
  } else if (!p.respawn || p.respawn > g.t || role !== p.unit.kind) return
  const ally = g.players.find((q) => q.id && !q.death && q.active)
  if (!ally) return
  const spirit = role === 'Spirit'
  const spawn = g.pit()
  const max = spirit ? gnomeHP : spirits.houndHP + p.bonus('Pauldron')
  // A first-time Hound draws a random look no other Hound holds; a respawn keeps his.
  const taken = g.players.map((q) => q.unit.look)
  const free = Array.from({ length: spirits.maxHounds }, (_, i) => i).filter((i) => !taken.includes(i))
  const look = spirit ? undefined : (p.unit.look ?? free[Math.floor(g.random() * free.length)])
  p.unit = entity(p.id, p.id, role, spawn, spirit ? 1 : 2, max)
  p.unit.look = look
  if (spirit) {
    p.unit.hidden = g.t + durations.Spawn
    p.unit.stealthUntil = g.t + durations.Spawn
    p.unit.stealthKind = 'Spawn'
    p.unit.stealthStart = g.t
  }
  p.respawn = 0
  p.retreat = false
  p.lastSeen = undefined
  p.attackAt = 0
  p.nextThink = g.t
  Object.assign(p.unit, landing(g, p.unit, spawn))
  g.units.push(p.unit)
}
