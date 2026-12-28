import './rooms.css'
import { activate } from './sound.ts'
import { line } from './glyphs.ts'
import { img, logo } from './icons.ts'
import { mapOptions, pick, skillIcon, spellOption } from './pick.ts'
import { maps, support, mobility, type SpellKey } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'
import { COPIED_MS, GNOME_COLORS, MAX_SEATS } from './consts.ts'
import {
  difficulties,
  preferences,
  type RoomInfo,
  type RoomEvent,
  type ChatLine,
  type Difficulty,
  type Preference,
  type Profile,
  type Settings,
} from '../shared/rooms.ts'
import type { Config, World, Snapshot } from '../shared/model.ts'

type GameMessage = Snapshot | { world: World; seat?: number }
type Ticket = { code: string; token: string }
const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const field = (id: string) => el(id) as HTMLInputElement
const url = (code: string, origin = location.origin) => new URL('/?room=' + encodeURIComponent(code), origin).href
const guestOnly = document.documentElement.hasAttribute('data-guest')
const activeKey = 'thornhold-active'
const lastKey = 'thornhold-last'
const NO_BOTS = 'Off'
// The two copy buttons, before and after a click.
const COPY = {
  'copy-code': { idle: line('copy'), done: line('check') },
  'copy-link': { idle: line('link') + TEXT.lobby.invite, done: line('check') + TEXT.lobby.copied },
}
type Status = keyof typeof TEXT.lobby.status
const BADGES: Record<Status, string> = {
  host: 'crown',
  ready: 'check',
  choosing: 'clock',
  offline: 'offline',
  bot: 'bot',
  open: 'plus',
}
// A click on what is already chosen must not be sent: the server would clear everyone's Ready.
const same = <T extends object>(now: T, change: Partial<T>) =>
  Object.entries(change).every(([key, value]) => now[key as keyof T] === value)
const face = (role: Preference, gnome: number) =>
  role === 'Fiend' ? img('logo-fiend.png', 'logo') : role === 'Either' ? line('dice') : logo('Gnome', gnome)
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
  // Marks the chosen option of each lobby control.
  marks: Record<string, ReturnType<typeof pick>>
  constructor(config: Config, receive: (msg: GameMessage) => void, change: () => void) {
    this.config = config
    this.receiveGame = receive
    this.onChange = change
    field('nickname').value = localStorage.getItem('thornhold-name') ?? ''
    const query = new URLSearchParams(location.search)
    const code = query.get('room')?.toUpperCase() ?? ''
    field('code').value = code.slice(0, 6)
    if (guestOnly) {
      el('modes').hidden = true
      el('invited').hidden = false
      button('create').hidden = true
      button('join').classList.add('gold')
    }
    const markMode = pick(
      'modes',
      [
        { value: 'solo', label: TEXT.setup.solo, html: line('solo') + TEXT.setup.solo },
        { value: 'multi', label: TEXT.setup.friends, html: line('friends') + TEXT.setup.friends },
      ],
      (value) => mode(value === 'multi'),
    )
    for (const b of el('modes').querySelectorAll('button')) b.id = b.dataset.value + '-tab'
    const mode = (multi: boolean) => {
      el('network').hidden = !multi
      el('solo').hidden = multi
      markMode(multi ? 'multi' : 'solo')
      if (!multi) history.replaceState(null, '', '/')
    }
    button('join').onclick = () => this.start(false)
    button('create').onclick = () => this.start(true)
    el('network').onkeydown = (e) => {
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
        e.preventDefault()
        this.start(!guestOnly && !field('code').value)
      }
    }
    this.marks = {
      choices: pick(
        'choices',
        preferences.map((role) => ({ value: role, label: role, html: face(role, 1) + role })),
        (role) => this.choose({ role: role as Preference }),
      ),
      assist: pick('assist', support.map(spellOption), (key) => this.choose({ support: key as SpellKey })),
      dash: pick('dash', mobility.map(spellOption), (key) => this.choose({ mobility: key as SpellKey })),
      battlefield: pick('battlefield', mapOptions, (map) => this.set({ map: Number(map) })),
      capacity: pick(
        'capacity',
        Array.from({ length: MAX_SEATS - 1 }, (_, i) => {
          const seats = String(i + 2)
          return { value: seats, label: TEXT.lobby.seats(i + 2), html: seats }
        }),
        (seats) => this.set({ seats: Number(seats) }),
      ),
      skill: pick(
        'skill',
        [
          { value: NO_BOTS, label: TEXT.lobby.noBots, html: TEXT.lobby.botsOff },
          ...difficulties.map((name) => ({ value: name, label: name, html: skillIcon(name) })),
        ],
        (value) => this.set(value === NO_BOTS ? { fill: false } : { fill: true, difficulty: value as Difficulty }),
      ),
    }
    for (const b of el('skill').querySelectorAll('button')) b.title = b.ariaLabel!
    el('assist-label').textContent = TEXT.setup.support
    el('dash-label').textContent = TEXT.setup.movement
    el('capacity-icon').innerHTML = line('friends')
    el('capacity-icon').title = TEXT.lobby.seatsTip
    el('skill-icon').innerHTML = line('bot')
    el('skill-icon').title = TEXT.lobby.botsTip
    el('table-map').innerHTML = maps.map((name, i) => img('map-' + i + '.png', 'picture', name)).join('')
    field('invite').ariaLabel = TEXT.lobby.inviteField
    for (const [id, tip] of [
      ['copy-code', TEXT.lobby.copyCode],
      ['copy-link', TEXT.lobby.inviteTip],
      ['depart', TEXT.lobby.leave],
    ]) {
      button(id).title = tip
      button(id).ariaLabel = tip
    }
    button('copy-code').innerHTML = COPY['copy-code'].idle
    button('copy-link').innerHTML = COPY['copy-link'].idle
    button('depart').innerHTML = line('exit')
    button('depart').onclick = () => this.leave()
    button('copy-link').onclick = () => this.copy('copy-link', field('invite').value)
    button('copy-code').onclick = () => this.copy('copy-code', this.info!.code)
    button('launch').onclick = () => (this.host ? this.send('launch') : this.send('ready', { value: !this.me.ready }))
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
      button('rejoin').innerHTML = line('again') + '<span></span>'
      button('rejoin').querySelector('span')!.textContent = TEXT.setup.backTo(last)
      button('rejoin').onclick = () => {
        activate()
        this.ticket = { code: last, token }
        this.resume()
      }
    }
    mode(guestOnly || query.has('multiplayer') || !!code || !!active || !!sessionStorage.getItem('room-message'))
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
  async copy(id: keyof typeof COPY, text: string) {
    const b = button(id)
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
    b.innerHTML = COPY[id].done
    window.setTimeout(() => (b.innerHTML = COPY[id].idle), COPIED_MS)
  }
  // Before a room exists the menu's choices stand in for the profile.
  profile(): Profile {
    const { name, role, support, mobility }: Profile = this.info
      ? this.me
      : {
          name: field('nickname').value.trim(),
          role: this.config.hunt ? 'Fiend' : 'Gnome',
          support: this.config.support,
          mobility: this.config.mobility,
        }
    return { name, role, support, mobility }
  }
  // Shown at once, and kept, so a second click before the server answers doesn't undo the first.
  choose(change: Partial<Profile>) {
    if (same(this.me, change)) return
    Object.assign(this.me, change)
    this.send('profile', { profile: this.profile() })
    this.lobby(this.info!)
  }
  // Only the host's settings count: the server ignores anyone else's.
  set(change: Partial<Settings>) {
    const { settings } = this.info!
    if (same(settings, change)) return
    Object.assign(settings, change)
    this.send('settings', { settings })
    this.lobby(this.info!)
  }
  start(create: boolean) {
    const profile = this.profile()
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
    button('copy-link').disabled = pending
    field('invite').value = pending ? '' : url(room.code, room.invite)
    // Players on the guest page already came through the link.
    el('invite-status').textContent =
      guestOnly || room.invite === undefined || room.invite.startsWith('https://')
        ? ''
        : pending
          ? TEXT.lobby.gettingLink
          : TEXT.lobby.localOnly
    const locked = () => !this.host
    this.marks.battlefield(String(opts.map), locked)
    this.marks.capacity(String(opts.seats), (seats) => !this.host || Number(seats) < players.length)
    this.marks.skill(opts.fill ? opts.difficulty : NO_BOTS, locked)
    this.marks.choices(this.me.role)
    this.marks.assist(this.me.support)
    this.marks.dash(this.me.mobility)
    for (const [i, picture] of [...el('table-map').children].entries()) (picture as HTMLElement).hidden = i !== opts.map
    el('table-name').textContent = maps[opts.map]
    // Hats in the order the server gives out Gnome seats.
    let gnomes = 0
    const seats = players.map((p) => {
      if (p.role !== 'Fiend') gnomes++
      return this.seat(
        p.role,
        Math.min(gnomes, GNOME_COLORS.length),
        p.name,
        !p.online ? 'offline' : p.id === room.host ? 'host' : p.ready ? 'ready' : 'choosing',
        p.id === room.you,
      )
    })
    while (seats.length < opts.seats)
      seats.push(this.seat('Gnome', 1, opts.fill ? TEXT.lobby.bot : TEXT.lobby.open, opts.fill ? 'bot' : 'open', false))
    // Around the table, clockwise from the top left.
    seats.forEach((seat, i) => {
      const angle = ((2 * i - 1) / seats.length - 0.5) * Math.PI
      seat.style.left = 50 + 50 * Math.cos(angle) + '%'
      seat.style.top = 50 + 50 * Math.sin(angle) + '%'
    })
    el('players').replaceChildren(...seats)
    const bots = opts.fill ? opts.seats - players.length : 0
    const waiting = players.find((p) => p.id !== room.host && !p.ready)
    const reason = players.some((p) => !p.online)
      ? TEXT.lobby.offline
      : players.length + bots < 2
        ? TEXT.lobby.needPlayers
        : !bots && players.every((p) => p.role === 'Gnome')
          ? TEXT.lobby.chooseFiend
          : waiting && this.host
            ? TEXT.lobby.waitFor(waiting.name)
            : ''
    const b = button('launch')
    const ready = !this.host && this.me.ready
    b.className = this.host ? 'gold' : ready ? 'ready' : ''
    b.innerHTML = this.host
      ? line('swords') + TEXT.setup.play
      : line('check') + (ready ? TEXT.lobby.ready : TEXT.lobby.askReady)
    if (this.host) b.removeAttribute('aria-pressed')
    else b.setAttribute('aria-pressed', String(ready))
    b.disabled = this.host && !!reason
    el('launch-status').textContent = reason || (ready ? TEXT.lobby.waitHost : '')
  }
  seat(role: Preference, gnome: number, name: string, status: Status, you: boolean) {
    const seat = document.createElement('div')
    seat.className = 'seat ' + role.toLowerCase() + ' ' + status + (you ? ' you' : '')
    seat.title = name + ' · ' + (status === 'bot' || status === 'open' ? '' : role + ' · ') + TEXT.lobby.status[status]
    const picture = span('', 'face')
    picture.innerHTML = face(role, gnome)
    const badge = span('', 'badge')
    badge.innerHTML = line(BADGES[status])
    seat.append(picture, badge, span(name, '', 'b'))
    seat.role = 'img'
    seat.ariaLabel = seat.title
    return seat
  }
}
