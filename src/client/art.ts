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
        ['6d2440', 'M0 120L6 98 28 84 92 84 114 98 120 120Z'],
        ['b84c63', 'M0 120L6 98 28 84 44 88 30 102 26 120Z'],
        ['9c3650', 'M40 67L14 61 37 82Z'],
        ['6d2440', 'M80 67L106 61 83 82Z'],
        ['4b3548', 'M50 48L36 47 29 39 28 30 18 32 17 43 23 54 40 62Z M70 48L84 47 91 39 92 30 102 32 103 43 97 54 80 62Z'],
        ['705069', 'M40 62L23 54 17 43 18 32 22 31 22 42 28 50 44 55Z M80 62L76 55 91 51 97 54Z'],
        ['ff9a3c', 'M18 32L31 23 28 30Z M102 32L89 23 92 30Z'],
        ['9c3650', 'M39 61L50 47 70 47 81 61 82 79 76 95 68 106 52 106 44 95 38 79Z'],
        ['7b2a43', 'M70 47L81 61 82 79 76 95 68 106 60 106 60 72Z'],
        ['c9596f', 'M39 61L50 47 70 47 81 61 60 71Z'],
        ['2f1f2e', 'M38 66L58 76 57 86 42 84Z M82 66L62 76 63 86 78 84Z'],
        ['ffdf7a', 'M41 73L55 80 53 84 44 81Z M79 73L65 80 67 84 76 81Z'],
        ['54203a', 'M36 57L60 69 84 57 82 70 62 79 60 84 58 79 38 70Z'],
        ['2f1f2e', 'M44 90L76 90 72 100 48 100Z'],
        ['ffdf7a', 'M47 90L53 90 50 98Z M54 90L60 90 58 98Z M60 90L66 90 62 98Z M67 90L73 90 70 98Z'],
      ]
    : [
        ['135049', 'M2 120L14 90 38 78 82 78 106 90 118 120Z'],
        ['1f6a5c', 'M2 120L14 90 38 78 28 98 24 120Z'],
        ['c98d62', 'M29 50L91 50 94 66 86 82 34 82 26 66Z'],
        ['a5714d', 'M72 50L91 50 94 66 86 82 70 82Z'],
        ['3cc294', 'M29 44L40 22 56 7 80 1 104 9 88 17 82 28 91 44Z'],
        ['5fe9b3', 'M29 44L40 22 56 7 80 1 64 14 56 28 54 44Z'],
        ['278a6c', 'M74 44L74 24 88 10 104 9 88 17 82 28 91 44Z'],
        ['4bddab', 'M18 45L36 39 84 39 102 45 98 55 78 59 42 59 22 55Z'],
        ['2d9f7b', 'M78 59L84 39 102 45 98 55Z'],
        ['2f1b12', 'M39 60L47 60 49 67 44 73 37 67Z M73 60L81 60 83 67 76 73 71 67Z'],
        ['f6ecc4', 'M40 62L43 62 43 65 40 65Z M74 62L77 62 77 65 74 65Z'],
        ['ddcb92', 'M28 72L46 78 74 78 92 72 86 96 62 120 56 120 34 96Z'],
        ['b5a26d', 'M62 80L74 78 92 72 86 96 62 120Z'],
        ['f6e5ae', 'M60 77L76 75 90 66 94 76 82 88 60 86 38 88 26 76 30 66 44 75Z'],
        ['efb083', 'M52 64L60 60 68 64 71 72 66 80 54 80 49 72Z'],
        ['c4865d', 'M62 80L66 80 71 72 68 64 63 71Z'],
      ]
  return (
    '<svg class="portrait" viewBox="0 0 120 120">' +
    paths.map(([fill, d]) => '<path fill="#' + fill + '" d="' + d + '"/>').join('') +
    '</svg>'
  )
}
