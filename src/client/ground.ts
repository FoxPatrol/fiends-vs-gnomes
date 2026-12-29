import { mid, type World } from '../shared/model.ts'
import { NIGHT } from './consts.ts'

const { size: SIZE, hashX, hashY, hashScale } = NIGHT.noise
let table: Float32Array | undefined
const wrap = (p: number) => ((p % SIZE) + SIZE) % SIZE
const hash = (x: number, y: number) => {
  const n = Math.sin(x * hashX + y * hashY) * hashScale
  return n - Math.floor(n)
}

// Smooth value noise, 0..1, repeating every SIZE cells. Same answer every time, so the ground never shifts.
export function noise(x: number, y: number) {
  if (!table) table = Float32Array.from({ length: SIZE * SIZE }, (_, k) => hash(k % SIZE, Math.floor(k / SIZE)))
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j
  const a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  const left = wrap(i),
    right = wrap(i + 1),
    top = wrap(j) * SIZE,
    low = wrap(j + 1) * SIZE
  return (
    (table[top + left] * (1 - a) + table[top + right] * a) * (1 - b) +
    (table[low + left] * (1 - a) + table[low + right] * a) * b
  )
}

const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16))

// Additive radial light centered on pixel (x, y), radius r pixels.
export function pool(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  const g = c.createRadialGradient(x, y, 0, x, y, r),
    [cr, cg, cb] = rgb(col)
  for (const [s, m] of NIGHT.pool.falloff) g.addColorStop(s, `rgba(${cr},${cg},${cb},${Math.min(1, a * m)})`)
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}

// Paints the whole floor: soft grass, worn lanes, dark rock edges and seams. The per-pixel pass runs on a
// small canvas and is scaled up smooth, which keeps it fast enough to block the page only briefly.
export function paintGround(c: CanvasRenderingContext2D, w: World) {
  const P = NIGHT.paint,
    G = NIGHT.ground,
    W = w.w,
    H = w.h
  // Soft 0..1 mask of the tiles that pass the test, sampled between tile centers.
  const field = (test: (i: number, j: number) => boolean) => {
    const a = new Float32Array(W * H)
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) a[j * W + i] = test(i, j) ? 1 : 0
    const g = (p: number, q: number) => a[Math.min(H - 1, Math.max(0, q)) * W + Math.min(W - 1, Math.max(0, p))]
    return (x: number, y: number) => {
      x -= 0.5
      y -= 0.5
      const i = Math.floor(x),
        j = Math.floor(y),
        u = x - i,
        v = y - j
      return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
    }
  }
  const high = field((i, j) => w.heights[j][i] === 'H' || w.heights[j][i] === 'R')
  const rock = field((i, j) => '#~T'.includes(w.rows[j][i]))
  const seam = field((i, j) => '*$'.includes(w.rows[j][i]))
  const gold = field((i, j) => w.rows[j][i] === '$')
  const lows = G.lane.map(rgb),
    highs = G.grass.map(rgb),
    pit = G.pit.map(rgb)
  const dirt = rgb(G.dirt),
    lip = rgb(G.lip),
    blue = rgb(G.seam),
    goldSeam = rgb(G.goldSeam),
    cliff = rgb(G.cliff),
    seamColor = [0, 0, 0]
  const center = mid(w.pit)
  const painted = document.createElement('canvas')
  painted.width = W * P.pxPerTile
  painted.height = H * P.pxPerTile
  const pc = painted.getContext('2d')!,
    im = pc.createImageData(painted.width, painted.height),
    d = im.data,
    col = new Float64Array(3)
  // Moves the pixel toward a color. Shared buffer, so the loop allocates nothing.
  const mix = (to: number[], amount: number) => {
    for (let n = 0; n < 3; n++) col[n] += (to[n] - col[n]) * amount
  }
  for (let y = 0, k = 0; y < painted.height; y++)
    for (let x = 0; x < painted.width; x++, k += 4) {
      const X = (x + 0.5) / P.pxPerTile,
        Y = (y + 0.5) / P.pxPerTile
      const n1 = noise(X * P.broad, Y * P.broad),
        n2 = noise(X * P.mid + P.seedMid[0], Y * P.mid + P.seedMid[1]),
        n3 = noise(X * P.fine + P.seedFine[0], Y * P.fine + P.seedFine[1])
      const wx = X + (n2 - 0.5) * P.warp,
        wy = Y + (noise(X * P.mid + P.seedWarp[0], Y * P.mid + P.seedWarp[1]) - 0.5) * P.warp
      const hi = high(wx, wy) > 0.5
      const pal = hi ? highs : lows
      const t = n1 * P.weights[0] + n2 * P.weights[1] + n3 * P.weights[2]
      const p = t < P.split ? pal[2] : pal[0],
        q = t < P.split ? pal[0] : pal[1],
        m = Math.min(1, Math.max(0, (t - (t < P.split ? P.split - P.width : P.split)) / P.width)),
        s = P.shade[0] + n3 * P.shade[1]
      for (let n = 0; n < 3; n++) col[n] = (p[n] + (q[n] - p[n]) * m) * s
      const ro = rock(wx, wy)
      if (!hi) {
        // worn dirt in the middle of the lanes, away from the rock
        const worn =
          (noise(X * P.wear + P.seedWear[0], Y * P.wear + P.seedWear[1]) - 0.5) * P.wornSpan +
          (n2 - 0.5) * P.wornMid -
          ro * P.rockWear
        if (worn > 0) mix(dirt, Math.min(P.dirtMax, worn * P.dirtGain))
        mix(cliff, Math.min(P.cliffMax, ro * P.cliffGain))
      } else {
        mix(cliff, ro * P.highCliff)
        if (ro > P.lipBand[0] && ro < P.lipBand[1]) mix(lip, P.lipMix)
      }
      const se = seam(wx, wy)
      if (se > P.seamEdge) {
        // gold seams lean from blue toward gold-brown
        const gr = Math.min(1, gold(wx, wy) / se),
          amount = Math.min(P.seamMax, se * P.seamGain)
        for (let n = 0; n < 3; n++) seamColor[n] = blue[n] + (goldSeam[n] - blue[n]) * gr
        mix(seamColor, amount)
      }
      const dist = Math.hypot(X - center.x, Y - center.y) + (n2 - 0.5) * P.pitJitter
      if (dist < P.pitRadius)
        // round, dark floor in place of the red square
        mix(pit[n1 > P.pitHigh ? 1 : n1 < P.pitLow ? 2 : 0], Math.min(1, (P.pitRadius - dist) / P.pitEdge))
      d[k] = col[0]
      d[k + 1] = col[1]
      d[k + 2] = col[2]
      d[k + 3] = 255
    }
  pc.putImageData(im, 0, 0)
  c.drawImage(painted, 0, 0, c.canvas.width, c.canvas.height)
}
