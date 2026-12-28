import { hunter, mid, type Snapshot } from '../shared/model.ts'
import { buildings, durations, isBuilding, spirits, tiersOf } from '../shared/balance.ts'
import { FIEND_BAR_LIFT, GNOME_COLORS } from './consts.ts'
import { TEXT } from '../shared/text.ts'
import { clamp, blue, ctx, gold, green, red, type Paint } from './paint.ts'
import type { Board } from './board.ts'

// Each unit's selection ring, health bar, label, timed bars and cast, while it is on screen.
export function drawUnits(board: Board, s: Snapshot, paint: Paint) {
  const z = board.zoom,
    w = innerWidth,
    h = innerHeight
  for (const a of s.units) {
    const pos = board.positions.get(a.id)!,
      p = board.screen(pos)
    if (p.x < -4 * z || p.y < -4 * z || p.x > w + 4 * z || p.y > h + 4 * z) continue
    const col = hunter(a) !== s.hunter ? red : a.owner === s.me ? green : blue
    if (board.group.includes(a.id)) {
      paint.ring(pos, a.size * 0.7, '#fff6b8')
      if (board.group.length === 1 && a.kind === 'Spirit') paint.ring(pos, spirits.aura, '#adbeffcc')
      if (board.group.length === 1 && a.kind === 'Tower')
        paint.ring(pos, buildings.Tower[a.level - 1].range, '#ffdd9b99')
    }
    if (a.ghost) continue
    const yy =
        p.y -
        z *
          (0.57 * (board.jumps.get(a.id)?.height ?? 0) +
            Math.max(
              a.size * 0.43 + (a.kind === 'Tower' ? 1.72 : a.kind === 'Fiend' ? FIEND_BAR_LIFT : 1.04),
              0.57 * board.models.top(a.id) + a.size * 0.2,
            )),
      len = clamp(z * a.size, 32, 90)
    ctx.fillStyle = '#07121b'
    ctx.fillRect(p.x - len / 2 - 2, yy - 2, len + 4, 8)
    ctx.fillStyle = col
    ctx.fillRect(p.x - len / 2, yy, (len * a.hp) / a.max, 4)
    const wait = Math.max(a.finish, a.ready) - s.t
    let label =
      wait > 0
        ? Math.ceil(wait) + 's'
        : a.id === s.me
          ? 'YOU'
          : a.kind === 'Fiend'
            ? TEXT.game.fiend
            : a.kind === 'Gnome'
              ? TEXT.board.gnome(a.owner)
              : a.level > 1
                ? 'Lv ' + a.level
                : ''
    if (a.id === a.owner && a.id !== s.me && board.names[a.id]) label = board.names[a.id]
    if (a.kind === 'Cart') label = 'Cart · ' + (a.passengers?.length ?? 0)
    if (a.kind === 'Spirit' || a.kind === 'Hound') label = (a.id === s.me ? 'YOU · ' : '') + a.kind
    if ((a.hex ?? 0) > s.t) label = 'Hexed'
    if ((a.haste ?? 0) > s.t) label = 'Haste'
    if (a.stun > s.t) label = 'Stunned'
    if (a.hidden > s.t || (a.stealthUntil ?? 0) > s.t)
      label = a.stealthKind === 'Spawn' ? 'Spawn Veil' : (a.stealthKind ?? 'Stealthed')
    if (a.ward > s.t) label = 'Warded'
    if (a.surge > s.t) label = 'Surge'
    if (a.demolishAt) label = 'Removing · ' + Math.ceil(a.demolishAt - s.t) + 's'
    else if (a.finish > s.t && isBuilding(a.kind)) label = 'Upgrading · ' + Math.ceil(a.finish - s.t) + 's'
    if (label) paint.text(p.x, yy - 7, label, wait > 0 ? gold : a.kind === 'Gnome' ? GNOME_COLORS[a.owner - 1] : col)
    const bars: [string, number, string, number?][] = [
      ['stun', a.stun, '#ff8177', a.stun - durations.Snare],
      [
        'hidden',
        Math.max(a.hidden, a.stealthUntil ?? 0),
        '#aebcff',
        a.stealthStart ?? Math.max(a.hidden, a.stealthUntil ?? 0) - durations[a.stealthKind ?? 'Prowl'],
      ],
      ['ward', a.ward, '#6ee9ff', a.ward - durations.Ward],
      ['surge', a.surge, '#ffe47a', a.surge - durations.Surge],
      ['hex', a.hex ?? 0, '#d4a0ff', (a.hex ?? 0) - durations.Hex],
      ['haste', a.haste ?? 0, '#83ffd2', (a.haste ?? 0) - durations.Haste],
    ]
    if (a.cast && a.cast.end > s.t) bars.push(['cast', a.cast.end, '#c6a5ff', a.cast.start])
    if (a.finish > s.t) bars.push(['build', a.finish, '#ffc477', a.finish - (tiersOf(a.kind)?.[a.level]?.seconds ?? 6)])
    if (a.ready > s.t)
      bars.push(['ready', a.ready, '#ffc477', a.ready - (tiersOf(a.kind)?.[a.level - 1]?.seconds ?? 6)])
    let barY = yy + 11
    if (a.kind === 'Mint' && (a.incomePenalty ?? 0) > 0) {
      paint.text(p.x, barY + 9, '−' + Math.round(a.incomePenalty! * 100) + '% income', '#ffbc87')
      barY += 13
    }
    for (const [key, end, barColor, startAt] of bars) {
      if (end <= s.t) {
        board.statusStarts.delete(a.id + ':' + key)
        continue
      }
      const mapKey = a.id + ':' + key
      let timing = board.statusStarts.get(mapKey)
      if (!timing || Math.abs(timing.end - end) > 0.15) {
        timing = { start: startAt ?? s.t, end }
        board.statusStarts.set(mapKey, timing)
      }
      const progress = clamp((end - s.t) / Math.max(0.01, timing.end - timing.start), 0, 1)
      const bw = Math.min(42, len * 0.72)
      ctx.fillStyle = '#07121b'
      ctx.fillRect(p.x - bw / 2, barY, bw, 4)
      ctx.fillStyle = barColor ?? gold
      ctx.fillRect(p.x - bw / 2, barY, bw * progress, 3)
      const name = key === 'cast' ? (a.cast?.key ?? 'Casting') : key === 'hidden' ? (a.stealthKind ?? 'Stealth') : key
      ctx.font = '9px system-ui'
      ctx.textAlign = 'left'
      ctx.lineWidth = 3
      ctx.strokeStyle = '#07121b'
      ctx.fillStyle = barColor ?? gold
      ctx.strokeText(name + ' ' + Math.ceil(end - s.t) + 's', p.x + bw / 2 + 5, barY + 4)
      ctx.fillText(name + ' ' + Math.ceil(end - s.t) + 's', p.x + bw / 2 + 5, barY + 4)
      barY += 11
    }
    if (a.cast && a.cast.end > s.t) {
      const center = board.screen(pos)
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 12)
      const recall = a.cast.key === 'Recall'
      paint.ring(pos, a.size * (0.8 + pulse * 0.18), recall ? '#ffc77ccc' : '#c6a5ffcc')
      for (let dot = 0; dot < 3; dot++) {
        const angle = s.t * (recall ? -3 : 3.8) + dot * ((Math.PI * 2) / 3)
        const orbit = a.size * (0.72 + pulse * 0.16)
        const q = board.screen({ x: pos.x + Math.cos(angle) * orbit, y: pos.y + Math.sin(angle) * orbit })
        ctx.beginPath()
        ctx.arc(q.x, q.y, 3 + pulse * 2, 0, Math.PI * 2)
        ctx.fillStyle = recall ? '#ffda91' : '#e1caff'
        ctx.fill()
      }
      const { key, target, x, y, radius } = a.cast
      let to = target === undefined ? undefined : board.positions.get(target)
      if (x !== undefined && y !== undefined) {
        to = { x, y }
        if (radius) paint.area(to, radius, col)
        if (key === 'Barrier') {
          paint.box({ x, y, size: 2 }, col)
          to = mid({ x, y, size: 2 })
        }
      } else if (to) paint.ring(to, 0.8 + pulse * 0.18, '#c6a5ff')
      if (to) {
        ctx.lineWidth = 2
        ctx.setLineDash([5, 5])
        ctx.beginPath()
        ctx.moveTo(center.x, center.y)
        const dest = board.screen(to)
        ctx.lineTo(dest.x, dest.y)
        ctx.strokeStyle = recall ? '#ffc77c99' : '#c6a5ff99'
        ctx.stroke()
        ctx.setLineDash([])
      }
    }
    if (s.t - a.hit < 0.22) paint.ring(pos, a.size * 0.66, red)
  }
}
