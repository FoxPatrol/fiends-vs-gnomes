import { landscape } from './art.ts'
import { el } from './dom.ts'
import { line } from './glyphs.ts'
import { img, logo } from './icons.ts'
import { mapOptions, pick, skillIcon, spellOption } from './pick.ts'
import { GNOME_COLORS } from './consts.ts'
import { config } from './state.ts'
import { maps, mobility, support, type SpellKey } from '../shared/balance.ts'
import type { Config } from '../shared/model.ts'
import { difficulties } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'

const FIEND_ABILITIES: SpellKey[] = ['Recall', 'Prowl', 'Silent Claws', 'Scan']

export function menu(start: () => void, help: () => void) {
  landscape(el('vista') as HTMLCanvasElement)
  const helpButton = document.querySelector<HTMLButtonElement>('.help')!
  helpButton.title = TEXT.setup.howTo
  helpButton.setAttribute('aria-label', TEXT.setup.howTo)
  helpButton.onclick = help
  const roles = document.querySelectorAll<HTMLButtonElement>('.role')
  roles.forEach((b) => {
    const gnome = b.dataset.role === 'gnome'
    b.insertAdjacentHTML(
      'beforeend',
      img(gnome ? 'menu-gnome.png' : 'menu-fiend.png', 'figure') +
        '<b>' +
        (gnome ? TEXT.setup.gnome : TEXT.setup.fiend) +
        '</b>',
    )
    b.onclick = () => {
      config.hunt = !gnome
      refresh()
    }
  })
  el('support-label').textContent = TEXT.setup.support
  el('movement-label').textContent = TEXT.setup.movement
  el('abilities').replaceChildren(
    ...FIEND_ABILITIES.map((key) => {
      const option = spellOption(key)
      const b = document.createElement('button')
      b.className = 'ability'
      b.setAttribute('aria-label', option.label)
      b.innerHTML = option.html
      return b
    }),
  )
  const markSupport = pick('support', support.map(spellOption), (value) => {
    config.support = value as SpellKey
    config.hunt = false
    refresh()
  })
  const markMobility = pick('mobility', mobility.map(spellOption), (value) => {
    config.mobility = value as SpellKey
    config.hunt = false
    refresh()
  })
  const markMap = pick('map', mapOptions, (value) => {
    config.map = Number(value)
    config.gnomes = [2, 4, 6][config.map]
    refresh()
  })
  const markDifficulty = pick(
    'difficulty',
    difficulties.map((name) => ({ value: name, label: name, html: skillIcon(name) + name })),
    (value) => {
      config.difficulty = value as Config['difficulty']
      refresh()
    },
  )
  el('pictures').insertAdjacentHTML(
    'beforeend',
    maps.map((name, i) => img('map-' + i + '.png', 'picture', name)).join(''),
  )
  const pictures = [...el('pictures').children] as HTMLElement[]
  const hats = GNOME_COLORS.map((_, i) => {
    const b = document.createElement('button')
    b.setAttribute('aria-label', TEXT.setup.gnomeCount(i + 1))
    b.insertAdjacentHTML('beforeend', img('logo-gnome-' + (i + 1) + '.png', 'hat'))
    b.onclick = () => {
      config.gnomes = i + 1
      refresh()
    }
    return b
  })
  el('gnomes').replaceChildren(...hats)
  el('play').onclick = start
  el('play').innerHTML = line('swords') + TEXT.setup.play
  el('net-gnome').innerHTML = img('menu-gnome.png', 'figure')
  el('net-fiend').innerHTML = img('menu-fiend.png', 'figure')
  el('face').innerHTML = logo('Gnome', 1)
  el('create').innerHTML = line('plus') + TEXT.setup.newRoom
  el('join').innerHTML = line('door') + TEXT.setup.join
  el('or').textContent = TEXT.setup.or
  el('code-label').textContent = TEXT.setup.roomCode
  el('code').setAttribute('aria-label', TEXT.setup.roomCode)
  el('nickname').setAttribute('aria-label', TEXT.setup.name)
  ;(el('nickname') as HTMLInputElement).placeholder = TEXT.setup.namePlaceholder

  function refresh() {
    for (const b of roles) b.setAttribute('aria-pressed', String((b.dataset.role === 'fiend') === config.hunt))
    markSupport(config.support)
    markMobility(config.mobility)
    markMap(String(config.map))
    markDifficulty(config.difficulty ?? 'Standard')
    for (const [i, p] of pictures.entries()) p.hidden = i !== config.map
    el('map-name').textContent = maps[config.map]
    el('count').textContent = String(config.gnomes)
    for (const [i, h] of hats.entries()) {
      h.classList.toggle('dim', i >= config.gnomes)
      h.setAttribute('aria-pressed', String(i + 1 === config.gnomes))
    }
    sessionStorage.setItem('setup', JSON.stringify(config))
  }
  refresh()
}
