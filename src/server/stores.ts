/** The places that keep his things, as he uses them: hanging food and other things on a rack or a line, and what he sees there. The rule for what each place does is in src/shared/store.ts. */
import { howWet } from '../shared/stack.ts'
import { actOf, fill, form, fuelIn, groupIn, list, namesIn, parse, plainOf, some, stuff, stuffIn, type Action, type FormName, type Have } from '../shared/craft.ts'
import { design, builtBy, distanceTo, homesOf, outOf, roofed, vesselOf, type Batch, type Built, type Goods, type Heap } from '../shared/made.ts'
import { grows } from '../shared/grow.ts'
import { carries, hangsUnder, whyNot } from '../shared/hung.ts'
import { DEEP } from '../shared/gets.ts'
import { isLight, rainAt } from '../shared/seasons.ts'
import type { State, Then } from '../shared/state.ts'
import { inWall, isPegs, pegsFor, pegsLeft, pegsOf, pegsUsed, stillHolds, wallOf } from '../shared/pegs.ts'
import { dampOf, driesUp, isLid, hangs, hangsOn, inOn, inside, isDried, isUnder, joined, placeAt, roofOver, roomIn, VESSELS } from '../shared/store.ts'
import { wished } from '../shared/own.ts'
import { BEAM, called, roofAbove } from './begun.ts'
import { noted } from './clothes.ts'
import { worthOf } from './forage.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import type { Try } from './trying.ts'

/** What the trying lends to this file. */
type Paws = {
  over(): boolean; hole(): { x: number; z: number; r: number; deep: number } | undefined; body: Body; have(): Have; heaps(): Heap[]; spill(at?: string): string; down(what: string, on: string, n: number): string; thing(name: string, ok?: (b: Built) => boolean): Built | undefined; do(act: Action, hours: number, then: Then): void; fail(act: Action, says: string): string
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
// ---- under the roof, with "hangs"
const ROOF = /\b(roof|beams?|rafters?|shelter|house|home|hut|lean.?to|ridge|cover|thatch|ceiling|leaning (sticks|poles))\b/, STICKS = /\b(poles?|sticks?|posts?|branch(es)?)\b/
/** He wants it up in the air: "to dry", "high". Or on something that he names: "a line of herbs", "to a pole". */
const AIRY = /\b(hang\w*|hung|high|dry(ing)?|dries)\b/, TIED = /\b(line|row|string) of\b|\b(to|on|onto|from|between|across|along) (a |an |the |my |one |two |some )?(\w+ )?(poles?|sticks?|posts?|branch(es)?|line|rope|string|cord|vines?)\b/
/** The roof itself is his work, or it goes to another place. */
const MENDS = /\b(gaps?|holes?|clos(e|es|ed|ing)|mend\w*|repair\w*|patch\w*|thicker|curtain|door|(rain|wind) (out|off|away)|against the (rain|wind))\b/, AWAY = /\b(fire|flames?|ash|coals?|smoke|trees?|ground|floor|bed|nest|stones?|rocks?|water|box|shelf|table|bush(es)?)\b/
/** "Shelf in the shelter", "bed under the roof": what he names first is where it goes, and that is another thing. "High above the ground" is not the ground. */
const HEAD = / (by|near|beside|next to|in|inside|of|at|under|in front of|behind|with|outside|close to)\b.*$/, HOLDS = /\b(baskets?|pots?|bench|chair|pit|hole|storehouse)\b/, OFF = /\b(above|off) (the )?(ground|floor)\b/g
/** He is on his way with it. "Bring them in and hang them up" is both, and then it hangs. */
const CARRIES = /\b(carr(y|ies|ied|ying)|bring\w*|tak(e|es|ing)|walk\w*)\b/
const elsewhere = (on: string) => { const head = on.replace(/^\s*(on|onto|in|inside|under|at|to)\s+/, '').replace(HEAD, ''); return AWAY.test(head) || HOLDS.test(head) }
const NO_WISH: readonly string[] = ['line', 'rope', 'drying rack', 'some roof', 'some shelter'], UP: ReadonlySet<Action> = new Set([...HANGS, 'weave']), TOO = new Set(['basket', 'rope', 'stone axe', 'digging stick', 'spear'])
const dries = (k: string) => driesUp(k) || isDried(k), manyOf = (k: string) => /[^s]s$/.test(k.replace(/ of .*/, ''))
const PULLS = 0.008 // of wear, for each kilo that he hangs on a peg
const COOL = ' The air in it is cool, and it smells of earth.'
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), kilos = (g: Goods) => Object.entries(g).reduce((n, [k, b]) => n + stuff(k).kg * b.n, 0)
const many = (h: Have) => { const all = Object.values(h); return all.length > 1 || all[0]! > 1 }
const words = (h: Have) => list(Object.entries(h).map(([k, n]) => some(n, k)))

const SOFT = 'The clay of the pot is still soft. It bends when you lay something in it, so you take that out again.'

const SIDE_OF = /^\s*(beside|by|near|close to|next to|in front of|behind|outside)\b/i

export class Stores {
  #p: Paws
  constructor(paws: Paws) { this.#p = paws }
  get #s() { return this.#p.body.state }
  get #now() { return this.#p.body.now() }
  #heapOf(b: Built) { return this.#s.heaps.find(h => h.in === b.id) }
  /** How many more of this go there. On pegs each thing has its own, and the kilos count only there. */
  #fits(b: Built, k: string) { return isPegs(b) ? Math.max(0, Math.floor((pegsLeft(b) - pegsUsed(this.#heapOf(b)?.has ?? {})) / pegsFor(k))) : Math.floor(this.#free(b) / stuff(k).kg + 1e-6) }
  #free(b: Built) { return (isUnder(b) ? hangsUnder(b, this.#s.built) : roomIn(b)) - kilos(this.#heapOf(b)?.has ?? {}) }

  /** Hanging things on the rack or the line, or a new line under his roof. undefined: he means something else. */
  attempt(t: Try): string | undefined { return this.#onRack(t) ?? (grows('hangs') ? this.#toRoof(t) : undefined) }
  #onRack(t: Try): string | undefined {
    const idea = (t.idea ?? '').trim(), all = this.#p.have(), act = actOf(t.action, idea, all), have: Have = {}
    const lid = act && this.#lid(act, t, all, idea)
    if (lid) return lid
    if (!act || !HANGS.has(act)) return
    const house = t.on && !SIDE.test(t.on) && (act === 'stack' || /^(put|place|lay)\b/i.test(t.action)) && (!idea || KEEPS.test(idea)) && !namesIn(idea).some(o => o.first) ? this.#p.thing(t.on, b => b.what === 'storehouse' && b.left <= 0) : undefined, inIt = house ? t.things.map(o => parse(o)) : []
    if (inIt.length && inIt.every(p => p && this.#s.carry[p.what])) return inIt.map(p => this.#p.down(p!.what, t.on!, p!.n || Infinity)).join(' ')
    if (act === 'stack' && t.on && (!idea || KEEPS.test(idea))) { const kind = this.#p.thing(t.on) ? undefined : this.#vessel(t.on), goods: Have = {}; if (kind) { for (const o of t.things) { const p = parse(o); if (!p || !all[p.what]) return; if (p.what !== kind) goods[p.what] = Math.min(all[p.what]!, p.n || all[p.what]!) } if (Object.keys(goods).length) return this.#fills(kind, goods, false, undefined, t.on) } }
    for (const o of t.things) { const p = parse(o) ?? groupIn(o, k => all[k]), n = p && all[p.what]; if (n) have[p.what] = Math.min(n, (have[p.what] ?? 0) + (p.n || n)); else if (!this.#hanging(o)) return }
    if (!Object.keys(have).length) return
    const place = [t.on, t.where].filter(Boolean).join(' '), airy = Object.keys(have).every(k => driesUp(k)) && (act === 'hang' || act === 'dry') && !ELSE.test(`${place} ${idea}`.toLowerCase()) && !namesIn(idea).some(o => o.first && o.what !== 'drying rack' && o.what !== 'line')
    // A vine that goes round what he hangs up is not what he hangs up.
    const main = Object.fromEntries(Object.entries(have).filter(([k]) => (stuff(k).bend ?? 0) < 1)), goods = Object.keys(main).length ? main : have
    // "Beside the rack" is the ground there, and "a second rack" is no work with the first one.
    const said = ONE_MORE.test(idea) ? undefined : this.#hanging([t.on, t.where].filter(o => o && !SIDE.test(o)).join(' ')) ?? t.things.map(o => (parse(o) ? undefined : this.#hanging(o))).find(b => b), line = said ? undefined : this.#line(act, have, `${place} ${idea}`.toLowerCase(), idea)
    if (line) return line
    const named = said ?? (/\b(rack|line)\b/i.test(idea) && !ONE_MORE.test(idea) && !namesIn(idea).some(o => o.first && o.what !== 'drying rack' && o.what !== 'line' && o.what !== 'shelf') ? this.#hanging(idea.replace(NEAR_IT, ' ')) : undefined)
    const b = named ?? (airy ? this.#s.built.filter(b => !b.held && hangsOn(b) && !isPegs(b) && roomIn(b) && this.#free(b) >= 0.05 && distanceTo(b, this.#s.x, this.#s.z) < BESIDE).sort((a, b) => distanceTo(a, this.#s.x, this.#s.z) - distanceTo(b, this.#s.x, this.#s.z))[0] : undefined)
    if (!b) return
    if (act !== 'hang' && act !== 'dry' && /\b(bigg|larg|wid|high|tall)er\b|\bextend/i.test(idea) && Object.keys(have).some(k => stuff(k).long && (stuff(k).stiff ?? 0) > 0.5)) return b.wear > 0.1 ? undefined : this.#p.fail(act, `The ${called(b)} is whole, and no more sticks go into it. It stays as large as it is.`) // he makes the rack itself larger, and hangs nothing up
    // The rack that is only in his idea says where he works ("wood for a fire beside the rack"), when nothing that he took can hang there.
    // And grass that binds the sticks of the rack is work on it, and does not hang there to dry.
    return (b !== said && b === named && !Object.keys(goods).some(hangs)) || (!Object.keys(have).some(k => driesUp(k) || stuff(k).food) && (b.what === 'drying rack' ? act !== 'hang' && act !== 'dry' && (ON_RACK.test(idea) || WORKS.test(idea.toLowerCase())) && (act === 'tie' || act === 'weave' || !Object.keys(goods).every(hangs)) : act === 'tie' && WORKS.test(idea.toLowerCase()) && Object.keys(have).some(k => (stuff(k).bend ?? 0) > 0))) ? undefined : this.#hang(b, goods)
  }
  #hanging(name: string) { return name.trim() ? this.#p.thing(name, b => hangsOn(b) && !isUnder(b) && b.left <= 0) : undefined }

  /** What dries, and what he can hang up, goes under his roof. For all words that mean this there is one end that is true and stays: it hangs there, or the one reason why it does not. undefined: he means something else, or no roof is here and the air does it as always. */
  #toRoof(t: Try): string | undefined {
    const s = this.#s, idea = (t.idea ?? '').trim(), all = this.#p.have(), act = actOf(t.action, idea, all), have: Have = {}, on = (t.on ?? '').toLowerCase(), place = `${on} ${SIDE_OF.test(t.where ?? '') ? '' : t.where ?? ''}`.toLowerCase()
    if (!act || !UP.has(act) || SIDE_OF.test(on) || elsewhere(on)) return
    const does = `${t.action} ${idea}`.toLowerCase()
    if (CARRIES.test(does) && !AIRY.test(idea.toLowerCase())) return
    let words = `${place} ${idea}`.toLowerCase()
    for (const [i, o] of [...t.things, t.on ?? ''].entries()) {
      const p = parse(o) ?? groupIn(o, k => all[k]), k = p && (all[p.what] ? p.what : `dried ${p.what}`), n = k && all[k]
      if (n) have[k] = Math.min(n, (have[k] ?? 0) + (p.n || n)); else if (i < t.things.length) { if (!ROOF.test(o) && !STICKS.test(o)) return; words += ` ${o.toLowerCase()}` }
    }
    const roof = ROOF.test(words), airs = act === 'hang' || act === 'dry', tied = TIED.test(words) || STICKS.test(on), airy = tied || AIRY.test(words), up = Object.keys(have).filter(k => dries(k) || (act === 'hang' && roof && TOO.has(k)))
    if (!up.length || !(airs || (roof && !['spread', 'stack'].includes(act)) || (airy && (roof || !['spread', 'stack'].includes(act)))) || MENDS.test(words) || (!roof && AWAY.test(words.replace(OFF, '')))) return
    if (namesIn(idea).some(o => o.first && !NO_WISH.includes(o.what)) || (wished(idea)?.sure && !airs && !airy) || (!up.some(dries) && (WORKS.test(words) || wished(idea)?.sure))) return
    const h = this.#roofNear(), b = h && carries(h)
    if (h && b && hangsUnder(b, s.built)) { const rest = Object.keys(have).filter(k => !up.includes(k)); return this.#hang(b, Object.fromEntries(up.map(k => [k, have[k]!])), rest) }
    // Long grass goes into a cover that is not whole, with what is between it.
    if ((airs && !roof && !(h && tied)) || (h && act === 'weave' && t.things.some(o => (stuff(parse(o)?.what ?? 'stone').leafy ?? 0) > 0.4))) return
    return this.#p.fail(act, whyNot(h?.parts[0], s.built))
  }
  /** The home beside him: one with a roof first, and then the nearest. */
  #roofNear() { const s = this.#s, off = (h: { x: number; z: number }) => Math.hypot(h.x - s.x, h.z - s.z), has = (h: { parts: Built[] }) => Number(hangsUnder(h.parts[0]!, s.built) > 0); return homesOf(s.built).filter(h => distanceTo(h.parts[0]!, s.x, s.z) < BESIDE).sort((a, b) => has(b) - has(a) || off(a) - off(b))[0] }

  /** Vines or a rope from one side to the other, under a roof that is there. */
  #line(act: Action, have: Have, said: string, idea: string): string | undefined {
    if (!form('line').by.includes(act) || fill(form('line'), have).short || Object.keys(have).some(k => (stuff(k).bend ?? 0) < 1) || !this.#means(said, idea) || (grows('sense') && BEAM.test(said) && !ALINE.test(said) && !HANGING.test(said) && !/\b(across|between|along|from)\b/.test(said)) /* a rope round one beam goes to no other side */ || namesIn(idea).some(o => o.first && !['line', 'rope', 'drying rack', 'shelf'].includes(o.what))) return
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
  lay(on: string, have: Have): string | undefined {
    const b = this.#hanging(on)
    if (b || !grows('hangs') || !ROOF.test(on.toLowerCase()) || /^\s*(in|into|inside|at)\b/i.test(on) || elsewhere(on.toLowerCase()) || !Object.keys(have).every(dries)) return b && this.#hang(b, have)
    const h = this.#roofNear(), to = h && carries(h)
    return h && (to && hangsUnder(to, this.#s.built) ? this.#hang(to, have) : `${whyNot(h.parts[0], this.#s.built)} You still hold ${words(have)}.`)
  }
  /** With "sense": he wants to dry what never dries, and it lay in the air for long already. Then he sees that it is as it was, once in a while. Else nothing. */
  firm(kinds: string[]): string {
    return onceOf(this.#p.body, kinds.map(k => { const b = [this.#s.carry, ...this.#p.heaps().map(h => h.has)].flatMap(g => g[k] ?? []).sort((a, b) => b.old - a.old)[0]; return b && firmOf(k, b, '', TRIES_AGAIN) }))
  }
  /** With "sense": he cooked it, and it does not stay good as long as before. Once in a while. */
  cooked(kinds: string[]): string { return onceOf(this.#p.body, kinds.map(k => soonOf(`cooked ${k}`))) }
  /** With "sense": he goes on with the drying, and the rack itself is whole. Then he sees how far that food is. */
  drying(b: Built, words: string): string {
    const k = hangsOn(b) && grows('sense') ? words.toLowerCase().split(/[^a-z]+/).map(o => stuffIn(o)!).find(k => stuff(k)?.food) : undefined
    return !k ? '' : this.#heapOf(b)?.has[k] ? this.sees(b) : driesUp(k) || isDried(k) || !this.#p.have()[k] ? '' : ` ${this.#stays([k])}`
  }
  /** With "sense": he turns food round, so that the other side dries. undefined: it is no food. */
  turned(kinds: string[]): string | undefined {
    if (!kinds.every(k => stuff(k).food)) return
    const have = this.#p.have(), wet = kinds.filter(k => !driesUp(k) && !isDried(k)), on = this.#s.built.find(b => hangsOn(b) && kinds.some(k => this.#heapOf(b)?.has[k]) && distanceTo(b, this.#s.x, this.#s.z) < BESIDE)
    return `You turn the ${list(kinds.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))} round.${wet.length ? ` ${this.#stays(wet)}` : on ? this.sees(on) : ''}`
  }
  /** The first time that he hangs or lays it to dry he sees it already. Empty for what dries, or is dry. */
  never(kinds: string[]): string { const wet = kinds.filter(k => stuff(k).food && !driesUp(k) && !isDried(k) && !k.startsWith('cooked ')); return grows('sense') && wet.length ? this.#stays(wet) : '' }
  /** What the air never dries: the water stays in it. */
  #stays(kinds: string[]): string {
    const have = this.#p.have(), more = kinds.length > 1 || (have[kinds[0]!] ?? 0) > 1, them = list(kinds.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))
    return `The ${them} ${more ? 'do' : 'does'} not dry in the air. ${more ? 'They stay' : 'It stays'} as heavy as before, on each side.`
  }
  /** rest: what he named with it, and what does not hang. */
  #hang(b: Built, have: Have, rest: string[] = []): string {
    const s = this.#s, hung: Have = {}, not = Object.keys(have).filter(k => !hangs(k))
    let full = false; this.#left = ''
    for (const [k, all] of Object.entries(have)) {
      const want = Math.min(all, this.#loose(k, this.#heapOf(b)?.id)) // what hangs there already is not hung up again
      if (not.includes(k) || want < 1) continue
      const n = Math.min(want, this.#fits(b, k))
      if (n < want) full = true
      if (n < 1) continue
      for (const batch of this.#take(k, n, this.#heapOf(b)?.id)) { const h = this.#heapOf(b); s.heaps = h ? s.heaps.map(o => (o === h ? { ...o, has: joined(o.has, k, batch) } : o)) : [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: { [k]: batch } }]; hung[k] = (hung[k] ?? 0) + batch.n }
    }
    if (isUnder(b)) return this.#underRoof(b, have, hung, full, rest)
    const name = called(b), more = not.length > 1 || (have[not[0] ?? ''] ?? 0) > 1, stays = not.length ? `The ${list(not.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))} ${more ? 'do' : 'does'} not hang there. ${more ? 'They fall' : 'It falls'} down at once, and you take ${more ? 'them' : 'it'} up again.${this.firm(not) || (this.never(not) && ` ${this.never(not)}`)}` : '', no = full ? `There is no room for ${Object.keys(hung).length ? 'more' : 'it'} ${inOn(b, name)}.` : ''
    if (!Object.keys(hung).length) return no || stays || `It hangs ${inOn(b, name)} already.`
    const fell = this.#left + this.#p.spill(b.id) // without the basket his paws hold less
    const pieces = Object.values(hung).reduce((a, n) => a + n, 0), what = list(Object.keys(hung).map(plainOf)), p = placeAt(s.built, { x: b.x, z: b.z, in: b.id }), wet = rainAt(this.#now, s) * p.rain > 0.05
    if (isPegs(b)) s.built = s.built.map(o => (o.id === b.id ? { ...o, wear: Math.min(0.95, o.wear + PULLS * (1.3 - o.craft) * Object.entries(hung).reduce((n, [k, m]) => n + stuff(k).kg * m, 0)) } : o)) // each time that he hangs something up they sit a little looser
    this.#p.body.face([b.x, b.z])
    this.#p.do('hang', 0.05 + Math.min(0.4, 0.02 * pieces), { event: `Hung ${what} ${inOn(b, name)}` })
    return [`${big(words(hung))} ${many(hung) ? 'hang' : 'hangs'} ${inOn(b, name)} now.`, wet && `The rain falls on ${many(hung) ? 'them' : 'it'}.`, !wet && Object.keys(hung).some(driesUp) && (isLight(this.#now, s) ? `The wind goes round ${many(hung) ? 'them' : 'it'}.` : 'The night air is cool and damp.'), no, stays].filter(Boolean).join(' ') + fell
  }
  /** On this thing of his, on which things hang. */
  onto(b: Built, have: Have): string { return this.#hang(b, have) }
  /** With "sense": he hangs it on the beams, whatever he wants with it there. undefined: it does not hang, or no roof is over them. */
  fromBeams(have: Have): string | undefined { const h = this.#roofNear(), b = h && carries(h); return b?.what === 'beams' && hangsUnder(b, this.#s.built) && Object.keys(have).every(hangs) ? this.#hang(b, have) : undefined }
  /** The same under his roof, in words. */
  #underRoof(b: Built, have: Have, hung: Have, full: boolean, rest: string[]): string {
    const s = this.#s, them = (h: Have) => list(Object.entries(h).map(([k, n]) => (n === 1 ? stuff(k).one : plainOf(k)))), hang = (h: Have) => (Object.keys(h).length > 1 || Object.values(h)[0]! > 1 ? 'hang' : 'hangs')
    const from = b.what === 'beams' ? 'beams' : 'sticks', no = full ? `No more hangs under your roof. The ${from} are full.` : '', p = placeAt(s.built, { x: b.x, z: b.z, in: b.id }), it = hang(hung) === 'hang' ? 'them' : 'it'
    if (!Object.keys(hung).length) return no || `The ${them(have)} ${hang(have)} under your roof already.`
    const fell = this.#left + this.#p.spill(b.id)
    this.#p.body.face([b.x, b.z]); this.#p.do('hang', 0.05 + Math.min(0.4, 0.02 * Object.values(hung).reduce((a, n) => a + n, 0)), { event: `Hung ${list(Object.keys(hung).map(plainOf))} ${inOn(b, '')}` })
    const other = rest.length ? `The ${list(rest.map(k => (this.#p.have()[k] === 1 ? stuff(k).one : plainOf(k))))} ${rest.length > 1 || (this.#p.have()[rest[0]!]! > 1 && manyOf(plainOf(rest[0]!))) ? 'stay as they are' : 'stays as it is'}.${this.firm(rest) || (this.never(rest) && ` ${this.never(rest)}`)}` : ''
    return [`The ${them(hung)} ${hang(hung)} from the ${from} under your roof.`, p.rain < 0.1 ? `The rain does not reach ${it}.` : p.rain < 0.3 ? `When it rains, only a little of it comes through to ${it}.` : p.rain < 0.55 ? `When it rains, some of it comes through to ${it}.` : `The ${roofAbove(s.built, b.x, b.z)} is thin, and when it rains, much of it comes through to ${it}.`, no, other].filter(Boolean).join(' ') + fell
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

  /** said: his words for it. */
  #standing(kind: string, said = '') { const all = this.#p.heaps().filter(h => vesselOf(h) === kind); return this.named(all, said) ?? all[0] }
  /** "The empty basket", "the full basket" and "the basket with the roots" are not the one that only stands nearer. undefined: his words do not say which one, or it is not among these. */
  named(all: readonly Heap[], words: string): Heap | undefined {
    const said = words.toLowerCase(), has = (h: Heap) => Object.keys(inside(h)), named = said.split(/\bbasket\b|\bpot\b/)[1]?.split(/,|\band\b|\bor\b|\b(?:with|full of|of|holding)\b/).map(o => stuffIn(o)).filter(k => k)
    return /\bempty\b/.test(said) ? all.find(h => !has(h).length) : named?.length ? all.find(h => named.every(k => has(h).includes(k!))) ?? all.find(h => named.some(k => has(h).includes(k!))) : /\b(full|all|everything|what)\b/.test(said) ? all.find(h => has(h).length) : undefined
  }
  /** "The basket with the leaves", "the basket and all that is in it", "the empty basket": he means the whole of it. Which kind it is. near: he takes it from among these, and "a basket of leaves" is only an amount of leaves when none of them has leaves in it. */
  whole(thing: string, near?: readonly Heap[]): string | undefined {
    const [, own] = /^(?:(?:the|my|a|this|that|one|1|whole|full|empty) )*(basket|(?:dry )?pot)(?: (?:with|full of|of(?! clay)|holding|and (?:all|everything|what)|that|which) .+)?$/.exec(thing.trim().toLowerCase()) ?? []
    const much = near && /\b(?:basket|pot) (?:full )?of (?!clay)/i.test(thing) && !this.named(near.filter(h => vesselOf(h) === own), thing)
    return own && !much && !this.#p.thing(thing) ? own : undefined
  }
  /** The basket or the pot that he means, when he has one here. */
  #vessel(on: string): string | undefined {
    const n = on.trim().toLowerCase().replace(/^(in|into|inside|to|on top of|onto|on|over) /, '').replace(/^(the|my|a|an) /, ''), k = /\b(baskets?|pots?)( of clay)?$/.test(n) && !/\b(fish|fishing)\b/.test(n) ? stuffIn(n) : undefined, has = this.#p.have()
    return k && (this.#standing(k) || has[k]) ? k : k === 'pot' ? ['dry pot', 'soft pot'].find(o => has[o]) : undefined
  }
  /** He lays something into a basket or a pot, or he puts down the basket with all that is in it. undefined: he means something else. */
  into(what: string | undefined, on: string, have: Have, at?: [number, number]): string | undefined {
    const s = this.#s, flat = !on || /\b(ground|grass|floor|here)\b/i.test(on)
    if (flat) {
      const { basket, ...rest } = s.carry, loose = Object.fromEntries(Object.entries(rest).filter(([k]) => !stuff(k).tool).map(([k, b]) => [k, b.n]))
      return what === 'basket' && basket && Object.keys(loose).length ? this.#fills('basket', loose, true, at) : undefined
    }
    const kind = this.#p.thing(on) ? undefined : this.#vessel(on)
    if (!kind) return
    const { [kind]: _, ...goods } = have
    if (kind === 'soft pot' && Object.keys(goods).length) return SOFT
    return Object.keys(goods).length ? this.#fills(kind, goods, false, undefined, on) : undefined
  }
  /** at: where the basket that he puts down stands then. */
  #fills(kind: string, have: Have, down = false, at?: [number, number], said = ''): string | undefined {
    const s = this.#s, laid: Have = {}
    let to = down ? undefined : this.#standing(kind, said)
    const free = VESSELS[kind]!.kg - (to ? kilos(inside(to)) : 0), more = Object.keys(have).filter(k => this.#loose(k, to?.id))
    // First he sees if anything goes in. Until then it stays in his paws.
    if (!more.length) return `It is in the ${kind} already.`
    if (!more.some(k => stuff(k).kg <= free + 1e-6)) return down ? undefined : `There is no room for it in the ${kind}.`
    if (!to) {
      const own = this.#take(kind, 1)[0]!, [x, z] = at ?? this.#spot()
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
    const under = Object.keys(inside(now())).some(k => !isLid(k)) && Object.keys(laid).every(isLid)
    if (grows('sense') && !down && kind === 'basket' && under) return `${big(words(laid))} ${many(laid) ? 'lie' : 'lies'} over what is in the ${kind} now, and ${many(laid) ? 'they keep' : 'it keeps'} most of the rain off. The ${kind} stands ${this.#there(to)}.${fell}`
    return down ? `The ${kind} stands ${grows('sense') ? this.#there(to) : 'beside you'} now, with ${words(laid)} in it.${fell}` : `${big(words(laid))} ${many(laid) ? 'are' : 'is'} in the ${kind} now, and it stands ${this.#there(to)}.${fell}`
  }
  #there(h: Heap) { const roof = this.roof(h); return `${Math.hypot(h.x - this.#s.x, h.z - this.#s.z) < 1.2 ? 'beside you' : 'there'}${roof && `, ${roof}`}` }
  /** With "sense", when he has a roof: is this spot under it? Else he believes that all of his things are. */
  roof(h: { x: number; z: number }): '' | 'under your roof' | 'in the open' { const built = this.#s.built; return !grows('sense') || !homesOf(built).some(roofed) ? '' : roofOver(built, h) ? 'under your roof' : 'in the open' }
  #rainsInto(h: Heap) { return rainAt(this.#now, this.#s) * placeAt(this.#s.built, h).rain > 0.05 ? (this.roof(h) === 'under your roof' ? ' Some of the rain comes through and falls into it.' : ' The rain falls into it.') : '' }
  /** Free ground before him, or a little to the side. */
  #spot(): [number, number] {
    const s = this.#s, at = (i: number): [number, number] => { const a = s.heading + 0.5 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.6; return [s.x + Math.sin(a) * 0.65, s.z + Math.cos(a) * 0.65] }
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(at).find(([x, z]) => !this.#p.body.blocked(x, z) && !s.built.some(b => !b.site && !b.held && b.what !== 'line' && distanceTo(b, x, z) < 0.2) && !s.heaps.some(h => !h.in && Math.hypot(h.x - x, h.z - z) < 0.4)) ?? at(0)
  }
  /** He takes up the basket or the pot with all that is in it, if he can carry that. undefined: none stands here with something in it. */
  lift(kind: string, said = ''): string | undefined {
    const s = this.#s, h = VESSELS[kind] ? this.#standing(kind, said) : undefined, goods = h && inside(h), empty = !Object.keys(goods ?? {}).length
    if (!h || !goods || (empty && this.#standing(kind) === h)) return
    const was = s.carry, have = Object.fromEntries(Object.entries(goods).map(([k, b]) => [k, b.n]))
    s.carry = Object.entries(h.has).reduce((g, [k, b]) => joined(g, k, b), was)
    if (this.#p.over()) { s.carry = was; return `The ${kind} is too heavy with all that is in it${Object.keys(was).length ? ' and with what you carry' : ''}. In it: ${words(have)}.` }
    s.heaps = s.heaps.filter(o => o.id !== h.id)
    const finds = this.#finds(h); s.items = s.items.map(i => { if (i.on !== h.id) return i; const { on: _, ...rest } = i; return rest }) // his paws do not hold them too
    this.#p.body.face([h.x, h.z]); this.#p.body.changed(`Took up the ${kind}`)
    return `You took up the ${empty ? `empty ${kind}` : `${kind}, with ${words(have)} in it`}.${finds.length ? ` ${big(list(finds))} ${finds.length > 1 ? 'fall' : 'falls'} out and ${finds.length > 1 ? 'lie' : 'lies'} on the ground.` : ''}`
  }
  /** What he sees when he looks at one that stands there. */
  stands(kind: string, said = ''): { text: string; at: [number, number] } | undefined {
    const h = VESSELS[kind] ? this.#standing(kind, said) : undefined
    if (!h) return
    const goods = inside(h), finds = this.#finds(h), have = Object.fromEntries(Object.entries(goods).map(([k, b]) => [k, b.n]))
    return { at: [h.x, h.z], text: `The ${stuff(kind).one} stands ${this.#there(h)}. ${Object.keys(have).length || finds.length ? `In it ${many(have) || Object.keys(have).length + finds.length > 1 ? 'lie' : 'lies'} ${list([...Object.entries(goods).map(([k, b]) => noted(k, b)), ...finds])}.` : 'It is empty.'}${this.#rainsInto(h)}` }
  }
  /** The same in one line of all that he sees round him. */
  tellsOf(h: Heap, where: string) { const goods = Object.entries(inside(h)), at = [where, this.roof(h)].filter(Boolean).join(', '); return `${goods.length ? `In a ${vesselOf(h)} that stands there (${at}): ${list(goods.map(([k, b]) => noted(k, b)))}.` : `An empty ${vesselOf(h)} stands there (${at}).`}${grows('sense') ? this.#rainsInto(h) : ''}` }

  // ---- in words

  /** Single finds, such as a spoon, that lie on it. */
  #finds(b: { id: string }) { return this.#s.items.filter(i => i.on === b.id).map(i => `the ${i.name.replace(/^the /i, '')}`) }

  /** A single find goes on a tray, on a shelf, in a box or in the basket, as his other things do. done: where it is then. undefined: no such thing of his is here. */
  keepsFind(on: string, item: State['items'][number]): { says: string; done?: string } | undefined {
    const s = this.#s, b = this.#p.thing(on), kind = b ? undefined : this.#vessel(on), h = kind ? this.#standing(kind, on) : undefined, at = b ?? h
    if (!at) return
    if (b && (!roomIn(b) || b.store || hangsOn(b) || b.what === 'fish trap')) return { says: `The ${item.name} does not stay on the ${called(b)}. You still hold it.` }
    const n = s.items.filter(i => i.on === at.id).length, off = b ? 0.12 : 0.05
    Object.assign(item, { x: at.x + off * Math.sin(n * 2.4), z: at.z + off * Math.cos(n * 2.4), on: at.id })
    this.#p.body.face([at.x, at.z])
    const done = this.whereFind(at.id)
    return { done, says: `The ${item.name} is ${done} now.` }
  }
  /** "on the shelf", "in the basket". */
  whereFind(id: string): string { const b = this.#s.built.find(b => b.id === id), h = b ? undefined : this.#s.heaps.find(h => h.id === id), v = h && vesselOf(h); return b ? (design(b.what).surface ? `on the ${b.name}` : inOn(b, b.name)) : v ? `in the ${v}` : 'on the ground' }

  #goods(b: Built, h: Heap, more: string[] = []) { return list([...Object.entries(h.has).map(([k, o]) => { const damp = hangsOn(b) || k.startsWith('dried ') ? dampOf(k, o, true) : '', smells = o.old > 0.7 && !!stuff(k).food; return damp && !(k.startsWith('dried ') && damp === 'hard and dry') && !(smells && damp.startsWith('still fresh')) ? `${some(o.n, k)} (${damp}${smells ? ', and they smell old' : ''})` : b.store ? `${some(o.n, k)} (${howWet(o.wet)})` : grows('sense') && hangsOn(b) && fuelIn(k) > 0 && !stuff(k).food && o.wet <= 0.1 ? `${some(o.n, k)} (dry)` : noted(k, o) }), ...more]) }
  /** One line of all that he sees round him. */
  tells(b: Built, h: Heap) { return `${big(inOn(b, called(b), this.#s.built))}: ${this.#goods(b, h)}.` }
  /** What he sees in or on the thing that he looks at. */
  sees(b: Built): string {
    if (b.site) { const h = homesOf(this.#s.built).find(h => h.id === b.site), c = h && carries(h), up = c && [c.what, 'cover', 'roof', 'floor'].includes(b.what) ? this.#heapOf(c) : undefined; return up ? ` ${big(inOn(c!, '', this.#s.built))} ${many(Object.fromEntries(Object.entries(up.has).map(([k, o]) => [k, o.n]))) ? 'hang' : 'hangs'} ${this.#goods(c!, up)}.` : '' }
    if (b.held || !roomIn(b)) return ''
    const h = this.#heapOf(b), on = inOn(b, '').startsWith('on') ? 'on' : 'in', verb = hangsOn(b) ? 'hang' : 'lie', p = placeAt(this.#s.built, { x: b.x, z: b.z, in: b.id })
    const it = isPegs(b) && pegsOf(b) > 1 ? 'them' : 'it', finds = this.#finds(b), rain = rainAt(this.#now, this.#s) * p.rain > 0.05 ? (b.store && p.rain < 0.5 ? ' It rains, and the water runs off the cover.' : ' The rain falls on it.') : ''
    if (!h) return finds.length ? ` ${big(on)} it ${finds.length > 1 ? 'lie' : 'lies'} ${list(finds)}.${rain}` : ` Nothing ${verb}s ${on} ${it}.${p.cool > 0.5 ? COOL : ''}`
    const have = Object.fromEntries(Object.entries(h.has).map(([k, o]) => [k, o.n])), dry = hangsOn(b) && Object.keys(have).some(k => k.startsWith('dried ')) && !Object.keys(have).some(driesUp) && !Object.values(h.has).some(o => o.wet > 0.3)
    return ` ${big(on)} ${it} ${many(have) || finds.length ? verb : `${verb}s`} ${this.#goods(b, h, finds)}.${dry ? ` The food there is hard and dry.` : ''}${rain}${p.cool > 0.5 ? COOL : ''}`
  }

  // ---- while time goes by

  /** Looked at once in a while: a line without its roof falls down, and he learns from what became dry before his eyes. */
  tick() {
    const s = this.#s
    for (const b of s.built) if (hangsOn(b)) {
      const h = this.#heapOf(b), near = Math.hypot(b.x - s.x, b.z - s.z) < SEES
      if (isPegs(b)) { this.#breaks(b, h, near); continue }
      if (b.what === 'line' && !roofOver(s.built, b)) { this.#falls(b, h, near); continue }
      if (h && near && s.activity.kind !== 'sleep') for (const k of Object.keys(h.has)) if (k.startsWith('dried ')) { const raw = k.slice(6); if (!s.ways.some(w => w.key === 'dried' && w.of.includes(raw))) this.#p.learn('hang', raw) }
    }
  }
  /** A peg broke, or the wall is gone: what hung there lies on the floor below it. */
  #breaks(b: Built, h: Heap | undefined, near: boolean) {
    const s = this.#s, a = s.activity, wall = inWall(b), news = (says: string) => { if (near && a.kind !== 'sleep') s.news = [...s.news, says].slice(-6); this.#p.body.changed() }
    if (a.kind === 'try' && a.then.own?.id === b.id) return
    if (!stillHolds(wallOf(b, homesOf(s.built)))) {
      const n = pegsLeft(b), has = n ? joined(h?.has ?? {}, 'stick', { n, old: 0, wet: 0 }) : h?.has ?? {}
      this.#p.body.grown?.ties?.ended(b.id)
      s.built = s.built.filter(o => o.id !== b.id)
      s.heaps = [...s.heaps.filter(o => o !== h), ...(Object.keys(has).length ? [{ id: h?.id ?? `h${++s.made}`, x: b.x, z: b.z, has }] : [])]
      return news(`The pegs ${wall} have no hold any more, and they fell out.${h ? ' What hung on them lies on the floor.' : ''}`)
    }
    if (!h) return
    let over = pegsUsed(h.has) - pegsLeft(b), has = h.has, fell: Goods = {}
    for (const k of Object.keys(h.has).reverse()) while (over > 0 && has[k]) { const o = has[k], { [k]: _, ...rest } = has; fell = joined(fell, k, { ...o, n: 1 }); has = o.n > 1 ? { ...has, [k]: { ...o, n: o.n - 1 } } : rest; over -= pegsFor(k) }
    if (!Object.keys(fell).length) return
    s.heaps = [...s.heaps.flatMap(o => (o !== h ? [o] : Object.keys(has).length ? [{ ...h, has }] : [])), { id: `h${++s.made}`, x: b.x, z: b.z, has: fell }]
    const what = list(Object.entries(fell).map(([k, o]) => (o.n > 1 ? plainOf(k) : stuff(k).one)))
    news(`A peg broke ${wall}, and the ${what} fell down. ${Object.keys(fell).length > 1 || Object.values(fell)[0]!.n > 1 ? 'They lie' : 'It lies'} on the floor there now.`)
  }
  #falls(b: Built, h: Heap | undefined, near: boolean) {
    const s = this.#s, of = Object.entries(b.mix.line?.parts ?? {}).map(([k, n]): [string, Batch] => [k, { n, old: 0, wet: 0 }]), has = of.reduce((g, [k, o]) => joined(g, k, o), h?.has ?? {})
    s.built = s.built.filter(o => o !== b)
    s.heaps = [...s.heaps.filter(o => o !== h), ...(Object.keys(has).length ? [{ id: h?.id ?? `h${++s.made}`, x: b.x, z: b.z, has }] : [])]
    if (near) s.news = [...s.news, `The line has no roof over it any more, and it fell down.${h ? ' What hung on it lies on the ground.' : ''}`].slice(-6)
    this.#p.body.changed()
  }
}

/** With "sense": the first of these facts that he did not hear lately, for the answer to an act. */
export function onceOf(b: Body, facts: (Fact | undefined)[]): string {
  const now = b.now(), part = b.grown?.part('hangs'), said = part && b.grown?.said, f = grows('sense') ? facts.find(f => f && (!said || said.may(f, now))) : undefined
  if (f && part) said?.heard(part, [f.key], now)
  return f ? ` ${f.text}` : ''
}
const NEAR_ROOF = 4, TOUCH = 1.5 // metres: from there he sees how dry it is, and so near he feels it in the dark too
const HALF = 0.4, ALMOST = 0.75, BEGUN = 0.08, GREEN = 0.3 // of 1, how much of the water is out of it
/** What he sees of the things that hang under his roof. The things themselves are heaps, so it has no file. Only with "hangs". */
export class Hangs implements Part {
  readonly name = 'hangs' as const
  constructor(_l: Lends) {}
  /** How far his food is on its way to be dry: green, half dry, dry. Each once for what hangs there. */
  tell(s: State, now: number): Fact[] {
    const out: Fact[] = grows('sense') ? this.#lasts(s, now) : [], by = s.heaps.filter(h => h.in && Math.hypot(h.x - s.x, h.z - s.z) < NEAR_ROOF)
    for (const h of by) {
      const b = builtBy(s.built, h.in), far = Math.hypot(h.x - s.x, h.z - s.z)
      if (!b || !hangsUnder(b, s.built) || !isUnder(b) || (far > TOUCH && !isLight(now, s))) continue
      for (const [k, o] of Object.entries(h.has)) {
        const air = o.air ?? 0, raw = k.replace('dried ', '')
        if (h.has[raw] && h.has[`dried ${raw}`]) continue // some are dry and some are not: a look at them says which
        const how = o.wet > 0.3 ? '' : isDried(k) ? 'dry' : !driesUp(k) || o.old > 0.7 ? '' : air >= HALF && air < ALMOST ? 'half' : air >= BEGUN && air < GREEN ? 'green' : ''
        if (how) out.push({ key: `${h.id} ${raw} ${how}`, text: driesTo(raw, how), weight: how === 'dry' ? 0.6 : 0.4 })
      }
    }
    return out
  }
  /** Food that does not dry and keeps for long, in his paws or beside him: that it is as firm as before, and that it is still good. */
  #lasts(s: State, now: number): Fact[] {
    const near = s.heaps.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < (isLight(now, s) ? NEAR_ROOF : TOUCH)), of = (g: Goods, here: string, open: boolean) => Object.entries(g).flatMap(([k, b]) => [open ? firmOf(k, b, here) : undefined, goodOf(k, b, here)])
    const his = near.filter(h => !s.built.some(b => b.id === h.in && b.what === 'fish trap')).map(h => h.has)
    return [...of(s.carry, ' that you carry', true), ...near.flatMap(h => of(h.has, ' here', placeAt(s.built, h).closed < 0.5)), ...his.flatMap(g => Object.keys(g).map(soonOf)), ...worthOf(s, [s.carry, ...his])].filter(f => f !== undefined)
  }
  told(_keys: readonly string[], _now: number): void {}
  held(_by: number): void {}
  wentBack(_now: number, _by: number): void {}
  close(): void {}
}
const LASTS = 200, AIRED = 12, SOME_DAYS = 96, FIRM = 0.45, GOOD = 0.7 // hours that food keeps, so that it is one that lasts; hours of its age, and rain can have made them two times as fast; how old it is, of 1: until then it is firm, and from then on it smells
const TRIES_AGAIN = 20, SEEN_AGAIN = 4 * 24, GOOD_AGAIN = 6 * 24 // hours until he hears it again: when he tries to dry it, when he sees it, and that it is still good
/** Food that keeps for long as it is, and that no wind and no sun dries: roots, carrots, nuts. */
const stays = (k: string) => !k.startsWith('~') && !!stuff(k).food && !driesUp(k) && !isDried(k) && (stuff(k).keeps ?? 0) >= LASTS
const one = (k: string, b: Batch) => b.n === 1 && !/^handful/.test(stuff(k).one), nameOf = (k: string, b: Batch) => (one(k, b) ? stuff(k).one : plainOf(k))
/** "The roots here are as firm and heavy as before. They did not dry." undefined: it dries, it is fresh, wet or old, so it would not be true or nothing to see. */
export const firmOf = (k: string, b: Batch, here = '', again = SEEN_AGAIN): Fact | undefined => (!stays(k) || b.old * stuff(k).keeps! < AIRED || b.old >= FIRM || b.wet > 0.3 ? undefined : { key: `firm ${k}`, text: `The ${nameOf(k, b)}${here} ${one(k, b) ? 'is as firm and heavy as before. It' : 'are as firm and heavy as before. They'} did not dry.`, weight: 0.35, again })
/** "The roots here are some days old, and they are still good." */
export const goodOf = (k: string, b: Batch, here = ''): Fact | undefined => (!stays(k) || b.old * stuff(k).keeps! < SOME_DAYS || b.old >= GOOD ? undefined : { key: `good ${k}`, text: `The ${nameOf(k, b)}${here} ${one(k, b) ? 'is some days old, and it is' : 'are some days old, and they are'} still good.`, weight: 0.3, again: GOOD_AGAIN })
/** Cooked food that lies there: "Cooked roots do not stay good as long as raw ones." undefined: it is raw, or raw it is gone as soon. */
export const soonOf = (k: string): Fact | undefined => { const raw = k.replace(/^cooked /, ''); return raw === k || !((stuff(raw).keeps ?? 0) > 2 * (stuff(k).keeps ?? Infinity)) ? undefined : { key: `soon ${k}`, text: `Cooked ${plainOf(raw).replace(/^(bunches|handfuls) of /, '')} do not stay good as long as raw ones.`, weight: 0.4, again: SEEN_AGAIN } }
/** "The herbs under your roof are half dry." */
export function driesTo(raw: string, how: 'green' | 'half' | 'dry'): string {
  const name = plainOf(raw).replace(/^(handfuls|bunches) of /, ''), one = raw === 'fish' || raw === 'fruit', is = one ? 'is' : 'are'
  return `The ${name} under your roof ${is} ${how === 'dry' ? `dry. ${one ? 'It is' : 'They are'} small, hard and light.` : how === 'half' ? 'half dry.' : raw === 'herbs' ? 'still green and soft.' : 'still soft and wet inside.'}`
}
