import { finale } from './finale.ts'
import { dialog, el } from './dom.ts'
import { btn, num, time } from './format.ts'
import { line } from './glyphs.ts'
import { goldIcon, img, logo } from './icons.ts'
import { send } from './connection.ts'
import { builder, dead, ui } from './state.ts'
import { musicVolume, play, setMusic, setVolume, volume } from './sound.ts'
import { escapeName } from './rooms.ts'
import { spirits, start } from '../shared/balance.ts'
import { TEXT } from '../shared/text.ts'

export function help() {
  const { s, multi } = ui
  if (!multi.playing && s && !s.winner && s.speed) {
    ui.previousSpeed = s.speed
    send('speed', { value: 0 })
    ui.openHelp = true
  }
  dialog.innerHTML =
    TEXT.help.gnome1 +
    TEXT.help.findPlot +
    TEXT.help.gnome2 +
    TEXT.help.gnome3 +
    TEXT.help.fiend +
    TEXT.help.roles +
    TEXT.help.carts +
    TEXT.help.controls +
    TEXT.help.end +
    TEXT.help.credits +
    btn('close', 'Got it', '', '', 'gold')
  dialog.showModal()
}
dialog.onclose = () => {
  if (ui.openHelp) {
    send('speed', { value: ui.previousSpeed })
    ui.openHelp = false
  }
}
dialog.oncancel = (e) => {
  if (ui.s?.winner) e.preventDefault()
}
export function result() {
  const { s, board, multi } = ui
  const fiendWon = s.winner === 'Fiend'
  const head = (icon: string, name: string) =>
    '<th title="' + name + '" aria-label="' + name + '">' + line(icon) + '</th>'
  dialog.innerHTML =
    '<div class="result"><div class="podium" aria-hidden="true">' +
    '<div class="party' +
    (fiendWon ? ' lost' : '') +
    '">' +
    s.stats
      .slice(1)
      .map(() => img('menu-gnome.png', 'gnome'))
      .join('') +
    '</div>' +
    img('menu-fiend.png', 'fiend' + (fiendWon ? '' : ' lost')) +
    '</div><section><h2>' +
    (fiendWon === s.hunter ? TEXT.result.victory : TEXT.result.defeat) +
    '</h2><div class="fact">' +
    line('clock') +
    time(s.t) +
    '</div><table><tr><th></th>' +
    head('clock', TEXT.result.survived) +
    head('sword', TEXT.result.damage) +
    '<th title="' +
    TEXT.result.gold +
    '" aria-label="' +
    TEXT.result.gold +
    '">' +
    goldIcon +
    '</th></tr>' +
    s.stats
      .map(
        (r, i) =>
          '<tr' +
          (i === s.me ? ' class="you"' : '') +
          '><td><span>' +
          (i ? logo('Gnome', i) : img('logo-fiend.png', 'logo')) +
          '<b>' +
          (multi.playing ? escapeName(board.names[i]) : r.name) +
          '</b></span></td><td>' +
          time(Math.max(0, (r.death || s.t) - (i ? 0 : start))) +
          '</td><td>' +
          num(r.damage) +
          '</td><td>' +
          num(r.earned) +
          '</td></tr>',
      )
      .join('') +
    '</table><div class="row">' +
    (multi.playing
      ? multi.host
        ? btn('lobby', line('friends') + TEXT.result.toLobby, '', '', 'gold')
        : '<span>' + TEXT.result.waitHost + '</span>'
      : btn('again', line('again') + TEXT.result.again, '', '', 'gold')) +
    btn('leave', line('exit') + TEXT.result.leave) +
    '</div></section></div>'
  dialog.showModal()
  finale(dialog.querySelector('.podium')!, fiendWon, s.stats.length - 1).catch((error) =>
    console.warn('Using still results', error),
  )
}
function soundSlider() {
  return (
    '<label class="sound-control">Effects <input id="volume" type="range" min="0" max="100" value="' +
    volume() +
    '"><span id="level">' +
    volume() +
    '%</span></label><label class="sound-control">Music <input id="music" type="range" min="0" max="100" value="' +
    musicVolume() +
    '"><span id="music-level">' +
    musicVolume() +
    '%</span></label>'
  )
}
function showMenu() {
  dialog.showModal()
  const slider = el('volume') as HTMLInputElement
  slider.oninput = () => {
    setVolume(+slider.value)
    el('level').textContent = slider.value + '%'
  }
  slider.onchange = () => play('gold', 0)
  const music = el('music') as HTMLInputElement
  music.oninput = () => {
    setMusic(+music.value)
    el('music-level').textContent = music.value + '%'
  }
}
export function showParty() {
  const { s, board, multi } = ui
  const room = multi.info!
  dialog.innerHTML =
    '<h2>Room ' +
    room.code +
    '</h2><p>' +
    board.w.name +
    ' · The match keeps running while the menu is open.</p>' +
    '<table><tr><th>Player</th><th>Role</th><th>Status</th></tr>' +
    room.roster
      .map((name, i) => {
        const member = room.players.find((p) => p.seat === i)
        const status = !member
          ? 'Bot'
          : member.bot
            ? 'Bot covering'
            : !member.online
              ? 'Offline'
              : member.id === room.host
                ? 'Host'
                : 'Online'
        return (
          '<tr><td>' +
          escapeName(name) +
          (i === s.me ? ' (you)' : '') +
          '</td><td>' +
          s.stats[i].name +
          '</td><td>' +
          status +
          '</td></tr>'
        )
      })
      .join('') +
    '</table>' +
    soundSlider() +
    '<p>Leaving gives your seat to a bot permanently. Refresh to reconnect and keep your seat.</p><div class="row">' +
    btn('close', 'Resume') +
    btn('leave', 'Leave room') +
    '</div>'
  showMenu()
}
// The solo menu: practice tools for a match you play alone.
export function showSolo() {
  const { s, board, multi } = ui
  if (s.speed) {
    ui.previousSpeed = s.speed
    send('speed', { value: 0 })
    ui.openHelp = true
  }
  dialog.innerHTML =
    '<h2>' +
    board.w.name +
    '</h2><h3>Solo testing</h3><p>Try upgrades or stop bot orders while you build. Towers and income stay active. Restart to reset.</p><div class="row">' +
    btn('practice:bots', s.botsPaused ? 'Activate bots' : 'Idle bots') +
    (s.role === 'Spirit'
      ? ''
      : btn('practice:funds', TEXT.hud.funds('1,000', s.hunter ? '1' : '100')) +
        btn('practice:rich', TEXT.hud.funds('10M', s.hunter ? '512' : '3M'))) +
    '</div>' +
    (s.role === 'Gnome'
      ? '<div class="row">' +
        (builder() ? btn('practice:cart', 'Try cart') : '') +
        (s.remaining > 1 || dead()
          ? btn('practice:Spirit', TEXT.hud.trySpirit) +
            (s.hounds < spirits.maxHounds ? btn('practice:Hound', TEXT.hud.tryHound) : '')
          : '') +
        '</div>' +
        '<p>' +
        TEXT.hud.retireGnome +
        '</p>'
      : '') +
    soundSlider() +
    '<p>Restarting or leaving ends this match.</p><div class="row">' +
    btn('close', 'Resume') +
    (multi.playing ? '' : btn('again', 'Restart')) +
    btn('leave', 'Back to setup') +
    '</div>'
  showMenu()
}
