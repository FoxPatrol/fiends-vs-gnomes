// Draws art/<slug>/model.glb under its image draft: front, side, diagonal and game camera.
// node tools/shoot-asset.ts <slug>  ->  art/<slug>/preview.png, and close.png with two large views, front and back
// node tools/shoot-asset.ts <slug> <clip>  ->  art/<slug>/preview-<clip>.png, four moments of one clip
// Add --show <n> for a model with numbered nodes (Form1, Form2): it draws number n instead of 1, and adds -n to the names.
import { createServer } from 'vite'
import { parseArgs } from 'node:util'
import type { AddressInfo } from 'node:net'
import { launchSoftware } from './chromium.ts'

const {
  values: { show },
  positionals: [slug, clip],
} = parseArgs({ allowPositionals: true, options: { show: { type: 'string' } } })
if (!slug) throw Error('Usage: node tools/shoot-asset.ts <slug> [clip] [--show <n>]')
const shots: Record<string, string> = clip ? { ['preview-' + clip]: '&clip=' + clip } : { preview: '', close: '&close' }
const server = await createServer({ server: { port: 5391, hmr: false }, logLevel: 'error' })
const browser = await launchSoftware()
try {
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
  const failed = new Promise((_, reject) => page.on('pageerror', reject))
  for (const [name, option] of Object.entries(shots)) {
    const out = `art/${slug}/${name}${show ? '-' + show : ''}.png`
    await page.goto(
      `http://localhost:${(server.httpServer!.address() as AddressInfo).port}/art/world.html?sheet=${slug}${option}${show ? '&show=' + show : ''}`,
    )
    await Promise.race([page.waitForFunction(() => document.title === 'ready'), failed])
    await page.screenshot({ path: out })
    console.log(out)
  }
} finally {
  await browser.close()
  await server.close()
}
