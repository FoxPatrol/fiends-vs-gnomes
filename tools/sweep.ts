import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'

const results = { Ravager: 0, Wardens: 0, unfinished: 0 }
const check = process.argv.includes('--extra')
for (const [map, wardens] of [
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
      { map, wardens, hunt: true, support: 'Snare', mobility: 'Blink' },
      check ? 439799 + j * 10814037 : 4712 + j * 1815654,
    )
    g.rav.bot = true
    while (!g.winner && g.t < 1500) g.step()
    if (g.winner === 'Ravager') results.Ravager++
    else if (g.winner === 'Wardens') results.Wardens++
    else results.unfinished++
    out.push([g.winner[0] || '-', Math.round(g.t)].join(''))
  }
  console.log(w.name, wardens, out)
}
console.log(results)
