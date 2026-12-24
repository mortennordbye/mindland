/**
 * The judge: a second model that answers one closed question, "what does nature do here?". It never hears a word of his, only the fields of the question.
 * What it says becomes a law only after the checks in code: no kilos, food or fire out of nothing, no thing out of others that do not hold it, no number outside the limits, no sentence that may not reach him.
 */
import type Anthropic from '@anthropic-ai/sdk'
import { HOLDS } from '../shared/canon.ts'
import { ACTIONS, list, STUFF } from '../shared/craft.ts'
import { mayReachHim } from '../shared/grow.ts'
import { comesOf, honest, keyOf, MOST_OF, NO_WORTH, plenty, real, sumOf, vesselOf, worthOf, type Input, type Law, type Need, type Output, type Question } from '../shared/laws.ts'
import { HUES, isName, LIMITS, SHAPES, type Heat, type Hue, type Kind, type Matter, type Prop, type ShapeBase } from '../shared/matter.ts'
import { counted, priceOf, worst, type Purse } from './cost.ts'
import { unsaved } from './keep.ts'
import type { LawBook } from './lawbook.ts'
import type { Client } from './mind.ts'

export const JUDGE_SHARE = 0.1   // of the limit of a day
export const JUDGE_MOST = 12     // questions in one day
export const JUDGE_TOKENS = 2000 // the longest answer. Its thinking counts too and cannot be switched off, and a form needs room for twice its length

/** What the judge may say about a kind, and what each number means. The weight has its own field in the form. */
const MEANS: Partial<Record<Prop, string>> = {
  long: 'long', stiff: 'stiff', bend: 'bends without breaking', sticky: 'sticks to things', burns: 'burns', tinder: 'catches a spark', sharp: 'has a cutting edge', hard: 'hard',
  tight: 'keeps water out', leafy: 'covers like leaves', flat: 'flat', soft: 'soft to lie on', heavy: 'heavy for its size', clear: 'light goes through it', shine: 'throws light back', dye: 'leaves its colour on other things',
  brittle: 'breaks and does not bend', grain: 'loose and fine, like sand', wet: 'runs, like water or oil', holdsHeat: 'a wall of it keeps a fire hot', conducts: 'electricity goes through it', pulls: 'pulls iron', springy: 'comes back when bent',
  rings: 'sounds when hit', dissolves: 'goes away in water', bites: 'eats into other things, like lye', salt: 'keeps food from going bad', glows: 'gives light by itself',
  melts: 'the heat step from which it runs', fires: 'the heat step from which it changes for ever, like clay',
  food: 'how much one piece feeds, a fish is 16', drink: 'how much one piece helps against thirst, a fruit is 6', keeps: 'hours until it is bad, only for food', risk: 'how often eating it makes ill, 0 to 1', fuel: 'hours that one piece keeps a fire alive, a stick is 0.4',
}
const PROPS = Object.keys(MEANS) as Prop[]
/** What holds where the table of the limits says nothing. */
const USUAL: Partial<Record<Prop, [number, number]>> = { kg: [0.001, 60], melts: [0, 5], fires: [0, 5], food: [0, 60], drink: [0, 60], keeps: [0, 2000], fuel: [0, 10] }
/** The most that one kilo can give, whatever went in. */
const A_KILO: Partial<Record<Prop, number>> = { food: 100, drink: 60, fuel: 10 }
const TIGHT = 0.75 // from here water stays in it
const MOST_N = 60, MOST_GIVES = 4, MOST_USES = 12, MOST_PROPS = 14, LEAST_HOURS = 0.1, MOST_HOURS = 12
/** Nobody can make these: they lie at places with a story. By their id, because their real name is another one. */
const OLD = new Set(['old knife', 'axe head'])

const RULES = `You decide what real nature does in a quiet world of forest, stones and water. One small animal with paws does one act with some things. You get the act, the things with the weight and the properties of one piece of each, and the surroundings. Say what would truly come of it on the real Earth.

Rules
- Only true physics and chemistry. No magic, no luck, no wishes, no generous guesses. When it would not work, or you are not sure that it works, happens is false.
- happens is true only when the things become another kind of stuff, or are worked or joined into another thing. Things that are only moved, piled, leaned, thrown, rolled, wetted or made warm stay what they are: then happens is false. What melts for good, dissolves in water, breaks to pieces or is ground fine does become another kind.
- When happens is false, uses and gives are empty.
- Judge only what is listed. Nothing else is there, and nobody wants anything from it. A step that needs another tool, another stuff or more heat does not happen.
- The work goes on for as long as it needs, and drying or waiting can take up to about two days. What needs weeks or years does not happen.
- There is plenty of each thing. Never answer that it is too little: say in uses how many pieces one small round of the work needs.
- uses: what is used up in one small round, in whole pieces, at most 60 of each. What is only a tool stays, and is not in uses.
- gives: at most three kinds. The weight of all pieces together is never more than the weight of what was used. Water and air add no weight. Smoke, steam and loss are weight that is gone. Food and fuel follow the same rule: what comes out never feeds more, and never burns longer, than what was used.
- is: the real name of the stuff in plain lower-case English, one to three words, without an adjective that is not needed: "leather", "wax", "beer". Use the name of a listed thing when it is that same stuff. A dried or cooked food is "dried fish" or "cooked fish".
- kg: the weight of one piece. props: only properties that truly hold, each from 0 to 1 where nothing else is said. Leave the others out.
- least and most: the lowest and the highest heat step at which the answer is the same, with all else as it is. The step of the question is always between them. Stay narrow when you are not sure.
- hours: how long one round takes with bare paws.
- sees: one or two short sentences about what the eyes, ears and nose notice, beginning with a capital letter. Letters, spaces, full stops, commas and apostrophes only. No digits. Say how it looks, never the name of a new stuff, what it is good for, or what to do.

Heat
0 cold, as the air is. 1 warm like a stone in the sun. 2 an open wood fire, about 600 to 800 degrees. 3 a fire with walls round it, about 900 to 1000. 4 a fire with walls and blown air, about 1200. 5 the same with charcoal, about 1400. Nothing here gets hotter.

Surroundings
water: it is done in water or with much water. air: "open", "closed" (almost no air gets in) or "blown" (air is pushed in). in: the vessel that it lies in.

Properties
${PROPS.map(p => `${p}: ${MEANS[p]}`).join('\n')}`

const row = (properties: Record<string, object>) => ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties })
const FORM = row({
  happens: { type: 'boolean' },
  uses: { type: 'array', items: row({ is: { type: 'string' }, n: { type: 'integer' } }) },
  gives: { type: 'array', items: row({ is: { type: 'string' }, n: { type: 'integer' }, kg: { type: 'number' }, shape: { type: 'string', enum: [...SHAPES] }, hue: { type: 'string', enum: [...HUES, 'none'] }, props: { type: 'array', items: row({ prop: { type: 'string', enum: PROPS }, value: { type: 'number' } }) } }) },
  least: { type: 'integer', enum: [0, 1, 2, 3, 4, 5] }, most: { type: 'integer', enum: [0, 1, 2, 3, 4, 5] },
  hours: { type: 'number' },
  sees: { type: 'string' },
})

/** A name of a kind, or it throws: whatever else is in that place never goes out. */
const nameOf = (is: string) => { if (typeof is !== 'string' || is.length < 2 || !isName(is)) throw new TypeError('This is not the name of a kind.'); return is }
/** A colour, by its name or by its place in the list. */
const hueOf = (v: unknown) => { const hue = typeof v === 'number' ? HUES[v] : HUES.find(h => h === v); return hue && { hue } }
const near = (v: number) => Math.round(v * 1000) / 1000

/**
 * The request. No word of his is in it: only the fields of the question, one by one, so that nothing that hangs on them goes out.
 * How many he holds and if the sun shines are not in it either: the same things get the same answer, and one try with too little closes nothing.
 * The answer is a form that the API holds to its shape. A tool that it must use would do the same, but the models of today refuse that.
 */
export function asks(q: Question, model: string): Anthropic.MessageCreateParamsNonStreaming {
  if (!(ACTIONS as readonly string[]).includes(q.act)) throw new TypeError('This is no act.')
  const { heat, water, air, vessel } = q.around
  if (![0, 1, 2, 3, 4, 5].includes(heat) || !['open', 'closed', 'blown'].includes(air)) throw new TypeError('These are no surroundings.')
  const things = q.of.map(o => ({
    is: nameOf(o.is), kg: near(Number(o.kg)),
    ...hueOf(o.props.hue),
    ...Object.fromEntries(PROPS.flatMap(p => { const v = o.props[p] as unknown; return typeof v === 'number' && Number.isFinite(v) ? [[p, near(v)]] : [] })),
  }))
  const asked = { act: q.act, things, around: { heat, water: !!water, air: heat < 2 && air === 'blown' ? 'open' : air, ...(vessel !== undefined && { in: nameOf(vessel) }) } }
  return {
    model, max_tokens: JUDGE_TOKENS, system: RULES, thinking: { type: 'adaptive' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: FORM } },
    messages: [{ role: 'user', content: JSON.stringify(asked) }],
  }
}
/** The most that one question can cost. The form goes out too, and worst() does not see it. */
export const mostFor = (body: Anthropic.MessageCreateParamsNonStreaming) => worst({ ...body, system: `${body.system}${JSON.stringify(body.output_config)}` })

/** The filled form, as the model gave it. heat: the steps at which the answer is the same. Not there: only the step of the question. */
export type Answer = { happens: boolean; heat?: [least: number, most: number]; hours: number; sees: string; uses: { is: string; n: number }[]; gives: { is: string; n: number; shape: ShapeBase; hue?: Hue; props: Partial<Record<Prop, number>> }[] }
/** Reads the form out of the answer. Throws TypeError when it is not the form. */
export function read(m: Anthropic.Message): Answer {
  const no = (what: string): never => { throw new TypeError(`The answer of the judge is not the form: ${what}`) }
  if (m?.stop_reason !== 'end_turn') no(`it ended with ${m?.stop_reason}`)
  const last = Array.isArray(m.content) ? m.content.findLast(b => b.type === 'text') : undefined
  let f: unknown
  try { f = JSON.parse(last?.text ?? '') } catch { no('no JSON') }
  const rec = (v: unknown, what: string) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : no(what))
  const all = (v: unknown, most: number, what: string) => (Array.isArray(v) && v.length <= most ? (v as unknown[]) : no(what)).map(o => rec(o, what))
  const text = (v: unknown, what: string) => (typeof v === 'string' && v.trim() ? v.trim() : no(what))
  const num = (v: unknown, what: string) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : no(what))
  const whole = (v: unknown, what: string) => (Number.isInteger(num(v, what)) ? (v as number) : no(what))
  const one = <T extends string>(v: unknown, of: readonly T[], what: string): T => of.find(o => o.toLowerCase() === String(v).toLowerCase()) ?? no(what) // Haiku can change capital letters
  const o = rec(f, 'no record')
  if (typeof o.happens !== 'boolean') no('happens')
  return {
    happens: o.happens as boolean, ...((o.least !== undefined || o.most !== undefined) && { heat: [whole(o.least, 'least'), whole(o.most, 'most')] as [number, number] }), hours: num(o.hours, 'hours'), sees: typeof o.sees === 'string' ? o.sees.trim() : no('sees'),
    uses: all(o.uses, MOST_USES, 'uses').map(u => ({ is: text(u.is, 'the name of what is used'), n: whole(u.n, 'how many are used') })),
    gives: all(o.gives, MOST_GIVES, 'gives').map(g => {
      const hue = one(g.hue, [...HUES, 'none'] as const, 'hue')
      return {
        is: text(g.is, 'the name of what comes'), n: whole(g.n, 'how many come'), shape: one(g.shape, SHAPES, 'shape'), ...(hue !== 'none' && { hue }),
        props: { ...Object.fromEntries(all(g.props, 60, 'props').map(p => [one(p.prop, PROPS, 'prop'), num(p.value, 'value')])), kg: num(g.kg, 'kg') },
      }
    }),
  }
}

const inside = (p: Prop, v: number) => { const [least, most] = LIMITS[p] ?? USUAL[p] ?? [0, 1]; return Math.min(most, Math.max(least, v)) }
/** The numbers of a new kind, each inside its limits, and no more food or fuel in it than its weight can hold. */
function propsOf(raw: Partial<Record<Prop, number>>, kg: number): Partial<Record<Prop, number>> {
  const out: Partial<Record<Prop, number>> = { kg }
  for (const p of PROPS) {
    const v = raw[p]
    if (v === undefined || Object.keys(out).length > MOST_PROPS) continue
    const step = p === 'melts' || p === 'fires', most = A_KILO[p]
    const n = inside(p, step ? Math.round(v) : Math.floor(Math.min(v, most === undefined ? Infinity : most * kg) * 100) / 100)
    if (n > 0 || (p === 'melts' && raw.wet)) out[p] = n
  }
  return out
}
/** One name for the same real thing, as the world has it already when it does. A new one is for one piece: "iron flake", not "iron flakes". */
function realName(is: string, matter: Matter): string {
  const same = real(is.toLowerCase().trim().replace(/[\s-]+/g, ' ').replace(/^(an?|the|some) /, '')), one = same.replace(/(?<![aisu])s$/, '')
  if (!isName(same) || same.length < 2) return ''
  for (const n of [same, one, `${same}s`]) { const k = matter.byIs(n) ?? matter.byIs(real(n)); if (k) return k.is }
  return one
}
/** Is it a kind whose real name he does not know? */
const secret = (is: string, matter: Matter) => { const k = matter.byIs(is); return !k || k.id.startsWith('~') }
const ADVICE = /\b(should|could|must|try|maybe|perhaps|useful|you can|you need)\b/i
const wordsIn = (t: string) => t.toLowerCase().match(/\p{L}+/gu) ?? [], oneOf = (w: string) => w.replace(/(ie|e)?s$/, m => (m === 'ies' ? 'y' : ''))
/** Words that he has himself, and plain ones for how a thing looks. They give no real name away. */
const OPEN = new Set([...Object.entries(STUFF).filter(([k]) => k[0] !== '~').flatMap(([k, s]) => [k, s.one, s.many]), ...HUES, ...SHAPES, 'with and of in the water air fire smoke steam dust powder crust skin mass heap bits crumbs juice paste mud earth dry dried wet hot cold hard soft thin thick fine small ground broken burnt boiled cooked fired set old new plain'].flatMap(wordsIn).map(oneOf))
/** Does the sentence say a real name that he has to find himself? Each word of the name counts, with any end and any sign between. */
function leaks(text: string, names: readonly string[]): boolean {
  const hidden = new Set([...names.flatMap(wordsIn), ...Object.keys(HOLDS)].map(oneOf).filter(w => w.length > 2 && !OPEN.has(w)))
  return wordsIn(text).some(w => hidden.has(oneOf(w)))
}

/** Makes a law of it, with every number inside LIMITS and with no more kilos, food and fuel than went in. A text: why it cannot be a law. sees that fails mayReachHim() is replaced by plainSees(). */
export function lawOf(a: Answer, q: Question, matter: Matter, now: number, model: string): Omit<Law, 'id' | 'used' | 'on'> | string {
  const had = new Map<string, { kg: number }>()
  for (const o of q.of) {
    const k = matter.byIs(o.is)
    if (!k) return `There is no kind "${o.is}".`
    had.set(k.is, { kg: k.kg })
  }
  if (!had.size) return 'Nothing goes in.'
  const uses = new Map<string, number>(), gives = new Map<string, Answer['gives'][number] & { kg: number; known: boolean }>()
  if (a.happens) {
    for (const u of a.uses) { const is = realName(u.is, matter); if (had.has(is) && u.n > 0) uses.set(is, Math.min(MOST_N, (uses.get(is) ?? 0) + u.n)) } // what he does not hold gives no weight
    for (const g of a.gives) {
      const is = realName(g.is, matter), k = matter.byIs(is)
      if (!is) return 'What comes of it has no plain name.'
      if (k && OLD.has(k.id)) return `Nobody can make "${is}".`
      const ok = comesOf(is, q.act, [...had.keys()], q.around.heat, i => matter.byIs(i))
      if (ok !== true) return `Not true: ${ok}.`
      const was = gives.get(is), n = Math.min(MOST_N, (was?.n ?? 0) + g.n)
      if (n > 0) gives.set(is, was ? { ...was, n } : { ...g, is, n, kg: k ? k.kg : inside('kg', g.props.kg ?? 0), known: !!k })
    }
    // What goes in and comes out again as the same was never used up.
    for (const [is, g] of gives) { const same = Math.min(g.n, uses.get(is) ?? 0); if (same) { g.n -= same; uses.set(is, uses.get(is)! - same); if (!g.n) gives.delete(is) } }
  }
  const weight = () => [...uses].reduce((sum, [is, n]) => sum + n * had.get(is)!.kg, 0), all = () => [...gives.values()].reduce((sum, g) => sum + g.n * g.kg, 0)
  if (gives.size) {
    const into = weight(), wanted = all(), least = Math.max(0.001, inside('kg', 0))
    if (!(into > 0)) return 'Something comes out of nothing.'
    if (wanted > into + 1e-9) {
      const share = into / wanted, lightest = [...gives.values()].map(g => ({ ...g, kg: g.known ? g.kg : least })).reduce((x, y) => (y.kg < x.kg ? y : x))
      for (const [is, g] of gives) {
        if (g.known) g.n = Math.floor(g.n * share)
        else { const kg = Math.floor(g.kg * share * 1000) / 1000; if (kg < least) g.n = Math.floor((g.n * g.kg * share) / least); g.kg = Math.max(kg, least) }
        if (g.n < 1) gives.delete(is)
      }
      // Not one whole piece comes of so little. So one round needs more of the same.
      if (!gives.size) {
        const times = Math.ceil(lightest.kg / into - 1e-9)
        if (Math.max(...uses.values()) * times > MOST_N) return 'Far too little goes in for one piece.'
        for (const [is, n] of uses) uses.set(is, n * times)
        gives.set(lightest.is, { ...lightest, n: 1 })
      }
    }
    // The same check as when the law is used: here it makes the numbers of the law itself true.
    const list = [...gives.values()], made = list.map(g => g.known ? {} : propsOf(g.props, g.kg)), burns = [...uses].some(([is, n]) => n && matter.byIs(is)!.burns)
    const true_ = honest(sumOf([...uses].map(([is, n]) => ({ n, worth: worthOf(matter.byIs(is)!) }))), list.map((g, i) => ({ n: g.n, fixed: g.known, worth: g.known ? worthOf(matter.byIs(g.is)!) : { ...NO_WORTH, ...worthOf(made[i]!) } })))
    for (const [i, g] of list.entries()) {
      const { n, worth } = true_[i]!, { food: _, fuel: __, ...rest } = g.props
      if (n < 1) { gives.delete(g.is); continue }
      g.n = n
      if (!g.known) { g.kg = worth.kg; g.props = { ...rest, ...(worth.food && { food: worth.food }), ...(worth.fuel && { fuel: worth.fuel }) }; if (!worth.food) { delete g.props.keeps; delete g.props.risk } if (!burns) { delete g.props.burns; delete g.props.tinder } }
    }
    if (!gives.size) return 'What goes in is not worth what comes out.'
  }
  const inputs: Input[] = [...had.keys()].map((is, i) => { const n = uses.get(is) ?? 0, as = `thing${i}`; return n ? { as, is, n } : { as, is, n: 1, stays: true } })
  const out: Output[] = [...gives.values()].map(g => (g.known ? { is: g.is, n: g.n } : { is: g.is, n: g.n, make: { props: propsOf(g.props, g.kg), shape: g.shape, ...(g.hue && { hue: g.hue }) } }))
  // The law holds where it was asked, and nowhere else.
  const { heat, water, air, vessel } = q.around, holds = vesselOf(q.around, is => matter.byIs(is)), lies = holds === undefined ? undefined : matter.byIs(holds)
  if (vessel !== undefined && !matter.byIs(vessel)) return `There is no kind "${vessel}".`
  const [low = heat, high = heat] = a.heat ?? [], fire = heat >= 2 && gives.size > 0 ? 2 : 0 // what comes of a fire never comes without one
  // A vessel like that one: as tight, and not one that burns, melts or goes to pieces where that one does not. []: it lies in nothing.
  const like: Need[] = lies ? [(lies.tight ?? 0) >= TIGHT ? { prop: 'tight', least: TIGHT } : { prop: 'tight', most: TIGHT - 0.01 }, ...(['burns', 'wet', 'dissolves', 'bites', 'melts'] as const).map(prop => ({ prop, most: lies[prop] ?? 0 }))] : []
  const names = [...had.keys(), ...gives.keys(), ...(lies ? [lies.is] : [])].filter(is => secret(is, matter)), good = mayReachHim(a.sees) && !ADVICE.test(a.sees) && !leaks(a.sees, names)
  return {
    v: 1, act: q.act, inputs, around: { heat: [Math.max(fire, Math.min(heat, low)), Math.min(5, Math.max(heat, high))] as [Heat, Heat], water, air: air === 'closed' ? ['closed'] : heat < 2 ? ['open', 'blown'] : [air], vessel: like },
    hours: Math.round(Math.min(MOST_HOURS, Math.max(LEAST_HOURS, a.hours)) * 100) / 100, gives: out, sees: good ? a.sees : plainSees(q, out, matter), source: 'judge', at: now, model,
  }
}

const LOOKS: [Prop, number, string][] = [['wet', 0.5, 'wet'], ['hard', 0.6, 'hard'], ['soft', 0.6, 'soft'], ['sticky', 0.5, 'sticky'], ['grain', 0.5, 'loose'], ['sharp', 0.5, 'sharp'], ['shine', 0.5, 'bright'], ['clear', 0.5, 'clear'], ['brittle', 0.6, 'brittle'], ['heavy', 0.7, 'heavy']]
/** A sentence from the properties alone, for when the judge wrote none that may reach him. */
export function plainSees(_: Question, gives: Output[], matter: Matter): string {
  const g = gives[0]
  if (!g) return 'You do it for a while, and nothing new comes of it.'
  const k: Partial<Kind> = matter.byIs(g.is) ?? { ...g.make?.props, hue: g.make?.hue } as Partial<Kind>
  const words = [...new Set([...LOOKS.filter(([p, least]) => Number(k[p as keyof Kind] ?? 0) >= least).map(([, , w]) => w).slice(0, 2), ...(k.hue ? [k.hue] : [])])]
  return `What lies there now is not what it was.${words.length ? ` It is ${list(words)}.` : ''}`
}

/** client: the bare one, not counted() a second time. The judge counts a lost request by itself. */
export type JudgeParts = { client: Client; purse: Pick<Purse, 'today' | 'limit' | 'empty' | 'pay'>; model: string; book: LawBook; matter: Matter; now: () => number; day: () => string }
export class Judge {
  #o: JudgeParts
  #usual: number // the most that a plain question can cost
  #running?: { key: string; law: Promise<Law | undefined> }
  #silent = new Map<string, string>() // questions that got no answer, and on which day

  constructor(o: JudgeParts) {
    this.#o = o
    const thing = { is: 'dried mushrooms', n: 10, kg: 0.125, props: Object.fromEntries(PROPS.slice(0, 8).map(p => [p, 0.25])) }
    this.#usual = mostFor(asks({ act: 'spread', of: [thing, thing, thing], around: { heat: 0, water: false, air: 'closed', vessel: 'soft pot', light: false } }, o.model))
  }

  /** Is there room in today's money and count for a question that can cost so much? Neither the share nor the limit of the day is ever passed, not even by the last question. */
  #room(usd: number): boolean {
    const { purse, book, day } = this.#o
    if (purse.empty) return false
    const { spent, asked } = book.today.day === day() ? book.today : { spent: 0, asked: 0 } // the book learns of a new day only when something is paid
    return asked < JUDGE_MOST && spent + usd <= purse.limit * JUDGE_SHARE + 1e-9 && purse.today + usd <= purse.limit + 1e-9
  }
  /** Can it ask now? Not when the day's money of the judge is gone, the purse is empty, the count is full, or a question is on its way. */
  get can(): boolean { return !this.#running && this.#room(this.#usual) }

  /**
   * Asks once. Gives the new law, or undefined with the wall written into the book. Never throws. What was answered is never asked again, also when the answer could be no law.
   * A question that nobody answered, because the line was down, can be asked again on another day.
   */
  decide(asked: Question): Promise<Law | undefined> {
    let key: string, q = asked
    try { q = { ...asked, around: { ...asked.around, vessel: vesselOf(asked.around, is => this.#o.matter.byIs(is)) } } } catch (e) { return this.#broken(e) }
    try { key = keyOf(q) } catch (e) { return this.#broken(e) }
    if (this.#running?.key === key) return this.#running.law
    const mine = !this.#running, law = this.#decide(q, key, mine).catch(e => this.#broken(e)).finally(() => { if (mine) this.#running = undefined })
    if (mine) this.#running = { key, law }
    return law
  }
  async #broken(e: unknown): Promise<undefined> { console.error(`The judge: ${e instanceof Error ? e.message : e}`) }

  async #decide(q: Question, key: string, free: boolean): Promise<Law | undefined> {
    await null // so that the question counts as running before anything else happens
    const { client, purse, book, matter, model, now, day } = this.#o, kindOf = (is: string) => matter.byIs(is)
    const wall = (why: 'no money' | 'no answer' | 'refused') => { book.wall(q, why, now()); book.save(); return undefined }, refuse = () => { book.refuse(q, now()); return undefined }
    // A law that is off is an answer too, and so is one that needs more than he holds: see book.tooLittle().
    if (book.knows(q)) return book.find(q)?.law
    if (book.refused(q)) return refuse()
    // Only names that the world itself gave go out, and no law speaks about a whole heap of things.
    if (!q.of.length || !q.of.every(o => kindOf(o.is)) || new Set(q.of.map(o => o.is)).size > MOST_OF) return wall('refused')
    if (!free || this.#silent.get(key) === day() || matter.room < 1) return wall('no answer')
    let body: ReturnType<typeof asks>
    try { body = asks(q, model) } catch { return wall('refused') }
    const most = mostFor(body), today = day()
    if (!this.#room(most)) return wall('no money')
    // First it is paid, with the most that it can cost, and that is on the disk. So no crash and no restart makes a question free. What was too much comes back after.
    const spent = purse.today
    book.paid(most, today); purse.pay(most)
    const cost = (usd: number, never = false) => { const less = most - usd; book.repaid(less, today, never); if (day() === today && purse.today >= spent) purse.pay(-Math.min(less, purse.today)) }
    if (unsaved()) { cost(0, true); return wall('no answer') }
    let m: Anthropic.Message, lost = 0
    try { m = await counted(client, { pay: usd => { lost += usd } }).messages.create(body) } catch (e) {
      cost(Math.min(most, lost), !lost)
      for (const [k, d] of this.#silent) if (d !== day()) this.#silent.delete(k)
      this.#silent.set(key, day())
      void this.#broken(e)
      return wall('no answer')
    }
    try {
      cost(priceOf(model, m.usage))
      const law = lawOf(read(m), q, matter, now(), model)
      if (typeof law !== 'string') law.around.heat = this.#steps(q, law.around.heat!)
      const added = typeof law === 'string' ? law : book.add(law)
      if (typeof added === 'string') { void this.#broken(added); return refuse() }
      book.save()
      return book.find(q)?.law
    } catch (e) { void this.#broken(e); return refuse() }
  }
  /** The steps of heat that the answer is for, without those that have an answer already. */
  #steps(q: Question, [least, most]: [Heat, Heat]): [Heat, Heat] {
    const { heat } = q.around, known = (h: number) => this.#o.book.knows({ ...q, around: { ...q.around, heat: h as Heat } })
    let from: number = heat, to: number = heat
    while (from > least && !known(from - 1)) from--
    while (to < most && !known(to + 1)) to++
    return [from as Heat, to as Heat]
  }
}
