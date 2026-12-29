// Review the new models and the Pit before their placement code lands.
import { studio, savePng, writeVideo } from './studio.ts'

const folder = 'art/moonlit/'
await studio(
  async (page) => {
    const sheet = await page.evaluate(async () => {
      const T = await import('three')
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
      const loader = new GLTFLoader()
      const renderer = new T.WebGLRenderer({ antialias: true })
      renderer.setClearColor('#121b34')
      const scene = new T.Scene()
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
      const sun = new T.DirectionalLight('#cfdcff', 2.3)
      sun.position.set(-7, 9, -3)
      const sky = new T.HemisphereLight('#93a9dc', '#2a2b4a', 1.3)
      const group = new T.Group()
      scene.add(sun, sky, group)
      const sheet = document.createElement('canvas')
      sheet.width = 1360
      sheet.height = 1450
      const ctx = sheet.getContext('2d')
      ctx.fillStyle = '#070d1c'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      ctx.fillStyle = '#ffe9bd'
      ctx.font = '17px sans-serif'
      const names = [
        'basalt',
        'basalt-moss',
        'basalt-big',
        'basalt-low',
        'boulder',
        'crystal-seam',
        'gold-seam',
        'ramp-beacon',
        'den-pillar',
        'grass-tuft',
        'moon-flowers',
        'pebbles',
        'fiend',
      ]
      const models = {}
      function view(w, h, span, y, angle, elevation) {
        renderer.setSize(w, h)
        camera.left = (-span * w) / h / 2
        camera.right = -camera.left
        camera.top = span / 2
        camera.bottom = -camera.top
        camera.updateProjectionMatrix()
        camera.position.set(
          Math.sin(angle) * Math.cos(elevation) * 30,
          y + Math.sin(elevation) * 30,
          Math.cos(angle) * Math.cos(elevation) * 30,
        )
        camera.lookAt(0, y, 0)
        renderer.render(scene, camera)
        return renderer.domElement
      }
      const game = Math.asin(0.824)
      const add = (name, x, z) => {
        const obj = models[name].scene
        group.add(obj)
        obj.position.set(x, 0, z)
        return obj
      }
      const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshBasicMaterial({ color: '#23344b' }))
      floor.rotation.x = -Math.PI / 2
      for (const [i, name] of names.entries()) {
        models[name] = await loader.loadAsync('/models/' + name + '.glb')
        group.clear()
        group.add(floor)
        const model = add(name, 0, 0)
        const box = new T.Box3().setFromObject(model, true)
        const size = box.getSize(new T.Vector3())
        const span = Math.max(size.x, size.z, box.max.y) * 1.62
        const y = 44 + i * 84
        ctx.fillText(name, 20, y + 44)
        for (const [j, angle] of [0, Math.PI / 2, 0.72, 0].entries()) {
          const elevation = [0, 0, 0.52, game][j]
          ctx.drawImage(view(132, 82, span, box.max.y * 0.44, angle, elevation), 158 + 134 * j, y)
        }
        for (const [j, scale] of [32, 18].entries())
          ctx.drawImage(view(132, 82, 82 / scale, box.max.y * 0.58, 0, game), 694 + 134 * j, y)
      }
      for (const [i, label] of ['Front', 'Side', 'Diagonal', 'Game', '32 px/tile', '18 px/tile'].entries())
        ctx.fillText(label, 168 + i * 134, 30)
      for (const name of ['gnome', 'heartwell', 'imp-bazaar', 'claw-rack', 'fang-vault'])
        models[name] = await loader.loadAsync('/models/' + name + '.glb')
      group.clear()
      group.add(floor)
      for (const [i, name] of ['pit-floor', 'pit-runes'].entries()) {
        const map = await new T.TextureLoader().loadAsync('/textures/' + name + '.png')
        map.colorSpace = T.SRGBColorSpace
        const plane = new T.Mesh(
          new T.PlaneGeometry(17, 17),
          new T.MeshBasicMaterial({
            map,
            transparent: true,
            depthWrite: false,
            blending: i ? T.AdditiveBlending : T.NormalBlending,
          }),
        )
        plane.rotation.x = -Math.PI / 2
        plane.position.y = 0.005 * (i + 1)
        plane.renderOrder = i
        group.add(plane)
      }
      const fiend = add('fiend', -2, 1.3)
      add('gnome', 1, 4)
      add('heartwell', 0, 0)
      add('imp-bazaar', -3, -4)
      add('claw-rack', 3, -4)
      add('fang-vault', 5, 0)
      for (const x of [-5, 5])
        for (const z of [-5, 5]) {
          const pillar = models['den-pillar'].scene.clone()
          pillar.position.set(x, 0, z)
          group.add(pillar)
        }
      ctx.fillText('Pit layers', 980, 30)
      ctx.drawImage(view(380, 380, 17, 0, 0, game), 972, 44)
      ctx.fillText('Impact sequence', 980, 470)
      for (const [i, name] of ['fx-hit', 'fx-dust', 'mist'].entries()) {
        const img = new Image()
        img.src = '/textures/' + name + '.png'
        await img.decode()
        if (i === 0) ctx.drawImage(img, 1100, 490, 128, 128)
        if (i === 1) ctx.drawImage(img, 972, 632, 380, 380 / 6)
        if (i === 2) {
          ctx.fillText('Mist across four tiles', 980, 740)
          for (let x = 0; x < 2; x++)
            for (let y = 0; y < 2; y++) ctx.drawImage(img, 972 + 190 * x, 756 + 190 * y, 190, 190)
        }
      }
      group.clear()
      group.add(floor)
      const wall = [
        'basalt',
        'basalt-moss',
        'basalt-low',
        'basalt-big',
        'basalt',
        'basalt-low',
        'basalt-moss',
        'basalt-big',
        'basalt-moss',
        'basalt',
        'basalt',
        'basalt-low',
        'basalt-big',
        'basalt-moss',
        'basalt-low',
        'basalt',
      ]
      let x = -10
      for (let i = 0; x <= 10; i++) {
        const name = wall[i % wall.length]
        const obj = models[name].scene.clone()
        const big = name === 'basalt-big'
        obj.position.set(x + (big ? 0.5 : 0), 0, big ? -0.5 : 0)
        obj.rotation.y = i * 1.72
        obj.scale.y = 1 + 0.31 * Math.sin(i * 1.24)
        group.add(obj)
        x += big ? 2 : 1
      }
      ctx.fillText('Mixed wall', 20, 1172)
      ctx.drawImage(view(1360, 260, 4.6, 0.8, 0, game), 0, 1186)
      group.clear()
      group.add(floor, fiend)
      fiend.position.set(0, 0, 0)
      const mixer = new T.AnimationMixer(fiend)
      const reel = document.createElement('canvas')
      reel.width = 800
      reel.height = 400
      const pen = reel.getContext('2d')
      const clips = ['Idle', 'Walk', 'Hit', 'HitRight', 'Cast'].map((name) =>
        mixer.clipAction(T.AnimationClip.findByName(models.fiend.animations, name)),
      )
      let previous
      window.frame = (frame) => {
        const clip = clips[frame < 96 ? 0 : frame < 144 ? 1 : frame < 160 ? 2 : frame < 176 ? 3 : 4]
        if (previous !== clip) {
          clip.reset().play()
          if (previous) clip.crossFadeFrom(previous, 0.07, false)
          previous = clip
        }
        mixer.update(1 / 24)
        pen.drawImage(view(400, 400, 4.8, 1.45, 0, 0.22), 0, 0)
        pen.drawImage(view(400, 400, 4.8, 1.32, 0, game), 400, 0)
        pen.fillStyle = '#ffe9bd'
        pen.font = '18px sans-serif'
        pen.fillText(clip.getClip().name, 16, 30)
        return reel.toDataURL('image/jpeg', 0.94)
      }
      return sheet.toDataURL()
    })
    await savePng(folder + 'assets.png', sheet)
    if (!process.argv.includes('--stills'))
      await writeVideo(folder + 'eyes.mp4', 200, (i) => page.evaluate((n) => window.frame(n), i))
  },
  (path) => (/^\/(models|textures)\//.test(path) ? 'src/client' + path : undefined),
)
