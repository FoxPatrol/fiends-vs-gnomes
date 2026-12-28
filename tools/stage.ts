// The solo match, held by the test. Playwright routes the page's /play socket to a Game here, so the
// match moves only when the test says so, and drawing speed no longer races the match clock.
// The page still loads from the server at URL. The real solo socket in src/server/main.ts is covered by tools/roles.ts.
import type { Page, WebSocketRoute } from 'playwright'
import { Terrain } from '../src/client/terrain.ts'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import { order } from '../src/server/rooms.ts'
import { hz, start } from '../src/shared/balance.ts'
import { mid, type Config, type Point, type World } from '../src/shared/model.ts'

// The seed a test gets unless it asks for another. The same seed gives the same match.
const SEED = 4712
// Copied from the client so Node can place things on screen: Board.zoom, paint.ts tilt, Board.cy.
const ZOOM = 32
const TILT = 0.824
const INCLINE = Math.sqrt(1 - TILT * TILT) / TILT
const HUD_HEIGHT = 126
// Speeds the client may ask for, as in src/server/main.ts.
const SPEEDS = [0, 1, 2, 4, 8]
// Ticks between snapshots while running. The page only needs to see the match move.
const VIEW_EVERY = 4
// The HUD redraws only when a snapshot comes, and the real server sends them while paused too.
const HEARTBEAT_MS = 100

export type Stage = {
  // The live Game. Throws before the page has sent start.
  readonly game: Game
  // Steps seconds of game time, whatever the speed button says. Stops early when the match ends. Throws while paused.
  run(seconds: number): Promise<void>
  // Steps until test is true. Throws after seconds of game time, or when the match ends first.
  until(test: (g: Game) => boolean, seconds: number): Promise<void>
  // Sends the current view and waits until the page has drawn it. For after a test changed game directly.
  show(): Promise<void>
  // Where a world point lands on the page while the camera follows the hero (Board.screen).
  onScreen(p: Point): Point
  // The middle of the 3D view, where the camera looks. The camera follows the hero when follow is on.
  centre(): Point
}

// Routes the page's solo socket to a Game. Call before page.goto.
// config replaces what the menu chose, such as the map.
export async function stage(page: Page, options: { seed?: number; config?: Partial<Config> } = {}): Promise<Stage> {
  const seed = options.seed ?? SEED
  const size = page.viewportSize() ?? { width: 1366, height: 768 }
  let game: Game | undefined
  let socket: WebSocketRoute | undefined
  let ground: { world: World; terrain: Terrain } | undefined

  const need = (): Game => {
    if (!game) throw Error('stage: the page has not sent start yet. Call page.goto, then click play.')
    return game
  }
  const send = () => {
    if (game) socket?.send(JSON.stringify(game.view()))
  }
  // Two frames, so the page has drawn the last view.
  const drawn = () =>
    page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

  // An ended match stays silent, as on the server. A late view would open the result again after Rematch.
  const heartbeat = setInterval(() => {
    if (!game?.winner) send()
  }, HEARTBEAT_MS)
  page.once('close', () => clearInterval(heartbeat))
  await page.routeWebSocket('**/play', (route) => {
    // A new socket is a new match. The old one must not reach it.
    socket = route
    game = undefined
    route.onMessage((data) => {
      // biome-ignore lint/suspicious/noExplicitAny: a raw packet, read field by field below
      const msg: any = JSON.parse(String(data))
      if (msg.action === 'start') {
        const config: Config = { ...msg, ...options.config }
        game = new Game(loadMap(config.map), config, seed)
        route.send(JSON.stringify({ world: game.w }))
        return send()
      }
      if (!game || game.winner) return
      if (msg.action === 'practice') game.practiceTool(msg.key)
      else if (msg.action === 'speed') {
        if (SPEEDS.includes(msg.value)) game.speed = msg.value
      } else if (msg.action === 'skip') {
        // Only the Fiend, before the release, as in src/server/main.ts.
        if (!game.me) while (game.t < start) game.step()
      } else if (game.speed) {
        const cmd = order(msg)
        if (cmd) game.command(game.players[game.me], cmd)
      }
      send()
    })
  })

  // The Game, once every order the page has already sent has arrived. Time can't pass while paused.
  const ready = async () => {
    await page.evaluate(() => 0)
    const g = need()
    if (!g.speed) throw Error('stage: the game is paused, so time cannot pass.')
    return g
  }

  return {
    get game() {
      return need()
    },
    async run(seconds) {
      const g = await ready()
      for (let i = 1; i <= Math.round(seconds * hz) && !g.winner; i++) {
        g.step()
        if (i % VIEW_EVERY === 0) send()
      }
      send()
      await drawn()
    },
    async until(test, seconds) {
      const g = await ready()
      const limit = Math.round(seconds * hz)
      let ticks = 0
      while (!test(g)) {
        if (g.winner) throw Error(`stage: the match ended at t=${g.t.toFixed(1)} before the test was true.`)
        if (ticks++ >= limit)
          throw Error(`stage: the test was still false after ${seconds} game seconds (t=${g.t.toFixed(1)}).`)
        g.step()
        if (ticks % VIEW_EVERY === 0) send()
      }
      send()
      await drawn()
    },
    async show() {
      send()
      await drawn()
    },
    onScreen(p) {
      const g = need()
      if (ground?.world !== g.w) ground = { world: g.w, terrain: new Terrain(g.w) }
      const terrain = ground.terrain
      const flat = (x: number, y: number) => y - terrain.at(x, y) * INCLINE
      const c = mid(g.players[g.me].unit)
      const cy = (size.height - HUD_HEIGHT) / 2
      return {
        x: (p.x - c.x) * ZOOM + size.width / 2,
        y: (flat(p.x, p.y) - flat(c.x, c.y)) * ZOOM * TILT + cy,
      }
    },
    centre() {
      return { x: size.width / 2, y: (size.height - HUD_HEIGHT) / 2 }
    },
  }
}
