import { deck, objective } from './deck.ts'
import { dialog, el, update } from './dom.ts'
import { help, showParty, showSolo } from './dialogs.ts'
import { dropSocket, send } from './connection.ts'
import { btn } from './format.ts'
import { inspection } from './inspect.ts'
import { popup } from './shop.ts'
import { topBar } from './topbar.ts'
import { cartSelected, grouped, hero, nextLevel, ownBuildings, selected, ui, config } from './state.ts'
import { isBuilding, isSpell, scans, spells, type ItemName } from '../shared/balance.ts'
import { mid, type Action, type CartOrder, type Entity, type Fields, type Point } from '../shared/model.ts'

// One message for a whole group. Nothing goes for an empty list.
export function sendGroup<A extends 'sell' | 'upgrade' | 'mine' | 'send' | 'cart'>(
  action: A,
  units: Entity[],
  ...data: A extends 'sell' | 'upgrade' ? [] : [Omit<Fields[A], 'id' | 'ids'>]
) {
  if (units.length) send(action as Action, { ids: units.map((a) => a.id), ...data[0] } as Fields[Action])
}
export function cart(key: CartOrder, pos?: Point) {
  const { s } = ui
  const id = key === 'exit' ? s.riding : selected()?.id
  const group = grouped().filter((a) => a.kind === 'Cart' && a.owner === s.me)
  if (key !== 'exit' && group.length > 1) sendGroup('cart', group, { key, ...pos })
  else if (id !== undefined) send('cart', { id, key, ...pos })
}
// The shop stays open while playing; only an explicit close or a role change shuts it.
export function cancel(closeShop = false) {
  const { board } = ui
  if (closeShop || ui.panel !== 'shop') ui.panel = ''
  board.build = ''
  board.skill = ''
  board.preview = undefined
  board.tier = 1
  el('overlay').style.cursor = 'default'
}
export function move(pt: Point) {
  const { board } = ui
  send('move', { x: Math.floor(pt.x), y: Math.floor(pt.y) })
  board.click = { ...pt, time: performance.now() }
}
export function selectGroup(units: Entity[]) {
  const { board } = ui
  cancel()
  board.group = units.map((a) => a.id)
  ui.inspectionOpen = true
  ui.inspectedTile = undefined
}
export function hud() {
  const { s } = ui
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
export function act(id: string) {
  const [action, key] = id.split(':')
  const { s, board, multi } = ui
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
    dropSocket()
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
    ui.openHelp = false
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
    showSolo()
    return
  }
  if (action === 'revive') {
    if (!s.speed) send('speed', { value: ui.previousSpeed })
    send('revive', { key: key as 'Spirit' | 'Hound' })
  }
  if (action === 'give' && a) send('give', { id: a.id, key: key as 'gold' | 'resource' })
  if (action === 'cart') cart(key as CartOrder)
  if (action === 'cartTrain' && a) send('train', { key: 'Cart', tier: +key, id: a.id })
  if (action === 'jump' && cartSelected() && (a?.jumpAt ?? 0) <= s.t) {
    cancel()
    board.skill = 'Jump'
    el('overlay').style.cursor = 'crosshair'
  }
  if (action === 'pause') {
    if (s.speed) ui.previousSpeed = s.speed
    send('speed', { value: s.speed ? 0 : ui.previousSpeed })
    return
  }
  if (action === 'speed') {
    send('speed', { value: s.speed >= 8 ? 1 : (s.speed || ui.previousSpeed) * 2 })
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
    ui.inspectionOpen = false
    ui.inspectedTile = undefined
  }
  if (['shop', 'build', 'manage', 'shafts'].includes(action)) {
    const old = ui.panel
    cancel()
    ui.shopTier = 1
    ui.panel = old === action ? '' : action
  }
  if (action === 'tier')
    ui.shopTier = Math.max(
      1,
      Math.min(ui.panel === 'shop' ? 14 : a?.kind === 'Burrow' ? 8 : 11, ui.shopTier + Number(key)),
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
      sendGroup(
        action,
        ownBuildings().filter((b) => action === 'sell' || nextLevel(b)),
      )
    else if (action === 'upgrade' || action === 'sell') send(action, { id: a.id })
    if (action === 'repair') send('target', { id: a.id })
    if (action === 'bulk') send('trade', { key: key as 'buy' | 'sell', id: a.id, tier: 2 })
    if (action === 'trade' || action === 'train')
      send(action, { key, id: a.id, tier: ui.shopTier } as Fields['trade'] | Fields['train'])
  }
  if (action === 'buy') send('buy', { key: key as ItemName, tier: ui.shopTier })
  if (action === 'sellItem') send('sellItem', { tier: +key })
  if (action === 'crystal') send('crystal')
  hud()
}
