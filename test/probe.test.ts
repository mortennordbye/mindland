import './home.ts' // the land of the tests
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import Anthropic from '@anthropic-ai/sdk'
import { worst } from '../src/server/cost.ts'
import type { Step } from '../src/server/journal.ts'
import type { Client } from '../src/server/mind.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { chance } from '../src/shared/weather.ts'
import { answerOf, apart, ARMS, ask, bore, boredFacts, choose, costOf, dice, momentsOf, once, range, requestOf, tell, type Moment, type Pair } from '../tools/probe.ts'
import { liveTrial, type Trial } from '../tools/trial.ts'

type Body = Anthropic.MessageCreateParamsNonStreaming
const usage = { input_tokens: 4000, output_tokens: 150, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } as unknown as Anthropic.Usage
const reply = (acts: [string, object][], n = 0, stop_reason = acts.length ? 'tool_use' : 'end_turn') => ({ content: [{ type: 'thinking', thinking: 'hm', signature: 's' }, { type: 'text', text: 'Hm.' }, ...acts.map(([name, input], i) => ({ type: 'tool_use', id: `t${n}_${i}`, name, input }))], stop_reason, usage }) as unknown as Anthropic.Message
const last = (p: Body) => (p.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).at(-1) as Anthropic.TextBlockParam
const start = Date.UTC(2027, 3, 1) + until(7.5, Date.UTC(2027, 3, 1)), base = mkdtempSync(join(tmpdir(), 'ai-probe-')), life = join(base, 'life'), sent: Body[] = []
let n = 0
const copy = (name: string) => { const to = join(base, name); cpSync(life, to, { recursive: true }); return to }
const edit = (file: string, f: (o: any) => object) => writeFileSync(file, readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.stringify(f(JSON.parse(l))) + '\n').join(''))
const WELL = { food: 80, water: 80, sleep: 80, toilet: 80, warm: 80, clean: 80, health: 90, calm: 80, fun: 70 }
/** The life counts as one that began days ago, and his body is well. So nearly each thought is a free moment. */
const settle = (dir: string, more: object = {}) => { const f = join(dir, 'trial.json'), t = JSON.parse(readFileSync(f, 'utf8')) as Trial; writeFileSync(f, JSON.stringify({ ...t, start: start - 5 * DAY })); edit(join(dir, 'trial-bars.jsonl'), b => ({ ...b, ...WELL, ...more })) }

before(async () => {
  // A real mind lives some hours, with a client of ours. One act cannot work, and one answer has no act.
  const turns: [string, object][][] = [[['walk', { turn_degrees: 90, metres: 3 }], ['fly', {}]], [['keep_thought', { thought: 'The grass is wet.' }]], [], [['turn', { degrees: 90 }], ['remember', { memory: 'The stones are far.' }]], [['wish', { wish: 'A bed', steps: ['Find reeds'] }]]]
  const client: Client = { messages: { create: async p => { sent.push(structuredClone(p)); return reply(turns[n % turns.length]!, n++) } } }
  const trial: Trial = { start, now: start, days: 0.4, dollars: 1, gap: 120, model: 'claude-haiku-5-5', long: false, spent: 0, seconds: 0, failed: 0, visits: [{ day: 1, hour: 12, name: 'Ingrid', says: ['Hello you'] }], said: [], ended: '' }
  await liveTrial({ dir: life, trial, client, see: async () => Buffer.from('x') })
  settle(life)
})
after(() => rmSync(base, { recursive: true, force: true }))

test('as it was, the request is the one that the mind really sent, only without pictures and thinking', () => {
  const { moments, thoughts } = momentsOf(life), ids = readFileSync(join(life, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Step).filter(s => s.kind === 'thought').map(s => s.id), all = [...new Set(ids)].sort((a, b) => a - b)
  assert(thoughts === sent.length && all.length === sent.length && moments.length > 20, `${thoughts} thoughts, ${moments.length} moments`)
  assert(moments.some(m => m.talk.length > 8) && moments.some(m => JSON.stringify(m.talk).includes('"is_error":true')))
  const bare = (p: Body) => ({ ...p, messages: p.messages.map(m => ({ ...m, content: (m.content as Anthropic.ContentBlockParam[]).filter(b => b.type !== 'image' && b.type !== 'thinking') })) })
  for (const m of moments) assert.deepEqual(requestOf(m, 'as it was', []), bare(sent[all.indexOf(m.id)]!))
})

test('the two arms are the same request but for the lines about fun', () => {
  for (const m of momentsOf(life).moments) {
    const { lines } = boredFacts(m.at, 0.4), a = requestOf(m, 'as it was', lines), b = requestOf(m, 'bored', lines), was = last(a).text.split('\n'), is = last(b).text.split('\n')
    assert.deepEqual(is.filter(l => !was.includes(l)).filter(l => !was.some(w => w.startsWith(l))), lines) // a line can only lose its "You feel good."
    for (const l of was.filter(l => !is.includes(l))) assert.match(l, /You feel (very good|good|neither good nor bad|low|very low)\.$/)
    last(b).text = last(a).text
    assert.deepEqual(b, a)
  }
})

test('the lines stand where he is told how he feels, in the present, and his own word stays', () => {
  const l = ['You are very bored.']
  assert.equal(bore('It is mild.\nYour stomach growls. You feel good.\nYou are young.\nAround you: pool.', l), 'It is mild.\nYour stomach growls.\nYou are very bored.\nYou are young.\nAround you: pool.')
  assert.equal(bore('Before now:\nYou feel good.\nAround you: tree.\n\nNow:\nIt is mild.\nYou feel good.\nAround you: pool.', l), 'Before now:\nYou feel good.\nAround you: tree.\n\nNow:\nIt is mild.\nYou are very bored.\nAround you: pool.')
  assert.equal(bore('You feel proud.', l), 'You feel proud.\nYou are very bored.')
  assert.equal(bore('Per says: "You feel good."\nThis comes to your mind:\nYou feel good.', l), 'Per says: "You feel good."\nYou are very bored.\nThis comes to your mind:\nYou feel good.')
  for (let i = 0; i < 40; i++) { const f = boredFacts(i * HOUR, i / 40); assert.equal(f.lines.length, 2); assert.match(f.lines[0]!, /^You are very bored\./); assert.doesNotMatch(f.lines.join(' '), /\d|should|could|maybe|\btry\b|you can/i) }
})

test('only free moments: not in need, not at night, not in the first days, not in a talk, not bored already, and never by what he did', () => {
  const all = momentsOf(life), why = (name: string, change: (dir: string) => void) => { const d = copy(name); change(d); const p = momentsOf(d); return { n: p.moments.length, dropped: p.dropped } }
  assert(all.dropped['somebody spoke']! > 0)
  for (const k of ['food', 'toilet', 'calm']) { const r = why(`low-${k}`, d => settle(d, { [k]: 20 })); assert.equal(r.n, 0); assert(r.dropped['a need of his body']! > 0) }
  assert.equal(why('dull', d => settle(d, { fun: 10 })).n, 0)
  assert.equal(why('sleep', d => settle(d, { does: 'sleep' })).n, 0)
  assert.equal(why('new', d => { const f = join(d, 'trial.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), start })) }).n, 0)
  assert.equal(why('unknown', d => writeFileSync(join(d, 'trial-bars.jsonl'), '')).dropped['a need of his body'], undefined)
  const file = readdirSync(join(life, 'raw')).find(f => f.endsWith('.jsonl'))!, words = (add: string) => (d: string) => edit(join(d, 'raw', file), r => ({ ...r, sent: Array.isArray(r.sent) ? r.sent.map((b: unknown, i: number) => (i === r.sent.length - 1 ? String(b).replace(/^([^]*\n\nNow:\n|Now:\n|)/, `$1${add}\n`) : b)) : r.sent }))
  assert.equal(why('told-need', words('You are hungry.')).n, 0); assert.equal(why('told-dull', words('The time goes slowly.')).n, 0)
  assert(why('night', d => { for (const f of ['journal.jsonl', 'trial-bars.jsonl']) edit(join(d, f), s => ({ ...s, at: s.at + DAY / 2 })) }).n < all.moments.length / 2)
  // What he did at a moment does not decide if that moment is picked.
  const other = why('other', d => { edit(join(d, 'raw', file), r => ({ ...r, answer: Array.isArray(r.answer) ? r.answer.map((c: { type: string }) => (c.type === 'tool_use' ? { ...c, name: 'try' } : c)) : r.answer })); edit(join(d, 'journal.jsonl'), s => ({ ...s, ...(s.did && { did: s.did.map((x: object) => ({ ...x, name: 'try' })) }) })) })
  assert.equal(other.n, all.moments.length)
  // A hole in the log: nothing of that conversation after it is used.
  const id = all.moments.find(m => m.talk.length === 3)!.id, hole = why('hole', d => { const f = join(d, 'raw', file); writeFileSync(f, readFileSync(f, 'utf8').split('\n').filter(l => !l.startsWith(`{"id":${id},`)).join('\n')) })
  assert(hole.n < all.moments.length && hole.dropped['not whole in the log']! > 1)
})

test('it only reads a trial, and never the real life', () => {
  const list = () => (readdirSync(life, { recursive: true }) as string[]).sort().map(f => [f, statSync(join(life, f)).mtimeMs, statSync(join(life, f)).size]), was = list()
  momentsOf(life); assert.deepEqual(list(), was)
  const real = join(base, 'real'); cpSync(life, real, { recursive: true })
  assert.throws(() => momentsOf(join(import.meta.dirname, '..', 'data')), /real raccoon/)
  rmSync(join(real, 'trial.json')); assert.throws(() => momentsOf(real), /no trial lives there/); assert.throws(() => momentsOf(join(base, 'nothing')), /No trial lives/)
  const old = process.env.DATA_DIR // where the real one lives is said there
  const run = (dir: string) => execFileSync(process.execPath, ['tools/probe.ts', life, 'pairs=3'], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, DATA_DIR: dir, ANTHROPIC_API_KEY: '' }, stdio: 'pipe' }).toString()
  assert.throws(() => run(life), /real raccoon/); assert.match(run(''), /Nothing was sent/); assert.equal(process.env.DATA_DIR, old)
})

const made = (life: string, i: number, at = start + i * HOUR): Moment => ({ life, one: life, id: i, at, model: 'claude-haiku-5-5', name: 'Test', tools: ['walk_to', 'try', 'wish'], talk: [{ role: 'user', content: [{ type: 'text', text: `It is mild.\nYou feel good.\nAround you: tree number ${life} ${i}.` }] }], out: 200, did: 'walk_to' })
test('moments come from all lives in turn, an hour apart, and a copy counts once', () => {
  const all = [...Array.from({ length: 200 }, (_, i) => made('a', i, start + (i * HOUR) / 10)), ...Array.from({ length: 5 }, (_, i) => made('b', i))], got = choose([...all, ...all.slice(0, 50).map(m => ({ ...m, life: 'c' }))], 12, dice(3))
  assert.deepEqual([got.length, got.filter(m => m.life === 'b').length, got.filter(m => m.life === 'c').length], [12, 5, 0])
  for (const m of got) for (const o of got) assert(m === o || m.life !== o.life || Math.abs(m.at - o.at) >= HOUR)
  assert.deepEqual(choose(all, 12, dice(3)), choose(all, 12, dice(3))); assert.notDeepEqual(choose(all, 12, dice(3)), choose(all, 12, dice(4)))
  assert.equal(once([...all, ...all]).length, 205)
  // A trial and its longer copy are one life: other moments of the same hour do not count twice, and the copy gets no turn of its own.
  const longer = Array.from({ length: 60 }, (_, i) => ({ ...made('a', 300 + i, start + (i * HOUR) / 3 + 120_000), life: 'a longer' })), both = choose([...all, ...longer], Infinity, dice(5)), a = both.filter(m => m.one === 'a')
  assert(a.some(m => m.life === 'a longer')); for (const m of a) for (const o of a) assert(m === o || Math.abs(m.at - o.at) >= HOUR)
  assert.equal(both.slice(0, 10).filter(m => m.life === 'b').length, 5)
})

test('a copy that lived on is the same life, and another one that was born at the same minute is not', () => {
  const one = (dir: string) => { const all = new Set(momentsOf(dir).moments.map(m => m.one)); assert.equal(all.size, 1); return [...all][0] }
  const longer = copy('longer'), f = join(longer, 'world.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), name: 'Later' }))
  const lines = readFileSync(join(longer, 'journal.jsonl'), 'utf8').trim().split('\n'), end = JSON.parse(lines.at(-1)!) as Step; writeFileSync(join(longer, 'journal.jsonl'), [...lines, JSON.stringify({ ...end, id: end.id + 1, at: end.at + DAY })].join('\n'))
  assert.equal(one(longer), one(life))
  const other = copy('other'); let id = 0 // a step stands there more than once, and the last one counts
  edit(join(other, 'journal.jsonl'), s => (s.kind === 'thought' && s.id === (id ||= s.id) ? { ...s, self: ['Another thought.'] } : s))
  assert.notEqual(one(other), one(life))
})

const bored = (p: Body) => /bored/.test(last(p).text)
test('each moment is asked once in each arm, side by side, and chance says which one is first', async () => {
  const asked: Body[] = [], moments = Array.from({ length: 200 }, (_, i) => made('a', i))
  const r = await ask({ moments, most: 100, roll: dice(5), client: { messages: { create: async p => { asked.push(p); return reply([[bored(p) ? 'try' : 'walk_to', {}]]) } } } })
  assert.deepEqual([r.asked, r.pairs.length, r.lost], [400, 200, 0])
  let first = 0
  for (let i = 0; i < 400; i += 2) { const [a, b] = [asked[i]!, asked[i + 1]!]; assert.notEqual(bored(a), bored(b)); assert.match(last(a).text, new RegExp(`a ${i / 2}\\.`)); assert.match(last(b).text, new RegExp(`a ${i / 2}\\.`)); if (bored(a)) first++ }
  assert(first > 75 && first < 125, `${first} of 200 begin with the bored one`)
  assert(r.pairs.every(p => p['as it was'].first === 'walk_to' && p.bored.first === 'try'))
  assert.match(tell(r), /^try +0 of 200, 0% \(0% to 2%\) +200 of 200, 100% \(98% to 100%\) +\+100/m); assert.match(tell(r), /The counts reach it, and the ranges are clear/)
})

test('it stops before the money can be passed, and a lost request counts as the worst', async () => {
  const moments = Array.from({ length: 50 }, (_, i) => made('a', i)), one = worst(requestOf(moments[0]!, 'bored', boredFacts(start, 0.5).lines)), most = 10 * one
  let real = 0
  const dear: Client = { messages: { create: async p => { const w = worst(p); assert(real + w <= most, 'the worst of this one fits'); real += w * 0.99; return { ...reply([['walk_to', {}]]), usage: { ...usage, input_tokens: 0, output_tokens: Math.floor((w * 0.99 * 1e6) / 0.5) } } } } }
  const r = await ask({ moments, most, roll: dice(1), client: dear })
  assert(r.spent <= most && r.pairs.length >= 4 && r.asked === 2 * r.pairs.length, `${r.asked} asked, ${r.spent} of ${most}`); assert.match(r.ended, /could go over/)
  assert.equal((await ask({ moments, most: one, roll: dice(1), client: dear })).asked, 0)
  let k = 0
  const lost = await ask({ moments: moments.slice(0, 4), most: 1, roll: dice(1), client: { messages: { create: async () => { if (k++ === 1) throw new Anthropic.APIConnectionTimeoutError(); return reply([['walk_to', {}]]) } } } })
  assert.deepEqual([lost.asked, lost.lost, lost.pairs.length], [8, 1, 3]); assert(lost.spent > one * 0.9)
  const none = await ask({ moments, most: 1, roll: dice(1), client: { messages: { create: async () => { throw new Anthropic.APIError(400, undefined, 'bad', undefined) } } } })
  assert.deepEqual([none.asked, none.pairs.length, none.spent], [3, 0, 0]); assert.match(none.ended, /Three requests in a row/); assert.match(tell(none), /0 whole pairs/)
  const c = costOf(moments.slice(0, 5), dice(1)); assert(c.usual > 0 && c.most > 9 * one && c.most < 11 * one && c.usual < c.most)
})

test('what counts as the first act', () => {
  const of = (...a: Parameters<typeof reply>) => { const { first, body, tried } = answerOf(reply(...a), 0); return [first, body, tried] }
  assert.deepEqual(of([['say', {}], ['walk_to', {}], ['try', {}]]), ['say', 'walk_to', true])
  assert.deepEqual(of([['wish', { wish: 'x', steps: ['a'] }]]), ['wish with steps', 'no act', false]); assert.deepEqual(of([['wish', { wish: 'x', steps: [] }]]), ['wish', 'no act', false])
  assert.deepEqual(of([]), ['no act', 'no act', false]); assert.deepEqual(of([['try', {}]], 0, 'max_tokens'), ['no good answer', 'no good answer', false])
})

test('the ranges are honest: they hold the truth in about 95 of 100 made-up tests, also for pairs that are alike', () => {
  const near = (a: number, b: number) => assert(Math.abs(a - b) < 0.001, `${a} is not ${b}`)
  const [l, h] = range(5, 100); near(l, 0.0215); near(h, 0.1118) // known values
  assert.deepEqual([range(0, 0), range(0, 10)[0], range(10, 10)[1]], [[0, 1], 0, 1])
  near(apart(0, 1, 9, 100).chance, 0.0215); assert.equal(apart(3, 4, 4, 100).chance, 1); assert.equal(apart(0, 0, 0, 100).more, 0)
  const x = apart(5, 2, 12, 100), y = apart(5, 12, 2, 100); near(x.more, 0.1); near(x.from, -y.to); near(x.to, -y.from)
  // Pairs with a common cause: in a part of the moments both arms try.
  for (const [same, a, b] of [[0.03, 0.02, 0.12], [0.1, 0.05, 0.05], [0, 0.04, 0.2]] as const) {
    let held = 0, wrong = 0, i = 0
    for (let t = 0; t < 1500; t++) {
      let [both, one, two] = [0, 0, 0]
      for (let k = 0; k < 100; k++) { const u = chance(++i, 77); if (u < same) both++; else if (u < same + a) one++; else if (u < same + a + b) two++ }
      const d = apart(both, one, two, 100); if (d.from <= b - a && b - a <= d.to) held++; if (d.chance < 0.05) wrong++
    }
    assert(held / 1500 > 0.93 && held / 1500 < 0.99, `${same} ${a} ${b}: ${held / 1500}`)
    if (a === b) assert(wrong / 1500 < 0.055, `luck looks like a difference in ${wrong / 1500}`)
  }
})

test('the report does not say more than the counts', () => {
  const pair = (i: number, a: string, b: string): Pair => { const an = (first: string) => ({ first, body: first, tried: first === 'try', usd: 0 }); return { life: `/x/${i % 3}`, id: i, at: 0, 'as it was': an(a), bored: an(b) } }
  const of = (tryA: number, tryB: number) => tell({ pairs: Array.from({ length: 100 }, (_, i) => pair(i, i < tryA ? 'try' : 'walk_to', i >= 100 - tryB ? 'try' : 'look_at')), spent: 0, asked: 200, lost: 0, ended: '' })
  assert.match(of(3, 18), /The counts reach it, but the ranges still reach over a line\. A difference is there: more/)
  assert.match(of(8, 9), /do not reach it\. A difference is not shown/); assert.match(of(30, 5), /there: fewer tries/)
  assert.match(of(3, 18), /only one arm: 3 and 18/); assert.doesNotMatch(of(3, 18), /NaN|undefined/)
})
