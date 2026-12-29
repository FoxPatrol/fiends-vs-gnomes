import * as T from 'three'
import type { Board } from './board.ts'
import type { Place } from './models.ts'
import { Batch, type Part } from './shapes.ts'
import { blue, gold, rock } from './paint.ts'
import { mini } from './minimap.ts'
import { paintRamp, rampPoint } from './terrain.ts'
import { BASALT, DEN_ART as D } from './consts.ts'
import { den } from '../shared/balance.ts'
import { mid } from '../shared/model.ts'

// Paints the floor, minimap and terrain mesh, and places the scenery models. Returns the terrain mesh.
export function buildLand(board: Board) {
  const w = board.w
  const z = 16
  board.floor.width = w.w * z
  board.floor.height = w.h * z
  board.map.width = mini.width = w.w * 3
  board.map.height = mini.height = w.h * 3
  const c = board.floor.getContext('2d')!,
    m = board.map.getContext('2d')!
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
        n = Math.abs(Math.sin(i * 17 + j * 161) * 418.39) % 1
      const blocked = '#~T'.includes(k)
      const height = board.ground.at(x, y)
      const high = w.heights[j][i] === 'H'
      const ramp = w.heights[j][i] === 'R'
      const col = (
        { '#': rock, '~': '#337ba1', T: '#244b43', '*': blue, $: gold, D: '#8e4741' } as Record<string, string>
      )[k]
      m.fillStyle = col || (high ? '#81ae71' : ramp ? '#f7cf8e' : '#425951')
      m.fillRect(i * 3, j * 3, 3, 3)
      c.fillStyle =
        col ||
        (high ? ['#709d5a', '#739e5b', '#739956', '#6b9554'] : ['#425f55', '#446155', '#48645a', '#466458'])[
          Math.floor(n * 4)
        ]
      c.fillRect(i * z, j * z, z, z)
      if (high || (!blocked && k === '.')) {
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          if (w.heights[j + dy]?.[i + dx] === 'R' || !'#~T'.includes(w.rows[j + dy]?.[i + dx] ?? '')) continue
          const edge = high ? 2 : 6
          c.fillStyle = high ? '#c3d883' : '#12232577'
          c.fillRect(i * z + (dx > 0 ? z - edge : 0), j * z + (dy > 0 ? z - edge : 0), dx ? edge : z, dy ? edge : z)
        }
      }
      c.fillStyle = '#182a3718'
      c.fillRect(i * z, j * z, z, 1)
      c.fillRect(i * z, j * z, 1, z)
      if (!blocked && n > 0.66) {
        c.fillStyle = '#b9da943b'
        c.fillRect(i * z + 4, j * z + 6, 2, 1)
        c.fillRect(i * z + 7, j * z + 4, 1, 1)
      }
      const spot = { x, y, z: height, turn: n * 5 }
      if (k === '#') {
        const { belt, minHeight, heightSpread } = BASALT
        const cliff = w.heights
          .slice(Math.max(0, j - belt), j + belt + 1)
          .some((row) => row.slice(Math.max(0, i - belt), i + belt + 1).includes('H'))
        const place: Place = { ...spot }
        if (cliff) {
          place.scaleY = minHeight + heightSpread * n
          // Keep the taller columns and their broken feet off the lanterns.
          const rampAt = (dx: number, dy: number) => Number(w.heights[j + dy]?.[i + dx] === 'R')
          const dx = rampAt(-1, 0) - rampAt(1, 0)
          const dy = rampAt(0, -1) - rampAt(0, 1)
          if (dx || dy) {
            place.x += dx * BASALT.setback
            place.y += dy * BASALT.setback
            place.z = board.ground.at(place.x, place.y)
            place.scaleY = Math.min(place.scaleY, BASALT.shoulderHeight)
          }
        }
        stand(cliff ? 'basalt' : 'boulder', place, [
          [
            'ball',
            x,
            y,
            0.3 + height * 0.65,
            1.47,
            1.32 + n * 0.7 + height * 0.4,
            1.42,
            height > 0.2 ? '#8a8869' : n > 0.5 ? '#657377' : '#53616b',
            n * 5,
          ],
        ])
      }
      if (k === 'T')
        stand('pine', { ...spot, z: 0 }, [
          ['cone', x, y, 1.15, 1.68, 2 + n, 1.68, n > 0.5 ? '#25614a' : '#194837', n * 5],
        ])
      if (k === '*' || k === '$')
        stand(k === '*' ? 'crystal-seam' : 'gold-seam', spot, [
          ['gem', x, y, 0.8 + height, 0.91, 1.75 + n, 0.94, col, n * 5],
        ])
    }
  for (const plot of w.plots) {
    paintRamp(c, plot, z)
    for (const depth of [0.12, 2.88])
      for (const offset of [-0.03, 4.03]) {
        const { x, y } = rampPoint(plot, depth, offset),
          base = board.ground.at(x, y)
        stand('ramp-beacon', { x, y, z: base, turn: 0 }, [
          ['pillar', x, y, base + 0.5, 0.51, 1.05, 0.51, '#443a32'],
          ['pillar', x, y, base + 1.02, 0.58, 0.17, 0.58, '#b3894f'],
          ['gem', x, y, base + 1.37, 0.37, 0.75, 0.37, '#ffb747'],
        ])
      }
  }
  const center = mid(w.pit)
  c.strokeStyle = '#ed955e'
  c.lineWidth = 1.5
  for (const r of [2.4, 4.6, 5]) {
    c.beginPath()
    c.arc(center.x * z, center.y * z, r * z, 0, Math.PI * 2)
    c.stroke()
  }
  for (const name of Object.keys(den.props) as (keyof typeof den.props)[]) {
    const { turn, color } = D.props[name]
    const x = center.x + den.props[name].x,
      y = center.y + den.props[name].y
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
    stand(name, { x, y, z: 0, turn }, [['gem', x, y, 1, 1, 1, 1, color]])
  }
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
      board.models.load(name, () => {
        board.land.remove(batch.group)
        batch.dispose()
        board.models.place(board.land, name, places)
      })
  }
  const tex = new T.CanvasTexture(board.floor)
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.NearestFilter
  const geo = new T.PlaneGeometry(w.w, w.h, w.w, w.h)
  const points = geo.attributes.position
  for (let i = 0; i < points.count; i++) points.setZ(i, board.ground.vertices[i])
  const plane = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex }))
  plane.rotation.x = -Math.PI / 2
  plane.position.set(w.w / 2, 0, w.h / 2)
  return plane
}
