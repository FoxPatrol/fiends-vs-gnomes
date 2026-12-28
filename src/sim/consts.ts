import { hz } from '../shared/balance.ts'

// Seconds per tick.
export const dt = 1 / hz
// Seconds each kind of effect stays in the snapshots, so a client that missed a tick still draws it.
export const EVENT_SECONDS = 2
export const HIT_SECONDS = 0.8
export const SHOT_LINGER = 0.15
// Practice tool amounts. Gold, crystal for a Gnome, and crystal for a hunter.
export const PRACTICE_FUNDS = { gold: 1000, crystal: 100, hunterCrystal: 1 }
export const PRACTICE_RICH = { gold: 10_000_000, crystal: 3_000_000, hunterCrystal: 512 }
