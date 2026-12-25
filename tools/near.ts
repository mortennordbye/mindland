/**
 * npm run test:near [-- public/main]
 * Only the tests that the change since that version can reach, while one builds. It is no proof: before a merge all tests run on GitHub.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { near } from './parts.ts'

const root = join(import.meta.dirname, '..'), git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)
const since = git('merge-base', process.argv[2] ?? 'public/main', 'HEAD')[0]!, fresh = git('ls-files', '--others', '--exclude-standard')
const files = [...git('ls-files', 'src', 'test', 'tools'), ...fresh].filter(f => /\.ts$/.test(f)), tests = near([...git('diff', '--name-only', since), ...fresh], files)
console.log(tests.length ? `${tests.length} of ${files.filter(f => f.endsWith('.test.ts')).length} test files:\n${tests.join('\n')}` : 'No test reaches this change')
if (tests.length) process.exitCode = spawnSync(process.execPath, [join(root, 'tools/test.ts'), '--test-concurrency=2', ...tests], { cwd: root, stdio: 'inherit' }).status ?? 1
