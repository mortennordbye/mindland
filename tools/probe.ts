/** node tools/probe.ts <trial folder> [more folders] [pairs=100] [seed=1] [show=2]   picks the moments and says what it would cost. It sends nothing
 *  node --env-file-if-exists=.env tools/probe.ts <folders> most=1 [pairs=100] [seed=1] [out=file.jsonl]   asks, for at most so many dollars
 *  model=<name> asks another mind about the same moments. same=<answers.jsonl> takes only moments of an earlier run.
 *  Bet A: the same real moment of a trial life, once as it was and once with the facts of boredom. How often is the first thing that he does a try?
 *  It only reads the folders. A moment is picked by what he was told and how his body was, never by what he did then.
 *  The log has no pictures and no signed thinking, so both requests of a pair go without them. */
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import Anthropic from '@anthropic-ai/sdk'
import { hasPrice, priceOf, sizeOf, worst } from '../src/server/cost.ts'
import type { Raw, Step } from '../src/server/journal.ts'
import { LATER_TOOLS } from '../src/server/making-tools.ts'
import { CONTACT, FACTS, type Client } from '../src/server/mind.ts'
import { ALL_TOOLS } from '../src/server/mind-tools.ts'
import { dayNumber, HOUR, hourOf } from '../src/shared/clock.ts'
import { boredWords } from '../src/shared/drive.ts'
import { inside } from '../src/shared/senses.ts'
import { LOW, type Needs } from '../src/shared/state.ts'
import { chance } from '../src/shared/weather.ts'
import { checkFolder, type Trial } from './trial.ts'

export type Arm = 'as it was' | 'bored'
export const ARMS: Arm[] = ['as it was', 'bored']
/** One real moment: all that he was told in this conversation, up to the thought that came then. */
export type Moment = { life: string; one: string; id: number; at: number; model: string; name: string; tools: string[]; talk: Anthropic.MessageParam[]; out: number; did: string } // life: the folder. one: which life it is, the same in each copy of it. out: tokens of the real answer, only for the cost. did: the first tool that he really used then, only to compare
export type Picked = { moments: Moment[]; thoughts: number; dropped: Record<string, number> }

const SOME = LOW + 5 // under LOW the world says that he needs it. The bars are up to half an hour old, so a little above it
const BODY = ['food', 'water', 'sleep', 'toilet', 'warm', 'clean', 'health', 'calm'] as const
const BARS = 40 * 60_000 / 3 // the bars are noted each half hour of his day. An older one says nothing about now
const TALKED = HOUR / 2, SETTLED = 3 // so long after a voice he is not free. From this day on "in the last days" can be true
const NEED = /\b(hungry|thirsty|tired|shiver|bladder|dirty|stressed|afraid|ill|sick|fever|wound|hurts?|burned|belly is empty|mouth is dry|eyes fall|shake)\b/i
/** Today's words for being bored, from senses.ts and will.ts. With them, the moment as it was is a bored one already. */
const DULL = /\bbored\b|time goes slowly|paws are restless|hour is like the one before|itch in your paws|holds your eyes|again, like always|looks the same as before|every blade of grass/i
const PLAIN = /(^| )You feel (?:very good|good|neither good nor bad|low|very low)\.(?= |$)/ // the world does not say this when he is bored
/** The first line after how he feels: what is round him. */
const AROUND = /^(You are (young|grown|old|getting|very old)|Your? (know a way|see something|have also seen)|Around you|Places you know|On the ground|What (stands|you build)|In (your|a heap)|Near you|Animals near|Your (shelter|house|home|mat|bed) |There is |This comes to your mind|What you |A wish of yours|Your plan)/

const linesOf = (dir: string, name: RegExp): string[] => (existsSync(dir) ? readdirSync(dir).filter(f => name.test(f)).sort() : []).flatMap(f => { const d = readFileSync(join(dir, f)); return (f.endsWith('.gz') ? gunzipSync(d) : d).toString('utf8').split('\n') })
const parsed = <T>(lines: string[]): T[] => lines.flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] } }) // the last line of a crash can be cut
const good = (s: Step) => s.stop === 'tool_use' || s.stop === 'end_turn'
const textOf = (m: Anthropic.MessageParam) => (m.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n')

type Bars = { at: number; does: string } & Needs
/** What a request told him, back from the log. undefined: a part of it is not there, or a result has no act. */
function told(sent: unknown, acts: { id: string; ok?: boolean }[]): Anthropic.MessageParam | undefined {
  if (!Array.isArray(sent)) return undefined
  const content: Anthropic.ContentBlockParam[] = [], open = new Map(acts.map(a => [a.id, a]))
  for (const b of sent as (string | { result_of?: string; text?: string })[]) {
    if (b === '[a picture of what he sees]') continue
    if (typeof b === 'string') { content.push({ type: 'text', text: b }); continue }
    const a = open.get(b?.result_of ?? '')
    if (!a || typeof b.text !== 'string') return undefined
    open.delete(a.id); content.push({ type: 'tool_result', tool_use_id: a.id, content: b.text, is_error: a.ok === false })
  }
  return open.size || content.at(-1)?.type !== 'text' ? undefined : { role: 'user', content }
}
/** Why he was not free at this moment, or nothing. It looks at nothing that came after it. */
function busy(s: Step, talk: Anthropic.MessageParam[], bars: Bars | undefined, voice: number, start: number): string | undefined {
  const hour = hourOf(s.at), text = textOf(talk.at(-1)!), now = text.slice(nowIn(text)).split('\nThis comes to your mind:')[0]!
  if (dayNumber(start, s.at) < SETTLED) return 'the first two days'
  if (hour < 7 || hour >= 20) return 'evening or night'
  if (s.heard?.length || s.at - voice < TALKED || /\b(says|said): "/.test(now)) return 'somebody spoke'
  if (!bars || s.at - bars.at > BARS) return 'nothing noted about his body'
  if (bars.does === 'sleep' || BODY.some(k => bars[k] < SOME) || NEED.test(now)) return 'a need of his body'
  if (bars.fun < LOW || talk.some(m => m.role === 'user' && DULL.test(textOf(m)))) return 'bored already'
  return undefined
}
/** All free moments of one trial life. */
export function momentsOf(folder: string): Picked {
  const dir = resolve(folder)
  checkFolder(dir)
  if (!existsSync(join(dir, 'trial.json'))) throw new Error(`No trial lives in ${folder}.`)
  const trial = JSON.parse(readFileSync(join(dir, 'trial.json'), 'utf8')) as Trial, { name = '', born } = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as { name?: string; born?: number }
  const steps = new Map(parsed<Step>([...linesOf(join(dir, 'journal'), /^[\d-]{10}\.jsonl\.gz$/), ...linesOf(dir, /^journal\.jsonl$/)]).map(s => [s.id, s])), raws = new Map(parsed<Raw>(linesOf(join(dir, 'raw'), /^[\d-]{10}\.jsonl(\.gz)?$/)).map(r => [r.id, r]))
  const bars = parsed<Bars>(linesOf(dir, /^trial-bars\.jsonl$/)), out: Picked = { moments: [], thoughts: 0, dropped: {} }, used = new Set<string>()
  const all = [...steps.values()].filter(s => s.kind === 'thought').sort((a, b) => a.id - b.id), one = createHash('sha256').update(JSON.stringify([born, all[0]?.at, all[0]?.self, all[0]?.did])).digest('hex') // two trials can be born at the same minute, so his first thought counts too
  let talk: Anthropic.MessageParam[] | undefined, acts: { id: string; ok?: boolean }[] = [], voice = -Infinity, b = -1, diary = false
  for (const s of all) {
    out.thoughts++
    while (bars[b + 1] && bars[b + 1]!.at <= s.at) b++
    if (s.first) { talk = []; acts = [] }
    const raw = raws.get(s.id), next = raw && talk && told(raw.sent, acts)
    if (next) diary ||= /(^|\n)From your diary:\n/.test(textOf(next))
    const why = next ? busy(s, [...talk!, next], bars[b], voice, trial.start) : 'not whole in the log'
    if (why) out.dropped[why] = (out.dropped[why] ?? 0) + 1
    else out.moments.push({ life: dir, one, id: s.id, at: s.at, model: trial.model, name, tools: toolsThen(used, diary), talk: [...talk!, next!], out: s.tokens?.out ?? 0, did: s.did?.[0]?.name ?? 'no act' })
    if (s.heard?.length) voice = s.at
    const answer = Array.isArray(raw?.answer) ? raw.answer as Anthropic.ContentBlock[] : undefined, calls = answer?.filter(c => c.type === 'tool_use') ?? []
    for (const c of calls) used.add(c.name)
    // After an answer that was no good, the conversation began again. Until then nobody knows what he had in it.
    talk = next && answer && good(s) ? [...talk!, next, ...said(answer)] : undefined
    acts = calls.map((c, i) => ({ id: c.id, ok: s.did?.[i]?.ok }))
  }
  return out
}
/** His answer as he had it before him later: without the thinking, because the log has it without its signature. */
function said(answer: Anthropic.ContentBlock[]): Anthropic.MessageParam[] {
  const content = answer.flatMap((c): Anthropic.ContentBlockParam[] => (c.type === 'tool_use' ? [{ type: 'tool_use', id: c.id, name: c.name, input: c.input }] : c.type === 'text' && c.text.trim() ? [{ type: 'text', text: c.text }] : []))
  return answer.length ? [{ role: 'assistant', content: content.length ? content : [{ type: 'text', text: '...' }] }] : []
}
const LATER = new Set(LATER_TOOLS.map(t => t.name)), DIARY = ['write_diary', 'read_diary'], HEAD = ['keep_thought', 'go_over_thoughts']
/** What he could do. The log does not say it, so what needs a thing of its own (a colour, a mailbox) is there from the first time that he did it. */
const toolsThen = (used: Set<string>, diary: boolean) => ALL_TOOLS.map(t => t.name).filter(n => (LATER.has(n) ? used.has(n) : DIARY.includes(n) ? diary || used.has('write_diary') : HEAD.includes(n) ? !diary && !used.has('write_diary') : true))

/** By chance, but the same for the same seed. */
export function dice(seed: number) { let i = 0; return () => chance(++i, seed) }
function shuffle<T>(all: readonly T[], roll: () => number): T[] {
  const a = [...all]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!] }
  return a
}
const keyOf = (m: Moment) => createHash('sha256').update(JSON.stringify([m.at, m.talk])).digest('hex')
/** The same moment is in two folders when one is a copy of the other. */
export const once = (all: Moment[]): Moment[] => [...new Map(all.map(m => [keyOf(m), m] as const).reverse()).values()].reverse()
/** So many moments by chance: one from each life in turn, and never two from the same hour of a life, also when one is from a copy of it, because those are almost the same one. */
export function choose(all: Moment[], most: number, roll: () => number): Moment[] {
  const lives = shuffle([...Map.groupBy(once(all), m => m.one).values()].map(l => shuffle(l, roll)), roll), out: Moment[] = []
  for (let some = true; some && out.length < most;) {
    some = false
    for (const l of lives) for (let m = l.shift(); m && out.length < most; m = l.shift()) if (!out.some(o => o.one === m!.one && Math.abs(o.at - m!.at) < HOUR)) { out.push(m); some = true; break }
  }
  return out
}

// Until drive.ts is built, these stand for what boredWords() says at a high level.
const OWN = ['You are very bored. Hardly anything new has come to you in the last days.', 'One hour is like the one before, and it itches under your fur.', 'What is round you is as you know it, and none of it holds your eyes.']
/** What he is told when his fun is almost gone: the line of today's world, and the new one from drive.ts. by: 0 to 1, which words. */
export function boredFacts(at: number, by: number): { lines: string[]; from: 'drive.ts' | 'probe.ts' } {
  const level = 0.86 + 0.14 * by, today = inside({ calm: 100, company: 100, purpose: 100, fun: 5 }, 0, [], Math.floor(at / HOUR)).lines
  let said: string | undefined, from: 'drive.ts' | 'probe.ts' = 'drive.ts'
  try { said = boredWords(level, 0) } catch (e) { if ((e as Error).message !== 'not built yet') throw e; from = 'probe.ts'; said = OWN[Math.floor(by * OWN.length) % OWN.length] }
  if (!said) throw new Error('boredWords() says nothing for one who is very bored')
  return { lines: [...today, said], from }
}
/** Where the present begins in what he is told. At the start of a conversation older things stand before it. */
const nowIn = (text: string) => { const i = text.lastIndexOf('\n\nNow:\n'); return i >= 0 ? i + 7 : text.startsWith('Now:\n') ? 5 : 0 }
/** The same text for one who is bored: the plain "You feel good." goes, and the lines stand where the world says how he feels. All else stays as it is. */
export function bore(text: string, lines: string[]): string {
  const from = nowIn(text), now = text.slice(from).split('\n')
  let to = now.findIndex(l => AROUND.test(l))
  if (to < 0) to = now.length
  const feel = now.slice(0, to).flatMap(l => { if (!PLAIN.test(l) || /\b(says|said): "/.test(l)) return [l]; const rest = l.replace(PLAIN, '').trim(); return rest ? [rest] : [] })
  return text.slice(0, from) + [...feel, ...lines, ...now.slice(to)].join('\n')
}
/** The request as the mind sends it by day, see Mind#think. Two arms differ only in the last text. */
export function requestOf(m: Moment, arm: Arm, lines: string[]): Anthropic.MessageCreateParamsNonStreaming {
  const keep = { type: 'ephemeral' as const }, last = m.talk.at(-1)!, content = last.content as Anthropic.ContentBlockParam[], text = content.at(-1) as Anthropic.TextBlockParam
  return {
    model: m.model, max_tokens: 16_000,
    system: [{ type: 'text', text: `${m.name ? `Your name is ${m.name}. ` : ''}You can do whatever you want.${FACTS}`, cache_control: keep }],
    tools: ALL_TOOLS.filter(t => m.tools.includes(t.name)), thinking: { type: 'adaptive', display: 'summarized' }, output_config: { effort: 'low' }, cache_control: keep,
    messages: arm === 'as it was' ? m.talk : [...m.talk.slice(0, -1), { role: 'user', content: [...content.slice(0, -1), { type: 'text', text: bore(text.text, lines) }] }],
  }
}

export type Answer = { first: string; body: string; tried: boolean; usd: number } // first: the first tool. body: the first that his body does. tried: a try anywhere in it
export type Pair = { life: string; id: number; at: number } & Record<Arm, Answer>
const INSIDE = new Set(['say', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'write_diary', 'read_diary'])
export function answerOf(m: Anthropic.Message, usd: number): Answer {
  const calls = m.content.filter(c => c.type === 'tool_use'), bad = calls.length ? m.stop_reason !== 'tool_use' : m.stop_reason !== 'end_turn' // the mind throws such an answer away
  const called = (c?: Anthropic.ToolUseBlock) => (!c ? 'no act' : c.name === 'wish' && ((c.input as { steps?: unknown[] })?.steps?.length ?? 0) > 0 ? 'wish with steps' : c.name)
  return bad ? { first: 'no good answer', body: 'no good answer', tried: false, usd } : { first: called(calls[0]), body: called(calls.find(c => !INSIDE.has(c.name))), tried: calls.some(c => c.name === 'try'), usd }
}

export type Asked = { pairs: Pair[]; spent: number; asked: number; lost: number; ended: string }
/** Asks both arms of each moment, in a random order, one right after the other. It begins a pair only when the money is enough for the worst of both. */
export async function ask({ moments, client, most, roll, stop = () => false, note = () => {} }: { moments: Moment[]; client: Client; most: number; roll: () => number; stop?: () => boolean; note?: (line: object) => void }): Promise<Asked> {
  const out: Asked = { pairs: [], spent: 0, asked: 0, lost: 0, ended: 'All moments are asked.' }
  let row = 0
  for (const m of moments) {
    const { lines } = boredFacts(m.at, roll()), order = roll() < 0.5 ? ARMS : ARMS.toReversed(), bodies = order.map(a => requestOf(m, a, lines)), got: Partial<Record<Arm, Answer>> = {}
    if (stop()) { out.ended = 'You stopped it.'; break }
    if (out.spent + bodies.reduce((a, b) => a + worst(b), 0) > most) { out.ended = `The next pair could go over $${most}.`; break }
    for (const [i, arm] of order.entries()) {
      try {
        out.asked++
        const r = await client.messages.create(bodies[i]!), a = answerOf(r, priceOf(m.model, r.usage))
        out.spent += a.usd; got[arm] = a; row = 0
        note({ life: basename(m.life), id: m.id, at: m.at, arm, turn: i + 1, ...a })
      } catch (e) {
        // An answer that came with a fault costs nothing. When none came, nobody knows, so it counts as the worst.
        if (!(e instanceof Anthropic.APIError && typeof e.status === 'number')) out.spent += worst(bodies[i]!)
        out.lost++; row++
        note({ life: basename(m.life), id: m.id, at: m.at, arm, turn: i + 1, lost: e instanceof Error ? e.message : String(e) })
        break // half a pair says nothing
      }
    }
    if (got['as it was'] && got.bored) out.pairs.push({ life: m.life, id: m.id, at: m.at, 'as it was': got['as it was'], bored: got.bored })
    if (row >= 3) { out.ended = 'Three requests in a row did not work.'; break }
  }
  return out
}

const Z = 1.96
/** The range in which the true share lies, in 95 of 100 such tests (Wilson). */
export function range(k: number, n: number): [number, number] {
  if (!n) return [0, 1]
  const p = k / n, d = 1 + Z ** 2 / n, mid = (p + Z ** 2 / (2 * n)) / d, half = (Z / d) * Math.sqrt((p * (1 - p)) / n + Z ** 2 / (4 * n ** 2))
  return [k ? Math.max(0, mid - half) : 0, k < n ? Math.min(1, mid + half) : 1]
}
/** How much more often it is in the second arm, for pairs (Newcombe). both: in both arms, a: only as it was, b: only when bored. chance: how often luck alone gives such a difference (exact McNemar). */
export function apart(both: number, a: number, b: number, n: number): { more: number; from: number; to: number; chance: number } {
  if (!n) return { more: 0, from: -1, to: 1, chance: 1 }
  const none = n - both - a - b, p1 = (both + b) / n, p2 = (both + a) / n, [l1, u1] = range(both + b, n), [l2, u2] = range(both + a, n)
  const under = (both + b) * (a + none) * (both + a) * (b + none), phi = under ? (both * none - a * b) / Math.sqrt(under) : 0
  const wide = (x: number, y: number) => Math.sqrt(Math.max(0, x * x - 2 * phi * x * y + y * y))
  let some = 0, one = 0.5 ** (a + b)
  for (let k = 0; k <= Math.min(a, b); k++) { some += one; one = (one * (a + b - k)) / (k + 1) }
  return { more: p1 - p2, from: Math.max(-1, p1 - p2 - wide(p1 - l1, u2 - p2)), to: Math.min(1, p1 - p2 + wide(u1 - p1, p2 - l2)), chance: Math.min(1, 2 * some) }
}

const pc = (v: number) => `${Math.round(100 * v)}%`, signed = (v: number) => `${v > 0 ? '+' : ''}${Math.round(100 * v)}`
const NAMED = ['try', 'go_on', 'wish with steps', 'walk_to', 'look_at']
/** The table. The first line decides, and it was chosen before anybody asked. */
export function tell({ pairs, spent, asked, lost, ended }: Asked): string {
  const n = pairs.length, row = (what: string, is: (a: Answer) => boolean) => {
    const both = pairs.filter(p => is(p['as it was']) && is(p.bored)).length, a = pairs.filter(p => is(p['as it was'])).length, b = pairs.filter(p => is(p.bored)).length, d = apart(both, a - both, b - both, n)
    const cell = (k: number) => `${k} of ${n}, ${n ? pc(k / n) : '?'} (${range(k, n).map(pc).join(' to ')})`.padEnd(34)
    return { a, b, d, line: `${what.padEnd(24)}${cell(a)}${cell(b)}${signed(d.more)} (${signed(d.from)} to ${signed(d.to)}), only one arm: ${a - both} and ${b - both}, by luck ${d.chance < 0.01 ? 'under 0.01' : d.chance.toFixed(2)}` }
  }
  const main = row('try', x => x.first === 'try'), firsts = [...new Set(pairs.flatMap(p => ARMS.map(a => p[a].first)))].filter(f => !NAMED.includes(f)).sort()
  const [, high] = range(main.a, n), [low] = range(main.b, n), seen = n > 0 && main.a / n < 0.05 && main.b / n >= 0.15, sure = seen && high < 0.05 && low >= 0.15
  return [
    `${asked} requests, ${lost} lost, ${n} whole pairs, $${spent.toFixed(4)}. ${ended}`, '',
    `${'First tool'.padEnd(24)}${'as it was'.padEnd(34)}${'bored'.padEnd(34)}points more when bored`,
    main.line, ...NAMED.slice(1).map(k => row(k, x => x.first === k).line), ...firsts.map(k => row(k, x => x.first === k).line), '',
    'Another look at the same answers. It does not decide:',
    row('first with body: try', x => x.body === 'try').line, row('a try anywhere', x => x.tried).line, '',
    'try as the first tool, for each life (as it was, bored, pairs):', ...[...Map.groupBy(pairs, p => p.life)].map(([l, all]) => `  ${basename(dirname(l))}/${basename(l)}: ${all.filter(p => p['as it was'].first === 'try').length}, ${all.filter(p => p.bored.first === 'try').length}, ${all.length}`), '',
    `Bet A asks for under 5% as it was, and 15% or more when bored. The counts ${seen ? 'reach' : 'do not reach'} it${seen ? (sure ? ', and the ranges are clear of both lines' : ', but the ranges still reach over a line') : ''}. A difference is ${d0(main.d)}.`,
    'The ranges are 95%. They take the pairs as independent. Moments of one life are a little alike, so the truth is a little wider.',
  ].join('\n')
}
const d0 = (d: { from: number; to: number }) => (d.from > 0 ? 'there: more tries when bored' : d.to < 0 ? 'there: fewer tries when bored' : 'not shown')

/** What so many pairs cost: the most, and about what is usual. */
export function costOf(moments: Moment[], roll: () => number): { most: number; usual: number } {
  let most = 0, usual = 0
  for (const m of moments) {
    const { lines } = boredFacts(m.at, roll()), size = sizeOf(requestOf(m, 'bored', lines)), usage = { input_tokens: 0, output_tokens: m.out } as Anthropic.Usage
    for (const a of ARMS) most += worst(requestOf(m, a, lines))
    usual += priceOf(m.model, { ...usage, cache_creation_input_tokens: size }) + priceOf(m.model, { ...usage, cache_read_input_tokens: size }) // the second one finds most of it in the cache
  }
  return { most, usual }
}

if (import.meta.main) {
  const fail = (why: string): never => { console.error(why); process.exit(1) }
  const args = process.argv.slice(2), given = Object.fromEntries(args.filter(a => /^[a-z]+=/.test(a)).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])), folders = args.filter(a => !/^[a-z]+=/.test(a))
  if (!folders.length || Object.keys(given).some(k => !['pairs', 'seed', 'most', 'show', 'out', 'model', 'same'].includes(k))) fail('Use: node tools/probe.ts <trial folder> [more folders] [pairs=100] [seed=1] [show=2] [most=dollars] [out=file.jsonl] [model=other mind] [same=answers.jsonl]. Without most= it sends nothing.')
  const number = (k: string, or: number) => { const n = Number(given[k] ?? or); return n > 0 && Number.isFinite(n) ? n : fail(`${k} must be a number above 0.`) }
  const pairs = Math.round(number('pairs', 100)), seed = Math.round(number('seed', 1)), all: Moment[] = [], dropped: Record<string, number> = {}
  let thoughts = 0
  try {
    for (const f of folders) {
      const p = momentsOf(f)
      thoughts += p.thoughts; all.push(...p.moments)
      for (const [k, v] of Object.entries(p.dropped)) dropped[k] = (dropped[k] ?? 0) + v
      console.log(`${f}: ${p.thoughts} thoughts, ${p.moments.length} free moments`)
    }
  } catch (e) { fail((e as Error).message) }
  // same: only moments that an earlier run asked about. model: another mind answers them
  const asked = given.same === undefined ? undefined : new Set(readFileSync(given.same, 'utf8').split('\n').filter(Boolean).map(l => { const a = JSON.parse(l) as { id: number; at: number }; return `${a.id} ${a.at}` }))
  const different = once(all), chosen = choose(asked ? all.filter(m => asked.has(`${m.id} ${m.at}`)) : all, pairs, dice(seed)).map(m => (given.model ? { ...m, model: given.model } : m)), apartAll = choose(all, Infinity, dice(seed)), cost = costOf(chosen, dice(seed + 1))
  for (const m of chosen) if (!hasPrice(m.model)) fail(`No price for the model "${m.model}".`)
  console.log(`\n${thoughts} thoughts. Not used, by the first reason: ${Object.entries(dropped).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`)
  console.log(`${all.length} free moments, ${different.length} without copies, ${apartAll.length} at least an hour of his day apart. Chosen: ${chosen.length} from ${new Set(chosen.map(m => m.life)).size} lives.`)
  const tries = (l: Moment[]) => { const k = l.filter(m => m.did === 'try').length; return `${k} of ${l.length} (${range(k, l.length).map(pc).join(' to ')})` }
  console.log(`What he really did then, with the pictures and the words of that time: a try first in ${tries(different)} of the free moments, ${tries(chosen)} of the chosen ones.`)
  console.log(`${2 * chosen.length} requests: about $${cost.usual.toFixed(2)}, and never more than $${cost.most.toFixed(2)}. The words of boredom come from ${boredFacts(0, 0).from}.`)
  const lineOf = (m: Moment, a: Arm, lines: string[]) => ((requestOf(m, a, lines).messages.at(-1)!.content as Anthropic.ContentBlockParam[]).at(-1) as Anthropic.TextBlockParam).text.split('\n')
  if (given.show) for (const m of chosen.slice(0, Math.round(number('show', 2)))) { const { lines } = boredFacts(m.at, 0.5), a = lineOf(m, 'as it was', lines), b = lineOf(m, 'bored', lines); console.log(`\n${basename(m.life)} #${m.id}`); for (const l of a) if (!b.includes(l)) console.log(`  - ${l}`); for (const l of b) if (!a.includes(l)) console.log(`  + ${l}`) }
  if (!given.most) { console.log('\nNothing was sent. most=<dollars> asks.'); process.exit(0) }
  const most = number('most', 1), file = resolve(given.out ?? join(tmpdir(), `mindland-probe-${seed}-${Date.now()}.jsonl`)), root = realpathSync(join(import.meta.dirname, '..'))
  if (!chosen.length) fail('There is no free moment to ask about.')
  if (!process.env.ANTHROPIC_API_KEY) fail('There is no key (ANTHROPIC_API_KEY).')
  if (!existsSync(dirname(file)) || (realpathSync(dirname(file)) + sep).startsWith(root + sep)) fail('out must be in a folder that is there, and not in this repository.')
  let enough = false
  process.on('SIGINT', () => { if (enough) process.exit(1); enough = true; console.log('It stops after this pair.') })
  console.log(`Each answer goes to ${file}`)
  const done = await ask({ moments: chosen, client: new Anthropic(CONTACT), most, roll: dice(seed + 1), stop: () => enough, note: l => appendFileSync(file, JSON.stringify(l) + '\n') })
  console.log(`\n${tell(done)}`)
}
