import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shotCue } from '../src/client/shot-cue.ts'
import { mid, type Entity, type Kind } from '../src/shared/model.ts'

const unit = (kind: Kind, x: number, level = 1, size = 1) => ({ kind, x, y: 0, level, size }) as Entity
test('Each tower model has its own shot sound', () => {
  const cues = { 1: 'tower_wind', 6: 'tower_wind', 7: 'tower_lightning', 12: 'tower_lightning', 13: 'tower_ice' }
  for (const [level, cue] of Object.entries(cues)) {
    const tower = unit('Tower', 5, Number(level), 2)
    assert.equal(shotCue(mid(tower), [unit('Tower', 9, 1, 2), tower]), cue, `level ${level}`)
  }
})
test('A shot from a tower out of sight sounds neutral, also when the player remembers it', () => {
  const from = mid(unit('Tower', 5, 13, 2))
  assert.equal(shotCue(from, []), 'tower_wind')
  assert.equal(shotCue(from, [{ ...unit('Tower', 5, 13, 2), ghost: true }]), 'tower_wind')
  assert.equal(shotCue(from, [unit('Tower', 7, 13, 2), unit('Gnome', 5)]), 'tower_wind')
})
test('A Sellsword fires a bolt, but a tower beside him keeps its own sound', () => {
  const sellsword = unit('Sellsword', 5, 10)
  assert.equal(shotCue(mid(sellsword), [sellsword, unit('Tower', 6, 13, 2)]), 'bolt')
  const tower = unit('Tower', 5, 13)
  assert.equal(shotCue(mid(tower), [unit('Sellsword', 5.7), tower]), 'tower_ice')
})
