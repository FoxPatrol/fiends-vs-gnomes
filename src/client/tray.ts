import { portrait } from './art.ts'
import { GLYPHS, HEART, ARROW, STATS } from './glyphs.ts'
import { crystalIcon, goldIcon, img, itemIcon, logo } from './icons.ts'
import { modelName } from './models.ts'
import { escapeName } from './rooms.ts'
import { short } from './figures.ts'
import { price as coins } from './format.ts'
import { ui } from './state.ts'
import { dockCells, dockHealth, view, type Cell, type DockCells, type Key, type Stat, type View } from './views.ts'
import { itemSlots, type Item, type OwnedItem } from '../shared/balance.ts'
import type { Kind } from '../shared/model.ts'
import { nameOf, TEXT } from '../shared/text.ts'
import { ARROW_VIEW, BAG_KEYS, GLYPH_VIEW, MARK_VIEW, PERCENT } from './consts.ts'

// The tray (what is open) and the dock (the role's buttons), as HTML. Data comes from views.ts; this file draws it.
const ROWS: Record<View['cols'], string[]> = { 4: ['QWER', 'ASDF'], 5: ['QWERT', 'ASDFG'] }
const DOCK_KEYS: (keyof DockCells)[] = ['B', 'Z', 'X', 'C', 'V']
const LOCK =
  '<path fill="currentColor" d="M2 6h9v7H2z"/><path fill="none" stroke="currentColor" stroke-width="1.8" d="M4 6V4.2a2.5 2.5 0 015 0V6"/>'
const TICK = '<path fill="none" stroke="currentColor" stroke-width="2" d="M2.5 6.8l2.6 2.6 5.4-6"/>'

const svg = (box: string, body: string) => '<svg viewBox="' + box + '" aria-hidden="true">' + body + '</svg>'
const MARK = { lock: svg(MARK_VIEW, LOCK), done: svg(MARK_VIEW, TICK) }
const cls = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

// Icon spec from views.ts (glyph:, spell:, unit:, item:, img:, logo:) to markup.
function icon(spec: string) {
  const [kind, name, level, look] = spec.split(':')
  if (kind === 'spell') return img('spell-' + name.toLowerCase().replaceAll(' ', '-') + '.png', 'spell')
  if (kind === 'glyph')
    return '<i class="gl" style="background:' + GLYPHS[name][0] + '">' + svg(GLYPH_VIEW, GLYPHS[name][1]) + '</i>'
  if (kind === 'unit') return img('unit-' + modelName({ kind: name as Kind, level: +level, look: 0 }) + '.png', 'ic')
  if (kind === 'item') return itemIcon({ name, level: +level } as Item)
  if (kind === 'logo') return name === 'Fiend' ? portrait() : logo(name, +level, +look)
  return img(name, 'ic')
}

const tip = (name: string, hint?: string) =>
  '<span class="tip"><strong>' + escapeName(name) + '</strong>' + (hint ? '<span>' + hint + '</span>' : '') + '</span>'

// Hit points as a bar with its text. Without numbers the bar keeps its place, empty.
function bar(hp?: number, max?: number, enemy = false, text = hp + ' / ' + max) {
  if (hp === undefined) return '<span class="hb nil"></span>'
  const width = max ? Math.round((hp / max) * PERCENT) : 0
  return (
    '<span class="' +
    cls('hb', enemy && 'en') +
    '"><i style="width:' +
    width +
    '%"></i><span>' +
    text +
    '</span></span>'
  )
}

// Price in gold and crystal, in short form; two lines when both are asked for. A part you can't pay is marked.
function price(cost: { g: number; c: number }) {
  const part = (n: number, have: number, coin: string) =>
    n && '<i' + (have < n ? ' class="lack"' : '') + '>' + short(n) + coin + '</i>'
  const parts = [part(cost.g, ui.s.gold, goldIcon), part(cost.c, ui.s.crystal, crystalIcon)].filter(Boolean)
  return '<b class="' + cls(parts.length > 1 && 'two') + '">' + parts.join('') + '</b>'
}

function strip(c: Cell) {
  if (c.mark) return '<b>' + MARK[c.mark] + '</b>'
  if (c.cost) return price(c.cost)
  return c.text ? '<b>' + c.text + '</b>' : ''
}

// Empty slot: the key stays, faint. In sell mode the grid loses its keys.
const empty = (key: string, quiet: boolean) =>
  '<span class="sw"><span class="sl no">' + (quiet ? '' : '<kbd>' + key + '</kbd>') + '</span></span>'

function stat(s: Stat) {
  const body =
    s.stat === 'aura'
      ? img('spell-aura.png', 'coin')
      : s.stat === 'gold'
        ? goldIcon
        : s.stat === 'crystal'
          ? crystalIcon
          : svg(GLYPH_VIEW, STATS[s.stat])
  return (
    '<span class="sw"><span class="st" aria-label="' +
    escapeName(s.name) +
    '">' +
    body +
    '<b>' +
    s.text +
    '</b></span>' +
    tip(s.name) +
    '</span>'
  )
}

// A button. In sell mode the grid is quiet and has no keys, but a click still works.
function cell(c: Cell, key: string, quiet: boolean) {
  const button = cls(
    'sl',
    c.state === 'off' && 'off',
    c.state === 'poor' && 'poor',
    c.state === 'confirm' && 'cf',
    c.state === 'quiet' && 'quiet',
    c.hot && 'hot',
  )
  const act = c.act ? ' data-act="' + c.act + '"' : ''
  const cool = c.cool
    ? '<span class="cd" style="background:conic-gradient(#0000 ' +
      Math.round((1 - c.cool.left / c.cool.total) * PERCENT) +
      '%,#0b0704d9 0)">' +
      c.cool.left +
      '</span>'
    : ''
  const badge = c.badge ? '<em' + (c.times ? ' class="x10"' : '') + '>' + c.badge + '</em>' : ''
  return (
    '<span class="sw"><button class="' +
    button +
    '"' +
    act +
    ' aria-label="' +
    escapeName(c.name) +
    ' (' +
    key +
    ')">' +
    (quiet ? '' : '<kbd>' + key + '</kbd>') +
    icon(c.icon) +
    cool +
    badge +
    strip(c) +
    '</button>' +
    tip(c.name, c.hint) +
    '</span>'
  )
}

function slot(key: string, c: Cell | Stat | undefined, quiet: boolean) {
  if (!c) return empty(key, quiet)
  return 'stat' in c ? stat(c) : cell(c, key, quiet)
}

// The crystal button under the bag: one line, with the key T.
function crystal(c?: Cell) {
  if (!c) return '<i class="tc nil"></i>'
  return (
    '<span class="sw"><button class="' +
    cls('tc', c.times && 'x10', c.state === 'poor' && 'poor') +
    '" data-act="' +
    c.act +
    '" aria-label="' +
    escapeName(c.name) +
    ' (T)"><kbd>T</kbd><b>' +
    c.badge +
    crystalIcon +
    '</b>' +
    price(c.cost!) +
    '</button>' +
    tip(c.name, c.hint) +
    '</span>'
  )
}

const itemName = (item: Item) => nameOf(item.name) + ' ' + item.level
const itemBody = (item: Item) => itemIcon(item) + '<em>' + item.level + '</em>'

// Six bag slots. A click sells an item of your own bag, not of an allied Hound's. While selling, Q W E / A S D do too.
function bag(v: View) {
  const own = v.bag === ui.s.items
  const slots = BAG_KEYS.split('').map((key, i) => {
    const item = v.bag!.find((b) => b.slot === i)
    const kbd = v.selling ? '<kbd>' + key + '</kbd>' : ''
    if (!item) return '<span class="it no">' + kbd + '</span>'
    const name = itemName(item)
    if (!own)
      return '<span class="sw"><span class="it">' + itemBody(item) + '</span>' + tip(name, item.label) + '</span>'
    const label = TEXT.tray.sellItem(name) + (v.selling ? ' (' + key + ')' : '')
    const act = 'data-act="sellItem:' + (i + 1) + '" aria-label="' + label + '"'
    return (
      '<span class="sw"><button class="it" ' +
      act +
      '>' +
      kbd +
      itemBody(item) +
      '</button>' +
      tip(name, item.label + ' · ' + TEXT.tray.sell + ' ' + coins(item)) +
      '</span>'
    )
  })
  return (
    '<div class="lf"><div class="' +
    cls('bg3', v.selling && 'red') +
    '">' +
    slots.join('') +
    '</div>' +
    crystal(v.crystal) +
    '</div>'
  )
}

function gear(items: OwnedItem[]) {
  const slots = Array.from({ length: itemSlots }, (_, i) => {
    const item = items.find((b) => b.slot === i)
    if (!item) return '<span class="gi no"></span>'
    return (
      '<span class="sw"><span class="gi">' + itemBody(item) + '</span>' + tip(itemName(item), item.label) + '</span>'
    )
  })
  return '<span class="gear">' + slots.join('') + '</span>'
}

function group(g: NonNullable<View['group']>) {
  const thumbs = g.map(
    (m) =>
      '<span class="sw"><button class="it" data-act="pick:' +
      m.id +
      '" aria-label="' +
      escapeName(m.name) +
      '">' +
      icon(m.icon) +
      '<em>' +
      m.level +
      '</em>' +
      bar(m.hp, m.max, false, '') +
      '</button>' +
      tip(m.name) +
      '</span>',
  )
  return '<div class="lf grp">' + thumbs.join('') + '</div>'
}

// Narrow in the build menu. The bar keeps its space even when empty.
function portraitBox(v: View) {
  const p = v.portrait!
  return (
    '<div class="' +
    cls('lf', v.cols === 5 && 'n') +
    '"><span class="' +
    cls('pt', p.ghost && 'zz') +
    '">' +
    icon(p.icon) +
    (p.level ? '<em>' + p.level + '</em>' : '') +
    '</span>' +
    bar(p.hp, p.max, p.enemy) +
    '</div>'
  )
}

function left(v: View) {
  if (v.bag) return bag(v)
  if (v.group) return group(v.group)
  if (v.portrait) return portraitBox(v)
  return '<div class="lf"></div>'
}

// Header: title, then the chip or the pages, Sell, Shift ×10, and the close arrow unless the tray is fixed.
function head(v: View) {
  const { pages } = v
  const middle = v.chip
    ? '<span class="chip">' + v.chip + '</span>'
    : pages
      ? '<span class="pg"><button data-act="' +
        pages.down +
        '" aria-label="' +
        TEXT.tray.previous +
        ' (1)"><kbd>1</kbd>◀</button><span>' +
        pages.label +
        '</span><button data-act="' +
        pages.up +
        '" aria-label="' +
        TEXT.tray.next +
        ' (2)">▶<kbd>2</kbd></button></span>'
      : ''
  const sell = v.sell3
    ? '<button class="' +
      cls('sell', v.selling && 'cf') +
      '" data-act="selling" aria-label="' +
      TEXT.tray.sell +
      ' (3)"><kbd>3</kbd>' +
      TEXT.tray.sell +
      '</button>'
    : ''
  const shift = v.bulk ? '<span class="' + cls('x10', ui.shift && 'lit') + '">' + TEXT.tray.shiftTen + '</span>' : ''
  const close = v.fixed
    ? '<i class="cl nil"></i>'
    : '<button class="cl" data-act="' +
      (v.back ? 'grid:' : 'cancel') +
      '" aria-label="' +
      (v.back ? TEXT.tray.back : TEXT.tray.close) +
      '">' +
      svg(ARROW_VIEW, ARROW) +
      '</button>'
  return (
    '<div class="hd"><strong>' +
    escapeName(v.title) +
    '</strong><span class="hm">' +
    middle +
    sell +
    shift +
    '</span>' +
    close +
    '</div>'
  )
}

// Two rows of keys. The second row becomes the gear row when the view has one. A note replaces the grid.
function keys(v: View) {
  if (v.note) return '<div class="note">' + v.note + '</div>'
  const selling = !!v.selling
  return ROWS[v.cols]
    .map((row, r) =>
      r === 1 && v.gearRow
        ? gear(v.gearRow)
        : row
            .split('')
            .map((k) => slot(k, v.cells[k as Key], selling))
            .join(''),
    )
    .join('')
}

// Drawn even when closed, so the dock's nodes stay in place for patch().
export function tray() {
  const v = view()
  if (!v) return '<div class="bd tr" hidden></div>'
  return (
    '<div class="bd tr">' +
    head(v) +
    '<div class="bdy">' +
    left(v) +
    '<div class="gr c' +
    v.cols +
    '">' +
    keys(v) +
    '</div></div></div>'
  )
}

// The role's buttons: health, then B Z X C V. A missing cell draws its empty slot.
export function dock() {
  const cells = dockCells()
  const h = dockHealth()
  const slots = DOCK_KEYS.map((k) => {
    const c = cells[k]
    return c ? cell(c, k, false) : empty(k, false)
  })
  return (
    '<div class="bd dk"><span class="hh">' +
    svg(GLYPH_VIEW, HEART) +
    bar(h.hp, h.max, false, h.text ?? h.hp + ' / ' + h.max) +
    '</span><span class="dl">' +
    slots.join('') +
    '</span></div>'
  )
}
