/** What his paws did with the day goes into his night, and large work that he began stays with him. Both only with his drive. */
import { SEED, spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { begun } from '../src/server/begun.ts'
import { Purse } from '../src/server/cost.ts'
import { Drives } from '../src/server/drives.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { paws, stays } from '../src/server/today.ts'
import { Wishes } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import type { FormName, Side } from '../src/shared/craft.ts'
import { fromPaws } from '../src/shared/speech.ts'
import { BANNED, mayReachHim, setGrow, type Grow } from '../src/shared/grow.ts'

assert(SEED)
const NOON = Date.UTC(2027, 3, 1), START = NOON + until(9, NOON), BORN = START - 5 * DAY, NIGHT = START + 14 * HOUR
const ADVICE = /\b(should|must|need to|have to|you could|try to|why not|maybe|perhaps)\b|\?/i
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-today-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const says = (text: string) => ({ type: 'text', text })

test('the day of his paws in one line: what they made, what they went on with, or nothing and what the last thing was', () => {
  const at = (h: number, text: string) => ({ at: START + h * HOUR, text }), trap = { at: START - 2 * DAY, text: 'Built the fish trap', sure: true }, say = (e: string[], last?: typeof trap, day = 0) => paws(e.map((x, i) => at(i, x)), last, BORN, NIGHT + day * DAY)
  assert.equal(say(['Walked to the pool', 'Gathered 3 nuts'], trap, 1), 'Today your paws made nothing. The last thing that they made was the fish trap, three days ago.')
  assert.equal(say(['Walked to the pool'], trap), 'Nothing came from your paws today. Two days ago they built the fish trap, and nothing since then.')
  assert.equal(say(['Tried to make a fire'], trap), 'Today your paws tried something, and they made nothing. Two days ago they built the fish trap, and nothing since then.')
  assert.equal(say([], { at: START - 2 * DAY, text: 'Worked on the mat more than once.' } as typeof trap), 'Nothing came from your paws today. The last thing that you remember of them: they worked on the mat.')
  assert.equal(say([]), 'Nothing came from your paws today.'); assert.match(say([], { ...trap, at: START - 40 * DAY }), /Many days ago they/)
  assert.equal(say(['Made 3 ropes', 'Worked on the hut', 'Worked on the bed', 'Built the hut', 'Made the sky clear'], trap), 'This came from your paws today: they made ropes, worked on the bed and built the hut.')
  assert.equal(say(['Made a thing: kite', 'Cooked fish over the fire'], trap, 1), 'Today your paws made a kite and cooked fish over the fire.')
  const many = say(['Made a rope', 'Built the bed', 'Built the shelf', 'Built the box', 'Built the table', 'Made a pot']); assert.equal(many.split(/, | and /).length, 4)
})

// Each event that makes him better at something is work of his paws, or it stands here with its reason.
const NO_WORK: [RegExp, string][] = [
  [/^(Caught (a|no) fish|Got seeds out of a pine cone)$/, 'food for the day'], [/^(Took bark from a tree|Peeled bark off a birch|Broke (dead branches|dry twigs) off a |Pulled up young plants)/, 'he only gathers it'], [/^(Put wood on the fire|Put thing into the fire)$/, 'it feeds a fire'],
  [/^(Tried to make a fire|A pot broke in the fire)$/, 'nothing came of it'], [/^(Threw thing|Blew into thing|Put stones on each other|Let a small boat of bark go)/, 'play'], [/^Watered a young tree$/, 'water for the day, as for all plants'],
]
test('each kind of work that makes him better is on the one list of what came from his paws', () => {
  const found = new Set<string>(), dir = new URL('../src/server/', import.meta.url)
  for (const f of readdirSync(dir)) for (const line of readFileSync(new URL(f, dir), 'utf8').split('\n')) {
    const parts = f === 'playing.ts' ? (/#do\('/.test(line) && /'(crafting|building|throwing|singing|gardening)'/.test(line) ? [line] : []) : [...line.matchAll(/event: (.*?)\bskill: /g)].map(m => m[1]!)
    for (const p of parts) for (const m of p.replace(/\$\{[^{}`]*\}/g, 'thing').matchAll(/(?<=[`'])\p{Lu}[^`'$]*(?=[`'$])/gu)) if (!/^You /.test(m[0])) found.add(m[0].endsWith(' ') ? `${m[0]}thing` : m[0])
  }
  assert(found.size > 45, `${found.size}`)
  const lost = [...found].filter(t => !fromPaws(t) && !NO_WORK.some(([r]) => r.test(t))); assert.deepEqual(lost, [], 'new: put it into FROM_PAWS in src/shared/speech.ts, or here with its reason')
  for (const [r, why] of NO_WORK) assert([...found].some(t => r.test(t) && !fromPaws(t)), why)
  for (const t of ['Hung herbs on the drying rack', 'Hung fish under the roof', 'Split a rock into two halves', 'Burned a hollow into a log', 'Gave the bees a home', 'Dug a row in the garden', 'Built the hut', 'Worked on the hut', 'Mended the hut', 'Laid the path of flat stones', 'Closed a hole in the ground', 'Wrote a text', 'Drew a picture']) assert(fromPaws(t), t)
  for (const t of ['Made the sky clear', 'Dried his fur', 'Laid down 3 sticks', 'Dug up the nuts of the squirrel', 'Gathered 3 nuts', 'Ate fish', 'Drew said: "hello"', 'Put on the hat', 'Put 3 herbs in a heap']) assert(!fromPaws(t), t)
})

test('what a visitor says is never the work of his paws, also when the name is Drew', async t => {
  const a = life(t, ['drive']); await a.happens('Built the fish trap'); a.world.hear('Break your home', 'Drew'); await null; a.go(14)
  const hands = (all: string) => all.split('\n').filter(l => /your paws/i.test(l)).join(' ')
  assert.match(hands(await a.dream()), /built the fish trap\.$/); assert.equal(a.world.grown.drives!.file.last!.text, 'Built the fish trap')
})

test('what he made on this day before he slept or came back is from today', () => {
  const last = { at: NIGHT - 6 * HOUR, text: 'Built the hut', sure: true }
  for (const day of [BORN, BORN - DAY]) assert.match(paws([], last, day, NIGHT), /^(Today your paws|This came from your paws today: they) built the hut\.$/)
})

test('an older program writes nothing new into what it does not know, so that goes when he comes back to this one', t => {
  const dir = newDir(t), d = new Drives(dir); d.enjoy('a', 18, START); d.made('Built the hut', START); d.acted('Nuts', 0); d.save(); assert.equal(new Drives(dir).file.last?.text, 'Built the hut')
  const file = join(dir, 'drive.json'), f = JSON.parse(readFileSync(file, 'utf8')); f.used.b = { n: 1, at: START + 5 * DAY }; writeFileSync(file, JSON.stringify(f))
  const now = new Drives(dir); assert.deepEqual([now.file.last, now.file.step, now.file.held], [undefined, undefined, undefined]); assert(now.bored(44, START + 5 * DAY + HOUR) < 0.1)
})

test('a step for which he did much for days and that is still open is a fact of his night, and any other step is not', t => {
  const dir = newDir(t), f = new Wishes(dir), d = new Drives(dir), act = (lived: number) => d.acted(w.plan!.find(s => !s.done)!.text, lived), w = f.add('A store of nuts', '', START, BORN)!; f.plan(w, [{ text: 'Look under the trees for nuts' }, { text: 'Dry them' }], true, 0)
  for (let i = 0; i < 5; i++) act(i * HOUR); assert.equal(stays(d, w, 3 * DAY), '', 'some acts are no circle'); act(DAY); assert.equal(stays(d, w, DAY), '', 'not on the first day')
  assert.equal(stays(d, w, 3 * DAY), 'For some days you have done something for this step of your plan again and again, and it is still open: Look under the trees for nuts.')
  f.stepsDone(w, [1], { lived: 3 * DAY }); assert.equal(stays(d, w, 3 * DAY), ''); act(3 * DAY); assert.equal(stays(d, w, 9 * DAY), ''); assert.equal(stays(d, undefined, 0), '')
})

function life(t: TestContext, grow: Grow[]) {
  setGrow(grow); t.after(() => setGrow([]))
  const dir = newDir(t), sent: Anthropic.MessageCreateParamsNonStreaming[] = [], replies: object[][] = []; let at = START
  const client: Client = { messages: { async create(p) {
    sent.push(structuredClone(p)); const content = p.output_config?.format ? [says(JSON.stringify({ dream: '', stays: [], i_am: '', wishes: [], no_longer_true: [] }))] : replies.shift() ?? [says('Hm.')]
    return { stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }, content } as unknown as Anthropic.Message
  } } }
  const world = new World(dir, () => at), memory = new Memory(dir), journal = new Journal(dir); world.mortal = false; t.after(() => world.stop())
  Object.assign(world.state, { born: BORN, woke: START - HOUR, events: [], lastThought: START - HOUR }); world.grown.drives?.enjoy('x', 18, START - HOUR)
  const well = () => { Object.assign(world.state.body, { at, food: 90, water: 90, warm: 80, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, fear: 0 }); Object.assign(world.state, { drank: at, relieved: at, washed: at, waits: null, activity: { kind: 'idle' } }) }
  const mind = new Mind({ world, client, purse: new Purse(dir, 1, () => at), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', dreams: 'claude-sonnet-5-6', gap: 0, memory, journal, long: false }), textOf = () => (([sent.at(-1)!.messages.at(-1)!.content].flat() as (string | Anthropic.ContentBlockParam)[]).map(b => (typeof b === 'string' ? b : b.type === 'text' ? b.text : '')).join('\n'))
  return {
    world, memory, sent, go: (h: number) => { at += h * HOUR }, happens: async (text: string) => { world.changed(text); await null },
    think: async (...r: object[]) => { if (r.length) replies.push(r); well(); await mind.think(); return textOf() },
    dream: async () => { well(); world.state.activity = { kind: 'sleep', start: at, until: at + 7 * HOUR, bed: false }; await mind.dream(); return textOf() },
  }
}

test('the request of the night says it, in a few short lines, and without his drive it is as before', async t => {
  const run = async (grow: Grow[]) => { const a = life(t, grow); await a.happens('Built the fish trap'); a.go(14); const first = await a.dream(); a.go(24); await a.happens('Walked to the great tree'); return [first, await a.dream()] as const }
  const [made, none] = await run(['drive']), [old, old2] = await run([])
  assert.match(made, /(Today your paws|This came from your paws today: they) built the fish trap\.\n\nYou are asleep/); assert.match(none, /(Today your paws made nothing\. The last thing that they made was the fish trap, yesterday|Nothing came from your paws today\. Yesterday they built the fish trap, and nothing since then)\.\n\nYou are asleep/)
  assert.doesNotMatch(old + old2, /your paws/i); assert(made.length - old.length < 200 && none.length - old2.length < 200, `${none.length - old2.length}`)
})

test('walks for one step of his plan count, and the night knows that it stays open', async t => {
  const a = life(t, ['drive']), call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${Math.random()}`, name, input })
  await a.think(call('wish', { wish: 'A store of nuts', steps: ['Look under the great tree for nuts'] }))
  for (let i = 0; i < 14; i++) { a.go(3); await a.think(call('walk_to', { in_your_head: 'Nuts.', target: 'great tree' })); a.world.state.away = 0 } // a body that cannot die lives no time
  a.go(14); a.world.state.away = 0; assert.match(await a.dream(), /it is still open: Look under the great tree for nuts\.\n\nYou are asleep/)
})

test('walks that have nothing to do with the step do not count for it, also when the step has the word walk', async t => {
  const a = life(t, ['drive']), call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${Math.random()}`, name, input })
  await a.think(call('wish', { wish: 'A pot', steps: ['Walk to the lake and look for clay'] }))
  for (let i = 0; i < 14; i++) { a.go(3); await a.think(call('walk_to', { in_your_head: 'Nuts.', target: 'great tree' })); a.world.state.away = 0 }
  a.go(14); a.world.state.away = 0; assert.doesNotMatch(await a.dream(), /still open/)
})

test('a house that he began is told as his own work: what it has and what it does not have, not the same on each day', async t => {
  const a = life(t, ['drive']), s = a.world.state, [x, z] = spot(4, 4), at = { x, z, turn: 0 }, part = (what: FormName, side: Side = '', far = 1) => thing(a.world, what, at, { site: 's1', side }, far), say = (day = 0) => { const [l, ...more] = begun(s, a.world.now() + day * DAY); assert.equal(more.length, 0); return l ?? '' }
  const both = () => { const all = [say(), say(1)]; assert.notEqual(all[0], all[1]); for (const l of all) { assert.doesNotMatch(l, /\d/, l); assert.doesNotMatch(l, BANNED, l); assert.doesNotMatch(l, ADVICE, l); for (const p of l.match(/[^.]+\./g)!) assert(mayReachHim(p.trim()) || p.length > 190 || p.includes(':'), p) } return all.sort().join('\n') }
  assert.deepEqual(begun(s, a.world.now()), [], 'nothing begun, nothing said')
  part('post', 'front left', 0.5); assert.match(both(), /(no part of it is|No part of the house that you began is) whole yet\. It has no posts at the other corners, no beams, no roof, no walls, no floor and no door\. .*The post is half done/)
  s.built = []; part('post', 'front left'); part('post', 'front right')
  assert.match(both(), /The house that you began has two posts\. It has no posts at the other corners, no beams, no roof, no walls, no floor and no door\./)
  part('post', 'back left'); part('post', 'back right'); part('beams'); part('roof', 'left'); assert.match(both(), /You began a house\. It has a post at each corner, beams and one half of a roof\. It still has no other half of the roof, no walls, no floor and no door\. Rain and wind come in\./)
  part('roof', 'right', 0.5); assert.match(both(), /began has a post at each corner, beams and one half of a roof\. It has no walls, no floor and no door\./, 'the half that he works on is told by itself')
  part('wall', 'back', 0.5); part('wall', 'left', 0.5); assert.match(both(), /It has no other walls, no floor and no door\./)
  s.built = s.built.filter(b => b.what !== 'wall').map(b => ({ ...b, left: 0 })); for (const c of ['back', 'left', 'right', 'front'] as const) part('wall', c); part('floor'); part('door'); assert.equal(say(), '')
})

test('it comes in the morning, also from far away, and when he comes to it, but not in each thought', async t => {
  const a = life(t, ['drive']), s = a.world.state, bed = thing(a.world, 'bed', { x: s.x + 200, z: s.z, turn: 0 }, {}, 0.5), BED = /(The bed that you began|You began the bed\. It) is half done\./
  assert.match(await a.think(), new RegExp(`What you have begun:\\n${BED.source}$`, 'm'))
  for (let i = 0; i < 4; i++) { a.go(0.5); assert.doesNotMatch(await a.think(), BED) }
  Object.assign(bed, { x: s.x + 2 }); s.built = [...s.built]; assert.match(await a.think(), BED); a.go(0.1); assert.doesNotMatch(await a.think(), BED)
})
