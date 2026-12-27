import { hunter, distance, mid, gap, inside, type Entity, type Point } from '../shared/model.ts'
import { buildings, gear, start } from '../shared/balance.ts'
import type { Game, Player } from './game.ts'

export function think(g: Game, p: Player) {
  const u = p.unit,
    t = g.t
  const move = (pos: Point) => g.command(p, { action: 'move', x: pos.x, y: pos.y })
  const target = (a: Entity) => {
    if (p.order?.target !== a.id) g.command(p, { action: 'target', id: a.id })
  }
  const spell = (key: string, id?: number) => g.command(p, { action: 'spell', key, id })
  // Solo allies use Standard. A shared room has one difficulty for all bots.
  const difficulty =
    !g.multiplayer && p.hunter === g.players[g.me].hunter && !g.players[g.me].bot ? 'Standard' : g.difficulty
  const hard = difficulty === 'Veteran',
    easy = difficulty === 'Relaxed'
  if (u.kind === 'Shade') {
    const towers = g.units.filter((a) => a.kind === 'Tower')
    const visible = g.visible(p, g.rav.unit)
    const threat = visible ? g.rav.unit : u
    const tower = towers.sort((a, b) => distance(a, threat) - distance(b, threat))[0]
    const anchor = tower ?? g.units.find((a) => a.kind === 'Warden')
    if (!anchor) return
    if (visible && distance(u, g.rav.unit) < 6) {
      if (visible) spell('Hex', g.rav.unit.id)
      if (tower) spell('Surge', tower.id)
      if (u.hp < 20) spell('Veil')
    }
    if (distance(u, anchor) > 3 && !p.order) {
      if (distance(u, anchor) > 12) spell('Haste')
      move(anchor)
    }
    return
  }
  if (p.hunter) {
    const thrall = u.kind === 'Thrall'
    const sight = g.sight(p)
    const enemies = g.units.filter(
      (a) => !hunter(a) && a.hp > 0 && a.kind !== 'Barrier' && g.visible(p, a, sight),
    )
    const score = (a: Entity) =>
      gap(a, u) + (a.kind === 'Warden' ? -14 : a.kind === 'Tower' ? -2 : a.kind === 'Shade' ? 6 : 0)
    const victim = enemies.sort((a, b) => score(a) - score(b))[0]
    if (g.atDen(p) && (!victim || gap(victim, u) > 3)) {
      p.retreat = false
      const plan = ['Blade', 'Heart', 'Gloves', 'Armour', 'Blade', 'Blade']
      const next = plan[p.items.length]
      if (next && p.gold >= 100) {
        const budget = Math.max(100, p.gold * (next === 'Blade' && p.items.length === 0 ? 0.85 : 0.6))
        const item = gear[next].findLast((i) => !i.c && i.g <= budget)!
        g.command(p, { action: 'buy', key: next, tier: item.level })
      } else if (!next) {
        const cheapest = p.items
          .filter((i) => i.level < 8 && i.g <= p.gold)
          .sort(
            (a, b) => (a.name === 'Blade' ? a.g : a.g * 0.65) - (b.name === 'Blade' ? b.g : b.g * 0.65),
          )[0]
        if (cheapest && cheapest.g <= p.gold) {
          g.command(p, { action: 'sellItem', tier: p.items.indexOf(cheapest) + 1 })
          g.command(p, { action: 'buy', key: cheapest.name, tier: cheapest.level + 1 })
        }
      }
      p.raidGold = p.earned
      if (u.hp < u.max * 0.98 || (p.gold >= 100 && p.items.length < 6)) {
        p.order = undefined
        return
      }
    } else if (
      !p.retreat &&
      u.hp < u.max * (hard ? 0.44 : easy ? 0.18 : 0.32) &&
      (p.retreats < 2 || (p.retreats < 4 && p.earned - p.raidGold > 500))
    ) {
      p.retreat = true
      p.retreats++
    }
    if (p.retreat) {
      if ((p.cooldown.Recall || 0) <= t) spell('Recall')
      else {
        if (!thrall) spell('Prowl')
        if (p.order?.action !== 'Moving' || distance(p.order.goal, g.den()) > 1) move(g.den())
      }
      return
    }
    if (victim) {
      p.lastSeen = { x: victim.x, y: victim.y }
      if (!thrall && !easy && gap(u, victim) < 4 && u.hidden <= t && (hard || p.retreats > 0 || t > 160))
        spell('Silent Claws')
      target(victim)
      return
    }
    if (!thrall && p.gold >= 500 && p.earned - p.raidGold >= 300 && !g.atDen(p) && !easy) {
      p.retreat = true
      return
    }
    if (p.order) return
    if (p.lastSeen) {
      if (distance(u, p.lastSeen) > 2) {
        move(p.lastSeen)
        return
      }
      // Reached the last known defender position; search the nearby structures before leaving.
      p.lastSeen = undefined
    }
    if (thrall && distance(u, g.rav.unit) > 5) {
      move(g.rav.unit)
      return
    }
    if (!p.route.length) {
      // Plan a short circuit of public gates, without consulting hidden occupants.
      const remaining = [...g.w.plots]
      let from: Point = u
      while (remaining.length) {
        const priority = (a: (typeof remaining)[number]) => distance(a.gate, from) + (a.gold ? 0 : 20)
        remaining.sort((a, b) => priority(a) - priority(b))
        const j = remaining.length > 1 && g.random() < (easy ? 0.7 : 0.22) ? 1 : 0
        const plot = remaining.splice(j, 1)[0]
        p.route.push(p.scout ? plot.home : plot.stand)
        from = plot.gate
      }
      for (let i = 0; i < 2; i++)
        p.route.push({ x: Math.floor(g.random() * g.w.w), y: Math.floor(g.random() * g.w.h) })
    }
    p.scout++
    const goal = p.route.shift()!
    if (!easy && !thrall && distance(u, goal) > 18 && u.hidden <= t) spell('Prowl')
    move(goal)
    return
  }
  const site = p.plot
  const own = g.own(p)
  const find = (kind: string) => own.find((a) => a.kind === kind)
  const wall = find('Wall'),
    hearth = find('Hearth'),
    towers = own.filter((a) => a.kind === 'Tower'),
    market = find('Market')
  if (
    !hearth &&
    !wall &&
    g.units.some((a) => a.owner !== p.id && a.kind === 'Hearth' && distance(a, site.home) < 6)
  ) {
    p.plot =
      g.w.plots.find((plot) => !g.units.some((a) => a.kind === 'Hearth' && distance(a, plot.home) < 6)) ??
      site
    p.order = undefined
    return
  }
  if (distance(u, site.stand) > 0 && !hearth) {
    if (!p.order) move(site.stand)
    return
  }
  const build = (key: string, pt: Point) => {
    const spec = buildings[key][0]
    if (p.gold < spec.g) return
    const box = { ...pt, size: spec.size }
    if (distance(mid(u), mid(box)) > 8 || inside(u, box)) {
      // Approach the nearest reachable construction position, never the footprint itself.
      const route = g.grid.path(u, box, true).path
      const step = route.find((v) => !inside(v, box) && distance(mid({ ...v, size: 1 }), mid(box)) <= 7.9)
      if (step) move(step)
      else if (inside(u, box)) move(site.stand)
      return
    }
    g.command(p, { action: 'build', key, ...pt })
    if (key === 'Market' && g.own(p, key).length) move(site.stand)
  }
  if (!hearth) return build('Hearth', site.home)
  if (!wall && p.gold >= 4 && g.free({ ...site.gate, size: 2 })) return build('Wall', site.gate)
  if (!towers.length && p.gold >= 16) return build('Tower', site.towers[0])
  if (wall && wall.hp < wall.max && (!easy || wall.hp < wall.max * 0.6)) {
    target(wall)
  }
  // Hold Snare until the hunter is visible and close enough for a realistic hit.
  // This gives the defender a chance to protect a gate or tower without tracking
  // the hunter while fogged or spending casts on guesses.
  if (
    !easy &&
    t >= start &&
    p.spells.includes('Snare') &&
    !u.cast &&
    (p.cooldown.Snare ?? 0) <= t &&
    g.visible(p, g.rav.unit) &&
    distance(mid(g.rav.unit), mid(u)) <= 6
  ) {
    g.command(p, { action: 'spell', key: 'Snare', x: Math.floor(g.rav.unit.x), y: Math.floor(g.rav.unit.y) })
  }
  if (
    !easy &&
    t >= start &&
    p.spells.includes('Blink') &&
    (p.cooldown.Blink ?? 0) <= t &&
    !u.cast &&
    g.visible(p, g.rav.unit) &&
    distance(mid(g.rav.unit), mid(u)) <= 4.5 &&
    u.hp < u.max * 0.9
  ) {
    const threat = mid(g.rav.unit), candidates: Point[] = []
    for (let y = Math.max(0, Math.floor(u.y) - 8); y <= Math.min(g.w.h - u.size, Math.floor(u.y) + 8); y++)
      for (let x = Math.max(0, Math.floor(u.x) - 8); x <= Math.min(g.w.w - u.size, Math.floor(u.x) + 8); x++) {
        const destination = { x, y, size: u.size }
        if (g.grid.fits(x, y, u.size) && distance(mid(u), mid(destination)) <= 8 && distance(mid(destination), threat) > 5)
          candidates.push({ x, y })
      }
    candidates.sort((a, b) =>
      distance(mid({ ...b, size: u.size }), threat) - distance(mid({ ...a, size: u.size }), threat) ||
      distance(a, site.home) - distance(b, site.home),
    )
    const destination = candidates[0]
    if (destination) g.command(p, { action: 'spell', key: 'Blink', ...destination })
  }
  function up(a: Entity | undefined, n: number) {
    if (!a || a.level >= n) return false
    if (!a.finish) g.command(p, { action: 'upgrade', id: a.id })
    return true
  }
  if (!easy && (hard || p.tactic < 0.55 || (wall && wall.hp < wall.max))) {
    if (up(wall, 4)) return
  }
  if (!easy && g.players.length === 2 && (p.tactic < 0.5 || hard) && wall && wall.level >= 4) {
    if (up(hearth, 2)) return
    if (up(hearth, 3)) return
    if (!market) return build('Market', site.market)
    if (up(hearth, 4) || up(wall, 6) || up(hearth, 5) || up(market, 2) || up(towers[0], 6)) return
    if (towers.length < 2) return build('Tower', site.towers[1])
    if (up(towers[1], 4)) return
  }
  if (up(towers[0], 2) || up(hearth, 2) || up(wall, 4) || up(hearth, 3)) return
  if (!market) {
    return build('Market', site.market)
  }
  if (easy && t < 250) return
  if (hard && towers.length < 2) return build('Tower', site.towers[1])
  if (up(towers[0], 4) || up(hearth, 4) || up(wall, 6) || up(hearth, 5)) return
  if (towers.length < 2) return build('Tower', site.towers[1])
  if (
    up(towers[1], 4) ||
    up(market, 2) ||
    up(towers[0], 6) ||
    up(towers[1], 6) ||
    up(wall, 9) ||
    up(market, 3)
  )
    return
  if (p.crystal < (hearth!.level < 7 ? 64 : 256) && p.gold >= g.price)
    g.command(p, { action: 'trade', key: 'buy', id: market.id })
  if (up(hearth, 7) || up(towers[0], 9) || up(towers[1], 9) || up(wall, 12)) return
}
