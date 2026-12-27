import type { Item } from './balance.ts'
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
  den: Box
  plots: Plot[]
  spawns: Point[]
  mines: Point[]
}
export type Config = {
  difficulty?: string
  map: number
  wardens: number
  hunt: boolean
  support: string
  mobility: string
}
export type Command = { action: string; x?: number; y?: number; id?: number; key?: string; tier?: number }
export type Entity = Box & {
  id: number
  owner: number
  kind: string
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
  hex?: number
  haste?: number
  facing?: Point
  repairing?: boolean
  cast?: { key: string; start: number; end: number; target?: number; x?: number; y?: number }
  stealthUntil?: number
  attackDamage?: number
  attackRate?: number
  armor?: number
  incomeRate?: number
  moveSpeed?: number
  regenRate?: number
  stealthKind?: string
  stealthStart?: number
  incomePenalty?: number
  revealedUntil?: number
  motion?: Point
}
export type Drop = Point & { value: number; cache: boolean }
export type Sight = Point & { radius: number; height?: number }
export type CombatEvent = Point & {
  id: number
  t: number
  text: string
  kind: 'damage' | 'heal' | 'buy' | 'sell'
  entityId?: number
  team?: 'wardens' | 'hunters'
}
export type BuildingHit = Point & { id: number; t: number; amount: number; lift: number }
export type Shot = { a: Point; b: Point; hunt: boolean; t: number; ravager?: boolean; spell?: string; speed?: number; impactAt?: number }
export type Snapshot = {
  t: number
  me: number
  role: string
  hunter: boolean
  respawn: number
  riding?: number
  thralls: number
  practice: boolean
  botsPaused: boolean
  winner: string
  speed: number
  remaining: number
  units: Entity[]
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
  items: Item[]
  ravagerItems?: Item[]
  spells: string[]
  cooldown: Record<string, number>
  claws: number
  builders: number
  damage: number
  earned: number
  order: string
  goal?: Point
  attack: number
  stats: { name: string; death: number; earned: number; damage: number }[]
  message: string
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
  if (gap(b, w.den) < 2) return false
  for (let y = b.y; y < b.y + b.size; y++)
    for (let x = b.x; x < b.x + b.size; x++) if (w.rows[y]?.[x] !== '.') return false
  return true
}

export function hunter(a: Entity) {
  return a.kind === 'Ravager' || a.kind === 'Thrall'
}
