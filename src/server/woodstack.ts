/**
 * The wood stack: wood in rows between four uprights along an outer wall of his house, with a cover over it or without. What it is made of and how it looks is in shared/stack.ts.
 * He makes it when he stacks wood, or when he puts a cover over his wood. Nobody tells him that it exists. Only with "order".
 */
import { list, parse, plainOf, some, stuff, stuffIn, type Action, type Have } from '../shared/craft.ts'
import type { Pt } from '../shared/land.ts'
import { alongWalls, distanceTo, homeAt, homesOf, HU, HV, local, placeFor, roofed, vesselOf, type Batch, type Built, type Goods, type Heap, type Home } from '../shared/made.ts'
import { theOwn } from '../shared/own.ts'
import { howWet, isStack, isWood, coverIn, covers, overIt, STACK, ties } from '../shared/stack.ts'
import type { Then } from '../shared/state.ts'
import { AT_HOME, joined, roomIn } from '../shared/store.ts'
import { stoodHere } from './begun.ts'
import type { Body } from './making.ts'
import { BESIDE, big, isAre, KNOWN, REACH } from './paws.ts'
import { onlyKeeps } from './reasons.ts'
import { AROUND } from './spots.ts'
import type { Inventions } from './inventions.ts'
import type { Try } from './trying.ts'

/** What the trying lends to this file. */
export type Lends = {
  body: Body; list: Inventions; goals(): Pt[]; skill(): number; taken(name: string): boolean; gather(what: string): string
  do(act: Action, hours: number, then: Then): void; fail(act: Action, says: string): string
}
const POSTS = 4, LEAST = 3, MOST_COVER = 8, MOST_STONES = 6, BRINGS = 5 // pieces: its uprights, the wood without which it is no stack, and what goes over and under it. Metres: from so far he brings the wood that lies there
const NAME = 'wood stack'
const WOODS = '(?:fire ?wood|wood|sticks|logs|poles|branches)', OF_IT = '(?:(?:my|the|all|this|that|these|those|of|dry|loose|good|whole|stacked|damn) )*', NAMES = '(?:fire ?)?wood ?(?:stack|pile|store|shed|rack|heap|row)|(?:stack|store) of (?:my |the |dry |good )*(?:fire ?wood|wood)', HEAPS = `(?:stack|pile|heap|row|store) of (?:my |the |dry |good )*${WOODS}`
/** His words for the thing itself, and for a heap that can be it. */
const IT = new RegExp(`\\b(?:${NAMES}|${HEAPS})\\b`), CALLED = new RegExp(`\\b(?:${NAMES})\\b`), TO = '^(?:(?:up|right|down|back) )?(?:(?:in|into|inside|on|onto|to|at|under|on top of|with) )?(?:(?:the|my|our) )?(?:(?!of\\b|by\\b|near\\b|beside\\b)\\w+ )?'
/** "My wood stack by the right wall, under its cover": he names the stack, and behind it only where it stands. */
const ONLY_IT = new RegExp(`${TO}(?:${HEAPS}|stack)$`), NAMED = new RegExp(`${TO}(?:${NAMES})(?: (?:by|beside|near|next to|close to|at|along|against|behind|outside|under|in|inside|on|with|where|that|there|here)\\b.*)?$`)
/** "With my wood": only the stuff. */
const MY_WOOD = /^(?:(?:with|to|on|onto|in|into|by|beside) )?(?:(?:the|my|our|all|other|rest|of|dry|good) )*(?:fire ?)?wood$/
/** "Over my wood", "a roof for the firewood", "on top of the pile of sticks". "A roof of sticks" says what it is made of, and HELD_BY what holds it up. A roof on his sticks or across his poles is for what stands there. */
const OVER_IT = new RegExp(`\\b(?:over|above|on|onto|on top of|for|across|covers?(?! of\\b)|protects?|(?:rain|snow|wet) (?:stays? )?(?:off|from)) ${OF_IT}(?:(?:stack|pile|heap|row|store) of ${OF_IT})?${WOODS}\\b`), LID = /\b(?:cover\w*|roof|lid|rain|snow)\b/, HELD_BY = /\b(?:on|onto) (?:sticks|logs|poles|branches)\b|(?<!\b(?:stack|pile|heap|row|store)) of (?:sticks|logs|poles|branches)\b/g, ON_ITS_POLES = /\b(?:cover|roof|lid) (?:(?:on|onto|across) (?:(?:the|my|all|these|those) )*(?:sticks|poles)|(?:over|above|on top of) (?:(?:the|all|these|those) )*(?:sticks|poles|logs|branches)(?! (?:beside|by|near|next to|behind|outside)))\b/
/** He lays it on the wood itself, "the wood stack", "my wood". That is sure, whatever he calls the sticks after it. */
const ON_WOOD = new RegExp(`^(?:(?:on|onto|over|above|top|of) )*${OF_IT}(?:${NAMES}|(?:stack|pile|heap|row|store)(?: of ${OF_IT}${WOODS})?|(?:fire ?)?wood)$`)
/** He says that the wood is to be kept. "Waiting for me to light it" has other words in it that stand on no list, see FOR_KEEPS. */
const KEPT = /\b(?:kept|keep\w*|stor(?:e|ed|ing)|stock|supply|saved?|saving|waiting|winter|later|lay by|laid by|(?:stays?|be) dry|more than one (?:fire|night|day|evening)|many (?:fires|nights|days|evenings)|next (?:fires|nights|days|evenings))\b/, KEEPS_OTHER = /\bkeep\w* (?:(?:the|any|my|a|me|all) )*(?:fire|rain|snow|wet|cold|night|me|going)\b/
// Only these words may stand there. Each other one names a thing, a work or a place, or nobody knows what it is, and then it is no stack: one that he did not mean takes the sticks that he needs.
const words = (t: string) => new Set(t.split(' ')), SMALL = 'a an the my our all some this that these those it its them they i is are be so and or with of for to in when then now here at up by s more than one two many each every always ever still only good dry big small long low high thick tight neat whole new loose proper damn damned bloody'
const WOOD_WORDS = 'wood firewood stick sticks log logs pole poles branch branches stack stacks stacked stacking pile piled piles heap row rows store stored storing stock supply woodpile woodstack shed rack'
const FOR_KEEPS = words(`${SMALL} ${WOOD_WORDS} keep keeps keeping kept save saved saving waiting ready lay laid stay stays winter later next fire fires worth night nights evening evenings day days morning mornings cold call need needs want rain rains snow wet ground off out from under cover roof over bark reed reeds fern ferns grass bunch bunches piece pieces rope vine vines make build`)
const FOR_COVER = words(`${SMALL} ${WOOD_WORDS} cover covers covered covering roof lid keep keeps keeping kept stay stays rain snow wet off out away over above on onto top across protect protects lay laid layer layers spread tie tied under winter fire fires bark reed reeds fern ferns grass bunch bunches piece pieces rope vine vines make build other`)
/** What he names as the spot: the ground outside, or the wood itself. Under a roof, at the fire or at a part of his house is another place. */
const SPOT = words(`${SMALL} ${WOOD_WORDS} on onto top over ground grass earth outside outdoors flat free bare spot place left right front back behind side open me`)
const only = (t: string, may: Set<string>) => t.split(' ').every(w => !w || /^\d+$/.test(w) || may.has(w))
/** Where it stands: that is no work on the house. */
const AT_HOUSE = /\b(?:outside|beside|by|behind|near|next to|along|against|at|close to) (?:of )?(?:(?:the|my) )?(?:(?:left|right|back|outer|outside|long) )*(?:wall(?: of (?:the|my) (?:house|hut|cabin|home))?|house|hut|cabin|home)\b/g, SIDE = /\b(left|right|back) (?:outer |outside )?wall\b/
const COVERS = /^(cover|spread|lay|put|place|tie|bind|lash|fasten|drape|build|make|weave|thatch|roof|use|set|add|stretch|throw|shield|protect|keep|stack|mend|repair|renew|fix|patch|close)\b/, STACKS = /^(stack|pile|heap|store|build|make|start|lay|put|place|set|arrange|order|sort)\b/
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), sum = (h: Have) => Object.values(h).reduce((a, n) => a + n, 0), kg = (h: Have) => Object.entries(h).reduce((a, [k, n]) => a + n * stuff(k).kg, 0), wall = (side: string) => `the ${side} wall of your house`

const tooLittle = (cover: Have) => `${big(list(Object.entries(cover).map(([k, n]) => some(n, k))))} over all of the wood, and nothing that ties it: the wind takes it off again. You keep it.`

type Side = 'left' | 'right' | 'back'
type Wish = { side?: Side; wood: Have; cover: Have; tie?: string; low: Have; act: Action }

/** Does he want a cover over his wood, or wood in a stack? Only when his own words say that the wood is to be kept, or that something goes over it, and name nothing else. undefined: he wants another thing, or it is not sure. Only his words count here, and not what he has. */
export function wants(t: Try): 'cover' | 'stack' | undefined {
  const word = plain(t.action), at = (o: string | undefined) => plain(o ?? '').replace(AT_HOUSE, ' ').replace(/ +/g, ' ').trim(), on = at(t.on), where = at(t.where), idea = at(t.idea), things = plain(t.things.join(' ')), all = `${word} ${on} ${idea}`
  if (!only(`${on} ${where}`, SPOT) || !only(things, FOR_COVER)) return
  if (t.things.some(o => covers(stuffIn(o) ?? '')) && COVERS.test(word) && LID.test(`${word} ${idea}`) && only(idea, FOR_COVER) && !/\b(?:the|my|our) (?:\w+ )?roof\b(?! (?:over|above|of|for|on) )/.test(all) && (ON_WOOD.test(on) || !/\b(?:cover|roof) (?:on|of|over) the (?:sticks|poles)$/.test(all.replace(/\bcover over\b/g, 'over')))) {
    if ((ON_WOOD.test(on) || !ON_ITS_POLES.test(plain(`${t.action} ${t.on ?? ''} ${t.idea ?? ''}`))) && OVER_IT.test(`${word} ${on && `on ${on.replace(/^(?:on|onto|over) /, '')}`} . ${idea.replace(HELD_BY, ' ')}`)) return 'cover'
  }
  if (!STACKS.test(word) || !only(idea, FOR_KEEPS) || !(/^(?:stack|pile|heap)/.test(word) || /\b(?:stack\w*|piled?|heap|store|shed|rack|woodpile|woodstack)\b/.test(idea))) return
  if (/\b(?:reeds?|ferns?|grass)\b/.test(idea) && !LID.test(idea)) return // "keeping the ferns dry"
  return /\b(?:under|in|over|out|from) (?:the |my |our |a )*(?:\w+ )?roof\b/.test(idea) || KEEPS_OTHER.test(idea) || /\bfrom the fire\b/.test(idea) ? undefined : CALLED.test(idea) || KEPT.test(idea) ? 'stack' : undefined
}

export class Woodstack {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #s() { return this.#p.body.state }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }
  /** The nearest one. room: one in which this still goes. */
  find(far: number, room?: string): Built | undefined { return this.#all(far).find(b => !room || this.#free(b) >= stuff(room).kg - 1e-6) }
  #all(far: number): Built[] { const s = this.#s; return s.built.filter(b => isStack(b) && !b.held && distanceTo(b, s.x, s.z) < far).sort((a, b) => this.#near(a) - this.#near(b)) }
  #in(b: Built): Heap | undefined { return this.#s.heaps.find(h => h.in === b.id) }
  #free(b: Built) { return roomIn(b) - Object.entries(this.#in(b)?.has ?? {}).reduce((n, [k, o]) => n + o.n * stuff(k).kg, 0) }
  /** Is he so that he can lay something into it? Through the wall of his house he cannot. */
  reaches(b: Built): boolean { const s = this.#s; return distanceTo(b, s.x, s.z) < REACH && !homeAt(s.built, s.x, s.z) }
  /** His words for a wood stack of his: the stack itself. "The pile of sticks" is the one that lies beside him when one does. */
  means(on: string): Built | undefined {
    const t = plain(on), side = SIDE.exec(t)?.[1], all = ONLY_IT.test(t) || NAMED.test(t) ? this.#all(KNOWN) : [], b = all.find(b => side && this.#at(b, side)) ?? all[0]
    return b && !(!CALLED.test(t) && /\bof\b/.test(t) && !/\bstack\b/.test(t) && this.#loose(BESIDE).some(h => h !== this.#in(b) && Object.keys(h.has).some(isWood))) ? b : undefined
  }
  /** "With my wood", for wood that he lays down: the stack, when no other wood lies beside him. */
  withWood(on: string, what: string): Built | undefined { return isWood(what) && MY_WOOD.test(plain(on)) && !this.#loose(BESIDE).some(h => Object.keys(h.has).some(isWood)) ? this.find(KNOWN, what) ?? this.find(KNOWN) : undefined }
  /** Does it stand at this wall of his house? */
  #at(b: Built, side: string): boolean { const h = this.#house(), [u, v] = h ? local(h, b.x, b.z) : [0, 0]; return side === 'left' ? u < -HU : side === 'right' ? u > HU : v < -HV }
  /** Wood for which he names no spot, at his house: it goes into the stack when that has room. elsewhere: this wood has its place at another spot. */
  keeps(what: string, elsewhere: (h: Home, b: Built) => boolean): Built | undefined {
    const h = this.#house()
    return h && this.#near(h) < AROUND ? this.#with_(h, what).find(b => !elsewhere(h, b)) : undefined
  }
  /** The stack that his words for a spot at his home mean. names: do they mean this one, in which these lie? */
  said(what: string, names: (b: Built, holds: string[]) => boolean): Built | undefined {
    const h = this.#house()
    return h && this.#near(h) < KNOWN ? this.#with_(h, what).find(b => names(b, Object.keys(this.#in(b)?.has ?? {}))) : undefined
  }
  /** The stacks at this house in which one more of these still goes. */
  #with_(h: Home, what: string): Built[] { return isWood(what) ? this.#s.built.filter(b => isStack(b) && !b.held && Math.hypot(b.x - h.x, b.z - h.z) < AT_HOME && this.#free(b) >= stuff(what).kg - 1e-6).sort((a, b) => this.#near(a) - this.#near(b)) : [] }
  /** What he laid in it, when it is not dry: then he hears how it is, and how the wood is with which it lies now. */
  wetness(b: Built, what: string, n: number, wet: number, had: number | undefined): string {
    const is = howWet(wet), now = howWet(this.#in(b)?.has[what]?.wet ?? 0), one = n === 1, all = had !== undefined && howWet(had) !== is ? `, and the ${plainOf(what)} that lay there ${isAre(plainOf(what)) === 'are' ? 'were' : 'was'} ${howWet(had)}. Together they are ${now} now` : ''
    return is === 'dry' ? '' : ` ${one ? 'It is' : 'They are'} ${is}${all}.`
  }
  #house(): Home | undefined { return homesOf(this.#s.built).filter(h => h.kind === 'house' && roofed(h)).sort((a, b) => this.#near(a) - this.#near(b))[0] }

  // ---- what he has for it

  /** What lies there loose: in no thing of his, in no basket and on no fire. */
  #loose(far: number): Heap[] { const s = this.#s; return s.heaps.filter(h => !h.in && !vesselOf(h) && !h.id.startsWith('w') && this.#near(h) < far && !s.fires.some(f => Math.hypot(f.x - h.x, f.z - h.z) < 0.4)).sort((a, b) => Number(this.#open(b)) - Number(this.#open(a)) || this.#near(a) - this.#near(b)) }
  /** It lies outside and is for no work. What is dry under his roof, or is for his house, he does not mean when he only says "my wood". */
  #open(h: Heap): boolean { return !homeAt(this.#s.built, h.x, h.z) && onlyKeeps(h.for, true) }
  /** all: also what lies under his roof or is for a work. */
  #has(all = true): Have { const out: Have = {}; for (const g of [this.#s.carry, ...this.#loose(BRINGS).filter(h => all || this.#open(h)).map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n; return out }
  /** Out of his paws first, then from the nearest heap. Each part stays as wet as it was. */
  #take(what: string, n: number): Batch[] {
    const s = this.#s, out: Batch[] = [], from = (g: Goods): Goods => { const b = g[what], m = Math.min(n, b?.n ?? 0); if (!b || m < 1) return g; n -= m; out.push({ ...b, n: m }); const { [what]: _, ...rest } = g; return b.n > m ? { ...rest, [what]: { ...b, n: b.n - m } } : rest }
    s.carry = from(s.carry)
    for (const { id } of this.#loose(BRINGS)) if (n > 0) s.heaps = s.heaps.map(h => (h.id === id ? { ...h, has: from(h.has) } : h)).filter(h => Object.keys(h.has).length)
    return out
  }
  /** What he named, and what his words mean with it. With a number it is that many. */
  #named(t: Try, all: boolean): { wood: Have; cover: Have; tie?: string; low: Have } {
    const has = this.#has(), mine = this.#has(false), wood: Have = {}, cover: Have = {}, low: Have = {}
    let tie: string | undefined
    const words = t.things.map(o => ({ k: stuffIn(o), n: parse(o)?.n ?? 0, any: /\b(fire ?)?wood\b/i.test(o) })), logs = words.some(o => o.k && isWood(o.k) && !covers(o.k))
    for (const { k, n, any } of words) {
      if (!k) { if (any) for (const [o, m] of Object.entries(mine)) if (isWood(o) && !covers(o)) wood[o] = m; continue }
      const m = Math.min(has[k] ?? 0, n || Infinity)
      if (m < 1) continue
      if (k === 'rope' || k === 'vine') tie = k
      else if (covers(k) && (all || logs || !isWood(k))) cover[k] = Math.min(m, MOST_COVER)
      else if (isWood(k)) wood[k] = m
      else if (k === 'flat stone') low[k] = Math.min(m, MOST_STONES)
    }
    if (!Object.keys(wood).length && all) for (const [k, m] of Object.entries(mine)) if (isWood(k) && !cover[k] && !covers(k)) wood[k] = m // "over my wood": all that lies there and that he holds
    return { wood, cover, low, ...(tie && { tie }) }
  }
  #wish(t: Try): Wish | undefined {
    const is = wants(t), said = plain([t.action, t.on, t.where, t.idea].filter(Boolean).join(' '))
    if (!is || (is === 'cover' && !IT.test(said) && !/\bwood\b/.test(said) && this.#s.built.some(b => b.what === 'frame' && distanceTo(b, this.#s.x, this.#s.z) < BESIDE))) return // "bark on the sticks" is for his leaning sticks when they stand there
    const side = (SIDE.exec(plain([t.on, t.where, t.idea].filter(Boolean).join(' ')))?.[1] ?? (/\bbehind (?:the |my )?(?:house|hut|cabin|home)\b/.test(plain([t.on, t.where, t.idea].join(' '))) ? 'back' : undefined)) as Side | undefined, n = { ...this.#named(t, is === 'cover'), ...(side && { side }) }
    if (is === 'cover') return Object.keys(n.cover).length ? { ...n, act: 'tie' } : undefined
    return Object.keys(n.wood).length ? { ...n, act: coverIn({ ...n.cover, ...(n.tie && { [n.tie]: 1 }) }) ? 'tie' : 'stack' } : undefined
  }
  /** Four uprights out of the wood, the thin pieces first, and two that lie below when there are enough. What is over is the wood for it. */
  #frame(w: Wish): { parts: Have; wood: Have } | undefined {
    const post = ['stick', 'pole'].find(k => (w.wood[k] ?? 0) >= POSTS && sum(w.wood) - POSTS >= LEAST)
    if (!post) return
    const parts: Have = { [post]: POSTS, ...w.low }, wood = { ...w.wood, [post]: w.wood[post]! - POSTS }
    const low = sum(w.low) >= 2 ? undefined : ['pole', 'log'].find(k => (wood[k] ?? 0) >= 2 && sum(wood) - 2 >= LEAST)
    if (low) { parts[low] = (parts[low] ?? 0) + 2; wood[low] = wood[low]! - 2 }
    for (const [k, n] of Object.entries(w.cover)) parts[k] = (parts[k] ?? 0) + n
    if (w.tie) parts[w.tie] = 1
    return { parts, wood: Object.fromEntries(Object.entries(wood).filter(([, n]) => n > 0)) }
  }
  #made(parts: Have): Built {
    const s = this.#s, n = sum(parts), of = Object.keys(parts).sort((a, b) => parts[b]! - parts[a]!)[0]!, name = ['', 'second ', 'third ', 'new '].map(o => o + NAME).find(o => !this.#p.taken(o) && !s.built.some(b => b.name === o)) ?? NAME
    return { id: '', what: 'own', store: 'wood', name, how: coverIn(parts) ? 'tie' : 'stack', x: s.x, z: s.z, turn: s.heading, craft: Math.min(1, 0.35 + 0.55 * this.#p.skill()), at: this.#p.body.now(), left: 0, wear: 0, work: 0.6 + 0.03 * n, mix: { body: { of, n, has: n, need: n, fit: 0.6, parts } } }
  }
  /** Along a wall of his house, or before him when no house of his is near. */
  #place(b: Built, side?: Side): { at: Built; side?: string } | undefined {
    const s = this.#s, h = this.#house()
    if (h && this.#near(h) < KNOWN / 2) return alongWalls(b, h, s, s, this.#p.goals(), side)
    const at = homeAt(s.built, s.x, s.z) ? null : placeFor(b, s.built, s, 0, this.#p.goals(), s.fires)
    return at ? { at } : undefined
  }

  // ---- what he does

  /** What he does stands some steps away: the stack, or the wall along which it will stand. He goes there first. What lies near comes with him. */
  away(t: Try): { of: Built; name: string; near: number; stays: string } | undefined {
    const wish = this.#wish(t), old = this.#onIt(t) ?? (wish && this.find(KNOWN))
    if (old && (wish || this.#onIt(t))) return this.reaches(old) ? undefined : { of: old, name: old.name, near: this.#near(old), stays: '' }
    const f = wish && this.#frame(wish), to = f && this.#place(this.#made(f.parts), wish.side)
    return !to?.side || this.#stands(to.at) ? undefined : { of: to.at, name: wall(to.side).replace(/^the /, ''), near: this.#near(to.at), stays: '' }
  }
  #stands(at: Built) { const s = this.#s; return distanceTo(at, s.x, s.z) < REACH && !homeAt(s.built, s.x, s.z) }
  /** A try that names the stack that is there. */
  #onIt(t: Try): Built | undefined {
    const at = [t.on, t.where].filter((o): o is string => !!o), by = /^\s*(beside|by|near|next to|behind|in front of|around|round)\b/i
    return at.filter(o => !by.test(o)).map(o => this.means(o)).find(b => b) ?? t.things.map(o => (parse(o)?.n || (stuffIn(o) && !IT.test(plain(o))) ? undefined : this.means(o))).find(b => b) ?? (/^(mend|repair|fix|patch|renew|cover)\b/i.test(t.action.trim()) ? this.means(plain(t.action).replace(/^\w+ /, '')) ?? this.means(plain(t.idea ?? '').replace(/^(?:to )?(?:mend|repair|fix|patch|renew|cover) /, '')) : undefined)
  }
  /** undefined: he wants another thing, and it is as before. */
  attempt(t: Try): string | undefined {
    const on = this.#onIt(t), wish = this.#wish(t)
    if (on && distanceTo(on, this.#s.x, this.#s.z) < BESIDE) {
      const says = this.#with(on, t)
      if (says !== undefined) return says
    }
    if (!wish) return
    const old = on ?? this.find(BESIDE)
    if (old && Object.keys(wish.cover).length) return this.covers(old, wish.cover, wish.tie, wish.wood)
    const into = old && this.find(BESIDE, Object.keys(wish.wood)[0])
    return into ? this.#fills(into, wish.wood) : this.#makes(wish, t)
  }
  #with(b: Built, t: Try): string | undefined {
    const word = plain(t.action), n = this.#named({ ...t, things: t.things.filter(o => !this.means(o) || parse(o)?.n) }, false), broad = Object.keys(n.cover)
    if (/^(take|get|fetch|bring|pick|pull|remove|grab)\b/.test(word)) return t.things.some(o => stuffIn(o)) && !/\b(cover|roof|apart|down)\b/.test(word) ? this.#p.gather(t.things.filter(o => stuffIn(o)).join(' and ')) : undefined
    const bark = Object.keys(n.wood).length > 0 && broad.every(isWood) && !LID.test(plain([t.action, t.idea].filter(Boolean).join(' '))) // bark that he puts there with other wood is wood too
    if (broad.length && !bark && COVERS.test(word)) return this.covers(b, n.cover, n.tie, n.wood)
    if (Object.keys(n.wood).length && (STACKS.test(word) || /^(add|throw|drop|bring|keep|save|carry|fill|load|leave)\b/.test(word))) return this.#fills(b, { ...n.wood, ...n.cover })
    return /^(mend|repair|fix|patch|renew)\b/.test(word) ? this.mends(b) : undefined
  }
  #makes(w: Wish, t: Try): string | undefined {
    const s = this.#s, f = this.#frame(w), p = this.#p, body = p.body, covered = Object.keys(w.cover).length > 0
    if (!f) { // so little wood is a small heap, and that it stays. But what he lays over it has nothing under it
      if (!covered) return
      const c = Object.keys(w.cover)[0]!, n = sum(w.wood), it = isAre(plainOf(c)) === 'are' ? 'them' : 'it'
      return p.fail('spread', n ? `You lay the ${plainOf(c)} over the wood. Nothing under ${it} stands up, and the wind takes ${it} off again. There ${n > 1 ? 'are' : 'is'} only ${list(Object.entries(w.wood).map(([k, n]) => some(n, k)))} here.` : `No wood lies here under the ${plainOf(c)}.`)
    }
    if (covered && !coverIn(f.parts)) return p.fail(w.act, tooLittle(w.cover))
    const to = this.#place(this.#made(f.parts), w.side)
    if (!to) return p.fail(w.act, this.#house() ? 'Along the outer walls of your house there is no free, flat ground that is long enough for a row of wood.' : 'There is no free, flat ground for a row of wood here.')
    if (to.side && !this.#stands(to.at)) return `The ${to.side} wall of your house is ${homeAt(s.built, s.x, s.z) ? 'on the other side, outside' : 'too far away to reach'}. You still have the wood.` // only when no way goes there
    const hers = body.grown?.by('other', o => o.hers(to.at))
    if (hers) return p.fail(w.act, hers)
    const b: Built = { ...to.at, id: `b${++s.made}` }, old = stoodHere(s, b, body.now())
    const laid = this.#moves(b, f.wood, STACK.kg, f.parts)
    body.face([b.x, b.z])
    const cover = overIt(b), low = Object.entries(f.parts).filter(([k]) => k !== Object.keys(f.parts)[0] && !w.cover[k] && !ties(k)), says = `You set ${some(POSTS, Object.keys(f.parts)[0]!).replace(/^4 /, 'four ')} into the earth ${to.side ? `along ${wall(to.side)}` : 'in front of you'} and laid the wood between them${low.length ? `, on ${list(low.map(([k, n]) => some(n, k)))}` : ''}. ${big(list(Object.entries(laid).map(([k, n]) => some(n, k))))} ${sum(laid) > 1 ? 'lie' : 'lies'} in it.${this.#damp(b, laid)} ${cover} For you it is "${b.name}" now.`
    p.do(w.act, Math.min(2, 0.5 + 0.03 * (sum(laid) + sum(f.parts))), { own: b, event: 'Made a wood stack', skill: 'crafting', much: 0.04 })
    p.list.tried(b.name, t.idea ?? '', w.act, f.parts, says, true, body.now())
    return says + old
  }
  /** The wood and the parts lie at its place while he works. When he has ended, the parts are the stack and the wood is in it, see stands(). So nothing is lost when something stops him: all of it lies there. */
  #moves(b: Built, wood: Have, room: number, parts: Have = {}): Have {
    const s = this.#s, laid: Have = {}
    for (const k of new Set([...Object.keys(parts), ...Object.keys(wood)])) {
      const part = parts[k] ?? 0, n = Math.max(0, Math.min(wood[k] ?? 0, (this.#has()[k] ?? 0) - part, Math.floor(room / stuff(k).kg + 1e-6)))
      if (n) { room -= n * stuff(k).kg; laid[k] = n }
      for (const o of this.#take(k, n + part)) {
        const h = (part ? undefined : this.#in(b)) ?? s.heaps.find(h => !h.in && h.x === b.x && h.z === b.z)
        s.heaps = h ? s.heaps.map(p => (p === h ? { ...p, has: joined(p.has, k, o) } : p)) : [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, ...(!part && s.built.some(p => p.id === b.id) && { in: b.id }), has: { [k]: o } }]
      }
    }
    return laid
  }
  /** It stands now. Of what lies at its place the parts are in it, and the rest is the wood that it keeps. */
  stands(b: Built) {
    const s = this.#s, lies = isStack(b) ? s.heaps.find(h => !h.in && h.x === b.x && h.z === b.z) : undefined, inn = this.#in(b), parts = b.mix.body?.parts ?? {}
    if (!lies) return
    let has: Goods = inn?.has ?? {}, rest: Goods = {}
    for (const [k, o] of Object.entries(lies.has)) { const n = o.n - (parts[k] ?? 0); if (n > 0) { if (isWood(k)) has = joined(has, k, { ...o, n }); else rest = { ...rest, [k]: { ...o, n } } } }
    s.heaps = [...s.heaps.filter(h => h !== lies && h !== inn), ...(Object.keys(has).length ? [{ ...(inn ?? { id: lies.id, x: b.x, z: b.z }), in: b.id, has }] : []), ...(Object.keys(rest).length ? [{ ...lies, id: inn || !Object.keys(has).length ? lies.id : `h${++s.made}`, has: rest }] : [])]
  }
  #fills(b: Built, wood: Have): string {
    const had = this.#in(b)?.has ?? {}, laid = this.#moves(b, wood, this.#free(b)), n = sum(laid), rest = sum(wood) - n
    if (!n) return `The ${b.name} is full.`
    this.#p.body.face([b.x, b.z])
    this.#p.do('stack', 0.05 + 0.01 * n, { event: `Put ${list(Object.keys(laid).map(plainOf))} in the ${b.name}` })
    return `${big(list(Object.entries(laid).map(([k, n]) => some(n, k))))} ${n > 1 ? 'lie' : 'lies'} in the ${b.name} now.${rest > 0 ? ' It is full, and the rest is where it was.' : ''}${this.#damp(b, laid, had)}`
  }
  /** The same for all that he laid in just now. had: what lay there before. */
  #damp(b: Built, laid: Have, had: Goods = {}): string {
    return Object.entries(laid).map(([k, n]) => { const all = this.#in(b)?.has[k] ?? this.#s.heaps.find(h => !h.in && h.x === b.x && h.z === b.z)?.has[k], was = had[k]; return all ? this.wetness(b, k, n, was ? (all.wet * all.n - was.wet * was.n) / n : all.wet, was?.wet) : '' }).join('')
  }
  /** A cover over the one that stands there, or a new one in the place of what the weather took. */
  covers(b: Built, cover: Have, tie?: string, wood: Have = {}): string {
    const s = this.#s, p = this.#p, was = b.mix.body?.parts ?? {}, over = coverIn(was), names = list(Object.keys(cover).map(plainOf)), act: Action = 'tie', them = isAre(names) === 'are' ? 'them' : 'it'
    const no = over && b.wear <= 0.1 && over.tight >= 3.4 ? `The cover of the ${b.name} is whole. The ${names} ${isAre(names) === 'are' ? 'slide' : 'slides'} down from it, and you keep ${them}.` : !coverIn({ ...cover, ...((tie || was.rope || was.vine || over) && { rope: 1 }) }) ? tooLittle(cover) : ''
    if (no) return Object.keys(wood).length ? `${this.#fills(b, wood)} ${no}` : p.fail(act, no)
    const parts: Have = {}
    for (const [k, n] of Object.entries(was)) { const left = covers(k) ? Math.floor(n * (1 - b.wear)) : n; if (left) parts[k] = left }
    const now: Have = { ...cover, ...(tie && !parts.rope && !parts.vine && { [tie]: 1 }) }
    for (const [k, n] of Object.entries(now)) parts[k] = (parts[k] ?? 0) + n
    const n = sum(parts), next: Built = { ...b, how: 'tie', wear: 0, mix: { body: { ...b.mix.body!, n, has: n, need: n, parts } } }
    const laid = this.#moves(b, wood, this.#free(b)), m = sum(laid)
    this.#moves(b, {}, 0, now)
    p.body.face([b.x, b.z])
    p.do(act, 0.3 + 0.03 * sum(cover), { own: next, event: `Changed ${theOwn(b.name)}`, skill: 'crafting', much: 0.03 })
    return `You laid the ${names} over the ${b.name}${over ? `, where the old ${plainOf(over.of)} ${b.wear > 0.25 ? 'had holes' : 'was thin'}` : ''}. ${overIt(next)}${m ? ` ${big(list(Object.entries(laid).map(([k, n]) => some(n, k))))} ${m > 1 ? 'lie' : 'lies'} in it now.` : ''}`
  }
  /** "Go on with the wood stack": its cover again, out of what he has. */
  mends(b: Built): string {
    const has = this.#has(), over = coverIn(b.mix.body?.parts ?? {}), k = [over?.of ?? '', 'reed', 'grass', 'fern', 'bark'].find(k => k && has[k])
    if (over && b.wear <= 0.1 && over.tight >= 2) return `The ${b.name} is whole.`
    return k ? this.covers(b, { [k]: Math.min(MOST_COVER, has[k]!) }, has.rope ? 'rope' : has.vine ? 'vine' : undefined) : `${overIt(b)} You have nothing broad here that could lie over it.`
  }
}
