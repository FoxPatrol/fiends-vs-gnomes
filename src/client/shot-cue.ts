import { distance, mid, type Entity, type Point } from '../shared/model.ts'
import { LEVELS_PER_MODEL, SELLSWORD_SHOT_RANGE, TOWER_SHOT_RANGE } from './consts.ts'

// One sound for each tower model, from the first to the last
const TOWER_CUES = ['tower_wind', 'tower_lightning', 'tower_ice'] as const

// Match sound and visuals to the visible tower at the exact shot origin.
export function firingTower(from: Point, units: Entity[]) {
  // A ghost is only remembered: its level may be old, and it must not tell that this tower fired
  return units.find((a) => a.kind === 'Tower' && !a.ghost && distance(mid(a), from) < TOWER_SHOT_RANGE)
}

export function shotCue(from: Point, units: Entity[]) {
  const tower = firingTower(from, units)
  if (tower) return TOWER_CUES[Math.ceil(tower.level / LEVELS_PER_MODEL.Tower) - 1]
  if (units.some((a) => a.kind === 'Sellsword' && distance(mid(a), from) < SELLSWORD_SHOT_RANGE)) return 'bolt'
  // The shooter is out of sight: a neutral sound that gives away nothing about it
  return 'tower_wind'
}
