import { line } from './glyphs.ts'
import { img } from './icons.ts'
import { mapPlayers, maps, spells, type SpellKey } from '../shared/balance.ts'
import { difficulties, type Difficulty } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'

const FIEND_ABILITIES: SpellKey[] = ['Recall', 'Prowl', 'Silent Claws', 'Scan']

// A row of buttons of which one is chosen. A marker slides to it.
export type Option = { value: string; label: string; html: string }
export function pick(id: string, options: Option[], choose: (value: string) => void) {
  const group = document.getElementById(id)!
  const marker = document.createElement('i')
  marker.className = 'marker'
  group.classList.add('pick')
  group.setAttribute('role', 'group')
  group.replaceChildren(
    marker,
    ...options.map((o) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.value = o.value
      b.setAttribute('aria-label', o.label)
      b.setAttribute('aria-pressed', 'false')
      b.innerHTML = o.html
      b.onclick = () => choose(o.value)
      return b
    }),
  )
  // A hidden group measures 0, so the next placing after it shows again jumps instead of sliding.
  let placed = false
  const place = () => {
    const chosen = group.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!group.offsetWidth) placed = false
    else if (chosen) {
      marker.style.transition = placed ? '' : 'none'
      marker.style.left = chosen.offsetLeft + 'px'
      marker.style.top = chosen.offsetTop + 'px'
      marker.style.width = chosen.offsetWidth + 'px'
      marker.style.height = chosen.offsetHeight + 'px'
      placed = true
    }
  }
  new ResizeObserver(place).observe(group)
  return (value: string, disabled?: (value: string) => boolean) => {
    for (const b of group.querySelectorAll<HTMLButtonElement>('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.value === value))
      if (disabled) b.disabled = disabled(b.dataset.value!)
    }
    place()
  }
}

export const mapOptions: Option[] = maps.map((name, i) => ({
  value: String(i),
  label: TEXT.setup.mapFor(name, mapPlayers[i][0], mapPlayers[i][1]),
  html:
    img('map-' + i + '.png', 'thumb') +
    `<span class="for">${line('friends')}${TEXT.setup.mapPlayers(mapPlayers[i][0], mapPlayers[i][1])}</span>`,
}))
// One to three claw marks.
export const skillIcon = (difficulty: Difficulty) => line('claw' + (difficulties.indexOf(difficulty) + 1))

// A spell's picture. On hover or focus its tip shows the name, what it does, cooldown and range.
export function spellOption(key: SpellKey): Option {
  const { cooldown, range } = spells[key]
  const chip = (icon: string, value: string) => `<span class="fact">${line(icon)}${value}</span>`
  const html =
    `<span class="art">${img(`spell-${key.toLowerCase().replaceAll(' ', '-')}.png`, 'spell')}</span>` +
    `<span class="spell-tip"><b>${key}</b><span>${TEXT.spells[key]}</span>` +
    (cooldown ? chip('clock', cooldown + 's') : '') +
    (range ? chip('range', String(range)) : '') +
    '</span>'
  return { value: key, label: key, html }
}

// The Fiend's fixed spells. There is nothing to choose, so the buttons only show their tips.
export const fiendAbilities = () =>
  FIEND_ABILITIES.map((key) => {
    const option = spellOption(key)
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'ability'
    b.setAttribute('aria-label', option.label)
    b.innerHTML = option.html
    return b
  })
