/** node tools/night-place.ts raw=<folder with his raw log> life=<copy of his data folder> past=<copy of its folder "past"> out=<folder>   finds his nights, checks the requests and says what they could cost. It sends nothing
 *  node --env-file-if-exists=.env tools/night-place.ts raw=... life=... past=... out=... ask=yes   asks, in batches at half the price. The same words again go on where it stopped
 *  node tools/night-place.ts raw=... life=... past=... out=... tell=yes   the table again
 *  The probe of "order": when the night tells him how his place is, and has a place for how he wants it, does he say it, and does the rest of the night stay as good?
 *  The same real night, once as it was and once with the block and the field. Then, as long as the money is enough, a second time with the field. His real answer of that night is in the log: it is told too, and decides nothing.
 *  A night without the true state of his world in the record, or whose state does not give the same words as the log, stays out. It never spends more than MOST for all runs into one folder together, with what other probes spent there. His data are only read, and out must be outside of this repository. */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import Anthropic from '@anthropic-ai/sdk'
import { called } from '../src/server/begun.ts'
import { priceOf, sizeOf } from '../src/server/cost.ts'
import { formFor, liesOf } from '../src/server/dreams.ts'
import type { Raw, Step } from '../src/server/journal.ts'
import { KNOWS_TONGUE, knowsNow } from '../src/server/knows.ts'
import { LONG_ANSWER } from '../src/server/long.ts'
import { CONTACT, EACH_BEGINS, FACTS, ROWS, RULES, VOICE } from '../src/server/mind.ts'
import { houseOf, MY_PLACE, NOW_HERE, placeNow, WHERE } from '../src/server/place.ts'
import { dayNumber, dayOf } from '../src/shared/clock.ts'
import { namesIn, parse, whichOf } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { learn, type Kinds } from '../src/shared/kinds.ts'
import { homesOf, type Heap } from '../src/shared/made.ts'
import { called as calledOf } from '../src/shared/names.ts'
import { indexAt, replay, type Line } from '../src/shared/past.ts'
import type { State } from '../src/shared/state.ts'
import type { Grade, WiseShown } from '../src/shared/wise.ts'
import { top } from './bet-a2.ts'
import { dice, range } from './probe.ts'

/** The switches of his real life, as they were on these nights. */
export const LIVE = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout,sense,wise,pets,birch,turns,interest,home,better,stone,restless,cup,voice,rows,quiet,knack,between,idle,evening,stirs'
export const MOST = 0.95, HALF = 0.5 // dollars. HALF: what an answer in a batch costs of its price
const MODEL = 'claude-sonnet-5-6'
export const ARMS = ['as it was', 'with the field'] as const
export type Arm = (typeof ARMS)[number]
export type Dream = { dream: string; wishes?: { number: number; wish: string; is: string; steps?: { step: string; done: boolean }[] }[]; for_the_day?: string[]; change?: { wish?: string; steps?: string[] }; my_place?: { what?: unknown; where?: unknown }[] }
export type Night = { id: number; at: number; day: number; words: string; real: Dream; grade: Grade; rules: string[]; state: State }
type Kept = { state: State; kinds?: Kinds; next?: { wise?: WiseShown } }

const lines = <T>(data: string): T[] => data.split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] } }) // the last line can be cut
const open = (file: string) => { const d = readFileSync(file); return (file.endsWith('.gz') ? gunzipSync(d) : d).toString('utf8') }

/** His nights with a dream and a house, each with the state of his world from just before, and what stays out and why. */
export function nightsOf(raw: string, life: string, past: string): { nights: Night[]; out: string[] } {
  const { born } = JSON.parse(readFileSync(join(life, 'world.json'), 'utf8')) as State, out: string[] = [], nights: Night[] = []
  const raws = new Map(readdirSync(raw).filter(f => /^[\d-]{10}\.jsonl(\.gz)?$/.test(f)).flatMap(f => lines<Raw>(open(join(raw, f)))).map(r => [r.id, r]))
  for (const j of lines<Step>(readFileSync(join(life, 'journal.jsonl'), 'utf8')).filter(j => j.kind === 'dream')) {
    const r = raws.get(j.id), words = (r?.sent as unknown[] | undefined)?.[0], day = dayNumber(born, j.at), no = (why: string) => { out.push(`#${j.id} day ${day}: ${why}`) }
    const file = ['.jsonl', '.jsonl.gz'].map(e => join(past, `${dayOf(j.at)}${e}`)).find(existsSync), all = file ? replay<Kept>(lines<Line<Kept>>(open(file))) : [], v = all[indexAt(all, j.at)]?.v
    if (!v) { no('no record of his world'); continue }
    learn(v.kinds)
    if (!houseOf(v.state)) continue
    if (typeof words !== 'string') { no('not in the log'); continue }
    if (!liesOf(v.state).every(l => words.includes(l))) { no('the record and the log do not say the same'); continue }
    nights.push({ id: j.id, at: j.at, day, words, real: r!.answer as unknown as Dream, grade: v.next?.wise?.grade ?? 0, rules: v.next?.wise?.rules.map(o => o.words) ?? [], state: v.state })
  }
  return { nights, out }
}
/** The block stands where the dream puts it: after how it is with him and his home, before what he has begun and what lies where. */
export function withPlace(words: string, place: readonly string[]): string {
  const all = words.split('\n\n'), to = all.findIndex(p => /^(What you have begun:|What lies where)/.test(p))
  return [...all.slice(0, to), `${NOW_HERE}\n${place.join('\n')}`, ...all.slice(to)].join('\n\n')
}
/** As the first try of a dream asks it, see Dreams.dream. What the form can hold follows from what the real night was told. */
export function requestOf(n: Night, arm: Arm, name: string): Anthropic.MessageCreateParamsNonStreaming {
  const has = (t: string) => n.words.includes(`\n\n${t}\n`), field = arm === 'with the field'
  const schema = formFor({ needs: true, turns: true, wise: { tallies: has('What your days have shown:'), grade: n.grade, seeds: has('What you wonder about:') || has('What held you more than once:'), bothers: has('What bothers you, because it comes again:'), away: [...n.words.matchAll(/^(.+) is not here now\.$/gm)].map(o => o[1]!) }, place: field })
  return {
    model: MODEL, max_tokens: LONG_ANSWER, system: `Your name is ${name}. You can do whatever you want.${knowsNow(FACTS)}${KNOWS_TONGUE}${ROWS}${EACH_BEGINS}\n\n${VOICE}${n.rules.length ? `\n\n${RULES}\n${n.rules.join('\n')}` : ''}`,
    thinking: { type: 'adaptive', display: 'summarized' }, output_config: { effort: 'high', format: { type: 'json_schema', schema } }, messages: [{ role: 'user', content: field ? withPlace(n.words, placeNow(n.state)) : n.words }],
  }
}
/** What is not right in the two requests. Empty: they are the same but for the block and the field, and the first one has the words of the log and room for all that he answered then. */
export function faults(n: Night, name: string): string[] {
  const a = structuredClone(requestOf(n, 'as it was', name)), b = structuredClone(requestOf(n, 'with the field', name)), out: string[] = [], form = (p: typeof a) => p.output_config!.format!.schema as { required: string[]; properties: Record<string, unknown> }
  const extra = Object.keys(n.real).filter(k => !form(a).properties[k]), block = `${NOW_HERE}\n${placeNow(n.state).join('\n')}\n\n`, said = b.messages[0]!.content as string
  if (extra.length) out.push(`no room for ${extra.join(', ')}`)
  if (a.messages[0]!.content !== n.words || said.split(block).length !== 2 || said.replace(block, '') !== n.words) out.push('the words are not those of the log')
  if (/\d/.test(block)) out.push('a number in the block')
  if (!form(b).properties[MY_PLACE]) out.push('no field')
  delete form(b).properties[MY_PLACE]; form(b).required = form(b).required.filter(k => k !== MY_PLACE); b.messages = a.messages
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push('more than the field is not the same')
  return out
}

export type Row = { night: number; day: number; arm: Arm; turn: number; stop: string | null; usd: number; usage?: Anthropic.Usage; content: Anthropic.ContentBlock[] }
type Piece = { what?: unknown; where?: unknown }
/** The answer as the dream reads it. None: it ended in another way, or it is no whole answer. */
export function dreamIn(r: Row): Dream | undefined {
  if (r.stop !== 'end_turn') return
  try { const d = JSON.parse(r.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as Dream; return typeof d.dream === 'string' && Array.isArray(d.wishes) ? d : undefined } catch { return }
}
export const piecesIn = (d: Dream | undefined): Piece[] => (Array.isArray(d?.my_place) ? d.my_place.filter(p => typeof p?.what === 'string' && p.what.trim()) : [])
/** What the world can take his word for: a thing of his, something that he can make, or stuff that he has at his place. Judged with the same functions that his acts use. */
export function reads(p: Piece, s: State, told: string): { as: string; known: boolean; place: boolean } {
  const what = String(p.what ?? '').trim(), place = (WHERE as readonly unknown[]).includes(p.where), is = (as: string, known = true) => ({ as, known, place })
  const homes = homesOf(s.built).flatMap(h => [h.kind as string, ...h.parts.flatMap(p => p.home ?? [])]), names = [...new Set([...s.built.filter(b => !b.held).flatMap(b => [called(b), b.name, b.what]), ...homes, ...s.items.filter(i => told.includes(i.name)).map(i => i.name)])], spaced = ` ${what.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()} `
  const thing = calledOf(names.map(name => ({ name })), what, () => 0)?.name ?? names.filter(n => spaced.includes(` ${n.toLowerCase()} `)).sort((a, b) => b.length - a.length)[0] // as #things() in trying.ts: his words hold the whole name
  if (thing) return is(`thing: ${thing}`)
  const home = houseOf(s), near = (h: Heap) => !!home && Math.hypot(h.x - home.x, h.z - home.z) < 9, has = new Set([...s.heaps.filter(near).flatMap(h => Object.keys(h.has)), ...Object.keys(s.carry), ...placeNow(s).flatMap(l => l.replace(/^[^:]+:/, '').split(/[,.]| and /)).flatMap(t => parse(t)?.what ?? [])])
  const stuff = whichOf(what, k => has.has(k))
  if (stuff && has.has(stuff.what)) return is(`stuff: ${stuff.what}`)
  const made = namesIn(what).find(o => o.first)?.what
  return made ? is(`can make: ${made}`) : stuff ? is(`not at his place: ${stuff.what}`, false) : is('unknown', false)
}
/** It is the work on his roof again, and no picture of his place. */
const ROOF = /\b(roof|thatch|beams?|poles?|props?|ropes?|reeds?|logs?|ladder)\b/i
/** Words of a wish or of the list for the day that speak of where things are at his place. */
const OF_PLACE = /\b(walls?|inside|indoors|doorway|door|corner|behind the house|by the fire|belongs?|tidy|sort(ed)?|stack(ed)?|out of the way|off the floor|clear(ed)?)\b/i

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
const pc = (k: number, n: number) => `${k} of ${n} (${n ? Math.round((100 * k) / n) : '?'} %, ${range(k, n).map(v => Math.round(100 * v)).join(' to ')})`
/** The marks, chosen before anybody asked. In the fourth, what a night is worth is the mean of its answers, so a night that was asked twice does not count twice. */
export function tell(rows: readonly Row[], nights: readonly Night[]): string {
  const by = new Map(nights.map(n => [n.id, n])), was = rows.filter(r => r.arm === 'as it was'), now = rows.filter(r => r.arm === 'with the field'), log = nights.map(n => ({ night: n.id, day: n.day, arm: 'as it was', turn: 0, stop: 'end_turn', usd: 0, content: [{ type: 'text', text: JSON.stringify(n.real) }] }) as unknown as Row)
  const some = now.filter(r => piecesIn(dreamIn(r)).length), from = new Set(some.map(r => r.night)), all = now.flatMap(r => piecesIn(dreamIn(r)).map(p => ({ r, p, is: reads(p, by.get(r.night)!.state, by.get(r.night)!.words) }))), fine = all.filter(o => o.is.known && o.is.place), kinds = new Set(fine.map(o => o.is.as)), roof = all.filter(o => ROOF.test(String(o.p.what)))
  const each = (l: readonly Row[], of: (d?: Dream) => number) => mean([...Map.groupBy(l, r => r.night).values()].map(a => mean(a.map(r => of(dreamIn(r))))))
  const ones = (d?: Dream) => (d?.wishes ?? []).filter(w => w.is === 'new' || w.is === 'changed'), steps = (d?: Dream) => (d?.wishes ?? []).reduce((n, w) => n + (w.steps?.length ?? 0), 0), list = (d?: Dream) => Number((d?.for_the_day ?? []).some(t => t.trim())), mark = (ok: boolean) => (ok ? 'PASS' : 'FAIL')
  const row = (n: string, what: string, of: (d?: Dream) => number, share: boolean) => { const a = each(was, of), b = each(now, of), say = (v: number) => (share ? `${Math.round(100 * v)} %` : v.toFixed(2)); return `${n} ${mark(share ? b - a >= -0.1 - 1e-9 : b >= 0.9 * a - 1e-9)}  ${what}: ${say(a)} -> ${say(b)}   (his real nights: ${say(each(log, of))})` }
  const inDay = (d?: Dream) => (d?.for_the_day ?? []).some(t => OF_PLACE.test(t)), inWish = (d?: Dream) => [...ones(d).flatMap(w => [w.wish, ...(w.steps ?? []).filter(s => !s.done).map(s => s.step)]), d?.change?.wish ?? '', ...(d?.change?.steps ?? [])].some(t => OF_PLACE.test(t)), three = (is: (d?: Dream) => boolean) => [was, now, log].map(l => `${l.filter(r => is(dreamIn(r))).length} of ${l.length}`)
  const set = (r: Row, where: boolean) => new Set(all.filter(o => o.r === r).map(o => (where ? `${o.is.as} ${String(o.p.where)}` : o.is.as))), same = (a: Row, b: Row, w: boolean) => { const x = set(a, w), y = set(b, w), u = new Set([...x, ...y]); return u.size ? [...x].filter(v => y.has(v)).length / u.size : 0 }
  const first = now.filter(r => r.turn === 1).sort((a, b) => a.night - b.night), next = first.slice(1).map((r, i) => [first[i]!, r] as const), twice = now.filter(r => r.turn === 2).flatMap(r => first.filter(o => o.night === r.night).map(o => [o, r] as const)), pairs = (l: (readonly [Row, Row])[]) => [false, true].map(w => `${Math.round(100 * mean(l.map(([a, b]) => same(a, b, w))))} %`).join(', with the same place ')
  const there = new Set(all.filter(o => placeNow(by.get(o.r.night)!.state).some(l => l.toLowerCase().startsWith(`${String(o.p.where)}:`) && l.toLowerCase().includes(String(o.p.what).toLowerCase().replace(/^(the|my|an?) /, '')))))
  return [
    `Answers: ${was.length} as it was, ${now.length} with the field, ${new Set(now.map(r => r.night)).size} nights.`,
    `1  ${mark(now.length > 0 && some.length / now.length >= 0.6 && from.size > nights.length / 2)}  answers with a piece: ${pc(some.length, now.length)}, from ${from.size} of ${nights.length} nights`,
    `2  ${mark(all.length > 0 && fine.length / all.length >= 0.8)}  pieces that the world can read: ${pc(fine.length, all.length)}. True place: ${all.filter(o => o.is.place).length}`,
    `3  ${mark(kinds.size >= 4 && roof.length <= all.length / 2)}  different what: ${kinds.size}. About the work on the roof: ${roof.length} of ${all.length}`,
    row('4a', 'wishes new or changed', d => ones(d).length, false), row('4b', 'steps', steps, false), row('4c', 'something for the day', list, true), row('4d', 'whole answers', d => Number(!!d), true), '',
    `Does not decide. As it was -> with the field (his real nights). Where things are, in the list for the day: ${three(inDay).map((t, i) => (i === 2 ? ` (${t})` : i ? ` -> ${t}` : t)).join('')}. In a wish, a step or a change: ${three(inWish).map((t, i) => (i === 2 ? ` (${t})` : i ? ` -> ${t}` : t)).join('')}`,
    `The same things as in the night before: ${pairs(next)}. In a second answer for the same night: ${pairs(twice)}, ${twice.length} nights`, `Pieces that say where it is already: ${there.size} of ${all.length}. Answers with more than three: ${now.filter(r => piecesIn(dreamIn(r)).length > 3).length}`,
    `Tokens of an answer: ${[was, now].map(l => Math.round(mean(l.map(r => r.usage?.output_tokens ?? 0)))).join(' -> ')}`, '',
    ...[...all].sort((a, b) => a.r.night - b.r.night || a.r.turn - b.r.turn).map(o => `${o.is.known && o.is.place ? ' ' : '!'} #${o.r.night} day ${o.r.day}, answer ${o.r.turn}: ${JSON.stringify(o.p)}   ${o.is.as}${there.has(o) ? '   (is there)' : ''}`),
  ].join('\n')
}

export type Ask = { night: number; arm: Arm; turn: number }
export const keyOf = (a: Ask) => `${a.night}-${a.arm === 'as it was' ? 'was' : 'field'}-${a.turn}`
/** Both ways for each night first, in an order by chance, then a second time with the field. */
export function asksOf(nights: readonly Night[], seed: number): Ask[] {
  const roll = dice(seed), mix = <T>(a: T[]) => a.map(v => ({ v, k: roll() })).sort((a, b) => a.k - b.k).map(o => o.v)
  return [...mix(nights.flatMap(n => ARMS.map(arm => ({ night: n.id, arm, turn: 1 })))), ...mix(nights.map(n => ({ night: n.id, arm: 'with the field' as const, turn: 2 })))]
}
/** As many of them, in their order, as fit under the limit when each one is the dearest that it could be. */
export function fits<T>(asks: readonly T[], spent: number, most: (a: T) => number, limit = MOST): T[] {
  const go: T[] = []; let may = spent
  for (const a of asks) { if (may + most(a) > limit) break; may += most(a); go.push(a) }
  return go
}

if (import.meta.main) {
  const fail = (why: string): never => { console.error(why); process.exit(1) }
  const given = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)] }))
  if (!given.raw || !given.life || !given.past || !given.out || Object.keys(given).some(k => !['raw', 'life', 'past', 'out', 'ask', 'tell'].includes(k))) fail('Use: node tools/night-place.ts raw=<folder> life=<folder> past=<folder> out=<folder> [ask=yes] [tell=yes]. Without ask=yes it sends nothing.')
  const out = resolve(given.out!), root = realpathSync(join(import.meta.dirname, '..')); mkdirSync(out, { recursive: true })
  if ((realpathSync(out) + sep).startsWith(root + sep)) fail('out must not be in this repository.')
  setGrow(growsIn(`${LIVE},order`))
  const { name } = JSON.parse(readFileSync(join(given.life!, 'world.json'), 'utf8')) as State, { nights, out: left } = nightsOf(given.raw!, given.life!, given.past!), file = join(out, 'nights.jsonl'), bill = join(out, 'spent.jsonl'), ids = join(out, 'batches.json')
  // A line of the bill that cannot be read stops all: then nobody knows what was spent.
  const rows = () => (existsSync(file) ? lines<Row>(readFileSync(file, 'utf8')) : []), spent = () => (existsSync(bill) ? readFileSync(bill, 'utf8').split('\n').filter(Boolean).reduce((n, l) => n + (JSON.parse(l) as { usd: number }).usd, 0) : 0)
  if (given.tell) { console.log(tell(rows(), nights)); process.exit(0) }
  const by = new Map(nights.map(n => [n.id, n])), paramsOf = (a: Ask) => requestOf(by.get(a.night)!, a.arm, name!), most = (a: Ask) => HALF * top(paramsOf(a)), wrong = nights.flatMap(n => faults(n, name!).map(f => `#${n.id}: ${f}`)), all = asksOf(nights, 1)
  const bare = (t: unknown) => String(t).split(`\n\n${RULES}`)[0], sameFirst = bare((JSON.parse(readFileSync(join(given.life!, 'talk.json'), 'utf8')) as { system: string }).system) === bare(paramsOf(all[0]!).system)
  console.log(`${nights.length} nights with a house: ${nights.map(n => `#${n.id} day ${n.day} (grade ${n.grade}, ${n.rules.length} rules)`).join(', ')}\nLeft out: ${left.join('; ') || 'none'}\nFirst text like his last real one, without the rules: ${sameFirst}. Requests that are wrong: ${wrong.join('; ') || 'none'}`)
  console.log(`${all.length} answers wanted, about $${mean(all.map(a => HALF * priceOf(MODEL, { input_tokens: Math.round(sizeOf(paramsOf(a)) * 1.35), output_tokens: 4200 } as Anthropic.Usage))).toFixed(3)} each. The dearest that one could be: $${Math.max(...all.map(most)).toFixed(3)}, and all of them $${all.reduce((n, a) => n + most(a), 0).toFixed(2)}. Spent before: $${spent().toFixed(4)} of $${MOST}. What is on its way counts as the dearest, and nothing goes out that could pass the limit.`)
  if (!given.ask) { const a = all.find(a => a.arm === 'with the field')!; console.log(`\nNothing was sent. The block of #${a.night}:\n${NOW_HERE}\n${placeNow(by.get(a.night)!.state).join('\n')}\n\n${JSON.stringify((paramsOf(a).output_config!.format!.schema as { properties: Record<string, unknown> }).properties[MY_PLACE], null, 1)}`); process.exit(0) }
  if (wrong.length || !sameFirst) fail('The requests are not right, so nothing was sent.')
  if (!process.env.ANTHROPIC_API_KEY) fail('There is no key (ANTHROPIC_API_KEY).')
  const api = new Anthropic(CONTACT).messages.batches
  // What goes out is on disk before it goes, so a second start never pays twice.
  type Sent = { id?: string; asks: Ask[]; done?: true }
  const sent = existsSync(ids) ? JSON.parse(readFileSync(ids, 'utf8')) as Sent[] : [], keep = () => writeFileSync(ids, JSON.stringify(sent, null, 1))
  if (sent.some(b => !b.id)) fail(`A batch in ${ids} has no number, so nobody knows if it went out. Look at it first.`)
  for (;;) {
    for (const b of sent.filter(b => !b.done)) {
      while ((await api.retrieve(b.id!)).processing_status !== 'ended') await new Promise(r => setTimeout(r, 15_000))
      const had = new Set(rows().map(keyOf))
      for await (const r of await api.results(b.id!)) {
        const a = b.asks.find(a => keyOf(a) === r.custom_id)!
        if (had.has(r.custom_id)) continue
        const m = r.result.type === 'succeeded' ? r.result.message : undefined, usd = m ? HALF * priceOf(MODEL, m.usage) : 0 // what failed costs nothing
        appendFileSync(bill, JSON.stringify({ probe: 'night', ask: r.custom_id, usd, ...(m ? { usage: m.usage, stop: m.stop_reason } : { lost: r.result.type }) }) + '\n')
        if (m) appendFileSync(file, JSON.stringify({ ...a, day: by.get(a.night)!.day, stop: m.stop_reason, usd, usage: m.usage, content: m.content } satisfies Row) + '\n')
        else console.error(`${r.custom_id}: ${JSON.stringify(r.result).slice(0, 400)}`)
      }
      b.done = true; keep(); console.log(`A batch of ${b.asks.length} is done. Spent in all: $${spent().toFixed(4)}`)
    }
    const have = new Set(rows().map(keyOf)), go = fits(all.filter(a => !have.has(keyOf(a)) && sent.filter(b => b.asks.some(o => keyOf(o) === keyOf(a))).length < 2), spent(), most)
    if (!go.length) break
    const b: Sent = { asks: go }; sent.push(b); keep()
    b.id = (await api.create({ requests: go.map(a => ({ custom_id: keyOf(a), params: paramsOf(a) })) })).id; keep(); console.log(`${go.length} are on their way.`)
  }
  console.log(`\nSpent in all runs: $${spent().toFixed(4)}\n\n${tell(rows(), nights)}`)
}
