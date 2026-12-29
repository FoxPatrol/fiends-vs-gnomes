import test from 'node:test'
import assert from 'node:assert/strict'
import { attackReach, buildings } from '../src/shared/balance.ts'
import { boxed, nextSelection, reachOf, sameType, spellTarget } from '../src/client/selection.ts'
import type { Entity } from '../src/shared/model.ts'

const thing = (id: number, kind: string) => ({ id, kind }) as Entity
const mint = thing(1, 'Mint'),
  spirit = thing(2, 'Spirit'),
  gnome = thing(3, 'Gnome'),
  barrier = thing(4, 'Barrier')

test('Repeated clicks go from the Gnome to the Spirit to the Mint and back', () => {
  const under = [mint, spirit, gnome]
  let current: number | undefined
  const picked = [1, 2, 3, 4].map(() => {
    const next = nextSelection(under, current)!
    current = next.id
    return next.kind
  })
  assert.deepEqual(picked, ['Gnome', 'Spirit', 'Mint', 'Gnome'])
})

test('A selection elsewhere starts at the first, ties keep camera order, one thing stays and nothing gives nothing', () => {
  assert.equal(nextSelection([barrier, mint, gnome], 99), gnome)
  assert.equal(nextSelection([barrier, mint]), barrier)
  assert.equal(nextSelection([mint], mint.id), mint)
  assert.equal(nextSelection([], mint.id), undefined)
})

test('An aimed spell finds its target behind other things, and never the caster', () => {
  const under = [barrier, mint, gnome]
  assert.equal(spellTarget(under, 'Gnome', 9), gnome)
  assert.equal(spellTarget(under, 'Gnome', gnome.id), undefined)
  assert.equal(spellTarget([gnome, mint], 'Building', 9), mint)
  assert.equal(spellTarget([{ ...thing(0, 'Fiend'), ghost: true }], 'Fiend', 9), undefined)
})

const unit = (id: number, kind: string, owner: number, level = 1, ghost = false) =>
  ({ id, kind, owner, level, ghost }) as Entity

test('Double-click takes the clicked one first, then the same kind of the same owner, skipping ghosts', () => {
  const tower1 = unit(1, 'Tower', 1, 1),
    tower2 = unit(2, 'Tower', 1, 3),
    rival = unit(3, 'Tower', 2, 1),
    ghost = unit(4, 'Tower', 1, 1, true),
    mole1 = unit(5, 'Mole', 1, 1)
  const units = [rival, tower2, ghost, mole1, tower1]
  assert.deepEqual(
    sameType(units, tower1).map((a) => a.id),
    [1, 2],
  )
})

test('Moles only join a double-click at the clicked level', () => {
  const mole1 = unit(1, 'Mole', 1, 1),
    mole2 = unit(2, 'Mole', 1, 2),
    mole3 = unit(3, 'Mole', 1, 1)
  assert.deepEqual(
    sameType([mole2, mole3, mole1], mole1).map((a) => a.id),
    [1, 3],
  )
})

test('A box keeps only the player own things, characters first, then units, then buildings, higher levels first', () => {
  const tower1 = unit(1, 'Tower', 1, 1),
    tower2 = unit(2, 'Tower', 1, 2),
    mint = unit(3, 'Mint', 1, 1),
    spirit = unit(4, 'Spirit', 1, 1),
    gnome = unit(5, 'Gnome', 1, 1),
    rival = unit(6, 'Gnome', 2, 1),
    ghost = unit(7, 'Gnome', 1, 1, true)
  assert.deepEqual(
    boxed([tower1, mint, rival, spirit, ghost, gnome, tower2], 1).map((a) => a.id),
    [5, 4, 3, 2, 1],
  )
})

test('A clicked Tower shows the range of its level, a hunter its claws, and other things nothing', () => {
  const tower = (level: number) => reachOf(unit(1, 'Tower', 1, level))
  assert.equal(tower(1), buildings.Tower[0].range)
  assert.equal(tower(10), buildings.Tower[9].range)
  assert.notEqual(tower(10), tower(1))
  for (const kind of ['Fiend', 'Hound']) assert.equal(reachOf({ ...unit(0, kind, 0), size: 2 }), attackReach(2))
  for (const kind of ['Gnome', 'Mint', 'Sellsword']) assert.equal(reachOf(unit(1, kind, 1)), undefined)
})
