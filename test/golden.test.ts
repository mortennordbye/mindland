/** With all flags off he lives as in the version before "Grow": each request and each file is the same, byte for byte. The hashes were made by that version itself, see tools/golden.ts. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { setGrow } from '../src/shared/grow.ts'
import { VERSION } from '../src/server/upgrade.ts'
import { evened, LIVES, tape, type Tape } from '../tools/golden.ts'

const { commit, version, refuses, lives } = JSON.parse(readFileSync(join(import.meta.dirname, 'golden.json'), 'utf8')) as { commit: string; version: number; refuses: string; lives: Record<string, { requests: string; files: Tape['files'] }> }
for (const [i, name] of LIVES.entries()) test(`off: two days of a ${name} are the same as in the version before, each request and each file`, async () => {
  setGrow([])
  const was = lives[name]!, is = await tape(name, i + 1), then = was.requests.split(' '), first = is.requests.findIndex((h, k) => h !== then[k])
  assert(then.length > 100, 'the stored life is long enough')
  assert.equal(first, -1, `request ${first + 1} of ${then.length} is not the one of ${commit}. Shall he live in another way with all flags off? Then see tools/golden.ts. On another kind of processor than ARM, first run it with ref=${commit}`); assert.equal(is.requests.length, then.length)
  assert.deepEqual(is.files, was.files)
})
test('and with his drive on they are not the same, so this can fail', async () => {
  setGrow(['drive']); try { const is = await tape('homebody', 2); assert.notEqual(is.requests.join(' '), lives.homebody!.requests) } finally { setGrow([]) }
})
test('the old program itself was given a life of this version: it refused it, and the copy from before brought him back', () => {
  assert.equal(version, VERSION, 'the form of his files is another one now: node tools/golden.ts'); if (refuses) assert.match(refuses, new RegExp(`has version ${VERSION}, and this program knows only up to version ${VERSION - 1}\\.`))
})
test('only the number of the form and the mark "begun" may differ', () => {
  assert.equal(evened('world.json', '{"version":6,"x":1}'), evened('world.json', '{"version":5,"x":1}')); assert.notEqual(evened('world.json', '{"version":6,"x":1}'), evened('world.json', '{"version":6,"x":2}'))
  assert.equal(evened('journal.jsonl', '{"ok":true,"begun":true}'), '{"ok":true}'); assert.equal(evened('habits.json', '{"version":2}'), '{"version":2}')
})
