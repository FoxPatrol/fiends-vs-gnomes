import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Static checks: they read the source as text, so no code runs.
const ROOT = fileURLToPath(new URL('../', import.meta.url))
// Node built-ins that src/sim imports today.
const SIM_BUILTINS = ['node:fs']
const CLOCK_AND_RANDOM =
  /\b(Math\.random|Date|performance|hrtime|setTimeout|setInterval|setImmediate|queueMicrotask|crypto)\b/
const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g
const REAL_EXTENSIONS = ['.ts', '.css', '.mjs', '.js', '.json']

// Every .ts, .mjs or .js file under a folder, relative to the project root.
function sources(dir: string): string[] {
  return readdirSync(resolve(ROOT, dir), { recursive: true })
    .map(String)
    .filter((f) => /\.(ts|mjs|js)$/.test(f))
    .map((f) => `${dir}/${f}`)
}

// The lines of a file with comments blanked, so line numbers stay true.
function code(file: string): string[] {
  const text = readFileSync(resolve(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (block) =>
    block.replace(/[^\n]/g, ' '),
  )
  return text.split('\n').map((line) => line.replace(/(^|[^:])\/\/.*$/, '$1'))
}

// Every import specifier in a file, with its file:line.
function imports(file: string): { spec: string; at: string }[] {
  return code(file).flatMap((line, i) =>
    [...line.matchAll(IMPORT)].map((m) => ({ spec: m[1], at: `${file}:${i + 1}` })),
  )
}

// Where a relative import points, as an absolute path.
const target = (file: string, spec: string) => resolve(ROOT, dirname(file), spec)
const inside = (path: string, dir: string) => {
  const base = resolve(ROOT, dir)
  return path === base || path.startsWith(base + sep)
}

// The import lines of the files that break a rule.
function violations(files: string[], broken: (file: string, spec: string) => boolean): string[] {
  return files.flatMap((file) =>
    imports(file)
      .filter((imp) => broken(file, imp.spec))
      .map((imp) => `${imp.at} imports "${imp.spec}"`),
  )
}

test('src/sim never reads the clock or random numbers outside comments', () => {
  const hits = sources('src/sim').flatMap((file) =>
    code(file).flatMap((line, i) => {
      const m = line.match(CLOCK_AND_RANDOM)
      return m ? [`${file}:${i + 1} ${m[0]}`] : []
    }),
  )
  assert.deepEqual(hits, [], `src/sim uses a clock or random source:\n${hits.join('\n')}`)
})

test('src/sim imports only src/sim, src/shared and the Node built-ins it uses', () => {
  const bad = violations(
    sources('src/sim'),
    (file, spec) =>
      !(spec.startsWith('.')
        ? inside(target(file, spec), 'src/sim') || inside(target(file, spec), 'src/shared')
        : SIM_BUILTINS.includes(spec)),
  )
  assert.deepEqual(bad, [], `src/sim imports outside its rule:\n${bad.join('\n')}`)
})

test('src/shared imports only from src/shared', () => {
  const bad = violations(
    sources('src/shared'),
    (file, spec) => !(spec.startsWith('.') && inside(target(file, spec), 'src/shared')),
  )
  assert.deepEqual(bad, [], `src/shared imports outside itself:\n${bad.join('\n')}`)
})

test('src/server and tools/friends.ts import only folders the Docker image holds', () => {
  const held = ['src/server', 'src/sim', 'src/shared']
  const bad = violations(
    [...sources('src/server'), 'tools/friends.ts'],
    (file, spec) => spec.startsWith('.') && !held.some((dir) => inside(target(file, spec), dir)),
  )
  assert.deepEqual(bad, [], `server code imports files the Docker image lacks:\n${bad.join('\n')}`)
})

test('src/client never imports from src/sim or src/server', () => {
  const bad = violations(
    sources('src/client'),
    (file, spec) =>
      spec.startsWith('.') && (inside(target(file, spec), 'src/sim') || inside(target(file, spec), 'src/server')),
  )
  assert.deepEqual(bad, [], `client code imports the server or simulation:\n${bad.join('\n')}`)
})

test('every relative import names a real file with a known extension', () => {
  const bad = [...sources('src'), ...sources('tools'), ...sources('test')].flatMap((file) =>
    imports(file)
      .filter((imp) => imp.spec.startsWith('.'))
      .filter((imp) => {
        const path = target(file, imp.spec)
        return !REAL_EXTENSIONS.some((ext) => path.endsWith(ext)) || !existsSync(path)
      })
      .map((imp) => `${imp.at} imports "${imp.spec}"`),
  )
  assert.deepEqual(bad, [], `relative imports without a real file:\n${bad.join('\n')}`)
})

test('every path the runtime stages of Dockerfile copy is allowed by a .dockerignore ! line', () => {
  // A runtime stage is one with a CMD. The build stage copies the whole context, so it is not checked.
  const stages: { copies: { path: string; at: string }[]; runtime: boolean }[] = []
  readFileSync(resolve(ROOT, 'Dockerfile'), 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (line.startsWith('FROM ')) stages.push({ copies: [], runtime: false })
      const stage = stages.at(-1)
      if (!stage) return
      if (line.startsWith('CMD ')) stage.runtime = true
      const copy = line.match(/^COPY (?!--from)(.+)$/)
      if (copy) {
        for (const path of copy[1].trim().split(/\s+/).slice(0, -1))
          stage.copies.push({ path, at: `Dockerfile:${i + 1}` })
      }
    })
  const allowed = readFileSync(resolve(ROOT, '.dockerignore'), 'utf8')
    .split('\n')
    .filter((l) => l.startsWith('!'))
    .map((l) => l.slice(1).replace(/^\.\//, '').replace(/\/$/, ''))
  const copied = stages.filter((s) => s.runtime).flatMap((s) => s.copies)
  const bad = copied
    .filter(({ path }) => {
      const clean = path.replace(/^\.\//, '').replace(/\/$/, '')
      return !allowed.some((pattern) => clean === pattern || clean.startsWith(`${pattern}/`))
    })
    .map(({ path, at }) => `${at} copies "${path}"`)
  assert.ok(copied.length > 0, 'Dockerfile runtime stages copy nothing')
  assert.deepEqual(bad, [], `Dockerfile copies paths .dockerignore does not allow:\n${bad.join('\n')}`)
})
