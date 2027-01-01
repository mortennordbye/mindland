/**
 * His fires: how one begins, what his paws take for it, how much wood it takes, where it can burn, what of his home it takes, and the pot over it.
 * trying.ts asks here when his words say that he wants a fire. What the words mean is in shared/fire.ts.
 */
import { HOUR } from '../shared/clock.ts'
import { fuelIn, fuelOf, list, namesIn, parse, plainOf, some, spark, stuff, type Action, type Have, type Skill } from '../shared/craft.ts'
import { meansOfFire, unwished } from '../shared/fire.ts'
import { COOKS, LIGHT } from '../shared/gets.ts'
import { grows } from '../shared/grow.ts'
import { OVER } from '../shared/clothes.ts'
import { waterNear } from '../shared/land.ts'
import { wished } from '../shared/own.ts'
import { cook, distanceTo, done, exposure, homeAt, inPot, partOf, type Batch, type Built, type InPot, type Heap, type Home } from '../shared/made.ts'
import { rainAt, wind } from '../shared/seasons.ts'
import type { State, Then, Way } from '../shared/state.ts'
import { roofAbove } from './begun.ts'
import type { Body } from './making.ts'
import type { Fact } from './part.ts'
import { BESIDE, big, HOME, isAre, KNOWN, them } from './paws.ts'
import { onceOf } from './stores.ts'
import type { Try } from './trying.ts'

/** What the trying lends to this file. nothing: the words when nothing comes of it. lies: a thing that nobody built, by its name. */
type Lends = {
  body: Body; have: () => Have; heaps: () => Heap[]; use: (uses: Have) => void; batches: (what: string) => Batch[]; skill: (k: Skill) => number; luck: (salt: string) => number; learn: (key: Way['key'], by: Action, of: string[]) => void
  do: (act: Action, hours: number, then: Then) => void; fail: (act: Action, says: string, have: Have, hours: number) => string; nothing: (act: Action, have: Have, idea: string) => string
  thing: (name: string, ok?: (b: Built) => boolean, far?: number) => Built | undefined; lies: (name: string) => State['items'][number] | undefined
}
export const MOST_WOOD = 14, ONE_FEED = 4 // hours that a full fire burns, and that he puts on it when he says no number
const NO_FIRE = 'There is no fire here that burns.', FAR_FIRE = 9 // metres: from there he sees that it burns
/** Now, and not later or away from it. "Baked clay" is no food. */
export const COOK = /\b(cook\w*|roast\w*|bak(e|es|ing)|grill\w*)\b/, LATER = /\b(later|tomorrow|tonight|another day|some day|next day|away from|not)\b/, COOKS_IT = { test: (t: string) => COOK.test(t) && !LATER.test(t) }
/** What a fire begins with and what it eats, the best first. Nothing that he made for another use, and never food. */
const TINDER = ['shavings', 'grass', 'leaves', 'bark', 'reed', 'fern']
export const WOOD = ['stick', 'pole', 'log'], LIGHTS_WITH = 4 // sticks

/** Does he want to make or feed a fire with it? "By the fire" only says where, and with another thing in his words the fire is not what he makes. */
export function wishesFire(idea: string, act: Action): boolean {
  const { words: t, no } = unwished(idea), strikes = act === 'rub' || act === 'hit'
  if (namesIn(idea).some(o => o.first)) return false
  if (/\b(fire|flame|spark|smoke|campfire)/.test(t.replace(/\b(by|near|beside|besides|around|round|for|from|over|above|under|at|behind|before|after|against|without|next to|close to|in front of|away from|out of) (the |a |an |my |our |this |that )?(\w+ )?(fire|flame|spark|smoke|campfire)\w*/g, strikes ? '$&' : ' '))) return true
  return strikes && !no && /\b(warm|heat|light)/.test(t) && !/\b(sleep|lie|lying|house|home|hut|small and light)\b/.test(t)
}

/** Other work that he does with a stone. */
const STONE_WORK = /\b(sharp\w*|edges?|blades?|knife|knives|points?|flakes?|chips?|split\w*|crush\w*|crack\w*|soft\w*|flat\w*|fib(re|er)s?|threads?|powder|flour|pulp|open|sounds?|music|songs?|notes?|rhythm|drum\w*|cut\w*|tools?|break\w*|thin|pieces?|scrap\w*)\b/
/** Flint, a second hard stone and something fine between them: whatever he wants it for, sparks fall into it. Only another work in his words is something else. */
export function strikesFire(act: Action, have: Have, idea: string): boolean {
  const kinds = Object.keys(have), stones = kinds.reduce((n, k) => n + (stuff(k).hard && !stuff(k).tool ? have[k]! : 0), 0)
  return act === 'hit' && !!have.flint && stones > 1 && kinds.some(k => stuff(k).tinder) && !unwished(idea).no && !namesIn(idea).some(o => o.first) && !wished(idea)?.sure && !STONE_WORK.test(idea.toLowerCase())
}

/** How long ash stays warm, and what he sees and feels in it. */
export const HOT_ASH = 3 * HOUR
export const ashSays = (f: { until: number; coal?: number }, now: number) => `${now - f.until < HOT_ASH ? 'The ash is still warm.' : 'The ash is cold, and no red point is in it.'}${coalIn(f)}`
/** With "sense": the charcoal in the ash, in the words with which he can take it. */
export const coalIn = (f: { coal?: number }): string => (!grows('sense') || !((f.coal ?? 0) >= 1) ? '' : f.coal! >= 2 ? ' Pieces of charcoal lie in it.' : ' A piece of charcoal lies in it.')
/** How the flames eat this wood, as he sees it: a log is another thing than a stick. */
export function burnsHow(k: string, n: number): Fact | undefined {
  const one = fuelIn(k), them = n > 1 ? ['are', 'them'] as const : ['is', 'it'] as const, s = stuff(k)
  return !s.long || one < 0.3 ? undefined : { key: `burns ${k}`, text: `The ${n > 1 ? s.many : s.one} ${them[0]} ${one >= 3 ? `thick, and the flames eat ${them[1]} slowly` : one >= 1 ? `thicker than ${n > 1 ? 'sticks' : 'a stick'}, and ${n > 1 ? 'they last' : 'it lasts'} longer in the flames` : `thin, and the flames eat ${them[1]} quickly`}.`, weight: 0.3, again: 4 * 24 }
}
/** Does it lie right where a fire is or was? Then he sees it on the ash, and what can burn of it burns with the next flame. For the words and for the burning, so that they stay the same. */
export const onAsh = (h: Pick<Heap, 'x' | 'z'> & Partial<Heap>, f: { x: number; z: number }) => !h.in && !h.into && Math.hypot(h.x - f.x, h.z - f.z) < 0.3
const ASH_WORDS = /\b(ash(es)?|embers?|coals|glow\w*|fire ?place|old fire|relight\w*|rekindle\w*|reignite\w*)\b/, THE_FIRE = /^((on|onto|in|into|over|at|to) )?((the|my|old|out|cold|warm) )*(camp)?fire$/
const DAMP = 0.3, ALL_WET = 0.6 // from here on he feels it in his paws

/** Wood, grass and leaves. Not food, no tool, and nothing that he worked for. */
export const laidToBurn = (k: string) => fuelIn(k) > 0 && !stuff(k).food && !stuff(k).tool && !stuff(k).spun && !OVER[k] && !['rope', 'cloth', 'basket', 'pillow', 'board'].includes(k) && k[0] !== '~'

export class Fires {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #b() { return this.#p.body }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }

  /** No fire burns within his reach. One that burns a few steps away he sees. */
  noFire(): string { return this.#b.grown?.book && this.#s.fires.some(f => f.until > this.#now && this.#near(f) < FAR_FIRE) ? 'The fire burns some steps away from you. Here it is too far for what you hold, and nothing of it gets hot.' : NO_FIRE }
  /** With "sense": he wants a fire and does not name all that it takes. He has it here, so his paws take it up: something hard or some wood that gets hot, one thing that is dry and fine, and wood that it eats. */
  forFire(t: Try, act: Action, have: Have, idea: string): Have {
    const s = this.#s, all = this.#p.have(), out: Have = {}, kinds = Object.keys(have), said = `${t.action} ${idea}`, wish = meansOfFire(said), free = (k: string) => (all[k] ?? 0) - (have[k] ?? 0) - (out[k] ?? 0), add = (k: string | undefined, n = 1) => { const m = k ? Math.min(n, free(k)) : 0; if (m > 0) out[k!] = (out[k!] ?? 0) + m }
    if (!['burn', 'rub', 'hit'].includes(act) || unwished(idea).no || wish === 'coal' || wish === 'ash' || namesIn(idea).some(o => o.first) || (act !== 'burn' && !wishesFire(idea, act) && !strikesFire(act, have, idea)) || (t.on && !HOME.test(t.on) && this.#p.thing(t.on)) || kinds.some(k => !stuff(k).burns && !stuff(k).hard) || [...t.things, t.action.trim().split(/\s+/).slice(1).join(' ')].some(o => o && !parse(o) && (this.#p.lies(o) || this.#p.thing(o, undefined, KNOWN)))) return out
    if (act === 'burn' && COOKS_IT.test(idea) && !/\bfire\b/.test(idea)) return out
    const sum = (f: (k: string) => unknown) => [...new Set([...kinds, ...Object.keys(out)])].filter(f).reduce((n, k) => n + (have[k] ?? 0) + (out[k] ?? 0), 0), hard = () => sum(k => stuff(k).hard), wood = () => sum(k => stuff(k).long && stuff(k).stiff! > 0.5), eats = WOOD.find(k => free(k) > 0)
    if (s.fires.some(f => f.until > this.#now && this.#near(f) < 2)) { if (!kinds.length && act === 'burn') add(eats, eats === 'stick' ? LIGHTS_WITH : 1); return out }
    const stones = Object.keys(all).filter(k => stuff(k).hard && !stuff(k).tool), strikes = act !== 'rub' && !!all.flint && stones.reduce((n, k) => n + all[k]!, 0) > 1 && !wood()
    if (strikes) { if (!have.flint) add('flint'); if (hard() < 2) add(stones.sort((a, b) => Number(a === 'flint') - Number(b === 'flint')).find(k => free(k) > 0)) } else if (act !== 'hit' && wood() === 1) add(eats)
    if (!wood()) add(eats, eats === 'stick' ? LIGHTS_WITH : 2)
    const dry = (k: string) => stuff(k).tinder! * (1 - Math.min(...this.#p.batches(k).map(b => b.wet)))
    if (!kinds.some(k => stuff(k).tinder)) add(TINDER.filter(k => free(k) > 0).sort((a, b) => dry(b) - dry(a))[0])
    return out
  }
  /** He hears what his paws took up for it. was: what he had before. */
  tookIt(took: Have, was: Have, says = ''): string {
    const now = this.#p.have(), burned = / flame comes up/.test(says) ? Object.keys(was).filter(k => !took[k] && fuelIn(k) && stuff(k).tinder && (now[k] ?? 0) < was[k]!).map((k): [string, number] => [k, was[k]! - (now[k] ?? 0)]) : []
    return this.#took(took, was) + (grows('sense') && burned.length ? ` ${big(list(burned.map(([k, n]) => some(n, k))))} burned in it.` : '')
  }
  #took(took: Have, was: Have): string {
    const all = Object.entries(took), now = this.#p.have()
    if (!all.length) return ''
    const what = list(all.map(([k, n]) => some(n, k)))
    return all.some(([k]) => (now[k] ?? 0) < was[k]!) ? ` For it you took ${what} that you had.` : ` You did it with ${what} that you had, and you still have ${all.length > 1 ? 'them' : them(all[0]![1], all[0]![0])}.`
  }

  /** said: his own word for the act, and the rest of what he said. */
  fire(act: Action, have: Have, fire: State['fires'][number] | undefined, open: Set<string>, said = { word: act as string, on: '', idea: '' }): string {
    const old = fire && fire.until <= this.#now ? fire : undefined, blows = /^(blow|puff)/.test(said.word)
    const s = this.#s, now = this.#now, kinds = Object.keys(have), all = Object.fromEntries(Object.entries(have).filter(([k]) => fuelIn(k) && !stuff(k).tool)), e = exposure(s.built, s.x, s.z), burn: Have = {}
    // A fire takes only so much wood. What has no number is as much as he puts on it at one time.
    const room = MOST_WOOD - Math.max(0, (fire?.until ?? 0) - now) / HOUR
    for (const [k, n] of Object.entries(all)) { const one = fuelIn(k), most = Math.min(room, open.has(k) ? ONE_FEED : Infinity) - fuelOf(burn), m = Math.min(n, Math.max(Math.floor(most / one + 0.5), open.has(k) && most > 0.3 * one ? 1 : 0)); if (m > 0) burn[k] = m }
    const fuel = fuelOf(burn)
    if (kinds.every(k => !stuff(k).burns)) if (!(kinds.some(k => stuff(k).hard))) return this.#p.fail('burn', this.#p.nothing('burn', have, ''), {}, 0.1)
    if (fire && fire.until > now && act !== 'hit' && act !== 'rub') {
      if (!fuelOf(all)) return this.#p.fail('burn', kinds.every(k => stuff(k).hard) ? 'It gets so hot in the fire that you cannot touch it. It does not burn. When it lies outside again, it is soon cold.' : this.#p.nothing('burn', have, ''), {}, 0.1)
      if (!fuel) return 'The fire is as large as it gets. More wood only rolls off it, and you keep it.'
      this.#p.use(burn); this.#p.do('burn', 0.08, { fire: { id: fire.id, x: fire.x, z: fire.z, hours: fuel }, event: 'Put wood on the fire', skill: 'making fire', much: 0.01 })
      const put_ = big(list(Object.entries(burn).map(([k, n]) => some(n, k))))
      return fuel < 0.3 ? `${put_} burned up at once with a high flame. Then the fire is as before.${this.#close(fire)}` : `${put_} went into the fire. It grows.${onceOf(this.#b, [burnsHow(...Object.entries(burn).sort(([a, n], [b, m]) => m * fuelIn(b) - n * fuelIn(a))[0]!)])}${this.#close(fire)}${Object.entries(all).some(([k, n]) => n > (burn[k] ?? 0)) ? ' You keep the rest.' : ''}`
    }
    const wet = (k: string) => { const b = this.#p.batches(k); return b.length ? Math.min(...b.map(o => o.wet)) : 0 }, fine = kinds.filter(k => stuff(k).tinder), dry = 1 - (fine.length ? Math.min(...fine.map(wet)) : Math.min(1, ...kinds.map(wet)))
    const rain = rainAt(now, s) * e.rain, skill = this.#p.skill('making fire')
    if (grows('sense') && fire && this.#harms(fire)) fire = undefined // the old ash lies under his roof. A new fire goes to another spot
    const ring = this.#b.grown?.by('stone', p => p.place())
    if (ring && fire && Math.hypot(fire.x - ring[0], fire.z - ring[1]) > 0.8) fire = s.fires.find(f => Math.hypot(f.x - ring[0], f.z - ring[1]) <= 0.8) // he has a hearth here, so not on the old ash beside it
    const at = fire ?? this.#spot()
    if (grows('sense') && !at) return this.#p.fail(act, this.#noSpot(), {}, 0.05) // before any flame is there
    const names = (ks: string[]) => list(ks.map(k => (have[k] === 1 && !/ of /.test(stuff(k).one) ? stuff(k).one : plainOf(k)))), areThey = (ks: string[]) => ks.length > 1 || isAre(names(ks)) === 'are'
    const warm = fire && now - fire.until < HOT_ASH, lays = /^(put|lay|place|add|stack|pile|heap|spread|press|lean|set)/.test(said.word), them_ = kinds.length > 1 || have[kinds[0]!]! > 1 ? 'them' : 'it'
    const how = act === 'hit' ? `You hit ${kinds.reduce((n, k) => n + (stuff(k).hard ? have[k]! : 0), 0) > 1 ? 'the stones on each other' : them_} over it` : act === 'rub' ? `You rub ${them_} over it` : lays ? `You lay ${them_} on it and blow` : 'You blow'
    // What is damp makes the flame less sure, and he feels that. When all is dry it was only chance.
    const matters = fine.length ? fine : kinds.filter(k => stuff(k).burns), damp = dry < 1 - DAMP ? matters : [], damps = damp.length ? ` The ${names(damp)} ${areThey(damp) ? 'are' : 'is'} ${dry < 1 - ALL_WET ? 'wet' : 'damp'}.` : ''
    let t = warm && fuel ? { luck: rain > 0.2 ? 0 : fine.length ? 0.9 * dry : 0.6 * dry, says: `The ash is still warm. ${how}, and a red point comes and goes.${damps}` } : spark(have, act, dry, skill, rain, wind(now, s) * e.wind)
    if (!warm && act !== 'hit' && kinds.length === 1 && !t.luck && act === 'burn' && rain <= 0.15 && !((stuff(kinds[0]!).stiff ?? 0) > 0.5 && have[kinds[0]!]! > 1)) t = { ...t, says: this.noFire() === NO_FIRE ? 'Nothing here is hot. It lies there and does not burn.' : this.noFire() }
    if (!warm && t.luck && damps && /red point/.test(t.says)) t = { ...t, says: t.says + damps }
    if (rain > 0.15 && !t.luck) { // under a roof that lets the rain in he hears where it comes from
      const h = homeAt(s.built, s.x, s.z), over = h && (partOf(h, 'cover') ?? partOf(h, 'roof')), falls = over ? `The rain comes through ${(r => (r === 'roof' ? 'your roof' : `the ${r}`))(roofAbove(s.built, s.x, s.z, 'your'))} and falls on it.` : 'The rain falls on it.'
      t = { luck: 0, says: warm ? `The ash is still warm. ${falls} No flame comes up.` : `${falls} All of it is wet, and nothing gets hot.` }
    }
    // He means the old fire, or he blows: then he hears first how the ash is, and what his paws really did.
    const cold = !warm && old && now - old.until >= HOT_ASH && (blows || ASH_WORDS.test(`${said.word} ${said.on} ${said.idea}`.toLowerCase()) || THE_FIRE.test(said.on)) ? `${ashSays(old, now)} ` : '', way = !warm && t.luck > 0 && (act === 'burn' ? !!cold || blows : !!cold)
    const first = way ? `${cold}You ${act !== 'rub' && kinds.some(k => stuff(k).hard) && !kinds.some(k => stuff(k).long && stuff(k).stiff! > 0.5 && have[k]! > 1 && act !== 'hit') ? 'hit the stones on each other' : 'rub the wood'}${act === 'burn' ? ' instead' : ''}. ` : cold
    if ((cold || blows) && act === 'burn' && !t.luck && rain <= 0.15 && !/smoke/.test(t.says)) t = { luck: 0, says: `${blows ? 'You blow on' : 'You lay'} the ${names(kinds)}${blows ? '' : cold ? ' on it' : ' down'}. ${areThey(kinds) ? 'They stay' : 'It stays'} cool, and nothing begins to burn.` }
    if (this.#p.luck('fire') >= t.luck) { this.#p.do(act, LIGHT.tried, { event: 'Tried to make a fire', skill: 'making fire', much: t.luck > 0 ? 0.11 : 0.02 }); return first + t.says }
    if (!at) return this.#p.fail(act, 'There is no free, dry spot for it here.', {}, 0.1)
    this.#p.use(burn)
    const id = fire?.id, eats = fuel + (grows('sense') ? this.#onAsh(at) : 0)
    this.#p.do(act, LIGHT.lit, { fire: { ...(id && { id }), x: at.x, z: at.z, hours: Math.max(0.15, eats) }, event: 'Made a fire', skill: 'making fire', much: 0.14 })
    if (!warm) this.#p.learn('fire', act, kinds)
    return `${first}${warm ? 'Under the ash it is still red. A flame comes up' : act === 'hit' ? 'A spark falls into the fine stuff and stays there, red. You blow, and a flame comes up' : 'The wood smokes, and a red point falls down. You blow, and a flame comes up'}.${eats < 0.6 ? ' It is small, and it will not find much more to eat.' : ' The fire burns, and it is warm.'}${this.#close(at)}`
  }
  /** What burns and lies right where the flame comes up burns with it: he laid it on the ash for that. Hours of fire that it gives. */
  #onAsh(at: { x: number; z: number }): number {
    const s = this.#s, burns = (k: string, b: Batch) => laidToBurn(k) && b.wet <= ALL_WET, on = s.heaps.filter(h => onAsh(h, at) && Object.entries(h.has).some(([k, b]) => burns(k, b)))
    if (!on.length) return 0
    const fuel = on.reduce((n, h) => n + fuelOf(Object.fromEntries(Object.entries(h.has).filter(([k, b]) => burns(k, b)).map(([k, b]) => [k, b.n]))), 0)
    s.heaps = s.heaps.map(o => (on.includes(o) ? { ...o, has: Object.fromEntries(Object.entries(o.has).filter(([k, b]) => !burns(k, b))) } : o)).filter(o => Object.keys(o.has).length)
    return fuel
  }
  /** The cover of a shelter that a fire there takes. */
  #catches(at: { x: number; z: number }) { if (this.#ringed(at)) return; const h = homeAt(this.#s.built, at.x, at.z, 0.35), c = h?.kind === 'shelter' ? partOf(h, 'cover') : undefined; return c && stuff(c.mix.cover!.of).burns ? c : undefined }
  /** A floor of wood without stones under the fire. */
  #floorBurns(h: Home, at: { x: number; z: number }): boolean { if (this.#ringed(at)) return false; const floor = partOf(h, 'floor'); return h.kind === 'house' && !!floor && !!stuff(Object.values(floor.mix)[0]!.of).burns && done(floor) > 0.3 && !this.#p.heaps().some(h => (h.has.stone?.n ?? 0) + (h.has['flat stone']?.n ?? 0) >= 4) }
  /** Would a fire there take a part of his home? The same rule as danger(). */
  #harms(at: { x: number; z: number }): boolean { const h = homeAt(this.#s.built, at.x, at.z, 0.35); return !!this.#catches(at) || (!!h && this.#floorBurns(h, at)) }
  /** With "stone": a closed ring of stones holds the flames in. */
  #ringed(at: { x: number; z: number }): boolean { return !!this.#b.grown?.by('stone', p => p.round(at).ring) }
  /** He sees it before the flames take it: that is when the work with the fire is over. */
  #close(at: { x: number; z: number }) { return this.#catches(at) ? ' The flames are close under the leaves of your roof.' : '' }
  /** A free spot in front of him, for a fire. */
  #spot(): { x: number; z: number } | undefined {
    const s = this.#s, hearth = this.#b.grown?.by('stone', p => p.place())
    if (hearth && !(grows('sense') && this.#harms({ x: hearth[0], z: hearth[1] }))) return { x: hearth[0], z: hearth[1] } // a ring that is not closed keeps no flames from his roof
    if (grows('sense')) return this.#safeSpot()
    for (const more of [0.95, 1.2, 0.8]) for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, Math.PI]) {
      const x = s.x + Math.sin(s.heading + off) * more, z = s.z + Math.cos(s.heading + off) * more
      if (this.#open_(x, z)) return { x, z }
    }
  }

  #open_(x: number, z: number) { const s = this.#s; return !this.#b.grown?.by('other', o => o.hers({ x, z })) && !waterNear(x, z, 0.5) && !this.#b.blocked(x, z) && !s.built.some(b => !b.site && distanceTo(b, x, z) < 0.5) && !s.heaps.some(h => !h.in && Math.hypot(h.x - x, h.z - z) < 0.5) }
  /** With "sense": no fire where it would take his roof or his floor. When his bed is near, it is warm there too, if a free spot allows that. */
  #safeSpot(): { x: number; z: number } | undefined {
    const s = this.#s, bed = s.built.filter(b => !b.held && (b.what === 'bed' || b.what === 'bed of leaves') && this.#near(b) < BESIDE).sort((a, b) => this.#near(a) - this.#near(b))[0], all: { x: number; z: number; warm: number }[] = []
    for (const more of [0.95, 1.2, 0.8, 1.5, 1.85]) for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, Math.PI]) {
      const x = s.x + Math.sin(s.heading + off) * more, z = s.z + Math.cos(s.heading + off) * more
      if (!this.#open_(x, z) || this.#harms({ x, z }) || [0.4, 0.6, 0.8].some(k => this.#b.blocked(s.x + (x - s.x) * k, s.z + (z - s.z) * k))) continue
      const d = bed ? Math.hypot(bed.x - x, bed.z - z) : 0
      if (d < 1.6) return { x, z } // so near it gives all its warmth
      all.push({ x, z, warm: d })
    }
    const best = all.sort((a, b) => a.warm - b.warm)[0]
    return best && { x: best.x, z: best.z }
  }
  #noSpot(): string {
    const s = this.#s, h = homeAt(s.built, s.x, s.z, 1.5)
    return h?.kind === 'shelter' && partOf(h, 'cover') ? 'There is no free spot here that is away from the leaves of your roof. A flame would take them, and you light nothing.' : h && partOf(h, 'floor') ? 'The floor here is wood, and a flame would go into it. You light nothing.' : 'There is no free, dry spot for it here.'
  }

  /** A fire close under leaves or on a floor of wood takes them. */
  danger(at: { x: number; z: number }) {
    const s = this.#s, home = homeAt(s.built, at.x, at.z, 0.35)
    if (!home) return
    const cover = this.#catches(at), floor = partOf(home, 'floor')
    if (cover) {
      s.built = s.built.filter(b => b !== cover).map(b => (b.site === home.id ? { ...b, wear: Math.min(0.95, b.wear + 0.35) } : b))
      s.body.hurt = Math.min(1, s.body.hurt + 0.3); s.body.calm = Math.max(0, s.body.calm - 35); this.#b.touch(-12)
      s.news = [...s.news, `The ${cover.mix.cover!.of} over the fire caught the flames. The whole cover burned in a moment, and you ran out. Your fur smells of smoke, and one paw is burned.`].slice(-6)
      this.#b.changed('The cover of the shelter burned')
    } else if (this.#floorBurns(home, at)) {
      s.built = s.built.map(b => (b === floor ? { ...b, wear: Math.min(0.95, b.wear + 0.3) } : b))
      s.news = [...s.news, 'The floor under the fire got black, and there is a hole in it now. You stamped the flames out.'].slice(-6)
      s.fires = s.fires.map(f => (f.x === at.x && f.z === at.z ? { ...f, until: this.#now } : f))
      this.#b.changed('The floor burned a little')
    }
  }

  pot(act: Action, parts: (readonly [string, string])[], fire: { x: number; z: number }, out = ''): string {
    const s = this.#s, now = this.#now, old = inPot(s.pot, now)
    if (old) return `There is still ${old.name} in the pot.`
    const use: Have = {}
    for (const [k] of parts) use[k] = (use[k] ?? 0) + 1
    const dish = cook(parts.map(p => p[1] as InPot), this.#p.skill('cooking'), now), own = s.recipes.find(r => r.key === dish.key)
    if (own) dish.name = own.name
    const food = parts.reduce((n, [k, raw]) => n + Math.max(stuff(k).food!, stuff(`cooked ${raw}`)?.food ?? 0), 0) * (1.1 + 0.3 * dish.good)
    dish.bowls = Math.max(1, Math.ceil(food / 32)); dish.food = food / dish.bowls; dish.x = fire.x; dish.z = fire.z
    this.#p.use(use)
    this.#p.do('cook', COOKS.pot, { dish, event: `Cooked ${dish.name}`, skill: 'cooking' })
    return `There is ${dish.name} in the pot, enough for ${dish.bowls} ${dish.bowls > 1 ? 'bowls' : 'bowl'}. ${dish.taste}${out}`
  }
}
