import type { Item } from '../shared/balance.ts'
import type { Entity } from '../shared/model.ts'
import { HOUND_MODELS, LEVELS_PER_FORM } from './consts.ts'
import { modelName } from './models.ts'

const urls = import.meta.glob<string>('./icons/*', { query: '?url', import: 'default', eager: true })
export const img = (file: string, cls: string, alt = '') =>
  '<img class="' + cls + '" src="' + urls['./icons/' + file] + '" alt="' + alt + '">'

export const spellBadges = Object.fromEntries(
  Object.entries(urls)
    .filter(([file]) => file.includes('/spell-'))
    .map(([file, src]) => [file.slice('./icons/spell-'.length, -4), Object.assign(new Image(), { src })]),
)
export const goldIcon = img('gold.svg', 'coin', 'gold')
export const crystalIcon = img('crystal.svg', 'coin', 'crystal')
export const moleIcon = img('mole.svg', 'coin', 'Moles')
// A Gnome's logo in her seat's color; a Spirit or Hound gets its own logo.
export const logo = (role: string, seat: number, look = 0) =>
  img('logo-' + (role === 'Hound' ? HOUND_MODELS[look] : role.toLowerCase() + '-' + seat) + '.png', 'logo')
// A unit's logo in the selected group: characters get their seat's logo, anything else its model's picture.
export const unitIcon = (a: Entity) =>
  a.kind === 'Gnome' || a.kind === 'Spirit' || a.kind === 'Hound'
    ? logo(a.kind, a.owner, a.look)
    : img('unit-' + modelName(a) + '.png', 'unit-icon')
// Loaded up front, so a new role's logo never flashes blank.
export const logoImages = Object.entries(urls)
  .filter(([file]) => file.includes('/logo-'))
  .map(([, url]) => Object.assign(new Image(), { src: url }))
// Drawn from the worn models by tools/item-icons.ts, one for each form.
export const itemIcon = (item: Item) =>
  img(
    (item.name === 'Cloak' ? 'effigy' : item.name.toLowerCase()) +
      '-' +
      Math.ceil(item.level / LEVELS_PER_FORM) +
      '.png',
    'item-icon',
  )
