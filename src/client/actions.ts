import { objective } from './deck.ts'
import { dialog, el, update } from './dom.ts'
import { help, showParty, showSolo } from './dialogs.ts'
import { dropSocket, send } from './connection.ts'
import { btn } from './format.ts'
import { topBar } from './topbar.ts'
import { tray, dock } from './tray.ts'
import { maxLevel, view } from './views.ts'
import { BULK_TIER, SELECT_GAP } from './consts.ts'
import { play } from './sound.ts'
import { cartSelected, dead, grouped, hero, nextLevel, ownBuildings, selected, ui, config } from './state.ts'
import { gear, isBuilding, isSpell, scans, spells, type ItemName } from '../shared/balance.ts'
import { mid, type Action, type CartOrder, type Entity, type Fields, type Point } from '../shared/model.ts'

// One message for a whole group. Nothing goes for an empty list.
export function sendGroup<A extends 'sell' | 'upgrade' | 'mine' | 'waypoint' | 'send' | 'cart'>(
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
  if (closeShop) ui.grid = ''
  if (!ui.panel) ui.selling = false
  ui.confirmSell = false
  board.build = ''
  board.skill = ''
  board.preview = undefined
  board.tier = 1
  el('overlay').style.cursor = 'default'
}
export function move(pt: Point, queue = false, attack = false) {
  const { board } = ui
  const x = Math.floor(pt.x),
    y = Math.floor(pt.y)
  send('move', { x, y, queue, attack })
  // The unit's middle ends up here, as in the server's goal.
  board.click = { ...mid({ x, y, size: ui.s.hunter ? 2 : 1 }), time: performance.now(), attack }
}
export function selectGroup(units: Entity[]) {
  const { board } = ui
  cancel(true)
  board.group = units.map((a) => a.id)
  ui.inspectionOpen = true
  ui.inspectedTile = undefined
}
export function hud() {
  const { s, board } = ui
  // Only the selected Apprentice can dig, so losing him ends the placing.
  if (board.build === 'Shaft' && selected()?.kind !== 'Builder') cancel()
  if (view()) {
    if (!ui.trayOpen) play('ui_open')
    ui.trayOpen = true
  } else if (!board.build && !board.skill) ui.trayOpen = false // aiming only hides it
  update('top', topBar())
  update('objective', s.speed ? objective() : 'Paused ' + btn('pause', 'Resume'))
  update('notice', s.message)
  update('deck', tray() + dock())
}
// The cue of any key or button. A press that opens the tray already sounds like the tray.
export function select(press?: () => void) {
  const before = ui.trayOpen
  press?.()
  if (before || !ui.trayOpen) play('ui_select', SELECT_GAP)
}
export function act(id: string) {
  const [action, key, tier] = id.split(':')
  const { s, board, multi } = ui
  // A pending sell is only confirmed by a second sell. Any other act just cancels it.
  if (ui.confirmSell && id !== 'sell') {
    ui.confirmSell = false
    return hud()
  }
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
  if (action === 'give' && a)
    send('give', { id: a.id, key: key as 'gold' | 'resource', tier: ui.shift ? BULK_TIER : 1 })
  if (action === 'cart') cart(key as CartOrder)
  if (action === 'jump' && cartSelected() && (a?.jumpAt ?? 0) <= s.t) {
    cancel()
    board.skill = 'Jump'
    el('overlay').style.cursor = 'crosshair'
  }
  if (action === 'attackMove' && s.hunter && !dead()) {
    cancel()
    board.skill = 'Attack'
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
  if (action === 'stop') send('stop')
  if (action === 'center') {
    if (board.follow === s.me && hero()) board.follow = undefined
    else {
      cancel()
      board.selected = s.riding ?? s.me
      board.follow = s.me
      board.cam = mid(hero() || board.w.pit)
      ui.inspectionOpen = false
      ui.inspectedTile = undefined
    }
  }
  if (action === 'follow' && (+key === s.me ? hero() : s.units.some((u) => u.id === +key))) board.follow = +key
  if (action === 'cancel') {
    cancel(true)
    ui.inspectionOpen = false
    ui.inspectedTile = undefined
    board.selected = s.riding ?? s.me
  }
  if (action === 'escape') {
    if (ui.selling) ui.selling = false
    else if (board.build || board.skill) cancel()
    else if (ui.panel) cancel(true)
    else {
      const open = view()
      return act(open?.back ? 'grid:' : open && !open.fixed ? 'cancel' : 'menu')
    }
  }
  if (action === 'pick') board.selected = +key
  if (action === 'drop' && board.group.length > 1) board.group = board.group.filter((v) => v !== +key)
  if (action === 'build' || action === 'shop') {
    const old = ui.panel
    cancel(true)
    ui.panel = old === action ? '' : action
  }
  if (action === 'level') {
    const line = ui.panel === 'shop' ? 'shop' : a?.kind === 'Hall' ? 'Hall' : undefined
    if (line) ui.levels[line] = Math.max(1, Math.min(maxLevel(line), ui.levels[line] + Number(key)))
  }
  if (action === 'grid') ui.grid = key as typeof ui.grid
  if (action === 'selling') ui.selling = !ui.selling
  if (action === 'place' && isBuilding(key)) {
    cancel()
    board.build = key
    board.tier = +tier || 1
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
    if (action === 'sell') {
      // The first press asks, the second sends.
      if (!ui.confirmSell) {
        ui.confirmSell = true
        return hud()
      }
      ui.confirmSell = false
    }
    if ((action === 'upgrade' || action === 'sell') && board.group.length > 1)
      sendGroup(
        action,
        ownBuildings().filter((b) => action === 'sell' || nextLevel(b)),
      )
    else if (action === 'upgrade' || action === 'sell') send(action, { id: a.id })
    if (action === 'repair' || action === 'attack') send('target', { id: a.id })
    if (action === 'trade') send('trade', { key: key as 'buy' | 'sell', id: a.id, tier: ui.shift ? BULK_TIER : 1 })
    if (action === 'train')
      send('train', {
        key: key as 'Mole' | 'Sellsword' | 'Cart' | 'Builder',
        id: a.id,
        tier: +tier,
      })
  }
  if (action === 'buy')
    send('buy', { key: key as ItemName, tier: gear[key as ItemName].length > 1 ? ui.levels.shop : 1 })
  if (action === 'sellItem') send('sellItem', { tier: +key })
  if (action === 'crystal') send('crystal', { tier: ui.shift ? BULK_TIER : 1 })
  hud()
}
