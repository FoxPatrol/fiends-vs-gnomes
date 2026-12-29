import { demolishSeconds, tiersOf } from '../shared/balance.ts'
import type { Entity, Point } from '../shared/model.ts'
import { WORK as fx } from './consts.ts'
import type { Models } from './models.ts'
import type { Batch, Part } from './shapes.ts'
import { clamp, ctx } from './paint.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const sides = [-1, 1]
const { half, circle } = fx

// The deck climbs with the work. Fold the scaffold down before the new level appears.
function scaffold(parts: Part[], { x, y }: Point, base: number, r: number, top: number, progress: number, t: number) {
  const grow = Math.min(1, progress / fx.retract, (1 - progress) / fx.retract)
  const deck = top * (fx.startHeight + (1 - fx.startHeight) * progress) * grow
  const height = deck + fx.rail * grow
  const width = r + r
  const b = fx.beam
  for (const side of sides) {
    const row = y + side * r
    for (const end of sides) parts.push(['box', x + end * r, row, base + height * half, b, height, b, fx.post])
    parts.push(
      ['box', x, row, base + deck, width + fx.overhang, b, fx.deckDepth, fx.plank],
      ['box', x + side * r, y, base + deck, b, b, width, fx.plank],
      ['box', x, row, base + height, width, b * half, b, fx.plank],
      [
        'box',
        x + side * r * half,
        row,
        base + deck * half,
        Math.hypot(r, deck),
        b,
        b,
        fx.post,
        0,
        side * Math.atan2(deck, r),
      ],
    )
  }
  if (calm.matches) return
  const beat = t * fx.strikes
  const at = x + r * Math.sin(Math.floor(beat))
  for (let i = 0; i < fx.sparkCount; i++) {
    const age = beat % 1
    const angle = (circle * i) / fx.sparkCount
    const size = fx.sparkSize * (1 - age)
    parts.push([
      'gem',
      at + Math.cos(angle) * fx.spread * age,
      y + r + fx.deckDepth,
      base + deck + age * (Math.sin(angle) - age) * fx.arc,
      size,
      size + size,
      size,
      '#fff291',
      0,
      angle,
    ])
  }
}

function collapse(parts: Part[], { x, y }: Point, base: number, r: number, progress: number) {
  // Each drop throws masonry out in short arcs and stirs up dust at the foot.
  for (let i = 0; i < fx.chips; i++) {
    const angle = (circle * i) / fx.chips
    const age = (progress * fx.stages + i / fx.chips) % 1
    const distance = r * (1 + age * fx.reach)
    const dx = Math.cos(angle) * distance,
      dy = Math.sin(angle) * distance
    const arc = Math.sin(age * Math.PI)
    const size = fx.chipSize * arc
    const dust = fx.dustSize * arc * progress
    parts.push(
      ['ball', x + dx, y + dy, base + dust * half, dust, dust, dust, fx.dust],
      [
        'box',
        x + dx,
        y + dy,
        base + arc * fx.lift * (1 - progress),
        size,
        size,
        size,
        fx.rubble[i % fx.rubble.length],
        angle,
        age * circle,
      ],
    )
  }
}

function workProgress(a: Entity, t: number) {
  const duration = a.demolishAt ? demolishSeconds : tiersOf(a.kind)?.[a.level]?.seconds
  return duration ? clamp(1 - ((a.demolishAt ?? a.finish) - t) / duration, 0, 1) : 0
}

// Without WebGL, lower the marker into its footprint or raise a braced frame around it.
export function flatWork(a: Entity, p: Point, zoom: number, t: number) {
  const progress = workProgress(a, t)
  const width = a.size * zoom * fx.markerWidth
  const height = a.size * zoom * fx.markerHeight
  const left = p.x - width * half,
    bottom = p.y + height * half
  const visible = a.demolishAt ? height * (1 - progress) : height
  ctx.fillRect(left, bottom - visible, width, visible)
  ctx.save()
  if (a.demolishAt) {
    ctx.fillStyle = fx.dust
    for (let i = 0; i < fx.chips; i++) {
      const size = fx.chipSize * zoom * Math.sin(Math.PI * ((progress * fx.stages + i / fx.chips) % 1))
      ctx.fillRect(left + (width * i) / fx.chips, bottom - size, size, size)
    }
  } else {
    const deck = bottom - height * progress
    ctx.strokeStyle = fx.plank
    ctx.lineWidth = fx.beam * zoom
    ctx.strokeRect(left, deck, width, bottom - deck)
    ctx.beginPath()
    ctx.moveTo(left, bottom)
    ctx.lineTo(left + width, deck)
    ctx.moveTo(left, deck)
    ctx.lineTo(left + width, bottom)
    ctx.stroke()
  }
  ctx.restore()
}

export function buildingFx(
  a: Entity,
  pos: Point,
  base: number,
  t: number,
  models: Models,
  batch: Batch,
  fallback?: Part[],
) {
  const r = a.size * fx.radius
  const top = fallback ? a.size : models.top(a.id)
  const parts: Part[] = []
  if (a.demolishAt) {
    const progress = workProgress(a, t)
    const step = progress * fx.stages
    const drop = calm.matches ? progress : (Math.floor(step) + (step % 1) * (step % 1)) / fx.stages
    const scale = 1 - drop * fx.crush
    const sink = top * scale * drop
    const root = models.actorRoot(a.id)
    if (fallback) {
      for (const part of fallback) {
        part[3] = part[3] * scale - sink
        part[5] *= scale
      }
    } else if (root) {
      root.scale.y *= scale
      root.position.y -= sink
      if (!calm.matches) {
        root.rotation.z += fx.lean * Math.sin(step * Math.PI)
        root.position.x += fx.shake * Math.sin(t * fx.frequency)
      }
    }
    collapse(parts, pos, base, r, progress)
  } else {
    scaffold(parts, pos, base, r, Math.max(fx.minHeight, top), workProgress(a, t), t)
  }
  batch.add(parts)
}
