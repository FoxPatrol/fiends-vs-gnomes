// Run with Node from the project root. Canvas uses the same pixel coordinates as the brief.
import { studio, savePng } from './studio.ts'

await studio(async (page) => {
  const tiles = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const images = {}
    const save = (name) => {
      images[name] = canvas.toDataURL()
    }
    const { sin, cos, PI, floor } = Math
    const turn = 2 * PI
    let seed = 4712
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
    function start(size, frames = 1) {
      canvas.width = size * frames
      canvas.height = size
      ctx.translate(size / 2, size / 2)
    }
    function polygon(points, color, outline, width) {
      ctx.beginPath()
      for (const [x, y] of points) ctx.lineTo(x, y)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      if (outline) {
        ctx.lineWidth = width
        ctx.strokeStyle = outline
        ctx.stroke()
      }
    }
    const polar = (a, r) => [cos(a) * r, sin(a) * r]
    start(1024)
    ctx.fillStyle = '#220f1c'
    ctx.beginPath()
    ctx.arc(0, 0, 423, 0, turn)
    ctx.fill()
    const stone = ['#38182c', '#412033', '#4a2338', '#522539', '#5e2a3e']
    let inner = 0
    for (const [outer, count] of [
      [85, 8],
      [165, 10],
      [248, 14],
      [336, 18],
      [422, 22],
      [488, 24],
    ]) {
      const step = turn / count
      const offset = random() * step
      for (let i = 0; i < count; i++) {
        const a = offset + i * step
        const point = (t, r) => polar(a + t * step, r)
        const edge = outer === 488
        const radius = edge ? 432 + random() * 54 : outer
        const block = [point(0, inner + 4), point(0, radius - 8), point(0.09, radius)]
        for (let j = 1; j < 8; j++) block.push(point(j / 8, radius - (edge ? random() * 14 : 0)))
        block.push(point(0.95, radius), point(1, radius - 5), point(1, inner + 5), point(0.94, inner))
        for (let j = 7; j >= 0; j--) block.push(point(j / 8, inner))
        polygon(block, stone[floor(random() * stone.length)], '#241121', 4)
        polygon([block[1], block[2], block[5], point(0.13, radius - 5)], '#b45f6938')
        if (random() < 0.36)
          polygon(
            [
              point(0.4, radius),
              point(0.46, radius - 13),
              point(0.41, radius - 21),
              point(0.54, radius - 47),
              point(0.44, radius - 21),
              point(0.49, radius - 13),
              point(0.46, radius),
            ],
            '#241121',
          )
      }
      inner = outer
    }
    save('pit-floor')

    start(2048)
    const unit = 2048 / 17
    const carving = new Path2D()
    for (const r of [3, 6, 6.35]) {
      carving.moveTo(unit * r, 0)
      carving.arc(0, 0, unit * r, 0, turn)
    }
    const signs = [
      [
        [
          [-52, 62],
          [0, -83],
          [52, 62],
        ],
        [
          [0, -10],
          [0, 85],
        ],
      ],
      [
        [
          [0, -83],
          [62, 0],
          [0, 83],
          [-62, 0],
          [0, -83],
        ],
        [
          [0, -18],
          [0, 18],
        ],
      ],
      [
        [
          [-55, -70],
          [-30, 70],
        ],
        [
          [30, -70],
          [55, 70],
        ],
        [
          [-42, 12],
          [42, -12],
        ],
      ],
    ]
    for (let i = 0; i < 12; i++) {
      const a = (i * turn) / 12
      for (const line of signs[i % 3])
        line.forEach(([x, y], j) => {
          y -= 4.5 * unit
          carving[j ? 'lineTo' : 'moveTo'](x * cos(a) - y * sin(a), x * sin(a) + y * cos(a))
        })
    }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    function stroke(width, color, alpha = 1) {
      ctx.globalAlpha = alpha
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.stroke(carving)
    }
    for (let w = 140; w > 20; w -= 2) stroke(w, '#ff3a08', 0.2 * ((140 - w) / 120) ** 2)
    stroke(20, '#ff5a14')
    stroke(11, '#ff9a3c')
    stroke(5, '#fff0c4')
    save('pit-runes')
    // Sample periodic noise on a torus. Warp the banks and stretch finer curls along them.
    start(512)
    function noise(n) {
      const field = Array.from({ length: n * n }, random)
      const sample = (x, y) => field[(x & (n - 1)) + n * (y & (n - 1))]
      const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t)
      return (x, y) => {
        x *= n
        y *= n
        const i = floor(x),
          j = floor(y)
        const row = (k) => mix(sample(i, k), sample(i + 1, k), x - i)
        return mix(row(j), row(j + 1), y - j)
      }
    }
    const [warp, bank, roll, detail, fine] = [4, 8, 16, 32, 64].map(noise)
    const mist = ctx.createImageData(512, 512)
    for (let i = 0; i < 512 * 512; i++) {
      const x = (i % 512) / 511,
        y = floor(i / 512) / 511
      const u = x + 0.19 * warp(x, y) + 0.036 * bank(y, x)
      const v = y + 0.17 * warp(y, x) + 0.042 * roll(x, y)
      const cloud =
        0.43 * warp(u, v) + 0.29 * bank(u, v) + 0.17 * roll(u, v) + 0.08 * detail(u, v) + 0.03 * fine(u, v)
      const curl = 1 - Math.abs(2 * detail(u, v * 3) - 1)
      const density = Math.min(1, Math.max(0, (cloud - 0.25) * 1.85 + 0.09 * curl ** 4))
      mist.data.set([74 + 70 * density, 92 + 75 * density, 138 + 85 * density, 153 + 76 * density], 4 * i)
    }
    ctx.putImageData(mist, 0, 0)
    save('mist')

    start(256, 6)
    const puffs = Array.from({ length: 11 }, (_, i) => ({
      angle: (turn * (i + random() * 0.6)) / 11,
      distance: 63 + random() * 32,
      size: 18 + random() * 15,
      spin: random() * turn,
    }))
    for (let frame = 0; frame < 6; frame++) {
      const t = frame / 5
      ctx.globalAlpha = 1 - 0.93 * t ** 2
      for (const puff of puffs) {
        ctx.save()
        ctx.translate(...polar(puff.angle, puff.distance * (0.08 + 0.92 * (2 * t - t * t))))
        ctx.rotate(puff.spin + t * 0.5)
        const radius = puff.size * [0.52, 1, 0.91, 0.68, 0.44, 0.21][frame]
        const rim = Array.from({ length: 7 }, (_, i) => polar((turn * i) / 7, radius * (i % 2 ? 0.87 : 1)))
        polygon(rim, '#686882')
        polygon([rim[0], rim[1], rim[2], rim[3], rim[4], [radius * 0.3, -radius * 0.3]], '#b0aab0')
        polygon([rim[1], rim[2], rim[3], [0, 0]], '#e8decd')
        ctx.restore()
      }
      ctx.translate(256, 0)
    }
    save('fx-dust')

    start(256)
    const rays = [119, 61, 83, 114, 69, 105, 66, 117, 74]
    for (const scale of [1, 0.63]) {
      const points = []
      rays.forEach((length, i) => {
        const angle = ((i + 0.13) * turn) / rays.length
        points.push(polar(angle, length * scale), polar(angle + PI / rays.length, 32 * scale))
      })
      polygon(points, scale === 1 ? '#ffcd60' : '#fff6d6')
    }
    save('fx-hit')
    return images
  })
  for (const [name, url] of Object.entries(tiles)) await savePng('src/client/textures/' + name + '.png', url)
})
