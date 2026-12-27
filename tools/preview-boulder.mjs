import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  const assets = {
    '/boulder.glb': 'src/client/models/boulder.glb',
    '/pine.glb': 'art/pine/draft.glb',
    '/seam.glb': 'art/crystal-seam/draft.glb',
  }
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/'
      ? route.fulfill({
        contentType: 'text/html',
        body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
      })
      : route.fulfill({ path: resolve(assets[file] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/boulder.glb')
    const pine = (await loader.loadAsync('/pine.glb')).scene
    const seam = (await loader.loadAsync('/seam.glb')).scene
    const meshes = []
    model.traverse(node => { if (node.isMesh) meshes.push(node) })
    if (animations.length || meshes.length !== 1 || !meshes[0].geometry.attributes.color)
      throw new Error('Boulder must be one static vertex-painted mesh')
    const bounds = new T.Box3().setFromObject(model, true)
    const dimensions = bounds.getSize(new T.Vector3())
    if (Math.abs(bounds.min.y) > 1e-6 || Math.abs(dimensions.x - 1.42) > 0.01)
      throw new Error('Unexpected root placement or width')

    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    const scene = new T.Scene()
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera()
    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 1010
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, 1260, 84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Boulder', 30, 56)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#e6bc74'
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.fillText('THORNHOLD   /   TERRAIN STUDY', 1226, 52)

    const view = (width, height, size, target, yaw, tilt) => {
      render.setSize(width, height)
      camera.left = -size * width / height / 2
      camera.right = -camera.left
      camera.top = size / 2
      camera.bottom = -camera.top
      camera.near = 0.1
      camera.far = 100
      const a = yaw * Math.PI / 180, b = tilt * Math.PI / 180
      camera.position.set(Math.sin(a)*10, Math.tan(b)*10, Math.cos(a)*10).add(target)
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      render.render(scene, camera)
    }
    const label = (name, x, y) => {
      ctx.textAlign = 'center'
      ctx.fillStyle = '#28524b'
      ctx.font = 'bold 18px DejaVu Sans Mono'
      ctx.fillText(name, x, y)
    }
    scene.add(model)
    for (const [i, [yaw, tilt, title]] of [[0, 4, 'FRONT'], [90, 4, 'SIDE'], [38, 29, 'DIAGONAL']].entries()) {
      view(840, 840, 2.2, new T.Vector3(0, 0.77, 0), yaw, tilt)
      ctx.drawImage(render.domElement, i*420, 84, 420, 420)
      label(title, i*420 + 210, 495)
    }
    scene.remove(model)

    const terrain = new T.Group()
    scene.add(terrain)
    const box = (w, h, d, x, y, z, color) => {
      const object = new T.Mesh(new T.BoxGeometry(w,h,d), new T.MeshStandardMaterial({ color, roughness: 1 }))
      object.position.set(x,y,z)
      terrain.add(object)
      return object
    }
    const place = (asset,x,z,y,yaw,sy=1) => {
      const object = asset.clone()
      object.position.set(x,y,z)
      object.rotation.y = yaw
      object.scale.y = sy
      terrain.add(object)
      return object
    }

    // One-tile diagonal staircase at the side of a three-tile ramp.
    // Level pads carry each broad sole, while the ramp itself remains open.
    box(8.8,.22,7.8,0,-.11,0,'#7f9467')
    box(8.8,1.22,2.4,0,.61,-2.7,'#71865e')
    const rampVerts = new Float32Array([
      -0.5,1.22,-1.5, 2.5,1.22,-1.5, 2.5,0,1.5, -0.5,0,1.5,
    ])
    const rampGeo = new T.BufferGeometry()
    rampGeo.setAttribute('position',new T.BufferAttribute(rampVerts,3))
    rampGeo.setIndex([0,2,1,0,3,2])
    rampGeo.computeVertexNormals()
    terrain.add(new T.Mesh(rampGeo,new T.MeshStandardMaterial({color:'#b49a70',roughness:1})))
    for (let j=0;j<6;j++) {
      const z=-1.5+(j+.5)*.5
      box(2.94,.035,.065,1,1.22*(1-(z+1.5)/3)+.008,z,'#866d4e')
    }
    const placements = [
      [-3,-3.0,1.22,.12,.91], [-2,-3.0,1.22,2.4,1.06], [-2,-2.0,1.22,-.6,1.11],
      [-1.5,-.5,0,1.7,1.05], [-2.5,-.5,0,.25,.96], [-2.5,.5,0,2.8,.9],
      [-3.5,.5,0,-.78,1.06], [-3.5,1.5,0,1.15,.93],
    ]
    for (const x of placements) {
      const rock = place(model, ...x)
      const bb = new T.Box3().setFromObject(rock, true)
      if (Math.abs(bb.min.y-x[2]) > 1e-6) throw Error('Raised or sunken sole')
    }
    place(pine,3.8,-2.4,1.22,.45)
    place(seam,1.9,2.6,0,-.25)

    view(600, 354, 8.6, new T.Vector3(-0.2,.70,-.2), 0, 55.5)
    ctx.drawImage(render.domElement, 12, 530, 600, 354)
    label('RAMP EDGE  /  CLIFF + LOWLAND', 312, 912)
    // The same layout at actual board-size and thumbnail-size, not enlarged.
    view(384, 280, 280/32, new T.Vector3(-0.2,.35,0), 0, 55.5)
    ctx.drawImage(render.domElement, 632, 552)
    label('32 PX / TILE', 824, 855)
    view(216, 160, 160/18, new T.Vector3(-0.2,.35,0), 0, 55.5)
    ctx.drawImage(render.domElement, 1030, 604)
    label('18 PX / TILE', 1138, 788)
    label('PINE + CRYSTAL SEAM DRAFTS', 935, 936)

    return {
      png: sheet.toDataURL(),
      dimensions: dimensions.toArray(),
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
      clips: animations.map(a => ({ name:a.name, duration:a.duration })),
      meshes: meshes.map(m => ({ name:m.name, material:m.material.name, vertexColors:m.geometry.attributes.color.count,
        triangles:(m.geometry.index?.count ?? m.geometry.attributes.position.count)/3 })),
    }
  })
  await writeFile('art/boulder/preview.png', Buffer.from(result.png.split(',')[1], 'base64'))
  delete result.png
  console.log(JSON.stringify(result, null, 2))
} finally {
  await browser.close()
}

