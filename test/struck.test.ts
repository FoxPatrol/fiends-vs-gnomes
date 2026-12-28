import { test } from 'node:test'
import assert from 'node:assert/strict'
import { struckFlesh } from '../src/client/struck.ts'
import { mid, type Entity, type Kind } from '../src/shared/model.ts'

const unit = (kind: Kind, x: number, y = 0, size = 1) => ({ kind, x, y, size }) as Entity
test('A claw blow sounds like flesh on creatures and like wood on buildings and carts', () => {
  const blow = mid(unit('Gnome', 5))
  for (const kind of ['Gnome', 'Mole', 'Sellsword'] as const) assert.ok(struckFlesh(blow, [unit(kind, 5)]), kind)
  for (const kind of ['Wall', 'Barrier', 'Cart'] as const) assert.ok(!struckFlesh(blow, [unit(kind, 5)]), kind)
})
test('The nearest unit to the blow is its target, never the hunter himself', () => {
  const blow = mid(unit('Gnome', 5))
  // The Gnome ran on since the blow, next to a wall and the Fiend
  assert.ok(struckFlesh(blow, [unit('Wall', 6), unit('Gnome', 5.3), unit('Fiend', 4.9)]))
  assert.ok(!struckFlesh(blow, [unit('Gnome', 6), unit('Wall', 5)]))
  // A blow on a big building lands on its middle
  assert.ok(!struckFlesh(mid(unit('Tower', 0, 0, 3)), [unit('Gnome', 3, 1), unit('Tower', 0, 0, 3)]))
  assert.ok(!struckFlesh(blow, [unit('Fiend', 5)]))
  assert.ok(!struckFlesh(blow, []))
})
