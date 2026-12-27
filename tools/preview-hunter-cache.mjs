import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  const assets = {
    '/cache.glb': 'src/client/models/hunter-cache.glb',
    '/ravager.glb': 'src/client/models/ravager.glb',
    '/coins.glb': 'src/client/models/gold-pickup.glb',
  }
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({ contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({ path: resolve(assets[file] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/cache.glb')
    const hunter = await loader.loadAsync('/ravager.glb')
    const coins = (await loader.loadAsync('/coins.glb')).scene
    const meshes = []
    model.traverse(node => { if (node.isMesh) meshes.push(node) })
    const bounds = new T.Box3().setFromObject(model, true)
    const dimensions = bounds.getSize(new T.Vector3())
    if (model.children.length !== 1 || meshes.length !== 1 || meshes[0].isSkinnedMesh || animations.length || !meshes[0].geometry.attributes.color)
      throw new Error('The cache must have one static vertex-colored mesh')
    if (Math.abs(bounds.min.y) > 1e-6 || Math.abs(dimensions.x - .85) > .01 || Math.abs(dimensions.y - .7) > .04)
      throw new Error('Cache scale or centered origin outside spec')
    const mesh = meshes[0]
    if (!mesh.scale.equals(new T.Vector3(1,1,1)) || Array.isArray(mesh.material))
      throw new Error('The cache must use unit scale and one material')

    const scene = new T.Scene()
    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5,9,5)
    scene.add(light, new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera = new T.OrthographicCamera()
    const sheet = document.createElement('canvas')
    sheet.width = 1260; sheet.height = 1060
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'; ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle = '#173935'; ctx.fillRect(0,0,1260,84)
    ctx.fillStyle = '#fff4d8'; ctx.font = 'bold 40px DejaVu Serif'; ctx.fillText('Hunter Cache',30,56)
    ctx.textAlign = 'right'; ctx.fillStyle = '#e6bc74'; ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.fillText('THORNHOLD   /   PICKUP STUDY',1226,52)

    function view(width,height,size,target,yaw,tilt) {
      render.setSize(width,height)
      camera.left = -size*width/height/2; camera.right = -camera.left
      camera.top = size/2; camera.bottom = -camera.top
      camera.near = .1; camera.far = 100
      const a = yaw*Math.PI/180, b = tilt*Math.PI/180
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target); camera.updateProjectionMatrix(); render.render(scene,camera)
    }
    function label(text,x,y) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#28524b'; ctx.font = 'bold 18px DejaVu Sans Mono'
      ctx.fillText(text,x,y)
    }
    scene.add(model)
    for (const [i,[yaw,tilt,title]] of [[0,4,'FRONT'],[90,4,'SIDE'],[38,35,'DIAGONAL']].entries()) {
      view(840,800,1.16,new T.Vector3(0,.34,0),yaw,tilt)
      ctx.drawImage(render.domElement,i*420,84,420,400)
      label(title,i*420+210,488)
    }
    scene.remove(model)

    // Board mockup: sold four-tile Hearth shown as worn bare earth, neighboring
    // ordinary gold, and the actual Ravager walking past on the right.
    const board = new T.Group(); scene.add(board)
    function box(w,h,d,x,y,z,color) {
      const tile = new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({ color, roughness:1 }))
      tile.position.set(x,y,z); board.add(tile); return tile
    }
    box(16,.12,12,0,-.074,0,'#647855')
    for (let z = -2; z < 2; z++) for (let x = -2; x < 2; x++)
      box(.98,.016,.98,x-.5,-.008,z+.5,((x+z)%2 === 0) ? '#98866b' : '#928265')
    const cache = model.clone(); cache.position.set(-.5,0,.2); board.add(cache)
    for (const [x,z,r] of [[-1.6,1.0,.22],[-2.65,-.4,-.23],[-.9,-1.7,.26]]) {
      const coin = coins.clone(); coin.position.set(x,0,z); coin.rotation.y = r; board.add(coin)
    }
    const ravager = hunter.scene
    ravager.scale.setScalar(.9); ravager.position.set(1.7,0,-.35); ravager.rotation.y = .28; board.add(ravager)
    const mixer = new T.AnimationMixer(ravager)
    mixer.clipAction(hunter.animations.find(a => a.name === 'Walk')).play(); mixer.setTime(6/24)

    const target = new T.Vector3(.05,.35,0)
    function boardShot(x,y,w,h,pixelsPerTile,showValue) {
      view(w,h,h/pixelsPerTile,target,0,55.5)
      ctx.drawImage(render.domElement,x,y)
      if (showValue) {
        const labelPoint = new T.Vector3(-.5,.04,.68).project(camera)
        ctx.textAlign = 'center'
        ctx.font = `bold ${Math.max(9,Math.round(pixelsPerTile*.25))}px DejaVu Sans Mono`
        ctx.lineWidth = 3; ctx.strokeStyle = '#243123'; ctx.fillStyle = '#ffe5a0'
        const lx = x+(labelPoint.x+1)*w/2, ly = y+(1-labelPoint.y)*h/2
        ctx.strokeText('100',lx,ly+8); ctx.fillText('100',lx,ly+8)
      }
    }
    boardShot(18,527,600,475,82,true)
    label('FORMER HEARTH / PASSING RAVAGER',318,1026)
    boardShot(650,527,340,235,32,true)
    label('32 PX / TILE',820,789)
    boardShot(1020,571,220,147,18,true)
    label('18 PX / TILE',1130,745)
    // Collection is immediate. Simulate the resulting snapshot by removing the
    // cache when the hunter moves onto its tile; ordinary coins remain.
    board.remove(cache)
    ravager.position.set(-.5,0,.2); mixer.setTime(18/24)
    boardShot(650,810,340,190,32,false)
    label('COLLECTED / SAME BOARD',820,1026)
    return { png:sheet.toDataURL(), dimensions:dimensions.toArray(), min:bounds.min.toArray(), max:bounds.max.toArray(),
      clips:animations.map(a => ({ name:a.name,duration:a.duration })), node:mesh.name, material:mesh.material.name,
      vertexColors:mesh.geometry.attributes.color.count,
      triangles:(mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count)/3 }
  })
  await writeFile('art/hunter-cache/preview.png',Buffer.from(result.png.split(',')[1],'base64'))
  delete result.png
  console.log(JSON.stringify(result,null,2))
} finally {
  await browser.close()
}
