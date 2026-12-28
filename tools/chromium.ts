import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import type { Browser } from 'playwright'

// WSL reaches the Windows graphics card through /dev/dxg and needs an X display, even with no window.
const gpu = existsSync('/dev/dxg') && !!process.env.DISPLAY
// Set CHROMIUM to a browser build when yours differs from Playwright's own.
const executablePath = process.env.CHROMIUM

// Headless and muted. Software drawing is too slow for the solo suite, which races the match clock.
export const launch = (): Promise<Browser> =>
  chromium.launch({
    ...(gpu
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
      : { args: ['--enable-unsafe-swiftshader', '--mute-audio'] }),
    executablePath,
  })

// Software drawing for stills: slower than the card, but a still picture has no clock to race.
export const launchSoftware = (): Promise<Browser> =>
  chromium.launch({ executablePath, args: ['--enable-unsafe-swiftshader', '--mute-audio'] })

// Plain Chromium with only the flags given, for suites that pass their own (--disable-webgl).
export const launchPlain = (args: string[]): Promise<Browser> => chromium.launch({ executablePath, args })
