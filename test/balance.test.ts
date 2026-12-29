import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  attack,
  bootsSight,
  buildings,
  carts,
  cooldownOf,
  fiendHP,
  fiendSpeed,
  fireDelay,
  gear,
  gnomeHP,
  gnomeSpeed,
  immunity,
  isSpell,
  mapPlayers,
  maps,
  market,
  mintCache,
  moles,
  scans,
  spirits,
  start,
  startGold,
  swords,
  type Tier,
} from '../src/shared/balance.ts'
import type { Role } from '../src/shared/model.ts'

const MD_FILE = new URL('../balance.md', import.meta.url)
const EPSILON = 1e-9
const MILLION = 1e6
const PERCENT = 100
const ITEMS = ['Claw', 'Pauldron', 'Armour', 'Helmet', 'Bracers'] as const
const ITEM_COLUMN = {
  Claw: 'Claw (damage)',
  Pauldron: 'Pauldron (health)',
  Armour: 'Armour (reduction)',
  Helmet: 'Helmet (health/s)',
  Bracers: 'Bracers (attack speed)',
} as const

const lines = readFileSync(MD_FILE, 'utf8').split('\n')

type Cost = { g: number; c: number }
type Table = { head: string[]; rows: string[][] }
type Row = { name: string; cell: (column: string) => string; where: (column: string) => string }

// The first line that starts with text.
function line(text: string): string {
  const found = lines.find((l) => l.startsWith(text))
  if (found === undefined) throw new Error(`balance.md has no line starting "${text}"`)
  return found
}

// The first capture of pattern in text.
function captured(text: string, pattern: RegExp): string {
  const m = text.match(pattern)
  if (!m) throw new Error(`balance.md text "${text}" does not match ${pattern}`)
  return m[1]
}

// Every table under a heading (nth heading that starts with the text), up to the next heading of the same or a higher level.
function tablesUnder(heading: string, nth = 0): Table[] {
  const at = lines.flatMap((l, i) => (l.startsWith(heading) ? [i] : []))[nth]
  if (at === undefined) throw new Error(`balance.md has no heading "${heading}"`)
  const level = heading.match(/^#+/)?.[0].length ?? 0
  const cells = (text: string) =>
    text
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim())
  const blocks: string[][] = []
  let block: string[] | undefined
  for (let i = at + 1; i < lines.length; i++) {
    const h = lines[i].match(/^(#+) /)
    if (h && h[1].length <= level) break
    if (!lines[i].startsWith('|')) {
      block = undefined
      continue
    }
    if (!block) blocks.push((block = []))
    block.push(lines[i])
  }
  return blocks.map((b) => ({ head: cells(b[0]), rows: b.slice(2).map(cells) }))
}

// The rows of one table, each with a way to read a column by its header.
function rowsOf(label: string, table: Table | undefined): Row[] {
  if (!table) throw new Error(`balance.md ${label}: table not found`)
  return table.rows.map((cells, i) => ({
    name: cells[0].replace(/ \(.*\)$/, ''),
    where: (column) => `balance.md ${label} table, row ${i + 1} (${cells[0]}), column "${column}"`,
    cell: (column) => {
      const at = table.head.indexOf(column)
      if (at === -1) throw new Error(`balance.md ${label} table has no column "${column}"`)
      return cells[at]
    },
  }))
}

function named(rows: Row[], name: string): Row {
  const row = rows.find((r) => r.name === name)
  if (!row) throw new Error(`balance.md has no row "${name}"`)
  return row
}

// A number as balance.md writes it: "1,024", "1 M", "1.31072 M", "12%", "+2", "1/8", "0.5 s",
// "3 x 524,270 per 0.2 s", "100,000 + 100,000 shield".
function quantity(text: string): number {
  const bare = text
    .replace(/\*/g, '')
    .trim()
    .replace(/^\+/, '')
    .replace(/\s+(shield|s|per .*)$/, '')
    .replace(/%$/, '')
  if (bare.includes(' x '))
    return bare
      .split(' x ')
      .map(term)
      .reduce((a, b) => a * b)
  return bare
    .split(' + ')
    .map(term)
    .reduce((a, b) => a + b)
}

function term(text: string): number {
  const t = text.trim()
  const fraction = t.match(/^(\d+)\/(\d+)$/)
  if (fraction) return Number(fraction[1]) / Number(fraction[2])
  const m = t.match(/^([\d.,]+)( M)?$/)
  if (!m) throw new Error(`balance.md: not a number "${text}"`)
  const n = Number(m[1].replace(/,/g, ''))
  return m[2] ? Math.round(n * MILLION) : n
}

// A price: "16,384 g, 128 C", "32 C", "1 crystal", "40 gold, 0 crystal", "+256 g", "free".
function cost(text: string): Cost {
  const t = text.replace(/\*/g, '').trim()
  if (t === 'free') return { g: 0, c: 0 }
  const out: Cost = { g: 0, c: 0 }
  for (const part of t.split(/,\s+/)) {
    const m = part.match(/^\+?(.+) (g|gold|C|crystal)$/)
    if (!m) throw new Error(`balance.md: not a price "${text}"`)
    out[m[2] === 'g' || m[2] === 'gold' ? 'g' : 'c'] += quantity(m[1])
  }
  return out
}

// A requirement such as "Wall 1" or "Market" (level 1). Blank means none.
function needs(text: string): [string, number] | undefined {
  if (!text) return undefined
  const m = text.match(/^(\w+)(?: (\d+))?$/)
  if (!m) throw new Error(`balance.md: not a requirement "${text}"`)
  return [m[1], m[2] ? Number(m[2]) : 1]
}

// md is what balance.md says, code is what the source says.
function agreeAt(where: string, md: unknown, code: unknown) {
  const message = `${where}: balance.md says ${JSON.stringify(md)}, code says ${JSON.stringify(code)}`
  if (typeof md === 'number' && typeof code === 'number') assert.ok(Math.abs(md - code) < EPSILON, message)
  else assert.deepEqual(code, md, message)
}

function agree(row: Row, column: string, md: unknown, code: unknown) {
  agreeAt(row.where(column), md, code)
}

const sectionCount = (label: string, rows: Row[], expected: number) =>
  assert.equal(rows.length, expected, `balance.md ${label} table row count`)

test('balance.md Mint table matches the Mint levels', () => {
  const heading = line('### Mint')
  const built = Number(captured(heading, /(\d+) s\)/))
  const rows = rowsOf('Mint', tablesUnder('### Mint')[0])
  sectionCount('Mint', rows, buildings.Mint.length)
  buildings.Mint.forEach((tier, i) => {
    const row = rows[i]
    assert.equal(
      tier.seconds,
      built,
      `balance.md Mint heading (${built} s), level ${i + 1}: code says ${tier.seconds} s`,
    )
    agree(row, 'Upgrade cost', cost(row.cell('Upgrade cost')), { g: tier.g, c: tier.c })
    agree(row, 'Gold/s', quantity(row.cell('Gold/s')), tier.rate)
    agree(row, 'Health', quantity(row.cell('Health')), tier.hp)
    agree(row, 'Needs', needs(row.cell('Needs')), tier.need)
  })
})

test('balance.md Mint gold cache line matches mintCache', () => {
  const text = line('Gold cache left by selling a Mint')
  const from = Number(captured(text, /levels (\d+) to \d+/))
  const to = Number(captured(text, /levels \d+ to (\d+)/))
  const values = captured(text, /: (.*) Fiend gold\./)
    .split(', ')
    .map(quantity)
  assert.equal(values.length, to - from + 1, 'balance.md Mint gold cache line count')
  values.forEach((value, i) => {
    agreeAt(`balance.md Mint gold cache line, level ${from + i}`, value, mintCache(from + i))
  })
})

test('balance.md Walls table matches the Wall tiers', () => {
  const heading = line('### Walls')
  const build = Number(captured(heading, /build (\d+) s/))
  const upgrade = Number(captured(heading, /upgrade (\d+) s/))
  const rows = rowsOf('Walls', tablesUnder('### Walls')[0])
  sectionCount('Walls', rows, buildings.Wall.length)
  buildings.Wall.forEach((tier: Tier, i) => {
    const row = rows[i]
    assert.equal(tier.seconds, i ? upgrade : build, `balance.md Walls heading, tier ${i + 1}`)
    agree(row, 'Upgrade cost', cost(row.cell('Upgrade cost')), { g: tier.g, c: tier.c })
    agree(row, 'Health', quantity(row.cell('Health')), tier.hp)
    agree(row, 'Damage reduction', quantity(row.cell('Damage reduction')) / PERCENT, tier.armor)
  })
})

test('balance.md Towers table matches the Tower tiers', () => {
  const heading = line('### Towers')
  const seconds = Number(captured(heading, /build and upgrade (\d+) s/))
  const hp = Number(captured(heading, /(\d+) health at every tier/))
  const rows = rowsOf('Towers', tablesUnder('### Towers')[0])
  sectionCount('Towers', rows, buildings.Tower.length)
  buildings.Tower.forEach((tier, i) => {
    const row = rows[i]
    assert.equal(tier.seconds, seconds, `balance.md Towers heading (${seconds} s), tier ${i + 1}`)
    assert.equal(tier.hp, hp, `balance.md Towers heading (${hp} health), tier ${i + 1}`)
    agree(row, 'Upgrade cost', cost(row.cell('Upgrade cost')), { g: tier.g, c: tier.c })
    agree(row, 'Damage', quantity(row.cell('Damage')), tier.dmg)
    agree(row, 'Range', quantity(row.cell('Range')), tier.range)
    agree(row, 'Seconds per shot', quantity(row.cell('Seconds per shot')), fireDelay('Tower', i + 1))
    agree(row, 'Needs', needs(row.cell('Needs')), tier.need)
  })
})

// The rows of the "Other buildings" table, by the name balance.md uses. Granary has no health cell.
const OTHER: [string, Tier][] = [
  ['Market', buildings.Market[0]],
  ['Market 2', buildings.Market[1]],
  ['Market 3', buildings.Market[2]],
  ['Library', buildings.Library[0]],
  ['Mole Burrow', buildings.Burrow[0]],
  ['Granary', buildings.Granary[0]],
  ['Sellsword Hall', buildings.Hall[0]],
  ['Watch Lantern', buildings.Lantern[0]],
]

test('balance.md other buildings table matches the code', () => {
  const rows = rowsOf('Other buildings', tablesUnder('### Other buildings')[0])
  sectionCount('Other buildings', rows, OTHER.length)
  for (const [name, tier] of OTHER) {
    const row = named(rows, name)
    agree(row, 'Cost', cost(row.cell('Cost')), { g: tier.g, c: tier.c })
    if (name !== 'Granary') agree(row, 'Health', quantity(row.cell('Health')), tier.hp)
  }
})

test('balance.md Moles table matches the mole kinds', () => {
  const rows = rowsOf('Moles', tablesUnder('### Moles')[0])
  sectionCount('Moles', rows, moles.length)
  moles.forEach((tier, i) => {
    const row = rows[i]
    agree(row, 'Cost', cost(row.cell('Cost')), { g: tier.g, c: tier.c })
    agree(row, 'Crystal/s (blue)', quantity(row.cell('Crystal/s (blue)')), tier.rate)
  })
})

test('balance.md Deep Shafts table matches the shaft levels', () => {
  const rows = rowsOf('Deep Shafts', tablesUnder('### Deep Shafts')[0])
  sectionCount('Deep Shafts', rows, buildings.Shaft.length)
  buildings.Shaft.forEach((tier, i) => {
    const row = rows[i]
    agree(row, 'Cost', cost(row.cell('Cost')), { g: tier.g, c: tier.c })
    agree(row, 'Gold/s', quantity(row.cell('Gold/s')), tier.rate)
    agree(row, 'Size', Number(row.cell('Size').split('x')[0]), tier.size)
  })
})

test('balance.md carts line matches carts', () => {
  const text = line('Carts:')
  const found = [...text.matchAll(/(\d+) seats ([\d,]+ g) \(([\d,]+)(?: health)?\)/g)]
  assert.equal(found.length, carts.length, 'balance.md carts line count')
  found.forEach((m, i) => {
    const where = `balance.md carts line, ${m[1]} seats`
    agreeAt(`${where}, seats`, Number(m[1]), carts[i].seats)
    agreeAt(`${where}, cost`, cost(m[2]), { g: carts[i].g, c: carts[i].c })
    agreeAt(`${where}, health`, quantity(m[3]), carts[i].hp)
  })
})

test('balance.md Sellswords table matches the Sellsword levels', () => {
  const rows = rowsOf('Sellswords', tablesUnder('### Sellswords')[0])
  sectionCount('Sellswords', rows, swords.length)
  swords.forEach((tier, i) => {
    const row = rows[i]
    agree(row, 'Cost', cost(row.cell('Cost')), { g: tier.g, c: tier.c })
    agree(row, 'Health', quantity(row.cell('Health')), tier.hp)
    agree(row, 'Damage', quantity(row.cell('Damage')), tier.dmg)
    agree(row, 'Range', quantity(row.cell('Range')), tier.range)
  })
})

test('balance.md item table matches gear for each price', () => {
  const rows = rowsOf('Items', tablesUnder('### Items')[0])
  sectionCount('Items', rows, Math.max(...ITEMS.map((name) => gear[name].length)))
  // The sentence under the table explains the top Pauldron, whose cell is blank.
  const topCrystal = Number(captured(line('The top Pauldron'), /\((\d+) crystal\)/))
  rows.forEach((row, i) => {
    const price = cost(row.cell('Price'))
    agree(row, 'Price', price, { g: gear.Claw[i].g, c: gear.Claw[i].c })
    for (const name of ITEMS) {
      const column = ITEM_COLUMN[name]
      const text = row.cell(column)
      if (!text && name === 'Pauldron' && price.c === topCrystal) continue
      agree(row, column, text ? quantity(text) : undefined, gear[name][i]?.value)
    }
  })
})

test('balance.md top Pauldron sentence adds up: health plus the same again as a shield', () => {
  const text = line('The top Pauldron')
  const topCrystal = Number(captured(text, /\((\d+) crystal\)/))
  const health = quantity(captured(text, /gives \+([\d,]+) health/))
  assert.ok(text.includes('the same again as a shield'), 'balance.md top Pauldron sentence wording')
  const top = gear.Pauldron.find((item) => item.g === 0 && item.c === topCrystal)
  agreeAt('balance.md top Pauldron sentence, health plus shield', health + health, top?.value)
})

test('balance.md boots table matches the boots', () => {
  const rows = rowsOf('Boots', tablesUnder('### Items')[1])
  sectionCount('Boots', rows, gear.Boots.length)
  rows.forEach((row, i) => {
    const level = i + 1
    const item = gear.Boots[i]
    agree(row, 'Price', cost(row.cell('Price')), { g: item.g, c: item.c })
    agree(row, 'Speed', quantity(row.cell('Speed')), item.value)
    agree(row, 'Extra spell immunity', quantity(row.cell('Extra spell immunity')), (level - 1) * immunity.perBoots)
    const sight = row.cell('Sight')
    agree(row, 'Sight', sight ? quantity(sight) : 0, bootsSight(level))
    const scan = row.cell('Scan (radius, cooldown)')
    const index = level - scans.boots
    agree(
      row,
      'Scan (radius, cooldown)',
      scan ? scan.split(', ').map(quantity) : undefined,
      index >= 0 ? [scans.radius[index], scans.cooldown[index]] : undefined,
    )
  })
})

// Each row with a cooldown cell that is not "passive" must match cooldownOf for the role.
function checkCooldowns(label: string, rows: Row[], role: Role) {
  for (const row of rows) {
    const cell = row.cell('Cooldown')
    if (cell === 'passive') continue
    const key = row.name === 'Spirit Veil' ? 'Veil' : row.name
    assert.ok(isSpell(key), `balance.md ${label}: "${row.name}" is not a spell`)
    agree(row, 'Cooldown', quantity(cell.split(', ')[0]), cooldownOf(role, key))
  }
}

test('balance.md Gnome ability cooldowns match cooldownOf', () => {
  checkCooldowns('Gnome abilities', rowsOf('Gnome abilities', tablesUnder('### Abilities')[0]), 'Gnome')
})

test('balance.md Fiend ability cooldowns match cooldownOf', () => {
  checkCooldowns('Fiend abilities', rowsOf('Fiend abilities', tablesUnder('### Abilities', 1)[0]), 'Fiend')
})

test('balance.md After death spell cooldowns match cooldownOf for a Spirit', () => {
  const rows = rowsOf('After death', tablesUnder('## After death')[0])
  for (const row of rows) {
    const m = row.cell('Value').match(/cooldown (\d+)/)
    if (!m) continue
    const key = row.name === 'Spirit Veil' ? 'Veil' : row.name
    assert.ok(isSpell(key), `balance.md After death: "${row.name}" is not a spell`)
    agree(row, 'Value', Number(m[1]), cooldownOf('Spirit', key))
  }
})

test('balance.md General table matches the head start', () => {
  const rows = rowsOf('General', tablesUnder('## General')[0])
  const head = named(rows, 'Head start').cell('Value')
  agreeAt('balance.md General table, row "Head start", seconds', quantity(captured(head, /^(\d+ s)/)), start)
  agreeAt(
    'balance.md General table, row "Head start", Gnome speed',
    Number(captured(head, /\+(\d+) speed/)),
    gnomeSpeed.headStart,
  )
})

test('balance.md Gnome health, speed and start gold match the code', () => {
  const rows = rowsOf('Gnomes', tablesUnder('## Gnomes')[0])
  agree(named(rows, 'Health'), 'Value', quantity(named(rows, 'Health').cell('Value').split(', ')[0]), gnomeHP)
  agree(named(rows, 'Move speed'), 'Value', quantity(named(rows, 'Move speed').cell('Value')), gnomeSpeed.base)
  agree(named(rows, 'Start'), 'Value', cost(named(rows, 'Start').cell('Value')).g, startGold.Gnome)
})

test('balance.md Fiend health, damage, attack time, speed and start gold match the code', () => {
  const rows = rowsOf('Fiend', tablesUnder('## Fiend')[0])
  agree(named(rows, 'Health'), 'Value', quantity(named(rows, 'Health').cell('Value')), fiendHP)
  agree(named(rows, 'Damage'), 'Value', quantity(named(rows, 'Damage').cell('Value')), attack.damage)
  agree(
    named(rows, 'Seconds per attack'),
    'Value',
    quantity(named(rows, 'Seconds per attack').cell('Value')),
    attack.delay,
  )
  agree(named(rows, 'Move speed'), 'Value', quantity(named(rows, 'Move speed').cell('Value')), fiendSpeed.base)
  agree(named(rows, 'Start'), 'Value', cost(named(rows, 'Start').cell('Value')).g, startGold.Fiend)
})

test('balance.md Hound health and speed and respawn match the code', () => {
  const rows = rowsOf('After death', tablesUnder('## After death')[0])
  const hound = named(rows, 'Hound').cell('Value')
  agreeAt('balance.md After death table, row "Hound", health', Number(captured(hound, /(\d+) health/)), spirits.houndHP)
  agreeAt(
    'balance.md After death table, row "Hound", speed',
    Number(captured(hound, /speed ([\d.]+)/)),
    spirits.houndSpeed,
  )
  agree(named(rows, 'Respawn'), 'Value', quantity(named(rows, 'Respawn').cell('Value')), spirits.respawn)
})

test('balance.md market start prices match market', () => {
  const text = line('10 C costs')
  const buy = quantity(captured(text, /costs ([\d,]+) g/))
  const sell = quantity(captured(text, /sells for ([\d,]+) g/))
  agreeAt('balance.md market start, buy price', buy, market.price)
  agreeAt('balance.md market start, sell price', sell, market.price - market.spread)
})

test('The player counts under the maps match maps.md', () => {
  const doc = readFileSync(new URL('../maps.md', import.meta.url), 'utf8')
  for (const [i, name] of maps.entries())
    assert.match(doc, new RegExp(`^\\| ${name} \\|.*\\| ${mapPlayers[i][0]} to ${mapPlayers[i][1]} \\|`, 'm'))
})
