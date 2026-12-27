import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'
    }) : route.fulfill({
      path: resolve({
        '/granary.glb':'src/client/models/granary.glb',
        '/hall.glb':'art/hall/draft.glb',
        '/lantern.glb':'art/lantern/draft.glb'
      }[file] ?? 'node_modules/three'+file)
    })
  })
  await page.goto('http://art.local/')
  const { png, report } = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene:model, animations } = await loader.loadAsync('/granary.glb')
    const [hall,lantern] = await Promise.all(['hall','lantern'].map(async name => (await loader.loadAsync('/'+name+'.glb')).scene))
    const scene = new T.Scene()
    const renderer = new T.WebGLRenderer({ antialias:true, alpha:true })
    renderer.setSize(840,840)
    const sun = new T.DirectionalLight('#fff0cb',2.3)
    sun.position.set(-5,9,5)
    scene.add(sun,new T.HemisphereLight('#e1faff','#af9f85',1.72),model,hall,lantern)
    hall.position.set(-2.01,0,-.8)
    lantern.position.set(1.95,0,-.6)
    const camera = new T.OrthographicCamera(-2,2,2,-2,.1,100)
    const upper=model.getObjectByName('Granary_Upper')
    if(!upper) throw Error('Missing Granary Upper node')
    const teamMaterials=[]
    const paintedMaterials=[]
    const colorAttributes=[]
    model.traverse(o=>{
      if(!o.isMesh) return
      for(const mat of [o.material].flat()) {
        if(mat.name==='Team') teamMaterials.push(mat)
        else {
          if(!o.geometry.getAttribute('color')) throw Error('Missing COLOR_0')
          paintedMaterials.push(mat)
          const color=o.geometry.getAttribute('color')
          colorAttributes.push({color,rest:color.array.slice()})
        }
      }
    })
    model.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model,true)
    const size=bounds.getSize(new T.Vector3())
    if(animations.length || size.x>2 || size.z>2 || Math.abs(size.y-2.7)>.04) throw Error('Bounds or clip mismatch')
    const states=[
      { label:'FRONT', yaw:0,tilt:4,span:3.6 },
      { label:'SIDE', yaw:90,tilt:4,span:3.6 },
      { label:'DIAGONAL', yaw:38,tilt:28,span:3.95 },
      { label:'DENSE BASE • HALL / LANTERN', yaw:23,tilt:55.5,span:6.7,near:true,game:true },
      { label:'CONSTRUCTION • 38% HEIGHT', yaw:23,tilt:55.5,span:3.6,build:true },
      { label:'ALLY / PLACEMENT GHOST', yaw:23,tilt:55.5,span:3.6,ghost:true }
    ]
    const sheet=document.createElement('canvas')
    sheet.width=1260;sheet.height=972
    const ctx=sheet.getContext('2d')
    ctx.fillStyle='#efeada';ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle='#173935';ctx.fillRect(0,0,sheet.width,84)
    ctx.fillStyle='#fff4d8';ctx.font='bold 40px DejaVu Serif';ctx.fillText('Granary',30,56)
    ctx.font='bold 20px DejaVu Sans Mono';ctx.textAlign='right';ctx.fillStyle='#e6bc74'
    ctx.fillText('THORNHOLD   /   STRUCTURE STUDY',1226,52)
    function renderView(state, yaw=state.yaw, ghost=state.ghost) {
      hall.visible=lantern.visible=!!state.near
      upper.scale.y=state.build?.38:1
      teamMaterials.forEach(m=>m.color.set(ghost?'#899399':state.ally?'#4657a3':'#175c59'))
      paintedMaterials.forEach(m=>{
        m.color.set(ghost?'#aab0b5':'#ffffff')
        m.opacity=ghost?.68:1
        m.transparent=!!ghost
        m.depthWrite=true
      })
      for(const {color,rest} of colorAttributes) {
        color.array.set(rest)
        if(ghost) for(let j=0;j<rest.length;j+=color.itemSize) {
          const gray=.18+.5*(rest[j]*.2126+rest[j+1]*.7152+rest[j+2]*.0722)
          color.array[j]=color.array[j+1]=color.array[j+2]=gray
        }
        color.needsUpdate=true
      }
      const target=new T.Vector3(0,state.build?.65:state.near?1.1:1.28,0)
      camera.left=camera.bottom=-state.span/2;camera.right=camera.top=state.span/2
      camera.updateProjectionMatrix()
      let a=yaw*Math.PI/180,b=state.tilt*Math.PI/180
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      renderer.render(scene,camera)
    }
    for(const [i,state] of states.entries()){
      const x=(i%3)*420,y=84+Math.floor(i/3)*440
      if(state.game){
        renderView(state)
        ctx.drawImage(renderer.domElement,x+67,y+146,285,285)
        // Board-scale insets (32 px/tile and 20 px/tile).
        
        ctx.drawImage(renderer.domElement,x+8,y-20,Math.round(state.span*32),Math.round(state.span*32))
        
        ctx.drawImage(renderer.domElement,x+260,y+7,Math.round(state.span*20),Math.round(state.span*20))
        ctx.font='bold 12px DejaVu Sans Mono';ctx.textAlign='center';ctx.fillStyle='#28524b'
        ctx.fillText('32 PX/TILE',x+115,y+161)
        ctx.fillText('20 PX/TILE',x+327,y+138)
      } else if(state.ghost) {
        renderView({...state,ghost:false,ally:true})
        ctx.drawImage(renderer.domElement,x-18,y+94,245,245)
        renderView(state)
        ctx.drawImage(renderer.domElement,x+178,y+94,245,245)
      } else {
        renderView(state)
        ctx.drawImage(renderer.domElement,x,y,420,420)
      }
      ctx.fillStyle='#28524b';ctx.textAlign='center';ctx.font='bold 16px DejaVu Sans Mono'
      ctx.fillText(state.label,x+210,y+414)
    }
    return {
      png:sheet.toDataURL(), report:{
        bounds:size.toArray(), upperPivot:upper.position.toArray(), clips:animations.map(c=>c.name),
        materials:[...new Set([...paintedMaterials,...teamMaterials].map(m=>m.name))],
        nodes:model.children.map(n=>n.name)
      }
    }
  })
  console.log(report)
  await writeFile('art/granary/preview.png',Buffer.from(png.split(',')[1],'base64'))
} finally {
  await browser.close()
}



