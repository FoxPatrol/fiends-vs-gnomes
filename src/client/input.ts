import { landscape } from './art.ts'
import { DOUBLE_CLICK_MS, DRAG_PIXELS } from './consts.ts'
import { el, dialog } from './dom.ts'
import { act, cancel, cart, hud, move, select, selectGroup, sendGroup } from './actions.ts'
import { send } from './connection.ts'
import { keyAct, view } from './views.ts'
import { boxed, nextSelection, sameType } from './selection.ts'
import { builder, cartSelected, dead, grouped, ui } from './state.ts'
import { isBuilding } from '../shared/balance.ts'
import { hunter, mid, shopCounter, trainer, type Entity, type Kind } from '../shared/model.ts'

// The last plain click: where, when, and the thing it meant, for a double-click
let lastClick: { x: number; y: number; time: number; id: number } | undefined
// Opens the shop tray for a living hunter. True when it is open now. A second click doesn't close it.
function openShop() {
  if (!ui.s.hunter || dead()) return false
  if (ui.panel !== 'shop') act('shop')
  return true
}
// Sends the selected Carts, Moles, Sellswords and Builders to a tile, or sets the waypoint of selected buildings that make units.
// True when the hero stays out of it.
function sendUnits(x: number, y: number, under: Entity[] = []) {
  const { s, board } = ui
  const own = (kind: Kind) => grouped().filter((b) => b.owner === s.me && b.kind === kind)
  const wagons = own('Cart'),
    diggers = own('Mole'),
    walkers = [...own('Sellsword'), ...own('Builder')],
    at = { x, y }
  sendGroup('cart', wagons, { key: 'drive', ...at })
  sendGroup('mine', diggers, at)
  sendGroup('send', walkers, at)
  if (board.group.includes(s.me)) return false
  if (!(wagons.length + diggers.length + walkers.length)) {
    const homes = grouped().filter((b) => b.owner === s.me && trainer(b)),
      self = homes.find((b) => under.includes(b))
    // On the building itself a right-click removes its waypoint, or repairs it when it has none.
    if (!homes.length || (self && !self.waypoint)) return false
    if (self) {
      sendGroup('waypoint', [self], { x: self.x, y: self.y })
      return true
    }
    sendGroup('waypoint', homes, at)
  }
  board.click = { ...mid({ ...at, size: 1 }), time: performance.now() }
  return true
}
function mapClick(e: PointerEvent) {
  const { board } = ui
  const r = el('mini').getBoundingClientRect()
  const pt = {
    x: ((e.clientX - r.left) * board.w.w) / r.width,
    y: ((e.clientY - r.top) * board.w.h) / r.height,
  }
  if (e.button === 2) {
    if (!sendUnits(Math.floor(pt.x), Math.floor(pt.y))) move(pt, e.shiftKey)
  } else if (board.skill === 'Long Blink' || board.skill === 'Scan') {
    send('spell', { key: board.skill, x: Math.floor(pt.x), y: Math.floor(pt.y) })
    cancel()
  } else if (board.skill === 'Attack') {
    move(pt, false, true)
    cancel()
  } else board.focus(pt)
}
// Shift turns the tray's ten-times mode on and off. The HUD is redrawn only when the screen state is there.
function setShift(on: boolean) {
  ui.shift = on
  if (ui.s) hud()
}
const shiftFrom = (e: PointerEvent) => {
  if (ui.shift !== e.shiftKey) setShift(e.shiftKey)
}
export function listenInput() {
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button')
    const id = button?.dataset.act
    if (id) select(() => act(id))
    // Outside the tray and dock, a button without an act has its own handler. Inside, it does nothing.
    else if (button && !button.closest('#deck')) select()
  })
  document.addEventListener('pointerdown', (e) => (ui.holding = !!(e.target as Element).closest('button')))
  document.addEventListener('pointerdown', shiftFrom)
  document.addEventListener('pointermove', shiftFrom)
  document.addEventListener('pointerup', shiftFrom)
  window.addEventListener('pointerup', () => (ui.holding = false))
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    const id = (e.target as Element).closest('button')?.dataset.act
    if (id?.startsWith('pick:')) act(id.replace('pick', 'drop'))
  })
  window.onresize = () =>
    ui.board && el('menu').hidden ? ui.board.resize() : landscape(el('vista') as HTMLCanvasElement)
  window.onblur = () => {
    if (ui.board) ui.board.drag = undefined
    ui.board?.keys.clear()
    ui.holding = false
    setShift(false)
  }
  window.onkeyup = (e) => {
    ui.board?.keys.delete(e.key)
    if (e.key === 'Shift') setShift(false)
  }
  window.onkeydown = (e) => {
    const { s, board, multi } = ui
    if (!s || !el('menu').hidden || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return
    // Any key but Sell only takes a pending sell back. Without preventDefault, Space would click a focused Sell.
    if (ui.confirmSell && keyAct(e.code) !== 'sell') {
      e.preventDefault()
      ui.confirmSell = false
      return select(hud)
    }
    if (multi.playing && e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) select(() => act('chat'))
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
    if (e.key === 'Shift') return setShift(true)
    const k = e.key.toLowerCase(),
      id = keyAct(e.code)
    if (k === ' ') {
      e.preventDefault()
      select(() => act('center'))
    } else if (k === 'escape') select(() => act('escape'))
    else if (k === 'p') select(() => act('pause'))
    else if (id) select(() => act(id))
    else if (k === 'a' && s.hunter && !ui.panel && !dead()) select(() => act('attackMove'))
    else if (k === 's' && !view() && !dead()) select(() => (cartSelected() ? cart('stop') : send('stop')))
  }
  const overlay = el('overlay')
  overlay.onpointermove = (e) => {
    const { board } = ui
    board.pointer = { x: e.clientX, y: e.clientY }
    if (e.buttons === 4)
      board.focus({
        x: board.cam.x - e.movementX / board.zoom,
        y: board.cam.y - e.movementY / (board.zoom * 0.824),
      })
  }
  overlay.onwheel = (e) => {
    const { board } = ui
    board.zoom = Math.max(10, Math.min(65, board.zoom * Math.exp(-e.deltaY * 0.001)))
  }
  overlay.onpointerdown = (e) => {
    const { s, board, multi } = ui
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
      if (board.skill || board.build) {
        cancel()
        hud()
        return
      }
      // Buying needs him at the counter, and the ground under the cursor may lie behind the stall.
      if ((!obj || hunter(obj)) && board.overShop(board.pointer) && openShop()) {
        const counter = shopCounter(board.w.pit)
        return move({ x: counter.x - 1, y: counter.y }, e.shiftKey)
      }
      if (sendUnits(tile.x, tile.y, under)) return hud()
      // Shift queues a walk, also onto a building, so a stray click never drops the route.
      if (!e.shiftKey && obj && !obj.ghost && !hunter(obj) && (s.hunter || (builder() && isBuilding(obj.kind))))
        send('target', { id: obj.id })
      else move(board.tile(x, y, s.hunter ? 2 : 1), e.shiftKey)
    } else if (board.build) {
      if (!s.speed) return
      const b = board.ghost()
      send('build', {
        key: board.build,
        tier: board.tier,
        x: b.x,
        y: b.y,
        id: board.build === 'Shaft' ? board.selected : undefined,
      })
      if (!e.shiftKey || board.build === 'Shaft') cancel()
    } else if (board.skill) {
      if (!s.speed) return
      if (board.skill === 'Jump') cart('jump', tile)
      else if (board.skill === 'Attack') {
        if (obj && !obj.ghost && !hunter(obj)) send('target', { id: obj.id })
        else move(board.tile(x, y, 2), false, true)
      } else {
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
  overlay.onpointercancel = () => (ui.board.drag = undefined)
  overlay.onpointerup = (e) => {
    const { s, board } = ui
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
      !box &&
      before &&
      time - before.time < DOUBLE_CLICK_MS &&
      Math.hypot(at.x - before.x, at.y - before.y) <= DRAG_PIXELS
        ? s.units.find((a) => a.id === before.id && a.owner === s.me && !a.ghost)
        : undefined
    if (box) {
      const found = boxed(board.under(from, at), s.me)
      if (found.length) selectGroup(found)
    } else if (twin) selectGroup(sameType(s.units, twin))
    else if (board.under(at).every((a) => a.id === s.me) && board.overShop(at) && openShop()) return
    else {
      cancel()
      const tile = board.tile(at.x, at.y),
        under = board.under(at)
      const tileType = board.w.rows[tile.y]?.[tile.x]
      const current = ui.inspectionOpen && !ui.inspectedTile ? board.selected : undefined
      const next = nextSelection(under, current)
      // The first click of a double-click may cycle past the selected thing the player means.
      const meant = under.find((a) => a.id === current) ?? next
      if (meant) lastClick = { ...at, time, id: meant.id }
      if (next) cancel(true)
      ui.inspectionOpen = !!next || tileType === '$' || tileType === '*'
      ui.inspectedTile = !next && (tileType === '$' || tileType === '*') ? { x: tile.x, y: tile.y } : undefined
      board.selected = next?.id ?? s.riding ?? s.me
      if (next?.id === s.me) board.follow = s.me
    }
    hud()
  }
  el('mini').onpointerdown = mapClick
  el('mini').onpointermove = (e) => {
    if (e.buttons === 1) mapClick(e)
  }
}
