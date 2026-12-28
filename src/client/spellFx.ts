import { durations, pack, spirits, type SpellKey } from '../shared/balance.ts'
import { distance, hunter, mid, type Entity, type Point, type Snapshot } from '../shared/model.ts'
import type { Board } from './board.ts'
import { FX, SPELL_COLOR as colors } from './consts.ts'
import { ctx, tilt, clamp, type Paint } from './paint.ts'
import { anchor, around, badge, bola, burst, dome, eye, flag, gear, glow, line, oval, portal, TAU } from './spellArt.ts'

const raised = (p: Point, h: number) => ({ x: p.x, y: p.y - h })
const fraction = (t: number) => clamp(t, 0, 1)
type Cast = NonNullable<Entity['cast']>

function channel(board: Board, paint: Paint, cast: Cast, a: Entity, p: Point, t: number) {
  const z = board.zoom,
    { key, x, y, target, radius } = cast,
    c = colors[key]
  if (key === 'Snare' && board.renderer) {
    if (x !== undefined && y !== undefined && radius) {
      ctx.save()
      ctx.setLineDash([FX.pad, FX.pad])
      paint.area({ x, y }, radius, c)
      ctx.restore()
    }
    return
  }
  const f = fraction((t - cast.start) / (cast.end - cast.start))
  const r = z * a.size * FX.radius
  const dest =
    target !== undefined ? board.positions.get(target) : x !== undefined && y !== undefined ? { x, y } : undefined
  const side = (dest ? dest.x - mid(a).x : (a.facing?.x ?? 1)) < 0 ? -1 : 1
  const hand = { x: p.x + side * r * FX.lift, y: p.y - r * FX.edge }
  const orb = { x: p.x + side * z * FX.castOffset, y: p.y - z * FX.castHeight }
  const size = z * (FX.bolt + f * FX.bolt)
  portal(p, r, c, t * FX.turn, f)
  glow(orb, size, c)
  line(hand, orb, c)
  if (dest) {
    if (radius) paint.area(dest, radius, c)
    if (key === 'Blink' || key === 'Long Blink') portal(board.screen(dest), r, c, -t * FX.turn, f)
    if (key === 'Barrier') paint.box({ ...dest, size: 2 }, c)
    const end = board.screen(key === 'Barrier' ? mid({ ...dest, size: 2 }) : dest)
    if (target !== undefined) paint.ring(dest, FX.radius, c)
    if (key === 'Rally') flag(end, z)
    const beam = key === 'Hex' || key === 'Ward' || key === 'Surge'
    const tip = raised(end, beam ? z * FX.lift : 0)
    ctx.save()
    ctx.setLineDash([FX.pad, FX.pad])
    ctx.lineDashOffset = -t * z
    line(orb, tip, c + 'a0')
    ctx.restore()
    if (beam) {
      const v = f ** 2
      const head = { x: orb.x + (tip.x - orb.x) * v, y: orb.y + (tip.y - orb.y) * v }
      line(orb, head, c, FX.line * 2)
      line(orb, head, '#fffced', 1)
      glow(head, size, c)
    }
  }
  switch (key) {
    case 'Snare':
      bola(orb, size * FX.lift, t * FX.pulse)
      break
    case 'Surge':
      gear(orb, size, c, t * FX.turn)
      break
    case 'Scan':
      eye(orb, size)
      break
    case 'Rally':
      flag(hand, z)
      break
    case 'Long Blink':
    case 'Blink':
      gate(key, p, z, f, t)
      break
    case 'Barrier':
      if (dest)
        for (const i of [0, 2])
          for (const j of [0, 2]) anchor(board.screen({ x: dest.x + i, y: dest.y + j }), z * f * FX.gait)
      break
    case 'Ward':
    case 'Hex':
    case 'Haste':
      sigil(key, orb, size)
      break
  }
}

// Line drawings keep the cast silhouettes luminous without a square HUD background.
function sigil(key: 'Ward' | 'Hex' | 'Haste', p: Point, r: number) {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(r, r)
  ctx.lineWidth = FX.line / r
  ctx.shadowBlur = FX.pad
  ctx.shadowColor = colors[key]
  ctx.strokeStyle = '#fff9e4'
  ctx.fillStyle = colors[key] + '77'
  const path = new Path2D(
    key === 'Hex'
      ? 'M-.55 -.32 C-1.6 .1 -1.1 -1.4 -.22 -.54 Q0 -.66 .22 -.54 C1.1 -1.4 1.6 .1 .55 -.32 L.22 .63 L-.22 .63 Z M-.4 -.18 L-.14 0 M.4 -.18 L.14 0'
      : key === 'Ward'
        ? 'M0 -.85 L.75 -.63 Q.85 .42 0 .92 Q-.85 .42 -.75 -.63Z'
        : 'M0 0 Q.46 -.64 1 -.66 Q.84 .28 0 .36 Q-.84 .28 -1 -.66 Q-.46 -.64 0 0',
  )
  ctx.fill(path)
  ctx.stroke(path)
  ctx.restore()
  if (key === 'Ward') gear(p, r * FX.bolt, colors.Ward, 0)
}

function gate(key: SpellKey, p: Point, z: number, f: number, t: number) {
  const c = colors[key]
  if (key === 'Long Blink') {
    const top = raised(p, z * f * FX.sweep)
    glow(top, z * FX.lift, c)
    for (const angle of [0, Math.PI / 2])
      line(around(top, z * FX.bolt, angle), around(top, z * FX.bolt, angle + Math.PI), 'white')
  }
  for (let i = 0; i < FX.wisps * 2; i++) {
    const u = (t + i / (FX.wisps * 2)) % 1
    const base = around(p, z * FX.radius, TAU * u, tilt)
    const end = key === 'Blink' ? { x: base.x + z * f, y: base.y } : raised(base, z * f * (1 + u))
    line(base, end, c + 'b0', FX.line)
    oval(end, FX.line, '#fff8dd')
  }
}
function smoke(p: Point, z: number, f: number) {
  if (f < 0 || f >= 1) return
  ctx.save()
  ctx.globalAlpha *= 1 - f
  for (let i = 0; i < FX.smoke; i++) {
    const q = around(p, z * (FX.bolt + f), (i * TAU) / FX.smoke, tilt)
    if (i % FX.wisps) oval(q, z * FX.bolt, i % 2 ? '#f4caff' : '#c484fc')
    else gear(q, z * FX.gait, '#ffb634', f * TAU)
  }
  ctx.restore()
}
function ribbon(p: Point, z: number, c: string, t: number, dir: Point) {
  for (let i = -1; i <= 1; i++) {
    const start = { x: p.x + i * dir.y * z * FX.gait, y: p.y - i * dir.x * z * FX.gait }
    const len = z * (FX.trail + FX.gait * Math.sin(t * FX.step + i))
    const end = { x: start.x - dir.x * len, y: start.y - dir.y * len * tilt }
    const gradient = ctx.createLinearGradient(start.x, start.y, end.x, end.y)
    gradient.addColorStop(0, c)
    gradient.addColorStop(1, c + '00')
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    ctx.quadraticCurveTo((start.x + end.x) / 2, (start.y + end.y) / 2 + z * FX.gait * i, end.x, end.y)
    ctx.strokeStyle = gradient
    ctx.lineWidth = i ? FX.line : FX.line * 2
    ctx.stroke()
  }
}
function bindings(p: Point, z: number, t: number, fallback: boolean) {
  if (fallback)
    for (const sign of [-1, 1]) {
      const foot = { x: p.x + sign * z * FX.bolt, y: p.y + z * FX.gait }
      const weight = { x: p.x + sign * z * FX.edge, y: p.y + z * FX.bolt }
      line(foot, weight, colors.Snare, FX.line * 2)
      line(foot, weight, 'white', 1)
      anchor(weight, z * FX.gait)
      for (let i = 0; i < FX.wisps; i++) {
        ctx.beginPath()
        ctx.ellipse(foot.x, foot.y - i * z * FX.coilStep, z * FX.coilWidth, z * FX.coilHeight, 0, 0, TAU)
        ctx.strokeStyle = colors.Snare
        ctx.lineWidth = FX.line
        ctx.stroke()
      }
    }
  const star = raised(p, z * (FX.starLift + FX.gait * Math.sin(t * FX.pulse)))
  glow(star, z * FX.bolt, colors.Snare)
  ctx.beginPath()
  for (let i = 0; i < FX.teeth; i++) {
    const v = around(star, z * (i % 2 ? FX.gait : FX.bolt), (i * TAU) / FX.teeth - Math.PI / 2)
    ctx.lineTo(v.x, v.y)
  }
  ctx.fillStyle = 'white'
  ctx.fill()
}
function active(a: Entity, s: Snapshot, p: Point, z: number, dir: Point | undefined, fallback: boolean) {
  const t = s.t,
    center = raised(p, z * FX.lift)
  if (a.stun > t) bindings(p, z, t, fallback)
  if (a.surge > t) {
    const age = t - a.surge + durations.Surge
    burst(center, z * FX.trail, colors.Surge, age / FX.burst)
    for (const i of [-1, 1])
      gear(
        around(center, z * FX.bolt, i > 0 ? -Math.PI / 4 : Math.PI * FX.badgeSlope),
        z * FX.bolt,
        colors.Surge,
        i * t * FX.turn,
      )
  }
  if (a.ward > t) {
    if (a.kind === 'Barrier') burst(p, z * FX.sweep, colors.Barrier, (t - a.ward + durations.Barrier) / FX.portal)
    else {
      const f = fraction((t - a.ward + durations.Ward) / FX.burst)
      const r = z * (a.size * FX.lift + FX.bolt)
      dome(center, r * (FX.bolt + f * (1 - FX.bolt)), f, t)
      badge('ward', around(center, r, FX.crestAngle), z)
    }
  }
  if (a.hex) {
    smoke(center, z, (t - a.hex + durations.Hex) / FX.burst)
    smoke(center, z, (t - a.hex) / FX.burst)
  }
  if ((a.haste ?? 0) > t) {
    const f = (t - a.haste! + durations.Haste) / FX.burst
    burst(center, z * FX.trail, colors.Haste, f)
    if (f < 1)
      for (const sign of [-1, 1])
        for (let i = 0; i < FX.wisps; i++)
          line(
            center,
            { x: p.x + sign * z * (1 - i * FX.gait), y: center.y - z * (1 - i * FX.bolt) * f },
            colors.Haste,
            FX.line * 2,
          )
    if (dir) ribbon(center, z, colors.Haste, t, dir)
  }
  if (a.fleet && dir) ribbon(p, z * FX.lift, colors.Fleet, t, dir)
  if (Math.max(a.hidden, a.stealthUntil ?? 0) > t) {
    const key = a.stealthKind === 'Spawn' ? 'Veil' : (a.stealthKind ?? 'Prowl')
    const c = colors[key]
    const age = t - (a.stealthStart ?? t)
    if (dir) ribbon(center, z, c, t, dir)
    ctx.save()
    ctx.globalAlpha = age < FX.burst ? FX.edge : FX.fade
    for (let i = 0; i < FX.wisps; i++) {
      ctx.beginPath()
      const angle = t * FX.turn + (i * TAU) / FX.wisps
      ctx.ellipse(center.x, center.y, z * FX.radius, z * FX.bolt, -FX.bolt, angle, angle + Math.PI / 2)
      ctx.strokeStyle = c
      ctx.lineWidth = FX.line
      ctx.stroke()
    }
    ctx.restore()
    if (key === 'Silent Claws') {
      const hit = s.shots.findLast((v) => v.fiend && v.t >= t - age)
      for (let i = -1; i <= 1; i++) {
        const point = { x: p.x + z * (FX.lift + i * FX.gait), y: center.y }
        if (hit) {
          const angle = Math.atan2(hit.b.y - hit.a.y, hit.b.x - hit.a.x)
          ctx.beginPath()
          ctx.arc(p.x, p.y, z * (1 + i * FX.gait), angle - 1, angle + 1)
          ctx.strokeStyle = c
          ctx.lineWidth = FX.line
          ctx.stroke()
        } else line(point, raised(point, z * FX.bolt), c)
      }
    }
  }
}

type Trace = { pos: Point; cast?: Cast; arrival?: number; from?: Point; to?: Point; cancel?: number }
export class SpellFx {
  private traces = new Map<number, Trace>()
  draw(board: Board, s: Snapshot, paint: Paint) {
    const t = s.t,
      z = board.zoom
    const hunters = s.units.filter(hunter),
      sources = s.units.filter((a) => a.kind === 'Spirit' && !a.ghost)
    const next = new Map<number, Trace>()
    ctx.save()
    ctx.lineCap = 'round'
    for (const sight of s.sight) {
      if (!sight.end || sight.end <= t) continue
      const p = board.screen(sight),
        r = z * sight.radius
      const angle = (durations.Scan + t - sight.end) * FX.sweep
      paint.ring(sight, sight.radius, colors.Scan)
      ctx.fillStyle = colors.Scan + '20'
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.ellipse(p.x, p.y, r, r * tilt, 0, angle - FX.bolt, angle)
      ctx.fill()
      line(p, around(p, r, angle, tilt), colors.Scan + '88')
      eye(raised(p, z), z * FX.radius)
    }
    for (const a of s.units) {
      if (a.ghost) continue
      const pos = board.positions.get(a.id)!,
        p = board.screen(pos)
      const hero = hunter(a) || a.kind === 'Spirit' || a.kind === 'Gnome'
      const old = this.traces.get(a.id)
      let dir: Point | undefined
      if (hero) {
        const trace: Trace = { ...old, pos: { ...pos }, cast: a.cast }
        next.set(a.id, trace)
        if (old?.cast && !a.cast && a.stun > t && old.cast.end > t) trace.cancel = t
        if (trace.cancel !== undefined) burst(p, z, '#ff715f', (t - trace.cancel) / FX.burst)
        if (a.arrival && a.arrival.key !== 'Recall' && t - a.arrival.t < FX.portal) {
          const { key, t: born } = a.arrival
          if (old?.arrival !== born) {
            trace.from = old?.cast?.key === key ? old.pos : undefined
            trace.to = { ...pos }
            trace.arrival = born
          }
          const f = fraction((t - born) / FX.portal)
          ctx.save()
          ctx.globalAlpha = 1 - f
          for (const pt of [trace.from, trace.to]) {
            if (!pt) continue
            const q = board.screen(pt)
            portal(q, z * FX.radius, colors[key], t * FX.turn, 1)
            gate(key, q, z, 1 - f, t)
            if (key === 'Rally') flag(q, z)
            burst(q, z * FX.trail, colors[key], f)
          }
          ctx.restore()
        } else if (old) {
          const len = distance(pos, old.pos)
          if (len > FX.moveEpsilon && len < FX.trail)
            dir = { x: (pos.x - old.pos.x) / len, y: (pos.y - old.pos.y) / len }
          trace.from = trace.to = undefined
        }
      }
      if (a.cast && a.cast.key !== 'Recall' && a.cast.end > t) channel(board, paint, a.cast, a, p, t)
      const margin = z * FX.margin
      if (p.x < -margin || p.x > innerWidth + margin || p.y < -margin || p.y > innerHeight + margin) continue
      active(a, s, p, z, dir, !board.renderer)
      if (!board.renderer && a.hex && a.hex > t) badge('hex', raised(p, z / 2), z * FX.turn)
      if (a.kind === 'Spirit') {
        paint.ring(pos, spirits.aura, colors.Hex + '55')
        paint.ring(pos, spirits.aura * ((t / FX.sweep) % 1), colors.Hex + '36')
      }
      if ((a.kind === 'Tower' || a.kind === 'Mole') && sources.some((b) => distance(mid(a), mid(b)) <= spirits.aura)) {
        gear(raised(p, z * FX.lift), z * FX.gait, colors.Hex, t * FX.turn)
      }
      if (hunter(a)) {
        if ((a.immuneUntil ?? 0) > t) {
          badge('immunity', { x: p.x - z, y: p.y - z }, z)
          const start = Math.max(a.stun - durations.Snare, (a.hex ?? 0) - durations.Hex)
          if (a.stun <= t && t - start < FX.burst) dome(raised(p, z * FX.lift), z * FX.trail, 1, t)
        }
        if (hunters.some((b) => a !== b && distance(a, b) <= pack.range)) {
          badge('pack', { x: p.x + z, y: p.y - z }, z)
          if (dir) ribbon(p, z * FX.radius, colors.Surge, t, dir)
        }
      }
    }
    this.traces = next
    ctx.restore()
  }
}
