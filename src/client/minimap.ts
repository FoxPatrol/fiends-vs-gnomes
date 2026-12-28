import { hunter, mid, type Entity, type Snapshot } from '../shared/model.ts'
import { blue, canvas, green, gold, red, tilt } from './paint.ts'
import type { Board } from './board.ts'

export const mini = canvas('mini'),
  mc = mini.getContext('2d')!

// The minimap: the terrain, plots, units and the camera view, drawn every frame.
export function drawMinimap(board: Board, s: Snapshot, mine: Entity | undefined) {
  const z = board.zoom,
    w = innerWidth,
    h = innerHeight
  mc.drawImage(board.map, 0, 0)
  mc.fillStyle = '#0916226e'
  mc.fillRect(0, 0, mini.width, mini.height)
  for (const plot of board.w.plots) {
    const pt = plot.stand
    mc.fillStyle = plot.id === s.plot ? 'white' : plot.gold ? gold : '#a1b3c1'
    mc.fillRect(pt.x * 3 - 3, pt.y * 3 - 3, 6, 6)
  }
  for (const a of s.units) {
    const pt = mid(a),
      r = a.id === s.me ? 7 : 4
    mc.fillStyle = a.ghost
      ? '#aab0a6'
      : s.t - a.hit < 0.5
        ? 'white'
        : hunter(a) === s.hunter
          ? a.owner === s.me
            ? green
            : blue
          : red
    mc.fillRect(pt.x * 3 - r, pt.y * 3 - r, 2 * r, 2 * r)
  }
  const tl = board.point(0, 0)
  mc.lineWidth = 2
  // Long ranges leave the screen, so the minimap shows them too.
  if (board.preview?.range && mine) {
    const pt = mid(mine)
    mc.beginPath()
    mc.arc(pt.x * 3, pt.y * 3, board.preview.range * 3, 0, Math.PI * 2)
    mc.strokeStyle = '#b8eaff'
    mc.stroke()
  }
  mc.strokeStyle = '#fffc'
  mc.strokeRect(tl.x * 3, tl.y * 3, (w * 3) / z, (h * 3) / z / tilt)
}
