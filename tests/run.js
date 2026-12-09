// Runs the whole suite twice: replica set (like Atlas) and standalone (like a local install).
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

const files = readdirSync('tests').filter((f) => f.endsWith('.test.js')).map((f) => `tests/${f}`)
let failed = 0
for (const [label, STANDALONE] of [['Replica set (Atlas)', '0'], ['Standalone (local MongoDB)', '1']]) {
  console.log(`\n=== ${label} ===`)
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { stdio: 'inherit', env: { ...process.env, STANDALONE } })
  failed ||= run.status ?? 1
}
process.exit(failed)
