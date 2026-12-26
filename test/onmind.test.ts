/** The box under the clock: what is on his mind, only in his own words, and only for who may see it. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { Journal } from '../src/server/journal.ts'
import { agoWords, gaveWords, HURTS, onMind, routineWords, split, type Cares } from '../src/server/onmind.ts'
import { Wishes } from '../src/server/wishes.ts'
import { DAY, dayOf, HOUR, hourOf } from '../src/shared/clock.ts'
import { BANNED } from '../src/shared/grow.ts'
import type { Habit } from '../src/shared/habits.ts'
import { EDGES, episodeEvent, NEED_KEYS, sinceWords, type Episode, type NeedKey, type NeedNow, type NeedStep } from '../src/shared/need.ts'
import type { State } from '../src/shared/state.ts'
import type { Tie } from '../src/shared/ties.ts'
import { FEELS } from '../src/web/onmind.ts'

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
  assert.deepEqual(Object.keys(m).sort(), ['at', 'clock', 'day', 'feeling', 'next', 'plan', 'thought', 'wants'], 'no cost, no model, no numbers of his mood')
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
  assert.deepEqual(m(cares([need('food', 4)], { died: true, ties: [tie('fish trap')] })), plain)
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
