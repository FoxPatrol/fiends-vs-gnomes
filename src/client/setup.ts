import { landscape, portrait } from './art.ts'
import { el, options, select } from './dom.ts'
import { logo } from './icons.ts'
import { config } from './state.ts'
import { maps, mobility, support } from '../shared/balance.ts'
import { difficulties } from '../shared/rooms.ts'
import { TEXT } from '../shared/text.ts'

export function menu(start: () => void, help: () => void) {
  landscape(el('vista') as HTMLCanvasElement)
  options('map', maps, maps[config.map])
  options('difficulty', difficulties, config.difficulty ?? 'Standard')
  select('difficulty').onchange = () => {
    config.difficulty = difficulties[select('difficulty').selectedIndex]
    refresh()
  }
  options('support', support, config.support)
  options('mobility', mobility, config.mobility)
  const roles = document.querySelectorAll<HTMLButtonElement>('.role')
  function refresh() {
    for (const [i, b] of roles.entries()) b.setAttribute('aria-pressed', String(!!i === config.hunt))
    el('loadout').hidden = config.hunt
    el('powers').hidden = !config.hunt
    el('count').textContent = String(config.gnomes)
    ;(el('minus') as HTMLButtonElement).disabled = config.gnomes === 1
    ;(el('plus') as HTMLButtonElement).disabled = config.gnomes === 7
    el('summary').textContent = config.hunt
      ? TEXT.setup.fiendSummary(config.gnomes)
      : TEXT.setup.gnomeSummary(config.gnomes)
    for (const id of ['support', 'mobility']) select(id).title = TEXT.spells[select(id).value]
    sessionStorage.setItem('setup', JSON.stringify(config))
  }
  roles.forEach((b, i) => {
    b.insertAdjacentHTML('beforeend', i ? portrait() : logo('Gnome', 1))
    b.onclick = () => {
      config.hunt = !!i
      refresh()
    }
  })
  select('map').onchange = () => {
    config.map = select('map').selectedIndex
    config.gnomes = [2, 4, 6][config.map]
    refresh()
  }
  select('support').onchange = () => {
    config.support = support[select('support').selectedIndex]
    refresh()
  }
  select('mobility').onchange = () => {
    config.mobility = mobility[select('mobility').selectedIndex]
    refresh()
  }
  el('minus').onclick = () => {
    config.gnomes--
    refresh()
  }
  el('plus').onclick = () => {
    config.gnomes++
    refresh()
  }
  el('play').onclick = start
  document.querySelector<HTMLButtonElement>('.help')!.onclick = help
  refresh()
}
