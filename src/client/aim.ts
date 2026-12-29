import { buildGrid, fitsBuilding } from './terrain.ts'
import { attackReach, buildReach, jump, spells } from '../shared/balance.ts'
import { walkable, distance, mid, overlaps, sees, type Box, type Entity, type Snapshot } from '../shared/model.ts'
import { nameOf } from '../shared/text.ts'
import { reachOf, spellTarget } from './selection.ts'
import { ui } from './state.ts'
import { ctx, gold, green, red, type Paint } from './paint.ts'
import { REACH_ALPHA, SPELL_COLOR } from './consts.ts'
import type { Board } from './board.ts'

// The only circles on the board: the reach of an attack-move and of the one Tower or hunter clicked on, and the range,
// area and targets of the player's own spell.
export function drawCircles(
  board: Board,
  s: Snapshot,
  circles: Pick<Paint, 'ring' | 'area'>,
  mine: Entity | undefined,
) {
  if (board.skill === 'Jump') {
    const cart = s.units.find((a) => a.id === board.selected)
    if (cart) circles.ring(mid(cart), jump.range, gold)
  }
  // The area stays while the player's own cast runs.
  const cast = mine?.cast
  if (cast?.radius && cast.x !== undefined && cast.y !== undefined && cast.end > s.t)
    circles.area({ x: cast.x, y: cast.y }, cast.radius, SPELL_COLOR[cast.key])
  const clicked =
    ui.inspectionOpen && !ui.inspectedTile && board.group.length === 1
      ? s.units.find((a) => a.id === board.selected)
      : undefined
  const reach = clicked && reachOf(clicked)
  if (clicked && reach)
    circles.area(
      board.positions.get(clicked.id) ?? mid(clicked),
      reach,
      red,
      clicked.kind === 'Tower' ? undefined : REACH_ALPHA,
    )
  // Aiming with himself clicked would fill the same circle twice.
  if (board.skill === 'Attack' && mine && mine !== clicked)
    circles.area(board.positions.get(mine.id) ?? mid(mine), attackReach(mine.size), red, REACH_ALPHA)
  if (board.preview && mine) {
    const { target, range = Infinity, radius = 0.3 } = board.preview
    const origin = mid(mine),
      near = (b: Box) => distance(origin, mid(b)) <= range
    if (range < Infinity) circles.ring(origin, range, '#b8eaffbb')
    if (target === 'Ground') {
      const tile = board.skill === 'Barrier' ? board.ghost() : board.tile(board.pointer.x, board.pointer.y)
      const blink = board.skill === 'Blink' || board.skill === 'Long Blink'
      const ok =
        near(tile) &&
        (!blink || walkable(board.w, tile.x, tile.y)) &&
        (board.skill !== 'Blink' || s.sight.some((a) => sees(board.w, a, tile)))
      circles.area(mid(tile), radius, ok ? '#ffe49b' : '#ff8278')
    } else {
      const hit = board.aimed()
      for (const a of s.units)
        if (near(a) && spellTarget([a], target, s.me))
          circles.ring(board.positions.get(a.id) ?? mid(a), a.size * 0.7, a === hit ? '#ffe49b' : green)
      if (!hit || !near(hit)) circles.ring(board.point(board.pointer.x, board.pointer.y), 0.3, '#ff8278')
    }
  }
}
// The aim-only previews in squares: the jump spot and the build grid.
export function drawAim(board: Board, s: Snapshot, paint: Paint, mine: Entity | undefined) {
  if (board.skill === 'Jump') {
    const cart = s.units.find((a) => a.id === board.selected)
    if (cart) {
      const tile = board.tile(board.pointer.x, board.pointer.y)
      const ok =
        distance(cart, tile) <= jump.range &&
        walkable(board.w, tile.x, tile.y) &&
        !s.units.some((a) => overlaps(tile, a))
      paint.box(tile, ok ? green : red)
    }
  }
  // A Shaft reaches from the selected Builder, so its grid is gone when that Builder is.
  const from =
    board.build === 'Shaft'
      ? s.units.find((a) => a.id === board.selected && a.kind === 'Builder' && a.owner === s.me)
      : mine
  if (from && (board.build || board.skill === 'Barrier')) {
    const b = board.ghost(),
      center = mid(from),
      reach = board.build ? buildReach : spells.Barrier.range!,
      obstacles = [...s.units, ...s.rubble]
    const key = [s.t, s.me, reach, b.size, center.x, center.y].join(',')
    if (key !== board.gridKey) {
      board.gridKey = key
      board.cells = buildGrid(board.w, obstacles, center, reach, b.size)
    }
    const radius = reach + b.size * 0.5
    for (const allowed of [false, true]) {
      ctx.fillStyle = allowed ? '#116dff8a' : '#e830416c'
      ctx.strokeStyle = allowed ? '#7ecaffc5' : '#ff868488'
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let y = Math.floor(center.y - radius); y <= center.y + radius; y++)
        for (let x = Math.floor(center.x - radius); x <= center.x + radius; x++) {
          if (x < 0 || x >= board.w.w || y < 0 || y >= board.w.h) continue
          if (board.cells.has(x + y * board.w.w) !== allowed) continue
          if (!allowed && Math.hypot(center.x - x - 0.5, center.y - y - 0.5) > reach + 0.5) continue
          const a = board.screen({ x, y }),
            right = board.screen({ x: x + 1, y }),
            bottom = board.screen({ x, y: y + 1 }),
            corner = board.screen({ x: x + 1, y: y + 1 })
          ctx.moveTo(a.x + 1, a.y + 1)
          ctx.lineTo(right.x - 1, right.y + 1)
          ctx.lineTo(corner.x - 1, corner.y - 1)
          ctx.lineTo(bottom.x + 1, bottom.y - 1)
          ctx.closePath()
        }
      ctx.fill()
      ctx.stroke()
    }
    const ok = fitsBuilding(board.w, obstacles, center, reach, b)
    paint.outline(b)
    ctx.lineWidth = 4
    ctx.strokeStyle = ok ? '#bceaff' : '#ff9b94'
    ctx.fillStyle = ok ? '#067eff9c' : '#ea2334a8'
    ctx.fill()
    ctx.stroke()
    const v = board.screen(mid(b))
    paint.text(
      v.x,
      v.y + 4,
      ok ? nameOf(board.build || board.skill) : distance(center, mid(b)) > reach ? 'Out of reach' : 'Blocked',
      ok ? '#d9f6ff' : '#ffb2a1',
    )
  }
}
