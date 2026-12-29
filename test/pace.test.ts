/** How often he thinks: more while somebody looks in, and less when nobody does. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { dayIn, priceOf, Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { dearest, Mind } from '../src/server/mind.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import { AFTER, CAREFUL, dayGone, dreamCost, gapAfter, HELD, LEFT, notHis, QUICK, REST, ROUND, SOON, STOPPED, stopsChain, THOUGHT, type Last, type Rests } from '../src/server/pace.ts'
import { World } from '../src/server/world.ts'
import { Rounds } from '../src/server/rounds.ts'
import { DAY, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { STAR } from '../src/shared/hand.ts'
import { poseAt, STARTLED, walkEnd } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import { live as life } from '../tools/grow-lives.ts'
import { HIDDEN, SHOWN } from './events.ts'
import { blocked, waterNear } from '../src/shared/land.ts'
import { SOURCES, spot } from './home.ts' // always the same land
import { setGrow, type Grow } from '../src/shared/grow.ts'

const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }

test('he thinks more often while somebody looks in, at once when they come, and he is not told', async t => {
  const at = Date.UTC(2027, 0, 1) + 9 * HOUR, clock = new Virtual(at), dir = mkdtempSync(join(tmpdir(), 'ai-pace-')), w = new World(dir, clock.now, clock), thoughts: number[] = [], sent: string[] = [], stop = new AbortController()
  t.after(() => w.stop())
  Object.assign(w.state, { woke: at, events: [{ at, text: 'Walked to the lake' }] })
  const create = async (p: Anthropic.MessageCreateParams) => { thoughts.push(clock.now()); sent.push(JSON.stringify(p.messages)); return { content: [{ type: 'tool_use', id: `t${thoughts.length}`, name: 'feel', input: { feeling: 'calm', why: 'the water' } }], stop_reason: 'tool_use', usage } as unknown as Anthropic.Message }
  const mind = new Mind({ world: w, client: { messages: { create } }, purse: new Purse(dir, 1, clock.now), memory: new Memory(dir), journal: new Journal(dir), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 120_000, near: 45_000 })
  const life = mind.live(stop.signal), count = async (ms: number) => { const n = thoughts.length; await clock.run(clock.now() + ms); return thoughts.length - n }
  await count(1000)
  const alone = await count(20 * 60_000); assert(alone >= 8 && alone <= 11, `alone: ${alone}`)
  await clock.run(thoughts.at(-1)! + 60_000); const before = thoughts.length
  w.watch(true); await clock.run(clock.now() + 2000); assert.equal(thoughts.length, before + 1, 'he does not stand still when somebody comes')
  const seen = await count(20 * 60_000); assert(seen >= 22 && seen <= 28, `seen: ${seen}`)
  w.watch(false); await count(1000); const again = await count(20 * 60_000); assert(again >= 8 && again <= 11, `alone again: ${again}`)
  assert.doesNotMatch(sent.join(), /window|watch|looks in/i)
  stop.abort(); void life
})

test('when no sleep comes he hears only that, and it does not count as a sleep', async t => {
  const at = Date.UTC(2027, 0, 1) + 22 * HOUR, clock = new Virtual(at), dir = mkdtempSync(join(tmpdir(), 'ai-awake-')), w = new World(dir, clock.now, clock), journal = new Journal(dir)
  t.after(() => w.stop())
  Object.assign(w.state, { woke: at, events: [{ at, text: STARTLED }] })
  const create = async () => ({ content: [{ type: 'tool_use', id: 'a', name: 'sleep', input: {} }], stop_reason: 'tool_use', usage }) as unknown as Anthropic.Message
  const mind = new Mind({ world: w, client: { messages: { create } }, purse: new Purse(dir, 1, clock.now), memory: new Memory(dir), journal, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0 })
  const thought = mind.think(); await clock.run(clock.now() + HOUR); await thought
  const did = journal.steps.find(s => s.kind === 'thought')!.did![0]!
  assert.equal(did.result, 'You lie still with closed eyes, but no sleep comes. You are wide awake.'); assert.equal(did.ok, false)
  assert.equal(w.state.activity.kind, 'idle'); assert(!w.state.events.some(e => /^(Fell|Went to sleep)/.test(e.text)))
})

test('while somebody looks in he walks some steps round between two thoughts, and is back before the next one', async t => {
  const at = Date.UTC(2027, 0, 1) + 9 * HOUR, clock = new Virtual(at), w = new World(mkdtempSync(join(tmpdir(), 'ai-stroll-')), clock.now, clock), s = () => w.state; t.after(() => w.stop())
  Object.assign(w.state, { woke: at, events: [{ at, text: 'Walked to the lake' }], activity: { kind: 'idle', start: at - 5000 } }); Object.assign(w.state.body, { food: 80, water: 80, warm: 80 })
  const { x, z, heading } = s(); let far = 0, went = 0
  for (let i = 0; i < 12; i++) {
    const from = clock.now(); if (!w.stroll(25_000)) continue
    went++; const a = s().activity; assert(a.kind === 'walk' && a.about && walkEnd(a) <= from + 25_000, 'it ends before the next thought')
    for (let k = from; k < walkEnd(a); k += 300) { const p = poseAt(s(), k); far = Math.max(far, Math.hypot(p.x - x, p.z - z)) }
    await clock.run(from + 25_000); assert.deepEqual([s().x, s().z, s().heading], [x, z, heading]); assert.deepEqual(s().activity, { kind: 'idle', start: at - 5000 })
  }
  assert(went >= 4, `went: ${went}`); assert(far > 1 && far < 5, `far: ${far}`); assert.equal(s().events.filter(e => /^Walked/.test(e.text)).length, 1, 'it is no act of his'); assert.doesNotMatch(w.describe(), /[Ww]alked (to|about|round)/)
  assert.equal(w.stroll(3000), false, 'too short'); w.state.body.sick = clock.now() + DAY; assert.equal(w.stroll(25_000), false, 'one who is ill stands still')
})

// ---- with "pace": the rest after what happened, and the money

const RESTS: Rests = { gap: 120_000, near: 25_000, watched: false }, RICH = { today: 0, limit: 1 }
const last = (o: Partial<Last> = {}): Last => ({ at: 0, acts: [], news: false, step: 0, newLines: 1, still: 0, ...o }), act = (took: number, ok = true, worked = true, name = 'x') => ({ name, ok, worked, took })
const rest = (o: Partial<Last>, r: Partial<Rests> = {}) => gapAfter(last(o), RICH, 0, { ...RESTS, ...r }) / 1000

test('pace: the rest follows what happened', () => {
  assert.equal(rest({ acts: [act(0)] }), 15); assert.equal(rest({ acts: [act(60_000, false)] }), 15); assert.equal(rest({ acts: [act(60_000, true, false)] }), 15)
  assert.equal(rest({ acts: [act(60_000)] }), 4); assert.equal(rest({ acts: [act(0), act(60_000)] }), 4); assert.equal(rest({ acts: [act(60_000), act(0)] }), 4, 'one act that took time is enough'); assert.equal(rest({ acts: [act(3000), act(3000)] }), 15)
  assert.equal(rest({}), 40, 'a thought without an act')
  assert.equal(rest({ acts: [act(60_000)], news: true }), 15); assert.equal(rest({ acts: [act(60_000)], step: 3 }), 15); assert.equal(rest({ acts: [act(60_000)], step: 2 }), 4)
  assert.deepEqual([1, 2, 3, 9].map(still => rest({ newLines: 0, still })), [120, 240, 480, 480])
  assert.deepEqual([1, 2, 3].map(still => rest({ acts: [act(0)], newLines: 0, still })), [15, 240, 480], 'one who only looks and finds nothing new gets slower too')
  assert.equal(rest({ newLines: 0, still: 5, step: 4 }), 40, 'pain does not let him rest long'); assert.equal(rest({ newLines: 0, still: 5, news: true }), 15)
  assert.equal(gapAfter(undefined, RICH, 0, RESTS), 120_000)
  assert.deepEqual([rest({ newLines: 0, still: 9 }, { watched: true }), rest({ acts: [act(60_000)] }, { watched: true }), rest({ acts: [act(0)] }, { watched: true })], [25, 4, 15])
})

test('pace: after an act that went well and took time the next thought comes soon', () => {
  const does = (name: string, o: Partial<Last> = {}, r: Partial<Rests> = {}, ok = true, worked = true) => rest({ acts: [act(60_000, ok, worked, name)], ...o }, r)
  for (const name of ['try', 'go_on', 'gather', 'pick_up', 'put_down', 'walk_to', 'rest', 'eat', 'drink', 'wash', 'walk']) {
    assert.equal(does(name), SOON / 1000, name); assert.equal(does(name, {}, {}, false), 15, `${name} that failed`); assert.equal(does(name, {}, {}, true, false), 15, `${name} that did not work`)
    assert.equal(does(name, { news: true }), 15); assert.equal(does(name, { step: 3 }), 15); assert.equal(does(name, { newLines: 0, still: 2 }), 240, 'nothing new: as before')
    assert.equal(does(name, {}, { watched: true }), 4); assert.equal(does(name, {}, { gap: 1000 }), 1, 'never longer than the pause of today')
  }
  assert.equal(rest({ acts: [act(60_000, false, true, 'gather'), act(4000, true, true, 'say')] }), 15, 'what failed counts, also when he spoke after it')
  assert.equal(rest({ acts: [act(0, true, true, 'put_down')] }), 15, 'what took no time')
  assert(gapAfter(last({ acts: [act(60_000, true, true, 'gather')] }), { today: 0.7, limit: 1 }, 0.4, RESTS) > 120_000, 'the money comes first')
})

test('pace: a chain stops at what failed, at what he did not make and at a need that gets worse', () => {
  const good = { ok: true, worked: true }
  assert(!stopsChain(good, [], 2, 2)); assert(!stopsChain(good, [], 3, 1), 'he eats, and then he drinks')
  assert(stopsChain(good, [], 2, 3)); assert(stopsChain({ ok: false, worked: true }, [], 0, 0)); assert(stopsChain({ ok: true, worked: false }, [], 0, 0)); assert(stopsChain(good, ['Ann said: "Hello"'], 0, 0))
  for (const t of [STOPPED, LEFT]) assert.doesNotMatch(t, /\d|should|must|try/)
})

test('pace: what he did not make, of all that can happen', () => {
  const all = [...SHOWN, ...HIDDEN].map(o => o.split('|')[1] ?? o.split('|')[0]!.replaceAll('…', 'thing')), his = all.filter(e => !notHis([e]).length)
  assert.deepEqual(his.filter(e => /^(Saw|The|A) /.test(e) || /fell to pieces|^Became|^Was /.test(e)).sort(), ['Saw a yellow slope far away', 'Saw new flowers open', 'Saw old cuts in a tree', 'Was alive and out of danger, after he was almost dead', 'Was healed by the guardian angel. He does not know it', 'Was hungry until it hurt, from the morning until the evening. Fish from the fish trap ended it', 'Was out of danger', 'Was well after eating thing for the first time', 'Was well again'])
  assert.deepEqual(all.filter(e => notHis([e]).length && !/(?:^(?:Saw|The|A|Became|Was) )|(?:fell to pieces$)/.test(e)), ['Found thing in a leaf', 'Got a small wound', 'Woke up all at once'], 'the leaf is a gift that lay there')
  assert.deepEqual(notHis(['Walked to the lake', 'Bo said: "Walked to the lake"', 'Said: "Saw a duck on the water"', STAR]), ['Bo said: "Walked to the lake"', STAR])
})

test('pace: the day of the purse', () => {
  for (const day of ['2027-01-10', '2027-07-10', '2027-03-28', '2027-10-31']) { // the last two: the clocks change
    let was = dayGone(Date.parse(`${day}T12:00Z`) - DAY * 3), on = '', turns = 0
    for (let t = Date.parse(`${day}T12:00Z`) - DAY * 3; t < Date.parse(`${day}T12:00Z`) + DAY * 3; t += 60_000) {
      const g = dayGone(t), d = dayIn(t); assert(g >= 0 && g < 1)
      if (on && d !== on) { turns++; assert(was > 0.999 && g < 0.001, `${day}: it begins again with the day of the purse`) }
      was = g; on = d
    }
    assert.equal(turns, 2)
  }
})

type Kind = 'quiet' | 'busy' | 'restless' | 'round'
/** How long the cache keeps a request: all of it for five minutes, all for an hour, or the tools and the first text for an hour and the conversation for five minutes. */
type Keep = 'five' | 'hour' | 'both'
type Sim = { kind?: Kind; usd?: number; keep?: Keep; limit?: number; dream?: number; from?: string; days?: number; watched?: (hour: number) => boolean; voices?: (hour: number) => number; early?: number; sense?: boolean; price?: number; clock?: (t: number) => number }
const HOURS = new Map<number, { day: string; gone: number }>()
/** dayIn() and dayGone(), asked once for each hour: the test asks each second. */
const oslo = (t: number) => { const h = Math.floor(t / 3_600_000), k = HOURS.get(h) ?? { day: dayIn(h * 3_600_000), gone: dayGone(h * 3_600_000) }; HOURS.set(h, k); return { day: k.day, gone: k.gone + (t - h * 3_600_000) / 86_400_000 } }
const BASE = 6500, FIRST_LOOK = 3000, MORE = 650, OUT = 450, FULL = 6000 // tokens: the tools and the first text, the first look, what one thought adds, his answer, and what a conversation holds before it starts again. In the middle a request has 12,500, as in his real life
/** What each thought costs with the true prices of the cache. An entry lives so long from the start of the request that wrote or read it last. at: the start of this one. */
function bill(keep: Keep): (at: number) => number {
  let talk = 0, base = -Infinity, all = -Infinity
  const ttl = (hour: boolean) => (hour ? 3_600_000 : 300_000), hourBase = keep !== 'five', hourAll = keep === 'hour'
  return at => {
    const first = !talk || talk > FIRST_LOOK + FULL
    if (first) { talk = FIRST_LOOK; all = -Infinity }
    const hit = at - all < ttl(hourAll) ? BASE + talk - MORE : at - base < ttl(hourBase) ? BASE : 0, wrote = BASE + talk - hit, inBase = hourBase && !hit ? BASE : 0, hour = hourAll ? wrote : inBase
    base = all = at; talk += MORE
    return priceOf('claude-haiku-5-5', { input_tokens: 0, cache_read_input_tokens: hit, cache_creation_input_tokens: wrote, cache_creation: { ephemeral_1h_input_tokens: hour, ephemeral_5m_input_tokens: wrote - hour }, output_tokens: OUT } as Anthropic.Usage)
  }
}
const DEAREST = dreamCost('claude-sonnet-5-6'), LONGEST_THOUGHT = dearest('claude-haiku-5-5')
/** Days outside with the true rules and no mind. His nights cost a dream each. watched, voices: by the hour in Oslo, and voices is how many in an hour. An answer takes 5 seconds. early: dollars for the dreams just after each midnight. sense: the line leaves free what the longest dream costs, and his day ends when the longest thought does not fit any more, as in Mind.live(). Without it his day ends at the limit. A thought that has begun is paid in full. price: all prices are so many times higher. round: the same two acts again and again, both good, and something is always new. noon: the longest rest before noon. */
function live({ kind = 'busy', price = 1, usd: each = 0.0007, keep, limit = 1, dream: night_ = 0.02, from = '2027-01-09T23:00Z', days = 1, watched = () => false, voices = () => 0, early: first = 0, sense = false, clock = t => t }: Sim) {
  const costs = keep && bill(keep), dream = night_ * price, early = first * price, dear = DEAREST * price, over = () => (sense ? today() + LONGEST_THOUGHT * price > limit : today() >= limit); let usd = each * price
  let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const start = Date.parse(from), end = start + days * 24 * 3_600_000, paid = new Map<string, number>()
  const lay = [[], []] as [number[], number[]]
  let t = start, thoughts = 0, answers = 0, unheard = 0, longest = 0, noon = 0, waited = 0, on = '', next = start, l: Last | undefined, slept = -1, still = 0
  const today = () => paid.get(oslo(clock(t)).day) ?? 0, pay = (n: number) => { const d = oslo(clock(t)).day; paid.set(d, (paid.get(d) ?? 0) + n) }
  for (; t < end; t += 1000) {
    const now = clock(t), hour = oslo(now).gone * 24, h = hourOf(now), voice = chance() < voices(hour) / 3600
    if (early && oslo(now).day !== on) { on = oslo(now).day; pay(early) }
    if (voice) { if (!over()) { answers++; pay(usd) } else unheard++ }
    if (h >= 22 || h < 6) { const night = Math.floor((now - 6 * 3_600_000 + 2 * HOUR) / DAY); if (night !== slept && today() + (sense ? Math.max(dream, dear) : dream) <= limit) { slept = night; pay(dream) } waited = 0; continue } // the dream comes when he falls asleep
    if (t < next) continue
    waited += 1000; longest = Math.max(longest, waited); if (hour < 12) noon = Math.max(noon, waited)
    if (over()) continue
    if (l && l.at > now) l.at = now // the clock was put back
    const gap = gapAfter(l, { today: today(), limit }, oslo(l?.at ?? now).gone, { ...RESTS, watched: watched(hour), ...(sense && { dream: dear }) })
    if (l && l.at + gap > now) continue
    if (costs) usd = costs(t)
    pay(usd); thoughts++; waited = 0
    const x = chance(), took = kind === 'round' ? (thoughts % 2 ? 18_000 : 0) : kind === 'restless' ? 0 : kind === 'quiet' ? (x < 0.3 ? 60_000 : -1) : x < 0.45 ? 0 : x < 0.85 ? 20_000 + chance() * 60_000 : 300_000, fresh = kind !== 'quiet' || took > 0 || chance() < 0.2
    still = fresh ? 0 : still + 1; next = t + 5000 + Math.max(0, took)
    l = { at: clock(next), acts: took < 0 ? [] : [act(took, true, true, took === 300_000 ? 'rest' : 'gather')], news: false, step: 0, newLines: fresh ? 1 : 0, still, ...(kind === 'round' && { round: lately(lay[thoughts % 2]!, now) }) }
  }
  return { thoughts, answers, unheard, longest: longest / 60_000, noon: noon / 1000, most: Math.max(...paid.values()), cost: [...paid.values()].reduce((a, b) => a + b, 0) }
}
/** The same stuff lay just so: how often in the last two hours of his. */
const lately = (all: number[], now: number) => { const n = all.filter(at => at <= now && now - at < 2 * HOUR).length; all.push(now); return n }
const SUMMER = '2027-07-09T22:00Z' // midnight in Oslo, and there he falls asleep 40 minutes before the next one

test('pace: a whole day without visitors stays under its part of the limit, by one thought at most', () => {
  for (const from of ['2027-01-09T23:00Z', SUMMER, '2027-01-10T11:00Z', '2027-03-26T23:00Z', '2027-10-29T22:00Z']) for (const usd of [0.0003, 0.0007, 0.0012]) for (const kind of ['quiet', 'busy', 'restless'] as const) for (const limit of usd === 0.0007 ? [1, 0.5] : [1]) {
    const r = live({ from, usd, kind, limit, days: 3 }), what = `${from} ${usd} ${kind} ${limit}: ${JSON.stringify(r)}`
    assert(r.most <= REST * limit + usd, what)
    if (limit === 1) assert(r.longest < 10, `he does not stand still: ${what}`)
  }
  for (const usd of [0.002, 0.003]) { const r = live({ usd, kind: 'restless', days: 2 }); assert(r.most < CAREFUL, `dearer than we know: ${JSON.stringify(r)}`) }
})

test('pace: with the true prices of the cache a rest of more than five minutes does not make the next thought dear', () => {
  for (const limit of [1, 0.5, 0.3, 0.15]) for (const kind of ['quiet', 'busy', 'restless'] as const) {
    const o = { kind, limit, days: 3, dream: limit / 20 }, each = (r: ReturnType<typeof live>) => (r.cost - 9 * o.dream) / r.thoughts, hour = live({ ...o, keep: 'hour' }), five = live({ ...o, keep: 'five' }), what = `${limit} ${kind}: ${JSON.stringify([hour, five])}`
    assert(each(hour) < THOUGHT * 0.55, `the usual thought is half of a dear one: ${what}`); assert(hour.most <= REST * limit + 0.0025, what)
    if (limit === 1) assert(hour.longest < 10, what)
    if (kind !== 'restless' || limit < 0.5) assert(each(hour) < each(five) * 0.85, `less than with five minutes: ${what}`); else assert(each(hour) < each(five) * 1.2, `he never rests long, and then it costs a little more: ${what}`)
  }
})

test('pace: somebody who watches all day leaves money for the visitors of the evening', () => {
  for (const from of ['2027-01-09T23:00Z', SUMMER]) for (const usd of [0.0007, 0.0012]) for (const kind of ['busy', 'restless'] as const) {
    const alone = live({ from, usd, kind, watched: () => true }); assert(alone.most <= CAREFUL + usd, JSON.stringify(alone)); assert(alone.longest < 10)
    const r = live({ from, usd, kind, watched: () => true, voices: h => (h >= 18 && h < 22 ? 30 : 0) }); assert(r.answers > 90 && !r.unheard && r.most < 1, JSON.stringify(r))
    const late = live({ from, usd, kind, watched: h => h >= 17 && h < 22 }); assert(late.most <= CAREFUL + usd)
    if (kind === 'restless') assert(late.thoughts > live({ from, usd, kind }).thoughts, 'who comes in the evening sees more of him')
  }
})

test('pace: after many visitors in the morning he goes on slowly, and still has an answer in the evening', () => {
  for (const usd of [0.0007, 0.0012]) {
    const r = live({ usd, sense: true, voices: h => (h >= 7 && h < 11 ? 0.11 / usd : h >= 18 && h < 22 ? 20 : 0) }); assert(!r.unheard, JSON.stringify(r)); assert(r.most > REST && r.most < 1, JSON.stringify(r)); assert(r.longest < 10)
  }
})

test('pace: two dreams just after midnight do not make him stand still in the morning', () => {
  for (const from of ['2027-01-09T23:00Z', SUMMER]) for (const sense of [true, false]) for (const usd of [0.0005, 0.0006]) {
    for (const limit of [1, 2]) { const r = live({ from, usd, sense, limit, early: 0.16, dream: 0 }); assert(r.noon <= (limit === 1 ? 130 : 20), `${limit}: ${JSON.stringify(r)}`); assert(r.most < CAREFUL) } // he works quickly, so with one dollar he meets the line before noon
  }
  // His real 29 December 2026: at 10:16 he had used 0.25, two dreams in it, and waited 5 minutes after each act.
  assert.equal(gapAfter(last({ acts: [act(60_000)] }), { today: 0.25, limit: 1 }, (10 * 60 + 16) / (24 * 60), { ...RESTS, dream: DEAREST }), SOON)
})

test('pace: the limit holds in each case, and in the evening there is still an answer', () => {
  const evening = (h: number) => (h >= 18 && h < 23 ? 10 : 0), at = (h: number) => h >= 17 && h < 23
  for (const from of ['2027-01-09T23:00Z', SUMMER]) for (const kind of ['quiet', 'busy', 'restless'] as const) for (const watched of [() => false, at, () => true]) for (const early of [0, 0.16]) for (const usd of [0.0006, 0.0012, 0.002, 0.003]) {
    const r = live({ from, kind, usd, watched, early, dream: 0.08, sense: true, voices: evening, days: 2 }), what = `${from} ${kind} ${early} ${usd} ${watched}: ${JSON.stringify(r)}`
    assert(r.most <= 1, what); if (usd < 0.003) assert(r.answers > 70 && !r.unheard && r.most < 0.92, what) // five times the usual price all day long: only the limit itself is sure
  }
})

test('pace: with two dollars a dear day never passes the limit, and in the evening there is still an answer', () => {
  const evening = (h: number) => (h >= 18 && h < 23 ? 10 : 0)
  for (const from of ['2027-01-09T23:00Z', SUMMER]) for (const kind of ['quiet', 'busy', 'restless', 'round'] as const) for (const price of [1, 3, 5]) for (const watched of [() => false, () => true]) {
    const r = live({ from, kind, price, watched, limit: 2, usd: 0.0006, dream: 0.066, early: 0.16, sense: true, voices: evening, days: 2 }), what = `${from} ${kind} ${price} ${watched}: ${JSON.stringify(r)}`
    assert(r.most <= 2, what); assert(r.answers > 80 && (price === 5 || !r.unheard), what); // with prices five times as high the last hour can be without an answer
    if (price < 5) assert(r.longest < 10, what)
  }
})

// He takes sticks up and lays them down again, all day. Each look has a new line, so the pauses for "nothing new" do not come.
test('pace: a round of acts that work and are of no use soon gets the long pauses', async () => {
  const at: number[] = [], usd = 0.0012, dir = mkdtempSync(join(tmpdir(), 'ai-round-'))
  await life({ dir: join(dir, 'l'), days: 3, seed: 420, life: 1, usd, grow: ['drive', 'needs', 'pace', 'sense'], policy: w => [w.state.carry.stick ? { name: 'put_down', input: { what: 'sticks' } } : { name: 'gather', input: { what: 'sticks' } }], watch: (w, clock) => {
    const s = w.state; s.heaps.push({ id: 'h1', x: s.x + 1, z: s.z, has: { stick: { n: 3, old: 0, wet: 0 } } })
    return p => { Object.assign(s.body, { food: 90, water: 90, warm: 80, health: 100 }); Object.assign(s, { relieved: clock.now(), washed: clock.now(), drank: clock.now() }); if (!p.output_config?.format) at.push(clock.now()) }
  } })
  const gaps = at.slice(1).map((t, i) => t - at[i]!), days = new Map<string, number>(); for (const t of at) days.set(dayIn(t), (days.get(dayIn(t)) ?? 0) + usd)
  assert(gaps.slice(0, 3).every(g => g < 30_000), `${gaps.slice(0, 12)}`); assert(gaps.slice(8, 30).every(g => g >= 120_000), `${gaps.slice(0, 60)}`); assert(gaps.slice(3, 100).every(g => g >= 40_000), 'also when a need hurts'); for (const [d, n] of days) assert(n <= REST + usd, `${d}: ${n}`)
  // With two dollars and nobody there, the pauses alone keep him far under the line.
  const two = live({ kind: 'round', usd, limit: 2, dream: 0, sense: true, days: 2 }); assert(two.most < 0.4, JSON.stringify(two))
  for (const [limit, watched] of [[1, false], [1, true], [2, false], [2, true]] as const) { const r = live({ kind: 'round', usd, limit, dream: 0, sense: true, days: 2, watched: () => watched }); assert(r.most <= (watched ? CAREFUL : REST) * limit + usd, JSON.stringify(r)); assert(r.longest < 10) }
})

test('pace: the rest after a round, and work that is none', () => {
  const o = { acts: [act(60_000)] }; assert.deepEqual([0, 1, 2, 3, 4, 9].map(round => rest({ ...o, round })), [4, 4, 40, 120, 240, 240]); assert.equal(rest({ ...o, round: 9, news: true }), 15); assert.equal(rest({ ...o, round: 9, step: 3 }), 40, 'pain does not let him rest long'); assert.equal(rest({ ...o, round: 9 }, { watched: true }), 25)
  const g = (all: Record<string, number>) => Object.fromEntries(Object.entries(all).map(([k, n]) => [k, { n, old: 0, wet: 0 }]))
  /** Moments one after the other: his paws, and what lies at each metre. Gives the most that one of them says. */
  type At = [paws: Record<string, number>, ground: Record<number, Record<string, number>>, works?: boolean]
  const most = (all: At[], each = MINUTE * 5) => { const r = new Rounds(); return Math.max(...all.map(([paws, ground, works], i) => r.after({ carry: g(paws), heaps: Object.entries(ground).map(([x, has]) => ({ id: x, x: Number(x), z: 0, has: g(has) })) }, i * each, works))) }
  const up: At = [{ stick: 3 }, {}], down: At = [{}, { 0: { stick: 3 } }], turns: At[] = [up, down, up, down, up, down]
  assert.equal(most(turns.slice(0, 4)), 1); assert.equal(most(turns), 2); assert.equal(most(turns, HOUR), 0, 'over a long time it is no round')
  assert.equal(most([up, down, up, [{}, { 30: { stick: 3 } }], up]), 2, 'also when he lays them somewhere else each time')
  assert.equal(most([0, 1, 2].flatMap((): At[] => [[{ axe: 1 }, { 0: { berry: 3 } }], [{ berry: 3 }, { 0: { axe: 1 } }]])), 2, 'two kinds in turns, and nothing comes in')
  assert.equal(most([...turns.slice(0, 4), [{}, { 0: { stick: 3 } }, true], up, down]), 1, 'he worked with it')
  for (const [what, all] of Object.entries<At[]>({
    'six loads from the wood to the house': [0, 1, 2, 3, 4, 5].flatMap((n): At[] => [[{ stick: 3 }, { 0: { stick: 18 - 3 * n }, 60: { stick: 3 * n } }], [{}, { 0: { stick: 18 - 3 * n }, 60: { stick: 3 * n + 3 } }]]),
    'six loads that grow in the wood': [0, 1, 2, 3, 4, 5].flatMap((n): At[] => [[{ stick: 3 }, { 60: { stick: 3 * n } }], [{}, { 60: { stick: 3 * n + 3 } }]]),
    'until his paws are full': [1, 2, 3, 4, 5, 6].map((n): At => [{ stick: n }, {}]),
    'fish after fish': [0, 1, 2, 3, 4].flatMap((n): At[] => [[{ fish: 5 - n, 'cooked fish': n }, {}, true]]),
    'one fish after the other out of the trap, cooked and eaten': [0, 1, 2, 3].flatMap((): At[] => [[{ fish: 1 }, {}], [{ 'cooked fish': 1 }, {}, true], [{}, {}]]),
    'beam after beam': [0, 1, 2, 3].flatMap((n): At[] => [[{ pole: 1, vine: 2 }, { 0: { pole: 4 - n } }], [{}, { 0: { pole: 4 - n } }, true]]),
    'an axe that he lays down to gather berries, and takes up after it': [0, 1, 2, 3, 4].flatMap((n): At[] => [[{ axe: 1, berry: n }, {}], [{ berry: n }, { 0: { axe: 1 } }], [{ berry: n + 1 }, { 0: { axe: 1 } }]]),
    'a stone that he takes up for each work': [0, 1, 2, 3].flatMap((): At[] => [[{ stone: 1 }, {}], [{ stone: 1 }, {}, true], [{}, { 0: { stone: 1 } }]]),
  })) assert(most(all) < ROUND, what)
})

test('pace: the governor', () => {
  const g = (today: number, gone: number, r: Partial<Rests> = {}, limit = 1) => gapAfter(last({ acts: [act(0)] }), { today, limit }, gone, { ...RESTS, ...r })
  assert.equal(g(0.04, 0), QUICK, 'after midnight he begins quick'); assert.equal(g(0, 0.9), QUICK)
  assert(g(0.45, 0.45) > AFTER); assert.equal(g(0.45, 0.45, { watched: true }), QUICK)
  const most = (THOUGHT * 86_400_000) / HELD
  for (const today of [0.59, 0.6, 0.79, 0.85, 0.999]) for (const gone of [0, 0.3, 0.6]) { const ms = g(today, gone); assert(ms >= 120_000 && ms <= most + 1, `${today} ${gone}: ${ms}`) }
  assert(g(0.9, 0.999) <= 0.001 * 86_400_000 + 1, 'not longer than until midnight')
})

test('pace: no limit, a very small one and a wrong clock are safe', () => {
  for (const limit of [0, -1, NaN, 1e-9, 0.001, 0.01, 0.1, 1, 1e9]) for (const today of [0, 1e-6, 0.05, 1, 2, NaN]) for (const gone of [0, 0.5, 1, -1, 2, NaN]) for (const watched of [true, false]) {
    const ms = gapAfter(last({ acts: [act(0)] }), { today, limit }, gone, { ...RESTS, watched }); assert(ms >= QUICK && ms <= 86_400_000, `${limit} ${today} ${gone}: ${ms}`)
  }
  for (const limit of [0.002, 0.01, 0.05, 0.1, 0.2]) { const r = live({ limit, dream: 0, kind: 'restless', days: 2 }); assert(r.thoughts > 0 && r.most <= REST * limit + 0.0007, `${limit}: ${JSON.stringify(r)}`) }
  const T = Date.parse('2027-01-10T12:00Z') // the clock of the computer goes a day on, or back, and half a day
  for (const by of [24, -24, 12, -12, 1, -1]) { const r = live({ kind: 'restless', days: 2, clock: t => (t < T ? t : t + by * 3_600_000) }); assert(r.most <= REST + 0.0007, `${by}: ${JSON.stringify(r)}`); assert(r.longest < 10, `${by}: ${JSON.stringify(r)}`) }
})

test('pace: what lies some steps away he goes to and takes in one act', async t => {
  const clock = new Virtual(Date.UTC(2027, 0, 1) + 10 * HOUR), dir = mkdtempSync(join(tmpdir(), 'ai-near-')), ON: Grow[] = ['drive', 'needs', 'pace'], sub = (n: string) => mkdtempSync(join(dir, n)); t.after(() => setGrow([]))
  type Set = { grow?: Grow[]; away?: number; has?: string; name?: string; input?: Record<string, unknown>; set?: (w: World, x: number, z: number) => void; then?: (w: World) => void }
  const life = async ({ grow = ON, away = 5, has = 'stick', name = 'gather', input = { what: 'sticks' }, set, then }: Set) => {
    setGrow(grow); const w = new World(sub('w-'), clock.now, clock), journal = new Journal(sub('j-')); t.after(() => w.stop())
    const [x, z] = spot(12, 1, 2.2); Object.assign(w.state, { x, z, heading: 0, woke: clock.now(), built: [], items: [], taken: {}, carry: {}, heaps: [{ id: 'h1', x: x + away, z, has: { [has]: { n: 3, old: 0, wet: 0 } } }], events: [{ at: clock.now(), text: 'Woke up' }] }); Object.assign(w.state.body, { food: 40, water: 60, warm: 80 }); set?.(w, x, z)
    const create = async () => ({ content: [{ type: 'tool_use', id: 'a', name, input }], stop_reason: 'tool_use', usage }) as unknown as Anthropic.Message
    const thought = new Mind({ world: w, client: { messages: { create } }, purse: new Purse(sub('p-'), 1, clock.now), memory: new Memory(sub('m-')), journal, see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0 }).think()
    await clock.run(clock.now() + 1500); then?.(w); await clock.run(clock.now() + HOUR); await thought
    return { w, says: journal.steps.findLast(s => s.kind === 'thought')!.did![0]!.result!, went: Math.hypot(w.state.x - x, w.state.z - z) }
  }
  const near = await life({}); assert.equal(near.says, 'You walked to the sticks. You have 3 sticks now.'); assert.equal(near.w.state.carry.stick!.n, 3)
  assert.match((await life({ has: 'nuts', name: 'eat', input: { what: 'nuts' } })).says, /^You walked to the nuts\. You ate /)
  assert.match((await life({ name: 'pick_up', input: { thing: 'The red cup' }, set: (w, x, z) => { w.state.items = [{ id: 'cup', name: 'red cup', text: '', x: x + 5, z } as never] } })).says, /^You walked to the red cup\. You hold the red cup/)
  // Also what he only wants to see closely.
  const cup = (away: number) => (w: World, x: number, z: number) => { w.state.heaps = []; w.state.items = [{ id: 'cup', name: 'red cup', text: '', x: x + away, z } as never] }, sees = { name: 'look_at', input: { target: 'red cup' } }
  const seen = await life({ ...sees, set: cup(6) }); assert.match(seen.says, /^You walked to the red cup\. (?!.*too far away)/); assert(seen.went > 4)
  for (const o of [{ set: cup(20) }, { set: cup(6), grow: [] as Grow[] }]) { const r = await life({ ...sees, ...o }); assert.match(r.says, /^The red cup is too far away to see it well/); assert(r.went < 0.5) }
  const alone = SOURCES.find(o => o.what === 'flat stone' && !blocked(o.at[0] + 6, o.at[1]) && !waterNear(o.at[0] + 3, o.at[1], 3))!
  const stones = await life({ name: 'look_at', input: { target: 'flat stones' }, set: w => { w.state.heaps = []; Object.assign(w.state, { x: alone.at[0] + 6, z: alone.at[1] }); w.state.seen.things = { [alone.id]: 3 } } }); assert.match(stones.says, /^You walked to the flat stones\. (?!.*too far away)/)
  for (const o of [{ away: 20 }, { grow: [] as Grow[] }, { input: { what: 'reeds' } }]) { const r = await life(o); assert.match(r.says, /^There are no (sticks|reeds) within reach\./); assert(r.went < 0.5, r.says) }
  // A spot far away with the same name is not where he goes.
  const named = await life({ set: (w, x, z) => { w.state.seen.own = [{ name: 'Sticks', at: [x - 40, z] }] } }); assert.equal(named.w.state.carry.stick?.n, 3); assert(named.went < 6)
  // The river: he goes to its water, and not to what lies on the other bank.
  const free = blocked, banks: [number, number][] = []; for (let x = -150; x < 150 && !banks.length; x += 2) for (let z = -150; z < 150; z += 2) if (!free(x, z) && !free(x + 9, z) && free(x + 4.5, z) && waterNear(x + 4.5, z, 0.3) && !waterNear(x, z, 1.6) && !waterNear(x + 9, z, 1)) { banks.push([x, z]); break }
  assert(banks[0]); const there = (w: World) => { Object.assign(w.state, { x: banks[0]![0], z: banks[0]![1] }); Object.assign(w.state.heaps[0]!, { x: banks[0]![0] + 9, z: banks[0]![1] }) }
  const over = await life({ set: there }); assert.match(over.says, /^There are no sticks within reach\./); assert.equal(over.w.state.x, banks[0]![0])
  assert.match((await life({ name: 'drink', input: {}, set: there })).says, /^You walked to the water\. You drank water\./)
  assert.match((await life({ name: 'wash', input: {}, set: there })).says, /^You walked to the water\. (?!There is no water)/)
  // A voice on the way ends it after the walk, and what he cannot know stays unknown.
  const voice = await life({ then: w => { w.hear('Stop! Do not touch them.', 'Ann') } }); assert.equal(voice.says, 'You walked to the sticks.'); assert.equal(voice.w.state.carry.stick, undefined)
  const trap = await life({ has: 'fish', input: { what: 'fish' }, set: (w, x, z) => { w.state.built = [{ id: 'b1', what: 'fish trap', name: 'fish trap', x: x + 5, z, turn: 0, work: 1, left: 0, mix: { reed: 6 }, craft: 0.5, wear: 0 } as never]; w.state.heaps[0]!.in = 'b1' } }); assert.match(trap.says, /^There (is|are) no fish within reach\./); assert(trap.went < 0.5)
  // With "sense" he also goes to the place of his that he lays something on.
  const SENSE: Grow[] = [...ON, 'sense'], built = (what: string, x: number, z: number, more = {}) => ({ id: 'b1', what, name: what, x, z, turn: 0, work: 1, left: 0, mix: {}, craft: 0.5, wear: 0, at: 0, ...more }) as never
  const lays = (on: string, what = '4 bunches of herbs', more: Partial<Set> = {}, kind = 'drying rack', away = 6, has: Record<string, number> = { herbs: 4 }) => life({ grow: SENSE, name: 'put_down', input: { what, on }, ...more, set: (w, x, z) => {
    Object.assign(w.state, { heaps: [], built: kind === 'fire' ? [] : [built(kind, x + away, z)], fires: kind === 'fire' ? [{ id: 'f1', x: x + away, z, until: clock.now() + 5 * HOUR, at: clock.now() }] : [], carry: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }); more.set?.(w, x, z)
  } })
  for (const on of ['drying rack', 'the rack', 'on my drying rack']) { const r = await lays(on); assert.match(r.says, /^You walked to the drying rack\. 4 bunches of herbs hang on the drying rack now\./, `${on}: ${r.says}`); assert.equal(r.w.state.carry.herbs, undefined); assert(r.went > 3) }
  const fed = await lays('on the fire', '2 sticks', {}, 'fire', 6, { stick: 2 }); assert.match(fed.says, /^You walked to the fire\. 2 sticks went into the fire\./)
  const full = await lays('basket', '4 bunches of herbs', { set: (w, x, z) => { w.state.built = []; w.state.heaps = [{ id: 'h2', x: x + 6, z, into: 'basket', has: { basket: { n: 1, old: 0, wet: 0 } } } as never] } }); assert.match(full.says, /^You walked to the basket\. 4 bunches of herbs are in the basket now/)
  const home = await lays('in the shelter', '4 bunches of herbs', { set: (w, x, z) => { w.state.built = ['frame', 'cover'].map((what, i) => built(what, x + 6, z, { id: `b${i + 1}`, site: 's1', mix: {} })) } }); assert.match(home.says, /^You walked to the shelter\. 4 bunches of herbs lie on the /)
  const spoon = await lays('table', 'tin spoon', { set: (w, x, z) => { w.state.items = [{ id: 'spoon', name: 'tin spoon', text: '', x, z } as never]; w.state.holding = 'spoon' } }, 'table', 6, {}); assert.equal(spoon.says, 'You walked to the table. You put down the tin spoon.'); assert.equal(spoon.w.state.items[0]!.on, 'b1')
  // A voice on the way: he still has them, and he hears so. Far away, over the water, at his trap and without "sense" nothing is new.
  const called = await lays('drying rack', '4 bunches of herbs', { then: w => { w.hear('Stop! Wait for me.', 'Ann') } }); assert.equal(called.says, 'You walked to the drying rack. You still hold 4 bunches of herbs.'); assert.equal(called.w.state.carry.herbs!.n, 4)
  const across = (w: World) => { Object.assign(w.state, { x: banks[0]![0], z: banks[0]![1], built: [built('drying rack', banks[0]![0] + 9, banks[0]![1])] }) }
  for (const r of [await lays('drying rack', '4 bunches of herbs', {}, 'drying rack', 20), await lays('drying rack', '4 bunches of herbs', { grow: ON }), await lays('fish trap', '4 bunches of herbs', {}, 'fish trap'), await lays('drying rack', '4 bunches of herbs', { set: across })]) { assert.match(r.says, /^The (drying rack|fish trap) is too far away to reach\./); assert.equal(r.w.state.carry.herbs!.n, 4); assert.equal(r.w.state.events.some(e => /^Walked/.test(e.text)), false) }
  assert.match((await lays('drying rack', '3 roots')).says, /^You have no roots in your paws\./)
})

test('pace: what he can do says that he walks to what is near, for just the acts for which he does', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-says-')), w = new World(dir); t.after(() => { setGrow([]); w.stop() })
  const says = (grow: Grow[]) => { setGrow(grow); return toolsFor(w).filter(o => /you walk there first, in the same act/.test(o.description!)) }
  assert.deepEqual(says(['drive', 'needs']), []); const all = says(['drive', 'needs', 'pace'])
  assert.deepEqual(all.map(o => o.name).sort(), ['drink', 'eat', 'gather', 'look_at', 'pick_up', 'wash']); assert(all.every(o => !/within reach/.test(o.description!)))
  const put = says(['drive', 'needs', 'pace', 'sense']).find(o => o.name === 'put_down')!; assert.match(put.description!, / When the place is some steps away, you walk there first, in the same act\.$/); assert.doesNotMatch(JSON.stringify(put), /within reach/)
})
