/** His needs, what he depends on, his routines and his pace together: the real world and his mind with a made-up answer, hour by hour. */
import { LAND, shelter, spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { REST } from '../src/server/pace.ts'
import { faults } from '../src/server/faults.ts'
import { World } from '../src/server/world.ts'
import { EDGES_OF_FEAR, step, type Body } from '../src/shared/body.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { BANNED, setGrow } from '../src/shared/grow.ts'
import { blocked, connected, waterNear, type Pt } from '../src/shared/land.ts'
import { outOf, standOf, type Built } from '../src/shared/made.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { EDGES, FEARS, STRAYS } from '../src/shared/need.ts'
import { NIGHT_WORDS } from '../src/shared/nights.ts'
import { awakeHours, needs } from '../src/shared/state.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { Virtual } from '../tools/virtual.ts'

const BORN = Date.UTC(2027, 5, 1)
let EVENING = BORN + 3 * DAY + until(18, BORN)
while ([1, 2, 3, 4].some(d => [4, 5, 6, 7, 8, 9].some(h => rainAt(EVENING - 18 * HOUR + d * DAY + h * HOUR, { born: BORN }) > 0))) EVENING += DAY // his mornings are dry
/** Shallow water where no fish live, so what he takes is from his trap. */
const POOL: Pt = (() => { for (let r = 12; r < 60; r++) for (let a = 0; a < 6.28; a += 0.15) { const p = waterNear(LAND.at[0] + Math.cos(a) * r, LAND.at[1] + Math.sin(a) * r, 1), at = p && standOf({ what: 'fish trap', x: p[0], z: p[1], turn: 0 } as Built); if (p && Math.hypot(at![0] - p[0], at![1] - p[1]) < 1.4 && !blocked(...at!) && connected(LAND.at, at!) && !sourcesNear(at!, 3).length) return p } throw new Error('no water') })()

type Call = { name: string; input: Record<string, unknown> }
const call = (name: string, input: Record<string, unknown> = {}): Call => ({ name, input })
type Night = { dream?: string; stays?: string[]; wishes?: object[] }
type Scene = { at: number; day: number; hour: number; text: string; lines: string[]; quiet: boolean; step: number; food: number; tools: string[] }

function life(t: TestContext, o: { grow?: string[]; at?: number; dir?: string; gap?: number; limit?: number } = {}) {
  setGrow((o.grow ?? ['drive', 'needs', 'pace']) as never); t.mock.method(Math, 'random', () => 0.99)
  const clock = new Virtual(o.at ?? EVENING), dir = o.dir ?? mkdtempSync(join(tmpdir(), 'ai-story-')), w = new World(dir, clock.now, clock), memory = new Memory(dir), journal = new Journal(dir), purse = new Purse(dir, o.limit ?? 5, clock.now)
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = [], nights: string[] = [], scenes: Scene[] = [], set: { acts: (s: Scene) => Call[]; night: (words: string) => Night; slow: number } = { acts: () => [], night: () => ({}), slow: 0 }
  let n = 0
  const words = (p: Anthropic.MessageCreateParamsNonStreaming) => { const c = p.messages.at(-1)!.content; return typeof c === 'string' ? c : c.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  const create = async (p: Anthropic.MessageCreateParamsNonStreaming) => {
    const usage = { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } as unknown as Anthropic.Usage
    if ((p.output_config as { format?: object } | undefined)?.format) { const text = words(p); nights.push(text); return { content: [{ type: 'text', text: JSON.stringify({ dream: '', stays: [], i_am: '', wishes: [], no_longer_true: [], ...set.night(text) }) }], stop_reason: 'end_turn', usage } as unknown as Anthropic.Message }
    sent.push(structuredClone(p))
    const at = clock.now(), text = words(p), scene = { at, day: dayNumber(w.state.born, at), hour: hourOf(at), text, lines: text.split('\n'), quiet: !!w.grown.needs?.quiet, step: w.grown.needs?.step ?? 0, food: w.state.body.food, tools: (p.tools ?? []).map(o => (o as Anthropic.Tool).name) }; scenes.push(scene)
    if (set.slow) await clock.wait(set.slow)
    const acts = set.acts(scene).map(c => ({ type: 'tool_use', id: `t${++n}`, ...c }))
    return { content: acts.length ? acts : [{ type: 'text', text: '...' }], stop_reason: acts.length ? 'tool_use' : 'end_turn', usage } as unknown as Anthropic.Message
  }
  const mind = new Mind({ world: w, client: { messages: { create } } as never, purse, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: o.gap ?? 120_000, near: 25_000, memory, journal })
  const s = () => w.state
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  if (!o.dir) {
    Object.assign(s(), { born: BORN, woke: clock.now() - 12 * HOUR, items: [], seen: allSeen(), activity: { kind: 'idle' } })
    s().body = { ...s().body, at: clock.now(), food: 50, water: 90, warm: 80, health: 95, wet: 0, fear: 0, sick: 0 }; Object.assign(s(), { relieved: clock.now(), washed: clock.now() })
  }
  w.wild.stop(); s().wild.hog = { ...s().wild.hog, then: 'den', until: clock.now() + 90 * DAY }; if (s().wild.beasts) s().wild.beasts!.all = {} as never
  /** One thought, until its last act is over. */
  const think = async (acts?: Call[]) => { if (acts) set.acts = () => acts; let over = false, bad: unknown; const from = scenes.length; void mind.think().catch(e => { bad = e }).finally(() => { over = true }); await clock.run(clock.now() + 2 * DAY, () => over); if (bad) throw bad; return scenes[from]! }
  const put = (b: { id: string; x: number; z: number }, what: string, n: number) => { s().heaps = [...s().heaps.filter(h => h.in !== b.id), ...(n ? [{ id: `h${b.id}`, x: b.x, z: b.z, in: b.id, has: { [what]: { n, old: 0, wet: 0 } } }] : [])] }
  const carry = (all: Record<string, number>) => { s().carry = Object.fromEntries(Object.entries(all).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
  const did = () => journal.steps.findLast(j => j.kind === 'thought')!.did ?? []
  return { w, s, clock, dir, mind, memory, journal, purse, sent, nights, scenes, set, think, put, carry, did, needs: () => w.grown.needs!, ties: () => w.grown.ties! }
}

type Life = ReturnType<typeof life>
const BODY = /\b(belly|stomach|hunger|hungry|starve|cramps|appetite)\b/i, CARE = /fish trap|for tomorrow|Tomorrow comes|keep your thoughts|later you think of|breaks off|you lose it/, NONE = /^(day \d|What stands here|In the fish trap|\(|You began|The .* that you began|\d\. |What you|You work on)/
const ADVICE = /\b(should|could|must|maybe|perhaps|better|have to|ought)\b/i
/** All lines about his body, his things and his routines in one thought. */
const cares = (s: Scene) => s.lines.filter(l => (BODY.test(l) || CARE.test(l) || /^(It is|The) (morning|evening).*You meant/.test(l)) && !NONE.test(l))
const TIE = /(do not know|cannot say)[^.]*fish trap|fish trap, you do not know/, PLAN = /^(You work on this|What you work on now)/m
const count = (l: string) => l.split(/\s+/).length
/** Nothing untrue in its form: no number, no advice, no word of the program. The line limits of the design. */
function fair(s: Scene, first = false) {
  const all = cares(s)
  for (const l of all) { assert.doesNotMatch(l, BANNED, l); assert.doesNotMatch(l, ADVICE, l); assert.doesNotMatch(l.replace(/You ate \d fish/, ''), /\d|undefined|[{}…]/, l) }
  if (!first) { assert(all.length <= (s.step === 4 ? 4 : 3), `${all.length} lines at step ${s.step}: ${all.join(' | ')}`); assert(all.reduce((n, l) => n + count(l), 0) <= (s.step === 4 ? 90 : 60), all.join(' | ')) }
  if (s.quiet) assert.doesNotMatch(s.text, /A wish of yours comes to your mind|lonely|bored|good about/, s.text)
}
/** His trap at the water, with all that it takes, and he stands beside it. far: how much of it is done. */
function trap(l: Life, far = 1): Built {
  const b = thing(l.w, 'fish trap', { x: POOL[0], z: POOL[1], turn: 0 }, { mix: { weave: { of: 'reed', n: 7, has: 7, need: 7, fit: 0.65, parts: { reed: 7 } } } }, far)
  ;[l.s().x, l.s().z] = standOf(b)
  if (far === 1) l.ties().made(l.s(), b, l.w.now())
  l.w.on('change', () => { const a = l.s().activity; if (a.kind === 'eat') delete a.ill }) // raw fish does him no harm here
  return b
}
const RACK: Partial<Built> = { mix: { legs: { of: 'pole', n: 3, has: 3, need: 3, fit: 0.8, parts: { pole: 3 } }, lace: { of: 'vine', n: 2, has: 2, need: 2, fit: 0.8, parts: { vine: 2 } } } }
/** No fish swims in by itself: the test says when. */
const still = (l: Life, b: Built) => { for (const o of l.s().built) if (o.id === b.id) o.at = l.clock.now() }
const fed = (l: Life, food: number, more: object = {}) => { l.s().body = { ...l.s().body, at: l.clock.now(), food, water: 90, warm: 80, wet: 0, ...more }; Object.assign(l.s(), { relieved: l.clock.now(), washed: l.clock.now() }) }
const walk = (target: string) => call('walk_to', { target }), look = (target: string) => call('look_at', { target }), EAT = call('eat', { what: '3 fish' }), TRIP = [walk('fish trap'), look('fish trap'), EAT]

test('the trap: he forgets it, it hurts, he remembers it, and it becomes a routine of his body', async t => {
  const l = life(t), { s, clock } = l, b = trap(l, 0.9), [x, z] = spot(6, 0)
  thing(l.w, 'drying rack', { x, z, turn: 0 }, { ...RACK, work: 90, left: 88 }); fed(l, 58)
  await l.think([call('go_on', { thing: 'fish trap' }), call('wish', { wish: 'Finish the drying rack', steps: ['Look into the new trap at first light', 'Tie the poles of the rack'] })])
  assert(l.ties().all.some(o => o.id === b.id && o.made), 'he made it, so it is worth something to him')
  l.set.night = () => (l.nights.length > 1 ? {} : { wishes: [{ number: 0, wish: 'Look into the fish trap', is: 'new', steps: [], work_on: false, when: 'each morning' }] })
  const start = Math.floor(clock.now() / DAY), dayOf_ = (o: Scene) => Math.floor(o.at / DAY) - start, WORK = [walk('drying rack'), call('go_on', { thing: 'drying rack' })]
  let put = 0
  while (clock.now() < EVENING + 6.2 * DAY) {
    still(l, b)
    const day = Math.floor(clock.now() / DAY) - start, h = hourOf(clock.now())
    if (!put && day === 1 && h > 15) { put = 1; l.put(b, 'fish', 2) }
    if (put && put <= day && h > 21.5) { put = day + 1; l.put(b, 'fish', 3) } // some swim in each night
    if (h > 21.5 || h < 5) { if (s().activity.kind !== 'sleep') await l.think([walk('drying rack'), call('sleep')]); await clock.run(clock.now() + HOUR / 2); continue }
    fed(l, s().body.food) // only his food counts here
    l.set.acts = o => (TIE.test(o.text) || /not looked at it|You meant this for each morning/.test(o.text) ? TRIP : WORK)
    await l.think(); await clock.run(clock.now() + HOUR / 2)
  }
  const all = l.scenes, of = (day: number) => all.filter(o => dayOf_(o) === day), firsts = new Set(all.filter(o => /^Now:$/m.test(o.text)))
  if (process.env.SHOW) t.diagnostic(all.map(o => `== day ${o.day} ${o.hour.toFixed(1)} food ${o.food.toFixed(0)} step ${o.step}\n${cares(o).join('\n')}`).join('\n'))
  for (const o of all) fair(o, firsts.has(o))
  // ---- the bad day
  const bad = of(1), at = (r: RegExp, from = 0) => { const i = bad.findIndex((o, i) => i >= from && r.test(cares(o).join('\n'))); assert(i >= 0, `${r} never came: ${bad.map(o => cares(o).join(' | ')).join('\n')}`); return i }
  const hurts = bad.findIndex(o => o.step >= 3), strays = at(/think of the drying rack|thoughts on the drying rack|about the drying rack/), knows = at(TIE), over = bad.findIndex((o, i) => i > hurts && o.step < 3)
  assert(hurts > 1 && bad[hurts - 1]!.step === 2, 'first it presses'); assert(bad.slice(0, hurts).some(o => PLAN.test(o.text)))
  assert.equal(strays, hurts, 'his thoughts turn away when it begins to hurt'); assert(knows > hurts && over === knows + 1)
  for (const o of bad.slice(hurts, over)) assert.doesNotMatch(o.text, PLAN, 'the plan is quiet while it hurts')
  const looked = bad.find(o => /not looked at it/.test(o.text))!; assert(bad[knows]!.at - looked.at > 11 * HOUR, 'only after he can no longer know it')
  assert.doesNotMatch(cares(bad[knows]!).join(), /is in it|fish are/, 'what is in it he cannot know')
  assert.match(bad[over]!.text, /The cramps are gone|lets go|pain is over|calm again/); assert.match(bad[over]!.text, /What you work on now is wish 1[^]*Your plan for it/, 'all of his plan is back')
  const event = l.memory.moments.find(m => /^Was hungry until it hurt/.test(m.text)); assert(event && /Fish from the fish trap ended it/.test(event.text) && event.strength >= 0.5, JSON.stringify(event)); assert(all.some(o => /remember the last time your belly was|The last time/.test(o.text) && /Fish from your fish trap ended it/.test(o.text)), 'the next time he remembers it')
  // ---- the night knows it, and his wish comes back each morning
  assert.match(l.nights[0]!, /What you look after:\nYour fish trap\. You made it/); assert(l.nights.some(n => /How your body was today:\n.*You were hungry until it hurt/.test(n) || /You were hungry until it hurt/.test(n)))
  const wish = l.memory.wishes.open.find(w => w.each)!; assert.equal(wish.each, 'morning'); assert.equal(s().habits.all.some(o => o.meant === wish.id && o.tie === b.id), true)
  for (const d of [2, 3, 4]) assert.equal(of(d).filter(o => /You meant this for each morning: Look into the fish trap\.|Your legs took you to your fish trap/.test(o.text)).length, 1, `one time on day ${d}`)
  // ---- the way that he knows, and then his body does it alone
  assert(l.ties().byId(b.id)!.usual?.length); assert(!all[0]!.tools.includes('look_after')); assert(all.at(-1)!.tools.includes('look_after'))
  const alone = all.filter(o => /^Your legs took you to your fish trap/m.test(o.text)); assert(alone.length >= 1); assert(alone.some(o => /You ate \d fish|You ate|you took/i.test(o.text)), alone.map(o => o.text).join('\n'))
  for (const o of alone) assert.doesNotMatch(o.text, /You meant this for each morning/, 'what his body did needs no call')
})

test('food at nothing for hours: he hears it again and again, first quick and then dull, and all of it is only what he feels', async t => {
  const l = life(t, { at: EVENING - 10 * HOUR }), heard: { h: number; line: string }[] = [], from = l.clock.now()
  fed(l, 1); l.s().body.health = 95; l.s().woke = from - HOUR
  for (let h = 0; h < 13; h += 1 / 3) { fed(l, h < 0.5 ? 1 : 0); l.s().slept = l.clock.now(); const o = await l.think([call('turn', { degrees: 20 })]); fair(o, h === 0); for (const line of o.lines.filter(x => BODY.test(x) && !NONE.test(x))) heard.push({ h: (o.at - from) / HOUR, line }); if (h > 0) assert.doesNotMatch(o.text, PLAN); await l.clock.run(from + (h + 1 / 3) * HOUR) }
  for (let i = 1; i < heard.length; i++) assert(heard[i]!.h - heard[i - 1]!.h < (heard[i]!.h < 12 ? 1.1 : 2.1), `silence before ${heard[i]!.h}`)
  assert(heard.at(-1)!.h > 11, 'he is not silent at the end'); assert(new Set(heard.map(o => o.line)).size > 5)
  assert(heard.every(o => !/slow/.test(o.line)), 'hunger does not make his walk slow, so nothing says so')
  assert(l.s().body.fear >= 38 && l.s().body.fear <= 50, `${l.s().body.fear}`)
})

test('two needs at once: the one that kills first comes first, and there is room for both', async t => {
  const l = life(t, { at: EVENING - 9 * HOUR }); fed(l, 18, { water: 11 })
  await l.think([call('turn', { degrees: 20 })]); const o = l.scenes[0]!, water = o.lines.findIndex(x => /thirst|tongue|throat|mouth|head/i.test(x)), food = o.lines.findIndex(x => BODY.test(x))
  assert(water >= 0 && food > water, o.text); assert.equal(l.w.worst()!.key, 'water'); fair(o, true)
  fed(l, 18, { water: 90 }); await l.clock.run(l.clock.now() + HOUR); const p = await l.think(); assert.equal(l.w.worst()!.key, 'food'); assert(p.lines.some(x => BODY.test(x)), p.text)
})

test('somebody speaks in the middle of a row of acts: the rest waits, and the voice comes first', async t => {
  const l = life(t), b = trap(l); fed(l, 60); l.put(b, 'fish', 1); [l.s().x, l.s().z] = spot(0, 0)
  l.clock.after(3000, () => l.w.hear('Hello, who are you?', 'Bo'))
  await l.think([...TRIP, call('remember', { memory: 'the trap' })])
  const d = l.did(); assert.match(d[0]!.result!, /^You walked to the fish trap/); assert.deepEqual(d.slice(1).map(o => o.result), Array(3).fill('You did not do it. Something came between.')); assert.equal(l.memory.moments.some(m => m.text === 'the trap'), false)
  const o = await l.think([]); assert.match(o.lines.find(x => x.trim())!, /Bo says: "Hello/); assert.equal((l.sent.at(-1)!.messages.at(-1)!.content as { type: string }[]).filter(c => c.type === 'tool_result').length, 4, 'each act has its answer')
})

test('an act that does not work ends the row; without the pace all of it goes on as before', async t => {
  for (const pace of [true, false]) {
    const l = life(t, { grow: pace ? ['drive', 'needs', 'pace'] : ['drive', 'needs'] }); fed(l, 60)
    await l.think([call('pick_up', { thing: 'moon' }), call('turn', { degrees: 90 })])
    assert.equal(l.did()[1]!.ok, !pace); assert.equal(l.did()[1]!.result === 'You did not do it.', pace); assert.equal(/one after the other/.test(l.mind.system), pace)
    await l.think([call('change_wish', { number: 77, done: [1] }), call('turn', { degrees: 90 })]); assert.equal(l.did()[1]!.ok, true, 'what was only in his head breaks no row')
    l.w.stop()
  }
})

test('his known way as one act, and an animal or a voice ends it', async t => {
  const l = life(t), b = trap(l), home = spot(0, 0), usual = [EAT]; fed(l, 40); l.put(b, 'fish', 3); Object.assign(l.ties().byId(b.id)!, { usual, last: usual }); [l.s().x, l.s().z] = home
  const o = await l.think([call('look_after', { thing: 'fish trap' })]); assert(o.tools.includes('look_after'))
  const d = l.did()[0]!; assert.equal(d.ok, true); assert.match(d.result!, /fish/i); assert(l.s().body.food > 60, d.result); assert.deepEqual(l.s().events.filter(e => /^(Walked to the fish trap|Ate fish)/.test(e.text)).map(e => e.text), ['Walked to the fish trap', 'Ate fish'])
  await l.think([call('look_after', { thing: 'moon' }), call('look_after', {})]); assert.equal(l.did()[0]!.result, 'You have no usual way with it yet.')
  fed(l, 40); l.put(b, 'fish', 3); [l.s().x, l.s().z] = home; l.clock.after(3000, () => l.w.hear('Wait!', 'Bo')); await l.think([call('look_after', { thing: 'fish trap' }), call('turn', { degrees: 9 })])
  assert(l.s().body.food < 45, 'he stopped before he ate'); assert.equal(l.did()[1]!.ok, false)
})

test('the program stops in the middle of a bad time: he does not hear it twice, and the bad time ends as one', async t => {
  const l = life(t, { at: EVENING - 9 * HOUR }), b = trap(l); fed(l, 21); await l.think([]); fed(l, 17); await l.clock.run(l.clock.now() + HOUR / 2); const o = await l.think([]); assert(o.quiet && cares(o).length > 0, o.text)
  await l.clock.run(l.clock.now() + 1.2 * HOUR); await l.think([]); fed(l, 14); l.w.save(); l.w.stop(); const at = l.clock.now() + 60_000
  const m = life(t, { at, dir: l.dir }), p = await m.think([]); assert(p.quiet); assert.doesNotMatch(p.text, PLAN); assert.deepEqual(cares(p).filter(x => l.scenes.at(-1)!.lines.includes(x)), [], 'what he has heard he does not hear again')
  still(m, b); m.put(b, 'fish', 3); m.w.on('change', () => { const a = m.s().activity; if (a.kind === 'eat') delete a.ill }); await m.think([look('fish trap'), EAT]); fed(m, 62); m.w.describe(true); await m.clock.run(m.clock.now() + MINUTE)
  const bad = m.s().events.filter(e => /^Was hungry until it hurt/.test(e.text)); assert.equal(bad.length, 1, JSON.stringify(m.s().events.slice(-8))); assert.match(bad[0]!.text, /Fish from the fish trap ended it$/)
})

test('needs is switched on in an old life, off again and on again: nothing is lost, and without it nothing of it speaks', async t => {
  const l = life(t, { grow: ['drive'], at: EVENING - 9 * HOUR }), b = trap(l as Life, 0.99); fed(l, 25); await l.think([call('go_on', { thing: 'fish trap' })]); assert.equal(l.w.grown.needs, undefined); l.w.save(); l.w.stop()
  const turn = async (grow: string[], after = 60_000) => { const m = life(t, { grow, at: l.clock.now() + after, dir: l.dir }); await m.think([call('turn', { degrees: 9 })]); return m }
  const on = await turn(['drive', 'needs', 'pace']); assert(on.ties().byId(b.id), 'his trap from before is his'); assert(!/since/.test(on.scenes[0]!.lines.filter(x => BODY.test(x)).join()), 'nobody knows since when he is hungry')
  await on.think([call('wish', { wish: 'Look into the fish trap', when: 'each morning' })]); assert.equal(on.s().habits.all.filter(o => o.meant).length, 1); on.w.save(); on.w.stop()
  const off = await turn(['drive'], 5 * 60_000); assert.equal(off.w.grown.ties, undefined); assert(!off.scenes[0]!.tools.includes('look_after')); assert.doesNotMatch(off.scenes[0]!.text, /You meant this/); assert.doesNotMatch(off.mind.system, /one after the other/)
  off.w.habits.consider(true); await off.think([call('wish', { wish: 'See the hill', when: 'each evening' })]); assert.equal(off.memory.wishes.open.at(-1)!.each, undefined); off.w.save(); off.w.stop()
  const again = await turn(['drive', 'needs', 'pace'], 10 * 60_000); assert(again.ties().byId(b.id)); assert.equal(again.memory.wishes.open.find(o => /fish trap/.test(o.text))!.each, 'morning'); assert.equal(again.s().habits.all.filter(o => o.meant).length, 1); assert.equal((JSON.parse(readFileSync(join(l.dir, 'world.json'), 'utf8')) as { version: number }).version, 7)
})

test('hunger does not slow his walk, fear of it does not keep him from sleep, food or a way, and long work goes in short pieces', async t => {
  const l = life(t, { at: EVENING - 9 * HOUR }), far = spot(12, 0), home = spot(0, 0), pace = () => { [l.s().x, l.s().z] = home; l.s().mood.level = 60; l.w.goTo(far); const a = l.s().activity; assert.equal(a.kind, 'walk'); l.s().activity = { kind: 'idle' }; return (a as { tempo?: number }).tempo }
  l.s().woke = l.clock.now() - HOUR; fed(l, 80); const well = pace(); fed(l, 0); l.w.describe(); assert.equal(l.w.worst()!.step, 4); assert.equal(pace(), well)
  const [x, z] = spot(3, 0), b = thing(l.w, 'drying rack', { x, z, turn: 0 }, { ...RACK, work: 6, left: 5 }); [l.s().x, l.s().z] = standOf(b); fed(l, 5); l.w.describe(true); await l.think([call('go_on', { thing: 'drying rack' })])
  assert(l.did()[0]!.ok, l.did()[0]!.result); const o = await l.think([]); assert.match(o.text, /Your paws shake\. You put the work down after a short time\./); assert(l.s().built.find(p => p.id === b.id)!.left > 4)
  await l.clock.run(EVENING + HOUR); fed(l, 5, { fear: 40 }); await l.think([call('sleep')]); assert.equal(l.did()[0]!.ok, true, l.did()[0]!.result)
})

test('the numbers of fear are the same in the body and in the needs', () => {
  assert.equal(EDGES_OF_FEAR.food, EDGES.food[3]); assert.equal(EDGES_OF_FEAR.water, EDGES.water[3])
  const fear = (more: { food?: number; water?: number }, felt: boolean) => { const b = { at: 0, food: 80, water: 80, warm: 70, health: 90, wet: 0, chill: 0, hurt: 0, sick: 0, fade: 0, fear: 0, calm: 80, company: 80, purpose: 80, ...more } as Body; for (let i = 0; i < 80; i++) { Object.assign(b, more); step(b, { air: 18, rain: 0, wind: 0, fire: 0, roof: 0, walls: 0, bed: 0, asleep: false, still: false, dirty: false, tired: false, ...(felt && { felt: true }) }, 0.2, i) } return Math.round(b.fear) }
  assert.equal(fear({ food: 9.5 }, true), FEARS.food); assert.equal(fear({ water: 11 }, true), FEARS.water); assert.equal(fear({ food: 9.5 }, false), 0)
})

/** Hours of his mind on its own, with the true purse. */
async function alone(l: Life, hours: number) { const stop = new AbortController(), end = l.clock.now() + hours * 3_600_000; void l.mind.live(stop.signal); await l.clock.run(end); stop.abort(); return l.scenes }

test('the pace with the true purse: quick after a look, slow when nothing is new, and the money of the day is never gone', async t => {
  const l = life(t, { at: Date.UTC(2027, 5, 9, 22, 30), limit: 0.05 }); fed(l, 80) // half an hour after midnight in Oslo
  let paid = 0; const { purse } = l, pay = purse.pay.bind(purse); purse.pay = usd => { paid++; pay(Math.max(usd, 0.0007)) }
  l.set.acts = () => [call('turn', { degrees: 30 })]; const day = await alone(l, 22); assert(paid > 20); assert(purse.today <= REST * 0.05 + 0.002, `${purse.today}`)
  assert(day.length > 30, `${day.length}`)
  const rich = life(t, { at: Date.UTC(2027, 5, 9, 9), limit: 5 }); fed(rich, 80); rich.set.acts = () => [call('turn', { degrees: 30 })]; const some = await alone(rich, 0.2), gaps = some.slice(1).map((o, i) => o.at - some[i]!.at); assert(gaps.some(g => g < 20_000), `${gaps}`)
  const idle = life(t, { at: Date.UTC(2027, 5, 9, 9), limit: 5 }); fed(idle, 80); idle.set.acts = () => []; const none = await alone(idle, 0.5), long = none.slice(1).map((o, i) => o.at - none[i]!.at); assert(Math.max(...long) >= 200_000, `${long}`)
})

test('a voice is answered at once, also when the rest is long because of the money', async t => {
  const l = life(t, { at: Date.UTC(2027, 5, 9, 9), limit: 0.05 }); fed(l, 80); l.purse.pay(0.039)
  const stop = new AbortController(); void l.mind.live(stop.signal); await l.clock.run(l.clock.now() + 600_000); const n = l.scenes.length, at = l.clock.now(); l.w.hear('Are you there?', 'Bo'); await l.clock.run(at + 3000); assert.equal(l.scenes.length, n + 1); assert.match(l.scenes.at(-1)!.text, /Bo says/); stop.abort()
})

test('a clock that was put back does not make him wait for hours, with the pace and without it', async t => {
  for (const grow of [[], ['drive', 'needs', 'pace']]) {
    const l = life(t, { grow, at: Date.UTC(2027, 5, 9, 9) }); fed(l, 80); l.s().lastThought = l.clock.now() + 5 * 3_600_000
    const all = await alone(l, 0.2); assert(all.length >= 2, `${grow}: ${all.length}`); l.w.stop()
  }
})

test('in a quiet evening his way with a thing goes through his head: one time, and never when something presses', async t => {
  const l = life(t, { at: EVENING + HOUR }), b = trap(l), runs = [5, 4, 3, 2, 1].map(d => ({ at: EVENING - d * DAY + 12 * HOUR, way: 40, took: 10, got: d % 2 ? 15 : 0, found: 'same' as const })); l.s().woke = EVENING - 11 * HOUR
  Object.assign(l.ties().byId(b.id)!, { runs, since: EVENING - 6 * DAY, worth: 0.8, at: l.clock.now() }); const facts = /mornings? you went to your fish trap/
  const evening = async (food: number) => { const all: string[] = []; for (let i = 0; i < 6; i++) { fed(l, food); all.push((await l.think([call('turn', { degrees: 9 })])).text); await l.clock.run(l.clock.now() + HOUR / 2) } return all.filter(x => facts.test(x)) }
  assert.equal((await evening(30)).length, 0, 'he is hungry'); l.w.grown.needs!.told(); const said = await evening(90); assert.equal(said.length, 1, said.join('\n'))
})

/** A morning on which his body goes to the trap by itself, and an answer of his mind takes as long as in his real life. */
function routine(t: TestContext) {
  const l = life(t, { at: EVENING + 14 * HOUR }), b = trap(l), { s, w } = l, now = l.clock.now(), usual = [call('gather', { what: 'fish' }), call('eat', { what: 'fish' })]
  still(l, b); l.put(b, 'fish', 3); fed(l, 18); l.set.slow = 5000; [s().x, s().z] = spot(0, 0); Object.assign(s(), { woke: now - 2 * HOUR, activity: { kind: 'idle', start: now - HOUR }, carry: {} })
  Object.assign(l.ties().byId(b.id)!, { usual, last: usual, gave: { food: { at: 1, n: 2 } }, since: now - 6 * DAY })
  Object.assign(s().habits, { all: [{ when: 'in morning', act: 'tend', place: 'fish trap', tie: b.id, strength: 1, at: now - DAY, days: [5, 4, 3, 2, 1].map(d => dayOf(now) - d), hour: hourOf(now), noticed: true }], ran: 0, today: 0, doing: null, facts: [], last: null })
  w.describe(); assert.equal(w.worst()!.key, 'food'); assert(w.worst()!.step >= 3)
  return { ...l, b }
}

test('his thought waits for what his body does alone, and does not end it', async t => {
  const l = routine(t), { s, w } = l, all = await alone(l, 0.1)
  assert(all[0]!.at - s().habits.ran > 10_000, 'he went there first'); assert.match(all[0]!.text, /Your legs took you to your fish trap/)
  assert(!w.alone); assert.equal(s().heaps.find(h => h.in === l.b.id)?.has.fish?.n ?? 0, 0)
  const v = routine(t), stop = new AbortController(); void v.mind.live(stop.signal); await v.clock.run(v.clock.now() + 1, () => v.w.alone); await v.clock.run(v.clock.now() + 10_000); assert.equal(v.scenes.length, 0); assert(v.w.alone)
  const at = v.clock.now(); v.w.hear('Hello, are you there?', 'Bo'); await v.clock.run(at + 2000); assert.equal(v.scenes.length, 1, 'a voice does not wait'); assert.match(v.scenes[0]!.text, /Bo says/); stop.abort()
})

test('a fault in his habits stops no thought, and not the program', async t => {
  const l = routine(t), err = t.mock.method(console, 'error', () => {}); t.after(() => { faults.goOn = false }); faults.goOn = true
  l.w.habits.consider = () => { throw new TypeError('broken') }
  assert((await alone(l, 0.1)).length > 1); assert(err.mock.calls.some(c => /his habits/.test(String(c.arguments[0]))))
})

test('what his body did alone and waits to be told comes in the thoughts that follow, and holds back no daily wish', async t => {
  const l = life(t, { at: EVENING + 14 * HOUR }), { s } = l, run = (n: string) => `Your legs took you to your ${n}, as on most mornings. A thing of wood and reed that stands by the water where the bank is flat and the grass is long. Some fish are in it. You have 3 fish now.`
  fed(l, 80); s().habits.facts = ['trap', 'net', 'basket', 'box'].map(run); assert(s().habits.facts.join(' ').split(' ').length > 60)
  l.set.acts = () => [call('turn', { degrees: 30 })]; const all = await alone(l, 0.1), of = (n: string) => all.filter(o => o.lines.includes(run(n))).length
  assert.deepEqual(['trap', 'net', 'basket', 'box'].map(of), [1, 1, 1, 1], 'each one time'); assert.deepEqual(s().habits.facts, []); assert(all[0]!.text.includes(run('trap')), 'the oldest first')
  assert(!all.some(o => ['trap', 'net', 'basket', 'box'].every(n => o.text.includes(run(n)))))
  const long = `Your legs took you to your fish trap. ${'It lies in the water. '.repeat(15).trim()}`; l.w.grown.needs!.told(); s().habits.facts = [long]
  fed(l, 5); assert(!(await l.think()).text.includes(long), 'something hurts'); assert.deepEqual(s().habits.facts, [long]); fed(l, 80); for (let i = 0; i < 4 && s().habits.facts.length; i++) await l.think()
  assert.deepEqual(s().habits.facts, [], 'it is longer than the room of any thought'); assert(l.scenes.at(-1)!.text.includes(long))
})

/** The mornings from now on, one look in each, and on which of them his wish came. at: what happens before the look of that day. */
async function mornings(l: Life, days: number, at: (day: number) => void = () => {}): Promise<number[]> {
  const out: number[] = []; l.w.goTo(spot(0, 0))
  for (let d = 0; d < days; d++) { await l.clock.run(l.clock.now() + HOUR); await l.clock.run(l.clock.now() + ((8 - hourOf(l.clock.now()) + 24) % 24) * HOUR); l.s().woke = l.clock.now() - 2 * HOUR; l.s().activity = { kind: 'idle' }; fed(l, 80); at(d); l.set.acts = () => [call('feel', { feeling: 'calm', why: 'the sun' })]; if (/You meant this for each morning/.test((await l.think()).text)) out.push(d) }
  return out
}
const WISH = call('wish', { wish: 'Look into the fish trap', when: 'each morning' })

test('a routine for a thing that is gone ends after some days, as one that he does not do', async t => {
  const l = life(t), b = trap(l), wish = () => l.memory.wishes.open[0]!, meant = () => l.w.habits.meantBy(wish().id); fed(l, 70); await l.think([WISH]); assert.equal(meant()?.tie, b.id); assert.equal(wish().thing, 'fish trap')
  const told = await mornings(l, 20, d => { if (d === 1) { l.s().built = l.s().built.filter(o => o.id !== b.id); l.ties().ended(b.id) } })
  assert(told.length > 2 && told.length < 10, `${told}`); assert(l.scenes.some(o => /You have not done it for many days/.test(o.text))); assert.equal(wish().each, undefined); assert.equal(wish().thing, undefined)
})

test('a routine that he wished before the thing was done, or for a thing that he made again, has its thing', async t => {
  const l = life(t), b = trap(l, 0.9), wish = () => l.memory.wishes.open[0]!, meant = () => l.w.habits.meantBy(wish().id); l.ties().ended(b.id); fed(l, 70); await l.think([WISH]); assert.equal(meant(), undefined)
  await mornings(l, 1, () => { b.left = 0; l.ties().made(l.s(), l.s().built.find(o => o.id === b.id)!, l.clock.now()) }); assert.equal(meant()?.tie, b.id)
  l.s().built = l.s().built.filter(o => o.id !== b.id); l.ties().ended(b.id); await mornings(l, 1); assert.equal(meant(), undefined)
  const other = trap(l, 1); assert.notEqual(other.id, b.id); await mornings(l, 1); assert.equal(meant()?.tie, other.id); assert.equal(meant()!.meant, wish().id)
})

test('with the pace the cache lives for an hour, because his rests can be longer than five minutes', async t => {
  for (const [grow, ttl] of [[['drive', 'needs'], undefined], [['drive', 'needs', 'pace'], '1h']] as const) { const l = life(t, { grow: [...grow] }); fed(l, 80); await l.think(); const p = l.sent[0]!; assert.deepEqual([p.cache_control?.ttl, (p.system as Anthropic.TextBlockParam[])[0]!.cache_control?.ttl], [ttl, ttl]) }
})

test('when an act of a row does not work, he still answers, remembers and feels, and does nothing more with his paws', async t => {
  const l = life(t); fed(l, 60); await l.think([call('pick_up', { thing: 'moon' }), call('turn', { degrees: 90 }), call('say', { words: 'I cannot reach it.' }), call('remember', { memory: 'the moon is far' })])
  assert.deepEqual(l.did().slice(1).map(o => o.ok), [false, true, true]); assert.equal(l.did()[1]!.result, 'You did not do it.'); assert.match(l.s().said?.text ?? '', /cannot reach it/); assert(l.memory.moments.some(m => m.text === 'the moon is far'))
  l.clock.after(1000, () => l.w.hear('Look here!', 'Bo')); await l.think([call('pick_up', { thing: 'moon' }), call('say', { words: 'Nobody is here.' }), call('say', { words: 'I am alone.' })])
  assert.equal(l.did()[2]!.result, 'You did not do it. Something came between.', 'a voice comes before what he wanted to say')
})

test('in pain a plan stays before him when its open step is about that pain', async t => {
  const plan = (first: string) => call('wish', { wish: 'Build a house by the lake', steps: [first, 'Carry the logs'] })
  for (const [step, stays] of [['Find roots to eat', true], ['Cut the first log', false]] as const) {
    const l = life(t); fed(l, 60); await l.think([plan(step)]); const texts: string[] = []; fed(l, 17); for (let i = 0; i < 3; i++) { texts.push((await l.think([])).text); await l.clock.run(l.clock.now() + MINUTE); fed(l, 17) }
    assert(l.w.grown.needs!.quiet); const all = texts.join('\n'); assert.equal(PLAN.test(all), stays, all); assert.equal(STRAYS.some(s => all.includes(s.split('…')[0]!) || /what you work on|your work/.test(all)), !stays, all)
  }
})

// ---- a bad night

/** Some nights in a row, each day the same: fed, and awake from the morning until late. on: what is under him. */
async function nights(l: Life, days: number, bed?: Built) {
  const out: { rest: number; awake: number; mood: number; sore: string[] }[] = []
  for (let d = 0; d < days; d++) {
    while (hourOf(l.clock.now()) < 22) { fed(l, 80); await l.clock.run(l.clock.now() + HOUR / 4); assert.notEqual(l.s().activity.kind, 'sleep', `he falls asleep only when he wants to: ${JSON.stringify([d, hourOf(l.clock.now()), awakeHours(l.s(), l.clock.now()), l.s().events.slice(-4).map(e => e.text)])}`) }
    fed(l, 80); assert.match(l.w.sleep(), /^You slept/)
    while (l.s().activity.kind === 'sleep') { l.s().body = { ...l.s().body, warm: 80, wet: 0, food: 80, water: 90 }; await l.clock.run(l.clock.now() + HOUR / 4) }
    fed(l, 80); const text = l.w.describe(true).split('\n'); l.w.told(); assert(!l.s().body.sick)
    out.push({ rest: needs(l.s(), l.clock.now()).sleep, awake: awakeHours(l.s(), l.clock.now()), mood: l.s().mood.level, sore: text.filter(o => NIGHT.has(o)) })
  }
  return out
}
const lines_ = (all: readonly string[]) => (['ground', 'floor', 'thin layer'] as const).flatMap(on => all.map(o => o.replace('{on}', `the ${on}`).replace('{On}', `The ${on}`)))
const NIGHT = new Set(lines_([...NIGHT_WORDS.first, ...NIGHT_WORDS.again, ...NIGHT_WORDS.many, ...NIGHT_WORDS.thin, ...NIGHT_WORDS.good]))

test('ten nights on the ground, on a mat and on a bed: the ground costs him rest, and it is no trap', async t => {
  const run = async (what?: 'bed' | 'bed of leaves', grow = ['drive', 'needs']) => { const l = life(t, { grow }), h = shelter(l.w), [x, z] = outOf(h, 0, -0.3); Object.assign(l.s(), { x, z }); return nights(l, 10, what && thing(l.w, what, { x, z, turn: 0 }, {})) }
  const ground = await run(), mat = await run('bed of leaves'), bed = await run('bed'), before = await run(undefined, ['drive']), mean = (all: typeof ground) => all.reduce((n, o) => n + o.awake, 0) / all.length
  for (const [k, all] of Object.entries({ ground, mat, bed, before })) t.diagnostic(`${k}: hours of being awake that are left in the morning ${all.map(o => o.awake.toFixed(1)).join(' ')}, rest ${Math.round(all.at(-1)!.rest)}, mood ${Math.round(all.at(-1)!.mood)}`)
  assert(mean(ground) > mean(mat) + 1.5, `${mean(ground)} ${mean(mat)}`); assert(mean(mat) >= mean(bed) && mean(bed) < 0.6); assert(mean(before) < 0.6, 'without the switch nothing changes')
  assert(ground.every(o => o.rest > 80 && o.awake < 3.6), 'he gets up well enough to work'); assert(ground[2]!.awake > ground[0]!.awake)
  assert(ground.every(o => o.sore.length === 1), JSON.stringify(ground.map(o => o.sore))); assert.equal(new Set(ground.slice(0, 5).map(o => o.sore[0])).size, 5, 'other words each time')
  assert(ground.at(-1)!.mood < mat.at(-1)!.mood); assert(mat.flatMap(o => o.sore).length <= 2 && mat.flatMap(o => o.sore).every(o => (NIGHT_WORDS.good as readonly string[]).includes(o)))
})

test('he sleeps on the ground while his mat lies at the stream: he feels it, finds the mat, and hears nothing more', async t => {
  const l = life(t), { s, clock } = l, h = shelter(l.w), [mx, mz] = spot(h.x - LAND.at[0], h.z - LAND.at[1] + 24), mat = thing(l.w, 'bed of leaves', { x: mx, z: mz, turn: 0 }, { name: 'mat' })
  s().seen.places.stream = { at: clock.now(), what: 'stream', spot: [mx + 2, mz], stand: [mx + 2, mz] }
  const inside = () => { const p = outOf(h, 0, 0.05); Object.assign(s(), { x: p[0], z: p[1] }) }, BED = /mat (lies|stands|is)|saw your mat/, seen: { day: number; hour: number; line: string }[] = []
  let day = 0, moved = false
  const step_ = async () => { fed(l, 80); const o = await l.think([]); for (const line of o.lines) if (NIGHT.has(line) || BED.test(line) || (NIGHT_WORDS.eases as readonly string[]).includes(line)) seen.push({ day, hour: o.hour, line }); await clock.run(clock.now() + HOUR / 2) }
  for (; day < 4; day++) {
    while (hourOf(clock.now()) < 22) { if (!moved) inside(); await step_() }
    if (day === 2) { moved = true; s().built = s().built.map(b => (b.id === mat.id ? { ...b, x: s().x, z: s().z } : b)) } // he brought it
    fed(l, 80); if (!moved) inside(); await l.think([call('sleep')])
    while (s().activity.kind === 'sleep' || hourOf(clock.now()) > 21) { s().body = { ...s().body, warm: 80, wet: 0 }; if (s().activity.kind !== 'sleep' && hourOf(clock.now()) > 21) await l.think([call('sleep')]); await clock.run(clock.now() + HOUR / 4) }
  }
  const say = JSON.stringify(seen, null, 1), evenings = seen.filter(o => BED.test(o.line))
  assert.deepEqual(evenings.map(o => o.day), [0, 1, 2], say); assert(evenings.every(o => /(Y|y)our mat lies at the stream, where you left it\./.test(o.line)), say); assert(evenings.slice(1).every(o => /stiff|sore/.test(o.line)), say); assert.match(evenings[2]!.line, /last nights|night after night/)
  const sore = seen.filter(o => NIGHT.has(o.line)); assert.deepEqual(sore.map(o => o.day), [1, 2, 3], say); assert.match(sore[1]!.line, /again|once more/i); assert((NIGHT_WORDS.good as readonly string[]).includes(sore[2]!.line), say)
  assert.equal(seen.filter(o => (NIGHT_WORDS.eases as readonly string[]).includes(o.line)).length, 2, say)
  assert(l.nights.some(o => /After the last night, on the ground, your back was stiff\./.test(o) && /Your mat lies at the stream/.test(o)), 'and the dream can use it')
  assert.doesNotMatch(l.nights.at(-1)!, /mat lies at/)
})
