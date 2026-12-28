import { num } from './figures.ts'
import { crystalIcon, goldIcon } from './icons.ts'

export { num, rate, short, time } from './figures.ts'
export const price = (cost: { g: number; c: number }) =>
  [cost.g ? num(cost.g) + goldIcon : '', cost.c ? num(cost.c) + crystalIcon : ''].filter(Boolean).join(' + ') || 'Free'
export function btn(id: string, label: string, hint = '', key = '', cls = '', pressed?: boolean) {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    id +
    '" title="' +
    hint +
    '"' +
    (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') +
    '>' +
    (key ? '<kbd>' + key + '</kbd>' : '') +
    label +
    '</button>'
  )
}
