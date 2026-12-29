/** With "voice" he talks and thinks like a man who lives alone in the woods, and with "rows" he does a whole piece of work in one thought. Without them each word is as before. */
import { SEED, spot } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { EACH_BEGINS, IN_A_ROW, Mind, ROWS, VOICE, type Client } from '../src/server/mind.ts'
import { alike, words } from '../src/server/alike.ts'
import { sleepsHere } from '../src/server/acts.ts'
import { promises, serves } from '../src/server/chosen.ts'
import { Inner } from '../src/server/inner.ts'
import { ownNext, split } from '../src/server/onmind.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { spokeTo, talksTo } from '../src/server/spoke.ts'
import { tone } from '../src/server/taste.ts'
import { Will } from '../src/server/will.ts'
import type { Wish } from '../src/server/wishes.ts'
import { THEN } from '../src/server/then.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { isLoud, whines } from '../src/shared/speech.ts'
import { growsIn, setGrow, type Grow } from '../src/shared/grow.ts'

assert(SEED)
const BORN = Date.UTC(2027, 3, 1), START = BORN + 3 * DAY + until(10, BORN), ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'turns']
type Sent = Anthropic.MessageCreateParamsNonStreaming
const call = (name: string, input: object) => ({ type: 'tool_use', id: `${name}${Math.random()}`, name, input }), says = (text: string) => ({ type: 'text', text })
/** His real mind in his real world, with answers that we write. */
function life(t: TestContext, more: Grow[] = [], dir = mkdtempSync(join(tmpdir(), 'ai-voice-'))) {
  setGrow([...ON, ...more]); let at = START; const world = new World(dir, () => at, { now: () => at, after: () => () => {}, wait: () => Promise.resolve() }), memory = new Memory(dir), sent: Sent[] = [], replies: object[][] = []
  world.mortal = false; if (!world.state.lastThought) Object.assign(world.state, { born: BORN, events: [], woke: START - 3 * HOUR })
  t.after(() => { world.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const well = () => { Object.assign(world.state.body, { at, food: 90, water: 90, warm: 80, health: 100, wet: 0, sick: 0, fear: 0, hurt: 0 }); Object.assign(world.state, { drank: at, relieved: at, washed: at, waits: null }); if (world.state.activity.kind !== 'sleep') world.state.activity = { kind: 'idle' } }; well()
  const client: Client = { messages: { async create(p) { sent.push(structuredClone(p)); const content = replies.shift() ?? [says('Hm.')]; if (!content.length) throw new Error('No line'); return { content, stop_reason: content.some(b => 'name' in b) ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world, client, purse: new Purse(dir, 1, () => at), see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', gap: 0, memory, journal: new Journal(dir), long: false })
  return { world, memory, mind, sent, replies, dir, well, now: () => at, go: (h: number) => { at += h * HOUR }, think: async (...content: object[]) => { if (content.length) replies.push(content); well(); await mind.think() } }
}
const first = (p: Sent) => (p.system as Anthropic.TextBlockParam[])[0]!.text, tool = (p: Sent, name: string) => p.tools!.find(t => 'name' in t && t.name === name) as Anthropic.Tool
const head = (p: Sent) => (tool(p, 'walk_to').input_schema.properties as Record<string, { description: string }>).in_your_head!.description

test('off: his first text and his tools are as before, and each switch changes only its own words', async t => {
  assert.throws(() => growsIn('voice'), /needs "sense"/); assert.throws(() => growsIn('rows'), /needs "sense"/)
  const a = life(t); await a.think(); const was = a.sent[0]!
  assert(first(was).includes(IN_A_ROW)); assert(!first(was).includes(ROWS) && !first(was).includes(VOICE))
  assert.equal(tool(was, 'say').description, 'Say something out loud.'); assert.equal(tool(was, 'talk_to_yourself').description, 'Say something to yourself. Nobody hears it.')
  assert.equal(head(was), 'What is in your head while you do it: a smell, a picture, a feeling, a memory, a question, half a sentence.')
  const r = life(t, ['rows']); await r.think(); const rows = r.sent[0]!
  assert.equal(first(rows), first(was).replace(IN_A_ROW, ROWS)); assert(first(rows).includes(`${ROWS}${EACH_BEGINS}`)); assert.equal(head(rows), `${head(was)} For the next acts of the same go it can be empty.`)
  const v = life(t, ['voice']); await v.think(); const voice = v.sent[0]!
  assert.equal(first(voice), `${first(was)}\n\n${VOICE}`); assert.match(head(voice), /^What you mutter while you do it: a curse/); assert.match(tool(voice, 'say').description!, /a curse, a laugh/); assert.match(tool(voice, 'talk_to_yourself').description!, /^Mutter/)
  const other = (p: Sent) => p.tools!.map(o => JSON.stringify(o).replaceAll(head(p), '')).filter(o => !/"name":"(say|talk_to_yourself)"/.test(o)) // a wish, what he keeps and all else are asked for as before
  assert.deepEqual(other(voice), other(was))
  const bare = (l: string[]) => l.map(o => { const t = JSON.parse(o) as Anthropic.Tool, { [THEN]: list, ...properties } = t.input_schema.properties as Record<string, unknown>; return JSON.stringify(list ? { ...t, input_schema: { ...t.input_schema, properties, required: t.input_schema.required!.filter(k => k !== THEN) } } : t) }), on = other(rows)
  assert.deepEqual(bare(on), other(was)); assert.deepEqual(on.filter((o, i) => o !== other(was)[i]).map(o => (JSON.parse(o) as { name: string }).name).sort(), ['walk', 'walk_softly_to', 'walk_to'])
})
test('the voice stands before his rules', t => { const { mind } = life(t, ['voice']); assert(mind.system.endsWith(VOICE)); assert.doesNotMatch(VOICE + ROWS, /—|–/) })

test('a conversation goes on after a restart, and begins again once when a switch comes', async t => {
  const a = life(t); await a.think(); await a.think(); assert.equal(a.sent[1]!.messages.length, 3); a.world.save(); a.world.stop()
  for (const more of [['rows'], ['rows', 'voice']] as Grow[][]) {
    const b = life(t, more, a.dir); await b.think(); assert.equal(b.sent[0]!.messages.length, 1, `${more}: it begins again`); b.world.save(); b.world.stop()
    const c = life(t, more, a.dir); await c.think(); assert.equal(c.sent[0]!.messages.length, 3, `${more}: only once`); c.world.save(); c.world.stop()
  }
})

test('his night has the same voice for who he is, and all else of it is asked for as before', async t => {
  const night = async (more: Grow[]) => { const a = life(t, more); await a.think(); a.go(12); a.well(); Object.assign(a.world.state, { slept: 0, activity: { kind: 'sleep', start: a.now(), until: a.now() + 9 * HOUR } }); a.sent.length = 0; a.replies.push([says(JSON.stringify({ dream: '', stays: [], i_am: '', wishes: [], no_longer_true: [] }))]); await a.mind.dream(); return a.sent.find(p => p.output_config?.format)! }
  const was = await night([]), is = await night(['voice']), form = (p: Sent) => (p.output_config!.format as unknown as { schema: { properties: Record<string, { description: string }> } }).schema.properties
  assert(!String(was.system).includes(VOICE)); assert(String(is.system).endsWith(VOICE)); assert.match(form(is).i_am!.description, /as you would say it to yourself today\./)
  assert.deepEqual({ ...form(is), i_am: 0 }, { ...form(was), i_am: 0 })
})

// ---- what reads his rough words

test('a curse and a laugh are no shout, and "GET OUT!" is one', t => {
  const soft = ["Ha! Look at that, it's standing.", 'Damn it!', 'Shit! My paw!', 'Yes! All of them stand.', 'Yes! Damn good!', 'Bloody hell!', 'Oh, come on!', 'Hm.', '. . . . . .', '...........'], loud = ['GET OUT!', 'GET OUT OF MY FOOD', 'Get your nose out of THERE!', 'HEY! DROP IT!']
  t.after(() => setGrow([])); setGrow(ON); assert(isLoud('Ha!') && isLoud('GET OUT') && !isLoud('Hello.')) // as before
  setGrow([...ON, 'voice']); for (const s of soft) assert(!isLoud(s), s); for (const s of loud) assert(isLoud(s), s)
})
test('words that chase, with a "!", are loud too: the fox drops his fish. Care, the weather and his own way are none', t => {
  const loud = ['Shoo!', 'Get off my fish!', 'Hey! Fox! Drop it, you bastard!', 'Scram, you thief!', 'Oi, get away from that!', 'Piss off!', 'Clear off, fox!', 'Leave it!', 'Get lost!', 'You, back off!', 'Get out!', 'Bloody fox, get out of there!', 'Stay away from my food!', 'Shoo, shoo! Go on.', 'Leave my fish alone!', 'Oi, leave that damn fish alone, fox!', 'Little bastard, get off my fish!', 'Get off my fish, you little shit!']
  const soft = ['Get out of this rain, little one!', 'Little one, stay back!', 'Poor bastard, get out of there!', "Don't leave me alone!", 'Leave my fish alone.', 'I leave my fish alone!', 'Get back here, dog!', 'Come back!', "I'm gonna get out of here!", "Don't go away!", 'Go away, rain!', 'Go back to sleep, dog!', 'Shoo.', 'Get off my fish.', 'Get away. Ha!', 'Damn it, I have to go back!', 'Yes! Damn good!', 'Bloody hell!', 'The bird is off!']
  const a = life(t, ['voice']); for (const s of loud) assert(isLoud(s), s); for (const s of soft) assert(!isLoud(s), s)
  const w = a.world, [x, z] = spot(4, 4), at = (text: string) => { const fox = { kind: 'fox', name: null, den: [x + 30, z], path: [[x + 5, z], [x + 5, z + 0.001]], start: a.now() - 1000, pace: 1, then: 'eat', until: a.now() + HOUR, next: Infinity, trust: 20, good: 0, bad: 0, met: true, nature: 'bold', gained: 0, day: 0, mouth: 'fish' }; w.state.wild.beasts!.all = { fox } as never; Object.assign(w.state, { x, z }); w.say(text); return w.state.wild.beasts!.all.fox! }
  const gone = at('Get off my fish!'); assert(!gone.mouth && gone.trust < 20, 'it lets the fish fall and trusts him less'); const stays = at('Ha! Damn good!'); assert.equal(stays.mouth, 'fish'); assert(stays.trust >= 20)
})
test('3 m from the hedgehog a laugh costs no trust, and a shout does. Without the switch both do', t => {
  const says = (more: Grow[], text: string) => {
    const { world: w } = life(t, more), [x, z] = spot(4, 4), hog = w.state.wild.hog; Object.assign(w.state, { x, z }); Object.assign(hog, { path: [[x + 3, z], [x + 3, z + 0.001]], start: w.now() - 1000, then: 'sniff', until: w.now() + HOUR, met: true, trust: 30 })
    w.say(text); return { by: hog.trust - 30, ball: w.state.wild.hog.then === 'ball' }
  }
  const laugh = says(['voice'], 'Ha! Damn thing holds.'); assert(laugh.by >= 0 && !laugh.ball, `${laugh.by}`)
  const yes = says(['voice'], 'Yes! They all stand. Damn good.'); assert(yes.by >= 0 && !yes.ball)
  const shout = says(['voice'], 'GET OUT!'); assert(shout.by < 0 && shout.ball); const was = says([], 'Ha! Damn thing holds.'); assert(was.by < 0 && was.ball)
})

const GRUMBLES = ["Wet again. I hate this rain, and I'm cold.", 'Damn sticks. My paws hurt.', "I'm tired, hungry and wet. Bloody miserable.", "Bad wood. It won't burn, the bastard.", 'Cold. Cold and alone out here, and angry too.'], TODAY = ['The rain has made my fur wet and I am cold.', 'I am tired, but the day was not bad.', 'My paw hurts a little.', 'It is cold, and I am alone here.', 'The wood is wet.']
test('twenty grumbling thoughts lower his mood and his taste not more than the words of today', t => {
  const lives = (more: Grow[], all: string[]) => {
    const a = life(t, more), inner = new Inner(a.world, a.memory), like: number[] = []; a.world.state.mood.level = 70
    for (let i = 0; i < 20; i++) { a.go(0.5); a.well(); inner.after([{ name: 'rest', input: {}, ok: true }], [all[i % all.length]!], 'pool'); like.push(a.memory.tastes.like('place:pool', a.now())) }
    return { mood: a.world.state.mood.level, like: like.at(-1)! - like[0]! }
  }
  const today = lives([], TODAY), rough = lives(['voice'], GRUMBLES), without = lives([], GRUMBLES), glad = lives(['voice'], ['This is good. I love this fire.'])
  assert(rough.mood >= today.mood - 0.5, `${rough.mood} and ${today.mood}`); assert(rough.like >= today.like - 0.02, `${rough.like} and ${today.like}`); assert(without.like < rough.like, 'the switch does it'); assert(glad.like > rough.like, 'and what is good still lifts him')
  const proud = lives(['voice'], ['Yes! They all stand. Damn good.']), plain = lives(['voice'], ['They all stand.']); assert(proud.mood >= plain.mood && proud.like >= plain.like, 'a curse beside it takes nothing from "good"')
  assert(tone('Damn good.') > 0 && tone('Shit, my legs are heavy.') === 0)
})

const wish = (text: string, ...plan: string[]) => ({ id: 1, text, at: 0, met: 0, is: 'open', plan: plan.map(text => ({ text })) }) as unknown as Wish
test('"I\'m gonna fetch the pole" is a plan, "I\'m gonna freeze" and "no way" are none', t => {
  const a = life(t, ['voice']), plans = (s: string) => { const w = new Will(mkdtempSync(join(tmpdir(), 'ai-voice-'))); w.after([], [s], '', a.now()); return w.begun.length }
  for (const s of ["I'm gonna fetch the pole.", 'I gotta fix that damn roof.', "I've got to get more wood.", 'Gonna grab some poles by the pines.', 'Gotta patch the bloody cover.', "Don't worry, I'll fix the roof.", "Damn rain. I'll fetch the pole."]) assert.equal(plans(s), 1, s)
  for (const s of ["No way I'm gonna fetch that pole.", "I'm not gonna fetch the pole.", "I'm gonna freeze to death out here.", 'I gotta say, that soup was good.', "It's gonna rain on my wood again.", "Like hell I'll carry that log.", 'I got to the river at last.', "I ain't gonna fetch the pole."]) assert.equal(plans(s), 0, s)
  assert(whines("I'll go mad here")); setGrow(ON); assert(!whines("I'll go mad here"))
})
test('a rough promise is kept with the name, and it ends when he did it or says otherwise', t => {
  const a = life(t, ['voice']), S = "Yeah, yeah. I'm gonna go fix the damn roof.", has = (then: { name: string; input: object; ok: boolean }[], later = '') => { const w = new Will(mkdtempSync(join(tmpdir(), 'ai-voice-'))); w.after([{ name: 'say', input: { words: S }, ok: true }], [S], '', a.now(), ['Ann']); assert.equal(w.begun.length, 1); assert.equal(w.begun[0]!.to, 'Ann'); w.after(then as never, later ? [later] : [], '', a.now() + HOUR); return w.begun.filter(b => !b.done).length }
  assert.equal(has([]), 1); assert.equal(has([{ name: 'go_on', input: { thing: 'the roof' }, ok: true }]), 0); assert.equal(has([{ name: 'go_on', input: { thing: 'the damn fence' }, ok: true }]), 1, 'a curse is no thing'); assert.equal(has([], "I'm not gonna fix the roof."), 0)
})
test('his choice of a wish: rough words for the work bring it in front, a rough no does not', t => {
  life(t, ['voice']); const house = wish('Build a house with four posts', 'Fetch poles for the beams')
  for (const s of ["Fine. I'm gonna finish the damn house.", 'Gotta get on with the house.', "I've got to work on that bloody house.", "Don't worry, I'll build the house."]) assert(promises(house, s), s)
  for (const s of ["No way I'm gonna finish that house.", "I'm not gonna build a house.", "I'm gonna finish the house tomorrow.", "Like hell I'll build a house.", "I'm gonna fix the damn roof.", 'You gonna finish the house?', "I'm gonna freeze by the house."]) assert(!promises(house, s), s)
  const act = (head: string) => ({ name: 'gather', input: { what: 'poles' }, head, moved: '' })
  assert(serves(house, act('Damn heavy. For the house, for the love of god.'))); assert(!serves(house, act('Damn heavy.')), 'short words name nothing, and then nothing changes'); assert(!serves(house, act('For the bloody fire.')))
})
test('what the window shows as next: his plan in rough words, and never a complaint', t => {
  life(t, ['voice'])
  assert.deepEqual(split("Bloody rain. I'm gonna fetch the pole."), { thought: 'Bloody rain.', next: "I'm gonna fetch the pole." }); assert.equal(split("Cold. I'm gonna freeze out here.").next, ''); assert.equal(split("No way I'm gonna do that.").next, '')
  for (const s of ["I'm gonna fetch the pole.", 'Gotta fetch the pole.', "I've got to fetch the pole.", 'I gotta fetch the pole.']) assert.equal(ownNext(s, START).text, 'Fetch the pole', s)
})
test('two rough sentences are not alike for their curses and short forms, and without the switch each word counts as before', t => {
  life(t, ['voice']); assert.deepEqual([...words("I'm gonna fix the damn roof, can't wait")], [...words('fix roof wait')]); assert(!alike("Damn it, I don't care.", "Damn it, I don't sleep.")); assert(alike('Damn rain on my roof.', 'Rain on the roof again.'))
  setGrow(ON); assert(words("I can't, damn").has('damn'))
})
test('he lies down where he is when he says so in rough words', () => { for (const s of ['Screw it, sleeping here.', "Too tired. I'm gonna crash right here.", 'Lying down here.']) assert(sleepsHere(s), s); for (const s of ['I see the cat, sleeping here.', 'I see the cat sleeping here.', 'The dog, lying here.', 'Not sleeping here.', "Can't stay here.", 'Bed. Now.']) assert(!sleepsHere(s), s) })

// ---- to whom he talked

test('he talked to it, or only of it', () => {
  for (const s of ['Hey, dog.', 'Good morning, dog. I am glad.', 'You again, you old dog.', 'Dog, you bloody thief.', 'Morning, dog.', 'Easy, you silly dog, easy.', 'Come here, dog!', "Oh hell, dog, don't look at me."]) assert(talksTo(s, 'dog'), s)
  for (const s of ['The dog is gone.', 'That dog took my fish.', 'I lost my dog.', 'It smells like wet dog.', 'A dog came.', 'Hot day.', 'No dog. Damn.', 'Wet dog.', 'Damn dog.', 'Dog.', 'What dog?', 'Fire, soup, dog.', 'Dog, fire, soup.', 'Morning, dog, soup.', 'Fish, dog and rain.', 'Dog hair on all of it.']) assert(!talksTo(s, 'dog'), s)
  assert(talksTo('Come here, Bo!', 'Bo')); assert(!talksTo('Bo is gone.', 'Bo')); assert(!talksTo('Lost Bo.', 'Bo'))
})
test('the line is true: today only, not for a visitor, not for one of two', () => {
  const at = START, said = (text: string, ago = 0.5) => ({ at: at - ago * HOUR, text: `Said: "${text}"` }), dog = ['dog']
  assert.equal(spokeTo([said('Hey, dog.')], dog, at), 'You talked to the dog a short time ago.'); assert.equal(spokeTo([said('Hey, dog.', 2)], dog, at), 'You have talked to the dog today already.'); assert.equal(spokeTo([said('Hey, dog.', 24)], dog, at), undefined)
  assert.equal(spokeTo([said('Hey, dog.')], ['cat'], at), undefined); assert.equal(spokeTo([said('Hey, dog.')], ['dog', 'dog'], at), undefined); assert.equal(spokeTo([said('Hey, dog.')], ['Bo the dog'], at), undefined, 'it could be another dog'); assert.equal(spokeTo([said('Hey, dog.')], dog, at, [], n => n === 'dog'), undefined, 'there are two in his land'); assert.equal(spokeTo([said('Hey, Bo.')], ['Bo the dog', 'robin'], at), 'You talked to Bo a short time ago.')
  assert.equal(spokeTo([{ at: at - 0.55 * HOUR, text: 'Ann said: "What is it called?"' }, said('Hey, dog.')], dog, at), undefined, 'that was an answer')
  const told = [{ at: at - 0.4 * HOUR, text: 'You talked to the dog a short time ago.' }]; assert.equal(spokeTo([said('Hey, dog.')], dog, at, told), undefined, 'once for each thing said'); assert.equal(spokeTo([said('Hey, dog.'), said('Come here, dog.', 0.1)], dog, at, told), 'You talked to the dog a short time ago.')
})
test('it comes once when the dog is back, and not while somebody speaks or without the switch', async t => {
  const run = async (more: Grow[], hear = false) => {
    const a = life(t, ['pets', ...more]), p = a.world.grown.part<Pets>('pets')!, [x, z] = spot(6, 4), LINE = /You talked to the dog a short time ago\.|You have talked to the dog today already\./
    Object.assign(a.world.state, { x, z }); const put = () => { p.file.all = [{ id: 'dog.1', kind: 'dog', look: 0, path: [[x + 1.2, z], [x + 1.2, z + 0.001]], start: a.now() - 1000, pace: 0.7, then: 'look', until: a.now() + DAY, job: 'by him', home: [x, z], nature: 'bold', born: a.now() - 40 * DAY, span: 250 * DAY, trust: 80, gained: 0, day: 0, days: 5, good: 3, bad: 0, name: null, met: true, his: a.now(), at: a.now(), food: 70, warm: 85, fear: 0, poor: 0, seen: a.now() } as Being] }
    const told = () => LINE.test(JSON.stringify(a.sent.at(-1)!.messages.at(-1))), seen: boolean[] = []
    put(); await a.think(call('say', { words: 'Hey, dog.' })); seen.push(told()); await a.think(); seen.push(told()); p.file.all = []; a.go(0.3); await a.think(); seen.push(told()); a.go(0.3); put(); if (hear) a.world.hear('Hello', 'Ann'); await a.think(); seen.push(told()); await a.think(); seen.push(told()); return seen
  }
  assert.deepEqual(await run(['voice']), [false, false, false, true, false]); assert.deepEqual(await run([]), [false, false, false, false, false]); assert.deepEqual(await run(['voice'], true), [false, false, false, false, false])
})
test('birds that hop in and out: once for each thing said, also after a restart and not lost with a bad answer', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-voice-')), LINE = /You talked to the dog a short time ago\.|You have talked to the dog today already\./g
  const begin = () => { const a = life(t, ['pets', 'voice'], dir), p = a.world.grown.part<Pets>('pets')!, [x, z] = spot(6, 4); Object.assign(a.world.state, { x, z }); const b = { id: 'dog.1', kind: 'dog', look: 0, path: [[x + 1.2, z], [x + 1.2, z + 0.001]], start: a.now() - 1000, pace: 0.7, then: 'look', until: a.now() + DAY, job: 'by him', home: [x, z], nature: 'bold', born: a.now() - 40 * DAY, span: 250 * DAY, trust: 80, gained: 0, day: 0, days: 5, good: 3, bad: 0, name: null, met: true, his: a.now(), at: a.now(), food: 70, warm: 85, fear: 0, poor: 0, seen: a.now() } as Being
    return { a, hops: async (n: number) => { let told = 0; for (let i = 0; i < n; i++) { p.file.all = i % 2 ? [b] : []; a.go(0.02); await a.think(); if (LINE.test(JSON.stringify(a.sent.at(-1)!.messages.at(-1)))) told++; LINE.lastIndex = 0 } return told }, there: () => { p.file.all = [b] } } }
  const one = begin(); one.there(); await one.a.think(call('say', { words: 'Hey, dog.' })); await one.hops(1); one.there(); one.a.replies.push([]); await one.a.think().catch(() => {}); assert.match(JSON.stringify(one.a.sent.at(-1)!.messages.at(-1)), LINE, 'it was sent, but he got no answer'); LINE.lastIndex = 0; assert.equal(await one.hops(12), 1); one.a.world.save(); one.a.world.stop()
  const two = begin(); two.a.go(0.5); assert.equal(await two.hops(6), 0, 'it is told already'); await two.a.think(call('say', { words: 'Come here, dog.' })); assert.equal(await two.hops(8), 1, 'new words, one more time')
})
test('a piece of work in one thought: four acts, one request, and what fails ends the row', async t => {
  const a = life(t, ['rows', 'voice']); a.world.state.carry = { stick: { n: 4, old: 0, wet: 0 } }
  await a.think(call('put_down', { in_your_head: 'Off with it.', what: 'stick', how_many: 1 }), call('put_down', { in_your_head: '', what: 'stick', how_many: 1 }), call('put_down', { in_your_head: '', what: 'stick', how_many: 1 }), call('put_down', { in_your_head: '', what: 'stick', how_many: 1 }))
  assert.equal(a.sent.length, 1); assert.deepEqual(a.world.state.carry, {})
  await a.think(call('put_down', { in_your_head: '', what: 'gold' }), call('walk', { in_your_head: '', turn_degrees: 0, metres: 1 })); await a.think()
  assert.match(JSON.stringify(a.sent.at(-1)!.messages.at(-1)), /You did not do it\./)
})
test('the voice alone, without "rows": the old words about a row, and still four acts in one request, a failure told, a restart and a line about the dog', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-voice-')), a = life(t, ['voice'], dir), first = (s: Sent) => JSON.stringify(s.system), has = (s: Sent, text: string) => first(s).includes(JSON.stringify(text).slice(1, -1)); a.world.state.carry = { stick: { n: 4, old: 0, wet: 0 } }
  await a.think(...['Off with it.', '', '', ''].map(in_your_head => call('put_down', { in_your_head, what: 'stick', how_many: 1 })))
  assert.equal(a.sent.length, 1); assert.deepEqual(a.world.state.carry, {}); const one = a.sent[0]!; assert(has(one, VOICE)); assert(has(one, IN_A_ROW)); assert(!has(one, ROWS))
  await a.think(call('put_down', { in_your_head: '', what: 'gold' }), call('walk', { in_your_head: '', turn_degrees: 0, metres: 1 })); await a.think()
  assert.match(JSON.stringify(a.sent.at(-1)!.messages.at(-1)), /You did not do it\./); const long = a.sent.at(-1)!.messages.length; a.world.save(); a.world.stop()
  const b = life(t, ['voice'], dir); await b.think(); assert(b.sent[0]!.messages.length > long, 'his conversation goes on'); assert.equal(first(b.sent[0]!), first(one))
})
