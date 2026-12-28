import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
test('Every path and symbol named in the docs exists', () => {
  const hook = fileURLToPath(new URL('../.claude/hooks/docs_freshness.mjs', import.meta.url))
  const run = spawnSync(process.execPath, [hook, '--names'], { encoding: 'utf8' })
  assert.equal(run.stdout.trim(), 'All names in the docs exist.')
})
