import './rooms.css'
import { activate } from './sound.ts'
import { line } from './glyphs.ts'
import { img, logo } from './icons.ts'
import { idle } from './idle.ts'
import { fiendAbilities, mapOptions, pick, skillIcon, spellOption } from './pick.ts'
import { maps, support, mobility, type SpellKey } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'
import { show, type Screen } from './setup.ts'
import { CODE_LENGTH, COPIED_MS, GNOME_COLORS, LIST_MS, MAX_SEATS, RIGHT_MS, WRONG_MS } from './consts.ts'
import {
  difficulties,
  preferences,
  type RoomInfo,
  type RoomEvent,
  type OpenRoom,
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
const roomSocket = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/room'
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
  // The socket that asks for the open rooms while their list shows, and its timer.
  browser?: WebSocket
  asking?: number
  // Messages kept back while a right code shows green.
  held?: string[]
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
    const slots = Array.from({ length: CODE_LENGTH }, () => document.createElement('i'))
    for (const slot of slots) slot.ariaHidden = 'true'
    el('slots').prepend(...slots)
    this.typed(code)
    const buttons: [string, string, string][] = [
      ['friends-back', 'left', ''],
      ['back-home', 'left', ''],
      ['host', 'crown', TEXT.setup.host],
      ['new-room', 'plus', TEXT.setup.newRoom],
    ]
    for (const [id, icon, text] of buttons) {
      button(id).innerHTML = line(icon) + text
      if (!text) button(id).title = button(id).ariaLabel = TEXT.setup.back
    }
    el('friends-title').textContent = guestOnly ? TEXT.setup.invited : TEXT.setup.friends
    el('code-label').textContent = TEXT.setup.friendCode
    el('or').textContent = TEXT.setup.or
    el('name-pen').innerHTML = line('pen')
    field('nickname').ariaLabel = TEXT.setup.name
    field('nickname').placeholder = TEXT.setup.namePlaceholder
    for (const [id, screen] of [
      ['to-solo', 'solo'],
      ['to-friends', 'friends'],
      ['to-rooms', 'rooms'],
      ['friends-back', 'home'],
      ['back-home', 'home'],
    ] as [string, Screen][])
      button(id).onclick = () => this.go(screen)
    button('host').onclick = () => this.create(false)
    button('new-room').onclick = () => this.create(true)
    field('code').oninput = () => {
      this.typed(field('code').value)
      if (field('code').value.length === CODE_LENGTH) this.join(field('code').value)
    }
    // The slots show the typing place at the end, so the hidden caret must stay there too.
    field('code').onselect = field('code').onclick = () => field('code').setSelectionRange(CODE_LENGTH, CODE_LENGTH)
    field('code').onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowUp', 'Home'].includes(e.key)) e.preventDefault()
    }
    field('nickname').onkeydown = (e) => {
      if (e.key !== 'Enter' || el('friends').hidden) return
      e.preventDefault()
      if (field('code').value.length === CODE_LENGTH) this.join(field('code').value)
      else field('code').focus()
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
    el('fiend-spells').replaceChildren(...fiendAbilities())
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
    this.go(guestOnly || code ? 'friends' : query.has('multiplayer') ? 'rooms' : 'home')
    this.error(sessionStorage.getItem('room-message') ?? '')
    sessionStorage.removeItem('room-message')
    if (active && active.code === code) {
      this.ticket = active
      this.resume()
      window.addEventListener('pointerdown', activate, { once: true })
    } else if (code.length === CODE_LENGTH && !token) {
      // An invite link goes straight in. With a seat here already, only the player's own click may take it from another tab.
      if (field('nickname').value) {
        this.join(code)
        window.addEventListener('pointerdown', activate, { once: true })
      } else this.error(TEXT.setup.nameThenEnter)
    }
  }
  go(screen: Screen) {
    show(screen)
    this.browse(screen === 'rooms')
    if (!guestOnly && screen === 'home') history.replaceState(null, '', '/')
    if (screen === 'friends') field(field('nickname').value ? 'code' : 'nickname').focus()
  }
  // Keeps the letters a code can have, and draws them in the slots.
  typed(text: string) {
    const code = text
      .toUpperCase()
      .replace(/[^A-Z2-9]/g, '')
      .slice(0, CODE_LENGTH)
    field('code').value = code
    el('slots').className = ''
    for (const [i, slot] of el('slots').querySelectorAll('i').entries()) {
      slot.textContent = code[i] ?? ''
      slot.className = i === code.length ? 'next' : ''
    }
  }
  browse(on: boolean) {
    clearInterval(this.asking)
    this.browser?.close()
    this.browser = undefined
    if (!on) return
    let drawn = ''
    const ask = () => {
      if (this.browser?.readyState === WebSocket.OPEN) return this.browser.send(JSON.stringify({ action: 'list' }))
      if (this.browser?.readyState === WebSocket.CONNECTING) return
      const ws = new WebSocket(roomSocket)
      this.browser = ws
      ws.onopen = ask
      ws.onmessage = (e) => {
        // Drawn again only when something changed, so a click never lands on a button that was just replaced.
        if (ws !== this.browser || e.data === drawn) return
        drawn = e.data
        this.list(JSON.parse(e.data).rooms)
      }
    }
    ask()
    this.asking = window.setInterval(ask, LIST_MS)
  }
  list(rooms: OpenRoom[]) {
    const full = (room: OpenRoom) => room.players.length >= room.seats
    rooms.sort((a, b) => Number(full(a)) - Number(full(b)))
    const list = el('room-list')
    if (!rooms.length) {
      list.innerHTML = '<div class="empty">' + logo('Gnome', 1) + logo('Gnome', 2) + logo('Gnome', 3) + '</div>'
      list.firstElementChild!.append(span(TEXT.setup.noRooms, '', 'b'))
      return
    }
    list.replaceChildren(
      ...rooms.map((room) => {
        const row = document.createElement('div')
        row.className = 'room' + (full(room) ? ' full' : '')
        row.innerHTML = img('map-' + room.map + '.png', 'thumb') + '<div class="who"></div><div class="faces"></div>'
        row.querySelector('.who')!.append(span(room.host, '', 'b'), span(maps[room.map]))
        let gnomes = 0
        row.querySelector('.faces')!.innerHTML = Array.from({ length: room.seats }, (_, i) => {
          const role = room.players[i]
          if (role && role !== 'Fiend') gnomes++
          return `<span class="face ${role?.toLowerCase() ?? 'free'}">${role ? face(role, Math.min(gnomes, GNOME_COLORS.length)) : ''}</span>`
        }).join('')
        const b = document.createElement('button')
        b.innerHTML = full(room) ? TEXT.setup.full : line('door') + TEXT.setup.join
        b.ariaLabel = full(room) ? TEXT.setup.full : TEXT.setup.joinRoom(room.host)
        b.disabled = full(room)
        b.onclick = () => this.join(room.code)
        row.append(b)
        return row
      }),
    )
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
  create(open: boolean) {
    const { map, gnomes, difficulty } = this.config
    this.enter({ action: 'create', open, settings: { map, seats: Math.max(4, gnomes + 1), fill: true, difficulty } })
  }
  join(code: string) {
    this.enter({ action: 'join', code })
  }
  enter(request: { action: 'create' | 'join' } & Record<string, unknown>) {
    const profile = this.profile()
    if (this.socket) return
    if (!profile.name) {
      field('nickname').focus()
      const coded = request.action === 'join' && !el('friends').hidden
      return this.error(coded ? TEXT.setup.nameThenEnter : TEXT.setup.nameFirst)
    }
    activate()
    localStorage.setItem('thornhold-name', profile.name)
    this.open({ ...request, profile })
    if (request.action === 'join' && !el('friends').hidden) el('slots').className = 'wait'
  }
  // While a request is on its way, nothing else in the menu can be pressed.
  busy(b: boolean) {
    el('setup').inert = b
  }
  // The server said no before there was a seat. A taken name keeps the code. Anything else clears it for another try.
  refused(message: string) {
    el('slots').className = ''
    if (message === TEXT.server.nameTaken) {
      field('nickname').select()
      return this.error(el('friends').hidden ? message : TEXT.setup.newNameThenEnter)
    }
    this.error(message)
    const code = field('code').value
    if (el('friends').hidden || code.length !== CODE_LENGTH) return
    el('slots').className = 'wrong'
    field('code').focus()
    window.setTimeout(() => {
      if (field('code').value === code && !this.socket) this.typed('')
    }, WRONG_MS)
  }
  error(message: string) {
    if (this.playing) {
      this.line({ channel: 'Lobby', name: 'Server', text: message })
      this.chat(true)
    } else if (this.info) el('launch-status').textContent = message
    else for (const status of document.querySelectorAll('#setup .status')) status.textContent = message
  }
  resume() {
    clearTimeout(this.retry)
    this.retry = undefined
    if (this.ticket) this.open({ action: 'resume', ...this.ticket })
  }
  open(request: object) {
    this.busy(true)
    this.error(TEXT.setup.connecting)
    const ws = new WebSocket(roomSocket)
    this.socket = ws
    this.lastSeen = Date.now()
    ws.onopen = () => ws.send(JSON.stringify(request))
    ws.onmessage = (e) => {
      if (ws !== this.socket) return
      this.lastSeen = Date.now()
      if (this.held) this.held.push(e.data)
      else this.receive(JSON.parse(e.data))
    }
    ws.onclose = () => this.disconnected(ws)
  }
  disconnected(ws: WebSocket) {
    if (ws !== this.socket) return
    this.socket = undefined
    if (!this.ticket) {
      this.busy(false)
      this.refused(TEXT.setup.noConnection)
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
        this.browse(false)
        if (el('slots').className !== 'wait') return
        el('slots').className = 'right'
        this.error('')
        this.held = []
        window.setTimeout(() => {
          const held = this.held ?? []
          this.held = undefined
          for (const data of held) this.receive(JSON.parse(data))
        }, RIGHT_MS)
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
          return this.refused(msg.message)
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
    el('kind').innerHTML = line(room.open ? 'globe' : 'lock') + (room.open ? TEXT.lobby.openRoom : TEXT.lobby.private)
    el('kind').title = room.open ? TEXT.lobby.openTip : TEXT.lobby.privateTip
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
    const fiend = this.me.role === 'Fiend'
    el('gnome-spells').classList.toggle('off', fiend)
    el('fiend-spells').classList.toggle('off', !fiend)
    for (const [i, picture] of [...el('table-map').children].entries()) (picture as HTMLElement).hidden = i !== opts.map
    el('table-name').textContent = maps[opts.map]
    // Hats in the order the server gives out Gnome seats.
    let gnomes = 0,
      mine = 1
    const seats = players.map((p) => {
      if (p.role !== 'Fiend') gnomes++
      if (p.id === room.you) mine = Math.min(gnomes, GNOME_COLORS.length)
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
    // An Either seat shows dice, so nothing moves in it.
    idle(
      this.me.role === 'Either' ? null : document.querySelector('.seat.you .logo'),
      this.me.role === 'Fiend' ? 'fiendHead' : 'gnomeHead',
      mine,
    )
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
