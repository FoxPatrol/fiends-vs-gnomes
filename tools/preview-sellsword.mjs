import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
const frames = await mkdtemp(join(tmpdir(), 'sellsword-motion-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({ contentType:'text/html',
      body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({ path:resolve(file==='/sellsword.glb'?'src/client/models/sellsword.glb':'node_modules/three'+file) })
  })
  await page.goto('http://art.local/')
  await page.exposeFunction('save', async (name,url) => {
    await writeFile(name==='sheet'?'art/sellsword/preview.png':join(frames,name+'.png'),
      Buffer.from(url.split(',')[1],'base64'))
  })
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { clone }=await import('/examples/jsm/utils/SkeletonUtils.js')
    const {scene:model,animations}=await new GLTFLoader().loadAsync('/sellsword.glb')
    const volley=clone(model)
    const scene=new T.Scene(),render=new T.WebGLRenderer({antialias:true,alpha:true})
    render.setSize(520,520)
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    scene.add(light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,100)
    const mixer=new T.AnimationMixer(model), rapid=new T.AnimationMixer(volley)
    function sample(name,f){
      mixer.stopAllAction()
      const a=mixer.clipAction(animations.find(a=>a.name===name)).reset()
      a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true;a.play()
      mixer.setTime(f/24)
      model.updateMatrixWorld(true)
    }
    const bounds={}
    for(const animation of animations){
      const combined=new T.Box3()
      for(let f=0;f<=Math.round(animation.duration*24);f++){
        sample(animation.name,f)
        combined.union(new T.Box3().setFromObject(model,true))
      }
      bounds[animation.name]={min:combined.min.toArray(),max:combined.max.toArray()}
    }
    sample('Idle',0)
    const base=new T.Box3().setFromObject(model,true)
    const meshes=[]
    model.traverse(n=>{
      if(n.isMesh){
        meshes.push({name:n.name,material:n.material.name,triangles:(n.geometry.index?.count??n.geometry.attributes.position.count)/3,
        attributes:Object.keys(n.geometry.attributes),bones:n.skeleton?.bones.map(b=>b.name),skin:n.isSkinnedMesh})
      }
    })
    for(const m of [model,volley])m.traverse(n=>{if(n.isSkinnedMesh)n.frustumCulled=false})
    const neighbor=new T.Group()
    for(const x of [-1,1]){
      const tile=new T.Mesh(new T.BoxGeometry(.92,.10,.92),new T.MeshStandardMaterial({color:'#89969c'}))
      tile.position.set(x,-.055,0);neighbor.add(tile)
    }
    const grid=new T.GridHelper(8,8,'#a5a99c','#c9c4af')
    grid.position.y=-.008
    function setup(name,f,yaw,tilt,span=3,context=''){
      scene.remove(model,volley,neighbor,grid)
      grid.position.z=0;neighbor.position.z=0
      const target=new T.Vector3(0,1.1,0)
      if(context){
        scene.add(grid)
        target.set(0,.85,.13)
      }
      if(context==='walk'||context==='game')scene.add(neighbor)
      if(context==='volley')scene.add(volley)
      else {scene.add(model);sample(name,f)}
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.left=-span/2;camera.right=span/2;camera.top=span/2;camera.bottom=-span/2
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
    }
    const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
    sheet.width=1440;sheet.height=1284
    function heading(title){
      ctx.fillStyle='#efeada';ctx.fillRect(0,0,sheet.width,sheet.height)
      ctx.fillStyle='#173935';ctx.fillRect(0,0,sheet.width,84)
      ctx.fillStyle='#fff4d8';ctx.textAlign='left';ctx.font='bold 40px DejaVu Serif';ctx.fillText('Sellsword',30,56)
      ctx.textAlign='right';ctx.fillStyle='#e6bc74';ctx.font='bold 20px DejaVu Sans Mono'
      ctx.fillText(title,1400,52)
    }
    heading('THORNHOLD   /   MOTION STUDY')
    const views=[
      ['Idle',0,0,4,2.85,'','FRONT'],['Idle',0,90,4,2.85,'','SIDE'],
      ['Idle',0,38,19,2.85,'','DIAGONAL'],
      ['Fire',0,25,55.5,3.55,'fire','SIGHT / FIRING LINE'],
      ['Fire',2,45,36,3.55,'fire','THRUST / FRAME 2'],
      ['Fire',4,90,24,3.55,'fire','RECOIL / FRAME 4'],
    ]
    ctx.textAlign='center'
    for(const [i,[name,f,yaw,tilt,span,context,label]] of views.entries()){
      setup(name,f,yaw,tilt,span,context)
      const x=(i%3)*480,y=84+Math.floor(i/3)*415
      ctx.drawImage(render.domElement,x+40,y,400,400)
      ctx.fillStyle='#28524b';ctx.fillText(label,x+240,y+402)
    }
    setup('Walk',6,15,55.5,3.85,'game')
    ctx.drawImage(render.domElement,70,915,345,345)
    ctx.fillStyle='#28524b';ctx.fillText('WALK / TILE CONTEXT',240,1265)
    for(const [x,scale] of [[720,32],[1140,16]]){
      setup('Idle',0,0,55.5,4,'game')
      ctx.imageSmoothingEnabled=false
      ctx.drawImage(render.domElement,x-2*scale,1085-2*scale,scale*4,scale*4)
      ctx.imageSmoothingEnabled=true
      ctx.fillText(scale+' PX / TILE',x,1200)
    }
    await window.save('sheet',sheet.toDataURL())

    // Replay at a 0.2 s shot interval (Fire runs once at 2.5x) with a 70 ms walk blend.
    sheet.height=566
    const action=name=>rapid.clipAction(animations.find(a=>a.name===name))
    const idle=action('Idle'),fire=action('Fire'),walk=action('Walk')
    idle.play()
    fire.setLoop(T.LoopOnce,1);fire.clampWhenFinished=true;fire.timeScale=2.5
    let current=idle,lastShot=-1,shots=0
    const shotTimes=[.5,.7,.9,1.1,1.3]
    for(let frame=0;frame<124;frame++){
      const time=frame/24
      const nextShot=shotTimes.findIndex((shot,i)=>i>lastShot&&shot<=time+1e-6)
      if(nextShot!==-1){
        lastShot=nextShot
        shots++
        if(current!==fire){
          current.fadeOut(.07)
          fire.reset().fadeIn(.07).play();current=fire
        }else fire.reset().play()
      }
      if(time>=1.5&&current!==walk){
        current.fadeOut(.07);walk.reset().fadeIn(.07).play();current=walk
      }
      rapid.update(1/24)
      heading('THORNHOLD   /   MOTION STUDY')
      for(const [i,[name,f,yaw,tilt,span,context,label]] of [
        frame<96?['Idle',frame%48,18,14,2.85,'','IDLE']:['Fire',Math.min(frame-96,12),18,14,2.85,'','FIRE / NORMAL SPEED'],
        ['Walk',frame%24,45,28,3.2,'walk','WALK / 0.90 TILE STRIDE'],
        ['Fire',0,20,55.5,3.4,'volley',time<.5?'GUARD':time<1.5?'RAPID SHOT '+shots+' / 5':'WALK / 70 MS BLEND'],
      ].entries()){
        setup(name,f,yaw,tilt,span,context)
        if(context==='walk'||(context==='volley'&&current===walk)){
          grid.position.z=-(frame*.9/24)%1
          neighbor.position.z=grid.position.z
          render.render(scene,camera)
        }
        ctx.drawImage(render.domElement,i*480+20,84,440,440)
        ctx.textAlign='center';ctx.fillStyle='#28524b';ctx.fillText(label,i*480+240,550)
      }
      await window.save(String(frame).padStart(3,'0'),sheet.toDataURL())
    }
    return {rest:base.getSize(new T.Vector3()).toArray(),bounds,clips:animations.map(a=>[a.name,a.duration]),meshes,shots}
  })
  console.log(JSON.stringify(result,null,2))
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-framerate','24','-i',join(frames,'%03d.png'),'-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-an','art/sellsword/motion.mp4'])
} finally {
  await browser.close()
  await rm(frames,{recursive:true,force:true})
}

