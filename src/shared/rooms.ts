import type { SpellKey } from './balance.ts'
export const preferences = ['Gnome', 'Fiend', 'Either'] as const
export const difficulties = ['Relaxed', 'Standard', 'Veteran'] as const
export const grace = 60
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
  invite?: string
  roster: string[]
}
export type Channel = 'Lobby' | 'Gnomes' | 'Hunters'
export type ChatLine = { name: string; text: string; channel: Channel }
export type RoomEvent =
  | { type: 'ticket'; code: string; token: string }
  | { type: 'room'; room: RoomInfo }
  | { type: 'chat'; line: ChatLine }
  | { type: 'history'; lines: ChatLine[] }
  | { type: 'error'; message: string }
  | { type: 'left' }
