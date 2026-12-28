import { spells } from '../shared/balance.ts'
import { distance, type Snapshot } from '../shared/model.ts'
import { blue, clamp, ctx, red, tilt, type Paint } from './paint.ts'
import type { Board } from './board.ts'

// Shot trails in flight, the hit flash where each one lands, and the Snare ground it leaves.
export function drawShots(board: Board, s: Snapshot, paint: Paint, now: number) {
  const z = board.zoom
  for (const shot of s.shots) {
    const start = board.screen(shot.a),
      target = board.screen(shot.b)
    const length = distance(shot.a, shot.b),
      travel = length / (shot.speed ?? 26)
    const progress = clamp((s.t - shot.t) / Math.max(0.01, travel), 0, 1)
    const b = { x: start.x + (target.x - start.x) * progress, y: start.y + (target.y - start.y) * progress }
    const key = [shot.t, shot.a.x, shot.a.y, shot.b.x, shot.b.y].join(':')
    if (shot.spell === 'Snare' && progress < 1) paint.area(shot.b, spells.Snare.radius!, s.hunter ? red : blue)
    ctx.beginPath()
    ctx.moveTo(start.x, start.y - z)
    ctx.lineTo(b.x, b.y - z * 0.5)
    ctx.strokeStyle = shot.hunt ? red : shot.spell ? '#d9b4ff' : '#b4faff'
    ctx.lineWidth = shot.spell ? 4 : 3
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(b.x, b.y - z * 0.5, shot.spell ? 5 : 3.5, 0, Math.PI * 2)
    ctx.fillStyle = shot.hunt ? '#ffb2a1' : shot.spell ? '#f0d7ff' : '#d8ffff'
    ctx.fill()
    if (progress >= 1 && !board.impactFxs.some((fx) => fx.key === key))
      board.impactFxs.push({ key, pos: shot.b, born: now, hunt: shot.hunt })
  }
  board.impactFxs = board.impactFxs.filter((fx) => now - fx.born < 320)
  for (const fx of board.impactFxs) {
    const age = (now - fx.born) / 320,
      p = board.screen(fx.pos),
      r = (0.18 + age * 0.34) * z
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, r, r * tilt, 0, 0, Math.PI * 2)
    ctx.strokeStyle = fx.hunt ? `rgba(255,119,104,${1 - age})` : `rgba(180,250,255,${1 - age})`
    ctx.lineWidth = 3 * (1 - age) + 1
    ctx.stroke()
  }
}
