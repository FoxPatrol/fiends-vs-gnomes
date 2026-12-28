import type { Point } from '../shared/model.ts'
import { FX, SPELL_COLOR as colors } from './consts.ts'
import { ctx, tilt, clamp } from './paint.ts'
import { spellBadges } from './icons.ts'

export const TAU = Math.PI * 2
const LIGHT = '#fff9da',
  BRASS = '#ffbb38'
export function badge(name: string, p: Point, z: number) {
  const image = spellBadges[name]
  const size = clamp(z * FX.badge, FX.minBadge, FX.maxBadge)
  if (image?.naturalWidth) ctx.drawImage(image, p.x - size / 2, p.y - size / 2, size, size)
}
export function line(a: Point, b: Point, color: string, width = FX.line) {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}
export function oval(p: Point, r: number, color: string, ratio = 1) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(p.x, p.y, r, r * ratio, 0, 0, TAU)
  ctx.fill()
}
export function glow(p: Point, r: number, color: string) {
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
  g.addColorStop(0, color + 'a0')
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2)
}
export function around(p: Point, r: number, angle: number, ratio = 1) {
  return { x: p.x + Math.cos(angle) * r, y: p.y + Math.sin(angle) * r * ratio }
}
export function gear(p: Point, r: number, color: string, angle: number, ratio = 1) {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(1, ratio)
  ctx.rotate(angle)
  ctx.beginPath()
  for (let i = 0; i < FX.teeth * 4; i++) {
    const a = (TAU * i) / (FX.teeth * 4),
      d = i % 4 < 2 ? r : r * FX.radius
    ctx.lineTo(d * Math.cos(a), d * Math.sin(a))
  }
  ctx.closePath()
  ctx.moveTo(r / 2, 0)
  ctx.arc(0, 0, r / 2, 0, TAU)
  ctx.fillStyle = color + 'ac'
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 1
  ctx.fill('evenodd')
  ctx.stroke()
  ctx.restore()
}
export function burst(p: Point, r: number, color: string, f: number) {
  if (f < 0 || f >= 1) return
  ctx.save()
  ctx.globalAlpha *= 1 - f
  glow(p, r, color)
  for (let i = 0; i < FX.sparks; i++) {
    const a = (TAU * i) / FX.sparks,
      d = r * (i % 2 ? 1 : FX.lift)
    line(around(p, d * f, a), around(p, d * Math.sqrt(f), a), i % 2 ? color : LIGHT)
  }
  ctx.restore()
}
export function portal(p: Point, r: number, color: string, phase: number, f: number) {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(1, tilt)
  ctx.rotate(phase)
  ctx.strokeStyle = color
  ctx.lineWidth = FX.line
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, TAU)
  ctx.stroke()
  ctx.setLineDash([r * FX.dash, r * FX.gap])
  ctx.lineWidth = FX.line * 2
  ctx.beginPath()
  ctx.arc(0, 0, r * 1.14, 0, TAU * f)
  ctx.stroke()
  ctx.restore()
}
export function flag(p: Point, z: number) {
  line(p, { x: p.x, y: p.y - z }, BRASS)
  ctx.beginPath()
  ctx.moveTo(p.x, p.y - z)
  ctx.lineTo(p.x + z * FX.lift, p.y - z * FX.edge)
  ctx.lineTo(p.x, p.y - z / 2)
  ctx.fillStyle = colors.Rally
  ctx.fill()
  oval({ x: p.x, y: p.y - z }, z * 0.07, LIGHT)
}
export function eye(p: Point, r: number) {
  glow(p, r * 2, colors.Scan)
  oval(p, r, BRASS, 0.54)
  oval(p, r * 0.85, '#47121a', 0.48)
  oval(p, r * 0.4, colors.Scan)
  oval(p, r * 0.19, LIGHT)
}
export function bola(p: Point, r: number, angle: number) {
  const ends = Array.from({ length: 3 }, (_, i) => around(p, r, angle + (i * TAU) / 3, tilt))
  glow(p, r * 2, colors.Snare)
  for (const [i, end] of ends.entries()) {
    line(end, ends[(i + 1) % 3], colors.Snare, r * FX.bolt)
    line(end, ends[(i + 1) % 3], LIGHT, 1)
  }
  for (const end of ends) anchor(end, r * FX.anchorRadius)
}
export function anchor(p: Point, r: number) {
  oval(p, r, '#693b16')
  const top = { x: p.x, y: p.y - r * 0.23 }
  oval(top, r, BRASS, tilt)
  oval(top, r * 0.63, '#474251', tilt)
  oval(around(top, r * 0.28, -2), r * 0.23, LIGHT)
}
// A brief expanding lattice, followed by a quiet translucent shell.
export function dome(p: Point, r: number, f: number, t: number) {
  const c = colors.Ward
  ctx.save()
  ctx.beginPath()
  ctx.arc(p.x, p.y, r, 0, TAU)
  ctx.strokeStyle = c
  ctx.lineWidth = FX.line
  ctx.stroke()
  ctx.clip()
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
  g.addColorStop(0, c + '04')
  g.addColorStop(1, c + '48')
  ctx.fillStyle = g
  ctx.fill()
  ctx.globalAlpha *= FX.shieldOpacity + FX.shieldPulse * Math.sin(t * FX.turn)
  ctx.lineWidth = 1
  const side = r / 3
  for (let x = -2; x <= 2; x++)
    for (let y = -2; y <= 2; y++) {
      if (Math.hypot(x, y) > 1 + f * 3) continue
      const center = { x: p.x + x * side * 1.5, y: p.y + (y + Math.abs(x % 2) / 2) * side * Math.sqrt(3) }
      ctx.beginPath()
      for (let i = 0; i < FX.hexSides; i++) {
        const pt = around(center, side, (i * TAU) / FX.hexSides)
        ctx.lineTo(pt.x, pt.y)
      }
      ctx.closePath()
      ctx.stroke()
    }
  ctx.restore()
}
