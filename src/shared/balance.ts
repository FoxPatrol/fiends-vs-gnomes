export const maps = ['Cinder Hollow', 'Blackbriar Basin', 'Drowned Reach']
export const start = 40,
  hz = 20
// Seconds before anything can be built where a building was destroyed.
export const rebuildDelay = 1
export const support = ['Snare', 'Surge', 'Barrier', 'Ward']
export const mobility = ['Blink', 'Long Blink', 'Fleet', 'Veil', 'Rally']
// Seconds and tiles. Cast 0 is instant. A target means the player aims it; aimed without a range reaches the whole map.
export type Spell = {
  cooldown: number
  cast: number
  target?: 'Fiend' | 'Gnome' | 'Building' | 'Ground'
  range?: number
  radius?: number
}
export const spells: Record<string, Spell> = {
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
// Scan by Boots level, from the first level that has it.
export const scans = { boots: 8, radius: [13, 14, 15, 16, 19, 22, 25], cooldown: [30, 30, 30, 30, 25, 20, 15] }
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
  need?: [string, number]
}
function tier(g: number, hp: number, size = 2, c = 0, extra: Partial<Tier> = {}): Tier {
  return { g, c, hp, size, seconds: 5, rate: 0, dmg: 0, range: 0, armor: 0, ...extra }
}
const mintNeeds: ([string, number] | undefined)[] = [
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
export const buildings: Record<string, Tier[]> = {
  Mint: mintNeeds.map((need, i) =>
    tier(i ? 25 * 2 ** i : 0, 10 * 2 ** i, 4, i >= 5 ? 2 ** i : 0, { rate: 2 ** i, need }),
  ),
  Wall: [
    50, 70, 110, 170, 210, 320, 640, 1280, 2560, 5120, 10240, 20480, 40960, 81920, 163840, 327680, 655360,
    1310720,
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
export const descriptions: Record<string, string> = {
  Mint: 'Produces gold. Build one first.',
  Wall: 'Seal the middle of a four-tile entrance.',
  Tower: 'Fires automatically. Place behind a wall.',
  Market: 'Trade crystal and unlock higher tiers.',
  Burrow: 'Train Moles to mine crystal and builders to dig shafts.',
  Library: 'Unlock advanced towers and Lanterns.',
  Lantern: 'Reveal invisible enemies within 10 tiles. Sight 20.',
  Hall: 'Hire ranged Sellswords.',
  Granary: 'Raise the Mole cap by 5.',
  Shaft: 'Consume a shaft builder for passive gold.',
}
export const moles = [512, 1024, 2048, 4096, 20480, 81920, 262144, 1e6].map((g, i) =>
  tier(g, 8, 1, 0, { rate: [0.125, 0.25, 0.5, 1, 6, 36, 216, 1296][i] }),
)
export const moleCap = (granaries: number) => 15 + 5 * granaries
export const swords = [128, 256, 512, 1024, 2048, 4096, 8192, 8192, 22000, 5e6, 1e7].map((g, i) =>
  tier(g, i === 10 ? 200000 : 40 * 2 ** i, 1, [0, 0, 0, 16, 48, 112, 240, 10480, 41500, 2e6, 2.5e6][i], {
    dmg: [8, 16, 32, 64, 128, 400, 800, 40296, 160000, 524270, 1572810][i],
    range: [6, 6, 6, 7, 7, 7, 8, 9, 10, 13, 6][i],
  }),
)
export type Item = { name: string; level: number; g: number; c: number; value: number; label: string }
export const itemSlots = 6
// What the Fiend and the Hounds pay at the Pit for one crystal.
export const crystalPrice = { g: 64000, c: 0 }
export const gear: Record<string, Item[]> = {}
function line(name: string, values: number[], unit: string, offset = 0) {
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

// Tiles per second without boots. Prowl scales the whole speed by prowl / base.
export const fiendSpeed = { base: 5.25, prowl: 7 }
// Tiles per second for the units a Gnome owns.
export const ownedSpeed: Record<string, number> = { Cart: 5, Mole: 10 / 3, Sellsword: 10 / 3 }
// Health of a Gnome and of a Spirit, who shares all of a Gnome's base stats.
export const gnomeHP = 10
export const spirits = { unlock: 300, respawn: 60, maxHounds: 3, houndHP: 350, aura: 3 }
export const carts = [
  { g: 1024, c: 0, hp: 100, seats: 5 },
  { g: 4096, c: 0, hp: 1000, seats: 10 },
  { g: 20480, c: 0, hp: 10000, seats: 15 },
]
export const jump = { range: 10, cooldown: 15 }

// A raid has to fund a trip back to the Pit before the next base upgrades.
export const eliminationGold = (gnomes: number) => (gnomes >= 3 ? 700 : gnomes === 2 ? 200 : 0)
