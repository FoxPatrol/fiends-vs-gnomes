import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://pine.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    return file === '/'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
        })
      : route.fulfill({
          path: resolve(
            file === '/pine.glb' ? 'src/client/models/pine.glb' :
            file === '/warden.glb' ? 'src/client/models/warden.glb' : 'node_modules/three' + file,
          ),
        })
  })
  await page.goto('http://pine.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { clone } = await import('/examples/jsm/utils/SkeletonUtils.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/pine.glb')
    const { scene: warden } = await loader.loadAsync('/warden.glb')
    model.updateMatrixWorld(true)
    const bounds = new T.Box3().setFromObject(model, true)
    const size = bounds.getSize(new T.Vector3())
    const meshes = []
    model.traverse((node) => { if (node.isMesh) meshes.push(node) })
    if (meshes.length !== 1 || animations.length || !meshes[0].geometry.attributes.color ||
        meshes[0].isSkinnedMesh || Math.abs(bounds.min.y) > 0.0001 ||
        size.x > 1.65 || size.z > 1.65 || size.y > 3 || size.y < 2) {
      throw new Error('Pine static instancing or bounds check failed.')
    }
    const mesh = meshes[0]
    const metrics = {
      node: mesh.name,
      materials: [mesh.material.name],
      clips: animations.map((clip) => clip.name),
      triangles: (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3,
      dimensions: size.toArray(),
      origin: mesh.position.toArray(),
      scale: mesh.scale.toArray(),
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
      colorVertices: mesh.geometry.attributes.color.count,
    }

    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    render.setPixelRatio(1)
    const scene = new T.Scene()
    const sun = new T.DirectionalLight('#fff0cb', 2.3)
    sun.position.set(-5, 9, 5)
    scene.add(sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72), model)
    const camera = new T.OrthographicCamera()
    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 950
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, sheet.width, 84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Pine', 32, 56)
    ctx.fillStyle = '#e6bc74'
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.textAlign = 'right'
    ctx.fillText('THORNHOLD   /   TERRAIN STUDY', 1228, 52)

    function view(x, y, w, h, tilePx, yaw, tilt, target, supersample = 1) {
      render.setSize(w * supersample, h * supersample)
      const halfWidth = w / tilePx / 2
      const halfHeight = h / tilePx / 2
      Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight,
        bottom: -halfHeight, near: 0.1, far: 100 })
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(yaw) * 10, Math.tan(tilt) * 10, Math.cos(yaw) * 10).add(target)
      camera.lookAt(target)
      render.render(scene, camera)
      ctx.drawImage(render.domElement, x, y, w, h)
    }
    function label(text, x, y, note) {
      ctx.textAlign = 'center'
      ctx.fillStyle = '#28524b'
      ctx.font = 'bold 19px DejaVu Sans Mono'
      ctx.fillText(text, x, y)
      if (note) {
        ctx.font = '14px DejaVu Sans Mono'
        ctx.fillText(note, x, y + 23)
      }
    }
    const rad = T.MathUtils.degToRad
    const center = new T.Vector3(0, 1.34, 0)
    for (const [i, yaw, tilt, name] of [
      [0, 0, 3, 'FRONT'], [1, 90, 3, 'SIDE'], [2, 35, 25, 'DIAGONAL'],
    ]) {
      view(i * 420, 106, 420, 336, 111, rad(yaw), rad(tilt), center, 2)
      label(name, i * 420 + 210, 470)
    }

    scene.remove(model)
    const tileGeometry = new T.PlaneGeometry(0.985, 0.985)
    tileGeometry.rotateX(-Math.PI / 2)
    const tiles = ['#7e9773', '#879e78', '#829a75', '#8ba17b']
      .map((color) => new T.MeshLambertMaterial({ color }))
    const path = new T.MeshLambertMaterial({ color: '#b5a784' })
    const shadowMaterial = new T.MeshBasicMaterial({ color: '#30463b', transparent: true, opacity: 0.22, depthWrite: false })
    const shadowGeo = new T.CircleGeometry(0.60, 16)
    shadowGeo.rotateX(-Math.PI / 2)
    for (let z = -3; z <= 3; z++) {
      for (let x = -2; x <= 2; x++) {
        const tile = new T.Mesh(tileGeometry, x === 0 ? path : tiles[(x + z + 8) % tiles.length])
        tile.position.set(x, -0.02, z)
        scene.add(tile)
      }
    }
    let seed = 19375
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    // Same geometry/material, one draw call. Rotation and height are stable
    // per tile and the footprint remains centered on the terrain cell.
    const treeCells = []
    for (let z = -3; z <= 3; z++)
      for (let x = -2; x <= 2; x++)
        if (x !== 0 && !(Math.abs(x) === 2 && (z === 0 || z === 3))) treeCells.push([x, z])
    const instances = new T.InstancedMesh(mesh.geometry, mesh.material, treeCells.length)
    const dummy = new T.Object3D()
    treeCells.forEach(([x, z], i) => {
      dummy.position.set(x, 0, z)
      dummy.rotation.set(0, random() * Math.PI * 2, 0)
      dummy.scale.set(1, 0.93 + 0.14 * random(), 1)
      dummy.updateMatrix()
      instances.setMatrixAt(i, dummy.matrix)
      const shadow = new T.Mesh(shadowGeo, shadowMaterial)
      shadow.position.set(x, -0.01, z)
      scene.add(shadow)
    })
    scene.add(instances)
    const travelers = [[-0.18, -1.65], [0.18, 0.95], [-0.08, 2.3]]
    for (const [i, [x, z]] of travelers.entries()) {
      const unit = clone(warden)
      unit.position.set(x, 0, z)
      unit.rotation.y = i % 2 ? Math.PI : 0
      scene.add(unit)
    }
    const gameplayTilt = Math.asin(0.824)
    const groveCenter = new T.Vector3(0, 0.42, 0)
    // Keep the lane in screen space, identical to the board camera.
    view(14, 506, 392, 330, 42, 0, gameplayTilt, groveCenter, 2)
    label('GROVE / ONE-TILE LANE', 210, 868, 'Warden at either edge')
    view(434, 506, 392, 330, 32, 0, gameplayTilt, groveCenter)
    label('GAMEPLAY / 32 PX PER TILE', 630, 868, 'Board camera')
    view(854, 506, 392, 330, 20, 0, gameplayTilt, groveCenter)
    label('SMALL / 20 PX PER TILE', 1050, 868, 'Board camera')
    ctx.font = '14px DejaVu Sans Mono'
    ctx.fillStyle = '#28524b'
    ctx.textAlign = 'center'
    ctx.fillText('ONE MESH  /  GROUNDED TRUNK  /  SEEDED YAW & HEIGHT', 630, 930)
    return { png: sheet.toDataURL(), metrics }
  })
  console.log(JSON.stringify(result.metrics, null, 2))
  await writeFile('art/pine/preview.png', Buffer.from(result.png.split(',')[1], 'base64'))
} finally {
  await browser.close()
}
