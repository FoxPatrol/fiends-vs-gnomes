import type { SpellKey } from './balance.ts'
export const preferences = ['Gnome', 'Fiend', 'Either'] as const
export const difficulties = ['Relaxed', 'Standard', 'Veteran'] as const
export const grace = 60
// Longest a new match waits for its players to load, in milliseconds.
export const LOAD_MS = 5000
export type Difficulty = (typeof difficulties)[number]
export type Preference = (typeof preferences)[number]
export type Profile = { name: string; role: Preference; support: SpellKey; mobility: SpellKey }
export type Settings = {
  map: number
  seats: number
  fill: boolean
  difficulty: Difficulty
}
export type Member = Profile & { id: number; ready: boolean; online: boolean; seat?: number; bot: boolean }
export type RoomInfo = {
  code: string
  you: number
  host: number
  players: Member[]
  settings: Settings
  phase: 'lobby' | 'playing' | 'finished'
  // Shown in the list of open rooms.
  open: boolean
  invite?: string
  roster: string[]
}
// One open lobby, as anyone on the server sees it before joining. Players are their role choices, in seat order.
export type OpenRoom = { code: string; host: string; map: number; seats: number; players: Preference[] }
export type Channel = 'Lobby' | 'Gnomes' | 'Hunters'
export type ChatLine = { name: string; text: string; channel: Channel }
export type RoomEvent =
  | { type: 'ticket'; code: string; token: string }
  | { type: 'room'; room: RoomInfo }
  | { type: 'rooms'; rooms: OpenRoom[] }
  | { type: 'chat'; line: ChatLine }
  | { type: 'history'; lines: ChatLine[] }
  | { type: 'error'; message: string }
  | { type: 'left' }
