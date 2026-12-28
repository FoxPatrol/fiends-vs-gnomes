import { portrait } from './art.ts'
import { btn, time } from './format.ts'
import { logo } from './icons.ts'
import { escapeName } from './rooms.ts'
import { builder, cartSelected, dead, hero, selected, ui } from './state.ts'
import { cooldownOf, gifts, itemSlots, jump, scans, spirits, start, tiersOf } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'

function spiritChoice() {
  const { s, multi } = ui
  const wait = Math.ceil(spirits.unlock - s.t)
  if (s.respawn)
    return (
      '<div class="info"><b>' +
      s.role +
      '</b><small>Returns in ' +
      time(Math.ceil(s.respawn - s.t)) +
      '</small></div>' +
      (multi.playing ? '' : btn('speed', 'Change speed')) +
      (multi.playing ? '' : btn('again', 'Restart'))
    )
  if (multi.playing && wait > 0)
    return (
      '<div class="info"><b>Afterlife</b><small>' + TEXT.hud.chooseAfterlife(time(wait)) + '</small></div>'
    )
  const spirit = TEXT.hud.spiritLabel,
    hound = TEXT.hud.houndLabel
  return (
    '<div class="info"><b>Afterlife</b><small>' +
    (wait > 0 ? 'Unlocks in ' + time(wait) : 'Permanent choice') +
    '</small></div>' +
    btn(
      (wait > 0 ? 'practice:' : 'revive:') + 'Spirit',
      (wait > 0 ? 'Try ' : '') + spirit,
      'Hex, Veil, Surge and Haste',
      '',
      'spirit',
    ) +
    (s.hounds < spirits.maxHounds
      ? btn(
          (wait > 0 ? 'practice:' : 'revive:') + 'Hound',
          (wait > 0 ? 'Try ' : '') + hound,
          'Earn gold for damage, shop and recall',
          '',
          'hound',
        )
      : '<span>' + TEXT.game.houndSlotsFull + '</span>') +
    (multi.playing ? '' : btn('again', 'Restart'))
  )
}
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
    return (
      TEXT.hud.gnomesBuilding +
      Math.ceil(start - s.t) +
      's. ' +
      (multi.playing ? '' : btn('skip', 'Start hunt'))
    )
  if (board.skill === 'Jump')
    return 'Left-click open ground within ' + jump.range + ' tiles · Right-click to cancel'
  if (board.skill === 'Snare')
    return TEXT.hud.snareHint
  if (board.skill === 'Hex')
    return TEXT.hud.hexHint
  if (board.build || board.skill === 'Barrier')
    return (
      (board.build || board.skill) +
      ' · <span style="color:#8ed3ff">Blue · Open</span> &nbsp; <span style="color:#ff9792">Red · Blocked</span> &nbsp; Right-click to cancel'
    )
  if (board.preview) return TEXT.hud.aimHint(board.skill, board.preview.target, board.preview.range)
  if (s.riding && !cartSelected()) return btn('cart:exit', 'Leave cart') + ' You are riding in a cart.'
  return ''
}
function abilityBar() {
  const { s } = ui
  return s.spells
    .map((key, i) => {
      const left = Math.ceil((s.cooldown[key] || 0) - s.t)
      const detail =
        left > 0
          ? left + 's'
          : key === 'Fleet'
            ? 'Passive'
            : key === 'Silent Claws'
              ? s.claws + ' left'
              : key === 'Scan' && !s.items.some((item) => item.name === 'Boots' && item.level >= scans.boots)
                ? 'Boots ' + scans.boots
                : cooldownOf(s.role, key) + 's CD'
      return btn(
        'spell:' + key,
        key + '<small>' + detail + '</small>',
        TEXT.spells[key],
        'QWER'[i],
        left > 0 ? 'dim' : '',
      )
    })
    .join('')
}
export function deck() {
  const { s, board, multi, lastHero } = ui
  if (dead()) return spiritChoice()
  const a = s.role === 'Gnome' ? s.units.find((u) => u.id === s.me) ?? lastHero ?? hero() : selected()
  if (!a)
    return (
      '<div class="info"><b>' +
      (dead() ? 'Spectating' : TEXT.hud.pit) +
      '</b><small>' +
      board.w.name +
      '</small></div>' +
      btn('center', 'Centre camera', '', 'Space') +
      (multi.playing ? '' : btn('again', 'Restart'))
    )
  const b = tiersOf(a.kind)?.[a.level - 1]
  const own = a.owner === s.me
  const wait = Math.max(a.finish, a.ready) - s.t
  const info = a.demolishAt
    ? 'Removing · ' + (a.demolishAt - s.t).toFixed(1) + 's'
    : a.finish
      ? 'Upgrading · ' + Math.ceil(wait) + 's'
      : wait > 0
        ? 'Building · ' + Math.ceil(wait) + 's'
        : a.id === s.me
          ? s.order + (!s.hunter ? '' : ' · ' + s.attack + ' damage')
          : b?.rate
            ? '+' + b.rate + ' gold/s'
            : b?.dmg
              ? b.dmg + ' damage · ' + b.range + ' range'
              : b?.armor
                ? Math.round(b.armor * 100) + '% defence'
                : a.ghost
                  ? 'Last seen'
                  : own
                    ? 'Yours'
                    : multi.playing
                      ? escapeName(board.names[a.owner] ?? '')
                      : a.owner
                        ? TEXT.board.gnome(a.owner)
                        : 'Hunter'
  let html =
    '<div class="info"><b>' +
    a.kind +
    (b || a.level > 1 ? ' · ' + a.level : '') +
    '</b><div class="hp"><i style="width:' +
    (100 * a.hp) / a.max +
    '%"></i></div>' +
    Math.ceil(a.hp) +
    ' / ' +
    a.max +
    ' HP<small>' +
    info +
    '</small></div>'
  const avatar = s.hunter ? portrait() : logo(s.role, s.me)
  html += btn('center', avatar, 'Select and follow your hero', 'Space', 'avatar', board.follow === s.me)
  if (s.role === 'Spirit' && a.kind === 'Fiend' && s.fiendItems) {
    const items = s.fiendItems
    return (
      html +
      '<div class="equipment"><b>' + TEXT.hud.fiendGear +
      items.length +
      ' / ' + itemSlots + '</b><div>' +
      (items
        .map((i) => '<span>' + i.name + ' ' + i.level + ' <small>' + i.label + '</small></span>')
        .join('') || 'No items equipped') +
      '</div></div><div class="abilities">' +
      abilityBar() +
      '</div>'
    )
  }
  if (a.demolishAt) return html + '<span>Demolition in progress</span>'
  if (s.riding && s.role !== 'Gnome') return html + btn('cart:exit', 'Leave cart')
  if (s.role === 'Spirit')
    return (
      html +
      '<span class="ability-note">Aura · +10% tower damage and mining within 3 tiles</span><div class="abilities">' +
      abilityBar() +
      '</div>'
    )
  if ((s.role === 'Fiend' && a.kind === 'Hound') || (builder() && a.kind === 'Gnome' && !own)) {
    html +=
      btn('give:gold', 'Send ' + gifts.gold + 'g') + btn('give:resource', TEXT.hud.sendCrystal(s.hunter ? gifts.hunterCrystal : gifts.crystal))
  } else if (!s.hunter) {
    html += btn('build', 'Build', 'Choose a building', 'B', 'primary')
  } else
    html += btn(
      'shop',
      TEXT.hud.buy,
      TEXT.hud.buyAtPit,
      'B',
      'primary',
    )
  return html + '<div class="abilities">' + abilityBar() + '</div>'
}
