import { FX, SPELL_COLOR } from './consts.ts'
import { bola, oval, line } from './spellArt.ts'
import { shotSpeed } from '../shared/balance.ts'
import { distance, type Snapshot } from '../shared/model.ts'
import { clamp, ctx, red } from './paint.ts'
import type { Board } from './board.ts'

// Shot trails in flight.
export function drawShots(board: Board, s: Snapshot) {
  const z = board.zoom
  for (const shot of s.shots) {
    if (board.towerSpells.drawn.has(shot)) continue
    const start = board.screen(shot.a),
      target = board.screen(shot.b)
    const length = distance(shot.a, shot.b),
      travel = length / (shot.speed ?? shotSpeed)
    const progress = clamp((s.t - shot.t) / Math.max(0.01, travel), 0, 1)
    const b = { x: start.x + (target.x - start.x) * progress, y: start.y + (target.y - start.y) * progress }
    if (shot.spell === 'Snare') {
      const color = SPELL_COLOR.Snare
      if (shot.impactAt === undefined) {
        if (board.renderer) continue
        // Start from the charged bola beside the caster. Trace earlier samples
        // of the same arc so the trails bend toward the ground on approach.
        const side = target.x < start.x ? -1 : 1
        const hand = start.x + side * z * FX.castOffset
        const pointAt = (f: number) => {
          const height = (1 - f) * FX.castHeight + Math.sin(f * Math.PI) * FX.arc
          return { x: hand + (target.x - hand) * f, y: start.y + (target.y - start.y) * f - height * z }
        }
        const tip = pointAt(progress)
        oval({ x: tip.x, y: b.y }, z * FX.bolt, '#151c2d55', FX.fade)
        const tail = pointAt(Math.max(0, progress - FX.flightTrail))
        const angle = Math.atan2(tip.y - tail.y, tip.x - tail.x) + Math.PI / 2
        for (let i = -1; i <= 1; i++) {
          const offset = i * z * FX.gait
          line({ x: tip.x + Math.cos(angle) * offset, y: tip.y + Math.sin(angle) * offset }, tail, color + 'ac')
        }
        bola(tip, FX.bolt * z, s.t * FX.step)
      }
      continue
    }
    ctx.beginPath()
    ctx.moveTo(start.x, start.y - z)
    ctx.lineTo(b.x, b.y - z * 0.5)
    ctx.strokeStyle = shot.hunt ? red : '#b4faff'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(b.x, b.y - z * 0.5, 3.5, 0, Math.PI * 2)
    ctx.fillStyle = shot.hunt ? '#ffb2a1' : '#d8ffff'
    ctx.fill()
  }
}
