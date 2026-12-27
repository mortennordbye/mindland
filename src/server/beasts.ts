import { canReach, findPath, height, inCave, type Pt } from '../shared/land.ts'
import { animalSpots, hogAt, hogName } from '../shared/animals.ts'
import {
  batAt, beastAt, birdHouse, calledBeast, denFor, ducksAt, frogAt, greyOf, hatched, hogletsAt, lived, MEAT, middleOf, mudNest, natureOf, nestTree, NIBBLES, out, shiny, sleepsIn, spanOf, swallowAt, thereAt, titsAt, treeOfNest,
  underNest, WALKERS, winterSleep, yearOf, youngTime, type Beast, type Beasts as Saved, type Job, type Nest, type Pose, type Then, type Walker,
} from '../shared/beasts.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { plainOf, stuff } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { EATS, earlyWords } from '../shared/learns.ts'
import { amountAt, sourceOf, sourcesNear, take } from '../shared/nature.ts'
import { FINDS, isFruit, LATE, lateFind } from '../shared/finds.ts'
import { vesselOf, homeAt, homesOf, outOf, walkable } from '../shared/made.ts'
import { isLight, lightHours, rainAt, seasonOf, yearAt, yearDay } from '../shared/seasons.ts'
import { knownPlaces } from '../shared/seen.ts'
import { poseAt, walkEnd, type Item, type State } from '../shared/state.ts'
import { openedLand } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { aside, REST, step } from './faults.ts'
import { inOn, placeAt, reaches } from '../shared/store.ts'
import { sideOf } from './sights.ts'
import type { Host } from './wild.ts'

const PART = 'the fox, the squirrel, the mouse and the magpie' // for the log
const FAR_HOME = 90 // metres: when his home is so far from the place where they live, they come after him
const MOST_OUT = 2 // so many of them at the same time near him, and no more
const HAS_LEFT = 40, FED = 45, FIT = 60 // of food in his stores and in his belly, and of health: under this no animal takes any food of his
const A_DAY = 9 // most trust in one day, as for the hedgehog
const OF_HIS = 5 // so many of his things at most are in a nest at one time
const KEEPS = 12 * DAY // so long a sign on the ground can be seen
const PACE = { magpie: { walk: 0.35, run: 7, fly: 7 }, fox: { walk: 0.9, run: 3.6, fly: 0 }, squirrel: { walk: 0.8, run: 2.4, fly: 0 }, mouse: { walk: 0.45, run: 1.7, fly: 0 } }
/** So near he may come when he walks: to one that does not know him, and to one that trusts him. */
const FLEES: Record<Walker, [number, number]> = { magpie: [3, 0.7], fox: [7.5, 3.2], squirrel: [3.4, 1], mouse: [2.6, 0.7] }
/** So far away he sees it, and so near it is when it is quiet company. */
const SIGHT: Record<Walker, number> = { magpie: 18, fox: 20, squirrel: 13, mouse: 5 }, BESIDE: Record<Walker, number> = { magpie: 7, fox: 15, squirrel: 7, mouse: 4 }
const LOOKS: Record<Walker, string> = {
  magpie: 'a black and white bird with a long tail that shines green and blue', fox: 'red fur, black legs and a thick tail with a white tip', squirrel: 'red-brown fur, tufts on its ears and a tail as long as itself', mouse: 'brown fur, round ears and black eyes',
}
const GOES = new Set(['fly', 'run', 'climb', 'away']) // it is on its way already
export const FEATHER = 'black and white feather'
const an = (name: string) => (/^[aeiou]/.test(name) ? 'an ' : 'a ') + name, big = (t: string) => t[0]!.toUpperCase() + t.slice(1), list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`)
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), pt = ([x, z]: Pt) => ({ x, z }), r2 = (v: number) => Math.round(v * 100) / 100
/** One word for a piece of food that an animal carries. */
const oneOf = (what: string) => stuff(what).one.replace(/^(handful|bunch) of /, 'bit of ')

export type Tell = {
  host: Host
  /** A fact that he notices, told at most once in "every". event: the short words for what happened. */
  notice(kind: string, text: string, every: number, much: number, rare: boolean, event: string): boolean
  /** What comes from his own act, or happens before his eyes. */
  result(text: string, event: string): void
  near(x: number, z: number): string
  indoors(p: { x: number; z: number }): boolean
  hog: { go(to: Pt, stay: number): void }
}
/** Work with stuff in his paws. A word like "reach" in it is not about the nest over him. */
const MAKES = /^(tie|bind|weave|plant|spread|stack|cut|carve|make|build|craft|press|cook|dry|burn|dig|throw|float|roll)/

/** The animals that do things to him and with him. Their chances follow from the seed and the saved state. No requests to Claude. */
export class Beasts {
  #t: Tell
  #timer: (() => void) | undefined
  #scare: (() => void) | undefined
  #soft = -Infinity
  constructor(tell: Tell) { this.#t = tell; this.arm() }
  get #s() { return this.#t.host.state }
  get #now() { return this.#t.host.now() }
  stop() { this.#timer?.(); this.#scare?.() }
  #changed(event?: string) { this.#t.host.changed(event) }

  /** What is saved. It is made when somebody first needs it, so an old life gets it too. */
  get d(): Saved {
    const w = this.#s.wild
    return w.beasts ??= { at: openedLand().at, all: {}, nests: [], dug: [], missed: [], gift: 0, dice: 0, hog: { born: lived(this.#s, this.#now) - DAY * 60, span: spanOf('hedgehog', 1), n: 1 } }
  }
  /** A chance from 0 to 1. */
  #dice() { return chance(Math.abs(openedLand().seed % 1e6) + this.d.dice++ * 13, 60) }
  #from(a: number, b: number) { return a + (b - a) * this.#dice() }

  /** Waits for the next one that has something to do. */
  arm(least = 0) {
    this.#timer?.()
    const now = this.#now, next = () => (this.#rests ? now + HOUR / 4 : Math.min(...Object.values(this.d.all).map(b => b.until), now + HOUR / 4))
    this.#timer = step(this.#t.host.clock, PART, () => Math.max(50, least, next() - now), () => this.#tick(), least => { this.arm(this.#stuck ? REST : least); this.#stuck = false })
  }
  /** They do nothing before his first morning, after his death, and while his time stands still. */
  get #rests() { const s = this.#s; return !!s.died || !s.woke || !!s.waits }
  #tick() {
    const now = this.#now
    if (!this.#rests) {
      aside(PART, () => this.#settle(now))
      aside('the hedgehog', () => this.#hogAges())
      for (const kind of WALKERS) this.#guard(kind, () => { const b = this.d.all[kind]; if (b && !(now < b.until)) { if (this.#parked(kind)) this.parks(kind); else this.#plan(kind, b, now) } })
    }
  }

  /** Each animal alone, so that a fault of one does not stop the others. It could have done half of something, and it must not do that half again and again. */
  #guard(kind: Walker, what: () => void) { if (!aside(`the ${kind}`, what) && !aside(`the ${kind}`, () => this.#sentHome(kind))) this.#stuck = true }
  #stuck = false // one could not even go home. Then all of them wait a while, and do not try again at once
  /** It is in its den for an hour and has forgotten what it was about. Nothing here asks how it stood before, because that can be broken. */
  #sentHome(kind: Walker) {
    const d = this.d, b = d.all[kind], now = this.#now, i = this.#held
    if (!b) return
    if (kind === 'magpie' && i) { // what it carries is a thing of the world, often his
      const n = this.#nest, s = this.#s
      if (n) n.has = [...n.has, i]; else s.items = [...s.items, i]
      this.#held = undefined
    }
    const den = Array.isArray(b.den) ? b.den : d.at
    delete b.up; delete b.mouth; delete b.goal
    Object.assign(b, { den, path: [den, den], start: now, pace: PACE[kind].walk, then: 'away', job: 'home', until: now + HOUR })
    this.#changed()
  }

  /** pets.ts moves this one now, because it has chosen him. Here it is away, with its name and its trust, and it goes on when that is over. */
  parks(kind: Walker) { const b = this.d.all[kind]; if (b) this.#away(b, this.#now + HOUR) }
  #parked(kind: string) { return !!this.#t.host.grown?.by('pets', p => p.has(kind)) }

  // ---- who lives here

  /** Those that belong here now. They come one after the other in his first days, and after him when he lives somewhere else. */
  #settle(now: number) {
    const s = this.#s, d = this.d, day = dayNumber(s.born, now), mid = middleOf(s)
    if (Math.hypot(mid[0] - d.at[0], mid[1] - d.at[1]) > FAR_HOME && homesOf(s.built).some(h => far(h, s) < 25) && !out(s, now).some(o => o.kind !== 'magpie' && far(o.at, s) < 40)) {
      d.at = [r2(mid[0]), r2(mid[1])]
      for (const kind of WALKERS) { const b = d.all[kind], den = b && this.#den(kind); if (b && den && b.job !== 'carry' && b.job !== 'gift') { b.den = den; this.#away(b, now + this.#from(1, 2) * DAY) } }
    }
    for (const [kind, from] of [['magpie', 2], ['squirrel', 3], ['fox', 4], ['mouse', 6]] as const) {
      this.#guard(kind, () => {
        const b = d.all[kind]
        if (!b) { if (day >= from) this.#born(kind, 1, now) } else if (!this.#parked(kind) && lived(s, now) - b.born > b.span && !b.mouth && (b.job === 'home' || b.then === 'away')) this.#young(kind, b, now)
      })
    }
    if (this.#parked('hedgehog')) delete d.hog.bed; else if (winterSleep(s, now)) { if (d.hog.bed === undefined) this.#hogBed() } else delete d.hog.bed
  }
  #den(kind: Walker): Pt | undefined {
    const d = this.d
    if (kind === 'magpie') {
      const near = d.nests.at(-1)
      if (near && Math.hypot(near.x - d.at[0], near.z - d.at[1]) < FAR_HOME) return near.tree
      const nest = nestTree(d.at, d.nests.map(n => n.tree))
      if (!nest) return
      nest.has = this.#shines(2)
      d.nests = [...d.nests, nest].slice(-3)
      return nest.tree
    }
    if (kind === 'mouse') return this.#store()?.hole
    return denFor(kind, d.at)
  }
  #born(kind: Walker, n: number, now: number, old?: Beast): Beast | undefined {
    const den = old?.den ?? this.#den(kind), span = spanOf(kind, n)
    if (!den) return
    const b: Beast = {
      path: [den, den], start: now, pace: PACE[kind].walk, then: 'away', until: now + this.#from(0.2, 1.5) * HOUR, job: 'home', den, trust: old ? Math.round(old.trust * 0.4) : 8, gained: 0, day: 0, good: 0, bad: 0,
      nature: natureOf(kind, n), born: lived(this.#s, now) - (old ? 0.1 : 0.25) * span, span, n, name: null, met: !!old?.met, next: now + (old ? 3 : 1) * DAY, ...(old?.met && { after: calledBeast(kind, old) }),
    }
    if (kind === 'magpie') this.#home(b, now)
    return this.d.all[kind] = b
  }
  /** An old one does not come any more. One of its young has the place, and knows him a little. */
  #young(kind: Walker, old: Beast, now: number) {
    const b = this.#born(kind, old.n + 1, now, old)
    if (b) this.#away(b, now + this.#from(3, 5) * DAY)
  }
  /** The nest of the magpie that lives here now. */
  get #nest(): Nest | undefined { return this.d.nests.at(-1) }

  // ---- ways

  get #land() { return walkable(this.#s.built) }
  #at(b: Beast) { return beastAt(b, this.#now, this.#s.built) }
  #away(b: Beast, until: number) { const seen = this.#at(b).does !== 'away'; delete b.up; delete b.mouth; delete b.goal; Object.assign(b, { path: [b.den, b.den], start: this.#now, then: 'away', job: 'home', until }); if (seen) this.#changed() }
  /** The magpie sits in its nest: by day and by night anybody can see it there. */
  #home(b: Beast, now: number, stay = 0) {
    const n = this.#nest
    if (!n) return this.#away(b, now + DAY)
    delete b.goal
    Object.assign(b, { path: [[n.x, n.z], [n.x + 0.001, n.z]], up: [n.y + 0.34, n.y + 0.34], start: now, then: this.#sleeps(now) ? 'sleep' : 'sit', job: 'home', until: now + (stay || this.#from(0.4, 1.3) * HOUR) })
  }
  #sleeps(now: number) { const l = lightHours(now, this.#s), h = hourOf(now); return h < l.from || h > l.to }
  /** Over the ground. false: there is no way. */
  #go(b: Beast, to: Pt, then: Then, stay: number, job: Job, fast = false): boolean {
    const kind = this.#kindOf(b), p = this.#at(b), from: Pt = p.does === 'away' ? b.den : [p.x, p.z], path = findPath(from, to, this.#land).map(([x, z]): Pt => [r2(x), r2(z)]), end = path.at(-1)!
    if (Math.hypot(end[0] - to[0], end[1] - to[1]) > 0.6) return false
    delete b.up
    if (path.length < 2) path.push([end[0] + 0.001, end[1]])
    Object.assign(b, { path, start: this.#now, pace: PACE[kind][fast ? 'run' : 'walk'] * (1 - 0.3 * greyOf(b, this.#s, this.#now)), then, job })
    b.until = Math.ceil(thereAt(b)) + stay
    this.#changed()
    return true
  }
  #fly(b: Beast, to: Pt, y: number, then: Then, stay: number, job: Job) {
    const p = this.#at(b)
    Object.assign(b, { path: [[r2(p.x), r2(p.z)], [r2(to[0]), r2(to[1])]], up: [r2(p.y), r2(y)], start: this.#now, pace: PACE.magpie.fly, then, job })
    b.until = Math.ceil(thereAt(b)) + stay
    this.#changed()
  }
  #stand(b: Beast, then: Then, stay: number, to?: { x: number; z: number }) {
    const p = this.#at(b), a = to ? Math.atan2(to.x - p.x, to.z - p.z) : p.heading, up = b.up && b.up[1] > height(p.x, p.z) + 0.3
    if (!up) delete b.up
    Object.assign(b, { path: [[p.x, p.z], [p.x + Math.sin(a) * 0.002, p.z + Math.cos(a) * 0.002]], start: this.#now, then, until: this.#now + stay, ...(up && { up: [p.y, p.y] }) })
    this.#changed()
  }
  #kindOf(b: Beast) { return WALKERS.find(k => this.d.all[k] === b)! }
  /** Home again: the magpie flies to its nest, the others go to their hole or up their tree. */
  #leave(kind: Walker, b: Beast, fast = false) {
    const now = this.#now, n = this.#nest
    delete b.goal
    if (kind === 'magpie') return n ? this.#fly(b, [n.x, n.z], n.y + 0.34, 'sit', b.mouth ? 1500 : this.#from(0.5, 1.5) * HOUR, b.mouth ? 'carry' : 'home') : this.#away(b, now + HOUR)
    if (!this.#go(b, b.den, kind === 'squirrel' ? 'climb' : 'away', 3500, 'home', fast)) this.#away(b, now + HOUR)
  }

  // ---- what he sees

  #awake() { const k = this.#s.activity.kind; return k !== 'sleep' && k !== 'toilet' }
  get #me() { return poseAt(this.#s, this.#now) }
  /** Can he see this spot now? In the dark only what is near, or in the light of a fire. */
  #sees(p: { x: number; z: number }, reach: number) {
    const s = this.#s, now = this.#now, me = this.#me, d = far(me, p)
    if (!this.#awake() || (this.#t.indoors(me) && !this.#t.indoors(p))) return false
    return d < (isLight(now, s) || s.fires.some(f => f.until > now && far(f, p) < 9) ? reach : Math.min(reach, 7))
  }
  /** To which side it goes, and the place that he knows there. */
  #way(to: { x: number; z: number }): string {
    const me = this.#me, side = sideOf({ ...me }, to.x, to.z), place = this.#towards(me, to)
    return `, ${side === 'in front of you' ? 'straight ahead of you' : side === 'behind you' ? 'away behind you' : side}${place && `, towards the ${place}`}`
  }
  /** A place that he knows, and that lies this way from here. */
  #towards(me: { x: number; z: number }, to: { x: number; z: number }): string {
    const s = this.#s, a = Math.atan2(to.x - me.x, to.z - me.z), d = far(me, to)
    return knownPlaces(s).filter(p => !/^(heap|bed|fire|shelter|house|posts)/.test(p.name)).map(p => ({ p, d: Math.hypot(p.at[0] - me.x, p.at[1] - me.z), off: Math.atan2(p.at[0] - me.x, p.at[1] - me.z) - a })).filter(o => o.d > 7 && o.d < d + 40 && Math.abs(Math.atan2(Math.sin(o.off), Math.cos(o.off))) < 0.35).sort((x, y) => Math.abs(x.d - d) - Math.abs(y.d - d))[0]?.p.name ?? ''
  }
  #where(x: number, z: number) { return this.#t.near(x, z) }

  /** Everything new since the last look round. Called by the world of the animals, with its limits. */
  sees() {
    const s = this.#s, d = this.d, now = this.#now, me = this.#me
    if (!this.#awake()) return
    this.#finds(now, me)
    for (const { kind, b, at } of out(s, now)) {
      if (kind === 'magpie' && b.job === 'home' && at.does !== 'fly') continue // its nest is a fact of its own
      if (!this.#sees(at, SIGHT[kind])) continue
      const name = calledBeast(kind, b), old = b.after, on = this.#where(at.x, at.z)
      if (old) { if (this.#t.notice(`young ${kind}`, this.#afterOld(kind, old, on), 0, 20, true, `Saw a young ${kind} in the place of ${old}`)) delete b.after; continue }
      if (!b.met) { if (this.#t.notice(kind, this.#first(kind, on), Infinity, 25, true, `Saw a ${kind} ${on}`)) { b.met = true; if (!isLight(now, s)) s.body.fear = Math.max(s.body.fear ?? 0, Math.min(20, (s.body.fear ?? 0) + 8)) } continue }
      if (greyOf(b, s, now) > 0.4 && this.#t.notice(`old ${kind} ${b.n}`, `${big(name)} is ${on}. ${kind === 'magpie' ? 'It is thin now, and rests between two steps.' : 'There is grey round its mouth now, and it moves slowly.'}`, Infinity, 8, false, `Saw that ${name} is old`)) continue
      const text = this.#again(kind, b, at.does, name, on)
      if (text) this.#t.notice(kind, text, (kind === 'fox' ? 1.6 : 2.6) * DAY, 12, kind === 'fox', `Saw ${name} ${on}`)
    }
    this.#others(now, me)
    const n = d.nests.find(n => !n.seen && far(n, me) < 9 && isLight(now, s))
    if (n && this.#t.notice('nest', `High in a tree ${this.#where(n.x, n.z)} sits a large ball of sticks with a roof of thin twigs. It is the nest of a magpie.${n.has.length ? ' Something in it shines.' : ''}`, 0, 20, true, `Saw the nest of a magpie ${this.#where(n.x, n.z)}`)) n.seen = true
  }
  #first(kind: Walker, on: string) {
    return kind === 'fox' ? `A fox stands ${on}: ${LOOKS.fox}. It looks at you and does not come closer.` : kind === 'magpie' ? `A magpie comes down ${on}, ${LOOKS.magpie}. It hops over the ground, turns its head and looks at everything.`
      : kind === 'squirrel' ? `A squirrel comes down a tree ${on}. It has ${LOOKS.squirrel}.` : `A mouse sits ${on}, with ${LOOKS.mouse}. It holds something in its front paws and eats it.`
  }
  #afterOld(kind: Walker, old: string, on: string) {
    return kind === 'magpie' ? `A young magpie with a short tail is ${on}. You have not seen ${old} for some days. The young one sits in the same nest.` : `A young ${kind} is ${on}, smaller and with a brighter coat. You have not seen ${old} for some days. The young one came the same way.`
  }
  #again(kind: Walker, b: Beast, does: string, name: string, on: string): string {
    if (kind === 'fox') return b.trust > 40 && (does === 'sit' || does === 'look') ? `${big(name)} sits down ${on}, some way off, and looks at you. It stays there.` : b.trust > 40 ? `${big(name)} is back, ${on}.` : `${big(name)} goes along ${on}, low and without a sound.`
    const pick = (all: string[]) => `${big(name)} ${all[Math.floor(this.#now / HOUR) % all.length]}`
    if (kind === 'squirrel') return b.mouth || b.job !== 'visit' ? '' : does === 'eat' ? pick([`sits ${on}, holds something in its front paws and turns it round.`, `eats ${on}. Small bits of shell fall down in front of it.`]) : pick([`runs over the ground ${on}, and its tail jumps with each step.`, `stops ${on}, stands up on its back legs and listens.`])
    if (kind === 'mouse') return '' // what it eats is told by itself
    return b.job !== 'visit' ? '' : does === 'peck' ? pick([`turns old leaves over with its beak ${on}.`, `hops about ${on} and pulls something out of the ground.`, `walks up and down ${on}, with its tail held high.`]) : does === 'walk' ? pick([`hops about ${on}.`, `goes along ${on} in long jumps.`]) : ''
  }
  /** What an animal did when he did not look, and the nuts that nobody came back for. */
  #finds(now: number, me: Pose | ReturnType<typeof poseAt>) {
    const s = this.#s, d = this.d
    d.missed = d.missed.filter(m => now - m.at < KEEPS)
    d.missed = d.missed.filter(m => !m.of || !this.#s.items.some(i => i.id === m.of && (!m.lies || this.#s.holding === i.id || far(i, m) > 1))) // what is not true any more is no news
    for (const m of d.missed) if (this.#sees(m, 5) && this.#t.notice(`missed ${m.at}`, m.text, 0, 14, true, m.event)) { d.missed = d.missed.filter(o => o !== m); delete this.#s.wild.told[`missed ${m.at}`]; break }
    const day = yearDay(now, s), late = day > 44 || day < 12
    for (const o of d.dug) if (late && now - o.at > 5 * DAY && far(o, me) < 3 && this.#sees(o, 3) && this.#t.notice(`dug ${o.at}`, `The earth is open ${this.#where(o.x, o.z)}, no wider than your paw. Some nuts lie in the hole. ${o.saw ? 'It is a hole that the squirrel dug in the autumn, and it did not come back for it.' : 'Something put them there and did not come back for them.'}`, 0, 15, true, 'Saw nuts in a small hole in the ground')) {
      d.dug = d.dug.filter(p => p !== o); delete this.#s.wild.told[`dug ${o.at}`]
      const s = this.#s
      s.heaps = [...s.heaps, { id: `h${++s.made}`, x: o.x, z: o.z, has: { nuts: { n: o.n, old: 0.2, wet: 0.2 } } }]
      break
    }
  }
  /** Those that only live here: the small birds, the swallow, the bat, the frog, the duck and the young of the hedgehog. */
  #others(now: number, me: { x: number; z: number }) {
    const s = this.#s, y = yearOf(s, now), box = birdHouse(s, now), hog = hogAt(s.wild.hog, now)
    if (box && far(box, me) < 9 && this.#sees(box, 9)) {
      const name = /^\p{Lu}/u.test(box.name) ? box.name : `the ${box.name}`
      if (titsAt(s, now).some(b => !b.inside)) {
        if (!hatched(s, now)) this.#t.notice(`tits ${y}`, `Two blue tits fly in and out of ${name}. They carry moss and dry grass into it.`, Infinity, 25, true, `Saw two blue tits move into ${name}`)
        else this.#t.notice(`chicks ${y}`, `Thin voices come out of ${name}. When one of the blue tits lands on it, small open beaks stand in the hole.`, Infinity, 25, true, `Saw young birds in ${name}`)
      }
    } else if (!box && yearDay(now, s) > 19 && yearDay(now, s) < 23 && s.wild.told[`chicks ${y}`] !== undefined && isLight(now, s)) {
      const was = s.built.find(b => b.what === 'bird house' && !b.held && far(b, me) < 9)
      if (was) this.#t.notice(`fledged ${y}`, `It is quiet in the ${was.name.replace(/^the /, '')}. The young birds have flown out.`, Infinity, 12, false, 'Saw that the young birds have flown out')
    }
    const nest = mudNest(s, now), sw = swallowAt(s, now)
    if (sw && nest && far(nest, me) < 12 && !this.#t.indoors(me)) {
      if (nest.young) this.#t.notice(`swallows ${y}`, 'Small heads look over the edge of the nest under your roof. A swallow comes with food, and all of them open their beaks.', Infinity, 20, true, 'Saw young swallows under the roof')
      else this.#t.notice(`swallow ${y}`, 'A swallow flies in under the end of your roof. It has built a small nest of wet earth there.', Infinity, 25, true, 'Saw a swallow build its nest under the roof')
    }
    const bat = batAt(s, now)
    if (bat && far(bat, me) < 9 && !this.#t.indoors(me)) this.#t.notice('bat', 'Something small and dark flies round your roof without a sound. It turns in the air and is gone, and then it is there again: a bat.', 9 * DAY, 12, false, 'Saw a bat fly round the roof')
    const frog = frogAt(s, now)
    if (frog && this.#sees(frog, 5)) {
      if (frog.at === 'basin') this.#t.notice('frog at home', 'A small green frog sits at the edge of the water that you made a place for. The skin of its throat goes in and out.', 10 * DAY, 20, true, 'Saw a frog at the water that you made a place for')
      else this.#t.notice('frog', 'A green frog sits at the bank. It does not move, only the skin of its throat goes in and out.', 6 * DAY, 10, false, 'Saw a frog at the bank')
    }
    const ducks = ducksAt(s, now)
    if (ducks.length && this.#sees(ducks[0]!, 16)) {
      if (ducks.length > 1) this.#t.notice(`ducklings ${y}`, 'A duck swims on the water, and small yellow and brown ones swim behind her in a row.', Infinity, 22, true, 'Saw a duck with her young on the water')
      else this.#t.notice('duck', 'A duck swims on the water. Now and then its head goes under, and its tail stands up.', 8 * DAY, 10, false, 'Saw a duck on the water')
    }
    const h = this.d.hog, g = s.wild.hog, name = hogName(s.wild)
    if (h.after && hog.does !== 'den' && far(hog, me) < 7 && this.#t.notice(`young hedgehog ${h.n}`, `A young hedgehog, smaller and browner, comes through the grass ${this.#where(hog.x, hog.z)}. ${big(h.after)} did not come out of the leaves this spring.`, Infinity, 15, true, `Saw a young hedgehog in the place of ${h.after}`)) delete h.after
    if (g.met && g.trust > 55 && youngTime(s, now) && h.young !== y && yearOf({ ...s, born: h.born }, now) >= 1 && hog.does !== 'den' && hog.does !== 'ball' && far(hog, me) < 8) { h.young = y; this.#changed() }
    if (hogletsAt(s, now).length && far(hog, me) < 8) this.#t.notice(`hoglets ${y}`, `${big(name)} comes out of the grass, and three small hedgehogs with short pale spines walk behind it in a row. It does not hide them from you.`, Infinity, 30, true, `Saw the three young of ${name}`)
    const bed = sleepsIn(s, now)
    if (bed && far(pt(bed), me) < 3) this.#t.notice(`winter hedgehog ${y}`, `The leaves in your heap go up and down a little. ${big(name)} lies in them, rolled up, and sleeps.`, Infinity, 20, true, `Saw ${name} asleep in a heap of leaves`)
  }

  // ---- what each one does next

  /** Is there room for one more near him? So it stays calm. */
  #room(kind: Walker) { return out(this.#s, this.#now).filter(o => o.kind !== kind && far(o.at, this.#me) < 16).length < MOST_OUT }
  /** A free spot round him or round his home. */
  #spot(b: Beast, near: number, wide: number, round: { x: number; z: number } = this.#me): Pt | undefined {
    const g = this.#land, from = this.#at(b), back = Math.atan2(from.x - round.x, from.z - round.z)
    for (let i = 0; i < 14; i++) { const a = back + (this.#dice() - 0.5) * (1.5 + i * 0.35), r = this.#from(near, wide), p: Pt = [round.x + Math.sin(a) * r, round.z + Math.cos(a) * r]; if (!g.blocked(...p) && !homeAt(this.#s.built, ...p, 0.4) && height(...p) > -0.2) return p }
  }
  #plan(kind: Walker, b: Beast, now: number) {
    if (b.up && b.job !== 'home' && b.job !== 'carry') { const [x, z] = b.path.at(-1)!; if (b.up[1] < height(x, z) + 0.3) { delete b.up; b.path = [[x, z], [x + 0.001, z]] } }
    if (kind === 'magpie') this.#magpie(b, now)
    else if (kind === 'fox') this.#fox(b, now)
    else if (kind === 'squirrel') this.#squirrel(b, now)
    else this.#mouse(b, now)
    if (b.until <= now) b.until = now + HOUR / 4 // it thinks again later, whatever happened
  }
  /** Food that he put down for it. */
  #given(b: Beast, reach: number) { const s = this.#s, at = this.#at(b); return s.items.find(i => i.id === b.goal && isFruit(i.id) && i.id !== s.holding && !i.on && far(i, at) < reach) }
  /** He sees that it eats this. */
  #shows(kind: Walker, what: string) { this.#t.host.grown?.by('learns', l => l.sawEat(kind, what, this.#now)) }
  #eats(kind: Walker, b: Beast) {
    const s = this.#s, at = this.#at(b), i = this.#given(b, 1.2)
    if (!i) return this.#leave(kind, b)
    s.items = s.items.filter(o => o !== i)
    b.good++
    this.#trust(b, this.#sees(at, SIGHT[kind]) ? 8 : 3)
    if (this.#sees(at, SIGHT[kind])) { this.#with(b, 5); this.#t.result(`${big(calledBeast(kind, b))} ${kind === 'fox' ? `takes the ${i.name}, looks at you once more and trots away with it.` : kind === 'magpie' ? `takes the ${i.name} and swallows it in small bits.` : `sits up, holds the ${i.name} in its front paws and eats it.`}`, `Saw ${calledBeast(kind, b)} take the food`); if (kind !== 'fox') this.#shows(kind, i.what ?? 'fruit') } // before his eyes
    if (kind === 'fox') { b.mouth = i.what ?? 'fruit'; return this.#leave(kind, b) }
    this.#stand(b, 'look', 9000, this.#me); b.job = 'visit'; delete b.goal
  }

  // ---- the magpie

  #magpie(b: Beast, now: number) {
    const s = this.#s, n = this.#nest, me = this.#me
    if (!n) return this.#away(b, now + DAY)
    if (b.job === 'food') return this.#eats('magpie', b)
    if (b.job === 'steal') return this.#takes(b, n, now)
    if (b.job === 'carry') {
      const i = this.#held
      if (i) { n.has = [...n.has, i]; this.d.gift = Math.max(this.d.gift, now + DAY) }
      this.#held = undefined; delete b.mouth
      this.#home(b, now); return this.#changed()
    }
    if (b.job === 'gift') return this.#gives(b, n, now)
    if (b.job === 'visit') {
      if (this.#dice() < 0.55) { const at = this.#at(b), a = this.#from(0, 6.28), to: Pt = [at.x + Math.sin(a) * 1.4, at.z + Math.cos(a) * 1.4]; if (!this.#land.blocked(...to) && far(pt(to), me) > 1.6 && this.#go(b, to, 'peck', this.#from(8, 20) * 1000, 'visit')) return }
      return this.#leave('magpie', b)
    }
    if (this.#sleeps(now) || rainAt(now, s) > 0.4) return this.#home(b, now)
    const quiet = far(me, n) < 90
    // Something for him: one of his own things, or something new.
    if (b.trust > 45 && now >= this.d.gift && quiet && b.bad < b.good + 3) {
      const own = n.has.find(i => i.mine), i = own && this.#dice() < 0.6 ? own : n.has.find(i => !i.mine) ?? own, home = homesOf(s.built)[0], to = this.#awake() && !this.#t.indoors(me) && s.activity.kind !== 'walk' ? this.#spot(b, 1.6, 2.6) : home && this.#free(outOf(home, 0.7, home.kind === 'house' ? 3 : 1.9))
      if (i && to) { n.has = n.has.filter(o => o !== i); this.#held = i; b.mouth = i.id; this.d.gift = now + this.#from(2.5, 5) * DAY; return this.#fly(b, to, height(...to), 'stand', 2500, 'gift') }
      if (!i) { n.has = this.#shines(1); this.d.gift = now + DAY; return this.#home(b, now) } // it has been somewhere and found something
    }
    if (now >= b.next && dayNumber(s.born, now) > 3) {
      const i = n.has.filter(i => i.mine).length < OF_HIS ? this.#lure(b, me) : undefined
      b.next = now + (i ? this.#from(1.2, 3) * (b.nature === 'greedy' ? 0.7 : 1) * (b.trust > 60 ? 3 : 1) : 0.15) * DAY
      if (i) { b.goal = i.id; const a = Math.atan2(n.x - i.x, n.z - i.z); return this.#fly(b, this.#free([i.x + Math.sin(a) * 0.35, i.z + Math.cos(a) * 0.35]) ?? [i.x, i.z], height(i.x, i.z), 'look', 3500, 'steal') }
    }
    if (quiet && this.#room('magpie') && this.#dice() < 0.4) { const to = this.#spot(b, b.nature === 'shy' && b.trust < 50 ? 8 : b.trust > 50 ? 2.5 : 5, b.trust > 50 ? 6 : 10); if (to) return this.#fly(b, to, height(...to), 'peck', this.#from(9, 22) * 1000, 'visit') }
    this.#home(b, now)
  }
  /** What it carries in its beak. It is saved in the nest, so nothing of his is ever lost. */
  get #held(): Item | undefined { return this.d.beak }
  set #held(i: Item | undefined) { if (i) this.d.beak = i; else delete this.d.beak }
  #free(p: Pt): Pt | undefined { return this.#land.blocked(...p) ? undefined : p }
  /** Something of his that shines and lies in the open, not in a home, not on a shelf or a table, and not too near him. */
  #lure(b: Beast, me: { x: number; z: number }): Item | undefined {
    const s = this.#s, n = this.#nest!, now = this.#now, gap = !this.#awake() ? 0.8 : b.nature === 'bold' || b.trust > 60 ? 1.2 : b.nature === 'shy' ? 7 : 4
    return s.items.find(i => shiny(i.id) && (i.mine || (!i.came && s.known[i.name] !== undefined)) && !i.on && i.id !== s.holding && far(i, n) < 80 && far(i, me) > gap && !homeAt(s.built, i.x, i.z) && !inCave(i.x, i.z) && !s.fires.some(f => f.until > now && far(f, i) < 1.5))
  }
  #takes(b: Beast, n: Nest, now: number) {
    const s = this.#s, i = s.items.find(o => o.id === b.goal), at = this.#at(b)
    if (!i || i.on || i.id === s.holding || far(i, at) > 1.2 || far(i, this.#me) < 0.9) return this.#leave('magpie', b)
    s.items = s.items.filter(o => o !== i)
    this.#held = { ...i, mine: true }; b.mouth = i.id
    const seen = this.#sees(at, 24), name = b.met ? calledBeast('magpie', b) : 'a magpie'
    if (seen) {
      this.#t.result(`${big(name)} hops to the ${i.name}, takes it in its beak and flies off with it${this.#way(n)}.`, `Saw ${name} fly off with the ${i.name}`)
      b.met = true
    } else {
      const feather = !s.items.some(o => o.name === FEATHER)
      if (feather) s.items = [...s.items, { id: this.#newId('pie'), name: FEATHER, x: i.x, z: i.z, came: now, mine: true }]
      this.d.missed = [...this.d.missed, { x: i.x, z: i.z, at: now, text: `The ${i.name} is not where ${i.mine ? 'you laid it' : 'it lay'}. ${feather ? 'A black and white feather lies there.' : 'In the soft earth there are the small steps of a bird.'}`, event: `Saw that the ${i.name} is gone`, of: i.id }].slice(-8)
    }
    this.#leave('magpie', b)
  }
  #newId(kind: string) { let n = 1; while (this.#s.items.some(i => i.id === `${kind}.${n}`)) n++; return `${kind}.${n}` }
  /** New small things that shine: each is another one than all that were here. */
  #shines(many: number): Item[] {
    const w = this.#s.wild, had = new Set([...this.#s.items.map(i => i.name), ...this.d.nests.flatMap(n => n.has.map(i => i.name))]), got: Item[] = []
    const first = FINDS.filter(f => shiny(f.id) && !w.gone.includes(f.id))
    for (let i = 0; i < 400 && got.length < many; i++) {
      const f = i < 6 && first.length > 3 ? first[Math.floor(this.#dice() * first.length)]! : lateFind(Math.floor(this.#dice() * LATE))
      if (!shiny(f.id) || w.gone.includes(f.id) || had.has(f.name)) continue
      had.add(f.name); w.gone = [...w.gone, f.id]
      got.push({ id: f.id, name: f.name, x: 0, z: 0 })
    }
    return got
  }
  #gives(b: Beast, n: Nest, now: number) {
    const s = this.#s, i = this.#held, at = this.#at(b), a = at.heading
    this.#held = undefined; delete b.mouth
    if (i) {
      const own = !!i.mine, x = r2(at.x + Math.sin(a) * 0.22), z = r2(at.z + Math.cos(a) * 0.22), name = calledBeast('magpie', b), { on: _, slot: __, ...rest } = i
      s.items = [...s.items, { ...rest, x, z, came: now }]
      s.wild.told[i.id] = now // so it is no second time something new
      const what = own ? `the ${i.name} that was gone` : an(i.name)
      if (this.#sees(at, 14)) { this.#with(b, 6); this.#t.result(`${big(name)} lands near you with something in its beak. It lays ${what} on the ground, takes a step back and looks at you.`, `Saw ${name} bring ${what}`) }
      else this.d.missed = [...this.d.missed, { x, z, at: now, text: `${big(what)} lies ${this.#where(x, z)}. The small steps of a bird go to it and away again.`, event: `Saw that something brought ${what}`, of: i.id, lies: true as const }].slice(-8)
    }
    this.#stand(b, 'look', 9000, this.#me); b.job = 'visit'
  }

  // ---- the fox

  /** All the food that he has: what lies in his heaps and boxes and what he carries. */
  #stores() { const s = this.#s; return [s.carry, ...s.heaps.filter(h => far(h, s) < 150).map(h => h.has)].reduce((sum, g) => sum + Object.entries(g).reduce((n, [k, b]) => n + (stuff(k)?.food ?? 0) * b.n, 0), 0) }
  /** An animal takes from him only when enough is left for him, so that it can never bring him into need. */
  #spare(what: string, n: number) { const b = this.#s.body; return b.food >= FED && b.health >= FIT && !b.sick && this.#stores() - stuff(what).food! * n >= HAS_LEFT }
  #meat(b: Beast) {
    const s = this.#s, now = this.#now, me = this.#me
    for (const h of s.heaps) {
      const what = MEAT.find(k => h.has[k])
      if (!what || !reaches('fox', placeAt(s.built, h)) || far(h, pt(b.den)) > 110 || homeAt(s.built, h.x, h.z) || inCave(h.x, h.z) || s.fires.some(f => f.until > now && far(f, h) < 8) || (this.#awake() && far(h, me) < (b.trust > 60 ? 3 : 5)) || !this.#spare(what, 1)) continue
      return { h, what }
    }
  }
  #fox(b: Beast, now: number) {
    const s = this.#s, me = this.#me, y = yearAt(now, s), h = hourOf(now), at = this.#at(b)
    if (b.job === 'food') return this.#eats('fox', b)
    if (b.job === 'steal') {
      const heap = s.heaps.find(o => o.id === b.goal), what = heap && MEAT.find(k => heap.has[k])
      if (!heap || !what || far(heap, at) > 1.4 || !this.#spare(what, 1)) return this.#leave('fox', b)
      this.#less(heap.id, what, 1)
      b.mouth = what
      const seen = this.#sees(at, 20), name = b.met ? calledBeast('fox', b) : 'a fox', left = s.heaps.some(o => o.id === b.goal && o.has[what]), one = oneOf(what)
      if (seen) { this.#t.result(`${big(name)} stands where your food lies, takes ${an(one)} in its mouth and runs away with it${this.#way(pt(b.den))}.`, `Saw ${name} run away with ${an(one)}`); b.met = true }
      else this.d.missed = [...this.d.missed, { x: heap.x, z: heap.z, at: now, text: `${left ? `There is less ${what === 'grubs' ? 'food' : 'fish'} here than you laid down` : `The ${one} is not where you laid it`}. The steps of an animal with narrow paws lie in the earth here${this.#towards(heap, pt(b.den)) && `, and go towards the ${this.#towards(heap, pt(b.den))}`}.`, event: `Saw that ${an(one)} is gone` }].slice(-8)
      return this.#leave('fox', b, true)
    }
    if (b.job === 'visit' && b.then !== 'away') return this.#leave('fox', b)
    if (b.job === 'watch' && b.then !== 'away') { if (this.#dice() < 0.6 && far(at, me) < 14 && this.#awake()) return this.#stand(b, this.#dice() < 0.5 ? 'sit' : 'sleep', 120_000, me); return this.#leave('fox', b) }
    if (at.does !== 'away') return this.#leave('fox', b)
    const evening = h > y.dusk - 1.6 && h < y.dusk + 2.2, early = h > y.dawn - 1.8 && h < y.dawn + 0.6
    if ((!evening && !early) || rainAt(now, s) > 0.5 || now < b.next || far(me, pt(b.den)) > 120 || !this.#room('fox')) return this.#away(b, now + HOUR / 3)
    if (this.#dice() < 0.4) return this.#away(b, now + HOUR / 2)
    b.next = now + this.#from(0.7, 1.9) * DAY * (b.trust > 50 ? 0.7 : 1)
    const food = this.#meat(b)
    if (food) { b.goal = food.h.id; const a = Math.atan2(b.den[0] - food.h.x, b.den[1] - food.h.z), to: Pt = [food.h.x + Math.sin(a) * 0.55, food.h.z + Math.cos(a) * 0.55]; if (this.#go(b, this.#free(to) ?? [food.h.x, food.h.z], 'eat', 4000, 'steal')) return }
    if (b.trust > 40 && this.#awake() && !this.#t.indoors(me)) { const to = this.#spot(b, b.trust > 70 ? 4.2 : 6.5, b.trust > 70 ? 6 : 9); if (to && this.#go(b, to, 'sit', 120_000, 'watch')) return }
    const to = this.#spot(b, 9, 14, this.#awake() ? me : pt(middleOf(s)))
    if (!to || !this.#go(b, to, 'look', this.#from(12, 30) * 1000, 'visit')) this.#away(b, now + HOUR)
  }
  #less(id: string, what: string, n: number) {
    const s = this.#s
    s.heaps = s.heaps.map(h => { if (h.id !== id) return h; const { [what]: b, ...rest } = h.has; return { ...h, has: b && b.n > n ? { ...h.has, [what]: { ...b, n: b.n - n } } : rest } }).filter(h => Object.keys(h.has).length)
  }

  // ---- the squirrel

  #squirrel(b: Beast, now: number) {
    const s = this.#s, d = this.d, me = this.#me, at = this.#at(b), season = seasonOf(now, s), autumn = season === 'autumn' || (season === 'summer' && yearDay(now, s) > 21)
    if (b.job === 'food') return this.#eats('squirrel', b)
    if (b.job === 'hide') {
      if (b.mouth) {
        delete b.mouth
        const seen = this.#sees(at, 12)
        d.dug = [...d.dug, { x: r2(at.x), z: r2(at.z), n: 2 + Math.floor(this.#dice() * 2), at: now, ...(seen && { saw: true as const }) }].slice(-9)
        if (seen) { this.#t.notice('squirrel digs', `${b.met ? big(calledBeast('squirrel', b)) : 'A squirrel'} digs a small hole ${this.#where(at.x, at.z)}, puts some nuts into it and pats the earth flat with its front paws.`, 3 * DAY, 15, false, `Saw ${b.met ? calledBeast('squirrel', b) : 'a squirrel'} hide nuts`); b.met = true }
        return this.#stand(b, 'look', 5000)
      }
      return this.#leave('squirrel', b)
    }
    if (grows('learns') && b.job === 'visit' && b.goal && sourceOf(b.goal)) return this.#meal(b, b.goal, now)
    if (at.does !== 'away') return this.#leave('squirrel', b)
    if (this.#sleeps(now) || rainAt(now, s) > 0.3 || far(me, pt(b.den)) > 70 || !this.#room('squirrel') || (season === 'winter' && this.#dice() < 0.7)) return this.#away(b, now + this.#from(0.6, 1.4) * HOUR)
    // In the cold it comes for some of its nuts, and does not find all of them again.
    if (season === 'winter' && d.dug.length > 3 && this.#dice() < 0.6) { const o = d.dug[Math.floor(this.#dice() * d.dug.length)]!; if (this.#go(b, [o.x, o.z], 'dig', 9000, 'visit')) { d.dug = d.dug.filter(p => p !== o); return } }
    const to = this.#spot(b, b.trust > 50 ? 2.5 : 5, 11, far(me, pt(d.at)) < 60 ? me : pt(d.at))
    if (!to || this.#dice() < 0.35) return this.#away(b, now + this.#from(0.5, 1.2) * HOUR)
    if (grows('learns') && this.#dice() < 0.4) { const o = this.#wants(b); if (o && this.#go(b, o.at, 'look', 1500, 'visit')) { b.goal = o.id; return } }
    if (autumn && d.dug.length < 9) { b.mouth = 'nuts'; if (this.#go(b, to, 'dig', 8000, 'hide')) return; delete b.mouth }
    if (!this.#go(b, to, this.#dice() < 0.5 ? 'eat' : 'look', this.#from(12, 25) * 1000, 'visit')) this.#away(b, now + HOUR)
  }

  /** Something in the land that the squirrel eats and that he could eat too, not too near him and not too far to see. */
  #wants(b: Beast) {
    const s = this.#s, me = this.#me, g = this.#land
    return sourcesNear([me.x, me.z], SIGHT.squirrel - 2).filter(o => EATS.squirrel.includes(o.what) && far(pt(o.at), me) > (b.trust > 50 ? 2.5 : 4.5) && !g.blocked(...o.at) && amountAt(o, s.taken, this.#now, s) > 0).sort((a, b) => far(pt(a.at), me) - far(pt(b.at), me))[0]
  }
  /** It is at that food: it takes one, and eats it on the spot. */
  #meal(b: Beast, id: string, now: number) {
    const s = this.#s, at = this.#at(b), o = sourceOf(id)!
    if (b.mouth) {
      const what = b.mouth, name = b.met ? calledBeast('squirrel', b) : 'a squirrel'
      if (this.#sees(at, SIGHT.squirrel)) {
        this.#shows('squirrel', what)
        if (this.#t.notice('squirrel eats', what === 'mushrooms' ? `${big(name)} bites into a mushroom ${this.#where(at.x, at.z)} and eats all of it.` : `${big(name)} opens some ${plainOf(what)} with its teeth ${this.#where(at.x, at.z)} and eats them.`, 2 * DAY, 15, false, `Saw ${name} eat of the ${plainOf(what)}`)) b.met = true
      }
      delete b.mouth
      return this.#leave('squirrel', b)
    }
    const { got, taken } = take(id, 1, s.taken, now, s)
    if (!got || far(pt(o.at), at) > 1) return this.#leave('squirrel', b)
    this.#t.host.grown?.by('learns', l => l.took(id, now)) // before the take: a list that knows of one more does no harm
    s.taken = taken
    b.mouth = o.what
    this.#stand(b, 'eat', this.#from(12, 20) * 1000)
  }

  // ---- the mouse

  /** Food of his that lies in the open at his home, and free ground beside it where a hole can be. */
  #store(): { heap: State['heaps'][number]; what: string; hole: Pt } | undefined {
    const s = this.#s, homes = homesOf(s.built), g = this.#land
    for (const heap of s.heaps) {
      const what = (homes.length ? homes.some(h => far(h, heap) < 7) : far(heap, pt(this.d.at)) < 40) ? NIBBLES.find(k => (heap.has[k]?.n ?? 0) >= 5) : undefined
      if (!what || !reaches('mouse', placeAt(s.built, heap))) continue
      for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 2 + (i % 6) * 0.3, p: Pt = [r2(heap.x + Math.sin(a) * r), r2(heap.z + Math.cos(a) * r)]; if (!g.blocked(...p) && !g.blocked(p[0] + 0.2, p[1])) return { heap, what, hole: p } }
    }
  }
  #mouse(b: Beast, now: number) {
    const s = this.#s, at = this.#at(b)
    if (b.job === 'food') return this.#eats('mouse', b)
    if (b.job === 'raid') {
      const h = s.heaps.find(o => o.id === b.goal), what = h && NIBBLES.find(k => (h.has[k]?.n ?? 0) >= 2)
      if (h && what && far(h, at) < 1 && this.#spare(what, 1)) {
        this.#less(h.id, what, 1)
        const plain = stuff(what).many.replace(/^\w+ of /, ''), keeps = h.in ? s.built.find(o => o.id === h.in) : undefined, into = keeps ? inOn(keeps, keeps.name, s.built) : `in the ${vesselOf(h) ?? (h.has.basket ? 'basket' : 'heap')}`, name = b.met ? calledBeast('mouse', b) : 'a mouse'
        if (this.#sees(at, 5)) { this.#t.notice('mouse eats', `${big(name)} sits ${into} with the ${plain}. It holds one in its front paws and turns it round while it eats.`, 2 * DAY, 15, false, `Saw ${name} eat of the ${plain}`); b.met = true; this.#shows('mouse', what) }
        else if (now - (s.wild.told['tooth marks'] ?? -Infinity) > 16 * DAY) { s.wild.told['tooth marks'] = now; this.d.missed = [...this.d.missed, { x: h.x, z: h.z, at: now, text: `There are small tooth marks on some of the ${plain} ${into}, and dark crumbs lie beside them.`, event: `Saw small tooth marks on the ${plain}` }].slice(-8) }
        b.mouth = what
      }
      return this.#leave('mouse', b)
    }
    if (at.does !== 'away') return this.#leave('mouse', b)
    const store = this.#store(), dark = this.#sleeps(now) || hourOf(now) > yearAt(now, s).dusk - 1
    if (!store || now < b.next || (!dark && b.trust < 45) || (!dark && this.#dice() < 0.7) || !this.#room('mouse')) return this.#away(b, now + this.#from(0.5, 1) * HOUR)
    b.den = store.hole; b.path = [store.hole, store.hole]; b.goal = store.heap.id
    b.next = now + this.#from(1.2, 2.8) * (b.nature === 'greedy' ? 0.7 : 1) * DAY
    const a = Math.atan2(store.hole[0] - store.heap.x, store.hole[1] - store.heap.z), beside: Pt = [store.heap.x + Math.sin(a) * 0.3, store.heap.z + Math.cos(a) * 0.3]
    if (!this.#go(b, beside, 'eat', 16_000, 'raid')) this.#away(b, now + HOUR)
  }

  // ---- the hedgehog in the winter

  /** A heap of leaves that he laid near its den is a warm bed. Without one it sleeps at home. */
  #hogBed() {
    const s = this.#s, d = this.d, g = s.wild.hog, at = hogAt(g, this.#now)
    if (!isLight(this.#now, s) || (at.does !== 'den' && at.does !== 'sniff' && at.does !== 'look')) return
    const soft = s.heaps.find(h => !h.in && ['leaves', 'fern', 'grass'].reduce((n, k) => n + (h.has[k]?.n ?? 0), 0) >= 5 && far(h, at) < 60 && homeAt(s.built, h.x, h.z)?.kind !== 'house' && !s.fires.some(f => f.until > this.#now && far(f, h) < 3))
    if (!soft || !canReach(animalSpots().door, this.#land)([soft.x, soft.z])) return
    d.hog.bed = [soft.x, soft.z]
    this.#t.hog.go([soft.x, soft.z], 2 * HOUR)
  }
  /** Does the hedgehog sleep now? Then it plans nothing. A spot: its bed, and it is not in it. The heap can be gone: then it wakes up and goes home. */
  hogSleeps(): 'yes' | 'no' | Pt {
    const s = this.#s, now = this.#now, bed = this.d.hog.bed
    if (!winterSleep(s, now)) return 'no'
    if (!bed) return hogAt(s.wild.hog, now).does === 'den' ? 'yes' : 'no'
    const g = hogAt(s.wild.hog, now)
    if (s.heaps.some(h => far(h, pt(bed)) < 0.4)) return far(g, pt(bed)) < 0.4 ? 'yes' : bed
    if (far(g, pt(bed)) < 1 && this.#sees(g, 6)) this.#t.result(`${big(hogName(s.wild))} lies rolled up where the leaves were. It moves, opens one eye and gets up slowly.`, `Saw ${hogName(s.wild)} wake up`)
    delete this.d.hog.bed
    return 'no'
  }
  /** Another hedgehog lives here from now on. */
  anotherHog() { const { n } = this.d.hog; this.d.hog = { born: lived(this.#s, this.#now) - 20 * DAY, span: spanOf('hedgehog', n + 1), n: n + 1 } }
  /** Once each spring: a very old one does not come out of the leaves again. */
  #hogAges() {
    if (this.#parked('hedgehog')) return
    const s = this.#s, h = this.d.hog, now = this.#now, day = yearDay(now, s)
    if (day < 0 || day > 3 || lived(s, now) - h.born < h.span) return
    const w = s.wild
    this.anotherHog()
    if (w.hog.met) this.d.hog.after = hogName(w)
    Object.assign(w.hog, { name: null, trust: Math.round(w.hog.trust * 0.4) })
  }

  // ---- how he is to them

  #trust(b: Beast, much: number) {
    const day = dayOf(this.#now)
    if (b.day !== day) Object.assign(b, { day, gained: 0 })
    const add = much > 0 ? Math.min(much * (b.nature === 'shy' ? 0.7 : 1), A_DAY - b.gained) : much
    if (add > 0) b.gained += add
    b.trust = Math.min(100, Math.max(0, b.trust + add))
  }
  /** Small company, less than the hedgehog gives, and never in the place of a voice. */
  #with(b: Beast, much: number) { const c = this.#s.body, most = 10 + 0.16 * b.trust; if (b.trust >= 20 && c.company < most) c.company = Math.min(most, c.company + (much * b.trust) / 100) }
  /** To be quiet near one is enough, but it takes long. */
  closeness(hours: number) {
    const s = this.#s
    if (s.activity.kind === 'walk' || !this.#awake()) return
    for (const { kind, b, at } of out(s, this.#now)) if (!(kind === 'magpie' && b.job === 'home') && far(at, s) < BESIDE[kind] && !(this.#t.indoors(s) && !this.#t.indoors(at))) { this.#trust(b, 14 * hours); this.#with(b, 10 * hours) }
  }
  said(text: string) {
    const s = this.#s, now = this.#now, loud = text.includes('!') || (text.length > 6 && text === text.toUpperCase())
    for (const { kind, b, at } of out(s, now)) {
      if (far(at, s) > (loud ? 15 : 6) || (kind === 'magpie' && b.job === 'home')) continue
      if (loud) this.#flees(kind, b, true)
      else if (now - this.#soft > HOUR / 2) { this.#soft = now; b.good++; this.#trust(b, 2) }
    }
  }
  /** He walks. Those that do not trust him go when he comes near. Called at the start of each walk. */
  walks() {
    this.#scare?.()
    const s = this.#s, a = s.activity, now = this.#now
    if (a.kind !== 'walk') return
    let first: { kind: Walker; b: Beast; t: number; to: boolean } | undefined
    for (const { kind, b } of out(s, now)) {
      if (kind === 'magpie' && b.job === 'home') continue
      const to = a.to === calledBeast(kind, b), [wild, tame] = FLEES[kind], reach = (wild + (tame - wild) * Math.min(1, b.trust / 80)) * (a.soft ? 0.6 : 1) * (b.nature === 'shy' ? 1.2 : b.nature === 'bold' ? 0.8 : 1), end = Math.min(walkEnd(a) + 200, b.until)
      for (let t = now; t <= end && t < (first?.t ?? Infinity); t += 250) { const p = beastAt(b, t, s.built); if (far(p, poseAt(s, t)) < reach && !GOES.has(p.does)) { first = { kind, b, t, to }; break } }
    }
    if (first) { const { kind, b, t, to } = first, soft = !!a.soft; this.#scare = step(this.#t.host.clock, PART, () => t - now, () => { if (this.#at(b).does !== 'away' && b.path) { this.#flees(kind, b, to && !soft); this.walks() } }) }
  }
  /** It runs or flies home. chased: he wanted it to go. */
  #flees(kind: Walker, b: Beast, chased: boolean) {
    const s = this.#s, at = this.#at(b), now = this.#now, name = b.met ? calledBeast(kind, b) : `a ${kind}`, seen = this.#sees(at, 20)
    if (GOES.has(at.does)) return
    let fell = ''
    if (kind === 'fox' && b.mouth && stuff(b.mouth)) { s.heaps = [...s.heaps, { id: `h${++s.made}`, x: r2(at.x), z: r2(at.z), has: { [b.mouth]: { n: 1, old: 0.3, wet: 0 } } }]; fell = ` ${big(an(oneOf(b.mouth)))} falls out of its mouth and lies in the grass.`; delete b.mouth }
    this.#trust(b, chased ? -5 : -1)
    if (chased) { b.bad++; b.next = Math.max(b.next, now + this.#from(1.5, 3.5) * DAY) }
    this.#leave(kind, b, true)
    if (seen && (chased || fell)) this.#t.result(`${big(name)} ${kind === 'magpie' ? 'flies up with a loud rattle and is gone' : kind === 'fox' ? 'turns round and runs' : kind === 'squirrel' ? 'runs up its tree' : 'is gone in a moment, into a hole in the ground'}${kind === 'fox' ? this.#way(pt(b.den)) : ''}.${fell}`, `Saw ${name} ${kind === 'magpie' ? 'fly' : 'run'} away`)
  }

  // ---- what he can do with them

  /** Those near him, for the list of the animals. */
  near(where: (x: number, z: number) => string): string[] {
    const s = this.#s, now = this.#now, me = this.#me, all: string[] = [], does = { walk: 'it walks', run: 'it runs', fly: 'it flies', stand: 'it stands still', look: 'it stands still and looks round', peck: 'it looks for food', eat: 'it eats', dig: 'it digs', sit: 'it sits', sleep: 'it lies there', climb: 'it climbs up a tree', away: '' }
    for (const { kind, b, at } of out(s, now)) if (this.#sees(at, kind === 'fox' ? 16 : 8)) all.push(`${b.name ? `${b.name} the ${kind}` : kind} (${where(at.x, at.z)}, ${kind === 'magpie' && b.job === 'home' ? 'in its nest' : does[at.does]})`)
    const frog = frogAt(s, now), ducks = ducksAt(s, now)
    if (frog && this.#sees(frog, 4)) all.push(`frog (${where(frog.x, frog.z)}, it sits)`)
    if (ducks[0] && this.#sees(ducks[0], 9)) all.push(`duck (${where(ducks[0].x, ducks[0].z)}, it swims)`)
    if (hogletsAt(s, now).length && far(hogletsAt(s, now)[0]!, me) < 6) all.push('three young hedgehogs (behind the old one)')
    for (const n of this.d.nests) if (n.seen && far(n, me) < 7) all.push(`nest of the magpie (${where(n.x, n.z)}, high in the tree)`)
    return all
  }
  /** Is this a word for one of them? */
  kind(target: string): Walker | 'frog' | 'duck' | 'swallow' | 'bat' | undefined {
    const t = target.toLowerCase().trim().replace(/^(the|a|an|my) /, '')
    for (const k of WALKERS) { const own = this.d.all[k]?.name?.toLowerCase(); if (t === k || (own && (t === own || t === `${own} the ${k}`))) return k }
    return t === 'mice' ? 'mouse' : (['frog', 'duck', 'swallow', 'bat'] as const).find(k => t === k || t === `${k}s`)
  }
  static nest(target: string) { return /^(the |a )?((magpie('s)?|big|bird('s)?|birds'?) )?nest( (of|in|with) .*)?$/i.test(target.trim()) }
  #nestFor(target: string): Nest | undefined { return Beasts.nest(target) ? this.d.nests.filter(n => n.seen).sort((a, b) => far(a, this.#s) - far(b, this.#s))[0] : undefined }
  find(target: string): { name: string; at: Pt; stand: Pt; kind?: Walker } | null {
    const s = this.#s, now = this.#now, nest = this.#nestFor(target)
    if (nest) return { name: 'the nest of the magpie', at: [nest.x, nest.z], stand: underNest(nest) }
    const kind = this.kind(target), to = (x: number, z: number, gap: number): Pt => { const l = Math.hypot(s.x - x, s.z - z) || 1, k = Math.min(gap, l) / l; return [x + (s.x - x) * k, z + (s.z - z) * k] }
    if (kind === 'frog' || kind === 'duck') { const p = kind === 'frog' ? frogAt(s, now) : ducksAt(s, now)[0]; return p && this.#sees(p, 16) ? { name: `the ${kind}`, at: [p.x, p.z], stand: to(p.x, p.z, kind === 'frog' ? 0.9 : 4) } : null }
    if (!kind || kind === 'swallow' || kind === 'bat') return null
    const b = this.d.all[kind], at = b && this.#at(b)
    if (!b || !at || at.does === 'away' || at.does === 'fly' || !this.#sees(at, 20)) return null
    return { name: calledBeast(kind, b), at: [at.x, at.z], stand: b.job === 'home' && kind === 'magpie' ? underNest(this.#nest!) : to(at.x, at.z, kind === 'fox' ? 3.4 : 0.9), kind }
  }
  /** What he sees when he looks closely. undefined: it is none of them. */
  look(target: string): { text: string; at: Pt } | undefined {
    const s = this.#s, nest = this.#nestFor(target), kind = this.kind(target), f = this.find(target), now = this.#now
    if (nest) {
      if (far(nest, s) > 14) return { at: [nest.x, nest.z], text: 'The nest is too far away to see it well.' }
      const b = this.d.all.magpie, there = b && nest === this.#nest && b.job === 'home' && this.#at(b).does !== 'fly'
      return { at: [nest.x, nest.z], text: `It is a large ball of sticks with a roof of thin twigs. It lies where the tree parts, higher than your paws reach from the ground.${nest.has.length ? ' Something in it shines.' : ''}${there ? ` ${big(calledBeast('magpie', b))} sits at its edge.` : ' Nobody is in it now.'}` }
    }
    if (kind === 'swallow' && swallowAt(s, now)) return { at: [s.x, s.z], text: 'It has a dark blue back and a tail like two thin points. It never sits still for long.' }
    if (kind === 'bat' && batAt(s, now)) return { at: [s.x, s.z], text: 'It is too fast. You see only two thin wings against the sky.' }
    if (!f) return
    if (kind === 'frog') return { at: f.at, text: 'It is green and wet, with golden eyes. It fits into your paw.' }
    if (kind === 'duck') return { at: f.at, text: ducksAt(s, now).length > 1 ? 'She is brown with a blue mark on the wing. The small ones stay close behind her.' : 'It is brown with a blue mark on the wing. The water runs off its back in drops.' }
    const b = this.d.all[f.kind!]!, i = b.mouth && f.kind === 'magpie' ? this.#held?.name : b.mouth && stuff(b.mouth) ? oneOf(b.mouth) : ''
    const own = { bold: ' It comes nearer than others would.', shy: ' At each small sound it lifts its head.', greedy: ' All the time it looks for something to eat or to take.' }[b.nature]
    const how = b.trust < 25 ? (grows('learns') ? earlyWords(b.trust, !GOES.has(this.#at(b).does) && !['walk', 'sleep'].includes(this.#at(b).does)) : 'It watches you and keeps away.') : b.trust < 50 ? 'It looks at you often, and goes on with what it does.' : b.trust < 75 ? 'It lets you look, and stays calm.' : f.kind === 'fox' ? 'It knows you. It lies down when you sit still.' : 'It knows you. It does not go away when you move.'
    return { at: f.at, text: `It has ${LOOKS[f.kind!].replace(/^a black and white bird with /, 'black and white feathers and ')}.${i ? ` It carries ${an(i)}.` : ''}${greyOf(b, s, now) > 0.4 ? kind === 'magpie' ? ' It is old and thin.' : ' There is grey round its mouth.' : ''}${own} ${how}` }
  }
  /** Gives it a name. undefined: it is none of them. */
  nameIt(target: string, name: string, said = name): string | undefined {
    const kind = this.kind(target)
    if (!kind) return
    if (kind === 'frog' || kind === 'duck' || kind === 'swallow' || kind === 'bat') return `You cannot tell one ${kind} from another.`
    const b = this.d.all[kind]
    if (!b?.met) return `You have not seen a ${kind} yet.`
    if (!name || this.kind(name) || Beasts.nest(name)) return `"${said.slice(0, 40)}" cannot be its name.`
    b.name = name
    this.#changed(`Named the ${kind} ${name}`)
    return `The ${kind} is ${name} now.`
  }
  /** He puts food down for it. piece: takes one from what he has, and lays it into his state. */
  offer(target: string, piece: () => Item | null): string | undefined {
    const s = this.#s, kind = this.kind(target)
    if (!kind || kind === 'swallow' || kind === 'bat') return
    const f = this.find(target)
    if (!f) return `You do not see ${calledBeast(kind as Walker, this.d.all[kind as Walker] ?? { name: null } as Beast)} now.`
    const away = Math.hypot(f.at[0] - s.x, f.at[1] - s.z)
    if (away > (kind === 'fox' ? 16 : kind === 'duck' ? 12 : 9)) return `${big(f.name)} is too far away.`
    if (kind === 'magpie' && this.d.all.magpie!.job === 'home') return `${big(f.name)} sits high in its tree. The food does not get there.`
    const i = piece()
    if (!i) return 'You have no food, and there is none within reach.'
    if (s.holding === i.id) s.holding = null
    if (kind === 'frog' || kind === 'duck') { s.items = s.items.filter(o => o !== i); this.#changed(`Gave food to the ${kind}`); return kind === 'duck' ? 'You threw small bits of food into the water. The duck swims there and takes them one by one.' : 'You put the food in front of the frog. It does not look at it. It looks at a fly.' }
    const b = this.d.all[kind]!, a = Math.atan2(f.at[0] - s.x, f.at[1] - s.z), l = Math.min(kind === 'fox' ? 1.2 : 0.7, away / 2), at = this.#at(b)
    Object.assign(i, { x: s.x + Math.sin(a) * l, z: s.z + Math.cos(a) * l, came: this.#now })
    b.goal = i.id
    this.#changed(`Put food on the grass for ${f.name}`)
    // One that does not know him waits until he is further away: then it comes for the food, or not at all.
    const gap = Math.min(0.3, away / 2), to: Pt = [i.x + Math.sin(a) * gap, i.z + Math.cos(a) * gap], brave = b.trust > 20 || b.nature !== 'shy' || this.#dice() < 0.4
    const there = kind === 'magpie' && far(at, i) > 2 ? (this.#fly(b, to, height(...to), 'peck', 3500, 'food'), true) : this.#go(b, to, 'eat', kind === 'fox' ? 2500 : 9000, 'food')
    if (!there || !brave) { this.#stand(b, 'look', 20_000, s); b.job = brave ? 'food' : 'visit' }
    return `You put the food on the grass. ${big(f.name)} looks at it.`
  }
  /** He climbs up to a nest, or shakes its tree, or digs where the squirrel dug. undefined: his words mean something else. */
  tries(action: string, words: string): string | undefined {
    const s = this.#s, d = this.d, act = action.toLowerCase(), all = `${act} ${words.toLowerCase()}`, meant = /\b(nest|tree|magpie)\b/.test(all) && !MAKES.test(act), climbs = /^(climb|reach|go up)\b/.test(act) || (meant && /\b(climb|reach|go up)\b/.test(all)), shakes = /^(shake|rattle)\b/.test(act) || (meant && /\b(shake|rattle)\b/.test(all)) || (/^(hit|push|pull|kick|poke)/.test(act) && /\bnest\b/.test(all))
    if (/^dig/.test(act) && /\b(nuts?|squirrel|hole)\b/.test(all)) {
      const o = d.dug.find(o => far(o, s) < 1.6)
      if (!o) return
      d.dug = d.dug.filter(p => p !== o)
      s.heaps = [...s.heaps, { id: `h${++s.made}`, x: o.x, z: o.z, has: { nuts: { n: o.n, old: 0.1, wet: 0.1 } } }]
      this.#does('dig', 0.15, 'Dug up the nuts of the squirrel')
      return 'The earth is loose, and it comes away with your paws. Some nuts lie under it.'
    }
    if (!climbs && !shakes) return
    const n = d.nests.find(n => { const t = treeOfNest(n); return t && far(t, s) < t.trunk + 2.2 })
    if (!n) return /\bnest\b/.test(all) ? 'There is no nest within reach.' : undefined
    if (s.body.health < 45 || s.body.sick) return 'You hold on to the trunk, and your legs shake. You have no strength for it now.'
    n.seen = true
    const b = d.all.magpie, there = b && n === this.#nest && b.job === 'home', day = yearDay(this.#now, s), young = there && day > 8 && day < 17, fell: Item[] = []
    if (b && n === this.#nest) { b.bad++; this.#trust(b, -8); if (b.job !== 'carry' && !young) this.d.gift = Math.max(d.gift, this.#now + 3 * DAY) }
    n.has = n.has.filter(i => { if (!climbs && this.#dice() < 0.45) return true; fell.push(i); return false })
    const foot = underNest(n)
    fell.forEach((i, k) => { const a = k * 2.4, x = foot[0] + Math.sin(a) * 0.3 * (1 + k * 0.15), z = foot[1] + Math.cos(a) * 0.3 * (1 + k * 0.15), [px, pz] = this.#free([x, z]) ?? foot; s.items = [...s.items, { ...i, x: r2(px), z: r2(pz), came: this.#now }] })
    this.#does(climbs ? 'lean' : 'hit', climbs ? 0.4 : 0.15, climbs ? 'Climbed up to the nest in the tree' : 'Shook the tree with the nest in it')
    const cry = there ? ` ${big(calledBeast('magpie', b))} flies up and cries over your head.` : '', names = list(fell.map(i => `${i.mine ? 'the' : an(i.name).split(' ')[0]} ${i.name}`))
    if (there) { this.#fly(b, [n.x + 5, n.z + 4], n.y + 4, 'sit', 40_000, 'visit') }
    if (climbs) return `You climb up to the nest and look in. ${young ? 'Young birds without feathers lie in it and open their beaks. ' : ''}${fell.length ? `${big(names)} ${fell.length > 1 ? 'lie' : 'lies'} on the dry grass and earth in it. You push ${fell.length > 1 ? 'them' : 'it'} over the edge, and ${fell.length > 1 ? 'they fall' : 'it falls'} to the foot of the tree.` : 'There is only dry grass and earth in it.'} Then you climb down again.${cry}`
    return fell.length ? `The tree shakes, and dry twigs come down. ${big(names)} ${fell.length > 1 ? 'fall' : 'falls'} out of the nest and ${fell.length > 1 ? 'lie' : 'lies'} at the foot of the tree.${n.has.length ? ' Something in the nest still shines.' : ''}${cry}` : `The tree shakes, and dry twigs come down. The nest stays where it is.${n.has.length ? ' Something in it still shines.' : ''}${cry}`
  }
  #does(act: 'lean' | 'hit' | 'dig', hours: number, event: string) { const now = this.#now; this.#t.host.acts({ kind: 'try', act, start: now, until: now + hours * HOUR, then: { event } }) }
}
