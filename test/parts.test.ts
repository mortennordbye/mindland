import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { near, partOf, READS } from '../tools/parts.ts'

const root = join(import.meta.dirname, '..'), files = globSync('test/*.test.ts', { cwd: root }).sort()

test('all parts together are all test files, and no file is in two parts', () => {
  for (const count of [1, 2, 3, 4, 7]) assert.deepEqual(Array.from({ length: count }, (_, i) => partOf(files, `${i + 1}/${count}`)).flat().sort(), files)
  assert.deepEqual(partOf([...files, 'test/new-one.test.ts'].reverse(), '1/1').includes('test/new-one.test.ts'), true)
  for (const bad of ['0/4', '5/4', '1', '', 'a/b', '1/4/2']) assert.throws(() => partOf(files, bad))
})
test('the checks on GitHub run each part, and "test" needs all of them', () => {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'), parts = /part: \[([\d, ]+)\]/.exec(ci)![1]!.split(',').map(Number), of = Number(/--part=\$\{\{ matrix\.part \}\}\/(\d+)/.exec(ci)![1])
  assert.deepEqual(parts, Array.from({ length: of }, (_, i) => i + 1))
  assert.match(ci, /\n {2}test:\n(?: {4}.*\n)*? {4}needs: \[tested, code, parts\]\n {4}if: always\(\)/)
  // the parts are left out only when the same code was tested before, and only then "test" is green without them
  assert.match(ci, /\n {4}needs: tested\n {4}if: \$\{\{ !cancelled\(\) && needs\.tested\.outputs\.same != 'true' \}\}\n/); assert(ci.includes('test "$CODE" = success && { test "$PARTS" = success || { test "$PARTS" = skipped && test "$SAME" = true; }; }'))
  assert.match(ci, /\n {2}tested:\n(?: {4}#.*\n)* {4}if: github\.event_name == 'push'\n/)
  assert.match(ci, /\n {2}publish:\n {4}if: .*!cancelled\(\).*needs\.test\.result == 'success' && needs\.image\.result == 'success' \}\}\n/)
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
test('a file of another folder, or with a longer name, is another file', () => {
  const all: Record<string, string> = { 'src/web/made.ts': '', 'src/shared/made.ts': '', 'src/web/home.ts': '', 'test/home.ts': '', 'test/shared.test.ts': "import '../src/shared/made.ts'\nimport './home.ts'", 'test/long.test.ts': "read('src/web/howmade.ts')", 'test/web.test.ts': "read(join(root, 'src/web/made.ts'))", 'test/alone.test.ts': "read(join(web, 'made.ts'))" }
  const reach = (...f: string[]) => near(f, Object.keys(all), f => all[f]!)
  assert.deepEqual(reach('src/web/made.ts'), ['test/web.test.ts', 'test/alone.test.ts']); assert.deepEqual(reach('src/shared/made.ts'), ['test/shared.test.ts', 'test/alone.test.ts'])
  assert.deepEqual(reach('src/web/home.ts'), []); assert.deepEqual(reach('test/home.ts'), ['test/shared.test.ts'])
})
/** It lists a folder, and it has a string that is a folder or a pattern in src or tools, without the name of a file after it. */
const listsCode = (text: string) => /\b(globSync|readdirSync|readdir|opendirSync|opendir|glob)\(/.test(text) && [...text.matchAll(/(['"`])((?:(?!\1)[^\\\n])*)\1(?!, ['"`][\w-]+\.\w+['"`])/g)].some(([, , t]) => /^(\.{1,2}\/)*(\{[\w,]*\b(src|tools)\b[\w,]*\}|src|tools)(\/[\w{},*-]*)*(\.ts)?$/.test(t!) && (!t!.endsWith('.ts') || t!.includes('*')))
test('who reads a whole folder of the code is in the list, so a change in there finds it', () => {
  const read = (f: string) => readFileSync(join(root, f), 'utf8'), all = globSync(['test/**/*.ts', 'tools/*.ts'], { cwd: root })
  assert(listsCode("readdirSync(join(root, 'src/server'))") && listsCode("globSync('src/{web,shared}/*.ts')") && listsCode("globSync(['{src,test}/**'])") && listsCode("const dir = '../tools'; readdir(dir)"))
  assert(!listsCode("readdirSync(dir); read('src/web/main.ts')") && !listsCode("read('src/server')") && !listsCode("readdirSync(dir); join(root, 'tools', 'new.ts')"))
  assert.deepEqual(all.filter(f => !(f in READS) && listsCode(read(f))), [], 'say in READS in tools/parts.ts which folders it reads'); for (const f of Object.keys(READS)) assert(all.includes(f), `${f} is gone`)
  const near_ = (f: string) => near([f], [...all, 'src/server/new.ts', 'src/web/new.ts'], f => (f.endsWith('/new.ts') ? '' : read(f)))
  for (const f of ['care', 'docs', 'howmade', 'visible', 'speech', 'upgrade']) assert(near_('src/server/new.ts').includes(`test/${f}.test.ts`), f)
  assert.deepEqual(near_('src/web/new.ts'), ['test/boat.test.ts', 'test/docs.test.ts', 'test/failing.test.ts', 'test/parts.test.ts'])
})
