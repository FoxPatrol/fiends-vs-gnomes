import test from 'node:test'
import assert from 'node:assert/strict'
import { Rooms, order, type Peer } from '../src/server/rooms.ts'
import type { Snapshot } from '../src/shared/model.ts'
import { LOAD_MS, type RoomInfo, type ChatLine, type OpenRoom } from '../src/shared/rooms.ts'
import { hz } from '../src/shared/balance.ts'
import { worlds } from './setup.ts'
import { defeat } from '../src/sim/afterlife.ts'

const settings = { map: 0, seats: 4, fill: true, difficulty: 'Standard' }
const profile = (name: string, role = 'Gnome') => ({ name, role, support: 'Ward', mobility: 'Blink' })
class Client implements Peer {
  info!: RoomInfo
  token = ''
  closed = false
  state!: Snapshot
  lines: ChatLine[] = []
  error = ''
  open: OpenRoom[] = []
  send(msg: Parameters<Peer['send']>[0]) {
    if ('world' in msg) return
    if ('me' in msg) {
      this.state = structuredClone(msg)
      return
    }
    switch (msg.type) {
      case 'ticket':
        this.token = msg.token
        break
      case 'room':
        this.info = structuredClone(msg.room)
        break
      case 'error':
        this.error = msg.message
        break
      case 'rooms':
        this.open = structuredClone(msg.rooms)
        break
      case 'history':
        this.lines = msg.lines.slice()
        break
      case 'chat':
        this.lines.push(msg.line)
        break
    }
  }
  close() {
    this.closed = true
  }
}
function setup(fill = true, role = 'Gnome') {
  const server = new Rooms(worlds)
  const a = new Client(),
    b = new Client(),
    c = new Client()
  server.receive(a, { action: 'create', profile: profile('A', role), settings: { ...settings, fill } })
  const code = a.info.code
  const room = server.rooms.get(code)!
  const join = (peer: Client, name: string, role = 'Gnome') =>
    server.receive(peer, { action: 'join', code: code.toLowerCase(), profile: profile(name, role) })
  const ready = (peer: Client) => server.receive(peer, { action: 'ready', value: true })
  const load = (...peers: Client[]) => {
    for (const peer of peers) server.receive(peer, { action: 'loaded' })
  }
  // Starts the match with everyone loaded, so the clock runs from the next tick.
  const launch = () => {
    server.receive(a, { action: 'launch' })
    load(a, b, c)
  }
  const chat = (peer: Client, text: string) => server.receive(peer, { action: 'chat', text })
  const resume = (peer: Client, old: Client) => server.receive(peer, { action: 'resume', code, token: old.token })
  return { server, a, b, c, room, join, ready, load, launch, chat, resume }
}
test('Group orders take ids only for group actions, with safe integers and a size cap', () => {
  assert.deepEqual(order({ action: 'mine', ids: [1, 2] }), { action: 'mine', ids: [1, 2] })
  assert.equal(order({ action: 'give', ids: [1] }), undefined)
  assert.equal(order({ action: 'mine', ids: 1 }), undefined)
  assert.equal(order({ action: 'mine', ids: [1.5] }), undefined)
  assert.equal(order({ action: 'mine', ids: new Array(201).fill(1) }), undefined)
  assert.ok(order({ action: 'mine', ids: new Array(200).fill(1) }))
})

test('Orders with an unknown action, a fraction or a long key are dropped', () => {
  const move = { action: 'move', x: 3, y: 4 }
  assert.deepEqual(order(move), move)
  const bad = [
    { action: 'practice' },
    { action: 'move', x: 3.5 },
    { action: 'move', x: '3' },
    { action: 'sell', id: 1.5 },
    { action: 'buy', tier: NaN },
    { action: 'buy', key: 'x'.repeat(33) },
    { action: 'buy', key: 1 },
  ]
  for (const msg of bad) assert.equal(order(msg), undefined, JSON.stringify(msg))
})
test('Lobby validates entries, restricts host actions, resets readiness and starts only with consent', () => {
  const { server, a, b, c, room, join, ready, launch } = setup(false)
  assert.match(a.info.code, /^[A-Z2-9]{6}$/)
  launch()
  assert.match(a.error, /friend/)
  join(b, 'a')
  assert.match(b.error, /taken/)
  join(b, 'B')
  server.receive(b, { action: 'settings', settings })
  server.receive(b, { action: 'launch' })
  assert.equal(room.settings.fill, false)
  launch()
  assert.match(a.error, /ready up/)
  ready(b)
  launch()
  assert.match(a.error, /Fiend/)
  server.receive(b, { action: 'profile', profile: profile('Other', 'Either') })
  assert.equal(a.info.players[1].name, 'B')
  assert.equal(a.info.players[1].ready, false)
  ready(b)
  server.receive(a, { action: 'settings', settings: { ...settings, fill: false, map: 1, seats: 2 } })
  join(c, 'C')
  assert.match(c.error, /full/)
  assert.equal(a.info.players[1].ready, false)
  ready(b)
  launch()
  assert.equal(room.game!.players.length, 2)
  assert.equal(room.game!.w.name, worlds[1].name)
  assert.equal(a.state.me, 1)
  assert.equal(b.state.me, 0)
  assert.equal(
    room.game!.players.some((p) => p.bot),
    false,
  )
  join(c, 'C')
  assert.match(c.error, /started/)
})
test('Bot fill covers unclaimed roles. Only Fiend volunteers participate in a tie', () => {
  for (const role of ['Gnome', 'Fiend']) {
    const { a, b, c, room, join, ready, launch } = setup(true, role)
    join(b, 'B', role)
    if (role === 'Fiend') {
      join(c, 'C', 'Either')
      ready(c)
    }
    ready(b)
    launch()
    const g = room.game!
    assert.equal(g.players.length, 4)
    assert.equal(g.fiend.bot, role === 'Gnome')
    if (role === 'Fiend') {
      assert.ok([a.state.me, b.state.me].includes(0))
      assert.ok(c.state.me > 0)
    }
    assert.equal(g.players[3].bot, true)
  }
})
test('Shared clock, individual orders and views, no solo cheats or cross-room actions', () => {
  const { server, a, b, room, join, ready, launch } = setup()
  join(b, 'B', 'Fiend')
  ready(b)
  launch()
  const g = room.game!
  assert.deepEqual(a.state.spells, ['Ward', 'Blink'])
  assert.equal(b.state.me, 0)
  assert.notEqual(a.state.me, b.state.me)
  assert.ok(!JSON.stringify(b.info).includes(a.token))
  const remote = g.w.plots[0].stand
  Object.assign(g.players[1].unit, remote)
  for (const action of ['start', 'practice', 'skip', 'speed']) server.receive(b, { action, key: 'rich', value: 8 })
  server.receive(a, { action: 'move', x: remote.x + 2, y: remote.y })
  server.receive(b, { action: 'move', x: 1, y: 2 })
  server.tick()
  assert.equal(a.state.t, 1 / hz)
  assert.equal(b.state.t, a.state.t)
  assert.equal(a.state.practice, false)
  assert.equal(a.state.speed, 1)
  assert.equal(a.state.order, 'Moving')
  assert.equal(b.state.order, 'Idle')
  assert.ok(!b.state.units.some((u) => u.id === a.state.me))
  assert.ok(a.state.units.some((u) => u.id === a.state.me))
})
test('A match waits until every player has loaded, for 5 seconds at most', () => {
  const { server, a, b, room, join, ready, load } = setup()
  join(b, 'B', 'Fiend')
  const start = (now: number) => {
    ready(b)
    server.receive(a, { action: 'launch' }, now)
  }
  start(1000)
  load(a)
  server.tick(1000 + LOAD_MS - 1)
  assert.equal(a.state.t, 0)
  load(b)
  server.tick(1000 + LOAD_MS - 1)
  assert.equal(a.state.t, 1 / hz)
  // A rematch waits again, and a player who never loads can't hold it past the limit.
  defeat(room.game!, room.game!.fiend)
  server.tick(7000)
  server.receive(a, { action: 'lobby' })
  start(8000)
  load(a)
  server.tick(8000 + LOAD_MS - 1)
  assert.equal(b.state.t, 0)
  server.tick(8000 + LOAD_MS)
  assert.equal(b.state.t, 1 / hz)
})
test('Lobby chat becomes two team channels, and Hounds lose Gnome history on conversion', () => {
  const { server, a, b, c, room, join, ready, launch, chat, resume } = setup()
  join(b, 'B')
  join(c, 'C', 'Fiend')
  chat(a, 'hello')
  assert.equal(c.lines[0].channel, 'Lobby')
  ready(b)
  ready(c)
  launch()
  assert.equal(c.lines.length, 0)
  chat(a, 'hold')
  chat(c, 'attack')
  assert.deepEqual(
    b.lines.map((l) => l.text),
    ['hold'],
  )
  assert.deepEqual(
    c.lines.map((l) => l.text),
    ['attack'],
  )
  const g = room.game!
  g.tick = 301 * hz
  defeat(g, g.players[b.state.me])
  server.receive(b, { action: 'revive', key: 'Hound' })
  server.tick()
  assert.equal(b.state.role, 'Hound')
  assert.deepEqual(b.lines, [])
  chat(b, 'hunting')
  assert.equal(c.lines.at(-1)?.channel, 'Hunters')
  assert.equal(a.lines.length, 1)
  server.disconnect(b)
  chat(a, 'private')
  chat(c, 'back')
  const d = new Client()
  resume(d, b)
  assert.deepEqual(
    d.lines.map((l) => l.text),
    ['hunting', 'back'],
  )
})
test('60 second grace, host migration, bot takeover and exclusive reclaim preserve the same player', () => {
  const { server, a, b, c, room, join, ready, launch, resume } = setup()
  join(b, 'B', 'Fiend')
  ready(b)
  launch()
  const p = room.game!.players[a.state.me]
  server.disconnect(a, 1000)
  server.tick(60999)
  assert.equal(p.bot, false)
  assert.equal(b.state.stats[a.state.me].left, false)
  assert.equal(b.info.host, a.info.you)
  server.tick(61000)
  assert.equal(p.bot, true)
  assert.equal(b.state.stats[a.state.me].left, true)
  assert.equal(b.info.host, b.info.you)
  assert.ok(p.order)
  const gold = p.gold
  resume(c, a)
  assert.equal(p.bot, false)
  assert.equal(c.state.stats[a.state.me].left, false)
  assert.equal(c.state.gold, gold)
  assert.equal(c.state.me, a.state.me)
  assert.equal(c.info.host, b.info.you)
  const other = new Client()
  resume(other, c)
  assert.equal(c.closed, true)
  server.disconnect(c)
  assert.equal(server.connections.size, 2)
  server.receive(other, { action: 'leave' })
  assert.equal(p.bot, true)
  const nope = new Client()
  resume(nope, other)
  assert.match(nope.error, /expired/)
})
test('Top bar stats mark only the Gnome who left, and filled seats are never left', () => {
  const { server, a, b, join, ready, launch } = setup()
  join(b, 'B', 'Fiend')
  ready(b)
  launch()
  assert.ok(b.state.stats.every((s) => !s.left))
  server.receive(a, { action: 'leave' })
  server.tick()
  assert.equal(b.state.stats[a.state.me].left, true)
  assert.equal(b.state.stats.filter((s) => s.left).length, 1)
})
test('Gnomes win when the Fiend leaves, or stays offline for 60 seconds', () => {
  for (const leaves of [true, false]) {
    const { server, a, b, c, join, ready, launch, resume } = setup()
    join(b, 'B', 'Fiend')
    ready(b)
    launch()
    if (leaves) server.receive(b, { action: 'leave' })
    else {
      server.disconnect(b, 1000)
      server.tick(60999)
      assert.equal(a.state.winner, '')
      // Back in time: the match goes on, and a new drop gets the full wait again.
      resume(c, b)
      server.tick(61000)
      assert.equal(a.state.winner, '')
      server.disconnect(c, 62000)
      server.tick(121999)
      assert.equal(a.state.winner, '')
    }
    server.tick(122000)
    assert.equal(a.state.winner, 'Gnomes')
    assert.equal(a.info.phase, 'finished')
    assert.equal(a.state.stats[0].left, true)
  }
})
test('A Fiend who leaves after winning does not change the result', () => {
  const { server, a, b, room, join, ready, launch } = setup()
  join(b, 'B', 'Fiend')
  ready(b)
  launch()
  const g = room.game!
  for (const p of g.players.slice(1)) defeat(g, p)
  server.tick()
  assert.equal(a.state.winner, 'Fiend')
  server.receive(b, { action: 'leave' })
  server.tick()
  assert.equal(g.winner, 'Fiend')
  assert.equal(g.fiend.death, 0)
})
test('A disconnected lobby host gets 60 seconds and inactive rooms expire', () => {
  const { server, a, b, c, room, join, resume } = setup()
  join(b, 'B', 'Fiend')
  server.disconnect(a, 0)
  server.tick(59000)
  resume(c, a)
  assert.equal(c.info.host, c.info.you)
  server.disconnect(c, 60000)
  server.tick(120001)
  assert.equal(room.seats.length, 1)
  assert.equal(b.info.host, b.info.you)
  server.receive(b, { action: 'launch' })
  assert.ok(room.game)
  server.disconnect(b, 130000)
  server.tick(1030001)
  assert.equal(server.rooms.size, 0)
})
test('A match ends for everyone, the host reopens the lobby and can change maps for a rematch', () => {
  const { server, a, b, room, join, ready, launch, chat } = setup()
  join(b, 'B', 'Fiend')
  ready(b)
  launch()
  const g = room.game!
  chat(b, 'team only')
  defeat(g, g.fiend)
  server.tick()
  assert.equal(b.info.phase, 'finished')
  assert.equal(a.state.winner, 'Gnomes')
  server.receive(b, { action: 'lobby' })
  assert.ok(room.game)
  server.receive(a, { action: 'lobby' })
  assert.equal(b.info.phase, 'lobby')
  assert.equal(b.lines.length, 0)
  assert.equal(b.info.players[1].ready, false)
  server.receive(a, { action: 'settings', settings: { ...settings, map: 2 } })
  ready(b)
  launch()
  assert.equal(room.game!.w.name, worlds[2].name)
  assert.equal(a.state.t, 0)
  assert.equal(room.code, b.info.code)
})
test('Public guests can use the host invite and reconnect but cannot create games', () => {
  const { server, a, room, join, ready, launch, resume } = setup()
  const b = Object.assign(new Client(), { guest: true })
  server.receive(b, { action: 'create', settings, profile: profile('B') })
  assert.match(b.error, /invite/)
  assert.equal(server.rooms.size, 1)
  server.invite = 'https://test.example'
  join(b, 'B')
  assert.equal(b.info.invite, server.invite)
  assert.equal(a.info.code, b.info.code)
  assert.equal(room.host, a.info.you)
  ready(b)
  launch()
  assert.equal(b.info.phase, 'playing')
  server.disconnect(b)
  const c = Object.assign(new Client(), { guest: true })
  resume(c, b)
  assert.equal(c.state.me, b.state.me)
})

test('Only open lobbies are listed, without tokens, and never to guests', () => {
  const { server, a, room } = setup()
  const list = (peer = new Client()) => {
    server.receive(peer, { action: 'list' })
    return peer.open
  }
  assert.equal(a.info.open, false)
  assert.deepEqual(list(), [])
  const host = new Client()
  server.receive(host, { action: 'create', open: true, profile: profile('H', 'Fiend'), settings })
  assert.equal(host.info.open, true)
  const shown = [{ code: host.info.code, host: 'H', map: 0, seats: 4, players: ['Fiend'] }]
  assert.deepEqual(list(), shown)
  assert.deepEqual(list(Object.assign(new Client(), { guest: true })), [])
  // Only true opens a room, so a malformed message stays private.
  server.receive(new Client(), { action: 'create', open: 'yes', profile: profile('Y'), settings })
  assert.deepEqual(list(), shown)
  server.disconnect(host)
  assert.deepEqual(list(), [])
  const back = new Client()
  server.receive(back, { action: 'resume', code: host.info.code, token: host.token })
  assert.deepEqual(list(), shown)
  server.receive(back, { action: 'launch' })
  assert.equal(back.info.phase, 'playing')
  assert.deepEqual(list(), [])
  assert.equal(room.open, false)
})
