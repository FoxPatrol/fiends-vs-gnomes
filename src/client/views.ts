import {
  builder as builderCost,
  bulk,
  buildings,
  carts,
  crystalPrice,
  cooldownOf,
  descriptions,
  gear,
  gifts,
  isBuilding,
  jump,
  limits,
  market,
  moles,
  scans,
  spirits,
  swords,
  tiersOf,
  tradePrice,
  type BuildingKind,
  type Item,
  type ItemName,
  type OwnedItem,
  type Tier,
} from '../shared/balance.ts'
import { atShop, hunter, isRole, type Entity } from '../shared/model.ts'
import { nameOf, TEXT } from '../shared/text.ts'
import { builder, cartSelected, dead, grouped, hero, nextLevel, ownBuildings, selected, ui } from './state.ts'
import { rate, short, time } from './figures.ts'
import { BAG_KEYS, PERCENT, RATE_DECIMALS, SPEED_DIGITS, STAT_SLOTS } from './consts.ts'

// The tray and the dock, as data. tray.ts turns these into HTML; keyAct turns a key into the same act a click sends.
export type Cell = {
  act?: string
  icon: string
  name: string
  hint?: string
  cost?: { g: number; c: number }
  text?: string
  badge?: string
  state?: 'off' | 'poor' | 'confirm' | 'quiet'
  mark?: 'lock' | 'done'
  cool?: { left: number; total: number }
  hot?: boolean
  times?: boolean
}
export type Stat = {
  stat: 'dmg' | 'range' | 'rate' | 'armor' | 'speed' | 'regen' | 'gold' | 'crystal' | 'aura'
  text: string
  name: string
}
export type Key = 'Q' | 'W' | 'E' | 'R' | 'T' | 'A' | 'S' | 'D' | 'F' | 'G'
export type Slots = Partial<Record<Key, Cell | Stat>>
export type View = {
  title: string
  cols: 4 | 5
  cells: Slots
  portrait?: { icon: string; hp?: number; max?: number; level?: number; enemy?: boolean; ghost?: boolean }
  note?: string
  bag?: OwnedItem[]
  selling?: boolean
  gearRow?: OwnedItem[]
  crystal?: Cell
  group?: { id: number; icon: string; level: number; hp: number; max: number; name: string }[]
  pages?: { label: string; down: string; up: string }
  sell3?: boolean
  bulk?: boolean
  chip?: string
  fixed?: boolean
  // An open grid: Escape and the arrow go back to its building.
  back?: boolean
}
export type DockCells = { B?: Cell; Z?: Cell; X?: Cell; C?: Cell; V?: Cell }
export type Line = keyof typeof ui.levels
export type Grid = Exclude<typeof ui.grid, ''>

const QWER: Key[] = ['Q', 'W', 'E', 'R']
const ASDF: Key[] = ['A', 'S', 'D', 'F']
const GRID_KEYS = [...QWER, ...ASDF]
const BUILD_KEYS: [Key, BuildingKind][] = [
  ['Q', 'Lantern'],
  ['W', 'Wall'],
  ['E', 'Market'],
  ['R', 'Hall'],
  ['T', 'Tower'],
  ['A', 'Library'],
  ['D', 'Burrow'],
  ['F', 'Mint'],
  ['G', 'Granary'],
]
const SHOP_KEYS: [Key, ItemName][] = [
  ['Q', 'Claw'],
  ['W', 'Bracers'],
  ['E', 'Cloak'],
  ['R', 'Ring'],
  ['A', 'Armour'],
  ['S', 'Pauldron'],
  ['D', 'Helmet'],
  ['F', 'Boots'],
]
const SPELL_KEYS = ['Z', 'X', 'C', 'V'] as const

export function maxLevel(line: Line) {
  if (line === 'shop') return Math.max(...Object.values(gear).map((items) => items.length))
  return swords.length
}

const stat = (kind: Stat['stat'], text: string): Stat => ({ stat: kind, text, name: TEXT.tray.statName[kind] })
const priced = (c: { g: number; c: number }) => (c.g || c.c ? { cost: c } : { text: TEXT.tray.free })
const pick = (c: { g: number; c: number }): Cell['state'] =>
  ui.s.gold < c.g || ui.s.crystal < c.c ? 'poor' : undefined
const met = (need: Tier['need']) =>
  !need || ui.s.units.some((a) => a.owner === ui.s.me && a.kind === need[0] && a.ready <= ui.s.t && a.level >= need[1])
const requires = (need: NonNullable<Tier['need']>) => TEXT.game.requires(need[0], need[1])

const nearShop = () => {
  const h = hero()
  return !!h && atShop(ui.board.w.pit, h)
}
const levelPages = (label: string) => ({ label, down: 'level:-1', up: 'level:1' })
const count = (kind: string) => ui.s.units.filter((a) => a.owner === ui.s.me && a.kind === kind).length
const hunterGear = (a: Entity) => (a.id === ui.s.me ? ui.s.items : (a.items ?? []))
const sellCell = (name: string): Cell =>
  ui.confirmSell
    ? { act: 'sell', icon: 'glyph:Sell', name: TEXT.tray.confirmSell, text: TEXT.tray.confirm, state: 'confirm' }
    : { act: 'sell', icon: 'glyph:Sell', name }

function putStats(keys: Key[], stats: Stat[]): Slots {
  const cells: Slots = {}
  keys.forEach((key, i) => {
    if (stats[i]) cells[key] = stats[i]
  })
  return cells
}

// Only the stats the unit has, in this order, at most STAT_SLOTS of them.
function statsOf(a: Entity): Stat[] {
  const { s } = ui
  const b = tiersOf(a.kind)?.[Math.max(0, a.level - 1)]
  const sword = a.kind === 'Sellsword' ? swords[Math.max(0, a.level - 1)] : undefined
  const damage = a.attackDamage ?? (a.kind === 'Fiend' ? s.attack : b?.dmg || sword?.dmg)
  const range = b?.range || sword?.range
  const armor = a.armor ?? b?.armor
  const income = a.incomeRate ?? (b?.rate || undefined)
  const list: (Stat | undefined)[] = [
    damage ? stat('dmg', short(damage)) : undefined,
    range ? stat('range', String(range)) : undefined,
    a.attackRate ? stat('rate', Number(a.attackRate.toFixed(RATE_DECIMALS)) + '/s') : undefined,
    armor !== undefined ? stat('armor', Math.round(armor * PERCENT) + '%') : undefined,
    a.moveSpeed !== undefined ? stat('speed', a.moveSpeed.toFixed(SPEED_DIGITS)) : undefined,
    a.regenRate !== undefined ? stat('regen', TEXT.hud.perSecond(short(a.regenRate))) : undefined,
    income !== undefined && (a.kind === 'Mint' || a.kind === 'Shaft') ? goldStat(a, income) : undefined,
    income !== undefined && a.kind === 'Mole' ? stat('crystal', TEXT.hud.perSecond(rate(income))) : undefined,
  ]
  return list.filter((x): x is Stat => !!x).slice(0, STAT_SLOTS)
}

function goldStat(a: Entity, income: number): Stat {
  const gold = stat('gold', TEXT.hud.perSecond(short(income)))
  return a.incomePenalty ? { ...gold, name: TEXT.tray.crowding(Math.round(a.incomePenalty * PERCENT)) } : gold
}

const auraStat = (): Stat => ({
  stat: 'aura',
  text: TEXT.tray.auraText(Math.round((spirits.auraBonus - 1) * PERCENT)),
  name: TEXT.tray.auraName(spirits.aura),
})

function titleOf(a: Entity) {
  const { s, board } = ui
  if (isRole(a.kind) && a.kind !== 'Fiend' && a.owner !== s.me)
    return board.names[a.owner] ?? nameOf(a.kind) + ' ' + a.owner
  return nameOf(a.kind)
}

function iconOf(a: Entity) {
  if (a.kind === 'Builder') return `logo:Gnome:${a.owner}:0`
  return isRole(a.kind) ? `logo:${a.kind}:${a.owner}:${a.look ?? 0}` : `unit:${a.kind}:${a.level}`
}

function portraitOf(a: Entity): View['portrait'] {
  const levelShown = isBuilding(a.kind) || a.kind === 'Mole' || a.kind === 'Sellsword' || a.kind === 'Cart'
  return {
    icon: iconOf(a),
    hp: Math.ceil(a.hp),
    max: a.max,
    level: levelShown ? a.level : undefined,
    enemy: hunter(a) !== ui.s.hunter,
    ghost: a.ghost,
  }
}

function chipOf(a: Entity): string | undefined {
  const { s } = ui
  if (a.demolishAt) return TEXT.tray.selling(Math.ceil(a.demolishAt - s.t))
  if (a.finish > s.t) return TEXT.tray.upgrading(Math.ceil(a.finish - s.t))
  if (a.ready > s.t) return TEXT.tray.building(Math.ceil(a.ready - s.t))
  if (a.ghost) return TEXT.tray.lastSeen
  return undefined
}

function upgradeCell(next: Tier): Cell {
  const cell: Cell = { act: 'upgrade', icon: 'glyph:Up', name: TEXT.tray.upgrade, ...priced(next), state: pick(next) }
  if (next.need && !met(next.need)) return { ...cell, mark: 'lock', state: 'off', hint: requires(next.need) }
  return cell
}

function marketCells(): Slots {
  const { s, shift } = ui
  const lots = shift ? bulk : 1
  const crystal = market.lot * lots
  const { buy, sell } = tradePrice(s.price, lots)
  const gold = { g: buy, c: 0 }
  const crystalCost = { g: 0, c: crystal }
  return {
    A: {
      act: 'trade:buy',
      icon: 'img:crystal.svg',
      name: TEXT.tray.addCrystal(crystal),
      cost: gold,
      badge: TEXT.tray.plus(short(crystal)),
      times: shift,
      state: pick(gold),
    },
    S: {
      act: 'trade:sell',
      icon: 'img:gold.svg',
      name: TEXT.tray.sellCrystal(crystal),
      cost: crystalCost,
      badge: TEXT.tray.plus(short(sell)),
      times: shift,
      state: pick(crystalCost),
    },
  }
}

// Second row of the Digsite: each key opens the grid of one unit.
function burrowCells(): Slots {
  const grid = (kind: Grid, badge: string): Cell => ({
    act: 'grid:' + kind,
    icon: `unit:${kind === 'Cart' ? 'Cart' : 'Mole'}:1`,
    name: nameOf(kind),
    badge,
  })
  const trained = count('Builder')
  const apprentice: Cell = {
    act: 'train:Builder:1',
    icon: `logo:Gnome:${ui.s.me}:0`,
    name: nameOf('Builder'),
    ...priced(builderCost),
    badge: TEXT.tray.count(trained, limits.Builder),
  }
  return {
    A:
      trained >= limits.Builder
        ? { ...apprentice, mark: 'done', state: 'off' }
        : { ...apprentice, state: pick(builderCost) },
    D: grid('Mole', String(count('Mole'))),
    F: grid('Cart', TEXT.tray.count(count('Cart'), carts.length)),
  }
}

// The open grid of the Digsite: tier 1 on Q, tier 2 on W, up to tier 8 on F.
function gridCells(kind: Grid): Slots {
  const { s } = ui
  const buy = (tier: number, cost: { g: number; c: number }) => ({
    act: `train:${kind}:${tier}`,
    ...priced(cost),
    state: pick(cost),
  })
  const cells: Cell[] =
    kind === 'Mole'
      ? moles.map((mole, i) => ({
          ...buy(i + 1, mole),
          icon: `unit:Mole:${i + 1}`,
          name: TEXT.tray.tierName(nameOf(kind), i + 1),
          badge: String(i + 1),
          hint: TEXT.tray.crystalRate(rate(mole.rate)),
        }))
      : carts.map((cart, i) => ({
          ...buy(i + 1, cart),
          icon: `unit:Cart:${i + 1}`,
          name: TEXT.tray.tierName(nameOf(kind), i + 1),
          badge: String(i + 1),
          hint: TEXT.tray.seats(0, cart.seats),
          mark: s.units.some((a) => a.owner === s.me && a.kind === 'Cart' && a.level === i + 1) ? 'done' : undefined,
        }))
  return Object.fromEntries(cells.map((cell, i) => [GRID_KEYS[i], cell]))
}

// Second row of the Recruiter: the Sellsword on the level the page shows.
function hallCells(view: View) {
  const { levels } = ui
  const lvl = levels.Hall
  const sword = swords[lvl - 1]
  view.pages = levelPages(TEXT.tray.level(lvl))
  return {
    S: {
      act: `train:Sellsword:${lvl}`,
      icon: `unit:Sellsword:${lvl}`,
      name: nameOf('Sellsword'),
      ...priced(sword),
      badge: TEXT.tray.count(count('Sellsword'), limits.Sellsword),
      hint: TEXT.tray.sellswordHint(sword.dmg, sword.range),
      state: pick(sword),
    },
  }
}

// A building of ours: upgrade, sell and repair, then its own second row (or its stats).
function buildingView(a: Entity, view: View) {
  if (a.demolishAt) {
    view.cells = {}
    return
  }
  if (a.kind === 'Burrow' && ui.grid) {
    view.title = nameOf(ui.grid)
    view.cells = gridCells(ui.grid)
    view.back = true
    return
  }
  const next = nextLevel(a)
  const cells: Slots = {}
  if (next) cells.Q = upgradeCell(next)
  cells.W = sellCell(TEXT.tray.sell)
  cells.R = { act: 'repair', icon: 'glyph:Fix', name: TEXT.tray.repair }
  if (a.kind === 'Market') Object.assign(cells, marketCells())
  else if (a.kind === 'Burrow') Object.assign(cells, burrowCells())
  else if (a.kind === 'Hall') Object.assign(cells, hallCells(view))
  else Object.assign(cells, putStats(ASDF, statsOf(a)))
  view.cells = cells
  view.bulk = a.kind === 'Market'
}

function ownCartCells(a: Entity): Slots {
  const { s } = ui
  return {
    A: { act: 'cart:load', icon: 'glyph:Load', name: TEXT.tray.allAboard },
    S: { act: 'cart:stop', icon: 'glyph:Stop', name: TEXT.tray.stop },
    D: { act: 'cart:unload', icon: 'glyph:Unload', name: TEXT.tray.dropAll },
    F: {
      act: 'jump',
      icon: 'glyph:Jump',
      name: TEXT.tray.flyOver,
      cool: a.jumpAt && a.jumpAt > s.t ? { left: Math.ceil(a.jumpAt - s.t), total: jump.cooldown } : undefined,
    },
  }
}

// Someone we can give to: send gold, donate crystal and follow. Shift makes the gifts ten times.
function friendCells(a: Entity): Slots {
  const { s, shift } = ui
  const k = shift ? bulk : 1
  const crystal = (s.hunter ? gifts.hunterCrystal : gifts.crystal) * k
  return {
    S: { act: 'give:gold', icon: 'img:gold.svg', name: TEXT.tray.sendGold, text: short(gifts.gold * k), times: shift },
    D: { act: 'give:resource', icon: 'img:crystal.svg', name: TEXT.tray.donate, text: short(crystal), times: shift },
    F: { act: 'follow:' + a.id, icon: 'glyph:Follow', name: TEXT.tray.follow },
  }
}

function groupView(group: Entity[]): View {
  const own = dead() ? [] : ownBuildings()
  const next = own.flatMap((a) => nextLevel(a) ?? [])
  const total = { g: next.reduce((sum, b) => sum + b.g, 0), c: next.reduce((sum, b) => sum + b.c, 0) }
  const cells: Slots = {}
  if (next.length)
    cells.Q = { act: 'upgrade', icon: 'glyph:Up', name: TEXT.tray.upgradeAll, ...priced(total), state: pick(total) }
  if (own.length) cells.W = { ...sellCell(TEXT.tray.sellAll), badge: String(own.length) }
  const cart = selected()
  if (cartSelected() && cart && !dead()) Object.assign(cells, ownCartCells(cart))
  return {
    title: TEXT.tray.selected(group.length),
    cols: 4,
    cells,
    group: group.map((a) => ({
      id: a.id,
      icon: iconOf(a),
      level: a.level,
      hp: Math.ceil(a.hp),
      max: a.max,
      name: nameOf(a.kind),
    })),
  }
}

function unitView(a: Entity): View {
  const { s } = ui
  const view: View = {
    title: titleOf(a),
    cols: 4,
    cells: putStats(QWER, statsOf(a)),
    portrait: portraitOf(a),
    chip: chipOf(a),
  }
  if (isBuilding(a.kind) && a.owner === s.me && !dead()) {
    buildingView(a, view)
  } else if (a.kind === 'Builder' && a.owner === s.me && !dead()) {
    view.cells = a.ready > s.t ? {} : shaftCells()
  } else if (a.kind === 'Cart' && s.role === 'Gnome' && !dead()) {
    const enter = {
      act: s.riding === a.id ? 'cart:exit' : 'cart:board',
      icon: 'glyph:Board',
      name: s.riding === a.id ? TEXT.tray.exit : TEXT.tray.enter,
      hot: s.riding === a.id,
    }
    view.cells = a.owner === s.me ? { E: enter, ...ownCartCells(a) } : { E: enter }
    view.chip = TEXT.tray.seats(a.passengers?.length ?? 0, carts[a.level - 1]?.seats ?? 0)
  } else if (a.id === s.me) {
    if (!dead()) view.cells.S = { act: 'stop', icon: 'glyph:Stop', name: TEXT.tray.stop }
    if (s.role === 'Spirit') view.cells.R = auraStat()
    if (s.hunter) {
      if (!dead()) view.cells.A = { act: 'attackMove', icon: 'glyph:Attack', name: TEXT.tray.attackMove }
      view.bag = hunterGear(a)
      view.portrait = undefined
    }
  } else if ((s.role === 'Fiend' && a.kind === 'Hound') || (builder() && a.kind === 'Gnome' && a.owner !== s.me)) {
    Object.assign(view.cells, friendCells(a))
    view.bulk = true
    if (a.kind === 'Hound') {
      view.bag = hunterGear(a)
      view.portrait = undefined
    }
  } else if (s.hunter && !hunter(a) && !a.ghost && !dead()) {
    view.cells.A = { act: 'attack', icon: 'glyph:Attack', name: TEXT.tray.attack }
    view.cells.F = { act: 'follow:' + a.id, icon: 'glyph:Follow', name: TEXT.tray.follow }
  } else if (a.kind === 'Fiend') {
    view.gearRow = s.fiendItems ?? []
  } else if (a.kind === 'Hound') {
    view.gearRow = a.items ?? []
  } else if (isRole(a.kind) && (hunter(a) === s.hunter || dead())) {
    view.cells.F = { act: 'follow:' + a.id, icon: 'glyph:Follow', name: TEXT.tray.follow }
  }
  return view
}

function inspectedView(): View | undefined {
  const { s, board, lastHero } = ui
  const group = grouped()
  if (group.length > 1) return groupView(group)
  const a = s.units.find((u) => u.id === board.selected) ?? (board.selected === s.me ? lastHero : undefined)
  return a ? unitView(a) : undefined
}

function seamView(): View | undefined {
  const { board, inspectedTile } = ui
  if (!inspectedTile) return undefined
  const kind = board.w.rows[inspectedTile.y]?.[inspectedTile.x]
  if (kind !== '$' && kind !== '*') return undefined
  return {
    title: kind === '$' ? TEXT.tray.seamRich : TEXT.tray.seamBlue,
    cols: 4,
    cells: {},
    portrait: { icon: 'img:crystal.svg' },
    note: kind === '$' ? TEXT.hud.richSeam : TEXT.hud.seam,
  }
}

function chooseView(): View {
  const { s, multi } = ui
  const wait = spirits.unlock - s.t
  const blocked = wait > 0 && multi.playing
  const cell = (role: 'Spirit' | 'Hound'): Cell => {
    const full = role === 'Hound' && s.hounds >= spirits.maxHounds
    const off = blocked || full
    return {
      act: off ? undefined : (wait > 0 ? 'practice:' : 'revive:') + role,
      icon: `logo:${role}:${s.me}:0`,
      name: nameOf(role),
      hint: full ? TEXT.game.houndSlotsFull : undefined,
      text: blocked ? time(Math.ceil(wait)) : undefined,
      state: off ? 'off' : undefined,
    }
  }
  return {
    title: TEXT.tray.chooseSide,
    cols: 4,
    cells: { S: cell('Spirit'), D: cell('Hound') },
    fixed: true,
    chip: wait > 0 ? TEXT.tray.unlocks(time(Math.ceil(wait))) : undefined,
  }
}

function buildCell(kind: BuildingKind, level = 1): Cell {
  const tier = buildings[kind][level - 1]
  const placed = count(kind)
  const max = limits[kind]
  const cell: Cell = {
    act: kind === 'Shaft' ? `place:Shaft:${level}` : 'place:' + kind,
    icon: `unit:${kind}:${level}`,
    name: nameOf(kind),
    hint: descriptions[kind],
    ...priced(tier),
  }
  if (max !== undefined && placed >= max) return { ...cell, mark: 'done', state: 'off' }
  if (tier.need && !met(tier.need)) return { ...cell, mark: 'lock', state: 'off', hint: requires(tier.need) }
  return { ...cell, state: pick(tier) }
}

// The Apprentice's grid: one Shaft per level, from Q on.
function shaftCells(): Slots {
  return Object.fromEntries(
    buildings.Shaft.map((_, i) => [
      GRID_KEYS[i],
      { ...buildCell('Shaft', i + 1), name: TEXT.tray.tierName(nameOf('Shaft'), i + 1), badge: String(i + 1) },
    ]),
  )
}

function buildView(): View {
  const cells: Slots = {}
  for (const [key, kind] of BUILD_KEYS) cells[key] = buildCell(kind)
  return {
    title: TEXT.tray.build,
    cols: 5,
    cells,
    portrait: { icon: `logo:Gnome:${ui.s.me}:0` },
  }
}

function shopCell(name: ItemName, item: Item, tier: number): Cell {
  const { s, selling } = ui
  const owned = s.items.find((i) => i.name === name)
  const done = name === 'Boots' ? owned?.level === tier : (name === 'Ring' || name === 'Cloak') && !!owned
  const cell: Cell = {
    act: 'buy:' + name,
    icon: `item:${name}:${tier}`,
    name: nameOf(name) + ' ' + tier,
    hint: item.label,
    ...priced(item),
    badge: gear[name].length > 1 ? String(tier) : undefined,
  }
  // The keys sell from the bag now, but a click still buys.
  if (selling) return { ...cell, state: 'quiet' }
  if (done) return { ...cell, mark: 'done', state: 'off' }
  if (!nearShop()) return { ...cell, hint: item.label + ' · ' + TEXT.hud.returnPit, state: 'quiet' }
  return { ...cell, state: pick(item) }
}

function shopView(): View {
  const { s, levels, selling, shift } = ui
  const level = levels.shop
  const cells: Slots = {}
  for (const [key, name] of SHOP_KEYS) {
    const line = gear[name]
    const tier = line.length === 1 ? 1 : level
    const item = line[tier - 1]
    if (item) cells[key] = shopCell(name, item, tier)
  }
  const k = shift ? bulk : 1
  const cost = { g: crystalPrice.g * k, c: crystalPrice.c * k }
  const pit = nearShop()
  return {
    title: TEXT.tray.shop,
    cols: 4,
    cells,
    bag: s.items,
    selling,
    sell3: true,
    bulk: false,
    pages: levelPages(TEXT.tray.shopLevel(level)),
    crystal: {
      act: 'crystal',
      icon: 'img:crystal.svg',
      name: TEXT.tray.addCrystal(k),
      badge: TEXT.tray.plus(String(k)),
      ...priced(cost),
      times: shift,
      state: pit ? pick(cost) : 'quiet',
      hint: pit ? undefined : TEXT.hud.returnPit,
    },
  }
}

// What the tray shows now, or undefined when it is closed. The first rule that applies wins.
export function view(): View | undefined {
  const { s, board, panel, inspectionOpen, inspectedTile } = ui
  if (panel === 'build' && builder()) return buildView()
  if (panel === 'shop' && s.hunter && !dead()) return shopView()
  if (board.build || board.skill) return undefined
  // Nothing when the inspected thing is gone or out of sight.
  const seen = inspectedTile ? seamView() : inspectionOpen ? inspectedView() : undefined
  if (seen) return seen
  if (dead() && !s.respawn) return chooseView()
  return undefined
}

// Dock: builder or Fiend opens the Build or Shop panel, and the four spells of the role.
export function dockCells(): DockCells {
  const { s, board, panel } = ui
  const cells: DockCells = {}
  if (s.hunter && !dead()) cells.B = { act: 'shop', icon: 'glyph:Shop', name: TEXT.tray.shop, hot: panel === 'shop' }
  else if (s.role === 'Gnome' && !dead())
    cells.B = s.riding
      ? { icon: 'glyph:Build', name: TEXT.tray.build, hint: TEXT.game.leaveCart, state: 'off' }
      : { act: 'build', icon: 'glyph:Build', name: TEXT.tray.build, hot: panel === 'build' }
  if (dead()) return cells
  const boots = s.items.find((i) => i.name === 'Boots')?.level ?? 0
  SPELL_KEYS.forEach((letter, i) => {
    const key = s.spells[i]
    if (!key) return
    const left = s.cooldown[key] ?? 0
    const locked = key === 'Scan' && boots < scans.boots
    cells[letter] = {
      act: key === 'Fleet' ? undefined : 'spell:' + key,
      icon: 'spell:' + key,
      name: key,
      hint: TEXT.spells[key],
      hot: board.skill === key,
      badge: key === 'Silent Claws' ? String(s.claws) : undefined,
      cool: left > s.t ? { left: Math.ceil(left - s.t), total: cooldownOf(s.role, key) } : undefined,
      mark: locked ? 'lock' : undefined,
      state: locked ? 'off' : undefined,
    }
  })
  return cells
}

export function dockHealth(): { hp: number; max: number; text?: string } {
  const { s, lastHero } = ui
  const a = s.units.find((u) => u.id === s.me) ?? lastHero
  return {
    hp: a && !dead() ? Math.ceil(a.hp) : 0,
    max: a ? a.max : 0,
    text: s.respawn ? time(Math.ceil(s.respawn - s.t)) : undefined,
  }
}

// KeyboardEvent.code to act. Reads the same view() and dockCells() the buttons read, so they cannot disagree.
export function keyAct(code: string): string | undefined {
  const { s } = ui
  const key = code.startsWith('Key') ? code.slice(3) : ''
  const dock = dockCells()
  if (key && key in dock) return dock[key as keyof DockCells]?.act
  const v = view()
  if (code === 'Digit1') return v?.pages?.down
  if (code === 'Digit2') return v?.pages?.up
  if (code === 'Digit3') return v?.sell3 ? 'selling' : undefined
  if (key === 'T' && v?.crystal) return v.crystal.act
  if (v?.selling) {
    const slot = key ? BAG_KEYS.indexOf(key) : -1
    return s.items.some((i) => i.slot === slot) ? 'sellItem:' + (slot + 1) : undefined
  }
  const cell = v?.cells[key as Key]
  return cell && 'act' in cell ? cell.act : undefined
}
