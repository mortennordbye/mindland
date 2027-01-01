/** What goes badly for him again and again: it bothers him, his dream may make a wish of it, and then he sees if it became better. See src/server/troubles.ts. */
import { SEED } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import type { Came } from '../src/server/interests.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { outcome, slowly, type Troubles } from '../src/server/troubles.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { BANNED, setGrow, type Grow } from '../src/shared/grow.ts'

assert(SEED)
const BORN = Date.UTC(2027, 5, 1), MORNING = BORN + 5 * DAY + until(8, BORN), ALL = () => true
const OFF: Grow[] = ['drive', 'needs', 'pace', 'hangs', 'learns', 'lore', 'sense', 'wise', 'turns', 'interest'], ON: Grow[] = [...OFF, 'better', 'swift']
const ADVICE = /\b(should|must|need to|have to|you could|try to|why not|maybe|perhaps)\b|\d|\?/i
const act = (name: string, input: Record<string, unknown>, result: string, news: string[] = []): Came => ({ name, input, result, news, failed: false })
const COLD = act('try', { action: 'hit', things: ['1 stone'], on: '2 bunches of long grass', idea: 'a fire' }, 'A red point glows, and goes out again.', ['Tried to make a fire. It did not work']), WARM = act('try', { action: 'hit' }, 'A flame comes up.', ['Made a fire'])
const NO_STICKS = act('gather', { what: 'sticks' }, 'There are no sticks within reach. The nearest that you have seen are far away, to your left.'), OWN = new Set(['stick']), STICKS = act('gather', { what: '3 sticks' }, 'You have 3 sticks now.')

function life(t: TestContext, grow = ON) {
  setGrow(grow); const dir = mkdtempSync(join(tmpdir(), 'ai-trouble-')); let at = MORNING; const open = () => { const w = new World(dir, () => at, { now: () => at, after: () => () => {}, wait: () => Promise.resolve() }); w.mortal = false; return w }, w = open()
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, heaps: [], carry: {}, news: [], events: [] })
  const well = () => { Object.assign(w.state.body, { at, food: 95, water: 95, warm: 80, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(w.state, { relieved: at, washed: at, drank: at, woke: at - HOUR, waits: null, activity: { kind: 'idle' } }) }; well()
  const part = () => w.grown.part<Troubles>('better')!, go = (h: number) => { at += h * HOUR; well() }, does = (c: Came, h = 0.5) => { part().begins(); part().came(c); go(h) }, hears = () => { const o = part().passing(); o?.came(); return o?.text }
  return { w, dir, part, go, does, hears, well, now: () => at }
}

test('off, there is no such part and no file', t => { const a = life(t, OFF); assert.equal(a.w.grown.part('better'), undefined); a.w.save(); assert(!existsSync(join(a.dir, 'troubles.json'))) })

test('what an act says about a trouble: never food, never words that the world did not understand', () => {
  const of = (...c: Parameters<typeof act>) => outcome(act(...c))
  assert.deepEqual(outcome(COLD), { key: 'fire:', ok: false }); assert.deepEqual(outcome(WARM), { key: 'fire:', ok: true }); assert.deepEqual(outcome(NO_STICKS), { key: 'far:stick', ok: false }); assert.deepEqual(outcome(STICKS, OWN), { key: 'far:stick', ok: true }); assert.equal(outcome(STICKS), undefined, 'at the trees there are always sticks')
  assert.deepEqual(of('gather', { what: 'long grass' }, 'There is no loose long grass within reach.'), { key: 'far:grass', ok: false }); assert.equal(of('gather', { what: 'sticks' }, 'You walked to the sticks. You have 3 sticks now.'), undefined, 'he went for it: neither')
  // It must be true that there was none near him.
  for (const says of ['There are no loose sticks within reach. The sticks here are in the row of leaning sticks.', 'There are no sticks here now. You hold 5 sticks.', 'There are no sticks within reach. The nearest that you have seen are a few steps away, to your right.']) assert.equal(of('gather', { what: 'sticks' }, says), undefined, says)
  assert.equal(of('gather', { what: 'sticks, stones' }, 'There are no stones within reach. You have 3 sticks now.'), undefined)
  assert.deepEqual(of('put_down', { what: 'roots', on: 'my rack' }, 'The roots do not hang there. They fall down at once, and you take them up again.'), { key: 'off:rack', ok: false }); assert.deepEqual(of('put_down', { what: '1 grass, 1 stick', on: 'drying rack' }, '1 bunch of long grass hangs on the drying rack now. The stick does not hang there. It falls down at once, and you take it up again.'), { key: 'off:drying rack', ok: false })
  for (const what of ['roots', 'herbs', 'fish']) assert.equal(of('gather', { what }, `There are no ${what} within reach.`), undefined, what)
  assert.deepEqual(of('put_down', { what: '3 roots', on: 'stiff tray' }, 'It does not stay on the stiff tray. 3 roots lie on the ground beside you now.'), { key: 'off:stiff tray', ok: false }); assert.deepEqual(of('put_down', { what: '3 roots', on: 'stiff tray' }, '3 roots lie on the stiff tray now.'), { key: 'off:stiff tray', ok: true })
  assert.deepEqual(of('put_down', { what: '2 poles', on: 'row' }, 'It slides down from the row of leaning sticks. 2 poles lie on the ground beside you now.'), { key: 'off:row of leaning sticks', ok: false })
  assert.equal(of('put_down', { what: 'whistle', on: 'mailbox' }, 'You cannot put things on "mailbox".'), undefined); assert.equal(of('look_at', { target: 'red cap' }, 'The red cap is too far away to see it well.'), undefined)
})

test('once is nothing; when it comes back he hears it as a fact, with what was so each time, and not again and again', t => {
  const a = life(t), wet = () => { a.w.state.carry = { grass: { n: 2, old: 0, wet: 0.8 } } as never }
  wet(); a.does(COLD); assert.equal(a.hears(), undefined); wet(); a.does(COLD, 0.2); a.does(COLD, 20); assert.equal(a.hears(), undefined, 'the same hour is one time')
  wet(); a.does(COLD); const says = a.hears()!; assert.match(says, /^The fire did not come\. It was so more than once in these days\. Each time the long grass near you was wet\.$/); assert.doesNotMatch(says, ADVICE); assert.doesNotMatch(says, BANNED)
  a.go(4); wet(); a.does(COLD); assert.equal(a.hears(), undefined, 'not twice in one day'); a.go(24); wet(); a.does(COLD); assert.match(a.hears()!, /again and again/)
  a.w.state.body.fear = 60; assert.equal(a.part().passing(), undefined)
})
test('what is over is not told: the fire burns after all, or it was hours ago; and wet wood is no reason for no wood', t => {
  const a = life(t); a.does(COLD, 24); a.does(COLD, 0.1); a.does(WARM, 0.1); assert.equal(a.hears(), undefined)
  const b = life(t); b.does(COLD, 24); b.does(COLD, 3); assert.equal(b.hears(), undefined)
  const c = life(t), wet = () => { c.w.state.carry = { stick: { n: 2, old: 0, wet: 0.8 } } as never }; wet(); c.does(NO_STICKS, 24); wet(); c.does(NO_STICKS, 0.1); assert.equal(c.hears(), 'You wanted sticks, and there were none near you. It was so more than once in these days.')
})
test('what goes well most times does not bother him, and a trouble of long ago is over', t => {
  const a = life(t); a.does(COLD, 24); a.does(COLD, 3); for (let i = 0; i < 6; i++) a.does(WARM, 3); assert.deepEqual(a.part().forNight(), [])
  const b = life(t); b.does(NO_STICKS, 24); b.does(NO_STICKS, 3); assert.equal(b.part().forNight().length, 1); b.go(6 * 24); assert.deepEqual(b.part().forNight(), [])
})
test('what wakes him: the cold more than once bothers him, and hunger is not one of these', t => {
  const a = life(t), p = a.part(), wakes = (by: string) => { p.pulse(a.w.state, a.now(), by); a.go(24) }
  wakes('Woke up'); assert.deepEqual(p.all, {}); for (let i = 0; i < 2; i++) { wakes('Woke up from the cold'); wakes('Woke up from the hunger') } assert.deepEqual(p.forNight().map(o => o.text), ['The cold woke you. It was so more than once in these days.'])
  const sleeps = (h: number) => { p.pulse({ ...a.w.state, activity: { kind: 'sleep', start: a.now(), until: a.now() + h * HOUR } } as never, a.now()); a.go(h); p.pulse(a.w.state, a.now(), 'Woke up') }; const n = () => p.all['night:cold']!.times.length, was = n(); sleeps(3); assert.equal(n(), was, 'a nap by day')
  a.go(11); sleeps(0.1); assert.equal(n(), was, 'some minutes in the night')
  sleeps(7); assert.equal(n(), was + 1, 'a whole night')
})

const bad = (a: ReturnType<typeof life>) => { for (let i = 0; i < 3; i++) a.does(NO_STICKS, 24) }
test('a wish of the night for it is compared from the first work on it: better lifts him once, and as before bothers him again', t => {
  const a = life(t), p = a.part(); bad(a); const IDEA = 'Sticks lie dry under my roof'
  assert.equal(p.fits('far:reed', IDEA, ALL), undefined); assert.equal(p.fits('far:stick', IDEA, () => false), undefined); p.wants('far:stick', 7, p.fits('far:stick', IDEA, ALL)!); assert.deepEqual(p.forNight(), [], 'he does something about it'); assert.match(p.working()[0]!, /have not worked on it yet/)
  const store = () => { a.w.state.heaps = [{ id: 'h1', x: a.w.state.x, z: a.w.state.z, has: { stick: { n: 9, old: 0, wet: 0 } } }] as never }; a.does(STICKS); a.does(STICKS); assert.equal(a.part().all['far:stick']!.times.length, 3); store(); a.does(STICKS); a.does(STICKS); assert.equal(a.hears(), undefined, 'he has done nothing for it, so nothing is said'); p.worked(8); p.worked(7); a.go(1); a.does(STICKS); assert.equal(a.hears(), undefined); let joy = 0; const { enjoy } = a.w.grown.drives!; a.w.grown.drives!.enjoy = (...o) => { if (/^better /.test(o[0])) joy++; return enjoy.apply(a.w.grown.drives, o) }
  a.does(STICKS); assert.equal(a.hears(), 'You wanted this: Sticks lie dry under my roof. Since you worked on it, what you laid down gave you sticks when you wanted some, each time. Before that it went badly more than once.'); assert.equal(joy, 1); assert.equal(a.hears(), undefined)
  const b = life(t), q = b.part(); bad(b); q.wants('far:stick', 7, IDEA); q.worked(7); b.go(1); bad(b); assert.match(b.hears()!, /You worked on it, and it is as before\./); assert.match(q.forNight()[0]!.text, /You worked on this already, and it was as before: Sticks lie dry under my roof\./); assert.equal(q.fits('far:stick', IDEA, ALL), undefined, 'not the same idea once more'); assert(q.fits('far:stick', 'A box for the wood stands at my door', ALL))
  const c = life(t), r = c.part(); bad(c); r.wants('far:stick', 7, IDEA); r.ended(7, false); assert.equal(r.forNight().length, 1, 'he let it go'); assert.doesNotMatch(r.forNight()[0]!.text, /worked on this/); r.wants('far:stick', 9, IDEA); r.tidy(new Set([9])); assert.equal(r.forNight().length, 0); r.tidy(new Set()); assert.equal(r.forNight().length, 1, 'the wish is gone')
})

test('the night reads what bothers him, makes a wish with steps of it, and it comes to the front; by day he hears it in the place of his plan', async t => {
  const a = life(t), { w, dir } = a, sent: Anthropic.MessageCreateParamsNonStreaming[] = [], memory = new Memory(dir), journal = new Journal(dir), food = memory.wishes.add('To have food for many days', '', a.now(), BORN)!
  memory.wishes.plan(food, [{ text: 'Dry the herbs' }], true, a.now()); let answer: object = {}
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); return { content: [{ type: 'text', text: p.output_config?.format ? JSON.stringify({ dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [], ...answer }) : 'Hm.' }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as never } } }
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1, a.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal }), text = (p = sent.at(-1)!) => { const c = p.messages.at(-1)!.content; return typeof c === 'string' ? c : c.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  const night = async (d: object) => { answer = d; w.state.activity = { kind: 'sleep', start: a.now(), until: a.now() + 8 * HOUR } as never; w.state.events.push({ at: a.now(), text: 'Fell asleep' }); await mind.dream(); a.go(24) }
  await night({ change: { key: 'the fire', why: 'x', wish: 'Sticks', steps: [] } }); assert.doesNotMatch(text() + JSON.stringify(sent.at(-1)!.output_config), /What bothers you|"change"/); assert.equal(memory.wishes.open.length, 1, 'nothing bothers him, so there is none')
  bad(a); a.does(NO_STICKS, 0.1); await mind.think(); await mind.think(); assert(sent.slice(-2).some(p => /\nYou wanted sticks, and there were none near you\. It was so again and again in these days\.$/.test(text(p))), text())
  a.go(14 - (((a.now() - BORN) / HOUR) % 1)); await night({ change: { key: 'no sticks near you', why: 'I always take the last ones.', wish: 'Sticks near me at home, so there are some when I want them', steps: ['Gather sticks and lay them at home'] } })
  const p = sent.findLast(p => p.output_config?.format)!; assert.match(text(p), /What bothers you, because it comes again:\nno sticks near you: You wanted sticks/); assert.match(JSON.stringify(p.output_config!.format), /"change"/)
  const w_ = memory.wishes.open.find(o => /Sticks near me/.test(o.text))!; assert(w_, JSON.stringify(memory.wishes.open)); assert.equal(w_.plan!.length, 1); assert.equal(memory.wishes.working, w_); assert.equal(a.part().all['far:stick']!.change!.wish, w_.id)
})

test('his save: off and on again, a broken file, a clock that stood', t => {
  const a = life(t); bad(a); a.part().wants('far:stick', 7, 'Sticks'); a.w.save(); const file = join(a.dir, 'troubles.json'), kept = readFileSync(file, 'utf8')
  const again = (grow: Grow[]) => { setGrow(grow); const w = new World(a.dir, a.now); t.after(() => w.stop()); return w.grown.part<Troubles>('better') }
  assert.equal(again(OFF), undefined); assert.equal(readFileSync(file, 'utf8'), kept); const p = again(ON)!; assert.equal(p.all['far:stick']!.times.length, 3); const was = p.all['far:stick']!.times[0]!.at; p.held(DAY); assert.equal(p.all['far:stick']!.times[0]!.at, was + DAY); assert.equal(p.all['far:stick']!.change!.before.bad, 3)
  a.w.save(); for (const broken of ['{', '[]', 'null', '{"v":2}', '{"v":1,"all":{"fire:":{"times":[{"at":"x"}]},"far:stick":null},"told":"x"}']) { writeFileSync(file, broken); const q = again(ON)!; assert.deepEqual(q.all, {}, broken); assert.deepEqual(q.forNight(), []); assert.equal(q.passing(), undefined) }
})

test('slow work: digging and thick wood with bare paws bother him, a good tool ends it, and thin stuff is no trouble', t => {
  const a = life(t), s = a.w.state, p = a.part()
  const works = (what: string, mix: object, carry: object, h = 24) => { Object.assign(s, { carry, built: [{ id: 'b1', what, name: what, x: s.x, z: s.z, turn: 0, work: 2, left: 1, wear: 0, mix, held: undefined }], activity: { kind: 'work', id: 'b1', act: 'dig', rate: 1, start: a.now(), until: a.now() + 2 * HOUR } }); const go = (at: number) => p.pulse(s, a.now() + at); go(HOUR / 10); const early = JSON.stringify(p.all); go(HOUR / 5); go(HOUR); const says = p.passing(); a.go(h); return { early, says } }
  const POST = { post: { of: 'pole', has: 1 } }, ROOF = { rafters: { of: 'log', has: 4 } }
  assert.equal(works('post', POST, {}).early, '{}', 'too early to know'); assert.equal(works('post', POST, {}).says?.text, 'You dug with your bare paws, and it went slowly. It was so more than once in these days.')
  assert.equal(p.all['slow:dig']!.times.length, 2, 'one work counts once'); works('beams', ROOF, {}); works('beams', ROOF, {}); assert.deepEqual(p.forNight().map(o => o.name).sort(), ['digging with your bare paws', 'thick wood in your bare paws'])
  p.wants('slow:dig', 7, 'To have something hard that opens the earth'); p.worked(7); a.go(1); const tool = { 'digging stick': { n: 1, old: 0, wet: 0 } }; works('post', POST, tool, 3); const { says } = works('post', POST, tool, 3)
  assert.equal(says?.text ?? p.passing()?.text, 'You wanted this: To have something hard that opens the earth. Since you worked on it, your digging went fast each time. Before that it went badly more than once.')
  const n = Object.keys(p.all).length; works('mat of long grass', {}, {}); assert.equal(Object.keys(p.all).length, n)
  Object.assign(s, { built: [], carry: {}, activity: { kind: 'try', act: 'dig', start: a.now(), until: a.now() + HOUR, then: { earth: { id: 'e1', how: 'dig', x: 0, z: 0, n: 5, did: 0, from: 0, to: 1, edge: 1 } } } }); assert.deepEqual(slowly(s, a.now()), { key: 'slow:dig', ok: false }); setGrow(OFF); assert.equal(slowly(s, a.now()), undefined, 'without tools that help, slow work is only work')
})

test('what does not stay on a part of his house is no trouble that comes again, and an older one goes when the file loads', t => {
  const of = (on: string, result: string) => outcome(act('put_down', { what: 'grass', on }, result))
  assert.equal(of('left half of the roof', 'It slides down from the left half of the roof. 3 bunches of long grass lie on the floor beside you now.'), undefined)
  assert.equal(of('beams', 'It does not stay on the beams on the posts. 1 rope lies on the floor beside you now.'), undefined)
  const a = life(t), times = [0, 1, 2].map(d => ({ at: a.now() - d * DAY, ok: false, so: [] }))
  writeFileSync(join(a.dir, 'troubles.json'), JSON.stringify({ v: 1, all: { 'off:left half of the roof': { times }, 'off:stiff tray': { times } }, told: 0 }))
  const w = new World(a.dir, a.now, { now: a.now, after: () => () => {}, wait: () => Promise.resolve() }); assert.deepEqual(Object.keys(w.grown.part<Troubles>('better')!.all), ['off:stiff tray']); w.stop()
})
