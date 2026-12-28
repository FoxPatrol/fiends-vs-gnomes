import test from 'node:test'
import assert from 'node:assert/strict'
import { Object3D } from 'three'
import { turn, turnEase } from '../src/client/turn.ts'

const FRAME = 1 / 60
const TOLERANCE = 0.01
const up = { x: 0, y: -1 }
const left = { x: -1, y: 0 }

test('A body turns gradually, and finishes the turn without a new direction', () => {
  const body = new Object3D()
  turn(body, up, 1)
  const before = body.rotation.y
  turn(body, left, turnEase(FRAME))
  const first = Math.abs(body.rotation.y - before)
  assert.ok(first > 0 && first < Math.PI / 8)
  for (let i = 0; i < 60; i++) turn(body, undefined, turnEase(FRAME))
  assert.ok(Math.abs(Math.sin(body.rotation.y) - left.x) < TOLERANCE)
  assert.ok(Math.abs(Math.cos(body.rotation.y) - left.y) < TOLERANCE)
})

test('A turn across the half circle goes the short way, and a paused game does not turn', () => {
  const body = new Object3D()
  turn(body, { x: 0.1, y: -1 }, 1)
  const before = body.rotation.y
  turn(body, { x: -0.1, y: -1 }, turnEase(0))
  assert.equal(body.rotation.y, before)
  turn(body, undefined, 1)
  assert.ok(Math.abs(body.rotation.y - before) < 0.25)
})
