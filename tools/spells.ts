// A flat test world for looking at every spell in the real client: node tools/spells.ts
// A panel in the page has one button for each spell. A click starts a fresh match, places what the spell needs and casts it.
// After that the match keeps running with no cooldowns, so the spells in the dock can be cast by hand.
import type { ServerResponse } from 'node:http'
import { createServer } from 'vite'
import { type WebSocket, WebSocketServer } from 'ws'
import { gear, hz, isSpell, mobility, type SpellKey, support, tiersOf } from '../src/shared/balance.ts'
import type { Command, Point } from '../src/shared/model.ts'
import { order } from '../src/server/rooms.ts'
import type { Game } from '../src/sim/game.ts'
import { entity } from '../src/sim/player.ts'
import { arena } from '../test/setup.ts'

const PORT = Number(process.env.PORT || 5323)
// What the dock holds: four spells at most.
const DECKS: { name: string; seat: number; spells: SpellKey[] }[] = [
  { name: 'Gnome support', seat: 1, spells: support },
  { name: 'Gnome movement', seat: 1, spells: mobility.filter((key) => key !== 'Fleet') },
  { name: 'Spirit', seat: 1, spells: ['Hex', 'Veil', 'Surge', 'Haste'] },
  { name: 'Fiend', seat: 0, spells: ['Recall', 'Prowl', 'Silent Claws', 'Scan'] },
]
const CASTER = { x: 24, y: 24 }
const ENEMY = { x: 28, y: 24 }
const ALLY = { x: 34, y: 32 }
const MINT = { x: 25, y: 20 }
const FAR_CORNER = { x: 38, y: 38 }
// Enough that nobody dies while you watch.
const HEALTH = 9999
const BOOTS_LEVEL = 10
// The scene is on screen this long before the cast, and the first time the sounds need time to load.
const SETTLE_MS = 600
const FIRST_SETTLE_MS = 2500

// Where each spell is aimed, and where the caster walks so that a trail shows.
const AIM: Partial<Record<SpellKey, Point>> = {
  Snare: ENEMY,
  Barrier: { x: 27, y: 26 },
  Blink: { x: 19, y: 28 },
  'Long Blink': { x: 36, y: 34 },
  Scan: { x: 30, y: 28 },
}
const WALK: Partial<Record<SpellKey, Point>> = {
  Veil: { x: 17, y: 26 },
  Haste: { x: 17, y: 26 },
  Prowl: { x: 17, y: 28 },
}

const panel = `<style>
#spell-lab{position:fixed;right:10px;top:90px;z-index:99;width:150px;padding:10px;background:#101a22e6;border:1px solid #a87b2e;border-radius:8px;font:13px system-ui;color:#f3e3bd}
#spell-lab b{display:block;margin:8px 0 4px}#spell-lab button{display:block;width:100%;margin:3px 0;padding:5px;cursor:pointer;color:#fff;background:#2c3b46;border:1px solid #566;border-radius:4px;font:inherit}
#spell-lab button.on{background:#8a5a12}</style>
<div id="spell-lab">${DECKS.map(
  (deck, i) =>
    `<b>${deck.name}</b>${deck.spells.map((key) => `<button data-deck="${i}" data-spell="${key}">${key}</button>`).join('')}`,
).join('')}</div>
<script>
document.getElementById('spell-lab').onclick = async (event) => {
  const { deck, spell } = event.target.dataset
  if (!spell) return
  document.querySelector('#spell-lab .on')?.classList.remove('on')
  event.target.classList.add('on')
  event.target.blur()
  await Promise.all([
    fetch('/cast?' + new URLSearchParams({ deck, spell })),
    // The first click also starts the client, which needs a click to be allowed to play sound.
    document.getElementById('game').hidden && document.getElementById('play').click(),
  ])
}
</script>`

let game: Game | undefined
let client: WebSocket | undefined
let wanted: { deck: number; key: SpellKey } | undefined
let timer: NodeJS.Timeout | undefined
let pinned = false

const send = (message: unknown) => client?.readyState === 1 && client.send(JSON.stringify(message))

function play(settle: number) {
  if (!wanted) return
  clearTimeout(timer)
  const { deck, key } = wanted
  const { seat, spells, name } = DECKS[deck]
  const { g, r, p, q } = arena(2)
  g.me = seat
  if (name === 'Spirit') {
    g.practiceTool('Spirit')
    Object.assign(p.unit, { hidden: 0, stealthUntil: 0 })
  }
  const caster = g.players[seat]
  caster.spells = spells
  r.items.push({ ...gear.Boots[BOOTS_LEVEL - 1], slot: 0 })
  Object.assign(r.unit, seat ? ENEMY : CASTER)
  // An idle Fiend attacks a Gnome he sees, so they stay away unless the spell is an attack.
  Object.assign(p.unit, seat ? CASTER : key === 'Silent Claws' ? ENEMY : FAR_CORNER)
  Object.assign(q.unit, seat ? ALLY : FAR_CORNER)
  for (const { unit } of g.players) unit.hp = unit.max = HEALTH
  const { size, hp } = tiersOf('Mint')![0]
  const mint = entity(g.nextId++, p.id, 'Mint', MINT, size, hp)
  g.units.push(mint)
  g.grid.mark(mint, mint.id)
  game = g
  // He would walk up to the Gnome and out of the Snare.
  pinned = seat > 0
  send({ world: g.w, seat })
  timer = setTimeout(() => {
    const id = key === 'Hex' ? r.id : key === 'Rally' ? q.id : mint.id
    g.command(caster, { action: 'spell', key, id, ...AIM[key] } as Command)
    const walk = WALK[key]
    if (walk) g.command(caster, { action: 'move', ...walk })
    if (key === 'Silent Claws') g.command(caster, { action: 'target', id: p.id })
  }, settle)
}

function step() {
  if (!game) return
  game.step()
  const [fiend] = game.players
  if (pinned) {
    Object.assign(fiend.unit, ENEMY, { motion: undefined })
    fiend.order = undefined
  }
  send(game.view())
  // The client has seen the cooldown start, which plays the sound. Now the spell is free again.
  const me = game.players[game.me]
  me.cooldown = {}
  me.claws = 3
}

function cast(url: string, res: ServerResponse) {
  const query = new URL(url, 'http://localhost').searchParams
  const deck = Number(query.get('deck')),
    key = query.get('spell') ?? ''
  if (!isSpell(key) || !DECKS[deck]?.spells.includes(key)) {
    res.statusCode = 400
    return res.end()
  }
  wanted = { deck, key }
  if (client?.readyState === 1) play(SETTLE_MS)
  res.end()
}

const vite = await createServer({
  server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false },
  logLevel: 'error',
  plugins: [
    {
      name: 'spell-lab',
      transformIndexHtml: (html) => html.replace('</body>', () => panel + '</body>'),
      configureServer(server) {
        server.middlewares.use('/cast', (req, res) => cast(req.url!, res))
      },
    },
  ],
})
const sockets = new WebSocketServer({ noServer: true })
vite.httpServer!.on('upgrade', (req, socket, head) => {
  if (req.url === '/play') sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws))
})
sockets.on('connection', (ws: WebSocket) => {
  client = ws
  ws.on('message', (data) => {
    const message = JSON.parse(String(data))
    if (message.action === 'start') return play(FIRST_SETTLE_MS)
    const command = order(message)
    if (command && game) game.command(game.players[game.me], command)
  })
})
setInterval(step, 1000 / hz)
await vite.listen()
console.log(`Spell world: http://127.0.0.1:${PORT}`)
