import { type SpellKey, type ItemName, type OwnedItem, startGold } from '../shared/balance.ts'
import {
  type Role,
  type Kind,
  type Point,
  type Box,
  type Plot,
  type Entity,
  type Sight,
  hunter,
  isRole,
} from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'

// A player's unit is always one of the four roles.
export const roleOf = (a: Entity): Role => (isRole(a.kind) ? a.kind : 'Gnome')
export function entity(id: number, owner: number, kind: Kind, pos: Point, size: number, max: number): Entity {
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
  // The path breaks through walls.
  breach?: boolean
  // Earliest time to look again for a way around other units.
  detourAt?: number
  // When other units brought it to a halt.
  blockedAt?: number
  // Where to walk once this move ends.
  queue: Box[]
  // Where an attack-move leads. It stays while the hunter fights on the way.
  sweep?: Box
}
// Where a Mole, Sellsword or Cart is sent. An adjacent goal is reached from any tile next to it.
export type Patrol = {
  goal: Box
  adjacent: boolean
  path: Point[]
  version: number
  detourAt?: number
  blockedAt?: number
}
export class Player {
  unit: Entity
  bot: boolean
  // The person left the room, so a bot plays on.
  left = false
  plot: Plot
  gold: number
  crystal = 0
  spells: SpellKey[]
  items: OwnedItem[] = []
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
    return ['Claw', 'Pauldron', 'Helmet'].includes(name) ? values.reduce((a, b) => a + b, 0) : Math.max(0, ...values)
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
        this.gold + 1e-6 < cost.g ? 'Need ' + Math.ceil(cost.g - this.gold) + ' more gold' : TEXT.game.needCrystal,
        t,
      )
      return false
    }
    this.gold -= cost.g
    this.crystal -= cost.c
    return true
  }
}
