/** The steps of his needs, and every sentence about them: true for his body, worse at each step, and never advice. */
import './home.ts' // always the same land
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { freshBody, reasons, step, type Round } from '../src/shared/body.ts'
import { DAY, dayOf, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { mayReachHim } from '../src/shared/grow.ts'
import type { Built, Heap } from '../src/shared/made.ts'
import { BAD_TIME, DULL_AFTER, eases, EDGES, episodeEvent, FEELS, foodFor, hoursLeft, KILLING, lessonSays, MOST_NEEDS, NEED_KEYS, needLines, needStep, PULSE, pulseOf, SHAKES, sinceWords, slows, strays, STRAYS, TAILS, TOMORROW, tomorrowSays, worstFirst, type Episode, type NeedKey, type NeedNow, type NeedStep } from '../src/shared/need.ts'
import type { State } from '../src/shared/state.ts'

const ADVICE = /\b(should|shall|must|need|needs|have to|has to|ought|try|could|maybe|perhaps|(?<!\blets? )go|find|look for|better)\b/i
const FEAR = /\b(afraid|fear|death|die|starve|kill)\b/i, PAIN = /\b(hurts?|pain|aches?|burns?|stings?|sore|cramps?|closes like a fist|bites)\b/i
const MIDNIGHT = until(0, 0) + 40 * DAY, on = (day: number, hour: number) => MIDNIGHT + day * DAY + hour * HOUR
const says = (t: string) => { assert(mayReachHim(t), t); assert.doesNotMatch(t, ADVICE, t); assert.doesNotMatch(t, /\s$|^\s| {2}|undefined|\{|…/, t); assert.match(t, /[.]$/) }
const now = (o: Partial<NeedNow> & { key: NeedKey; step: NeedStep }): NeedNow => ({ since: on(0, 9), pulse: 0, at: on(0, 9), level: 20, before: 20, ...o })
const line = (o: Partial<NeedNow> & { key: NeedKey; step: NeedStep }) => needLines([now(o)])[0]!

test('each edge: downward at once, upward only five points over it', () => {
  for (const key of NEED_KEYS) for (const [i, e] of EDGES[key].entries()) {
    const at = (level: number, was?: number) => needStep(key, level, was as NeedStep | undefined), n = i + 1
    assert.deepEqual([at(e), at(e - 0.1), at(e - 0.1, i), at(e, n), at(e + 4.9, n), at(e + 5, n)], [i, n, n, n, n, Math.max(i, at(e + 5))], `${key} ${e}`)
  }
  assert.equal(needStep('food', 3), 4); assert.equal(needStep('food', 28, 4), 2); assert.equal(needStep('food', 12, 4), 4); assert.equal(needStep('food', 90, 4), 0)
  assert.equal(needStep('clean', 0), 3); assert.equal(needStep('sleep', 0), 3) // these have no critical step
})

test('a night from where it begins to press ends at most one step worse', () => {
  const round: Round = { air: 20, rain: 0, wind: 0, fire: 0, roof: 1, walls: 1, bed: 5, asleep: true, still: false, dirty: false, tired: false }
  for (const key of ['food', 'water'] as const) { const b = { ...freshBody(0), [key]: EDGES[key][1]! - 0.1 }; for (let i = 1; i <= 48; i++) step(b, round, 1 / 6, i * 10 * MINUTE); assert(needStep(key, b[key], 2) <= 3, `${key} ${b[key]}`) }
})

test('the hours left, and what harms him first comes first', () => {
  const b = { food: 10, water: 12, warm: 70 }
  assert.equal(hoursLeft(b, 'food').toFixed(1), '4.8'); assert.equal(hoursLeft(b, 'water').toFixed(1), '3.6'); assert.equal(hoursLeft({ ...b, warm: 14 }, 'warm'), 0); assert(hoursLeft({ ...b, warm: 20 }, 'food') < 4)
  for (const key of ['sleep', 'toilet', 'clean'] as const) assert.equal(hoursLeft(b, key), Infinity)
  const order = (...all: [NeedKey, NeedStep][]) => worstFirst(all.map(([key, step]) => ({ key, step })), b).map(o => o.key).join()
  assert.equal(order(['clean', 3], ['sleep', 3], ['food', 3], ['water', 3]), 'water,food,sleep,clean'); assert.equal(order(['water', 2], ['clean', 3]), 'clean,water'); assert.equal(order(), '')
})

test('the pulse: three times in nine hours, six times in two hours, and a third of it when the pain is dull', () => {
  const count = (step: NeedStep, from: number, to: number) => { const all = new Set<number>(); let was = 0; for (let t = from; t < to; t += MINUTE) { const p = pulseOf(step, 0, t); assert(p >= was); was = p; all.add(p) } return all.size }
  assert.equal(count(2, 0, 9 * HOUR), 3); assert.equal(count(4, 0, 2 * HOUR), 6); assert.equal(count(3, 0, 12 * HOUR), 12)
  assert.equal(count(4, DULL_AFTER, DULL_AFTER + 6 * HOUR), 6); assert.equal(count(3, DULL_AFTER, DULL_AFTER + 12 * HOUR), 4); assert.equal(count(2, DULL_AFTER, DULL_AFTER + 27 * HOUR), 3)
  assert.equal(count(1, 0, 90 * HOUR), 1); assert.equal(pulseOf(3, 100, 0), 0)
  assert.deepEqual(([0, 1, 2, 3, 4] as const).map(slows), [1, 1, 1, 0.75, 0.5])
})

test('each step has four ways to say it or more, no two are the same, and it hurts more at each step', () => {
  const all: string[] = []
  for (const key of NEED_KEYS) {
    const { steps, dull, eases } = FEELS[key]
    assert.equal(!!steps.critical, KILLING.includes(key)); assert.equal(3 + Number(!!steps.critical), EDGES[key].length); assert.equal(!!dull?.critical, !!steps.critical)
    for (const list of [...Object.values(steps), ...Object.values(dull ?? {}), eases]) { assert(list.length >= 4); all.push(...list) }
    for (const t of [...steps.notices, ...steps.presses, ...dull?.presses ?? []]) { assert.doesNotMatch(t, PAIN, t); assert.doesNotMatch(t, FEAR, t); assert(t.split(' ').length <= 15, t) }
    for (const t of steps.hurts) { assert.match(t, PAIN, t); assert(t.split(' ').length <= 18, t) }
    for (const t of [...steps.hurts, ...dull?.hurts ?? [], ...eases]) assert.doesNotMatch(t, FEAR, t)
    for (const t of [...steps.critical ?? [], ...dull?.critical ?? []]) { assert.match(t, FEAR, t); assert(t.split(' ').length <= 25, t) }
  }
  all.push(...STRAYS, ...Object.values(TAILS).flat(), ...TOMORROW.flatMap(o => { assert(o.says.length >= 4); return o.says }))
  assert.equal(new Set(all).size, all.length)
  for (const list of [...NEED_KEYS.flatMap(k => { const { steps, dull, eases } = FEELS[k]; return [...Object.values(steps), ...Object.values(dull ?? {}), eases] }), ...TOMORROW.map(o => o.says)]) { const first = list.map(t => t.split(' ').slice(0, 4).join(' ')); assert.equal(new Set(first).size, first.length, first.join('\n')) } // other words, not one word changed
  for (const t of all) assert.doesNotMatch(t, /\b(slow(er|ly)?|weak|heavy|stiff)\b[^.]*\b(legs|walk|step)|\blegs\b[^.]*\b(slow|weak|heavy|stiff)|cannot (walk|stand|move)/i, t) // hunger never makes him walk slower
})

test('each line that can come of it may reach him, and it is short', () => {
  for (const key of NEED_KEYS) for (let step = 1 as NeedStep; step <= EDGES[key].length; step++) for (let pulse = 0; pulse < 14; pulse++) for (let day = 0; day < 6; day++) for (const [level, before] of [[20, 20], [3, 9], [15, 9], [2, 3]] as const) for (const long of [2, 14, 40, 120, 220]) {
    const at = on(0, 17), t = needLines([{ key, step, since: at - long * HOUR - day * DAY, pulse, at, level, before }])[0]!
    says(t); assert(t.split(' ').length <= 36 && t.length <= 180, t)
  }
})

test('the same pulse gives the same words, the next one others, and the next bad day begins with others', () => {
  for (const key of NEED_KEYS) for (let step = 2 as NeedStep; step <= EDGES[key].length; step++) {
    const at = (pulse: number, day = 0) => line({ key, step, pulse, since: on(day, 9), at: on(day, 9) + pulse * PULSE[step] })
    assert.equal(at(1), at(1)); for (let i = 0; i < 4; i++) { assert.notEqual(at(i).split('.')[0], at(i + 1).split('.')[0]); assert.notEqual(at(0, i), at(0, i + 1)) }
  }
  const two = [now({ key: 'food', step: 4 }), now({ key: 'water', step: 3 }), now({ key: 'clean', step: 2 })]
  assert.equal(needLines(two).length, MOST_NEEDS); assert.deepEqual(needLines(two), [needLines([two[0]!])[0], needLines([two[1]!])[0]]); assert.deepEqual(needLines([]), []); assert.deepEqual(needLines([now({ key: 'food', step: 0 })]), [])
})

test('the tails: since when, worse and better, and only when it is so', () => {
  const t = (o: Partial<NeedNow>, step: NeedStep = 2, key: NeedKey = 'food') => line({ key, step, ...o })
  assert.match(t({ pulse: 1, at: on(0, 12) }), / since this morning\.$/); assert.doesNotMatch(t({}), /since|worse|before/)
  assert.match(t({ pulse: 1, at: on(0, 12), level: 25, before: 31 }), /since this morning/); assert.match(t({ pulse: 1, at: on(0, 12), level: 25, before: 31 }), /worse|not so bad|grows/)
  const worse = new Set([0, 2, 4, 6].map(pulse => t({ pulse, at: on(0, 12), level: 25, before: 31 })).slice(1).map(l => TAILS.worse.find(w => l.endsWith(w)))); assert(!worse.has(undefined) && worse.size === 3)
  assert(TAILS.better.some(b => t({ pulse: 2, level: 32, before: 26 }).endsWith(b))); assert(!TAILS.better.some(b => t({ pulse: 2, level: 27, before: 26 }).endsWith(b)))
  assert(TAILS.worse.some(b => t({ pulse: 2, level: 14, before: 16 }, 3).endsWith(b)), 'in one hour he loses only two points, and still it gets worse')
  assert.doesNotMatch(t({ pulse: 2, level: 19, before: 20 }, 3), /worse|not so bad|before|grows/)
  const dull = t({ pulse: 13, at: on(0, 9) + 15 * HOUR, level: 12, before: 18 }, 3); assert(FEELS.food.dull!.hurts.some(d => dull.startsWith(d)), dull); assert.doesNotMatch(dull, /worse|not so bad|grows/)
})

test('since when, in the words of a day', () => {
  const s = (a: [number, number], b: [number, number]) => sinceWords(on(...a), on(...b))
  assert.equal(s([0, 9], [0, 9.5]), ''); assert.equal(s([0, 9], [0, 14]), 'since this morning'); assert.equal(s([0, 6], [0, 9]), 'since early this morning'); assert.equal(s([0, 13], [0, 20]), 'since the middle of the day'); assert.equal(s([0, 18], [0, 21]), 'since this evening')
  assert.equal(s([0, 18], [1, 1]), 'since the evening'); assert.equal(s([0, 23], [1, 2]), 'since the beginning of the night'); assert.equal(s([0, 23], [1, 9]), 'since last night'); assert.equal(s([0, 15], [1, 9]), 'since yesterday afternoon'); assert.equal(s([0, 2], [1, 9]), 'since yesterday')
  assert.equal(s([0, 9], [2, 9]), 'since the day before yesterday'); assert.equal(s([0, 9], [4, 9]), 'for some days'); assert.equal(s([0, 9], [9, 9]), 'for many days')
  assert.equal(dayOf(on(1, 0)), dayOf(on(0, 0)) + 1)
})

test('his thoughts turn away from his work, the pain lets go, and his paws shake', () => {
  assert.equal(strays('food', 'the drying rack'), 'You cannot keep your thoughts on the drying rack. They turn back to your belly.')
  for (const key of NEED_KEYS) for (let n = 0; n < 4; n++) { says(strays(key, 'the drying rack', n)); says(strays(key, undefined, n)); says(eases(key, n)); assert.notEqual(eases(key, n), eases(key, n + 1)) }
  assert.match(strays('food', 'the {it} & 3 $1'), /your work/); assert.match(strays('water', '', 5), /your work/); says(SHAKES)
})

const fish: Episode = { need: 'food', from: on(0, 15), to: on(1, 9), worst: 3, helped: 'fish', tie: { id: 'b12', name: 'fish trap' }, small: [] }
test('a bad time becomes one event', () => {
  assert.equal(episodeEvent(fish), 'Was hungry until it hurt, from the afternoon until the next morning. Fish from the fish trap ended it')
  assert.equal(episodeEvent({ ...fish, to: on(0, 16), worst: 4, helped: '' }), 'Was hungry until it hurt and the fear of death came, in the afternoon')
  assert.equal(episodeEvent({ need: 'warm', from: on(0, 23), to: on(1, 7), worst: 3, helped: 'the fire', tie: { id: 'f1', name: 'fire' }, small: [] }), 'Was cold until it hurt, from the night until the early morning. The fire ended it')
  assert.match(episodeEvent({ ...fish, to: on(5, 9) }), /, for some days\./); assert.match(episodeEvent({ ...fish, tie: { id: 'b1', name: 'Trap 2' } }), /\. Fish ended it$/); assert.match(episodeEvent({ ...fish, tie: { id: 'b1', name: "Kåre's Luck" } }), /Fish from Kåre's Luck/)
  for (const need of NEED_KEYS) for (const from of [1, 7, 11, 13, 16, 19, 23]) for (const long of [0.4, 6, 13, 26, 50, 90, 200]) for (const worst of [3, 4] as const) {
    const e: Episode = { ...fish, need, from: on(0, from), to: on(0, from + long), worst, small: ['roots', 'herbs'], stale: 20 * HOUR }, t = episodeEvent(e)
    assert.match(t, BAD_TIME); assert.doesNotMatch(t, /\.$/); says(`${t}.`); says(lessonSays(e))
  }
})

test('what he remembers when it presses again', () => {
  const all = [0, 1, 2, 3].map(d => lessonSays({ ...fish, from: fish.from + d * DAY, to: fish.to + d * DAY })); assert.equal(new Set(all).size, 4)
  for (const t of all) { assert.match(t, /until the next morning\./i); assert.match(t, / Fish from your fish trap ended it\.$/) }
  const full = [0, 1, 2, 3].map(d => lessonSays({ ...fish, to: fish.to + d * DAY / 1e6, stale: 30 * HOUR, small: ['herbs', 'fish', 'roots'], from: fish.from }))[0]!; assert.match(full, /You had not looked at your fish trap for about a day when the pain began\./); assert(full.length <= 200)
  assert.match(lessonSays({ ...fish, small: ['herbs', 'fish', 'roots'], worst: 4 }), /you were afraid to die\. Fish .* Herbs and roots did not fill you then\.$/)
  assert.match(lessonSays({ ...fish, need: 'water', helped: 'water', tie: { id: '0,0:stream', name: 'stream' } }), /Water from the stream ended it/)
})

test('the food for tomorrow is what he has and what stays good, not what may lie in the trap', () => {
  const trap = { id: 'b1', what: 'fish trap', x: 0, z: 0 } as Built, pit = { id: 'b2', what: 'cold pit', x: 0, z: 0, left: 0, work: 1 } as Built, heap = (id: string, has: Record<string, [number, number?]>, more: Partial<Heap> = {}): Heap => ({ id, x: 500, z: 500, has: Object.fromEntries(Object.entries(has).map(([k, [n, old = 0]]) => [k, { n, old, wet: 0 }])), ...more })
  const s = (o: Partial<State>) => ({ body: freshBody(on(0, 18)), built: [trap, pit], heaps: [], carry: {}, pot: null, ...o }) as unknown as State
  assert.equal(foodFor(s({})), 0); assert.equal(foodFor(s({ heaps: [heap('h1', { fish: [2] }, { in: 'b1' }), heap('w1', { fruit: [2] }), heap('h2', { stick: [5] })] })), 0)
  assert.equal(foodFor(s({ carry: heap('h', { nuts: [2] }).has, heaps: [heap('h1', { roots: [3] })] })), 45)
  assert.equal(foodFor(s({ carry: heap('h', { fish: [1] }).has })), 16); assert.equal(foodFor(s({ carry: heap('h', { fish: [1, 0.6] }).has })), 0, 'it is bad in the morning'); assert.equal(foodFor(s({ heaps: [heap('h1', { fish: [1, 0.6] }, { in: 'b2' })] })), 16, 'in the cold pit it is not')
  assert.equal(foodFor(s({ pot: { key: '', name: '', plain: '', taste: '', good: 1, at: on(0, 17), bowls: 2, food: 30 } })), 60)
})

test('how long his food lasts, and nothing when it is enough', () => {
  assert.equal(tomorrowSays(0), 'You have nothing to eat for tomorrow, not in your paws and not in your stores.'); assert.match(tomorrowSays(7)!, /few bites/); assert.match(tomorrowSays(25)!, /part of tomorrow/); assert.match(tomorrowSays(43)!, /about a day/); assert.match(tomorrowSays(90)!, /two days/); assert.equal(tomorrowSays(130), undefined)
  for (const food of [0, 2, 20, 43, 100]) for (let n = 0; n < 4; n++) says(tomorrowSays(food, n)!)
})

test('no line repeats what his body says when it is at its end', () => {
  const words = reasons({ ...freshBody(0), food: 0, water: 0, warm: 0 }, { asleep: false, still: false, dirty: true, tired: true, most: 100 }).map(r => r.words)
  for (const key of NEED_KEYS) for (const t of [...FEELS[key].steps.hurts, ...FEELS[key].steps.critical ?? []]) assert(!words.includes(t), t)
})
