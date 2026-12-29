import { TEXT_FONT } from './consts.ts'
import type { Box, Point } from '../shared/model.ts'

export const green = '#83ffd2',
  red = '#ff7768',
  gold = '#ffd37d',
  blue = '#6dcaff'
// Keeps a number inside a range.
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max))
// The canvas element with this id.
export const canvas = (id: string) => document.getElementById(id) as HTMLCanvasElement
export const overlay = canvas('overlay'),
  ctx = overlay.getContext('2d')!
export const tilt = 0.824
export const incline = Math.sqrt(1 - tilt * tilt) / tilt
export const rock = '#586470'

// Rings, areas, labels and boxes drawn on the overlay at world points.
export class Paint {
  screen: (p: Point) => Point
  zoom: number
  constructor(screen: (p: Point) => Point, zoom: number) {
    this.screen = screen
    this.zoom = zoom
  }
  ring(pt: Point, r: number, col: string) {
    const p = this.screen(pt)
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, r * this.zoom, r * this.zoom * tilt, 0, 0, Math.PI * 2)
    ctx.lineWidth = 2
    ctx.strokeStyle = col
    ctx.stroke()
  }
  // The ground a spell or attack will hit, only for a browser without WebGL. `alpha` is the fill's opacity in hex.
  area(pt: Point, r: number, col: string, alpha = '25') {
    this.ring(pt, r, col)
    ctx.fillStyle = col + alpha
    ctx.fill()
  }
  // Marks a spot to walk to.
  cross(pt: Point, r: number, col: string) {
    const p = this.screen(pt),
      dx = r * this.zoom,
      dy = dx * tilt
    ctx.beginPath()
    ctx.moveTo(p.x - dx, p.y - dy)
    ctx.lineTo(p.x + dx, p.y + dy)
    ctx.moveTo(p.x + dx, p.y - dy)
    ctx.lineTo(p.x - dx, p.y + dy)
    ctx.lineWidth = 2
    ctx.strokeStyle = col
    ctx.stroke()
  }
  text(x: number, y: number, msg: string, col: string) {
    ctx.font = TEXT_FONT
    ctx.textAlign = 'center'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#0a1a22'
    ctx.strokeText(msg, x, y)
    ctx.fillStyle = col
    ctx.fillText(msg, x, y)
  }
  outline(b: Box) {
    ctx.beginPath()
    for (let edge = 0; edge < 4; edge++) {
      for (let i = 0; i < b.size; i++) {
        const p = this.screen({
          x: b.x + [i, b.size, b.size - i, 0][edge],
          y: b.y + [0, i, b.size, b.size - i][edge],
        })
        ctx.lineTo(p.x, p.y)
      }
    }
    ctx.closePath()
  }
  box(b: Box, col: string) {
    this.outline(b)
    ctx.fillStyle = col + '42'
    ctx.fill()
    ctx.strokeStyle = col
    ctx.lineWidth = 2
    ctx.stroke()
  }
}
