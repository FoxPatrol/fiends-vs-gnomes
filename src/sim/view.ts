import { start, ownedSpeed, regen, surgeBoost, crowding, sightRange, bootsSight, fireDelay } from '../shared/balance.ts'
import {
  type Point,
  type Box,
  type Entity,
  type Sight,
  type Snapshot,
  mid,
  distance,
  gap,
  heightAt,
  sees,
  hunter,
  structure,
} from '../shared/model.ts'
import { nameOf, TEXT } from '../shared/text.ts'
import { stat, crowd, auraOf, attackDamage, attackDelay, moveSpeed, regenRate, seamRate } from './rules.ts'
import { roleOf, type Player } from './player.ts'
import type { Game } from './game.ts'

// The areas a player's side can see right now.
export function sightOf(g: Game, p: Player): Sight[] {
  if (p.hunter) {
    const areas: Sight[] = []
    if (g.t < start) areas.push({ ...mid(g.w.pit), radius: sightRange.pit, height: heightAt(g.w, mid(g.w.pit)) })
    for (const q of g.players) {
      if (!q.hunter || !q.active || (!q.id && g.t < start)) continue
      const radius =
        (g.w.w > sightRange.wideMap ? sightRange.hunterWide : sightRange.hunter) + q.bonus('Ring') + bootsSight(q.boots)
      areas.push({ ...mid(q.unit), radius, height: heightAt(g.w, mid(q.unit)) })
      if (q.scan && q.scan.end > g.t) areas.push({ ...q.scan, height: heightAt(g.w, q.scan) })
    }
    return areas
  }
  return g.units
    .filter((u) => !hunter(u) && u.hp > 0)
    .map((u) => ({
      ...mid(u),
      radius:
        u.kind === 'Lantern'
          ? sightRange.Lantern
          : u.kind === 'Tower'
            ? Math.max(sightRange.own, stat(u).range)
            : sightRange.own,
      height: heightAt(g.w, mid(u)),
    }))
}
export function visible(g: Game, p: Player, u: Entity, areas = sightOf(g, p)) {
  if (p.hunter === hunter(u)) return true
  if (p.hunter && u.kind === 'Tower' && (u.revealedUntil ?? 0) > g.t) return true
  const center = mid(u)
  if (
    u.hidden > g.t &&
    (p.hunter ||
      !g.units.some((a) => a.kind === 'Lantern' && a.ready <= g.t && distance(mid(a), center) <= sightRange.detect))
  )
    return false
  return areas.some((a) => sees(g.w, a, u))
}
// Only the direction, because the full offset would give the spot away.
function toward(a: Point, b: Point) {
  const length = distance(a, b) || 1
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}
// Everything one player receives. Filter each new field here by sight, elevation, stealth and side.
export function snapshot(g: Game, seat: number): Snapshot {
  const p = g.players[seat],
    sight = sightOf(g, p)
  // A point on a tile border, like the middle of a 2x2 building, counts for every tile it touches.
  const seen = (at: Point | Box) => {
    const box = 'size' in at ? at : { x: at.x - 0.01, y: at.y - 0.01, size: 0.02 }
    return sight.some((a) => sees(g.w, a, box))
  }
  // Text over a building shows whenever the building does, even if its middle is out of view.
  const seenOn = (at: Point, id?: number) => {
    const u = g.units.find((a) => a.id === id)
    return seen(u && structure(u) ? u : at)
  }
  const livingSpirits = g.units.filter((v) => v.kind === 'Spirit' && v.hp > 0)
  const units = g.units
    .filter((u) => visible(g, p, u, sight))
    .map((u) => {
      const { cast } = u
      const spot = cast && seen({ x: cast.x ?? -1, y: cast.y ?? -1 }) ? { x: cast.x!, y: cast.y! } : undefined
      // An enemy's cast shows, but never whom it targets, nor a spot out of sight.
      // Nor the area of a spell, only the way the caster faces.
      const a =
        !cast || hunter(u) === p.hunter
          ? u
          : {
              ...u,
              facing: cast.radius && spot ? toward(mid(u), spot) : u.facing,
              cast:
                spot && !cast.radius
                  ? { ...cast, target: undefined }
                  : { key: cast.key, start: cast.start, end: cast.end },
            }
      const owner = g.players[a.owner]
      if (hunter(a)) {
        return {
          ...a,
          immuneUntil: owner.immune > g.t ? owner.immune : undefined,
          attackDamage: attackDamage(owner),
          attackRate: 1 / attackDelay(owner, a, g.t),
          armor: owner.bonus('Armour') / 100,
          moveSpeed: moveSpeed(g, owner),
          regenRate: regenRate(g, owner, a.max),
          items: a.kind === 'Hound' ? owner.items : undefined,
        }
      }
      if (a.kind === 'Gnome' || a.kind === 'Spirit')
        return {
          ...a,
          armor: 0,
          fleet: owner.spells.includes('Fleet') || undefined,
          moveSpeed: moveSpeed(g, owner),
          regenRate: g.t - a.hit > regen.delay ? regen.gnome : 0,
        }
      if (a.kind === 'Cart') return { ...a, armor: 0, moveSpeed: ownedSpeed.Cart }
      if (a.kind === 'Builder') return { ...a, armor: 0, moveSpeed: ownedSpeed.Builder }
      if (a.kind === 'Barrier') return { ...a, armor: 0 }
      const tier = stat(a)
      const boost = a.surge > g.t ? surgeBoost : 1
      const aura = auraOf(livingSpirits, a)
      if (a.kind === 'Mole') {
        const mine = g.workers.get(a.id)
        const mining = mine && gap(a, { ...mine, size: 1 }) === 0
        return {
          ...a,
          armor: 0,
          moveSpeed: ownedSpeed[a.kind],
          incomeRate: mining && mine ? tier.rate * aura * seamRate(g, mine) : 0,
        }
      }
      if (a.kind === 'Sellsword') {
        return {
          ...a,
          armor: 0,
          moveSpeed: ownedSpeed[a.kind],
          attackDamage: tier.dmg,
          attackRate: boost / fireDelay(a.kind, a.level),
        }
      }
      if (structure(a)) {
        const mintCrowd = a.kind === 'Mint' ? crowd(g, a) : 0
        const towerCrowd = a.kind === 'Tower' ? crowd(g, a) : 0
        return {
          ...a,
          waypoint: a.owner === p.id ? a.waypoint : undefined,
          armor: tier.armor,
          attackDamage: tier.dmg ? tier.dmg * (1 - crowding.loss * towerCrowd) * aura : undefined,
          attackRate: tier.dmg ? boost / fireDelay(a.kind, a.level) : undefined,
          incomeRate: tier.rate
            ? a.ready > g.t || a.demolishAt
              ? 0
              : tier.rate * boost * (1 - crowding.loss * mintCrowd)
            : undefined,
          incomePenalty: crowding.loss * mintCrowd,
        }
      }
      return a
    })
  if (p.hunter) {
    for (const [id, a] of p.memory) if (seen(a)) p.memory.delete(id)
    for (const a of units) if (structure(a)) p.memory.set(a.id, { ...a, ghost: true })
    const current = new Set(units.map((a) => a.id))
    for (const a of p.memory.values()) if (!seen(a) && !current.has(a.id)) units.push(a)
  }
  return {
    t: g.t,
    me: p.id,
    role: roleOf(p.unit),
    hunter: p.hunter,
    respawn: p.respawn,
    hounds: g.hounds,
    riding: p.riding,
    practice: g.practice,
    botsPaused: g.botsPaused,
    speed: g.speed,
    winner: g.winner,
    remaining: g.players.slice(1).filter((q) => !q.death).length,
    units,
    // Render only. Keep these out of units, combat events, targeting and item disclosure.
    silhouettes: g.units.flatMap((u) => {
      if (
        u.hidden <= g.t ||
        !u.stealthKind ||
        u.stealthKind === 'Spawn' ||
        visible(g, p, u, sight) ||
        !sight.some((area) => sees(g.w, area, u))
      )
        return []
      const { id, kind, x, y, size, stealthStart } = u
      return [{ id, kind, x, y, size, stealthStart }]
    }),
    sight,
    // Gnomes always see each other's buildings, so this tells them nothing new. Hunters never build.
    rubble: p.hunter ? [] : g.rubble,
    drops: g.drops.filter((d) => seen(d)),
    hits: g.hits.filter((hit) => !p.hunter || seenOn(hit, hit.id)),
    fiendBody: g.fiend.death && visible(g, p, g.fiend.unit, sight) ? mid(g.fiend.unit) : undefined,
    bodies: g.bodies
      .filter(({ unit }) => visible(g, p, unit, sight))
      .map(({ unit, t }) => ({ ...mid(unit), owner: unit.owner, t })),
    digs: g.digs
      .filter(({ unit, witnesses }) => witnesses.includes(p.id) && visible(g, p, unit, sight))
      .map(({ unit, t }) => ({ id: unit.id, t })),
    events: g.events.filter((e) => {
      if (e.to === 'gnomes') return !p.hunter
      if (e.to !== undefined) return e.to === p.id
      if (!seenOn(e, e.entityId)) return false
      const target =
        e.entityId === undefined
          ? undefined
          : (g.units.find((a) => a.id === e.entityId) ?? g.players.find((a) => a.id === e.entityId)?.unit)
      return !target || visible(g, p, target, sight)
    }),
    shots: g.shots.filter(
      (s) =>
        (seen(s.a) || seen(s.b)) && (!s.hunt || p.hunter || units.some((a) => hunter(a) && distance(mid(a), s.a) < 2)),
    ),
    gold: p.gold,
    crystal: p.crystal,
    income: p.income,
    mining: p.mining,
    price: g.price,
    items: p.items,
    fiendItems: p.id && units.some((a) => a.id === 0 && !a.ghost) ? g.fiend.items : undefined,
    claws: p.claws,
    damage: p.damage,
    earned: p.earned,
    spells: p.spells,
    cooldown: p.cooldown,
    order: p.order?.action || 'Idle',
    goal:
      p.order && (p.order.target === undefined || units.some((a) => a.id === p.order!.target && !a.ghost))
        ? mid(p.order.goal)
        : undefined,
    queue: p.order?.queue.map(mid) ?? [],
    attack: !p.hunter ? 0 : attackDamage(p),
    plot: p.id ? p.plot.id : 0,
    message: p.until > g.t ? p.notice : '',
    refused: p.refused,
    stats: g.players.map((q) => ({
      name: q.id ? nameOf(q.unit.kind) + ' ' + q.id : TEXT.game.fiend,
      role: roleOf(q.unit),
      look: q.unit.look,
      waiting: q.waiting || !!q.respawn,
      left: q.left,
      death: q.death,
      earned: g.winner ? q.earned : 0,
      damage: g.winner ? q.damage : 0,
    })),
  }
}
