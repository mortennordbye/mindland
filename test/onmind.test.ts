/** The box under the clock: what is on his mind, only in his own words, and only for who may see it. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { Journal } from '../src/server/journal.ts'
import { actWords, agoWords, ahead, gaveWords, HURTS, onMind, ownNext, routineWords, split, type Cares } from '../src/server/onmind.ts'
import { INSIDE } from '../src/server/mind-tools.ts'
import { LEFT } from '../src/server/pace.ts'
import { Wishes, type Wish } from '../src/server/wishes.ts'
import { DAY, dayOf, HOUR, hourOf } from '../src/shared/clock.ts'
import { BANNED } from '../src/shared/grow.ts'
import type { Habit } from '../src/shared/habits.ts'
import { EDGES, episodeEvent, NEED_KEYS, sinceWords, type Episode, type NeedKey, type NeedNow, type NeedStep } from '../src/shared/need.ts'
import type { State } from '../src/shared/state.ts'
import type { Tie } from '../src/shared/ties.ts'
import { FEELS, parted } from '../src/web/onmind.ts'

const T0 = Date.UTC(2027, 0, 1), MIN = 60_000, folder = () => mkdtempSync(join(tmpdir(), 'ai-onmind-'))
const thought = (at: number, self: string[], more = {}) => ({ at, kind: 'thought' as const, feeling: 'calm', mood: 50, place: '', self, ...more })

test('the sentence about what comes next stands alone, and the rest is the thought', () => {
  assert.deepEqual(split('My fur is cold and wet. I will wait here until the rain eases, then gather reeds for a fish cage.'), { thought: 'My fur is cold and wet.', next: 'I will wait here until the rain eases, then gather reeds for a fish cage.' })
  assert.equal(split('I want to see it. I will go to the stream. The rain is soft.').next, 'I will go to the stream.')
  assert.equal(split('I’ll try to weave the long grass.').next, 'I’ll try to weave the long grass.')
})
test('without such a sentence there is no next step, and what he will not do is none', () => {
  for (const t of ['A small robin is near me. I sit still and watch how it moves.', 'I will not eat a mushroom I do not know.', 'I could not find the stream.', '']) assert.deepEqual(split(t), { thought: t, next: '' })
})
test('it shows his newest words, his wishes, or the plan that he works on', () => {
  const dir = folder(), j = new Journal(dir), w = new Wishes(dir)
  assert.equal(onMind(j, w, T0), null)
  j.write(thought(T0 + MIN, ['The water is cold.']))
  j.write(thought(T0 + 2 * MIN, [], { usd: 1, model: 'x', thinking: 'a summary', recalled: ['old'] }))
  j.write({ at: T0 + 3 * MIN, kind: 'event', feeling: '', mood: 50, place: '', text: 'You rested.' })
  const fish = w.add('To catch a fish. Look in the shallow water.', '', T0, T0)!
  for (const n of [1, 2, 3]) w.add(`Wish ${n}.`, '', T0 + n, T0)
  const m = onMind(j, w, T0)!
  assert.equal(m.thought, 'The water is cold.'); assert.deepEqual(m.wants, ['Wish 3.', 'Wish 2.', 'Wish 1.']); assert.equal(m.plan, null)
  assert.deepEqual(Object.keys(m).sort(), ['at', 'builds', 'clock', 'day', 'feeling', 'lately', 'next', 'plan', 'thought', 'wants', 'words'], 'no cost, no model, no numbers of his mood')
  w.plan(fish, [{ text: 'Gather reeds', done: true }, { text: 'Weave a cage' }])
  const p = onMind(j, w, T0)!
  assert.deepEqual(p.plan, { wish: 'To catch a fish.', steps: [{ text: 'Gather reeds', done: true }, { text: 'Weave a cage' }], now: 1 }); assert.deepEqual(p.wants, [])
})
test('a moment of the past knows nothing of what came later', () => {
  const dir = folder(), j = new Journal(dir), w = new Wishes(dir)
  j.write(thought(T0 + MIN, ['First.'])); j.write(thought(T0 + 9 * MIN, ['Later.']))
  const a = w.add('An old wish.', '', T0, T0)!; w.add('A new wish.', '', T0 + 9 * MIN, T0); w.plan(a, [{ text: 'One' }]); w.end(a, 'done', T0 + 8 * MIN)
  const m = onMind(j, w, T0, T0 + 5 * MIN)!
  assert.equal(m.thought, 'First.'); assert.deepEqual(m.wants, ['An old wish.']); assert.equal(m.plan, null)
  assert.equal(onMind(j, w, T0, T0), null)
})

// ---- his body and his things, only with "needs"
const NOW = T0 + 20 * DAY + ((15 - hourOf(T0) + 24) % 24) * HOUR // three in the afternoon
const need = (key: NeedKey, step: NeedStep): NeedNow => ({ key, step, since: NOW - 3 * HOUR, pulse: 0, at: NOW, level: 20, before: 20 })
const tie = (id: string, more: Partial<Tie> = {}): Tie => ({ id, name: id, x: 0, z: 0, since: NOW - 9 * DAY, worth: 0.5, at: NOW, gave: {}, seen: NOW - 6 * HOUR, look: 'x', n: 0, runs: [], ...more })
const habit = (more: Partial<Habit> = {}): Habit => ({ when: 'in morning', act: 'tend', place: 'fish trap', strength: 0.8, at: NOW, days: [dayOf(NOW)], hour: 6, ...more })
const cares = (all: NeedNow[], o: { ties?: Tie[]; past?: Episode[]; habits?: Record<string, Habit[]>; died?: true } = {}): Cares => ({
  state: { ...(o.died && { died: { at: NOW } }) } as unknown as State, now: NOW,
  needs: { all, episodes: o.past ?? [], quiet: (all[0]?.step ?? 0) >= 3, worst: all[0] && { key: all[0].key, step: all[0].step, pulse: 0 } }, ties: { all: o.ties ?? [] }, habits: { of: id => o.habits?.[id] ?? [] },
})
const life = (wish = 'Build a drying rack.', steps = true) => {
  const dir = folder(), j = new Journal(dir), w = new Wishes(dir)
  j.write(thought(T0 + MIN, ['The water is cold.']))
  const one = w.add(wish, '', T0, T0)!
  if (steps) w.plan(one, [{ text: 'Find sticks' }])
  return (c?: Cares, at?: number) => onMind(j, w, T0, at, c)!
}

test('without his needs nothing is new, and the past and a dead one have none of it', () => {
  const m = life(), c = cares([need('food', 3)], { ties: [tie('fish trap')] }), plain = m()
  assert.deepEqual(m({ state: {} as State, now: NOW }), plain)
  assert.deepEqual(m(c, T0 + 2 * MIN), m(undefined, T0 + 2 * MIN))
  assert.deepEqual(m(cares([need('food', 4)], { died: true, ties: [tie('fish trap')] })), { ...plain, next: [] }, 'and for a dead one nothing comes next')
  assert.deepEqual(Object.keys(m(c)).filter(k => !(k in plain)).sort(), ['body', 'learned', 'looksAfter', 'waits'])
})
test('his body: only what is not well, in the order of his needs, and nothing when all is well', () => {
  const m = life()
  assert.deepEqual(m(cares([need('water', 4), need('clean', 1), need('sleep', 0)])).body, [{ need: 'water', step: 'critical', since: sinceWords(NOW - 3 * HOUR, NOW) }, { need: 'clean', step: 'notices', since: sinceWords(NOW - 3 * HOUR, NOW) }])
  const well = m(cares([]))
  assert.deepEqual([well.body, well.waits, well.looksAfter, well.learned], [[], null, [], []])
})
test('his plan waits only when it hurts, and not when the plan is about that need', () => {
  assert.equal(life()(cares([need('food', 3)])).waits, 'His plan waits: his belly hurts.')
  assert.ok(life()(cares([need('food', 3)])).plan, 'the plan is still there')
  assert.equal(life()(cares([need('food', 2)])).waits, null)
  assert.equal(life('Catch a fish.')(cares([need('food', 4)])).waits, null)
  assert.equal(life('Catch a fish.')(cares([need('water', 3)])).waits, 'His plan waits: his head hurts from thirst.')
  assert.equal(life('Build a drying rack.', false)(cares([need('clean', 3)])).waits, 'What he wants must wait: his skin burns.')
})
test('what he looks after: at most three, the most worth first, and in pain what helps comes first', () => {
  const ties = [tie('stream', { worth: 0.3, gave: { water: { at: NOW, n: 9 } } }), tie('bench', { worth: 0.1 }), tie('roof', { worth: 0.9, gave: { dry: { at: NOW, n: 1 }, warm: { at: NOW, n: 1 } } }), tie('fish trap', { worth: 0.4, gave: { food: { at: NOW, n: 2 } } }), tie('store', { worth: 0.6, gave: { keeps: { at: NOW, n: 1 } } })]
  const well = life()(cares([], { ties, habits: { roof: [habit({ when: 'in evening' })] } })).looksAfter!, pain = life()(cares([need('food', 3)], { ties })).looksAfter!
  assert.deepEqual(well.map(t => t.name), ['Roof', 'Store', 'Fish trap'])
  assert.deepEqual(well[0], { name: 'Roof', gave: 'Kept him warm and dry.', seen: 'Last look this morning.', unsure: false, routine: 'a habit in the evening' })
  assert.deepEqual(pain.map(t => t.name), ['Store', 'Fish trap'])
  assert.equal(life()(cares([], { ties: [tie('fish trap', { made: true, since: NOW - 6 * HOUR, seen: NOW - 6 * HOUR })] })).looksAfter![0]!.seen, 'Made this morning.')
})
test('what a thing gave, when he looked, and his routine with it, in words', () => {
  const n = (k: number) => gaveWords({ gave: { food: { at: 0, n: k }, keeps: { at: 0, n: 1 } } })
  assert.deepEqual([gaveWords({ gave: {} }), n(1), n(2), n(40)], ['Gave him nothing yet.', 'Fed him once.', 'Fed him two times.', 'Fed him many times.'])
  assert.deepEqual([0.5, 2, 9, 13, 20, 27, 48, 24 * 30].map(h => agoWords(NOW - h * HOUR, NOW)), ['a short time ago', 'around midday', 'this morning', 'in the night', 'yesterday', 'yesterday', 'two days ago', 'many days ago'])
  const r = (more: Partial<Habit>) => routineWords(habit(more), NOW)
  assert.deepEqual([routineWords(undefined, NOW), r({ strength: 0.22 }), r({ strength: 0.5 }), r({}), r({ strength: 0.3, meant: 4 }), r({ meant: 4 }), r({ days: [dayOf(NOW) - 4] }), r({ when: 'in midday' }), r({ when: 'after wake' })],
    ['no routine yet', 'no routine yet', 'becoming a habit in the morning', 'a habit in the morning', 'each morning, he decided', 'each morning, as he decided', 'a habit in the morning, but it fades', 'a habit around midday', 'a habit after he wakes up'])
})
test('what he learned stays for a day, and comes back when the same need presses', () => {
  const bad = (need: NeedKey, days: number): Episode => ({ need, from: NOW - days * DAY - 9 * HOUR, to: NOW - days * DAY, worst: 3, helped: 'fish', small: [] })
  const said = (e: Episode) => [episodeEvent(e)].filter(Boolean).map(t => `He ${t[0]!.toLowerCase()}${t.slice(1)}.`), m = life(), old = bad('food', 5), older = bad('food', 7), fresh = bad('water', 0.5)
  assert.deepEqual(m(cares([], { past: [older, old] })).learned, [])
  assert.deepEqual(m(cares([need('food', 1)], { past: [older, old] })).learned, [])
  assert.deepEqual(m(cares([need('food', 2)], { past: [older, old] })).learned, said(old), 'only the last one')
  assert.deepEqual(m(cares([], { past: [old, fresh] })).learned, said(fresh))
})
test('each need has words for each of its steps, without digits and software words', () => {
  for (const k of NEED_KEYS) { assert.equal(FEELS[k].length, EDGES[k].length, k); for (const t of [...FEELS[k], HURTS[k]]) assert.ok(t.length < 30 && !/\d/.test(t) && !BANNED.test(t), t) }
})

// ---- what comes next, what he did and what he builds
const clock = (h: number) => NOW + (h - 15) * HOUR, say = (t: string, h: number) => { const o = ownNext(t, clock(h)); return [o.text, o.later ? Math.round(hourOf(o.later.at) * 10) / 10 : null] }
const wish = (id: number, steps: string[], more: Partial<Wish> = {}): Wish => ({ id, at: T0, text: `Wish ${id}.`, when: '', due: null, is: 'open', ended: null, met: T0, plan: steps.map(text => ({ text })), ...more })

test('his own sentence is cut only at the end of a clause, and a condition stays with it', () => {
  assert.deepEqual(say('When the sun is lower I will sit a little way off from the hedgehog, without reaching for it, so that it gets used to me.', 9), ['Sit a little way off from the hedgehog', 17.5])
  assert.deepEqual(say('I will hang the herbs now, and in the evening I will sit by the fire.', 9), ['Sit by the fire', 17.5])
  assert.deepEqual(say('I will rest first, then go to the fire in the evening.', 9), ['Rest first, then go to the fire in the evening', null], 'the evening is not when he rests')
  assert.deepEqual(say('I want to see the lake.', 9), ['I want to see the lake', null], 'a wish does not become a promise')
  assert.equal(say('If the rain stops, I will go out to the far lake and look for reeds there.', 9)[0], 'If the rain stops, I will go out to the far lake and look for reeds there')
  assert.equal(say('If the rain stops I will go out.', 9)[0], 'If the rain stops I will go out')
  assert.equal(say('I will look, and if there is one, I will take it home and cook it over the fire.', 9)[0], 'Look, and if there is one, I will take it home and cook it over the fire')
})
test('only words that say when he does it are a time', () => {
  assert.equal(say('I will gather grass for the night.', 9)[1], null); assert.equal(say('I will dry the herbs that got wet last night.', 9)[1], null); assert.equal(say('I will keep this, so I can look again tomorrow.', 9)[1], null); assert.equal(say('I will sit where the sun is warm.', 9)[1], null)
  assert.deepEqual(say('I sleep until the morning, when I will search the pines.', 23), ['Search the pines', 5.6])
})
const tomorrow = (t: string) => ahead({ text: t, at: clock(9) }, undefined, [], clock(9))
test('what is next: the plan in front when its time is now, and one row for later', () => {
  const house = wish(1, ['Raise posts at the other corners.', 'Bind beams']), company = wish(2, ['Sit a little way off from it in the evening, without reaching for it, so it gets used to me'], { each: 'evening' }), none = { text: '', at: clock(9) }
  assert.deepEqual(ahead(none, house, [house, company], clock(9)), [{ when: 'After this', text: 'Raise posts at the other corners' }, { when: 'This evening', text: 'Sit a little way off from it, without reaching for it' }])
  assert.deepEqual(ahead(none, company, [house, company], clock(9)), [{ when: 'This evening', text: 'Sit a little way off from it, without reaching for it' }], 'by day it is not what comes after this')
  assert.deepEqual(ahead(none, company, [company], clock(19)), [{ when: 'After this', text: 'Sit a little way off from it in the evening' }])
  assert.deepEqual(ahead(none, company, [company], clock(23)), [{ when: 'Tomorrow evening', text: 'Sit a little way off from it, without reaching for it' }])
  assert.deepEqual(ahead({ text: 'In the evening I will sit by the hedgehog.', at: clock(9) }, house, [house, company], clock(10)).map(n => n.text), ['Raise posts at the other corners', 'Sit by the hedgehog'], 'his newest words for the evening, and not two rows for it')
  assert.deepEqual(ahead(none, undefined, [], clock(9)), []); assert.deepEqual(ahead(none, { ...house, plan: [{ text: 'Raise posts', done: true }] }, [], clock(9)), [])
})
test('without a plan his own sentence stands there, and not when its time is over', () => {
  assert.deepEqual(tomorrow('I will go to the stream.'), [{ when: 'Soon', text: 'Go to the stream' }]); assert.deepEqual(tomorrow('Tomorrow I will look for reeds.'), [{ when: 'Tomorrow', text: 'Look for reeds' }]); assert.deepEqual(tomorrow('This morning I will look for reeds.'), [{ when: 'Soon', text: 'Look for reeds' }])
  const eve = { text: 'In the evening I will sit by the fire.', at: clock(9) }
  assert.deepEqual([clock(18), clock(23)].map(t => ahead(eve, undefined, [], t)), [[{ when: 'Soon', text: 'Sit by the fire' }], []])
  assert.deepEqual(ahead({ text: 'I will lie down in my bed.', at: clock(22) }, undefined, [], clock(23), true), [], 'he sleeps already'); assert.deepEqual(ahead({ text: 'I will go to the stream.', at: clock(9) - 2 * DAY }, undefined, [], clock(9)), [])
})
test('a long thought ends at a sentence, all of it is there too, and nothing stands there twice', () => {
  const m = (text: string, c?: Partial<Cares['state']>) => { const dir = folder(), j = new Journal(dir); j.write(thought(clock(14), [text])); return onMind(j, new Wishes(dir), T0, undefined, { state: { events: [], built: [], ...c } as unknown as State, now: NOW })! }
  const one = 'The grass is wet and the stream is loud today, and I hear a bird that I do not know.', two = 'It sits high in the great tree, where the leaves are thick, and it does not stop for me.', all = m(`${one} ${two} I will go to the stream.`)
  assert.deepEqual([all.thought, all.words, all.next], [one, `${one} ${two} I will go to the stream.`, [{ when: 'Soon', text: 'Go to the stream' }]])
  const only = m('I will go to the stream.'); assert.deepEqual([only.thought, only.next], ['I will go to the stream.', []])
  const dead = m(`${one} I will go to the stream.`, { died: { at: NOW }, events: [{ at: clock(14), text: 'Washed' }] } as never); assert.deepEqual([dead.next, dead.lately, dead.builds], [[], [], null])
})
test('a moment of the past has what he did until then, and no steps of a plan', () => {
  const dir = folder(), j = new Journal(dir), w = new Wishes(dir); j.write(thought(clock(9), ['The sun is up. In the evening I will sit by the fire.'])); w.plan(w.add('A house.', '', T0, T0)!, [{ text: 'Raise posts' }])
  const m = onMind(j, w, T0, clock(10), { state: { events: [{ at: clock(8), text: 'Washed' }, { at: clock(11), text: 'Drank water' }], built: [] } as unknown as State, now: clock(10) })!
  assert.deepEqual(m.lately, [{ clock: '08:00', text: 'Washed' }]); assert.deepEqual(m.next, [{ when: 'This evening', text: 'Sit by the fire' }]); assert.equal(m.plan, null)
})
test('what he chose already in this thought comes before the step of his plan, and only what still comes', () => {
  const dir = folder(), j = new Journal(dir), w = new Wishes(dir), state = { events: [], built: [] } as unknown as State
  w.plan(w.add('A house.', '', T0, T0)!, [{ text: 'Raise posts' }])
  const did = [{ name: 'walk_to', input: { target: 'fish trap' }, result: 'You walk.', ok: true }, { name: 'say', input: { words: 'Hm.' } }, { name: 'pick_up', input: { thing: 'sticks', how_many: 3 } }, { name: 'put_down', input: { what: '1 root', on: 'basket' } }, { name: 'eat', input: {} }]
  const s = j.write({ ...thought(clock(14), ['Fish first.']), stop: 'tool_use', did }), next = (row: number | undefined = j.began, k: Journal = j) => onMind(k, w, T0, undefined, { state, now: NOW, ...(row !== undefined && row >= 0 && { row }) })!.next, plan = { when: 'After this', text: 'Raise posts' }
  assert.deepEqual(next(), [{ when: 'After this', text: 'Pick up 3 sticks', chosen: true }, { when: 'Then', text: 'Put 1 root into the basket', chosen: true }, { when: 'After that', text: 'Raise posts' }])
  assert.deepEqual(next(-1), [plan], 'his mind does nothing now'); const again = new Journal(dir); assert.deepEqual(next(again.began, again), [plan], 'the program began again, and the rest of the row is gone')
  j.write({ ...s, did: did.map(d => (d.result ? d : { ...d, result: LEFT, ok: false })) }); assert.deepEqual(next(), [plan], 'what he left out does not come')
  j.write({ ...thought(clock(14.5), []), stop: 'refusal', did }); assert.deepEqual(next(), [plan], 'an answer that did not count does nothing')
})
test('an act that he chose, in words for a visitor, and nothing of what is only in his head', () => {
  const w = (name: string, input: object = {}) => actWords(name, input)
  assert.deepEqual([w('walk_to', { target: 'Ola' }), w('walk_to', { target: 'the lake' }), w('try', { action: 'tie', things: ['2 poles', '1 rope'], on: 'posts', idea: 'x' }), w('try', { action: 'dig', on: 'ground' }), w('gather', { what: 'herbs' }), w('put_down'), w('rest', { minutes: 30 }), w('go_on', { thing: 'house' }), w('eat', { what: '1 cooked fish' })],
    ['Walk to Ola', 'Walk to the lake', 'Tie 2 poles and 1 rope on the posts', 'Dig the ground', 'Gather herbs', 'Lay down what he holds', 'Rest', 'Go on with the house', 'Eat 1 cooked fish'])
  for (const name of [...INSIDE, 'turn', 'something_new']) assert.equal(w(name, { thought: 'x', words: 'x' }), undefined, name)
  assert.equal(actWords('walk_to', null), undefined)
})
test('what he did before the last midnight is marked, for the clock alone would mislead', () => {
  const dir = folder(), j = new Journal(dir), now = clock(9); j.write(thought(clock(8), ['The sun is up.']))
  const { lately } = onMind(j, new Wishes(dir), T0, undefined, { state: { events: [{ at: clock(9) - 14 * HOUR, text: 'Drank water' }, { at: clock(8), text: 'Washed' }], built: [] } as unknown as State, now })!
  assert.deepEqual(lately, [{ clock: '08:00', text: 'Washed' }, { clock: '19:00', text: 'Drank water', yesterday: true }])
  assert.deepEqual(parted(lately).map(l => l.map(d => d.text)), [['Washed'], ['Drank water']]); assert.deepEqual(parted(lately.slice(1)).length, 1)
})
