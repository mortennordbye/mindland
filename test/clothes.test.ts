/** Thread, cloth, blankets and cloaks: from the bark of a tree to a warm night. */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { make, toolsNow } from '../src/server/making-tools.ts'
import { Past } from '../src/server/past.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { belongings } from '../src/shared/belongings.ts'
import { felt, step } from '../src/shared/body.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { CLOTHS } from '../src/shared/cloth-words.ts'
import { clothIn, covered, exact, laidOver, warmth, wearing } from '../src/shared/clothes.ts'
import { namesIn, type Have } from '../src/shared/craft.ts'
import { replay, type Line } from '../src/shared/past.ts'
import { live, roundAt, type State } from '../src/shared/state.ts'
import { visible } from '../src/shared/visible.ts'
import { fire, heap, settle, spot, thing } from './home.ts'

const START = Date.UTC(2026, 11, 23, 9, 20) // in the light
function world(t: TestContext): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-clothes-')))
  t.after(() => w.stop())
  const [x, z] = spot(12, 1, 2.2)
  Object.assign(w.state, { x, z, heading: 0, items: [] })
  return w
}
const one = (wet = 0, old = 0) => ({ n: 1, old, wet })
const tries = (w: World, action: string, things: string[], more: object = {}) => w.making.tries.attempt({ action, things, ...more })
const events = (w: World) => w.state.events.map(e => e.text)
const clock = (w: World, hour: number) => w.now() - hourOf(w.now()) * HOUR + hour * HOUR // this hour on his day

test('from bark to thread to cloth to a blanket and a cloak, in some of his days', t => {
  const w = world(t)
  heap(w, { bark: 20 })
  let hours = 0
  const does = (action: string, things: string[], idea: string, gives: Have) => {
    const at = w.now(), says = tries(w, action, things, { idea }); settle(t, w); hours += (w.now() - at) / HOUR
    for (const [k, n] of Object.entries(gives)) assert.equal(w.making.tries.have()[k], n, `${idea}: ${says}`)
  }
  for (let i = 1; i <= 5; i++) does('weave', ['4 pieces of bark'], 'thread', { thread: 4 * i })
  for (let i = 1; i <= 4; i++) does('weave', ['4 balls of thread'], 'cloth', { cloth: i })
  does('tie', ['2 pieces of cloth', '1 ball of thread'], 'a cloak', { 'cloth cloak': 1, cloth: 2 })
  heap(w, { cloth: 1 })
  does('tie', ['3 pieces of cloth', '1 ball of thread'], 'a blanket', { 'cloth blanket': 1 })
  assert(hours > 10 && hours < 30, `${hours} hours of work`)
  assert(events(w).includes('Made a cloak of cloth'))
})

/** The warmth of his body in the morning, from 75 in the evening. day: of the year. */
function night(w: World, day: number, more: Partial<State>, mat = true): number {
  const { x, z } = w.state, now = clock(w, 21), bed = mat ? thing(w, 'bed of leaves', { x, z, turn: 0 }) : undefined
  let s: State = { ...w.state, born: now - day * DAY, away: 0, activity: { kind: 'sleep', start: now, until: now + DAY, bed: mat, ...(bed && { on: bed.id }) }, ...more }
  s = live({ ...s, body: { ...s.body, warm: 75, food: 95, water: 95, wet: 0, at: now } }, now + 9 * HOUR)
  w.state.built = []
  return s.body.warm
}
const feels = (w: World, more: Partial<State>, mat: boolean) => {
  const { x, z } = w.state, now = w.now(), bed = mat ? thing(w, 'bed of leaves', { x, z, turn: 0 }) : undefined, s = { ...w.state, activity: { kind: 'sleep', start: now, until: now + DAY, bed: mat, ...(bed && { on: bed.id }) }, ...more } as State
  w.state.built = []
  return felt(roundAt(s, now, s))
}
const blanket = (what: string, wet = 0, old = 0) => ({ carry: { [what]: one(wet, old) } })

test('a blanket over him and a cloak on him keep warmth: dry, wet, worn, with and without a mat', t => {
  const w = world(t)
  for (const mat of [true, false]) {
    const bare = feels(w, {}, mat), grass = feels(w, blanket('woven blanket'), mat), cloth = feels(w, blanket('cloth blanket'), mat)
    assert(grass > bare + 1 && cloth > grass + 1, `${bare} ${grass} ${cloth}`)
    assert(feels(w, blanket('cloth blanket', 1), mat) < bare + 0.35 * (cloth - bare), 'wet it helps little')
    assert(feels(w, blanket('cloth blanket', 0, 0.9), mat) < cloth - 1, 'worn out it helps less')
    assert(feels(w, { ...blanket('cloth blanket'), wears: { what: 'cloth cloak', old: 0, wet: 0 } }, mat) > cloth + 0.5, 'two layers are warmer than one')
  }
  assert(feels(w, blanket('cloth blanket'), true) - feels(w, {}, true) > feels(w, blanket('cloth blanket'), false) - feels(w, {}, false), 'on the bare ground the cold comes from below')
  // A winter night outside: without anything he is in danger of his life. A blanket without a mat is not enough.
  const plain = night(w, 41, {}, false), only = night(w, 41, blanket('cloth blanket'), false), both = night(w, 41, blanket('cloth blanket'))
  assert(plain < 5 && only < 45 && both > 75, `${plain} ${only} ${both}`)
})

test('the winter outside without a roof and a fire stays dangerous, also under cloth', t => {
  const w = world(t), { x, z } = w.state, now = clock(w, 6), bed = thing(w, 'bed of leaves', { x, z, turn: 0 }), evenings: number[] = []
  let s: State = { ...w.state, born: now - 39 * DAY, away: 0, carry: { 'cloth blanket': one() }, wears: { what: 'cloth cloak', old: 0, wet: 0 } }
  s = { ...s, body: { ...s.body, warm: 90, at: now } }
  for (let h = 1; h <= 96; h++) {
    const at = now + h * HOUR, day = (6 + h) % 24, sleeps = day >= 22 || day < 7
    s = live({ ...s, body: { ...s.body, food: 95, water: 95 }, activity: sleeps ? { kind: 'sleep', start: at - 1, until: at + DAY, bed: true, on: bed.id } : { kind: 'idle' } }, at)
    if (day === 21) evenings.push(s.body.warm)
  }
  assert(evenings.at(-1)! < 45 && evenings.at(-1)! < evenings[0]! - 20, `each evening he is colder: ${evenings.map(Math.round)}`)
})

test('a rest on his mat keeps the cold of the ground away too, and he is told when he got colder all the same', t => {
  const w = world(t), { x, z } = w.state, bed = thing(w, 'bed of leaves', { x: x + 0.4, z, turn: 0 }, { name: 'mat of reeds' })
  /** What an hour does to a warmth of 40, in still air. */
  const hour = (air: number, does: 'rest' | 'idle', mat: boolean, over = '') => {
    const s = { ...w.state, built: mat ? [bed] : [], carry: over ? { [over]: one() } : {}, activity: does === 'rest' ? { kind: 'rest', start: w.now(), until: w.now() + HOUR } : { kind: 'idle' } } as State
    const b = { ...s.body, warm: 40, wet: 0 }; for (let k = 0; k < 6; k++) step(b, { ...roundAt(s, w.now(), s), air, wind: 0, rain: 0 }, 1 / 6, w.now()); return b.warm - 40
  }
  for (const air of [0, 5, 10]) {
    const stands = hour(air, 'idle', true), bare = hour(air, 'rest', false), mat = hour(air, 'rest', true), grass = hour(air, 'rest', true, 'woven blanket'), cloth = hour(air, 'rest', true, 'cloth blanket')
    assert(bare >= stands - 1e-9 && mat > bare + 4 && grass > mat + 1 && cloth > grass + 1, `${air}: ${stands} ${bare} ${mat} ${grass} ${cloth}`)
  }
  assert(hour(0, 'rest', true) < 0, 'a mat gives no warmth')
  t.mock.timers.tick(15 * HOUR) // deep in the night, when the air is coldest
  const rests = (warm: number, day: number) => { Object.assign(w.state, { x, z, born: w.now() - day * DAY, relieved: w.now(), woke: w.now(), activity: { kind: 'idle' } }); w.describe(); w.state.body.warm = warm; const says = w.rest(60); settle(t, w); return [says, w.describe()] as const }
  const [says, cold] = rests(40, 41)
  assert.equal(says, 'You rested on the mat of reeds.')
  assert.match(cold, /You are colder than when you sat down\. Less of the cold came up from the ground through the mat of reeds, but the air is cold\./)
  assert.doesNotMatch(rests(40, 18)[1], /colder than before/)
})

test('he pulls the blanket over himself that is near, and only when he sleeps or rests', t => {
  const w = world(t), s = w.state, lies = (kind: string) => { s.activity = { kind, start: w.now(), until: w.now() + HOUR } as State['activity']; return covered(s, s).blanket?.what }
  s.heaps = [{ id: 'h', x: s.x + 2, z: s.z, has: { 'woven blanket': one() } }]
  assert.deepEqual([lies('sleep'), lies('rest'), lies('idle')], ['woven blanket', 'woven blanket', undefined])
  s.carry = { 'cloth blanket': one() }; assert.equal(lies('sleep'), 'cloth blanket'); s.carry = { 'cloth blanket': one(1) }; assert.equal(lies('sleep'), 'woven blanket', 'the dry one is better than the wet one')
  s.carry = {}; assert.deepEqual(laidOver(s, s).heaps, [], 'it is not drawn in the heap too'); assert.equal(s.heaps.length, 1)
  s.heaps = [{ ...s.heaps[0]!, x: s.x + 5 }]; assert.equal(lies('sleep'), undefined)
  s.heaps = [{ ...s.heaps[0]!, x: s.x + 1, has: { 'cloth blanket': one(0.9) } }]; s.activity = { kind: 'idle' }; s.woke = w.now() - 16 * HOUR
  assert.equal(w.sleep(), 'You slept on the bare ground under the blanket of cloth. The blanket of cloth on you is wet and cold.')
})

test('a cloak goes on and off with natural words, and he is told what it does', t => {
  const w = world(t), has = (): string | undefined => w.state.wears?.what, tool = () => toolsNow(w).some(o => o.name === 'wear')
  assert(!tool()); w.state.carry = { 'woven cloak': one() }; assert(tool())
  assert.match(tries(w, 'hang', ['the cloak'], { on: 'my shoulders' }), /hangs from your shoulders now/); assert.equal(has(), 'woven cloak'); assert(tool()); settle(t, w)
  assert.match(w.describe(), /You wear a woven cloak\./)
  assert.match(make(w, 'wear', {})!, /You took off the woven cloak/); assert.equal(has(), undefined); assert.equal(w.state.carry['woven cloak']!.n, 1); settle(t, w)
  assert.match(make(w, 'wear', { thing: 'my warm cape' })!, /hangs from your shoulders/); settle(t, w)
  w.state.carry = { 'cloth cloak': one(0.8) }; assert.match(make(w, 'wear', { thing: 'the cloak of cloth' })!, /It is wet and cold on you\. You took off the woven cloak for it/); settle(t, w)
  assert.match(w.describe(), /You wear a cloak of cloth\. It is wet and heavy, and hardly warms you/)
  w.state.wears = { what: 'cloth cloak', old: 0.7, wet: 0 }; assert.match(w.describe(), /There are holes in it, and the (wind|rain) comes through/)
  assert.match(w.making.tries.layDown('cloak of cloth'), /on the ground/); assert.equal(has(), undefined)
  for (const e of ['Put on the woven cloak', 'Took off the woven cloak']) { assert(events(w).includes(e), e); assert.equal(visible(e), e) }
  assert.match(make(w, 'wear', { thing: 'the moon' })!, /that you can wear/)
})

test('it gets wet and dries, it wears out, and he mends it', t => {
  const w = world(t), dry = { what: 'cloth cloak', old: 0, wet: 0 }
  assert(wearing(dry, 1, 1, 0.1).wet > 0.9 && wearing({ ...dry, what: 'woven cloak' }, 1, 1, 0.1).wet < 0.6)
  assert(warmth({ ...dry, wet: 1 }) < 0.2 * warmth(dry)); assert(wearing(dry, 200, 0, 0.1).old > 0.3)
  fire(w); w.state.wears = { ...dry, wet: 0.8 }
  assert.match(tries(w, 'dry', ['my cloak'], { on: 'the fire' }), /it steams\. The cloak of cloth is dry now/); settle(t, w); assert(w.state.carry['cloth cloak']!.wet < 0.05)
  w.state.carry = { grass: { n: 4, old: 0, wet: 0.9 } }; assert.match(tries(w, 'dry', ['long grass']), /is dry now/); assert(w.state.carry.grass!.wet < 0.05, 'and grass for a bed too'); settle(t, w)
  w.state.wears = { what: 'woven cloak', old: 0.6, wet: 0 }; w.state.carry = {}
  assert.match(w.making.tries.goOn('my cloak'), /Nothing here can take their place\. It takes long grass or reeds/); w.state.carry = { reed: { n: 3, old: 0, wet: 0 } }
  assert.match(w.making.tries.goOn('my cloak'), /You put reeds where the woven cloak was worn thin\. It is whole again/); assert(w.state.wears!.old < 0.01); assert(!w.state.carry.reed)
  settle(t, w); assert(events(w).includes('Mended the woven cloak'))
  // In a heap it stays, and nothing of it goes away like old leaves do.
  w.state.heaps = [{ id: 'h', x: w.state.x, z: w.state.z, has: { 'cloth blanket': one(0, 0.8) } }]
  assert.deepEqual(Object.keys(live(w.state, w.now() + 60 * HOUR).heaps[0]!.has), ['cloth blanket'])
})

test('a blanket that he lays on the bed lies on it, and wet fur gets drier with cloth', t => {
  const w = world(t), s = w.state, bed = thing(w, 'bed of leaves', { x: s.x + 0.8, z: s.z, turn: 0 }, { name: 'mat of reeds' })
  w.state.carry = { 'woven blanket': one(), cloth: one() }
  assert.match(tries(w, 'spread', ['blanket'], { on: 'the mat' }), /lies on the mat of reeds now/); const h = w.state.heaps.find(h => h.has['woven blanket'])!; assert.deepEqual([h.x, h.z], [bed.x, bed.z])
  settle(t, w); w.state.body.wet = 0.8
  assert.match(tries(w, 'rub', ['cloth'], { on: 'my fur', idea: 'to dry myself' }), /takes water out of your fur/); assert(w.state.body.wet < 0.4 && w.state.carry.cloth!.wet > 0.2)
})

test('who looks sees what he wears, now and in the look back', async t => {
  const w = world(t), dir = mkdtempSync(join(tmpdir(), 'ai-clothes-past-')), past = new Past(dir, () => ({ name: 'Test', state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), w)
  w.on('change', past.note)
  w.state.carry = { 'cloth cloak': one() }; w.changed(); await null; t.mock.timers.tick(HOUR)
  make(w, 'wear', { thing: 'cloak' }); await null; settle(t, w); t.mock.timers.tick(HOUR); w.save(); w.stop()
  for (let i = 0; i < 9; i++) await new Promise(r => setImmediate(r))
  const file = readdirSync(join(dir, 'past')).find(f => /^\d+\.jsonl$/.test(f))!, life = replay(readFileSync(join(dir, 'past', file), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Line<{ state: State }>))
  assert.equal(life[0]!.v.state.wears, undefined); const last = life.at(-1)!.v.state; assert.equal(last.wears?.what, 'cloth cloak')
  assert.deepEqual(belongings({ ...last, wears: { ...last.wears!, wet: 0.7 } }, w.now()).on.map(o => [o.name, o.note]), [['Cloak of cloth', 'he wears it, wet']])
})

/** Each word of a list, as he says it: "cloaks?" is "cloak" and "cloaks". */
const wordsOf = (list: string) => list.split('|').flatMap(w => [w.replace(/.\?/g, ''), w.replaceAll('?', '')]).filter((w, i, all) => all.indexOf(w) === i)
test('under each name that he can make it he can also wear it, look at it and lay it down', t => {
  for (const [kind, made] of [['blanket', 'woven blanket'], ['cloak', 'woven cloak'], ['pillow', 'pillow']] as const) for (const word of [...wordsOf(CLOTHS[kind]), ...(kind === 'cloak' ? ['wrap'] : [])]) {
    const has = (k: string) => k === made
    assert.equal(namesIn(`a ${word}`)[0]?.what, kind === 'pillow' ? 'pillow' : `some ${kind}`, word)
    for (const said of [word, `my ${word}`, `the woven ${word}`, `2 ${word}`]) assert.equal(clothIn(said, has), made, said)
    assert.equal(exact(`the two ${word}`, has), `2 ${made}`)
  }
  // Only the bare word is a cloak that lies there. In a sentence it is work.
  const has = (k: string) => k === 'woven cloak'
  for (const said of ['grass to wrap', 'vine I wrap', 'leaves to wrap', 'the fish wrap', 'the cloth to wrap', 'wrap the fish']) assert.equal(clothIn(said, has), undefined, said)
  for (const said of ['wrap', 'my wrap', 'the grass wrap', 'a warm wrap', 'the two wraps']) assert.equal(clothIn(said, has), 'woven cloak', said)
  for (const idea of ['the grass wraps round the two sticks', 'the long grass wraps tight around it', 'the vine wraps the stone to the stick', 'the woven grass wraps over the frame', 'I wrap the fish in leaves']) assert(!namesIn(idea).some(o => o.what === 'some cloak'), idea)
  for (const word of ['robe', 'jacket', 'wrap', 'shawl']) {
    const w = world(t); w.state.carry = { grass: { n: 8, old: 0, wet: 0 } }
    assert.match(tries(w, 'weave', ['8 bunches of long grass'], { idea: `a ${word} to wear` }), /You have 1 woven cloak/, word); settle(t, w)
    assert.match(w.lookAt(`my ${word}`), /grass|cloak/i, word)
    assert.match(make(w, 'wear', { thing: word })!, /hangs from your shoulders/, word); assert.equal(w.state.wears?.what, 'woven cloak'); w.stop(); t.mock.timers.reset()
  }
})
