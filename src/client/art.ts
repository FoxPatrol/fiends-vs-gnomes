// The menu is a static, seeded silhouette painting. No texture downloads.
export function landscape(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  let seed = 13
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  canvas.width = innerWidth
  canvas.height = innerHeight
  const scale = Math.max(innerWidth / 1900, innerHeight / 1050)
  c.translate(innerWidth * 0.753, innerHeight * 0.245)
  c.scale(scale, scale)
  function poly(color: string, ...v: number[]) {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i < v.length; i += 2) c.lineTo(v[i], v[i + 1])
    c.fill()
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function glow(x: number, y: number, r: number, color: string, fade: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, fade)
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  function disc(x: number, y: number, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  const g = c.createLinearGradient(0, -300, 0, 570)
  ;['#081622', '#133147', '#376276', '#779998', '#c19869', '#344c57'].forEach((col, i) =>
    g.addColorStop(i / 5, col),
  )
  c.fillStyle = g
  c.fillRect(-2200, -500, 3200, 1700)
  for (let i = 0; i < 650; i++) disc(rnd() * 1800 - 1250, rnd() * 500 - 350, rnd() * 1.5, '#ffecbb88')
  glow(0, 0, 355, '#ffe7a389', '#ffe6ab00')
  disc(0, 0, 118, '#ffe2a6')
  disc(-3, -2, 114, '#ffedbe')
  for (let i = 0; i < 125; i++) {
    const x = rnd() * 1450 - 950,
      y = rnd() * 315 - 100,
      w = 80 + rnd() * 280
    poly(
      '#d4cda322',
      x,
      y,
      x + w * 0.35,
      y - 5,
      x + w * 0.55,
      y - rnd() * 20,
      x + w,
      y - 4,
      x + w * 0.6,
      y + 2,
    )
  }
  for (let j = 0; j < 3; j++) {
    const pts: number[] = []
    for (let i = -1100; i <= 700; i += 13) {
      const y =
        145 +
        j * 80 +
        45 * Math.sin(i / 76 + j * 3) +
        30 * Math.sin(i / 36) +
        rnd() * 20 +
        95 * Math.cos(i / 145)
      pts.push(i, y)
    }
    poly(['#466474', '#304e62', '#20394b'][j], ...pts, 700, 795, -1100, 795)
  }
  const ink = '#102432'
  function tower(x: number, y: number, w: number, h: number, roof: number, col: string, flag = false) {
    rect(x - w * 0.5, y, w, h, col)
    rect(x - w * 0.6, y - 2, w * 1.2, 12, col)
    poly(col, x - w * 0.73, y, x - w * 0.47, y - 14, x, y - roof, x + w * 0.46, y - 17, x + w * 0.72, y)
    rect(x - 1, y - roof - 21, 2, 28, col)
    if (flag)
      poly(
        '#9c402e',
        x,
        y - roof - 21,
        x + 32,
        y - roof - 17,
        x + 67,
        y - roof - 25,
        x + 43,
        y - roof - 14,
        x + 69,
        y - roof - 10,
        x + 34,
        y - roof - 6,
        x,
        y - roof - 10,
      )
    rect(x - w / 2, y + 12, w * 0.15, h * 0.88, '#a0805733')
    for (let j = 22; j < h - 10; j += 29)
      for (let k = -1; k <= 1; k++)
        if (rnd() > 0.45) {
          const a = x + k * w * 0.23
          rect(a, y + j, 2.7, 10, '#ffc064')
          glow(a, y + j + 4, 10, '#ff962745', '#fb8f2500')
        }
  }
  tower(-96, 131, 31, 195, 77, '#263944')
  tower(58, 103, 39, 231, 96, '#273b46')
  tower(-42, 66, 50, 239, 116, '#182c38', true)
  tower(-6, 132, 46, 206, 81, ink)
  tower(-65, 162, 28, 186, 62, ink)
  tower(112, 201, 32, 158, 64, ink, true)
  for (let j = 0; j < 2; j++) {
    const x = -174 - j * 34,
      y = 233 + j * 54
    rect(x, y, 328 + j * 80, 110, ink)
    for (let k = 0; k < 32; k++) rect(x + k * 12, y - 8, 7, 10, ink)
    tower(x, y - 38 + j * 24, 42, 138, 68, ink, true)
    tower(x + 330 + j * 70, y - 16, 40, 120, 67, ink)
  }
  tower(-12, 229, 68, 118, 95, '#0c1e2a')
  poly('#ffb459', -24, 348, -24, 310, -13, 296, -2, 310, -2, 348)
  glow(-13, 326, 62, '#ff9b3988', '#ff8c2700')
  function pine(x: number, y: number, h: number, color: string) {
    rect(x - h * 0.017, y - h * 0.85, h * 0.034, h * 0.86, color)
    for (let i = 0; i < 11; i++) {
      const a = y - h + i * h * 0.074,
        w = h * (0.035 + i * 0.013) * (0.73 + rnd() * 0.55)
      poly(
        color,
        x,
        a,
        x - w * 0.65,
        a + h * 0.122,
        x - w,
        a + h * 0.16,
        x - w * 0.44,
        a + h * 0.145,
        x,
        a + h * 0.19,
        x + w,
        a + h * 0.159,
        x + w * 0.5,
        a + h * 0.098,
      )
    }
  }
  for (let j = 0; j < 4; j++) {
    const color = ['#112532', '#0d202c', '#0a1a24', '#07121a'][j],
      pts: number[] = []
    for (let x = -1300; x < 800; x += 10) {
      const y =
        337 +
        j * 126 +
        Math.sin(x / 77 + j) * 23 +
        Math.min(96, Math.abs(x) * 0.28) -
        Math.abs(x + 80) * j * 0.16 +
        rnd() * 14
      pts.push(x, y)
      if (Math.abs(x) > 200 || j > 0) pine(x, y + 15, (28 + rnd() * 86) * (1 + j * 0.29), color)
    }
    poly(color, ...pts, 850, 1050, -1300, 1050)
    if (j < 3) glow(-160 + j * 100, 565, 325, '#548c9655', '#42647400')
  }
  for (let i = 0; i < 11; i++) pine(318 + rnd() * 245, 800, 400 + rnd() * 490, '#061019')
  for (let i = 0; i < 175; i++) {
    const x = rnd() * 1300 - 870,
      y = 300 + rnd() * 590
    glow(x, y, 10, '#ffa03055', '#ff8d1500')
    disc(x, y, rnd() * 2, '#ffd072')
  }
}

// Angular team portraits, also used in the command panel.
export function portrait(hunt: boolean) {
  const paths = hunt
    ? [
        ['ffb36b', 'M16 7L30 32 53 44 43 57 19 42 13 27Z M107 0L103 27 88 43 100 52 114 29Z'],
        ['943635', 'M37 27L57 34 71 21 91 33 104 54 98 82 109 118 26 118 27 71 42 49Z'],
        ['e15a3e', 'M53 36L71 21 93 34 98 45 80 37 74 53Z M32 66L41 42 70 58 47 60 41 72Z'],
        ['461d28', 'M32 63L48 55 74 60 95 50 88 70 65 80 71 96 48 93Z'],
        ['ffdc87', 'M43 57L60 61 51 65Z M71 61L86 56 77 64Z'],
        ['ba4238', 'M45 73L64 65 80 69 84 85 61 101 46 92Z'],
        ['351725', 'M43 83L63 77 83 80 65 88Z'],
        ['ffe1a0', 'M43 88L37 70 51 84Z M74 84L87 66 81 88Z'],
        ['2a1926', 'M0 120L8 92 31 77 48 101 71 109 103 77 120 86 120 120Z'],
        ['a13433', 'M4 104L24 72 44 113 22 98Z M87 112L117 70 110 107Z'],
      ]
    : [
        ['103a38', 'M2 120L23 80 34 34 59 9 95 28 113 82 117 120Z'],
        ['398471', 'M20 85L30 35 58 8 85 17 103 39 90 60 77 39 51 36Z'],
        ['66b695', 'M18 84L30 35 59 8 46 31 35 45Z M59 8L87 17 99 35 78 22Z'],
        ['0d2429', 'M24 79L40 40 77 25 99 43 91 78 63 102Z'],
        ['fbd187', 'M19 72L37 40 78 23 99 41 77 29 42 45Z'],
        ['d89362', 'M79 44L119 33 88 62Z'],
        ['a06850', 'M37 56L64 44 81 52 77 77 54 89 41 74Z'],
        ['f1be84', 'M37 56L59 44 53 60 47 67 52 70 45 77 40 72Z'],
        ['123037', 'M35 64L54 72 82 59 80 92 62 100 38 81Z'],
        ['afffce', 'M39 54L50 57 44 60Z M53 58L70 53 60 60Z'],
        ['338370', 'M-5 120L27 80 62 98 102 59 121 103 113 120Z'],
        ['0d3a3b', 'M14 120L38 94 60 104 98 77 82 112 102 120Z'],
        ['efc276', 'M19 81L58 102 103 66 60 108Z M51 107L60 98 67 108 59 118Z'],
      ]
  return (
    '<svg class="portrait" viewBox="0 0 120 120">' +
    paths.map(([fill, d]) => '<path fill="#' + fill + '" d="' + d + '"/>').join('') +
    '</svg>'
  )
}
