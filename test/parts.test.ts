import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { near, partOf } from '../tools/parts.ts'

const root = join(import.meta.dirname, '..'), files = globSync('test/*.test.ts', { cwd: root }).sort()

test('all parts together are all test files, and no file is in two parts', () => {
  for (const count of [1, 2, 3, 4, 7]) assert.deepEqual(Array.from({ length: count }, (_, i) => partOf(files, `${i + 1}/${count}`)).flat().sort(), files)
  assert.deepEqual(partOf([...files, 'test/new-one.test.ts'].reverse(), '1/1').includes('test/new-one.test.ts'), true)
  for (const bad of ['0/4', '5/4', '1', '', 'a/b', '1/4/2']) assert.throws(() => partOf(files, bad))
})
test('the checks on GitHub run each part, and "test" needs all of them', () => {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'), parts = /part: \[([\d, ]+)\]/.exec(ci)![1]!.split(',').map(Number), of = Number(/--part=\$\{\{ matrix\.part \}\}\/(\d+)/.exec(ci)![1])
  assert.deepEqual(parts, Array.from({ length: of }, (_, i) => i + 1))
  assert.match(ci, /\n {2}test:\n(?: {4}.*\n)*? {4}needs: \[code, parts\]\n {4}if: always\(\)/)
  assert.match(ci, /\n {2}publish:\n(?: {4}.*\n)*? {4}needs: \[test, image\]/)
})
test('a change finds the tests that import it, also through other files, and those that read it by name', () => {
  const all: Record<string, string> = { 'src/a.ts': '', 'src/b.ts': "import { a } from './a.ts'", 'src/c.ts': '', 'test/b.test.ts': "import '../src/b.ts'", 'test/c.test.ts': "import '../src/c.ts'", 'test/page.test.ts': "read('docs/page.html')" }
  const reach = (...f: string[]) => near(f, Object.keys(all), f => all[f]!)
  assert.deepEqual(reach('src/a.ts'), ['test/b.test.ts'])
  assert.deepEqual(reach('src/c.ts', 'docs/page.html'), ['test/c.test.ts', 'test/page.test.ts'])
  assert.deepEqual(reach('test/c.test.ts'), ['test/c.test.ts'])
  assert.deepEqual(reach('README.md'), [])
})
