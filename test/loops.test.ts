/** The list of loops from a journal. Every line here is made up. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import './tmp.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { ACTIONS, FORM_NAMES, forgetStuff, nameStuff, nothing, STUFF, type Have } from '../src/shared/craft.ts'
import { LEFT, STOPPED } from '../src/server/pace.ts'
import { actsOf, DOES, FIRST, INNER, lettersOf, loopsOf, MOST_LOOPS, share, sortOf } from '../src/shared/loops.ts'
import { live } from '../tools/grow-lives.ts'
import { POLICIES } from '../tools/minds.ts'
import { quiet } from './quick.ts'

const BORN = Date.UTC(2027, 0, 1) + until(7, Date.UTC(2027, 0, 1)), HERE = join(import.meta.dirname, '..')
type Did = { name: string; input?: unknown; result?: string; ok?: boolean }
let id = 0
/** One thought as the journal writes it: once before the answer, and once with it. */
const thought = (hour: number, ...did: Did[]): string[] => { const s = { id: ++id, at: BORN + hour * HOUR, kind: 'thought', feeling: 'good', mood: 50, place: '' }; return [{ ...s, did: did.map(d => ({ name: d.name, input: d.input })) }, { ...s, did: did.map(d => ({ ok: true, input: {}, ...d })) }].map(o => JSON.stringify(o)) }
const look = (hour: number, target: string, result: string) => thought(hour, { name: 'look_at', input: { target }, result })
const CAP = 'A mushroom. It smells of earth.'

test('a thought that is written twice counts once, and a cut line stops nothing', () => {
  const lines = [...look(0, 'mushroom', CAP), ...look(1, 'the mushrooms', CAP), '{"id":9,"at":17', '', 'null', '[]']
  assert.deepEqual(actsOf(lines).map(a => [a.act, a.of, a.kind, a.day]), [['look_at', 'mushrooms', 'same words', 1], ['look_at', 'mushrooms', 'same words', 1]])
  assert.deepEqual(actsOf([look(0, 'mushroom', CAP)[0]!]), [], 'an act without an answer is not over')
  assert.deepEqual(loopsOf([]), []); assert.equal(share([]), 0)
})

test('an act of a row that he never began is no try', () => {
  const lines = [STOPPED, LEFT, 'You fell asleep before you did it.'].flatMap((result, h) => thought(h, { name: 'gather', input: { what: 'reeds' }, result, ok: false }))
  assert.deepEqual(actsOf(lines), []); assert.equal(actsOf(thought(4, { name: 'gather', input: { what: 'reeds' }, result: 'You did not find it.', ok: false })).length, 1)
})

test('three times on one day or six times in all is a loop, and the most frequent stands first', () => {
  const D = DAY / HOUR, twice = [0, 1].flatMap(h => look(h, 'mushroom', CAP))
  assert.deepEqual(loopsOf(actsOf(twice)), [])
  const [l] = loopsOf(actsOf([...twice, ...look(4, 'mushroom', CAP)]))
  assert.deepEqual(l, { act: 'look_at', of: 'mushrooms', says: lettersOf(CAP), kind: 'same words', times: 3, days: 1, hours: 4 })
  const spread = (days: number) => Array.from({ length: days }, (_, i) => look(i * D, 'mushroom', CAP)).flat()
  assert.deepEqual(loopsOf(actsOf(spread(5))), [])
  assert.deepEqual(loopsOf(actsOf(spread(6))).map(o => [o.times, o.days, o.hours]), [[6, 6, 5 * D]])
  const both = actsOf([...spread(6), ...[1, 2, 3].flatMap(h => look(h, 'pool', 'You look at the pool. The water is clear.')), ...look(5, 'robin', 'A small bird.')])
  assert.deepEqual(loopsOf(both).map(o => o.of), ['mushrooms', 'pool']); assert.equal(share(both), 0.9)
  assert.equal(loopsOf(actsOf(Array.from({ length: 60 }, (_, i) => [1, 2, 3].flatMap(h => look(h, 'pool', `It is ${'a'.repeat(i + 1)}.`))).flat())).length, MOST_LOOPS)
})

test('what he does each day and what works is no loop, but it counts in the share', () => {
  const day = [0, 1, 2].flatMap(h => thought(h, { name: 'walk_to', input: { target: 'stream' }, result: 'You walked to the stream.' }, { name: 'drink', result: 'You drank water.' }, { name: 'gather', input: { what: 'sticks' }, result: `You have ${h + 1} sticks now.` }, { name: 'say', input: { words: 'hello' }, result: 'Nobody heard it.' }))
  const acts = actsOf([...day, ...[3, 4, 5].flatMap(h => look(h, 'mushroom', CAP))])
  assert.equal(acts.length, 12, 'words are no act in the land'); assert.deepEqual(loopsOf(acts).map(l => l.of), ['mushrooms']); assert.equal(share(acts), 0.25)
  assert.equal(sortOf('sleep', 'You slept.', false), 'other', 'the journal says that it did not go')
})

test('the same answer is the same with other numbers, other words of his and another way to the next one', () => {
  const same = (a: string, b: string) => assert.equal(lettersOf(a), lettersOf(b))
  same(CAP, `${CAP} You have looked more than once already today, and it was the same.`)
  same('You look for "the red moon". You do not see more than before.', 'You look for "my door". You do not see more than before.')
  same('You have 3 stones now. More does not go into your paws.', 'You have 12 stones now. More does not go into your paws.')
  same('There are no herbs within reach. The nearest that you have seen are not far, to your left.', 'There are no herbs within reach.')
  same('It falls down. 2 poles lie on the ground beside you now.', 'It falls down. You still hold the rope.')
  assert.notEqual(lettersOf(CAP), lettersOf(`${CAP} Your eyes have told you all.`), 'a new fact is a new answer')
  assert.match(lettersOf(''), /^[a-z]{8}$/)
})

test('no name of a person and no free word comes out', () => {
  nameStuff('~k1', { one: 'lump of Zorblax', many: 'lumps of Zorblax', kg: 1 })
  try {
    const words = ['Zorblax', 'my friend Zorblax', 'lump of Zorblax', 'Zorblax with a hat', 'mat of long grass from Zorblax', 'splinter in my palm', '', '~k1', 'constructor', '__proto__'], says = 'You look for "Zorblax". You do not see more than before.'
    const lines = words.flatMap((w, i) => [1, 2, 3].flatMap(h => [...look(h + i / 20, w, says), ...thought(h, { name: 'try', input: { action: `zorblax ${i}`, things: [w], on: w }, result: 'Zorblax is as before.' }, { name: 'offer_food', input: { animal: w }, result: 'There is no Zorblax.' }, { name: `zorblax_${i}`, input: { target: w }, result: says })]))
    const loops = loopsOf(actsOf(lines)), text = JSON.stringify(loops)
    assert.ok(loops.length); assert.doesNotMatch(text, /zorblax|splinter|palm|friend|hat\b|~/i)
    const closed = new Set(['own', ...Object.keys(STUFF).filter(k => k[0] !== '~'), ...FORM_NAMES, 'thing'])
    for (const l of loops) { assert.ok(closed.has(l.of), l.of); assert.ok(Object.hasOwn(DOES, l.act), l.act) }
    for (const input of [null, 'text', 3, { target: 4 }, { target: ['mushroom', 7] }, {}]) assert.equal(actsOf(thought(1, { name: 'look_at', input, result: CAP })).length, 1)
  } finally { forgetStuff('~k1') }
})

test('the thing is found in his words', () => {
  const of = (name: string, input: Record<string, unknown>) => actsOf(thought(1, { name, input, result: 'It is as before.' }))[0]!.of
  for (const [words, is] of [['the long grass', 'long grass'], ['3 bunches of long grass', 'grass'], ['mat of long grass', 'own'], ['great tree', 'great tree'], ['tin spoon', 'tin spoon'], ['smooth stone', 'smooth stone'], ['row of leaning sticks', 'frame'], ['fish trap', 'fish trap'], ['a blue tit', 'blue tit'], ['dried bunch of herbs', 'dried herbs'], ['shelter', 'shelter']] as const) assert.equal(of('look_at', { target: words }), is, words)
  assert.equal(of('gather', { what: 'long grass' }), 'grass')
  assert.equal(of('try', { action: 'hit', things: ['1 stone'], on: 'pine cone' }), 'pine cone')
  assert.equal(of('try', { action: 'hit', things: ['1 stone'], on: 'the ground' }), 'stone')
  assert.equal(actsOf(thought(1, { name: 'try', input: { action: 'Hang' }, result: 'It hangs for a moment, and falls down.' }))[0]!.act, 'hang')
  const world = readFileSync(join(HERE, 'src/server/world.ts'), 'utf8')
  for (const w of FIRST) assert.ok(world.includes(`'${w}'`), `${w} lies in his garden`)
})

test('the kind of the answer', () => {
  const things: Have[] = [{}, { stick: 2 }, { stone: 2 }, { clay: 2 }, { grass: 3, stick: 2 }, { 'sharp stone': 1, grass: 2 }, { vine: 2, stick: 3 }, { roots: 1 }]
  for (const act of ACTIONS) for (const have of things) for (const idea of ['', 'a roof']) { const says = nothing(act, have, idea), kind = sortOf('try', says); assert.ok(kind === 'nothing came' || kind === 'fell apart' || act === 'float', `${kind}: ${says}`) }
  for (const [act, says, kind] of [
    ['look_at', 'The red cap is too far away to see it well.', 'out of reach'], ['look_at', 'You are too far away from the mushrooms to see more.', 'out of reach'], ['walk', 'You walked some steps. The water is in the way.', 'out of reach'],
    ['gather', 'There is no long grass here now.', 'not there'], ['gather', 'There are no herbs within reach.', 'not there'], ['wash', 'There is no water within reach.', 'not there'], ['look_at', 'You look for "x". You do not see more than before.', 'not there'],
    ['try', nothing('hang', { herbs: 1 }), 'fell apart'], ['try', nothing('tie', { stick: 2 }), 'fell apart'], ['put_down', 'It slides down from the row of leaning sticks. 1 bunch of herbs lies on the ground beside you now.', 'fell apart'],
    ['try', nothing('hit', { stone: 1 }), 'nothing came'], ['try', nothing('press', { stick: 1 }), 'nothing came'], ['walk_to', 'You are already at the pool.', 'nothing came'], ['pick_up', 'You have 4 stones now. More does not go into your paws.', 'nothing came'],
    ['look_at', CAP, 'same words'], ['try', 'A blue sound is in the air.', 'other'], ['put_down', '3 stones lie on the ground beside you now.', 'went well'], ['pick_up', 'You hold the tin spoon.', 'went well'],
  ] as const) assert.equal(sortOf(act, says), kind, says)
})

test('each tool of his is either an act in the land or inside him', () => {
  const names = ['mind-tools.ts', 'making-tools.ts'].flatMap(f => [...readFileSync(join(HERE, 'src/server', f), 'utf8').matchAll(/\btool\('([a-z_]+)'/g)].map(m => m[1]!))
  assert.ok(names.includes('walk_to') && names.includes('gather') && names.length > 30)
  for (const n of names) assert.ok(Object.hasOwn(DOES, n) !== INNER.has(n), `${n} is in one of the two lists of src/shared/loops.ts`)
})

test('ten thousand thoughts are read fast', () => {
  const lines = Array.from({ length: 10_000 }, (_, i) => look(i / 10, ['mushroom', 'pool', 'a red thing'][i % 3]!, CAP)).flat()
  const ms = quiet(() => { loopsOf(actsOf(lines)) }, 2)
  assert.ok(ms < 1000, `${ms} ms`)
})

test('the tool reads a life of the lab, and writes nothing', async () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'loops-')), 'life')
  await live({ dir, policy: POLICIES.walker(), days: 1, seed: 420, life: 1 })
  const was = readdirSync(dir).join(), run = (env: Record<string, string>, ...args: string[]) => spawnSync(process.execPath, [join(HERE, 'tools/loops.ts'), ...args], { env: { ...process.env, ...env }, encoding: 'utf8' })
  const r = run({ DATA_DIR: dir }), out = JSON.parse(r.stdout) as { acts: number; share: number; loops: unknown[] }
  assert.equal(r.status, 0, r.stderr); assert.ok(out.acts > 20 && out.share >= 0 && out.share <= 1 && Array.isArray(out.loops)); assert.equal(readdirSync(dir).join(), was)
  const none = mkdtempSync(join(tmpdir(), 'loops-'))
  writeFileSync(join(none, 'x'), ''); assert.equal(run({ DATA_DIR: none }).status, 1); assert.equal(run({ DATA_DIR: dir }, 'more').status, 1)
})
