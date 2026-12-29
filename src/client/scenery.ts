import * as T from 'three'
import type { Board } from './board.ts'
import type { Place } from './models.ts'
import { Batch, type Part } from './shapes.ts'
import { blue, gold } from './paint.ts'
import { mini } from './minimap.ts'
import { paintRamp, rampPoint } from './terrain.ts'
import { paintGround, pool } from './ground.ts'
import { DEN_ART as D, NIGHT, PIT_ART } from './consts.ts'
import { textureUrl } from './textures.ts'
import { dressing, rocks, scatter } from './rocks.ts'
import { den } from '../shared/balance.ts'
import { mid } from '../shared/model.ts'

// Paints the floor, minimap and terrain mesh, and places the scenery models. Returns the terrain mesh.
export function buildLand(board: Board) {
  const w = board.w
  const z = NIGHT.paint.floorPx
  board.floor.width = w.w * z
  board.floor.height = w.h * z
  board.map.width = mini.width = w.w * 3
  board.map.height = mini.height = w.h * 3
  const c = board.floor.getContext('2d')!,
    m = board.map.getContext('2d')!
  paintGround(c, w)
  const crystals: { x: number; y: number }[] = [],
    lamps: { x: number; y: number }[] = []
  const scenery = new Map<string, { batch: Batch; places: Place[] }>()
  const stand = (name: string, place: Place, fallback: Part[]) => {
    let kind = scenery.get(name)
    if (!kind) scenery.set(name, (kind = { batch: new Batch(), places: [] }))
    kind.places.push(place)
    kind.batch.add(fallback)
  }
  for (let j = 0; j < w.h; j++)
    for (let i = 0; i < w.w; i++) {
      const k = w.rows[j][i],
        x = i + 0.5,
        y = j + 0.5,
        n = scatter(i, j)
      const height = board.ground.at(x, y)
      const high = w.heights[j][i] === 'H'
      const ramp = w.heights[j][i] === 'R'
      const col = (
        {
          '#': NIGHT.ground.cliff,
          '~': '#337ba1',
          T: '#244b43',
          '*': blue,
          $: gold,
          D: NIGHT.ground.pit[1],
        } as Record<string, string>
      )[k]
      m.fillStyle = col || (high ? NIGHT.ground.grass[0] : ramp ? NIGHT.lantern : NIGHT.ground.lane[2])
      m.fillRect(i * 3, j * 3, 3, 3)
      const spot = { x, y, z: height, turn: n * 5 }
      if (k === 'T')
        stand('pine', { ...spot, z: 0 }, [
          ['cone', x, y, 1.15, 1.68, 2 + n, 1.68, n > 0.5 ? '#25614a' : '#194837', n * 5],
        ])
      if (k === '*') crystals.push({ x, y })
      if (k === '*' || k === '$')
        stand(k === '*' ? 'crystal-seam' : 'gold-seam', spot, [
          ['gem', x, y, 0.8 + height, 0.91, 1.75 + n, 0.94, col, n * 5],
        ])
    }
  // A rock's fallback is one ball. A big rock's ball is twice as wide. Dressing has no fallback.
  for (const rock of rocks(w, board.ground)) {
    const { x, y, z: base } = rock.place,
      n = scatter(rock.tile.x, rock.tile.y)
    stand(rock.name, rock.place, [
      [
        'ball',
        x,
        y,
        0.3 + base * 0.65,
        1.47 * rock.size,
        1.32 + n * 0.7 + base * 0.4,
        1.42 * rock.size,
        base > 0.2 ? '#8a8869' : n > 0.5 ? '#657377' : '#53616b',
        n * 5,
      ],
    ])
  }
  // Dressing is noise in the shadow map, so it casts none.
  const dressed = new Set<string>()
  for (const piece of dressing(w, board.ground)) {
    stand(piece.name, piece.place, [])
    dressed.add(piece.name)
  }
  for (const plot of w.plots) {
    paintRamp(c, plot, z)
    for (const depth of [0.12, 2.88])
      for (const offset of [-0.03, 4.03]) {
        const { x, y } = rampPoint(plot, depth, offset),
          base = board.ground.at(x, y)
        lamps.push({ x, y })
        stand('ramp-beacon', { x, y, z: base, turn: 0 }, [
          ['pillar', x, y, base + 0.5, 0.51, 1.05, 0.51, '#443a32'],
          ['pillar', x, y, base + 1.02, 0.58, 0.17, 0.58, '#b3894f'],
          ['gem', x, y, base + 1.37, 0.37, 0.75, 0.37, '#ffb747'],
        ])
      }
  }
  // After every ramp, so a ramp can't paint over a light.
  for (const { x, y } of lamps)
    pool(c, x * z, y * z, NIGHT.pool.lanternRadius * z, NIGHT.lantern, NIGHT.pool.lanternAlpha)
  for (const { x, y } of crystals)
    pool(c, x * z, y * z, NIGHT.pool.crystalRadius * z, NIGHT.crystal, NIGHT.pool.crystalAlpha)
  const center = mid(w.pit)
  const props = (Object.keys(den.props) as (keyof typeof den.props)[]).map((name) => ({
    name,
    ...D.props[name],
    x: center.x + den.props[name].x,
    y: center.y + den.props[name].y,
  }))
  // A prop's shadow. It is drawn again over the Pit picture once that loads.
  const shadow = ({ x, y, turn, color }: (typeof props)[number]) => {
    c.save()
    c.translate(x * z, y * z)
    c.rotate(-turn)
    c.scale(D.shadow.width * z, D.shadow.depth * z)
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, D.shadow.feather)
    shade.addColorStop(0, '#1c0b21eb')
    shade.addColorStop(1, '#1c0b2100')
    c.fillStyle = shade
    c.fillRect(-D.shadow.feather, -D.shadow.feather, D.shadow.feather * 2, D.shadow.feather * 2)
    if (!board.renderer) {
      c.fillStyle = color
      c.beginPath()
      c.arc(0, 0, D.fallbackWidth, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
  props.forEach(shadow)
  for (const { name, x, y, turn, color } of props) stand(name, { x, y, z: 0, turn }, [['gem', x, y, 1, 1, 1, 1, color]])
  for (const i of [-5, 5])
    for (const j of [-5, 5])
      stand('pit-pillar', { x: center.x + i, y: center.y + j, z: 0, turn: 0 }, [
        ['pillar', center.x + i, center.y + j, 0.88, 1.18, 1.76, 1.18, '#402c38'],
        ['gem', center.x + i, center.y + j, 2.38, 0.85, 1.5, 0.85, '#ff8338'],
      ])
  for (const [name, { batch, places }] of scenery) {
    batch.finish()
    board.land.add(batch.group)
    if (board.renderer)
      board.pending.push(
        board.models.load(name, () => {
          board.land.remove(batch.group)
          batch.dispose()
          board.models.place(board.land, name, places, !dressed.has(name))
          board.bake?.refresh()
        }),
      )
  }
  const tex = new T.CanvasTexture(board.floor)
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.LinearFilter
  tex.anisotropy = NIGHT.paint.anisotropy
  const geo = new T.PlaneGeometry(w.w, w.h, w.w, w.h)
  const points = geo.attributes.position
  for (let i = 0; i < points.count; i++) points.setZ(i, board.ground.vertices[i])
  geo.computeVertexNormals()
  const plane = new T.Mesh(geo, new T.MeshLambertMaterial({ map: tex }))
  plane.receiveShadow = true
  plane.rotation.x = -Math.PI / 2
  plane.position.set(w.w / 2, 0, w.h / 2)
  // The picture lays over the plum ground once it loads. Without a renderer the runes go on the flat floor too.
  const load = (name: string) =>
    new Promise<HTMLImageElement>((done, fail) => {
      const image = new Image()
      image.onload = () => done(image)
      image.onerror = fail
      image.src = textureUrl(name)
    })
  board.pending.push(
    Promise.all([load('pit-floor.png'), board.renderer ? undefined : load('pit-runes.png')])
      .then(([floor, runes]) => {
        if (board.disposed) return
        const span = PIT_ART.pictureTiles * z,
          left = center.x * z - span / 2,
          top = center.y * z - span / 2
        c.drawImage(floor, left, top, span, span)
        props.forEach(shadow)
        if (runes) {
          c.globalCompositeOperation = 'lighter'
          c.drawImage(runes, left, top, span, span)
          c.globalCompositeOperation = 'source-over'
        }
        tex.needsUpdate = true
        board.bake?.refresh()
      })
      .catch((error) => console.warn('Using fallback pit floor', error)),
  )
  return plane
}
