import type { Item } from '../shared/balance.ts'
import { LEVELS_PER_FORM } from './consts.ts'

const urls = import.meta.glob<string>('./icons/*', { query: '?url', import: 'default', eager: true })
const img = (file: string, cls: string, alt = '') =>
  '<img class="' + cls + '" src="' + urls['./icons/' + file] + '" alt="' + alt + '">'

export const goldIcon = img('gold.svg', 'coin', 'gold')
export const crystalIcon = img('crystal.svg', 'coin', 'crystal')
// Drawn from the worn models by tools/item-icons.mjs, one for each form.
export const itemIcon = (item: Item) =>
  img(item.name.toLowerCase() + '-' + Math.ceil(item.level / LEVELS_PER_FORM) + '.png', 'item-icon')
