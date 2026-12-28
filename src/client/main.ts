import './style.css'
import { Multiplayer, escapeName } from './rooms.ts'
import { activate, listen, play, setVolume, volume, musicVolume, setMusic } from './sound.ts'
import { landscape, portrait } from './art.ts'
import { crystalIcon, goldIcon, itemIcon, logo, moleIcon, unitIcon } from './icons.ts'
import { DOUBLE_CLICK_MS, DRAG_PIXELS, GNOME_COLORS, RATE_DIGITS, SHORT_DIGITS, SHORT_FROM, SHORT_RATE_FROM, UNREAD_MAX, URGENT_SECONDS } from './consts.ts'
import {
  buildReach,
  buildings,
  carts,
  cooldownOf,
  crystalPrice,
  spirits,
  jump,
  descriptions,
  gear,
  gifts,
  isBuilding,
  isSpell,
  itemSlots,
  maps,
  market,
  mobility,
  moleCap,
  moles,
  scans,
  spells,
  start,
  support,
  swords,
  tiersOf,
  tradePrice,
  type BuildingKind,
} from '../shared/balance.ts'
import {
  hunter,
  mid,
  inside,
  type Entity,
  type Snapshot,
  type Config,
  type World,
  type Point,
  type Action,
  type Kind,
} from '../shared/model.ts'
import { difficulties } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'
import { Board } from './board.ts'
import { boxed, nextSelection, sameType } from './selection.ts'

const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const dialog = el('dialog') as HTMLDialogElement
const config: Config = {
  difficulty: 'Standard',
  map: 0,
  gnomes: 2,
  hunt: false,
  support: 'Snare',
  mobility: 'Blink',
}
Object.assign(config, JSON.parse(sessionStorage.getItem('setup') || '{}'))
let board: Board, s: Snapshot, socket: WebSocket
let panel = '',
  shopTier = 1,
  previousSpeed = 1,
  holding = false,
  openHelp = false,
  inspectionOpen = false,
  inspectedTile: Point | undefined
let lastHero: import('../shared/model.ts').Entity | undefined
// The last plain click: where, when, and the thing it meant, for a double-click
let lastClick: { x: number; y: number; time: number; id: number } | undefined
const plans: BuildingKind[] = [
  'Mint',
  'Wall',
  'Tower',
  'Market',
  'Burrow',
  'Hall',
  'Library',
  'Lantern',
  'Granary',
  'Shaft',
]
const hotkeys = 'hwtmdalngs'
const num = (n: number) => Math.floor(n + 1e-6).toLocaleString('en-US')
const time = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const price = (cost: { g: number; c: number }) =>
  [cost.g ? num(cost.g) + goldIcon : '', cost.c ? num(cost.c) + crystalIcon : '']
    .filter(Boolean)
    .join(' + ') || 'Free'
function btn(id: string, label: string, hint = '', key = '', cls = '', pressed?: boolean) {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    id +
    '" title="' +
    hint +
    '"' +
    (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') +
    '>' +
    (key ? '<kbd>' + key + '</kbd>' : '') +
    label +
    '</button>'
  )
}
function options(id: string, names: readonly string[], val: string) {
  const box = select(id)
  box.innerHTML = names.map((n) => '<option>' + n + '</option>').join('')
  box.value = val
}
function menu() {
  landscape(el('vista') as HTMLCanvasElement)
  options('map', maps, maps[config.map])
  options('difficulty', difficulties, config.difficulty ?? 'Standard')
  select('difficulty').onchange = () => {
    config.difficulty = difficulties[select('difficulty').selectedIndex]
    refresh()
  }
  options('support', support, config.support)
  options('mobility', mobility, config.mobility)
  const roles = document.querySelectorAll<HTMLButtonElement>('.role')
  function refresh() {
    roles.forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === config.hunt)))
    el('loadout').hidden = config.hunt
    el('powers').hidden = !config.hunt
    el('count').textContent = String(config.gnomes)
    ;(el('minus') as HTMLButtonElement).disabled = config.gnomes === 1
    ;(el('plus') as HTMLButtonElement).disabled = config.gnomes === 7
    el('summary').textContent = config.hunt
      ? TEXT.setup.fiendSummary(config.gnomes)
      : TEXT.setup.gnomeSummary(config.gnomes)
    for (const id of ['support', 'mobility']) select(id).title = TEXT.spells[select(id).value]
    sessionStorage.setItem('setup', JSON.stringify(config))
  }
  roles.forEach((b, i) => {
    b.insertAdjacentHTML('beforeend', i ? portrait() : logo('Gnome', 1))
    b.onclick = () => {
      config.hunt = !!i
      refresh()
    }
  })
  select('map').onchange = () => {
    config.map = select('map').selectedIndex
    config.gnomes = [2, 4, 6][config.map]
    refresh()
  }
  select('support').onchange = () => {
    config.support = support[select('support').selectedIndex]
    refresh()
  }
  select('mobility').onchange = () => {
    config.mobility = mobility[select('mobility').selectedIndex]
    refresh()
  }
  el('minus').onclick = () => {
    config.gnomes--
    refresh()
  }
  el('plus').onclick = () => {
    config.gnomes++
    refresh()
  }
  el('play').onclick = connect
  document.querySelector<HTMLButtonElement>('.help')!.onclick = help
  refresh()
}
function help() {
  if (!multi.playing && s && !s.winner && s.speed) {
    previousSpeed = s.speed
    send('speed', { value: 0 })
    openHelp = true
  }
  dialog.innerHTML =
    TEXT.help.gnome1 + TEXT.help.findPlot + TEXT.help.gnome2 +
    TEXT.help.gnome3 +
    TEXT.help.fiend +
    TEXT.help.roles +
    TEXT.help.carts +
    '<h3>Controls</h3><p>Left-click to select or place. Right-click to move or cancel. Click the minimap to look, right-click to travel. Pan with arrows or drag with the middle mouse button. Scroll to zoom. Space follows your hero. P pauses in solo. Enter opens team chat in multiplayer. Esc closes menus.</p>' +
    TEXT.help.end +
    btn('close', 'Got it', '', '', 'gold')
  dialog.showModal()
}
dialog.onclose = () => {
  if (openHelp) {
    send('speed', { value: previousSpeed })
    openHelp = false
  }
}
// Orders for the match, plus what only a solo game or its menu sends.
type Message = Action | 'lobby' | 'practice' | 'skip' | 'speed' | 'start'
function send(action: Message, data: object = {}) {
  if (multi.playing) return multi.send(action, data)
  if (socket?.readyState === 1) socket.send(JSON.stringify({ action, ...data }))
}
function connect() {
  activate()
  const button = el('play') as HTMLButtonElement
  button.disabled = true
  socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play')
  socket.onopen = () => send('start', config)
  socket.onclose = () => {
    button.disabled = false
    if (dialog.open) dialog.close()
    dialog.innerHTML =
      '<h2>Disconnected</h2><p>The local game server is unavailable. Restart it and return to setup.</p>' +
      btn('leave', 'Back to setup', '', '', 'gold')
    dialog.showModal()
  }
  socket.onmessage = (event) => receiveGame(JSON.parse(event.data))
}
function receiveGame(msg: Snapshot | { world: World; seat?: number }) {
  if ('world' in msg) {
    lastHero = undefined
    el('menu').hidden = true
    el('game').hidden = false
    if (board && board.w.name !== msg.world.name) board.dispose()
    if (!board || board.w.name !== msg.world.name) board = new Board(msg.world)
    board.names = multi.info?.roster ?? []
    board.gridKey = ''
    board.keys.clear()
    board.resize()
    board.selected = msg.seat ?? (config.hunt ? 0 : 1)
    board.follow = board.selected
    board.drag = undefined
    board.positions.clear()
    board.jumps.clear()
    board.state = undefined
    board.cam = mid(board.w.pit)
    board.zoom = Math.max(21, Math.min(34, innerWidth / 42))
    cancel()
    panel = ''
    inspectionOpen = false
    inspectedTile = undefined
    return
  }
  const previous = board.state
  s = msg
  const liveHero = s.units.find((u) => u.id === s.me)
  if (liveHero) lastHero = { ...liveHero }
  listen(s, previous, board.cam)
  if (
    previous &&
    (s.role !== previous.role ||
      s.riding !== previous.riding ||
      s.respawn !== previous.respawn ||
      s.stats[s.me].death !== previous.stats[previous.me].death)
  ) {
    cancel(true)
    board.selected = s.riding ?? s.me
    board.follow = s.me
    board.positions.delete(s.me)
    if (dead()) {
      const friend = s.units.find((a) => a.kind === (s.hunter ? 'Fiend' : 'Gnome'))
      if (friend) board.focus(mid(friend))
    }
  }
  const fresh = s.units.find(
    (a) => a.kind === 'Cart' && a.owner === s.me && !previous?.units.some((v) => v.id === a.id),
  )
  if (fresh) {
    cancel()
    board.selected = fresh.id
    inspectionOpen = true
    inspectedTile = undefined
    board.focus(mid(fresh))
  }
  if (board.group.length > 1) {
    board.group = board.group.filter((id) => s.units.some((a) => a.id === id))
    if (!board.group.length) board.group = [s.riding ?? s.me]
  }
  board.impacts(s)
  board.state = s
  if (!holding) hud()
  if (s.winner && dialog.open && !dialog.querySelector('table')) dialog.close()
  if (s.winner && !dialog.open) result()
}
function result() {
  dialog.innerHTML =
    '<div class="label">' +
    (s.winner === (s.hunter ? 'Fiend' : 'Gnomes') ? 'Victory' : 'Defeat') +
    ' · ' +
    time(s.t) +
    '</div><h2>' +
    s.winner +
    ' win' +
    (s.winner === 'Fiend' ? 's' : '') +
    '</h2>' +
    '<table><tr><th>Player</th><th>Survived</th><th>Damage</th><th>Gold earned</th></tr>' +
    s.stats
      .map(
        (r, i) =>
          '<tr><td>' +
          (multi.playing ? escapeName(board.names[i]) + ' · ' + r.name : r.name) +
          (i === s.me ? ' (you)' : '') +
          '</td><td>' +
          time(Math.max(0, (r.death || s.t) - (i ? 0 : start))) +
          '</td><td>' +
          num(r.damage) +
          '</td><td>' +
          num(r.earned) +
          '</td></tr>',
      )
      .join('') +
    '</table>' +
    '<div class="row">' +
    (multi.playing
      ? multi.host
        ? btn('lobby', 'Return to lobby', '', '', 'gold')
        : '<span>Waiting for the host to return to the lobby.</span>'
      : btn('again', 'Rematch', '', '', 'gold')) +
    btn('leave', multi.playing ? 'Leave room' : 'Back to setup') +
    '</div>'
  dialog.showModal()
}
// Preserve active controls across ticks so clicks and tooltips survive counter updates.
function patch(current: Node, next: Node) {
  if (current.isEqualNode(next)) return
  if (current.nodeName !== next.nodeName) {
    current.parentNode!.replaceChild(next, current)
    return
  }
  if (current.nodeType === Node.TEXT_NODE) {
    current.nodeValue = next.nodeValue
    return
  }
  if (current instanceof Element && next instanceof Element) {
    for (const name of current.getAttributeNames())
      if (!next.hasAttribute(name)) current.removeAttribute(name)
    for (const attr of next.attributes)
      if (current.getAttribute(attr.name) !== attr.value) current.setAttribute(attr.name, attr.value)
  }
  const children = [...next.childNodes]
  children.forEach((child, i) => {
    if (current.childNodes[i]) patch(current.childNodes[i], child)
    else current.appendChild(child)
  })
  while (current.childNodes.length > children.length) current.removeChild(current.lastChild!)
}
const rendered = new Map<string, string>()
function update(id: string, html: string) {
  const node = el(id)
  if (rendered.get(id) !== html) {
    const fragment = node.cloneNode(false) as HTMLElement
    fragment.innerHTML = html
    patch(node, fragment)
    rendered.set(id, html)
  }
}
const hero = () => s.units.find((a) => a.id === (s.riding ?? s.me))
const selected = () => s.units.find((a) => a.id === board.selected) ?? hero()
const dead = () => !!s.respawn || (!!s.stats[s.me].death && s.role === 'Gnome')
const builder = () => s.role === 'Gnome' && !dead() && !s.riding
const cartSelected = () => selected()?.kind === 'Cart' && selected()?.owner === s.me
const grouped = () => board.group.flatMap((id) => s.units.find((a) => a.id === id) ?? [])
// One message for a whole group. Nothing goes for an empty list.
function sendGroup(action: Action, units: Entity[], data: object = {}) {
  if (units.length) send(action, { ids: units.map((a) => a.id), ...data })
}
const ownBuildings = () => grouped().filter((a) => a.owner === s.me && isBuilding(a.kind))
// Nothing while it is being built, upgraded or removed: the server refuses those.
const nextLevel = (a: Entity) =>
  a.kind === 'Shaft' || a.ready > s.t || a.finish || a.demolishAt ? undefined : tiersOf(a.kind)?.[a.level]
function selectGroup(units: Entity[]) {
  cancel()
  board.group = units.map((a) => a.id)
  inspectionOpen = true
  inspectedTile = undefined
}
function cart(key: string, pos?: Point) {
  const id = key === 'exit' ? s.riding : selected()?.id
  const group = grouped().filter((a) => a.kind === 'Cart' && a.owner === s.me)
  if (key !== 'exit' && group.length > 1) sendGroup('cart', group, { key, ...pos })
  else if (id !== undefined) send('cart', { id, key, ...pos })
}
function spiritChoice() {
  const wait = Math.ceil(spirits.unlock - s.t)
  if (s.respawn)
    return (
      '<div class="info"><b>' +
      s.role +
      '</b><small>Returns in ' +
      time(Math.ceil(s.respawn - s.t)) +
      '</small></div>' +
      (multi.playing ? '' : btn('speed', 'Change speed')) +
      (multi.playing ? '' : btn('again', 'Restart'))
    )
  if (multi.playing && wait > 0)
    return (
      '<div class="info"><b>Afterlife</b><small>' + TEXT.hud.chooseAfterlife(time(wait)) + '</small></div>'
    )
  const spirit = TEXT.hud.spiritLabel,
    hound = TEXT.hud.houndLabel
  return (
    '<div class="info"><b>Afterlife</b><small>' +
    (wait > 0 ? 'Unlocks in ' + time(wait) : 'Permanent choice') +
    '</small></div>' +
    btn(
      (wait > 0 ? 'practice:' : 'revive:') + 'Spirit',
      (wait > 0 ? 'Try ' : '') + spirit,
      'Hex, Veil, Surge and Haste',
      '',
      'spirit',
    ) +
    (s.hounds < spirits.maxHounds
      ? btn(
          (wait > 0 ? 'practice:' : 'revive:') + 'Hound',
          (wait > 0 ? 'Try ' : '') + hound,
          'Earn gold for damage, shop and recall',
          '',
          'hound',
        )
      : '<span>' + TEXT.game.houndSlotsFull + '</span>') +
    (multi.playing ? '' : btn('again', 'Restart'))
  )
}
function objective() {
  if (s.winner) return s.winner
  if (dead())
    return s.respawn
      ? 'Spectating · ' + s.role + ' respawns in ' + Math.ceil(s.respawn - s.t) + 's'
      : s.t < spirits.unlock
        ? 'Eliminated · Choose at 5:00' + (multi.playing ? '' : ' or try a role early in practice')
        : 'Choose a new role below. This choice lasts until the match ends.'
  if (s.t < start && !s.me)
    return (
      TEXT.hud.gnomesBuilding +
      Math.ceil(start - s.t) +
      's. ' +
      (multi.playing ? '' : btn('skip', 'Start hunt'))
    )
  if (board.skill === 'Jump')
    return 'Left-click open ground within ' + jump.range + ' tiles · Right-click to cancel'
  if (board.skill === 'Snare')
    return TEXT.hud.snareHint
  if (board.skill === 'Hex')
    return TEXT.hud.hexHint
  if (board.build || board.skill === 'Barrier')
    return (
      (board.build || board.skill) +
      ' · <span style="color:#8ed3ff">Blue · Open</span> &nbsp; <span style="color:#ff9792">Red · Blocked</span> &nbsp; Right-click to cancel'
    )
  if (board.preview) return TEXT.hud.aimHint(board.skill, board.preview.target, board.preview.range)
  if (s.riding && !cartSelected()) return btn('cart:exit', 'Leave cart') + ' You are riding in a cart.'
  return ''
}
function abilityBar() {
  return s.spells
    .map((key, i) => {
      const left = Math.ceil((s.cooldown[key] || 0) - s.t)
      const detail =
        left > 0
          ? left + 's'
          : key === 'Fleet'
            ? 'Passive'
            : key === 'Silent Claws'
              ? s.claws + ' left'
              : key === 'Scan' && !s.items.some((item) => item.name === 'Boots' && item.level >= scans.boots)
                ? 'Boots ' + scans.boots
                : cooldownOf(s.role, key) + 's CD'
      return btn(
        'spell:' + key,
        key + '<small>' + detail + '</small>',
        TEXT.spells[key],
        'QWER'[i],
        left > 0 ? 'dim' : '',
      )
    })
    .join('')
}
function groupPanel(group: Entity[]) {
  const own = dead() ? [] : ownBuildings(),
    next = own.flatMap((a) => nextLevel(a) ?? [])
  const total = { g: next.reduce((sum, b) => sum + b.g, 0), c: next.reduce((sum, b) => sum + b.c, 0) }
  const button = (id: string, label: string, shown: boolean) =>
    '<button data-act="' + id + '"' + (shown ? '' : ' class="absent" disabled') + '>' + label + '</button>'
  return (
    '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' +
    TEXT.hud.selected(group.length) +
    '</h2><div class="group">' +
    group
      .map((a) =>
        btn(
          'pick:' + a.id,
          unitIcon(a) + '<small>' + a.level + '</small><span class="hp"><i style="width:' + (100 * a.hp) / a.max + '%"></i></span>',
          TEXT.hud.groupTip(a.kind, a.level),
        ),
      )
      .join('') +
    '</div>' +
    button('upgrade', TEXT.hud.upgradeAll(price(total)), !!next.length) +
    button('sell', TEXT.hud.sellAll(own.length), !!own.length)
  )
}
function inspection() {
  if (!inspectionOpen) return ''
  const group = grouped()
  if (!inspectedTile && group.length > 1) return groupPanel(group)
  const a = inspectedTile ? undefined : s.units.find((u) => u.id === board.selected) ?? (board.selected === s.me ? lastHero : undefined)
  if (a) {
    const b = tiersOf(a.kind)?.[Math.max(0, a.level - 1)]
    const details: string[] = []
    details.push('Health', Math.ceil(a.hp) + ' / ' + a.max + ' HP')
    if (a.armor !== undefined) details.push('Armour', Math.round(a.armor * 100) + '%')
    else if (b?.armor !== undefined) details.push('Armour', Math.round(b.armor * 100) + '%')
    if (a.kind !== 'Fiend') {
      if (a.attackDamage !== undefined) details.push('Damage', num(a.attackDamage) + ' per hit')
      else if (b?.dmg) details.push('Damage', num(b.dmg) + ' per hit')
      if (a.attackRate !== undefined && a.attackRate) details.push('Attack rate', a.attackRate.toFixed(2) + ' /s')
    }
    if (b?.range) details.push('Range', b.range + ' tiles')
    if (a.moveSpeed !== undefined) details.push('Move speed', a.moveSpeed.toFixed(2) + ' tiles/s')
    if (a.regenRate !== undefined) details.push('Regeneration', '+' + num(a.regenRate) + ' HP/s')
    if (a.kind === 'Sellsword') details.push('Range', swords[Math.max(0, a.level - 1)].range + ' tiles')
    const incomeRate = a.incomeRate ?? (b?.rate || undefined)
    if (incomeRate !== undefined) details.push(a.kind === 'Mint' || a.kind === 'Shaft' ? 'Income' : a.kind === 'Mole' ? 'Mining' : 'Rate', '+' + num(incomeRate) + (a.kind === 'Mole' ? ' crystal/s' : ' gold/s'))
    if (a.kind === 'Mint' && a.incomePenalty) details.push('Crowding', '−' + Math.round(a.incomePenalty * 100) + '% income')
    if (a.kind === 'Fiend') {
      details.push('Attack', num(a.attackDamage ?? s.attack) + ' damage' + (a.attackRate ? ' · ' + a.attackRate.toFixed(2) + '/s' : ''))
    }
    const owner = a.owner === s.me ? 'Yours' : hunter(a) === s.hunter ? 'Ally' : 'Enemy'
    let html = '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' + a.kind + (b || a.level > 1 ? ' · ' + a.level : '') + '</h2><p class="inspect-owner">' + owner + (a.ghost ? ' · Last seen' : '') + '</p><dl>'
    for (let i = 0; i < details.length; i += 2) html += '<dt>' + details[i] + '</dt><dd>' + details[i + 1] + '</dd>'
    html += '</dl>'
    if (a.owner === s.me && !dead()) {
      const next = tiersOf(a.kind)?.[a.level]
      if (next) html += btn('upgrade', 'Upgrade · ' + price(next))
      if (b && a.kind !== 'Gnome') html += btn('repair', 'Repair') + btn('sell', 'Sell')
      if (['Market', 'Burrow', 'Hall'].includes(a.kind)) html += btn('manage', a.kind === 'Market' ? 'Trade' : 'Train')
    }
    if (a.kind === 'Cart' && s.role === 'Gnome' && !dead()) {
      const seats = carts[a.level - 1].seats, used = a.passengers?.length ?? 0, wait = Math.ceil((a.jumpAt ?? 0) - s.t)
      html += '<p>' + used + ' / ' + seats + ' seats</p>'
      html += s.riding === a.id ? btn('cart:exit', 'Leave cart') : btn('cart:board', 'Board')
      if (a.owner === s.me) html += btn('cart:load', 'Load nearby') + btn('cart:unload', 'Unload all') + btn('jump', 'Jump · ' + (wait > 0 ? wait + 's' : jump.range + ' tiles')) + btn('cart:stop', 'Stop')
    }
    if ((s.role === 'Fiend' && a.kind === 'Hound') || (builder() && a.kind === 'Gnome' && a.owner !== s.me))
      html += btn('give:gold', 'Send ' + gifts.gold + 'g') + btn('give:resource', TEXT.hud.sendCrystal(s.hunter ? gifts.hunterCrystal : gifts.crystal))
    const gearItems = a.kind === 'Hound' ? a.items ?? [] : a.kind === 'Fiend' ? (a.id === s.me && s.hunter ? s.items : s.fiendItems ?? []) : []
    return html + (hunter(a) ? '<div class="inspect-items"><b>Equipment · ' + gearItems.length + ' / ' + itemSlots + '</b>' + gearItems.map((item) => '<span>' + itemIcon(item) + item.name + ' ' + item.level + ' · ' + item.label + '</span>').join('') + ('<span>' + TEXT.hud.emptySlot + '</span>').repeat(itemSlots - gearItems.length) + '</div>' : '')
  }
  if (inspectedTile) {
    const kind = board.w.rows[inspectedTile.y]?.[inspectedTile.x]
    if (kind === '$' || kind === '*') {
      const rich = kind === '$'
      return '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' + (rich ? 'Yellow crystal seam' : 'Blue crystal seam') + '</h2><p>' + (rich ? TEXT.hud.richSeam : TEXT.hud.seam) + '</p>'
    }
  }
  return ''
}
function deck() {
  if (dead()) return spiritChoice()
  const a = s.role === 'Gnome' ? s.units.find((u) => u.id === s.me) ?? lastHero ?? hero() : selected()
  if (!a)
    return (
      '<div class="info"><b>' +
      (dead() ? 'Spectating' : TEXT.hud.pit) +
      '</b><small>' +
      board.w.name +
      '</small></div>' +
      btn('center', 'Centre camera', '', 'Space') +
      (multi.playing ? '' : btn('again', 'Restart'))
    )
  const b = tiersOf(a.kind)?.[a.level - 1]
  const own = a.owner === s.me
  const wait = Math.max(a.finish, a.ready) - s.t
  const info = a.demolishAt
    ? 'Removing · ' + (a.demolishAt - s.t).toFixed(1) + 's'
    : a.finish
      ? 'Upgrading · ' + Math.ceil(wait) + 's'
      : wait > 0
        ? 'Building · ' + Math.ceil(wait) + 's'
        : a.id === s.me
          ? s.order + (!s.hunter ? '' : ' · ' + s.attack + ' damage')
          : b?.rate
            ? '+' + b.rate + ' gold/s'
            : b?.dmg
              ? b.dmg + ' damage · ' + b.range + ' range'
              : b?.armor
                ? Math.round(b.armor * 100) + '% defence'
                : a.ghost
                  ? 'Last seen'
                  : own
                    ? 'Yours'
                    : multi.playing
                      ? escapeName(board.names[a.owner] ?? '')
                      : a.owner
                        ? TEXT.board.gnome(a.owner)
                        : 'Hunter'
  let html =
    '<div class="info"><b>' +
    a.kind +
    (b || a.level > 1 ? ' · ' + a.level : '') +
    '</b><div class="hp"><i style="width:' +
    (100 * a.hp) / a.max +
    '%"></i></div>' +
    Math.ceil(a.hp) +
    ' / ' +
    a.max +
    ' HP<small>' +
    info +
    '</small></div>'
  const avatar = s.hunter ? portrait() : logo(s.role, s.me)
  html += btn('center', avatar, 'Select and follow your hero', 'Space', 'avatar', board.follow === s.me)
  if (s.role === 'Spirit' && a.kind === 'Fiend' && s.fiendItems) {
    const items = s.fiendItems
    return (
      html +
      '<div class="equipment"><b>' + TEXT.hud.fiendGear +
      items.length +
      ' / ' + itemSlots + '</b><div>' +
      (items
        .map((i) => '<span>' + i.name + ' ' + i.level + ' <small>' + i.label + '</small></span>')
        .join('') || 'No items equipped') +
      '</div></div><div class="abilities">' +
      abilityBar() +
      '</div>'
    )
  }
  if (a.demolishAt) return html + '<span>Demolition in progress</span>'
  if (s.riding && s.role !== 'Gnome') return html + btn('cart:exit', 'Leave cart')
  if (s.role === 'Spirit')
    return (
      html +
      '<span class="ability-note">Aura · +10% tower damage and mining within 3 tiles</span><div class="abilities">' +
      abilityBar() +
      '</div>'
    )
  if ((s.role === 'Fiend' && a.kind === 'Hound') || (builder() && a.kind === 'Gnome' && !own)) {
    html +=
      btn('give:gold', 'Send ' + gifts.gold + 'g') + btn('give:resource', TEXT.hud.sendCrystal(s.hunter ? gifts.hunterCrystal : gifts.crystal))
  } else if (!s.hunter) {
    html += btn('build', 'Build', 'Choose a building', 'B', 'primary')
  } else
    html += btn(
      'shop',
      TEXT.hud.buy,
      TEXT.hud.buyAtPit,
      'B',
      'primary',
    )
  return html + '<div class="abilities">' + abilityBar() + '</div>'
}
function popup() {
  let body = '',
    title = ''
  const levels = (total: number) =>
    '<div class="row">' +
    btn('tier:-1', '−') +
    '<b>Tier ' +
    shopTier +
    ' / ' +
    total +
    '</b>' +
    btn('tier:1', '+') +
    '</div>'
  if (panel === 'build') {
    title = 'Build structures'
    body =
      '<div class="grid">' +
      plans
        .map((k, i) =>
          btn(
            k === 'Shaft' ? 'shafts' : 'place:' + k,
            k + '<small>' + price(buildings[k][0]) + '</small>',
            descriptions[k],
            hotkeys[i].toUpperCase(),
          ),
        )
        .join('') +
      '</div><p>' + TEXT.build.hint(buildReach) + '</p>'
  } else if (panel === 'shafts') {
    title = 'Deep Shafts · ' + s.builders + ' builders'
    body =
      '<div class="grid">' +
      buildings.Shaft.map((b, i) =>
        btn(
          'shaft:' + (i + 1),
          '+' + b.rate + ' g/s<small>' + price(b) + ' · ' + b.size + '×' + b.size + '</small>',
        ),
      ).join('') +
      '</div>'
  } else if (panel === 'shop') {
    title = TEXT.hud.pitShop(s.items.length + '/' + itemSlots)
    body =
      '<p>' +
      (hero() && inside(mid(hero()!), board.w.pit)
        ? TEXT.hud.sellRefund
        : TEXT.hud.returnPit) +
      '</p>' +
      levels(14) +
      '<div class="grid shop-grid">' +
      Object.entries(gear)
        .map(([k, line]) => {
          const item = line[shopTier - 1]
          // Keep the cell, so every tier page has the same size.
          if (!item) return '<span></span>'
          return btn(
            'buy:' + k,
            itemIcon(item) + k + '<small>' + price(item) + '</small><small>' + item.label + '</small>',
            item.label,
          )
        })
        .join('') +
      btn('crystal', crystalIcon + TEXT.hud.crystal('1') + '<small>' + price(crystalPrice) + '</small>') +
      '</div><h3>Inventory</h3><div class="grid shop-grid owned">' +
      s.items
        .map((item, i) =>
          btn(
            'sellItem:' + (i + 1),
            itemIcon(item) + item.name + ' ' + item.level + '<small>Sell · ' + price(item) + '</small>',
            item.label,
          ),
        )
        .join('') +
      ('<button disabled>' + TEXT.hud.emptySlot + '</button>').repeat(
        itemSlots - s.items.length,
      ) +
      '</div>'
  } else if (panel === 'manage') {
    const a = selected()
    if (!a || !['Market', 'Burrow', 'Hall'].includes(a.kind)) return ''
    title = a.kind
    if (a.kind === 'Market') {
      const lot = tradePrice(s.price, 1), bulk = tradePrice(s.price, market.bulk), bulkCrystal = market.bulk * market.lot
      body =
        '<div class="row">' +
        btn('trade:buy', 'Buy ' + market.lot + ' crystal · ' + lot.buy + goldIcon) +
        btn('trade:sell', 'Sell ' + market.lot + ' crystal · ' + lot.sell + goldIcon) +
        '</div>' +
        '<div class="row">' +
        btn('bulk:buy', 'Buy ' + bulkCrystal + ' · ' + num(bulk.buy) + goldIcon) +
        btn('bulk:sell', 'Sell ' + bulkCrystal + ' · ' + num(bulk.sell) + goldIcon) +
        '</div>'
    } else {
      const burrow = a.kind === 'Burrow',
        line = burrow ? moles : swords,
        b = line[shopTier - 1] ?? line[0]
      body =
        levels(line.length) +
        '<div class="row">' +
        btn(
          'train:' + (burrow ? 'Mole' : 'Sellsword'),
          burrow
            ? TEXT.hud.mole + ' · ' + price(b) + '<small>' + b.rate + ' crystal/s</small>'
            : 'Sellsword · ' + price(b) + '<small>' + b.dmg + ' damage · ' + b.range + ' range</small>',
        ) +
        (burrow
          ? btn('train:Builder', 'Shaft builder · 1' + crystalIcon + '<small>5s · ' + s.builders + ' ready</small>') +
            btn('shafts', 'Dig shaft')
          : '') +
        '</div>' +
        (burrow
          ? '<h3>Transport</h3><div class="grid">' +
            carts
              .map((spec, i) =>
                btn(
                  'cartTrain:' + (i + 1),
                  spec.seats + ' seats<small>' + price(spec) + ' · ' + num(spec.hp) + ' HP</small>',
                  'One cart per size',
                ),
              )
              .join('') +
            '</div>'
          : '')
    }
  } else return ''
  return '<div class="row"><h2>' + title + '</h2>' + btn('cancel', '×', 'Close', 'Esc') + '</div>' + body
}
const shortFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: SHORT_DIGITS })
const rateFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: RATE_DIGITS })
// Top bar numbers stay whole up to SHORT_FROM, then shorten to fit their box.
const short = (n: number) => (n < SHORT_FROM ? num(n) : shortFormat.format(n))
const rate = (n: number) => (n < SHORT_RATE_FROM ? String(Number(n.toPrecision(SHORT_DIGITS))) : rateFormat.format(n))
// Top bar: resources left, the Fiend and Gnomes around the clock, options right.
function topBar() {
  return resources() + players() + misc()
}
function resources() {
  if (s.role === 'Spirit') return '<div class="board resources"><span class="role-tag">' + TEXT.hud.spiritTag + '</span></div>'
  const gnome = s.role === 'Gnome'
  const wide = gnome ? '' : ' wide'
  const mine = (kind: string) => s.units.filter((a) => a.owner === s.me && a.kind === kind)
  const count = mine('Mole').length
  const cap = moleCap(mine('Granary').filter((a) => a.ready <= s.t).length)
  return (
    '<div class="board resources">' +
    '<div class="cell gold-cell' + wide + '" title="' + TEXT.hud.goldTip(num(s.gold)) + '">' + goldIcon + '<b>' + short(s.gold) + '</b><em>' + TEXT.hud.perSecond(rate(s.income)) + '</em></div>' +
    '<div class="cell crystal-cell' + wide + '" title="' + TEXT.hud.crystalTip(num(s.crystal)) + '">' + crystalIcon + '<b>' + short(s.crystal) + '</b><em>' + TEXT.hud.perSecond(rate(s.mining)) + '</em></div>' +
    (gnome ? '<div class="cell mole-cell" title="' + TEXT.hud.molesTip(num(count), num(cap)) + '">' + moleIcon + '<b>' + count + '<i>/' + cap + '</i></b></div>' : '') +
    '</div>'
  )
}
function players() {
  const seats = Array.from({ length: s.stats.length - 1 }, (_, k) => k + 1)
  // Odd seats sit right of the clock, even seats left. Each side grows outward from the clock.
  const left = seats.filter((i) => i % 2 === 0).reverse()
  const right = seats.filter((i) => i % 2 === 1)
  return (
    '<div class="board players"><div class="half left">' + medal() + left.map((i) => face(i)).join('') + '</div>' +
    clock() +
    '<div class="half">' + right.map((i) => face(i)).join('') + '</div></div>'
  )
}
function medal() {
  const cls = (s.t < start ? ' asleep' : '') + (s.me === 0 ? ' me' : '') + (s.stats[0].left ? ' left-game' : '')
  return btn('follow:0', portrait(), TEXT.game.fiend, '', 'medal' + cls, board.follow === 0)
}
function face(i: number) {
  const stat = s.stats[i]
  const name = multi.playing ? board.names[i] : stat.name
  const state =
    i === s.me ? TEXT.hud.faceState.you : stat.left ? TEXT.hud.faceState.left : stat.waiting ? TEXT.hud.faceState.waiting : stat.role === 'Spirit' ? TEXT.hud.faceState.spirit : stat.role === 'Hound' ? TEXT.hud.faceState.hound : ''
  const cls = (i === s.me ? ' me' : '') + (stat.left ? ' left-game' : stat.waiting ? ' waiting' : '')
  const title = escapeName(TEXT.hud.face(name, state)).replaceAll('"', '&quot;')
  return '<span class="seat" style="--c:' + GNOME_COLORS[i - 1] + '">' + btn('follow:' + i, logo(stat.role, i, stat.look), title, '', 'face' + cls, board.follow === i) + '</span>'
}
function clock() {
  const solo = !multi.playing
  const head = s.t < start
  const wait = start - s.t
  const phase = s.botsPaused ? TEXT.hud.botsIdle : head ? TEXT.hud.headStart : s.practice ? TEXT.hud.practice : TEXT.hud.hunt
  return (
    '<div class="clock' + (head && wait <= URGENT_SECONDS ? ' urgent' : '') + (solo ? ' solo' : '') + '">' +
    (solo ? btn('pause', s.speed ? 'Ⅱ' : '▶', TEXT.hud.pauseTip) : '') +
    '<div><small>' + phase + '</small><b>' + time(head ? Math.ceil(wait) : s.t) + '</b></div>' +
    (solo ? btn('speed', (s.speed || previousSpeed) + '×', TEXT.hud.speedTip) : '') +
    '<i class="drain" style="width:' + (head ? (wait / start) * 100 : 0) + '%"></i>' +
    '</div>'
  )
}
function misc() {
  const unread = multi.unread
  return (
    '<div class="board options">' +
    (multi.playing
      ? btn(
          'chat',
          '<svg viewBox="0 0 24 24"><path d="M3 4h18v12h-9l-5 5v-5H3z"/></svg>' +
            (unread ? '<i class="dot">' + (unread > UNREAD_MAX ? UNREAD_MAX + '+' : unread) + '</i>' : ''),
          TEXT.hud.chatTip,
          '',
          unread ? 'unread' : '',
        )
      : '') +
    btn('help', '?', TEXT.hud.helpTip) +
    btn('menu', '<svg viewBox="0 0 24 24"><path d="M3 5h18v3H3zM3 10.5h18v3H3zM3 16h18v3H3z"/></svg>', TEXT.hud.menuTip) +
    '</div>'
  )
}
function hud() {
  update('top', topBar())
  update('objective', s.speed ? objective() : 'Paused ' + btn('pause', 'Resume'))
  update('notice', s.message)
  update('deck', deck())
  const inspect = inspection()
  el('inspect').hidden = !inspect
  update('inspect', inspect)
  const pop = popup()
  el('popup').hidden = !pop
  update('popup', pop)
}
// The shop stays open while playing; only an explicit close or a role change shuts it.
function cancel(closeShop = false) {
  if (closeShop || panel !== 'shop') panel = ''
  board.build = ''
  board.skill = ''
  board.preview = undefined
  board.tier = 1
  el('overlay').style.cursor = 'default'
}
function move(pt: Point) {
  send('move', { x: Math.floor(pt.x), y: Math.floor(pt.y) })
  board.click = { ...pt, time: performance.now() }
}
function soundSlider() {
  return (
    '<label class="sound-control">Effects <input id="volume" type="range" min="0" max="100" value="' +
    volume() +
    '"><span id="level">' +
    volume() +
    '%</span></label><label class="sound-control">Music <input id="music" type="range" min="0" max="100" value="' +
    musicVolume() +
    '"><span id="music-level">' +
    musicVolume() +
    '%</span></label>'
  )
}
function showMenu() {
  dialog.showModal()
  const slider = el('volume') as HTMLInputElement
  slider.oninput = () => {
    setVolume(+slider.value)
    el('level').textContent = slider.value + '%'
  }
  slider.onchange = () => play('gold', 0)
  const music = el('music') as HTMLInputElement
  music.oninput = () => {
    setMusic(+music.value)
    el('music-level').textContent = music.value + '%'
  }
}
function showParty() {
  const room = multi.info!
  dialog.innerHTML =
    '<h2>Room ' +
    room.code +
    '</h2><p>' +
    board.w.name +
    ' · The match keeps running while the menu is open.</p>' +
    '<table><tr><th>Player</th><th>Role</th><th>Status</th></tr>' +
    room.roster
      .map((name, i) => {
        const member = room.players.find((p) => p.seat === i)
        const status = !member
          ? 'Bot'
          : member.bot
            ? 'Bot covering'
            : !member.online
              ? 'Offline'
              : member.id === room.host
                ? 'Host'
                : 'Online'
        return (
          '<tr><td>' +
          escapeName(name) +
          (i === s.me ? ' (you)' : '') +
          '</td><td>' +
          s.stats[i].name +
          '</td><td>' +
          status +
          '</td></tr>'
        )
      })
      .join('') +
    '</table>' +
    soundSlider() +
    '<p>Leaving gives your seat to a bot permanently. Refresh to reconnect and keep your seat.</p><div class="row">' +
    btn('close', 'Resume') +
    btn('leave', 'Leave room') +
    '</div>'
  showMenu()
}
function act(id: string) {
  const [action, key] = id.split(':')
  if (action === 'close') {
    dialog.close()
    return
  }
  if (multi.playing) {
    if (action === 'leave') return multi.leave()
    if (action === 'lobby') return multi.send('lobby')
    if (action === 'chat') {
      board.keys.clear()
      multi.chat()
      return
    }
    if (['pause', 'speed', 'skip', 'practice', 'again'].includes(action)) return
  }
  if (action === 'leave') {
    socket.onclose = null
    location.reload()
    return
  }
  if (action === 'help') {
    help()
    return
  }
  if (!s) return
  const a = selected()
  if (action === 'again') {
    openHelp = false
    dialog.close()
    send('start', config)
    return
  }
  if (action === 'practice') {
    send('practice', { key })
    dialog.close()
    return
  }
  if (action === 'menu') {
    board.keys.clear()
    if (multi.playing) {
      multi.chat(false)
      showParty()
      return
    }
    if (s.speed) {
      previousSpeed = s.speed
      send('speed', { value: 0 })
      openHelp = true
    }
    dialog.innerHTML =
      '<h2>' +
      board.w.name +
      '</h2><h3>Solo testing</h3><p>Try upgrades or stop bot orders while you build. Towers and income stay active. Restart to reset.</p><div class="row">' +
      btn('practice:bots', s.botsPaused ? 'Activate bots' : 'Idle bots') +
      (s.role === 'Spirit'
        ? ''
        : btn(
            'practice:funds',
            TEXT.hud.funds('1,000', s.hunter ? '1' : '100'),
          ) +
          btn(
            'practice:rich',
            TEXT.hud.funds('10M', s.hunter ? '512' : '3M'),
          )) +
      '</div>' +
      (s.role === 'Gnome'
        ? '<div class="row">' +
          (builder() ? btn('practice:cart', 'Try cart') : '') +
          (s.remaining > 1 || dead()
            ? btn('practice:Spirit', TEXT.hud.trySpirit) +
              (s.hounds < spirits.maxHounds ? btn('practice:Hound', TEXT.hud.tryHound) : '')
            : '') +
          '</div>' +
          '<p>' + TEXT.hud.retireGnome + '</p>'
        : '') +
      soundSlider() +
      '<p>Restarting or leaving ends this match.</p><div class="row">' +
      btn('close', 'Resume') +
      (multi.playing ? '' : btn('again', 'Restart')) +
      btn('leave', 'Back to setup') +
      '</div>'
    showMenu()
    return
  }
  if (action === 'revive') {
    if (!s.speed) send('speed', { value: previousSpeed })
    send('revive', { key })
  }
  if (action === 'give' && a) send('give', { id: a.id, key })
  if (action === 'cart') cart(key)
  if (action === 'cartTrain' && a) send('train', { key: 'Cart', tier: +key, id: a.id })
  if (action === 'jump' && cartSelected() && (a?.jumpAt ?? 0) <= s.t) {
    cancel()
    board.skill = 'Jump'
    el('overlay').style.cursor = 'crosshair'
  }
  if (action === 'pause') {
    if (s.speed) previousSpeed = s.speed
    send('speed', { value: s.speed ? 0 : previousSpeed })
    return
  }
  if (action === 'speed') {
    send('speed', { value: s.speed >= 8 ? 1 : (s.speed || previousSpeed) * 2 })
    return
  }
  if (action === 'skip') {
    send('skip')
    return
  }
  if (action === 'center') {
    if (board.follow === s.me && hero()) board.follow = undefined
    else {
      cancel()
      board.selected = s.riding ?? s.me
      board.follow = s.me
      board.cam = mid(hero() || board.w.pit)
    }
  }
  if (action === 'follow' && (+key === s.me ? hero() : s.units.some((u) => u.id === +key))) board.follow = +key
  if (action === 'cancel') cancel(true)
  if (action === 'pick') board.selected = +key
  if (action === 'drop' && board.group.length > 1) board.group = board.group.filter((v) => v !== +key)
  if (action === 'inspect') {
    inspectionOpen = false
    inspectedTile = undefined
  }
  if (['shop', 'build', 'manage', 'shafts'].includes(action)) {
    const old = panel
    cancel()
    shopTier = 1
    panel = old === action ? '' : action
  }
  if (action === 'tier')
    shopTier = Math.max(
      1,
      Math.min(panel === 'shop' ? 14 : a?.kind === 'Burrow' ? 8 : 11, shopTier + Number(key)),
    )
  const plan = action === 'shaft' ? 'Shaft' : key
  if ((action === 'place' || action === 'shaft') && isBuilding(plan)) {
    cancel()
    board.build = plan
    board.tier = action === 'shaft' ? +key : 1
    el('overlay').style.cursor = 'crosshair'
  }
  if (action === 'spell' && isSpell(key) && s.spells.includes(key)) {
    cancel()
    const { target, range, radius } = spells[key]
    if (target) {
      board.skill = key
      const boots = s.items.find((item) => item.name === 'Boots')?.level ?? 0
      board.preview = { target, range, radius: key === 'Scan' ? scans.radius[boots - scans.boots] : radius }
      el('overlay').style.cursor = 'crosshair'
    } else send('spell', { key })
  }
  if (a) {
    if ((action === 'upgrade' || action === 'sell') && board.group.length > 1)
      sendGroup(action, ownBuildings().filter((b) => action === 'sell' || nextLevel(b)))
    else if (action === 'upgrade' || action === 'sell') send(action, { id: a.id })
    if (action === 'repair') send('target', { id: a.id })
    if (action === 'bulk') send('trade', { key, id: a.id, tier: 2 })
    if (action === 'trade' || action === 'train') send(action, { key, id: a.id, tier: shopTier })
  }
  if (action === 'buy' || action === 'sellItem' || action === 'crystal')
    send(action, { key, tier: action === 'sellItem' ? +key : shopTier })
  hud()
}
document.addEventListener('click', (event) => {
  const id = (event.target as Element).closest('button')?.dataset.act
  if (id) act(id)
})
document.addEventListener('pointerdown', (e) => (holding = !!(e.target as Element).closest('button')))
window.addEventListener('pointerup', () => (holding = false))
document.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  const id = (e.target as Element).closest('button')?.dataset.act
  if (id?.startsWith('pick:')) act(id.replace('pick', 'drop'))
})
dialog.oncancel = (e) => {
  if (s?.winner) e.preventDefault()
}
window.onresize = () =>
  board && el('menu').hidden ? board.resize() : landscape(el('vista') as HTMLCanvasElement)
window.onblur = () => {
  if (board) board.drag = undefined
  board?.keys.clear()
  holding = false
}
window.onkeyup = (e) => board?.keys.delete(e.key)
window.onkeydown = (e) => {
  if (!s || !el('menu').hidden || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return
  if (multi.playing && e.key === 'Enter') {
    e.preventDefault()
    if (!e.repeat) act('chat')
    return
  }
  if (multi.playing && e.key === 'Escape' && !el('team-chat').hidden) {
    multi.chat(false)
    return
  }
  if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    board.keys.add(e.key)
    return
  }
  if (e.repeat) return
  const k = e.key.toLowerCase(),
    i = hotkeys.indexOf(k),
    j = 'qwer'.indexOf(k)
  if (panel === 'build' && i >= 0) act(plans[i] === 'Shaft' ? 'shafts' : 'place:' + plans[i])
  else if (j >= 0 && s.spells[j]) act('spell:' + s.spells[j])
  else if (k === ' ') {
    e.preventDefault()
    act('center')
  } else if (k === 'escape') act(panel || board.build || board.skill ? 'cancel' : 'menu')
  else if (k === 'p') act('pause')
  else if (k === 'j' && cartSelected()) act('jump')
  else if (k === 'b' && builder()) act('build')
  else if (k === 'b' && s.hunter && !dead()) act('shop')
  else if (k === 'x') act('sell')
  else if (k === 'u') act('upgrade')
  else if (k === 's') cartSelected() ? cart('stop') : send('stop')
}
const overlay = el('overlay')
overlay.onpointermove = (e) => {
  board.pointer = { x: e.clientX, y: e.clientY }
  if (e.buttons === 4)
    board.focus({
      x: board.cam.x - e.movementX / board.zoom,
      y: board.cam.y - e.movementY / (board.zoom * 0.824),
    })
}
overlay.onwheel = (e) => {
  board.zoom = Math.max(10, Math.min(65, board.zoom * Math.exp(-e.deltaY * 0.001)))
}
overlay.onpointerdown = (e) => {
  if (multi.playing) multi.chat(false)
  if (e.button === 1 || s.winner) return
  const x = e.clientX,
    y = e.clientY
  board.pointer = { x, y }
  const tile = board.tile(x, y),
    under = board.under(board.pointer),
    // A hunter can always attack a Gnome he sees behind a building.
    obj = (s.hunter && under.find((u) => u.kind === 'Gnome')) || under[0]
  if (e.button === 2) {
    board.drag = undefined
    if (!s.speed) return
    if (board.skill || board.build || (panel && panel !== 'shop')) {
      cancel()
      hud()
      return
    }
    const own = (kind: Kind) => grouped().filter((b) => b.owner === s.me && b.kind === kind)
    const wagons = own('Cart'), diggers = own('Mole'), fighters = own('Sellsword'), at = { x: tile.x, y: tile.y }
    sendGroup('cart', wagons, { key: 'drive', ...at })
    sendGroup('mine', diggers, at)
    sendGroup('send', fighters, at)
    if (wagons.length + diggers.length + fighters.length && !board.group.includes(s.me)) return hud()
    if (obj && !obj.ghost && !hunter(obj) && (s.hunter || (builder() && isBuilding(obj.kind))))
      send('target', { id: obj.id })
    else move(board.tile(x, y, s.hunter ? 2 : 1))
  } else if (board.build) {
    if (!s.speed) return
    const b = board.ghost()
    send('build', { key: board.build, tier: board.tier, x: b.x, y: b.y })
    if (!e.shiftKey) cancel()
  } else if (board.skill) {
    if (!s.speed) return
    if (board.skill === 'Jump') cart('jump', tile)
    else {
      const kind = board.preview!.target,
        target = kind === 'Ground' ? undefined : board.aimed()
      // A miss keeps the spell aimed.
      if (kind !== 'Ground' && !target) return
      send('spell', { key: board.skill, id: target?.id, ...(board.skill === 'Barrier' ? board.ghost() : tile) })
    }
    cancel()
  } else {
    // A left press selects on release: a click takes one thing, a drag a box.
    board.drag = { x, y }
    overlay.setPointerCapture(e.pointerId)
    return
  }
  hud()
}
overlay.onpointercancel = () => (board.drag = undefined)
overlay.onpointerup = (e) => {
  if (e.button || !board.drag) return
  const at = { x: e.clientX, y: e.clientY },
    from = board.drag
  board.pointer = at
  const box = board.boxing()
  board.drag = undefined
  if (s.winner) return
  const before = lastClick,
    time = performance.now()
  lastClick = undefined
  const twin =
    !box && before && time - before.time < DOUBLE_CLICK_MS && Math.hypot(at.x - before.x, at.y - before.y) <= DRAG_PIXELS
      ? s.units.find((a) => a.id === before.id && a.owner === s.me && !a.ghost)
      : undefined
  if (box) {
    const found = boxed(board.under(from, at), s.me)
    if (found.length) selectGroup(found)
  } else if (twin) selectGroup(sameType(s.units, twin))
  else {
    cancel()
    const tile = board.tile(at.x, at.y),
      under = board.under(at)
    const tileType = board.w.rows[tile.y]?.[tile.x]
    const current = inspectionOpen && !inspectedTile ? board.selected : undefined
    const next = nextSelection(under, current)
    // The first click of a double-click may cycle past the selected thing the player means.
    const meant = under.find((a) => a.id === current) ?? next
    if (meant) lastClick = { ...at, time, id: meant.id }
    inspectionOpen = !!next || tileType === '$' || tileType === '*'
    inspectedTile = !next && (tileType === '$' || tileType === '*') ? { x: tile.x, y: tile.y } : undefined
    board.selected = next?.id ?? s.riding ?? s.me
    if (next?.id === s.me) board.follow = s.me
  }
  hud()
}
function mapClick(e: PointerEvent) {
  const r = el('mini').getBoundingClientRect()
  const pt = {
    x: ((e.clientX - r.left) * board.w.w) / r.width,
    y: ((e.clientY - r.top) * board.w.h) / r.height,
  }
  if (e.button === 2) cartSelected() ? cart('drive', { x: Math.floor(pt.x), y: Math.floor(pt.y) }) : move(pt)
  else if (board.skill === 'Long Blink' || board.skill === 'Scan') {
    send('spell', { key: board.skill, x: Math.floor(pt.x), y: Math.floor(pt.y) })
    cancel()
  } else board.focus(pt)
}
el('mini').onpointerdown = mapClick
el('mini').onpointermove = (e) => {
  if (e.buttons === 1) mapClick(e)
}
const multi = new Multiplayer(config, receiveGame, () => {
  if (multi.info?.phase === 'lobby') {
    if (dialog.open) dialog.close()
    if (board) {
      board.state = undefined
      board.keys.clear()
    }
    if (el('menu').hidden) landscape(el('vista') as HTMLCanvasElement)
    el('menu').hidden = false
    el('game').hidden = true
  } else if (board?.state) {
    board.names = multi.info!.roster
    if (s.winner) result()
    else if (dialog.open && dialog.querySelector('#volume')) showParty()
  }
})
menu()
