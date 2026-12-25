/**
 * npm test [-- files and options of node --test]
 * All test files, in a temporary folder of their own that goes away at the end: also when a test fails, and when somebody stops it.
 */
import { spawn } from 'node:child_process'
import { globSync } from 'node:fs'
import { constants } from 'node:os'
import { join } from 'node:path'
import { ownTmp } from './tmp.ts'

const root = join(import.meta.dirname, '..'), asked = process.argv.slice(2), files = asked.some(a => /\.ts$/.test(a)) ? [] : globSync('test/*.test.ts', { cwd: root }).sort()
const clear = ownTmp('mindland-'), run = spawn(process.execPath, ['--test', ...asked, ...files], { cwd: root, stdio: 'inherit' })
// The one that is stopped waits until its tests are gone. Then nobody writes there any more.
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => { run.kill(s === 'SIGHUP' ? 'SIGTERM' : s) }) // node --test lets its tests run on when a window closes
run.on('error', e => { clear(); console.error(e.message); process.exit(1) })
run.on('exit', (code, signal) => { clear(); process.exit(code ?? 128 + (constants.signals[signal!] ?? 1)) })
