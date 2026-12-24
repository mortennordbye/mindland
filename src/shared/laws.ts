/** Laws as data: what comes of an act with things that are like this, in surroundings like these. Pure: no disk, no clock, no chance. */
import { ACTIONS, FORMS, STUFF, type Action, type Form, type FormName, type Stuff } from './craft.ts'
import { HOLDS, SAME } from './canon.ts'
import { mayReachHim } from './grow.ts'
import { HUES, isName, LIMITS, SHAPES, type Heat, type Hue, type Kind, type Prop, type ShapeBase } from './matter.ts'

/** What is true round the try. vessel: the kind that it lies in, when it lies in something. */
export type Around = { heat: Heat; water: boolean; air: 'open' | 'closed' | 'blown'; vessel?: string; light: boolean }
/** A demand on one property. What a thing does not have counts as 0. A hue counts as its place in HUES. */
export type Need = { prop: Prop; least?: number; most?: number }
/** One group of inputs. as: its part in the law, for the texts. is: a real identity (local laws). needs: a pattern (canon laws). n: how many go into one round. stays: it is not used up. mixed: several kinds together can be this input, because they do nothing to each other. Else a second kind is another question. */
export type Input = { as: string; n: number; stays?: true; mixed?: true } & ({ is: string } | { needs: Need[] })
/**
 * What comes out. A kind by its real identity. When no such kind exists yet, make is there, and the kind is made from it.
 * is may hold "{as}" (the identity of that input), "{as.bare}" (the stuff itself, without "ground", "cracked" and so on) and "{as.hue}" (its colour), because one pattern covers many kinds: "dried {it}". apply() fills them in.
 * share: this part of all kilos that were used becomes it, so a log gives more than a stick. The number then follows from the weight of one, and n only says into how many a round is divided when nothing gives that weight.
 */
export type Output = {
  is: string; n: number; share?: number
  // from: the "as" of the input whose other properties it keeps. A property of 0 takes it away. same: it keeps the shape too. dyed: the "as" of the input that gives it its hue
  make?: { props: Partial<Record<Prop, number>>; shape: ShapeBase; hue?: Hue; from?: string; same?: true; dyed?: string }
}
export type Law = {
  id: string                        // "c:" and a name for the canon, "j:" and a number for a judged one, "o:" for one that the owner wrote
  v: 1
  act: Action
  inputs: Input[]
  around: Partial<{ heat: [least: Heat, most: Heat]; water: boolean; air: Around['air'][]; vessel: Need[]; light: boolean }> // vessel []: it lies in no vessel
  hours: number                     // for one round, with bare paws
  gives: Output[]                   // empty: it is a law that nothing comes of it
  sees: string                      // what he sees. Passes mayReachHim()
  source: 'canon' | 'judge' | 'owner'
  on: boolean
  at: number
  model?: string
  used: number
}
type KindOf = (is: string) => Kind | undefined
/** One thing that he wants to know from nature. */
export type Question = { act: Action; of: { is: string; n: number; kg: number; props: Partial<Record<Prop, number>> }[]; around: Around }

export const MOST_OF = 8       // different things in one try. More than that is a heap, and no law speaks about it
const MOST_GIVES = 4, MOST_HOURS = 200
const TINY = 1e-9              // a sum of weights is never exact
/** What is only another word for the same state: dry earth that gets wet is that earth again, also when it was in pieces, and a fire that chars takes the colour. Each name has at most one word for its state, so names do not grow (see bareOf). */
const UNDO: [RegExp, string][] = [[/-/g, ' '], [/\s+/g, ' '], [/^dry (?!clay pot$)/, 'dried '], [/^wet (broken |ground )?dried /, ''], [/^wet (broken|ground) /, 'wet '], [/^dried wet /, ''], [new RegExp(`^charred (${HUES.join('|')}) `), 'charred '], [/^melted (broken|ground) /, ''], [/^(smooth|cracked|broken|ground) ((smooth|cracked|broken|ground) )+/, '$1 '], [/^fired (dried|dry) /, 'fired '], [/^fired fired /, 'fired ']]
/** One name for one real thing. */
export const real = (is: string): string => { const t = UNDO.reduce((t, [r, to]) => t.replace(r, to), is.trim().toLowerCase()); return Object.hasOwn(SAME, t) ? SAME[t]! : t }
/** The stuff itself, whatever form it has: whole, cracked, smooth, in pieces or as dust. */
export const bareOf = (is: string) => is.replace(/^((smooth|cracked|broken|ground|melted|beaten) )+(?=.)/, '')
const byWord = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Air that is blown changes only a fire. */
const airOf = (a: Around) => (a.heat < 2 && a.air === 'blown' ? 'open' : a.air)
/** The same question always has the same key: the act, the "is" of each input in order of the alphabet, and the surroundings in steps. How many he holds and if the sun shines are no part of it: nature gives the same answer. */
export function keyOf(q: Question): string {
  const a = q.around
  return JSON.stringify([q.act, [...new Set(q.of.map(o => real(o.is)))].sort(byWord), a.heat, a.water ? 'wet' : 'dry', airOf(a), a.vessel === undefined ? '' : real(a.vessel)])
}

// ---- matching

type Props = Partial<Record<string, number>>
type Item = { is: string; n: number; kg: number; props: Props }
/** All that is known of a kind, as numbers: the table, then what the question says. */
function propsOf(is: string, kindOf: KindOf, said: Props = {}): Props {
  const out: Props = {}
  for (const from of [kindOf(is), said]) for (const [p, v] of Object.entries<unknown>(from ?? {})) {
    if (p === 'hue') { const n = typeof v === 'number' ? v : HUES.indexOf(v as Hue); if (n >= 0) out.hue = n }
    else if (typeof v === 'number' && p !== 'depth' && p !== 'at') out[p] = v
    else if (v === true) out[p] = 1
  }
  return out
}
/** The things of a question: one for each kind, always in the same order. */
function itemsOf(q: Question, kindOf: KindOf): Item[] {
  const all = new Map<string, Item>()
  for (const o of q.of) {
    const is = real(o.is), was = all.get(is)
    if (!(o.n > 0) || !(o.kg > 0)) continue
    if (was) { was.kg = Math.min(was.kg, o.kg); was.n += o.n } else all.set(is, { is, n: o.n, kg: o.kg, props: { ...propsOf(is, kindOf, o.props), kg: o.kg } })
  }
  return [...all.values()].sort((a, b) => byWord(a.is, b.is))
}
const meets = (props: Props, needs: readonly Need[]) => needs.every(d => {
  if (d.prop === 'hue' && props.hue === undefined) return false // no colour is not the first colour
  const v = props[d.prop] ?? 0
  return v >= (d.least ?? -Infinity) && v <= (d.most ?? Infinity)
})
/** The vessel that it lies in. A fish and a heap of salt hold nothing: on such a thing it lies as on the ground. */
export const vesselOf = (a: Around, kindOf: KindOf) => { const k = a.vessel === undefined ? undefined : kindOf(real(a.vessel)); return k?.shape === 'vessel' ? k.is : undefined }
function fits(l: Law, a: Around, kindOf: KindOf): boolean {
  const o = l.around
  if (o.heat && (a.heat < o.heat[0] || a.heat > o.heat[1])) return false
  if (o.water !== undefined && o.water !== a.water || o.light !== undefined && o.light !== a.light || o.air && !o.air.includes(airOf(a))) return false
  if (!o.vessel) return true
  const lies = vesselOf(a, kindOf)
  return lies === undefined ? !o.vessel.length : o.vessel.length > 0 && meets(propsOf(lies, kindOf), o.vessel)
}
const REF = /\{(\w+)(?:\.(bare|hue))?\}/g
/** The real name of what comes out. */
const nameOf = (g: Output, at: (as: string) => Item): string => real(g.is.replace(REF, (_, as: string, what?: string) => { const o = at(as); return what === 'hue' ? HUES[o.props.hue!]! : what === 'bare' ? bareOf(o.is) : o.is }))
/** The inputs that the outputs speak about. Only one kind can be such an input. */
const spokenOf = (l: Law) => new Set(l.gives.flatMap(g => [g.make?.from, g.make?.dyed, ...[...g.is.matchAll(REF)].map(m => m[1])]).filter(as => as !== undefined))
type Match = { rounds: number; by: Item[][] } // by: the things for each input of the law
/** Each thing of the question has a part in the law, and each input of the law has what it needs. One thing too many, and it is another question. */
function match(l: Law, items: readonly Item[]): Match | undefined {
  if (!items.length || items.length > MOST_OF || items.length < l.inputs.length) return
  const one = spokenOf(l), by: Item[][] = l.inputs.map(() => [])
  const colours = l.inputs.map(i => l.gives.some(g => g.make?.dyed === i.as || g.is.includes(`{${i.as}.hue}`)))
  const ok = l.inputs.map((i, k) => items.map(o => ('is' in i ? real(i.is) === o.is : meets(o.props, i.needs)) && (!colours[k] || o.props.hue !== undefined)))
  const put = (at: number): number => {
    if (at === items.length) {
      let rounds = Infinity
      for (const [k, i] of l.inputs.entries()) { const n = Math.floor(by[k]!.reduce((n, o) => n + o.n, 0) / i.n + TINY); rounds = Math.min(rounds, i.stays && n >= 1 ? Infinity : n) }
      return rounds === Infinity ? 1 : rounds
    }
    for (const [k, i] of l.inputs.entries()) {
      if (!ok[k]![at] || by[k]!.length && (!i.mixed || one.has(i.as))) continue
      by[k]!.push(items[at]!)
      const rounds = put(at + 1)
      if (rounds >= 1) return rounds
      by[k]!.pop()
    }
    return 0
  }
  const rounds = put(0)
  // A name that the table does not take is too much for a general law.
  return rounds >= 1 && l.gives.every(g => isName(nameOf(g, as => by[l.inputs.findIndex(i => i.as === as)]![0]!))) ? { rounds, by } : undefined
}
/** Does this law cover the question? rounds: how many times it fits into what he holds. It does not ask if the law is on. */
export function covers(l: Law, q: Question, kindOf: KindOf): { rounds: number } | undefined {
  const m = l.act === q.act && fits(l, q.around, kindOf) ? match(l, itemsOf(q, kindOf)) : undefined
  return m && { rounds: m.rounds }
}

// ---- what a law does

/** These go on by themselves, for all pieces at the same time. The others need his paws for each piece. */
const WAITS: ReadonlySet<Action> = new Set<Action>(['dry', 'hang', 'burn', 'cook', 'float'])
export const TOO_LITTLE = 'What is left is too little to hold.'

/** What nature never gives for nothing. food: with the best that a fire makes of it, so raw and cooked are worth the same. */
export type Worth = { kg: number; food: number; fuel: number }
export const NO_WORTH: Readonly<Worth> = { kg: 0, food: 0, fuel: 0 }
const WORTH = ['kg', 'food', 'fuel'] as const
export function worthOf(k: Partial<Pick<Kind, 'id' | 'kg' | 'food' | 'fuel'>>): Worth {
  const other = k.id === undefined ? [] : [`cooked ${k.id}`, `dried ${k.id}`].map(o => STUFF[o]?.food ?? 0)
  return { kg: k.kg ?? 0, food: Math.max(k.food ?? 0, ...other), fuel: k.fuel ?? 0 }
}
export const sumOf = (all: readonly { n: number; worth: Worth }[]): Worth => all.reduce((s, o) => ({ kg: s.kg + o.n * o.worth.kg, food: s.food + o.n * o.worth.food, fuel: s.fuel + o.n * o.worth.fuel }), NO_WORTH)
const floor3 = (n: number) => Math.floor(n * 1000 + 1e-6) / 1000
/**
 * The one place that keeps kilos, food and fuel honest, for the canon, the judge and what is made. All that comes out together is never worth more than what went in.
 * A kind that is there already has its worth, so fewer pieces of it come, or none. A new kind gets what is left: it is lighter, or feeds less.
 */
export function honest(into: Worth, gives: readonly { n: number; worth: Worth; fixed: boolean }[]): { n: number; worth: Worth }[] {
  const left = { ...into }
  return gives.map(g => {
    let n = g.n
    const worth = { ...g.worth }
    for (const w of WORTH) {
      const can = left[w] * (1 + TINY) + TINY
      if (g.fixed || w === 'kg' && !(can / n >= LIMITS.kg![0])) { if (worth[w] > 0) n = Math.min(n, Math.floor(can / worth[w])) }
      else if (n * worth[w] > can) worth[w] = w === 'kg' ? left.kg / n : floor3(left[w] / n)
    }
    if (n < 1) return { n: 0, worth }
    for (const w of WORTH) left[w] = Math.max(0, left[w] - n * worth[w])
    return { n, worth }
  })
}

/** What one use of a law does. uses and gives are by "is". A law that is lawful never throws here, whatever weight a kind got in the meantime: honest() cuts what would be too much. It throws only when the law does not cover the question so many times. In gives all is worked out: the names, the numbers, and all properties of a new kind with its weight. */
export function apply(l: Law, q: Question, rounds: number, kindOf: KindOf): { uses: Record<string, number>; gives: Output[]; hours: number; sees: string } {
  const m = l.act === q.act && fits(l, q.around, kindOf) ? match(l, itemsOf(q, kindOf)) : undefined
  if (!m || !Number.isInteger(rounds) || rounds < 1 || rounds > m.rounds) throw new Error(`${l.id} does not cover this ${rounds} times`)
  const uses: Record<string, number> = {}, at = (as: string) => { const k = l.inputs.findIndex(i => i.as === as); if (k < 0) throw new Error(`${l.id} has no "${as}"`); return m.by[k]![0]! }
  const used: { n: number; worth: Worth }[] = []
  for (const [k, i] of l.inputs.entries()) if (!i.stays) {
    let left = i.n * rounds
    for (const o of m.by[k]!) { const n = Math.min(left, o.n); if (n > 0) { uses[o.is] = (uses[o.is] ?? 0) + n; used.push({ n, worth: { ...worthOf(kindOf(o.is) ?? {}), kg: o.kg } }); left -= n } }
  }
  const into = sumOf(used), all = l.gives.map(g => {
    const is = nameOf(g, at), there = kindOf(is), from = g.make?.from === undefined ? undefined : at(g.make.from), kg = there?.kg ?? g.make?.props.kg ?? (g.share !== undefined ? g.share * into.kg / (g.n * rounds) : from?.kg) ?? 0
    const props: Props = { ...from?.props, ...g.make?.props }, n = kg > 0 ? (g.share !== undefined ? Math.floor(g.share * into.kg / kg + TINY) : g.n * rounds) : 0
    return { g, is, n, from, props, fixed: !!there, worth: there ? worthOf(there) : { kg, food: props.food ?? 0, fuel: props.fuel ?? 0 } }
  })
  const gives: Output[] = [], real_ = honest(into, all)
  for (const [i, { g, is, from, props }] of all.entries()) {
    const { n, worth } = real_[i]!
    if (n < 1) continue
    if (!g.make) { gives.push({ is, n }); continue }
    const dyed = g.make.dyed === undefined ? undefined : HUES[at(g.make.dyed).props.hue!], hue = dyed ?? g.make.hue ?? (from && HUES[from.props.hue ?? -1])
    Object.assign(props, worth)
    if (!props.food) delete props.keeps
    delete props.hue
    for (const p in props) if (!props[p]) delete props[p]
    gives.push({ is, n, make: { props, shape: (g.make.same && from && kindOf(from.is)?.shape) || g.make.shape, ...(hue && { hue }) } })
  }
  const sees = l.gives.length && !gives.length && l.sees.length + TOO_LITTLE.length < 200 ? `${l.sees} ${TOO_LITTLE}` : l.sees
  return { uses, gives, hours: WAITS.has(l.act) ? l.hours : l.hours * rounds, sees }
}
/** A new kind out of what apply() gave, ready for Matter.add(). of: by "is", what was used up. undefined: the kind has to be there already. */
export function kindFrom(g: Output, uses: Record<string, number>, kindOf: KindOf, law: string): Omit<Kind, 'id' | 'at' | 'one' | 'many'> | undefined {
  if (!g.make) return
  const of = Object.keys(uses), props = Object.fromEntries(Object.entries(g.make.props).map(([p, v]) => [p, FLAGS.has(p) ? true : v])) as Partial<Kind>
  return { ...props, kg: g.make.props.kg!, ...(g.make.hue && { hue: g.make.hue }), is: g.is, shape: g.make.shape, depth: 1 + Math.max(0, ...of.map(is => kindOf(is)?.depth ?? 0)), of, law }
}

// ---- what may be a law

const FLAGS: ReadonlySet<string> = new Set(['tool', 'spun', 'cloth'])
const limitOf = (p: string): [number, number] | undefined => (p === 'hue' ? [0, HUES.length - 1] : FLAGS.has(p) ? [0, 1] : Object.hasOwn(LIMITS, p) ? LIMITS[p] : undefined)
const AIRS: readonly string[] = ['open', 'closed', 'blown']
const isHeat = (h: unknown) => Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 5
const count = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 100
function badNeed(d: Need): string | undefined {
  if (!limitOf(d.prop)) return `"${d.prop}" is no property`
  const some = [d.least, d.most].filter(v => v !== undefined)
  if (!some.length || !some.every(Number.isFinite) || (d.least ?? -Infinity) > (d.most ?? Infinity)) return `the demand on "${d.prop}" can never be met, or asks nothing`
}
/** All that must be true of a law before it may exist. A text: why not. */
export function lawful(l: Law, kindOf: KindOf): true | string {
  const start = { canon: 'c:', judge: 'j:', owner: 'o:' }[l.source]
  if (l.v !== 1 || !start || !l.id.startsWith(start) || l.id.length < 3) return `"${l.id}" is no id for a law of "${l.source}"`
  if (!ACTIONS.includes(l.act)) return `"${l.act}" is no act`
  if (!(l.hours > 0 && l.hours <= MOST_HOURS)) return `${l.hours} hours`
  if (!mayReachHim(l.sees)) return `this may not reach him: ${l.sees}`
  if (!l.inputs.length || l.inputs.length > MOST_OF) return `${l.inputs.length} inputs`
  if (new Set(l.inputs.map(i => i.as)).size < l.inputs.length || l.inputs.some(i => !/^\w+$/.test(i.as))) return 'two inputs have the same part, or a part has no name'
  for (const i of l.inputs) {
    if (!count(i.n)) return `${i.n} of "${i.as}"`
    if ('is' in i) {
      if (l.source === 'canon') return `a canon law speaks about properties, and "${i.is}" is one kind`
      if (!kindOf(real(i.is))) return `there is no "${i.is}"`
    } else { const bad = i.needs.length ? i.needs.map(badNeed).find(Boolean) : `"${i.as}" can be anything`; if (bad) return bad }
  }
  const same = l.inputs.flatMap(i => ('is' in i ? [real(i.is)] : []))
  if (new Set(same).size < same.length) return 'one kind has two parts in it'
  const a = l.around
  if (a.heat && (a.heat.length !== 2 || !a.heat.every(isHeat) || a.heat[0] > a.heat[1])) return 'no such heat'
  if (a.air && (!a.air.length || !a.air.every(o => AIRS.includes(o)))) return 'no such air'
  for (const d of a.vessel ?? []) { const bad = badNeed(d); if (bad) return bad }
  if (l.gives.length > MOST_GIVES) return `it gives ${l.gives.length} things`
  const by = new Map(l.inputs.map(i => [i.as, i]))
  for (const g of l.gives) {
    const m = g.make
    if (!count(g.n)) return `it gives ${g.n} of "${g.is}"`
    if (g.share !== undefined && !(g.share > 0 && g.share <= 1)) return `a share of ${g.share}`
    for (const [, as] of g.is.matchAll(REF)) if (!by.has(as!)) return `"${g.is}" speaks about no input`
    if (!isName(g.is.replace(REF, 'x'))) return `"${g.is}" is no name of a kind`
    if (!m) { if (g.is.includes('{') || !kindOf(real(g.is))) return `there is no "${g.is}", and nothing says what it is like`; continue }
    if (!SHAPES.includes(m.shape) || m.hue !== undefined && !HUES.includes(m.hue)) return `"${g.is}" has no such shape or hue`
    for (const as of [m.from, m.dyed]) if (as !== undefined && !by.has(as)) return `"${g.is}" keeps something of "${as}", and that is no input`
    for (const [p, v] of Object.entries(m.props)) {
      const lim = p === 'hue' ? undefined : limitOf(p)
      if (!lim) return `"${p}" is no property that a number is given for`
      if (!Number.isFinite(v) || (v !== 0 || p === 'kg') && (v < lim[0] || v > lim[1])) return `${p} of "${g.is}" is ${v}`
    }
  }
  if (l.source === 'judge') for (const g of l.gives) { const ok = comesOf(real(g.is), l.act, l.inputs.map(i => ('is' in i ? real(i.is) : '')), a.heat?.[0] ?? 0, kindOf); if (ok !== true) return ok }
  return weighed(l, kindOf, by)
}
/** Can it ever give more kilos than it takes? For kinds that are known the sum says it. For a pattern each output is a share, or it is one of the inputs in another state. */
function weighed(l: Law, kindOf: KindOf, by: Map<string, Input>): true | string {
  const shares = l.gives.reduce((n, g) => n + (g.share ?? 0), 0), taken = new Map<string, number>()
  if (shares > 1 + TINY) return `it gives ${shares} of what goes in`
  if (shares > 0 && l.inputs.every(i => i.stays)) return 'it gives a share of nothing'
  let known = 0, sure = true, out = 0
  for (const i of l.inputs) if (!i.stays) { if ('is' in i) known += i.n * kindOf(real(i.is))!.kg; else sure = false }
  for (const g of l.gives) {
    const from = g.make?.from === undefined ? undefined : by.get(g.make.from)!, kg = kindOf(real(g.is))?.kg ?? g.make?.props.kg
    if (g.share !== undefined) { out += g.share * known; continue }
    if (from && g.make!.props.kg === undefined) {
      if (from.stays) return `"${g.is}" is made from what stays`
      taken.set(from.as, (taken.get(from.as) ?? 0) + g.n)
      if (taken.get(from.as)! > from.n || shares > 0) return `it gives more of "${from.as}" than goes in`
      if ('is' in from) out += g.n * kindOf(real(from.is))!.kg
    } else if (kg === undefined) return `nothing says how heavy "${g.is}" is`
    else if (!sure) return `nobody knows if "${g.is}" is heavier than what goes in`
    else out += g.n * kg
  }
  return !sure || out <= known + TINY ? true : `it gives ${out} kg out of ${known} kg`
}

// ---- can this come of that?

/** All that a thing was made of, back to raw nature, and the thing itself. */
function rootsOf(is: string, kindOf: KindOf): Set<Kind> {
  const all = new Set<Kind>(), look = [is]
  while (look.length && all.size < 200) { const k = kindOf(look.pop()!); if (k && !all.has(k)) { all.add(k); look.push(...k.of) } }
  return all
}
/** Only a fire makes these. They come without one only when they were in what he had. */
const FIRED = /\b(fired|cooked|baked|roasted|charred|burnt|boiled|melted|charcoal|ash|quicklime|ceramic|pottery|terracotta|bread|glass|brick)\b/g
const bends = (s: Stuff) => !!s.spun || !!s.cloth || (s.bend ?? 0) >= 0.6
/** Can this kind come of those at all? For what nobody has to know by heart: no metal without its ore, nothing fired without a fire, no fish out of stones, no axe without a head. A text: why not. */
export function comesOf(is: string, act: Action, from: readonly string[], heat: Heat, kindOf: KindOf): true | string {
  const k = kindOf(is), roots = new Set(from.flatMap(o => [...rootsOf(o, kindOf)])), had = [...roots].map(o => o.is).join(' '), things = from.map(kindOf).filter(o => o !== undefined)
  if ([...roots].some(o => o.is === is)) return true
  for (const [stuff, source] of Object.entries(HOLDS)) if (new RegExp(`\\b${stuff}\\b`).test(is) && !/\bore\b/.test(is) && !source.test(had)) return `there is no ${stuff} in it`
  if (heat < 2) for (const [w] of is.matchAll(FIRED)) if (!new RegExp(`\\b${w}\\b`).test(had)) return `"${is}" needs a fire`
  if (!k || k.id[0] === '~') return true
  // A kind of the fixed table. Its raw nature grows or lies there, and nobody makes it.
  const [, state, raw] = /^(cooked|dried) (.+)$/.exec(k.id) ?? []
  if (raw) return [...roots].some(o => o.id === raw) || `"${is}" is ${state} from something else`
  if (k.depth === 0 || k.food) return `nobody makes "${is}"`
  const clay = [...roots].some(o => o.id === 'clay' || o.fires === 2 && (o.sticky || o.dissolves))
  if (k.id === 'charcoal') return things.some(o => (o.burns ?? 0) >= 0.3) || 'nothing in it burns'
  if (k.id === 'dry pot' || k.id === 'pot') return clay && (k.id === 'dry pot' || heat >= 2) || `"${is}" is another thing`
  if (k.id === 'rope' || k.id === 'thread' || k.id === 'cloth') return things.some(bends) || 'nothing in it goes round itself'
  const f: Form | undefined = Object.hasOwn(FORMS, k.id) ? FORMS[k.id as FormName] : undefined
  return f && Object.values(f.roles).every(r => r.may || things.some(o => r.is(o) > 0)) ? true : `"${is}" does not come of these`
}

// ---- finding one of thousands

const demands = (l: Law) => l.inputs.reduce((n, i) => n + ('is' in i ? 100 : i.needs.reduce((n, d) => n + Number(d.least !== undefined) + Number(d.most !== undefined), 0)), 0)
  + Object.values(l.around).reduce((n: number, v) => n + (v === undefined ? 0 : Array.isArray(v) && typeof v[0] === 'object' ? v.length : 1), 0)
const rank = (l: Law) => (l.source === 'canon' ? 0 : 1)
type Place = { l: Law; rank: number; demands: number }
const first = (a: Place, b: Place) => a.rank - b.rank || b.demands - a.demands || Number(b.l.source === 'owner') - Number(a.l.source === 'owner') || byWord(a.l.id, b.l.id)
/** by: the laws of one act that name a kind, under the first kind that they name. open: those that are only a pattern. */
type Shelf = { by: Map<string, Place[]>; open: Place[] }
const shelves = new WeakMap<readonly Law[], { size: number; acts: Map<Action, Shelf> }>()
function shelfOf(laws: readonly Law[], act: Action): Shelf | undefined {
  let all = shelves.get(laws)
  if (!all || all.size !== laws.length) {
    shelves.set(laws, all = { size: laws.length, acts: new Map() })
    for (const l of laws) {
      let s = all.acts.get(l.act)
      if (!s) all.acts.set(l.act, s = { by: new Map(), open: [] })
      const named = l.inputs.find(i => 'is' in i), p = { l, rank: rank(l), demands: demands(l) }
      if (!named) s.open.push(p)
      else { const is = real(named.is), was = s.by.get(is); if (was) was.push(p); else s.by.set(is, [p]) }
    }
    for (const s of all.acts.values()) for (const a of [s.open, ...s.by.values()]) a.sort(first)
  }
  return all.acts.get(act)
}
/** The same question with more than enough of all. */
export const plenty = (q: Question): Question => ({ ...q, of: q.of.map(o => ({ ...o, n: 1000 })) })
/** The first law that covers it: canon before local, and in each the one with the most demands first. Only laws that are on. The list is put in order once: a law may be switched in it, but for another law a new list is needed. */
export function find(laws: readonly Law[], q: Question, kindOf: KindOf): { law: Law; rounds: number } | undefined {
  const s = shelfOf(laws, q.act)
  if (!s) return
  const items = itemsOf(q, kindOf)
  let best: { p: Place; rounds: number } | undefined
  for (const some of [s.open, ...items.map(o => s.by.get(o.is) ?? [])]) for (const p of some) {
    if (best && first(best.p, p) <= 0) break
    const m = p.l.on && fits(p.l, q.around, kindOf) ? match(p.l, items) : undefined
    if (m) { best = { p, rounds: m.rounds }; break }
  }
  return best && { law: best.p.l, rounds: best.rounds }
}

/**
 * The heat at a spot, from what stands there. Pure. walls: the holdsHeat of what stands round the fire. blown: something moves air into it.
 * Wood in the open gets to about 700 degrees, with walls to 950, with walls and blown air to 1200. Charcoal with both gets to about 1400, and that is the most: sand alone needs 1700.
 */
export function heatOf(o: { fire: boolean; coal: boolean; walls: number; blown: boolean; sun: number }): Heat {
  if (!o.fire) return o.sun >= 0.5 ? 1 : 0
  const walls = o.walls >= 0.5
  return walls && o.blown ? (o.coal ? 5 : 4) : walls || o.coal && o.blown ? 3 : 2
}
/** What he is told when he begins something that no form and no law covers. */
export const BEGUN = 'You begin, and you watch what comes of it.'
