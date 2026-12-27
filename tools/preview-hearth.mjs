import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    if (file === '/') return route.fulfill({ contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
    if (file.endsWith('.glb')) {
      const slug = file.slice(1, -4)
      const finished = 'src/client/models/' + slug + '.glb'
      return route.fulfill({ path: resolve(existsSync(finished) ? finished : 'art/' + slug + '/draft.glb') })
    }
    return route.fulfill({ path: resolve('node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: original, animations } = await loader.loadAsync('/hearth.glb')
    const wall = (await loader.loadAsync('/wall.glb')).scene
    const market = (await loader.loadAsync('/market.glb')).scene
    const box = new T.Box3().setFromObject(original, true)
    const dimensions = box.getSize(new T.Vector3())
    const meshes = [], materials = new Set()
    original.traverse(node => {
      if (!node.isMesh) return
      if (!node.geometry.attributes.color) throw new Error('Missing COLOR_0 on ' + node.name)
      meshes.push(node.name)
      materials.add(node.material.name)
    })
    if (animations.length) throw new Error('Static Hearth has animations')
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(840, 840)
    renderer.setClearColor(0xefeada, 0)
    const scene = new T.Scene()
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera(-2.7, 2.7, 2.7, -2.7, .1, 100)
    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 1340
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, sheet.width, 84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Hearth', 30, 55)
    ctx.fillStyle = '#e6bc74'
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.textAlign = 'right'
    ctx.fillText('THORNHOLD   /   STRUCTURE STUDY', 1225, 52)
    const clone = (team = '#b7c0c5', tier = '#ffffff', h = 1, ghost = false) => {
      const model = original.clone(true)
      model.getObjectByName('Upper').scale.y = h
      model.traverse(node => {
        if (!node.isMesh) return
        node.material = node.material.clone()
        if (node.material.name === 'Team') node.material.color.set(team)
        if (node.material.name === 'Tier') node.material.color.set(tier)
        if (ghost) {
          node.geometry = node.geometry.clone()
          const colors = node.geometry.attributes.color
          for (let i = 0; i < colors.count; i++) {
            const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i)
            // Preserve the luminous gold windows and finial in the ghost mockup.
            if (r > .55 && g > .32 && r > g && g > b * 1.7) continue
            const value = .24 + (.21 * r + .72 * g + .07 * b) * .54
            colors.setXYZ(i, value * .86, value, value * 1.02)
          }
          colors.needsUpdate = true
          node.material.color.set('#abb9bd')
        }
      })
      return model
    }
    function draw(model, x, y, w, h, yaw, tilt, tile, label, center = [0, 1.45, 0]) {
      const target = new T.Vector3(...center)
      const a = yaw * Math.PI / 180, b = tilt * Math.PI / 180
      camera.left = -w / (2 * tile)
      camera.right = w / (2 * tile)
      const pictureHeight = h - 36
      renderer.setSize(w * 2, pictureHeight * 2)
      camera.top = pictureHeight / (2 * tile)
      camera.bottom = -pictureHeight / (2 * tile)
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a) * 10, Math.tan(b) * 10, Math.cos(a) * 10).add(target)
      camera.lookAt(target)
      scene.add(model)
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, x, y, w, pictureHeight)
      scene.remove(model)
      ctx.font = 'bold 18px DejaVu Sans Mono'
      ctx.fillStyle = '#28524b'
      ctx.textAlign = 'center'
      ctx.fillText(label, x + w / 2, y + h - 10)
    }
    draw(clone(), 0, 84, 420, 400, 0, 3, 83, 'FRONT')
    draw(clone(), 420, 84, 420, 400, 90, 3, 83, 'SIDE')
    draw(clone(), 840, 84, 420, 400, 38, 30, 67, 'ELEVATED')
    draw(clone('#116c67', '#b8c5c6'), 0, 482, 420, 400, 38, 55.5, 59, 'LEVEL 1 / OWNER')
    draw(clone('#4657a3', '#e6a649'), 420, 482, 420, 400, 38, 55.5, 59, 'LEVEL 10 / ALLY')
    draw(clone('#899399', '#899399', .38, true), 840, 482, 420, 400, 38, 55.5, 59, '38% BUILT / GHOST')
    const cluster = new T.Group()
    const hearth = clone('#116c67', '#e6a649')
    cluster.add(hearth)
    function neighbour(model, x, z, width) {
      const bounds = new T.Box3().setFromObject(model, true)
      const size = bounds.getSize(new T.Vector3())
      model.scale.multiplyScalar(width / Math.max(size.x, size.z))
      model.position.set(x, -bounds.min.y * model.scale.y, z)
      cluster.add(model)
    }
    neighbour(wall, 0, 3, 1.95)
    neighbour(market, 4, 0, 3.8)
    draw(cluster, 0, 865, 720, 430, 38, 55.5, 35, 'CONTEXT / WALL + MARKET', [1.4, 1.1, 1])
    draw(clone('#116c67', '#e6a649'), 720, 890, 270, 350, 38, 55.5, 32, '32 PX/TILE')
    draw(clone('#116c67', '#e6a649'), 990, 890, 270, 350, 38, 55.5, 20, '20 PX/TILE')
    return { png: sheet.toDataURL(), dimensions: dimensions.toArray(), meshes, materials: [...materials] }
  })
  await writeFile('art/hearth/preview.png', Buffer.from(result.png.split(',')[1], 'base64'))
  delete result.png
  console.log(result)
} finally {
  await browser.close()
}
