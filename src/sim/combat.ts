import {
  rebuildDelay,
  spells,
  durations,
  shotSpeed,
  snareSpeed,
  regen,
  crowding,
  fireDelay,
  acquireRange,
  attackReach,
  towerReveal,
} from '../shared/balance.ts'
import { atWell, type Entity, mid, distance, hunter, structure } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { dt, HEAL_TEXT_MIN, HEAL_TEXT_SECONDS, HIT_LIFT, SHOT_LINGER } from './consts.ts'
import { stat, crowd, auraOf, regenRate, immuneUntil } from './rules.ts'
import type { Player } from './player.ts'
import { visible } from './view.ts'
import type { Game } from './game.ts'

export function hurt(g: Game, p: Player, b: Entity, damage: number) {
  if (b.ward > g.t || b.hp <= 0) return
  const armor = hunter(b) ? g.players[b.owner].bonus('Armour') / 100 : b.kind === 'Wall' ? stat(b).armor : 0
  const loss = Math.min(b.hp, damage * (1 - armor))
  b.hp -= loss
  b.hit = g.t
  p.damage += loss
  if (loss > 0) g.event('damage', mid(b), TEXT.combat.damage(Math.ceil(loss)), b.id)
  if (structure(b)) {
    if (loss > 0 && p.hunter)
      g.hits.push({
        ...mid(b),
        id: b.id,
        t: g.t,
        amount: loss,
        lift: b.size * HIT_LIFT.perSize + (b.kind === 'Tower' ? HIT_LIFT.Tower : HIT_LIFT.other),
      })
    p.credit(loss)
    if (!b.hp) {
      g.rubble.push({ x: b.x, y: b.y, size: b.size, until: g.t + rebuildDelay })
      g.players[b.owner].tell(TEXT.game.destroyed(b.kind), g.t, true)
    }
  }
}
// Drops old shots, and lands the Snares that arrive this tick.
export function stepShots(g: Game) {
  const t = g.t
  g.shots = g.shots.filter((s) =>
    s.impactAt === undefined
      ? t - s.t < distance(s.a, s.b) / (s.speed || shotSpeed) + SHOT_LINGER
      : t - s.impactAt < SHOT_LINGER,
  )
  for (const shot of g.shots.filter(
    (s) => s.spell === 'Snare' && s.impactAt === undefined && t >= s.t + distance(s.a, s.b) / (s.speed || snareSpeed),
  )) {
    shot.impactAt = t
    for (const target of g.units.filter(
      (a) => hunter(a) && a.hp > 0 && distance(mid(a), shot.b) <= spells.Snare.radius!,
    )) {
      const victim = g.players[target.owner]
      if (victim.immune > t) continue
      target.stun = t + durations.Snare
      victim.immune = immuneUntil(victim, t)
      g.event('damage', mid(target), TEXT.combat.snared, target.id)
    }
  }
}
// Heals a Gnome who was not hit lately, and a hunter by his gear and the Pit.
export function heal(g: Game, p: Player) {
  const u = p.unit
  if (!p.hunter) {
    if (g.t - u.hit > regen.delay) {
      const before = u.hp
      u.hp = Math.min(u.max, u.hp + dt * regen.gnome)
      if (g.atPit(p) && u.hp > before) recordHeal(g, p, u, u.hp - before)
    }
  } else {
    const before = u.hp
    u.hp = Math.min(u.max, u.hp + dt * regenRate(g, p, u.max))
    if (atWell(g.w.pit, u) && u.hp > before) recordHeal(g, p, u, u.hp - before)
  }
}
function recordHeal(g: Game, p: Player, u: Entity, amount: number) {
  p.healEventAmount += amount
  if (g.t - p.healEventAt >= HEAL_TEXT_SECONDS) {
    if (p.healEventAmount >= HEAL_TEXT_MIN)
      g.event('heal', mid(u), TEXT.combat.heal(Math.round(p.healEventAmount)), u.id)
    p.healEventAmount = 0
    p.healEventAt = g.t
  }
}
// Attacks the nearest Gnome he can see. An attack-move only takes what is in reach of his claws.
// With `all`, any enemy will do, but Gnomes come first.
export function acquire(g: Game, p: Player, all = false) {
  const u = p.unit,
    from = u.motion ?? mid(u),
    sweep = p.order?.sweep
  const away = (a: Entity) => {
    const center = mid(a)
    if (!sweep) return distance(from, center)
    // To the nearest edge, so a wide building counts as soon as his side touches it.
    const edge = (d: number) => Math.max(0, Math.abs(d) - a.size / 2)
    return Math.hypot(edge(center.x - from.x), edge(center.y - from.y))
  }
  const range = sweep ? attackReach(u.size) : acquireRange
  const rank = (a: Entity) => (a.kind === 'Gnome' ? 0 : range) + away(a)
  const nearby = g.units
    .filter(
      (a) =>
        a.hp > 0 &&
        (a.kind === 'Gnome' || (all && !hunter(a) && a.ward <= g.t)) &&
        away(a) <= range &&
        visible(g, p, a),
    )
    .sort((a, b) => rank(a) - rank(b))[0]
  if (nearby) g.order(p, nearby, 'Attacking', nearby.id, p.order?.queue, sweep)
}
// Reloads a Tower or Sellsword, and fires at the nearest target in range.
export function fire(g: Game, a: Entity, targets: Entity[], livingSpirits: Entity[], boost: number) {
  const b = stat(a),
    t = g.t
  const left = (g.fire.get(a.id) ?? 0) - dt * boost
  if (left > 1e-8) {
    g.fire.set(a.id, left)
    return
  }
  g.fire.delete(a.id)
  const origin = mid(a)
  const target = targets
    .filter((v) => v.hp > 0 && distance(origin, mid(v)) <= b.range)
    .sort((v, w) => distance(mid(v), origin) - distance(mid(w), origin))[0]
  if (!target) return
  if (target.owner === 0 && a.kind === 'Tower') a.revealedUntil = t + towerReveal
  hurt(
    g,
    g.players[a.owner],
    target,
    b.dmg * (1 - crowding.loss * crowd(g, a)) * (a.kind === 'Tower' ? auraOf(livingSpirits, a) : 1),
  )
  g.shots.push({ a: mid(a), b: mid(target), hunt: false, t, speed: shotSpeed })
  if (a.kind === 'Sellsword' && !g.patrol.has(a.id))
    a.facing = { x: mid(target).x - origin.x, y: mid(target).y - origin.y }
  g.fire.set(a.id, fireDelay(a.kind, a.level))
}
