import type { World, Point, Plot, Box, Entity } from '../shared/model.ts'
import { legalGround, distance, mid, overlaps } from '../shared/model.ts'

const rise = 1.22
// The local X axis runs downhill, local Y across the four-tile mouth.
export function rampPoint(plot: Plot, d: number, n: number) {
  const {
    door,
    outward: { x, y },
  } = plot
  return {
    x: door.x + Number(x < 0) + d * x + n * Math.abs(y),
    y: door.y + Number(y < 0) + d * y + n * Math.abs(x),
  }
}
export class Terrain {
  vertices: Float32Array
  stride: number
  constructor(w: World) {
    this.stride = w.w + 1
    const h = (this.vertices = new Float32Array(this.stride * (w.h + 1)))
    for (let y = 0; y < w.h; y++)
      for (let x = 0; x < w.w; x++) {
        if (w.heights[y][x] !== 'H') continue
        const k = y * this.stride + x
        h[k] = h[k + 1] = h[k + this.stride] = h[k + this.stride + 1] = rise
      }
    for (const p of w.plots)
      for (let i = 0; i <= 3; i++)
        for (let j = 0; j <= 4; j++) {
          const { x, y } = rampPoint(p, i, j)
          h[y * this.stride + x] = rise * (1 - i / 3)
        }
  }
  at(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = i + j * this.stride
    if (i < 0 || j < 0 || i >= this.stride - 1 || k + this.stride + 1 >= this.vertices.length) return 0
    const dx = x - i,
      dy = y - j,
      h = this.vertices
    return (
      (1 - dy) * ((1 - dx) * h[k] + dx * h[k + 1]) +
      dy * ((1 - dx) * h[k + this.stride] + dx * h[k + this.stride + 1])
    )
  }
}
// Paint tapered stone steps and uphill arrows directly into the terrain texture.
export function paintRamp(c: CanvasRenderingContext2D, p: Plot, scale: number) {
  c.save()
  const start = rampPoint(p, 0, 0),
    { x, y } = p.outward
  c.scale(scale, scale)
  c.transform(x, y, Math.abs(y), Math.abs(x), start.x, start.y)
  const grad = c.createLinearGradient(0, 0, 3, 0)
  grad.addColorStop(0, '#e1c387')
  grad.addColorStop(0.55, '#ac8c63')
  grad.addColorStop(1, '#65503f')
  c.fillStyle = grad
  c.fillRect(0, 0, 3, 4)
  for (let i = 0; i < 6; i++) {
    c.fillStyle = '#362a2580'
    c.fillRect(i * 0.5 + 0.425, 0, 0.075, 4)
    c.fillStyle = '#ffedbd88'
    c.fillRect(i * 0.5, 0, 0.065, 4)
  }
  for (const i of [0, 3.8]) {
    c.fillStyle = '#392a20'
    c.fillRect(0, i, 3, 0.2)
    c.fillStyle = '#ffce69'
    c.fillRect(0, i + 0.055, 3, 0.09)
  }
  c.lineJoin = 'round'
  for (const d of [0.7, 1.65]) {
    c.beginPath()
    c.moveTo(d + 0.55, 1.08)
    c.lineTo(d, 2)
    c.lineTo(d + 0.55, 2.92)
    c.strokeStyle = '#5e472b'
    c.lineWidth = 0.32
    c.stroke()
    c.strokeStyle = '#ffeab5'
    c.lineWidth = 0.155
    c.stroke()
  }
  c.restore()
}

// Units, buildings and the spots of buildings destroyed a moment ago.
type Obstacle = Box & Pick<Entity, 'ghost'>
export function fitsBuilding(w: World, obstacles: Obstacle[], center: Point, reach: number, b: Box) {
  return (
    distance(center, mid(b)) <= reach && legalGround(w, b) && !obstacles.some((a) => !a.ghost && overlaps(a, b))
  )
}
// Blue cells belong to at least one valid footprint of the selected size.
// The cursor highlights the exact footprint, including any blocked cells.
export function buildGrid(w: World, obstacles: Obstacle[], center: Point, reach: number, size: number) {
  const cells = new Set<number>()
  const near = obstacles.filter((a) => distance(mid(a), center) <= reach + (a.size + size) * Math.SQRT1_2)
  for (let y = Math.ceil(center.y - reach - size / 2); y <= center.y + reach - size / 2; y++)
    for (let x = Math.ceil(center.x - reach - size / 2); x <= center.x + reach - size / 2; x++) {
      if (!fitsBuilding(w, near, center, reach, { x, y, size })) continue
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) cells.add(x + i + (y + j) * w.w)
    }
  return cells
}
