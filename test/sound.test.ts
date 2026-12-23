import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { SENSES } from '../src/shared/senses.ts'
import { earAt, HEARD, heardAt } from '../src/web/sound.ts'
import { height } from '../src/shared/land.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import { LAND } from './home.ts'

test('all that he can hear has its sound in the window, and nothing else has', () => {
  assert.deepEqual(Object.keys(HEARD).sort(), SENSES.filter(s => s.by === 'sound').map(s => s.key).sort(), 'give the new sound a line in HEARD in src/web/sound.ts')
})

test('what you hear follows the spot where you are, and is quiet high in the air', t => {
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-sound-')))
  t.after(() => w.stop())
  const [fx, fz] = landmarksNear(...LAND.at, 200).find(l => l.name === 'ford')!.at, s = w.state, spots = Array.from({ length: 900 }, (_, i) => [fx + (i % 30) - 15, fz + Math.floor(i / 30) - 15] as const), stream = 'running water', now = w.now()
  const at = (x: number, z: number, up = 1) => heardAt(s, now, earAt(x, height(x, z) + up, z)).get(stream)!
  const best = spots.reduce((a, b) => (at(...b) > at(...a) ? b : a))
  assert(at(...best) > 0.5)
  assert(spots.some(p => at(...p) === 0))
  assert(at(...best, 9) < at(...best) * 0.7 && at(...best, 30) === 0)
  for (let h = 0; h < 48 * 24; h += 5) for (const k of heardAt(s, now + h * HOUR, { x: fx, z: fz + 9, high: 0 }).values()) assert(k >= 0 && k <= 1)
})
