import { atWell, mid, hunter, type Snapshot } from '../shared/model.ts'
import { builder, demolishSeconds, durations, isBuilding, tiersOf } from '../shared/balance.ts'
import { DEN_ART, BOLA, SPELL_COLOR, FIEND_BAR_LIFT, FIEND_MODEL_BAR_LIFT, GNOME_COLORS } from './consts.ts'
import { nameOf, TEXT } from '../shared/text.ts'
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
    if (a.ghost) continue
    if (s.hunter && hunter(a) && a.hp < a.max && a.hp > 0 && atWell(board.w.pit, a)) {
      const well = board.screen(mid(board.w.pit))
      const fx = DEN_ART.cross
      ctx.save()
      ctx.shadowColor = '#36ffab'
      ctx.shadowBlur = fx.blur
      ctx.fillStyle = '#caffef'
      for (let i = 0; i < fx.count; i++) {
        const t = (s.t / fx.period + i / fx.count) % 1
        ctx.globalAlpha = Math.sin(t * Math.PI)
        const x = well.x + (p.x - well.x) * t
        const y = well.y + (p.y - well.y) * t - z * fx.lift
        const size = z * fx.size,
          stroke = z * fx.stroke
        ctx.fillRect(x - size / 2, y - stroke / 2, size, stroke)
        ctx.fillRect(x - stroke / 2, y - size / 2, stroke, size)
      }
      ctx.restore()
    }
    const fiendLift = board.fiendModelVisible ? FIEND_MODEL_BAR_LIFT : FIEND_BAR_LIFT
    const yy =
        p.y -
        z *
          ((a.cast?.key === 'Snare' && board.renderer ? BOLA.barLift : 0) +
            0.57 * (board.jumps.get(a.id)?.height ?? 0) +
            Math.max(
              a.size * 0.43 + (a.kind === 'Tower' ? 1.72 : a.kind === 'Fiend' ? fiendLift : 1.04),
              0.57 * board.models.top(a.id) + a.size * 0.2,
            )),
      len = clamp(z * a.size, 32, 90)
    // A building at full health shows no bar: the bar only says how much damage it took.
    if (!(isBuilding(a.kind) && a.hp >= a.max)) {
      ctx.fillStyle = '#07121b'
      ctx.fillRect(p.x - len / 2 - 2, yy - 2, len + 4, 8)
      ctx.fillStyle = col
      ctx.fillRect(p.x - len / 2, yy, (len * a.hp) / a.max, 4)
    }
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
    if (a.kind === 'Cart') label = nameOf(a.kind) + ' · ' + (a.passengers?.length ?? 0)
    if (a.kind === 'Spirit' || a.kind === 'Hound') label = (a.id === s.me ? 'YOU · ' : '') + nameOf(a.kind)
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
    if (a.cast && a.cast.end > s.t) bars.push(['cast', a.cast.end, SPELL_COLOR[a.cast.key], a.cast.start])
    if (a.demolishAt) bars.push([TEXT.board.demolition, a.demolishAt, '#ff926b', a.demolishAt - demolishSeconds])
    else if (a.finish > s.t)
      bars.push(['build', a.finish, '#ffc477', a.finish - (tiersOf(a.kind)?.[a.level]?.seconds ?? 6)])
    if (!a.demolishAt && a.ready > s.t)
      bars.push([
        'ready',
        a.ready,
        '#ffc477',
        a.ready - (a.kind === 'Builder' ? builder.seconds : (tiersOf(a.kind)?.[a.level - 1]?.seconds ?? 6)),
      ])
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
  }
}
