import { portrait } from './art.ts'
import { GNOME_COLORS, UNREAD_MAX, URGENT_SECONDS } from './consts.ts'
import { btn, num, rate, short, time } from './format.ts'
import { escapeName } from './rooms.ts'
import { crystalIcon, goldIcon, logo, moleIcon } from './icons.ts'
import { ui } from './state.ts'
import { moleCap, start } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'

// Top bar: resources left, the Fiend and Gnomes around the clock, options right.
export function topBar() {
  return resources() + players() + misc()
}
function resources() {
  const { s } = ui
  if (s.role === 'Spirit')
    return '<div class="board resources"><span class="role-tag">' + TEXT.hud.spiritTag + '</span></div>'
  const gnome = s.role === 'Gnome'
  const wide = gnome ? '' : ' wide'
  const mine = (kind: string) => s.units.filter((a) => a.owner === s.me && a.kind === kind)
  const count = mine('Mole').length
  const cap = moleCap(mine('Granary').filter((a) => a.ready <= s.t).length)
  return (
    '<div class="board resources">' +
    '<div class="cell gold-cell' +
    wide +
    '" title="' +
    TEXT.hud.goldTip(num(s.gold)) +
    '">' +
    goldIcon +
    '<b>' +
    short(s.gold) +
    '</b><em>' +
    TEXT.hud.perSecond(rate(s.income)) +
    '</em></div>' +
    '<div class="cell crystal-cell' +
    wide +
    '" title="' +
    TEXT.hud.crystalTip(num(s.crystal)) +
    '">' +
    crystalIcon +
    '<b>' +
    short(s.crystal) +
    '</b><em>' +
    TEXT.hud.perSecond(rate(s.mining)) +
    '</em></div>' +
    (gnome
      ? '<div class="cell mole-cell" title="' +
        TEXT.hud.molesTip(num(count), num(cap)) +
        '">' +
        moleIcon +
        '<b>' +
        count +
        '<i>/' +
        cap +
        '</i></b></div>'
      : '') +
    '</div>'
  )
}
function players() {
  const { s } = ui
  const seats = Array.from({ length: s.stats.length - 1 }, (_, k) => k + 1)
  // Odd seats sit right of the clock, even seats left. Each side grows outward from the clock.
  const left = seats.filter((i) => i % 2 === 0).reverse()
  const right = seats.filter((i) => i % 2 === 1)
  return (
    '<div class="board players"><div class="half left">' +
    medal() +
    left.map((i) => face(i)).join('') +
    '</div>' +
    clock() +
    '<div class="half">' +
    right.map((i) => face(i)).join('') +
    '</div></div>'
  )
}
function medal() {
  const { s, board } = ui
  const cls = (s.t < start ? ' asleep' : '') + (s.me === 0 ? ' me' : '') + (s.stats[0].left ? ' left-game' : '')
  return btn('follow:0', portrait(), TEXT.game.fiend, '', 'medal' + cls, board.follow === 0)
}
function face(i: number) {
  const { s, board, multi } = ui
  const stat = s.stats[i]
  const name = multi.playing ? board.names[i] : stat.name
  const state =
    i === s.me
      ? TEXT.hud.faceState.you
      : stat.left
        ? TEXT.hud.faceState.left
        : stat.waiting
          ? TEXT.hud.faceState.waiting
          : stat.role === 'Spirit'
            ? TEXT.hud.faceState.spirit
            : stat.role === 'Hound'
              ? TEXT.hud.faceState.hound
              : ''
  const cls = (i === s.me ? ' me' : '') + (stat.left ? ' left-game' : stat.waiting ? ' waiting' : '')
  const title = escapeName(TEXT.hud.face(name, state)).replaceAll('"', '&quot;')
  return (
    '<span class="top-seat" style="--c:' +
    GNOME_COLORS[i - 1] +
    '">' +
    btn('follow:' + i, logo(stat.role, i, stat.look), title, '', 'face' + cls, board.follow === i) +
    '</span>'
  )
}
function clock() {
  const { s, multi } = ui
  const solo = !multi.playing
  const head = s.t < start
  const wait = start - s.t
  const phase = s.botsPaused
    ? TEXT.hud.botsIdle
    : head
      ? TEXT.hud.headStart
      : s.practice
        ? TEXT.hud.practice
        : TEXT.hud.hunt
  return (
    '<div class="clock' +
    (head && wait <= URGENT_SECONDS ? ' urgent' : '') +
    (solo ? ' solo' : '') +
    '">' +
    (solo ? btn('pause', s.speed ? 'Ⅱ' : '▶', TEXT.hud.pauseTip) : '') +
    '<div><small>' +
    phase +
    '</small><b>' +
    time(head ? Math.ceil(wait) : s.t).replace(/\d/g, '<i>$&</i>') +
    '</b></div>' +
    (solo ? btn('speed', (s.speed || ui.previousSpeed) + '×', TEXT.hud.speedTip) : '') +
    '<i class="drain" style="width:' +
    (head ? (wait / start) * 100 : 0) +
    '%"></i>' +
    '</div>'
  )
}
function misc() {
  const { multi } = ui
  const unread = multi.unread
  return (
    '<div class="board options">' +
    (multi.playing
      ? btn(
          'chat',
          '<svg viewBox="0 0 24 24"><path d="M3 4h18v12h-9l-5 5v-5H3z"/></svg>' +
            (unread ? '<i class="dot">' + (unread > UNREAD_MAX ? UNREAD_MAX + '+' : unread) + '</i>' : ''),
          TEXT.hud.chatTip,
          '',
          unread ? 'unread' : '',
        )
      : '') +
    btn('help', '?', TEXT.hud.helpTip) +
    btn(
      'menu',
      '<svg viewBox="0 0 24 24"><path d="M3 5h18v3H3zM3 10.5h18v3H3zM3 16h18v3H3z"/></svg>',
      TEXT.hud.menuTip,
    ) +
    '</div>'
  )
}
