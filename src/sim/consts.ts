import { hz } from '../shared/balance.ts'

// Seconds per tick.
export const dt = 1 / hz
// Seconds each kind of effect stays in the snapshots, so a client that missed a tick still draws it.
export const EVENT_SECONDS = 2
export const HIT_SECONDS = 0.8
export const SHOT_LINGER = 0.15
// Waypoints a player can queue behind the current move. The network can send any number of them.
export const MAX_QUEUE = 16
// Practice tool amounts. Gold, crystal for a Gnome, and crystal for a hunter.
export const PRACTICE_FUNDS = { gold: 1000, crystal: 100, hunterCrystal: 1 }
export const PRACTICE_RICH = { gold: 10_000_000, crystal: 3_000_000, hunterCrystal: 512 }
// Seconds between a Mole's checks that it is still heading for its mine.
export const MOLE_RETRY_SECONDS = 3
// Seconds between a bot's turns to think.
export const THINK_SECONDS = 0.5
// Chance a bot that is waiting to return revives as a Hound, not a Spirit, while Hounds are below the cap.
export const BOT_HOUND_CHANCE = 0.65
// Heals on one unit within this many seconds merge into one floating number.
export const HEAL_TEXT_SECONDS = 0.5
// A merged heal shows only from this much HP, so tiny regen stays silent.
export const HEAL_TEXT_MIN = 0.5
// A hit marker rises above a building: HIT_LIFT.perSize per tile of size, plus Tower or other.
export const HIT_LIFT = { perSize: 0.43, Tower: 1.72, other: 1.04 }
