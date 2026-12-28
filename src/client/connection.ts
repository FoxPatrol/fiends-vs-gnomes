import { activate } from './sound.ts'
import { btn } from './format.ts'
import { dialog, el } from './dom.ts'
import { config, ui } from './state.ts'
import type { Action, Fields, Snapshot, World } from '../shared/model.ts'

let socket: WebSocket
// Orders for the match, plus what only a solo game or its menu sends.
type Message = Action | 'lobby' | 'practice' | 'skip' | 'speed' | 'start'
// An order must carry the fields its action needs (see Fields in model.ts). Actions with no fields take none.
export function send<A extends Action>(
  action: A,
  ...data: object extends Fields[A] ? [] | [Fields[A]] : [Fields[A]]
): void
export function send(action: Exclude<Message, Action>, data?: object): void
export function send(action: Message, data: object = {}) {
  if (ui.multi.playing) return ui.multi.send(action, data)
  if (socket?.readyState === 1) socket.send(JSON.stringify({ action, ...data }))
}
export function connect(onGame: (msg: Snapshot | { world: World; seat?: number }) => void) {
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
  socket.onmessage = (event) => onGame(JSON.parse(event.data))
}
// Leaving on purpose must not open the disconnect dialog.
export function dropSocket() {
  socket.onclose = null
}
