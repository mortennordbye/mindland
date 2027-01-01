/**
 * Wood for his fire, only with "home": the dead branches that he sees on the trees and what his words for them mean, how much wood lies at his home, and why his fire went out while he slept.
 * It says facts, and it says them seldom: what he heard and what is still the same waits for some hours. It takes nothing from the land. What his paws break off is in woodwork.ts.
 */
import { HOUR } from '../shared/clock.ts'
import { treeName } from '../shared/grove.ts'
import { fuelOf, stuffIn, type Have } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { canReach, treesNear, type Pt, type Tree } from '../shared/land.ts'
import { exposure, homeAt, walkable, type Home } from '../shared/made.ts'
import { isLight, lightHours, rainAt, snowfall } from '../shared/seasons.ts'
import { isDeed } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { atHome, hisHeaps, homeOf, homesWith } from '../shared/store.ts'
import { LIGHTS_WITH, WOOD } from './fires.ts'
import type { Body } from './making.ts'
import { REACH } from './paws.ts'
import { mayTake } from './reasons.ts'
import { byTrunk, howFar, sideOf } from './sights.ts'
import { indoors } from './wild.ts'

const PART = '(branch(es)?|twigs?|boughs?|limbs?)', TREE = '(tree|pine|fir|trunk)s?'
/** The dead ones that still stand out of the trunk, or wood that comes off a tree. */
const DEAD = new RegExp(`\\b(dead|low|lower|thin) (\\w+ ){0,2}?(${PART}|wood)\\b|\\bdeadwood\\b|\\b(${PART}|sticks?|(fire)?wood|kindling)\\b.*\\b(on|off|from|of) (?!(\\w+ ){0,2}(under|underneath|beneath|below|beside|near|next|around|behind) )(\\w+ ){0,3}?${TREE}\\b|\\b${TREE} (${PART}|sticks?|wood)\\b`)
/** Any wood that is good for a fire. "Sticks" are what lies on the ground. */
const ANY = new RegExp(`\\b(${PART}|(fire)?wood|kindling)\\b`), ELSE = /\b(leaves|needles|fruits?|nuts?|bark|berries|cones?|moss|vines?|resin|poles?|logs?|boards?|hazel|willow|rose|bush(es)?|living|green|fresh|fallen|lying|ground)\b/
/** What he means by it: the dead branches of a tree, any wood, or nothing of the two. */
export function deadWords(text: string): 'dead' | 'wood' | undefined {
  const t = text.toLowerCase(), what = stuffIn(t)
  return !grows('home') || ELSE.test(t) || (what && what !== 'stick') ? undefined : DEAD.test(t) ? 'dead' : ANY.test(t) ? 'wood' : undefined
}

/** Wood that lies or stands in the land: "fallen wood", "dead branches", "sticks from the ground". It is never what stands in a thing of his, but when he names that thing. */
const LAND = /\b(fallen|dead|deadwood|from the (ground|trees?|forest|woods?))\b/, KEPT = /\b(baskets?|pots?|box(es)?|chest|bag|shelf|shelves|rack|line|tray|mesh|net|sled|sledge|cart|wagon|raft|boat|pile|heap|stack|bundle|pit|cellar|table|bench|roof|beams?|home|house|hut|cabin|shelter|storehouse|stor(ed?|age)|left|laid|put|kept|saved|gathered|brought|collected|dropped|carried|hang\w*|hung|my|mine|own)\b/
/** Where a new part of his words begins, and which part only says for what it is or beside what it lies. "Fallen wood for my house" is not in his house. */
const PART_OF = / (?=(?:for|near|beside|around|round|behind|in|on|from|that|to) )/, ONLY = /^(for|near|beside|around|round|behind|to) /
/** things: what stands in his world, also under a name that he gave it. */
export function ofLand(text: string, things: readonly { name: string }[] = []): boolean {
  const t = text.toLowerCase(), what = stuffIn(t)
  if (!grows('sense') || !LAND.test(t)) return false
  const said = ` ${t.split(PART_OF).filter(p => !ONLY.test(p)).join(' ')} `
  return !KEPT.test(said) && !things.some(b => said.includes(` ${b.name.toLowerCase()} `)) && (what ? WOOD.includes(what) : ANY.test(t))
}

export const NONE = 'You see no dead branches near you that you reach.'
const SEES = 5, NEAR = 12, AT_FIRE = 9 // metres: from where he sees the dead branches by himself, how far he looks for wood, and what is still beside his fire
const EVENING = 3, low = () => LIGHTS_WITH * 0.4 // hours that a fire burns: in an evening, and with the sticks that one fire begins with. low is asked when it is needed: fires.ts can still be on its way when this file starts
const SOUGHT = 3, SOON = 6, SELDOM = 20 // hours
const WET = 0.4 // from here on the line of his paws says that it is wet
/** Did he ever make a fire? One that somebody else lit is not his. */
const hasFire = (s: State) => s.ways.some(w => w.key === 'fire') || s.fires.some(f => f.coal !== undefined)
/** lasts: for how long a fire eats it, 0 to 4: nothing, a short time, less than an evening, less than a night, a whole night. held: some of it is in his paws. */
export type AtHome = { has: Have; wet: 'no' | 'part' | 'all'; lasts: 0 | 1 | 2 | 3 | 4; hours: number; held: boolean }
/** The wood at his home, and what is in his paws when he is there. Then he also sees what the water or a hand laid there. With no home, or before his first fire, nothing. The same when he is away and his wood lies in another home of his. */
export function woodAt(s: State, now: number, home: Home | undefined = homeOf(s)): AtHome | undefined {
  if (!grows('home') || !home || !hasFire(s)) return
  const here = atHome(s, home), mine = here ? s.carry : {}, heaps = here ? s.heaps.filter(h => !s.built.some(b => b.id === h.in && b.what === 'fish trap')) : hisHeaps(s), goods = [...heaps.filter(h => atHome(h, home) && mayTake(s, h, 'fire')).map(h => h.has), mine], has: Have = {}, { from, to } = lightHours(now, s)
  let wet = 0, n = 0
  for (const g of goods) for (const k of WOOD) if (g[k]) { has[k] = (has[k] ?? 0) + g[k].n; n += g[k].n; if (g[k].wet > WET) wet += g[k].n }
  if (!n && !here && homesWith(s, home).some(h => h !== home && heaps.some(o => atHome(o, h) && WOOD.some(k => o.has[k])))) return
  const hours = fuelOf(has)
  return { has, hours, held: WOOD.some(k => mine[k]), wet: !wet ? 'no' : wet < n ? 'part' : 'all', lasts: !n ? 0 : hours < 1 ? 1 : hours < EVENING ? 2 : hours < 24 - to + from ? 3 : 4 }
}
/** Hours of its wood that the weather takes from an open fire in one hour: the same as in live() in state.ts. */
const takesOff = (now: number, s: State) => { const rain = rainAt(now, s), snow = snowfall(now, s); return rain > 0.05 || snow > 0.1 ? 5 * Math.max(rain, 0.3 * snow) : 0 }
/** Why the fire beside him went out in the sleep that is over. When the weather took a part of it before, that is said too. */
export function whyOut(s: State, now: number): string | undefined {
  const lay = s.events.findLast(e => isDeed(/^(Went to sleep|Fell asleep)/, e.text))?.at, f = s.fires.filter(f => f.coal !== undefined && Math.hypot(f.x - s.x, f.z - s.z) < AT_FIRE).sort((a, b) => b.until - a.until)[0]
  if (!grows('home') || !lay || !f || lay > s.woke || f.until <= lay || f.until > s.woke || now - s.woke > SOUGHT * HOUR) return
  const open = exposure(s.built, f.x, f.z).rain, part = HOUR / 12, falls = snowfall(f.until, s) > 0 ? 'Snow' : 'Rain'
  let lost = 0, snowed = 0
  for (let at = f.until; at > lay; at -= part) { const h = (takesOff(at, s) * open * part) / HOUR; lost += h; if (snowfall(at, s) > 0) snowed += h }
  return `The fire went out while you slept. ${lost > 0.1 && takesOff(f.until, s) * open > 0.25 ? `${falls} fell into it.` : lost > 0.25 ? `${snowed > lost / 2 ? 'Snow' : 'Rain'} fell into it for a time, and then it had eaten all its wood.` : 'It had eaten all its wood.'}`
}

/** left: how many times something still comes off this tree with his paws. */
type Lends = { body: Body; left: (tree: Tree) => number }
export class Firewood {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #s() { return this.#p.body.state }
  get #now() { return this.#p.body.now() }

  /** The nearest tree with dead branches that he reaches from the ground. far: metres from its bark. */
  tree(far = NEAR): Tree | undefined {
    if (!grows('home')) return
    const s = this.#s, off = (t: Tree) => Math.hypot(t.x - s.x, t.z - s.z) - t.trunk, all = treesNear(s.x, s.z, far + 4).filter(t => off(t) < far && this.on(t)).sort((a, b) => off(a) - off(b))
    if (!all[0] || off(all[0]) < REACH) return all[0]
    const can = canReach([s.x, s.z], walkable(s.built))
    return all.find(t => can(byTrunk(s, t)))
  }
  /** Are there some on this tree? */
  on(t: Tree): boolean { return grows('home') && this.#p.left(t) > 0 }
  /** Where they are, for his eyes. */
  #seen(t: Tree): string {
    const s = this.#s, d = Math.hypot(t.x - s.x, t.z - s.z) - t.trunk, name = treeName(t)
    return `Thin dead branches stick out low on ${d < REACH ? `the ${name} beside you` : `a ${name}, ${howFar(d)}, ${sideOf(s, t.x, t.z)}`}.`
  }
  /** In the dark only his paws find them, and no wall lets him see one. */
  #visible(far: number) { const s = this.#s; return indoors(s, s) ? undefined : this.tree(isLight(this.#now, s) ? far : REACH) }
  /** Behind an answer that no sticks are here. It begins with a space, or it is empty. */
  says(): string { const t = this.#visible(NEAR); if (!t) return ''; this.#told.set('dead', { at: this.#now, is: '' }); return ` ${this.#seen(t)}` }
  /** He looks closely at them. */
  look(): { text: string; at: Pt } { const s = this.#s, t = this.#visible(NEAR); return t ? { text: `${this.#seen(t)} They are grey, and as thick as a stick.`, at: [t.x, t.z] } : { text: NONE, at: [s.x, s.z] } }
  /** He looked for sticks, and there were none. */
  sought() { this.#sought = this.#now }
  #sought = -Infinity
  /** What he sees by himself. More often when he looked for sticks or when nearly no wood is at home. Who has done it once knows it, and sees it only then. */
  notice(): string | undefined {
    const s = this.#s, now = this.#now
    this.#heard.clear()
    if (!grows('home') || s.activity.kind === 'sleep' || this.#p.body.grown?.needs?.quiet || homeAt(s.built, s.x, s.z)) return
    const wants = now - this.#sought < SOUGHT * HOUR || (woodAt(s, now)?.hours ?? Infinity) < low()
    if (!wants && Object.keys(s.trees).some(k => k.endsWith(' dead'))) return
    const t = this.#visible(wants ? NEAR : SEES)
    return t && this.due('dead', '', wants ? SOON : SELDOM) ? this.#seen(t) : undefined
  }

  /** What he heard last of each kind, and when. It is not saved: after a new start he can hear it once more. */
  #told = new Map<string, { at: number; is: string }>()
  #heard = new Map<string, string>()
  /** Is it new to him, or so many hours old? Then it goes into this look. same: other words are not new either. */
  due(key: string, is: string, hours: number, same = false): boolean {
    const had = this.#told.get(key), since = had ? this.#now - had.at : Infinity, ok = !had || (!same && had.is !== is) || since < 0 || since >= hours * HOUR
    if (ok) this.#heard.set(key, is); else this.#heard.delete(key)
    return ok
  }
  /** The wood at his home, one time in each evening and one time beside a fire that gets low. When it became more or less than he heard, he hears it a little later. evening: when this evening began, or undefined by day. */
  dueWood(is: string, evening: number | undefined, low: boolean): boolean {
    const had = this.#told.get('wood'), since = had ? this.#now - had.at : Infinity, wait = had?.is !== is || (evening !== undefined && had.at < evening) ? SOUGHT : low ? SOON : Infinity
    return (evening !== undefined || low) && this.due('wood', is, since < 0 || since >= wait * HOUR ? 0 : Infinity, true)
  }
  /** All that was in the look has reached him. */
  told() { for (const [key, is] of this.#heard) this.#told.set(key, { at: this.#now, is }); this.#heard.clear() }
}
