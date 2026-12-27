import { boardCart, cartOrder, disembark, drive } from './transport.ts'
import {
  eliminationGold,
  spirits,
  carts,
  buildings,
  gear,
  hz,
  motes,
  spells,
  start,
  swords,
  type Tier,
  type Item,
} from '../shared/balance.ts'
import {
  hunter,
  distance,
  gap,
  inside,
  legalGround,
  mid,
  overlaps,
  type Box,
  type BuildingHit,
  type CombatEvent,
  type Config,
  type Command,
  type Drop,
  type Entity,
  type Plot,
  type Point,
  type Shot,
  type Sight,
  type Snapshot,
  type World,
} from '../shared/model.ts'
import { Grid, heightAt } from './map.ts'
import { think } from './bots.ts'

const dt = 1 / hz
export function structure(u: Entity) {
  return !!buildings[u.kind] || u.kind === 'Barrier'
}
function stat(u: Entity) {
  return (buildings[u.kind] ?? (u.kind === 'Mote' ? motes : swords))[u.level - 1]
}
function entity(id: number, owner: number, kind: string, pos: Point, size: number, max: number): Entity {
  return {
    id,
    owner,
    kind,
    x: pos.x,
    y: pos.y,
    size,
    hp: max,
    max,
    level: 1,
    ready: 0,
    finish: 0,
    hit: -10,
    ward: 0,
    surge: 0,
    hidden: 0,
    stun: 0,
  }
}
type Order = {
  goal: Box
  target?: number
  action: string
  path: Point[]
  version: number
  lastX?: number
  lastY?: number
}
export class Player {
  unit: Entity
  bot: boolean
  plot: Plot
  gold: number
  crystal = 0
  spells: string[]
  items: Item[] = []
  cooldown: Record<string, number> = {}
  claws = 3
  immune = 0
  silent = 0
  attackAt = 0
  walk = 0
  order?: Order
  // Death keeps the initial survival time even after joining a side again.
  death = 0
  riding?: number
  respawn = 0
  get hunter() {
    return hunter(this.unit)
  }
  get waiting() {
    return !!this.death && this.unit.kind === 'Warden'
  }
  get active() {
    return this.unit.hp > 0 && !this.waiting && !this.respawn
  }
  damage = 0
  earned = 0
  income = 0
  mining = 0
  scan?: Sight & { end: number }
  memory = new Map<number, Entity>()
  builders: number[] = []
  notice = ''
  until = 0
  scout = 0
  route: Point[] = []
  tactic = 0
  raidGold = 0
  retreat = false
  nextThink = 0
  retreats = 0
  healEventAt = 0
  healEventAmount = 0
  lastSeen?: Point
  constructor(u: Entity, bot: boolean, plot: Plot, abilities: string[]) {
    this.unit = u
    this.bot = bot
    this.plot = plot
    this.gold = u.owner ? 30 : 40
    this.spells = abilities
  }
  get id() {
    return this.unit.owner
  }
  bonus(name: string) {
    const values = this.items.filter((i) => i.name === name).map((i) => i.value)
    return ['Blade', 'Heart', 'Salve'].includes(name)
      ? values.reduce((a, b) => a + b, 0)
      : Math.max(0, ...values)
  }
  get boots() {
    return this.items.find((i) => i.name === 'Boots')?.level || 0
  }
  tell(msg: string, t: number) {
    this.notice = msg
    this.until = t + 3
  }
  credit(n: number) {
    this.gold += n
    this.earned += n
  }
  pay(cost: { g: number; c: number }, t: number) {
    if (this.gold + 1e-6 < cost.g || this.crystal + 1e-6 < cost.c) {
      this.tell(
        this.gold + 1e-6 < cost.g
          ? 'Need ' + Math.ceil(cost.g - this.gold) + ' more gold'
          : 'Need more ' + (this.hunter ? 'marrow' : 'crystal'),
        t,
      )
      return false
    }
    this.gold -= cost.g
    this.crystal -= cost.c
    return true
  }
}
export class Game {
  w: World
  grid: Grid
  players: Player[] = []
  units: Entity[] = []
  drops: Drop[] = []
  shots: Shot[] = []
  hits: BuildingHit[] = []
  events: CombatEvent[] = []
  me: number
  multiplayer = false
  tick = 0
  readonly ravHP = 500
  difficulty = 'Standard'
  price = 155
  winner = ''
  nextId = 10
  nextEvent = 1
  speed = 1
  seed: number
  practice = false
  botsPaused = false
  fire = new Map<number, number>()
  workers = new Map<number, Point>()
  patrol = new Map<number, Point[]>()
  travel = new Map<number, number>()
  canAdvance(a: Entity, next: Point, ticks: number) {
    const progress = (this.travel.get(a.id) ?? 0) + 1 / ticks
    const length = distance(a, next)
    if (progress + 1e-8 < length) {
      this.travel.set(a.id, progress)
      return false
    }
    this.travel.set(a.id, Math.max(0, progress - length))
    return true
  }
  constructor(w: World, c: Config, seed = 1) {
    this.w = w
    this.grid = new Grid(w)
    this.me = c.hunt ? 0 : 1
    this.seed = seed
    this.difficulty = c.difficulty ?? 'Standard'
    const plots = [...w.plots]
    // Reserve a suggested site for the builder. Vary the first bot's opening among rich plots.
    if (c.hunt) {
      const j = Math.floor(this.random() * plots.filter((site) => site.gold).length)
      ;[plots[0], plots[j]] = [plots[j], plots[0]]
    }
    for (let i = plots.length - 1; i > 1; i--) {
      const j = 1 + Math.floor(this.random() * i)
      ;[plots[i], plots[j]] = [plots[j], plots[i]]
    }
    for (let i = 0; i <= c.wardens; i++) {
      const spawn = i ? w.spawns[(i - 1) % 4] : this.den()
      const u = entity(i, i, i ? 'Warden' : 'Ravager', spawn, i ? 1 : 2, i ? 10 : this.ravHP)
      const abilities = i
        ? i === this.me
          ? [c.support, c.mobility]
          : ['Snare', 'Fleet']
        : ['Recall', 'Prowl', 'Silent Claws', 'Scan']
      this.players.push(new Player(u, i !== this.me, plots[Math.max(0, i - 1)], abilities))
      this.players[i].tactic = this.random()
      if (i) this.units.push(u)
    }
    for (let i = 0; i < 12 * c.wardens; i++) {
      const x = Math.floor(this.random() * w.w),
        y = Math.floor(this.random() * w.h)
      if (w.rows[y][x] === '.') this.drops.push({ x, y, value: 10, cache: false })
    }
  }
  event(kind: CombatEvent['kind'], pos: Point, text: string, entityId?: number, team?: CombatEvent['team']) {
    this.events.push({ id: this.nextEvent++, t: this.t, x: pos.x, y: pos.y, text, kind, entityId, team })
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  // Solo testing controls are separate from regular player orders.
  practiceTool(tool: string) {
    const player = this.players[this.me]
    if (tool === 'Shade' || tool === 'Thrall') {
      if (player.unit.kind !== 'Warden' || !this.players.some((q) => q.id && q !== player && !q.death))
        return player.tell('Keep at least one other Warden alive', this.t)
      if (tool === 'Thrall' && this.thralls >= spirits.maxThralls)
        return player.tell('Thrall slots full', this.t)
      if (!player.death) this.defeat(player, false)
      this.revive(player, tool, true)
    } else if (tool === 'cart' && player.unit.kind === 'Warden' && player.active && !player.riding) {
      this.makeCart(player, player.unit, 1, true)
    } else if (tool === 'bots') {
      this.botsPaused = !this.botsPaused
      if (this.botsPaused) for (const p of this.players) if (p.bot) p.order = undefined
    } else if (tool === 'funds' || tool === 'rich') {
      player.gold += tool === 'funds' ? 1000 : 10_000_000
      player.crystal += !player.hunter ? (tool === 'funds' ? 100 : 3_000_000) : tool === 'funds' ? 1 : 512
    } else return
    this.practice = true
  }
  get t() {
    return this.tick / hz
  }
  get rav() {
    return this.players[0]
  }
  den() {
    return { x: this.w.den.x + 5, y: this.w.den.y + 5 }
  }
  atDen(p: Player) {
    return inside(mid(p.unit), this.w.den)
  }
  own(p: Player, kind?: string) {
    return this.units.filter((u) => u.owner === p.id && (!kind || u.kind === kind))
  }
  byId(id?: number) {
    return this.units.find((u) => u.id === id && u.hp > 0)
  }
  get thralls() {
    return this.players.filter((a) => a.unit.kind === 'Thrall').length
  }
  defeat(p: Player, reward = true) {
    p.order = undefined
    p.unit.hp = 0
    if (p.riding) {
      const cart = this.units.find((a) => a.id === p.riding)
      if (cart) disembark(this, cart, p.id)
    }
    for (const a of this.own(p)) this.remove(a)
    if (p.unit.kind === 'Shade' || p.unit.kind === 'Thrall') {
      p.respawn = this.t + spirits.respawn
    } else {
      p.death = Math.max(this.t, dt)
      if (p.id) {
        p.gold = p.crystal = 0
        p.builders = []
        p.spells = []
        if (this.t >= start && this.players.some((q) => q.id && !q.death && q.active) && reward) {
          const bounty = eliminationGold(this.players.length - 1)
          this.rav.credit(bounty)
          this.rav.tell('Warden eliminated · +' + bounty + ' gold', this.t)
        }
      }
    }
  }
  revive(p: Player, role: string, practice = false) {
    if (role !== 'Shade' && role !== 'Thrall') return
    const first = p.waiting
    if (first) {
      if (this.t < spirits.unlock && !practice) return p.tell('Choose your side from 5:00', this.t)
      if (role === 'Thrall' && this.thralls >= spirits.maxThralls)
        return p.tell('Both Thrall slots are taken', this.t)
      p.spells = role === 'Thrall' ? ['Recall'] : ['Hex', 'Veil', 'Surge', 'Haste']
      p.cooldown = {}
      p.gold = role === 'Thrall' ? 40 : 0
      p.memory.clear()
    } else if (!p.respawn || p.respawn > this.t || role !== p.unit.kind) return
    const ally = this.players.find((q) => q.id && !q.death && q.active)
    if (!ally) return
    const shade = role === 'Shade'
    const spawn = shade ? this.den() : this.den()
    const max = shade ? spirits.shadeHP : spirits.thrallHP + p.bonus('Heart')
    p.unit = entity(p.id, p.id, role, spawn, shade ? 1 : 2, max)
    if (shade) {
      p.unit.hidden = this.t + 10
      p.unit.stealthUntil = this.t + 10
      p.unit.stealthKind = 'Spawn'
      p.unit.stealthStart = this.t
    }
    p.respawn = 0
    p.walk = 0
    p.retreat = false
    p.lastSeen = undefined
    p.attackAt = 0
    p.nextThink = this.t
    this.units.push(p.unit)
  }
  makeCart(p: Player, source: Entity, tier: number, free = false) {
    const spec = carts[tier - 1]
    if (!spec) return
    if (this.own(p, 'Cart').some((a) => a.level === tier))
      return p.tell('You already have that cart size', this.t)
    const points: Point[] = []
    for (let y = source.y - 1; y <= source.y + source.size; y++)
      for (let x = source.x - 1; x <= source.x + source.size; x++)
        if (this.grid.fits(x, y, 1) && !this.units.some((a) => inside({ x, y }, a))) points.push({ x, y })
    const dest = points.sort((a, b) => distance(a, p.unit) - distance(b, p.unit))[0]
    if (!dest) return p.tell('No space for a cart', this.t)
    if (!free && !p.pay(spec, this.t)) return
    const cart = entity(this.nextId++, p.id, 'Cart', dest, 1, spec.hp)
    cart.level = tier
    cart.passengers = []
    this.units.push(cart)
  }
  sight(p: Player): Sight[] {
    if (p.hunter) {
      const areas: Sight[] = []
      if (this.t < start) areas.push({ ...mid(this.w.den), radius: 7 })
      for (const q of this.players) {
        if (!q.hunter || !q.active || (!q.id && this.t < start)) continue
        const radius =
          (this.w.w > 160 ? 16 : 9) + q.bonus('Ring') + (q.boots >= 9 ? 7 : q.boots === 8 ? 3.5 : 0)
        areas.push({ ...mid(q.unit), radius, height: heightAt(this.w, mid(q.unit)) })
        if (q.scan && q.scan.end > this.t) areas.push({ ...q.scan, height: heightAt(this.w, q.scan) })
      }
      return areas
    }
    return this.units
      .filter((u) => !hunter(u) && u.hp > 0)
      .map((u) => ({
        ...mid(u),
        radius: u.kind === 'Lantern' ? 20 : u.kind === 'Tower' ? Math.max(8, stat(u).range) : 8,
        height: heightAt(this.w, mid(u)),
      }))
  }
  visible(p: Player, u: Entity, areas = this.sight(p)) {
    if (p.hunter === hunter(u)) return true
    if (p.hunter && u.kind === 'Tower' && (u.revealedUntil ?? 0) > this.t) return true
    const center = mid(u)
    if (
      u.hidden > this.t &&
      (p.hunter ||
        !this.units.some((a) => a.kind === 'Lantern' && a.ready <= this.t && distance(mid(a), center) <= 10))
    )
      return false
    return areas.some((a) => distance(a, center) <= a.radius && (a.height ?? heightAt(this.w, a)) >= heightAt(this.w, center))
  }
  free(b: Box) {
    return legalGround(this.w, b) && !this.units.some((u) => overlaps(u, b))
  }
  order(p: Player, goal: Box, action = 'Moving', target?: number) {
    p.walk = 0
    p.unit.motion = undefined
    p.unit.repairing = undefined
    p.order = { goal, action, target, path: [], version: -1 }
  }
  command(p: Player, c: Command) {
    if (this.winner) return
    if (c.action === 'revive' && p.waiting) return this.revive(p, c.key ?? '')
    if (!p.active || (!p.id && this.t < start)) return
    const { action, key = '', tier = 1 } = c,
      t = this.t,
      u = p.unit
    const pos = { x: c.x ?? -1, y: c.y ?? -1 }
    const valid =
      Number.isInteger(pos.x) &&
      Number.isInteger(pos.y) &&
      pos.x >= 0 &&
      pos.y >= 0 &&
      pos.x < this.w.w &&
      pos.y < this.w.h
    const obj = this.byId(c.id)
    const fail = (msg: string) => p.tell(msg, t)
    if (!Number.isInteger(tier) || tier < 1 || tier > 18) return
    if (action === 'cart' && obj) return cartOrder(this, p, obj, key, valid ? pos : undefined)
    if (p.riding) return fail('Leave the cart first')
    if (action === 'give') {
      const friend = this.players[c.id ?? -1]
      if (!friend || friend === p || !friend.active || friend.hunter !== p.hunter || t < 10) return
      if (p.hunter ? friend.unit.kind !== 'Thrall' : u.kind !== 'Warden' || friend.unit.kind !== 'Warden')
        return
      const amount = key === 'gold' ? 100 : key === 'resource' ? (p.hunter ? 1 : 10) : 0
      if (!amount || !p.pay({ g: key === 'gold' ? amount : 0, c: key === 'resource' ? amount : 0 }, t)) return
      if (key === 'gold') friend.gold += amount
      else friend.crystal += amount
      p.tell('Sent supplies to ' + friend.unit.kind + ' ' + friend.id, t)
      return
    }
    if (action === 'stop') {
      p.order = undefined
      p.walk = 0
      u.motion = undefined
      return
    }
    if (action === 'move' && valid) {
      this.order(p, { ...pos, size: u.size })
      return
    }
    if (action === 'target' && obj && this.visible(p, obj)) {
      if (p.hunter && !hunter(obj)) this.order(p, obj, 'Attacking', obj.id)
      if (u.kind === 'Warden' && structure(obj)) this.order(p, obj, 'Repairing', obj.id)
      return
    }
    if (action === 'spell' && p.spells.includes(key)) {
      if ((p.cooldown[key] || 0) > t || u.stun > t || key === 'Fleet' || u.cast) return
      let cd = spells[key][0]
      const reach = (b: Box, n: number) => distance(mid(b), mid(u)) <= n
      const dest = { ...pos, size: 1 }
      switch (key) {
        case 'Recall':
          u.cast = { key, start: t, end: t + 1 }
          return
        case 'Haste':
          u.haste = t + 10
          break
        case 'Prowl':
        case 'Veil':
          if (u.kind === 'Shade') cd = 45
          u.hidden = t + 10
          u.stealthKind = key
          u.stealthStart = t
          break
        case 'Silent Claws':
          if (!p.claws) return fail('No charges left')
          p.claws--
          u.hidden = p.silent = t + 15
          u.stealthKind = key
          u.stealthStart = t
          break
        case 'Scan':
          if (p.boots < 8) return fail('Requires tier 8 Boots')
          if (!valid) return
          p.scan = { ...mid(dest), radius: [13, 14, 15, 16, 19, 22, 25][p.boots - 8], end: t + 12 }
          cd = [30, 30, 30, 30, 25, 20, 15][p.boots - 8]
          break
        case 'Hex':
        case 'Snare': {
          const r = this.rav
          if (t < start) return
          if (key === 'Hex') {
            const target = this.byId(c.id)
            if (!target || target.id !== r.unit.id || !this.visible(p, target) || !reach(target, 6))
              return fail('Select the visible Ravager within 6 tiles')
            if (r.immune > t) return fail('Ravager is immune')
            const aimed = mid(target)
            u.cast = { key, start: t, end: t + 1, target: target.id, x: aimed.x, y: aimed.y }
          } else {
            if (!valid) return fail('Choose ground within 6 tiles')
            const aimed = { x: pos.x + 0.5, y: pos.y + 0.5 }
            if (!reach({ ...aimed, size: 0 }, 6)) return fail('Choose ground within 6 tiles')
            u.cast = { key, start: t, end: t + 1, x: aimed.x, y: aimed.y }
          }
          return
        }
        case 'Surge':
        case 'Ward':
          if (!obj || !obj.owner || !structure(obj) || !reach(obj, key === 'Ward' ? 6 : 10))
            return fail('Target a nearby allied building')
          if (key === 'Surge') {
            u.cast = { key, start: t, end: t + 1, target: obj.id }
            return
          }
          obj.ward = t + 6
          break
        case 'Barrier': {
          const b = { ...dest, size: 2 }
          if (!valid || !reach(b, 6) || !this.free(b)) return fail('Needs open ground within 6 tiles')
          const wall = entity(this.nextId++, p.id, 'Barrier', pos, 2, 1)
          wall.ward = t + 6
          this.units.push(wall)
          this.grid.mark(wall, wall.id)
          break
        }
        case 'Rally':
          if (!obj?.owner || obj.kind !== 'Warden' || obj === u || !reach(obj, 40))
            return fail('Target an allied Warden within 40 tiles')
          u.x = obj.x
          u.y = obj.y
          p.order = undefined
          break
        default:
          if (!valid || !this.grid.fits(pos.x, pos.y, 1) || (key === 'Blink' && !reach(dest, 8)))
            return fail('Choose open ground in range')
          if (key === 'Blink' || key === 'Long Blink') {
            u.cast = { key, start: t, end: t + 1, x: pos.x, y: pos.y }
            return
          }
          Object.assign(u, pos)
          p.order = undefined
      }
      p.cooldown[key] = t + cd
      return
    }
    if (u.kind === 'Shade') return
    if (p.hunter) {
      if (!this.atDen(p)) return fail('Return to the Den to trade')
      if (action === 'marrow' && p.pay({ g: 64000, c: 0 }, t)) p.crystal++
      if (action === 'buy' && Object.hasOwn(gear, key)) {
        const item = gear[key][tier - 1]
        if (!item) return
        if (p.items.length >= 6) return fail('Inventory full')
        if (
          p.items.some(
            (i) =>
              i.name === key &&
              (['Ring', 'Cloak', 'Boots'].includes(key) || (key === 'Heart' && tier >= 11 && i.level >= 11)),
          )
        )
          return fail('Sell your existing ' + key + ' first')
        if (!p.pay(item, t)) return
        p.items.push(item)
      }
      if (action === 'sellItem' && tier <= p.items.length) {
        const [item] = p.items.splice(tier - 1, 1)
        p.gold += item.g
        p.crystal += item.c
      }
      u.max = (p.id ? spirits.thrallHP : this.ravHP) + p.bonus('Heart')
      u.hp = action === 'buy' ? u.max : Math.min(u.hp, u.max)
      return
    }
    const has = (kind: string, n = 1) => this.own(p, kind).some((a) => a.ready <= t && a.level >= n)
    const allowed = (b: Tier) => {
      if (b.need && !has(...b.need)) {
        fail('Requires ' + b.need.join(' '))
        return false
      }
      return p.pay(b, t)
    }
    if (action === 'build' && valid && Object.hasOwn(buildings, key)) {
      const b = buildings[key][key === 'Shaft' ? tier - 1 : 0]
      if (!b) return
      const box = { ...pos, size: b.size }
      if (distance(mid(box), mid(u)) > 8) return fail('Move within 8 tiles to build')
      if (!this.free(box)) return fail('Blocked ground or too close to the Den')
      if (this.own(p, key).length >= ({ Hearth: 1, Depot: 1, Granary: 3 }[key] ?? Infinity))
        return fail(key + ' limit reached')
      if (key === 'Shaft' && !(p.builders[0] <= t)) return fail('Train a shaft builder at the Depot')
      if (!allowed(b)) return
      const a = entity(this.nextId++, p.id, key, pos, b.size, b.hp)
      if (key === 'Shaft') {
        p.builders.shift()
        a.level = tier
      }
      a.ready = t + b.seconds
      this.units.push(a)
      this.grid.mark(a, a.id)
      return
    }
    if (!obj || obj.owner !== p.id) return
    if (action === 'mine' && obj.kind === 'Mote' && valid && '*$'.includes(this.w.rows[pos.y][pos.x])) {
      this.mine(obj, pos)
      return
    }
    if (action === 'send' && obj.kind === 'Sellsword' && valid) {
      this.patrol.set(obj.id, this.grid.path(obj, { ...pos, size: 1 }).path)
      return
    }
    if (!buildings[obj.kind]) return
    const tree = buildings[obj.kind]
    if (obj.demolishAt) return fail('Demolition in progress')
    if (action === 'sell') {
      obj.demolishAt = t + 2
      return
    }
    if (obj.ready > t || obj.finish) return fail('Construction in progress')
    if (action === 'upgrade' && obj.kind !== 'Shaft') {
      const next = tree[obj.level]
      if (next && allowed(next)) obj.finish = t + next.seconds
    }
    if (action === 'trade' && obj.kind === 'Market') {
      const lots = tier === 2 ? 20 : 1
      let buy = 0,
        sell = 0
      for (let i = 0; i < lots; i++) {
        buy += this.price + 5 * i
        sell += Math.max(20, this.price - 10 - 5 * i)
      }
      if (key === 'buy' && p.pay({ g: buy, c: 0 }, t)) {
        p.crystal += 10 * lots
        this.price += 5 * lots
        this.event('buy', mid(obj), '+' + 10 * lots + 'c -' + buy + 'g', undefined, 'wardens')
      }
      if (key === 'sell' && p.pay({ g: 0, c: 10 * lots }, t)) {
        p.gold += sell
        this.price = Math.max(30, this.price - 5 * lots)
        this.event('sell', mid(obj), '-' + 10 * lots + 'c +' + sell + 'g', undefined, 'wardens')
      }
    }
    if (action === 'train') {
      if (obj.kind === 'Depot' && key === 'Cart') return this.makeCart(p, obj, tier)
      if (obj.kind === 'Depot' && key === 'Builder') {
        if (p.builders.length >= 5) return fail('Builder limit reached')
        if (p.pay({ g: 0, c: 1 }, t)) p.builders.push(t + 5)
        return
      }
      const mining = key === 'Mote'
      if (mining ? obj.kind !== 'Depot' : key !== 'Sellsword' || obj.kind !== 'Hall') return
      const b = (mining ? motes : swords)[tier - 1]
      if (!b) return
      if (
        this.own(p, key).length >=
        (mining ? 15 + 5 * this.own(p, 'Granary').filter((a) => a.ready <= t).length : 10)
      )
        return fail(key + ' limit reached')
      const dest = mining
        ? this.w.mines
            .filter((a) => distance(a, obj) < 26)
            .sort((a, b) => distance(a, obj) - distance(b, obj))[0]
        : u
      if (!dest) return fail('Build a Depot closer to crystals')
      if (!p.pay(b, t)) return
      // Spawn outside the training building, leaving the hero selectable.
      const spawns: Point[] = []
      for (let y = obj.y - 1; y <= obj.y + obj.size; y++)
        for (let x = obj.x - 1; x <= obj.x + obj.size; x++) {
          if (this.grid.fits(x, y, 1) && !this.units.some((a) => inside({ x, y }, a))) spawns.push({ x, y })
        }
      const spawn = spawns.sort((a, b) => distance(a, dest) - distance(b, dest))[0] || u
      const worker = entity(this.nextId++, p.id, key, spawn, 1, b.hp)
      worker.level = tier
      this.units.push(worker)
      if (mining) this.mine(worker, dest)
    }
  }
  demolish(obj: Entity) {
    const p = this.players[obj.owner],
      tree = buildings[obj.kind]
    for (const b of tree.slice(obj.kind === 'Shaft' ? obj.level - 1 : 0, obj.level + (obj.finish ? 1 : 0))) {
      p.gold += b.g
      p.crystal += b.c
    }
    if (obj.kind === 'Hearth' && obj.level > 1)
      this.drops.push({ ...mid(obj), value: 25 * 2 ** (obj.level - 2), cache: true })
    this.remove(obj)
  }
  mine(worker: Entity, dest: Point) {
    this.workers.set(worker.id, dest)
    this.patrol.set(worker.id, this.grid.path(worker, { ...dest, size: 1 }, true).path)
  }
  remove(a: Entity) {
    if (a.passengers) disembark(this, a)
    a.hp = 0
    if (structure(a)) this.grid.mark(a, 0)
    this.fire.delete(a.id)
    this.patrol.delete(a.id)
    this.travel.delete(a.id)
    this.workers.delete(a.id)
    this.units = this.units.filter((b) => b !== a)
  }
  hurt(p: Player, b: Entity, damage: number) {
    if (b.ward > this.t || b.hp <= 0) return
    const armor = hunter(b)
      ? this.players[b.owner].bonus('Armour') / 100
      : b.kind === 'Wall'
        ? stat(b).armor
        : 0
    const loss = Math.min(b.hp, damage * (1 - armor))
    b.hp -= loss
    b.hit = this.t
    p.damage += loss
    if (loss > 0) this.event('damage', mid(b), '-' + Math.ceil(loss), b.id)
    if (structure(b)) {
      if (loss > 0 && p.hunter)
        this.hits.push({
          ...mid(b),
          id: b.id,
          t: this.t,
          amount: loss,
          lift: b.size * 0.43 + (b.kind === 'Tower' ? 1.72 : 1.04),
        })
      p.credit(loss)
      const owner = this.players[b.owner]
      owner.tell(b.kind + (b.hp ? ' under attack!' : ' destroyed!'), this.t)
    }
  }
  moveSpeed(p: Player) {
    const u = p.unit
    let speed = !p.hunter
      ? 3 + (this.t < start ? 2 : 0)
      : (p.id ? 3.5 : this.w.w > 160 ? 5 : 3.75) + p.bonus('Boots')
    if (p.hunter && this.players.some((q) => q !== p && q.hunter && q.active && distance(q.unit, u) <= 6))
      speed *= 1.1
    if (p.spells.includes('Fleet') || u.hidden > this.t || (u.haste ?? 0) > this.t) speed *= p.hunter ? 1.2 : 1.5
    return speed
  }
  move(p: Player, repairs: Map<Entity, number>) {
    const u = p.unit,
      o = p.order,
      t = this.t
    u.repairing = undefined
    if (!o || u.stun > t || u.cast) {
      u.motion = undefined
      return
    }
    let target = this.byId(o.target)
    if (
      o.target !== undefined &&
      (!target || target !== o.goal || (p.hunter && hunter(target)) || !this.visible(p, target))
    ) {
      p.order = undefined
      p.walk = 0
      u.motion = undefined
      return
    }
    const dest = target ?? o.goal
    if (o.version !== this.grid.version || o.lastX === undefined || o.lastY === undefined || distance(dest, { x: o.lastX, y: o.lastY }) >= 1) {
      const route = this.grid.path(u, dest, !!target)
      // If a wall seals the destination, follow the unobstructed route up to the breach.
      o.path = route.score && p.hunter ? this.grid.path(u, dest, !!target, true).path : route.path
      o.version = this.grid.version
      o.lastX = dest.x
      o.lastY = dest.y
    }
    const next = o.path[0]
      if (next) {
      const step = this.grid.blockedStep(u, next)
      if (step) {
        target = this.units.find((a) => structure(a) && overlaps(a, step))
        u.motion = undefined
      } else {
        p.walk += this.moveSpeed(p) * dt
        u.facing = { x: next.x - u.x, y: next.y - u.y }
        const length = distance(u, next)
        if (p.walk >= length) {
          p.walk -= length
          Object.assign(u, o.path.shift())
          u.motion = undefined
        } else {
          const progress = p.walk / length
          u.motion = { x: u.x + u.size / 2 + (next.x - u.x) * progress, y: u.y + u.size / 2 + (next.y - u.y) * progress }
        }
        return
      }
    }
    if (!target || gap(u, target) > 0) {
      p.order = undefined
      p.walk = 0
      u.motion = undefined
      return
    }
    if (o.action === 'Boarding') {
      p.order = undefined
      if (!boardCart(this, target, p)) p.tell('Unable to board', t)
      return
    }
    if (!p.hunter) {
      if (target.ready > t) return
      u.facing = { x: mid(target).x - mid(u).x, y: mid(target).y - mid(u).y }
      const count = repairs.get(target) || 0
      if (count < 2 && target.hp > 0) {
        u.repairing = target.hp < target.max
        target.hp = Math.min(target.max, target.hp + target.max * dt * (count ? 0.0125 : 0.025))
        repairs.set(target, count + 1)
      }
    } else if (p.attackAt <= t) {
      u.facing = { x: mid(target).x - mid(u).x, y: mid(target).y - mid(u).y }
      if (p.silent <= t) u.hidden = 0
      this.hurt(p, target, 5 + p.bonus('Blade'))
      this.shots.push({ a: mid(u), b: mid(target), hunt: true, t, ravager: u.kind === 'Ravager', speed: 20 })
      const delay = 1.5 / (1 + p.bonus('Gloves') / 100)
      p.attackAt = t + delay + Math.min(delay, Math.max(0, ((u.hex ?? 0) - t) / 2))
    }
  }
  step() {
    if (this.winner) return
    this.tick++
    const t = this.t,
      r = this.rav
    if (this.tick === start * hz) this.units.push(r.unit)
    if (this.hits.length) this.hits = this.hits.filter((hit) => t - hit.t < 0.8)
    this.shots = this.shots.filter((s) => s.impactAt === undefined ? t - s.t < distance(s.a, s.b) / (s.speed || 20) + 0.15 : t - s.impactAt < 0.15)
    for (const shot of this.shots.filter((s) => s.spell === 'Snare' && s.impactAt === undefined && t >= s.t + distance(s.a, s.b) / (s.speed || 10))) {
      shot.impactAt = t
      for (const target of this.units.filter((a) => hunter(a) && a.hp > 0 && distance(mid(a), shot.b) <= 2)) {
        const victim = this.players[target.owner]
        if (victim.immune > t) continue
        target.stun = t + 4
        victim.immune = t + 6 + Math.max(0, victim.boots - 1) * 0.5 + victim.bonus('Cloak')
        this.event('damage', mid(target), 'Snared', target.id)
      }
    }
    const repairs = new Map<Entity, number>()
    for (const p of this.players) {
      if (p.respawn && p.respawn <= t) this.revive(p, p.unit.kind)
      if (p.waiting && p.bot && !this.botsPaused && t >= spirits.unlock)
        this.command(p, {
          action: 'revive',
          key: this.thralls < spirits.maxThralls && this.random() < 0.65 ? 'Thrall' : 'Shade',
        })
    }
    for (const p of this.players) {
      const u = p.unit
      p.income = 0
      p.mining = 0
      if (!p.active || p.riding || (!p.id && t < start)) continue
      if (u.cast && u.stun > t) u.cast = undefined
      if (u.cast && u.cast.end <= t) {
        const cast = u.cast
        u.cast = undefined
        if (cast.key === 'Recall') {
          Object.assign(u, this.den())
          p.order = undefined
        } else if (cast.key === 'Blink' || cast.key === 'Long Blink') {
          const point = { x: cast.x ?? u.x, y: cast.y ?? u.y }
          if (this.grid.fits(point.x, point.y, u.size)) {
            Object.assign(u, point)
            u.motion = undefined
            p.order = undefined
          }
        } else if (cast.key === 'Surge') {
          const building = this.byId(cast.target)
          if (building && building.owner !== 0 && structure(building)) building.surge = t + 4
        } else if (cast.key === 'Hex' || cast.key === 'Snare') {
          const aim = { x: cast.x ?? -100, y: cast.y ?? -100 }
          if (cast.key === 'Snare') {
            this.shots.push({ a: mid(u), b: aim, hunt: false, t, spell: 'Snare', speed: 10 })
          } else {
            const target = this.byId(cast.target)
            if (target && target.hp > 0 && this.rav.immune <= t && this.visible(p, target)) {
              target.hex = t + 6
              this.rav.attackAt += Math.max(0, this.rav.attackAt - t)
              this.rav.immune = t + 6 + Math.max(0, this.rav.boots - 1) * 0.5 + this.rav.bonus('Cloak')
              this.event('damage', mid(target), 'Hexed', target.id)
            }
          }
        }
        p.cooldown[cast.key] = t + spells[cast.key][0]
      }
      if (u.cast) {
        u.repairing = undefined
        continue
      }
      if (!p.hunter) {
        if (t - u.hit > 5) {
          const before = u.hp
          u.hp = Math.min(u.max, u.hp + dt)
          if (this.atDen(p) && u.hp > before) this.recordHeal(p, u, u.hp - before)
        }
      } else {
        p.income = 1
        const before = u.hp
        u.hp = Math.min(u.max, u.hp + dt * (p.bonus('Salve') + (this.atDen(p) ? u.max * 0.1 : 0)))
        if (this.atDen(p) && u.hp > before) this.recordHeal(p, u, u.hp - before)
      }
      if (p.bot && !this.botsPaused && p.nextThink <= t) {
        think(this, p)
        p.nextThink = t + 0.5
      }
      if (p.hunter && !p.order && p.unit.kind === 'Ravager') {
        const nearby = this.players.slice(1).filter((q) => q.active && q.unit.kind === 'Warden' && this.visible(p, q.unit) && distance(mid(u), mid(q.unit)) <= 12)
          .sort((a, b) => distance(mid(u), mid(a.unit)) - distance(mid(u), mid(b.unit)))[0]
        if (nearby) this.order(p, nearby.unit, 'Attacking', nearby.unit.id)
      }
      this.move(p, repairs)
      this.drops = this.drops.filter((d) => {
        if (
          u.kind !== 'Shade' &&
          d.cache === p.hunter &&
          distance(mid(u), { x: d.x + 0.5, y: d.y + 0.5 }) < 1.6
        ) {
          p.credit(d.value)
          return false
        }
        return true
      })
    }
    const detected =
      r.unit.hidden <= t ||
      this.units.some((a) => a.kind === 'Lantern' && a.ready <= t && distance(mid(a), mid(r.unit)) <= 10)
    const targets = this.units.filter((a) => hunter(a) && (a !== r.unit || detected))
    const shades = this.units.filter((a) => a.kind === 'Shade' && a.hp > 0)
    const aura = (a: Entity) => (shades.some((v) => distance(mid(a), mid(v)) <= spirits.aura) ? 1.1 : 1)
    for (const a of this.units) {
      if (a.hp <= 0 || a.id === a.owner) continue
      if (a.demolishAt) {
        if (t >= a.demolishAt) this.demolish(a)
        continue
      }
      if (a.ready > t) continue
      if (a.kind === 'Cart') {
        drive(this, a)
        continue
      }
      if (a.kind === 'Barrier') {
        if (a.ward <= t) a.hp = 0
        continue
      }

      const p = this.players[a.owner]
      if (a.finish && a.finish <= t) {
        a.level++
        a.finish = 0
        const hp = stat(a).hp
        a.hp += hp - a.max
        a.max = hp
      }
      const b = stat(a),
        boost = a.surge > t ? 1.5 : 1
      const path = this.patrol.get(a.id)
      if (path?.length && this.canAdvance(a, path[0], 6)) {
        const step = path[0]
        if (!this.grid.blockedStep(a, step)) Object.assign(a, path.shift())
        else if (a.kind === 'Mote') this.mine(a, this.workers.get(a.id)!)
        else this.patrol.delete(a.id)
      }
      if (a.kind === 'Mote') {
        if (
          !path?.length &&
          this.tick % (hz * 3) === 0 &&
          gap(a, { ...this.workers.get(a.id)!, size: 1 }) > 0
        )
          this.mine(a, this.workers.get(a.id)!)
        const mine = this.workers.get(a.id)!
        if (gap(a, { ...mine, size: 1 }) === 0)
          p.mining += b.rate * aura(a) * (this.w.rows[mine.y][mine.x] === '$' ? 2 : 1)
        continue
      }
      if (b.rate) {
        const crowd =
          a.kind === 'Hearth'
            ? this.units.filter(
                (v) => v.kind === 'Hearth' && v.owner !== a.owner && distance(mid(v), mid(a)) <= 12,
              ).length
            : 0
        p.income += b.rate * boost * (1 - 0.05 * crowd)
      }
      if (b.dmg && !a.finish && t >= start) {
        const left = (this.fire.get(a.id) ?? 0) - dt * boost
        if (left > 1e-8) {
          this.fire.set(a.id, left)
          continue
        }
        this.fire.delete(a.id)
        const origin = mid(a)
        const target = targets
          .filter((v) => v.hp > 0 && distance(origin, mid(v)) <= b.range)
          .sort((v, w) => distance(mid(v), origin) - distance(mid(w), origin))[0]
        if (!target) continue
        if (target.owner === 0 && a.kind === 'Tower') a.revealedUntil = t + 2
        const crowd =
          a.kind === 'Tower'
            ? this.players.filter((q) => q.id && q !== p && !q.death && distance(mid(q.unit), mid(a)) <= 12)
                .length
            : 0
        this.hurt(p, target, b.dmg * (1 - 0.05 * crowd) * (a.kind === 'Tower' ? aura(a) : 1))
        this.shots.push({ a: mid(a), b: mid(target), hunt: false, t, speed: 20 })
        this.fire.set(a.id, a.level >= (a.kind === 'Tower' ? 13 : 10) ? 0.2 : 1)
      }
    }
    for (const p of this.players) {
      if (p.waiting || p.respawn) continue
      if (p.unit.hp <= 0) this.defeat(p)
      else if (this.tick % hz === 0) {
        p.credit(p.income)
        p.crystal += p.mining
      }
    }
    for (const a of this.units) if (a.hp <= 0) this.remove(a)
    if (r.death) this.winner = 'Wardens'
    else if (this.players.slice(1).every((p) => p.death)) this.winner = 'Ravager'
  }
  recordHeal(p: Player, u: Entity, amount: number) {
    p.healEventAmount += amount
    if (this.t - p.healEventAt >= 0.5) {
      if (p.healEventAmount >= 0.5) this.event('heal', mid(u), '+' + Math.round(p.healEventAmount), u.id)
      p.healEventAmount = 0
      p.healEventAt = this.t
    }
  }
  view(seat = this.me): Snapshot {
    const p = this.players[seat],
      sight = this.sight(p)
    const seen = (pt: Point) => sight.some((a) => distance(a, pt) <= a.radius && (a.height ?? heightAt(this.w, a)) >= heightAt(this.w, pt))
    const units = this.units.filter((u) => this.visible(p, u, sight)).map((a) => {
      const owner = this.players[a.owner]
      if (hunter(a)) {
        const delay = 1.5 / (1 + owner.bonus('Gloves') / 100)
        const hexDelay = Math.min(delay, Math.max(0, ((a.hex ?? 0) - this.t) / 2))
        return {
          ...a,
          attackDamage: 5 + owner.bonus('Blade'),
          attackRate: 1 / (delay + hexDelay),
          armor: owner.bonus('Armour') / 100,
          moveSpeed: this.moveSpeed(owner),
          regenRate: owner.bonus('Salve') + (this.atDen(owner) ? a.max * 0.1 : 0),
        }
      }
      if (a.kind === 'Warden' || a.kind === 'Shade')
        return { ...a, armor: 0, moveSpeed: this.moveSpeed(owner), regenRate: this.t - a.hit > 5 ? 1 : 0 }
      if (a.kind === 'Cart') return { ...a, armor: 0, moveSpeed: hz / 4 }
      if (a.kind === 'Barrier') return { ...a, armor: 0 }
      const tier = stat(a)
      const boost = a.surge > this.t ? 1.5 : 1
      const aura = this.units.some((v) => v.kind === 'Shade' && v.hp > 0 && distance(mid(v), mid(a)) <= spirits.aura) ? 1.1 : 1
      if (a.kind === 'Mote') {
        const mine = this.workers.get(a.id)
        const mining = mine && gap(a, { ...mine, size: 1 }) === 0
        const rich = mine && this.w.rows[mine.y][mine.x] === '$'
        return { ...a, armor: 0, moveSpeed: hz / 6, incomeRate: mining ? tier.rate * aura * (rich ? 2 : 1) : 0 }
      }
      if (a.kind === 'Sellsword') {
        return { ...a, armor: 0, moveSpeed: hz / 6, attackDamage: tier.dmg, attackRate: boost / (a.level >= 10 ? 0.2 : 1) }
      }
      if (structure(a)) {
        const hearthCrowd = a.kind === 'Hearth' ? this.units.filter((v) => v.kind === 'Hearth' && v.owner !== a.owner && distance(mid(v), mid(a)) <= 12).length : 0
        const towerCrowd = a.kind === 'Tower' ? this.players.filter((q) => q.id && q !== owner && !q.death && distance(mid(q.unit), mid(a)) <= 12).length : 0
        return {
          ...a,
          armor: tier.armor,
          attackDamage: tier.dmg ? tier.dmg * (1 - 0.05 * towerCrowd) * aura : undefined,
          attackRate: tier.dmg ? boost / (a.level >= 13 ? 0.2 : 1) : undefined,
          incomeRate: tier.rate ? a.ready > this.t || a.demolishAt ? 0 : tier.rate * boost * (1 - 0.05 * hearthCrowd) : undefined,
          incomePenalty: 0.05 * hearthCrowd,
        }
      }
      return a
    })
    if (p.hunter) {
      for (const [id, a] of p.memory) if (seen(mid(a))) p.memory.delete(id)
      for (const a of units) if (structure(a)) p.memory.set(a.id, { ...a, ghost: true })
      const current = new Set(units.map((a) => a.id))
      for (const a of p.memory.values()) if (!seen(mid(a)) && !current.has(a.id)) units.push(a)
    }
    return {
      t: this.t,
      me: p.id,
      role: p.unit.kind,
      hunter: p.hunter,
      respawn: p.respawn,
      thralls: this.thralls,
      riding: p.riding,
      practice: this.practice,
      botsPaused: this.botsPaused,
      speed: this.speed,
      winner: this.winner,
      remaining: this.players.slice(1).filter((q) => !q.death).length,
      units,
      sight,
      drops: this.drops.filter((d) => seen(d)),
      hits: this.hits.filter((hit) => !p.hunter || seen(hit)),
      events: this.events.filter((e) => {
        if (this.t - e.t >= 2) return false
        if (e.team === 'wardens') return !p.hunter
        if (e.team === 'hunters') return p.hunter
        if (!seen(e)) return false
        const target = e.entityId === undefined ? undefined : this.units.find((a) => a.id === e.entityId) ?? this.players.find((a) => a.id === e.entityId)?.unit
        return !target || this.visible(p, target, sight)
      }),
      shots: this.shots.filter(
        (s) =>
          (seen(s.a) || seen(s.b)) &&
          (!s.hunt || p.hunter || units.some((a) => hunter(a) && distance(mid(a), s.a) < 2)),
      ),
      gold: p.gold,
      crystal: p.crystal,
      income: p.income,
      mining: p.mining,
      price: this.price,
      items: p.items,
      ravagerItems: !p.hunter && units.some((a) => a.id === 0 && !a.ghost) ? this.rav.items : undefined,
      claws: p.claws,
      builders: p.builders.filter((time) => time <= this.t).length,
      damage: p.damage,
      earned: p.earned,
      spells: p.spells,
      cooldown: p.cooldown,
      order: p.order?.action || 'Idle',
      goal:
        p.order && (p.order.target === undefined || units.some((a) => a.id === p.order!.target && !a.ghost))
          ? mid(p.order.goal)
          : undefined,
      attack: !p.hunter ? 0 : 5 + p.bonus('Blade'),
      plot: p.id ? p.plot.id : 0,
      message: p.until > this.t ? p.notice : '',
      stats: this.players.map((q) => ({
        name: q.id ? q.unit.kind + ' ' + q.id : 'Ravager',
        death: q.death,
        earned: this.winner ? q.earned : 0,
        damage: this.winner ? q.damage : 0,
      })),
    }
  }
}
