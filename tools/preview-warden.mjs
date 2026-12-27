import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const frames = await mkdtemp(join(tmpdir(), 'warden-motion-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    const assets = {
      '/warden.glb': 'src/client/models/warden.glb',
      '/wall.glb': 'art/wall/draft.glb',
      '/sellsword.glb': 'art/sellsword/draft.glb',
    }
    return file === '/' ? route.fulfill({ contentType: 'text/html',
      body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({ path:resolve(assets[file] ?? 'node_modules/three'+file) })
  })
  await page.goto('http://art.local/')
  await page.exposeFunction('save', async (name,url) => {
    const path = name === 'sheet' ? 'art/warden/preview.png' : join(frames, name+'.png')
    await writeFile(path,Buffer.from(url.split(',')[1],'base64'))
  })
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { clone }=await import('/examples/jsm/utils/SkeletonUtils.js')
    const loader=new GLTFLoader()
    const {scene:model,animations}=await loader.loadAsync('/warden.glb')
    const wall=(await loader.loadAsync('/wall.glb')).scene
    const sellsword=(await loader.loadAsync('/sellsword.glb')).scene
    const ally=clone(model)
    const transitionModel=clone(model)
    ally.traverse(n=>{
      if(n.isMesh){
        n.material=n.material.clone()
        if(n.material.name==='Team')n.material.color.set('#90aaff')
      }
    })
    const scene=new T.Scene(),render=new T.WebGLRenderer({antialias:true,alpha:true})
    render.setSize(480,480)
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    scene.add(light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,100)
    const mixer=new T.AnimationMixer(model), allyMixer=new T.AnimationMixer(ally)
    const transitionMixer=new T.AnimationMixer(transitionModel)
    function sample(mix,name,f){
      mix.stopAllAction()
      const a=mix.clipAction(animations.find(a=>a.name===name)).reset()
      a.setLoop(T.LoopOnce,1)
      a.clampWhenFinished=true
      a.play()
      mix.setTime(f/24)
    }
    const bounds={}
    for(const animation of animations){
      const combined=new T.Box3()
      for(let f=0;f<=Math.round(animation.duration*24);f++){
        sample(mixer,animation.name,f)
        model.updateMatrixWorld(true)
        const box=new T.Box3().setFromObject(model,true)
        combined.union(box)
      }
      bounds[animation.name]={min:combined.min.toArray(),max:combined.max.toArray()}
    }
    sample(mixer,'Idle',0)
    model.updateMatrixWorld(true)
    const base=new T.Box3().setFromObject(model,true)
    const meshes=[]
    model.traverse(n=>{if(n.isMesh)meshes.push({name:n.name,material:n.material.name,triangles:(n.geometry.index?.count??n.geometry.attributes.position.count)/3,attributes:Object.keys(n.geometry.attributes),bones:n.skeleton?.bones.map(b=>b.name),color:n.material.color.toArray()})})
    const neighbor=new T.Group()
    // Normalize wall study to one-tile width without altering Warden scale.
    for(const x of [-1,1]){
      const w=wall.clone()
      const box=new T.Box3().setFromObject(w,true)
      const size=box.getSize(new T.Vector3())
      w.scale.multiplyScalar(.94/size.x)
      w.position.set(x,0,0)
      neighbor.add(w)
    }
    const foundation=new T.Mesh(new T.BoxGeometry(.88,.14,.88),new T.MeshStandardMaterial({color:'#89969c'}))
    foundation.position.set(.13,.07,.95)
    const grid=new T.GridHelper(6,6,'#a5a99c','#c9c4af')
    grid.position.y=-.006
    function setup(name,f,yaw,tilt,span=3,context=''){
      scene.remove(model,ally,sellsword,neighbor,foundation,grid,transitionModel)
      grid.position.z=0
      neighbor.position.z=0
      model.position.set(0,0,0); ally.position.set(0,0,0)
      let target=new T.Vector3(0,1.1,0)
      if(context==='walk'){
        scene.add(neighbor,grid)
        target.set(0,.8,0)
      } else if(context==='build'||context==='transition'){
        scene.add(foundation,grid)
        target.set(.08,1,.28)
      } else if(context==='compare'){
        model.position.x=-1.24; ally.position.x=0; sellsword.position.x=1.48
        sample(allyMixer,'Idle',f)
        scene.add(ally,sellsword,grid)
      }
      if(context==="transition") scene.add(transitionModel)
      else {scene.add(model);sample(mixer,name,f)}
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.left=-span/2;camera.right=span/2;camera.top=span/2;camera.bottom=-span/2
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
    }
    const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
    sheet.width=1440;sheet.height=1340
    ctx.fillStyle='#efeada';ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle='#173935';ctx.fillRect(0,0,sheet.width,84)
    ctx.fillStyle='#fff4d8';ctx.font='bold 40px DejaVu Serif';ctx.fillText('Warden',30,56)
    ctx.textAlign='right';ctx.fillStyle='#e6bc74';ctx.font='bold 20px DejaVu Sans Mono'
    ctx.fillText('THORNHOLD   /   MOTION STUDY',1400,52)
    const views=[
      ['Idle',0,0,4,2.85,'','FRONT'],['Idle',0,90,4,2.85,'','SIDE'],
      ['Idle',0,38,19,2.85,'','DIAGONAL'],
      ['Walk',6,0,55.5,3.8,'walk','PASSING L / TILE'],
      ['Walk',18,0,55.5,3.8,'walk','PASSING R / TILE'],
      ['Build',10,35,55.5,3.8,'build','BUILD / FOUNDATION'],
    ]
    ctx.textAlign='center'
    for(const [i,[name,f,yaw,tilt,span,context,label]] of views.entries()){
      setup(name,f,yaw,tilt,span,context)
      const x=(i%3)*480,y=84+Math.floor(i/3)*415
      ctx.drawImage(render.domElement,x+40,y,400,400)
      ctx.fillStyle='#28524b';ctx.fillText(label,x+240,y+402)
    }
    setup('Idle',0,15,55.5,4.8,'compare')
    ctx.drawImage(render.domElement,30,910,390,390)
    ctx.fillStyle='#28524b';ctx.fillText('LOCAL / ALLIED / SELLSWORD',225,1315)
    setup('Idle',0,0,55.5,4.8,'compare')
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(render.domElement,677,1030,154,154)
    ctx.drawImage(render.domElement,1018,1062,77,77)
    ctx.imageSmoothingEnabled=true
    ctx.fillText('32 PX / TILE',754,1215);ctx.fillText('16 PX / TILE',1056,1215)
    await window.save('sheet',sheet.toDataURL())
    sheet.width=1440;sheet.height=560
    ctx.fillStyle='#173935';ctx.fillRect(0,0,1440,84)
    ctx.fillStyle='#fff4d8';ctx.textAlign='left';ctx.font='bold 40px DejaVu Serif';ctx.fillText('Warden',30,56)
    ctx.font='bold 20px DejaVu Sans Mono'
    
    for(const baseWall of [...neighbor.children]){
      for(const z of [-2,-1,1,2]){
        const w=baseWall.clone()
        w.position.z=z
        neighbor.add(w)
      }
    }
    let current
    function transition(name){
      const next=transitionMixer.clipAction(animations.find(a=>a.name===name))
      next.reset()
      if(name==='Build'){next.setLoop(T.LoopOnce,1);next.clampWhenFinished=true}
      else next.setLoop(T.LoopRepeat,Infinity)
      if(current)current.fadeOut(.07)
      next.fadeIn(current ? .07 : 0).play()
      current=next
    }
    for(let frame=0;frame<100;frame++){
      const changes={0:'Idle',4:'Build',24:'Idle',45:'Walk',56:'Build',64:'Walk',82:'Idle'}
      if(changes[frame])transition(changes[frame])
      transitionMixer.update(1/24)

      ctx.fillStyle='#efeada';ctx.fillRect(0,84,1440,476)
      const buildFrame=0
      for(const [i,[name,f,yaw,tilt,span,context,label]] of [
        ['Idle',frame%48,18,12,2.85,'','IDLE'],
        ['Walk',frame%24,24,36,3.25,'walk','WALK / TILE'],
        ['Build',buildFrame,38,22,3.4,'transition',frame<45?'BUILD / RETURN':'INTERRUPTED BUILD']
      ].entries()){
        setup(name,f,yaw,tilt,span,context)
        if(context==='walk'){
          grid.position.z=-(frame*.68/24)%1
          neighbor.position.z=-(frame*.68/24)%1
          render.render(scene,camera)
        }
        ctx.drawImage(render.domElement,i*480+20,84,440,440)
        ctx.textAlign='center';ctx.fillStyle='#28524b';ctx.fillText(label,i*480+240,550)
      }
      await window.save(String(frame).padStart(3,'0'),sheet.toDataURL())
    }
    return {rest:base.getSize(new T.Vector3()).toArray(),bounds,clips:animations.map(a=>[a.name,a.duration]),meshes}
  })
  console.log(JSON.stringify(result,null,2))
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24','-i',join(frames,'%03d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-an','art/warden/motion.mp4'])
} finally {
  await browser.close()
  await rm(frames,{recursive:true,force:true})
}
