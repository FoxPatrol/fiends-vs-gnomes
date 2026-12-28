import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { TowerSpells } from '../src/client/towerSpells.ts'
import type { Board } from '../src/client/board.ts'
import { mid, type Entity, type Snapshot } from '../src/shared/model.ts'
import { loadModel } from './glb.ts'

test('Tower spells use the visible crystal, travel in game time and give the overlay unhandled shots', async () => {
  const scene = new T.Scene()
  const asset = await loadModel('tower-spells')
  const models = { assets: new Map([['tower-spells', asset]]), actorRoot: () => socket }
  const socket = new T.Group()
  socket.name = 'SpinSocket'
  socket.position.set(1, 3, 1)
  const board = { scene, models, ground: { at: () => 0 } } as unknown as Board
  const fx = new TowerSpells()
  const names = () =>
    scene.children
      .filter((p) => p.visible)
      .map((p) => p.children[0].name)
      .sort()
  const tower = { id: 21, kind: 'Tower', x: 0, y: 0, size: 2, level: 1 } as Entity
  const shot = { a: mid(tower), b: { x: 7, y: 1 }, speed: 20, hunt: false, t: 0 }
  const s = { units: [tower], shots: [shot], speed: 0 } as Snapshot
  function draw(t: number) {
    s.t = t
    fx.draw(board, s, 0.05)
  }
  for (const [level, name] of [
    [1, 'Gale'],
    [7, 'Fork'],
    [13, 'Ice'],
  ] as const) {
    tower.level = level
    draw(0.1)
    assert.deepEqual([...new Set(names())], [name + 'Cast', name + 'Flight'])
    assert.ok(fx.drawn.has(shot))
    const cast = scene.getObjectByName(name + 'Cast')!
    assert.ok(cast.parent!.position.equals(socket.position))
    const rotation = cast.quaternion.clone()
    draw(0.1)
    assert.ok(rotation.equals(cast.quaternion))
    draw(0.12)
    assert.ok(!rotation.equals(cast.quaternion))
    draw(0.35)
    assert.deepEqual(names(), [name + 'Hit'])
    draw(0.46)
    assert.deepEqual(names(), [])
  }
  tower.level = 7
  const links = () => scene.children.filter((p) => p.visible && p.children[0].name === 'ForkFlight')
  draw(0.1)
  const early = links().map((p) => p.position.clone())
  assert.ok(early.length > 1)
  draw(0.1)
  assert.deepEqual(
    links().map((p) => p.position),
    early,
  )
  draw(0.25)
  const late = links().map((p) => p.position.clone())
  assert.ok(late.every((p) => p.x > socket.position.x && p.x < shot.b.x))
  assert.ok(late.some((p) => p.z > socket.position.z) && late.some((p) => p.z < socket.position.z))
  shot.t = 1
  draw(1.25)
  assert.notDeepEqual(
    links().map((p) => p.position),
    late,
  )
  shot.t = 0
  tower.ghost = true
  draw(0.1)
  assert.equal(fx.drawn.size, 0)
  assert.deepEqual(names(), [])
  models.assets.clear()
  tower.ghost = false
  draw(0.1)
  assert.equal(fx.drawn.size, 0)
  fx.dispose()
  assert.equal(scene.children.length, 0)
})
