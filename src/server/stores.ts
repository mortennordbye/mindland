/** The places that keep his things, as he uses them: hanging food and other things on a rack or a line, and what he sees there. The rule for what each place does is in src/shared/store.ts. */
import { actOf, fill, form, groupIn, list, namesIn, parse, plainOf, some, stuff, stuffIn, type Action, type FormName, type Have } from '../shared/craft.ts'
import { distanceTo, outOf, vesselOf, type Batch, type Built, type Goods, type Heap } from '../shared/made.ts'
import { DEEP } from '../shared/gets.ts'
import { isLight, rainAt } from '../shared/seasons.ts'
import type { State, Then } from '../shared/state.ts'
import { dampOf, driesUp, hangs, hangsOn, inOn, inside, joined, placeAt, roofOver, roomIn, VESSELS } from '../shared/store.ts'
import { wished } from '../shared/own.ts'
import { called } from './begun.ts'
import { noted } from './clothes.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import type { Try } from './trying.ts'

/** What the trying lends to this file. */
type Paws = {
  over(): boolean; hole(): { x: number; z: number; r: number; deep: number } | undefined; body: Body; have(): Have; heaps(): Heap[]; spill(): string; down(what: string, on: string, n: number): string; thing(name: string, ok?: (b: Built) => boolean): Built | undefined; do(act: Action, hours: number, then: Then): void; fail(act: Action, says: string): string
  build(what: FormName, act: Action, have: Have, idea: string): string; learn(act: Action, of: string): void
}
const BESIDE = 3, SEES = 4 // metres: what lies beside him, and from where he sees that food became dry
const HANGS: ReadonlySet<Action> = new Set(['hang', 'dry', 'spread', 'tie', 'stack', 'lean']), ELSE = /\b(fire|flame|ash|coals?|smoke|tree|branch|ground|grass|stones?|water)\b/
/** A line has words of its own: what it is, or that things hang or dry on it. Vines for the roof, the sticks or a gap are work on his shelter. */
const WHERE = /\b(under|below|inside|in|from|to|across|along|between|over)\b/, HOME = /\b(roof|beams?|walls?|shelter|house|home|hut|ridge|sticks|posts?|sides?|poles?)\b/
const ALINE = /(?<!\b(?:in|into|to) (?:a |one |the )?(?:straight |long )?|ridge )\blines?\b(?! (the|my|it|its|this|with|them)\b)/, HANGING = /\b(hang|hangs|hanging)\b(?! (down|(\w+ )?(vines?|ropes?|curtain)\b))|\b(to dry|drying|(?<!\bit )dries)\b/, ROPE = /\b(rope|string|cord)\b.*\b(across|under|below|from|between|along)\b/
const PURPOSE = /\bto (hang|dry)\b|\b(for|from) (hanging|drying)\b|\b(hanging|drying|storage|clothes|washing) ?line\b/, ITSELF = /^to dry( (in|on|under|there|here)\b.*)?$|\b(vines?|ropes?|them|it|these) to dry\b/
const WORKS = /\b(clos(e|es|ed|ing)|gaps?|holes?|bind(s|ing)?|bound|together|join(s|ed|ing)?|lash|secure|hold(s|ing)?|mend(s|ing)?|cover(s|ed|ing)?|repair(s|ing)?|fix(es|ing)?|patch|fasten|stronger|firmer|tighter|strengthen|curtain|knots|ladder|stays?(?! dry)|fly away|wraps?|open side|door|opening|entrance|blow(s|ing)?|(wind|storm) \w* ?\w* ?(takes?|tears?|pulls?))\b/
/** Work on the rack itself, and nothing that he hangs up there. */
const ON_RACK = /\b(across|cross ?bars?|top bar|lash(ed|es|ing)?|finish(ed|es)?|side by side|woven?|weave|stronger|firm(ly)?)\b/i
const ONE_MORE = /\b(a|the|my) (second|third|new|bigger|larger|better) (\w+ )?rack\b|\b(another|one more) (\w+ )?rack\b|\b(two|three|more) (\w+ )?racks\b/i
/** The ground there, and not the thing itself. */
const SIDE = /^\s*(beside|by|near|close to|under|next to|in front of|behind)\b/i, NEAR_IT = /\b(beside|by|near|close to|under|next to|in front of|behind) (the |my |a )?(drying )?(rack|line)\b/gi
const OTHER_LID = /\blid (for|on|over|to) (the |my |a )?(\w+ )?(pot|basket|box|jar|bowl|storehouse|store)\b/i
const LID = /\b(lid|cover|covers|covering|close|closed|roof)\b.*\b(hole|pit|hollow|cellar)\b|\blid\b|\b(hole|pit|hollow|cellar)\b.*\b(lid|cover)\b/i, HOLE = /\b(hole|pit|hollow|cellar)\b/i
const KEEPS = /\b(keep|store|save|collect|put|dry place|safe)\b/i
const COOL = ' The air in it is cool, and it smells of earth.'
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), kilos = (g: Goods) => Object.entries(g).reduce((n, [k, b]) => n + stuff(k).kg * b.n, 0)
const many = (h: Have) => { const all = Object.values(h); return all.length > 1 || all[0]! > 1 }
const words = (h: Have) => list(Object.entries(h).map(([k, n]) => some(n, k)))

const SOFT = 'The clay of the pot is still soft. It bends when you lay something in it, so you take that out again.'

export class Stores {
  #p: Paws
  constructor(paws: Paws) { this.#p = paws }
  get #s() { return this.#p.body.state }
  get #now() { return this.#p.body.now() }
  #heapOf(b: Built) { return this.#s.heaps.find(h => h.in === b.id) }
  #free(b: Built) { return roomIn(b) - kilos(this.#heapOf(b)?.has ?? {}) }

  /** Hanging things on the rack or the line, or a new line under his roof. undefined: he means something else. */
  attempt(t: Try): string | undefined {
    const idea = (t.idea ?? '').trim(), all = this.#p.have(), act = actOf(t.action, idea, all), have: Have = {}
    const lid = act && this.#lid(act, t, all, idea)
    if (lid) return lid
    if (!act || !HANGS.has(act)) return
    const house = t.on && !SIDE.test(t.on) && (act === 'stack' || /^(put|place|lay)\b/i.test(t.action)) && (!idea || KEEPS.test(idea)) && !namesIn(idea).some(o => o.first) ? this.#p.thing(t.on, b => b.what === 'storehouse' && b.left <= 0) : undefined, inIt = house ? t.things.map(o => parse(o)) : []
    if (inIt.length && inIt.every(p => p && this.#s.carry[p.what])) return inIt.map(p => this.#p.down(p!.what, t.on!, p!.n || Infinity)).join(' ')
    if (act === 'stack' && t.on && (!idea || KEEPS.test(idea))) { const kind = this.#p.thing(t.on) ? undefined : this.#vessel(t.on), goods: Have = {}; if (kind) { for (const o of t.things) { const p = parse(o); if (!p || !all[p.what]) return; if (p.what !== kind) goods[p.what] = Math.min(all[p.what]!, p.n || all[p.what]!) } if (Object.keys(goods).length) return this.#fills(kind, goods) } }
    for (const o of t.things) { const p = parse(o) ?? groupIn(o, k => all[k]), n = p && all[p.what]; if (n) have[p.what] = Math.min(n, (have[p.what] ?? 0) + (p.n || n)); else if (!this.#hanging(o)) return }
    if (!Object.keys(have).length) return
    const place = [t.on, t.where].filter(Boolean).join(' '), airy = Object.keys(have).every(k => driesUp(k)) && (act === 'hang' || act === 'dry') && !ELSE.test(`${place} ${idea}`.toLowerCase()) && !namesIn(idea).some(o => o.first && o.what !== 'drying rack' && o.what !== 'line')
    // A vine that goes round what he hangs up is not what he hangs up.
    const main = Object.fromEntries(Object.entries(have).filter(([k]) => (stuff(k).bend ?? 0) < 1)), goods = Object.keys(main).length ? main : have
    // "Beside the rack" is the ground there, and "a second rack" is no work with the first one.
    const said = ONE_MORE.test(idea) ? undefined : this.#hanging([t.on, t.where].filter(o => o && !SIDE.test(o)).join(' ')) ?? t.things.map(o => (parse(o) ? undefined : this.#hanging(o))).find(b => b), line = said ? undefined : this.#line(act, have, `${place} ${idea}`.toLowerCase(), idea)
    if (line) return line
    const named = said ?? (/\b(rack|line)\b/i.test(idea) && !ONE_MORE.test(idea) && !namesIn(idea).some(o => o.first && o.what !== 'drying rack' && o.what !== 'line' && o.what !== 'shelf') ? this.#hanging(idea.replace(NEAR_IT, ' ')) : undefined)
    const b = named ?? (airy ? this.#s.built.filter(b => !b.held && hangsOn(b) && roomIn(b) && this.#free(b) >= 0.05 && distanceTo(b, this.#s.x, this.#s.z) < BESIDE).sort((a, b) => distanceTo(a, this.#s.x, this.#s.z) - distanceTo(b, this.#s.x, this.#s.z))[0] : undefined)
    if (!b) return
    // The rack that is only in his idea says where he works ("wood for a fire beside the rack"), when nothing that he took can hang there.
    // And grass that binds the sticks of the rack is work on it, and does not hang there to dry.
    return (b !== said && b === named && !Object.keys(goods).some(hangs)) || (!Object.keys(have).some(k => driesUp(k) || stuff(k).food) && (b.what === 'drying rack' ? act !== 'hang' && act !== 'dry' && (ON_RACK.test(idea) || WORKS.test(idea.toLowerCase())) && (act === 'tie' || act === 'weave' || !Object.keys(goods).every(hangs)) : act === 'tie' && WORKS.test(idea.toLowerCase()) && Object.keys(have).some(k => (stuff(k).bend ?? 0) > 0))) ? undefined : this.#hang(b, goods)
  }
  #hanging(name: string) { return name.trim() ? this.#p.thing(name, b => hangsOn(b) && b.left <= 0) : undefined }

  /** Vines or a rope from one side to the other, under a roof that is there. */
  #line(act: Action, have: Have, said: string, idea: string): string | undefined {
    if (!form('line').by.includes(act) || fill(form('line'), have).short || Object.keys(have).some(k => (stuff(k).bend ?? 0) < 1) || !this.#means(said, idea) || namesIn(idea).some(o => o.first && !['line', 'rope', 'drying rack', 'shelf'].includes(o.what))) return
    const home = this.#home(), old = home && this.#s.built.find(b => b.what === 'line' && b.x === this.#middle(home)[0] && b.z === this.#middle(home)[1])
    if (old?.left === 0) return this.#p.fail(act, 'A line hangs under this roof already, and there is no room for one more.')
    return this.#p.build('line', act, have, idea)
  }
  /** Do his words speak of a line, and not of work on the roof or the walls? */
  #means(said: string, idea: string): boolean {
    const own = wished(idea), line = ALINE.test(said) || ROPE.test(said)
    if (WORKS.test(said) || (own?.sure && /^(\w+ )?(an?|the|my|our|some|one) /i.test(idea) && !/\b(line|rope|string|cord|vines?|place|spot|way|\w*where|\w*thing)\b/.test(own.name)) || (!line && ITSELF.test(idea.toLowerCase()))) return false
    return PURPOSE.test(said) || (HOME.test(said) && (line || (HANGING.test(said) && WHERE.test(said))))
  }
  #home() { return roofOver(this.#s.built, this.#s, 1.5) }
  #middle(h: { x: number; z: number; turn: number; kind: string }) { return outOf(h, 0, h.kind === 'shelter' ? 0.02 : 0.3) }
  /** Where a new line goes. null: nothing is there that it can hang from. */
  lineAt(b: Built): Built | null { const h = this.#home(); if (!h) return null; const [x, z] = this.#middle(h); return { ...b, x, z, turn: h.turn } }
  noLine() { return 'There is no roof over you, and the line has nothing to go to. It falls to the ground.' }

  /** A lid over a hole that he dug: then it is a cold pit. undefined: there is no hole here, or he means something else. */
  #lid(act: Action, t: Try, all: Have, idea: string): string | undefined {
    const hole = form('cold pit').by.includes(act) && t.things.length ? this.#p.hole() : undefined, on = [t.on, t.where].filter(Boolean).join(' '), said = `${on} ${idea}`.toLowerCase()
    if (!hole || !(LID.test(idea) || (HOLE.test(on) && (!idea || HOLE.test(idea) || KEEPS.test(idea))) || /\b(cold pit|cellar)\b/.test(said)) || /\b(sit|stand|path|bridge|trap|fire)\b/.test(said)) return
    // Near the hole, in it, or another thing with a lid: that is no lid over the hole.
    if ([t.on, t.where].some(o => o && SIDE.test(o)) || /\bfill/i.test(`${t.action} ${idea}`) || OTHER_LID.test(idea) || namesIn(idea).some(o => o.first && !['some roof', 'cold pit'].includes(o.what)) || (/^\s*(in|into|inside)\b/i.test(t.on ?? '') && !LID.test(idea) && !/\b(cold pit|cellar)\b/.test(said))) return
    const have: Have = {}
    for (const o of t.things) { const p = parse(o), n = p && all[p.what]; if (!n) return; have[p.what] = Math.min(n, (have[p.what] ?? 0) + (p.n || n)) }
    if (fill(form('cold pit'), have).short) return LID.test(idea) ? this.#p.fail(act, form('cold pit').roles.lid!.miss) : undefined
    const old = this.#s.built.find(b => b.what === 'cold pit' && Math.hypot(b.x - hole.x, b.z - hole.z) < 0.5)
    if (old?.left === 0) return this.#p.fail(act, 'A lid lies on this hole already.')
    return hole.deep < DEEP ? this.#p.fail(act, 'The hole is not deep. The lid would lie on the bottom of it, and nothing goes under it.') : this.#p.build('cold pit', act, have, idea)
  }
  pitAt(b: Built): Built | null { const h = this.#p.hole(); return h ? { ...b, x: h.x, z: h.z } : null }

  /** He lays something on it, in other words. undefined: it is no place where things hang. */
  lay(on: string, have: Have): string | undefined { const b = this.#hanging(on); return b && this.#hang(b, have) }
  #hang(b: Built, have: Have): string {
    const s = this.#s, hung: Have = {}, not = Object.keys(have).filter(k => !hangs(k))
    let full = false; this.#left = ''
    for (const [k, all] of Object.entries(have)) {
      const want = Math.min(all, this.#loose(k, this.#heapOf(b)?.id)) // what hangs there already is not hung up again
      if (not.includes(k) || want < 1) continue
      const n = Math.min(want, Math.floor(this.#free(b) / stuff(k).kg + 1e-6))
      if (n < want) full = true
      if (n < 1) continue
      for (const batch of this.#take(k, n, this.#heapOf(b)?.id)) { const h = this.#heapOf(b); s.heaps = h ? s.heaps.map(o => (o === h ? { ...o, has: joined(o.has, k, batch) } : o)) : [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: { [k]: batch } }]; hung[k] = (hung[k] ?? 0) + batch.n }
    }
    const name = called(b), more = not.length > 1 || (have[not[0] ?? ''] ?? 0) > 1, stays = not.length ? `The ${list(not.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))} ${more ? 'do' : 'does'} not hang there. ${more ? 'They fall' : 'It falls'} down at once, and you take ${more ? 'them' : 'it'} up again.` : '', no = full ? `There is no room for ${Object.keys(hung).length ? 'more' : 'it'} ${inOn(b, name)}.` : ''
    if (!Object.keys(hung).length) return no || stays || `It hangs ${inOn(b, name)} already.`
    const fell = this.#left + this.#p.spill() // without the basket his paws hold less
    const pieces = Object.values(hung).reduce((a, n) => a + n, 0), what = list(Object.keys(hung).map(plainOf)), p = placeAt(s.built, { x: b.x, z: b.z, in: b.id }), wet = rainAt(this.#now, s) * p.rain > 0.05
    this.#p.body.face([b.x, b.z])
    this.#p.do('hang', 0.05 + Math.min(0.4, 0.02 * pieces), { event: `Hung ${what} ${inOn(b, name)}` })
    return [`${big(words(hung))} ${many(hung) ? 'hang' : 'hangs'} ${inOn(b, name)} now.`, wet && `The rain falls on ${many(hung) ? 'them' : 'it'}.`, !wet && Object.keys(hung).some(driesUp) && (isLight(this.#now, s) ? `The wind goes round ${many(hung) ? 'them' : 'it'}.` : 'The night air is cool and damp.'), no, stays].filter(Boolean).join(' ') + fell
  }
  /** How many he has with him or beside him, without what is in the heap `not` already. */
  #loose(what: string, not?: string) { return [this.#s.carry, ...this.#p.heaps().filter(h => h.id !== not).map(h => h.has)].reduce((n, g) => n + (g[what]?.n ?? 0), 0) }
  /** Takes them from his paws first and then from what lies beside him, each part as old and as wet as it is. */
  #take(what: string, n: number, not?: string): Batch[] {
    const s = this.#s, out: Batch[] = [], from = (g: Goods): Goods => { const b = g[what], m = Math.min(n, b?.n ?? 0); if (!b || m < 1) return g; n -= m; out.push({ ...b, n: m }); const { [what]: _, ...rest } = g; return b.n > m ? { ...rest, [what]: { ...b, n: b.n - m } } : rest }
    s.carry = from(s.carry)
    for (const h of this.#p.heaps()) if (n > 0 && h.id !== not) { const has = from(h.has); s.heaps = s.heaps.flatMap(o => (o.id !== h.id ? [o] : Object.keys(has).length ? [this.#open(o, has)] : [])) }
    return out
  }

  #left = ''
  /** When the basket goes away, what was in it lies on the ground. */
  #open(h: Heap, has: Goods): Heap {
    const { into, ...rest } = h
    if (!into || has[into]) return { ...h, has }
    if (vesselOf(h)) this.#left = ` What was in the ${into} lies on the ground now.`
    return { ...rest, has }
  }

  // ---- a basket or a pot that stands there with things in it

  #standing(kind: string) { return this.#p.heaps().find(h => vesselOf(h) === kind) }
  /** The basket or the pot that he means, when he has one here. */
  #vessel(on: string): string | undefined {
    const n = on.trim().toLowerCase().replace(/^(in|into|inside|to|on) /, '').replace(/^(the|my|a|an) /, ''), k = /\b(baskets?|pots?)( of clay)?$/.test(n) && !/\b(fish|fishing)\b/.test(n) ? stuffIn(n) : undefined, has = this.#p.have()
    return k && (this.#standing(k) || has[k]) ? k : k === 'pot' ? ['dry pot', 'soft pot'].find(o => has[o]) : undefined
  }
  /** He lays something into a basket or a pot, or he puts down the basket with all that is in it. undefined: he means something else. */
  into(what: string | undefined, on: string, have: Have): string | undefined {
    const s = this.#s, flat = !on || /\b(ground|grass|floor|here)\b/i.test(on)
    if (flat) {
      const { basket, ...rest } = s.carry, loose = Object.fromEntries(Object.entries(rest).filter(([k]) => !stuff(k).tool).map(([k, b]) => [k, b.n]))
      return what === 'basket' && basket && Object.keys(loose).length ? this.#fills('basket', loose, true) : undefined
    }
    const kind = this.#p.thing(on) ? undefined : this.#vessel(on)
    if (!kind) return
    const { [kind]: _, ...goods } = have
    if (kind === 'soft pot' && Object.keys(goods).length) return SOFT
    return Object.keys(goods).length ? this.#fills(kind, goods) : undefined
  }
  #fills(kind: string, have: Have, down = false): string | undefined {
    const s = this.#s, laid: Have = {}
    let to = down ? undefined : this.#standing(kind)
    const free = VESSELS[kind]!.kg - (to ? kilos(inside(to)) : 0), more = Object.keys(have).filter(k => this.#loose(k, to?.id))
    // First he sees if anything goes in. Until then it stays in his paws.
    if (!more.length) return `It is in the ${kind} already.`
    if (!more.some(k => stuff(k).kg <= free + 1e-6)) return down ? undefined : `There is no room for it in the ${kind}.`
    if (!to) {
      const own = this.#take(kind, 1)[0]!, [x, z] = this.#spot()
      to = { id: `h${++s.made}`, x, z, into: kind, has: { [kind]: own } }; s.heaps = [...s.heaps, to]
    }
    const id = to.id, now = () => s.heaps.find(h => h.id === id)!, put = (k: string, want: number) => {
      const n = Math.min(want, this.#loose(k, id), Math.floor((VESSELS[kind]!.kg - kilos(inside(now()))) / stuff(k).kg + 1e-6))
      if (n > 0) for (const b of this.#take(k, n, id)) { s.heaps = s.heaps.map(h => (h.id === id ? { ...h, has: joined(h.has, k, b) } : h)); laid[k] = (laid[k] ?? 0) + b.n }
    }
    for (const [k, n] of Object.entries(have)) put(k, n)
    // The rest was in the basket too, so what his paws alone do not hold stays in it.
    for (const k of Object.keys(s.carry)) while (this.#p.over() && s.carry[k] && !stuff(k).tool) { const was = laid[k] ?? 0; put(k, 1); if ((laid[k] ?? 0) === was) break }
    const fell = this.#p.spill()
    this.#p.body.face([to.x, to.z])
    this.#p.body.changed(`Put ${list(Object.keys(laid).map(plainOf))} in the ${kind}`)
    return down ? `The ${kind} stands beside you now, with ${words(laid)} in it.${fell}` : `${big(words(laid))} ${many(laid) ? 'are' : 'is'} in the ${kind} now, and it stands ${this.#there(to)}.${fell}`
  }
  #there(h: Heap) { return Math.hypot(h.x - this.#s.x, h.z - this.#s.z) < 1.2 ? 'beside you' : 'there' }
  /** Free ground before him, or a little to the side. */
  #spot(): [number, number] {
    const s = this.#s, at = (i: number): [number, number] => { const a = s.heading + 0.5 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.6; return [s.x + Math.sin(a) * 0.65, s.z + Math.cos(a) * 0.65] }
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(at).find(([x, z]) => !this.#p.body.blocked(x, z) && !s.built.some(b => !b.site && !b.held && b.what !== 'line' && distanceTo(b, x, z) < 0.2) && !s.heaps.some(h => !h.in && Math.hypot(h.x - x, h.z - z) < 0.4)) ?? at(0)
  }
  /** He takes up the basket or the pot with all that is in it, if he can carry that. undefined: none stands here with something in it. */
  lift(kind: string): string | undefined {
    const s = this.#s, h = VESSELS[kind] ? this.#standing(kind) : undefined, goods = h && inside(h)
    if (!h || !goods || !Object.keys(goods).length) return
    const was = s.carry, have = Object.fromEntries(Object.entries(goods).map(([k, b]) => [k, b.n]))
    s.carry = Object.entries(h.has).reduce((g, [k, b]) => joined(g, k, b), was)
    if (this.#p.over()) { s.carry = was; return `The ${kind} is too heavy with all that is in it${Object.keys(was).length ? ' and with what you carry' : ''}. In it: ${words(have)}.` }
    s.heaps = s.heaps.filter(o => o.id !== h.id)
    this.#p.body.face([h.x, h.z]); this.#p.body.changed(`Took up the ${kind}`)
    return `You took up the ${kind}, with ${words(have)} in it.`
  }
  /** What he sees when he looks at one that stands there. */
  stands(kind: string): { text: string; at: [number, number] } | undefined {
    const h = VESSELS[kind] ? this.#standing(kind) : undefined
    if (!h) return
    const goods = inside(h), have = Object.fromEntries(Object.entries(goods).map(([k, b]) => [k, b.n])), rain = rainAt(this.#now, this.#s) * placeAt(this.#s.built, h).rain > 0.05
    return { at: [h.x, h.z], text: `The ${stuff(kind).one} stands ${this.#there(h)}. ${Object.keys(have).length ? `In it ${many(have) ? 'lie' : 'lies'} ${list(Object.entries(goods).map(([k, b]) => noted(k, b)))}.` : 'It is empty.'}${rain ? ' The rain falls into it.' : ''}` }
  }
  /** The same in one line of all that he sees round him. */
  tellsOf(h: Heap, where: string) { const goods = Object.entries(inside(h)); return goods.length ? `In a ${vesselOf(h)} that stands there (${where}): ${list(goods.map(([k, b]) => noted(k, b)))}.` : `An empty ${vesselOf(h)} stands there (${where}).` }

  // ---- in words

  /** Single finds, such as a spoon, that lie on it. */
  #finds(b: Built) { return this.#s.items.filter(i => i.on === b.id).map(i => `the ${i.name.replace(/^the /i, '')}`) }

  #goods(b: Built, h: Heap, more: string[] = []) { return list([...Object.entries(h.has).map(([k, o]) => { const damp = hangsOn(b) || k.startsWith('dried ') ? dampOf(k, o, true) : '', smells = o.old > 0.7 && !!stuff(k).food; return damp && !(k.startsWith('dried ') && damp === 'hard and dry') && !(smells && damp.startsWith('still fresh')) ? `${some(o.n, k)} (${damp}${smells ? ', and they smell old' : ''})` : noted(k, o) }), ...more]) }
  /** One line of all that he sees round him. */
  tells(b: Built, h: Heap) { return `${big(inOn(b, called(b)))}: ${this.#goods(b, h)}.` }
  /** What he sees in or on the thing that he looks at. */
  sees(b: Built): string {
    if (b.held || !roomIn(b)) return ''
    const h = this.#heapOf(b), on = inOn(b, '').startsWith('on') ? 'on' : 'in', verb = hangsOn(b) ? 'hang' : 'lie', p = placeAt(this.#s.built, { x: b.x, z: b.z, in: b.id })
    const finds = this.#finds(b), rain = rainAt(this.#now, this.#s) * p.rain > 0.05 ? ' The rain falls on it.' : ''
    if (!h) return finds.length ? ` ${big(on)} it ${finds.length > 1 ? 'lie' : 'lies'} ${list(finds)}.${rain}` : ` Nothing ${verb}s ${on} it.${p.cool > 0.5 ? COOL : ''}`
    const have = Object.fromEntries(Object.entries(h.has).map(([k, o]) => [k, o.n])), dry = hangsOn(b) && Object.keys(have).some(k => k.startsWith('dried ')) && !Object.keys(have).some(driesUp) && !Object.values(h.has).some(o => o.wet > 0.3)
    return ` ${big(on)} it ${many(have) || finds.length ? verb : `${verb}s`} ${this.#goods(b, h, finds)}.${dry ? ` The food there is hard and dry.` : ''}${rain}${p.cool > 0.5 ? COOL : ''}`
  }

  // ---- while time goes by

  /** Looked at once in a while: a line without its roof falls down, and he learns from what became dry before his eyes. */
  tick() {
    const s = this.#s
    for (const b of s.built) if (hangsOn(b)) {
      const h = this.#heapOf(b), near = Math.hypot(b.x - s.x, b.z - s.z) < SEES
      if (b.what === 'line' && !roofOver(s.built, b)) { this.#falls(b, h, near); continue }
      if (h && near && s.activity.kind !== 'sleep') for (const k of Object.keys(h.has)) if (k.startsWith('dried ')) { const raw = k.slice(6); if (!s.ways.some(w => w.key === 'dried' && w.of.includes(raw))) this.#p.learn('hang', raw) }
    }
  }
  #falls(b: Built, h: Heap | undefined, near: boolean) {
    const s = this.#s, of = Object.entries(b.mix.line?.parts ?? {}).map(([k, n]): [string, Batch] => [k, { n, old: 0, wet: 0 }]), has = of.reduce((g, [k, o]) => joined(g, k, o), h?.has ?? {})
    s.built = s.built.filter(o => o !== b)
    s.heaps = [...s.heaps.filter(o => o !== h), ...(Object.keys(has).length ? [{ id: h?.id ?? `h${++s.made}`, x: b.x, z: b.z, has }] : [])]
    if (near) s.news = [...s.news, `The line has no roof over it any more, and it fell down.${h ? ' What hung on it lies on the ground.' : ''}`].slice(-6)
    this.#p.body.changed()
  }
}

/** What he sees of the things that hang under his roof. The things themselves are heaps, so it has no file. Only with "hangs". */
export class Hangs implements Part {
  readonly name = 'hangs' as const
  #l: Lends
  constructor(l: Lends) { this.#l = l }
  tell(_s: State, _now: number): Fact[] { return [] }
  told(_keys: readonly string[], _now: number): void {}
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
