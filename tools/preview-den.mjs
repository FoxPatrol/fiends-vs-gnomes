import { studio, savePng, writeVideo } from './studio.ts'

const names = ['imp-bazaar', 'heartwell', 'claw-rack', 'fang-vault']
await studio(
  async (page) => {
    const result = await page.evaluate(async (names) => {
      const T = await import('three')
      const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
      const scene = new T.Scene()
      const sun = new T.DirectionalLight('#fff0cb', 2.3)
      sun.position.set(-5, 9, 5)
      scene.add(sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
      const sheet = document.createElement('canvas')
      sheet.width = 1240
      sheet.height = 1110
      const c = sheet.getContext('2d')
      c.fillStyle = '#efeada'
      c.fillRect(0, 0, sheet.width, sheet.height)
      c.fillStyle = '#173935'
      c.fillRect(0, 0, sheet.width, 60)
      c.font = 'bold 19px monospace'
      c.fillStyle = '#fff4d8'
      c.textAlign = 'center'
      const views = [
        ['FRONT', 0, 0, 66],
        ['SIDE', 90, 0, 66],
        ['DIAGONAL', 35, 33, 56],
        ['GAME 32px', 0, 55.5, 32],
        ['16px', 0, 55.5, 16],
      ]
      const stats = [],
        actors = []
      for (const [i, name] of names.entries()) {
        const { scene: model, animations } = await new GLTFLoader().loadAsync('/' + name + '.glb')
        const clip = animations[0]
        if (animations.length !== 1 || clip.name !== 'Idle' || clip.duration !== [8, 4, 4, 6][i]) throw Error(name)
        const mixer = new T.AnimationMixer(model)
        const action = mixer.clipAction(clip)
        action.setLoop(T.LoopOnce, 1)
        action.clampWhenFinished = true
        action.play()
        const bounds = new T.Box3()
        const base = model.getObjectByName('Base')
        const pose = () => {
          const values = []
          model.traverse((n) => values.push(...n.matrixWorld.toArray()))
          return values
        }
        let rest
        for (let frame = 0; frame <= 24 * clip.duration; frame++) {
          mixer.setTime(frame / 24)
          model.updateMatrixWorld(true)
          const b = new T.Box3().setFromObject(model, true)
          if (Math.abs(b.min.y) > 1e-5 || !base.matrixWorld.equals(new T.Matrix4()))
            throw Error(name + ' ground ' + frame + ' ' + b.min.y)
          bounds.union(b)
          if (!frame) rest = pose()
          if (frame === clip.duration * 24 && pose().some((x, k) => Math.abs(x - rest[k]) > 1e-4))
            throw Error(name + ' seam')
        }
        action.reset().setLoop(T.LoopRepeat, Infinity).play()
        mixer.setTime([2, 0.5, 0.3, 3.3][i])
        const center = bounds.getCenter(new T.Vector3())
        let tris = 0
        model.traverse((n) => {
          if (!n.isMesh) return
          if (n.isSkinnedMesh || !n.geometry.hasAttribute('color')) throw Error(name)
          if (n.material.transparent) n.material.depthWrite = false
          tris += n.geometry.index.count / 3
        })
        stats.push([
          name,
          bounds
            .getSize(new T.Vector3())
            .toArray()
            .map((x) => x.toFixed(2)),
          tris,
          clip.duration,
        ])
        actors.push({ model, mixer, center })
        scene.add(model)
        const y = 60 + i * 260
        for (const [j, [label, yaw, pitch, scale]] of views.entries()) {
          const x = [260, 510, 770, 1000, 1160][j]
          if (!i) c.fillText(label, x, 38)
          const a = (yaw * Math.PI) / 180,
            b = (pitch * Math.PI) / 180
          const half = 128 / scale
          const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 100)
          camera.position
            .set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
            .multiplyScalar(10)
            .add(center)
          camera.lookAt(center)
          renderer.setSize(256, 256)
          renderer.render(scene, camera)
          c.drawImage(renderer.domElement, x - 128, y)
        }
        c.save()
        c.fillStyle = '#173935'
        c.fillText(name, 72, y + 130)
        c.restore()
        scene.remove(model)
      }
      // Two complete loops of the longest gesture, in the same light as the board.
      const camera = new T.OrthographicCamera(-5.1, 5.1, 4.08, -4.08, 0.1, 100)
      const pitch = Math.PI / 4
      camera.position.set(0, 10, 10)
      camera.lookAt(0, 0, 0)
      renderer.setSize(900, 720)
      scene.background = new T.Color('#183038')
      actors.forEach(({ model, center }, i) => {
        const lift = i < 2 ? 1.68 : -1.85
        model.position.set(i % 2 ? 2.25 : -2.25, lift * Math.cos(pitch), -lift * Math.sin(pitch)).sub(center)
        model.rotation.y = i % 2 ? -0.23 : 0.22
        scene.add(model)
      })
      window.frame = (t) => {
        for (const actor of actors) actor.mixer.setTime(t)
        renderer.render(scene, camera)
        return renderer.domElement.toDataURL('image/jpeg', 0.94)
      }
      return { stats, png: sheet.toDataURL() }
    }, names)
    console.log(result.stats)
    await savePng('art/den.png', result.png)
    if (!process.argv.includes('--stills'))
      await writeVideo('art/den-idles.mp4', 16 * 24, (i) => page.evaluate((t) => window.frame(t), i / 24))
  },
  (path) => (names.some((name) => path === '/' + name + '.glb') ? 'src/client/models' + path : undefined),
)
