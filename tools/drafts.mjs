import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://draft.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    return file === '/'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
        })
      : route.fulfill({ path: resolve('node_modules/three' + file) })
  })
  await page.goto('http://draft.local/')
  await page.exposeFunction('saveDraft', async (name, png, model) => {
    const dir = 'art/' + name
    await mkdir(dir, { recursive: true })
    await writeFile(dir + '/draft.png', Buffer.from(png.split(',')[1], 'base64'))
    await writeFile(dir + '/draft.glb', Buffer.from(model, 'base64'))
  })
  await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFExporter } = await import('/examples/jsm/exporters/GLTFExporter.js')
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(960, 960)
    const scene = new T.Scene()
    scene.add(new T.HemisphereLight(0xfffaff, 0xb7bddf, 1.65))
    for (const [x, y, z, p] of [
      [-4, 7, 5, 2.1],
      [2, 4, -5, 2.4],
    ]) {
      const light = new T.DirectionalLight(0xfff4dd, p)
      light.position.set(x, y, z)
      scene.add(light)
    }
    const ink = 0x203042,
      stone = 0x89969c,
      light = 0xd8dacf,
      brass = 0xe6a649,
      gold = 0xffdb76,
      wood = 0x784332,
      oak = 0xb36940,
      teal = 0x116c67,
      mint = 0x4bddab,
      ice = 0x75edff,
      blue = 0x348add,
      red = 0xcc4141,
      plum = 0x662038,
      violet = 0x9151c4,
      bone = 0xffe6b3
    let group
    const materials = new Map()
    function mesh(geo, c, x, y, z) {
      if (!materials.has(c)) materials.set(c, new T.MeshStandardMaterial({ color: c, flatShading: true }))
      const m = new T.Mesh(geo, materials.get(c))
      m.position.set(x, y, z)
      group.add(m)
      return m
    }
    const box = (c, x, y, z, w, h, d) => mesh(new T.BoxGeometry(w, h, d), c, x, y, z)
    const drum = (c, x, y, z, r, h, top = r, n = 8) => mesh(new T.CylinderGeometry(top, r, h, n), c, x, y, z)
    function orb(c, x, y, z, w, h = w, d = w) {
      const m = mesh(new T.DodecahedronGeometry(1), c, x, y, z)
      m.scale.set(w, h, d)
      return m
    }
    function gem(c, x, y, z, r, h) {
      const m = mesh(new T.OctahedronGeometry(1), c, x, y, z)
      m.scale.set(r, h, r)
      return m
    }
    const sides = [-1, 1]
    function post(x, z, h, c) {
      drum(wood, x, h / 2, z, 0.085, h)
      for (const y of [0.15, h - 0.12, h]) drum(brass, x, y, z, 0.114, 0.08)
      gem(c, x, h + 0.19, z, 0.15, 0.25)
    }
    function elf(c, armor) {
      drum(c, 0, 0.68, 0, 0.55, 0.93, 0.32)
      drum(brass, 0, 0.28, 0, 0.556, 0.08, 0.54)
      drum(wood, 0, 0.77, 0, 0.45, 0.13)
      gem(gold, 0, 0.77, 0.45, 0.095, 0.13)
      orb(armor, 0, 1.52, -0.04, 0.55, 0.58, 0.53)
      drum(c, 0, 1.14, 0, 0.57, 0.18, 0.39)
      orb(ink, 0, 1.49, 0.31, 0.405, 0.36, 0.25)
      gem(brass, 0, 1.88, 0.36, 0.105, 0.17)
      for (const i of sides) {
        box(wood, i * 0.24, 0.14, 0.08, 0.31, 0.28, 0.48)
        orb(c, i * 0.47, 0.92, 0.05, 0.22, 0.33, 0.23)
        orb(armor, i * 0.47, 1.1, 0, 0.27, 0.19, 0.3)
        orb(wood, i * 0.55, 0.85, 0.27, 0.145)
        gem(bone, i * 0.54, 1.55, 0, 0.105, 0.32).rotation.z = -i * 1.12
        box(gold, i * 0.135, 1.52, 0.535, 0.127, 0.047, 0.034).rotation.z = i * 0.19
      }
      post(0.71, 0.28, 1.88, gold)
      if (armor === light) {
        drum(ink, -0.58, 0.85, 0.44, 0.43, 0.12).rotation.x = Math.PI / 2
        drum(brass, -0.58, 0.85, 0.51, 0.36, 0.06).rotation.x = Math.PI / 2
        gem(red, -0.58, 0.85, 0.58, 0.17, 0.26)
        orb(red, 0, 2, -0.12, 0.13, 0.26, 0.38)
      } else drum(armor, 0, 2, -0.18, 0.32, 0.49, 0).rotation.x = -0.58
    }
    function troll(big) {
      const skin = big ? red : 0xa32d58
      orb(skin, 0, 1.31, -0.15, 0.88, 0.98, 0.69)
      drum(plum, 0, 0.78, 0, 0.78, 0.68, 0.59)
      drum(ink, 0, 1, 0, 0.756, 0.19)
      box(brass, 0, 1, 0.75, 0.32, 0.24, 0.1)
      orb(skin, 0, 2, 0.29, 0.69, 0.65, 0.6)
      orb(plum, 0, 1.8, 0.72, 0.56, 0.34, 0.36)
      orb(skin, 0, 2, 0.9, 0.27, 0.17, 0.18)
      for (const i of sides) {
        orb(plum, i * 0.4, 0.32, 0.12, 0.38, 0.43, 0.51)
        orb(skin, i * 0.92, 1.39, 0, 0.44, 0.68, 0.46).rotation.z = i * 0.35
        orb(ink, i * 0.89, 1.79, -0.08, 0.56, 0.37, 0.56)
        drum(brass, i * 1.1, 1.11, 0.16, 0.37, 0.18)
        orb(skin, i * 1.1, 0.88, 0.25, 0.39)
        box(gold, i * 0.23, 2.14, 0.818, 0.21, 0.076, 0.06).rotation.z = i * 0.27
        drum(bone, i * 0.31, 1.88, 0.995, 0.092, 0.325, 0).rotation.z = -i * 0.22
        if (big) drum(bone, i * 0.51, 2.54, 0.18, 0.2, 0.77, 0).rotation.z = -i * 0.44
        for (const z of [-0.24, 0.16]) drum(stone, i * 0.95, 2.12, z, 0.13, 0.45, 0)
      }
      if (big) {
        drum(wood, 1.25, 1.13, 0.61, 0.082, 1.83)
        box(stone, 1.25, 1.93, 0.61, 0.91, 0.53, 0.54)
        box(ink, 1.25, 1.93, 0.61, 0.32, 0.59, 0.6)
        gem(brass, 1.25, 1.93, 0.93, 0.12, 0.18)
      } else drum(gold, 0, 2.68, 0.22, 0.22, 0.6, 0)
    }
    function plinth(c) {
      box(ink, 0, 0.12, 0, 2, 0.24, 2)
      box(c, 0, 0.27, 0, 1.92, 0.1, 1.92)
    }
    function house(c, kind) {
      plinth(wood)
      box(light, 0, 0.83, 0, 1.66, 1.08, 1.5)
      for (const i of sides) {
        for (const j of sides) box(wood, i * 0.79, 0.86, j * 0.72, 0.16, 1.16, 0.16)
        for (const x of [-0.48, 0, 0.48]) {
          box(wood, i * 0.835, 0.86, x, 0.06, 0.54, 0.35)
          box(gold, i * 0.87, 0.87, x, 0.025, 0.42, 0.23)
        }
        box(wood, i * 0.32, 0.7, 0.8, 0.1, 0.79, 0.09)
        box(c, i * 0.57, 1.06, 0.78, 0.22, 0.46, 0.05)
      }
      box(wood, 0, 0.69, 0.777, 0.59, 0.77, 0.08)
      box(brass, 0, 1.11, 0.83, 0.8, 0.1, 0.12)
      box(stone, 0, 0.34, 0.93, 0.83, 0.12, 0.29)
      for (let j = 0; j < 3; j++)
        drum(c, 0, 1.48 + j * 0.245, 0, 1.53 - j * 0.39, 0.36, 1 - j * 0.39, 4).rotation.y = Math.PI / 4
      drum(brass, 0, 2.19, 0, 0.26, 0.12)
      if (kind === 'Hearth') {
        box(stone, 0.55, 1.97, -0.34, 0.4, 0.94, 0.38)
        box(ink, 0.55, 2.45, -0.34, 0.49, 0.15, 0.49)
        gem(gold, 0, 2.42, 0, 0.22, 0.39)
        gem(gold, 0, 0.78, 0.84, 0.17, 0.25)
      } else if (kind === 'Market') {
        for (let i = -3; i <= 3; i++)
          box(i % 2 ? bone : c, i * 0.27, 1.27, 1, 0.27, 0.14, 0.92).rotation.x = 0.26
        for (const i of sides) box(wood, i * 0.88, 0.79, 1.37, 0.07, 0.98, 0.07)
        box(wood, 0, 0.5, 1.22, 1.83, 0.47, 0.41)
        for (let i = -4; i <= 4; i++) orb([mint, red, gold][(i + 4) % 3], i * 0.18, 0.79, 1.21, 0.12)
      } else if (kind === 'Depot') {
        for (const x of [-0.61, 0.62]) {
          box(oak, x, 0.51, 0.99, 0.5, 0.5, 0.5)
          box(wood, x, 0.51, 1.25, 0.65, 0.074, 0.04).rotation.z = 0.76
        }
        for (const i of [-1, 0, 1])
          gem(ice, 0.22 * i, 2.38, 0, 0.16, 0.49 - Math.abs(i) * 0.16).rotation.z = -i * 0.48
      } else if (kind === 'Library') {
        for (const i of sides) {
          drum(stone, i * 0.83, 1.18, 0.76, 0.21, 1.85)
          drum(c, i * 0.83, 2.29, 0.76, 0.32, 0.62, 0)
          box(bone, i * 0.21, 2.47, 0, 0.43, 0.11, 0.5).rotation.z = i * 0.29
        }
        gem(violet, 0, 2.87, 0, 0.13, 0.27)
      } else {
        for (const i of sides) box(light, 0, 1.65, 1, 0.1, 1.18, 0.08).rotation.z = i * 0.78
        drum(ink, 0, 1.58, 1.08, 0.33, 0.1).rotation.x = Math.PI / 2
        gem(brass, 0, 1.6, 1.16, 0.18, 0.27)
      }
    }
    function spire(lamp) {
      plinth(teal)
      drum(stone, 0, 1.05, 0, 0.81, 1.6, 0.5)
      for (const [y, r] of [
        [0.5, 0.88],
        [1.68, 0.7],
        [1.9, 0.94],
        [2.12, 0.8],
      ])
        drum(y === 1.9 ? teal : brass, 0, y, 0, r, 0.22)
      gem(lamp ? gold : ice, 0, 2.73, 0, 0.56, 0.82)
      for (const i of sides)
        for (const j of sides)
          drum(ink, i * 0.51, lamp ? 2.67 : 2.4, j * 0.51, 0.115, lamp ? 1.38 : 0.82, lamp ? 0.115 : 0)
      if (lamp) drum(teal, 0, 3.54, 0, 1, 0.63, 0.1)
      gem(lamp ? gold : ice, 0, 1.03, 0.674, 0.18, 0.38)
    }
    function wall(magic) {
      plinth(magic ? violet : stone)
      if (magic) {
        for (let i = -2; i <= 2; i++)
          for (const j of sides)
            gem(i % 2 ? ice : violet, i * 0.37, 1.31, j * 0.36, 0.35, 1.25 - Math.abs(i) * 0.27)
      } else {
        for (let k = 0; k < 3; k++)
          for (const i of sides)
            for (const j of sides)
              box(k === 1 ? stone : light, i * 0.48, 0.52 + k * 0.4, j * 0.48, 0.946, 0.383, 0.946)
        box(teal, 0, 1.56, 0, 2, 0.19, 2)
        for (const i of sides) for (const j of sides) box(stone, i * 0.72, 1.85, j * 0.72, 0.55, 0.44, 0.55)
        box(teal, 0, 1.24, 0.963, 0.53, 0.73, 0.05)
        gem(brass, 0, 1.24, 1, 0.16, 0.28)
      }
    }
    function ore(c) {
      orb(stone, 0, 0.24, 0, 0.95, 0.32, 0.71)
      for (const i of [-1, 0, 1])
        gem(c, i * 0.44, 1.16, i * 0.16, 0.41, i ? 0.71 : 1.16).rotation.z = -i * 0.45
    }
    const designs = {
      Warden: () => elf(teal, mint),
      Sellsword: () => elf(blue, light),
      Ravager: () => troll(true),
      Thrall: () => troll(false),
      Shade() {
        gem(violet, 0, 0.86, 0, 0.61, 0.86)
        orb(0x5155b2, 0, 1.57, 0, 0.62, 0.65, 0.56)
        orb(ink, 0, 1.56, 0.36, 0.44, 0.42, 0.27)
        for (const i of sides) {
          gem(ice, i * 0.17, 1.58, 0.598, 0.045, 0.112)
          gem(ice, i * 0.61, 1.07, -0.12, 0.18, 0.55).rotation.z = i * 0.48
        }
        gem(ice, 0, 1.05, 0.48, 0.12, 0.19)
        drum(0x5155b2, 0, 2, -0.33, 0.42, 0.87, 0).rotation.x = -0.83
      },
      Mote() {
        gem(blue, 0, 0.6, 0, 0.44, 0.6)
        drum(brass, 0, 0.6, 0, 0.43, 0.09)
        for (const i of sides) gem(ice, i * 0.5, 0.76, -0.04, 0.18, 0.41).rotation.z = -i * 0.9
        gem(ice, 0, 0.61, 0.43, 0.13, 0.19)
      },
      Cart() {
        box(wood, 0, 0.47, 0, 1.23, 0.24, 1.8)
        for (const i of sides) {
          for (const j of sides) {
            for (const [x, r, c] of [
              [0.72, 0.4, ink],
              [0.79, 0.31, oak],
              [0.86, 0.13, brass],
            ])
              drum(c, i * x, 0.4, j * 0.57, r, 0.14).rotation.z = Math.PI / 2
            box(wood, i * 0.54, 0.94, j * 0.8, 0.13, 0.85, 0.13)
            box(oak, i * 0.57, 0.76 + j * 0.13, 0, 0.12, 0.23, 1.74)
            box(teal, 0, 0.76 + j * 0.13, i * 0.8, 1, 0.23, 0.1)
          }
          box(wood, i * 0.34, 0.47, 1.25, 0.1, 0.13, 1.23)
        }
      },
      Hearth: () => house(0xc45627, 'Hearth'),
      Wall: () => wall(false),
      Tower: () => spire(false),
      Market: () => house(red, 'Market'),
      Depot: () => house(blue, 'Depot'),
      Library: () => house(violet, 'Library'),
      Lantern: () => spire(true),
      Hall: () => house(plum, 'Hall'),
      Barrier: () => wall(true),
      Granary() {
        plinth(oak)
        drum(oak, 0, 1, 0, 0.83, 1.54)
        for (const y of [0.48, 1.46, 1.77]) drum(wood, 0, y, 0, 0.86, 0.12)
        drum(brass, 0, 2.08, 0, 1.1, 0.78, 0.13)
        drum(gold, 0, 2.47, 0, 0.53, 0.54, 0)
        box(wood, 0, 0.73, 0.8, 0.61, 0.83, 0.11)
        for (const i of [-1, 0, 1]) gem(gold, i * 0.12, 1, 0.88, 0.08, 0.23).rotation.z = -i * 0.45
      },
      Shaft() {
        plinth(stone)
        drum(ink, 0, 0.34, 0, 0.77, 0.1)
        for (const i of sides) {
          box(wood, i * 0.76, 1, 0, 0.18, 1.84, 0.22)
          box(oak, i * 0.76, 0.87, -0.37, 0.15, 1.43, 0.17).rotation.x = 0.55
        }
        box(oak, 0, 1.89, 0, 1.94, 0.18, 0.24)
        drum(wood, 0, 1.55, 0, 0.18, 2).rotation.z = Math.PI / 2
        for (let i = -2; i <= 2; i++) drum(brass, i * 0.09, 1.55, 0, 0.21, 0.076).rotation.z = Math.PI / 2
        drum(bone, 0, 1.22, 0.19, 0.03, 0.69)
        drum(oak, 0, 0.76, 0.19, 0.27, 0.39, 0.33)
        drum(ink, 0, 0.93, 0.19, 0.35, 0.08)
        orb(gold, 0, 0.98, 0.19, 0.26, 0.18, 0.25)
      },
      Pine() {
        drum(wood, 0, 0.5, 0, 0.23, 1)
        for (let i = 0; i < 3; i++)
          drum(
            [0x104641, 0x1e6651, 0x338259][i],
            0,
            1.21 + i * 0.63,
            0,
            1.07 - i * 0.19,
            1.63,
            0,
            7,
          ).rotation.y = i * 0.5
      },
      Boulder() {
        orb(stone, 0, 0.61, 0, 0.92, 0.89, 0.82).rotation.z = 0.34
        orb(ink, -0.57, 0.28, 0.46, 0.54, 0.39, 0.43)
        orb(0x638060, 0.17, 1.24, 0.01, 0.58, 0.22, 0.52)
      },
      'Crystal seam': () => ore(ice),
      'Gold seam': () => ore(gold),
      'Ramp beacon': () => post(0, 0, 1.1, gold),
      'Den pillar'() {
        drum(plum, 0, 0.96, 0, 0.63, 1.92, 0.48)
        for (const y of [0.14, 1.74]) drum(ink, 0, y, 0, 0.72, 0.28)
        gem(0xff6929, 0, 2.46, 0, 0.54, 0.94)
        for (const i of sides) drum(bone, i * 0.53, 2.13, 0, 0.18, 1, 0).rotation.z = -i * 0.26
      },
      'Gold pickup'() {
        for (let i = 0; i < 5; i++)
          drum(i % 2 ? gold : brass, Math.sin(i) * 0.06, 0.07 + i * 0.15, 0, 0.49, 0.14)
        drum(brass, 0.33, 0.41, 0.42, 0.41, 0.11).rotation.x = 1.28
        gem(gold, 0.33, 0.42, 0.5, 0.16, 0.25)
      },
      'Hunter cache'() {
        box(plum, 0, 0.44, 0, 1.5, 0.88, 1)
        drum(wood, 0, 0.87, 0, 0.49, 1.5).rotation.z = Math.PI / 2
        for (const i of sides) {
          box(ink, i * 0.55, 0.44, 0, 0.16, 0.88, 1.08)
          drum(brass, i * 0.55, 0.87, 0, 0.54, 0.16).rotation.z = Math.PI / 2
        }
        box(brass, 0, 0.77, 0.54, 0.39, 0.44, 0.11)
        gem(red, 0, 0.77, 0.61, 0.14, 0.18)
      },
    }
    const sheet = document.createElement('canvas')
    sheet.width = 1800
    sheet.height = 800
    const ctx = sheet.getContext('2d')
    const exporter = new GLTFExporter()
    let id = 0
    for (const [name, create] of Object.entries(designs)) {
      group = new T.Group()
      group.name = name
      scene.add(group)
      create()
      const bounds = new T.Box3().setFromObject(group, true)
      group.position.y = -bounds.min.y
      const center = bounds.getCenter(new T.Vector3()).add(group.position)
      const size = bounds.getSize(new T.Vector3())
      const half = Math.max(size.y, Math.hypot(size.x, size.z), size.y * 0.91 + size.z * 0.34) * 0.56
      const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 100)
      ctx.fillStyle = '#efeada'
      ctx.fillRect(0, 0, 1800, 800)
      ctx.fillStyle = '#173935'
      ctx.fillRect(0, 0, 1800, 118)
      ctx.font = 'bold 54px DejaVu Serif'
      ctx.textAlign = 'left'
      ctx.fillStyle = '#fff4d8'
      ctx.fillText(name, 52, 77)
      ctx.textAlign = 'right'
      ctx.font = 'bold 24px DejaVu Sans Mono'
      ctx.fillStyle = '#e6bc74'
      ctx.fillText('THORNHOLD   /   MODEL STUDY   ' + String(++id).padStart(2, '0'), 1746, 70)
      ctx.textAlign = 'center'
      for (const [i, label] of ['FRONT', 'SIDE', 'DIAGONAL   /   45°'].entries()) {
        const x = 300 + i * 600
        camera.position
          .set(
            ...[
              [0, 0, 10],
              [10, 0, 0],
              [7, 4, 7],
            ][i],
          )
          .add(center)
        camera.lookAt(center)
        renderer.render(scene, camera)
        ctx.fillStyle = '#d5cebb'
        if (i) ctx.fillRect(x - 300, 169, 2, 570)
        ctx.beginPath()
        ctx.ellipse(x, 411 + (size.y * (i === 2 ? 128 : 140)) / half, (106 * size.x) / half, 12, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.drawImage(renderer.domElement, x - 280, 131, 560, 560)
        ctx.fillStyle = '#28524b'
        ctx.font = 'bold 23px DejaVu Sans Mono'
        ctx.fillText(label, x, 738)
      }
      const bytes = new Uint8Array(await exporter.parseAsync(group, { binary: true }))
      let str = ''
      for (let i = 0; i < bytes.length; i += 8192) str += String.fromCharCode(...bytes.subarray(i, i + 8192))
      await window.saveDraft(name.toLowerCase().replaceAll(' ', '-'), sheet.toDataURL(), btoa(str))
      scene.remove(group)
      group.children.forEach((m) => m.geometry.dispose())
    }
  })
} finally {
  await browser.close()
}
