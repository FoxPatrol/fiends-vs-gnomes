import * as T from 'three'
import type { Board } from './board.ts'
import { NIGHT } from './consts.ts'

// The ground with its light and shadows, drawn once into a picture. Moon, rocks and Pit never move, and looking up
// the shadow map for every ground pixel in every frame is too slow for weak graphics cards.
export class LandBake {
  // When to draw the picture next, in performance.now() time. The first frame draws it at once.
  private due = 0
  // Lights that shine only on the baked ground.
  lights = new T.Group()
  private board: Board
  private renderer: T.WebGLRenderer
  private lit: T.MeshLambertMaterial
  private flat: T.MeshBasicMaterial
  private target: T.WebGLRenderTarget
  private camera: T.OrthographicCamera

  constructor(board: Board, renderer: T.WebGLRenderer) {
    this.board = board
    this.renderer = renderer
    const { w, floor, plane } = board
    const most = renderer.capabilities.maxTextureSize
    this.lit = plane.material as T.MeshLambertMaterial
    this.target = new T.WebGLRenderTarget(Math.min(floor.width, most), Math.min(floor.height, most), {
      colorSpace: T.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      anisotropy: NIGHT.paint.anisotropy,
    })
    this.flat = new T.MeshBasicMaterial({ map: this.target.texture })
    // Looks straight down with north up, so the picture fits the ground's own texture coordinates.
    const { height } = NIGHT.bake
    this.camera = new T.OrthographicCamera(-w.w / 2, w.w / 2, w.h / 2, -w.h / 2, 0, height * 2)
    this.camera.position.set(w.w / 2, height, w.h / 2)
    this.camera.rotation.x = -Math.PI / 2
    this.lights.visible = false
    board.land.add(this.lights)
    // A lost graphics context takes the picture with it.
    renderer.domElement.addEventListener('webglcontextrestored', this.refresh)
  }

  // Call when a scenery model lands or the floor picture changes. Models land in a burst, so it waits for the last.
  refresh = () => {
    this.due = performance.now() + NIGHT.bake.waitMs
  }

  update(now: number) {
    if (now < this.due) return
    this.due = Infinity
    const { land, plane } = this.board
    this.renderer.setRenderTarget(this.target)
    // The first pass draws the shadow map, which needs the rocks in view. The second draws only the ground.
    plane.material = this.flat
    plane.visible = false
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(land, this.camera)
    plane.material = this.lit
    const shown = land.children.filter((v) => v.visible && !(v instanceof T.Light))
    for (const v of shown) v.visible = false
    plane.visible = this.lights.visible = true
    this.renderer.render(land, this.camera)
    for (const v of shown) v.visible = true
    this.lights.visible = false
    plane.material = this.flat
    this.renderer.setRenderTarget(null)
  }

  dispose() {
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.refresh)
    this.lights.removeFromParent()
    this.board.plane.material = this.lit
    this.flat.dispose()
    this.target.dispose()
  }
}
