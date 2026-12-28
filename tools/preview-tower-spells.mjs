// Run from the project root. Sample the real client effect at normal and quarter speed.
import { createServer } from 'vite'
import { launchSoftware } from './chromium.ts'
import { savePng, writeVideo } from './studio.ts'

const server = await createServer({ server: { port: 0, host:'127.0.0.1', hmr:false },logLevel:'error' })
await server.listen()
const browser = await launchSoftware()
try {
  const page = await browser.newPage()
  await page.route('**/preview.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(server.resolvedUrls.local[0]+'preview.html')
  await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const { TowerSpells } = await import('/src/client/towerSpells.ts')
    const loader = new GLTFLoader()
    const [asset,...models] = await Promise.all(['tower-spells','tower-1','tower-2','tower-3','fiend'].map(name=>loader.loadAsync('/src/client/models/'+name+'.glb')))
    const scene = new T.Scene()
    const renderer = new T.WebGLRenderer({antialias:true,alpha:true})
    renderer.setSize(960,1080)
    const sun = new T.DirectionalLight('#fff0cb',2.3)
    sun.position.set(-5,9,5)
    scene.add(sun,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-6,6,6.75,-6.75,.1,100)
    camera.position.set(0,20.6,14.16)
    camera.lookAt(0,0,0)
    const units=[],shots=[]
    const {clone}=await import('/node_modules/three/examples/jsm/utils/SkeletonUtils.js')
    for(let i=0;i<3;i++){
      const y=(i-1)*4.5/.824+1.25
      const tower=models[i].scene
      tower.traverse(n=>{if(/^Rank[2-6]$/.test(n.name)) n.visible=false})
      tower.position.set(-3.9,0,y)
      const target=clone(models[3].scene)
      target.position.set(3.9,0,y)
      target.rotation.y=-1
      target.scale.setScalar(.9)
      scene.add(tower,target)
      units.push({kind:'Tower',id:i,x:-4.9,y:y-1,size:2,level:i*6+1})
      shots.push({a:{x:-3.9,y},b:{x:3.9,y},t:0,speed:20})
    }
    const board={scene,ground:{at:()=>0},models:{assets:new Map([['tower-spells',asset]]),actorRoot:id=>models[id].scene}}
    const fx=new TowerSpells()
    const canvas=document.createElement('canvas')
    canvas.width=1280
    canvas.height=1080
    const ctx=canvas.getContext('2d')
    window.frame=(t,png,fire=0)=>{
      for(const shot of shots)shot.t=fire
      fx.draw(board,{t:t+fire,units,shots,speed:0},0)
      renderer.render(scene,camera)
      for(let i=0;i<3;i++){
        const y=i*360
        ctx.fillStyle=['#0c2427','#1b1630','#0b2138'][i]
        ctx.fillRect(0,y,1280,360)
        ctx.fillStyle=['#69ffbd','#d393ff','#68deff'][i]
        ctx.font='bold 22px sans-serif'
        ctx.fillText('TOWER  0'+(i+1),44,y+156)
        ctx.fillStyle='#f8f8ee'
        ctx.font='bold 42px sans-serif'
        ctx.fillText(['Gale Blade','Fork Bolt','Ice Lance'][i],42,y+212)
      }
      ctx.drawImage(renderer.domElement,320,0)
      return canvas.toDataURL(png?'image/png':'image/jpeg',.96)
    }
  })
  const folder='art/tower-spells/'
  await savePng(folder+'preview.png',await page.evaluate(()=>window.frame(.225,true)))
  const frames=[]
  // Two real-time shots and two slowed down, all with distinct launch times.
  for(const [fire,rate] of [24,24,96,96].entries()){
    for(let i=0;i<rate*.75;i++) frames.push(await page.evaluate(([t,f])=>window.frame(t,false,f),[i/rate,fire]))
  }
  await writeVideo(folder+'motion.mp4',frames.length,async i=>frames[i])
}finally{
  await browser.close()
  await server.close()
}
