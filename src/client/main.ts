import './style.css'
import { Multiplayer, escapeName } from './rooms.ts'
import { activate, listen, play, setVolume, volume, musicVolume, setMusic } from './sound.ts'
import { landscape, portrait } from './art.ts'
import {
  buildings,
  carts,
  spirits,
  jump,
  descriptions,
  gear,
  maps,
  mobility,
  motes,
  spells,
  start,
  support,
  swords,
} from '../shared/balance.ts'
import {
  hunter,
  mid,
  inside,
  type Snapshot,
  type Config,
  type World,
  type Point,
} from '../shared/model.ts'
import { Board } from './board.ts'

const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const dialog = el('dialog') as HTMLDialogElement
const config: Config = {
  difficulty: 'Standard',
  map: 0,
  wardens: 2,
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
const actions = [
  'Hearth',
  'Wall',
  'Tower',
  'Market',
  'Depot',
  'Hall',
  'Library',
  'Lantern',
  'Granary',
  'Shaft',
]
const hotkeys = 'hwtmdalngs'
const num = (n: number) => Math.floor(n + 1e-6).toLocaleString('en-US')
const time = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const price = (cost: { g: number; c: number }, item = false) =>
  [cost.g ? num(cost.g) + 'g' : '', cost.c ? num(cost.c) + (item ? 'm' : 'c') : '']
    .filter(Boolean)
    .join(' + ') || 'Free'
function btn(id: string, label: string, hint = '', key = '', cls = '') {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    id +
    '" title="' +
    hint +
    '">' +
    (key ? '<kbd>' + key + '</kbd>' : '') +
    label +
    '</button>'
  )
}
function options(id: string, names: string[], val: string) {
  const box = select(id)
  box.innerHTML = names.map((n) => '<option>' + n + '</option>').join('')
  box.value = val
}
function menu() {
  landscape(el('vista') as HTMLCanvasElement)
  options('map', maps, maps[config.map])
  options('difficulty', ['Relaxed', 'Standard', 'Veteran'], config.difficulty ?? 'Standard')
  select('difficulty').onchange = () => {
    config.difficulty = select('difficulty').value
    refresh()
  }
  options('support', support, config.support)
  options('mobility', mobility, config.mobility)
  const roles = document.querySelectorAll<HTMLButtonElement>('.role')
  function refresh() {
    roles.forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === config.hunt)))
    el('loadout').hidden = config.hunt
    el('powers').hidden = !config.hunt
    el('count').textContent = String(config.wardens)
    ;(el('minus') as HTMLButtonElement).disabled = config.wardens === 1
    ;(el('plus') as HTMLButtonElement).disabled = config.wardens === 7
    el('summary').textContent = config.hunt
      ? 'You vs ' + config.wardens + ' Warden bot' + (config.wardens === 1 ? '' : 's')
      : 'You' +
        (config.wardens > 1
          ? ' + ' + (config.wardens - 1) + ' ally bot' + (config.wardens > 2 ? 's' : '')
          : '') +
        ' vs 1 Ravager bot'
    for (const id of ['support', 'mobility']) select(id).title = spells[select(id).value][1]
    sessionStorage.setItem('setup', JSON.stringify(config))
  }
  roles.forEach((b, i) => {
    b.insertAdjacentHTML('beforeend', portrait(!!i))
    b.onclick = () => {
      config.hunt = !!i
      refresh()
    }
  })
  select('map').onchange = () => {
    config.map = select('map').selectedIndex
    config.wardens = [2, 4, 6][config.map]
    refresh()
  }
  select('support').onchange = () => {
    config.support = select('support').value
    refresh()
  }
  select('mobility').onchange = () => {
    config.mobility = select('mobility').value
    refresh()
  }
  el('minus').onclick = () => {
    config.wardens--
    refresh()
  }
  el('plus').onclick = () => {
    config.wardens++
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
    '<h2>How to play</h2><h3>Warden</h3><p>Kill the Ravager with towers. Click <b>Go to plot</b>, then place a free Hearth for gold. Fit a Wall in the plot entrance and a Tower just inside. Buildings must be within 8 tiles of you. Leave a one-tile escape route. Hunters cannot fit.</p>' +
    '<p>Right-click a wall to keep repairing it. Upgrade your Hearth for income, then your walls and towers. Towers stop firing during upgrades. Click a visible Ravager to inspect equipment. Selling takes two seconds. A Market unlocks higher tiers and crystal trading. Train Motes at a Depot for crystal. Right-click a seam with a Mote selected to change its mine.</p>' +
    '<h3>Ravager</h3><p>Kill every Warden. Scout the small squares on the minimap. Right-click a unit to pursue it, or move behind its wall to break through. Each point of building damage earns one gold. Recall to heal and buy gear in the central Den. You have one life.</p>' +
    '<h3>Second roles</h3><p>If another Warden survives, you can choose a side at 5:00. Shades buff towers and Motes within 3 tiles. Thralls hunt alongside the Ravager. Both respawn in 60s.</p>' +
    '<h3>Carts</h3><p>Train one at a Depot. Select the cart and board or load nearby allies. Right-click ground to drive. Jump crosses obstacles and Unload releases everyone. Try these roles and carts from Menu during a solo match.</p>' +
    '<h3>Controls</h3><p>Left-click to select or place. Right-click to move or cancel. Click the minimap to look, right-click to travel. Pan with arrows or drag with the middle mouse button. Scroll to zoom. Space follows your hero. P pauses in solo. Enter opens team chat in multiplayer. Esc closes menus.</p>' +
    '<p>Hover over commands for requirements and ability details. The match ends when the Ravager or all Wardens die.</p>' +
    btn('close', 'Got it', '', '', 'gold')
  dialog.showModal()
}
dialog.onclose = () => {
  if (openHelp) {
    send('speed', { value: previousSpeed })
    openHelp = false
  }
}
function send(action: string, data: object = {}) {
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
    board.follow = true
    board.selected = msg.seat ?? (config.hunt ? 0 : 1)
    board.positions.clear()
    board.jumps.clear()
    board.state = undefined
    board.cam = mid(board.w.den)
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
    cancel()
    board.selected = s.riding ?? s.me
    board.follow = true
    board.positions.delete(s.me)
    if (dead()) {
      const friend = s.units.find((a) => a.kind === (s.hunter ? 'Ravager' : 'Warden'))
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
  board.impacts(s)
  board.state = s
  if (!holding) hud()
  if (s.winner && dialog.open && !dialog.querySelector('table')) dialog.close()
  if (s.winner && !dialog.open) result()
}
function result() {
  dialog.innerHTML =
    '<div class="label">' +
    (s.winner === (s.hunter ? 'Ravager' : 'Wardens') ? 'Victory' : 'Defeat') +
    ' · ' +
    time(s.t) +
    '</div><h2>' +
    s.winner +
    ' win' +
    (s.winner === 'Ravager' ? 's' : '') +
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
const dead = () => !!s.respawn || (!!s.stats[s.me].death && s.role === 'Warden')
const builder = () => s.role === 'Warden' && !dead() && !s.riding
const cartSelected = () => selected()?.kind === 'Cart' && selected()?.owner === s.me
function cart(key: string, pos?: Point) {
  const id = key === 'exit' ? s.riding : selected()?.id
  if (id !== undefined) send('cart', { id, key, ...pos })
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
      '<div class="info"><b>Afterlife</b><small>Choose Shade or Thrall in ' + time(wait) + '</small></div>'
    )
  const shade = 'Shade<small>Support the Wardens</small>',
    thrall = 'Thrall<small>Join the Ravager</small>'
  return (
    '<div class="info"><b>Afterlife</b><small>' +
    (wait > 0 ? 'Unlocks in ' + time(wait) : 'Permanent choice') +
    '</small></div>' +
    btn(
      (wait > 0 ? 'practice:' : 'revive:') + 'Shade',
      (wait > 0 ? 'Try ' : '') + shade,
      'Hex, Veil, Surge and Haste',
      '',
      'spirit',
    ) +
    (s.thralls < spirits.maxThralls
      ? btn(
          (wait > 0 ? 'practice:' : 'revive:') + 'Thrall',
          (wait > 0 ? 'Try ' : '') + thrall,
          'Earn gold for damage, shop and recall',
          '',
          'thrall',
        )
      : '<span>Thrall slots full</span>') +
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
      'Wardens are building. You emerge in ' +
      Math.ceil(start - s.t) +
      's. ' +
      (multi.playing ? '' : btn('skip', 'Start hunt'))
    )
  if (board.skill === 'Jump')
    return 'Left-click open ground within ' + jump.range + ' tiles · Right-click to cancel'
  if (board.skill === 'Snare')
    return 'Click ground within 6 tiles to stun the Ravager · Right-click to cancel'
  if (board.skill === 'Hex')
    return 'Click the visible Ravager within 6 tiles · Right-click to cancel'
  if (board.build || board.skill === 'Barrier')
    return (
      (board.build || board.skill) +
      ' · <span style="color:#8ed3ff">Blue · Open</span> &nbsp; <span style="color:#ff9792">Red · Blocked</span> &nbsp; Right-click to cancel'
    )
  if (board.skill || board.build)
    return 'Left-click to place ' + (board.skill || board.build) + ' · Right-click to cancel'
  if (s.riding && !cartSelected()) return btn('cart:exit', 'Leave cart') + ' You are riding in a cart.'
  const hit = s.units.find((a) => a.owner === s.me && s.t - a.hit < 4)
  return hit ? btn('focus:' + hit.id, hit.kind + ' under attack!') : ''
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
              : key === 'Scan' && !s.items.some((item) => item.name === 'Boots' && item.level >= 8)
                ? 'Boots 8'
                : (s.role === 'Shade' && key === 'Veil' ? 45 : spells[key][0]) + 's CD'
      return btn(
        'spell:' + key,
        key + '<small>' + detail + '</small>',
        spells[key][1],
        'QWER'[i],
        left > 0 ? 'dim' : '',
      )
    })
    .join('')
}
function inspection() {
  if (!inspectionOpen) return ''
  const a = inspectedTile ? undefined : s.units.find((u) => u.id === board.selected) ?? (board.selected === s.me ? lastHero : undefined)
  if (a) {
    const b = buildings[a.kind]?.[Math.max(0, a.level - 1)]
    const details: string[] = []
    details.push('Health', Math.ceil(a.hp) + ' / ' + a.max + ' HP')
    if (a.armor !== undefined) details.push('Armour', Math.round(a.armor * 100) + '%')
    else if (b?.armor !== undefined) details.push('Armour', Math.round(b.armor * 100) + '%')
    if (a.kind !== 'Ravager') {
      if (a.attackDamage !== undefined) details.push('Damage', num(a.attackDamage) + ' per hit')
      else if (b?.dmg) details.push('Damage', num(b.dmg) + ' per hit')
      if (a.attackRate !== undefined && a.attackRate) details.push('Attack rate', a.attackRate.toFixed(2) + ' /s')
    }
    if (b?.range) details.push('Range', b.range + ' tiles')
    if (a.moveSpeed !== undefined) details.push('Move speed', a.moveSpeed.toFixed(2) + ' tiles/s')
    if (a.regenRate !== undefined) details.push('Regeneration', '+' + num(a.regenRate) + ' HP/s')
    if (a.kind === 'Sellsword') details.push('Range', swords[Math.max(0, a.level - 1)].range + ' tiles')
    const incomeRate = a.incomeRate ?? (b?.rate || undefined)
    if (incomeRate !== undefined) details.push(a.kind === 'Hearth' || a.kind === 'Shaft' ? 'Income' : a.kind === 'Mote' ? 'Mining' : 'Rate', '+' + num(incomeRate) + (a.kind === 'Mote' ? ' crystal/s' : ' gold/s'))
    if (a.kind === 'Hearth' && a.incomePenalty) details.push('Crowding', '−' + Math.round(a.incomePenalty * 100) + '% income')
    if (a.kind === 'Ravager') {
      details.push('Attack', num(a.attackDamage ?? s.attack) + ' damage' + (a.attackRate ? ' · ' + a.attackRate.toFixed(2) + '/s' : ''))
    }
    const owner = a.owner === s.me ? 'Yours' : hunter(a) === s.hunter ? 'Ally' : 'Enemy'
    let html = '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' + a.kind + (b || a.level > 1 ? ' · ' + a.level : '') + '</h2><p class="inspect-owner">' + owner + (a.ghost ? ' · Last seen' : '') + '</p><dl>'
    for (let i = 0; i < details.length; i += 2) html += '<dt>' + details[i] + '</dt><dd>' + details[i + 1] + '</dd>'
    html += '</dl>'
    if (a.owner === s.me && !dead()) {
      if (a.kind === 'Warden') html += btn('plot', 'Go to plot')
      if (b && buildings[a.kind]?.[a.level]) html += btn('upgrade', 'Upgrade · ' + price(buildings[a.kind][a.level]))
      if (b && a.kind !== 'Warden') html += btn('repair', 'Repair') + btn('sell', 'Sell')
      if (['Market', 'Depot', 'Hall'].includes(a.kind)) html += btn('manage', a.kind === 'Market' ? 'Trade' : 'Train')
    }
    if (a.kind === 'Cart' && s.role === 'Warden' && !dead()) {
      const seats = carts[a.level - 1].seats, used = a.passengers?.length ?? 0, wait = Math.ceil((a.jumpAt ?? 0) - s.t)
      html += '<p>' + used + ' / ' + seats + ' seats</p>'
      html += s.riding === a.id ? btn('cart:exit', 'Leave cart') : btn('cart:board', 'Board')
      if (a.owner === s.me) html += btn('cart:load', 'Load nearby') + btn('cart:unload', 'Unload all') + btn('jump', 'Jump · ' + (wait > 0 ? wait + 's' : '10 tiles')) + btn('cart:stop', 'Stop')
    }
    if ((s.role === 'Ravager' && a.kind === 'Thrall') || (builder() && a.kind === 'Warden' && a.owner !== s.me))
      html += btn('give:gold', 'Send 100g') + btn('give:resource', s.hunter ? 'Send 1 marrow' : 'Send 10 crystal')
    const gearItems = a.kind === 'Ravager' ? (a.id === s.me && s.hunter ? s.items : s.ravagerItems ?? []) : []
    return html + (a.kind === 'Ravager' ? '<div class="inspect-items"><b>Equipment · ' + gearItems.length + ' / 6</b>' + (gearItems.map((item) => '<span>' + item.name + ' ' + item.level + ' · ' + item.label + '</span>').join('') || '<span>Empty</span>') + '</div>' : '')
  }
  if (inspectedTile) {
    const kind = board.w.rows[inspectedTile.y]?.[inspectedTile.x]
    if (kind === '$' || kind === '*') {
      const rich = kind === '$'
      return '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' + (rich ? 'Yellow crystal seam' : 'Blue crystal seam') + '</h2><p>' + (rich ? 'A rich crystal deposit. Motes mine crystal here at twice the normal rate (+100%).' : 'A crystal deposit mined by Motes for crystal at the normal rate.') + '</p>'
    }
  }
  return ''
}
function deck() {
  if (dead()) return spiritChoice()
  const a = s.role === 'Warden' ? s.units.find((u) => u.id === s.me) ?? lastHero ?? hero() : selected()
  if (!a)
    return (
      '<div class="info"><b>' +
      (dead() ? 'Spectating' : 'The Den') +
      '</b><small>' +
      board.w.name +
      '</small></div>' +
      btn('center', 'Centre camera', '', 'Space') +
      (multi.playing ? '' : btn('again', 'Restart'))
    )
  const b = buildings[a.kind]?.[a.level - 1]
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
                        ? 'Warden ' + a.owner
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
  html += btn('center', portrait(s.hunter), 'Select and follow your hero', 'Space', 'avatar')
  if (s.role !== 'Warden' && a.kind === 'Ravager' && s.ravagerItems) {
    const items = s.ravagerItems
    return (
      html +
      '<div class="equipment"><b>Ravager gear · ' +
      items.length +
      ' / 6</b><div>' +
      (items
        .map((i) => '<span>' + i.name + ' ' + i.level + ' <small>' + i.label + '</small></span>')
        .join('') || 'No items equipped') +
      '</div></div><div class="abilities">' +
      abilityBar() +
      '</div>'
    )
  }
  if (a.demolishAt) return html + '<span>Demolition in progress</span>'
  if (s.riding && s.role !== 'Warden') return html + btn('cart:exit', 'Leave cart')
  if (s.role === 'Shade')
    return (
      html +
      '<span class="ability-note">Aura · +10% tower damage and mining within 3 tiles</span><div class="abilities">' +
      abilityBar() +
      '</div>'
    )
  if ((s.role === 'Ravager' && a.kind === 'Thrall') || (builder() && a.kind === 'Warden' && !own)) {
    html +=
      btn('give:gold', 'Send 100g') + btn('give:resource', s.hunter ? 'Send 1 marrow' : 'Send 10 crystal')
  } else if (!s.hunter) {
    const character = s.units.find((u) => u.id === s.me) ?? hero()
    html += btn('character', 'Character<small>' + (character ? Math.ceil(character.hp) + ' / ' + character.max + ' HP · ' + (s.order || 'Ready') : 'Warden') + '</small>', 'Inspect your character', '', 'character-select') + (builder() ? btn('plot', 'Go to plot', 'Move to your plot') : '')
    html += btn('build', 'Build', 'Choose a building', 'B', 'primary')
  } else
    html += btn(
      'shop',
      'Den shop<small>' + s.items.length + ' / 6 slots</small>',
      'Buy and sell items at the Den',
      'F',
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
      actions
        .map((k, i) =>
          btn(
            k === 'Shaft' ? 'shafts' : 'place:' + k,
            k + '<small>' + price(buildings[k][0]) + '</small>',
            descriptions[k],
            hotkeys[i].toUpperCase(),
          ),
        )
        .join('') +
      '</div><p>Build within 8 tiles. Walls snap to the centre of entrances.</p>'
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
    title = 'Den shop · ' + s.items.length + '/6'
    body =
      '<p>' +
      (hero() && inside(mid(hero()!), board.w.den)
        ? 'Sell for a full refund. Only the best Gloves and Armour count.'
        : 'Return to the Den to buy and sell.') +
      '</p>' +
      levels(14) +
      '<div class="grid">' +
      Object.entries(gear)
        .map(([k, line]) => {
          const item = line[shopTier - 1]
          if (!item) return ''
          return btn(
            'buy:' + k,
            k + ' · ' + price(item, true) + '<small>' + item.label + '</small>',
            item.label,
          )
        })
        .join('') +
      btn('marrow', '1 marrow<small>64,000g</small>') +
      '</div><h3>Inventory</h3><div class="grid">' +
      (s.items
        .map((item, i) =>
          btn(
            'sellItem:' + (i + 1),
            item.name + ' ' + item.level + '<small>Sell · ' + price(item, true) + '</small>',
            item.label,
          ),
        )
        .join('') || 'Empty') +
      '</div>'
  } else if (panel === 'manage') {
    const a = selected()
    if (!a || !['Market', 'Depot', 'Hall'].includes(a.kind)) return ''
    title = a.kind
    if (a.kind === 'Market') {
      const sale = Array.from({ length: 20 }, (_, i) => Math.max(20, s.price - 10 - 5 * i)).reduce(
        (a, b) => a + b,
      )
      body =
        '<div class="row">' +
        btn('trade:buy', 'Buy 10 crystal · ' + s.price + 'g') +
        btn('trade:sell', 'Sell 10 crystal · ' + (s.price - 10) + 'g') +
        '</div>' +
        '<div class="row">' +
        btn('bulk:buy', 'Buy 200 · ' + num(s.price * 20 + 950) + 'g') +
        btn('bulk:sell', 'Sell 200 · ' + num(sale) + 'g') +
        '</div>'
    } else {
      const depot = a.kind === 'Depot',
        line = depot ? motes : swords,
        b = line[shopTier - 1] ?? line[0]
      body =
        levels(line.length) +
        '<div class="row">' +
        btn(
          'train:' + (depot ? 'Mote' : 'Sellsword'),
          depot
            ? 'Mote · ' + price(b) + '<small>' + b.rate + ' crystal/s</small>'
            : 'Sellsword · ' + price(b) + '<small>' + b.dmg + ' damage · ' + b.range + ' range</small>',
        ) +
        (depot
          ? btn('train:Builder', 'Shaft builder · 1c<small>5s · ' + s.builders + ' ready</small>') +
            btn('shafts', 'Dig shaft')
          : '') +
        '</div>' +
        (depot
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
function hud() {
  const clock = s.t < start ? 'Head start · ' + Math.ceil(start - s.t) + 's' : 'Hunt · ' + time(s.t)
  update(
    'top',
    '<strong>Thornhold</strong><span>' +
      (s.botsPaused ? 'Bots idle · ' : s.practice ? 'Practice · ' : '') +
      clock +
      '</span><span>' +
      s.remaining +
      ' Warden' +
      (s.remaining === 1 ? '' : 's') +
      '</span>' +
      (s.role === 'Shade'
        ? '<span class="role-tag">Shade · Support the Wardens</span>'
        : '<span class="money">◆ ' +
          num(s.gold) +
          ' gold <em>+' +
          s.income.toFixed(s.income % 1 ? 1 : 0) +
          '/s</em></span><span class="crystal">♦ ' +
          num(s.crystal) +
          (!s.hunter ? ' crystal' : ' marrow') +
          (s.mining ? ' +' + Number(s.mining.toFixed(3)) + '/s' : '') +
          '</span>') +
      '<div class="tools">' +
      (multi.playing
        ? btn(
            'chat',
            'Team chat' + (multi.unread ? ' (' + multi.unread + ')' : ''),
            'Team chat (Enter)',
            '',
            multi.unread ? 'unread' : '',
          )
        : btn('pause', s.speed ? 'Ⅱ' : '▶', 'Pause or resume (P)') +
          btn('speed', (s.speed || previousSpeed) + '×', 'Change game speed')) +
      btn('help', '?', 'How to play') +
      btn('menu', 'Menu') +
      '</div>',
  )
  update('objective', s.speed ? objective() : 'Paused ' + btn('pause', 'Resume'))
  update('notice', s.message.endsWith('under attack!') ? '' : s.message)
  update('deck', deck())
  const inspect = inspection()
  el('inspect').hidden = !inspect
  update('inspect', inspect)
  const pop = popup()
  el('popup').hidden = !pop
  update('popup', pop)
}
function cancel() {
  panel = ''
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
      (s.role === 'Shade'
        ? ''
        : btn(
            'practice:funds',
            '+1,000 gold<small>' + (!s.hunter ? '+100 crystal' : '+1 marrow') + '</small>',
          ) +
          btn(
            'practice:rich',
            '+10M gold<small>' + (!s.hunter ? '+3M crystal' : '+512 marrow') + '</small>',
          )) +
      '</div>' +
      (s.role === 'Warden'
        ? '<div class="row">' +
          (builder() ? btn('practice:cart', 'Try cart') : '') +
          (s.remaining > 1 || dead()
            ? btn('practice:Shade', 'Try Shade') +
              (s.thralls < spirits.maxThralls ? btn('practice:Thrall', 'Try Thrall') : '')
            : '') +
          '</div>' +
          '<p>Trying a spirit retires your Warden for the match. Another Warden must survive.</p>'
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
    cancel()
    board.selected = s.riding ?? s.me
    board.follow = true
    board.cam = mid(hero() || board.w.den)
  }
  if (action === 'focus') {
    const target = s.units.find((a) => a.id === +key)
    if (target) board.focus(mid(target))
  }
  if (action === 'cancel') cancel()
  if (action === 'inspect') {
    inspectionOpen = false
    inspectedTile = undefined
  }
  if (action === 'character') {
    inspectionOpen = true
    inspectedTile = undefined
    board.selected = s.me
  }
  if (action === 'plot') {
    const p = board.w.plots[s.plot - 1]
    board.follow = true
    board.selected = s.riding ?? s.me
    move(p.stand)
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
      Math.min(panel === 'shop' ? 14 : a?.kind === 'Depot' ? 8 : 11, shopTier + Number(key)),
    )
  if (action === 'place' || action === 'shaft') {
    cancel()
    board.build = action === 'shaft' ? 'Shaft' : key
    board.tier = action === 'shaft' ? +key : 1
    el('overlay').style.cursor = 'crosshair'
  }
  if (action === 'spell' && s.spells.includes(key)) {
    cancel()
    if (['Blink', 'Long Blink', 'Ward', 'Surge', 'Barrier', 'Rally', 'Scan', 'Hex', 'Snare'].includes(key)) {
      board.skill = key
      const boots = s.items.find((item) => item.name === 'Boots')?.level ?? 0
      board.preview = {
        range: ({ Blink: 8, Ward: 6, Surge: 10, Barrier: 6, Hex: 6, Snare: 6 } as Record<string, number>)[key] ?? 0,
        radius: key === 'Scan' && boots >= 8 ? [13, 14, 15, 16, 19, 22, 25][boots - 8] : key === 'Barrier' ? 1 : 0,
        target: key === 'Hex' ? 'Ravager' : ['Ward', 'Surge'].includes(key) ? 'Building' : 'Ground',
      }
      el('overlay').style.cursor = 'crosshair'
    } else send('spell', { key })
  }
  if (a) {
    if (action === 'upgrade' || action === 'sell') send(action, { id: a.id })
    if (action === 'repair') send('target', { id: a.id })
    if (action === 'bulk') send('trade', { key, id: a.id, tier: 2 })
    if (action === 'trade' || action === 'train') send(action, { key, id: a.id, tier: shopTier })
  }
  if (['buy', 'sellItem', 'marrow'].includes(action))
    send(action, { key, tier: action === 'sellItem' ? +key : shopTier })
  hud()
}
document.addEventListener('click', (event) => {
  const id = (event.target as Element).closest('button')?.dataset.act
  if (id) act(id)
})
document.addEventListener('pointerdown', (e) => (holding = !!(e.target as Element).closest('button')))
window.addEventListener('pointerup', () => (holding = false))
document.addEventListener('contextmenu', (e) => e.preventDefault())
dialog.oncancel = (e) => {
  if (s?.winner) e.preventDefault()
}
window.onresize = () =>
  board && el('menu').hidden ? board.resize() : landscape(el('vista') as HTMLCanvasElement)
window.onblur = () => {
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
  if (panel === 'build' && i >= 0) act(actions[i] === 'Shaft' ? 'shafts' : 'place:' + actions[i])
  else if (j >= 0 && s.spells[j]) act('spell:' + s.spells[j])
  else if (k === ' ') {
    e.preventDefault()
    act('center')
  } else if (k === 'escape') act(panel || board.build || board.skill ? 'cancel' : 'menu')
  else if (k === 'p') act('pause')
  else if (k === 'j' && cartSelected()) act('jump')
  else if (k === 'b' && builder()) act('build')
  else if (k === 'f' && s.hunter && !dead()) act('shop')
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
    obj = board.pick(x, y),
    a = selected()
  if (e.button === 2) {
    if (!s.speed) return
    if (board.skill || board.build || panel) {
      cancel()
      hud()
      return
    }
    if (cartSelected()) cart('drive', tile)
    else if (a?.owner === s.me && a.kind === 'Mote') send('mine', { id: a.id, ...tile })
    else if (a?.owner === s.me && a.kind === 'Sellsword') send('send', { id: a.id, ...tile })
    else if (obj && !obj.ghost && !hunter(obj) && (s.hunter || (builder() && buildings[obj.kind])))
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
      if (board.skill === 'Hex' && (!obj || obj.kind !== 'Ravager' || obj.ghost)) return
      const target = obj
      send('spell', { key: board.skill, id: board.skill === 'Snare' ? undefined : target?.id, ...(board.skill === 'Barrier' ? board.ghost() : tile) })
    }
    cancel()
  } else {
    cancel()
    const tileType = board.w.rows[tile.y]?.[tile.x]
    inspectionOpen = !!obj || tileType === '$' || tileType === '*'
    inspectedTile = !obj && (tileType === '$' || tileType === '*') ? { x: tile.x, y: tile.y } : undefined
    board.selected = obj?.id ?? s.riding ?? s.me
    if (obj?.id === s.me) board.follow = true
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
