/** "Grow" in the real game: with no flag nothing of it is there, and with the flags a try gets its answer from the laws, new kinds lie in his heaps, and no hidden word gets out. */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Purse } from '../src/server/cost.ts'
import { sayable } from '../src/server/sayable.ts'
import { doing, drawable, older } from '../src/server/grown.ts'
import { Drives } from '../src/server/drives.ts'
import { Hand } from '../src/server/hand.ts'
import { Journal } from '../src/server/journal.ts'
import { Judge } from '../src/server/judge.ts'
import { keepBefore, list } from '../src/server/revisions.ts'
import { openMetrics } from '../src/server/metrics.ts'
import { same, STEPS, upgrade, VERSION } from '../src/server/upgrade.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { some, STUFF, stuff, stuffIn, type Have } from '../src/shared/craft.ts'
import { COMFORT } from '../src/shared/drive.ts'
import { BANNED, growsIn, mayReachHim, setGrow } from '../src/shared/grow.ts'
import { BEGUN, type Law } from '../src/shared/laws.ts'
import { MOST_KINDS, type Kind } from '../src/shared/matter.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { kindLook, learn, lookOf } from '../src/shared/kinds.ts'
import { shapeOf } from '../src/shared/shape.ts'
import { live, type View } from '../src/shared/state.ts'
import { live as lives } from '../tools/grow-lives.ts'
import { stepsOf } from '../tools/measure.ts'
import { POLICIES } from '../tools/minds.ts'
import { fire, heap, settle, spot } from './home.ts'

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const AT = spot(12, 1, 2.2), FILES = ['matter.json', 'laws.json', 'drive.json', 'areas']
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-wire-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const dirs = new WeakMap<World, string>(), dirOf = (w: World) => dirs.get(w)!
function world(t: TestContext, grow = 'drive,matter,laws', dir = newDir(t)) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
  setGrow(growsIn(grow))
  const w = new World(dir); dirs.set(w, dir)
  t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, x: AT[0], z: AT[1] }); fresh(w)
  return w
}
function fresh(w: World, has: Have = {}) { const s = w.state; s.activity = { kind: 'idle' }; s.heaps = []; s.carry = {}; s.holding = null; s.body = { ...s.body, food: 90, water: 90, warm: 90, health: 95, wet: 0 }; if (Object.keys(has).length) heap(w, has) }
/** He tries it with what lies beside him, and it is over. */
function attempt(t: TestContext, w: World, action: string, things: string[], more: { on?: string; idea?: string } = {}) { w.state.activity = { kind: 'idle' }; const says = w.making.tries.attempt({ action, things, ...more }); settle(t, w); return says }
const has = (w: World): Have => { const out: Have = {}; for (const g of [w.state.carry, ...w.state.heaps.map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n; return out }
const kinds = (w: World) => w.grown.matters!.matter.file.kinds, byIs = (w: World, is: string) => { const k = w.grown.matters!.matter.byIs(is); assert(k, is); return k }
const view = (w: World): View => ({ now: w.now(), name: 'Bo', state: w.state, cost: null })
/** Neither an id, nor what a kind really is, nor a word of ours. */
const clean = (w: World, says: string) => { assert(!/~[1-9a-z]/.test(says), says); for (const k of kinds(w)) assert(!says.includes(k.is), `${k.is}: ${says}`); assert(!/undefined|NaN/.test(says), says) }

test('off: no file, no word and no answer of it, and "mix" is no act', async t => {
  const w = world(t, ''), g = w.grown
  assert.deepEqual([g.drives, g.matters, g.book, g.earth, g.judge, g.walls([], 1)], [undefined, undefined, undefined, undefined, undefined, undefined])
  heap(w, { clay: 3, stone: 1, leaves: 2 })
  assert.equal(attempt(t, w, 'dry', ['3 clay']), 'It lies in the air. Nothing about it changes.')
  assert.match(attempt(t, w, 'mix', ['1 clay', '1 leaves']), /^You do not know how to "mix"/)
  w.save(); assert(!readdirSync(join(dirOf(w))).some(f => FILES.includes(f)))
  const v = view(w); assert.equal(drawable(v), v)
})

test('two days off, through the real mind: the log says what began, and neither his state nor a request knows of it', async t => {
  const dir = join(newDir(t), 'life'), m = await lives({ dir, policy: POLICIES.homebody(), days: 2, seed: 420, life: 1 })
  assert(m.acts > 50); assert(!readdirSync(dir).some(f => FILES.includes(f)))
  const did = stepsOf(dir).flatMap(s => s.did ?? []); assert(did.some(d => d.begun === true) && did.some(d => d.begun === false))
  assert(stepsOf(dir).every(s => !s.law))
  for (const f of readdirSync(dir).filter(f => f !== 'journal.jsonl' && f.endsWith('.json'))) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /"begun":(true|false)|"ask"|"~/, f)
})

test('clay dries, a stone breaks what is dry, and out of that comes dust: each a kind of its own, one step deeper', t => {
  const w = world(t), laws: Law[] = [], news: Kind[] = []; w.on('law', l => laws.push(l)); w.on('kind', k => news.push(k))
  heap(w, { clay: 4, stone: 2 })
  const dry = attempt(t, w, 'dry', ['4 clay']); clean(w, dry); assert.match(dry, /lighter in colour/)
  const lump = byIs(w, 'dried clay'); assert.deepEqual([lump.depth, has(w)[lump.id]! > 0, has(w).clay], [1, true, undefined])
  assert(w.state.events.some(e => /^Found out that clay can become /.test(e.text)), JSON.stringify(w.state.events.at(-1)))
  // He names no stone: he takes the one that lies beside him, and it stays.
  const hit = attempt(t, w, 'hit', [lump.many]); clean(w, hit)
  const pieces = byIs(w, 'broken dried clay'); assert.equal(pieces.depth, 2); assert.equal(has(w).stone, 2)
  assert(Math.max(...kinds(w).map(k => k.depth)) >= 2); assert.equal(news.length, kinds(w).length); assert(laws.length >= 2)
  // The kinds are on the disk before the world is, so no heap can name one that is lost.
  const kept = (JSON.parse(readFileSync(join(dirOf(w), 'matter.json'), 'utf8')) as { kinds: Kind[] }).kinds.map(k => k.id)
  assert.deepEqual(kept, kinds(w).map(k => k.id))
  for (const e of w.state.events) clean(w, e.text)
  clean(w, w.describe()); clean(w, w.making.tries.look(pieces.one)!.text)
})

test('a word that no act knows works only where a law answers, and washing never takes his things away', t => {
  const w = world(t); heap(w, { clay: 3, leaves: 3, 'woven blanket': 1 })
  const mixed = attempt(t, w, 'mix', ['3 clay', '3 leaves']); clean(w, mixed); assert.doesNotMatch(mixed, /do not know how/); assert(kinds(w).length === 1)
  assert.match(attempt(t, w, 'wash', ['woven blanket']), /do not know how to "wash"/); assert.equal(has(w)['woven blanket'], 1)
})

test('wood that he covers in the fire gets black, and in the open it only feeds the fire', t => {
  const w = world(t); fresh(w, { stick: 10 }); fire(w)
  const before = has(w).charcoal ?? 0, says = attempt(t, w, 'burn', ['10 stick'], { on: 'fire', idea: 'covered with earth' }); clean(w, says)
  assert.match(says, /did not burn away/); assert((has(w).charcoal ?? 0) > before); assert.equal(has(w).stick ?? 0 , 0)
})

test('too little of it is told as a fact, without a number, and it is no open question', t => {
  const w = world(t); fresh(w, { stick: 1 }); fire(w)
  const says = attempt(t, w, 'burn', ['1 stick'], { on: 'fire', idea: 'covered with earth' }); clean(w, says)
  if (/too little/.test(says)) { assert(mayReachHim(says), says); assert.equal(w.grown.book!.open.length, 0) } else assert(!/^You begin/.test(says), says)
})

test('a full table of kinds and a law that throws give the answer of today, and nothing is used up', t => {
  const w = world(t), m = w.grown.matters!.matter; heap(w, { clay: 3 })
  t.mock.method(console, 'error', () => {})
  Object.defineProperty(m, 'room', { get: () => 0, configurable: true })
  assert.equal(attempt(t, w, 'dry', ['3 clay']), 'It lies in the air. Nothing about it changes.'); assert.deepEqual(has(w), { clay: 3 }); assert.equal(kinds(w).length, 0)
  delete (m as { room?: number }).room; assert.equal(m.room, MOST_KINDS)
  t.mock.method(w.grown.book!, 'work', () => { throw new Error('a law that no longer fits') })
  assert.equal(attempt(t, w, 'dry', ['3 clay']), 'It lies in the air. Nothing about it changes.'); assert.deepEqual(has(w), { clay: 3 })
})

test('his own name for a kind holds, it never becomes what the kind is, and a bad name is a normal answer', t => {
  const w = world(t); heap(w, { clay: 4, stone: 1 }); attempt(t, w, 'dry', ['4 clay'])
  const k = byIs(w, 'dried clay')
  assert.match(w.making.name(k.one, 'stone'), /cannot be its name/); assert.equal(byIs(w, 'dried clay').named, undefined)
  assert.match(w.making.name(k.one, 'moonbread'), /"moonbread" now/); assert.equal(stuffIn('moonbread'), k.id)
  assert.equal(byIs(w, 'dried clay').is, 'dried clay'); assert.match(w.describe(), /moonbread/)
  attempt(t, w, 'hit', ['moonbread']); for (const o of [...kinds(w), ...w.grown.book!.open]) assert.doesNotMatch(JSON.stringify('is' in o ? [o.is, o.of] : o), /moonbread/)
  const again = new World(dirOf(w)); t.after(() => again.stop()); assert.equal(stuffIn('moonbread'), k.id)
})

test('what he put together himself is a kind with a mark, and no question and no wall is ever about it', t => {
  const w = world(t); heap(w, { stick: 2, leaves: 2, vine: 1 })
  attempt(t, w, 'tie', ['2 stick', '2 leaves', '1 vine'], { idea: 'a secret moon kite' })
  const [k] = kinds(w); assert(k, 'the kite is small, so it is a kind'); assert.equal(k.law, 'own'); assert.match(k.is, /^own thing of /); assert.doesNotMatch(JSON.stringify(k), /secret|moon|kite/)
  assert.equal(w.grown.question('dry', { [k.id]: 1 }, '', { fire: false, water: false, sun: 1, light: true, wet: false }), undefined)
  assert.doesNotMatch(JSON.stringify(w.grown.book!.open), /secret|own thing/)
})

test('a window gets the words and the look of a new kind, never what it really is, how deep it is or by which law it came, and a window from before gets none of it', t => {
  const w = world(t); heap(w, { clay: 4, stone: 1, leaves: 2 }); attempt(t, w, 'dry', ['4 clay']); const k = byIs(w, 'dried clay')
  assert(JSON.stringify(w.state).includes(k.id))
  for (const v of [drawable(view(w)), outside(view(w)), outside(drawable(view(w)))]) {
    const text = JSON.stringify(v), got = v.kinds![k.id]!; assert(!/dried clay|"(is|law|depth|of|at|fires|dissolves|melts)"/.test(JSON.stringify(v.kinds)) && !text.includes('dried clay') && !text.includes('"ask"'), JSON.stringify(v.kinds))
    assert.deepEqual(Object.keys(v.kinds!), [k.id]); assert.deepEqual([got.one, got.many, got.kg], [k.one, k.many, k.kg]); assert.deepEqual(got.look, shapeOf(k)); assert(text.includes('leaves'))
  }
  assert.equal(drawable(view(w)).state.body, w.state.body); assert.deepEqual(drawable(view(w)).state.dug, {}) // from this a window knows that raw kinds lie there
  for (const v of [older(outside(view(w))), older(drawable(view(w)))]) { const text = JSON.stringify(v); assert(!text.includes('~') && !text.includes('"kinds"') && text.includes('leaves'), text.slice(0, 200)) }
  // Without the flag nothing says it, and a kind that a window was never told about has words and a form too.
  setGrow([]); assert.equal(drawable({ ...view(w), state: { ...w.state, dug: {} } }).state.dug, undefined)
  assert.equal(stuff('~zzz'), undefined, 'in the world it stays unknown'); learn(undefined)
  assert.equal(some(2, '~zzz'), '2 things'); assert(lookOf('~zzz').size > 0); assert(live({ ...w.state, carry: { '~zzz': { n: 2, old: 0, wet: 0 } } }, w.now() + HOUR).carry['~zzz'])
  // Also inside a longer text, where no list of ids looks for it.
  setGrow(['matter', 'laws']); Object.assign(w.state, { carry: {}, heaps: [], play: { last: { float: { how: `${k.id} a bed` } } } })
  for (const v of [drawable(view(w)), outside(view(w))]) { assert(v.kinds?.[k.id], 'the window can say what it is'); assert(!JSON.stringify(older(v)).includes('~')) }
  assert.equal(sayable(`a ${k.id} here`).includes(k.id), false); assert.equal(sayable('about ~zzz'), 'about ~zzz')
})

// ---- the judge, with a client that costs nothing

const GLASS = { happens: true, heat: { least: 0, most: 1 }, hours: 1, sees: 'The two go into each other, and one soft dark lump lies there.', uses: [{ is: 'resin', n: 1 }, { is: 'leaves', n: 1 }], gives: [{ is: 'leaf resin', n: 1, kg: 0.2, shape: 'lump', hue: 'black', props: [{ prop: 'sticky', value: 0.5 }] }] }
function judged(t: TestContext, limit = 10, form: object = GLASS) {
  const dir = newDir(t), w = world(t, 'matter,laws,judge', dir), sent: string[] = [], purse = new Purse(dir, limit, w.now)
  const client = { messages: { create: async (p: unknown) => { sent.push(JSON.stringify(p)); return { content: [{ type: 'text', text: JSON.stringify(form) }], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 300 } } } } }
  w.judged((book, matter) => new Judge({ client: client as never, purse, model: 'claude-sonnet-5-6', book, matter, now: w.now, day: () => 'today' }))
  return { w, sent, purse }
}
const wait = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }

test('the judge answers while he works, he sees it at the end, and the next time the law is there', async t => {
  const { w, sent, purse } = judged(t); heap(w, { resin: 4, leaves: 4 })
  w.state.activity = { kind: 'idle' }; const says = w.making.tries.attempt({ action: 'rub', things: ['2 resin', '2 leaves'], idea: 'my secret glue' })
  assert.equal(says, BEGUN); assert.match(JSON.stringify(w.state.activity), /"ask"/); assert(!JSON.stringify(drawable(view(w))).includes('"ask"'))
  await wait(); settle(t, w)
  assert.equal(sent.length, 1); assert.doesNotMatch(sent[0]!, /secret|glue/); assert(purse.today > 0)
  const law = w.grown.book!.all.find(l => l.source === 'judge'); assert(law, JSON.stringify(w.grown.book!.open))
  assert.match(w.state.news.join(' '), /You have /); clean(w, w.state.news.join(' ')); assert(kinds(w).length === 1)
  const n = has(w).resin!; assert(n < 4)
  const again = attempt(t, w, 'rub', ['1 resin', '1 leaves']); await wait(); assert.notEqual(again, BEGUN); assert.equal(sent.length, 1, 'nobody is asked twice')
})

test('with no money he gets the answer of today, and one open question stays', t => {
  const { w, sent } = judged(t, 0.0001); heap(w, { resin: 4, leaves: 4 })
  const says = attempt(t, w, 'rub', ['2 resin', '2 leaves']); assert.notEqual(says, BEGUN); assert(says.length > 10)
  assert.equal(sent.length, 0); assert.deepEqual([w.grown.book!.open.length, w.grown.book!.open[0]!.why], [1, 'no money']); assert.deepEqual(has(w), { resin: 4, leaves: 4 })
})

test('the flag of the judge is off: nothing is sent, also when somebody made a judge', async t => {
  const w = world(t, 'matter,laws'); let made = 0; w.judged(() => { made++; throw new Error('no') }); heap(w, { resin: 4, leaves: 4 })
  attempt(t, w, 'rub', ['2 resin', '2 leaves']); await wait(); assert.equal(made, 0); assert.equal(w.grown.book!.open[0]!.why, 'no answer')
})

/** What he hears without any judge. */
const today = (t: TestContext) => { const w = world(t, 'matter,laws'); heap(w, { resin: 4, leaves: 4 }); const says = attempt(t, w, 'rub', ['2 resin', '2 leaves']); w.stop(); t.mock.timers.reset(); return says }
test('an answer that can be no law is refused: he hears what he hears today, nothing is gone, and nobody asks it again', async t => {
  t.mock.method(console, 'error', () => {}); const says = today(t)
  const { w, sent } = judged(t, 10, { ...GLASS, gives: [{ ...GLASS.gives[0], is: 'old knife' }] }); heap(w, { resin: 4, leaves: 4 })
  w.state.activity = { kind: 'idle' }; assert.equal(w.making.tries.attempt({ action: 'rub', things: ['2 resin', '2 leaves'] }), BEGUN); await wait(); settle(t, w)
  assert.deepEqual([sent.length, w.grown.book!.open[0]?.why, w.grown.book!.all.some(l => l.source === 'judge'), kinds(w).length], [1, 'refused', false, 0])
  assert.deepEqual(has(w), { resin: 4, leaves: 4 }); assert(w.state.news.includes(says), w.state.news.join(' '))
  assert.equal(attempt(t, w, 'rub', ['2 resin', '2 leaves']), says); await wait(); assert.equal(sent.length, 1)
})
test('an answer "nothing" does not hide what he hears today, not at the end of the work and not later', async t => {
  const says = today(t), { w, sent } = judged(t, 10, { ...GLASS, happens: false, sees: 'Nothing comes of it.', uses: [], gives: [] }); heap(w, { resin: 4, leaves: 4 })
  assert.equal(attempt(t, w, 'rub', ['2 resin', '2 leaves']), BEGUN); await wait(); settle(t, w)
  w.state.activity = { kind: 'idle' }; assert.equal(attempt(t, w, 'rub', ['2 resin', '2 leaves']), says); await wait(); assert.equal(sent.length, 1); assert.deepEqual(has(w), { resin: 4, leaves: 4 })
})
test('nobody asks how sticks stand or lie, but a new mix of stuff is a question', async t => {
  const { w, sent } = judged(t), no: [string, string[], string][] = [['lean', ['5 sticks'], 'a wall beside the bed'], ['tie', ['4 sticks', '2 vines'], 'a frame that holds the leaves'], ['weave', ['5 sticks', '1 fern'], 'close the side of the bed'], ['stack', ['5 stones'], 'stones along the bed'], ['spread', ['4 leaves', '3 stones'], 'a bed'], ['dig', ['1 stone'], ''], ['press', ['4 sticks'], '']]
  for (const [action, things, idea] of no) { fresh(w, { stick: 6, vine: 4, fern: 4, stone: 6, leaves: 6 }); attempt(t, w, action, things, { idea }); await wait(); assert.equal(sent.length, 0, `${action} ${idea}`) }
  assert.deepEqual(w.grown.book!.open, []); fresh(w, { resin: 4, leaves: 4 }); attempt(t, w, 'rub', ['2 resin', '2 leaves']); await wait(); assert.equal(sent.length, 1)
})
test('new stuff that is light makes less than the form says, and never more than went in', t => {
  const w = world(t), light = w.grown.matters!.matter.add({ is: 'light clay', shape: 'lump', depth: 1, of: ['clay'], kg: 0.05, wet: 0.6, soft: 0.9, sticky: 0.6 }, w.now())!
  fresh(w, { [light.id]: 3 }); const says = attempt(t, w, 'press', [`3 ${light.many}`], { idea: 'a pot' }); clean(w, says)
  assert.equal(has(w)['soft pot'], undefined, says); assert.equal(has(w)[light.id], 3)
  const sum = (h: Have) => Object.entries(h).reduce((a, [k, n]) => a + STUFF[k]!.kg * n, 0), wood = w.grown.matters!.matter.add({ is: 'light log', shape: 'rod', depth: 1, of: ['log'], kg: 1.2, long: 1, stiff: 1, burns: 0.5, fuel: 1.3, flat: 0.3, heavy: 1 }, w.now())!
  fresh(w, { [wood.id]: 1, 'stone axe': 1 }); const was = sum(has(w)); let one = ''
  for (let i = 0; i < 12 && !has(w).board; i++) { fresh(w, { [wood.id]: 1, 'stone axe': 1 }); one = attempt(t, w, 'cut', [`1 ${wood.many}`, '1 stone axe'], { idea: 'boards' }) }
  assert.equal(has(w).board, 1, one); assert(sum(has(w)) <= was)
  fresh(w, { clay: 3 }); attempt(t, w, 'press', ['3 clay'], { idea: 'a pot' }); assert.equal(has(w)['soft pot'], 1, 'old stuff is as it was')
})
test('he goes back to an hour before: a late answer changes nothing there, and the money of today stays spent', async t => {
  const dir = newDir(t), w = world(t, 'matter,laws,judge', dir), purse = new Purse(dir, 10, w.now); let answer = (_: object) => {}
  const client = { messages: { create: () => new Promise<object>(r => { answer = r }) } }
  w.judged((book, matter) => new Judge({ client: client as never, purse, model: 'claude-sonnet-5-6', book, matter, now: w.now, day: () => '2027-04-01' }))
  heap(w, { resin: 4, leaves: 4, clay: 4 }); attempt(t, w, 'dry', ['4 clay']); w.save()
  const laws = join(dir, 'laws.json'), before = existsSync(laws) ? readFileSync(laws, 'utf8') : undefined, old = w.grown.book!
  w.state.activity = { kind: 'idle' }; assert.equal(w.making.tries.attempt({ action: 'rub', things: ['2 resin', '2 leaves'] }), BEGUN); await wait(); const { spent, asked } = old.today; assert(spent > 0)
  if (before === undefined) rmSync(laws, { force: true }); else writeFileSync(laws, before)
  w.again(); const text = readFileSync(laws, 'utf8'), now = w.grown.book!; assert.notEqual(now, old); assert.deepEqual([now.today.spent, now.today.asked], [spent, asked])
  answer({ content: [{ type: 'text', text: JSON.stringify(GLASS) }], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 300 } }); await wait()
  assert(old.all.some(l => l.source === 'judge'), 'the answer came'); old.save(); w.save()
  assert.equal(readFileSync(laws, 'utf8'), text); assert(!now.all.some(l => l.source === 'judge')); assert.equal(typeof STUFF[byIs(w, 'dried clay').id]?.one, 'string')
})

// ---- his drive

test('two streams of one name are two joys, a new name is none, and his fun moves', t => {
  const w = world(t, 'drive'), d = w.grown.drives!; w.state.fun = { at: w.now(), level: 30 }
  assert.equal(doing({ kind: 'try', act: 'hit' } as never), 'hit')
  const joy = (id: string) => d.enjoy(id, 25, w.now(), 'walk'); assert.equal(joy('l1'), 25); assert.equal(joy('l2'), 25); assert.equal(joy('l1'), 0)
})

test('what he knows well lifts his mood as much as when it was new, and his fun hardly at all', t => {
  const w = world(t, 'drive'), s = w.state, item = s.items[0]!, gain = () => { Object.assign(item, { x: w.state.x, z: w.state.z }); w.state.mood = { at: w.now(), level: 40 }; w.state.fun = { at: w.now(), level: 40 }; w.state.holding = null; w.pickUp(item.name); return [w.state.mood.level - 40, w.state.fun.level - 40] as const }
  const first = gain(); for (let i = 0; i < 20; i++) { t.mock.timers.tick(6 * HOUR); w.state.activity = { kind: 'idle' }; gain() }
  t.mock.timers.tick(6 * HOUR); w.state.activity = { kind: 'idle' }; const last = gain()
  assert.equal(first[0], COMFORT); assert(Math.abs(last[0] - COMFORT) < 0.01, `${last}`); assert(last[1] < first[1] / 4, `${first} ${last}`)
})

test('his drive was off for 17 days: nobody tells him that his days were alike, until it knows them again', t => {
  const w = world(t, 'drive'), start = w.now(); let d = w.grown.drives!
  for (let h = 0; h < 80; h++) d.enjoy('the same stone', 20, start + h * HOUR)
  const last = start + 79 * HOUR; assert.match(d.tell(5, last).join(' '), /new|bored|hour|round you/, 'and here he does hear it')
  d.told(); d.save(); const on = last + 17 * DAY; d = new Drives(dirOf(w)); assert.deepEqual(d.tell(5, on), []); d.enjoy('the same stone', 20, on)
  for (let h = 1; h < 47; h++) { d.enjoy('the same stone', 20, on + h * HOUR); assert.deepEqual(d.tell(5, on + h * HOUR), []) }
  for (let h = 47; h < 60; h++) d.enjoy('the same stone', 20, on + h * HOUR)
  assert.equal(d.tell(5, on + 60 * HOUR).length, 1)
})

// ---- numbers for the workshop, and the way over from version 5

test('GET /walls is there only with its flag, and it has no word of his', async t => {
  t.mock.timers.reset()
  const parts = (w: World, on: boolean) => ({ world: w, journal: new Journal(dirOf(w)), purse: undefined, safe: {} as never, dir: dirOf(w), mind: () => undefined, windows: () => 0, walls: () => (on ? w.grown.walls(w.making.tries.own.list.all, 1) : undefined) })
  for (const [grow, status] of [['matter,laws,walls', 200], ['', 404]] as const) {
    const w = world(t, grow); heap(w, { resin: 2, leaves: 2 }); if (status === 200) attempt(t, w, 'rub', ['2 resin', '2 leaves'], { idea: 'a secret glue' }); t.mock.timers.reset()
    const server = openMetrics(parts(w, true)).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r))
    const r = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/walls`), text = await r.text(); server.close(); server.closeAllConnections()
    assert.equal(r.status, status); if (status === 200) { assert.match(text, /resin/); assert.doesNotMatch(text, /secret|glue/) }
  }
})

test('the steps after version 5: that life comes over as it was, with a copy kept', t => {
  const dir = join(newDir(t), 'life'), world = join(dir, 'world.json'); cpSync(join(import.meta.dirname, 'saves', 'v5'), dir, { recursive: true })
  const get = () => JSON.parse(readFileSync(world, 'utf8')) as Record<string, unknown>, was = get(), files = readdirSync(dir)
  assert.deepEqual([was.version, STEPS.length], [5, VERSION])
  upgrade(dir, keepBefore); const { version, ...now } = get(), { version: before, ...then } = was
  assert.equal(version, VERSION); assert.equal(before, 5); assert.deepEqual(now, then); assert.equal(list(dir).filter(e => e.why === 'before-upgrade').length, 1)
  assert.deepEqual(readdirSync(dir).filter(f => f !== 'revisions'), files.filter(f => f !== 'revisions')); void same
  // This program with a life from a later one. What the old program does with the version of today is tried by tools/golden.ts, see golden.test.ts.
  writeFileSync(world, JSON.stringify({ ...now, version: VERSION + 1 })); const text = readFileSync(world, 'utf8')
  assert.throws(() => upgrade(dir, keepBefore), new RegExp(`version ${VERSION + 1}, and this program knows only up to version ${VERSION}\\b`)); assert.equal(readFileSync(world, 'utf8'), text); assert(existsSync(world))
})

test('five days of a finder, through the real mind: no fault, and no request has an id, a hidden name or a word of ours', async t => {
  const dir = join(newDir(t), 'life'), asked: string[] = [], seek = POLICIES.finder(), m = await lives({ dir, seed: 420, life: 4, days: 5, grow: ['drive', 'matter', 'laws'], policy: (w, c, n) => {
    asked.push(w.describe())
    // What he finds by himself changes with each small thing in his days. So he also gets clay, and dries it until a law has made a kind of it.
    if (n % 20 === 0 && !w.grown.matters!.matter.byIs('dried clay')) { w.state.carry = { ...w.state.carry, clay: { n: 4, old: 0, wet: 0 } }; return [{ name: 'try', input: { action: 'dry', things: ['4 clay'] } }] }
    return seek(w, c, n)
  } })
  assert(m.tries > 50 && m.laws > 0, JSON.stringify(m)); assert(m.request.mean < 8255 * 1.1)
  const all = (JSON.parse(readFileSync(join(dir, 'matter.json'), 'utf8')) as { kinds: Kind[] }).kinds; assert(all.some(k => k.depth === 1) && all.filter(k => !k.depth).length >= 2, 'a kind that a law made, and raw ones that he saw')
  const heard = [...asked, ...stepsOf(dir).flatMap(s => [s.text ?? '', ...(s.did ?? []).map(d => d.result ?? '')])].filter(o => o !== 'A law answered a try')
  for (const o of heard) { assert(!/~[1-9a-z]/.test(o), o.slice(0, 300)); for (const k of all) assert(k.is === 'ash' || !!STUFF[k.is] || !new RegExp(`\\b${k.is}\\b`).test(o), `${k.is}: ${o.slice(0, 300)}`) } // ash: his world had this word for a cold fire before
  for (const s of stepsOf(dir).flatMap(s => (s.did ?? []).flatMap(d => d.result ?? []))) assert(!BANNED.test(s.replace(/"[^"]*"/g, '')), s)
})

test('the hand takes, moves and gives back a heap of new kinds, and the record of the past knows them by their words', t => {
  const w = world(t); heap(w, { clay: 4, leaves: 1 }); attempt(t, w, 'dry', ['4 clay']); const k = byIs(w, 'dried clay')
  const h = w.state.heaps.find(h => h.has[k.id]) ?? (() => { const o = { id: 'hx', x: w.state.x + 1.2, z: w.state.z, has: { [k.id]: { n: 3, old: 0, wet: 0 } } }; w.state.heaps = [...w.state.heaps, o]; return o })()
  const hand = new Hand({ world: w, journal: new Journal(dirOf(w)), dir: dirOf(w) }), says = (o: object) => JSON.stringify(o)
  const shown = hand.show(`heaps:${h.id}`)!; clean(w, says(shown)); assert.match(says(shown), new RegExp(k.many.split(' ').at(-1)!))
  Object.assign(w.state, { x: h.x + 40, activity: { kind: 'idle' } }) // he is somewhere else
  for (const act of [{ act: 'move', of: `heaps:${h.id}`, x: h.x + 0.8, z: h.z }, { act: 'take', of: `heaps:${h.id}` }, { act: 'back', what: h.id, x: h.x, z: h.z }]) { const r = hand.act(act as never); clean(w, says(r)); assert('done' in r, says(r)) }
  assert.deepEqual(w.state.heaps.find(o => o.id === h.id)!.has, h.has)
  // A window from the outside learns only these words, and its own table then has nothing hidden.
  const got = { [k.id]: kindLook(k) }, was = STUFF[k.id]!; learn(got); assert.equal(stuff(k.id).one, k.one); assert(!('is' in stuff(k.id))); assert.deepEqual(lookOf(k.id), shapeOf(k)); learn({ [k.id]: was as never })
})
