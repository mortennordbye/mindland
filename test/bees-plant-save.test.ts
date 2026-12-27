/** What he has of bees and of trees goes with his life: death and return, a stop in the middle of a work, a pause, and a clock that goes back. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { SORTS } from '../src/shared/planted.ts'
import { allSeen } from '../src/shared/seen.ts'
import { heap, settle, spot } from './home.ts'

const START = Date.UTC(2027, 5, 1) + 9 * HOUR, FREE = spot(0, 0, 1.6)
const well = (w: World) => { Object.assign(w.state.body, { food: 90, water: 95, warm: 95, sleep: 95, health: 100, fear: 0, hurt: 0, sick: 0, at: w.now() }); Object.assign(w.state, { ate: w.now(), drank: w.now(), slept: w.now(), relieved: w.now() }) }
/** He has a planted acorn and a hive without bees. */
function life(t: TestContext, mid = false) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }); setGrow(growsIn('drive,needs,pace,sense,matter,laws,bees,plant')); t.after(() => setGrow([]))
  const dir = mkdtempSync(join(tmpdir(), 'ai-both-')), w = new World(dir); t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { seen: allSeen(), born: START - 20 * DAY, x: FREE[0], z: FREE[1] }); well(w)
  heap(w, { basket: 1, [w.grown.matters!.kindOf(SORTS.oak.seed, w.now())!]: 1 })
  assert.match(w.making.tries.attempt({ action: 'put', things: ['basket'], idea: 'a hive for bees' }), /Nothing lives in it/); settle(t, w)
  assert.match(w.making.tries.attempt({ action: 'plant', things: ['acorn'] }), /You dig a small hole/); if (!mid) settle(t, w)
  return { dir, w }
}
const shown = (w: World) => ({ tree: w.grown.by('plant', p => p.shows())!.all.map(p => [p.id, p.x, p.z]), hives: w.grown.by('bees', p => p.shows())!.homes.map(h => [h.x, h.z, h.of]) })
const file = (dir: string, name: string) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'))

test('he dies and comes back: his tree and his hive stand where they stood', t => {
  const { w } = life(t), was = shown(w); assert.equal(was.tree.length, 1); assert.equal(was.hives.length, 1)
  w.state.died = { at: w.now(), why: 'cold' } as never; for (let i = 0; i < 24; i++) t.mock.timers.tick(HOUR)
  w.state.died = null; w.state.activity = { kind: 'idle' }; well(w); w.changed(); for (let i = 0; i < 6; i++) t.mock.timers.tick(HOUR / 2)
  assert.deepEqual(shown(w), was)
})
test('a stop in the middle of the planting: one tree, and no seed is left or doubled', t => {
  const { w, dir } = life(t, true), was = shown(w); assert.equal(w.state.activity.kind, 'try'); w.save(); w.stop()
  const again = new World(dir); t.after(() => again.stop()); t.mock.timers.tick(HOUR); assert.deepEqual(shown(again), was)
  const id = again.grown.matters!.matter.byIs('acorn')!.id; assert.ok(!again.making.tries.have()[id])
})
test('the clock goes back, or the world stands still: no time of theirs lies in the future, and nothing is lost', t => {
  const { w, dir } = life(t), was = shown(w); w.save(); w.stop(); const end = Date.now()
  t.mock.timers.setTime(end - 5 * HOUR); const back = new World(dir); for (let i = 0; i < 4; i++) t.mock.timers.tick(HOUR / 2); back.save(); back.stop()
  assert.deepEqual(shown(back), was)
  const p = file(dir, 'planted').all[0], h = file(dir, 'bees').hives[0]; for (const at of [p.at, p.grew, p.wet, h.at]) assert.ok(at <= Date.now(), `${(at - Date.now()) / HOUR} hours ahead`)
  const on = new World(dir); t.after(() => on.stop()); const up = on.grown.by('plant', q => q.shows())!.all[0]!.up
  on.grown.held(3 * DAY); t.mock.timers.setTime(Date.now() + 3 * DAY); on.grown.by('plant', q => q.pulse(on.state, on.now())); assert.deepEqual(shown(on), was); assert.ok(on.grown.by('plant', q => q.shows())!.all[0]!.up - up < 0.6, 'the time in which it stood still made no tree grow')
})
