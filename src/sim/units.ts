import { start, surgeBoost, crowding, sightRange, hz } from '../shared/balance.ts'
import { mid, distance, gap, hunter } from '../shared/model.ts'
import { stat, crowd, auraOf, seamRate } from './rules.ts'
import { drive } from './transport.ts'
import { MOLE_RETRY_SECONDS } from './consts.ts'
import { resumeMining, followPatrol } from './movement.ts'
import { demolish } from './economy.ts'
import { fire } from './combat.ts'
import type { Game } from './game.ts'

// One tick of everything the Gnomes own: carts, buildings, Moles and Sellswords.
export function stepUnits(g: Game) {
  const t = g.t,
    r = g.fiend
  const detected =
    r.unit.hidden <= t ||
    g.units.some((a) => a.kind === 'Lantern' && a.ready <= t && distance(mid(a), mid(r.unit)) <= sightRange.detect)
  const targets = g.units.filter((a) => hunter(a) && (a !== r.unit || detected))
  const livingSpirits = g.units.filter((a) => a.kind === 'Spirit' && a.hp > 0)
  for (const a of g.units) {
    if (a.hp <= 0 || a.id === a.owner) continue
    if (a.demolishAt) {
      if (t >= a.demolishAt) demolish(g, a)
      continue
    }
    if (a.ready > t) continue
    if (a.kind === 'Cart') {
      drive(g, a)
      continue
    }
    if (a.kind === 'Barrier') {
      if (a.ward <= t) a.hp = 0
      continue
    }
    // An Apprentice only walks: it has no stat, income or fire.
    if (a.kind === 'Builder') {
      followPatrol(g, a)
      continue
    }

    const p = g.players[a.owner]
    if (a.finish && a.finish <= t) {
      a.level++
      a.finish = 0
      const hp = stat(a).hp
      a.hp += hp - a.max
      a.max = hp
    }
    const b = stat(a),
      boost = a.surge > t ? surgeBoost : 1
    followPatrol(g, a)
    if (a.kind === 'Mole') {
      const mine = g.workers.get(a.id)
      if (!mine) continue
      const away = gap(a, { ...mine, size: 1 }) > 0
      if (away && !g.patrol.has(a.id) && g.tick % (hz * MOLE_RETRY_SECONDS) === 0) resumeMining(g, a, mine)
      if (!away) p.mining += b.rate * auraOf(livingSpirits, a) * seamRate(g, mine)
      continue
    }
    if (b.rate) p.income += b.rate * boost * (1 - crowding.loss * crowd(g, a))
    if (b.dmg && !a.finish && t >= start) fire(g, a, targets, livingSpirits, boost)
  }
}
