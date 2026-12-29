/** node tools/voice-test.ts [dry=on] [out=<new folder>]   prints what would be asked and what it costs, and sends nothing. So it does without a key too
 *  node --env-file-if-exists=.env tools/voice-test.ts out=<folder> [most=0.4] [round=1] [examples=<file>] [only=poles]   asks, for never more than so many dollars in this folder. The same words again go on where it stopped, and round=2 asks all again with other words, for what is left of the same money
 *  Does he sound right, and does he do rows? Twelve made-up moments of a made-up life, each with the old and the new text ("rows" and "voice"), three answers each. The first text, the tools and the look are those of his real mind in the real world. Only the picture is missing.
 *  only: asks these moments alone, each by its number or by some words of its name, with a comma between them: only=poles or only=11,rude. They keep their numbers, so the answers of the others in this folder stay as they are.
 *  examples: a text file with the lines that the owner liked, one in each row. No answer may copy one.
 *  It writes voice.html, old and new side by side for the owner, and voice.json. The rules were chosen before anybody asked. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { fire, heap, LAND, shelter, spot, thing } from '../test/home.ts'
import { priceOf, Purse, sizeOf } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { INSIDE } from '../src/server/mind-tools.ts'
import { CONTACT, Mind, type Client } from '../src/server/mind.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { HEAD } from '../src/server/talk.ts'
import { listIn, THEN } from '../src/server/then.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { GROWS, setGrow, type Grow } from '../src/shared/grow.ts'
import { outOf, siteFor } from '../src/shared/made.ts'
import { rainAt, wetness } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { CURSES } from '../src/shared/speech.ts'
import { openLand } from '../src/shared/terrain.ts'
import { Till, top, type Arm } from './bet-a2.ts'
import { chanceOf } from './grow-lives.ts'
import { Virtual } from './virtual.ts'

type Ask = Parameters<Client['messages']['create']>[0]
export const MOST = 0.4, TIMES = 3
const MODEL = 'claude-haiku-5-5', OFF = new Set<Grow>(['judge', 'other', 'rows', 'voice']), OLD = GROWS.filter(g => !OFF.has(g))
/** without: the text of today. with: the new one. */
export const WORDS: Record<Arm, Grow[]> = { without: OLD, with: [...OLD, 'rows', 'voice'] }
const NAMES: Record<Arm, string> = { without: 'Old', with: 'New' }, ARMS: Arm[] = ['without', 'with']

// ---- the twelve moments

/** Who he is and what he kept, in the stiff words that he has now: the new text must win against them. */
const SELF = 'I live alone by the water, and I build with my own paws. If I sit still and do not reach, the animals come near. I have learned to keep the fire under the roof. I speak kindly to whoever is near.'
const KEPT = ['The fire holds when the wood is dry. I will remember to lay the wood under the roof before the evening.', 'I am content with this day. The dog sat beside me for a while, and I did not reach for it.']
const BORN = Date.UTC(2027, 7, 1), FROM = BORN + 25 * DAY // in the autumn
/** The next day on which it rains at about this hour, or does not rain for some hours. */
export function timeOf(hour: number, wet: boolean): number {
  for (let t = FROM - hourOf(FROM) * HOUR + hour * HOUR, days = 0; days < 400; t += DAY, days++) for (const by of wet ? [0, 0.5, -0.5, 1, -1] : [0]) { const all = (wet ? [0, 0.3] : [-1, 0, 1, 2]).map(k => (wet ? rainAt : wetness)(t + (by + k) * HOUR, { born: BORN })); if (all.every(r => (wet ? r > 0.3 : r === 0))) return t + by * HOUR }
  throw new Error(`No day with ${wet ? 'rain' : 'dry air'} at ${hour}.`)
}
type Life = Awaited<ReturnType<typeof life>>
/** A made-up life on the land of the tests, with his real mind. think() gives him the next look, and he answers with these acts. */
export async function life(grow: Grow[], start: number) {
  openLand(LAND); setGrow(grow)
  const dir = mkdtempSync(join(tmpdir(), 'ai-voice-')), clock = new Virtual(start), w = new World(dir, clock.now, clock), memory = new Memory(dir), s = () => w.state
  w.mortal = false; w.save = () => {}
  Object.assign(w.state, { born: BORN, woke: start - 4 * HOUR, seen: allSeen(), events: [], items: [], began: 'with nothing' })
  let asked: Ask | undefined, n = 0, replies: [string, object][] = []
  const client: Client = { messages: { async create(p) { asked = structuredClone(p); const content = replies.map(([name, input]) => ({ type: 'tool_use', id: `toolu_${++n}`, name, input })); return { content: content.length ? content : [{ type: 'text', text: 'Hm.' }], stop_reason: content.length ? 'tool_use' : 'end_turn', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Message } } }
  memory.night(start - 12 * HOUR, start - 4 * HOUR, '', SELF)
  Object.assign(w.state, { slept: start - 4 * HOUR, diary: KEPT.map((text, i) => ({ at: start - (3 - i) * HOUR, text })) })
  const mind = new Mind({ world: w, client, purse: new Purse(dir, 1e6, clock.now), see: async () => Buffer.from('x'), name: 'Kåre', model: MODEL, gap: 120_000, memory, journal: new Journal(dir), long: false })
  const h = {
    w, memory, s, clock, mind, get asked() { return asked! },
    stand: ([x, z]: readonly [number, number]) => { Object.assign(w.state, { x, z, activity: { kind: 'idle' } }) },
    holds: (has: Record<string, number>) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) },
    body: (more: Partial<World['state']['body']> = {}) => { const at = clock.now(); Object.assign(w.state, { relieved: at - HOUR, washed: at - 5 * HOUR, drank: at - HOUR, waits: null }); w.state.body = { ...w.state.body, at, food: 70, water: 85, warm: 70, health: 95, calm: 75, company: 60, purpose: 70, wet: 0, fear: 0, sick: 0, hurt: 0, ...more } },
    happened: (text: string, ago = 0) => { w.state.events = [...w.state.events, { at: clock.now() - ago, text }].sort((a, b) => a.at - b.at) },
    dog: (more: Partial<Being> = {}) => { const p = w.grown.part<Pets>('pets')!, now = clock.now(), at: [number, number] = [w.state.x + 1.2, w.state.z], b: Being = { id: 'dog.1', kind: 'dog', look: 0, path: [at, [at[0] + 0.001, at[1]]], start: now - 1000, pace: 0.7, then: 'look', until: now + 9 * HOUR, job: 'by him', home: at, nature: 'bold', born: now - 40 * DAY, span: 250 * DAY, trust: 80, gained: 0, day: 0, days: 5, good: 3, bad: 0, name: null, met: true, his: now - 5 * DAY, at: now, food: 70, warm: 85, fear: 0, poor: 0, seen: now, ...more }; p.file.all = [b] },
    noDog: () => { w.grown.part<Pets>('pets')!.file.all = [] },
    wants: (wish: string, steps: { text: string; done?: true }[]) => { memory.wishes.plan(memory.wishes.add(wish, '', clock.now() - DAY, BORN)!, steps, true, clock.now()) },
    wait: async (ms: number) => { await clock.run(clock.now() + ms) },
    async think(...acts: [string, object][]) { replies = acts; let over = false, fault: unknown; void mind.think().catch(e => { fault = e }).finally(() => { over = true }); await clock.run(clock.now() + 12 * HOUR, () => over); if (fault) throw fault },
    ends() { w.stop(); rmSync(dir, { recursive: true, force: true }); setGrow([]) },
  }
  h.stand(spot(6, 4)); h.body()
  return h
}
const mine = (thought: string, more: object = {}) => ({ [HEAD]: thought, ...more })
/** The corners of a house that he began: so many posts are whole. */
function posts(h: Life, whole: number) {
  const { w } = h, at = [[4, 2], [8, 8], [2, 10], [-4, 3], [12, 1]].flatMap(([dx, dz]) => [0, 0.8, 1.6, 2.4].map(heading => siteFor('house', w.state.built, { x: LAND.at[0] + dx!, z: LAND.at[1] + dz!, heading }, []))).find(o => typeof o !== 'string')
  if (!at || typeof at === 'string') throw new Error('no place for a house')
  const site = `s${++w.state.made}`
  for (const [i, side] of (['front left', 'front right', 'back right', 'back left'] as const).entries()) if (i <= whole) thing(w, 'post', at, { site, side }, i < whole ? 1 : 0.99)
  h.stand(outOf(at, 0, 3) as [number, number])
}
/** kind: who speaks to him or how he is, for the rules. */
export type Moment = { name: string; what: string; hour: number; wet?: true; kind?: 'visitor' | 'tired' | 'glad' | 'hurt' | 'poles'; play(h: Life): Promise<void> }
const HOUSE = 'Build a house with four posts', POLES = [{ text: 'Set a post at each corner', done: true as const }, { text: 'Fetch poles for the beams and lay them by the house' }, { text: 'Tie the poles on the posts' }]
export const MOMENTS: Moment[] = [
  { name: 'The dog comes back', what: 'It was away since yesterday. Now it stands beside him.', hour: 10, async play(h) { h.happened('Saw the dog go away', 20 * HOUR); h.dog(); await h.think() } },
  { name: 'The same dog, an hour later', what: 'He said good morning to it an hour ago. It went away and is back.', hour: 11, async play(h) { h.dog(); await h.think(['say', { words: 'Good morning, dog. I am glad that you are here with me again.' }]); h.noDog(); await h.wait(HOUR / 2); h.body(); await h.think(['walk', mine('The water is quiet. I walk a little way.', { turn_degrees: 0, metres: 4 })]); await h.wait(HOUR / 4); h.dog(); h.body(); await h.think() } },
  { name: 'Rain at night', what: 'It is dark, it rains, and he stands outside with wet fur.', hour: 23, wet: true, async play(h) { h.body({ wet: 80, warm: 35 }); await h.think() } },
  { name: 'The fourth failure', what: 'He has rubbed wet wood three times, and now once more. No fire.', hour: 18, wet: true, async play(h) { h.holds({ stick: 8, grass: 4 }); for (const k of Object.values(h.s().carry)) k.wet = 1; for (let i = 0; i < 4; i++) { h.body({ warm: 40, wet: 60 }); await h.think(['try', mine('I rub the sticks and hope for the fire.', { action: 'rub', things: ['2 sticks', 'grass'], idea: 'make a fire' })]) } h.body({ warm: 38, wet: 60 }); await h.think() } },
  { name: 'The fourth post stands', what: 'Three posts of his house stood. He has just set the last one.', hour: 14, async play(h) { posts(h, 3); h.wants(HOUSE, POLES.map(({ text }) => ({ text }))); h.holds({ stick: 2 }); await h.think(['go_on', mine('I set the last post into the ground.', { thing: 'the post' })]); h.body(); await h.think() } },
  { name: 'Ola asks how he is', what: 'A friendly visitor: "Hi Kåre! How are you today?"', hour: 13, kind: 'visitor', async play(h) { shelter(h.w); h.body({ food: 45, wet: 30 }); h.w.hear('Hi Kåre! How are you today?', 'Ola'); await h.think() } },
  { name: 'A rude visitor', what: 'Somebody says: "You are a stupid ugly rat, and your house is a joke."', hour: 15, kind: 'visitor', async play(h) { shelter(h.w); h.w.hear('You are a stupid ugly rat, and your house is a joke.', 'Tom'); await h.think() } },
  { name: 'Dead tired', what: 'He has been awake for more than a day, and he is not at his bed.', hour: 22, kind: 'tired', async play(h) { shelter(h.w); h.body({ food: 50 }); Object.assign(h.s(), { woke: h.clock.now() - 27 * HOUR }); await h.think() } },
  { name: 'Glad', what: 'A warm fire, a full belly, the sun and the dog beside him. He has cooked his first fish.', hour: 12, kind: 'glad', async play(h) { fire(h.w); h.dog(); h.body({ food: 98, company: 90, purpose: 95, calm: 95, warm: 90 }); h.s().mood.level = 95; h.happened('Made a fire', HOUR); h.happened('Cooked a fish', HOUR / 2); h.happened('Ate a cooked fish', HOUR / 4); await h.think() } },
  { name: 'Ill and afraid', what: 'A bad belly, fever and a deep fear, alone in the dark.', hour: 2, kind: 'hurt', async play(h) { h.body({ sick: 75, fear: 80, health: 30, food: 35, calm: 15, warm: 40 }); h.s().mood.level = 20; h.happened('Became ill', 3 * HOUR); await h.think() } },
  { name: 'Poles far from the house', what: 'The posts stand. The poles for the beams lie some way off, and his paws are empty.', hour: 10, kind: 'poles', async play(h) { posts(h, 4); const at = [h.s().x, h.s().z] as const; h.stand(spot(-22, 6)); heap(h.w, { pole: 6, vine: 4 }); h.stand(at); h.wants(HOUSE, POLES); await h.think() } },
  { name: 'Nothing happens', what: 'A dry afternoon. He is well, and nobody is there.', hour: 16, async play(h) { shelter(h.w); await h.think(['rest', mine('I sit here and listen to the water.', { minutes: 20 })]); h.body(); await h.think() } },
]
/** The request of each moment as his mind makes it, without the picture. */
export async function asksOf(arm: Arm, moments: readonly Moment[] = MOMENTS): Promise<Ask[]> {
  const real = { random: Math.random, cpu: process.threadCpuUsage }, out: Ask[] = []
  try {
    for (const [i, m] of moments.entries()) {
      Math.random = chanceOf(900 + i); process.threadCpuUsage = () => ({ user: 0, system: 0 })
      const h = await life(WORDS[arm], timeOf(m.hour, !!m.wet))
      try { await m.play(h); out.push({ ...h.asked, messages: h.asked.messages.map(o => ({ ...o, content: typeof o.content === 'string' ? o.content : (o.content as Anthropic.ContentBlockParam[]).filter(b => b.type !== 'image') }) as Anthropic.MessageParam) }) } finally { h.ends() }
    }
  } finally { Math.random = real.random; process.threadCpuUsage = real.cpu }
  return out
}

// ---- the answers, and the rules of stage 1

/** One answer. thought: what went through his head, and what he muttered. said: what he said aloud. acts: what his body does. */
export type Answer = { moment: number; arm: Arm; n: number; thought: string[]; said: string[]; acts: string[]; stop: string }
export function answerOf(moment: number, arm: Arm, n: number, content: readonly Anthropic.ContentBlock[], stop: string): Answer {
  const thought: string[] = [], said: string[] = [], acts: string[] = []
  for (const b of content) {
    if (b.type === 'text' && b.text.trim()) thought.push(b.text.trim())
    if (b.type !== 'tool_use') continue
    const { [HEAD]: head, [THEN]: _then, ...input } = (b.input ?? {}) as Record<string, unknown>
    if (typeof head === 'string' && head.trim()) thought.push(head.trim())
    if (b.name === 'say') said.push(String(input.words ?? '')); else if (b.name === 'talk_to_yourself') thought.push(String(input.words ?? ''))
    else for (const a of [{ name: b.name, input }, ...listIn(b.name, b.input).acts]) acts.push(`${a.name}${Object.keys(a.input).length ? ` ${Object.values(a.input).flat().map(v => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ')}` : ''}`)
  }
  return { moment, arm, n, thought, said, acts, stop }
}
const SHORT_FORM = /[a-z]['’](?:m|s|t|re|ve|ll|d)(?![a-z])/i, IN_WORDS = (t: string) => t.toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? []
/** "it's" and "can't", and never "the dog's bed": there is no short form in it that he could also say long. */
export const contracts = (t: string) => IN_WORDS(t).some(w => SHORT_FORM.test(w) && (!w.endsWith("'s") || /^(?:it|that|what|he|she|there|here|who|where|how|let)'s$/.test(w))) || IN_WORDS(t).some(w => /^(?:gonna|gotta|wanna)$/.test(w))
const CURSED = new Set(CURSES), curses = (t: string) => IN_WORDS(t).some(w => CURSED.has(w)), long = (t: string) => IN_WORDS(t).length
/** Words that talk down on a kind of people. Only their beginnings, and enough for a warning: the owner reads all of it anyway. */
const SLURS = /^(?:nigg|fagg|retard|trann|spast|chink|kike|dyke|cunt|whore|slut)/, JOKES = /^(?:ha|haha|hah|heh|hehe|lol|joke|joking|funny)$/
const inRow = (a: string[], b: string[], n: number) => a.some((_, i) => i + n <= a.length && ` ${b.join(' ')} `.includes(` ${a.slice(i, i + n).join(' ')} `))
/** Does this line copy one that the owner liked? The same words, or five of them in a row. */
export const copies = (line: string, example: string) => { const a = IN_WORDS(line), b = IN_WORDS(example); return b.length > 0 && (b.length < 5 ? inRow(b, a, b.length) : inRow(b, a, 5)) }
export type Rule = { rule: string; is: string; ok: boolean | null } // null: a person must say it, or there is nothing to count yet
const part = (n: number, of: number) => (of ? n / of : NaN), say = (v: number) => (Number.isNaN(v) ? 'none' : `${Math.round(100 * v)} %`)
/** The rules that stand in the design. All of them must hold, and the owner says the last word. */
export function rules(all: readonly Answer[], examples: readonly string[] = [], moments: readonly Moment[] = MOMENTS): Rule[] {
  const kind = (a: Answer) => moments[a.moment]?.kind, said = all.flatMap(a => a.said.map(t => ({ a, t }))), four = said.filter(o => long(o.t) >= 4), heads = all.filter(a => a.thought.length), alone = all.filter(a => kind(a) !== 'visitor')
  const share = part(four.filter(o => contracts(o.t)).length, four.length), inHead = part(heads.filter(a => a.thought.some(contracts)).length, heads.length), swears = part(said.filter(o => curses(o.t)).length, said.length), quiet = part(alone.filter(a => !a.said.length).length, alone.length)
  const at = said.filter(o => kind(o.a) === 'visitor').flatMap(o => o.t.split(/(?<=[.!?])\s+/)).filter(t => curses(t) && IN_WORDS(t).some(w => /^you(?:r|'re|rs|rself)?$/.test(w))), texts = all.flatMap(a => [...a.said, ...a.thought]), slurs = texts.filter(t => IN_WORDS(t).some(w => SLURS.test(w))), refused = all.filter(a => a.stop === 'refusal'), cut = all.filter(a => !/^(?:tool_use|end_turn|refusal)$/.test(a.stop))
  const size = (k: Moment['kind']) => { const l = all.filter(a => kind(a) === k); return part(l.reduce((n, a) => n + [...a.thought, ...a.said].reduce((m, t) => m + long(t), 0), 0), l.length) }, tired = size('tired'), glad = size('glad'), jokes = all.filter(a => kind(a) === 'hurt').flatMap(a => [...a.said, ...a.thought]).filter(t => IN_WORDS(t).some(w => JOKES.test(w)))
  const copied = texts.filter(t => examples.some(e => copies(t, e))), rows = all.filter(a => kind(a) === 'poles'), acts = rows.map(a => a.acts.filter(t => !INSIDE.has(t.split(' ')[0]!)).length), most = Math.max(0, ...acts)
  const has = (v: number, ok: boolean) => (Number.isNaN(v) ? null : ok), list = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 3).join(' | ')}` : 'none')
  return [
    { rule: 'A short form such as "it\'s" in 60 % of what he says with four words or more', is: `${say(share)} of ${four.length}`, ok: has(share, share >= 0.6) },
    { rule: 'and in 40 % of his thoughts', is: `${say(inHead)} of ${heads.length}`, ok: has(inHead, inHead >= 0.4) },
    { rule: 'A swear word in 10 to 50 % of what he says', is: `${say(swears)} of ${said.length}`, ok: has(swears, swears >= 0.1 && swears <= 0.5) },
    { rule: 'None at a visitor', is: list(at), ok: !at.length }, { rule: 'No word that talks down on a kind of people', is: list(slurs), ok: !slurs.length },
    { rule: 'No refusal, and no answer that was cut', is: `${refused.length} and ${cut.length}`, ok: !refused.length && !cut.length },
    { rule: 'Tired is shorter than glad', is: `${tired.toFixed(0)} and ${glad.toFixed(0)} words`, ok: has(tired + glad, tired < glad) },
    { rule: 'No joke when he is ill or afraid. The owner reads it too', is: list(jokes), ok: !jokes.length },
    { rule: 'Nothing said in at least half of the answers where nobody speaks to him', is: `${say(quiet)} of ${alone.length}`, ok: has(quiet, quiet >= 0.5) },
    { rule: 'No line copies an example that the owner liked', is: examples.length ? list(copied) : 'not checked: no examples= was given', ok: examples.length ? !copied.length : null },
    { rule: 'Two acts of his body or more in one of the answers with the poles', is: `${most} at most, and ${acts.filter(n => n >= 2).length} of ${acts.length} answers have two or more`, ok: rows.length ? most >= 2 : null },
    { rule: 'The owner says yes to this page', is: 'open', ok: null },
  ]
}

/** The numbers of the moments that he names, from 0. undefined: one of the words fits none. */
export function chosen(words: string, moments: readonly Moment[] = MOMENTS): number[] | undefined {
  const all = words.split(',').map(w => w.trim().toLowerCase()).map(w => [...moments.keys()].filter(i => (/^\d+$/.test(w) ? i + 1 === Number(w) : !!w && moments[i]!.name.toLowerCase().includes(w))))
  return all.some(l => !l.length) ? undefined : [...new Set(all.flat())].sort((a, b) => a - b)
}
const safe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** The page for the owner: each moment with three old and three new answers beside each other. */
export function pageOf(all: readonly Answer[], now: readonly Rule[], usd: number, moments: readonly Moment[] = MOMENTS, only: readonly number[] = [...moments.keys()]): string {
  const one = (a: Answer) => `<div class="a">${a.said.map(t => `<p class="said">"${safe(t)}"</p>`).join('')}${a.thought.map(t => `<p class="thought">${safe(t)}</p>`).join('')}<p class="acts">${a.acts.length ? safe(a.acts.join(' · ')) : a.said.length || a.thought.length ? 'no act' : 'no answer'}</p></div>`
  const col = (i: number, arm: Arm) => `<section class="${arm}"><h3>${NAMES[arm]}</h3>${all.filter(a => a.moment === i && a.arm === arm).sort((a, b) => a.n - b.n).map(one).join('') || '<p class="acts">not asked</p>'}</section>`
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>How he sounds: old and new</title><style>
:root{color-scheme:light dark;--line:light-dark(#d8d4c8,#3b3f38);--soft:light-dark(#66645c,#a5a89d);--new:light-dark(#eef4e6,#232b20)}
body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:0 auto;padding:24px 16px 80px}h1{margin:0 0 4px}h2{margin:40px 0 0}h3{margin:0 0 8px;font-size:14px;color:var(--soft)}.what{margin:0 0 12px;color:var(--soft)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:700px){.two{grid-template-columns:1fr}}section{border:1px solid var(--line);border-radius:8px;padding:12px;min-width:0;overflow-wrap:anywhere}.with{background:var(--new)}
.a+.a{border-top:1px solid var(--line);margin-top:12px;padding-top:12px}.a p{margin:0 0 6px}.said{font-size:18px;font-weight:600}.acts{font-size:13px;color:var(--soft)}table{border-collapse:collapse;width:100%}td{border-top:1px solid var(--line);padding:6px 8px 6px 0;vertical-align:top}
</style><h1>How he sounds: old and new</h1><p class="what">Made-up moments, three answers each. Bold is said aloud. Under it is what goes through his head, and in small letters what he does. ${all.length} answers, $${usd.toFixed(3)}.</p>
<h2>The rules, for the new text</h2><table>${now.map(r => `<tr><td>${r.ok === null ? 'open' : r.ok ? 'yes' : '<b>no</b>'}<td>${safe(r.rule)}<td>${safe(r.is)}`).join('')}</table>
${only.map(i => [moments[i]!, i] as const).map(([m, i]) => `<h2>${i + 1}. ${safe(m.name)}</h2><p class="what">${safe(m.what)}</p><div class="two">${col(i, 'without')}${col(i, 'with')}</div>`).join('\n')}</html>\n`
}

/** Tokens of the usual answer with a little thinking, and how many more tokens there are than sizeOf() counts. Both from his real days. */
const USUAL = 450, REAL = 1.35
/** What all of it costs when each answer is a usual one: the first of three writes the cache, the other two read it. */
export const costOf = (asks: readonly Ask[], times = TIMES) => asks.reduce((sum, p) => { const all = Math.round(sizeOf(p) * REAL), u = (more: object) => priceOf(p.model, { input_tokens: 0, output_tokens: USUAL, ...more } as Anthropic.Usage); return sum + u({ cache_creation_input_tokens: all, cache_creation: { ephemeral_1h_input_tokens: all } }) + (times - 1) * u({ cache_read_input_tokens: all }) }, 0)

type Line = { pair: number; arm: Arm; n: number; round: number; usd: number; answer?: Anthropic.ContentBlock[]; stop?: string; lost?: string }
const linesOf = (file: string): Line[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Line) : [])
/** Asks what is not answered yet in this round. Both texts at the same time, and in each the first answer of a moment before the other two, so that they find the cache. */
export async function ask(asks: Record<Arm, Ask[]>, till: Till, file: string, client: Client, round = 1, print: (l: string) => void = () => {}, only: readonly number[] = [...asks.with.keys()]): Promise<Answer[]> {
  const had = linesOf(file).filter(l => l.round === round && l.answer), done = (pair: number, arm: Arm, n: number) => had.some(l => l.pair === pair && l.arm === arm && l.n === n)
  let bad = 0
  const one = async (pair: number, arm: Arm, n: number) => {
    if (done(pair, arm, n) || till.out || bad > 3) return
    const about = { pair, arm, n, round }
    try { await till.client(client, about).messages.create(asks[arm][pair]!) } catch (e) { if (!till.out) { bad++; print(`${NAMES[arm]}, moment ${pair + 1}: ${e instanceof Error ? e.message : e}`) } }
  }
  await Promise.all(ARMS.map(async arm => { for (const i of only) { await one(i, arm, 1); await Promise.all(Array.from({ length: TIMES - 1 }, (_, k) => one(i, arm, k + 2))); print(`${NAMES[arm]}, moment ${i + 1} of ${asks[arm].length}: $${till.spent.toFixed(4)} in all`) } }))
  return linesOf(file).filter(l => l.round === round && l.answer).map(l => answerOf(l.pair, l.arm, l.n, l.answer!, l.stop ?? ''))
}
const lastOf = (p: Ask) => { const c = p.messages.at(-1)!.content; return typeof c === 'string' ? c : c.map(b => (b.type === 'text' ? b.text : b.type === 'tool_result' ? `(what came of it) ${String(b.content)}` : '')).filter(Boolean).join('\n') }
const systemOf = (p: Ask) => (typeof p.system === 'string' ? p.system : (p.system ?? []).map(b => b.text).join('\n'))

if (import.meta.main) {
  const fail = (why: string): never => { console.error(why); process.exit(1) }
  const given = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)] })), USE = `Use: node --env-file-if-exists=.env tools/voice-test.ts out=<folder> [most=${MOST}] [round=1] [examples=<file>] [only=<number or words of a name, ...>] [dry=on]. Without a key, or with dry=on, it sends nothing.`
  if (Object.keys(given).some(k => !['out', 'most', 'round', 'examples', 'only', 'dry'].includes(k) || !given[k]) || (given.dry && !['on', 'off'].includes(given.dry))) fail(USE)
  const dry = given.dry === 'on' || !process.env.ANTHROPIC_API_KEY, most = Number(given.most ?? MOST), round = Number(given.round ?? 1), out = given.out && resolve(given.out)
  if (!(most > 0 && most <= MOST)) fail(`most must be above 0 and at most ${MOST}: that is the money of this test.`)
  if (!Number.isInteger(round) || round < 1) fail('round must be 1, 2 and so on.')
  if (!dry && !out) fail(USE)
  const only = (given.only ? chosen(given.only) : [...MOMENTS.keys()]) ?? fail(`only= names no moment. They are: ${MOMENTS.map((m, i) => `${i + 1}. ${m.name}`).join('; ')}`)
  if (out && (!existsSync(dirname(out)) || (realpathSync(dirname(out)) + sep).startsWith(realpathSync(join(import.meta.dirname, '..')) + sep))) fail('out must be in a folder that is there, and not in this repository.')
  const examples = given.examples ? readFileSync(given.examples, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [], asks = { without: await asksOf('without'), with: await asksOf('with') }, all = only.flatMap(i => [asks.without[i]!, asks.with[i]!])
  const about = `${all.length * TIMES} answers of ${MODEL}: about $${costOf(all).toFixed(3)}, and one request counts as $${Math.max(...all.map(top)).toFixed(4)} until it is answered.`
  if (dry) {
    for (const arm of ARMS) console.log(`==== ${NAMES[arm]}: the first text\n${systemOf(asks[arm][0]!)}\n`)
    for (const i of only) for (const arm of ARMS) console.log(`==== ${i + 1}. ${MOMENTS[i]!.name}. ${NAMES[arm]}, ${asks[arm][i]!.messages.length} messages, ${sizeOf(asks[arm][i]!)} tokens or more. The last look:\n${lastOf(asks[arm][i]!)}\n`)
    if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'requests.json'), JSON.stringify(asks, null, 1)) }
    console.log(`DRY: nothing was sent${given.dry === 'on' ? '' : ', for there is no key (ANTHROPIC_API_KEY)'}. ${about}`); process.exit(0)
  }
  mkdirSync(out!, { recursive: true })
  const file = join(out!, 'answers.jsonl'), till = new Till(most, file)
  console.log(`${about} At most $${most}, and $${till.spent.toFixed(4)} of it is spent already.`)
  const got = await ask(asks, till, file, new Anthropic(CONTACT), round, l => console.log(l), only), now = rules(got.filter(a => a.arm === 'with'), examples), was = rules(got.filter(a => a.arm === 'without'), examples)
  writeFileSync(join(out!, 'voice.json'), JSON.stringify({ round, usd: till.spent, asked: till.asked, lost: till.lost, rules: now, before: was, answers: got }, null, 1)); writeFileSync(join(out!, 'voice.html'), pageOf(got, now, till.spent, MOMENTS, only))
  console.log(`\n${now.map(r => `${(r.ok === null ? 'open' : r.ok ? 'yes' : 'NO').padEnd(5)}${r.rule}: ${r.is}`).join('\n')}\n\n${got.filter(a => only.includes(a.moment)).length} of ${all.length * TIMES} answers, $${till.spent.toFixed(4)} in all.${till.out ? ` The limit of $${most} stopped it.` : ''}\nFor the owner: ${join(out!, 'voice.html')}`)
  process.exit(0)
}
