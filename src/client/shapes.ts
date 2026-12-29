import * as T from 'three'
import type { Entity, Point } from '../shared/model.ts'
import { blue, gold, green } from './paint.ts'

export const color: Record<string, string> = {
  Wall: '#ced5d1',
  Tower: '#6cdee6',
  Mint: '#ffb552',
  Market: '#ed9753',
  Burrow: '#68aafa',
  Library: '#bb8ced',
  Lantern: '#ffff83',
  Hall: '#ee725e',
  Shaft: '#dcac6a',
  Granary: '#ddd68d',
  Mole: '#5ccfff',
  Sellsword: '#efede2',
  Barrier: '#ac8cff',
}
const geometries = {
  box: new T.BoxGeometry(),
  cone: new T.ConeGeometry(0.5, 1, 6),
  ball: new T.IcosahedronGeometry(0.54, 0),
  pillar: new T.CylinderGeometry(0.5, 0.52, 1, 8),
  gem: new T.OctahedronGeometry(0.55),
}
type Shape = keyof typeof geometries
export type Part = [Shape, number, number, number, number, number, number, string, number?, number?]
const material = new T.MeshLambertMaterial({ flatShading: true })
const matrix = new T.Object3D()
// Instanced meshes, one per shape, so many units draw in few calls.
export class Batch {
  group = new T.Group()
  meshes = new Map<Shape, T.InstancedMesh>()
  counts = new Map<Shape, number>()
  add(parts: Part[]) {
    for (const [shape, x, y, z, w, h, d, col, turn = 0, tilt = 0] of parts) {
      let mesh = this.meshes.get(shape)
      const n = this.counts.get(shape) || 0
      if (!mesh || n >= mesh.instanceMatrix.count) {
        const old = mesh
        mesh = new T.InstancedMesh(geometries[shape], material, old ? n * 2 : 128)
        mesh.frustumCulled = false
        if (old) {
          mesh.instanceMatrix.array.set(old.instanceMatrix.array)
          mesh.setColorAt(0, new T.Color())
          mesh.instanceColor!.array.set(old.instanceColor!.array)
          this.group.remove(old)
          old.dispose()
        }
        this.meshes.set(shape, mesh)
        this.group.add(mesh)
      }
      matrix.position.set(x, z, y)
      matrix.rotation.set(0, turn, tilt)
      matrix.scale.set(w, h, d)
      matrix.updateMatrix()
      mesh.setMatrixAt(n, matrix.matrix)
      mesh.setColorAt(n, new T.Color(col))
      this.counts.set(shape, n + 1)
    }
  }
  finish() {
    for (const [k, m] of this.meshes) {
      m.count = this.counts.get(k) || 0
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    this.counts.clear()
  }
  dispose() {
    for (const m of this.meshes.values()) m.dispose()
  }
}
// The primitive parts that stand in for an entity while its 3D model is missing or loading.
export function parts(a: Entity, pos: Point, t: number, me: number): Part[] {
  const { x, y } = pos,
    s = a.size,
    k = a.kind
  const h = a.ready > t ? 0.38 : 1
  const top = a.ghost ? '#899399' : color[k] || green
  const base = a.ghost ? '#485059' : a.owner !== me ? '#4657a3' : '#175c59'
  const stone = '#9da6a0'
  if (k === 'Cart')
    return [
      ['box', x, y, 0.54, 1.22, 0.42, 1.02, '#87512e'],
      ['box', x, y, 0.85, 0.96, 0.33, 0.72, a.passengers?.length ? '#ffcf6a' : '#b48955'],
      ...[-1, 1].flatMap((side): Part[] =>
        [-0.39, 0.39].map((i) => ['ball', x + i, y + side * 0.53, 0.34, 0.54, 0.67, 0.24, '#38312d'] as Part),
      ),
    ]
  if (k === 'Spirit')
    return [
      ['cone', x, y, 0.91, 1.1, 1.2, 1.1, '#7684da'],
      ['gem', x, y, 1.55 + 0.12 * Math.sin(5 * t), 0.96, 1.14, 0.91, '#b3f7ff'],
      ['box', x, y + 0.32, 1.56, 0.54, 0.12, 0.12, '#364c77'],
    ]
  if (k === 'Hound')
    return [
      ['ball', x, y, 0.9, 1.9, 1.77, 1.67, '#722049'],
      ['box', x, y + 0.15, 1.8, 1.35, 1.02, 1.06, '#c14761'],
      ['box', x, y + 0.7, 1.89, 1, 0.18, 0.1, '#ffd66c'],
      ['cone', x, y, 2.52, 0.46, 0.88, 0.49, '#ffb56a'],
    ]
  if (k === 'Fiend')
    return [
      ['ball', x, y, 1, 2.1, 2, 1.8, '#982c38'],
      ['ball', x, y + 0.2, 2, 1.3, 1.2, 1.4, '#ed5a3f'],
      ...[-1, 1].flatMap((i): Part[] => [
        ['cone', x + i * 0.55, y, 2.7, 0.45, 1.1, 0.5, '#ffcb83'],
        ['ball', x + i * 0.87, y + 0.23, 1, 0.8, 1, 0.9, '#752539'],
        ['box', x + i * 0.24, y + 0.86, 2.06, 0.22, 0.14, 0.12, '#ffe774'],
      ]),
      ['pillar', x + 1.23, y + 0.6, 1.1, 0.18, 2.1, 0.18, '#553c32'],
      ['box', x + 1.23, y + 0.6, 2.1, 0.94, 0.64, 0.6, '#ac9490'],
    ]
  if (k === 'Gnome' || k === 'Sellsword' || k === 'Builder')
    return [
      ['cone', x, y, 0.6, 1.23, 1.45, 1.1, base],
      ['ball', x, y, 1.35, 0.96, 1, 0.92, k === 'Sellsword' ? stone : a.owner === me ? '#56e7ad' : '#90aaff'],
      ['box', x, y + 0.4, 1.32, 0.56, 0.27, 0.15, '#152637'],
      ['box', x, y + 0.49, 1.37, 0.38, 0.07, 0.07, '#ffeb9c'],
      ['pillar', x - 0.61, y, 1, 0.094, 1.86, 0.1, '#744425'],
      ['gem', x - 0.61, y, 2, 0.4, 0.68, 0.44, gold],
    ]
  if (k === 'Mole') return [['gem', x, y, 0.88 + 0.15 * Math.sin(t * 5), 0.85, 0.99, 0.85, blue]]
  const out: Part[] = [['box', x, y, 0.24, s - 0.07, 0.48, s - 0.07, base]]
  if (k === 'Wall' || k === 'Barrier') {
    out.push(
      ['box', x, y, 0.79 * h, 1.92, 1.45 * h, 1.92, k === 'Wall' ? stone : top],
      ['box', x, y, 1.5 * h, 1.99, 0.23, 1.99, base],
    )
    for (const i of [-0.68, 0.68])
      for (const j of [-0.68, 0.68]) out.push(['box', x + i, y + j, 1.8 * h, 0.48, 0.52, 0.48, top])
  } else if (k === 'Tower' || k === 'Lantern') {
    out.push(
      ['pillar', x, y, 1 * h, 1.33, 2 * h, 1.33, stone],
      ['pillar', x, y, 2 * h, 1.9, 0.45, 1.9, base],
      ['gem', x, y, 2.91 * h, 1.1, 1.6, 1.1, top, t],
    )
  } else {
    out.push(
      ['box', x, y, 1 * h, s * 0.8, 1.25 * h, s * 0.8, stone],
      ['cone', x, y, 2 * h + 0.28, s * 1.07, 1.76 * h, s * 1.07, top, Math.PI / 4],
      ['box', x, y + s * 0.407, 0.84 * h, s * 0.28, 1, 0.14, base],
      ['gem', x, y, 3 * h, 0.64, 1, 0.64, k === 'Mint' ? '#ffeb92' : base],
    )
  }
  return out
}
