import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
const frames = await mkdtemp(join(tmpdir(), 'cart-review-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({ contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({path: resolve(file === '/cart.glb' ? 'src/client/models/cart.glb' : 'node_modules/three'+file)})
  })
  await page.goto('http://art.local/')
  await page.exposeFunction('save', async (file, url) => writeFile(file==='preview.png' ? 'art/cart/preview.png' : join(frames,file), Buffer.from(url.split(',')[1], 'base64')))
  const report = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/cart.glb')
    const scene = new T.Scene(), renderer = new T.WebGLRenderer({antialias:true, alpha:true})
    renderer.setSize(480,480)
    const light=new T.DirectionalLight('#fff0cb',2.3); light.position.set(-5,9,5)
    scene.add(model,light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const material = {}, meshStats=[]
    model.traverse(o=>{
      if(o.isMesh){
        material[o.material.name]=o.material
        meshStats.push({name:o.name,triangles:(o.geometry.index?.count??o.geometry.attributes.position.count)/3,
          color:!!o.geometry.attributes.color, skin:!!o.isSkinnedMesh})
      }
    })
    const clip = Object.fromEntries(animations.map(a=>[a.name,a]))
    const radius=.21, circumference=2*Math.PI*radius
    const mixer = new T.AnimationMixer(model)
    let active
    function pose(name, f, occupied=false, tier=0, distance=0){
      if(active) active.stop()
      active=mixer.clipAction(clip[name]); active.reset().setLoop(T.LoopOnce,1)
      active.clampWhenFinished=true; active.play()
      mixer.setTime(Math.min(f/24,clip[name].duration-.000001))
      material.Passenger.color.set(occupied? '#ffcf6a':'#b48955')
      material.Tier.color.set(['#b48852','#a6bbc5','#ffcf6a'][tier])
      model.position.z=distance
      model.updateWorldMatrix(true,true)
    }
    const bounds={}
    for(const a of animations){
      let min=Infinity, max=-Infinity
      for(let f=0;f<=Math.round(a.duration*24);f++){
        pose(a.name,f)
        const b=new T.Box3().setFromObject(model,true)
        min=Math.min(min,b.min.y);max=Math.max(max,b.max.y)
      }
      bounds[a.name]={min,max}
    }
    pose('Idle',0)
    const box=new T.Box3().setFromObject(model,true)
    const dimensions=box.getSize(new T.Vector3()).toArray()
    const bones=[]
    model.traverse(o=>{if(o.isBone)bones.push(o.name)})
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
    function view(yaw,tilt,target,span=1.86,size=480){
      renderer.setSize(size,size)
      camera.left=-span/2;camera.right=span/2;camera.top=span/2;camera.bottom=-span/2
      camera.updateProjectionMatrix()
      const a=yaw*Math.PI/180, b=tilt*Math.PI/180
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(new T.Vector3(...target))
      camera.lookAt(...target)
      renderer.render(scene,camera)
    }
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
    const bg='#efeada', ink='#28524b'
    function header(width,height,sub){
      canvas.width=width;canvas.height=height
      ctx.fillStyle=bg;ctx.fillRect(0,0,width,height)
      ctx.fillStyle='#173935';ctx.fillRect(0,0,width,74)
      ctx.fillStyle='#fff4d8';ctx.textAlign='left';ctx.font='bold 34px DejaVu Serif';ctx.fillText('Cart',28,48)
      ctx.fillStyle='#e6bc74';ctx.textAlign='right';ctx.font='bold 18px DejaVu Sans Mono';ctx.fillText(sub,width-28,46)
    }
    function label(s,x,y,size=17){ctx.fillStyle=ink;ctx.font='bold '+size+'px DejaVu Sans Mono';ctx.textAlign='center';ctx.fillText(s,x,y)}
    header(1200,1020,'THORNHOLD  /  TRANSPORT STUDY')
    const views=[
      ['Idle',0,0,4,false,0,'FRONT / EMPTY'],
      ['Idle',0,90,4,false,0,'SIDE / EMPTY'],
      ['Idle',0,38,27,true,2,'DIAGONAL / OCCUPIED'],
      ['Roll',6,45,55.5,true,1,'ROLL / MIDTURN'],
      ['Jump',7,68,17,true,2,'JUMP / AIRBORNE'],
      ['Jump',12,85,12,false,0,'LAND / COMPRESSION'],
    ]
    for(let i=0;i<views.length;i++){
      const [name,f,yaw,tilt,occupied,tier,title]=views[i], x=(i%3)*400,y=74+Math.floor(i/3)*335
      pose(name,f,occupied,tier)
      view(yaw,tilt,[0,.36,0],1.86)
      ctx.drawImage(renderer.domElement,x+40,y-10,320,320)
      label(title,x+200,y+310)
    }
    // Real board sample and one smaller appearance over tile outlines.
    ctx.strokeStyle='#c9c4b4';ctx.beginPath();ctx.moveTo(20,748);ctx.lineTo(1180,748);ctx.stroke()
    for(const [x,scale,title] of [[185,32,'32 PX / TILE'],[450,20,'20 PX / TILE']]){
      ctx.strokeStyle='#b9bcab'
      for(let j=-1;j<2;j++)ctx.strokeRect(x+j*scale- scale/2,817-scale/2,scale,scale)
      pose('Idle',0,true,1)
      view(45,55.5,[0,.35,0],2.2,Math.round(2.2*scale))
      ctx.drawImage(renderer.domElement,x-1.1*scale,817-1.1*scale)
      label(title,x,880)
    }
    // Marked spoke starts and returns at the same phase after one circumference.
    for(const [i,frame] of [0,6,12,18,24].entries()){
      const x=630+i*110
      pose('Roll',frame,false,0)
      view(90,3,[0,.32,0],1.75,220)
      ctx.drawImage(renderer.domElement,x-53,777,106,106)
      label('F'+frame,x,911,14)
    }
    label('ONE TURN / 1.319 TILE',850,957)
    label('BOARD SCALE / OCCUPIED',300,957)
    await window.save('preview.png',canvas.toDataURL())
    // Ground grid remains fixed as cart advances; a wheel returns at the same marked phase.
    const grid=new T.GridHelper(12,48,'#a8b0a1','#c4c6b5')
    grid.position.y=-.003;scene.add(grid)
    for(let f=0;f<112;f++){
      header(960,600,'THORNHOLD  /  CONTACT REVIEW')
      const twoRolls=f<48, occupied=f>=24 && f<80
      const jump=f>=60 && f<=76
      const distance=twoRolls?circumference*f/24:2*circumference
      const name=twoRolls?'Roll':jump?'Jump':'Idle'
      const frame=twoRolls?f%24:jump?f-60:0
      pose(name,frame,occupied,f>=24?2:0,distance)
      view(65,23,[0,.35,distance],2.3,480)
      ctx.drawImage(renderer.domElement,12,84,480,480)
      view(42,55.5,[0,.36,distance],2.1,480)
      ctx.drawImage(renderer.domElement,468,84,480,480)
      label(twoRolls?'ROLL '+(f<24?'EMPTY':'OCCUPIED'):jump?'JUMP / '+(frame<=7?'LIFT':'LAND'):'STOP',250,582)
      label('DISPLACEMENT '+distance.toFixed(3)+' TILE',720,582)
      await window.save(String(f).padStart(3,'0')+'.png',canvas.toDataURL())
    }
    return {dimensions,clips:animations.map(a=>[a.name,a.duration]),bounds,meshStats,bones}
  })
  console.log(JSON.stringify(report,null,2))
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24','-i',join(frames,'%03d.png'),'-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart','art/cart/motion.mp4'])
} finally {
  await browser.close()
  await rm(frames,{recursive:true,force:true})
}
