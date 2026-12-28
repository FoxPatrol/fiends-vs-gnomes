import { btn, num, price } from './format.ts'
import { crystalIcon, goldIcon, itemIcon } from './icons.ts'
import { hero, selected, ui } from './state.ts'
import { buildReach, buildings, carts, crystalPrice, descriptions, gear, itemSlots, market, moles, swords, tradePrice, type BuildingKind } from '../shared/balance.ts'
import { inside, mid } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'

export const plans: BuildingKind[] = [
  'Mint',
  'Wall',
  'Tower',
  'Market',
  'Burrow',
  'Hall',
  'Library',
  'Lantern',
  'Granary',
  'Shaft',
]
export const hotkeys = 'hwtmdalngs'
export function popup() {
  const { s, board, panel, shopTier } = ui
  let body = '',
    title = ''
  const levels = (total: number) =>
    '<div class="row">' +
    btn('tier:-1', '−') +
    '<b>Tier ' +
    shopTier +
    ' / ' +
    total +
    '</b>' +
    btn('tier:1', '+') +
    '</div>'
  if (panel === 'build') {
    title = 'Build structures'
    body =
      '<div class="grid">' +
      plans
        .map((k, i) =>
          btn(
            k === 'Shaft' ? 'shafts' : 'place:' + k,
            k + '<small>' + price(buildings[k][0]) + '</small>',
            descriptions[k],
            hotkeys[i].toUpperCase(),
          ),
        )
        .join('') +
      '</div><p>' + TEXT.build.hint(buildReach) + '</p>'
  } else if (panel === 'shafts') {
    title = 'Deep Shafts · ' + s.builders + ' builders'
    body =
      '<div class="grid">' +
      buildings.Shaft.map((b, i) =>
        btn(
          'shaft:' + (i + 1),
          '+' + b.rate + ' g/s<small>' + price(b) + ' · ' + b.size + '×' + b.size + '</small>',
        ),
      ).join('') +
      '</div>'
  } else if (panel === 'shop') {
    title = TEXT.hud.pitShop(s.items.length + '/' + itemSlots)
    body =
      '<p>' +
      (hero() && inside(mid(hero()!), board.w.pit)
        ? TEXT.hud.sellRefund
        : TEXT.hud.returnPit) +
      '</p>' +
      levels(14) +
      '<div class="grid shop-grid">' +
      Object.entries(gear)
        .map(([k, line]) => {
          const item = line[shopTier - 1]
          // Keep the cell, so every tier page has the same size.
          if (!item) return '<span></span>'
          return btn(
            'buy:' + k,
            itemIcon(item) + k + '<small>' + price(item) + '</small><small>' + item.label + '</small>',
            item.label,
          )
        })
        .join('') +
      btn('crystal', crystalIcon + TEXT.hud.crystal('1') + '<small>' + price(crystalPrice) + '</small>') +
      '</div><h3>Inventory</h3><div class="grid shop-grid owned">' +
      s.items
        .map((item, i) =>
          btn(
            'sellItem:' + (i + 1),
            itemIcon(item) + item.name + ' ' + item.level + '<small>Sell · ' + price(item) + '</small>',
            item.label,
          ),
        )
        .join('') +
      ('<button disabled>' + TEXT.hud.emptySlot + '</button>').repeat(
        itemSlots - s.items.length,
      ) +
      '</div>'
  } else if (panel === 'manage') {
    const a = selected()
    if (!a || !['Market', 'Burrow', 'Hall'].includes(a.kind)) return ''
    title = a.kind
    if (a.kind === 'Market') {
      const lot = tradePrice(s.price, 1), bulk = tradePrice(s.price, market.bulk), bulkCrystal = market.bulk * market.lot
      body =
        '<div class="row">' +
        btn('trade:buy', 'Buy ' + market.lot + ' crystal · ' + lot.buy + goldIcon) +
        btn('trade:sell', 'Sell ' + market.lot + ' crystal · ' + lot.sell + goldIcon) +
        '</div>' +
        '<div class="row">' +
        btn('bulk:buy', 'Buy ' + bulkCrystal + ' · ' + num(bulk.buy) + goldIcon) +
        btn('bulk:sell', 'Sell ' + bulkCrystal + ' · ' + num(bulk.sell) + goldIcon) +
        '</div>'
    } else {
      const burrow = a.kind === 'Burrow',
        line = burrow ? moles : swords,
        b = line[shopTier - 1] ?? line[0]
      body =
        levels(line.length) +
        '<div class="row">' +
        btn(
          'train:' + (burrow ? 'Mole' : 'Sellsword'),
          burrow
            ? TEXT.hud.mole + ' · ' + price(b) + '<small>' + b.rate + ' crystal/s</small>'
            : 'Sellsword · ' + price(b) + '<small>' + b.dmg + ' damage · ' + b.range + ' range</small>',
        ) +
        (burrow
          ? btn('train:Builder', 'Shaft builder · 1' + crystalIcon + '<small>5s · ' + s.builders + ' ready</small>') +
            btn('shafts', 'Dig shaft')
          : '') +
        '</div>' +
        (burrow
          ? '<h3>Transport</h3><div class="grid">' +
            carts
              .map((spec, i) =>
                btn(
                  'cartTrain:' + (i + 1),
                  spec.seats + ' seats<small>' + price(spec) + ' · ' + num(spec.hp) + ' HP</small>',
                  'One cart per size',
                ),
              )
              .join('') +
            '</div>'
          : '')
    }
  } else return ''
  return '<div class="row"><h2>' + title + '</h2>' + btn('cancel', '×', 'Close', 'Esc') + '</div>' + body
}
