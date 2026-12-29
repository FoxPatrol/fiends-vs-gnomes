import type { Kind, Role } from './model.ts'
import { nameOf } from './text.ts'
export const maps = ['Cinder Hollow', 'Blackbriar Basin', 'Drowned Reach']
// Fewest and most players each map suits, as in maps.md. A hint for the menu: any number may play any map.
export const mapPlayers = [
  [2, 4],
  [5, 8],
  [6, 8],
]
export const start = 40,
  hz = 20
// Seconds before anything can be built where a building was destroyed.
export const rebuildDelay = 1
export type SpellKey =
  | 'Hex'
  | 'Haste'
  | 'Snare'
  | 'Surge'
  | 'Ward'
  | 'Barrier'
  | 'Blink'
  | 'Long Blink'
  | 'Fleet'
  | 'Veil'
  | 'Rally'
  | 'Recall'
  | 'Prowl'
  | 'Silent Claws'
  | 'Scan'
export type BuildingKind =
  'Mint' | 'Wall' | 'Tower' | 'Market' | 'Burrow' | 'Library' | 'Lantern' | 'Hall' | 'Granary' | 'Shaft'
export type ItemName = 'Claw' | 'Pauldron' | 'Armour' | 'Bracers' | 'Helmet' | 'Boots' | 'Ring' | 'Cloak'
// Every timed spell, plus the veil a Spirit spawns with.
export type Effect = Exclude<SpellKey, 'Blink' | 'Long Blink' | 'Fleet' | 'Rally' | 'Recall'> | 'Spawn'
export const support: SpellKey[] = ['Snare', 'Surge', 'Barrier', 'Ward']
export const mobility: SpellKey[] = ['Blink', 'Long Blink', 'Fleet', 'Veil', 'Rally']
// Seconds and tiles. Cast 0 is instant. A target means the player aims it; aimed without a range reaches the whole map.
export type Spell = {
  cooldown: number
  cast: number
  target?: 'Fiend' | 'Gnome' | 'Building' | 'Ground'
  range?: number
  radius?: number
}
export const spells: Record<SpellKey, Spell> = {
  Hex: { cooldown: 60, cast: 1, target: 'Fiend', range: 6 },
  Haste: { cooldown: 45, cast: 1 },
  Snare: { cooldown: 45, cast: 1, target: 'Ground', range: 6, radius: 2 },
  Surge: { cooldown: 50, cast: 1, target: 'Building', range: 10 },
  Ward: { cooldown: 45, cast: 1, target: 'Building', range: 6 },
  Barrier: { cooldown: 50, cast: 1, target: 'Ground', range: 6 },
  Blink: { cooldown: 20, cast: 1, target: 'Ground', range: 8 },
  'Long Blink': { cooldown: 60, cast: 1, target: 'Ground' },
  Fleet: { cooldown: 0, cast: 0 },
  Veil: { cooldown: 35, cast: 0 },
  Rally: { cooldown: 60, cast: 3, target: 'Gnome', range: 40 },
  Recall: { cooldown: 180, cast: 1 },
  Prowl: { cooldown: 60, cast: 0 },
  'Silent Claws': { cooldown: 30, cast: 0 },
  Scan: { cooldown: 30, cast: 1, target: 'Ground' },
}
export const isSpell = (key: string): key is SpellKey => Object.hasOwn(spells, key)
// Scan by Boots level, from the first level that has it.
export const scans = { boots: 8, radius: [13, 14, 15, 16, 19, 22, 25], cooldown: [30, 30, 30, 30, 25, 20, 15] }
// How long each timed effect lasts, in seconds.
export const durations: Record<Effect, number> = {
  Snare: 4,
  Hex: 6,
  Haste: 10,
  Veil: 10,
  Prowl: 10,
  Spawn: 10,
  'Silent Claws': 15,
  Surge: 4,
  Ward: 6,
  Barrier: 6,
  Scan: 12,
}
// Cooldown in seconds for a spell a role casts. A Spirit's Veil has a longer cooldown.
export const cooldownOf = (role: Role, key: SpellKey) =>
  role === 'Spirit' && key === 'Veil' ? spirits.veilCooldown : spells[key].cooldown
export type Tier = {
  g: number
  c: number
  hp: number
  size: number
  seconds: number
  rate: number
  dmg: number
  range: number
  armor: number
  need?: [BuildingKind, number]
}
function tier(g: number, hp: number, size = 2, c = 0, extra: Partial<Tier> = {}): Tier {
  return { g, c, hp, size, seconds: 5, rate: 0, dmg: 0, range: 0, armor: 0, ...extra }
}
const mintNeeds: ([BuildingKind, number] | undefined)[] = [
  undefined,
  ['Wall', 1],
  ['Wall', 4],
  ['Market', 1],
  ['Wall', 6],
  ['Market', 2],
  ['Wall', 9],
  ['Wall', 11],
  ['Wall', 12],
  ['Wall', 13],
]
export const buildings: Record<BuildingKind, Tier[]> = {
  Mint: mintNeeds.map((need, i) =>
    tier(i ? 25 * 2 ** i : 0, 10 * 2 ** i, 4, i >= 5 ? 2 ** i : 0, { rate: 2 ** i, need }),
  ),
  Wall: [
    50, 70, 110, 170, 210, 320, 640, 1280, 2560, 5120, 10240, 20480, 40960, 81920, 163840, 327680, 655360, 1310720,
  ].map((hp, i) =>
    tier(i === 17 ? 1e6 : 4 * 2 ** i, hp, 2, [32, 64, 128, 256, 516, 1020, 2024, 1e6][i - 10] || 0, {
      seconds: i ? 4 : 5,
      armor: i === 17 ? 0.7 : i === 16 ? 0.44 : Math.max(0, i - 4) * 0.02,
    }),
  ),
  Tower: [1, 2, 4, 8, 16, 32, 64, 128, 400, 700, 40960, 160000, 262135].map((dmg, i) =>
    tier(
      i === 12 ? 1e6 : i >= 10 ? 0 : i ? 8 * 2 ** i : 16,
      40,
      2,
      [16, 32, 64, 128, 10240, 20480, 750000][i - 6] || 0,
      {
        seconds: 4,
        dmg,
        range: [6, 6, 6, 6, 6, 7, 7, 7, 7, 8, 9, 10, 11][i],
        need: i >= 9 ? ['Library', 1] : i >= 2 ? ['Market', i >= 6 ? 3 : i >= 4 ? 2 : 1] : undefined,
      },
    ),
  ),
  Market: [tier(64, 20, 4), tier(256, 50, 4), tier(1024, 120, 4)],
  Burrow: [tier(256, 50, 4)],
  Library: [tier(0, 200, 4, 512)],
  Lantern: [tier(512, 10, 2, 0, { need: ['Library', 1] })],
  Hall: [tier(64, 20)],
  Granary: [tier(5e6, 100)],
  Shaft: [32, 256, 1024, 4096, 16384, 65536, 262144, 1e6].map((c, i) =>
    tier(0, 50, i === 0 ? 1 : i < 6 ? 2 : 4, c, { rate: i === 0 ? 1 : 2 * 4 ** i }),
  ),
}
export const descriptions: Record<BuildingKind, string> = {
  Mint: 'Produces gold. Build one first.',
  Wall: 'Seal the middle of a four-tile entrance.',
  Tower: 'Fires automatically. Place behind a wall.',
  Market: 'Trade crystal and unlock higher tiers.',
  Burrow: `Train ${nameOf('Mole')}s to mine crystal and ${nameOf('Builder')}s to dig shafts.`,
  Library: `Unlock advanced towers and ${nameOf('Lantern')}s.`,
  Lantern: 'Reveal invisible enemies within 10 tiles. Sight 20.',
  Hall: `Hire ranged ${nameOf('Sellsword')}s.`,
  Granary: `Raise the ${nameOf('Mole')} cap by 5.`,
  Shaft: `Uses up an ${nameOf('Builder')} for passive gold.`,
}
export const isBuilding = (kind: string): kind is BuildingKind => Object.hasOwn(buildings, kind)
export const tiersOf = (kind: string): Tier[] | undefined => (isBuilding(kind) ? buildings[kind] : undefined)
export const moles = [512, 1024, 2048, 4096, 20480, 81920, 262144, 1e6].map((g, i) =>
  tier(g, 8, 1, 0, { rate: [0.125, 0.25, 0.5, 1, 6, 36, 216, 1296][i] }),
)
export const moleCap = (granaries: number) => 15 + 5 * granaries
// Tiles from a Burrow to the closest crystal a new Mole may walk to.
export const mineReach = 26
export const swords = [128, 256, 512, 1024, 2048, 4096, 8192, 8192, 22000, 5e6, 1e7].map((g, i) =>
  tier(g, i === 10 ? 200000 : 40 * 2 ** i, 1, [0, 0, 0, 16, 48, 112, 240, 10480, 41500, 2e6, 2.5e6][i], {
    dmg: [8, 16, 32, 64, 128, 400, 800, 40296, 160000, 524270, 1572810][i],
    range: [6, 6, 6, 7, 7, 7, 8, 9, 10, 13, 6][i],
  }),
)
export type Item = { name: ItemName; level: number; g: number; c: number; value: number; label: string }
// An item in a bag. It keeps its slot, from 0, until it is sold.
export type OwnedItem = Item & { slot: number }
export const itemSlots = 6
// What the Fiend and the Hounds pay at the Pit for one crystal.
export const crystalPrice = { g: 64000, c: 0 }
export const gear = {} as Record<ItemName, Item[]>
function line(name: ItemName, values: number[], unit: string, offset = 0) {
  gear[name] = values.map((value, i) => {
    const n = i + offset
    return {
      name,
      level: i + 1,
      value,
      label: '+' + value + unit,
      g: n < 8 ? 100 * 2 ** n : 0,
      c: n < 8 ? 0 : (name === 'Boots' ? [1, 2, 8, 32, 128, 256, 512] : [1, 2, 8, 32, 160, 512])[n - 8],
    }
  })
}
line('Claw', [2, 4, 8, 16, 32, 64, 128, 256, 1280, 2560, 10240, 40960, 61440, 81920], ' damage')
line('Pauldron', [250, 500, 1000, 2000, 4000, 8000, 16000, 32000, 160000, 320000, 471000, 942000], ' health')
line('Armour', [9, 18, 27, 36, 45, 54, 63, 72, 92, 96, 98, 99, 99.5, 99.75], '% defence')
line('Bracers', [20, 40, 80, 100, 150, 200, 300, 400], '% attack speed')
line('Helmet', [6, 12, 24, 48, 96, 192, 384, 768, 3840, 7680, 20480], ' HP/s')
line(
  'Boots',
  Array.from({ length: 14 }, (_, i) => Math.round((i + 10) * 1.4) / 10),
  ' speed',
  1,
)
line('Ring', [7], ' sight', 1)
line('Cloak', [3], 's immunity', 1)
export const isItem = (name: string): name is ItemName => Object.hasOwn(gear, name)

// Tiles per second without boots. Prowl scales the whole speed by prowl / base.
export const fiendSpeed = { base: 5.25, prowl: 7 }
// Tiles per second for the units a Gnome owns.
export const ownedSpeed: Partial<Record<Kind, number>> = { Cart: 5, Mole: 10 / 3, Sellsword: 10 / 3, Builder: 10 / 3 }
// Health of a Gnome and of a Spirit, who shares all of a Gnome's base stats. Units: HP.
export const gnomeHP = 10
// Health of the Fiend. Units: HP.
export const fiendHP = 500
// Gold a role starts with. A Spirit has none.
export const startGold = { Fiend: 40, Gnome: 30, Hound: 40 }
// Gnome walk speed in tiles per second. headStart adds tiles per second until the match start time.
export const gnomeSpeed = { base: 3, headStart: 2 }
// The afterlife. unlock is when a dead Gnome may choose a side, respawn how long each later death lasts,
// both in seconds. aura is a Spirit's reach in tiles, auraBonus its multiplier on Towers and Moles inside.
export const spirits = {
  unlock: 300,
  respawn: 60,
  maxHounds: 3,
  houndHP: 350,
  houndSpeed: 3.5,
  aura: 3,
  auraBonus: 1.1,
  veilCooldown: 45,
}
export const carts = [
  { g: 1024, c: 0, hp: 100, seats: 5 },
  { g: 4096, c: 0, hp: 1000, seats: 10 },
  { g: 20480, c: 0, hp: 10000, seats: 15 },
]
export const jump = { range: 10, cooldown: 15 }
// Hunter attacks. damage in HP, delay in seconds between blows before Bracers.
export const attack = { damage: 5, delay: 1.5 }
// Shot speed in tiles per second, and the speed of a Snare shot.
export const shotSpeed = 20
export const snareSpeed = 10
// Pack speed: hunters within range tiles of another hunter move at speed times their speed.
export const pack = { range: 6, speed: 1.1 }
// Speed multipliers while Fleet, Haste, Veil or Silent Claws is up, for hunters and for Gnomes.
export const quick = { hunter: 1.2, gnome: 1.5 }
// Offsets from the Pit center. Spawn is the top-left tile of a two-tile hunter.
export const den = {
  // Ground footprints, centered on each model. The counter is the stall's front edge.
  props: {
    heartwell: { x: 0, y: 0, width: 2, depth: 2 },
    'imp-bazaar': { x: -2.5, y: -5, width: 3, depth: 2 },
    'claw-rack': { x: 2.5, y: -5, width: 3, depth: 2 },
    'fang-vault': { x: 5, y: -2, width: 2, depth: 2 },
  },
  spawn: { x: -4, y: 1 },
  shopRadius: 6.25,
  wellRadius: 4,
}

// Regen: delay in seconds after a hit, gnome HP per second, and the share of max HP per second at the Pit.
export const regen = { delay: 5, gnome: 1, pit: 0.1 }
// Repair: share of max HP per second for the first and second helper, and the most helpers per target.
export const repair = { first: 0.025, second: 0.0125, workers: 2 }
// Seconds of immunity after a Snare or Hex, plus perBoots for each Boots level above 1.
export const immunity = { base: 6, perBoots: 0.5 }
// Output multiplier while a Surge is up.
export const surgeBoost = 1.5
// Crowding: other owners' Mints or living Gnomes within range tiles cut output by loss each.
export const crowding = { range: 12, loss: 0.05 }

// A raid has to fund a trip back to the Pit before the next base upgrades.
export const eliminationGold = (gnomes: number) => (gnomes >= 3 ? 700 : gnomes === 2 ? 200 : 0)

// Tiles from a building to the builder who places it.
export const buildReach = 8
// Most of each kind a player may own. Units: count.
export const limits: Partial<Record<BuildingKind, number>> & Record<'Sellsword' | 'Builder', number> = {
  Mint: 1,
  Burrow: 1,
  Granary: 3,
  Sellsword: 10,
  Builder: 5,
}
// One Apprentice costs g gold and c crystal, and seconds to train. Health matches a Mole.
export const builder = { g: 0, c: 1, hp: 8, seconds: 5 }
// Seconds to demolish a building.
export const demolishSeconds = 2
// Gold per second a hunter earns on its own.
export const passiveIncome = 1
// Mining output multiplier on a rich seam ('$').
export const richSeam = 2
// What a bulk order (Shift held) multiplies: market lots, gifts and crystal bought at the Pit.
export const bulk = 10
// Crystal market. price, step (per lot traded) and spread are gold per lot, lot is crystal per lot.
// minSell the least a lot sells for, floor the lowest price.
export const market = { price: 155, step: 5, spread: 10, lot: 10, minSell: 20, floor: 30 }
// Gold to buy and gold to get for selling a number of lots at the current price.
export const tradePrice = (price: number, lots: number) => {
  let buy = 0,
    sell = 0
  for (let i = 0; i < lots; i++) {
    buy += price + market.step * i
    sell += Math.max(market.minSell, price - market.spread - market.step * i)
  }
  return { buy, sell }
}

// Sight radius in tiles. Hunters see wider on maps wider than wideMap tiles.
export const sightRange = { pit: 7, hunter: 9, hunterWide: 16, wideMap: 160, own: 8, Lantern: 20, detect: 10 }
// Extra sight from high Boots, in tiles.
export const bootsSight = (boots: number) => (boots >= 9 ? 7 : boots === 8 ? 3.5 : 0)
// First Tower or Sellsword level that fires fast. Others fire once a second.
const rapidFire: Partial<Record<Kind, number>> = { Tower: 13, Sellsword: 10 }
// Seconds between shots. A fast-firing level reloads in 0.2 s.
export const fireDelay = (kind: Kind, level: number) => (level >= (rapidFire[kind] ?? Infinity) ? 0.2 : 1)
// Gnome drops: perGnome drops per Gnome at start, value in gold, reach in tiles to pick one up.
export const drops = { perGnome: 12, value: 10, reach: 1.6 }
// Tiles within which a unit acquires a Gnome or a defender.
export const acquireRange = 12
// Tiles from a hunter's center to the nearest edge he can hit: his own half width, corners included.
export const attackReach = (size: number) => size * 0.71
// Gold left by selling a Mint of this level: none below level 2, then 25, 50, 100 and so on.
export const mintCache = (level: number) => (level > 1 ? 25 * 2 ** (level - 2) : 0)
// Gifts a player may send a friend: gold, crystal, and crystal for a hunter. None before `from` seconds.
export const gifts = { gold: 100, crystal: 10, hunterCrystal: 1, from: 10 }
// Seconds a Tower stays revealed to the Fiend after it fires at the Fiend.
export const towerReveal = 2
