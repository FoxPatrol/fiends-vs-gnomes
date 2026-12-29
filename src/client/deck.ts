import { btn } from './format.ts'
import { cartSelected, dead, ui } from './state.ts'
import { jump, spirits, start } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'

export function objective() {
  const { s, board, multi } = ui
  if (s.winner) return s.winner
  if (dead())
    return s.respawn
      ? 'Spectating · ' + s.role + ' respawns in ' + Math.ceil(s.respawn - s.t) + 's'
      : s.t < spirits.unlock
        ? 'Eliminated · Choose at 5:00' + (multi.playing ? '' : ' or try a role early in practice')
        : 'Choose a new role below. This choice lasts until the match ends.'
  if (s.t < start && !s.me)
    return TEXT.hud.gnomesBuilding + Math.ceil(start - s.t) + 's. ' + (multi.playing ? '' : btn('skip', 'Start hunt'))
  if (board.skill === 'Jump') return 'Left-click open ground within ' + jump.range + ' tiles · Right-click to cancel'
  if (board.skill === 'Attack') return TEXT.hud.attackMoveHint
  if (board.skill === 'Snare') return TEXT.hud.snareHint
  if (board.skill === 'Hex') return TEXT.hud.hexHint
  if (board.build || board.skill === 'Barrier')
    return (
      (board.build || board.skill) +
      ' · <span style="color:#8ed3ff">Blue · Open</span> &nbsp; <span style="color:#ff9792">Red · Blocked</span> &nbsp; Right-click to cancel'
    )
  if (board.preview) return TEXT.hud.aimHint(board.skill, board.preview.target, board.preview.range)
  if (s.riding && !cartSelected()) return btn('cart:exit', 'Leave cart') + ' You are riding in a cart.'
  return ''
}
