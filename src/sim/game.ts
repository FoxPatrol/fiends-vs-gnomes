import { boardCart, cartOrder, disembark, drive, isCartOrder } from './transport.ts'
import {
  acquireRange,
  bootsSight,
  buildReach,
  builder,
  cooldownOf,
  crowding,
  demolishSeconds,
  drops,
  durations,
  fireDelay,
  fiendHP,
  gifts,
  gnomeSpeed,
  limits,
  market,
  pack,
  passiveIncome,
  quick,
  regen,
  repair,
  shotSpeed,
  sightRange,
  snareSpeed,
  startGold,
  surgeBoost,
  towerReveal,
  tradePrice,
  crystalPrice,
  eliminationGold,
  fiendSpeed,
  gnomeHP,
  spirits,
  carts,
  buildings,
  gear,
  hz,
  itemSlots,
  moleCap,
  moles,
  ownedSpeed,
  rebuildDelay,
  scans,
  spells,
  start,
  swords,
  type Tier,
  type Item,
  isBuilding,
  isItem,
  isSpell,
  type ItemName,
  type SpellKey,
} from '../shared/balance.ts'
import type { Difficulty } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'
import {
  hunter,
  distance,
  gap,
  heightAt,
  inside,
  isRole,
  legalGround,
  mid,
  overlaps,
  sees,
  structure,
  type Box,
  type BuildingHit,
  type CombatEvent,
  type Config,
  type Command,
  type Drop,
  type Entity,
  type Kind,
  type Plot,
  type Point,
  type Role,
  type Rubble,
  type Shot,
  type Sight,
  type Snapshot,
  type Winner,
  type World,
} from '../shared/model.ts'
import { EVENT_SECONDS, HIT_SECONDS, PRACTICE_FUNDS, PRACTICE_RICH, SHOT_LINGER } from './consts.ts'
import { Grid } from './map.ts'
import { think } from './bots.ts'
import {
  attackDamage,
  attackDelay,
  auraOf,
  crowd,
  freeTilesAround,
  immuneUntil,
  regenRate,
  seamRate,
  stat,
} from './rules.ts'

const dt = 1 / hz
// A player's unit is always one of the four roles.
const roleOf = (a: Entity): Role => (isRole(a.kind) ? a.kind : 'Gnome')
function entity(id: number, owner: number, kind: Kind, pos: Point, size: number, max: number): Entity {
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
// Where a Mole, Sellsword or Cart is sent. An adjacent goal is reached from any tile next to it.
type Patrol = { goal: Box; adjacent: boolean; path: Point[]; version: number }
export class Player {
  unit: Entity
  bot: boolean
  // The person left the room, so a bot plays on.
  left = false
  plot: Plot
  gold: number
  crystal = 0
  spells: SpellKey[]
  items: Item[] = []
  cooldown: Partial<Record<SpellKey, number>> = {}
  claws = 3
  immune = 0
  silent = 0
  attackAt = 0
  order?: Order
  // Death keeps the initial survival time even after joining a side again.
  death = 0
  riding?: number
  respawn = 0
  get hunter() {
    return hunter(this.unit)
  }
  get waiting() {
    return !!this.death && this.unit.kind === 'Gnome'
  }
  get active() {
    return this.unit.hp > 0 && !this.waiting && !this.respawn
  }
  damage = 0
  earned = 0
  income = 0
  mining = 0
  scan?: Omit<Sight, 'height'> & { end: number }
  memory = new Map<number, Entity>()
  builders: number[] = []
  notice = ''
  refused = 0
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
  constructor(u: Entity, bot: boolean, plot: Plot, abilities: SpellKey[]) {
    this.unit = u
    this.bot = bot
    this.plot = plot
    this.gold = u.owner ? startGold.Gnome : startGold.Fiend
    this.spells = abilities
  }
  get id() {
    return this.unit.owner
  }
  bonus(name: ItemName) {
    const values = this.items.filter((i) => i.name === name).map((i) => i.value)
    return ['Claw', 'Pauldron', 'Helmet'].includes(name)
      ? values.reduce((a, b) => a + b, 0)
      : Math.max(0, ...values)
  }
  get boots() {
    return this.items.find((i) => i.name === 'Boots')?.level || 0
  }
  tell(msg: string, t: number, news = false) {
    this.notice = msg
    this.until = t + 3
    if (!news) this.refused = t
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
          : TEXT.game.needCrystal,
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
  rubble: Rubble[] = []
  drops: Drop[] = []
  shots: Shot[] = []
  hits: BuildingHit[] = []
  events: CombatEvent[] = []
  me: number
  multiplayer = false
  tick = 0
  difficulty: Difficulty = 'Standard'
  price = market.price
  winner: Winner = ''
  nextId = 10
  nextEvent = 1
  speed = 1
  seed: number
  practice = false
  botsPaused = false
  fire = new Map<number, number>()
  workers = new Map<number, Point>()
  patrol = new Map<number, Patrol>()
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
    for (let i = 0; i <= c.gnomes; i++) {
      const spawn = i ? w.spawns[(i - 1) % 4] : this.pit()
      const u = entity(i, i, i ? 'Gnome' : 'Fiend', spawn, i ? 1 : 2, i ? gnomeHP : fiendHP)
      const abilities: SpellKey[] = i
        ? i === this.me
          ? [c.support, c.mobility]
          : ['Snare', 'Fleet']
        : ['Recall', 'Prowl', 'Silent Claws', 'Scan']
      this.players.push(new Player(u, i !== this.me, plots[Math.max(0, i - 1)], abilities))
      this.players[i].tactic = this.random()
      if (i) this.units.push(u)
    }
    for (let i = 0; i < drops.perGnome * c.gnomes; i++) {
      const x = Math.floor(this.random() * w.w),
        y = Math.floor(this.random() * w.h)
      if (w.rows[y][x] === '.') this.drops.push({ x, y, value: drops.value, cache: false })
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
    if (tool === 'Spirit' || tool === 'Hound') {
      if (player.unit.kind !== 'Gnome' || !this.players.some((q) => q.id && q !== player && !q.death))
        return player.tell(TEXT.game.keepGnome, this.t)
      if (tool === 'Hound' && this.hounds >= spirits.maxHounds)
        return player.tell(TEXT.game.houndSlotsFull, this.t)
      if (!player.death) this.defeat(player, false)
      this.revive(player, tool, true)
    } else if (tool === 'cart' && player.unit.kind === 'Gnome' && player.active && !player.riding) {
      this.makeCart(player, player.unit, 1, true)
    } else if (tool === 'bots') {
      this.botsPaused = !this.botsPaused
      if (this.botsPaused) for (const p of this.players) if (p.bot) p.order = undefined
    } else if (tool === 'funds' || tool === 'rich') {
      const amounts = tool === 'funds' ? PRACTICE_FUNDS : PRACTICE_RICH
      player.gold += amounts.gold
      player.crystal += !player.hunter ? amounts.crystal : amounts.hunterCrystal
    } else return
    this.practice = true
  }
  get t() {
    return this.tick / hz
  }
  get fiend() {
    return this.players[0]
  }
  pit() {
    return { x: this.w.pit.x + 5, y: this.w.pit.y + 5 }
  }
  atPit(p: Player) {
    return inside(mid(p.unit), this.w.pit)
  }
  own(p: Player, kind?: Kind) {
    return this.units.filter((u) => u.owner === p.id && (!kind || u.kind === kind))
  }
  byId(id?: number) {
    return this.units.find((u) => u.id === id && u.hp > 0)
  }
  get hounds() {
    return this.players.filter((a) => a.unit.kind === 'Hound').length
  }
  defeat(p: Player, reward = true) {
    p.order = undefined
    p.unit.hp = 0
    if (p.riding) {
      const cart = this.units.find((a) => a.id === p.riding)
      if (cart) disembark(this, cart, p.id)
    }
    for (const a of this.own(p)) this.remove(a)
    if (p.unit.kind === 'Spirit' || p.unit.kind === 'Hound') {
      p.respawn = this.t + spirits.respawn
    } else {
      p.death = Math.max(this.t, dt)
      if (p.id) {
        p.gold = p.crystal = 0
        p.builders = []
        p.spells = []
        if (this.t >= start && this.players.some((q) => q.id && !q.death && q.active) && reward) {
          const bounty = eliminationGold(this.players.length - 1)
          this.fiend.credit(bounty)
          this.event('bounty', mid(p.unit), TEXT.combat.bounty(bounty), undefined, 'fiend')
          this.fiend.tell(TEXT.game.eliminated(bounty), this.t, true)
        }
      }
    }
  }
  revive(p: Player, role: Role, practice = false) {
    if (role !== 'Spirit' && role !== 'Hound') return
    const first = p.waiting
    if (first) {
      if (this.t < spirits.unlock && !practice) return p.tell('Choose your side from 5:00', this.t)
      if (role === 'Hound' && this.hounds >= spirits.maxHounds)
        return p.tell(TEXT.game.houndSlotsTaken, this.t)
      p.spells = role === 'Hound' ? ['Recall'] : ['Hex', 'Veil', 'Surge', 'Haste']
      p.cooldown = {}
      p.gold = role === 'Hound' ? startGold.Hound : 0
      p.memory.clear()
    } else if (!p.respawn || p.respawn > this.t || role !== p.unit.kind) return
    const ally = this.players.find((q) => q.id && !q.death && q.active)
    if (!ally) return
    const spirit = role === 'Spirit'
    const spawn = this.pit()
    const max = spirit ? gnomeHP : spirits.houndHP + p.bonus('Pauldron')
    // A first-time Hound draws a random look no other Hound holds; a respawn keeps his.
    const taken = this.players.map((q) => q.unit.look)
    const free = Array.from({ length: spirits.maxHounds }, (_, i) => i).filter((i) => !taken.includes(i))
    const look = spirit ? undefined : (p.unit.look ?? free[Math.floor(this.random() * free.length)])
    p.unit = entity(p.id, p.id, role, spawn, spirit ? 1 : 2, max)
    p.unit.look = look
    if (spirit) {
      p.unit.hidden = this.t + durations.Spawn
      p.unit.stealthUntil = this.t + durations.Spawn
      p.unit.stealthKind = 'Spawn'
      p.unit.stealthStart = this.t
    }
    p.respawn = 0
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
    const dest = freeTilesAround(this, source, p.unit)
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
      if (this.t < start) areas.push({ ...mid(this.w.pit), radius: sightRange.pit, height: heightAt(this.w, mid(this.w.pit)) })
      for (const q of this.players) {
        if (!q.hunter || !q.active || (!q.id && this.t < start)) continue
        const radius =
          (this.w.w > sightRange.wideMap ? sightRange.hunterWide : sightRange.hunter) + q.bonus('Ring') + bootsSight(q.boots)
        areas.push({ ...mid(q.unit), radius, height: heightAt(this.w, mid(q.unit)) })
        if (q.scan && q.scan.end > this.t) areas.push({ ...q.scan, height: heightAt(this.w, q.scan) })
      }
      return areas
    }
    return this.units
      .filter((u) => !hunter(u) && u.hp > 0)
      .map((u) => ({
        ...mid(u),
        radius: u.kind === 'Lantern' ? sightRange.Lantern : u.kind === 'Tower' ? Math.max(sightRange.own, stat(u).range) : sightRange.own,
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
        !this.units.some((a) => a.kind === 'Lantern' && a.ready <= this.t && distance(mid(a), center) <= sightRange.detect))
    )
      return false
    return areas.some((a) => sees(this.w, a, u))
  }
  free(b: Box) {
    return legalGround(this.w, b) && ![...this.units, ...this.rubble].some((u) => overlaps(u, b))
  }
  order(p: Player, goal: Box, action = 'Moving', target?: number) {
    p.unit.repairing = undefined
    p.order = { goal, action, target, path: [], version: -1 }
  }
  command(p: Player, c: Command) {
    if (this.winner) return
    if (c.ids) {
      for (const id of new Set(c.ids)) this.command(p, { ...c, id, ids: undefined })
      return
    }
    if (c.action === 'revive' && p.waiting) {
      const role = c.key ?? ''
      if (isRole(role)) this.revive(p, role)
      return
    }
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
    if (action === 'cart' && obj)
      return isCartOrder(key) ? cartOrder(this, p, obj, key, valid ? pos : undefined) : undefined
    if (p.riding) return fail('Leave the cart first')
    if (action === 'give') {
      const friend = this.players[c.id ?? -1]
      if (!friend || friend === p || !friend.active || friend.hunter !== p.hunter || t < 10) return
      if (p.hunter ? friend.unit.kind !== 'Hound' : u.kind !== 'Gnome' || friend.unit.kind !== 'Gnome')
        return
      const amount = key === 'gold' ? gifts.gold : key === 'resource' ? (p.hunter ? gifts.hunterCrystal : gifts.crystal) : 0
      if (!amount || !p.pay({ g: key === 'gold' ? amount : 0, c: key === 'resource' ? amount : 0 }, t)) return
      if (key === 'gold') friend.gold += amount
      else friend.crystal += amount
      p.tell('Sent supplies to ' + friend.unit.kind + ' ' + friend.id, t, true)
      return
    }
    if (action === 'stop') {
      p.order = undefined
      u.motion = undefined
      return
    }
    if (action === 'move' && valid) {
      this.order(p, { ...pos, size: u.size })
      return
    }
    if (action === 'target' && obj && this.visible(p, obj)) {
      if (p.hunter && !hunter(obj)) this.order(p, obj, 'Attacking', obj.id)
      if (u.kind === 'Gnome' && structure(obj)) this.order(p, obj, 'Repairing', obj.id)
      return
    }
    if (action === 'spell' && isSpell(key) && p.spells.includes(key)) {
      if ((p.cooldown[key] || 0) > t || u.stun > t || key === 'Fleet' || u.cast) return
      const { cast, range = Infinity, radius } = spells[key]
      let cd = cooldownOf(roleOf(u), key)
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
          if (!p.claws) return fail('No charges left')
          p.claws--
          u.hidden = p.silent = t + durations['Silent Claws']
          u.stealthKind = key
          u.stealthStart = t
          break
        case 'Scan':
          if (p.boots < scans.boots) return fail('Requires tier 8 Boots')
          if (!valid) return
          return begin({ ...mid(dest), radius: scans.radius[p.boots - scans.boots] })
        case 'Hex': {
          if (t < start) return
          if (!obj || obj.id !== this.fiend.unit.id || !this.visible(p, obj) || !reach(obj))
            return fail(TEXT.game.selectFiend)
          if (this.fiend.immune > t) return fail(TEXT.game.fiendImmune)
          return begin({ ...mid(obj), target: obj.id })
        }
        case 'Snare':
          if (t < start) return
          if (!valid || !reach(dest)) return fail(TEXT.game.chooseGround(range))
          return begin({ ...mid(dest), radius })
        case 'Surge':
        case 'Ward':
          if (!obj || !obj.owner || !structure(obj) || !reach(obj)) return fail(TEXT.game.targetBuilding(range))
          return begin({ target: obj.id })
        case 'Barrier': {
          const b = { ...dest, size: 2 }
          if (!valid || !reach(b) || !this.free(b)) return fail(TEXT.game.barrierGround(range))
          return begin(pos)
        }
        case 'Rally':
          if (!obj?.owner || obj.kind !== 'Gnome' || obj === u || !reach(obj)) return fail(TEXT.game.targetGnome)
          return begin({ target: obj.id })
        default:
          // Fog comes before the ground check, or the refusal would reveal what stands in the fog.
          if (key === 'Blink' && valid && reach(dest) && !this.sight(p).some((a) => sees(this.w, a, dest)))
            return fail(TEXT.game.blinkFog)
          if (!valid || !this.grid.fits(pos.x, pos.y, 1) || !reach(dest)) return fail('Choose open ground in range')
          return begin(pos)
      }
      p.cooldown[key] = t + cd
      return
    }
    if (u.kind === 'Spirit') return
    if (p.hunter) {
      if (!this.atPit(p)) return fail(TEXT.game.returnPit)
      if (action === 'crystal' && p.pay(crystalPrice, t)) p.crystal++
      if (action === 'buy' && isItem(key)) {
        const item = gear[key][tier - 1]
        if (!item) return
        if (p.items.length >= itemSlots) return fail('Inventory full')
        if (
          p.items.some(
            (i) =>
              i.name === key &&
              (['Ring', 'Cloak', 'Boots'].includes(key) || (key === 'Pauldron' && tier >= 11 && i.level >= 11)),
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
      u.max = (p.id ? spirits.houndHP : fiendHP) + p.bonus('Pauldron')
      u.hp = action === 'buy' ? u.max : Math.min(u.hp, u.max)
      return
    }
    const has = (kind: Kind, n = 1) => this.own(p, kind).some((a) => a.ready <= t && a.level >= n)
    const allowed = (b: Tier) => {
      if (b.need && !has(...b.need)) {
        fail('Requires ' + b.need.join(' '))
        return false
      }
      return p.pay(b, t)
    }
    if (action === 'build' && valid && isBuilding(key)) {
      const b = buildings[key][key === 'Shaft' ? tier - 1 : 0]
      if (!b) return
      const box = { ...pos, size: b.size }
      if (distance(mid(box), mid(u)) > buildReach) return fail(TEXT.game.moveToBuild(buildReach))
      if (!this.free(box)) return fail(TEXT.game.blockedPit)
      if (this.own(p, key).length >= (limits[key] ?? Infinity))
        return fail(key + ' limit reached')
      if (key === 'Shaft' && !(p.builders[0] <= t)) return fail(TEXT.game.trainBurrow)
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
    if (action === 'mine' && obj.kind === 'Mole' && valid && '*$'.includes(this.w.rows[pos.y][pos.x])) {
      this.mine(obj, pos)
      return
    }
    if (action === 'send' && obj.kind === 'Sellsword' && valid) {
      this.sendTo(obj, pos)
      return
    }
    if (!isBuilding(obj.kind)) return
    const tree = buildings[obj.kind]
    if (obj.demolishAt) return fail('Demolition in progress')
    if (action === 'sell') {
      obj.demolishAt = t + demolishSeconds
      return
    }
    if (obj.ready > t || obj.finish) return fail('Construction in progress')
    if (action === 'upgrade' && obj.kind !== 'Shaft') {
      const next = tree[obj.level]
      if (next && allowed(next)) obj.finish = t + next.seconds
    }
    if (action === 'trade' && obj.kind === 'Market') {
      const lots = tier === 2 ? market.bulk : 1
      const { buy, sell } = tradePrice(this.price, lots)
      if (key === 'buy' && p.pay({ g: buy, c: 0 }, t)) {
        p.crystal += market.lot * lots
        this.price += market.step * lots
        this.event('buy', mid(obj), '+' + market.lot * lots + 'c -' + buy + 'g', undefined, 'gnomes')
      }
      if (key === 'sell' && p.pay({ g: 0, c: market.lot * lots }, t)) {
        p.gold += sell
        this.price = Math.max(market.floor, this.price - market.step * lots)
        this.event('sell', mid(obj), '-' + market.lot * lots + 'c +' + sell + 'g', undefined, 'gnomes')
      }
    }
    if (action === 'train') {
      if (obj.kind === 'Burrow' && key === 'Cart') return this.makeCart(p, obj, tier)
      if (obj.kind === 'Burrow' && key === 'Builder') {
        if (p.builders.length >= limits.Builder) return fail('Builder limit reached')
        if (p.pay({ g: builder.g, c: builder.c }, t)) p.builders.push(t + builder.seconds)
        return
      }
      const mining = key === 'Mole'
      if (mining ? obj.kind !== 'Burrow' : key !== 'Sellsword' || obj.kind !== 'Hall') return
      const b = (mining ? moles : swords)[tier - 1]
      if (!b) return
      if (
        this.own(p, mining ? 'Mole' : 'Sellsword').length >=
        (mining ? moleCap(this.own(p, 'Granary').filter((a) => a.ready <= t).length) : limits.Sellsword)
      )
        return fail(key + ' limit reached')
      const dest = mining
        ? this.w.mines
            .filter((a) => distance(a, obj) < 26)
            .sort((a, b) => distance(a, obj) - distance(b, obj))[0]
        : u
      if (!dest) return fail(TEXT.game.buildBurrow)
      if (!p.pay(b, t)) return
      // Spawn outside the training building, leaving the hero selectable.
      const spawn = freeTilesAround(this, obj, dest) || u
      const worker = entity(this.nextId++, p.id, mining ? 'Mole' : 'Sellsword', spawn, 1, b.hp)
      worker.level = tier
      this.units.push(worker)
      if (mining) this.mine(worker, dest)
    }
  }
  demolish(obj: Entity) {
    if (!isBuilding(obj.kind)) return
    const p = this.players[obj.owner],
      tree = buildings[obj.kind]
    let gold = 0,
      crystal = 0
    for (const b of tree.slice(obj.kind === 'Shaft' ? obj.level - 1 : 0, obj.level + (obj.finish ? 1 : 0))) {
      gold += b.g
      crystal += b.c
    }
    p.gold += gold
    p.crystal += crystal
    this.event('sell', mid(obj), TEXT.combat.refund(gold, crystal), undefined, 'gnomes')
    if (obj.kind === 'Mint' && obj.level > 1)
      this.drops.push({ ...mid(obj), value: 25 * 2 ** (obj.level - 2), cache: true })
    this.remove(obj)
  }
  mine(worker: Entity, dest: Point) {
    this.workers.set(worker.id, dest)
    this.sendTo(worker, dest, true)
  }
  sendTo(a: Entity, dest: Point, adjacent = false) {
    this.patrol.set(a.id, { goal: { ...dest, size: 1 }, adjacent, path: [], version: -1 })
  }
  followPatrol(a: Entity) {
    const o = this.patrol.get(a.id)
    if (!o) return
    if (o.version !== this.grid.version) {
      o.path = this.grid.path(a, o.goal, o.adjacent).path
      o.version = this.grid.version
    }
    if (!this.walk(a, o.path, ownedSpeed[a.kind] ?? 0)) this.patrol.delete(a.id)
  }
  remove(a: Entity) {
    if (a.passengers) disembark(this, a)
    a.hp = 0
    if (structure(a)) this.grid.mark(a, 0)
    this.fire.delete(a.id)
    this.patrol.delete(a.id)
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
      if (!b.hp) {
        this.rubble.push({ x: b.x, y: b.y, size: b.size, until: this.t + rebuildDelay })
        this.players[b.owner].tell(TEXT.game.destroyed(b.kind), this.t, true)
      }
    }
  }
  moveSpeed(p: Player) {
    const u = p.unit
    let speed = !p.hunter
      ? gnomeSpeed.base + (this.t < start ? gnomeSpeed.headStart : 0)
      : (p.id ? spirits.houndSpeed : fiendSpeed.base) + p.bonus('Boots')
    if (p.hunter && this.players.some((q) => q !== p && q.hunter && q.active && distance(q.unit, u) <= pack.range))
      speed *= pack.speed
    if (u.hidden > this.t && u.stealthKind === 'Prowl') speed *= fiendSpeed.prowl / fiendSpeed.base
    else if (p.spells.includes('Fleet') || (u.hidden > this.t && u.stealthKind !== 'Spawn') || (u.haste ?? 0) > this.t) speed *= p.hunter ? quick.hunter : quick.gnome
    return speed
  }
  // Slides any unit along its path at any angle, and stops early next to a target. True while it is on the way.
  walk(u: Entity, path: Point[], speed: number, target?: Entity) {
    // The true position can lie between tiles. `u.x` and `u.y` hold the nearest tile.
    const half = u.size / 2
    let at = u.motion ? { x: u.motion.x - half, y: u.motion.y - half, size: u.size } : { x: u.x, y: u.y, size: u.size }
    let left = speed * dt
    while (true) {
      // Skip every path tile that a straight line makes pointless.
      while (path.length > 1 && this.grid.clearLine(at, path[1])) path.shift()
      if (!path.length && target && gap(u, target) <= 0) return false
      const clear = path.length > 0 && this.grid.clearLine(at, path[0])
      if (!clear && at.x === u.x && at.y === u.y) return false
      // With no clear way on, line up with the tile the unit already holds. That is always safe.
      const next = clear ? path[0] : { x: u.x, y: u.y }
      const length = distance(at, next)
      u.facing = { x: (next.x - at.x) / length, y: (next.y - at.y) / length }
      if (left < length) {
        at.x += u.facing.x * left
        at.y += u.facing.y * left
        u.x = Math.round(at.x)
        u.y = Math.round(at.y)
        u.motion = { x: at.x + half, y: at.y + half }
        return true
      }
      left -= length
      at = { ...at, ...next }
      Object.assign(u, next)
      u.motion = undefined
      if (clear) path.shift()
    }
  }
  move(p: Player, repairs: Map<Entity, number>) {
    const u = p.unit,
      o = p.order,
      t = this.t
    u.repairing = undefined
    if (!o) {
      u.motion = undefined
      return
    }
    // Hold the exact spot, so the unit walks on from there.
    if (u.stun > t || u.cast) return
    let target = this.byId(o.target)
    if (
      o.target !== undefined &&
      (!target || target !== o.goal || (p.hunter && hunter(target)) || !this.visible(p, target))
    ) {
      p.order = undefined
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
    if (this.walk(u, o.path, this.moveSpeed(p), target)) return
    const step = o.path.length && this.grid.blockedStep(u, o.path[0])
    if (step) target = this.units.find((a) => structure(a) && overlaps(a, step))
    if (!target || gap(u, target) > 0) {
      p.order = undefined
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
      if (count < repair.workers && target.hp > 0) {
        u.repairing = target.hp < target.max
        target.hp = Math.min(target.max, target.hp + target.max * dt * (count ? repair.second : repair.first))
        repairs.set(target, count + 1)
      }
    } else if (p.attackAt <= t) {
      u.facing = { x: mid(target).x - mid(u).x, y: mid(target).y - mid(u).y }
      if (p.silent <= t) u.hidden = 0
      this.hurt(p, target, attackDamage(p))
      this.shots.push({ a: mid(u), b: mid(target), hunt: true, t, fiend: u.kind === 'Fiend', speed: shotSpeed })
      p.attackAt = t + attackDelay(p, u, t)
    }
  }
  step() {
    if (this.winner) return
    this.tick++
    const t = this.t,
      r = this.fiend
    if (this.tick === start * hz) this.units.push(r.unit)
    this.rubble = this.rubble.filter((spot) => spot.until > t)
    if (this.hits.length) this.hits = this.hits.filter((hit) => t - hit.t < HIT_SECONDS)
    if (this.events.length) this.events = this.events.filter((event) => t - event.t < EVENT_SECONDS)
    this.shots = this.shots.filter((s) => s.impactAt === undefined ? t - s.t < distance(s.a, s.b) / (s.speed || shotSpeed) + SHOT_LINGER : t - s.impactAt < SHOT_LINGER)
    for (const shot of this.shots.filter((s) => s.spell === 'Snare' && s.impactAt === undefined && t >= s.t + distance(s.a, s.b) / (s.speed || snareSpeed))) {
      shot.impactAt = t
      for (const target of this.units.filter((a) => hunter(a) && a.hp > 0 && distance(mid(a), shot.b) <= spells.Snare.radius!)) {
        const victim = this.players[target.owner]
        if (victim.immune > t) continue
        target.stun = t + durations.Snare
        victim.immune = immuneUntil(victim, t)
        this.event('damage', mid(target), 'Snared', target.id)
      }
    }
    const repairs = new Map<Entity, number>()
    for (const p of this.players) {
      if (p.respawn && p.respawn <= t) this.revive(p, roleOf(p.unit))
      if (p.waiting && p.bot && !this.botsPaused && t >= spirits.unlock)
        this.command(p, {
          action: 'revive',
          key: this.hounds < spirits.maxHounds && this.random() < 0.65 ? 'Hound' : 'Spirit',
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
        let { cooldown } = spells[cast.key],
          done = true
        u.cast = undefined
        if (cast.key === 'Recall') {
          Object.assign(u, this.pit())
          u.motion = undefined
          p.order = undefined
        } else if (cast.key === 'Blink' || cast.key === 'Long Blink') {
          const point = { x: cast.x ?? u.x, y: cast.y ?? u.y }
          if (this.grid.fits(point.x, point.y, u.size)) {
            Object.assign(u, point)
            u.motion = undefined
            p.order = undefined
          } else done = false
        } else if (cast.key === 'Haste') {
          u.haste = t + durations.Haste
        } else if (cast.key === 'Scan') {
          p.scan = { x: cast.x!, y: cast.y!, radius: cast.radius!, end: t + durations.Scan }
          cooldown = scans.cooldown[p.boots - scans.boots] ?? cooldown
        } else if (cast.key === 'Surge' || cast.key === 'Ward') {
          const building = this.byId(cast.target)
          if (!building) done = false
          else if (cast.key === 'Surge') building.surge = t + durations.Surge
          else building.ward = t + durations.Ward
        } else if (cast.key === 'Barrier') {
          const pos = { x: cast.x!, y: cast.y! }
          done = this.free({ ...pos, size: 2 })
          if (done) {
            const wall = entity(this.nextId++, p.id, 'Barrier', pos, 2, 1)
            wall.ward = t + durations.Barrier
            this.units.push(wall)
            this.grid.mark(wall, wall.id)
          }
        } else if (cast.key === 'Rally') {
          const friend = this.byId(cast.target)
          if (friend) {
            u.x = friend.x
            u.y = friend.y
            u.motion = undefined
            p.order = undefined
          } else done = false
        } else if (cast.key === 'Hex' || cast.key === 'Snare') {
          const aim = { x: cast.x ?? -100, y: cast.y ?? -100 }
          if (cast.key === 'Snare') {
            this.shots.push({ a: mid(u), b: aim, hunt: false, t, spell: 'Snare', speed: snareSpeed })
          } else {
            const target = this.byId(cast.target)
            if (target && target.hp > 0 && this.fiend.immune <= t && this.visible(p, target)) {
              target.hex = t + durations.Hex
              this.fiend.attackAt += Math.max(0, this.fiend.attackAt - t)
              this.fiend.immune = immuneUntil(this.fiend, t)
              this.event('damage', mid(target), 'Hexed', target.id)
            } else done = false
          }
        }
        if (done) p.cooldown[cast.key] = t + cooldown
        else p.tell(TEXT.game.castFailed(cast.key), t)
      }
      if (u.cast) {
        u.repairing = undefined
        continue
      }
      if (!p.hunter) {
        if (t - u.hit > regen.delay) {
          const before = u.hp
          u.hp = Math.min(u.max, u.hp + dt * regen.gnome)
          if (this.atPit(p) && u.hp > before) this.recordHeal(p, u, u.hp - before)
        }
      } else {
        p.income = passiveIncome
        const before = u.hp
        u.hp = Math.min(u.max, u.hp + dt * regenRate(this, p, u.max))
        if (this.atPit(p) && u.hp > before) this.recordHeal(p, u, u.hp - before)
      }
      if (p.bot && !this.botsPaused && p.nextThink <= t) {
        think(this, p)
        p.nextThink = t + 0.5
      }
      if (p.hunter && !p.order && p.unit.kind === 'Fiend') {
        const nearby = this.players.slice(1).filter((q) => q.active && q.unit.kind === 'Gnome' && this.visible(p, q.unit) && distance(mid(u), mid(q.unit)) <= acquireRange)
          .sort((a, b) => distance(mid(u), mid(a.unit)) - distance(mid(u), mid(b.unit)))[0]
        if (nearby) this.order(p, nearby.unit, 'Attacking', nearby.unit.id)
      }
      this.move(p, repairs)
      this.drops = this.drops.filter((d) => {
        if (
          u.kind !== 'Spirit' &&
          d.cache === p.hunter &&
          distance(mid(u), { x: d.x + 0.5, y: d.y + 0.5 }) < drops.reach
        ) {
          p.credit(d.value)
          return false
        }
        return true
      })
    }
    const detected =
      r.unit.hidden <= t ||
      this.units.some((a) => a.kind === 'Lantern' && a.ready <= t && distance(mid(a), mid(r.unit)) <= sightRange.detect)
    const targets = this.units.filter((a) => hunter(a) && (a !== r.unit || detected))
    const allSpirits = this.units.filter((a) => a.kind === 'Spirit' && a.hp > 0)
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
        boost = a.surge > t ? surgeBoost : 1
      this.followPatrol(a)
      if (a.kind === 'Mole') {
        if (
          !this.patrol.has(a.id) &&
          this.tick % (hz * 3) === 0 &&
          gap(a, { ...this.workers.get(a.id)!, size: 1 }) > 0
        )
          this.mine(a, this.workers.get(a.id)!)
        const mine = this.workers.get(a.id)!
        if (gap(a, { ...mine, size: 1 }) === 0)
          p.mining += b.rate * auraOf(allSpirits, a) * seamRate(this, mine)
        continue
      }
      if (b.rate) p.income += b.rate * boost * (1 - crowding.loss * crowd(this, a))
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
        if (target.owner === 0 && a.kind === 'Tower') a.revealedUntil = t + towerReveal
        this.hurt(p, target, b.dmg * (1 - crowding.loss * crowd(this, a)) * (a.kind === 'Tower' ? auraOf(allSpirits, a) : 1))
        this.shots.push({ a: mid(a), b: mid(target), hunt: false, t, speed: shotSpeed })
        if (a.kind === 'Sellsword' && !this.patrol.has(a.id))
          a.facing = { x: mid(target).x - origin.x, y: mid(target).y - origin.y }
        this.fire.set(a.id, fireDelay(a.kind, a.level))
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
    if (r.death) this.winner = 'Gnomes'
    else if (this.players.slice(1).every((p) => p.death)) this.winner = 'Fiend'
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
    // A point on a tile border, like the middle of a 2x2 building, counts for every tile it touches.
    const seen = (at: Point | Box) => {
      const box = 'size' in at ? at : { x: at.x - 0.01, y: at.y - 0.01, size: 0.02 }
      return sight.some((a) => sees(this.w, a, box))
    }
    // Text over a building shows whenever the building does, even if its middle is out of view.
    const seenOn = (at: Point, id?: number) => {
      const u = this.units.find((a) => a.id === id)
      return seen(u && structure(u) ? u : at)
    }
    const livingSpirits = this.units.filter((v) => v.kind === 'Spirit' && v.hp > 0)
    const units = this.units.filter((u) => this.visible(p, u, sight)).map((u) => {
      const { cast } = u
      // An enemy's cast shows, but never whom it targets, nor a spot out of sight.
      const a = !cast || hunter(u) === p.hunter ? u : {
        ...u,
        cast: seen({ x: cast.x ?? -1, y: cast.y ?? -1 })
          ? { ...cast, target: undefined }
          : { key: cast.key, start: cast.start, end: cast.end },
      }
      const owner = this.players[a.owner]
      if (hunter(a)) {
        return {
          ...a,
          attackDamage: attackDamage(owner),
          attackRate: 1 / attackDelay(owner, a, this.t),
          armor: owner.bonus('Armour') / 100,
          moveSpeed: this.moveSpeed(owner),
          regenRate: regenRate(this, owner, a.max),
          items: a.kind === 'Hound' ? owner.items : undefined,
        }
      }
      if (a.kind === 'Gnome' || a.kind === 'Spirit')
        return { ...a, armor: 0, moveSpeed: this.moveSpeed(owner), regenRate: this.t - a.hit > regen.delay ? regen.gnome : 0 }
      if (a.kind === 'Cart') return { ...a, armor: 0, moveSpeed: ownedSpeed.Cart }
      if (a.kind === 'Barrier') return { ...a, armor: 0 }
      const tier = stat(a)
      const boost = a.surge > this.t ? surgeBoost : 1
      const aura = auraOf(livingSpirits, a)
      if (a.kind === 'Mole') {
        const mine = this.workers.get(a.id)
        const mining = mine && gap(a, { ...mine, size: 1 }) === 0
        return { ...a, armor: 0, moveSpeed: ownedSpeed[a.kind], incomeRate: mining && mine ? tier.rate * aura * seamRate(this, mine) : 0 }
      }
      if (a.kind === 'Sellsword') {
        return { ...a, armor: 0, moveSpeed: ownedSpeed[a.kind], attackDamage: tier.dmg, attackRate: boost / fireDelay(a.kind, a.level) }
      }
      if (structure(a)) {
        const mintCrowd = a.kind === 'Mint' ? crowd(this, a) : 0
        const towerCrowd = a.kind === 'Tower' ? crowd(this, a) : 0
        return {
          ...a,
          armor: tier.armor,
          attackDamage: tier.dmg ? tier.dmg * (1 - crowding.loss * towerCrowd) * aura : undefined,
          attackRate: tier.dmg ? boost / fireDelay(a.kind, a.level) : undefined,
          incomeRate: tier.rate ? a.ready > this.t || a.demolishAt ? 0 : tier.rate * boost * (1 - crowding.loss * mintCrowd) : undefined,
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
      t: this.t,
      me: p.id,
      role: roleOf(p.unit),
      hunter: p.hunter,
      respawn: p.respawn,
      hounds: this.hounds,
      riding: p.riding,
      practice: this.practice,
      botsPaused: this.botsPaused,
      speed: this.speed,
      winner: this.winner,
      remaining: this.players.slice(1).filter((q) => !q.death).length,
      units,
      sight,
      // Gnomes always see each other's buildings, so this tells them nothing new. Hunters never build.
      rubble: p.hunter ? [] : this.rubble,
      drops: this.drops.filter((d) => seen(d)),
      hits: this.hits.filter((hit) => !p.hunter || seenOn(hit, hit.id)),
      events: this.events.filter((e) => {
        if (e.team === 'gnomes') return !p.hunter
        if (e.team === 'fiend') return p === this.fiend
        if (!seenOn(e, e.entityId)) return false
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
      fiendItems: p.id && units.some((a) => a.id === 0 && !a.ghost) ? this.fiend.items : undefined,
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
      attack: !p.hunter ? 0 : attackDamage(p),
      plot: p.id ? p.plot.id : 0,
      message: p.until > this.t ? p.notice : '',
      refused: p.refused,
      stats: this.players.map((q) => ({
        name: q.id ? q.unit.kind + ' ' + q.id : TEXT.game.fiend,
        role: roleOf(q.unit),
        look: q.unit.look,
        waiting: q.waiting || !!q.respawn,
        left: q.left,
        death: q.death,
        earned: this.winner ? q.earned : 0,
        damage: this.winner ? q.damage : 0,
      })),
    }
  }
}
