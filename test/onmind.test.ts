/** The box under the clock: what is on his mind, only in his own words, and only for who may see it. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { Journal } from '../src/server/journal.ts'
import { onMind, split } from '../src/server/onmind.ts'
import { Wishes } from '../src/server/wishes.ts'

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
  assert.deepEqual(p.plan, { wish: 'To catch a fish.', steps: [{ text: 'Gather reeds', done: true }, { text: 'Weave a cage' }] }); assert.deepEqual(p.wants, [])
})
test('a moment of the past knows nothing of what came later', () => {
  const dir = folder(), j = new Journal(dir), w = new Wishes(dir)
  j.write(thought(T0 + MIN, ['First.'])); j.write(thought(T0 + 9 * MIN, ['Later.']))
  const a = w.add('An old wish.', '', T0, T0)!; w.add('A new wish.', '', T0 + 9 * MIN, T0); w.plan(a, [{ text: 'One' }]); w.end(a, 'done', T0 + 8 * MIN)
  const m = onMind(j, w, T0, T0 + 5 * MIN)!
  assert.equal(m.thought, 'First.'); assert.deepEqual(m.wants, ['An old wish.']); assert.equal(m.plan, null)
  assert.equal(onMind(j, w, T0, T0), null)
})
