import { execFileSync } from 'node:child_process'
import { isIPv4 } from 'node:net'
import { chdir } from 'node:process'
import { fileURLToPath } from 'node:url'

chdir(fileURLToPath(new URL('../', import.meta.url)))
const address = execFileSync('tailscale', ['ip', '-4'], { encoding: 'utf8' }).trim().split(/\s+/)[0]
if (!isIPv4(address)) throw Error('Connect to Tailscale before starting a private game.')
const port = process.env.PORT || '5180'
process.env.PORT = port
process.env.HOST = '127.0.0.1,' + address
process.env.INVITE_ORIGIN = 'http://' + address + ':' + port
await import('../src/server/main.ts')
