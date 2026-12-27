import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage()
  await page.route('http://art.local/**',route=>{
    const file=new URL(route.request().url()).pathname
    const paths={'/library.glb':'src/client/models/library.glb','/lantern.glb':'src/client/models/lantern.glb'}
    return file==='/' ? route.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'}) :
      route.fulfill({path:resolve(paths[file]??'node_modules/three'+file)})
  })
  await page.goto('http://art.local/')
  await page.evaluate(async()=>{
    const T=await import('three')
    const {GLTFLoader}=await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader=new GLTFLoader()
    const {scene:model,animations}=await loader.loadAsync('/library.glb')
    const lantern=(await loader.loadAsync('/lantern.glb')).scene
    const scene=new T.Scene(),render=new T.WebGLRenderer({antialias:true,alpha:true})
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    scene.add(light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
    const center=new T.Vector3(0,1.85,0)
    function library(team='#175c59',construction=1) {
      const m=model.clone()
      m.traverse(o=>{
        if(o.isMesh && o.material.name==='Team'){
          o.material=o.material.clone()
          o.material.color.set(team)
        }
      })
      m.getObjectByName('Upper').scale.y=construction
      m.updateMatrixWorld(true)
      return m
    }
    function pair() {
      const group=new T.Group()
      const a=library(),b=lantern.clone()
      a.position.x=-1.85
      b.position.x=2
      group.add(a,b)
      return group
    }
    function view(m,yaw,tilt,w,h,scale,target=center) {
      scene.add(m)
      render.setSize(w,h)
      const x=w/scale/2,y=h/scale/2
      Object.assign(camera,{left:-x,right:x,top:y,bottom:-y})
      camera.updateProjectionMatrix()
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.position.set(Math.sin(a)*Math.cos(b)*15,Math.sin(b)*15,Math.cos(a)*Math.cos(b)*15).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
      scene.remove(m)
      return render.domElement
    }
    const sheet=document.createElement('canvas')
    sheet.width=1440;sheet.height=1010
    const ctx=sheet.getContext('2d')
    ctx.fillStyle='#efeada';ctx.fillRect(0,0,1440,1010)
    ctx.fillStyle='#173935';ctx.fillRect(0,0,1440,70)
    ctx.font='bold 34px DejaVu Serif';ctx.fillStyle='#fff4d8'
    ctx.textAlign='left';ctx.fillText('Library',24,46)
    ctx.fillStyle='#e6bc74';ctx.font='bold 16px DejaVu Sans Mono'
    ctx.textAlign='right';ctx.fillText('THORNHOLD   /   MODEL STUDY',1416,42)
    function label(x,y,text){
      ctx.fillStyle='#28524b';ctx.font='bold 18px DejaVu Sans Mono'
      ctx.textAlign='center';ctx.fillText(text,x,y)
    }
    for(const [i,yaw,tilt,name] of [[0,0,3,'FRONT'],[1,90,3,'SIDE'],[2,35,25,'DIAGONAL'],[3,0,89.999,'TOP / OPEN BOOK']]){
      ctx.drawImage(view(library(),yaw,tilt,360,360,64),i*360,74)
      label(i*360+180,454,name)
    }
    const boardCenter=new T.Vector3(0,1.55,0)
    ctx.drawImage(view(pair(),28,55.5,440,285,44,boardCenter),2,482)
    label(220,780,'BOARD / LANTERN')
    ctx.filter='grayscale(1)'
    ctx.drawImage(view(library(),28,55.5,270,285,44,boardCenter),442,482)
    ctx.filter='none'
    label(577,780,'GRAYSCALE')
    const variants=[
      [804,32,library(),'32 PX/TILE'],[966,20,library(),'20 PX/TILE'],
      [1128,32,library('#4657a3'),'ALLY'],[1295,32,library('#899399'),'GHOST'],
    ]
    for(const [x,scale,m,name] of variants){
      ctx.drawImage(view(m,28,55.5,160,255,scale,boardCenter),x-80,490)
      label(x,746,name)
    }
    ctx.drawImage(view(library('#175c59',.38),28,22,300,190,57,new T.Vector3(0,.85,0)),570,795)
    label(720,998,'38% BUILD')
    ctx.drawImage(view(library(),28,55.5,300,190,37,boardCenter),880,795)
    label(1030,998,'COMPLETE')
    if(animations.length) throw Error('Static library exported animation clips')
    const colors=[],materials=[],nodes=[],bounds=new T.Box3().setFromObject(model,true)
    let triangles=0
    model.traverse(o=>{
      nodes.push(o.name)
      if(o.isMesh){
        materials.push(o.material.name)
        if(o.geometry.attributes.color)colors.push(o.name)
        triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      }
    })
    const construction=library('#175c59',.38)
    const compressed=new T.Box3().setFromObject(construction,true)
    if(Math.abs(compressed.max.y-(.32+(bounds.max.y-.32)*.38))>.001)throw Error('Incorrect compression pivot')
    if(!colors.length||!materials.includes('Team'))throw Error('Required export attributes missing')
    window.result={sheet:sheet.toDataURL(),dimensions:bounds.getSize(new T.Vector3()).toArray(),min:bounds.min.toArray(),
      nodes,materials:[...new Set(materials)],colors,triangles,animations:animations.map(a=>[a.name,a.duration]),
      compressedHeight:compressed.max.y}
  })
  const {sheet,...stats}=await page.evaluate(()=>window.result)
  await writeFile('art/library/preview.png',Buffer.from(sheet.split(',')[1],'base64'))
  console.log(stats)
}finally{
  await browser.close()
}

