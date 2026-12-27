import './rooms.css'
import { activate } from './sound.ts'
import { maps, support, mobility, spells } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'
import {
  difficulties,
  preferences,
  type RoomInfo,
  type RoomEvent,
  type ChatLine,
  type Preference,
} from '../shared/rooms.ts'
import type { Config, World, Snapshot } from '../shared/model.ts'

type GameMessage = Snapshot | { world: World; seat?: number }
type Ticket = { code: string; token: string }
const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const field = (id: string) => el(id) as HTMLInputElement
const select = (id: string) => el(id) as HTMLSelectElement
const url = (code: string, origin = location.origin) =>
  new URL('/?room=' + encodeURIComponent(code), origin).href
const guestOnly = document.documentElement.hasAttribute('data-guest')
const activeKey = 'thornhold-active'
const lastKey = 'thornhold-last'
function options(id: string, names: readonly string[]) {
  select(id).replaceChildren(...names.map((name) => new Option(name, name)))
}
function span(text: string, cls = '', tag = 'span') {
  const element = document.createElement(tag)
  element.textContent = text
  element.className = cls
  return element
}
export function escapeName(name: string) {
  return span(name).innerHTML
}

export class Multiplayer {
  info?: RoomInfo
  playing = false
  unread = 0
  socket?: WebSocket
  ticket?: Ticket
  retry?: number
  lastSeen = 0
  delay = 500
  receiveGame: (msg: GameMessage) => void
  onChange: () => void
  config: Config
  constructor(config: Config, receive: (msg: GameMessage) => void, change: () => void) {
    this.config = config
    this.receiveGame = receive
    this.onChange = change
    options('preference', preferences)
    options('battlefield', maps)
    options('skill', difficulties)
    options(
      'capacity',
      Array.from({ length: 7 }, (_, i) => String(i + 2)),
    )
    options('assist', support)
    options('dash', mobility)
    select('assist').value = config.support
    select('dash').value = config.mobility
    select('preference').value = config.hunt ? 'Fiend' : 'Gnome'
    field('nickname').value = localStorage.getItem('thornhold-name') ?? ''
    const query = new URLSearchParams(location.search)
    const code = query.get('room')?.toUpperCase() ?? ''
    field('code').value = code.slice(0, 6)
    if (guestOnly) {
      el('modes').hidden = true
      el('invited').hidden = false
      button('create').hidden = true
      button('join').classList.add('gold')
      el('network').querySelector('p')!.textContent = code
        ? 'Enter your name to join. You can change your role and abilities in the lobby.'
        : 'Enter your name and the room code from your host.'
    }
    const mode = (multi: boolean) => {
      el('network').hidden = !multi
      el('solo').hidden = multi
      button('multi-tab').setAttribute('aria-pressed', String(multi))
      button('solo-tab').setAttribute('aria-pressed', String(!multi))
      if (!multi) history.replaceState(null, '', '/')
    }
    button('multi-tab').onclick = () => mode(true)
    button('solo-tab').onclick = () => mode(false)
    button('join').onclick = () => this.start(false)
    button('create').onclick = () => this.start(true)
    el('network').onkeydown = (e) => {
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
        e.preventDefault()
        this.start(!guestOnly && !field('code').value)
      }
    }
    for (const role of preferences) {
      const b = document.createElement('button')
      b.textContent = role
      b.onclick = () => this.choose(role)
      el('choices').append(b)
    }
    for (const id of ['assist', 'dash']) select(id).onchange = () => this.choose(this.me.role)
    for (const id of ['battlefield', 'capacity', 'fill', 'skill'])
      el(id).onchange = () => {
        this.send('settings', {
          settings: {
            map: select('battlefield').selectedIndex,
            seats: Number(select('capacity').value),
            fill: field('fill').checked,
            difficulty: select('skill').value,
          },
        })
      }
    button('depart').onclick = () => this.leave()
    button('copy-link').onclick = () => this.copy('copy-link', field('invite').value)
    button('copy-code').onclick = () => this.copy('copy-code', this.info!.code)
    button('launch').onclick = () =>
      this.host ? this.send('launch') : this.send('ready', { value: !this.me.ready })
    button('back').onclick = () => this.exit(false)
    button('hide-chat').onclick = () => this.chat(false)
    el('chat').onsubmit = (e) => {
      e.preventDefault()
      const input = field('message')
      if (input.value.trim()) this.send('chat', { text: input.value })
      input.value = ''
      if (this.playing) this.chat(false)
      else input.focus()
    }
    el('chat').onkeydown = (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') this.chat(false)
    }
    window.addEventListener('online', () => {
      if (this.retry) this.resume()
    })
    window.setInterval(() => {
      const ws = this.socket
      if (!ws) return
      if (Date.now() - this.lastSeen > 15000) ws.close()
      else if (ws.readyState === 1) this.send('heartbeat')
    }, 5000)
    const saved = sessionStorage.getItem(activeKey)
    const active: Ticket | undefined = saved ? JSON.parse(saved) : undefined
    const last = code || localStorage.getItem(lastKey)
    const token = last && localStorage.getItem('seat-' + last)
    if (last && token) {
      button('rejoin').hidden = false
      button('rejoin').textContent = 'Reconnect to ' + last
      button('rejoin').onclick = () => {
        activate()
        this.ticket = { code: last, token }
        this.resume()
      }
    }
    mode(
      guestOnly || query.has('multiplayer') || !!code || !!active || !!sessionStorage.getItem('room-message'),
    )
    if (!el('network').hidden && !active) field('nickname').focus()
    el('entry-error').textContent = sessionStorage.getItem('room-message') ?? ''
    sessionStorage.removeItem('room-message')
    if (active && active.code === code) {
      this.ticket = active
      this.resume()
      window.addEventListener('pointerdown', activate, { once: true })
    }
  }
  get host() {
    return !!this.info && this.info.host === this.info.you
  }
  get me() {
    return this.info!.players.find((p) => p.id === this.info!.you)!
  }
  async copy(id: string, text: string) {
    const b = button(id)
    const label = id === 'copy-link' ? 'Copy invite link' : 'Copy code'
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const input = field('invite'),
        value = input.value
      input.hidden = false
      input.value = text
      input.select()
      if (!document.execCommand('copy')) {
        input.onblur = () => {
          input.value = value
          input.hidden = true
        }
        return
      }
      input.hidden = true
      input.value = value
    }
    b.textContent = 'Copied ✓'
    window.setTimeout(() => (b.textContent = label), 1600)
  }
  profile(role: string) {
    return {
      name: this.info ? this.me.name : field('nickname').value.trim(),
      role,
      support: select('assist').value,
      mobility: select('dash').value,
    }
  }
  choose(role: Preference) {
    this.send('profile', { profile: this.profile(role) })
  }
  start(create: boolean) {
    const profile = this.profile(select('preference').value)
    const code = field('code').value.trim().toUpperCase()
    if (this.socket) return
    if (!profile.name) {
      field('nickname').focus()
      return this.error('Enter a display name first.')
    }
    if (!create && !/^[A-Z2-9]{6}$/.test(code)) {
      field('code').focus()
      return this.error('Enter a six-character room code.')
    }
    activate()
    localStorage.setItem('thornhold-name', profile.name)
    this.open(
      create
        ? {
            action: 'create',
            profile,
            settings: {
              map: this.config.map,
              seats: Math.max(4, this.config.gnomes + 1),
              fill: true,
              difficulty: this.config.difficulty,
            },
          }
        : { action: 'join', code, profile },
    )
  }
  busy(b: boolean) {
    for (const id of ['join', 'create', 'rejoin', 'solo-tab']) button(id).disabled = b
  }
  error(message: string) {
    if (this.playing) {
      this.line({ channel: 'Lobby', name: 'Server', text: message })
      this.chat(true)
    } else el(this.info ? 'launch-status' : 'entry-error').textContent = message
  }
  resume() {
    clearTimeout(this.retry)
    this.retry = undefined
    if (this.ticket) this.open({ action: 'resume', ...this.ticket })
  }
  open(request: object) {
    this.busy(true)
    el('entry-error').textContent = 'Connecting…'
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/room')
    this.socket = ws
    this.lastSeen = Date.now()
    ws.onopen = () => ws.send(JSON.stringify(request))
    ws.onmessage = (e) => {
      if (ws !== this.socket) return
      this.lastSeen = Date.now()
      this.receive(JSON.parse(e.data))
    }
    ws.onclose = () => this.disconnected(ws)
  }
  disconnected(ws: WebSocket) {
    if (ws !== this.socket) return
    this.socket = undefined
    if (!this.ticket) {
      this.busy(false)
      this.error('Could not connect. Check the server address and try again.')
      return
    }
    el('connection').hidden = false
    el('connection').querySelector('span')!.textContent =
      'Reconnecting to ' + this.ticket.code + '…' + (this.playing ? ' Match continues.' : '')
    this.retry = window.setTimeout(() => this.resume(), this.delay)
    this.delay = Math.min(5000, this.delay * 2)
  }
  send(action: string, data: object = {}) {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify({ action, ...data }))
  }
  leave() {
    this.send('leave')
    this.exit(true)
  }
  exit(forget: boolean, message = '') {
    const ws = this.socket
    this.socket = undefined
    ws?.close()
    clearTimeout(this.retry)
    sessionStorage.removeItem(activeKey)
    if (forget && this.ticket && localStorage.getItem('seat-' + this.ticket.code) === this.ticket.token) {
      localStorage.removeItem('seat-' + this.ticket.code)
      if (localStorage.getItem(lastKey) === this.ticket.code) localStorage.removeItem(lastKey)
    }
    if (message) sessionStorage.setItem('room-message', message)
    location.replace('/')
  }
  receive(msg: RoomEvent | GameMessage | { type: 'heartbeat' }) {
    if (!('type' in msg)) {
      if ('world' in msg) this.playing = true
      else {
        const next = msg.hunter ? 'Hunters' : TEXT.lobby.gnomes
        if (el('channel').textContent !== next) {
          el('channel').textContent = next
          field('message').placeholder = next + ' · Team chat'
        }
      }
      this.receiveGame(msg)
      return
    }
    switch (msg.type) {
      case 'ticket':
        this.ticket = { code: msg.code, token: msg.token }
        this.delay = 500
        el('connection').hidden = true
        sessionStorage.setItem(activeKey, JSON.stringify(this.ticket))
        localStorage.setItem('seat-' + msg.code, msg.token)
        localStorage.setItem(lastKey, msg.code)
        history.replaceState(null, '', url(msg.code))
        return
      case 'room':
        this.info = msg.room
        el('setup').hidden = true
        el('lobby').hidden = msg.room.phase !== 'lobby'
        el('chat').hidden = false
        if (msg.room.phase === 'lobby') {
          this.playing = false
          el('team-chat').hidden = true
          if (el('chat').parentElement !== el('lobby-chat')) el('lobby-chat').append(el('chat'))
          el('channel').textContent = 'Lobby chat'
          field('message').placeholder = 'Write to the lobby…'
          this.lobby(msg.room)
        } else if (!this.playing) {
          el('team-chat').append(el('chat'))
          field('message').blur()
        }
        this.onChange()
        return
      case 'error':
        if (this.ticket && (!this.info || !el('connection').hidden)) return this.exit(true, msg.message)
        if (!this.info) {
          this.socket!.onclose = null
          this.socket!.close()
          this.socket = undefined
          this.busy(false)
        }
        return this.error(msg.message)
      case 'left':
        return this.exit(false, 'Your seat is now open in another tab.')
      case 'history':
        el('lines').replaceChildren()
        field('message').value = ''
        this.unread = 0
        for (const line of msg.lines) this.line(line)
        return
      case 'chat':
        this.line(msg.line)
        if (this.playing && el('team-chat').hidden) this.unread++
        return
    }
  }
  line(line: ChatLine) {
    const log = el('lines'),
      row = document.createElement('div')
    row.append(span(line.name + '  ', '', 'b'), document.createTextNode(line.text))
    log.append(row)
    if (log.childElementCount > 50) log.firstElementChild!.remove()
    log.scrollTop = log.scrollHeight
  }
  chat(open = el('team-chat').hidden) {
    if (!this.playing) return
    el('team-chat').hidden = !open
    if (open) {
      this.unread = 0
      field('message').focus()
      el('lines').scrollTop = el('lines').scrollHeight
    } else field('message').blur()
  }
  lobby(room: RoomInfo) {
    const { players, settings: opts } = room
    el('room-code').textContent = room.code
    const pending = room.invite === ''
    const link = button('copy-link')
    link.disabled = pending
    field('invite').value = pending ? '' : url(room.code, room.invite)
    const status = el('invite-status')
    status.hidden = guestOnly || room.invite === undefined
    if (!status.hidden)
      status.textContent = pending
        ? 'Connecting to the public invite service…'
        : room.invite?.startsWith('https://')
          ? 'Invite link ready · Anyone with the link can join in a browser. Keep the game server running.'
          : 'This invite requires access to the host’s private network.'
    el('seats').textContent = players.length + ' / ' + opts.seats + ' players'
    el('host-label').textContent = this.host ? 'You host' : 'Host settings'
    select('battlefield').selectedIndex = opts.map
    field('fill').checked = opts.fill
    select('capacity').value = String(opts.seats)
    for (const o of select('capacity').options) o.disabled = Number(o.value) < players.length
    select('skill').value = opts.difficulty
    for (const id of ['battlefield', 'capacity', 'fill', 'skill'])
      field(id).disabled = !this.host || (id === 'skill' && !opts.fill)
    for (const b of el('choices').children)
      b.setAttribute('aria-pressed', String(b.textContent === this.me.role))
    select('assist').value = this.me.support
    select('dash').value = this.me.mobility
    for (const id of ['assist', 'dash']) select(id).title = spells[select(id).value][1]
    const rows = el('players')
    rows.replaceChildren()
    for (const p of players) {
      const row = document.createElement('div')
      const status = !p.online ? 'Offline' : p.id === room.host ? 'Host' : p.ready ? 'Ready' : 'Choosing'
      const name = span(p.name + (p.id === room.you ? ' (you)' : ''), '', 'b')
      name.title = p.name
      row.append(name, span(p.role), span(status, p.online && (p.ready || p.id === room.host) ? 'ready' : ''))
      rows.append(row)
    }
    for (let i = players.length; i < opts.seats; i++) {
      const row = document.createElement('div')
      row.className = 'empty'
      row.append('Open seat', span(opts.fill ? 'Bot at start' : 'Invite a friend'))
      rows.append(row)
    }
    const b = button('launch')
    b.textContent = this.host ? 'Start match' : this.me.ready ? 'Cancel ready' : 'Ready up'
    const bots = opts.fill ? opts.seats - players.length : 0
    const reason = players.some((p) => !p.online)
      ? 'Offline seats are held for 60 seconds.'
      : players.length + bots < 2
        ? 'Invite a friend or enable bot fill.'
        : !bots && players.every((p) => p.role === 'Gnome')
          ? TEXT.lobby.chooseFiend
          : players.some((p) => p.id !== room.host && !p.ready)
            ? 'Waiting for guests to ready up.'
            : ''
    b.disabled = this.host && !!reason
    el('launch-status').textContent =
      reason ||
      (!this.host
        ? 'Waiting for the host to start.'
        : bots
          ? 'Starting with ' + bots + ' bot' + (bots === 1 ? '' : 's') + '.'
          : 'All players ready.')
  }
}
