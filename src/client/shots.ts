import { BOLA, FX, SPELL_COLOR } from './consts.ts'
import { bola, burst, portal, oval, line } from './spellArt.ts'
import { spells, shotSpeed } from '../shared/balance.ts'
import { distance, type Snapshot } from '../shared/model.ts'
import { clamp, ctx, red, tilt, type Paint } from './paint.ts'
import type { Board } from './board.ts'

// Shot trails in flight, the hit flash where each one lands, and the Snare ground it leaves.
export function drawShots(board: Board, s: Snapshot, paint: Paint, now: number) {
  const z = board.zoom
  for (const shot of s.shots) {
    if (board.towerSpells.drawn.has(shot)) continue
    const start = board.screen(shot.a),
      target = board.screen(shot.b)
    const length = distance(shot.a, shot.b),
      travel = length / (shot.speed ?? shotSpeed)
    const progress = clamp((s.t - shot.t) / Math.max(0.01, travel), 0, 1)
    const b = { x: start.x + (target.x - start.x) * progress, y: start.y + (target.y - start.y) * progress }
    const key = [shot.t, shot.a.x, shot.a.y, shot.b.x, shot.b.y].join(':')
    if (shot.spell === 'Snare') {
      const radius = spells.Snare.radius!
      const color = SPELL_COLOR.Snare
      if (shot.impactAt === undefined) {
        ctx.save()
        ctx.setLineDash([FX.pad, FX.pad])
        paint.area(shot.b, radius, s.hunter ? red : color)
        ctx.restore()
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
      } else if (!board.impactFxs.some((fx) => fx.key === key))
        board.impactFxs.push({ key, pos: shot.b, born: shot.impactAt, hunt: false, snare: true })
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
    if (progress >= 1 && !board.impactFxs.some((fx) => fx.key === key))
      board.impactFxs.push({ key, pos: shot.b, born: now, hunt: shot.hunt })
  }
  board.impactFxs = board.impactFxs.filter((fx) => (fx.snare ? s.t - fx.born < FX.burst : now - fx.born < 320))
  for (const fx of board.impactFxs) {
    if (fx.snare) {
      const f = clamp((s.t - fx.born) / FX.burst, 0, 1),
        p = board.screen(fx.pos),
        r = z * spells.Snare.radius!
      ctx.save()
      ctx.globalAlpha = BOLA.fadeTrail
      burst(p, r, SPELL_COLOR.Snare, f)
      ctx.globalAlpha = (1 - f) ** 2
      portal(p, r, SPELL_COLOR.Snare, f, 1)
      ctx.restore()
      continue
    }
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
