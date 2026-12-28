import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import type { Board } from '../src/client/board.ts'
import { Snare } from '../src/client/snare.ts'
import type { Entity, Snapshot } from '../src/shared/model.ts'
import { loadModel } from './glb.ts'

// Facing up the screen, past a quarter turn.
const YAW = 2.5
const NOW = 100

// paint.ts and the dust puffs reach for a canvas as soon as they load.
const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }
const canvas = () => ({ getContext: () => context })
Object.assign(globalThis, { document: { getElementById: canvas, createElement: canvas } })
const { Recall } = await import('../src/client/recall.ts')

for (const [kind, key] of [
  ['Gnome', 'Snare'],
  ['Fiend', 'Recall'],
] as const)
  test(`A ${kind} who casts ${key} facing up the screen stands upright afterwards`, async () => {
    const root = (await loadModel(kind.toLowerCase())).scene
    root.rotation.y = YAW
    const unit = { id: 1, kind, x: 0, y: 0, size: 1, stun: 0, cast: { key, start: NOW - 0.5, end: NOW + 0.5 } }
    const s = { t: NOW, speed: 1, shots: [], units: [unit as unknown as Entity] } as unknown as Snapshot
    const board = {
      renderer: {},
      scene: new T.Scene(),
      ground: { at: () => 0 },
      positions: new Map([[1, { x: 0.5, y: 0.5 }]]),
      models: { actorRoot: () => root },
      actors: { add() {} },
    } as unknown as Board
    const snare = new Snare(),
      recall = new Recall()
    const head = root.getObjectByName('Head')!
    const rest = head.quaternion.clone()
    snare.draw(board, s, 0)
    recall.draw(board, s, 0, () => root)
    assert.ok(head.quaternion.angleTo(rest) > 0.01, 'the spell poses the body')
    recall.restore()
    snare.restore()
    assert.ok(head.quaternion.angleTo(rest) < 1e-6, 'the bones are back')
    // Models.update and Fiend.update set only z, every frame.
    root.rotation.z = 0
    root.updateMatrixWorld(true)
    assert.ok(head.getWorldPosition(new T.Vector3()).y > 0.5)
    assert.equal(root.rotation.y, YAW)
    snare.dispose()
    recall.dispose()
  })
