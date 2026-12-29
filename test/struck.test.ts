import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { HOUND_MODELS, HUNTER_HIT_DELAY, STRIKE_RATE } from '../src/client/consts.ts'
import { contactDelay, struckFlesh } from '../src/client/struck.ts'
import { mid, type Entity, type Kind, type Snapshot } from '../src/shared/model.ts'
import { loadModel } from './glb.ts'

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

// The share of its full forward reach at which a claw counts as landed.
const LANDED = 0.8
const EARLY_SECONDS = 0.05
for (const [name, clip, hand] of [
  ['fiend', 'Hit', 'GripL'],
  ['fiend', 'HitRight', 'GripR'],
  ...HOUND_MODELS.map((hound) => [hound, 'Hit', 'GripR']),
])
  test(`The ${name}'s claws land in ${clip} when the hit effects start`, async () => {
    const asset = await loadModel(name)
    const mixer = new T.AnimationMixer(asset.scene)
    const strike = T.AnimationClip.findByName(asset.animations, clip)!
    mixer.clipAction(strike).play()
    const grip = asset.scene.getObjectByName(hand)!
    const reach = (seconds: number) => {
      mixer.setTime(seconds * STRIKE_RATE)
      return grip.getWorldPosition(new T.Vector3()).z
    }
    const full = Math.max(...Array.from({ length: 40 }, (_, i) => reach(i / 100)))
    assert.ok(reach(HUNTER_HIT_DELAY) > full * LANDED, 'the claws have landed')
    assert.ok(reach(HUNTER_HIT_DELAY - EARLY_SECONDS) < full * LANDED, 'they had not landed just before')
  })
test('Hit effects keep up with the match speed, and a paused match still gives a finite wait', () => {
  const at = (speed: number) => contactDelay({ speed } as Snapshot)
  assert.equal(at(1), HUNTER_HIT_DELAY)
  assert.equal(at(4), HUNTER_HIT_DELAY / 4)
  assert.equal(at(0), HUNTER_HIT_DELAY)
})
