import { distance, hunter, mid, structure, type Entity, type Point } from '../shared/model.ts'

// A shot names no target. A building stands exactly where the blow lands, and a creature has moved less than a tile since.
export function struckFlesh(blow: Point, units: Entity[]) {
  let target: Entity | undefined
  for (const a of units) {
    if (hunter(a)) continue
    if (!target || distance(mid(a), blow) < distance(mid(target), blow)) target = a
  }
  return !!target && !structure(target) && target.kind !== 'Cart'
}
