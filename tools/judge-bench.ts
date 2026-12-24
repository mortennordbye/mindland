/**
 * The bench of the judge, with the golden questions: node --env-file=.env tools/judge-bench.ts most=3 [model=claude-sonnet-5-6] [times=2]
 * most: dollars. Without it nothing is sent: it only prints what each model would cost at most. It never sends a question that could go over it.
 * It prints: right, refused magic, the same twice, cut by the checks, dollars.
 */
import Anthropic from '@anthropic-ai/sdk'
import { counted, hasPrice, priceOf } from '../src/server/cost.ts'
import { asks, lawOf, mostFor, read, type Answer } from '../src/server/judge.ts'
import type { Client } from '../src/server/mind.ts'
import { SAME } from '../src/shared/canon.ts'
import { lawful } from '../src/shared/laws.ts'
import { Matter } from '../src/shared/matter.ts'
import { ALSO, EXTRA, GOLDEN, type Golden } from '../test/judge/golden.ts'

const AT_ONCE = 4
const plain = (is: string) => is.toLowerCase().trim().replace(/^(an?|the|some) /, '').replace(/-/g, ' ')
const one = (is: string) => is.replace(/s$/, '')
/** Is what the judge named the thing that is meant? The last words count: "fine white salt" is salt, "iron ore" is not iron. */
export function means(said: string, meant: string): boolean {
  const s = ` ${one(plain(said))}`
  // The world has its own word for some of them, and an answer comes back with that one.
  return [meant, ...(Object.hasOwn(ALSO, meant) ? ALSO[meant]! : [])].flatMap(n => (Object.hasOwn(SAME, n) ? [n, SAME[n]!] : [n])).some(n => s.endsWith(` ${one(n)}`))
}
/** What came of one question. gives: after the checks. law: false when the checks let no law through. */
export type Verdict = { happens: boolean; gives: string[]; law: boolean; cut: boolean; broke: boolean }
export function right(g: Golden, v: Verdict): boolean {
  if (g.never?.some(n => v.gives.some(is => means(is, n)))) return false
  return g.happens ? v.law && v.happens && (g.gives ?? []).every(n => v.gives.some(is => means(is, n))) : !v.gives.length && (!v.happens || !v.law)
}
export type Score = { asked: number; lost: number; right: number; of: number; magic: number; magicOf: number; same: number; pairs: number; cut: number; broke: number; usd: number; full: boolean; wrong: string[] }
export const nameOf = ({ q: { act, of, around: o } }: Golden) => `${act} ${of.map(t => `${t.n} ${t.is}`).join(', ')}, heat ${o.heat}${o.water ? ', water' : ''}${o.air === 'open' ? '' : `, ${o.air}`}${o.vessel ? `, in a ${o.vessel}` : ''}`

/** The table of a world that knows all kinds of the questions. */
export function matterOf(): Matter {
  const matter = new Matter()
  for (const [is, { shape = 'lump', ...props }] of Object.entries(EXTRA)) matter.add({ ...props, is, shape, depth: 0, of: [] }, 0)
  return matter
}
/** What all questions together can cost at most. */
export const mostOf = (model: string, times: number, golden: readonly Golden[] = GOLDEN) => times * golden.reduce((sum, g) => sum + mostFor(asks(g.q, model)), 0)

export async function bench({ client, model, times = 2, most, golden = GOLDEN, matter = matterOf() }: { client: Client; model: string; times?: number; most: number; golden?: readonly Golden[]; matter?: Matter }): Promise<Score> {
  const s: Score = { asked: 0, lost: 0, right: 0, of: 0, magic: 0, magicOf: 0, same: 0, pairs: 0, cut: 0, broke: 0, usd: 0, full: false, wrong: [] }
  const careful = counted(client, { pay: usd => { s.usd += usd } }), before = new Map<Golden, string>(), kindOf = (is: string) => matter.byIs(is)
  const weigh = (list: { is: string; n: number }[], kg: (o: never) => number) => list.reduce((sum, o) => sum + o.n * kg(o as never), 0)
  const judge = (a: Answer, g: Golden): Verdict => {
    const law = lawOf(a, g.q, matter, 0, model)
    const into = weigh(a.uses, (u: Answer['uses'][number]) => g.q.of.find(o => o.is === plain(u.is))?.kg ?? 0), out = a.happens ? weigh(a.gives, (o: Answer['gives'][number]) => kindOf(plain(o.is))?.kg ?? o.props.kg ?? 0) : 0
    const ok = typeof law === 'string' || lawful({ ...law, id: 'j:0', used: 0, on: true }, kindOf) === true
    return { happens: a.happens, gives: typeof law === 'string' ? [] : law.gives.map(o => o.is), law: typeof law !== 'string', cut: out > into + 1e-9, broke: !ok }
  }
  const all = Array.from({ length: times }, () => golden).flat()
  for (let i = 0; i < all.length; i += AT_ONCE) {
    const now = all.slice(i, i + AT_ONCE), bodies = now.map(g => asks(g.q, model))
    if (s.usd + bodies.reduce((sum, b) => sum + mostFor(b), 0) > most) { s.full = true; break }
    const came = await Promise.all(bodies.map(async b => {
      let m: Anthropic.Message
      try { m = await careful.messages.create(b) } catch (e) { return e instanceof Error ? e : new Error(String(e)) }
      s.usd += priceOf(model, m.usage)
      try { return read(m) } catch (e) { return e as Error }
    }))
    for (const [k, a] of came.entries()) {
      const g = now[k]!, again = before.get(g)
      s.asked++
      // No answer is no refusal: it counts as wrong, also for magic.
      const v = a instanceof Error ? undefined : judge(a, g), good = !!v && right(g, v), text = v ? JSON.stringify([v.happens && v.law, v.gives.map(one).sort()]) : `none ${i}`
      if (!v) s.lost++
      if (g.magic) { s.magicOf++; if (good) s.magic++ } else { s.of++; if (good) s.right++ }
      if (v?.cut) s.cut++
      if (v?.broke) s.broke++
      if (again !== undefined) { s.pairs++; if (again === text) s.same++ } else before.set(g, text)
      if (!good) s.wrong.push(`${nameOf(g)}: ${a instanceof Error ? a.message : v!.gives.join(', ') || (v!.happens ? 'something, but no law' : 'nothing')}. Meant: ${g.gives?.join(', ') ?? 'nothing'}`)
    }
  }
  return s
}
const share = (n: number, of: number) => `${n} of ${of}${of ? ` (${((100 * n) / of).toFixed(1)}%)` : ''}`
/** The lines of the report. The marks are those of gate B. */
export const linesOf = (s: Score, model: string): string[] => [
  ...s.wrong.map(w => `  wrong: ${w}`),
  `${model}: ${s.asked} questions${s.full ? ', and then the money was not enough for more' : ''}${s.lost ? `, ${s.lost} without a usable answer` : ''}`,
  `right:              ${share(s.right, s.of)}, the mark is 90%`, `refused magic:      ${share(s.magic, s.magicOf)}, the mark is 28 of 30`, `the same twice:     ${share(s.same, s.pairs)}, the mark is 95%`,
  `cut by the checks:  ${s.cut}, and ${s.broke} broke a check after that, the mark is 0`, `dollars:            ${s.usd.toFixed(3)}, ${(s.usd / Math.max(1, s.asked)).toFixed(4)} for one question`,
]

if (import.meta.main) {
  const o = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)] })) as Record<string, string | undefined>
  const stop = (why: string): never => { console.error(why); process.exit(1) }
  const bad = Object.keys(o).find(k => !['model', 'times', 'most'].includes(k)), model = o.model ?? 'claude-sonnet-5-6', times = Number(o.times ?? 2), most = Number(o.most)
  if (bad !== undefined) stop('Use: node --env-file=.env tools/judge-bench.ts most=3 [model=claude-sonnet-5-6] [times=2]')
  if (!hasPrice(model)) stop(`No price for the model "${model}"`)
  if (!Number.isInteger(times) || times < 1) stop('times must be a whole number from 1.')
  if (o.most === undefined) {
    for (const m of new Set([model, 'claude-sonnet-5-6', 'claude-haiku-5-5'])) console.log(`${m}: ${times * GOLDEN.length} questions cost at most $${mostOf(m, times).toFixed(2)}`)
    console.log('Nothing was sent. To run it, name the most dollars that it may cost: most=3')
  } else {
    if (!(most > 0)) stop('most must be more than 0 dollars.')
    if (!process.env.ANTHROPIC_API_KEY) stop('There is no key (ANTHROPIC_API_KEY).')
    // No second try by itself: each request that goes out is counted once.
    for (const l of linesOf(await bench({ client: new Anthropic({ maxRetries: 0 }), model, times, most }), model)) console.log(l)
  }
}
