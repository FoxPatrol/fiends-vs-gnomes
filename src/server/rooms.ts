import { randomBytes, randomInt } from 'node:crypto'
import { Game } from '../sim/game.ts'
import { defeat } from '../sim/afterlife.ts'
import { maps, mobility, support } from '../shared/balance.ts'
import {
  preferences,
  difficulties,
  grace,
  LOAD_MS,
  type ChatLine,
  type RoomEvent,
  type RoomInfo,
  type OpenRoom,
  type Profile,
  type Settings,
  type Channel,
} from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'
import { actions, type Action, type World, type Snapshot, type Command } from '../shared/model.ts'
import { MAX_GROUP, MAX_LISTED } from './consts.ts'

export interface Peer {
  guest?: boolean
  send: (msg: RoomEvent | Snapshot | { world: World; seat: number }) => void
  close: () => void
}
type Packet = Record<string, unknown>
type Seat = {
  id: number
  token: string
  profile: Profile
  peer?: Peer
  offline?: number
  ready: boolean
  // Whether this player has the match's assets, or is still behind the curtain.
  loaded: boolean
  slot?: number
  commands: Command[]
  history: ChatLine[]
  chatTimes: number[]
}
type Room = {
  code: string
  open: boolean
  host: number
  next: number
  seats: Seat[]
  settings: Settings
  game?: Game
  // The match clock stands still until everyone has loaded, or until this time.
  holdUntil: number
  roster: string[]
  lobby: ChatLine[]
  emptySince?: number
}
const allowed = new Set<string>(actions)
const isAction = (name: string): name is Action => allowed.has(name)
const groupActions = new Set<Action>(['sell', 'upgrade', 'mine', 'waypoint', 'send', 'cart'])
export function order(msg: Packet): Command | undefined {
  if (typeof msg.action !== 'string' || !isAction(msg.action)) return
  if (msg.key !== undefined && (typeof msg.key !== 'string' || msg.key.length > 32)) return
  for (const key of ['id', 'tier', 'x', 'y']) if (msg[key] !== undefined && !Number.isSafeInteger(msg[key])) return
  if (
    msg.ids !== undefined &&
    (!groupActions.has(msg.action) ||
      !Array.isArray(msg.ids) ||
      msg.ids.length > MAX_GROUP ||
      !msg.ids.every(Number.isSafeInteger))
  )
    return
  // Only the shape is checked here. Game.command reads it as a RawCommand and checks the rest.
  return msg as Command
}
function clean(v: unknown, max: number) {
  return typeof v === 'string'
    ? [
        ...v
          .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      ]
        .slice(0, max)
        .join('')
    : ''
}
function profile(data: unknown): Profile | undefined {
  if (!data || typeof data !== 'object') return
  const { role, support: spell, mobility: move, name: raw } = data as Profile
  const name = clean(raw, 20)
  if (name && preferences.includes(role) && support.includes(spell) && mobility.includes(move))
    return { name, role, support: spell, mobility: move }
}
function settings(data: unknown): Settings | undefined {
  if (!data || typeof data !== 'object') return
  const { map, seats, fill, difficulty } = data as Settings
  if (
    Number.isInteger(map) &&
    maps[map] &&
    Number.isInteger(seats) &&
    seats >= 2 &&
    seats <= 8 &&
    typeof fill === 'boolean' &&
    difficulties.includes(difficulty)
  )
    return { map, seats, fill, difficulty }
}
function fail(peer: Peer, message: string) {
  peer.send({ type: 'error', message })
}
function keep(lines: ChatLine[], line: ChatLine) {
  lines.push(line)
  if (lines.length > 50) lines.shift()
}
function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join('')
}
function side(room: Room, seat: Seat): Channel {
  return !room.game ? 'Lobby' : room.game.players[seat.slot!].hunter ? 'Hunters' : 'Gnomes'
}
export class Rooms {
  rooms = new Map<string, Room>()
  connections = new Map<Peer, { room: Room; seat: Seat }>()
  worlds: World[]
  invite?: string
  constructor(worlds: World[], invite?: string) {
    this.worlds = worlds
    this.invite = invite
  }
  info(room: Room, you: Seat): RoomInfo {
    return {
      code: room.code,
      open: room.open,
      host: room.host,
      you: you.id,
      settings: room.settings,
      roster: room.roster,
      phase: !room.game ? 'lobby' : room.game.winner ? 'finished' : 'playing',
      invite: this.invite,
      players: room.seats.map((s) => ({
        ...s.profile,
        id: s.id,
        ready: s.ready,
        online: !!s.peer,
        seat: s.slot,
        bot: !!room.game?.players[s.slot!]?.bot,
      })),
    }
  }
  broadcast(room: Room) {
    for (const s of room.seats) s.peer?.send({ type: 'room', room: this.info(room, s) })
  }
  attach(peer: Peer, room: Room, s: Seat) {
    const old = s.peer
    if (old && old !== peer) {
      this.connections.delete(old)
      old.send({ type: 'left' })
      old.close()
    }
    s.peer = peer
    s.offline = undefined
    s.commands = []
    room.emptySince = undefined
    this.connections.set(peer, { room, seat: s })
    peer.send({ type: 'ticket', code: room.code, token: s.token })
    const game = room.game
    if (game) {
      const player = game.players[s.slot!]
      if (player.bot) player.order = undefined
      player.bot = false
      player.left = false
    }
    this.broadcast(room)
    peer.send({ type: 'history', lines: game ? s.history : room.lobby })
    if (game) {
      peer.send({ world: game.w, seat: s.slot! })
      peer.send(game.view(s.slot))
    }
  }
  // The newest lobbies whose host chose to be listed. A private room's code must never appear here.
  list(): OpenRoom[] {
    return [...this.rooms.values()]
      .filter((room) => room.open && !room.game && room.emptySince === undefined)
      .reverse()
      .slice(0, MAX_LISTED)
      .map((room) => ({
        code: room.code,
        host: room.seats.find((s) => s.id === room.host)?.profile.name ?? '',
        map: room.settings.map,
        seats: room.settings.seats,
        players: room.seats.map((s) => s.profile.role),
      }))
  }
  enter(peer: Peer, msg: Packet) {
    // Guests came through one room's invite, so they don't see the others.
    if (msg.action === 'list') return peer.send({ type: 'rooms', rooms: peer.guest ? [] : this.list() })
    const code = clean(msg.code, 10).toUpperCase()
    let room = this.rooms.get(code)
    if (msg.action === 'resume') {
      const s = room?.seats.find((s) => s.token === msg.token)
      if (!room || !s) return fail(peer, 'Your seat has expired. Join a lobby to play again.')
      return this.attach(peer, room, s)
    }
    const who = profile(msg.profile)
    if (!who) return fail(peer, 'Enter a name and choose your role and abilities.')
    if (msg.action === 'create') {
      if (peer.guest) return fail(peer, 'Open the invite from your host to join a room.')
      const opts = settings(msg.settings)
      if (!opts) return fail(peer, 'Invalid match settings.')
      if (this.rooms.size >= 128) return fail(peer, 'The server is full. Try again later.')
      let id = randomCode()
      while (this.rooms.has(id)) id = randomCode()
      room = {
        code: id,
        open: msg.open === true,
        host: 1,
        next: 1,
        seats: [],
        settings: opts,
        holdUntil: 0,
        lobby: [],
        roster: [],
      }
      this.rooms.set(id, room)
    } else if (msg.action !== 'join' || !room) return fail(peer, TEXT.server.noRoom)
    if (room.game) return fail(peer, 'This match has started. Only returning players can reconnect.')
    if (room.seats.length >= room.settings.seats) return fail(peer, 'This room is full.')
    if (room.seats.some((s) => s.profile.name.toLowerCase() === who.name.toLowerCase()))
      return fail(peer, TEXT.server.nameTaken)
    const seat: Seat = {
      id: room.next++,
      profile: who,
      token: randomBytes(32).toString('base64url'),
      commands: [],
      history: [],
      chatTimes: [],
      ready: false,
      loaded: false,
    }
    room.seats.push(seat)
    this.attach(peer, room, seat)
  }
  chat(room: Room, seat: Seat, msg: Packet, now: number) {
    const text = clean(msg.text, 240)
    if (!text) return
    seat.chatTimes = seat.chatTimes.filter((time) => now - time < 5000)
    if (seat.chatTimes.length >= 6) return fail(seat.peer!, 'Please wait a moment before sending another message.')
    seat.chatTimes.push(now)
    const channel = side(room, seat)
    const line = { channel, name: seat.profile.name, text }
    if (!room.game) keep(room.lobby, line)
    for (const other of room.seats) {
      if (side(room, other) !== channel) continue
      if (room.game) keep(other.history, line)
      other.peer?.send({ type: 'chat', line })
    }
  }
  launch(room: Room, host: Peer, now: number) {
    const people = room.seats,
      opts = room.settings
    if (people.some((p) => !p.peer))
      return fail(host, 'Wait for disconnected players to return or their seats to expire.')
    if (people.some((p) => p.id !== room.host && !p.ready)) return fail(host, 'Wait for every guest to ready up.')
    const count = opts.fill ? opts.seats : people.length
    if (count < 2) return fail(host, 'Invite a friend or enable bot fill.')
    let choices = people.filter((p) => p.profile.role === 'Fiend')
    if (!choices.length) choices = people.filter((p) => p.profile.role === 'Either')
    if (!choices.length && count === people.length) return fail(host, TEXT.server.pickRole)
    const fiend = choices.length ? choices[randomInt(choices.length)] : undefined
    const game = new Game(
      this.worlds[opts.map],
      { ...opts, hunt: !!fiend, gnomes: count - 1, support: 'Snare', mobility: 'Fleet' },
      randomInt(2 ** 32),
    )
    game.multiplayer = true
    room.game = game
    room.holdUntil = now + LOAD_MS
    room.roster = game.players.map((p) => 'Bot ' + (p.id || TEXT.game.fiend))
    for (const p of game.players) p.bot = true
    let next = 1
    for (const s of people) {
      s.slot = s === fiend ? 0 : next++
      room.roster[s.slot] = s.profile.name
      const player = game.players[s.slot]
      player.bot = false
      if (s.slot) player.spells = [s.profile.support, s.profile.mobility]
      s.history = []
      s.commands = []
      s.ready = false
      s.loaded = false
    }
    this.broadcast(room)
    for (const s of people) {
      s.peer!.send({ type: 'history', lines: [] })
      s.peer!.send({ world: game.w, seat: s.slot! })
      s.peer!.send(game.view(s.slot))
    }
  }
  receive(peer: Peer, msg: Packet, now = Date.now()) {
    const conn = this.connections.get(peer)
    if (!conn) return this.enter(peer, msg)
    const { room, seat } = conn
    if (msg.action === 'leave') {
      this.disconnect(peer, now, true)
      peer.send({ type: 'left' })
      return
    }
    if (msg.action === 'chat') return this.chat(room, seat, msg, now)
    const host = room.host === seat.id
    if (room.game) {
      if (msg.action === 'loaded') {
        seat.loaded = true
        return
      }
      if (msg.action === 'lobby' && host && room.game.winner) {
        room.game = undefined
        room.roster = []
        room.lobby = []
        room.seats = room.seats.filter((s) => s.peer)
        for (const s of room.seats) {
          s.slot = undefined
          s.ready = false
          s.history = []
          s.commands = []
        }
        this.broadcast(room)
        for (const s of room.seats) s.peer?.send({ type: 'history', lines: [] })
        return
      }
      const cmd = order(msg)
      if (cmd && !room.game.winner && seat.commands.length < 8) seat.commands.push(cmd)
      return
    }
    if (msg.action === 'profile') {
      const who = profile(msg.profile)
      if (!who) return fail(peer, 'Invalid role or loadout.')
      seat.profile = { ...who, name: seat.profile.name }
      seat.ready = false
    } else if (msg.action === 'ready' && !host && typeof msg.value === 'boolean') {
      seat.ready = msg.value
    } else if (msg.action === 'settings' && host) {
      const opts = settings(msg.settings)
      if (!opts || opts.seats < room.seats.length) return fail(peer, 'Keep enough seats for everyone in the room.')
      room.settings = opts
      for (const s of room.seats) s.ready = false
    } else if (msg.action === 'launch' && host) return this.launch(room, peer, now)
    else return
    this.broadcast(room)
  }
  disconnect(peer: Peer, now = Date.now(), left = false) {
    const conn = this.connections.get(peer)
    if (!conn) return
    this.connections.delete(peer)
    const { room, seat } = conn
    seat.peer = undefined
    seat.offline = now
    seat.ready = false
    seat.commands = []
    if (left) {
      if (room.game) {
        this.bot(room, seat)
        room.roster[seat.slot!] = 'Bot ' + (seat.slot || TEXT.game.fiend)
      }
      room.seats = room.seats.filter((s) => s !== seat)
      if (room.host === seat.id) this.migrate(room, seat.id)
    }
    if (!room.seats.some((s) => s.peer)) room.emptySince = now
    if (!room.seats.length) this.rooms.delete(room.code)
    else this.broadcast(room)
  }
  bot(room: Room, seat: Seat) {
    const player = room.game!.players[seat.slot!]
    player.bot = true
    player.left = true
    player.order = undefined
    player.nextThink = 0
    // Nobody plays on for the Fiend. The next step ends the match for the Gnomes.
    if (!player.id && !room.game!.winner) return defeat(room.game!, player)
    if (player.riding) room.game!.command(player, { action: 'cart', id: player.riding, key: 'exit' })
    const mint = room.game!.own(player, 'Mint')[0]
    if (mint)
      player.plot = room.game!.w.plots.reduce((a, b) =>
        Math.hypot(a.home.x - mint.x, a.home.y - mint.y) < Math.hypot(b.home.x - mint.x, b.home.y - mint.y) ? a : b,
      )
  }
  migrate(room: Room, id: number) {
    room.host = room.seats.find((s) => s.id !== id && s.peer)?.id ?? room.seats[0]?.id ?? 0
  }
  tick(now = Date.now()) {
    for (const room of this.rooms.values()) {
      const game = room.game
      if (room.emptySince !== undefined && now - room.emptySince > (game ? 900000 : grace * 1000)) {
        this.rooms.delete(room.code)
        continue
      }
      let changed = false
      for (const s of room.seats) {
        if (s.offline === undefined || now - s.offline < grace * 1000) continue
        if (!game) {
          room.seats = room.seats.filter((a) => a !== s)
          changed = true
        } else if (!game.players[s.slot!].bot) {
          this.bot(room, s)
          changed = true
        }
        if (room.host === s.id && room.seats.some((a) => a.peer)) {
          this.migrate(room, s.id)
          changed = true
        }
      }
      if (changed) this.broadcast(room)
      if (!game || game.winner) continue
      if (now < room.holdUntil && !room.seats.every((s) => s.loaded)) continue
      for (const s of room.seats) {
        const player = game.players[s.slot!]
        for (const cmd of s.commands) game.command(player, cmd)
        s.commands = []
      }
      game.step()
      if (game.winner) this.broadcast(room)
      for (const s of room.seats) {
        const channel = side(room, s)
        if (s.history.some((m) => m.channel !== channel)) {
          s.history = []
          s.peer?.send({ type: 'history', lines: [] })
        }
        s.peer?.send(game.view(s.slot))
      }
    }
  }
}
