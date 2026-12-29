import http from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import { Rooms, order, type Peer } from './rooms.ts'
import { Game } from '../sim/game.ts'
import { loadMap } from '../sim/map.ts'
import { hz, maps, mobility, support, start } from '../shared/balance.ts'
import { difficulties, LOAD_MS } from '../shared/rooms.ts'
import type { Command, Config } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { GROUP_COST } from './consts.ts'

const worlds = maps.map((_, i) => loadMap(i))
const dev = process.argv.includes('--dev')
// The tunnel can reach only this separate loopback listener. Determine
// privileges from the accepting socket, never from forwarded headers.
let guestPort: number | undefined
function guest(req: http.IncomingMessage) {
  return guestPort !== undefined && req.socket.localPort === guestPort
}
const handle: http.RequestListener = async (req, res) => {
  const path = (req.url || '/').split('?')[0]
  if (path === '/ready' && rooms.invite === '') {
    res.writeHead(503)
    res.end('Waiting for public invites')
    return
  }
  if (path === '/health' || path === '/ready') {
    res.end('ok')
    return
  }
  if (vite) {
    vite.middlewares(req, res)
    return
  }
  const file = path === '/' ? '/index.html' : path
  if (/^\/(index\.html|assets\/[\w.-]+)$/.test(file)) {
    try {
      const body = await readFile((process.env.CLIENT_DIST || 'dist-room') + file)
      res.setHeader(
        'content-type',
        file.endsWith('.html')
          ? 'text/html'
          : file.endsWith('.css')
            ? 'text/css'
            : file.endsWith('.glb')
              ? 'model/gltf-binary'
              : file.endsWith('.mp3')
                ? 'audio/mpeg'
                : file.endsWith('.wav')
                  ? 'audio/wav'
                  : file.endsWith('.png')
                    ? 'image/png'
                    : file.endsWith('.svg')
                      ? 'image/svg+xml'
                      : 'text/javascript',
      )
      if (file.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.setHeader('X-Frame-Options', 'DENY')
        if (guest(req)) return void res.end(body.toString().replace('<html lang="en">', '<html lang="en" data-guest>'))
      }
      res.end(body)
      return
    } catch {}
  }
  res.writeHead(404)
  res.end('Not found')
}
const vite = dev ? await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: false } }) : null
const ws = new WebSocketServer({
  noServer: true,
  perMessageDeflate: {
    threshold: 1024,
    serverNoContextTakeover: true,
    clientNoContextTakeover: true,
    zlibDeflateOptions: { level: 2 },
  },
  maxPayload: 2048,
  verifyClient: ({ origin, req }: { origin: string; req: http.IncomingMessage }) =>
    guest(req)
      ? !!rooms.invite && origin === rooms.invite
      : !origin || origin === 'http://' + req.headers.host || origin === 'https://' + req.headers.host,
})
const rooms = new Rooms(worlds, process.env.INVITE_ORIGIN)
// Schedule against a monotonic deadline. A coarse OS timer can overshoot
// individual frames, but that delay shouldn't accumulate over the match.
const solos = new Set<() => void>()
const frameMs = 1000 / hz
let deadline = performance.now() + frameMs
function pulse() {
  const now = performance.now()
  if (now >= deadline) {
    rooms.tick()
    for (const step of solos) step()
    // Limit catch-up after a stall or machine sleep.
    deadline = Math.max(deadline + frameMs, now - frameMs)
  }
  setTimeout(pulse, Math.max(1, Math.ceil(deadline - performance.now())))
}
pulse()
ws.on('connection', (client, req) => {
  const shared = req.url === '/room'
  let alive = true,
    budget = 60,
    updated = Date.now()
  client.on('pong', () => {
    alive = true
  })
  const ping = setInterval(() => {
    if (!alive) return client.terminate()
    alive = false
    client.ping()
  }, 10000)
  const peer: Peer = {
    guest: guest(req),
    send(msg) {
      if (client.bufferedAmount > 1000000) return client.terminate()
      if ('units' in msg && !msg.winner && client.bufferedAmount > 100000) return
      send(msg)
    },
    close() {
      client.close()
    },
  }
  let game: Game | undefined,
    // The match clock stands still until the player has loaded, or until this time.
    holdUntil = 0,
    queue: Command[] = []
  function send(obj: unknown) {
    if (client.readyState === 1) client.send(JSON.stringify(obj))
  }
  const stepSolo = () => {
    if (!game || game.winner || Date.now() < holdUntil) return
    const p = game.players[game.me]
    for (const cmd of queue) game.command(p, cmd)
    queue = []
    for (let i = 0; i < game.speed; i++) game.step()
    if (client.bufferedAmount < 100000 || game.winner) send(game.view())
  }
  if (!shared) solos.add(stepSolo)
  client.on('close', () => {
    solos.delete(stepSolo)
    clearInterval(ping)
    rooms.disconnect(peer)
  })
  client.on('error', () => client.terminate())
  client.on('message', (data) => {
    const now = Date.now()
    budget = Math.min(60, budget + (now - updated) * 0.03)
    updated = now
    if (budget < 1) return
    budget--
    // biome-ignore lint/suspicious/noExplicitAny: a raw packet, checked field by field below
    let msg: any
    try {
      msg = JSON.parse(data.toString())
    } catch {
      return
    }
    if (!msg || typeof msg.action !== 'string') return
    if (Array.isArray(msg.ids)) budget -= msg.ids.length / GROUP_COST
    if (shared) {
      if (msg.action === 'heartbeat') return send({ type: 'heartbeat' })
      return rooms.receive(peer, msg, now)
    }
    if (msg.action === 'start') {
      if (msg.difficulty !== undefined && !difficulties.includes(msg.difficulty)) return
      const c: Config = msg
      if (
        !Number.isInteger(c.map) ||
        !worlds[c.map] ||
        !Number.isInteger(c.gnomes) ||
        c.gnomes < 1 ||
        c.gnomes > 7 ||
        typeof c.hunt !== 'boolean' ||
        !support.includes(c.support) ||
        !mobility.includes(c.mobility)
      )
        return
      game = new Game(worlds[c.map], c, Math.floor(Math.random() * 2 ** 32))
      queue = []
      holdUntil = now + LOAD_MS
      send({ world: game.w })
      send(game.view())
    } else if (game && !game.winner) {
      if (msg.action === 'loaded') holdUntil = 0
      else if (msg.action === 'practice') game.practiceTool(msg.key)
      else if (msg.action === 'speed' && [0, 1, 2, 4, 8].includes(msg.value)) game.speed = msg.value
      else if (msg.action === 'skip' && !game.me && game.t < start) {
        while (game.t < start) game.step()
      } else if (queue.length < 24 && order(msg) && game.speed) queue.push(msg)
    }
  })
})
export function setInvite(origin: string) {
  if (rooms.invite === origin) return
  rooms.invite = origin
  for (const room of rooms.rooms.values()) rooms.broadcast(room)
}
function serve() {
  const server = http.createServer(handle)
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/room' && (req.url !== '/play' || guest(req))) return socket.destroy()
    ws.handleUpgrade(req, socket, head, (client) => ws.emit('connection', client, req))
  })
  return server
}
export async function openGuestPort() {
  if (dev || guestPort !== undefined) throw Error('Guest access requires a dedicated production server.')
  setInvite('')
  const server = serve()
  server.maxConnections = 96
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Guest listener did not start.')
  guestPort = address.port
  return guestPort
}
const port = Number(process.env.PORT || 5173)
for (const host of new Set(
  (process.env.HOST || '127.0.0.1')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean),
)) {
  serve().listen(port, host, () => console.log(TEXT.server.play(process.env.PLAY_URL || 'http://' + host + ':' + port)))
}
