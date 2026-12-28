import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { appendFileSync, closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { type AddressInfo, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const USAGE = 'usage: node tools/verify.ts [--all] [--list] [file ...]'
// Ports the user's own game may hold.
const RESERVED_PORTS = [5173, 5180, 5181]
const TAIL_LINES = 60
const NAME_WIDTH = 12
const HEALTH_WAIT_MS = 20000
const HEALTH_POLL_MS = 250
const STOP_WAIT_MS = 5000

const CHECKS = ['check', 'test', 'test:bots', 'test:browser', 'test:multiplayer', 'test:duel'] as const
type Check = (typeof CHECKS)[number]
// Need only the code. Run first, in parallel.
const FIRST: Check[] = ['check', 'test', 'test:bots']
// Need a server with the built client. multiplayer and duel draw no 3D, so they share a step. browser runs alone.
const SERVED: Check[] = ['test:multiplayer', 'test:duel', 'test:browser']

// From "What a change must pass before it is done" in AGENTS.md.
const RULES: { why: string; match: RegExp; checks: Check[] }[] = [
  {
    why: 'code, tests, tools, config, hooks, docs or Docker files',
    match:
      /^(src|test)\/|^tools\/[^/]+\.ts$|^package[^/]*\.json$|^(tsconfig|biome)\.json$|^\.claude\/hooks\/|\.md$|^Dockerfile$|^\.dockerignore$/,
    checks: ['check', 'test'],
  },
  {
    why: 'simulation, shared rules, maps or long tests',
    match: /^(src\/sim\/|maps\/|test\/long\/|tools\/make_maps\.py$)|^src\/shared\/(?!text\.ts$)/,
    checks: ['test:bots'],
  },
  {
    why: 'client, shared rules or browser tools',
    match: /^src\/(client|shared|sim)\/|^index\.html$|^tools\/(browser|stage|roles|suite|chromium)\.ts$/,
    checks: ['test:browser'],
  },
  {
    why: 'server, rooms or multiplayer tools',
    match: /^src\/server\/|^src\/(shared|client)\/rooms\.ts$|^tools\/(multi|duel|suite|chromium)\.ts$/,
    checks: ['test:multiplayer', 'test:duel'],
  },
]

type Result = { name: string; ok: boolean; secs: number; log: string }

// Log files of this run. Kept when a check fails, so its path can be shown.
let logDir = ''
let distDir = ''
const running = new Set<ChildProcess>()

function usage(): never {
  console.error(USAGE)
  process.exit(1)
}

function parseCli() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { all: { type: 'boolean' }, list: { type: 'boolean' } },
    })
  } catch {
    return usage()
  }
}

function git(args: string[]): string {
  const res = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' })
  if (res.status !== 0) {
    console.error(res.stderr.trim())
    process.exit(1)
  }
  return res.stdout
}

// Uncommitted files, plus files in commits that origin/main does not have yet.
function changedFiles(): string[] {
  const files = new Set<string>()
  const parts = git(['status', '--porcelain=v1', '-z', '--untracked-files=all']).split('\0')
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue
    files.add(parts[i].slice(3))
    // A rename or copy is followed by its old path.
    if (/[RC]/.test(parts[i].slice(0, 2))) files.add(parts[++i])
  }
  const hasMain = spawnSync('git', ['rev-parse', '--verify', '-q', 'origin/main'], { cwd: ROOT }).status === 0
  if (hasMain) {
    for (const f of git(['diff', '--name-only', '-z', 'origin/main...HEAD']).split('\0')) if (f) files.add(f)
  }
  return [...files].filter(Boolean)
}

const toRepoPath = (arg: string) => relative(ROOT, resolve(process.cwd(), arg)).split(sep).join('/')

// Each chosen check with the reasons it was chosen.
function choose(files: string[], all: boolean): Map<Check, string[]> {
  const chosen = new Map<Check, string[]>()
  const add = (check: Check, reason: string) => chosen.set(check, [...(chosen.get(check) ?? []), reason])
  if (all) for (const check of CHECKS) add(check, 'all')
  for (const file of files) {
    for (const rule of RULES) {
      if (rule.match.test(file)) for (const check of rule.checks) add(check, `${file}: ${rule.why}`)
    }
  }
  return chosen
}

const column = (name: string) => (name.length < NAME_WIDTH ? name.padEnd(NAME_WIDTH) : `${name} `)

function finish(r: Result) {
  console.log(`${(r.ok ? 'ok' : 'FAIL').padEnd(5)}${column(r.name)}${r.secs.toFixed(1)}s`)
  if (r.ok) return
  const lines = readFileSync(r.log, 'utf8').trimEnd().split('\n')
  console.log(lines.slice(-TAIL_LINES).join('\n'))
  console.log(`full log: ${r.log}`)
}

function run(name: string, command: string, args: string[], env: Record<string, string> = {}): Promise<Result> {
  const log = join(logDir, `${name.replace(/\W/g, '_')}.log`)
  const fd = openSync(log, 'w')
  const started = Date.now()
  return new Promise((done) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', fd, fd] })
    running.add(child)
    child.on('error', (err) => appendFileSync(log, String(err)))
    child.on('close', (code) => {
      running.delete(child)
      closeSync(fd)
      const r = { name, ok: code === 0, secs: (Date.now() - started) / 1000, log }
      finish(r)
      done(r)
    })
  })
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createServer()
    probe.on('error', fail)
    probe.listen(0, '127.0.0.1', () => {
      const port = (probe.address() as AddressInfo).port
      probe.close(() => (RESERVED_PORTS.includes(port) ? freePort().then(done, fail) : done(port)))
    })
  })
}

async function waitHealth(port: number, server: ChildProcess): Promise<boolean> {
  const deadline = Date.now() + HEALTH_WAIT_MS
  while (Date.now() < deadline && server.exitCode === null) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return true
    } catch {
      // Not listening yet.
    }
    await new Promise((wake) => setTimeout(wake, HEALTH_POLL_MS))
  }
  return false
}

const exited = (child: ChildProcess) =>
  new Promise<void>((done) => {
    if (child.exitCode !== null || child.signalCode !== null) done()
    else child.once('exit', () => done())
  })

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  const killer = setTimeout(() => child.kill('SIGKILL'), STOP_WAIT_MS)
  await exited(child)
  clearTimeout(killer)
}

// Builds the client into a temp folder, starts the server on a free port, runs the suites, then stops everything.
async function serverSuites(checks: Check[]): Promise<Result[]> {
  distDir = mkdtempSync(join(tmpdir(), 'verify-dist-'))
  const results: Result[] = []
  try {
    const build = await run('build', 'npx', ['vite', 'build', '--outDir', distDir, '--emptyOutDir'])
    results.push(build)
    if (!build.ok) return results
    const port = await freePort()
    const log = join(logDir, 'server.log')
    const fd = openSync(log, 'w')
    const started = Date.now()
    const server = spawn(process.execPath, ['src/server/main.ts'], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port), CLIENT_DIST: distDir },
      stdio: ['ignore', fd, fd],
    })
    running.add(server)
    server.once('exit', () => running.delete(server))
    try {
      const up = await waitHealth(port, server)
      if (!up) {
        const ready = { name: 'server', ok: false, secs: (Date.now() - started) / 1000, log }
        finish(ready)
        results.push(ready)
        return results
      }
      const url = `http://127.0.0.1:${port}/`
      const parallel = checks.filter((c) => c !== 'test:browser')
      results.push(...(await Promise.all(parallel.map((c) => run(c, 'npm', ['run', c], { URL: url })))))
      if (checks.includes('test:browser'))
        results.push(await run('test:browser', 'npm', ['run', 'test:browser'], { URL: url }))
    } finally {
      await stop(server)
      closeSync(fd)
    }
  } finally {
    rmSync(distDir, { recursive: true, force: true })
  }
  return results
}

async function main(): Promise<number> {
  const { values, positionals } = parseCli()
  const files = positionals.length ? positionals.map(toRepoPath) : values.all ? [] : changedFiles()
  const chosen = choose(files, !!values.all)
  if (!chosen.size) {
    console.log('Nothing to check.')
    return 0
  }
  if (values.list) {
    for (const check of CHECKS) {
      const why = chosen.get(check)
      if (!why) continue
      console.log(check)
      for (const reason of why) console.log(`  ${reason}`)
    }
    return 0
  }
  logDir = mkdtempSync(join(tmpdir(), 'verify-logs-'))
  const results = await Promise.all(FIRST.filter((c) => chosen.has(c)).map((c) => run(c, 'npm', ['run', c])))
  let failed = results.some((r) => !r.ok)
  const served = SERVED.filter((c) => chosen.has(c))
  if (!failed && served.length) failed = (await serverSuites(served)).some((r) => !r.ok)
  if (!failed) rmSync(logDir, { recursive: true, force: true })
  return failed ? 1 : 0
}

// Leaves nothing behind when the run is cut short.
async function abort(code: number) {
  await Promise.all([...running].map(stop))
  for (const dir of [distDir, logDir]) if (dir) rmSync(dir, { recursive: true, force: true })
  process.exit(code)
}

process.on('SIGINT', () => abort(130))

main().then(
  (code) => {
    process.exitCode = code
  },
  (err) => {
    console.error(err)
    return abort(1)
  },
)
