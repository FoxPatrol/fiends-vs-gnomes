import {
  type BuildingKind,
  type Tier,
  buildings,
  isBuilding,
  moles,
  moleCap,
  swords,
  itemSlots,
  crystalPrice,
  gear,
  isItem,
  fiendHP,
  spirits,
  carts,
  buildReach,
  limits,
  builder,
  demolishSeconds,
  bulk,
  market,
  tradePrice,
  drops,
  gifts,
  mineReach,
  mintCache,
} from '../shared/balance.ts'
import { type Kind, type Action, type Point, type Entity, mid, distance, shopCounter } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { freeTilesAround } from './rules.ts'
import { entity, type Player } from './player.ts'
import { sendMole, sendTo, sendToMine } from './movement.ts'
import { visible } from './view.ts'
import type { Game } from './game.ts'

// Sends gold or crystal to a friend on the same side.
export function give(g: Game, p: Player, id: number | undefined, key: string, tier: number) {
  const t = g.t,
    u = p.unit
  const friend = g.players[id ?? -1]
  if (!friend || friend === p || !friend.active || friend.hunter !== p.hunter || t < gifts.from) return
  if (p.hunter ? friend.unit.kind !== 'Hound' : u.kind !== 'Gnome' || friend.unit.kind !== 'Gnome') return
  const times = tier === 2 ? bulk : 1
  const amount =
    (key === 'gold' ? gifts.gold : key === 'resource' ? (p.hunter ? gifts.hunterCrystal : gifts.crystal) : 0) * times
  if (!amount || !p.pay({ g: key === 'gold' ? amount : 0, c: key === 'resource' ? amount : 0 }, t)) return
  if (key === 'gold') {
    friend.gold += amount
    g.event('gold', mid(u), TEXT.combat.gold(amount), undefined, friend.id)
  } else friend.crystal += amount
  p.tell(TEXT.game.sentSupplies(friend.unit.kind, friend.id), t, true)
}
// What a hunter buys and sells at the Pit.
export function shop(g: Game, p: Player, action: Action, key: string, tier: number, nearWell: boolean) {
  const t = g.t,
    u = p.unit
  const fail = (msg: string) => p.tell(msg, t)
  if (action === 'crystal') {
    const times = tier === 2 ? bulk : 1
    if (p.pay({ g: crystalPrice.g * times, c: crystalPrice.c * times }, t)) p.crystal += times
  }
  if (action === 'buy' && isItem(key)) {
    const item = gear[key][tier - 1]
    if (!item) return
    if (p.items.length >= itemSlots) return fail(TEXT.game.inventoryFull)
    if (
      p.items.some(
        (i) =>
          i.name === key &&
          (['Ring', 'Cloak', 'Boots'].includes(key) || (key === 'Pauldron' && tier >= 11 && i.level >= 11)),
      )
    )
      return fail(TEXT.game.sellFirst(key))
    if (!p.pay(item, t)) return
    let slot = 0
    while (p.items.some((i) => i.slot === slot)) slot++
    p.items.push({ ...item, slot })
  }
  if (action === 'sellItem') {
    const item = p.items.find((i) => i.slot === tier - 1)
    if (!item) return
    p.items = p.items.filter((i) => i !== item)
    p.gold += item.g
    p.crystal += item.c
    g.event('sell', shopCounter(g.w.pit), TEXT.combat.refund(item.g, item.c), undefined, p.id)
  }
  u.max = (p.id ? spirits.houndHP : fiendHP) + p.bonus('Pauldron')
  u.hp = nearWell && action === 'buy' && key === 'Pauldron' ? u.max : Math.min(u.hp, u.max)
}
const has = (g: Game, p: Player, kind: Kind, level = 1) =>
  g.own(p, kind).some((a) => a.ready <= g.t && a.level >= level)
// Checks what a tier needs, then charges it.
function buyTier(g: Game, p: Player, b: Tier) {
  if (b.need && !has(g, p, ...b.need)) {
    p.tell(TEXT.game.requires(...b.need), g.t)
    return false
  }
  return p.pay(b, g.t)
}
export function build(g: Game, p: Player, key: BuildingKind, tier: number, pos: Point, id?: number) {
  const t = g.t
  const fail = (msg: string) => p.tell(msg, t)
  const b = buildings[key][key === 'Shaft' ? tier - 1 : 0]
  if (!b) return
  const digger = key === 'Shaft' ? g.byId(id) : p.unit
  if (!digger || (key === 'Shaft' && (digger.owner !== p.id || digger.kind !== 'Builder' || digger.ready > t)))
    return fail(TEXT.game.trainBurrow)
  const box = { ...pos, size: b.size }
  if (distance(mid(box), mid(digger)) > buildReach) return fail(TEXT.game.moveToBuild(buildReach))
  if (!g.free(box)) return fail(TEXT.game.blockedPit)
  if (g.own(p, key).length >= (limits[key] ?? Infinity)) return fail(TEXT.game.limitReached(key))
  if (!buyTier(g, p, b)) return
  const a = entity(g.nextId++, p.id, key, pos, b.size, b.hp)
  if (key === 'Shaft') {
    const witnesses = g.players.filter((viewer) => visible(g, viewer, digger)).map((viewer) => viewer.id)
    g.digs.push({ unit: digger, t, witnesses })
    g.remove(digger)
    a.level = tier
  }
  a.ready = t + b.seconds
  g.units.push(a)
  g.grid.mark(a, a.id)
}
// Orders for one of the player's own buildings: sell, upgrade, trade and train.
export function manage(g: Game, p: Player, obj: Entity, action: Action, key: string, tier: number) {
  if (!isBuilding(obj.kind)) return
  const t = g.t
  const fail = (msg: string) => p.tell(msg, t)
  if (obj.demolishAt) return fail(TEXT.game.demolishing)
  if (action === 'sell') {
    obj.demolishAt = t + demolishSeconds
    return
  }
  if (obj.ready > t || obj.finish) return fail(TEXT.game.constructing)
  if (action === 'upgrade' && obj.kind !== 'Shaft') {
    const next = buildings[obj.kind][obj.level]
    if (next && buyTier(g, p, next)) obj.finish = t + next.seconds
  }
  if (action === 'trade' && obj.kind === 'Market') trade(g, p, obj, key, tier)
  if (action === 'train') train(g, p, obj, key, tier)
}
function trade(g: Game, p: Player, obj: Entity, key: string, tier: number) {
  const t = g.t
  const lots = tier === 2 ? bulk : 1
  const { buy, sell } = tradePrice(g.price, lots)
  if (key === 'buy' && p.pay({ g: buy, c: 0 }, t)) {
    p.crystal += market.lot * lots
    g.price += market.step * lots
    g.event('buy', mid(obj), TEXT.combat.bought(market.lot * lots, buy), undefined, 'gnomes')
  }
  if (key === 'sell' && p.pay({ g: 0, c: market.lot * lots }, t)) {
    p.gold += sell
    g.price = Math.max(market.floor, g.price - market.step * lots)
    g.event('sell', mid(obj), TEXT.combat.sold(market.lot * lots, sell), undefined, 'gnomes')
  }
}
function train(g: Game, p: Player, obj: Entity, key: string, tier: number) {
  const t = g.t,
    u = p.unit
  const fail = (msg: string) => p.tell(msg, t)
  if (obj.kind === 'Burrow' && key === 'Cart') return makeCart(g, p, obj, tier)
  if (obj.kind === 'Burrow' && key === 'Builder') {
    if (g.own(p, 'Builder').length >= limits.Builder) return fail(TEXT.game.limitReached('Builder'))
    if (!p.pay({ g: builder.g, c: builder.c }, t)) return
    const spawn = freeTilesAround(g, obj, obj.waypoint ?? u) || u
    const worker = entity(g.nextId++, p.id, 'Builder', spawn, 1, builder.hp)
    worker.ready = t + builder.seconds
    g.units.push(worker)
    if (obj.waypoint) sendTo(g, worker, obj.waypoint)
    return
  }
  const mining = key === 'Mole'
  if (mining ? obj.kind !== 'Burrow' : key !== 'Sellsword' || obj.kind !== 'Hall') return
  const b = (mining ? moles : swords)[tier - 1]
  if (!b) return
  if (
    g.own(p, mining ? 'Mole' : 'Sellsword').length >=
    (mining ? moleCap(g.own(p, 'Granary').filter((a) => a.ready <= t).length) : limits.Sellsword)
  )
    return fail(TEXT.game.limitReached(key))
  const dest = mining
    ? g.w.mines.filter((a) => distance(a, obj) < mineReach).sort((a, b) => distance(a, obj) - distance(b, obj))[0]
    : u
  if (!dest) return fail(TEXT.game.buildBurrow)
  if (!p.pay(b, t)) return
  // Spawn outside the training building, leaving the hero selectable.
  const { waypoint } = obj
  const spawn = freeTilesAround(g, obj, waypoint ?? dest) || u
  const worker = entity(g.nextId++, p.id, mining ? 'Mole' : 'Sellsword', spawn, 1, b.hp)
  worker.level = tier
  g.units.push(worker)
  if (waypoint) (mining ? sendMole : sendTo)(g, worker, waypoint)
  else if (mining) sendToMine(g, worker, dest)
}
export function demolish(g: Game, obj: Entity) {
  if (!isBuilding(obj.kind)) return
  const p = g.players[obj.owner],
    tree = buildings[obj.kind]
  let gold = 0,
    crystal = 0
  for (const b of tree.slice(obj.kind === 'Shaft' ? obj.level - 1 : 0, obj.level + (obj.finish ? 1 : 0))) {
    gold += b.g
    crystal += b.c
  }
  p.gold += gold
  p.crystal += crystal
  g.event('sell', mid(obj), TEXT.combat.refund(gold, crystal), undefined, 'gnomes')
  if (obj.kind === 'Mint' && obj.level > 1) g.drops.push({ ...mid(obj), value: mintCache(obj.level), cache: true })
  g.remove(obj)
}
export function makeCart(g: Game, p: Player, source: Entity, tier: number, free = false) {
  const spec = carts[tier - 1]
  if (!spec) return
  if (g.own(p, 'Cart').some((a) => a.level === tier)) return p.tell(TEXT.game.sameCart, g.t)
  const dest = freeTilesAround(g, source, source.waypoint ?? p.unit)
  if (!dest) return p.tell(TEXT.game.noCartSpace, g.t)
  if (!free && !p.pay(spec, g.t)) return
  const cart = entity(g.nextId++, p.id, 'Cart', dest, 1, spec.hp)
  cart.level = tier
  cart.passengers = []
  g.units.push(cart)
  if (source.waypoint) sendTo(g, cart, source.waypoint)
}
// Takes the drops within reach: loose gold for Gnomes, Mint caches for hunters.
export function pickUp(g: Game, p: Player) {
  const u = p.unit
  g.drops = g.drops.filter((d) => {
    const spot = { x: d.x + 0.5, y: d.y + 0.5 }
    if (u.kind !== 'Spirit' && d.cache === p.hunter && distance(mid(u), spot) < drops.reach) {
      p.credit(d.value)
      g.event('gold', spot, TEXT.combat.gold(d.value), undefined, p.id)
      return false
    }
    return true
  })
}
