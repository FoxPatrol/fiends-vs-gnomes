import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'

const results = { Fiend: 0, Gnomes: 0, unfinished: 0 }
const check = process.argv.includes('--extra')
for (const [map, gnomes] of [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 4],
  ...(check ? [[1, 5]] : []),
  [2, 6],
  ...(check ? [[2, 7]] : []),
]) {
  const w = loadMap(map),
    out = []
  for (let j = 0; j < (check ? 5 : 6); j++) {
    const g = new Game(
      w,
      { map, gnomes, hunt: true, support: 'Snare', mobility: 'Blink' },
      check ? 439799 + j * 10814037 : 4712 + j * 1815654,
    )
    g.fiend.bot = true
    while (!g.winner && g.t < 1500) g.step()
    if (g.winner === 'Fiend') results.Fiend++
    else if (g.winner === 'Gnomes') results.Gnomes++
    else results.unfinished++
    out.push([g.winner[0] || '-', Math.round(g.t)].join(''))
  }
  console.log(w.name, gnomes, out)
}
console.log(results)
