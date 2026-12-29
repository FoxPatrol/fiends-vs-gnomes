import './style.css'
import { Multiplayer } from './rooms.ts'
import { listen } from './sound.ts'
import { landscape } from './art.ts'
import { dialog, el } from './dom.ts'
import { Board } from './board.ts'
import { cancel, hud } from './actions.ts'
import { connect, send } from './connection.ts'
import { help, result, showParty } from './dialogs.ts'
import { listenInput } from './input.ts'
import { menu } from './setup.ts'
import { config, dead, ui } from './state.ts'
import { CURTAIN_MS, NIGHT } from './consts.ts'
import { LOAD_MS } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'
import { mid, type Snapshot, type World } from '../shared/model.ts'

type GameMessage = Snapshot | { world: World; seat?: number }
const curtain = el('curtain')
curtain.style.transitionDuration = CURTAIN_MS + 'ms'
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
// Messages kept back while the curtain closes over the menu.
let held: GameMessage[] | undefined
// Whether this player's assets are in, or took too long.
let loaded = false

function receiveGame(msg: GameMessage) {
  if (held) {
    held.push(msg)
    return
  }
  // A reconnect during a match keeps the board on screen, so only a start from the menu closes the curtain.
  if (!('world' in msg) || el('menu').hidden) return play(msg)
  held = [msg]
  curtain.textContent = TEXT.setup.loading
  curtain.classList.add('down')
  setTimeout(() => {
    const msgs = held!
    held = undefined
    msgs.forEach(play)
  }, CURTAIN_MS)
}
// Tells the server when everything the first view shows is here. It holds the match until every player has said so.
async function load() {
  const icons = [...el('hud').querySelectorAll('img')].map((icon) => icon.decode().catch(() => {}))
  // The ground's light is drawn once the last model has rested for waitMs.
  const assets = Promise.all([...ui.board.pending, ...icons]).then(() => wait(NIGHT.bake.waitMs))
  // The server's wait began when the curtain did.
  await Promise.race([assets, wait(LOAD_MS - CURTAIN_MS)])
  loaded = true
  send('loaded')
}
function play(msg: GameMessage) {
  if ('world' in msg) {
    loaded = false
    ui.lastHero = undefined
    el('menu').hidden = true
    el('game').hidden = false
    if (ui.board && ui.board.w.name !== msg.world.name) ui.board.dispose()
    if (!ui.board || ui.board.w.name !== msg.world.name) ui.board = new Board(msg.world)
    ui.board.names = ui.multi.info?.roster ?? []
    ui.board.gridKey = ''
    ui.board.keys.clear()
    ui.board.resize()
    ui.board.selected = msg.seat ?? (config.hunt ? 0 : 1)
    ui.board.follow = ui.board.selected
    ui.board.drag = undefined
    ui.board.positions.clear()
    ui.board.jumps.clear()
    ui.board.onResult = undefined
    ui.board.state = undefined
    ui.board.cam = mid(ui.board.w.pit)
    ui.board.zoom = Math.max(21, Math.min(34, innerWidth / 42))
    cancel(true)
    ui.levels = { shop: 1, Hall: 1 }
    ui.inspectionOpen = false
    ui.inspectedTile = undefined
    return
  }
  const previous = ui.board.state
  ui.s = msg
  const { s, board } = ui
  const liveHero = s.units.find((u) => u.id === s.me)
  if (liveHero) ui.lastHero = { ...liveHero }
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
    ui.inspectionOpen = !!s.riding
    ui.inspectedTile = undefined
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
    ui.inspectionOpen = true
    ui.inspectedTile = undefined
    board.focus(mid(fresh))
  }
  if (board.group.length > 1) {
    board.group = board.group.filter((id) => s.units.some((a) => a.id === id))
    if (!board.group.length) board.group = [s.riding ?? s.me]
  }
  board.impacts(s)
  board.state = s
  if (!ui.holding) hud()
  if (!previous) load()
  // The server sends the first view at once and the next one when the match runs. An ended match sends only one.
  if (s.winner || (loaded && previous)) curtain.classList.remove('down')
  if (s.winner && !previous?.winner) {
    if (dialog.open) dialog.close()
    board.endMatch(s, result)
  }
}
listenInput()
ui.multi = new Multiplayer(config, receiveGame, () => {
  if (ui.multi.info?.phase === 'lobby') {
    if (dialog.open) dialog.close()
    if (ui.board) {
      ui.board.state = undefined
      ui.board.keys.clear()
    }
    if (el('menu').hidden) landscape(el('vista') as HTMLCanvasElement)
    el('menu').hidden = false
    el('game').hidden = true
  } else if (ui.board?.state) {
    ui.board.names = ui.multi.info!.roster
    if (ui.s.winner && !ui.board.onResult) result()
    else if (dialog.open && dialog.querySelector('#volume')) showParty()
  }
})
menu(() => connect(receiveGame), help)
