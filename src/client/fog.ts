import * as T from 'three'
import { FOG_QUAD_SIZE, NIGHT, SCENERY_FOG_DIVISOR } from './consts.ts'
import { distance, seesTile, type Point, type Snapshot } from '../shared/model.ts'
import { ctx, tilt } from './paint.ts'
import type { Board } from './board.ts'

function layer(stencilFunc: T.StencilFunc) {
  const canvas = document.createElement('canvas')
  const map = new T.CanvasTexture(canvas)
  // No color space: an sRGB texture makes the browser copy the canvas through the CPU, about 27 ms a frame at 1080p.
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilFunc,
    stencilRef: 1,
  })
  // The canvas already holds display colors, so they go out as they are.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>', '')
  }
  return { canvas, map, material }
}

export class Fog {
  private ground = layer(T.NotEqualStencilFunc)
  private scenery = layer(T.EqualStencilFunc)
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad = new T.PlaneGeometry(FOG_QUAD_SIZE, FOG_QUAD_SIZE)

  constructor() {
    for (const { material } of [this.ground, this.scenery]) this.scene.add(new T.Mesh(this.quad, material))
  }

  resize() {
    this.ground.map.dispose()
    this.scenery.map.dispose()
    this.ground.canvas.width = innerWidth
    this.ground.canvas.height = innerHeight
    // Only the smooth distance falloff is sampled on scenery.
    this.scenery.canvas.width = Math.ceil(innerWidth / SCENERY_FOG_DIVISOR)
    this.scenery.canvas.height = Math.ceil(innerHeight / SCENERY_FOG_DIVISOR)
  }

  dispose() {
    this.quad.dispose()
    for (const { map, material } of [this.ground, this.scenery]) {
      map.dispose()
      material.dispose()
    }
  }

  draw(board: Board, s: Snapshot) {
    const { renderer } = board
    paintFog(board, s, this.ground.canvas, true)
    if (!renderer) return ctx.drawImage(this.ground.canvas, 0, 0)
    const clipped = s.sight.some((a) => a.height < 1)
    this.ground.material.stencilWrite = clipped
    this.scenery.material.visible = clipped
    if (clipped) {
      paintFog(board, s, this.scenery.canvas, false)
      this.scenery.map.needsUpdate = true
    }
    this.ground.map.needsUpdate = true
    renderer.render(this.scene, this.camera)
  }
}

function paintFog(board: Board, s: Snapshot, canvas: HTMLCanvasElement, clipElevation: boolean) {
  const fc = canvas.getContext('2d')!
  fc.setTransform(canvas.width / innerWidth, 0, 0, canvas.height / innerHeight, 0, 0)
  const z = board.zoom,
    w = innerWidth,
    h = innerHeight
  const projectedVertices = new Map<string, Point>()
  const tileVertex = (x: number, y: number) => {
    const key = x + ':' + y
    let point = projectedVertices.get(key)
    if (!point) projectedVertices.set(key, (point = board.screen({ x, y })))
    return point
  }
  fc.globalCompositeOperation = 'source-over'
  fc.clearRect(0, 0, w, h)
  fc.fillStyle = NIGHT.fog
  fc.fillRect(0, 0, w, h)
  fc.globalCompositeOperation = 'destination-out'
  fc.save()
  fc.scale(1, tilt)
  for (const a of s.sight) {
    const p = board.screen(a),
      r = z * a.radius
    if (p.x < -r * 1.1 || p.x > w + r * 1.1 || p.y < -r * 1.1 || p.y > h + r * 1.1) continue
    const gradient = fc.createRadialGradient(p.x, p.y / tilt, r * 0.78, p.x, p.y / tilt, r * 1.1)
    gradient.addColorStop(0, 'black')
    gradient.addColorStop(1, 'transparent')
    const clipped = clipElevation && a.height < 1
    if (clipped) {
      // Clip each sight disk to the tiles its observer sees. This leaves raised
      // shelves in fog, past their first tiles, for a scout on the low ground.
      fc.save()
      fc.beginPath()
      const key = [Math.floor(a.x), Math.floor(a.y), a.radius.toFixed(2), a.height].join(':')
      let tiles = board.sightTiles.get(key)
      if (!tiles) {
        tiles = []
        const x0 = Math.max(0, Math.floor(a.x - a.radius)),
          x1 = Math.min(board.w.w - 1, Math.ceil(a.x + a.radius))
        const y0 = Math.max(0, Math.floor(a.y - a.radius)),
          y1 = Math.min(board.w.h - 1, Math.ceil(a.y + a.radius))
        for (let ty = y0; ty <= y1; ty++)
          for (let tx = x0; tx <= x1; tx++) {
            const center = { x: tx + 0.5, y: ty + 0.5 }
            if (distance(center, a) <= a.radius + 0.72 && seesTile(board.w, a.height, tx, ty))
              tiles.push({ x: tx, y: ty })
          }
        if (board.sightTiles.size > 256) board.sightTiles.clear()
        board.sightTiles.set(key, tiles)
      }
      for (const { x: tx, y: ty } of tiles) {
        const corners = [tileVertex(tx, ty), tileVertex(tx + 1, ty), tileVertex(tx + 1, ty + 1), tileVertex(tx, ty + 1)]
        fc.moveTo(corners[0].x, corners[0].y / tilt)
        for (let i = 1; i < corners.length; i++) fc.lineTo(corners[i].x, corners[i].y / tilt)
        fc.closePath()
      }
      fc.clip()
    }
    fc.fillStyle = gradient
    fc.fillRect(p.x - r * 1.1, p.y / tilt - r * 1.1, r * 2.2, r * 2.2)
    if (clipped) fc.restore()
  }
  fc.restore()
}
