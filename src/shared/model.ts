import { isBuilding, type BuildingKind, type ItemName, type OwnedItem, type SpellKey } from './balance.ts'
import type { Difficulty } from './rooms.ts'
export type Role = 'Fiend' | 'Gnome' | 'Hound' | 'Spirit'
export type Kind = Role | 'Mole' | 'Sellsword' | 'Cart' | 'Barrier' | BuildingKind
export type Stealth = 'Prowl' | 'Silent Claws' | 'Veil' | 'Spawn'
export type Winner = '' | 'Gnomes' | 'Fiend'
// Every command the server accepts. Each one must also be handled in Game.command.
export const actions = [
  'give',
  'move',
  'stop',
  'target',
  'spell',
  'build',
  'sell',
  'upgrade',
  'trade',
  'buy',
  'sellItem',
  'crystal',
  'train',
  'send',
  'mine',
  'cart',
  'revive',
] as const
export type Action = (typeof actions)[number]
export type Point = { x: number; y: number }
export type Box = Point & { size: number }
export type Plot = {
  id: number
  gold: boolean
  gate: Point
  stand: Point
  door: Point
  outward: Point
  home: Point
  towers: Point[]
  market: Point
}
export type World = {
  name: string
  rows: string[]
  heights: string[]
  w: number
  h: number
  pit: Box
  plots: Plot[]
  spawns: Point[]
  mines: Point[]
}
export type Config = {
  difficulty?: Difficulty
  map: number
  gnomes: number
  hunt: boolean
  support: SpellKey
  mobility: SpellKey
}
// The orders a Gnome can give a cart. Any other key does nothing.
export const cartOrders = ['exit', 'board', 'load', 'unload', 'stop', 'drive', 'jump'] as const
export type CartOrder = (typeof cartOrders)[number]
type Units = { id: number; ids?: undefined } | { ids: number[]; id?: undefined }
type Tiered = { tier?: number }
// What each action carries. A new action fails to compile until it has a line here.
export type Fields = {
  give: { id: number; key: 'gold' | 'resource' } & Tiered
  // With `queue`, the point goes behind the moves already ordered.
  move: Point & { queue?: boolean }
  stop: object
  target: { id: number }
  spell: { key: SpellKey; id?: number } & Partial<Point>
  build: { key: BuildingKind } & Point & Tiered
  sell: Units
  upgrade: Units
  trade: { id: number; key: 'buy' | 'sell' } & Tiered
  buy: { key: ItemName } & Tiered
  sellItem: { tier: number }
  crystal: Tiered
  train: { id: number; key: 'Mole' | 'Sellsword' | 'Cart' | 'Builder' } & Tiered
  send: Units & Point
  mine: Units & Point
  cart: Units & { key: CartOrder } & Partial<Point>
  revive: { key: 'Spirit' | 'Hound' }
}
export type Command = { [A in Action]: { action: A } & Fields[A] }[Action]
// The same command as it comes from the network: only `order` in src/server/rooms.ts looked at it, so any field can be missing or wrong for its action.
export type RawCommand = {
  action: Action
  x?: number
  y?: number
  id?: number
  ids?: number[]
  key?: string
  tier?: number
  queue?: boolean
}
export type Entity = Box & {
  id: number
  owner: number
  kind: Kind
  hp: number
  max: number
  level: number
  ready: number
  finish: number
  demolishAt?: number
  hit: number
  ward: number
  surge: number
  hidden: number
  stun: number
  ghost?: boolean
  passengers?: number[]
  jumpAt?: number
  arrival?: { key: 'Blink' | 'Long Blink' | 'Rally' | 'Recall'; t: number }
  immuneUntil?: number
  fleet?: boolean
  hex?: number
  haste?: number
  facing?: Point
  repairing?: boolean
  cast?: { key: SpellKey; start: number; end: number; target?: number; x?: number; y?: number; radius?: number }
  stealthUntil?: number
  attackDamage?: number
  attackRate?: number
  armor?: number
  incomeRate?: number
  moveSpeed?: number
  regenRate?: number
  items?: OwnedItem[]
  // Which of the Hound models he has, from 0. No two Hounds in a match share one.
  look?: number
  stealthKind?: Stealth
  stealthStart?: number
  incomePenalty?: number
  revealedUntil?: number
  motion?: Point
}
export type Drop = Point & { value: number; cache: boolean }
export type Rubble = Box & { until: number }
export type Sight = Point & { radius: number; height: number; end?: number }
export type CombatEvent = Point & {
  id: number
  t: number
  text: string
  kind: 'damage' | 'heal' | 'buy' | 'sell' | 'bounty'
  entityId?: number
  team?: 'gnomes' | 'fiend'
}
export type BuildingHit = Point & { id: number; t: number; amount: number; lift: number }
export type Shot = {
  a: Point
  b: Point
  hunt: boolean
  t: number
  fiend?: boolean
  spell?: SpellKey
  speed?: number
  impactAt?: number
}
export type Snapshot = {
  t: number
  me: number
  role: Role
  hunter: boolean
  respawn: number
  riding?: number
  hounds: number
  practice: boolean
  botsPaused: boolean
  winner: Winner
  speed: number
  remaining: number
  units: Entity[]
  rubble: Rubble[]
  drops: Drop[]
  shots: Shot[]
  hits: BuildingHit[]
  events: CombatEvent[]
  sight: Sight[]
  gold: number
  crystal: number
  income: number
  mining: number
  price: number
  items: OwnedItem[]
  fiendItems?: OwnedItem[]
  spells: SpellKey[]
  cooldown: Partial<Record<SpellKey, number>>
  claws: number
  builders: number
  damage: number
  earned: number
  order: string
  goal?: Point
  // Where the player walks after `goal`, in order.
  queue: Point[]
  attack: number
  // Every player sees every role, on purpose: the top bar shows it.
  stats: {
    name: string
    role: Role
    look?: number
    waiting: boolean
    left: boolean
    death: number
    earned: number
    damage: number
  }[]
  message: string
  refused: number
  plot: number
}
export function mid(a: Box): Point {
  return { x: a.x + a.size / 2, y: a.y + a.size / 2 }
}
export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
export function gap(a: Box, b: Box) {
  return Math.max(0, b.x - a.x - a.size, a.x - b.x - b.size, b.y - a.y - a.size, a.y - b.y - b.size)
}
export function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.size && b.x < a.x + a.size && a.y < b.y + b.size && b.y < a.y + a.size
}
export function inside(a: Point, b: Box) {
  return a.x >= b.x && a.x < b.x + b.size && a.y >= b.y && a.y < b.y + b.size
}
export function legalGround(w: World, b: Box) {
  if (gap(b, w.pit) < 2) return false
  for (let y = b.y; y < b.y + b.size; y++)
    for (let x = b.x; x < b.x + b.size; x++) if (w.rows[y]?.[x] !== '.') return false
  return true
}
export function heightAt(world: World, point: Point) {
  const x = Math.max(0, Math.min(world.w - 1, Math.floor(point.x)))
  const y = Math.max(0, Math.min(world.h - 1, Math.floor(point.y)))
  const tile = world.heights[y]?.[x] ?? '.'
  // A ramp counts as high ground, so whoever stands on it sees the plot.
  return tile === 'H' || tile === 'R' ? 1 : 0
}
// A viewer sees tiles up to its own height, plus higher tiles that touch open ground it can see.
// Walls do not count as open ground, or they would reveal the edge of the plot behind them.
export function seesTile(w: World, height: number, x: number, y: number) {
  if (heightAt(w, { x, y }) <= height) return true
  for (let j = y - 1; j <= y + 1; j++)
    for (let i = x - 1; i <= x + 1; i++)
      if ('.DS'.includes(w.rows[j]?.[i] ?? '#') && heightAt(w, { x: i, y: j }) <= height) return true
  return false
}
// A box is seen when its center is in range and any tile under it is seen.
export function sees(w: World, a: Sight, b: Box) {
  if (distance(a, mid(b)) > a.radius) return false
  for (let y = Math.floor(b.y); y < b.y + b.size; y++)
    for (let x = Math.floor(b.x); x < b.x + b.size; x++) if (seesTile(w, a.height, x, y)) return true
  return false
}

export function hunter(a: Entity) {
  return a.kind === 'Fiend' || a.kind === 'Hound'
}

export const isRole = (kind: string): kind is Role =>
  kind === 'Fiend' || kind === 'Gnome' || kind === 'Hound' || kind === 'Spirit'

export function structure(a: Entity) {
  return isBuilding(a.kind) || a.kind === 'Barrier'
}
