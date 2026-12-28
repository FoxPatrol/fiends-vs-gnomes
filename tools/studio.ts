import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Page } from 'playwright'
import { launchSoftware } from './chromium.ts'

// The page behind http://art.local/: three.js from node_modules, plus the paths a script maps itself.
const PAGE =
  '<script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script>'

// Runs work(page) on an empty page with three.js loaded, then closes the browser even if work throws.
// files(path) maps a model path such as '/hall.glb' to a file; any other path is read from node_modules/three.
export async function studio(
  work: (page: Page) => Promise<void>,
  files: (path: string) => string | undefined = () => undefined,
) {
  const browser = await launchSoftware()
  try {
    const page = await browser.newPage()
    await page.route('http://art.local/**', (route) => {
      const path = new URL(route.request().url()).pathname
      return path === '/'
        ? route.fulfill({ contentType: 'text/html', body: PAGE })
        : route.fulfill({ path: resolve(files(path) ?? 'node_modules/three' + path) })
    })
    await page.goto('http://art.local/')
    await work(page)
  } finally {
    await browser.close()
  }
}

// Writes a PNG from a data URL, as returned by canvas.toDataURL().
export const savePng = (path: string, dataUrl: string) => writeFile(path, decode(dataUrl))

// Encodes frames(0..frames-1) from data URLs into an H.264 mp4 at 24 fps.
// args are the ffmpeg input options before '-i -'; output options default to the preview settings.
export async function writeVideo(
  path: string,
  frames: number,
  frame: (i: number) => Promise<string>,
  {
    input = ['-framerate', '24', '-vcodec', 'mjpeg', '-f', 'image2pipe'],
    output = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'],
  }: { input?: string[]; output?: string[] } = {},
) {
  const ff = spawn(
    'ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-y', ...input, '-i', 'pipe:0', '-an', ...output, path],
    {
      stdio: ['pipe', 'inherit', 'inherit'],
    },
  )
  const done = once(ff, 'close')
  for (let i = 0; i < frames; i++) if (!ff.stdin.write(decode(await frame(i)))) await once(ff.stdin, 'drain')
  ff.stdin.end()
  const [code] = await done
  if (code) throw new Error('ffmpeg failed')
}

const decode = (dataUrl: string) => Buffer.from(dataUrl.split(',')[1], 'base64')
