import * as T from 'three'
import type { Point } from '../shared/model.ts'
import { CIRCLE } from './consts.ts'
import type { Terrain } from './terrain.ts'

const TAU = Math.PI * 2

// Flat circles that lie on the terrain, so units stand on top of them. Drawn after the fog and before the units.
export class Circles {
  private ground: Terrain
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private scene = new T.Scene()
  private material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  private mesh = new T.Mesh(new T.BufferGeometry(), this.material)
  constructor(ground: Terrain) {
    this.ground = ground
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }
  // Rings of points from one radius to another, close enough together to follow a ramp.
  private band(pt: Point, inner: number, outer: number, col: string) {
    const color = new T.Color(col.slice(0, 7)),
      alpha = col.length > 7 ? parseInt(col.slice(7), 16) / 255 : 1
    const around = Math.max(CIRCLE.segments, Math.ceil((outer * TAU) / CIRCLE.step)),
      steps = Math.ceil((outer - inner) / CIRCLE.step),
      first = this.positions.length / 3
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= around; j++) {
        const r = inner + ((outer - inner) * i) / steps,
          x = pt.x + r * Math.cos((TAU * j) / around),
          y = pt.y + r * Math.sin((TAU * j) / around)
        this.positions.push(x, this.ground.at(x, y) + CIRCLE.lift, y)
        this.colors.push(color.r, color.g, color.b, alpha)
        if (!i || !j) continue
        const k = first + i * (around + 1) + j,
          below = k - around - 1
        this.indices.push(k, k - 1, below, below, k - 1, below - 1)
      }
  }
  ring(pt: Point, r: number, col: string) {
    this.band(pt, r - CIRCLE.line, r, col)
  }
  area(pt: Point, r: number, col: string, alpha = CIRCLE.alpha) {
    this.band(pt, 0, r, col + alpha)
    this.ring(pt, r, col)
  }
  // Draws what was added since the last frame, then forgets it.
  render(renderer: T.WebGLRenderer, camera: T.Camera) {
    if (!this.indices.length) return
    this.mesh.geometry.dispose()
    const geometry = (this.mesh.geometry = new T.BufferGeometry())
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 4))
    geometry.setIndex(this.indices)
    this.positions = []
    this.colors = []
    this.indices = []
    renderer.render(this.scene, camera)
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
