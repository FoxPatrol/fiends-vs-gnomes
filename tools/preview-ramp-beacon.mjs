import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { loadMap } from '../src/sim/map.ts'
import { Terrain, rampPoint } from '../src/client/terrain.ts'
import { maps } from '../src/shared/balance.ts'
import assert from 'node:assert/strict'

const depths = [0.12, 2.88], offsets = [-0.03, 4.03]
let maxDrop = 0, selected
// Check the footing against actual triangles, including outer ramp corners.
for (let map = 0; map < maps.length; map++) {
  const world = loadMap(map), terrain = new Terrain(world)
  const meshHeight = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j
    const s = terrain.stride, k = i + j * s, h = terrain.vertices
    return u + v <= 1
      ? (1 - u - v) * h[k] + u * h[k + 1] + v * h[k + s]
      : (1 - u) * h[k + s] + (1 - v) * h[k + 1] + (u + v - 1) * h[k + s + 1]
  }
  for (const plot of world.plots) for (const depth of depths) for (const offset of offsets) {
    const point = rampPoint(plot, depth, offset), base = terrain.at(point.x, point.y)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      const gap = base - meshHeight(point.x + 0.248 * Math.cos(a), point.y + 0.248 * Math.sin(a))
      if (gap > maxDrop) {
        maxDrop = gap
        selected = { world, terrain, plot }
      }
    }
  }
}
assert(maxDrop < 0.32, 'Beacon skirt must reach the ground triangles')
const { world, terrain, plot } = selected
const center = rampPoint(plot, 1.5, 2)
const min = { x: Math.floor(center.x) - 8, y: Math.floor(center.y) - 8 }
const span = 16
const heights = []
for (let j = 0; j <= span; j++) for (let i = 0; i <= span; i++) {
  heights.push(terrain.vertices[min.x + i + (min.y + j) * terrain.stride])
}
const bases = depths.flatMap(depth => offsets.map(offset => {
  const { x, y } = rampPoint(plot, depth, offset)
  return { x: x - center.x, z: y - center.y, y: terrain.at(x, y), depth, offset }
}))
const start = rampPoint(plot, 0, 0)
console.log({ map: world.name, plot: plot.id, bases, maxDrop, centralLane: 4.06 - 0.55 })

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({ contentType: 'text/html', body:
      '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({ path: resolve(file === '/ramp-beacon.glb' ? 'src/client/models/ramp-beacon.glb' : 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const output = await page.evaluate(async ({ bases, heights, span, center, min, start, outward, mapName, plotId }) => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/ramp-beacon.glb')
    model.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(model, true)
    const nodes = [], meshes = []
    model.traverse(o => {
      if (o.name) nodes.push(o.name)
      if (o.isMesh) meshes.push(o)
    })
    if (animations.length || meshes.length !== 1 || !meshes[0].geometry.attributes.color || meshes[0].isSkinnedMesh)
      throw Error('Expected one static painted mesh')
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    const scene = new T.Scene()
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72), model)
    const sheet = document.createElement('canvas')
    sheet.width = 1260; sheet.height = 990
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'; ctx.fillRect(0, 0, 1260, 990)
    ctx.fillStyle = '#173935'; ctx.fillRect(0, 0, 1260, 84)
    ctx.fillStyle = '#fff4d8'; ctx.font = 'bold 40px DejaVu Serif'; ctx.fillText('Ramp beacon', 30, 56)
    ctx.fillStyle = '#e6bc74'; ctx.font = 'bold 20px DejaVu Sans Mono'; ctx.textAlign = 'right'
    ctx.fillText('THORNHOLD   /   TERRAIN PROP', 1226, 52)
    ctx.textAlign = 'center'
    const renderView = (x, y, w, h, unitsPerPixel, yaw, tilt, target) => {
      renderer.setSize(w * 2, h * 2)
      const rw = w * unitsPerPixel / 2, rh = h * unitsPerPixel / 2
      const camera = new T.OrthographicCamera(-rw, rw, rh, -rh, 0.1, 100)
      camera.position.set(Math.sin(yaw) * 10, Math.tan(tilt) * 10, Math.cos(yaw) * 10).add(target)
      camera.lookAt(target)
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, x, y, w, h)
    }
    const label = (name, x, y) => {
      ctx.fillStyle = '#28524b'; ctx.font = 'bold 17px DejaVu Sans Mono'; ctx.fillText(name, x, y)
    }
    const groundLine = new T.Mesh(new T.PlaneGeometry(0.9, 0.9), new T.MeshBasicMaterial({ color: '#b8af98', side: T.DoubleSide }))
    groundLine.rotation.x = -Math.PI / 2
    scene.add(groundLine)
    for (const [i, angle, elevation, name] of [[0, 0, 5, 'FRONT'], [1, 90, 5, 'SIDE'], [2, 38, 24, 'ELEVATED DIAGONAL']]) {
      renderView(i * 420, 100, 420, 380, 2.25 / 380, angle * Math.PI / 180, elevation * Math.PI / 180, new T.Vector3(0, 0.82, 0))
      label(name, i * 420 + 210, 505)
    }
    ctx.fillStyle = '#28524b'; ctx.font = '12px DejaVu Sans Mono'; ctx.textAlign = 'left'
    ctx.fillText('GROUND 0', 292, 432)
    ctx.fillText('0.32 INSET', 269, 461)
    ctx.textAlign = 'center'
    scene.remove(model, groundLine)
    const geometry = new T.PlaneGeometry(span, span, span, span)
    for (let i = 0; i < heights.length; i++) geometry.attributes.position.setZ(i, heights[i])
    geometry.computeVertexNormals()
    const floorCanvas = document.createElement('canvas')
    floorCanvas.width = floorCanvas.height = 960
    const g = floorCanvas.getContext('2d'), scale = 960 / span
    g.fillStyle = '#6f8069'; g.fillRect(0, 0, 960, 960)
    g.strokeStyle = '#65745e'; g.lineWidth = 1
    for (let i = 0; i <= span; i++) {
      g.beginPath(); g.moveTo(i * scale, 0); g.lineTo(i * scale, 960); g.stroke()
      g.beginPath(); g.moveTo(0, i * scale); g.lineTo(960, i * scale); g.stroke()
    }
    g.save()
    g.scale(scale, scale)
    g.translate(start.x - min.x, start.y - min.y)
    g.transform(outward.x, outward.y, Math.abs(outward.y), Math.abs(outward.x), 0, 0)
    const gradient = g.createLinearGradient(0, 0, 3, 0)
    gradient.addColorStop(0, '#e1c387'); gradient.addColorStop(0.55, '#ac8c63'); gradient.addColorStop(1, '#65503f')
    g.fillStyle = gradient; g.fillRect(0, 0, 3, 4)
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#362a2580'; g.fillRect(i * 0.5 + 0.425, 0, 0.075, 4)
      g.fillStyle = '#ffedbd88'; g.fillRect(i * 0.5, 0, 0.065, 4)
    }
    for (const i of [0, 3.8]) {
      g.fillStyle = '#392a20'; g.fillRect(0, i, 3, 0.2)
      g.fillStyle = '#ffce69'; g.fillRect(0, i + 0.055, 3, 0.09)
    }
    for (const d of [0.7, 1.65]) {
      g.beginPath(); g.moveTo(d + 0.55, 1.08); g.lineTo(d, 2); g.lineTo(d + 0.55, 2.92)
      g.lineWidth = 0.12; g.strokeStyle = '#5e472b'; g.stroke()
    }
    g.restore()
    const texture = new T.CanvasTexture(floorCanvas); texture.colorSpace = T.SRGBColorSpace
    const terrain = new T.Mesh(geometry, new T.MeshBasicMaterial({ map: texture }))
    terrain.rotation.x = -Math.PI / 2
    terrain.position.set(min.x + span / 2 - center.x, 0, min.y + span / 2 - center.y)
    scene.add(terrain)
    for (const base of bases) {
      const post = model.clone(); post.position.set(base.x, base.y, base.z); scene.add(post)
    }
    const uphill = Math.atan2(outward.x, outward.y)
    const tilt = Math.asin(0.824), aim = new T.Vector3(0, 0.92, 0)
    renderView(10, 530, 400, 360, 7.3 / 400, uphill + 0.46, tilt, aim)
    renderView(430, 530, 400, 360, 7.3 / 400, uphill + Math.PI + 0.46, tilt, aim)
    renderView(850, 530, 400, 210, 1 / 32, 0, tilt, aim)
    renderView(950, 770, 200, 105, 1 / 16, 0, tilt, aim)
    label('UPHILL', 210, 912); label('DOWNHILL', 630, 912)
    label('32 PX/TILE', 1050, 760); label('16 PX/TILE', 1050, 912)
    label(`${mapName.toUpperCase()} / PLOT ${plotId}    •    FOUR INDEPENDENT FOOTINGS`, 630, 960)
    const mesh = meshes[0]
    return { png: sheet.toDataURL(), nodes, box: { min: box.min.toArray(), max: box.max.toArray() },
      triangles: mesh.geometry.index.count / 3, material: mesh.material.name, clips: animations.map(a => a.name) }
  }, { bases, heights, span, center, min, start, outward: plot.outward, mapName: world.name, plotId: plot.id })
  const { png, ...measurements } = output
  console.log(measurements)
  await writeFile('art/ramp-beacon/preview.png', Buffer.from(png.split(',')[1], 'base64'))
} finally {
  await browser.close()
}
