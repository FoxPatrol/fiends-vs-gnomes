import { btn, num, price } from './format.ts'
import { itemIcon, unitIcon } from './icons.ts'
import { builder, dead, grouped, nextLevel, ownBuildings, ui } from './state.ts'
import { carts, gifts, itemSlots, jump, swords, tiersOf } from '../shared/balance.ts'
import { hunter, type Entity } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'

function groupPanel(group: Entity[]) {
  const own = dead() ? [] : ownBuildings(),
    next = own.flatMap((a) => nextLevel(a) ?? [])
  const total = { g: next.reduce((sum, b) => sum + b.g, 0), c: next.reduce((sum, b) => sum + b.c, 0) }
  const button = (id: string, label: string, shown: boolean) =>
    '<button data-act="' + id + '"' + (shown ? '' : ' class="absent" disabled') + '>' + label + '</button>'
  return (
    '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' +
    TEXT.hud.selected(group.length) +
    '</h2><div class="group">' +
    group
      .map((a) =>
        btn(
          'pick:' + a.id,
          unitIcon(a) +
            '<small>' +
            a.level +
            '</small><span class="hp"><i style="width:' +
            (100 * a.hp) / a.max +
            '%"></i></span>',
          TEXT.hud.groupTip(a.kind, a.level),
        ),
      )
      .join('') +
    '</div>' +
    button('upgrade', TEXT.hud.upgradeAll(price(total)), !!next.length) +
    button('sell', TEXT.hud.sellAll(own.length), !!own.length)
  )
}
export function inspection() {
  const { s, board, inspectionOpen, inspectedTile, lastHero } = ui
  if (!inspectionOpen) return ''
  const group = grouped()
  if (!inspectedTile && group.length > 1) return groupPanel(group)
  const a = inspectedTile
    ? undefined
    : (s.units.find((u) => u.id === board.selected) ?? (board.selected === s.me ? lastHero : undefined))
  if (a) {
    const b = tiersOf(a.kind)?.[Math.max(0, a.level - 1)]
    const details: string[] = []
    details.push('Health', Math.ceil(a.hp) + ' / ' + a.max + ' HP')
    if (a.armor !== undefined) details.push('Armour', Math.round(a.armor * 100) + '%')
    else if (b?.armor !== undefined) details.push('Armour', Math.round(b.armor * 100) + '%')
    if (a.kind !== 'Fiend') {
      if (a.attackDamage !== undefined) details.push('Damage', num(a.attackDamage) + ' per hit')
      else if (b?.dmg) details.push('Damage', num(b.dmg) + ' per hit')
      if (a.attackRate !== undefined && a.attackRate) details.push('Attack rate', a.attackRate.toFixed(2) + ' /s')
    }
    if (b?.range) details.push('Range', b.range + ' tiles')
    if (a.moveSpeed !== undefined) details.push('Move speed', a.moveSpeed.toFixed(2) + ' tiles/s')
    if (a.regenRate !== undefined) details.push('Regeneration', '+' + num(a.regenRate) + ' HP/s')
    if (a.kind === 'Sellsword') details.push('Range', swords[Math.max(0, a.level - 1)].range + ' tiles')
    const incomeRate = a.incomeRate ?? (b?.rate || undefined)
    if (incomeRate !== undefined)
      details.push(
        a.kind === 'Mint' || a.kind === 'Shaft' ? 'Income' : a.kind === 'Mole' ? 'Mining' : 'Rate',
        '+' + num(incomeRate) + (a.kind === 'Mole' ? ' crystal/s' : ' gold/s'),
      )
    if (a.kind === 'Mint' && a.incomePenalty)
      details.push('Crowding', '−' + Math.round(a.incomePenalty * 100) + '% income')
    if (a.kind === 'Fiend') {
      details.push(
        'Attack',
        num(a.attackDamage ?? s.attack) + ' damage' + (a.attackRate ? ' · ' + a.attackRate.toFixed(2) + '/s' : ''),
      )
    }
    const owner = a.owner === s.me ? 'Yours' : hunter(a) === s.hunter ? 'Ally' : 'Enemy'
    let html =
      '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' +
      a.kind +
      (b || a.level > 1 ? ' · ' + a.level : '') +
      '</h2><p class="inspect-owner">' +
      owner +
      (a.ghost ? ' · Last seen' : '') +
      '</p><dl>'
    for (let i = 0; i < details.length; i += 2) html += '<dt>' + details[i] + '</dt><dd>' + details[i + 1] + '</dd>'
    html += '</dl>'
    if (a.owner === s.me && !dead()) {
      const next = tiersOf(a.kind)?.[a.level]
      if (next) html += btn('upgrade', 'Upgrade · ' + price(next))
      if (b && a.kind !== 'Gnome') html += btn('repair', 'Repair') + btn('sell', 'Sell')
      if (['Market', 'Burrow', 'Hall'].includes(a.kind)) html += btn('manage', a.kind === 'Market' ? 'Trade' : 'Train')
    }
    if (a.kind === 'Cart' && s.role === 'Gnome' && !dead()) {
      const seats = carts[a.level - 1].seats,
        used = a.passengers?.length ?? 0,
        wait = Math.ceil((a.jumpAt ?? 0) - s.t)
      html += '<p>' + used + ' / ' + seats + ' seats</p>'
      html += s.riding === a.id ? btn('cart:exit', 'Leave cart') : btn('cart:board', 'Board')
      if (a.owner === s.me)
        html +=
          btn('cart:load', 'Load nearby') +
          btn('cart:unload', 'Unload all') +
          btn('jump', 'Jump · ' + (wait > 0 ? wait + 's' : jump.range + ' tiles')) +
          btn('cart:stop', 'Stop')
    }
    if ((s.role === 'Fiend' && a.kind === 'Hound') || (builder() && a.kind === 'Gnome' && a.owner !== s.me))
      html +=
        btn('give:gold', 'Send ' + gifts.gold + 'g') +
        btn('give:resource', TEXT.hud.sendCrystal(s.hunter ? gifts.hunterCrystal : gifts.crystal))
    const gearItems =
      a.kind === 'Hound'
        ? (a.items ?? [])
        : a.kind === 'Fiend'
          ? a.id === s.me && s.hunter
            ? s.items
            : (s.fiendItems ?? [])
          : []
    return (
      html +
      (hunter(a)
        ? '<div class="inspect-items"><b>Equipment · ' +
          gearItems.length +
          ' / ' +
          itemSlots +
          '</b>' +
          gearItems
            .map((item) => '<span>' + itemIcon(item) + item.name + ' ' + item.level + ' · ' + item.label + '</span>')
            .join('') +
          ('<span>' + TEXT.hud.emptySlot + '</span>').repeat(itemSlots - gearItems.length) +
          '</div>'
        : '')
    )
  }
  if (inspectedTile) {
    const kind = board.w.rows[inspectedTile.y]?.[inspectedTile.x]
    if (kind === '$' || kind === '*') {
      const rich = kind === '$'
      return (
        '<div class="inspect-head"><span class="label">Inspection</span><button data-act="inspect:close" aria-label="Close inspection">×</button></div><h2>' +
        (rich ? 'Yellow crystal seam' : 'Blue crystal seam') +
        '</h2><p>' +
        (rich ? TEXT.hud.richSeam : TEXT.hud.seam) +
        '</p>'
      )
    }
  }
  return ''
}
