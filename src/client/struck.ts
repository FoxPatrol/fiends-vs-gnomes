import { HUNTER_HIT_DELAY } from './consts.ts'
import { distance, hunter, mid, structure, type Entity, type Point, type Snapshot } from '../shared/model.ts'

// Seconds until the claws of a blow in this snapshot land on screen. Sound, dust, shake and number all wait for it.
export const contactDelay = (s: Snapshot) => HUNTER_HIT_DELAY / (s.speed || 1)

// A shot names no target. A building stands exactly where the blow lands, and a creature has moved less than a tile since.
export function struckFlesh(blow: Point, units: Entity[]) {
  let target: Entity | undefined
  for (const a of units) {
    if (hunter(a)) continue
    if (!target || distance(mid(a), blow) < distance(mid(target), blow)) target = a
  }
  return !!target && !structure(target) && target.kind !== 'Cart'
}
