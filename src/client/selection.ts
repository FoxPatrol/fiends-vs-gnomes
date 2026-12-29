import { attackReach, buildings } from '../shared/balance.ts'
import { hunter, structure, type Entity } from '../shared/model.ts'

const rank = (a: Entity) => (structure(a) ? 2 : a.kind === 'Gnome' || hunter(a) ? 0 : 1)

// What a click selects among overlapping things: characters, other units, then buildings. The current one gives way to the next.
export function nextSelection(under: Entity[], current?: number): Entity | undefined {
  const order = [...under].sort((a, b) => rank(a) - rank(b))
  return order[(order.findIndex((a) => a.id === current) + 1) % order.length]
}

// What an aimed spell takes among overlapping things. It skips everything the spell can't target, so a building never covers a Gnome.
export function spellTarget(under: Entity[], target: string, me: number): Entity | undefined {
  return under.find((a) => !a.ghost && (target === 'Building' ? structure(a) : a.kind === target && a.id !== me))
}

// Every thing of the clicked one's type that this player owns, the clicked one first. Moles only of its level.
export function sameType(units: Entity[], a: Entity): Entity[] {
  const same = (b: Entity) =>
    b.id !== a.id && b.owner === a.owner && b.kind === a.kind && !b.ghost && (a.kind !== 'Mole' || b.level === a.level)
  return [a, ...units.filter(same)]
}

// The player's own things in a box: characters, then other units, then buildings; by kind, higher levels first.
export function boxed(under: Entity[], me: number): Entity[] {
  return under
    .filter((a) => a.owner === me && !a.ghost)
    .sort((a, b) => rank(a) - rank(b) || a.kind.localeCompare(b.kind) || b.level - a.level)
}

// How far a Tower shoots or a hunter's claws reach, in tiles from its middle. Nothing else shows its reach.
export function reachOf(a: Entity): number | undefined {
  if (hunter(a)) return attackReach(a.size)
  return a.kind === 'Tower' ? buildings.Tower[a.level - 1].range : undefined
}
