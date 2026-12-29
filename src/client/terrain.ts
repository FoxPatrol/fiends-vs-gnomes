import { RAMP } from './consts.ts'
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
      (1 - dy) * ((1 - dx) * h[k] + dx * h[k + 1]) + dy * ((1 - dx) * h[k + this.stride] + dx * h[k + this.stride + 1])
    )
  }
}
// The same tile artwork rotates with the entrance on all four sides.
export function paintRamp(c: CanvasRenderingContext2D, p: Plot, scale: number) {
  c.save()
  const start = rampPoint(p, 0, 0),
    { x, y } = p.outward
  c.scale(scale, scale)
  c.transform(x, y, Math.abs(y), Math.abs(x), start.x, start.y)
  const { length, width, course, curb, chip, seam, slabs, border } = RAMP
  c.scale(1 / RAMP.scale, 1 / RAMP.scale)
  c.fillStyle = '#51463e'
  c.fillRect(0, 0, length, width)
  function stone(left: number, top: number, bottom: number, color: string) {
    const right = left + course - seam
    bottom -= seam
    c.beginPath()
    c.moveTo(left, top + chip)
    c.lineTo(left + chip, top)
    c.lineTo(right, top)
    c.lineTo(right, bottom - chip)
    c.lineTo(right - chip, bottom)
    c.lineTo(left, bottom)
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.beginPath()
    c.moveTo(left, bottom)
    c.lineTo(left, top + chip)
    c.lineTo(left + chip, top)
    c.lineTo(right, top)
    c.strokeStyle = '#fff0cc85'
    c.lineWidth = RAMP.bevel
    c.stroke()
  }
  let slab = 0
  for (const [row, joints] of RAMP.joints.entries()) {
    const left = row * course
    let top = curb
    for (const bottom of [...joints, width - curb]) {
      stone(left, top, bottom, slabs[slab++ % slabs.length])
      top = bottom
    }
    stone(left, 0, curb, border[row % border.length])
    stone(left, width - curb, width, border[(row + 1) % border.length])
  }
  for (const [u, v] of RAMP.moss) {
    c.fillStyle = '#748036'
    c.fillRect(u, v, RAMP.mossSize, RAMP.mossSize)
    c.fillStyle = '#a1aa4c'
    c.fillRect(u, v, chip, chip)
  }
  const arrow = new Path2D(RAMP.arrow)
  c.lineJoin = 'round'
  for (const d of RAMP.marks) {
    c.save()
    c.translate(d, 0)
    c.strokeStyle = '#4b3426'
    c.lineWidth = RAMP.outline
    c.stroke(arrow)
    c.fillStyle = '#ffc444'
    c.fill(arrow)
    c.strokeStyle = '#ffe696'
    c.lineWidth = RAMP.bevel
    c.stroke(arrow)
    c.restore()
  }
  c.restore()
}

// Units, buildings and the spots of buildings destroyed a moment ago.
type Obstacle = Box & Pick<Entity, 'ghost'>
export function fitsBuilding(w: World, obstacles: Obstacle[], center: Point, reach: number, b: Box) {
  return distance(center, mid(b)) <= reach && legalGround(w, b) && !obstacles.some((a) => !a.ghost && overlaps(a, b))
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
