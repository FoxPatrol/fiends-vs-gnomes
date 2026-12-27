import { existsSync } from 'node:fs'
import { chromium } from 'playwright'

// WSL reaches the Windows graphics card through /dev/dxg and needs an X display, even with no window.
const gpu = existsSync('/dev/dxg') && !!process.env.DISPLAY

// Headless and muted. Software drawing is too slow for the solo suite, which races the match clock.
export const launch = () =>
  chromium.launch(
    gpu
      ? {
          channel: 'chromium',
          // Playwright's own flag, which makes Chromium pick software drawing over the card.
          ignoreDefaultArgs: ['--enable-unsafe-swiftshader'],
          env: { ...process.env, GALLIUM_DRIVER: 'd3d12' },
          args: [
            '--use-gl=angle',
            '--use-angle=gl',
            '--ozone-platform=x11',
            '--ignore-gpu-blocklist',
            '--disable-gpu-sandbox',
            '--mute-audio',
          ],
        }
      : { args: ['--enable-unsafe-swiftshader', '--mute-audio'] },
  )
