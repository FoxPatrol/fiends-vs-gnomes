import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import { hz, spirits, start, type BuildingKind } from '../src/shared/balance.ts'
import type { Config, Point, World } from '../src/shared/model.ts'
import { hurt } from '../src/sim/combat.ts'

export const worlds = [0, 1, 2].map(loadMap)
export const config: Config = { map: 0, gnomes: 1, hunt: false, support: 'Snare', mobility: 'Blink' }

// What both kinds of match share. Every seat is a person, so nobody moves unless the test says so.
function controls(g: Game) {
  for (const player of g.players) player.bot = false
  const [r, p, q] = g.players
  // Plays the match for some seconds.
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) g.step()
  }
  // Moves the clock without playing the time between: no income, no healing.
  // It plays the tick that releases the Fiend, or he would never enter the match.
  const skipTo = (seconds: number) => {
    for (const stop of g.t < start && seconds > start ? [start, seconds] : [seconds]) {
      g.tick = Math.round(stop * hz) - 1
      g.step()
    }
  }
  const build = (key: BuildingKind, pos: Point, by = p) => {
    g.command(by, { action: 'build', key, x: pos.x, y: pos.y })
    return g.own(by, key).at(-1)!
  }
  return { g, r, p, q, run, skipTo, build }
}

// A match on Cinder Hollow from its first second. r is the Fiend, p the first Gnome, on his plot, q the next Gnome.
export function match(gnomes = 1, hunt = false) {
  const all = controls(new Game(worlds[0], { ...config, hunt, gnomes }, 49))
  const { g, r, p, skipTo } = all
  const site = p.plot
  Object.assign(p.unit, site.stand)
  // Low ground below the ramp: from the ramp an idle Fiend sees the Gnome and attacks.
  const foot = { x: site.gate.x + 2 * site.outward.x, y: site.gate.y + 2 * site.outward.y }
  // Kills p once Spirits and Hounds are open, and brings him back as one.
  const enter = (role: 'Hound' | 'Spirit') => {
    skipTo(spirits.unlock)
    hurt(g, r, p.unit, 99)
    g.step()
    g.command(p, { action: 'revive', key: role })
  }
  return { ...all, site, foot, enter }
}

// Open flat ground, 40 by 40, at the moment the Fiend is released. Tests may change its rows and heights.
export function arena(gnomes = 1) {
  const open = () => Array.from({ length: 40 }, () => '.'.repeat(40))
  const w: World = {
    name: 'Test arena',
    w: 40,
    h: 40,
    rows: open(),
    heights: open(),
    pit: { x: 2, y: 2, size: 12 },
    plots: [
      {
        id: 1,
        gold: false,
        gate: { x: 18, y: 17 },
        stand: { x: 20, y: 20 },
        door: { x: 18, y: 18 },
        outward: { x: -1, y: 0 },
        home: { x: 22, y: 20 },
        towers: [{ x: 20, y: 17 }],
        market: { x: 22, y: 25 },
      },
    ],
    spawns: [{ x: 20, y: 20 }],
    mines: [],
  }
  if (gnomes > 1) {
    w.plots.push({ ...w.plots[0], id: 2 })
    w.spawns.push({ x: 34, y: 34 })
  }
  const all = controls(new Game(w, { ...config, hunt: true, gnomes }))
  all.skipTo(start)
  all.p.spells = ['Snare', 'Blink', 'Hex']
  return all
}
