// Takes a screenshot of the real client in a match state you choose, so you can look at a visual change.
// It serves the current source itself: no build and no running server needed.
//   node tools/scene.ts out.png --do "build('Tower', p.plot.towers[0]); run(8)"
//   node tools/scene.ts out.png --role Fiend --at 70 --do "Object.assign(p.unit, near(r, 3)); r.gold = 500"
import type { AddressInfo } from 'node:net'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'
import { hz, maps, start, type BuildingKind } from '../src/shared/balance.ts'
import { mid, type Command, type Point } from '../src/shared/model.ts'
import type { Game } from '../src/sim/game.ts'
import type { Player } from '../src/sim/player.ts'
import { launch } from './chromium.ts'
import { stage } from './stage.ts'
import { collectErrors, opened } from './suite.ts'

const USAGE = `usage: node tools/scene.ts <out.png> [options]
  --role Gnome|Fiend  whose eyes (default Gnome)
  --map 0|1|2         map (default 0)
  --gnomes N          number of Gnomes (default 1)
  --seed N            same seed, same match (default 4712)
  --at SECONDS        match clock at the shot's start, without income or walking (default 0)
  --do "CODE"         JavaScript run once on the match, after --at. It can use:
                      g (Game), r (Fiend), p (first Gnome), q (second Gnome), me (the viewer),
                      run(seconds), order(player, command), build(kind, {x, y}, player = p),
                      near(player, tiles) (a spot that many tiles east of a player)
  --keys "b u"        keys pressed in the page after that, such as b for the shop
  --bots              let the bots play (default: nobody moves on their own)
  --scale 2           sharper picture for a person to look at`
const VIEW = { width: 1366, height: 768 }
// Models and textures load after the first drawing.
const LOAD_MS = 1500
const KEY_MS = 300
// As in src/server/main.ts.
const MAX_GNOMES = 7

function fail(message: string): never {
  console.error(message + '\n' + USAGE)
  process.exit(1)
}

function cli() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        role: { type: 'string', default: 'Gnome' },
        map: { type: 'string', default: '0' },
        gnomes: { type: 'string', default: '1' },
        seed: { type: 'string' },
        at: { type: 'string', default: '0' },
        do: { type: 'string', default: '' },
        keys: { type: 'string', default: '' },
        bots: { type: 'boolean', default: false },
        scale: { type: 'string', default: '1' },
      },
    })
    if (positionals.length !== 1) fail('Give one output file.')
    if (values.role !== 'Gnome' && values.role !== 'Fiend') fail('--role is Gnome or Fiend.')
    for (const key of ['map', 'gnomes', 'seed', 'at', 'scale'] as const)
      if (values[key] !== undefined && !(Number(values[key]) >= 0)) fail(`--${key} is a number.`)
    if (!maps[Number(values.map)]) fail(`--map is 0 to ${maps.length - 1}.`)
    if (!(Number(values.gnomes) >= 1 && Number(values.gnomes) <= MAX_GNOMES)) fail(`--gnomes is 1 to ${MAX_GNOMES}.`)
    return { ...values, out: positionals[0] }
  } catch (error) {
    return fail(String(error))
  }
}

// Moves the clock without playing the time between, but plays the tick that releases the Fiend.
function skipTo(g: Game, seconds: number) {
  for (const stop of g.t < start && seconds > start ? [start, seconds] : [seconds]) {
    g.tick = Math.max(0, Math.round(stop * hz) - 1)
    g.step()
  }
}

// Runs the --do code with the names from USAGE.
function change(g: Game, code: string) {
  const [r, p, q] = g.players
  const order = (by: Player, command: Command) => g.command(by, command)
  const names = {
    g,
    r,
    p,
    q,
    me: g.players[g.me],
    run: (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * hz); i++) g.step()
    },
    order,
    build: (key: BuildingKind, at: Point, by = p) => {
      const before = g.own(by, key).length
      order(by, { action: 'build', key, x: at.x, y: at.y })
      const made = g.own(by, key).at(-1)
      if (!made || g.own(by, key).length === before) throw Error(`${key} was not built: ${by.notice}`)
      return made
    },
    near: (by: Player, tiles: number): Point => ({
      x: Math.floor(mid(by.unit).x) + tiles,
      y: Math.floor(mid(by.unit).y),
    }),
  }
  new Function(...Object.keys(names), code)(...Object.values(names))
}

const args = cli()
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: Number(args.scale) })
  const errors: string[] = []
  collectErrors(page, errors)
  const s = await stage(page, {
    seed: args.seed ? Number(args.seed) : undefined,
    config: { map: Number(args.map), gnomes: Number(args.gnomes) },
  })
  await page.goto(`http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/`)
  await page.locator('#to-solo').click()
  if (args.role === 'Fiend') await page.locator('[data-role=fiend]').click()
  await page.locator('#play').click()
  await page.locator('#mini').waitFor()
  await opened(page)
  if (!args.bots) for (const player of s.game.players) player.bot = false
  if (Number(args.at)) skipTo(s.game, Number(args.at))
  if (args.do) change(s.game, args.do)
  await s.show()
  await page.waitForTimeout(LOAD_MS)
  for (const key of args.keys.split(' ').filter(Boolean)) {
    await page.keyboard.press(key)
    await page.waitForTimeout(KEY_MS)
  }
  await s.show()
  await page.screenshot({ path: args.out })
  const { t, winner } = s.game
  console.log(
    `${args.out} t=${t.toFixed(1)}${winner ? ` winner=${winner}` : ''} notice=${s.game.players[s.game.me].notice || '-'}`,
  )
  if (errors.length) {
    console.error('page errors:\n' + errors.join('\n'))
    process.exitCode = 1
  }
} finally {
  await Promise.all([browser.close(), server.close()])
}
