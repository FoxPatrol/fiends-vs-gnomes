import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
const [map = 0, wardens = 3, seed = 10, seconds = 900] = process.argv.slice(2).map(Number)
const g = new Game(loadMap(map), { map, wardens, hunt: true, support: 'Snare', mobility: 'Blink' }, seed)
const p = g.rav
p.bot = true
for (let i = 0; i < seconds * 20 && !g.winner; i++) {
  g.step()
  if (i % 400 === 399)
    console.log(
      g.t,
      p.unit.x,
      p.unit.y,
      Math.round(p.unit.hp),
      Math.round(p.gold),
      p.scout,
      p.order?.target,
      p.order?.path.length,
      p.items.map((a) => a.name[0] + a.level).join(' '),
      g.players
        .slice(1)
        .map((a) =>
          g
            .own(a)
            .map((x) => x.kind[0] + x.level)
            .join(''),
        )
        .join('/'),
    )
}
console.log(g.winner, g.t)
