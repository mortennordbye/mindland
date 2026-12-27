/** What he wonders about: at most three, chosen by his dream out of what held him, and fed only by the world. See src/server/interests.ts. */
import { SEED } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { keyOf, MOST, toHim, type Came, type Interests } from '../src/server/interests.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { onMind } from '../src/server/onmind.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { BANNED, setGrow, type Grow } from '../src/shared/grow.ts'

assert(SEED)
const BORN = Date.UTC(2027, 5, 1), MORNING = BORN + 5 * DAY + until(8, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'hangs', 'sense', 'wise', 'turns', 'interest'], OFF = ON.filter(g => g !== 'interest'), ALL = () => true
const ADVICE = /\b(should|must|need to|have to|you could|try to|why not|maybe|perhaps)\b|\d|\?/i
const NOTHING = { said: [], dropped: [], tried: () => false, likes: new Set<string>() }
function life(t: TestContext, grow = ON, dir = mkdtempSync(join(tmpdir(), 'ai-wonder-'))) {
  setGrow(grow); let at = MORNING; const w = new World(dir, () => at); w.mortal = false; t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, heaps: [], carry: {}, news: [], items: [{ id: 'whistle', name: 'wooden whistle', x: w.state.x + 2, z: w.state.z, mine: true }] })
  const well = () => { const now = w.now(); Object.assign(w.state.body, { at: now, food: 95, water: 95, warm: 80, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0 }); Object.assign(w.state, { relieved: now, washed: now, drank: now, woke: now - HOUR, waits: null, activity: { kind: 'idle', start: now } }) }; well()
  const part = () => w.grown.part<Interests>('interest')!, blow = (o: Partial<Came> = {}): Came => ({ name: 'try', input: { action: 'blow', things: ['wooden whistle'], idea: 'a sound' }, result: 'A high, soft note comes out of the whistle.', news: ['Blew into the wooden whistle, and it made a sound'], failed: false, ...o })
  return { w, dir, part, well, blow, go: (h: number) => { at += h * HOUR; well() }, now: () => at, wonder: () => part().choose('thing:whistle', 'The whistle is small.', 'if the whistle could call someone near', ALL) }
}

test('off, there is no such part and no file; on, the seeds are facts of what held him and never food', t => {
  const off = life(t, OFF); assert.equal(off.w.grown.part('interest'), undefined); assert(!existsSync(join(off.dir, 'interests.json')))
  const a = life(t), s = a.w.state
  for (const [k, want] of [['try tie grass,stick', 'act:tie'], ['try hang herbs,stick', undefined], ['gather reed', 'stuff:reed'], ['gather herbs', undefined], ['whistle', 'thing:whistle'], ['fox', 'animal:fox'], ['1,-2:pool', 'place:1,-2:pool'], ['1,-2:drank', undefined], ['split a rock', 'deed:split a rock'], ['build fish trap', undefined], ['snow', undefined]] as const) assert.equal(keyOf(k, s), want, k)
  const all = () => a.part().seeds({ ...NOTHING, said: ['I wonder what the fox eats. I wonder where the fox sleeps.'] })
  a.part().pulse(s, a.now()); a.go(1); a.w.grown.drives!.enjoy('fox', 10, a.now()); a.part().pulse(s, a.now()); a.go(24); a.w.grown.drives!.enjoy('fox', 10, a.now()); a.part().pulse(s, a.now())
  assert.deepEqual(all().map(o => o.name), ['the fox', 'the wooden whistle']); assert.equal(all()[0]!.text, 'Your words were: "I wonder where the fox sleeps." You met it on more than one day, and no need drove you there.')
  assert.equal(all()[1]!.text, 'It is yours, and you do not remember that you ever tried anything with it.')
  for (const o of all()) { assert.doesNotMatch(o.text, ADVICE); assert.doesNotMatch(o.text, BANNED) }
})

test('the dream chooses one: only a thing that he knows, a question about it, no advice, and at most three', t => {
  const a = life(t), p = a.part(), no = (key: string, w: string, q: string, known = ALL as (t: string) => boolean) => assert.equal(p.choose(key, w, q, known), false, `${key} ${q}`)
  no('thing:sword', 'The sword is sharp.', 'if the sword is sharp'); no('thing:whistle', 'It is small.', 'what the moon is'); no('thing:whistle', 'The whistle.', 'why I should blow the whistle'); no('thing:whistle', 'The whistle.', 'if the whistle brings food'); no('thing:whistle', 'The whistle.', 'the whistle'); no('thing:whistle', 'The whistle.', 'if the whistle can call a dragon', () => false)
  assert(a.wonder()); assert.equal(p.all[0]!.question, 'if the whistle could call someone near'); assert(!a.wonder(), 'the same question is no new one'); assert(p.choose('thing:whistle', 'The whistle is loud.', 'I wonder how far my whistle goes?', ALL)); assert.equal(p.all.length, 1); assert.equal(p.all[0]!.question, 'how far my whistle goes')
  for (const k of ['act:tie', 'animal:fox']) assert(p.choose(k, `I like ${k}.`, `what comes when I ${k === 'act:tie' ? 'tie' : 'see the fox'}`, ALL)); assert.equal(p.all.length, MOST); assert.equal(p.choose('act:dig', 'I like to dig.', 'what is there when I dig', ALL), false, 'all three are young'); a.go(3 * 24); assert(p.choose('act:dig', 'I like to dig.', 'what is there when I dig', ALL)); assert.equal(p.all.length, MOST)
  assert.equal(toHim('if I could call my friend, and what I am to him'), 'if you can call your friend, and what you are to him')
})

test('only a new answer of the world feeds it, the same four times is said, after five days it rests, and to meet the thing wakes it', t => {
  const a = life(t), p = a.part(), it = () => p.all[0]!; a.wonder(); const born = it().fed; a.go(1)
  p.came({ name: 'say', input: { text: 'My wooden whistle!' }, result: 'You said it.', news: [], failed: false }); p.came({ name: 'walk_to', input: { target: 'wooden whistle' }, result: 'You walked to the wooden whistle.', news: ['Walked to the wooden whistle'], failed: false }); p.came(a.blow({ input: { action: 'dig', things: ['wooden whistle'], idea: 'roots to eat' } })); assert.equal(it().found.length, 0); assert.equal(it().fed, born)
  p.came(a.blow()); assert.deepEqual(it().found, ['A high, soft note comes out of the whistle.']); const fed = it().fed; assert(fed > born)
  for (let i = 0; i < 4; i++) { a.go(1); p.came(a.blow()) } assert.equal(it().fed, fed, 'the same feeds nothing'); assert.match(p.forNight()[0]!.text, /^You wondered if the whistle could call someone near\. This came of it: A high, soft note comes out of the whistle\. It was the same each time\.$/)
  p.came(a.blow({ result: 'A dog looks up. It comes 3 steps nearer.' })); assert.equal(it().found.length, 2); assert.equal(it().same, 0); assert.doesNotMatch(it().found.join(' '), /\d/)
  a.go(5 * 24 + 1); assert.equal(p.awake.length, 0); assert.deepEqual(p.asks, []); p.pulse(a.w.state, a.now()); a.go(1); a.w.grown.drives!.enjoy('whistle', 5, a.now()); p.pulse(a.w.state, a.now()); assert.equal(p.awake.length, 1)
})

test('it comes to his mind in the morning and then each three hours at most, and not in pain, fear or hunger', t => {
  const a = life(t), p = a.part(); a.wonder(); const says = () => { const o = p.passing([]); o?.came(); return o?.text }
  a.w.state.body.fear = 60; assert.equal(says(), undefined); a.well(); a.w.state.body.sick = 1e15; assert.equal(says(), undefined); a.well()
  const text = says()!; assert.match(text, /^You wondered if the whistle could call someone near\. You do not remember that you ever tried anything with it\. It lies (close|a few steps away), .+\.$/); assert.doesNotMatch(text, ADVICE); assert.doesNotMatch(text, BANNED)
  assert.equal(says(), undefined); a.go(2.9); assert.equal(says(), undefined); a.go(0.2); assert(says()); a.go(18); assert.equal(says(), undefined, 'not in the night'); a.go(3.1); assert(says(), 'the next morning')
  a.w.state.holding = 'whistle'; a.go(3.1); assert.match(says()!, /You hold it now\.$/); a.w.state.holding = null
  assert.equal(p.stops(a.w.state, a.now()), 'the wooden whistle'); assert.equal(p.stops(a.w.state, a.now()), undefined, 'once in a day'); a.w.state.items = []; a.go(4); assert.equal(says(), undefined, 'it is gone')
})

test('in his thoughts it stands in the place of the plan, his act feeds it, and the page of the owner has his question', async t => {
  const a = life(t), { w, dir } = a, sent: Anthropic.MessageCreateParamsNonStreaming[] = [], memory = new Memory(dir), journal = new Journal(dir); let acts: unknown[] = []
  const wish = memory.wishes.add('To build a house', '', a.now(), BORN)!; memory.wishes.plan(wish, [{ text: 'Dig a hole' }], true, a.now()); a.wonder()
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); const content = acts.length ? acts : [{ type: 'text', text: 'Hm.' }]; const stop_reason = acts.length ? 'tool_use' : 'end_turn'; acts = []; return { content, stop_reason, usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1, a.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal }), text = async () => { a.go(0.2); await mind.think(); return (sent.at(-1)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  let last = ''; for (let i = 0; i < 9 && !/You wondered/.test(last); i++) last = await text()
  assert.match(last.split('\n').at(-1)!, /^You wondered if the whistle could call someone near\./); assert.doesNotMatch(last, /You (work on|want) this/)
  acts = [{ type: 'tool_use', id: 'x1', name: 'look_at', input: { target: 'wooden whistle' } }]; assert.doesNotMatch(await text(), /You wondered/); assert.equal(a.part().all[0]!.found.length, 1, JSON.stringify(a.part().all))
  const page = onMind(journal, memory.wishes, BORN, undefined, { state: w.state, now: a.now(), wonders: a.part().asks } as never); assert.deepEqual(page!.wonders, ['If the whistle could call someone near.']); assert.equal(onMind(journal, memory.wishes, BORN, undefined, { state: w.state, now: a.now(), wonders: [] } as never)!.wonders, undefined)
})

test('his save: on, off and on again, a broken file, a clock that stood, death and return', t => {
  const a = life(t), { dir } = a, file = join(dir, 'interests.json'); a.wonder(); a.part().came(a.blow()); a.w.save(); const kept = readFileSync(file, 'utf8')
  const again = (grow: Grow[]) => { setGrow(grow); const w = new World(dir, a.now); t.after(() => w.stop()); return { w, p: w.grown.part<Interests>('interest') } }
  assert.equal(again(OFF).p, undefined); assert.equal(readFileSync(file, 'utf8'), kept, 'a program without it leaves the file alone'); assert.equal(again(ON).p!.all.length, 1)
  const p = again(ON).p!, fed = p.all[0]!.fed; p.held(3 * DAY); assert.equal(p.all[0]!.fed, fed + 3 * DAY); p.wentBack(a.now() - DAY, DAY); assert(p.all[0]!.fed <= a.now() + 3 * DAY)
  a.w.save(); for (const bad of ['{', '[]', '{"v":2,"all":[]}', '{"v":1,"all":[{"about":3},null],"met":{"fox":null},"told":"x"}', 'null']) { writeFileSync(file, bad); const { p: o_ } = again(ON), o = o_!; assert.deepEqual(o.all, [], bad); assert.equal(o.passing([]), undefined); assert(o.choose('act:tie', 'I like to tie.', 'what holds when I tie', ALL)) }
})
