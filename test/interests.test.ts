/** What he wonders about: at most three, chosen by his dream out of what held him, and fed only by the world. See src/server/interests.ts. */
import { SEED } from './home.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { words } from '../src/server/alike.ts'
import { Purse } from '../src/server/cost.ts'
import type { Cups } from '../src/server/cup.ts'
import { keyOf, MOST, toHim, type Came, type Interests } from '../src/server/interests.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { triedIn } from '../src/server/tried.ts'
import { onMind } from '../src/server/onmind.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayNumber, HOUR, until } from '../src/shared/clock.ts'
import { BANNED, setGrow, type Grow } from '../src/shared/grow.ts'

assert(SEED)
const BORN = Date.UTC(2027, 5, 1), MORNING = BORN + 5 * DAY + until(8, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'hangs', 'sense', 'wise', 'turns', 'interest'], OFF = ON.filter(g => g !== 'interest'), ALL = () => true
const ADVICE = /\b(should|must|need to|have to|you could|try to|why not|maybe|perhaps)\b|\d|\?/i
const NEVER = () => false // his journal is whole, and he never tried it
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
  const a = life(t), p = a.part(); a.wonder(); const says = () => { const o = p.passing(NEVER); o?.came(); return o?.text }
  a.w.state.body.fear = 60; assert.equal(says(), undefined); a.well(); a.w.state.body.sick = 1e15; assert.equal(says(), undefined); a.well()
  const text = says()!; assert.match(text, /^You wondered if the whistle could call someone near\. You do not remember that you ever tried anything with it\. It lies (close|a few steps away), .+\.$/); assert.doesNotMatch(text, ADVICE); assert.doesNotMatch(text, BANNED)
  assert.equal(says(), undefined); a.go(2.9); assert.equal(says(), undefined); a.go(0.2); assert(says()); a.go(18); assert.equal(says(), undefined, 'not in the night'); a.go(3.1); assert(says(), 'the next morning')
  a.w.state.holding = 'whistle'; a.go(3.1); assert.equal(says(), undefined, 'nothing came of it, so it waits longer'); a.go(24); assert.match(says()!, /You hold it now\.$/); a.w.state.holding = null
  assert.equal(p.stops(a.w.state, a.now()), 'the wooden whistle'); assert.equal(p.stops(a.w.state, a.now()), undefined, 'once in a day'); a.w.state.items = []; a.go(48); assert.equal(says(), undefined, 'it is gone')
})

test('in his thoughts it stands in the place of the plan, his act feeds it, and the page of the owner has his question', async t => {
  const a = life(t), { w, dir } = a, sent: Anthropic.MessageCreateParamsNonStreaming[] = [], memory = new Memory(dir), journal = new Journal(dir); let acts: unknown[] = []
  const wish = memory.wishes.add('To build a house', '', a.now(), BORN)!; memory.wishes.plan(wish, [{ text: 'Dig a hole' }], true, a.now()); a.wonder()
  const client = { messages: { create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push(structuredClone(p)); const content = acts.length ? acts : [{ type: 'text', text: 'Hm.' }]; const stop_reason = acts.length ? 'tool_use' : 'end_turn'; acts = []; return { content, stop_reason, usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1, a.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal }), text = async () => { a.go(0.2); await mind.think(); return (sent.at(-1)!.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  let last = ''; for (let i = 0; i < 9 && !/You wondered/.test(last); i++) last = await text()
  assert.match(last.split('\n').at(-1)!, /^You wondered if the whistle could call someone near\./); assert.doesNotMatch(last, /You (work on|want) this/)
  acts = [{ type: 'tool_use', id: 'x1', name: 'try', input: { action: 'blow', things: ['wooden whistle'], idea: 'a sound' } }]; assert.doesNotMatch(await text(), /You wondered/); assert.equal(a.part().all[0]!.found.length, 1, JSON.stringify(a.part().all))
  const page = onMind(journal, memory.wishes, BORN, undefined, { state: w.state, now: a.now(), wonders: a.part().asks } as never); assert.deepEqual(page!.wonders, ['If the whistle could call someone near.']); assert.equal(onMind(journal, memory.wishes, BORN, undefined, { state: w.state, now: a.now(), wonders: [] } as never)!.wonders, undefined)
})

test('his save: on, off and on again, a broken file, a clock that stood, death and return', t => {
  const a = life(t), { dir } = a, file = join(dir, 'interests.json'); a.wonder(); a.part().came(a.blow()); a.w.save(); const kept = readFileSync(file, 'utf8')
  const again = (grow: Grow[]) => { setGrow(grow); const w = new World(dir, a.now); t.after(() => w.stop()); return { w, p: w.grown.part<Interests>('interest') } }
  assert.equal(again(OFF).p, undefined); assert.equal(readFileSync(file, 'utf8'), kept, 'a program without it leaves the file alone'); assert.equal(again(ON).p!.all.length, 1)
  const p = again(ON).p!, fed = p.all[0]!.fed; p.held(3 * DAY); assert.equal(p.all[0]!.fed, fed + 3 * DAY); p.wentBack(a.now() - DAY, DAY); assert(p.all[0]!.fed <= a.now() + 3 * DAY)
  a.w.save(); for (const bad of ['{', '[]', '{"v":2,"all":[]}', '{"v":1,"all":[{"about":3},null],"met":{"fox":null},"told":"x"}', 'null']) { writeFileSync(file, bad); const { p: o_ } = again(ON), o = o_!; assert.deepEqual(o.all, [], bad); assert.equal(o.passing(), undefined); assert(o.choose('act:tie', 'I like to tie.', 'what holds when I tie', ALL)) }
})

const step = (id: number, at: number, did: unknown[]) => ({ id, at, kind: 'thought', place: '', feeling: '', mood: 50, did }) as never
const tryOf = (action: string, things: string[], idea = '', on?: string) => ({ name: 'try', input: { action, things, idea, ...(on && { on }) }, result: 'Nothing comes of it.', ok: true })
/** A journal with these acts, one step for each. */
function journalOf(t: TestContext, first: number, ...did: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-tried-')); t.after(() => rmSync(dir, { recursive: true, force: true })); writeFileSync(join(dir, 'journal.jsonl'), did.map((d, i) => JSON.stringify(step(first + i, BORN + i * 1000, [d]))).join('\n') + '\n'); return new Journal(dir)
}

test('that he never tried it is said only when his whole journal knows it', t => {
  const j = journalOf(t, 1, tryOf('hit', ['1 stone'], 'a spark'), tryOf('blow', ['whistle']), tryOf('tie', ['5 sticks', '1 rope'], 'a frame'), { name: 'put_down', input: { what: '3 ferns' }, result: 'You laid them down.', ok: true }), tried = triedIn(j, BORN)
  assert.equal(tried('wooden whistle'), true, 'he called it "whistle"'); assert.equal(tried('smooth stone'), true); assert.equal(tried('red cap'), false); assert.equal(tried('rope', 'tie'), true); assert.equal(tried('rope', 'weave'), false); assert.equal(tried('fern', 'spread'), undefined, 'he laid it down, and that can be a cover')
  const late = triedIn(journalOf(t, 7, tryOf('hit', ['1 stone'])), BORN); assert.equal(late('red cap'), undefined, 'the first steps are missing'); assert.equal(late('stone'), true); assert.equal(triedIn(journalOf(t, 1), BORN)('red cap'), undefined)
  const old = triedIn(journalOf(t, 1, tryOf('hit', ['1 stone'])), BORN - DAY); assert.equal(old('red cap'), undefined, 'his life is older than his journal')
  j.write({ at: BORN + DAY, kind: 'thought', place: '', feeling: '', mood: 50, did: [tryOf('bend', ['red cap'])] } as never); assert.equal(triedIn(j, BORN)('red cap'), true, 'a new step counts at once')
  const a = life(t), p = a.part(); a.wonder(); assert.match(p.passing(NEVER)!.text, /never|ever tried/); for (const know of [() => true, () => undefined]) { assert.doesNotMatch(p.passing(know)!.text, /ever tried/); assert.deepEqual(p.seeds({ ...NOTHING, tried: know }), []) }
})

test('each try counts for the thing in it, also for his food, for what he holds, and for what he built', t => {
  const a = life(t), p = a.part(), s = a.w.state; s.items = [...s.items, { id: 'tin', name: 'tin box', x: s.x, z: s.z }, { id: 'cap', name: 'red cap', x: s.x, z: s.z }]
  p.came({ name: 'try', input: { action: 'spread', things: ['roots'], on: 'tin box' }, result: 'They lie there.', news: [], failed: false }); s.holding = 'whistle'; p.came({ name: 'try', input: { action: 'tie', things: ['grass'] }, result: 'It holds.', news: [], failed: false }); s.holding = null
  for (const [id, q, says] of [['tin', 'what the tin box holds', false], ['whistle', 'where the whistle came from', false], ['cap', 'who wore the red cap', true]] as const) { assert(p.choose(`thing:${id}`, q, q, ALL), q); (p.all as unknown[]).splice(0, p.all.length - 1); assert.equal(/ever tried/.test(p.passing(NEVER)!.text), says, id) }
  s.built = [{ id: 'b9', what: 'own', name: 'stiff tray', x: s.x, z: s.z, turn: 0, craft: 0, at: BORN, mix: {}, work: 1, left: 0, wear: 0 } as never]; (p.all as unknown[]).splice(0); assert(p.choose('thing:b9', 'The tray.', 'what the tray can carry', ALL)); assert.doesNotMatch(p.passing(NEVER)!.text, /ever tried/, 'he made it himself')
})

test('only an act with the thing itself feeds its question', t => {
  const a = life(t), p = a.part(), s = a.w.state, found = () => p.all.flatMap(i => i.found); a.wonder(); s.holding = 'whistle'
  p.came({ name: 'try', input: { action: 'tie', things: ['long grass', 'sticks'], idea: 'a bundle beside my whistle' }, result: 'The grass holds the sticks together.', news: ['Made a bundle of sticks'], failed: false }); assert.deepEqual(found(), [], 'he only held it')
  p.came(a.blow({ input: { action: 'blow', idea: 'a sound' } })); assert.equal(found().length, 1, 'nothing named, and the answer speaks of what he holds'); s.holding = null
  s.built = [{ id: 'b32', what: 'own', name: 'bar of two sticks', x: s.x, z: s.z, turn: 0, craft: 0, at: BORN, mix: {}, work: 1, left: 0, wear: 0 } as never]; assert(p.choose('thing:b32', 'The bar.', 'what the bar of two sticks can carry', ALL)); const bar = () => p.all.find(i => i.about === 'thing:b32')!.found.length
  p.came({ name: 'try', input: { action: 'burn', things: ['5 sticks'], idea: 'warm paws' }, result: 'The sticks burn.', news: [], failed: false }); assert.equal(bar(), 0); p.came({ name: 'try', input: { action: 'hang', things: ['1 rope'], on: 'the bar' }, result: 'The rope hangs there.', news: [], failed: false }); assert.equal(bar(), 1)
  s.items = [{ id: 'stone', name: 'smooth stone', x: s.x, z: s.z }]; a.go(72); assert(p.choose('thing:stone', 'The stone.', 'why the smooth stone is smooth', ALL)); p.came({ name: 'try', input: { action: 'hit', things: ['1 stone'] }, result: 'It rings.', news: [], failed: false }); assert.equal(p.all.find(i => i.about === 'thing:stone')!.found.length, 0, 'any stone is not this one')
})

test('near is what the world has near him, and not a word in what he reads', t => {
  const a = life(t), p = a.part(), wild = a.w.wild, near = wild.near.bind(wild); let is = ''; t.mock.method(wild, 'near', (k: string) => (is ? k === is : near(k)))
  assert(p.choose('animal:owl', 'The owl is quiet.', 'where the owl sleeps', ALL)); is = 'fox'; assert.doesNotMatch(p.passing()!.text, /near you/); is = 'owl'; assert.match(p.passing()!.text, /It is near you now\.$/)
  t.mock.restoreAll(); const s = a.w.state, hog = s.wild.hog; for (const k of ['hedgehog', 'owl', 'bow', 'hog']) assert.equal(wild.near(k), wild.tell(() => '').near.includes(`${k} (`) && k !== 'hog', `${k} ${hog.name}`)
})

test('an act that he did with this stuff is not called new, and when nobody knows nothing is said', t => {
  const a = life(t), p = a.part(); a.w.state.carry = { rope: { n: 1, old: 0, wet: 0 } } as never; assert(p.choose('act:tie', 'I like to tie.', 'what else holds when I tie', ALL)); const says = (tried: () => boolean | undefined) => p.passing(tried)!.text
  assert.match(says(NEVER), /Here are ropes, and you do not remember that you ever did it with that\.$/); for (const k of [() => true, () => undefined]) assert.match(says(k), /Nothing has come of it yet\.$/)
})

test('a new question has no old answer, and the same one comes less often while nothing comes of it', t => {
  const a = life(t), p = a.part(); a.wonder(); p.came(a.blow()); assert.match(p.passing()!.text, /This came of it last/); assert(p.choose('thing:whistle', 'The whistle.', 'where my whistle came from', ALL)); assert.match(p.passing()!.text, /^You wondered where your whistle came from\. Nothing has come of it yet\./); assert.deepEqual(p.all[0]!.found, [])
  const at: number[] = []; for (let h = 0; h < 7 * 24; h++) { p.all[0]!.woke = a.now(); const o = p.passing(); if (o) { o.came(); at.push(h) } a.go(1) }
  assert(at.length <= 8 && at.length >= 4, `${at}`); const gaps = at.slice(1).map((h, i) => h - at[i]!); assert(gaps.every((g, i) => !i || g >= gaps[i - 1]! - 12) && gaps.at(-1)! >= 40, `${gaps}`)
  p.came(a.blow()); let o = p.passing(NEVER); for (let i = 0; i < 24 && !o; i++) { a.go(1); o = p.passing(NEVER) } assert(o, 'something came of it, so it is near again')
})

test('a question is only about what is in his land or what he met', t => {
  const a = life(t), p = a.part(), ask = (q: string, world: string[] = []) => { const is = p.choose('thing:whistle', 'The whistle.', q, ALL, new Set(world)); (p.all as unknown[]).splice(0); return is }
  for (const q of ['if the whistle opens the computer and the internet', 'if computers can hear the whistle', 'if the whistle opens internet', 'if the old computer opens the whistle', 'if the whistle has an engine']) assert.equal(ask(q), false, q)
  for (const q of ['if the whistle can call someone near', 'where the whistle came from', 'if the fox hears my whistle', 'how the whistle sings']) assert.equal(ask(q), true, q); assert.equal(ask('if the whistle wakes the thunder'), false); assert.equal(ask('if the whistle wakes the thunder', ['thunder']), true)
})

/** He has a clay cup beside him, and wonders what a fire does with the water in it. */
const FIRE = 'what happens to water in the clay cup if the cup stands close by a fire', RAIN = 'Rain fell into the clay cup, and more water is in it than before.', LESS = 'Less water is in the clay cup than before.', STEAM = 'White steam comes up from the clay cup.'
function withCup(t: TestContext, question = FIRE) {
  const a = life(t, [...ON, 'cup']), s = a.w.state; s.items = [{ id: 'cup', name: 'clay cup', x: s.x + 1, z: s.z, mine: true }]; assert(a.part().choose('thing:cup', 'The clay cup holds water.', question, ALL, words(`${question} water fire`)))
  const burns = (x = 3, until = a.now() + 99 * DAY) => { s.fires = [{ id: 'f1', x: s.x + x, z: s.z, until } as never] }, saw = (result: string) => a.part().came({ name: 'try', input: { things: ['clay cup'] }, result, news: [], failed: false }) // as cup.ts gives it, when he comes by
  return { ...a, s, burns, saw, it: () => a.part().all[0]! }
}

test('what he only sees of a thing is no result, and what a fire did is one when he wondered about a fire', t => {
  const a = withCup(t), p = a.part(), look = (target: string, result: string) => p.came({ name: 'look_at', input: { target }, result, news: [], failed: false })
  a.saw(RAIN); a.saw(LESS); look('clay cup', 'A small cup of red clay. It is full of water.'); assert.deepEqual(a.it().found, []); assert.equal(a.it().heard, undefined); a.burns(); assert.match(p.passing()!.text, /close by a fire\. Nothing has come of it yet\. It lies /)
  p.came({ name: 'try', input: { action: 'put', things: ['clay cup'], on: 'fire' }, result: 'The clay cup stands beside the fire now.', news: [], failed: false }); assert.equal(a.it().found.length, 1); a.saw(STEAM); assert.equal(a.it().found.at(-1), STEAM)
  const b = withCup(t, 'if rain fills the clay cup'); b.saw(STEAM); assert.deepEqual(b.it().found, []); b.saw(RAIN); assert.deepEqual(b.it().found, [RAIN])
  const c = life(t), q = c.part(); assert(q.choose('animal:fox', 'The fox is red.', 'where the fox sleeps', ALL)); q.came({ name: 'look_at', input: { target: 'the fox' }, result: 'The fox lies under a pine.', news: [], failed: false }); assert.equal(q.all[0]!.found.length, 1, 'an animal answers a look')
})

test('the water in his cup itself: rain fills it, and that is no answer about a fire', t => {
  const a = withCup(t), cup = a.w.grown.part<Cups>('cup')!; cup.file.all.cup = { water: 0.9, heat: 8, at: a.now(), x: a.s.x + 1, z: a.s.z, saw: { much: 'little', feel: 'cold' } }
  assert.equal(cup.tell(a.s)[0]?.text, RAIN); cup.told(); assert.deepEqual(a.it().found, [])
})

test('a false result goes when the file loads, a true one stays, and the form of the file is the same', t => {
  const a = withCup(t), file = join(a.dir, 'interests.json'), TRY = 'You tried to put the clay cup on the fire. White steam comes up from the clay cup.', low = 'rain fell into the clay cup and more water is in it than before'
  const load = (about: string, question: string, found: string[], heard: string[] = [], same = 6) => { a.w.save(); const f = { v: 1, all: [{ about, words: 'The cup.', question, found, born: BORN, fed: BORN, same, asked: 3, told: BORN, heard }], met: { fox: { days: [1], at: BORN } }, told: BORN, stopped: {} }; writeFileSync(file, JSON.stringify(f)); const w = new World(a.dir, a.now); t.after(() => w.stop()); return { f, i: w.grown.part<Interests>('interest')!.all[0]! } }
  const { f, i } = load('thing:cup', FIRE, [RAIN, TRY, LESS], [low, 'less water is in the clay cup than before', 'it hisses'])
  assert.deepEqual(i, { ...f.all[0], found: [TRY], heard: ['it hisses'], same: 0 }, 'nothing else changed, and no word is new to an older program')
  assert.deepEqual(load('thing:cup', FIRE, [STEAM]).i.found, [STEAM], 'only a fire makes steam, so it is an answer'); assert.deepEqual(load('thing:cup', 'what the rain does with the clay cup', [STEAM]).i.found, []); assert.deepEqual(load('thing:cup', 'if rain fills the clay cup', [RAIN]).i.found, [RAIN])
  for (const [about, q, was] of [['thing:whistle', 'if the whistle sings', RAIN], ['thing:cup', FIRE, 'The rain fell into the ash.'], ['act:tie', 'what I can tie', STEAM]] as const) { const o = load(about, q, [was], ['x']); assert.deepEqual(o.i, o.f.all[0], `${about} ${was}`) }
})

const does = (...names: string[]) => names.map(name => ({ name, ok: true }))
test('a question comes in a free moment, and not between two works', t => {
  const a = life(t), p = a.part(), text = (...last: { name: string; ok?: boolean }[][]) => p.passing(NEVER, last)?.text; a.wonder()
  for (const last of [[does('try'), does('try')], [does('rest'), does('gather')], [does('rest', 'walk_to')], [does('rest'), does('try', 'keep_thought')], [does('try'), []], [does('go_on'), does('say')], [does('try'), does('relieve_yourself')], [does('try'), does('look_after')], [does('walk_to'), [{ name: 'rest', ok: false }]]]) assert.equal(text(...last), undefined, JSON.stringify(last))
  for (const last of [[does('try'), does('rest')], [does('gather'), does('walk_to', 'eat')], [does('try'), does('drink', 'say')], [does('sleep')], [[], []], [does('say'), does('look_at')], [does('wash'), []]]) assert.match(text(...last) ?? '', /^You wondered/, JSON.stringify(last))
  assert.equal(p.all[0]!.asked, undefined, 'what he did not hear is not counted')
})

test('a question about a thing comes only near it, and the one about a fire only where one burns', t => {
  const a = life(t), p = a.part(), s = a.w.state, w = s.items[0]!, x = w.x; a.wonder()
  w.x = s.x + 40; assert.equal(p.passing(NEVER), undefined); w.x = s.x + 13; assert.equal(p.passing(NEVER), undefined); s.holding = 'whistle'; assert.match(p.passing(NEVER)!.text, /You hold it now\.$/); s.holding = null; w.x = x; assert(p.passing(NEVER))
  const b = withCup(t), says = () => b.part().passing()?.text; assert.equal(says(), undefined, 'no fire'); b.burns(3, b.now() - 1); assert.equal(says(), undefined, 'only ash'); b.burns(30); assert.equal(says(), undefined, 'a fire far away'); b.burns(); assert(says())
  const c = life(t), q = c.part(); assert(q.choose('animal:owl', 'The owl is quiet.', 'where the owl sleeps', ALL)); assert(q.passing(), 'an animal is not held to one place')
})

test('a question that became quiet begins anew when he comes back to the thing', t => {
  const a = life(t), p = a.part(), s = a.w.state, w = s.items[0]!, x = w.x, i = () => p.all[0]!; a.wonder(); const pulse = () => p.pulse(s, a.now())
  Object.assign(i(), { asked: 4 }); pulse(); assert.equal(i().asked, 4, 'he was here all the time'); w.x = s.x + 60; pulse(); assert.equal(i().asked, 4); s.holding = 'whistle'; pulse(); s.holding = null; assert.equal(i().asked, undefined)
  Object.assign(i(), { asked: 4 }); w.x = s.x + 60; pulse(); w.x = x; pulse(); assert.equal(i().asked, 4, 'once in a day'); a.go(24); w.x = s.x + 60; pulse(); w.x = s.x + 20; pulse(); assert.equal(i().asked, 4, 'not near yet'); w.x = x; pulse(); assert.equal(i().asked, undefined)
})

test('his mind gives his last acts to his questions', async t => {
  const a = life(t), { w, dir } = a, memory = new Memory(dir), journal = new Journal(dir); a.wonder(); let last: unknown; const p = a.part(), was = p.passing.bind(p); t.mock.method(p, 'passing', (tried: never, acts: unknown) => { last = acts; return was(tried, acts as never) })
  const step = (kind: string, did?: unknown[] | null) => journal.write({ at: a.now(), kind, place: '', feeling: '', mood: 50, ...(did !== undefined && { did }) } as never); step('thought', [{ name: 'try', input: {} }]); step('thought', [{ name: 'rest', input: {}, ok: true }]); step('thought', null); step('event')
  const client = { messages: { create: async () => ({ content: [{ type: 'text', text: 'Hm.' }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } }) as unknown as Anthropic.Message } }
  await new Mind({ world: w, client, purse: new Purse(dir, 1, a.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory, journal }).think(); assert.deepEqual(last, [[{ name: 'rest', input: {}, ok: true }], []])
})

/** He holds a full cup at a fire that burns so long. hours: time goes on in small steps. */
function atFire(t: TestContext, question = FIRE, burning = 4) {
  const a = withCup(t, question), { s } = a, cups = a.w.grown.part<Cups>('cup')!, hours = (h: number) => { for (let i = 0; i < h * 12; i++) { a.go(1 / 12); cups.pulse(s, a.now()) } }; a.burns(1.5, a.now() + burning * HOUR); s.holding = 'cup'
  cups.file.all.cup = { water: 0.9, heat: 10, at: a.now(), x: s.x, z: s.z, held: true, saw: { much: 'full', feel: 'cold' } }; const by = () => { const f = cups.tell(s)[0]?.text; cups.told(); return f }
  return { ...a, cups, hours, by, seen: () => a.it().found }
}
test('he looks at the cup by the fire, and the steam is what came of his question', t => {
  const a = atFire(t); a.cups.toFire(true); a.hours(0.5); assert.match(a.w.lookAt('clay cup'), /White steam comes up from it\./); assert.equal(a.by(), undefined, 'he saw it already'); assert.deepEqual(a.seen(), [STEAM])
  const b = atFire(t); b.cups.toFire(true); b.hours(0.5); assert.equal(b.by(), STEAM); (b.part().all[0] as { found: string[]; heard?: string[] }).found = []; delete b.it().heard; b.w.lookAt('clay cup'); assert.deepEqual(b.seen(), [STEAM], 'also when he had seen it steam before he wondered')
  const c = atFire(t); c.s.fires = []; c.w.lookAt('clay cup'); assert.deepEqual(c.seen(), [], 'a cold cup says nothing about a fire')
})
test('the fire took the water while he was away, and that is an answer also after a new start. The air is none', t => {
  const GONE = 'No water is in the clay cup any more.', leaves = (a: ReturnType<typeof atFire>, h: number) => { const x = a.s.x; a.s.x += 60; a.hours(h); a.s.x = x }
  const a = atFire(t); a.cups.toFire(true); leaves(a, 8); const saved = JSON.parse(JSON.stringify(a.cups.file)); assert.equal(saved.all.cup.fire, true); assert.equal(a.by(), GONE); assert.deepEqual(a.seen(), [GONE]); assert.equal(a.cups.file.all.cup!.fire, undefined, 'it is told, so it is over')
  const b = atFire(t); b.cups.toFire(true); leaves(b, 8); b.w.lookAt('clay cup'); assert.deepEqual(b.seen(), [GONE], 'he looks into it first')
  const c = atFire(t); c.s.fires = []; c.s.holding = null; Object.assign(c.cups.file.all.cup!, { water: 0.02, held: undefined }); assert.equal(c.by(), GONE); assert.deepEqual(c.seen(), [], 'no fire was there')
  a.w.save(); const file = join(a.dir, 'interests.json'); writeFileSync(file, JSON.stringify({ v: 1, all: a.part().all, met: {}, told: 0, stopped: {} })); const w = new World(a.dir, a.now); t.after(() => w.stop()); assert.deepEqual(w.grown.part<Interests>('interest')!.all[0]!.found, [GONE], 'the next start keeps it')
})
test('a cup fact goes only when his question names another cause', t => {
  const GONE = 'No water is in the clay cup any more.', ICE = 'What is in the clay cup is ice, white and hard.', MELTS = 'The ice in the clay cup is water again.'
  const all: [string, string[], string[]][] = [['how long water stays in the clay cup', [GONE, LESS, RAIN, STEAM, ICE], []], ['if the clay cup fills when I leave it under the sky', [RAIN], [STEAM]], ['what happens to rainwater in the clay cup', [RAIN], [STEAM, ICE]], ['what happens when the water in the clay cup gets hot', [STEAM], [RAIN, ICE]], ['what the frost does with the clay cup', [ICE, MELTS], [RAIN, STEAM]], ['what the sun does with the clay cup', [], [RAIN, STEAM, ICE]], [FIRE, [STEAM], [RAIN, ICE, MELTS]]]
  const a = withCup(t), file = join(a.dir, 'interests.json')
  for (const [question, yes, no] of all) for (const [text, is] of [...yes.map(o => [o, 1] as const), ...no.map(o => [o, 0] as const)]) {
    Object.assign(a.it(), { question, found: [], heard: [] }); a.saw(text); assert.equal(a.it().found.length, is, `${question}: ${text}`)
    a.w.save(); writeFileSync(file, JSON.stringify({ v: 1, all: [{ about: 'thing:cup', words: 'The cup.', question, found: [text], born: BORN, fed: BORN, same: 5 }], met: {}, told: 0, stopped: {} })); const w = new World(a.dir, a.now), i = w.grown.part<Interests>('interest')!.all[0]!; w.stop(); assert.deepEqual([i.found.length, i.same], [is, is ? 5 : 0], `saved, ${question}: ${text}`)
  }
})
test('that an animal is not in sight is no answer, also when it is kept already', t => {
  const a = life(t), p = a.part(), NONE = 'You do not see a hedgehog now.', q = 'where does the hedgehog go'; assert(p.choose('animal:hedgehog', 'The hedgehog walks away.', q, ALL)); p.came({ name: 'look_at', input: { target: 'hedgehog' }, result: NONE, news: [], failed: false }); assert.deepEqual(p.all[0]!.found, [])
  a.w.save(); writeFileSync(join(a.dir, 'interests.json'), JSON.stringify({ v: 1, all: [{ about: 'animal:hedgehog', words: 'It walks.', question: q, found: [NONE, 'It sniffs at a leaf.'], heard: ['you do not see hedgehog now', 'it sniffs at leaf'], born: BORN, fed: BORN, same: 5 }], met: {}, told: 0, stopped: {} })); const w = new World(a.dir, a.now); t.after(() => w.stop()); const i = w.grown.part<Interests>('interest')!.all[0]!
  assert.deepEqual([i.found, i.heard, i.same], [['It sniffs at a leaf.'], ['it sniffs at leaf'], 0])
})
test('to go away and come back brings a question at most twice in one of his days, also after a new start', t => {
  const a = life(t); a.wonder(); const s = a.w.state, x = s.x, days = new Map<number, number>(); let p = a.part(), anew = 0
  for (let h = 0; h < 96; h++) {
    p.all[0]!.woke = a.now(); s.x = x + 60; p.pulse(s, a.now()); a.go(0.5); s.x = x; const was = p.all[0]!.asked; p.pulse(s, a.now()); if (was && !p.all[0]!.asked) anew++; a.go(0.5)
    if (h === 30) { a.w.save(); writeFileSync(join(a.dir, 'interests.json'), JSON.stringify({ v: 1, all: p.all, met: {}, told: 0, stopped: {} })); const w = new World(a.dir, a.now); t.after(() => w.stop()); Object.assign(w.state, { x: s.x, z: s.z, items: s.items, born: BORN }); Object.assign(w.state.body, s.body); p = w.grown.part<Interests>('interest')! }
    const o = p.passing(NEVER, [does('rest')]); if (o) { o.came(); const d = dayNumber(BORN, a.now()); days.set(d, (days.get(d) ?? 0) + 1) }
  }
  assert(Math.max(...days.values()) <= 2, JSON.stringify([...days])); assert([...days.values()].filter(n => n === 2).length >= 3, JSON.stringify([...days])); assert(anew <= days.size + 1, `${anew}`)
})
test('no question in the look that tells a fact about its own thing', t => {
  const a = atFire(t); a.cups.toFire(true); a.hours(0.5); const text = a.w.describe(true); assert.match(text, /White steam comes up from the clay cup\./); assert.equal(a.part().passing(), undefined); a.w.told(); assert.match(a.w.describe(true), /clay cup \(/); assert.match(a.part().passing()!.text, /This came of it last: white steam comes up/)
})
