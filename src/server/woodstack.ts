/**
 * The wood stack: wood in rows between four uprights along an outer wall of his house, with a cover over it or without. What it is made of and how it looks is in shared/stack.ts.
 * He makes it when he stacks wood, or when he puts a cover over his wood. Nobody tells him that it exists. Only with "order".
 */
import { list, parse, plainOf, some, stuff, stuffIn, type Action, type Have } from '../shared/craft.ts'
import type { Pt } from '../shared/land.ts'
import { alongWalls, distanceTo, homeAt, homesOf, placeFor, roofed, vesselOf, type Batch, type Built, type Goods, type Heap, type Home } from '../shared/made.ts'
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
const PILE = '(?:stack|pile|heap|row|store)', WOODS = '(?:fire ?wood|wood|sticks|logs|poles|branches)'
/** His words for the thing itself. */
const IT = new RegExp(`\\b(?:(?:fire ?)?wood ?(?:stack|pile|heap|row|store|shed|rack)|(?:stack|pile|row|store) of (?:my |the |dry |fire |good )*${WOODS})\\b`), ONLY_IT = new RegExp(`^(?:(?:up|right|down|back) )?(?:(?:in|into|inside|on|onto|to|at|under|on top of) )?(?:(?:the|my|our) )?(?:\\w+ )?(?:${IT.source}|stack)$`)
/** "Over my wood", "a roof for the firewood", "on top of the pile of sticks". */
const OVER_IT = new RegExp(`\\b(?:over|above|on|onto|on top of|for|across|covers?|protects?|(?:the |any )?rain (?:off|from)) (?:(?:the|my|our|all|this|that|these|those|of) )*(?:(?:dry|loose|good|whole|stacked) )*(?:${PILE} of (?:(?:the|my|dry) )*)?${WOODS}\\b(?! (?:frame|rack|bed|fire|wall|floor))`)
/** A store of wood, and nothing else that he builds of it. */
const KEEPS = new RegExp(`\\b(?:stack|pile|store|supply|heap)\\b.*\\b${WOODS}\\b|\\b${WOODS}\\b.*\\b(?:stack\\w*|pile[ds]?|stor\\w+|dry|ready|waiting|winter|rain|later)\\b|\\b(?:dry|ready|waiting)\\b.*\\b(?:fires?|${WOODS})\\b|\\b(?:fuel|wood|sticks|logs) for\\b.*\\b(?:fires?|winter|cold|nights?|evenings?)\\b`)
const OTHER = /\b(rack|herbs|fish|food|berries|mushrooms|roots|hang|hangs|drying|wall|fence|bridge|raft|boat|steps?|tower|prop|props|floor|bed|seat|bench|chair|table|dam|ring|circle|hearth|cairn|sign|mark|trap|garden|ladder|figure|tripod|pyramid|cone|bundle)\b/
const OF_HOUSE = /\b(shelter|lean.?to|leaning|frame|beams?|posts?|house|hut|cabin|home|bed|myself|me|head)\b/, WOOD = /\b(?:fire ?)?wood(?:pile|stack)?\b/
/** Where it stands: that is no work on the house. */
const AT_HOUSE = /\b(?:outside|beside|by|behind|near|next to|along|against|at|close to) (?:of )?(?:(?:the|my) )?(?:(?:left|right|back|outer|outside|long) )*(?:wall(?: of (?:the|my) (?:house|hut|cabin|home))?|house|hut|cabin|home)\b/g, SIDE = /\b(left|right|back) (?:outer |outside )?wall\b/
const COVERS = /^(cover|spread|lay|put|place|tie|bind|lash|fasten|drape|build|make|weave|thatch|roof|use|set|add|lean|hang|stretch|throw|wrap|shield|protect|keep|stack|mend|repair|renew|fix|patch|close)\b/, STACKS = /^(stack|pile|heap|store|build|make|start|lay|put|place|set|arrange|order|sort)\b/
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), sum = (h: Have) => Object.values(h).reduce((a, n) => a + n, 0), kg = (h: Have) => Object.entries(h).reduce((a, [k, n]) => a + n * stuff(k).kg, 0), wall = (side: string) => `the ${side} wall of your house`

const tooLittle = (cover: Have) => `${big(list(Object.entries(cover).map(([k, n]) => some(n, k))))} over all of the wood, and nothing that ties it: the wind takes it off again. You keep it.`

type Side = 'left' | 'right' | 'back'
type Wish = { side?: Side; wood: Have; cover: Have; tie?: string; low: Have; act: Action }

/** Does he want a cover over his wood, or wood in a stack? undefined: he wants another thing. Only his words count here, and not what he has. */
export function wants(t: Try): 'cover' | 'stack' | undefined {
  const word = plain(t.action), on = plain([t.on, t.where].filter(Boolean).join(' ')), idea = plain(t.idea ?? ''), things = plain(t.things.join(' ')), all = `${word} ${on} ${idea}`.replace(AT_HOUSE, ' '), over = `${word} ${on && `on ${on.replace(/^(on|onto) /, '')}`} . ${idea}`
  if (/^(?:to (?:dry|cook|burn|light)|cook|burn|light|dry (?:the|my|it|them|herbs|fish|food))\b/.test(idea) || /\bcover (?:on|of) the (?:sticks|poles)\b/.test(all) || /^(?:(?:on|onto|in|into|at|by|beside|near) )?(?:the |my )?(?:camp ?)?fire(?: ?place)?\b/.test(on)) return
  const broad = t.things.some(o => covers(stuffIn(o) ?? ''))
  if (broad && COVERS.test(word) && (OVER_IT.test(over) || IT.test(all)) && (WOOD.test(all) || !OF_HOUSE.test(all)) && !/\b(leaning|lean.?to)\b/.test(all) && !/\b(?:to|for|and) (?:dry|hang)\w* (?:the |my )?(?:herbs|fish|food|mushrooms|berries)\b/.test(idea)) return 'cover'
  if (!STACKS.test(word) || /\b(?:under|inside|in|beneath|below) (?:the |my |a )*(?:tight |dry |left |right )*(?:roof|house|hut|shelter|home)\b|\bfloor\b/.test(on)) return // he named another spot for it
  const names = IT.test(idea) || IT.test(word) || (/^(stack|pile|heap)\b/.test(word) && idea !== '' && KEEPS.test(`${idea} ${things.replace(/\d+/g, '')}`))
  return names && !OTHER.test(`${on} ${idea}`.replace(AT_HOUSE, ' ')) && !/\b(?:roof|shelter|house|hut|lean.?to) (?:of|from|with)\b/.test(idea) ? 'stack' : undefined
}

export class Woodstack {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #s() { return this.#p.body.state }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }
  /** The nearest one. room: one in which this still goes. */
  find(far: number, room?: string): Built | undefined {
    const s = this.#s
    return s.built.filter(b => isStack(b) && !b.held && distanceTo(b, s.x, s.z) < far && (!room || this.#free(b) >= stuff(room).kg - 1e-6)).sort((a, b) => this.#near(a) - this.#near(b))[0]
  }
  #in(b: Built): Heap | undefined { return this.#s.heaps.find(h => h.in === b.id) }
  #free(b: Built) { return roomIn(b) - Object.entries(this.#in(b)?.has ?? {}).reduce((n, [k, o]) => n + o.n * stuff(k).kg, 0) }
  /** Is he so that he can lay something into it? Through the wall of his house he cannot. */
  reaches(b: Built): boolean { const s = this.#s; return distanceTo(b, s.x, s.z) < REACH && !homeAt(s.built, s.x, s.z) }
  /** His words for a wood stack of his: the stack itself. "The pile of sticks" is the one that lies beside him when one does. */
  means(on: string): Built | undefined {
    const t = plain(on), b = ONLY_IT.test(t) ? this.find(KNOWN) : undefined
    return b && !(/\bof\b/.test(t) && !/\bstack\b/.test(t) && this.#loose(BESIDE).some(h => h !== this.#in(b) && Object.keys(h.has).some(isWood))) ? b : undefined
  }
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
    if (!is || (is === 'cover' && !IT.test(said) && !WOOD.test(said) && this.#s.built.some(b => b.what === 'frame' && distanceTo(b, this.#s.x, this.#s.z) < BESIDE))) return // "bark on the sticks" is for his leaning sticks when they stand there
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
    if (broad.length && COVERS.test(word)) return this.covers(b, n.cover, n.tie, {})
    if (Object.keys(n.wood).length && (STACKS.test(word) || /^(add|throw|drop|bring|keep|save|carry|fill|load|leave)\b/.test(word))) return this.#fills(b, n.wood)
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
    for (const [k, n] of Object.entries(f.parts)) this.#take(k, n)
    const laid = this.#moves(b, f.wood, STACK.kg)
    body.face([b.x, b.z])
    const cover = overIt(b), low = Object.entries(f.parts).filter(([k]) => k !== Object.keys(f.parts)[0] && !w.cover[k] && !ties(k)), says = `You set ${some(POSTS, Object.keys(f.parts)[0]!).replace(/^4 /, 'four ')} into the earth ${to.side ? `along ${wall(to.side)}` : 'in front of you'} and laid the wood between them${low.length ? `, on ${list(low.map(([k, n]) => some(n, k)))}` : ''}. ${big(list(Object.entries(laid).map(([k, n]) => some(n, k))))} ${sum(laid) > 1 ? 'lie' : 'lies'} in it.${this.#damp(b, laid)} ${cover} For you it is "${b.name}" now.`
    p.do(w.act, Math.min(2, 0.5 + 0.03 * (sum(laid) + sum(f.parts))), { own: b, event: 'Made a wood stack', skill: 'crafting', much: 0.04 })
    p.list.tried(b.name, t.idea ?? '', w.act, f.parts, says, true, body.now())
    return says + old
  }
  /** The wood lies at its place while he works, and it is in the stack when that stands. So nothing is lost when something stops him. */
  #moves(b: Built, wood: Have, room: number): Have {
    const s = this.#s, laid: Have = {}
    for (const [k, all] of Object.entries(wood)) {
      const n = Math.min(all, this.#has()[k] ?? 0, Math.floor(room / stuff(k).kg + 1e-6))
      if (n < 1) continue
      room -= n * stuff(k).kg; laid[k] = n
      for (const o of this.#take(k, n)) {
        const h = this.#in(b) ?? s.heaps.find(h => !h.in && h.x === b.x && h.z === b.z)
        s.heaps = h ? s.heaps.map(p => (p === h ? { ...p, has: joined(p.has, k, o) } : p)) : [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, ...(s.built.some(p => p.id === b.id) && { in: b.id }), has: { [k]: o } }]
      }
    }
    return laid
  }
  /** It stands now, and what lies at its place is in it. */
  stands(b: Built) { const s = this.#s; if (isStack(b) && !this.#in(b)) s.heaps = s.heaps.map(h => (!h.in && h.x === b.x && h.z === b.z ? { ...h, in: b.id } : h)) }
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
    if (over && b.wear <= 0.1 && over.tight >= 3.4) return p.fail(act, `The cover of the ${b.name} is whole. The ${names} ${isAre(names) === 'are' ? 'slide' : 'slides'} down from it, and you keep ${them}.`)
    if (!coverIn({ ...cover, ...((tie || was.rope || was.vine || over) && { rope: 1 }) })) return p.fail(act, tooLittle(cover))
    const parts: Have = {}
    for (const [k, n] of Object.entries(was)) { const left = covers(k) ? Math.floor(n * (1 - b.wear)) : n; if (left) parts[k] = left }
    for (const [k, n] of Object.entries(cover)) { this.#take(k, n); parts[k] = (parts[k] ?? 0) + n }
    if (tie && !parts.rope && !parts.vine) { this.#take(tie, 1); parts[tie] = 1 }
    const n = sum(parts), next: Built = { ...b, how: 'tie', wear: 0, mix: { body: { ...b.mix.body!, n, has: n, need: n, parts } } }
    this.#moves(b, wood, this.#free(b))
    p.body.face([b.x, b.z])
    p.do(act, 0.3 + 0.03 * sum(cover), { own: next, event: `Changed ${theOwn(b.name)}`, skill: 'crafting', much: 0.03 })
    return `You laid the ${names} over the ${b.name}${over ? `, where the old ${plainOf(over.of)} ${b.wear > 0.25 ? 'had holes' : 'was thin'}` : ''}. ${overIt(next)}`
  }
  /** "Go on with the wood stack": its cover again, out of what he has. */
  mends(b: Built): string {
    const has = this.#has(), over = coverIn(b.mix.body?.parts ?? {}), k = [over?.of ?? '', 'reed', 'grass', 'fern', 'bark'].find(k => k && has[k])
    if (over && b.wear <= 0.1 && over.tight >= 2) return `The ${b.name} is whole.`
    return k ? this.covers(b, { [k]: Math.min(MOST_COVER, has[k]!) }, has.rope ? 'rope' : has.vine ? 'vine' : undefined) : `${overIt(b)} You have nothing broad here that could lie over it.`
  }
}
