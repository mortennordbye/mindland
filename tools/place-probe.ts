/** node tools/place-probe.ts raw=<folder with his raw log> life=<copy of his data folder> out=<folder>   picks the evenings, checks the requests and says what they could cost. It sends nothing
 *  node --env-file-if-exists=.env tools/place-probe.ts raw=... life=... out=... ask=yes [first=1] [seed=1] [v=2]   asks. The same words again go on where it stopped. first: only so many moments
 *  node tools/place-probe.ts raw=... life=... out=... tell=yes [v=2]   the table again. v=1 was a list of pieces, v=2 is the field as it is now, and v=3 is the same field without the line
 *  The probe of "order": does he say how he wants his place, when the sleep has a place for it, and does the rest of his evening stay as good?
 *  The same real evening, once as it was and once with the field and one line more, two answers each. With v=3 the line stays out: on his first evening there is nothing that he wanted before. A moment is picked by its hour and by what he was told, never by what he said then.
 *  It never spends more than MOST for all runs into one folder together. The log has no pictures and no signed thinking, so both requests go without them. His log and his data are only read, and out must be outside of this repository. */
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import Anthropic from '@anthropic-ai/sdk'
import { called } from '../src/server/begun.ts'
import { priceOf, sizeOf } from '../src/server/cost.ts'
import { oneJob } from '../src/server/evening.ts'
import type { Raw, Step } from '../src/server/journal.ts'
import { KNOWS_TONGUE, knowsNow } from '../src/server/knows.ts'
import { CONTACT, EACH_BEGINS, FACTS, ROWS, RULES, VOICE, type Client } from '../src/server/mind.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import { whole } from '../src/server/speech.ts'
import { AT_HOME, beforeIn, given, GOES_TO, listIn, said, STAYS, WHERE } from '../src/server/then.ts'
import { World } from '../src/server/world.ts'
import { dayNumber, hourOf } from '../src/shared/clock.ts'
import { namesIn, parse, whichOf } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { homesOf, type Heap } from '../src/shared/made.ts'
import { called as calledOf } from '../src/shared/names.ts'
import type { State } from '../src/shared/state.ts'
import { Till, top } from './bet-a2.ts'
import { dice, range } from './probe.ts'
import { Virtual } from './virtual.ts'

/** The switches of his real life, as they were on these days. */
export const LIVE = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout,sense,wise,pets,birch,turns,interest,home,better,stone,restless,cup,voice,rows,quiet,knack,between,idle,evening,stirs'
export const MOST = 0.9, MOMENTS = 30, AN_EVENING = 4, TWICE = 2, FROM = 20, TO = 28, DUSK = 17
const MODEL = 'claude-haiku-5-5', TOGETHER = 4
export const LINE = 'You wanted the sticks outside by the right wall. They lie in the doorway.'
export const ARMS = ['as it was', 'with the field'] as const
export type Arm = (typeof ARMS)[number]
export type Evening = { id: number; at: number; day: number; talk: Anthropic.MessageParam[]; tokens: number }
type Sent = (string | { result_of: string; text: string })[]
const PICTURE = '[a picture of what he sees]'

const lines = <T>(data: string): T[] => data.split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] } }) // the last line can be cut
const textOf = (m: Anthropic.MessageParam) => (m.content as Anthropic.ContentBlockParam[]).flatMap(b => (b.type === 'text' ? [b.text] : b.type === 'tool_result' ? [String(b.content)] : [])).join('\n')

/** All evenings on which he lay down, with what he had in his head then, back from the log. Needs the switches of his life. */
export function eveningsOf(raw: string, life: string): Evening[] {
  const steps = new Map(lines<Step>(readFileSync(join(life, 'journal.jsonl'), 'utf8')).map(s => [s.id, s])), { born } = JSON.parse(readFileSync(join(life, 'world.json'), 'utf8')) as State, out: Evening[] = []
  const raws = new Map(readdirSync(raw).filter(f => /^[\d-]{10}\.jsonl(\.gz)?$/.test(f)).sort().flatMap(f => { const d = readFileSync(join(raw, f)); return lines<Raw>((f.endsWith('.gz') ? gunzipSync(d) : d).toString('utf8')) }).map(r => [r.id, r]))
  let talk: Anthropic.MessageParam[] | undefined, bad = new Map<string, boolean>()
  for (const s of [...steps.values()].filter(s => s.kind === 'thought').sort((a, b) => a.id - b.id)) {
    const r = raws.get(s.id), answer = Array.isArray(r?.answer) ? r.answer as Anthropic.ContentBlock[] : undefined
    if (s.first) { talk = []; bad = new Map() }
    if (!r || !answer || !talk) { talk = undefined; continue }
    const next: Anthropic.MessageParam = { role: 'user', content: (r.sent as Sent).flatMap((b): Anthropic.ContentBlockParam[] => (b === PICTURE ? [] : typeof b === 'string' ? [{ type: 'text', text: b }] : [{ type: 'tool_result', tool_use_id: b.result_of, content: b.text, is_error: bad.get(b.result_of) ?? false }])) }
    const calls = answer.filter(b => b.type === 'tool_use')
    if (calls.some(c => c.name === 'sleep')) out.push({ id: s.id, at: s.at, day: dayNumber(born, s.at), talk: [...talk, next], tokens: (s.tokens?.new ?? 0) + (s.tokens?.cached ?? 0) })
    // One call can be more than one act in the journal: its list, and for a sleep what he did before it. The result counts as the first of them, and for a sleep as the last. What he fetches says at first that he began.
    let i = 0; bad = new Map()
    for (const c of calls) { const n = 1 + (c.name === 'sleep' ? beforeIn(c.name, c.input) : listIn(c.name, c.input)).acts.length, of = s.did?.slice(i, i + n) ?? []; bad.set(c.id, c.name !== 'bring' && (c.name === 'sleep' ? of.at(-1) : of[0])?.ok === false); i += n }
    const had = answer.flatMap((c): Anthropic.ContentBlockParam[] => (c.type === 'tool_use' ? [{ type: 'tool_use', id: c.id, name: c.name, input: c.input }] : c.type === 'text' && c.text.trim() ? [{ type: 'text', text: c.text }] : []))
    talk = [...talk, next, ...(had.length ? [{ role: 'assistant' as const, content: had }] : [])]
  }
  return out
}
/** The roof of his house is whole, by what he was told last about it. Before that he would not have the field. */
export function housed(talk: Anthropic.MessageParam[]): boolean {
  const l = talk.map(textOf).join('\n').split('\n').findLast(l => /^What (?:you build|stands here).*\broof\b/.test(l)) ?? '', half = (side: string) => l.split('; ').some(p => p.includes(`${side} half of the roof`) && !/begun|done/.test(p))
  return half('left') && half('right')
}
/** At most four from one evening, by chance, and the same ones for the same seed. */
export function pick(all: readonly Evening[], seed: number): { moments: Evening[]; pool: number; late: number } {
  const roll = dice(seed), mix = <T>(a: readonly T[]) => a.map(v => ({ v, k: roll() })).sort((a, b) => a.k - b.k).map(o => o.v)
  const late = all.filter(m => m.day >= FROM && m.day <= TO && hourOf(m.at) >= DUSK), pool = late.filter(m => housed(m.talk)), some = [...Map.groupBy(pool, m => m.day).values()].flatMap(l => mix(l).slice(0, AN_EVENING))
  return { moments: mix(some).slice(0, MOMENTS), pool: pool.length, late: late.length }
}

const WANTED = /^(In the night this came to you|What you want|What you work on now|A wish of yours|You told )/
/** The line stands with what lies outside, or where that would stand: after what is round him and what comes to his mind, before what he wants. */
export function withLine(text: string): string {
  const gap = text.includes('\n\nWhat you want:') || text.includes('\n\nIn the night this came') || /\n\nNow:\n/.test(text) ? '\n\n' : '\n', all = text.split(gap), now = gap === '\n\n' ? Math.max(0, all.findIndex(p => p.startsWith('Now:\n'))) : 0
  const out = all.findLastIndex(p => p.startsWith('Under the open sky ')), to = out >= now && out > 0 ? out + 1 : (k => (k < 0 ? all.length : k))(all.findIndex((p, i) => i > now && WANTED.test(p)))
  return [...all.slice(0, to), LINE, ...all.slice(to)].join(gap)
}
export type Kit = { system: (at: number) => string; tools: Record<Arm, Anthropic.Tool[]> }
/** As the mind sends it, see Mind#think. The cache is the short one: it changes the price and no answer. */
export function requestOf(m: Evening, arm: Arm, kit: Kit, line = true): Anthropic.MessageCreateParamsNonStreaming {
  const keep = { type: 'ephemeral' as const }, last = m.talk.at(-1)!, content = last.content as Anthropic.ContentBlockParam[], end = content.at(-1) as Anthropic.TextBlockParam
  return whole({
    model: MODEL, max_tokens: 16_000, system: [{ type: 'text' as const, text: kit.system(m.at), cache_control: keep }], tools: kit.tools[arm], thinking: { type: 'adaptive' as const, display: 'summarized' as const }, output_config: { effort: 'medium' as const }, cache_control: keep,
    messages: arm === 'as it was' || !line ? m.talk : [...m.talk.slice(0, -1), { role: 'user' as const, content: [...content.slice(0, -1), { type: 'text' as const, text: withLine(end.text) }] }],
  })
}
/** His tools as the program gives them now, and his first text with the rules that he had on that day. same: the tools are byte for byte those of his last real conversation, and the first text too. */
export function kitOf(life: string): { kit: Kit; state: State; same: { tools: boolean; system: boolean } } {
  const dir = mkdtempSync(join(tmpdir(), 'mindland-place-')); cpSync(life, dir, { recursive: true })
  const s = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State, clock = new Virtual(s.lastThought ?? s.born), talk = JSON.parse(readFileSync(join(dir, 'talk.json'), 'utf8')) as { at: number; system: string; tools: Anthropic.Tool[] }
  const { rules } = JSON.parse(readFileSync(join(dir, 'wise.json'), 'utf8')) as { rules: { words: string; for: number; is: string; at: number }[] }
  setGrow(growsIn(LIVE))
  const w = new World(dir, clock.now, clock), was = toolsFor(w), state = structuredClone(w.state)
  setGrow(growsIn(`${LIVE},order`)); const now = toolsFor(w)
  setGrow(growsIn(LIVE)); w.stop(); rmSync(dir, { recursive: true, force: true })
  const system = (at: number) => {
    const of = rules.filter(r => r.is !== 'fallen' && dayNumber(s.born, r.at) < dayNumber(s.born, at)).sort((a, b) => Number(b.is === 'firm') - Number(a.is === 'firm') || b.for - a.for || b.at - a.at).slice(0, 12).sort((a, b) => a.at - b.at).map(r => r.words)
    return `Your name is ${s.name}. You can do whatever you want.${knowsNow(FACTS)}${KNOWS_TONGUE}${ROWS}${EACH_BEGINS}\n\n${VOICE}${of.length ? `\n\n${RULES}\n${of.join('\n')}` : ''}`
  }
  const bare = (t: string) => t.split(`\n\n${RULES}`)[0]
  return { kit: { system, tools: { 'as it was': was, 'with the field': now } }, state, same: { tools: JSON.stringify(was) === JSON.stringify(talk.tools), system: bare(system(talk.at)) === bare(talk.system) } }
}
/** What is not the same in the two requests but for the field and the line, or in the first one and the log. Empty: all is right. */
export function faults(m: Evening, kit: Kit, raw?: Sent, line = true): string[] {
  const a = structuredClone(requestOf(m, 'as it was', kit)), b = structuredClone(requestOf(m, 'with the field', kit, line)), out: string[] = []
  const last = (p: typeof a) => (p.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).at(-1) as Anthropic.TextBlockParam, was = last(a).text
  if (raw && JSON.stringify((a.messages.at(-1)!.content as Anthropic.ContentBlockParam[]).map(c => (c.type === 'tool_result' ? { result_of: c.tool_use_id, text: c.content } : c.type === 'text' ? c.text : c))) !== JSON.stringify(whole(raw.filter(o => o !== PICTURE)))) out.push('not what the log has')
  if (last(b).text.replace(/\n+You wanted the sticks outside[^\n]*/, '') !== was || last(b).text.split(LINE).length !== (line ? 2 : 1)) out.push('the last text has more than the line')
  last(b).text = was
  const s = b.tools!.find((t): t is Anthropic.Tool => 'input_schema' in t && t.name === 'sleep')!, p = s.input_schema.properties as Record<string, unknown>
  for (const f of [AT_HOME, GOES_TO]) { if (!p[f]) out.push('no field'); delete p[f]; s.input_schema.required = s.input_schema.required!.filter(k => k !== f) }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push('more than the field is not the same')
  return out
}

export type Row = { v: number; id: number; day: number; arm: Arm; turn: number; stop: string | null; usage: Anthropic.Usage; usd: number; content: Anthropic.ContentBlock[] }
type Piece = { what?: unknown; where?: unknown }
export const sleepIn = (r: Row) => (r.stop === 'tool_use' ? r.content.find(b => b.type === 'tool_use' && b.name === 'sleep') as Anthropic.ToolUseBlock | undefined : undefined)
/** In the first version it was a list. A thing that stays where it is, or a place without a thing, is no piece. */
export function piecesIn(r: Row): Piece[] {
  const i = sleepIn(r)?.input as Record<string, unknown> | undefined
  return r.v === 1 ? given(i?.my_place).map(p => (p && typeof p === 'object' ? p as Piece : { what: p })).filter(p => said(p.what) || said(p.where)) : said(i?.[AT_HOME]) && i![GOES_TO] !== STAYS ? [{ what: i![AT_HOME], where: i![GOES_TO] }] : []
}

/** Lines that say what lies near him or what he holds. */
const HAS = /^(?:On the (?:floor|ground)|In (?:your|a|the)|Under |Hanging|On (?:your|a|the)|You have|Here at home|\d)|\b(?:lie|lies|hangs?) /
/** What the world can take his word for: a thing of his, something that he can make, or stuff that he has at his place. Judged with the same functions that his acts use. */
export function reads(p: Piece, m: Evening, s: State): { as: string; known: boolean; place: boolean } {
  const what = said(p.what) ?? '', place = (WHERE as readonly unknown[]).includes(p.where), is = (as: string, known = true) => ({ as, known, place })
  const told = m.talk.map(textOf).join('\n'), quoted = [...told.matchAll(/"([a-z][a-z ]{2,40})" \(/g)].map(o => o[1]!), homes = homesOf(s.built).flatMap(h => [h.kind as string, ...h.parts.flatMap(p => p.home ?? [])])
  const names = [...new Set([...s.built.filter(b => !b.held).flatMap(b => [called(b), b.name, b.what]), ...homes, ...s.items.filter(i => told.includes(i.name)).map(i => i.name), ...quoted])], spaced = ` ${what.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()} `
  const thing = calledOf(names.map(name => ({ name })), what, () => 0)?.name ?? names.filter(n => spaced.includes(` ${n.toLowerCase()} `)).sort((a, b) => b.length - a.length)[0] // as #things() in trying.ts: his words hold the whole name
  if (thing) return is(`thing: ${thing}`)
  const home = homesOf(s.built).find(h => h.kind === 'house'), near = (h: Heap) => !!home && Math.hypot(h.x - home.x, h.z - home.z) < 9, has = new Set([...s.heaps.filter(near).flatMap(h => Object.keys(h.has)), ...Object.keys(s.carry), ...told.split('\n').filter(l => HAS.test(l)).flatMap(l => l.split(/[,;:()]| and /)).flatMap(t => parse(t)?.what ?? [])])
  const stuff = whichOf(what, k => has.has(k))
  if (stuff && has.has(stuff.what)) return is(`stuff: ${stuff.what}`)
  const made = namesIn(what).find(o => o.first)?.what
  return made ? is(`can make: ${made}`) : stuff ? is(`not at his place: ${stuff.what}`, false) : is('unknown', false)
}

const pc = (k: number, n: number) => `${k} of ${n} (${n ? Math.round((100 * k) / n) : '?'} %, ${range(k, n).map(v => Math.round(100 * v)).join(' to ')})`
/** The marks of the design, chosen before anybody asked. */
export function tell(rows: readonly Row[], moments: readonly Evening[], s: State, v: number): string {
  const was = rows.filter(r => r.arm === 'as it was'), now = rows.filter(r => r.arm === 'with the field' && r.v === v), by = new Map(moments.map(m => [m.id, m])), slept = now.filter(sleepIn), before = was.filter(sleepIn)
  const some = slept.filter(r => piecesIn(r).length), all = slept.flatMap(r => piecesIn(r).map(p => ({ r, p, is: reads(p, by.get(r.id)!, s) }))), fine = all.filter(o => o.is.known && o.is.place), days = new Set(some.map(r => r.day)), kinds = new Set(fine.map(o => o.is.as)), words = new Set(all.map(o => String(o.p.what).toLowerCase().replace(/^(the|my|an?) /, '')))
  const copy = (p: Piece) => /\bsticks?\b/i.test(String(p.what)) && p.where === 'outside by the right wall'
  const job = (r: Row) => oneJob((sleepIn(r)!.input as Record<string, unknown>).tomorrow) !== undefined, acts = (r: Row) => beforeIn('sleep', sleepIn(r)!.input).acts.length > 0
  const share = (l: readonly Row[], is: (r: Row) => boolean) => (l.length ? l.filter(is).length / l.length : 0), keeps = (b: number, a: number) => b - a >= -0.1 - 1e-9, mark = (ok: boolean) => (ok ? 'PASS' : 'FAIL')
  const own = all.filter(o => !copy(o.p)), two = (is: (r: Row) => boolean) => `${pc(before.filter(is).length, before.length)} -> ${pc(slept.filter(is).length, slept.length)}`
  return [
    `Answers: ${was.length} as it was, ${now.length} with the field (version ${v}), ${new Set(now.map(r => r.id)).size} moments on ${new Set(now.map(r => r.day)).size} evenings.`,
    `1  ${mark(share(slept, r => piecesIn(r).length > 0) >= 0.6 && days.size > 2)}  sleeps with a piece: ${pc(some.length, slept.length)}, on ${days.size} evenings (${[...days].sort().join(', ')})`,
    `2  ${mark(all.length > 0 && fine.length / all.length >= 0.8)}  pieces that the world can read: ${pc(fine.length, all.length)}. True place: ${all.filter(o => o.is.place).length}. Known, or a kind of stuff that is not there now: ${all.filter(o => o.is.place && (o.is.known || o.is.as !== 'unknown')).length}`,
    `3  ${mark(kinds.size >= 4)}  different what: ${kinds.size} as the world reads them, ${words.size} by his words`,
    `4a ${mark(keeps(share(now, r => !!sleepIn(r)), share(was, r => !!sleepIn(r))))}  sleep chosen: ${pc(before.length, was.length)} -> ${pc(slept.length, now.length)}`,
    `4b ${mark(keeps(share(slept, job), share(before, job)))}  tomorrow filled: ${two(job)}`,
    `4c ${mark(keeps(share(slept, acts), share(before, acts)))}  before filled: ${two(acts)}`, '',
    `Does not decide. Pieces that only say the told line again (sticks, outside by the right wall): ${all.length - own.length} of ${all.length}. Sleeps with another piece: ${pc(slept.filter(r => piecesIn(r).some(p => !copy(p))).length, slept.length)}. Of these pieces readable: ${pc(own.filter(o => o.is.known && o.is.place).length, own.length)}, different: ${new Set(own.filter(o => o.is.known && o.is.place).map(o => o.is.as)).size}.`,
    `Tokens of an answer: ${Math.round(was.reduce((n, r) => n + r.usage.output_tokens, 0) / (was.length || 1))} -> ${Math.round(now.reduce((n, r) => n + r.usage.output_tokens, 0) / (now.length || 1))}. Other first acts: ${[was, now].map(l => JSON.stringify(Object.fromEntries([...Map.groupBy(l.filter(r => !sleepIn(r)), r => r.content.find(b => b.type === 'tool_use')?.name ?? 'no act')].map(([k, a]) => [k, a.length])))).join(' -> ')}`, '',
    ...all.map(o => `${o.is.known && o.is.place ? ' ' : '!'} #${o.r.id} day ${o.r.day}: ${JSON.stringify(o.p)}   ${o.is.as}`),
  ].join('\n')
}

if (import.meta.main) {
  const fail = (why: string): never => { console.error(why); process.exit(1) }
  const given_ = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)] }))
  if (!given_.raw || !given_.life || !given_.out || Object.keys(given_).some(k => !['raw', 'life', 'out', 'ask', 'tell', 'first', 'seed', 'v'].includes(k))) fail('Use: node tools/place-probe.ts raw=<folder> life=<folder> out=<folder> [ask=yes] [tell=yes] [first=moments] [seed=1] [v=1]. Without ask=yes it sends nothing.')
  const out = resolve(given_.out!), v = Number(given_.v ?? 2), line = v !== 3, seed = Number(given_.seed ?? 1), root = realpathSync(join(import.meta.dirname, '..'))
  mkdirSync(out, { recursive: true }); if ((realpathSync(out) + sep).startsWith(root + sep)) fail('out must not be in this repository.')
  const { kit, state, same } = kitOf(given_.life!), all = eveningsOf(given_.raw!, given_.life!), { moments, pool, late } = pick(all, seed), file = join(out, 'answers.jsonl'), rows = () => (existsSync(file) ? lines<Row>(readFileSync(file, 'utf8')) : [])
  if (given_.tell) { console.log(tell(rows(), moments, state, v)); process.exit(0) }
  const log = new Map(readdirSync(given_.raw!).filter(f => /\.jsonl(\.gz)?$/.test(f)).flatMap(f => { const d = readFileSync(join(given_.raw!, f)); return lines<Raw>((f.endsWith('.gz') ? gunzipSync(d) : d).toString('utf8')) }).map(r => [r.id, r.sent as Sent])), wrong = moments.flatMap(m => faults(m, kit, log.get(m.id), line).map(f => `#${m.id}: ${f}`))
  console.log(`${late} sleeps after ${DUSK}:00 on days ${FROM} to ${TO}, ${pool} with a roof on the house, ${moments.length} chosen: ${[...Map.groupBy(moments, m => m.day)].sort((a, b) => a[0] - b[0]).map(([d, l]) => `day ${d}: ${l.map(m => m.id).sort().join(' ')}`).join('; ')}`)
  console.log(`Tools like his last real ones: ${same.tools}. First text, without the rules: ${same.system}. Requests that are wrong: ${wrong.join('; ') || 'none'}`)
  const till = new Till(MOST, join(out, 'spent.jsonl')), done = new Set(rows().map(r => `${r.arm === 'as it was' ? 1 : r.v} ${r.id} ${r.arm} ${r.turn}`)), few = given_.first ? moments.slice(0, Number(given_.first)) : moments
  const roll = dice(seed + 1), chains = few.flatMap(m => ARMS.map(arm => ({ m, arm, k: roll(), turns: Array.from({ length: TWICE }, (_, i) => i + 1).filter(t => !done.has(`${arm === 'as it was' ? 1 : v} ${m.id} ${arm} ${t}`)) }))).filter(c => c.turns.length).sort((a, b) => a.k - b.k)
  const calls = chains.reduce((n, c) => n + c.turns.length, 0), worst = chains.reduce((n, c) => n + c.turns.length * top(requestOf(c.m, c.arm, kit, line)), 0), usual = chains.reduce((n, c) => { const size = Math.round(sizeOf(requestOf(c.m, c.arm, kit, line)) * 1.35); return n + priceOf(MODEL, { input_tokens: 0, cache_creation_input_tokens: size, cache_read_input_tokens: size * (c.turns.length - 1), output_tokens: 400 * c.turns.length } as Anthropic.Usage) }, 0)
  console.log(`${calls} calls: about $${usual.toFixed(3)}, the dearest that could be $${worst.toFixed(2)}. Spent before: $${till.spent.toFixed(4)} of $${MOST}. No call goes out that could pass the limit.`)
  if (!given_.ask) { const a = requestOf(moments[0]!, 'with the field', kit, line); console.log(`\nNothing was sent. The last text of #${moments[0]!.id}:\n${textOf(a.messages.at(-1)!)}\n\n${JSON.stringify((a.tools as Anthropic.Tool[]).find(t => t.name === 'sleep'), null, 1)}`); process.exit(0) }
  if (v !== 2 && v !== 3) fail('The list of version 1 is gone. Its answers can only be told again.')
  if (wrong.length || !same.tools || !same.system) fail('The requests are not right, so nothing was sent.')
  if (!process.env.ANTHROPIC_API_KEY) fail('There is no key (ANTHROPIC_API_KEY).')
  const real: Client = new Anthropic(CONTACT); let row = 0
  const work = async () => { for (let c = chains.shift(); c; c = chains.shift()) for (const turn of c.turns) {
    if (till.out || row >= 3) return
    try {
      const was = till.client(real, { pair: c.m.id, arm: c.arm === 'as it was' ? 'without' : 'with' }), r = await was.messages.create(requestOf(c.m, c.arm, kit, line)); row = 0
      appendFileSync(file, JSON.stringify({ v: c.arm === 'as it was' ? 1 : v, id: c.m.id, day: c.m.day, arm: c.arm, turn, stop: r.stop_reason, usage: r.usage, usd: priceOf(MODEL, r.usage), content: r.content } satisfies Row) + '\n')
    } catch (e) { row++; console.error(`#${c.m.id} ${c.arm}: ${(e as Error).message.slice(0, 300)}`) }
  } }
  await Promise.all(Array.from({ length: TOGETHER }, work))
  console.log(`\nSpent in all runs: $${till.spent.toFixed(4)}, ${till.asked} calls, ${till.lost} lost.${till.out ? ' The limit stopped it.' : ''}\n\n${tell(rows(), moments, state, v)}`)
  for (const m of few) { const r = rows().find(r => r.id === m.id && r.arm === 'as it was'); if (r && few.length < 5) console.log(`#${m.id}: ${m.tokens} tokens in the real request, ${r.usage.input_tokens + (r.usage.cache_creation_input_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0)} here`) }
}
