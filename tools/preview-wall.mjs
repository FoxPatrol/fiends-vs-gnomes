import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile, access } from 'node:fs/promises'

const wardenPath = 'src/client/models/warden.glb'
const finishedWarden = await access(wardenPath).then(() => true, () => false)
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    const paths = {
      '/wall.glb': 'src/client/models/wall.glb',
      '/warden.glb': finishedWarden ? wardenPath : 'art/warden/draft.glb',
    }
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
    }) : route.fulfill({ path: resolve(paths[file] || 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: wall, animations } = await loader.loadAsync('/wall.glb')
    const { scene: warden } = await loader.loadAsync('/warden.glb')
    const scene = new T.Scene()
    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    render.setSize(840, 640)
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    let models = new T.Group()
    scene.add(models)
    const sheet = document.createElement('canvas')
    Object.assign(sheet, {width: 1260, height: 1535})
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0,0,sheet.width,84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Wall',30,56)
    ctx.textAlign = 'right'
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.fillStyle = '#e6bc74'
    ctx.fillText('THORNHOLD   /   STRUCTURE STUDY',1226,52)

    const camera = new T.OrthographicCamera(-1,1,1,-1,.1,100)
    function addWall(x=0,z=0,{team,tier,construction,ghost}={}) {
      const o=wall.clone(true)
      o.position.set(x,0,z)
      o.traverse(child=>{
        if(child.isMesh) {
          child.material = child.material.clone()
          if(team && child.material.name==='Team') child.material.color.set(team)
          if(tier && child.material.name==='Tier') child.material.color.set(tier)
          if(ghost) {
            child.material.color.set('#a0a9aa')
            child.material.opacity=.52
            child.material.transparent=true
            child.material.depthWrite=false
          }
        }
      })
      if(construction) o.getObjectByName('WallBody').scale.y=.38
      models.add(o)
      return o
    }
    function ground(size) {
      const plane = new T.Mesh(new T.PlaneGeometry(size,size),
        new T.MeshBasicMaterial({color:'#adb6ab'}))
      plane.rotation.x=-Math.PI/2
      plane.position.y=-.015
      models.add(plane)
      const grid = new T.GridHelper(size,size,'#6d857e','#889e91')
      grid.position.y=-.01
      models.add(grid)
    }
    function clear() { scene.remove(models); models=new T.Group(); scene.add(models) }
    function frame(i,label,yaw,tilt,span,target=new T.Vector3(0,1,0),pixels) {
      const w=420,h=320,x=(i%3)*w,y=84+Math.floor(i/3)*350
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.left=-span/2; camera.right=span/2
      camera.top=span*h/w/2; camera.bottom=-camera.top
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      if(pixels) {
        const pw=Math.round(span*pixels),ph=Math.round(pw*h/w)
        render.setSize(pw,ph)
        render.render(scene,camera)
        ctx.drawImage(render.domElement,x+(w-pw)/2,y+(h-ph)/2,pw,ph)
        render.setSize(840,640)
      } else {
        render.render(scene,camera)
        ctx.drawImage(render.domElement,x,y,w,h)
      }
      ctx.fillStyle='#28524b'; ctx.textAlign='center'
      ctx.font='bold 17px DejaVu Sans Mono'
      ctx.fillText(label,x+w/2,y+340)
      clear()
    }
    const target = new T.Vector3(0,.9,0)
    addWall(); frame(0,'FRONT',0,4,3.8,target)
    addWall(); frame(1,'SIDE',90,4,3.8,target)
    addWall(); frame(2,'DIAGONAL',38,35,4.5,target)
    ground(8); for(const x of [-2,0,2]) addWall(x)
    frame(3,'STRAIGHT RUN',30,55.5,8,new T.Vector3(0,.6,0))
    ground(8); addWall(-1,-1); addWall(1,-1); addWall(-1,1)
    frame(4,'L CORNER',35,55.5,8,new T.Vector3(0,.6,0))
    ground(8); addWall(-1,0); addWall(1,0)
    frame(5,'FOUR-TILE ENTRANCE',0,55.5,6.6,new T.Vector3(0,.8,0))
    ground(10); addWall(-1.5,0); addWall(1.5,0)
    const actor=warden.clone(); actor.position.set(0,0,.4)
    models.add(actor);
    frame(6,'WARDEN / ONE-TILE GAP',0,55.5,8,new T.Vector3(0,.75,0))
    ground(6); addWall(); frame(7,'PLAY / 32 PX PER TILE',25,55.5,6,new T.Vector3(0,.65,0),32)
    ground(6); addWall(); frame(8,'PLAY / 24 PX PER TILE',25,55.5,6,new T.Vector3(0,.65,0),24)
    addWall(0,0,{construction:true}); frame(9,'CONSTRUCTION 38%',30,55.5,4.6,target)
    addWall(0,0,{ghost:true}); frame(10,'GRAY GHOST',30,55.5,4.6,target)
    addWall(0,0,{team:'#547fc7',tier:'#d1a85d'}); frame(11,'ALLY / REINFORCED',30,55.5,4.6,target)

    wall.updateMatrixWorld(true)
    const box=new T.Box3().setFromObject(wall,true)
    const dimensions=box.getSize(new T.Vector3()).toArray()
    const primitives=[]
    wall.traverse(o=>{if(o.isMesh)primitives.push({
      node:o.name, material:o.material.name, triangles:o.geometry.index.count/3,
      hasColor:!!o.geometry.attributes.color
    })})
    return {png:sheet.toDataURL(),dimensions,min:box.min.toArray(),max:box.max.toArray(),
      animations:animations.map(a=>[a.name,a.duration]),primitives}
  })
  await writeFile('art/wall/preview.png',Buffer.from(result.png.split(',')[1],'base64'))
  delete result.png
  console.log(JSON.stringify(result,null,2))
} finally {
  await browser.close()
}

