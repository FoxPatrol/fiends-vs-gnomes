import { parseArgs } from 'node:util'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import type { Player } from '../src/sim/player.ts'
import type { Entity } from '../src/shared/model.ts'
import { hz, isBuilding } from '../src/shared/balance.ts'

// Game seconds between the status lines.
const LINE_SECONDS = 20
const USAGE = 'usage: node tools/match.ts [map] [gnomes] [seed] [seconds] [--events] [--refused] [--json]'

// What a tick looked like, for --events and --refused.
type Snap = { alive: boolean[]; refused: number[]; atPit: boolean; buildings: Map<number, Entity> }
type Streak = { first: number; last: number; count: number; key: string; message: string }

function usage(): never {
  console.error(USAGE)
  process.exit(1)
}

function parseCli() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { events: { type: 'boolean' }, refused: { type: 'boolean' }, json: { type: 'boolean' } },
    })
  } catch {
    return usage()
  }
}
const args = parseCli()
const nums = args.positionals.map(Number)
if (nums.length > 4 || nums.some(Number.isNaN)) usage()
const [map = 0, gnomes = 3, seed = 10, seconds = 900] = nums
const json = !!args.values.json
const watch = !!(args.values.events || args.values.refused)

const g = new Game(loadMap(map), { map, gnomes, hunt: true, support: 'Snare', mobility: 'Blink' }, seed)
const p = g.fiend
p.bot = true
const streaks = new Map<number, Streak>()

const fmt = (t: number) => t.toFixed(1)
const label = (id: number) => (id ? `G${id}` : 'fiend')

// Any other line first closes open refusal streaks, so the output stays in time order.
function emit(type: string, data: object, text: string) {
  if (type !== 'refusal') for (const id of [...streaks.keys()]) flush(id)
  console.log(json ? JSON.stringify({ type, ...data }) : text)
}

function snap(): Snap {
  return {
    alive: g.players.map((a) => a.active),
    refused: g.players.map((a) => a.refused),
    atPit: g.atPit(p),
    buildings: new Map(g.units.filter((u) => isBuilding(u.kind)).map((u) => [u.id, u])),
  }
}

function event(type: string, who: string, text: string) {
  emit(type, { t: g.t, player: who }, `t=${fmt(g.t)} ${who} ${text}`)
}

// Repeats fold into one line, printed when the streak ends. Numbers are ignored: "Need 6 more gold" folds with "Need 5 more gold".
function refuse(a: Player, t: number) {
  const key = a.notice.replace(/\d+/g, '#')
  const s = streaks.get(a.id)
  if (s && s.key === key) {
    s.last = t
    s.count++
    return
  }
  if (s) flush(a.id)
  streaks.set(a.id, { first: t, last: t, count: 1, key, message: a.notice })
}

function flush(id: number) {
  const s = streaks.get(id)
  if (!s) return
  streaks.delete(id)
  const range = s.count > 1 ? `-${fmt(s.last)}` : ''
  const times = s.count > 1 ? ` x${s.count}` : ''
  emit(
    'refusal',
    { t: s.first, last: s.last, player: label(id), count: s.count, message: s.message },
    `t=${fmt(s.first)}${range} ${label(id)} refused${times}: ${s.message}`,
  )
}

function compare(prev: Snap, now: Snap) {
  g.players.forEach((a, i) => {
    if (args.values.events && prev.alive[i] !== now.alive[i]) {
      if (now.alive[i]) event('revival', label(a.id), `revived as ${a.unit.kind}`)
      else event('death', label(a.id), 'died')
    }
    if (args.values.refused && now.refused[i] !== prev.refused[i]) refuse(a, now.refused[i])
  })
  if (args.values.events) {
    for (const [id, b] of prev.buildings) {
      if (!now.buildings.has(id)) event('building', label(b.owner), `${b.kind} destroyed`)
    }
    if (!prev.atPit && now.atPit) event('pit', 'fiend', 'entered the Pit')
  }
}

function status() {
  const u = p.unit
  const fiend = {
    x: Math.round(u.x),
    y: Math.round(u.y),
    hp: Math.round(u.hp),
    maxHp: u.max,
    gold: Math.round(p.gold),
    scout: p.scout,
    order: p.order ? { action: p.order.action, target: p.order.target ?? null } : null,
    path: p.order?.path.length ?? 0,
    items: p.items.map((a) => a.name[0] + a.level),
  }
  const others = g.players.slice(1).map((a) => ({
    id: a.id,
    status: a.active ? 'alive' : 'dead',
    role: a.unit.kind,
    units: g
      .own(a)
      .map((x) => x.kind[0] + x.level)
      .join(' '),
    gold: Math.round(a.gold),
    income: a.income,
  }))
  const order = fiend.order ? `${fiend.order.action}>${fiend.order.target ?? '-'}` : '-'
  const gnomeText = others.map((o) =>
    [`G${o.id}`, o.status, o.role, o.units, `gold=${o.gold}`, `+${o.income.toFixed(1)}/s`].filter(Boolean).join(' '),
  )
  emit(
    'status',
    { t: g.t, fiend, gnomes: others },
    `t=${fmt(g.t)} fiend=(${fiend.x},${fiend.y}) hp=${fiend.hp}/${fiend.maxHp} gold=${fiend.gold} scout=${fiend.scout} order=${order} path=${fiend.path} items=[${fiend.items.join(' ')}] | ${gnomeText.join(' | ')}`,
  )
}

const period = LINE_SECONDS * hz
let prev = watch ? snap() : undefined
for (let i = 0; i < seconds * hz && !g.winner; i++) {
  g.step()
  if (prev) {
    const now = snap()
    compare(prev, now)
    prev = now
  }
  if (i % period === period - 1) status()
}
const winner = g.winner || 'none'
emit('end', { winner, t: g.t }, `${winner} ${g.t}`)
