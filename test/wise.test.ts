/** What survived days make of him: each mark once, tallies that are true, rules that only his own events carry, and a grade that never falls. */
import { SOURCES, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { parts } from '../src/server/upgrade.ts'
import { isFact } from '../src/server/said.ts'
import { count, hold, mark, near, type Said } from '../src/server/wise-marks.ts'
import * as says from '../src/server/wise-marks.ts'
import { drawable } from '../src/server/grown.ts'
import type { WiseFile, Wisdom } from '../src/server/wise.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { ACTIONS, STUFF } from '../src/shared/craft.ts'
import { mayReachHim, setGrow, type Grow } from '../src/shared/grow.ts'
import { exposure, practise, type Practice } from '../src/shared/made.ts'
import { degreesAt, wetness } from '../src/shared/seasons.ts'
import type { State, View } from '../src/shared/state.ts'
import { countOf, earned, FALLS, FIRM, GRADES, KEEPS, LADDER, MARKS, MOST_KEPT, MOST_RULES, newWise, nextOf, type Grade, type MarkKind, type Wise } from '../src/shared/wise.ts'

const ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'learns', 'lore', 'wise'], BORN = Date.UTC(2027, 5, 1), T0 = BORN + 4 * DAY + until(9, BORN)
type Life = { w: World; readonly s: State; readonly p: Wisdom; readonly f: WiseFile; dir: string; clock: { now: number }; is(event: string): void; goes(hours: number, each?: () => void): void; at(hour: number): void; again(): void; has(what: string, n: number): void }
/** A life on its fifth day. Its clock goes only when a test says so, and no weather and no body of its own comes in between. */
function life(t: TestContext, o: { grow?: Grow[]; dir?: string; now?: number } = {}): Life {
  setGrow(o.grow ?? ON)
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'ai-wise-')), clock = { now: o.now ?? T0 }, open = () => new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() })
  const l: Life = {
    w: open(), dir, clock, get s() { return l.w.state }, get p() { return l.w.grown.part<Wisdom>('wise')! }, get f() { return l.p.file as WiseFile },
    is: e => l.w.changed(e), at: h => { clock.now += until(h, clock.now); l.w.changed() },
    goes: (hours, each) => { for (const end = clock.now + hours * HOUR; clock.now < end - 1;) { clock.now += HOUR / 4; each?.(); l.w.changed() } },
    again: () => { l.s.body.at = clock.now; l.w.save(); l.w.stop(); l.w = open() }, has: (what, n) => { const { [what]: _, ...rest } = l.s.carry; l.s.carry = n ? { ...rest, [what]: { n, old: 0, wet: 0 } } : rest },
  }
  t.after(() => { l.w.stop(); setGrow([]); if (!o.dir) rmSync(dir, { recursive: true, force: true }) })
  if (!o.dir) { Object.assign(l.s, { born: BORN, items: [], built: [], heaps: [], carry: {} }); Object.assign(l.s.body, { food: 80, water: 90, warm: 80, health: 90, calm: 80, sick: 0, wet: 0 }); l.w.changed() }
  return l
}
const kinds = (l: Life, kind: MarkKind) => countOf(l.f, kind), tally = (l: Life, key: string) => { const t = l.f.tallies[key]; return t && [t.for, t.against] }
const sleeps = (l: Life, from: number, hours: number, each?: () => void) => { l.at(from); const a = { kind: 'sleep' as const, start: l.clock.now, until: l.clock.now + hours * HOUR, bed: true }; l.s.activity = a; l.is('Went to sleep'); l.goes(hours, each); l.s.activity = { kind: 'idle' }; l.s.woke = l.clock.now; l.is('Woke up') }
/** One meal, as the body does it. */
const eats = (l: Life, what: string, n: number, ill = false) => {
  const one = STUFF[what]!.food!, left = (l.s.carry[what]?.n ?? n) - n
  l.has(what, left); l.s.activity = { kind: 'eat', what, food: one * n, drink: 0, start: l.clock.now, until: l.clock.now + 1000, ...(ill && { ill }) }; l.w.changed()
  l.clock.now += 1000; l.s.activity = { kind: 'idle' }; l.s.body.food = Math.min(100, l.s.body.food + one * n)
  if (ill) { l.s.body.sick = l.clock.now + 20 * HOUR; l.is(`Became ill from the ${what}`) }
  l.is(`Ate ${what}`)
}
const home = (l: Life) => { const h = shelter(l.w); Object.assign(l.s, { x: h.x, z: h.z }); return h }
/** Events for a tally, one on each day. */
const often = (f: Wise, key: string, n: number, ok = true, at = T0) => { for (let i = 0; i < n; i++) count(f, { key, ok, text: ok ? 'It was so.' : 'It was not so.' }, at + i * DAY) }

test('off is nothing: no part, no file, no word, and his paws learn as before', t => {
  const l = life(t, { grow: ON.filter(g => g !== 'wise') })
  assert.equal(l.p, undefined); l.is('Made a fire'); l.w.save(); assert(!existsSync(join(l.dir, 'wise.json'))); assert(!l.w.next.next || !('wise' in l.w.next.next))
  assert(Math.abs(practise(undefined, T0).level - 0.045) < 1e-9)
})

test('a night under his own cover, once, also when he wakes in the middle and when the program starts again', t => {
  const l = life(t); home(l)
  sleeps(l, 22, 3); assert.equal(kinds(l, 'night'), 1)
  l.again(); sleeps(l, 2, 4); assert.equal(kinds(l, 'night'), 1, 'it is the same night')
  sleeps(l, 13, 4); assert.equal(kinds(l, 'night'), 1, 'by day it is no night')
  sleeps(l, 21, 1); assert.equal(kinds(l, 'night'), 1, 'too short')
  // A start in the middle of the sleep.
  l.at(22); l.s.activity = { kind: 'sleep', start: l.clock.now, until: l.clock.now + 7 * HOUR, bed: true }; l.w.changed(); l.goes(3); l.again(); l.w.changed(); l.goes(4); l.s.activity = { kind: 'idle' }; l.is('Woke up')
  assert.equal(kinds(l, 'night'), 2)
  l.s.built = []; sleeps(l, 22, 7); assert.equal(kinds(l, 'night'), 2, 'without a cover it is none')
})

test('a hunger that something ended is a mark, and one that the owner ended is none', t => {
  const l = life(t)
  l.is('Was hungry until it hurt, in the afternoon. Fish from the fish trap ended it'); assert.equal(l.f.marks.at(-1)!.text, 'Your hunger hurt. Fish from the fish trap ended it.')
  l.is('Was hungry until it hurt, in the afternoon'); l.is('Was thirsty until it hurt, in the afternoon. Water ended it'); l.is('Bo said: "Was hungry until it hurt. Fish ended it"')
  assert.equal(kinds(l, 'hunger'), 1)
})

test('raw fish: more than one made him ill, one left him well, and one harm is enough for a rule', t => {
  const l = life(t); l.s.body.food = 30
  eats(l, 'fish', 1); assert.equal(tally(l, 'one fish'), undefined, 'nobody knows yet'); l.again(); l.goes(5); assert.deepEqual(tally(l, 'one fish'), [1, 0]); l.goes(3); assert.deepEqual(tally(l, 'one fish'), [1, 0])
  eats(l, 'fish', 3, true); assert.deepEqual(tally(l, 'many fish'), [1, 0]); assert.equal(kinds(l, 'ill'), 1); l.again(); l.goes(2, () => { l.s.activity = { kind: 'rest', start: l.clock.now, until: l.clock.now + HOUR } }); assert.equal(kinds(l, 'ill'), 1)
  assert.deepEqual(l.p.talliesOf(), [{ key: 'many fish', text: 'You ate more than one raw fish at once, and you became ill.' }])
  l.s.body.sick = 0; l.s.activity = { kind: 'idle' }; l.is('Was well again'); assert.equal(kinds(l, 'healed'), 1); assert.deepEqual(tally(l, 'ill rest'), [1, 0])
  // Two times one, close to each other, are one meal of two.
  eats(l, 'fish', 1); l.goes(0.5); eats(l, 'fish', 1); l.goes(6); assert.deepEqual(tally(l, 'many fish'), [1, 1]); assert.deepEqual(tally(l, 'one fish'), [1, 0])
})

test('what filled him when he was very hungry, and what did not', t => {
  const l = life(t); l.s.body.food = 10
  eats(l, 'herbs', 1); assert.deepEqual([tally(l, 'little herbs'), tally(l, 'fills herbs')], [[1, 0], [0, 1]])
  l.s.body.food = 10; eats(l, 'fish', 2); assert.deepEqual([tally(l, 'fills fish'), tally(l, 'little fish')], [[1, 0], [0, 1]])
})

test('food that he kept over a night, and dried food after days', t => {
  const l = life(t); home(l); l.s.body.food = 40; l.at(18); l.has('roots', 3); l.has('dried herbs', 4); l.w.changed()
  eats(l, 'roots', 1); assert.equal(kinds(l, 'stored'), 0, 'from the same day')
  sleeps(l, 22, 7); eats(l, 'roots', 1); assert.equal(kinds(l, 'stored'), 1); assert.equal(l.f.marks.at(-1)!.text, 'You ate roots that you had kept over the night.')
  l.has('fish', 1); l.w.changed(); eats(l, 'fish', 1); assert.equal(kinds(l, 'stored'), 1, 'he found it this morning')
  assert.equal(countOf(l.f, 'dried'), 0); l.goes(40); l.again(); l.s.body.food = 40; eats(l, 'dried herbs', 1); assert.equal(countOf(l.f, 'dried'), 1); assert.equal(l.f.marks.at(-1)!.text, 'You ate dried herbs that you had kept for days.')
})

test('his trap: fish after a night or empty, emptied once, and his paws learn to fish from it', t => {
  const l = life(t), src = SOURCES.find(o => o.what === 'fish')!, b = thing(l.w, 'fish trap', { x: src.at[0], z: src.at[1], turn: 0 }), fish = (n: number) => { l.s.heaps = n ? [{ id: 'h9', x: b.x, z: b.z, in: b.id, has: { fish: { n, old: 0, wet: 0 } } }] : [] }, go = (there: boolean) => Object.assign(l.s, { x: b.x + (there ? 1 : 40), z: b.z })
  go(true); l.w.changed(); go(false); l.goes(2); fish(2); l.w.changed(); go(true); l.is('Walked to the fish trap'); assert.equal(tally(l, 'trap night'), undefined, 'no night lies between')
  go(false); l.w.changed(); l.at(8); go(true); l.is('Walked to the fish trap'); assert.deepEqual(tally(l, 'trap night'), [1, 0]); l.again(); l.is('Sat down to rest'); assert.deepEqual(tally(l, 'trap night'), [1, 0])
  const was = l.s.skills.fishing?.level ?? 0; fish(0); l.w.changed(); l.has('fish', 2); l.is('Gathered 2 fish'); assert.equal(kinds(l, 'trap'), 1); assert(l.s.skills.fishing!.level > was)
  go(false); l.goes(20); l.at(9); go(true); l.is('Walked to the fish trap'); assert.deepEqual(tally(l, 'trap night'), [1, 1]); assert.equal(kinds(l, 'trap'), 1)
})

/** A time from here on at which the weather is so. */
const when = (l: Life, ok: (at: number) => boolean) => { for (let i = 0; i < 48 * 24 && !ok(l.clock.now); i++) l.clock.now += HOUR; assert(ok(l.clock.now), 'such a time comes') }
test('a rain in which he stayed dry, and what his roof did in it', t => {
  const l = life(t), rains = (h: number) => (at: number) => [...Array(h).keys()].every(i => wetness(at + i * HOUR, l.s) > 0.15), wait = () => { l.s.body.wet = 0; when(l, at => wetness(at, l.s) <= 0.05); l.w.changed(); l.goes(2); when(l, rains(2)) }, over = () => { for (let i = 0; i < 200 && l.f.memo.rain; i++) l.goes(0.5) }
  home(l); wait(); l.w.changed(); assert(l.f.memo.rain); l.goes(1); l.again(); over(); assert.equal(kinds(l, 'rain'), 1); assert.deepEqual(tally(l, 'roof rain'), [1, 0])
  const rain = () => l.f.marks.filter(m => m.kind === 'rain').at(-1)!.text, leaks = (q: number) => { l.s.built = l.s.built.map(b => (b.what === 'cover' ? { ...b, wear: 1 - q } : b)) }, q = l.s.built.find(b => b.what === 'cover')!.wear
  // His roof lets some of it in, as each real one does. Then the words say what the roof did, and never that he was dry.
  leaks(0.85); const lets = exposure(l.s.built, l.s.x, l.s.z).rain; assert(lets > 0.1 && lets < 0.5, `${lets}`)
  wait(); l.w.changed(); l.s.body.wet = 0.3; l.goes(1.5); over(); assert.equal(kinds(l, 'rain'), 2); assert.match(rain(), /much less wet than outside/); assert.deepEqual(tally(l, 'roof rain'), [1, 1])
  wait(); l.w.changed(); l.s.body.wet = 1; l.goes(1.5); over(); assert.equal(kinds(l, 'rain'), 3); assert.match(rain(), /much less rain came down on you/); assert.deepEqual(tally(l, 'roof rain'), [1, 2])
  // A roof that keeps nothing off is no roof, and who came in wet did not stay dry.
  leaks(0.05); wait(); l.w.changed(); l.s.body.wet = 1; l.goes(1.5); over(); assert.equal(kinds(l, 'rain'), 3); leaks(1 - q)
  wait(); l.s.body.wet = 0.4; l.w.changed(); l.goes(1.5); over(); assert.equal(rain(), 'It rained, and you were under a roof until it was over.'); assert.deepEqual(tally(l, 'roof rain'), [1, 3])
  // caught in the wood, wet, and then under his roof until it is over
  l.s.body.wet = 0; when(l, at => wetness(at, l.s) <= 0.05); l.w.changed(); l.goes(2); when(l, rains(3)); const x = l.s.x; l.s.x += 40; l.w.changed(); l.s.body.wet = 0.3; l.goes(0.4); assert.equal(l.f.memo.rain!.in, undefined); l.s.x = x; l.goes(0.1); assert(l.f.memo.rain!.in); over(); assert.equal(kinds(l, 'rain'), 5); assert.match(l.f.marks.filter(m => m.kind === 'rain').at(-1)!.text, /under a roof until it was over/)
})

test('a cold night and a night of frost, each once', t => {
  const l = life(t); home(l); sleeps(l, 22, 7); assert.equal(kinds(l, 'cold'), 0)
  sleeps(l, 22, 7, () => { l.s.body.warm = 20 }); assert.equal(kinds(l, 'cold'), 1); assert.equal(countOf(l.f, 'frost'), 0); l.s.body.warm = 80
  when(l, at => degreesAt(at + until(2, at), l.s) < -2); sleeps(l, 22, 8); assert.equal(kinds(l, 'cold'), 2); assert.equal(countOf(l.f, 'frost'), 1); assert.equal(l.f.marks.at(-1)!.text, 'You came through a night of frost.')
})

test('a fire, one that burned until the morning, and one that did not come at first', t => {
  const l = life(t); home(l); l.is('Tried to make a fire'); l.again(); l.at(20); l.s.fires = [{ id: 'f1', x: l.s.x + 5, z: l.s.z, until: l.clock.now + 14 * HOUR }]; l.is('Made a fire')
  assert.equal(kinds(l, 'fire'), 1); assert.equal(countOf(l.f, 'turned'), 1); assert.deepEqual(tally(l, 'fire'), [1, 1])
  sleeps(l, 21, 9); assert.equal(countOf(l.f, 'burned'), 1); assert.equal(kinds(l, 'fire'), 2); assert.deepEqual(tally(l, 'fire stays'), [1, 0]); l.goes(3); assert.equal(countOf(l.f, 'burned'), 1)
  l.goes(8); assert.deepEqual(l.f.memo.fires, {})
})

test('a finished work, and a thing that failed and then worked', t => {
  const l = life(t); l.is('Built the shelf'); l.is('Worked on the shelf'); assert.equal(kinds(l, 'work'), 1); l.is('Built the thing no 7'); assert.equal(l.f.marks.at(-1)!.text, 'You finished a thing that you made.')
  l.is('Tried to weave the reeds. It did not work'); l.again(); l.is('Tried to weave the long grass. It did not work')
  l.s.ways = [...l.s.ways, { key: 'fish trap', by: 'weave', of: ['reed'], at: l.clock.now, times: 1 }]; l.is('Found out how to make a fish trap: reeds, woven')
  assert.equal(countOf(l.f, 'turned'), 1); assert.equal(l.f.marks.at(-1)!.text, 'At first it did not work when you wove reeds. Later it did.'); assert.deepEqual(tally(l, 'made fish trap'), [1, 0]); assert.equal(l.f.memo.failed.length, 1)
})

test('what slid down, dried, went bad and grew again', t => {
  const l = life(t), h = home(l), frame = h.parts.find(p => p.what === 'frame')!
  l.has('herbs', 2); l.is('Laid down 2 bunches of herbs'); l.w.grown.by('learns', p => p.asked('put down', 'leaning sticks', 'It slides down from the leaning sticks. 2 bunches of herbs lie on the ground beside you now.', l.clock.now)); l.w.changed(); assert.deepEqual(tally(l, 'slides leaning sticks'), [1, 0])
  l.s.heaps = [{ id: 'h1', x: h.x, z: h.z, in: frame.id, has: { herbs: { n: 2, old: 0, wet: 0 } } }]; l.has('herbs', 0); l.w.changed(); l.s.heaps = [{ ...l.s.heaps[0]!, has: { 'dried herbs': { n: 2, old: 0, wet: 0 } } }]; l.goes(1); assert.deepEqual(tally(l, 'dries herbs'), [1, 0])
  l.s.ways = [...l.s.ways, { key: 'dried', by: 'hang', of: ['herbs'], at: l.clock.now, times: 1 }]; l.w.changed(); assert.deepEqual(tally(l, 'dries herbs'), [1, 0], 'one drying is one event')
  l.s.news = [...l.s.news, 'The roots in the heap are soft and smell bad. You cannot eat that any more.']; l.w.changed(); l.w.changed(); assert.deepEqual(tally(l, 'bad roots'), [1, 0])
  const src = SOURCES.find(o => o.what === 'roots')!; l.s.taken = { [src.id]: { at: l.clock.now, left: 0, what: 'roots' } }; l.w.changed(); l.goes(30); l.is('Walked to where the roots were'); assert.deepEqual(tally(l, 'again roots'), [0, 1])
  l.goes(30); l.s.taken = { [src.id]: { at: l.clock.now, left: 0, what: 'roots' } }; l.w.changed(); assert.deepEqual(tally(l, 'again roots'), [1, 1])
})

test('food that he left: still there in the morning, or gone', t => {
  const l = life(t), h = home(l); l.s.heaps = [{ id: 'h1', x: h.x, z: h.z, has: { nuts: { n: 2, old: 0, wet: 0 } } }]
  sleeps(l, 22, 7); assert.deepEqual([tally(l, 'safe on the ground'), tally(l, 'gone on the ground')], [[1, 0], [0, 1]])
  sleeps(l, 22, 7, () => { l.s.heaps = [] }); assert.deepEqual([tally(l, 'safe on the ground'), tally(l, 'gone on the ground')], [[1, 1], [1, 1]])
})

test('a rule needs its events, true words and a new night, and stands from then on', t => {
  const l = life(t), { f } = l; often(f, 'trap night', 1)
  assert(!l.p.prove('trap night', 'The trap has fish after a night.'), 'one event is not enough'); assert(!l.p.prove('no such key', 'The trap has fish.')); assert(!l.p.prove('toString', 'The trap has fish.'))
  often(f, 'trap night', 1, true, T0 + DAY); assert.equal(l.p.talliesOf()[0]!.text, 'It was so. It was so each time.')
  for (const no of ['The trap has 2 fish.', 'the model says so.', '', 'x'.repeat(300)]) assert(!l.p.prove('trap night', no), no)
  assert(l.p.prove('trap night', ' "The trap: fish after a night" ')); assert.deepEqual(l.p.rulesOf(), ['The trap, fish after a night.']); assert.equal(f.rules[0]!.is, 'new')
  often(f, 'well roots', 3); assert.deepEqual(l.p.talliesOf(), [], 'one in a night'); assert(!l.p.prove('well roots', 'Roots are good.')); l.again(); assert(!l.p.prove('well roots', 'Roots are good.')); assert.deepEqual(l.p.rulesOf(), ['The trap, fish after a night.'])
  l.clock.now += DAY; assert(!l.p.prove('trap night', 'It has a rule.')); assert(l.p.prove('well roots', 'Roots are good.')); assert.equal(l.f.rules.at(-1)!.is, 'firm', 'three events')
})

test('one event against it he hears once, and at two it falls. After that only new events carry it', t => {
  const l = life(t), src = SOURCES.find(o => o.what === 'fish')!, heard = () => { const out = l.w.grown.facts(l.s, l.clock.now, false); l.w.grown.said!.told(l.clock.now); return out.filter(o => /not so/.test(o)) }
  Object.assign(l.s, { x: src.at[0] + 1, z: src.at[1] }); thing(l.w, 'fish trap', { x: src.at[0], z: src.at[1], turn: 0 }); l.w.changed(); often(l.f, 'trap night', 5); assert(l.p.prove('trap night', 'The trap has fish after a night.'))
  const empty = () => { l.s.x += 40; l.w.changed(); l.goes(20); l.s.x -= 40; l.is('Walked to the fish trap') }
  empty(); assert.equal(l.f.rules[0]!.against, 1); assert.deepEqual(heard(), ['This time it was not so. The trap was empty after a night.']); assert.deepEqual(heard(), []); assert.equal(l.p.rulesOf().length, 1)
  empty(); assert.equal(FALLS, 2); assert.equal(l.f.rules[0]!.is, 'fallen'); assert.deepEqual(heard(), ['Again it was not so. The trap was empty after a night.']); assert.deepEqual(l.p.rulesOf(), []); assert.equal(l.f.rules.length, 1, 'it is kept')
  l.clock.now += DAY; assert(!l.p.prove('trap night', 'The trap has fish.')); often(l.f, 'trap night', 2); assert(l.p.prove('trap night', 'The trap has fish most mornings.')); assert.equal(l.f.rules.length, 1)
})

test('two exceptions in a long life leave a rule, two in a row or one time in four end it, and a danger is no less one because he was lucky', () => {
  const rule = (n: number, hard = false) => { const w = newWise(); for (let i = 0; i < n; i++) count(w, { key: 'k', ok: true, text: 'It was so.', ...(hard && { hard }) }, T0); hold(w, 'k', 'It is so.', T0); return w }, is = (w: Wise, all: string) => { for (const c of all) count(w, { key: 'k', ok: c === '+', text: c === '+' ? 'It was so.' : 'It was not so.', ...(c === '!' && { hard: true as const }) }, T0); return w.rules[0]!.is }
  assert.equal(is(rule(14), '-+-'), 'firm'); assert.equal(is(rule(500), '-+-+-'), 'firm'); assert.equal(is(rule(500), '--'), 'fallen'); assert.equal(is(rule(3), '-+-'), 'fallen')
  assert.equal(is(rule(20), '!'), 'firm'); assert.equal(is(rule(4), '!'), 'fallen', 'it made him ill'); assert.equal(is(rule(1, true), '--'), 'new'); assert.equal(is(rule(1, true), '------'), 'fallen')
  { const w = rule(1, true); count(w, { key: 'k', ok: true, text: 'It was so.' }, T0); assert.equal(is(w, '-------'), 'new', 'two harms') }
  const old = rule(6); old.rules[0]!.against = 1; assert.equal(is(old, '-'), 'fallen', 'a file from before counted no row'); assert.equal(old.tallies.k!.old!.for, 6)
})

test('after a rule fell he does not hear that it was so each time', t => {
  const l = life(t), { f } = l; often(f, 'k', 5); hold(f, 'k', 'It is so.', T0); const says = () => l.p.talliesOf().find(o => o.key === 'k')?.text
  often(f, 'k', 2, false); assert.equal(f.rules[0]!.is, 'fallen'); often(f, 'k', 2); assert.equal(says(), 'It was so. It was so the last times, but not each time before.')
  delete f.tallies.k!.old; assert.match(says()!, /not each time before/, 'a file from before knows it from the fallen rule')
  hold(f, 'k', 'It is so.', T0); assert.deepEqual(f.tallies.k!.old, { for: 5, against: 2 }); often(f, 'k', 2, false); assert.deepEqual(f.tallies.k!.old, { for: 7, against: 4 }); often(f, 'k', 2); often(f, 'k', 1, false); assert.match(says()!, /some times, and other times it was not/)
})

test('a rule stays whole or is refused, says what comes of what, and reads the words of his dream as the day list does', t => {
  const l = life(t), { f } = l, tries = (key: string, words: string) => { delete f.memo.proved; f.rules = []; return l.p.prove(key, words) && l.p.rulesOf()[0] }
  for (const o of [says.ateSays('fish', 1, false)[0]!, says.restSays(), says.dangerSays('hunger')]) for (let i = 0; i < 3; i++) count(f, o, T0 + i)
  assert.equal(tries('one fish', 'I eat raw fish. Only one at a time, never more.'), 'I eat raw fish. Only one at a time, never more.'); assert(!tries('one fish', `I eat raw fish. ${'Only one at a time, and never more than this. '.repeat(4)}`))
  assert.equal(tries('one fish', 'One raw fish doesn’t hurt, half-dry or fresh'), "One raw fish doesn't hurt, half dry or fresh.")
  for (const no of ['You were ill.', 'I was very ill again.', 'You rested for a long time.']) assert(!tries('ill rest', no), no)
  for (const yes of ['When I am ill, rest makes me well.', 'Long rest ends an illness.', 'You were ill. You rested for a long time, and you became well again.']) assert(tries('ill rest', yes), yes); assert(tries('danger hunger', 'Hunger can end me.'))
})

test('what the world shows against it counts too: it hung there until the morning, went bad on the line, was good for days, or he got well without rest', t => {
  const l = life(t), h = home(l), frame = h.parts.find(p => p.what === 'frame')!, heap = (what: string, id = 'h1') => { l.s.heaps = [{ id, x: h.x, z: h.z, in: frame.id, has: { [what]: { n: 2, old: 0, wet: 0 } } }] }
  heap('herbs'); sleeps(l, 22, 7); assert.equal(tally(l, 'slides leaning sticks'), undefined); count(l.f, says.slidSays('herbs', 'leaning sticks'), T0)
  sleeps(l, 22, 7); assert.deepEqual(tally(l, 'slides leaning sticks'), [1, 1]); assert.equal(l.f.tallies['slides leaning sticks']!.not, 'You hung herbs from the leaning sticks, and in the morning they still hung there.'); l.again(); sleeps(l, 22, 7); assert.deepEqual(tally(l, 'slides leaning sticks'), [1, 1], 'one bunch counts once')
  heap('mushrooms', 'h2'); sleeps(l, 22, 7); assert.deepEqual(tally(l, 'slides leaning sticks'), [1, 1], 'it was herbs that slid')
  l.s.news = [...l.s.news, 'The mushrooms under the roof are soft and smell bad. You cannot eat that any more.']; l.w.changed(); assert.deepEqual([tally(l, 'dries mushrooms'), tally(l, 'bad mushrooms')], [[0, 1], [1, 0]])
  l.s.heaps = []; count(l.f, says.badSays('roots'), T0); l.has('roots', 3); l.w.changed(); l.goes(50); l.s.body.food = 40; eats(l, 'roots', 1); assert.deepEqual(tally(l, 'bad roots'), [1, 1])
  l.s.body.sick = l.clock.now + 20 * HOUR; l.w.changed(); l.goes(5); l.s.body.sick = 0; l.is('Was well again'); assert.deepEqual(tally(l, 'ill rest'), [0, 1])
})

test('who almost died of it holds it firmly after one time', t => {
  const l = life(t); l.is('Was in danger from hunger'); l.again(); assert.deepEqual(l.p.talliesOf(), []); l.is('Was out of danger')
  assert.equal(l.p.talliesOf()[0]!.text, 'You were close to your end from hunger, and you came out of it.'); assert(l.p.prove('danger hunger', 'An empty belly can end me.')); assert.equal(l.f.rules[0]!.is, 'firm')
  const w = newWise(); count(w, { key: 'many fish', ok: true, text: 'You became ill.', hard: true }, T0); hold(w, 'many fish', 'One fish at a time.', T0); assert.equal(w.rules[0]!.is, 'new'); near(w, 'many fish', T0); assert.equal(w.rules[0]!.is, 'firm')
})

test('at most twelve rules stand, forty are kept, a rule that is firm for long stays whole, and no list grows without end', t => {
  const l = life(t), { f } = l
  for (let i = 0; i < 60; i++) { const key = `k${i}`; often(f, key, i % 2 ? 2 : 4); hold(f, key, 'Many raw fish made me ill. One at a time left me well.', T0 + i) }
  assert.equal(f.rules.length, MOST_KEPT); l.is('Woke up'); l.s.activity = { kind: 'sleep', start: l.clock.now, until: l.clock.now + HOUR, bed: true }; l.w.changed(); l.clock.now += 11 * DAY; l.s.activity = { kind: 'idle' }; l.w.changed()
  assert.equal(l.p.rulesOf().length, MOST_RULES); assert.equal(l.p.rulesOf()[0], 'Many raw fish made me ill. One at a time left me well.')
  for (let i = 0; i < 200; i++) { mark(f, 'night', T0 + i, says.MARK.night); count(f, { key: `t${i}`, ok: true, text: 'It was so.' }, T0 + i) }
  assert.equal(f.marks.filter(m => m.kind === 'night').length, KEEPS); assert.equal(countOf(f, 'night'), 200); assert(Object.keys(f.tallies).length <= says.MOST_TALLIES); assert(l.p.talliesOf().length <= 8)
})

test('the ladder: each grade takes all its rungs, never falls, and he feels it once', t => {
  const w = newWise(), rule = (n: number) => { w.rules = Array.from({ length: n }, (_, i) => ({ key: `k${i}`, words: 'It is so.', for: FIRM, against: 0, is: 'firm' as const, at: T0 })) }
  assert.equal(earned(w), 0); w.counts = { night: 3, hunger: 3 }; assert.equal(earned(w), 0); w.counts.healed = 1; assert.equal(earned(w), 1)
  { const calm = newWise(); calm.counts = { night: 3, fed: 3, cold: 1 }; assert.equal(earned(calm), 1, 'who eats in time needs no strong hunger'); calm.counts = { night: 3, fed: 2, cold: 1 }; assert.equal(earned(calm), 0) }
  Object.assign(w.counts, { night: 10, rain: 2, stored: 1 }); assert.equal(earned(w), 1); rule(2); assert.equal(earned(w), 2); Object.assign(w.counts, { night: 20, burned: 1, dried: 1 }); rule(5); assert.equal(earned(w), 3); Object.assign(w.counts, { night: 40, frost: 3, fed: 10 }); rule(8); assert.equal(earned(w), 4)
  w.grade = 4; w.rules = []; w.counts = {}; assert.equal(earned(w), 4); assert.deepEqual(nextOf(w), []); assert.equal(GRADES.length, Object.keys(LADDER).length)
  const l = life(t); l.f.counts = { night: 3, hunger: 2, healed: 1 }; l.is('Was hungry until it hurt, in the afternoon. Fish ended it'); assert.equal(l.p.gradeOf(), 1)
  const news = () => l.s.news.filter(n => /^You think of the hunger/.test(n)).length; assert.equal(news(), 1); l.is('Made a fire'); l.again(); l.is('Made a fire'); assert.equal(news(), 1); assert.equal(l.p.gradeOf(), 1)
})
test('what he feels at each grade may reach him', async () => {
  const { further } = await import('../src/server/better.ts')
  for (const g of [1, 2, 3, 4] as Grade[]) { const state = { news: [] as string[] } as State; further({ state, proud() {}, touch() {} }, g); assert(mayReachHim(state.news[0]!) && !/\b(grade|level|rule)\b/.test(state.news[0]!), state.news[0]) }
})

test('days without strong hunger count as a row, and the longest one stays', t => {
  const l = life(t); l.goes(24 * 3); assert.equal(countOf(l.f, 'fed'), 3); l.s.body.food = 5; l.w.changed(); l.s.body.food = 80; l.goes(30); assert.equal(countOf(l.f, 'fed'), 3); l.goes(24 * 3); assert.equal(countOf(l.f, 'fed'), 4)
})

test('the page gets it small, and the same object while nothing changed', t => {
  const l = life(t); often(l.f, 'well roots', 3); l.p.prove('well roots', 'Roots are good.'); l.s.skills = { building: { level: 0.3, at: l.clock.now, day: 0, times: 0, told: 1 } }
  const is = l.w.next.next!.wise!; assert.deepEqual(is.rules, [{ words: 'Roots are good.', for: 3, firm: true }]); assert.deepEqual(is.next[0], { what: 'Nights under his own cover', have: 0, need: 3 }); assert.deepEqual(is.skills.slice(0, 3), [{ name: 'building', word: 'knows it' }, { name: 'crafting', word: 'not learned' }, { name: 'making fire', word: 'not learned' }])
  assert.equal(l.w.next.next, l.w.next.next); assert.equal(drawable({ now: l.clock.now, name: '', state: l.s, cost: null, ...l.w.next } as View).next!.wise, is)
})

test('a broken file starts again without harm, and the file is one of his', t => {
  const l = life(t); l.is('Made a fire'); l.w.save(); assert(parts(l.dir).includes('wise.json')); const { v, memo, ...rest } = JSON.parse(readFileSync(join(l.dir, 'wise.json'), 'utf8')) as WiseFile; assert.equal(v, 1); assert(memo && rest.marks.length === 1)
  for (const bad of ['{"v":1,', '[]', 'null', '{"v":2}', '{"v":1,"marks":[],"rules":[],"tallies":{},"grade":9,"memo":{}}', '{"v":1,"marks":{},"rules":[],"tallies":{},"grade":1}']) {
    l.w.save(); l.w.stop(); writeFileSync(join(l.dir, 'wise.json'), bad); const o = life(t, { dir: l.dir, now: l.clock.now }); o.w.changed()
    assert.equal(o.p.gradeOf(), 0, bad); assert.equal(kinds(o, 'fire'), 1, 'what his world still proves comes back'); o.w.stop()
  }
})

test('the time that he waited is not his, and when the clock goes back, his marks go with it', t => {
  const l = life(t); l.s.fires = [{ id: 'f1', x: l.s.x + 9, z: l.s.z, until: l.clock.now + 5 * HOUR }]; l.w.changed(); const { hungry, fires } = l.f.memo, from = fires.f1!
  l.p.held(HOUR); assert.equal(l.f.memo.hungry, hungry + HOUR); assert.equal(l.f.memo.fires.f1, from + HOUR)
  l.is('Made a fire'); const at = l.f.marks.at(-1)!.at; l.p.wentBack(at - 2 * HOUR, 3 * HOUR); assert.equal(l.f.marks.at(-1)!.at, at - 3 * HOUR); l.w.changed(); assert.equal(kinds(l, 'fire'), 1)
})

test('a life that was lived before begins with what is proven, once', t => {
  const l = life(t, { grow: ON.filter(g => g !== 'wise') }), h = home(l), day = (d: number, hour: number) => T0 + (d - 4) * DAY + (hour - 9) * HOUR, log: object[] = []
  l.s.built = l.s.built.map(b => ({ ...b, at: day(1, 12) })); l.s.born = day(0, 0)
  const event = (at: number, text: string) => log.push({ at, kind: 'event', text }), thought = (at: number, place: string, result = '', name = 'eat') => log.push({ at, kind: 'thought', place, did: result ? [{ name, result }] : [] })
  for (const d of [1, 2, 3]) { event(day(d, 21), 'Went to sleep in the mat'); event(day(d + 1, 5), 'Woke up'); thought(day(d + 1, 5.1), d === 3 ? 'stream' : h.kind) }
  event(day(1, 13), 'Built the fish trap'); event(day(2, 7), 'Walked to the fish trap'); event(day(2, 7.1), 'Gathered 1 fish')
  thought(day(1, 14), 'stream', 'You ate 1 root. It is a little in your belly. You are still hungry.'); thought(day(1, 16), 'stream', 'You ate 2 roots. Your belly has something in it now, and it is quieter.')
  thought(day(2, 7.2), 'fish trap', 'You ate 1 fish. It is raw and cold.'); thought(day(3, 7), 'fish trap', 'You ate 3 fish. It is raw and cold.'); event(day(3, 7.05), 'Became ill from the fish'); event(day(3, 20), 'Was well again')
  thought(day(2, 10), h.kind, 'It slides down from the row of leaning sticks. 1 bunch of herbs lies on the ground beside you now.', 'put_down'); event(day(2, 11), 'Bo said: "Made a fire"')
  l.s.events = []; l.w.save(); l.w.stop(); writeFileSync(join(l.dir, 'journal.jsonl'), `${log.map(o => JSON.stringify(o)).join('\n')}\n{"cut`)
  const o = life(t, { dir: l.dir, now: day(4, 12) }); o.w.changed(); const { f } = o
  assert.deepEqual(['night', 'hunger', 'trap', 'ill', 'healed', 'work', 'fire', 'rain'].map(k => countOf(f, k as MarkKind)), [2, 1, 1, 1, 1, 1, 0, 0]); assert.equal(o.p.gradeOf(), 0)
  assert.deepEqual(['one fish', 'many fish', 'trap night', 'slides leaning sticks', 'well roots'].map(k => tally(o, k)), [[1, 0], [1, 0], [1, 0], [1, 0], [1, 0]])
  o.again(); o.w.changed(); assert.equal(kinds(o, 'night'), 2, 'only once')
})

test('each sentence of it is a plain fact without a number', () => {
  const all: (Said | undefined)[] = [says.trapSays(true), says.trapSays(false), says.restSays(), says.restSays(false), says.stayedSays('herbs', 'leaning sticks'), says.roofSays(true), says.roofSays(false), says.openSays(true), says.openSays(false), says.bedSays(true), says.bedSays(false), says.groundSays('floor'), says.dangerSays('cold'), says.dangerSays('a wound'), says.slidSays('herbs', 'leaning sticks'), ...[true, false].flatMap(a => [...says.fireSays(a, true), ...says.burnsSays(a), ...says.leftSays('under the roof', a)])]
  for (const k of Object.keys(STUFF).filter(k => STUFF[k]!.food)) all.push(...[true, false].flatMap(a => [...says.ateSays(k, 1, a), ...says.ateSays(k, 3, a), ...says.hungerSays(k, a), says.againSays(k, a)]), says.driedSays(k), says.driedSays(k, false), says.badSays(k), says.badSays(k, false), says.waySays('dried', 'hang', [k]), says.waySays('cooked', 'cook', [k]))
  for (const o of all) if (o) for (const text of [o.text, `This time it was not so. ${o.text}`, `Again it was not so. ${o.text}`]) assert(isFact(text), text)
  const { stored, dried, ...rest } = says.MARK; for (const text of [...Object.values(rest), stored('fish'), dried('dried fish'), says.builtSays('fish trap'), says.hungerEnds('raw fish'), says.hungerEnds('Fish 7'), ...ACTIONS.map(a => says.turnedSays(a, ['reed', 'stick']))]) assert(isFact(text), text)
  assert.equal(new Set(MARKS).size, MARKS.length)
})

test('his paws learn so that he feels it within days, and slower when he is almost a master', () => {
  setGrow(ON)
  try {
    let p: Practice | undefined, days = 0
    while ((p?.level ?? 0) < 0.25) { for (let i = 0; i < 3; i++) p = practise(p, T0 + days * DAY + i * HOUR); days++ }
    assert(days >= 2 && days <= 3, `${days} days`)
    const more = (level: number) => (practise({ level, at: T0, day: 0, times: 0, told: 0 }, T0).level - level) / (1 - level); assert(Math.abs(more(0.5) - 0.06) < 1e-9); assert(Math.abs(more(0.8) - 0.03) < 1e-9)
  } finally { setGrow([]) }
})

test('a rule against harm stands before twelve others, and how a thing is made comes last', t => {
  const l = life(t), f = l.f, at = l.clock.now
  f.tallies = { 'many fish': { for: 1, against: 0, last: at, text: 'You ate more than one raw fish at once, and you became ill.', hard: true } }
  f.rules = [{ key: 'many fish', words: 'Many raw fish made me ill.', for: 1, against: 0, is: 'firm', at: at - 30 * DAY }, { key: 'trap night', words: 'After a night there was fish in the trap.', for: 9, against: 0, is: 'firm', at: at - 29 * DAY },
    ...[...Array(14).keys()].map(i => ({ key: `made thing ${i}`, words: `Grass became thing ${'abcdefghijklmn'[i]}.`, for: 4, against: 0, is: 'firm' as const, at: at - i * HOUR }))]
  const says = l.p.shows()!.rules.map(r => r.words)
  assert.equal(says.length, MOST_RULES); assert.deepEqual(says.slice(0, 2), ['Many raw fish made me ill.', 'After a night there was fish in the trap.'])
})
