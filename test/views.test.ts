import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Board } from '../src/client/board.ts'
import { num } from '../src/client/figures.ts'
import { ui } from '../src/client/state.ts'
import { dockCells, keyAct, view, type Cell, type Key } from '../src/client/views.ts'
import {
  builder,
  bulk,
  buildings,
  gear,
  gifts,
  market,
  moles,
  spirits,
  type BuildingKind,
} from '../src/shared/balance.ts'
import { TEXT } from '../src/shared/text.ts'
import { hurt } from '../src/sim/combat.ts'
import type { Game } from '../src/sim/game.ts'
import { arena, match } from './setup.ts'

const BUILT_SECONDS = 10
const FUNDS = 1e9
const SHIFT_BUY_GOLD = 1775
const PAST_BRACERS = gear.Bracers.length + 1
const GNOMES_FOR_HOUNDS = 4

// Spots on the arena plot from test/setup.ts, all in reach of its Gnome at (20, 20).
const GATE = { x: 18, y: 17 }
const TOWER = { x: 20, y: 17 }
const HOME = { x: 22, y: 20 }
const MARKET = { x: 22, y: 25 }
const HALL = { x: 24, y: 20 }
const SHAFT_KEYS = 'QWERASDF'

// Points the client state at seat's snapshot. ids is the board selection, lead first; no ids means nothing inspected.
function look(g: Game, seat: number, ids: number[] = [], panel = '') {
  const board = {
    w: g.w,
    names: [],
    group: ids,
    get selected() {
      return this.group[0]
    },
    set selected(v: number) {
      this.group = [v]
    },
    build: '',
    skill: '',
  }
  ui.board = board as unknown as Board
  ui.s = g.view(seat)
  ui.multi = { playing: false } as never
  ui.panel = panel
  ui.levels = { shop: 1, Hall: 1 }
  ui.grid = ''
  ui.selling = false
  ui.confirmSell = false
  ui.shift = false
  ui.inspectionOpen = ids.length > 0
  ui.inspectedTile = undefined
  return board
}

const shown = (key: Key) => view()?.cells[key] as Cell | undefined

const BUILD_ROWS: [Key, string][] = [
  ['Q', 'place:Lantern'],
  ['W', 'place:Wall'],
  ['E', 'place:Market'],
  ['R', 'place:Hall'],
  ['T', 'place:Tower'],
  ['A', 'place:Library'],
  ['D', 'place:Burrow'],
  ['F', 'place:Mint'],
  ['G', 'place:Granary'],
]
for (const [key, act] of BUILD_ROWS) {
  test(`build panel: Key${key} gives ${act}`, () => {
    const { g, p } = arena()
    look(g, p.id, [], 'build')
    assert.equal(keyAct('Key' + key), act)
  })
}

test('build panel: Lantern without a Library is off and marked lock', () => {
  const { g, p } = arena()
  p.gold = FUNDS
  look(g, p.id, [], 'build')
  assert.equal(shown('Q')?.state, 'off')
  assert.equal(shown('Q')?.mark, 'lock')
})

test('build panel: a built Mint is marked done', () => {
  const { g, p, build } = arena()
  p.gold = FUNDS
  build('Mint', HOME)
  look(g, p.id, [], 'build')
  assert.equal(shown('F')?.mark, 'done')
  assert.equal(shown('F')?.state, 'off')
})

const OWN_ROWS: [BuildingKind, { x: number; y: number }, boolean][] = [
  ['Tower', TOWER, true],
  ['Wall', GATE, true],
  ['Mint', HOME, true],
  ['Market', MARKET, true],
  ['Burrow', HOME, false],
  ['Hall', HALL, false],
]
for (const [kind, at, upgrade] of OWN_ROWS) {
  test(`own ${kind}: upgrade only with a next level, W sell, R repair, E nothing`, () => {
    const { g, p, build, run } = arena()
    p.gold = FUNDS
    p.crystal = FUNDS
    const own = build(kind, at)
    run(BUILT_SECONDS)
    look(g, p.id, [own.id])
    assert.equal(keyAct('KeyQ'), upgrade ? 'upgrade' : undefined)
    assert.equal(keyAct('KeyW'), 'sell')
    assert.equal(keyAct('KeyR'), 'repair')
    assert.equal(keyAct('KeyE'), undefined)
  })
}

test('confirm sell: one building shows confirm on W', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const wall = build('Wall', GATE)
  run(BUILT_SECONDS)
  look(g, p.id, [wall.id])
  ui.confirmSell = true
  assert.equal(shown('W')?.state, 'confirm')
  assert.equal(keyAct('KeyW'), 'sell')
})

test('confirm sell: a group of two own Walls shows confirm on W', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const first = build('Wall', GATE)
  const second = build('Wall', TOWER)
  run(BUILT_SECONDS)
  look(g, p.id, [first.id, second.id])
  ui.confirmSell = true
  assert.equal(shown('W')?.state, 'confirm')
  assert.equal(keyAct('KeyW'), 'sell')
})

const MARKET_ROWS: [string, boolean, number, number][] = [
  ['no Shift', false, market.lot, market.price],
  ['Shift', true, market.lot * bulk, SHIFT_BUY_GOLD],
]
for (const [name, shift, crystal, gold] of MARKET_ROWS) {
  test(`market ${name}: A buys ${crystal} crystal for ${gold} gold, S sells`, () => {
    const { g, p, build, run } = arena()
    p.gold = FUNDS
    const stall = build('Market', MARKET)
    run(BUILT_SECONDS)
    look(g, p.id, [stall.id])
    ui.shift = shift
    assert.equal(keyAct('KeyA'), 'trade:buy')
    assert.equal(keyAct('KeyS'), 'trade:sell')
    assert.deepEqual(shown('A')?.cost, { g: gold, c: 0 })
    assert.equal(shown('A')?.badge, TEXT.tray.plus(String(crystal)))
  })
}

test('burrow: A trains a Builder, D and F open a grid, and each grid buys tier 1 on Q, tier 2 on W and so on', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const burrow = build('Burrow', HOME)
  run(BUILT_SECONDS)
  look(g, p.id, [burrow.id])
  const acts = (keys: string) => keys.split('').map((key) => keyAct('Key' + key))
  assert.deepEqual(acts('ASDF'), ['train:Builder:1', undefined, 'grid:Mole', 'grid:Cart'])
  assert.equal(shown('A')?.name, 'Armadillo')
  assert.equal(shown('A')?.icon, 'unit:Builder:1')
  const tiers = { Mole: 8, Cart: 3 }
  for (const kind of ['Mole', 'Cart'] as const) {
    ui.grid = kind
    const want = Array.from({ length: 8 }, (_, i) => (i < tiers[kind] ? `train:${kind}:${i + 1}` : undefined))
    assert.deepEqual(acts('QWERASDF'), want)
    assert.equal(view()?.back, true)
  }
})

test('every Mole tier has a key in its grid', () => assert.ok(moles.length <= 8))

test('builder: a trained Armadillo gives one Shaft per tier on Q to F', () => {
  const { g, p, build, run } = arena()
  p.gold = p.crystal = FUNDS
  const burrow = build('Burrow', HOME)
  run(BUILT_SECONDS)
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  run(builder.seconds)
  look(g, p.id, [g.own(p, 'Builder').at(-1)!.id])
  const want = buildings.Shaft.map((_, i) => `place:Shaft:${i + 1}`)
  assert.deepEqual(
    SHAFT_KEYS.split('').map((key) => keyAct('Key' + key)),
    want,
  )
})

test('builder: an Armadillo still training gives no key', () => {
  const { g, p, build, run } = arena()
  p.gold = p.crystal = FUNDS
  const burrow = build('Burrow', HOME)
  run(BUILT_SECONDS)
  g.command(p, { action: 'train', key: 'Builder', id: burrow.id })
  look(g, p.id, [g.own(p, 'Builder').at(-1)!.id])
  assert.ok(SHAFT_KEYS.split('').every((key) => keyAct('Key' + key) === undefined))
})

test('build panel: key S gives nothing', () => {
  const { g, p } = arena()
  look(g, p.id, [], 'build')
  assert.equal(keyAct('KeyS'), undefined)
})

test('hall: S trains a Sellsword', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const hall = build('Hall', HALL)
  run(BUILT_SECONDS)
  look(g, p.id, [hall.id])
  assert.equal(keyAct('KeyS'), 'train:Sellsword:1')
})

const SHOP_ROWS: [Key, string][] = [
  ['Q', 'buy:Claw'],
  ['W', 'buy:Bracers'],
  ['E', 'buy:Cloak'],
  ['R', 'buy:Ring'],
  ['A', 'buy:Armour'],
  ['S', 'buy:Pauldron'],
  ['D', 'buy:Helmet'],
  ['F', 'buy:Boots'],
]
for (const [key, act] of SHOP_ROWS) {
  test(`shop: Key${key} gives ${act}`, () => {
    const { g, r } = arena()
    look(g, r.id, [], 'shop')
    assert.equal(keyAct('Key' + key), act)
  })
}

test('shop: an empty Bracers slot past its last level, Ring and Cloak still show', () => {
  const { g, r } = arena()
  look(g, r.id, [], 'shop')
  ui.levels.shop = PAST_BRACERS
  assert.equal(keyAct('KeyW'), undefined)
  assert.equal(keyAct('KeyE'), 'buy:Cloak')
  assert.equal(keyAct('KeyR'), 'buy:Ring')
})

test('shop: T is the crystal purchase, Digit3 starts selling', () => {
  const { g, r } = arena()
  look(g, r.id, [], 'shop')
  assert.equal(keyAct('KeyT'), 'crystal')
  assert.equal(keyAct('Digit3'), 'selling')
})

test('shop selling: the bag keys sell slots 1 and 2, the rest do nothing, every grid cell stays quiet', () => {
  const { g, r, run } = arena()
  r.gold = FUNDS
  g.command(r, { action: 'buy', key: 'Claw' })
  g.command(r, { action: 'buy', key: 'Bracers' })
  run(1)
  look(g, r.id, [], 'shop')
  ui.selling = true
  assert.equal(keyAct('KeyQ'), 'sellItem:1')
  assert.equal(keyAct('KeyW'), 'sellItem:2')
  assert.equal(keyAct('KeyE'), undefined)
  assert.equal(keyAct('KeyR'), undefined)
  assert.equal(keyAct('KeyF'), undefined)
  const cells = Object.values(view()?.cells ?? {})
  assert.equal(cells.length, SHOP_ROWS.length)
  for (const cell of cells) assert.equal((cell as Cell).state, 'quiet')
  g.command(r, { action: 'sellItem', tier: 1 })
  look(g, r.id, [], 'shop')
  ui.selling = true
  assert.equal(keyAct('KeyQ'), undefined)
  assert.equal(keyAct('KeyW'), 'sellItem:2')
})

test('gnome looks at another Gnome: S sends gold, D donates, F follows', () => {
  const { g, p, q } = arena(2)
  look(g, p.id, [q.unit.id])
  assert.equal(keyAct('KeyS'), 'give:gold')
  assert.equal(keyAct('KeyD'), 'give:resource')
  assert.equal(keyAct('KeyF'), 'follow:' + q.unit.id)
  assert.equal(shown('S')?.text, String(gifts.gold))
  assert.equal(shown('D')?.text, String(gifts.crystal))
})

test('gnome looks at another Gnome with Shift: the gifts are ten times', () => {
  const { g, p, q } = arena(2)
  look(g, p.id, [q.unit.id])
  ui.shift = true
  assert.equal(shown('S')?.text, num(gifts.gold * bulk))
  assert.equal(shown('D')?.text, num(gifts.crystal * bulk))
})

test('fiend looks at a visible Gnome: A attacks, F follows', () => {
  const { g, r, p } = arena(1)
  Object.assign(r.unit, { x: p.unit.x + 1, y: p.unit.y })
  look(g, r.id, [p.unit.id])
  assert.equal(keyAct('KeyA'), 'attack')
  assert.equal(keyAct('KeyF'), 'follow:' + p.unit.id)
})

test('gnome looks at a visible Fiend: his gear shows and there is no attack key', () => {
  const { g, r, p } = arena(1)
  r.gold = FUNDS
  g.command(r, { action: 'buy', key: 'Claw' })
  Object.assign(r.unit, { x: p.unit.x + 1, y: p.unit.y })
  look(g, p.id, [r.unit.id])
  assert.deepEqual(view()?.gearRow, r.items)
  assert.equal(keyAct('KeyA'), undefined)
})

test('own cart: E boards, A loads, S stops, D unloads, F jumps', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const burrow = build('Burrow', HOME)
  run(BUILT_SECONDS)
  g.command(p, { action: 'train', key: 'Cart', tier: 1, id: burrow.id })
  run(BUILT_SECONDS)
  const cart = g.own(p, 'Cart')[0]
  look(g, p.id, [cart.id])
  assert.equal(keyAct('KeyE'), 'cart:board')
  assert.equal(keyAct('KeyA'), 'cart:load')
  assert.equal(keyAct('KeyS'), 'cart:stop')
  assert.equal(keyAct('KeyD'), 'cart:unload')
  assert.equal(keyAct('KeyF'), 'jump')
})

test('own cart while riding: E exits and dock B has no act', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const burrow = build('Burrow', HOME)
  run(BUILT_SECONDS)
  g.command(p, { action: 'train', key: 'Cart', tier: 1, id: burrow.id })
  run(BUILT_SECONDS)
  const cart = g.own(p, 'Cart')[0]
  g.command(p, { action: 'cart', key: 'board', id: cart.id })
  look(g, p.id, [cart.id])
  assert.equal(keyAct('KeyE'), 'cart:exit')
  assert.equal(dockCells().B?.act, undefined)
})

test('closed: nothing inspected gives no view and the Gnome spells on Z and X', () => {
  const { g, p } = arena()
  look(g, p.id)
  assert.equal(view(), undefined)
  assert.equal(keyAct('KeyZ'), 'spell:Snare')
  assert.equal(keyAct('KeyX'), 'spell:Blink')
  assert.equal(keyAct('KeyB'), 'build')
})

test('closed: the Fiend opens the shop from B', () => {
  const { g, r } = arena()
  look(g, r.id)
  assert.equal(keyAct('KeyB'), 'shop')
})

test('closed: a Spirit has no B and casts Hex, Veil, Surge and Haste on Z X C V', () => {
  // A living Gnome is needed for the revive to go through.
  const { g, p, enter } = match(2)
  enter('Spirit')
  look(g, p.id)
  assert.equal(keyAct('KeyB'), undefined)
  assert.equal(keyAct('KeyZ'), 'spell:Hex')
  assert.equal(keyAct('KeyX'), 'spell:Veil')
  assert.equal(keyAct('KeyC'), 'spell:Surge')
  assert.equal(keyAct('KeyV'), 'spell:Haste')
})

test('dead Gnome before 5:00 solo: S practices as a Spirit', () => {
  const { g, p, r } = match(1)
  hurt(g, r, p.unit, 99)
  g.step()
  look(g, p.id)
  assert.equal(keyAct('KeyS'), 'practice:Spirit')
})

test('dead Gnome before 5:00 in a room: S has no act', () => {
  const { g, p, r } = match(1)
  hurt(g, r, p.unit, 99)
  g.step()
  look(g, p.id)
  ui.multi = { playing: true } as never
  assert.equal(keyAct('KeyS'), undefined)
})

test('dead Gnome after 5:00 solo: S revives as a Spirit and D as a Hound', () => {
  const { g, p, r, skipTo } = match(1)
  skipTo(spirits.unlock)
  hurt(g, r, p.unit, 99)
  g.step()
  look(g, p.id)
  assert.equal(keyAct('KeyS'), 'revive:Spirit')
  assert.equal(keyAct('KeyD'), 'revive:Hound')
})

test('dead Gnome after 5:00 with the Hound slots full: D has no act', () => {
  const { g, p, r, skipTo } = match(GNOMES_FOR_HOUNDS)
  skipTo(spirits.unlock)
  for (const other of g.players.slice(-spirits.maxHounds)) {
    hurt(g, r, other.unit, 99)
    g.step()
    g.command(other, { action: 'revive', key: 'Hound' })
  }
  hurt(g, r, p.unit, 99)
  g.step()
  look(g, p.id)
  assert.equal(g.hounds, spirits.maxHounds)
  assert.equal(keyAct('KeyD'), undefined)
})

test('board build set with an own Tower inspected: view is undefined', () => {
  const { g, p, build, run } = arena()
  p.gold = FUNDS
  const tower = build('Tower', TOWER)
  run(BUILT_SECONDS)
  const board = look(g, p.id, [tower.id])
  board.build = 'Tower'
  assert.equal(view(), undefined)
})

test('dead Gnome with himself inspected: S does not stop', () => {
  const { g, p, r } = match(2)
  look(g, p.id, [p.id])
  ui.lastHero = ui.s.units.find((u) => u.id === p.id)
  assert.equal(keyAct('KeyS'), 'stop')
  hurt(g, r, p.unit, 99)
  g.step()
  ui.s = g.view(p.id)
  assert.equal(keyAct('KeyS'), undefined)
  ui.lastHero = undefined
})
