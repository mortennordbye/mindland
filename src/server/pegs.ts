/**
 * Pegs in a wall of his house, for his tools, his rope and his clothes. What they are and how much they hold is in shared/pegs.ts.
 * He makes them when his own words speak of pegs or hooks, or of sticks that he pushes into the wall to hang something on. Nobody tells him that they exist. Only with "order".
 */
import { groupIn, list, parse, plainOf, stuff, stuffIn, type Action, type Have } from '../shared/craft.ts'
import { canReach, type Pt } from '../shared/land.ts'
import { distanceTo, homeAt, homesOf, HU, HV, keptFree, outOf, standOf, walkable, type Built, type Home } from '../shared/made.ts'
import { holdsPegs, inWall, isPegs, MOST_PEGS, PEG, pegsFor, pegsLeft, pegsOf, pegsUsed, wallOf } from '../shared/pegs.ts'
import type { Then } from '../shared/state.ts'
import { hangs } from '../shared/store.ts'
import type { Inventions } from './inventions.ts'
import type { Body } from './making.ts'
import { BESIDE, big, KNOWN, REACH } from './paws.ts'
import { AROUND } from './spots.ts'
import type { Stores } from './stores.ts'
import type { Try } from './trying.ts'

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const WALL = /\bwalls?\b/, PEGS = /\b(?:pegs?|hooks?)\b/, HANGS = /\b(?:hang|hangs|hanging|hung)\b|\b(?:off|from|up from|above) the (?:floor|ground)\b/, GROUND = /\b(?:ground|floor|earth|grass)\b/, INSIDE = /\b(?:house|hut|cabin|home|inside|indoors)\b/
const INTO = /\b(?:push\w*|press\w*|driv\w+|hammer\w*|knock\w*|hit|beat|stick|stuck|wedg\w+|jam\w*|pok\w+|pound\w*)\b/, PUTS = /^(?:push|press|drive|hammer|knock|hit|beat|stick|wedge|jam|poke|pound|set|put|place|plant|insert|fix|fasten|attach|tie|bind|make|build|hang|add|mount)\b/
/** The pegs hold the wall itself: that is work on the wall. */
const HOLDS_WALL = /\b(?:hold|holds|keep|keeps|fix|fasten|tie|make|push|press|add to) (?:up )?(?:the |my |this |that )?(?:(?:left|right|back|front) )?walls?\b(?! (?:pegs?|hooks?)\b)|(?<!\b(?:in|into|on|onto|at|of|from) (?:the |my |this |that )?(?:(?:left|right|back|front) )?)\bwalls? (?:stays?|holds?|keeps?|is|are|do|does|will|can)\b|\b(?:hold|holds|keep|keeps|fix|fasten|tie) (?:the |my )?(?:sticks|stones) (?:of|in) (?:the|my) (?:\w+ )?wall\b/
const FOR_WALL = /\bfor (?:the |my |this )?(?:(?:left|right|back|front) )?walls?\b(?! (?:pegs?|hooks?)\b)/, FIRM = /\b(?:holds?|keeps?|stays?|(?:tight|firm|strong)(?! (?:\w+ )?(?:pegs?|hooks?)\b)|firmly)\b/, GOODS = /\b(?:tools?|axes?|spears?|digging|ropes?|herbs|cloaks?|coats?|cloth|clothes|blanket|baskets?|things?|stuff|gear)\b/
/** Only these words may stand there. Each other one names a thing, a work or a place, or nobody knows what it is, and then it is as before: a rack, a line, a pole and a gap in the wall have words that are not here. */
const MAY = new Set(`a an the my our all some this that these those it its them they i me is are be so and or with of for to in into on onto at by up s t do does don doesn not no nothing never ever more than one two three four five many each every always still only just good dry big small little short long low high thin thick tight firm firmly strong neat new proper damn damned bloody same when where which while can will then now here there out from off
 peg pegs hook hooks stick sticks wall walls left right back front side inside indoors house hut cabin home row between stone stones
 push pushed pushing pushes press pressed drive driven driving hammer hammered knock knocked hit beat stuck wedge wedged jam jammed poke poked pound pounded set put place placed insert fix fixed fasten fastened tie tied make build add
 hang hangs hanging hung hold holds keep keeps kept lie lies lying stay stays floor ground above over reach way find want need
 tool tools axe axes spear spears digging rope ropes vine herbs cloak cloaks coat coats cloth clothes blanket basket baskets thing things stuff gear own bundle bundles`.split(/\s+/))
const only = (t: string) => t.split(' ').every(w => !w || /^\d+$/.test(w) || MAY.has(w))

/** Does he want pegs in a wall? Only when his own words say so and name nothing else. Only his words count here, and not where he is. */
export function wantsPegs(t: Try): boolean {
  const word = plain(t.action), place = plain([t.on, t.where].filter(Boolean).join(' ')), idea = plain(t.idea ?? ''), all = `${place} ${idea}`.trim(), kinds = t.things.map(o => stuffIn(o))
  if (!PUTS.test(word) || !only(all) || !kinds.includes('stick') || !kinds.every(k => k === 'stick' || k === 'stone' || k === 'flat stone' || k === 'rope' || k === 'vine') || /\b(?:stones?|sticks?) of\b|\bon the (?:stones?|sticks?)\b/.test(place)) return false
  if (GROUND.test(place) && !WALL.test(all)) return false
  if (HOLDS_WALL.test(idea) || (FOR_WALL.test(idea) && !HANGS.test(idea)) || (FIRM.test(idea) && !HANGS.test(idea) && !GOODS.test(idea))) return false
  if (PEGS.test(idea) || PEGS.test(place)) return WALL.test(all) || (HANGS.test(all) && (!place || INSIDE.test(place)))
  return WALL.test(all) && HANGS.test(idea) && INTO.test(`${word} ${idea.replace(/\bsticks?\b(?= (?:in|into|on|to|for|that|which|from|so|and)\b)/g, '')}`) && !/^(?:tie|bind|hang)\b/.test(word)
}

/** What the trying lends to this file. */
export type Lends = { body: Body; list: Inventions; stores: Stores; have(): Have; use(h: Have): void; skill(): number; do(act: Action, hours: number, then: Then): void; fail(act: Action, says: string): string }
type Side = NonNullable<Built['pegs']>['side']
const LEAD = '^(?:(?:back|up|high|right) )?(?:(?:on|onto|in|into|to|at|from|over) )?(?:(?:the|my|our|its|their|a|one of the|one of my) )?(?:(?:own|free|first|last|empty|wooden|wall) )*'
/** "On its peg", "the pegs in the back wall", and "the back wall of the house". "The gap in the wall" is neither. */
const NAMED = new RegExp(`${LEAD}(?:pegs?|hooks?)(?: (?:in|on|by|at|along|of|beside|inside|near) .+)?$`), A_WALL = new RegExp(`${LEAD}(?:(?:left|right|back|front|inner|inside) )*walls?(?: of (?:sticks?|stones?|reeds?|poles?))?(?: (?:of|in|inside) (?:the|my|our) (?:house|hut|cabin|home))?$`), SIDE = /\b(left|right|back|front)\b/
/** What goes on a peg when he only says "the wall", and what has its place there when he names no spot. Grass and reeds on a wall are work on it. */
const THERE = (k: string) => ['stone axe', 'digging stick', 'spear', 'rope', 'basket', 'herbs', 'dried herbs'].includes(k) || (hangs(k) && (!!stuff(k).cloth || /blanket|cloak/.test(k))), BY_ITSELF = (k: string) => THERE(k) && !/basket|herbs|blanket|^cloth$/.test(k)
const ALSO = new Set('dry dries drying wet damp rain night morning evening tomorrow ready safe paws use them'.split(' ')), COUNTS = ['', 'one', 'two', 'three', 'four', 'five'], HALF = 0.6 // metres: half of the longest row
const ON_IT = /\b(?:on|onto|to) (?:its|the|my|a) (?:\w+ )?(?:pegs?|hooks?|wall)\b(?: (?:in|on|of) (?:the|my) (?:(?:left|right|back|front) )?(?:wall|house)\b)*/ // what he says of it after that is why
const names = (on: string, far: boolean) => NAMED.test(on) || (far && A_WALL.test(on))

export class Pegs {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #s() { return this.#p.body.state }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }
  #all(far: number): Built[] { return this.#s.built.filter(b => isPegs(b) && this.#near(b) < far).sort((a, b) => this.#near(a) - this.#near(b)) }
  #has(b: Built) { return this.#s.heaps.find(h => h.in === b.id)?.has ?? {} }
  #room(b: Built, k: string) { return pegsLeft(b) - pegsUsed(this.#has(b)) >= pegsFor(k) }
  /** Is he so that his paws come to it? Through the wall of his house they do not. */
  reaches(b: Built): boolean { const s = this.#s, h = homeAt(s.built, s.x, s.z); return h?.id === b.pegs!.home && distanceTo(b, s.x, s.z) < REACH }
  /** The pegs that his words for a spot mean, for this thing. A wall means them only for what has its place on a peg. wall: also the pegs in another wall, when that one has none. */
  means(on: string, k: string, wall = false): Built | undefined {
    const t = plain(on), side = SIDE.exec(t)?.[1]
    if (!names(t, THERE(k)) || !hangs(k)) return
    const all = this.#all(KNOWN), same = all.filter(b => !side || b.pegs!.side === side), of = same.length || !(wall || NAMED.test(t)) ? same : all
    return of.find(b => this.#room(b, k)) ?? of[0]
  }
  /** He names no spot for it at his house: a free peg. elsewhere: this thing has its place at another spot. */
  keeps(k: string, elsewhere: (h: Home, b: Built) => boolean, side?: string): Built | undefined {
    if (!BY_ITSELF(k)) return
    const homes = homesOf(this.#s.built)
    return this.#all(AROUND).find(b => { const h = homes.find(h => h.id === b.pegs!.home); return !!h && (!side || b.pegs!.side === side) && this.#room(b, k) && !elsewhere(h, b) })
  }
  byId(id: string): Built | undefined { return this.#s.built.find(b => b.id === id && isPegs(b)) }
  hangs(b: Built, have: Have): string { return this.#p.stores.onto(b, have) }

  // ---- what he does

  /** What he wants to hang on them or on the wall, out of what he has. undefined: he wants another thing. */
  #hung(t: Try): { have: Have; on: string } | undefined {
    const word = plain(t.action), all = this.#p.have(), have: Have = {}, idea = plain(t.idea ?? ''), on = [t.on, t.where, ON_IT.exec(idea)?.[0]].map(o => plain(o ?? '')).find(o => o && names(o, true))
    if (!on || !/^(?:hang|put|place|keep|store|return|set)\b/.test(word) || !idea.split(' ').every(w => only(w) || ALSO.has(w)) || [t.on, t.where].some(o => o && !only(plain(o)))) return
    for (const o of t.things) { const p = parse(o) ?? groupIn(o, k => all[k]), n = p && all[p.what]; if (!p || !n || !hangs(p.what) || !(NAMED.test(on) || THERE(p.what))) return; have[p.what] = Math.min(n, (have[p.what] ?? 0) + (p.n || n)) }
    return Object.keys(have).length ? { have, on } : undefined
  }
  /** What he does is some steps away: his pegs, or the wall in which they will be. He goes there first. */
  away(t: Try): { of: Built; name: string; near: number; stays: string } | undefined {
    const s = this.#s, to = (of: Built, name: string) => (this.reaches(of) ? undefined : { of, name, near: this.#near(of), stays: '' }), h = this.#hung(t), b = h && Object.keys(h.have).every(k => s.carry[k]) ? this.means(h.on, Object.keys(h.have)[0]!, true) : undefined
    if (b) return to(b, b.name)
    const find = this.#find(t)
    if (find) return to(find.b, find.b.name)
    const side = this.#side(t), at = wantsPegs(t) && s.carry.stick ? this.#more(side) ?? this.#place(side) : undefined
    return at && typeof at !== 'string' ? to(at, inWall(at).replace(/^in the /, '')) : undefined
  }
  /** undefined: he wants another thing, and it is as before. */
  attempt(t: Try): string | undefined {
    const h = this.#hung(t), k = h && Object.keys(h.have)[0]!, find = this.#find(t)
    if (find && this.reaches(find.b)) return `The ${find.name} does not stay on the ${find.b.name}. You still hold it.`
    if (h && k) {
      const b = this.means(h.on, k, true)
      if (b && this.reaches(b)) { const side = SIDE.exec(h.on)?.[1]; return `${side && side !== b.pegs!.side ? `Nothing in the ${side} wall holds ${this.#them(h.have)} up. ` : ''}${this.hangs(b, h.have)}` }
      const up = b || !/^hang\b/.test(plain(t.action)) || NAMED.test(h.on) ? undefined : this.#p.stores.fromBeams(h.have)
      return up && `Nothing in the wall holds ${this.#them(h.have)} up. ${up}`
    }
    if (/^(?:mend|repair|fix|patch|renew|replace)\b/.test(plain(t.action))) { const b = [t.on, ...t.things].map(o => plain(o ?? '')).some(o => NAMED.test(o)) ? this.#all(BESIDE).find(b => this.reaches(b)) : undefined; if (b) return this.mends(b) }
    return wantsPegs(t) ? this.#makes(t) : undefined
  }
  /** The find in his paw that he names for a peg. Such a thing has no loop, and it stays on nothing of his. */
  #find(t: Try): { b: Built; name: string } | undefined {
    const s = this.#s, o = s.items.find(i => i.id === s.holding), on = [t.on, t.where].map(p => plain(p ?? '')).find(p => NAMED.test(p)), b = o && on && /^(?:hang|put|place|keep|store|set)\b/.test(plain(t.action)) && t.things.length === 1 && plain(t.things[0]!).replace(/^(?:the|my|a) /, '') === plain(o.name) ? this.#all(KNOWN)[0] : undefined
    return b && { b, name: o!.name }
  }
  #them(h: Have) { const all = Object.entries(h); return all.length > 1 || all[0]![1] > 1 ? 'them' : 'it' }
  #side(t: Try) { return SIDE.exec(plain([t.on, t.where, t.idea].filter(Boolean).join(' ')).replace(/\b(?:left|right|back|front)\b(?! (?:inner |inside )?wall)/g, ''))?.[1] as Side | undefined }
  /** Pegs of his in which there is room for one more stick. */
  #more(side?: Side): Built | undefined { const all = this.#all(AROUND).filter(b => pegsLeft(b) < MOST_PEGS); return side ? all.find(b => b.pegs!.side === side) : all[0] }
  /** A free part of a wall that is done, inside, the nearest to him: not at the door, over his bed or at a fire, and nothing tall stands there. Or why there is none. undefined: no house of his is near. */
  #place(side?: Side): Built | string | undefined {
    const s = this.#s, here = homeAt(s.built, s.x, s.z), h = here?.kind === 'house' ? here : homesOf(s.built).filter(h => h.kind === 'house' && this.#near(h) < KNOWN / 2).sort((a, b) => this.#near(a) - this.#near(b))[0], land = walkable(s.built)
    if (!h) return
    const sides = (side ? [side] : ['back', 'left', 'right'] as const).filter(d => holdsPegs(wallOf({ pegs: { home: h.id, side: d } } as Built, [h])))
    if (!sides.length) {
      const all = (['back', 'left', 'right'] as const).map(d => wallOf({ pegs: { home: h.id, side: d } } as Built, [h])), of = side && wallOf({ pegs: { home: h.id, side } } as Built, [h]), made = (w: Built | undefined) => !!w && w.left <= 0
      if (side) return `The ${side} wall of your house is ${made(of) ? 'worn, with large holes' : 'not done'}. The sticks find no hold in it.`
      return `${all.every(made) ? 'The walls of your house are worn, with large holes' : all.some(made) ? 'No wall of your house is whole' : 'No wall of your house is done'}. The sticks find no hold there.`
    }
    const all: Built[] = sides.flatMap(d => [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.1, -1.1].flatMap(on => {
      const half = d === 'back' || d === 'front' ? HU : HV, to = (d === 'back' || d === 'front' ? HV : HU) - PEG.off, [u, v] = d === 'back' ? [on, -to] : d === 'front' ? [on, to] : [d === 'left' ? -to : to, on], [x, z] = outOf(h, u, v)
      return Math.abs(on) + HALF > half - 0.15 ? [] : [{ id: '', what: 'own', name: 'pegs', x, z, turn: h.turn + { back: 0, front: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[d], pegs: { home: h.id, side: d }, craft: 0, at: 0, mix: {}, work: 0, left: 0, wear: 0 }]
    }))
    const free = (b: Built) => [-HALF, -HALF / 2, 0, HALF / 2, HALF].every(u => [0, 0.25].every(v => { const [x, z] = outOf(b, u, v); return !keptFree(s, x, z) && !s.built.some(o => !o.site && !o.held && o.what !== 'line' && o.what !== 'bed of leaves' && distanceTo(o, x, z) < 0.08) }))
    const stands = (b: Built) => { const at: Pt = standOf(b); return !land.blocked(...at) && (this.reaches(b) || canReach([s.x, s.z], land)(at)) }
    return all.sort((a, b) => this.#near(a) - this.#near(b)).find(b => free(b) && stands(b)) ?? (side ? `There is no free part of the ${side} wall where your paws reach it.` : 'There is no free part of a wall in your house where your paws reach it.')
  }
  #makes(t: Try): string | undefined {
    const s = this.#s, p = this.#p, has = p.have().stick ?? 0, said = t.things.reduce((n, o) => n + (stuffIn(o) === 'stick' || /\bsticks?\b/.test(o) ? parse(o)?.n ?? (Number(/\d+/.exec(o)?.[0]) || 0) : 0), 0), word = COUNTS.findIndex(w => w && new RegExp(`\\b${w} (?:\\w+ )?(?:pegs?|hooks?)\\b`).test(plain(t.idea ?? '')))
    if (has < 1) return
    const old = this.#more(this.#side(t)), n = Math.min(has, said || (word > 0 ? word : 4), MOST_PEGS - (old ? pegsLeft(old) : 0)), at = old ?? this.#place(this.#side(t))
    if (at === undefined) return
    if (typeof at === 'string') return p.fail('press', at)
    if (!this.reaches(at)) return `The ${at.pegs!.side} wall of your house is too far away to reach from here. You still have the ${has > 1 ? 'sticks' : 'stick'}.` // only when no way goes there
    return old ? this.#adds(old, n) : this.#puts(at, n, t.idea ?? '')
  }
  #body(n: number): Built['mix'] { return { body: { of: 'stick', n, has: n, need: n, fit: 0.7, parts: { stick: n } } } }
  /** The sticks lie on the floor under it while he works, so nothing is lost when something stops him. stands() takes them from there. */
  #lays(b: Built, n: number) { const s = this.#s; this.#p.use({ stick: n }); s.heaps = [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, has: { stick: { n, old: 0, wet: 0 } } }]; this.#p.body.face([b.x, b.z]) }
  /** They are in the wall now. */
  stands(b: Built) {
    const s = this.#s, h = b.pegs && s.heaps.findLast(h => !h.in && h.x === b.x && h.z === b.z && h.has.stick), n = pegsOf(b) - (this.#adding ?? 0)
    this.#adding = undefined
    if (!h) return
    const { stick, ...rest } = h.has, left = stick!.n - n
    s.heaps = s.heaps.flatMap(o => (o !== h ? [o] : left > 0 || Object.keys(rest).length ? [{ ...h, has: { ...rest, ...(left > 0 && { stick: { ...stick!, n: left } }) } }] : []))
  }
  #adding?: number | undefined // how many were in the wall already
  #between(b: Built): string { const w = wallOf(b, homesOf(this.#s.built)), m = w?.mix, of = m?.body?.of ?? 'stick'; return m?.fill && m.fill.has / m.fill.need > 0.8 ? `into the ${plainOf(m.fill.of)}` : `in between the ${stuff(of).many.replace(/^pieces of /, '').replace(/^bunches of /, '')}` }
  #puts(at: Built, n: number, idea: string): string {
    const s = this.#s, p = this.#p, one = n === 1, b: Built = { ...at, id: `b${++s.made}`, name: one ? 'peg' : 'pegs', how: 'press', craft: Math.min(1, 0.35 + 0.55 * p.skill()), at: p.body.now(), work: 0.2 + 0.06 * n, mix: this.#body(n) }, hers = p.body.grown?.by('other', o => o.hers(b))
    if (hers) return p.fail('press', hers)
    this.#lays(b, n); this.#adding = undefined
    const says = `You pushed ${one ? 'a short stick' : `${COUNTS[n]} short sticks`} ${this.#between(b)} of the ${b.pegs!.side} wall, up from the floor. ${one ? 'It looks out of it, and it holds' : 'They look out of it side by side, and they hold'} when you pull. For you ${one ? 'it is' : 'they are'} "${b.name}" now.`
    p.do('press', b.work, { own: b, event: 'Made pegs in a wall', skill: 'crafting', much: 0.03 })
    p.list.tried(b.name, idea, 'press', { stick: n }, says, true, p.body.now())
    return says
  }
  #adds(b: Built, n: number): string {
    const left = pegsLeft(b), gone = pegsOf(b) - left, all = left + n
    this.#lays(b, n); this.#adding = left
    this.#p.do('press', 0.1 + 0.06 * n, { own: { ...b, name: b.name === 'peg' && all > 1 ? 'pegs' : b.name, mix: this.#body(all), wear: Math.min(0.12, b.wear * 0.6) }, event: 'Changed the pegs in a wall', skill: 'crafting', much: 0.02 })
    return `You pushed ${n === 1 ? 'one more stick' : `${COUNTS[n]} more sticks`} ${this.#between(b)} of the ${b.pegs!.side} wall${gone ? `, where ${gone === 1 ? 'one' : 'some'} had broken` : ''}. ${all > 1 ? `${big(COUNTS[all]!)} of them look out of the wall now, and they hold when you pull.` : 'It holds when you pull.'}`
  }
  /** "Mend the pegs": a new stick for each one that broke. */
  mends(b: Built): string {
    const gone = pegsOf(b) - pegsLeft(b), has = this.#p.have().stick ?? 0
    if (!gone) return pegsOf(b) === 1 ? 'The peg is whole, and it holds.' : 'The pegs are whole, and they hold.'
    return has ? this.#adds(b, Math.min(gone, has)) : `${pegsOf(b) === 1 ? 'The peg is' : gone === 1 ? 'One of the pegs is' : `${big(COUNTS[gone]!)} of the pegs are`} broken, and there is no stick here.`
  }
}
