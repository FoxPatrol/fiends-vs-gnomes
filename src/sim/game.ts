import {
  start,
  type SpellKey,
  isSpell,
  isBuilding,
  gnomeHP,
  fiendHP,
  spirits,
  passiveIncome,
  market,
  drops,
  hz,
} from '../shared/balance.ts'
import {
  type Kind,
  type Winner,
  type Point,
  type Box,
  type World,
  type Config,
  type Command,
  type RawCommand,
  type Entity,
  type Drop,
  type Rubble,
  type CombatEvent,
  type BuildingHit,
  type Shot,
  type Snapshot,
  mid,
  overlaps,
  pitSpawn,
  atShop,
  atWell,
  inside,
  legalGround,
  hunter,
  isRole,
  structure,
  trainer,
} from '../shared/model.ts'
import type { Difficulty } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'
import {
  BOT_HOUND_CHANCE,
  EVENT_SECONDS,
  HIT_SECONDS,
  MAX_QUEUE,
  PRACTICE_FUNDS,
  PRACTICE_RICH,
  THINK_SECONDS,
} from './consts.ts'
import { Grid } from './map.ts'
import { think } from './bots.ts'
import { disembark, isCartOrder, cartOrder } from './transport.ts'
import { roleOf, entity, type Patrol, Player } from './player.ts'
import { followOrder, landing, sendTo, sendMole } from './movement.ts'
import { startCast, finishCast } from './spells.ts'
import { give, shop, build, manage, makeCart, pickUp } from './economy.ts'
import { stepShots, heal, acquire } from './combat.ts'
import { stepUnits } from './units.ts'
import { defeat, revive } from './afterlife.ts'
import { visible, snapshot } from './view.ts'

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
  bodies: { unit: Entity; t: number }[] = []
  digs: { unit: Entity; t: number; witnesses: number[] }[] = []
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
      if (i) {
        Object.assign(u, landing(this, u, u))
        this.units.push(u)
      }
    }
    for (let i = 0; i < drops.perGnome * c.gnomes; i++) {
      const x = Math.floor(this.random() * w.w),
        y = Math.floor(this.random() * w.h)
      if (w.rows[y][x] === '.') this.drops.push({ x, y, value: drops.value, cache: false })
    }
  }
  event(kind: CombatEvent['kind'], pos: Point, text: string, entityId?: number, to?: CombatEvent['to']) {
    this.events.push({ id: this.nextEvent++, t: this.t, x: pos.x, y: pos.y, text, kind, entityId, to })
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
      if (tool === 'Hound' && this.hounds >= spirits.maxHounds) return player.tell(TEXT.game.houndSlotsFull, this.t)
      if (!player.death) defeat(this, player, false)
      revive(this, player, tool, true)
    } else if (tool === 'cart' && player.unit.kind === 'Gnome' && player.active && !player.riding) {
      makeCart(this, player, player.unit, 1, true)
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
    return pitSpawn(this.w.pit)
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
  free(b: Box) {
    return legalGround(this.w, b) && ![...this.units, ...this.rubble].some((u) => overlaps(u, b))
  }
  order(p: Player, goal: Box, action = 'Moving', target?: number, queue: Box[] = [], sweep?: Box) {
    p.unit.repairing = undefined
    p.order = { goal, action, target, path: [], version: -1, queue, sweep }
  }
  command(p: Player, c: Command) {
    // Read as raw: the network can send any field for any action, so each check below stays.
    const raw: RawCommand = c
    if (this.winner) return
    if (raw.ids) {
      // The per-id copy is one id with no ids, which the strict type can't say from here.
      for (const id of new Set(raw.ids)) this.command(p, { ...raw, id, ids: undefined } as Command)
      return
    }
    if (raw.action === 'revive' && p.waiting) {
      const role = raw.key ?? ''
      if (isRole(role)) revive(this, p, role)
      return
    }
    if (!p.active || (!p.id && this.t < start)) return
    const { action, key = '', tier = 1 } = raw,
      t = this.t,
      u = p.unit
    const pos = { x: raw.x ?? -1, y: raw.y ?? -1 }
    const valid =
      Number.isInteger(pos.x) &&
      Number.isInteger(pos.y) &&
      pos.x >= 0 &&
      pos.y >= 0 &&
      pos.x < this.w.w &&
      pos.y < this.w.h
    const obj = this.byId(raw.id)
    const fail = (msg: string) => p.tell(msg, t)
    if (!Number.isInteger(tier) || tier < 1 || tier > 18) return
    if (action === 'cart' && obj)
      return isCartOrder(key) ? cartOrder(this, p, obj, key, valid ? pos : undefined) : undefined
    if (p.riding) return fail(TEXT.game.leaveCart)
    if (action === 'give') return give(this, p, raw.id, key, tier)
    if (action === 'stop') {
      p.order = undefined
      u.motion = undefined
      return
    }
    if (action === 'move' && valid) {
      const goal = { ...pos, size: u.size }
      // Only a move has an end to queue behind: a repair goes on until another order.
      if (raw.queue !== true || !p.order || (p.order.action !== 'Moving' && !p.order.sweep))
        this.order(p, goal, 'Moving', undefined, [], raw.attack === true && p.hunter ? goal : undefined)
      else if (p.order.queue.length < MAX_QUEUE) p.order.queue.push(goal)
      else fail(TEXT.game.routeFull)
      return
    }
    if (action === 'target' && obj && visible(this, p, obj)) {
      if (p.hunter && !hunter(obj)) this.order(p, obj, 'Attacking', obj.id)
      if (u.kind === 'Gnome' && structure(obj)) this.order(p, obj, 'Repairing', obj.id)
      return
    }
    if (action === 'spell' && isSpell(key) && p.spells.includes(key))
      return startCast(this, p, key, { obj, pos, valid })
    if (u.kind === 'Spirit') return
    if (p.hunter)
      return atShop(this.w.pit, p.unit)
        ? shop(this, p, action, key, tier, atWell(this.w.pit, u))
        : fail(TEXT.game.returnPit)
    if (action === 'build' && valid && isBuilding(key)) return build(this, p, key, tier, pos, raw.id)
    if (!obj || obj.owner !== p.id) return
    if (action === 'mine' && obj.kind === 'Mole' && valid) {
      sendMole(this, obj, pos)
      return
    }
    if (action === 'send' && (obj.kind === 'Sellsword' || obj.kind === 'Builder') && valid) {
      sendTo(this, obj, pos)
      return
    }
    if (action === 'waypoint' && trainer(obj) && valid) {
      obj.waypoint = inside(pos, obj) ? undefined : pos
      return
    }
    manage(this, p, obj, action, key, tier)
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
  step() {
    if (this.winner) return
    this.tick++
    const t = this.t,
      r = this.fiend
    if (this.tick === start * hz) {
      Object.assign(r.unit, landing(this, r.unit, r.unit))
      this.units.push(r.unit)
    }
    this.rubble = this.rubble.filter((spot) => spot.until > t)
    if (this.hits.length) this.hits = this.hits.filter((hit) => t - hit.t < HIT_SECONDS)
    if (this.events.length) this.events = this.events.filter((event) => t - event.t < EVENT_SECONDS)
    if (this.digs.length) this.digs = this.digs.filter((dig) => t - dig.t < EVENT_SECONDS)
    stepShots(this)
    const repairs = new Map<Entity, number>()
    for (const p of this.players) {
      if (p.respawn && p.respawn <= t) revive(this, p, roleOf(p.unit))
      if (p.waiting && p.bot && !this.botsPaused && t >= spirits.unlock)
        this.command(p, {
          action: 'revive',
          key: this.hounds < spirits.maxHounds && this.random() < BOT_HOUND_CHANCE ? 'Hound' : 'Spirit',
        })
    }
    for (const p of this.players) {
      const u = p.unit
      p.income = 0
      p.mining = 0
      if (!p.active || p.riding || (!p.id && t < start)) continue
      if (u.cast && u.stun > t) u.cast = undefined
      if (u.cast && u.cast.end <= t) {
        const { cast } = u
        u.cast = undefined
        finishCast(this, p, cast)
      }
      if (u.cast) {
        u.repairing = undefined
        continue
      }
      if (p.hunter) p.income = passiveIncome
      heal(this, p)
      if (p.bot && !this.botsPaused && p.nextThink <= t) {
        think(this, p)
        p.nextThink = t + THINK_SECONDS
      }
      if (!p.order) {
        if (u.kind === 'Fiend') acquire(this, p)
      } else if (p.order.sweep && this.byId(p.order.target)?.kind !== 'Gnome')
        acquire(this, p, p.order.target === undefined)
      followOrder(this, p, repairs)
      pickUp(this, p)
    }
    stepUnits(this)
    for (const p of this.players) {
      if (p.waiting || p.respawn) continue
      if (p.unit.hp <= 0) defeat(this, p)
      else if (this.tick % hz === 0) {
        p.credit(p.income)
        p.crystal += p.mining
      }
    }
    for (const a of this.units) if (a.hp <= 0) this.remove(a)
    if (r.death) this.winner = 'Gnomes'
    else if (this.players.slice(1).every((p) => p.death)) this.winner = 'Fiend'
  }
  // Everything a player receives. The server sends nothing else.
  view(seat = this.me): Snapshot {
    return snapshot(this, seat)
  }
}
