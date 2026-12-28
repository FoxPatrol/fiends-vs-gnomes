// Start the local host UI and forward a separate, guest-only listener.
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, rename, access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chdir } from 'node:process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

chdir(fileURLToPath(new URL('../', import.meta.url)))
const version = '2026.12.2'
const binaries: Record<string, [string, string]> = {
  'linux-x64': [
    'cloudflared-linux-amd64',
    '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2',
  ],
  'win32-x64': [
    'cloudflared-windows-amd64.exe',
    '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264',
  ],
}
async function connector() {
  if (process.env.CLOUDFLARED) return process.env.CLOUDFLARED
  const binary = binaries[process.platform + '-' + process.arch]
  if (!binary) throw Error('Set CLOUDFLARED to your cloudflared executable path.')
  const [asset, expected] = binary
  const dir = join(homedir(), '.cache', 'thornhold')
  await mkdir(dir, { recursive: true })
  const path = join(dir, 'cloudflared-' + version + (process.platform === 'win32' ? '.exe' : ''))
  const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
  const existing = await readFile(path).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (existing && digest(existing) === expected) return path
  console.log('Downloading the Cloudflare connector for the host…')
  const res = await fetch(
    'https://github.com/cloudflare/cloudflared/releases/download/' + version + '/' + asset,
    { signal: AbortSignal.timeout(90000) },
  )
  if (!res.ok) throw Error('Connector download failed with HTTP ' + res.status)
  const data = Buffer.from(await res.arrayBuffer())
  if (digest(data) !== expected) throw Error('Connector checksum mismatch.')
  const temp = path + '.' + process.pid
  await writeFile(temp, data, { mode: 0o700, flag: 'wx' })
  await rename(temp, path)
  return path
}

await access('dist-room/index.html').catch(() => {
  throw Error('Run npm run build first.')
})
const executable = await connector()
process.env.HOST = process.argv.includes('--container') ? '0.0.0.0' : '127.0.0.1'
process.env.PORT ||= '5180'
process.env.CLIENT_DIST = 'dist-room'
delete process.env.INVITE_ORIGIN
const { openGuestPort, setInvite } = await import('../src/server/main.ts')
const port = await openGuestPort()
let stopping = false,
  child: ChildProcess | undefined
function stop() {
  stopping = true
  child?.kill()
  process.exit()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
process.on('exit', () => child?.kill())
function connect() {
  let origin: string | undefined
  child = spawn(
    executable,
    [
      'tunnel',
      '--no-autoupdate',
      '--metrics',
      '127.0.0.1:0',
      '--protocol',
      'http2',
      '--url',
      'http://127.0.0.1:' + port,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
  )
  child.on('error', (e) => console.error('Connector error', e.message))
  const lines = createInterface({ input: child.stderr! })
  lines.on('line', (line) => {
    const match = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)
    if (match) origin = match[0]
    if (origin && line.includes('Registered tunnel connection')) {
      setInvite(origin)
      console.log('Public invites ready. Select Multiplayer and copy the invite link in your lobby.')
    }
    if (line.includes(' ERR ')) console.warn(line)
  })
  child.on('close', () => {
    if (stopping) return
    setInvite('')
    console.warn('Public connection closed. Retrying in ten seconds. Copy a fresh invite after reconnecting.')
    setTimeout(connect, 10000)
  })
}
connect()
