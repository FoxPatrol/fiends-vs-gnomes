import { start, type SpellKey, spells, scans, durations, cooldownOf, snareSpeed } from '../shared/balance.ts'
import { type Point, type Box, type Entity, mid, distance, sees, structure } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { immuneUntil } from './rules.ts'
import { roleOf, entity, type Player } from './player.ts'
import { sightOf, visible } from './view.ts'
import { landing } from './movement.ts'
import type { Game } from './game.ts'

// What an order points at: the unit it names, and the tile, when that tile is on the map.
type Aim = { obj?: Entity; pos: Point; valid: boolean }
// Starts a cast, or does what an instant spell does.
export function startCast(g: Game, p: Player, key: SpellKey, { obj, pos, valid }: Aim) {
  const t = g.t,
    u = p.unit
  const fail = (msg: string) => p.tell(msg, t)
  if ((p.cooldown[key] || 0) > t || u.stun > t || key === 'Fleet' || u.cast) return
  const { cast, range = Infinity, radius } = spells[key]
  const reach = (b: Box) => distance(mid(b), mid(u)) <= range
  const begin = (aim: Partial<NonNullable<Entity['cast']>> = {}) => {
    u.cast = { key, start: t, end: t + cast, ...aim }
  }
  const dest = { ...pos, size: 1 }
  switch (key) {
    case 'Recall':
    case 'Haste':
      return begin()
    case 'Prowl':
    case 'Veil':
      u.hidden = t + durations[key]
      u.stealthKind = key
      u.stealthStart = t
      break
    case 'Silent Claws':
      if (!p.claws) return fail(TEXT.game.noCharges)
      p.claws--
      u.hidden = p.silent = t + durations['Silent Claws']
      u.stealthKind = key
      u.stealthStart = t
      break
    case 'Scan':
      if (p.boots < scans.boots) return fail(TEXT.game.needBoots(scans.boots))
      if (!valid) return
      return begin({ ...mid(dest), radius: scans.radius[p.boots - scans.boots] })
    case 'Hex': {
      if (t < start) return
      if (!obj || obj.id !== g.fiend.unit.id || !visible(g, p, obj) || !reach(obj)) return fail(TEXT.game.selectFiend)
      if (g.fiend.immune > t) return fail(TEXT.game.fiendImmune)
      return begin({ ...mid(obj), target: obj.id })
    }
    case 'Snare':
      if (t < start) return
      if (!valid || !reach(dest)) return fail(TEXT.game.chooseGround(range))
      return begin({ ...mid(dest), radius })
    case 'Surge':
    case 'Ward':
      if (!obj?.owner || !structure(obj) || !reach(obj)) return fail(TEXT.game.targetBuilding(range))
      return begin({ target: obj.id })
    case 'Barrier': {
      const b = { ...dest, size: 2 }
      if (!valid || !reach(b) || !g.free(b)) return fail(TEXT.game.barrierGround(range))
      return begin(pos)
    }
    case 'Rally':
      if (!obj?.owner || obj.kind !== 'Gnome' || obj === u || !reach(obj)) return fail(TEXT.game.targetGnome)
      return begin({ target: obj.id })
    default:
      // Fog comes before the ground check, or the refusal would reveal what stands in the fog.
      if (key === 'Blink' && valid && reach(dest) && !sightOf(g, p).some((a) => sees(g.w, a, dest)))
        return fail(TEXT.game.blinkFog)
      if (!valid || !g.grid.fits(pos.x, pos.y, 1) || !reach(dest)) return fail(TEXT.game.openGroundInRange)
      return begin(pos)
  }
  p.cooldown[key] = t + cooldownOf(roleOf(u), key)
}
// Does what the cast was for. One that lost its target or ground costs no cooldown.
export function finishCast(g: Game, p: Player, cast: NonNullable<Entity['cast']>) {
  const t = g.t,
    u = p.unit
  let { cooldown } = spells[cast.key],
    done = true
  if (cast.key === 'Recall') {
    Object.assign(u, landing(g, u, g.pit()))
    u.motion = undefined
    p.order = undefined
  } else if (cast.key === 'Blink' || cast.key === 'Long Blink') {
    const point = { x: cast.x ?? u.x, y: cast.y ?? u.y }
    if (g.grid.fits(point.x, point.y, u.size)) {
      Object.assign(u, landing(g, u, point))
      u.motion = undefined
      p.order = undefined
    } else done = false
  } else if (cast.key === 'Haste') {
    u.haste = t + durations.Haste
  } else if (cast.key === 'Scan') {
    p.scan = { x: cast.x!, y: cast.y!, radius: cast.radius!, end: t + durations.Scan }
    cooldown = scans.cooldown[p.boots - scans.boots] ?? cooldown
  } else if (cast.key === 'Surge' || cast.key === 'Ward') {
    const building = g.byId(cast.target)
    if (!building) done = false
    else if (cast.key === 'Surge') building.surge = t + durations.Surge
    else building.ward = t + durations.Ward
  } else if (cast.key === 'Barrier') {
    const pos = { x: cast.x!, y: cast.y! }
    done = g.free({ ...pos, size: 2 })
    if (done) {
      const wall = entity(g.nextId++, p.id, 'Barrier', pos, 2, 1)
      wall.ward = t + durations.Barrier
      g.units.push(wall)
      g.grid.mark(wall, wall.id)
    }
  } else if (cast.key === 'Rally') {
    const friend = g.byId(cast.target)
    if (friend) {
      Object.assign(u, landing(g, u, friend))
      u.motion = undefined
      p.order = undefined
    } else done = false
  } else if (cast.key === 'Hex' || cast.key === 'Snare') {
    const aim = { x: cast.x ?? -100, y: cast.y ?? -100 }
    if (cast.key === 'Snare') {
      g.shots.push({ a: mid(u), b: aim, hunt: false, t, spell: 'Snare', speed: snareSpeed })
    } else {
      const target = g.byId(cast.target)
      if (target && target.hp > 0 && g.fiend.immune <= t && visible(g, p, target)) {
        target.hex = t + durations.Hex
        g.fiend.attackAt += Math.max(0, g.fiend.attackAt - t)
        g.fiend.immune = immuneUntil(g.fiend, t)
        g.event('damage', mid(target), TEXT.combat.hexed, target.id)
      } else done = false
    }
  }
  if (done) {
    if (cast.key === 'Blink' || cast.key === 'Long Blink' || cast.key === 'Rally' || cast.key === 'Recall')
      u.arrival = { key: cast.key, t }
    p.cooldown[cast.key] = t + cooldown
  } else p.tell(TEXT.game.castFailed(cast.key), t)
}
