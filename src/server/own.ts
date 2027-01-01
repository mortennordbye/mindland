import { JOY } from '../shared/drive.ts'
import { waterNear, type Pt } from '../shared/land.ts'
import { HOUR } from '../shared/clock.ts'
import { ACTIONS, actOf, fuelOf, list, plainOf, stuff, stuffIn, type Action, type Have } from '../shared/craft.ts'
import { vesselOf, distanceTo, fits, placeFor, ROOM, treeNear, type Built } from '../shared/made.ts'
import { does, doesOf, gripWords, holds, isOwn, joins, kilosOf, lifts, lookWords, madeWords, partsIn, plainName, theOwn, useOf, wished, type Used } from '../shared/own.ts'
import { isPegs, pegsOf } from '../shared/pegs.ts'
import { isLight, rainAt, sunAt, wind } from '../shared/seasons.ts'
import type { State, Then } from '../shared/state.ts'
import { spilled } from '../shared/store.ts'
import { stoodHere, stoodThere } from './begun.ts'
import { Inventions } from './inventions.ts'
import type { Body } from './making.ts'
import { cleanName } from './speech.ts'
import type { Try } from './trying.ts'

/** What the trying lends to this file. */
export type Hands = {
  body: Body; use(h: Have): void; lay(what: string, n: number): void; goals(): Pt[]; skill(): number; taken(name: string): boolean
  do(act: Action, hours: number, then: Then): void; fail(act: Action, says: string): string; noFire(): string; again(t: Try, lend: string, worn: (much: number) => void): string
}
const NEAR = 3, SMELLS = 9 // metres: what lies beside him, and from where he sees that it falls to pieces
const MOST_IN = 26, HEAVIEST = 45 // pieces and kilos in one thing
const APART = 0.9 // of wear: here it falls to pieces
const TOO_HEAVY = 14 // kilos that he cannot lift any more
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), plain = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
const SAME = /^You turn it round/

/** The things that no form fits: he makes them, changes them, tries them out, and at the end they fall to pieces. What they are and can do is in shared/own.ts. */
export class Owns {
  #h: Hands
  readonly list: Inventions
  constructor(hands: Hands, dir: string) { this.#h = hands; this.list = new Inventions(dir) }
  get #s(): State { return this.#h.body.state }
  get #now() { return this.#h.body.now() }

  /** An own thing in his paws or beside him, by its name. */
  find(text: string): Built | undefined {
    const s = this.#s, n = plain(text), far = (b: Built) => (b.held ? -1 : distanceTo(b, s.x, s.z))
    const all = s.built.filter(b => isOwn(b) && far(b) < NEAR), short = n.replace(/^\d+ /, '')
    return all.filter(b => n.includes(plain(b.name))).sort((a, b) => b.name.length - a.name.length || far(a) - far(b))[0] ?? (short && !stuffIn(short) ? all.filter(b => plain(b.name).endsWith(` ${short}`)).sort((a, b) => far(a) - far(b))[0] : undefined) // "the boat" is his small reed boat
  }
  /** Why he cannot carry it. */
  stays(b: Built): string { return !isOwn(b) ? '' : isPegs(b) ? `You pull at the ${b.name}, and the wall holds ${pegsOf(b) > 1 ? 'them' : 'it'}.` : b.how === 'dig' || b.how === 'plant' ? `${theOwn(b.name, true)} stands firm in the earth. You cannot carry it.` : does(b).kg > TOO_HEAVY ? `${theOwn(b.name, true)} is too heavy. One side goes up, and you let go.` : '' }
  look(text: string): { text: string; at: Pt } | undefined { const s = this.#s, b = this.find(text); return b && { at: b.held ? [s.x, s.z] : [b.x, b.z], text: lookWords(b) } }

  // ---- making

  #built(b: Pick<Built, 'id' | 'name' | 'how'> & Partial<Built>, h: Have, grip: number): Built {
    const s = this.#s, n = Object.values(h).reduce((a, m) => a + m, 0), of = Object.keys(h).sort((x, y) => h[y]! - h[x]!)[0]!, work = 0.3 + 0.05 * n
    return { x: s.x, z: s.z, turn: s.heading, craft: Math.min(1, 0.35 + 0.55 * this.#h.skill()), at: this.#now, left: 0, wear: 0, ...b, what: 'own', work, mix: { body: { of, n, has: n, need: n, fit: grip, parts: h } } }
  }
  /** Not more than one thing takes. What he named without a number is some of it, and not all that lies there. */
  #some(have: Have, open: Set<string>, act: Action): Have {
    const out: Have = {}
    let n = 0, kg = 0
    for (const [k, m] of Object.entries(have)) {
      if ((act === 'dig' || act === 'plant') && stuff(k).tool) continue // he digs with it
      const take = Math.min(open.has(k) ? 5 : m, m, MOST_IN - n, Math.floor((HEAVIEST - kg) / stuff(k).kg))
      if (take > 0) { out[k] = take; n += take; kg += take * stuff(k).kg }
    }
    return out
  }
  /** Something of his own comes of it, or he sees why not. sure: only when his words name a thing that this land does not know. undefined: it is no matter of this file. */
  makes(act: Action, have: Have, idea: string, open: Set<string>, sure: boolean): string | undefined {
    const s = this.#s, now = this.#now, want = wished(idea), kinds = Object.keys(have)
    if (!want || want.sure !== sure || !kinds.length) return
    const names = want.name || idea.toLowerCase().slice(0, 60), lost = (says: string) => this.list.tried(names, idea, act, have, says, false, now)
    if (!joins(act) || kinds.every(k => stuff(k).food) || (!sure && !['tie', 'hang', 'weave', 'press'].includes(act))) return
    const h = this.#some(have, open, act)
    if (!Object.keys(h).length || (!sure && Object.keys(h).length < 2)) return
    const ok = holds(act, h)
    if ('why' in ok) { lost(ok.why); return sure && act !== 'spread' ? this.#h.fail(act, ok.why) : undefined }
    const own = cleanName(want.name), name = own && !this.#h.taken(own) ? own : plainName(act, h), d = doesOf(act, h), id = `b${++s.made}`
    let b = this.#built({ id, name, how: act }, h, ok.grip), old = ''
    if (d.small) { if (s.holding) b = this.#before(b); else b.held = true }
    else {
      const to = placeFor(b, s.built, s, 0, this.#h.goals(), s.fires)
      if (!to) return this.#h.fail(act, 'There is no flat, free ground for it here.')
      const hers = this.#h.body.grown?.by('other', o => o.hers(to))
      if (hers) return this.#h.fail(act, hers)
      b = to; old = stoodHere(s, b, now)
      this.#h.body.face([to.x, to.z])
    }
    this.#h.use(h)
    this.#h.do(act, Math.min(2, (d.small ? 0.3 : 0.6) + 0.05 * b.mix.body!.n), { own: b, event: `Made ${/^\p{Lu}/u.test(name) ? name : `a thing: ${name}`}`, skill: 'crafting', much: 0.04 })
    const says = `${madeWords(act, h)} ${gripWords(ok.grip)} ${b.held ? 'You hold it in your paws.' : d.small ? 'It lies in front of you.' : 'It stands in front of you.'} For you it is "${name}" now.`
    this.list.tried(want.name || name, idea, act, h, says, true, now)
    return says + old
  }
  /** On the ground in front of him. */
  #before(b: Built): Built { const s = this.#s, { held: _, ...rest } = b; return { ...rest, x: s.x + Math.sin(s.heading) * 0.45, z: s.z + Math.cos(s.heading) * 0.45, turn: s.heading + Math.PI } }
  /** The work is over, and it is there. */
  born(b: Built) {
    const s = this.#s, old = s.built.some(o => o.id === b.id)
    if (b.held && s.holding && s.holding !== b.id) b = this.#before(b)
    if (b.held) s.holding = b.id
    s.built = old ? s.built.map(o => (o.id === b.id ? b : o)) : [...s.built, b]
    if (!old) { this.#h.body.proud(8); this.#h.body.enjoy(b.name, this.#h.body.grown?.drives ? JOY.made : 15, `own ${b.how} ${Object.keys(partsIn(b)).sort().join()}`); this.#h.body.grown?.own(b, this.#now); this.#room(b) }
  }

  // ---- changing it, and trying it out

  /** He does something with an own thing. undefined: none is in his words, or it is there only as a place. */
  with(t: Try, have: () => Have, parts: (things: string[]) => Have | string): string | undefined {
    const s = this.#s, now = this.#now, named = t.things.map(o => this.find(o)), b = named.find(o => o) ?? (t.on && !/\b(beside|by|near|next|round|around|behind|under)\b|^(the )?(tree|water|ground|earth|grass|fire|stream|river)$/i.test(t.on.trim()) ? this.find(t.on) : undefined)
    if (!b) return
    const rest = t.things.filter((_, i) => !named[i]), word = t.action.toLowerCase().trim().split(/\s+/)[0]!, act = word === 'use' ? undefined : actOf(word, t.idea ?? '', have()), other = named.find(o => o && o !== b), d = does(b), round = `${word === 'use' ? '' : word} ${t.idea ?? ''} ${named.some(o => o) ? t.on ?? '' : ''} ${t.where ?? ''}`
    const lends = d.edge && act === 'cut' && (rest.length || /tree|branch|trunk/.test(round)) ? 'sharp stone' : d.edge && d.far && act === 'hit' && /\b(fish|water|pool|river|stream|lake)\b/.test(round.toLowerCase()) ? 'spear' : ''
    if (lends) return this.#h.again({ ...t, things: [...rest, `1 ${lends}`] }, lends, much => this.#worn(b, 2 * much))
    if ((rest.length || other) && act && (joins(act) || act === 'rub')) {
      const more = parts(rest)
      return typeof more === 'string' ? more : this.#add(b, act === 'rub' ? 'press' : act, more, other, t.idea ?? '')
    }
    if (act === 'burn') return this.#burn(b)
    const tool = act === 'cut' && rest.length ? parts(rest) : undefined, sharp = !!tool && typeof tool !== 'string' && Object.keys(tool).some(k => stuff(k).sharp)
    if (act === 'cut' && tool && (sharp || !named.some(o => o))) { // he cuts into it
      if (typeof tool === 'string') return tool
      const says = sharp ? `The edge goes into ${theOwn(b.name)}, and some of it hangs loose now.` : `It leaves only a dent on ${theOwn(b.name)}.`
      this.#h.do(act, 0.12, { event: `Tried out ${theOwn(b.name)}` })
      return `${says}${this.#worn(b, sharp ? 0.2 : 0.03) ? ' Then it comes to pieces, and the parts lie on the ground.' : ''}`
    }
    const water = waterNear(s.x, s.z, 1.5), at = { water: !!water, wind: wind(now) > 0.4, tree: !!treeNear(s.x, s.z), sun: isLight(now, s) && sunAt(now, s).elevation > 0.2 && !rainAt(now, s), lifts: lifts(b) }
    let u: Used | undefined
    for (const words of [round, b.name]) if (!u || SAME.test(u.says)) u = useOf(b, words, at)
    const { says, wear, act: does_ } = u!
    if (water && /water/.test(says)) this.#h.body.face(water); else if (!b.held) this.#h.body.face([b.x, b.z])
    this.#h.do(does_, 0.12, { event: `Tried out ${theOwn(b.name)}` })
    this.list.used(b.name, says, now)
    return `${says}${this.#worn(b, wear * (1.4 - (b.mix.body?.fit ?? 0.5))) ? ' Then it comes to pieces, and the parts lie on the ground.' : ''}`
  }
  #add(b: Built, act: Action, more: Have, other: Built | undefined, idea: string): string {
    const s = this.#s, had = partsIn(b), h: Have = { ...had }
    for (const g of [more, other ? partsIn(other) : {}]) for (const [k, n] of Object.entries(g)) h[k] = (h[k] ?? 0) + n
    if (!Object.keys(more).length && !other) return 'You hold nothing that you could put on it.'
    if (Object.values(h).reduce((a, n) => a + n, 0) > MOST_IN || kilosOf(h) > HEAVIEST) return `There is no room for more on ${theOwn(b.name)}.`
    // What was woven or set into the earth stays so. A knot or clay only puts something new on it.
    const how = b.how ?? act, on = holds(act, act === 'tie' || act === 'hang' ? h : { ...more, ...(act === 'press' ? {} : had) }), whole = holds(how, h), ok = 'grip' in whole ? whole : on
    if ('why' in on && 'why' in whole) return this.#h.fail(act, on.why)
    if (!('grip' in ok)) return this.#h.fail(act, ok.why)
    const want = /\b(into|becomes?|turn it)\b/i.test(idea) ? wished(idea.replace(/^.*?\b(into|becomes?|turn it)\b/i, '')) : undefined, own = want?.sure ? cleanName(want.name) : '', name = own && own !== b.name && !this.#h.taken(own) ? own : b.name, next = this.#built({ ...b, name, how }, h, ok.grip), d = doesOf(how, h)
    next.wear = b.wear * 0.6
    if (b.held && !d.small) delete next.held // it is too large for his paws now
    const to = d.small || (!b.held && !does(b).small) || (!b.held && fits(next, s.built, [s.x, s.z], this.#h.goals())) ? next : placeFor(next, s.built.filter(o => o !== b && o !== other), s, 0, this.#h.goals()) // it can be so large now that it closes his way
    if (!to) return this.#h.fail(act, 'There is no flat, free ground for it here.')
    this.#h.use(more)
    if (b.held && !to.held) s.holding = null
    if (other) { this.#h.body.grown?.ties?.ended(other.id); s.built = s.built.filter(o => o !== other); s.heaps = spilled(s.heaps, other.id); if (s.holding === other.id) s.holding = null }
    if (!to.held) this.#h.body.face([to.x, to.z])
    this.#h.do(act, 0.35, { own: to, event: `Changed ${theOwn(b.name)}`, skill: 'crafting', much: 0.03 })
    const put = other ? theOwn(other.name) : list(Object.entries(more).map(([k, n]) => (n === 1 ? `the ${stuff(k).one}` : `the ${plainOf(k)}`))), says = `You put ${put} on ${theOwn(b.name)}. ${gripWords(ok.grip)}${b.held && !to.held ? ' It is too large for your paws now, and it stands in front of you.' : ''}${name !== b.name ? ` For you it is "${name}" now.` : ''}`
    if (name !== b.name) this.list.tried(name, idea, act, h, says, true, this.#now); else this.list.used(b.name, says, this.#now)
    return says
  }
  #burn(b: Built): string {
    const s = this.#s, now = this.#now, fire = s.fires.find(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 2), h = partsIn(b)
    if (!fire) return this.#h.fail('burn', this.#h.noFire())
    if (!does(b).burns) { this.#worn(b, 0.2); this.#h.do('burn', 0.1, { event: `Tried out ${theOwn(b.name)}` }); return `${big(theOwn(b.name))} gets black at the edges. It does not burn, and you take it out again.` }
    this.#gone(b)
    for (const [k, n] of Object.entries(h)) if (!stuff(k).burns) this.#h.lay(k, n)
    this.#h.do('burn', 0.1, { fire: { id: fire.id, x: fire.x, z: fire.z, hours: Math.min(4, fuelOf(h)) }, event: `Put ${theOwn(b.name)} into the fire`, skill: 'making fire', much: 0.01 })
    return `The flames go up through ${theOwn(b.name)}, and it falls together. In a short time nothing of it is left${Object.keys(h).some(k => !stuff(k).burns) ? ' but what does not burn' : ''}.`
  }
  /** An idea that nothing came of, and that no form fits. */
  failed(act: string, have: Have, idea: string, says: string) { const w = wished(idea); if (w) this.list.tried(w.name || idea.toLowerCase().slice(0, 60), idea, act, have, says, false, this.#now) }

  /** A thing of only stones or clay has a plain form already. It is still an idea that could get a better one. */
  known(act: Action, have: Have, idea: string) { const w = wished(idea); if (w?.sure) this.list.tried(w.name, idea, act, have, 'It became a plain heap or a clay thing with this name.', true, this.#now) }

  // ---- the end of it

  #gone(b: Built) { const s = this.#s; this.#h.body.grown?.ties?.ended(b.id); s.built = s.built.filter(o => o.id !== b.id); s.heaps = spilled(s.heaps, b.id); if (s.holding === b.id) s.holding = null }
  /** It helped with other work, and that wears it. */
  wears(id: string, much: number) { const b = this.#h.body.state.built.find(b => b.id === id); if (b && this.#worn(b, much)) this.#h.body.state.news = [...this.#h.body.state.news, `${big(theOwn(b.name))} comes to pieces, and the parts lie on the ground.`].slice(-6) }
  /** true: it came to pieces. */
  #worn(b: Built, much: number): boolean {
    const s = this.#s, now = s.built.find(o => o.id === b.id)
    if (!now) return false
    if (now.wear + much >= APART) { this.#falls({ ...now, wear: APART }); return true }
    s.built = s.built.map(o => (o === now ? { ...o, wear: o.wear + much } : o))
    return false
  }
  /** Some of what it was made of lies on the ground there. */
  #falls(b: Built) {
    const s = this.#s, [x, z] = b.held ? [s.x, s.z] : [b.x, b.z], has = Object.fromEntries(Object.entries(partsIn(b)).flatMap(([k, n]) => { const left = stuff(k).hard ? n : Math.floor(n * (1 - 0.6 * b.wear)); return left && k !== 'clay' ? [[k, { n: left, old: 0, wet: 0 }]] : [] }))
    stoodThere(s, b, this.#now)
    this.#gone(b)
    const loose = s.heaps.filter(o => !o.in && !vesselOf(o)), heap = loose.find(o => Math.hypot(o.x - x, o.z - z) < 1.6)
    if (!Object.keys(has).length || (!heap && loose.length >= ROOM.heaps)) return
    if (heap) { const all = { ...heap.has }; for (const [k, o] of Object.entries(has)) { const was = all[k]; all[k] = was ? { ...was, n: was.n + o.n } : o } s.heaps = s.heaps.map(o => (o === heap ? { ...o, has: all } : o)) } else s.heaps = [...s.heaps, { id: `h${++s.made}`, x, z, has }]
  }
  #ends(b: Built) {
    const s = this.#s, near = Math.hypot(b.x - s.x, b.z - s.z) < SMELLS && s.activity.kind !== 'sleep'
    this.#falls(b)
    if (near) { s.news = [...s.news, `${theOwn(b.name, true)} fell to pieces. What is left of it lies on the ground.`].slice(-6); this.#h.body.changed(`${theOwn(b.name, true)} fell to pieces`) } // far away he does not see it
  }
  /** The weather ends each of them at some time. */
  age() { const s = this.#s, a = s.activity; for (const b of s.built) if (isOwn(b) && !b.held && b.wear >= APART && !('id' in a && a.id === b.id) && !(a.kind === 'try' && a.then.own?.id === b.id)) this.#ends(b) }
  /** There are never too many: the oldest and most worn one goes, and not one that he has beside him. */
  #room(but: Built) {
    const s = this.#s, all = s.built.filter(b => isOwn(b) && !b.held && b.id !== but.id), over = all.length + (but.held ? 0 : 1) - ROOM.own
    const order = (b: Built) => (Math.hypot(b.x - s.x, b.z - s.z) < NEAR ? -10 : 0) + b.wear * 3 + (this.#now - b.at) / (24 * HOUR * 10)
    for (const b of all.sort((a, b) => order(b) - order(a)).slice(0, Math.max(0, over))) this.#ends(b)
  }
}
/** The act that his idea speaks of, when he only says that he uses a thing. */
export const actIn = (idea: string, have: Have): Action | undefined => idea.toLowerCase().split(/[^\p{L}]+/u).map(w => ((ACTIONS as readonly string[]).includes(w) ? w as Action : /^(make|build|craft|construct|create|assemble|form|shape|do|use|try)$/.test(w) ? undefined : actOf(w, '', have))).find(o => o)
