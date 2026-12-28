import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Loads src/client/models/<name>.glb without a browser.
export async function loadModel(name: string) {
  const file = await readFile(new URL('../src/client/models/' + name + '.glb', import.meta.url))
  return new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
}
