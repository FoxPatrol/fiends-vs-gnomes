import type { Board } from './board.ts'
import type { Multiplayer } from './rooms.ts'
import type { Config, Entity, Point, Snapshot } from '../shared/model.ts'
import { isBuilding, tiersOf } from '../shared/balance.ts'

// Screen state read and written by every client module. board and s stay unset until the first game message.
export const ui = {
  board: undefined as unknown as Board,
  s: undefined as unknown as Snapshot,
  panel: '',
  // The page each panel shows. Remembered during a match.
  levels: { shop: 1, Hall: 1 },
  // The unit whose tiers the Digsite shows, or '' for its own buttons.
  grid: '' as '' | 'Mole' | 'Cart',
  selling: false,
  confirmSell: false,
  shift: false,
  previousSpeed: 1,
  holding: false,
  openHelp: false,
  inspectionOpen: false,
  // Whether the tray was open at the last redraw
  trayOpen: false,
  inspectedTile: undefined as Point | undefined,
  lastHero: undefined as Entity | undefined,
  multi: undefined as unknown as Multiplayer,
}
export const config: Config = {
  difficulty: 'Standard',
  map: 0,
  gnomes: 2,
  hunt: false,
  support: 'Snare',
  mobility: 'Blink',
}
// globalThis guard: node loads views.ts (and so this file) for tests, where sessionStorage does not exist.
Object.assign(config, JSON.parse(globalThis.sessionStorage?.getItem('setup') || '{}'))

export const hero = () => {
  const { s } = ui
  return s.units.find((a) => a.id === (s.riding ?? s.me))
}
export const selected = () => {
  const { s, board } = ui
  return s.units.find((a) => a.id === board.selected) ?? hero()
}
export const dead = () => {
  const { s } = ui
  return !!s.respawn || (!!s.stats[s.me].death && s.role === 'Gnome')
}
export const builder = () => {
  const { s } = ui
  return s.role === 'Gnome' && !dead() && !s.riding
}
export const cartSelected = () => {
  const { s } = ui
  return selected()?.kind === 'Cart' && selected()?.owner === s.me
}
export const grouped = () => {
  const { s, board } = ui
  return board.group.flatMap((id) => s.units.find((a) => a.id === id) ?? [])
}
export const ownBuildings = () => {
  const { s } = ui
  return grouped().filter((a) => a.owner === s.me && isBuilding(a.kind))
}
// Nothing while it is being built, upgraded or removed: the server refuses those.
export const nextLevel = (a: Entity) => {
  const { s } = ui
  return a.kind === 'Shaft' || a.ready > s.t || a.finish || a.demolishAt ? undefined : tiersOf(a.kind)?.[a.level]
}
