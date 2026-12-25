/** What he notices about his own day: that he comes to one place again and again and nothing comes of it, that a tree has nothing yet, and how it is to sleep and to be in his home. Facts that are true at that moment, never advice. Only with his drive. */
import { join } from 'node:path'
import { DAY, dayOf, HOUR } from '../shared/clock.ts'
import { plainOf } from '../shared/craft.ts'
import type { Place, Pt } from '../shared/land.ts'
import { isBed } from '../shared/clothes.ts'
import { exposure, homeAt, partOf, placesOf, roofed, within, type Built, type Home } from '../shared/made.ts'
import { amountAt, sourcesNear, type Material } from '../shared/nature.ts'
import { degreesAt, isLight, rainAt, snowfall, wetness, wind } from '../shared/seasons.ts'
import { isDeed, isSpeech } from '../shared/speech.ts'
import { didFail, type State } from '../shared/state.ts'
import { stepOf } from '../shared/age.ts'
import { isHis } from '../shared/visible.ts'
import { ate, filledBy, fromBefore, goods, got, loose, mealSays, noMeals, trapSays, trapsNow, type Look, type Meals } from './belly.ts'
import { load, saveLater } from './keep.ts'
import { setBack } from './pause.ts'
import { howFar, outOfSeason, sideOf } from './sights.ts'

/** One place on this day. n: visits from which nothing came. open: nothing has come of this one yet. here: the kinds that he sees there. drank: he comes for the water. no: what he looked for and did not find. told: n when he was last told. gave: something came of it on this day, or it changed: then the words do not speak of the whole day. */
type Visit = { x: number; z: number; n: number; open: boolean; at: number; here: string; drank?: true; no?: string[]; told?: number; gave?: true }
type Told = { at: number; n: number }
/** feels.json in the folder of his life. An older program does not read it. meals, traps: see belly.ts. by: until when this program wrote here. When something happened later than that, another one ran, and nobody knows what he ate and saw. */
type File = { v: 1; meals?: Meals; traps?: Record<string, Look>; by?: number; day: number; circles: number; ways: number; visits: Record<string, Visit>; grows: Record<string, Told>; home: Record<string, Told> }

const MANY = 3, MORE = 4, MOST_CIRCLES = 2 // visits with nothing before he is told, so many more before he is told of the same place again, and how often in one day
const AWAY = 4, THERE = 12, OWN = 5 // metres: so far he walked, or it is no new visit. What happens so near to a place came of it. So near to his own things a place is his own
const GROWS: Material[] = ['nuts', 'berries', 'seeds']
const COLD = 11, BLOWS = 0.3, LEAKS = 0.25, DRY = 0.15 // degrees of a cold night, and how much wind and rain he feels in there
const LONG = 1.5 * HOUR, JUST = HOUR, FAR = 60, REST = 2, GOOD = 3, OFTEN = 4, SELDOM = 6 // a sleep that he feels, how long it is news, metres to his bed that he thinks of, and the days until he feels the same lack or a good home again. After so many times he is used to the lack, and more days go by
/** Nothing came of it, and it is no reason to come either. */
const NOTHING = /^(Walked |Found no way|Sat down|Stood up|Kept a thought|Said: |Lay down|Caught no fish|Tried something$|Was |Became |Got a small wound|Slept in the )/
/** He came for this, or an animal was there. The place gave him nothing, but it is no walk in a circle. */
const REASON = /^(Saw |Went behind|Relieved|Used the latrine|Fell asleep|Went to sleep|Woke up|Wrote in the diary)/
const WATER = /^(Drank water|Washed)$/
/** Who made something was not only walking about. */
const MADE = /^(Made|Built|Worked on|Mended|Cooked|Laid the|Dug|Cut (down|branches)|Burned a pot|Planted|Drew)\b/

const the = (name: string) => (/^\p{Lu}/u.test(name) ? name : `the ${name}`)
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const some = <T>(all: readonly T[], n: number): T => all[n % all.length]!
/** A thing of his in his words: "your mat of long grass", or the name that he gave it. */
export const yours = (b: Built) => (/^\p{Lu}/u.test(b.name) ? b.name : `your ${b.name.replace(/^(the|my|an?) /, '')}`)
/** Where the wind finds its way in. */
const gapOf = (h: Home) => (h.kind === 'shelter' ? 'at the open side' : (['back', 'left', 'right', 'front'] as const).some(s => partOf(h, 'wall', s)?.left !== 0) ? 'where no wall stands' : partOf(h, 'door')?.left === 0 ? 'through the gaps in the walls' : 'through the open doorway')

/** tie: he hears about what he depends on in this thought, in the place of the line about his traps. It is one of the two. quiet: a need hurts. fits: is there room for one line more in this thought? It takes the room. */
export type Felt = { tie: boolean; quiet: boolean; fits: (line: string) => boolean }

export class Feels {
  #file: string
  #f: File
  #came: { at: number; x: number; z: number; id?: string; name?: string } | undefined // where his last walk ended
  #slept: Slept | undefined
  #home: { at: number; id: string } | undefined // he has just come home
  #then: (() => void)[] = []
  /** He is told now what last filled him, so nothing else says it in this thought. */
  fed = false
  /** The keys of senses.ts that would say the same once more in this thought. */
  same: ReadonlySet<string> = new Set()
  constructor(dir: string) { this.#file = join(dir, 'feels.json'); this.#f = { v: 1, day: 0, circles: 0, ways: 0, visits: {}, grows: {}, home: {}, ...load<Partial<File>>(this.#file, {}) } }
  #set(f: Partial<File>) { this.#f = { ...this.#f, ...f }; saveLater(this.#file, this.#f) }
  #today(now: number) { if (this.#f.day !== dayOf(now)) this.#set({ day: dayOf(now), circles: 0, visits: {} }); return this.#f.visits }
  /** The clock was wrong, and his world went back with it: see pause.ts. */
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)); this.#came = this.#slept = this.#home = undefined }

  // ---- what he ate, and his traps

  /** Once at each start, with the events as they were on the disk, before the world adds any. It writes nothing: that comes with the first change. */
  opened(s: State, now: number): void {
    if (s.events.some(e => e.at > (this.#f.by ?? 0))) this.#f = { ...this.#f, meals: undefined, traps: undefined, by: Math.max(...s.events.map(e => e.at)) }
    const traps = trapsNow(this.#f.traps ?? {}, s, now)
    if (traps !== this.#f.traps && Object.keys(traps).length) this.#f = { ...this.#f, traps }
  }
  #meals(m: Meals): void { if (m !== (this.#f.meals ?? noMeals)) this.#set({ meals: m }) }
  /** What he remembers from before all this was written down. */
  before(s: State, moments: readonly { at: number; text: string }[]): void { if (!this.#f.meals) { const meals = fromBefore([...moments, ...s.events]); if (meals.last) this.#set({ meals }) } }
  /** The world has changed, so goods can have come in. */
  goods(s: State): void { if (this.#f.meals) this.#meals(goods(this.#f.meals, s)) }
  /** He takes so many of a food. trap: out of this trap. */
  got(s: State, what: string, n: number, trap?: Built): void { this.#meals(got(this.#f.meals ?? noMeals, s, what, n, trap)) }
  /** What he eats now was not with his goods. */
  loose(what: string): void { if (this.#f.meals) this.#meals(loose(this.#f.meals, what)) }
  /** His belly is full, and nobody knows from what. */
  filled(): void { this.#meals(filledBy(this.#f.meals ?? noMeals)) }
  /** gave: what it gave him. His belly has it already. */
  ate(s: State, what: string, gave: number, now: number): void { this.#meals(ate(this.#f.meals ?? noMeals, what, gave, s.body.food, now)) }
  /** His last looks into his traps, for a life that gets ties: see Ties.before(). */
  get looks(): Readonly<Record<string, Look>> { return this.#f.traps ?? {} }
  /** He sees what is in this trap. */
  looked(s: State, trap: Built, now: number): void { this.#set({ traps: { ...trapsNow(this.#f.traps ?? {}, s, now), [trap.id]: { at: now, n: 0, ...(this.#f.traps?.[trap.id]?.told && { told: this.#f.traps[trap.id]!.told }) } } }) }
  #meal(s: State, now: number): string | undefined {
    const m = this.#f.meals, says = m && mealSays(m, s, now)
    if (says) { this.fed = true; this.#then.push(() => this.#set({ meals: { ...this.#f.meals!, told: now, n: m.n + 1 } })) }
    return says
  }
  #trap(s: State, now: number): string | undefined {
    const all = trapsNow(this.#f.traps ?? {}, s, now), o = trapSays(all, s, now)
    if (all !== this.#f.traps && Object.keys(all).length) this.#set({ traps: all })
    if (o) this.#then.push(() => { const is = this.#f.traps?.[o.id]; if (is) this.#set({ traps: { ...this.#f.traps, [o.id]: { ...is, told: now, n: is.n + 1 } } }) })
    return o?.says
  }

  // ---- what happens

  /** A walk of his own will is over. place: where it brought him, when it has a name. long: metres. from: where it began. */
  walked(s: State, now: number, long: number, from: Pt, id?: string, place?: Place): void {
    const visits = this.#today(now), home = homeAt(s.built, s.x, s.z)
    this.#came = { at: now, x: s.x, z: s.z }
    if (home && long > AWAY && !within(home, ...from)) this.#home = { at: now, id: home.id }
    if (!id || !place || Math.min(...[place.at, place.stand].map(p => Math.hypot(p[0] - s.x, p[1] - s.z))) > THERE || home || placesOf(s).some(p => Math.hypot(p.at[0] - place.at[0], p.at[1] - place.at[1]) < OWN)) return
    Object.assign(this.#came, { id, name: place.name })
    const [x, z] = place.at, was = visits[id], here = [...new Set(sourcesNear(place.at, OWN).filter(o => amountAt(o, s.taken, now, s) > 0).map(o => o.what))].sort().join(), again = !was || long > AWAY || now - was.at > HOUR
    if (!again) return void this.#set({ visits: { ...visits, [id]: { ...was, at: now } } })
    this.#set({ visits: { ...visits, [id]: was && was.here === here ? { ...was, n: was.n + Number(was.open), open: true, at: now } : { x, z, n: 0, open: true, at: now, here, ...(was?.drank && { drank: true as const }), ...(was && { gave: true as const }) } } })
  }
  #near(s: State, change: (v: Visit) => Visit) {
    const { visits } = this.#f, near = Object.entries(visits).filter(([, v]) => Math.hypot(v.x - s.x, v.z - s.z) < THERE)
    if (near.length) this.#set({ visits: { ...visits, ...Object.fromEntries(near.map(([k, v]) => [k, change(v)])) } })
  }
  /** Something happened, in the words of the list of events. */
  saw(event: string, s: State): void {
    const at = s.events.at(-1)?.at ?? 0, traps = trapsNow(this.#f.traps ?? {}, s, at, event)
    this.#set({ by: Math.max(at, this.#f.by ?? 0), ...((this.#f.traps || Object.keys(traps).length) && { traps }) })
    const voice = isSpeech(event) // somebody that he meets. A butterfly or the first leaves come by themselves
    if (!voice && (NOTHING.test(event) || didFail(event) || !isHis(event))) return
    if (!voice && REASON.test(event)) return this.#near(s, v => ({ ...v, open: false }))
    if (MADE.test(event) && !voice) return void (Object.keys(this.#f.visits).length && this.#set({ visits: Object.fromEntries(Object.entries(this.#f.visits).map(([k, v]) => [k, { ...v, n: 0, open: false, gave: true as const }])) }))
    this.#near(s, v => ({ ...v, n: 0, open: false, gave: true as const, ...(WATER.test(event) && { drank: true as const }) }))
  }
  /** He looks at an animal: he is there because of it. */
  met(s: State): void { this.#near(s, v => ({ ...v, open: false })) }
  /** He wanted to take this here, and there was none. */
  sought(s: State, what: string): void { this.#near(s, v => ({ ...v, no: [...new Set([...(v.no ?? []), plainOf(what)])].slice(-2) })) }
  /** A sleep is over. bed: a whole one was under him, or one that is not done. */
  woke(s: State, from: number, to: number, bed: boolean | 'thin'): void { this.#slept = to - from < LONG ? undefined : { from, to, bed, x: s.x, z: s.z, lay: s.events.some(e => e.at > from - 6 * HOUR && isDeed(/^Lay down on the bare/, e.text)) } }

  // ---- what he is told

  /** The facts for one thought, two at most. What he can only feel now comes first, and the rest waits for the next one. says: what the world tells him already in this one. What he was told is only kept after told(). felt: only with "needs", see Felt. */
  tell(s: State, now: number, says = '', felt?: Felt): string[] {
    this.#then = []; this.same = new Set(); this.fed = false
    this.#today(now)
    if (felt) { // when it hurts, only what is about his food is said
      const out: string[] = [], most = felt.tie ? 1 : 2
      if (!felt.quiet) for (const more of [() => this.#circle(s, now) ?? this.#notYet(s, now, says), () => this.#feels(s, now, says, true)]) { const t = out.length < most && more(); if (t) out.push(t) }
      const n = this.#then.length, meal = out.length < most ? this.#meal(s, now) : undefined
      if (meal && felt.fits(meal)) out.push(meal); else if (meal) { this.#then.length = n; this.fed = false }
      return out
    }
    const out = [this.#circle(s, now) ?? this.#notYet(s, now, says), this.#feels(s, now, says)].filter(t => t !== undefined)
    for (const more of [() => this.#meal(s, now), () => this.#trap(s, now)]) { const t = out.length < 2 && more(); if (t) out.push(t) }
    return out
  }
  told(): void { for (const f of this.#then.splice(0)) f(); this.same = new Set(); this.fed = false }

  #circle(s: State, now: number): string | undefined {
    const f = this.#f, id = this.#came?.id, v = id === undefined ? undefined : f.visits[id], place = v && Math.hypot(v.x - s.x, v.z - s.z)
    if (!v || !v.open || v.drank || place! > THERE || f.circles >= MOST_CIRCLES || v.n < (v.told === undefined ? MANY : v.told + MORE)) return
    const it = the(this.#came!.name!), no = v.gave ? undefined : v.no?.join(' or '), n = f.ways, why = place! < THERE / 2 ? GROWS.filter(k => !v.no || v.no.includes(plainOf(k))).map(k => ({ k, says: outOfSeason(s, now, k, OWN, [v.x, v.z], f.grows[k]?.n) })).find(o => o.says) : undefined
    this.#then.push(() => {
      const is = this.#f.visits[id!]
      this.#set({ circles: this.#f.circles + 1, ways: n + 1, ...(is && { visits: { ...this.#f.visits, [id!]: { ...is, told: v.n } } }) })
      if (why) this.#grew(why.k, now)
    })
    return `${no ? some([`You have been at ${it} many times today, and you found no ${no} there.`, `You came to ${it} again and again today. You looked for ${no}, and there were none.`, `${big(it)} once more. Your paws found no ${no} here today.`, `Today your feet brought you to ${it} again and again, and you found no ${no}.`], n)
      : some(v.gave ? [`You have been at ${it} many times today. It is as it was when you last came.`, `Today your feet brought you to ${it} again and again. You see there what you saw before.`] : [`You have been at ${it} many times today. It is as it was.`, `You came to ${it} again and again today, and nothing there was new.`, `${big(it)} once more. Nothing here is new since you first came today.`, `Today your feet brought you to ${it} again and again. You see there what you saw before.`], n)}${why ? ` ${why.says}` : ''}`
  }
  #grew(k: string, now: number) { this.#set({ grows: { ...this.#f.grows, [k]: { at: now, n: (this.#f.grows[k]?.n ?? 0) + 1 } } }) }

  /** He comes to a tree or a bush before its time, or after it, and sees that nothing hangs there. Once in a day for each kind, and after some days not each day. */
  #notYet(s: State, now: number, says: string): string | undefined {
    const c = this.#came
    if (!c || now - c.at > JUST || Math.hypot(c.x - s.x, c.z - s.z) > 2.5 || !isLight(now, s)) return
    for (const k of ['nuts', 'berries'] as const) {
      const was = this.#f.grows[k], t = (was && dayOf(now) - dayOf(was.at) < (was.n < 3 ? 1 : 3)) || says.includes(k) ? undefined : outOfSeason(s, now, k, OWN, [s.x, s.z], was?.n)
      if (t) { this.#then.push(() => this.#grew(k, now)); return t }
    }
  }

  /** One thing about how he slept or how it is in his home, once in a day. What lacks comes first, and each of it only after some days again. body: with "needs" his body itself says what lay under him and where his bed is, see nights.ts. */
  #feels(s: State, now: number, says: string, body = false): string | undefined {
    const last = this.#f.home, days = (at = -Infinity) => dayOf(now) - dayOf(at), e = exposure(s.built, s.x, s.z), home = e.home && roofed(e.home) ? e.home : undefined
    const slept = this.#slept && now - this.#slept.to < JUST && Math.hypot(this.#slept.x - s.x, this.#slept.z - s.z) < 1 ? this.#slept : undefined, back = home && this.#home?.id === home.id && now - this.#home.at < JUST
    if ((!slept && !back) || s.died || Object.values(last).some(t => days(t.at) < 1)) return
    const lacks = this.#lacks(s, now, says, home, slept).filter(o => !body || (o.key !== 'ground' && o.key !== 'bed')), good = lacks.length || !home ? undefined : this.#good(s, now, says, home, body && slept ? { ...slept, bed: false } : slept)
    const it = lacks.filter(o => days(last[o.key]?.at) >= ((last[o.key]?.n ?? 0) < OFTEN ? REST : SELDOM)).sort((a, b) => (last[a.key]?.at ?? 0) - (last[b.key]?.at ?? 0))[0] ?? (good && days(last.good?.at) >= GOOD ? good : undefined)
    if (!it) return
    const n = last[it.key]?.n ?? 0
    this.same = new Set(it.same)
    this.#then.push(() => this.#set({ home: { ...this.#f.home, [it.key]: { at: now, n: n + 1 } } }))
    return some(it.say, n)
  }
  #lacks(s: State, now: number, says: string, home: Home | undefined, slept: Slept | undefined): Fact[] {
    const out: Fact[] = [], e = exposure(s.built, s.x, s.z), under = e.floor ? 'floor' : 'ground', night = slept ? hours(slept.from, slept.to) : [], add = (key: string, say: string[], ...same: string[]) => out.push({ key, say, same })
    if (slept && !slept.bed && !slept.lay && !e.floor && Math.min(...night.map(t => degreesAt(t, s))) < COLD && !/\b(ground|floor)\b/.test(says)) add('ground', ['The ground under you was cold and hard.', 'You slept on the bare ground, and your legs are stiff from it.', 'The cold of the ground came up into your side while you slept.', 'Only the hard ground was under you, and you turned from one side to the other.'], 'hard ground')
    if (!home) return out
    const bare = slept ? !slept.bed && !slept.lay : /^Fell asleep/.test(s.events.findLast(o => isDeed(/^(Went to sleep|Fell asleep)/, o.text))?.text ?? ''), far = (b: Built) => Math.hypot(b.x - home.x, b.z - home.z)
    const bed = bare && !s.built.some(b => isBed(b) && within(home, b.x, b.z, 0.5)) ? s.built.filter(b => isBed(b) && far(b) < FAR && !homeAt(s.built, b.x, b.z)).sort((a, b) => far(a) - far(b))[0] : undefined
    if (bed) {
      const name = yours(bed), lies = bed.what === 'bed' ? 'stands' : 'lies', d = far(bed), wet = rainAt(now, s) > 0.1 && exposure(s.built, bed.x, bed.z).rain > 0.5
      add('bed', [...(wet ? [`The rain falls on ${name}. It ${lies} outside.`] : []), `${big(name)} ${lies} outside, ${d < 12 ? howFar(d) : 'some way off'}.`, `Here is only the ${under} to lie on. ${big(name)} ${lies} outside.`, `${big(name)} is not in here. It ${lies} outside, ${sideOf(s, bed.x, bed.z)}.`])
    }
    const gap = gapOf(home), since = HOUR + Math.max(...home.parts.filter(p => p.what === 'cover' || p.what === 'roof').flatMap(p => [p.at, ...s.events.filter(o => isDeed(/^(Built|Worked on|Mended) /, o.text) && o.text.includes(p.name)).map(o => o.at)])), // rain from before the roof did not come through it
       blew = night.some(t => wind(t, s) * e.wind > BLOWS && degreesAt(t, s) < COLD + 3)
    if (blew) add('wind', [`The wind came in ${gap} while you slept.`, `Cold air moved over you in your sleep. It came in ${gap}.`, `In your sleep you felt the wind. It found its way in ${gap}.`])
    else if (wind(now, s) * e.wind > BLOWS && degreesAt(now, s) < COLD + 3) add('wind', [`The wind comes in ${gap}.`, `Your fur moves in the wind, in here too. It comes in ${gap}.`])
    if (e.rain > LEAKS && !/\b(rain|snow)\b/i.test(says)) {
      if (snowfall(now, s) > 0.1) add('rain', ['Snow comes in through the roof.', 'Some of the snow finds its way through the roof, and it lies in here too.'])
      else if (rainAt(now, s) > 0.2) add('rain', [`The rain comes in through the roof, and the ${under} in here is wet.`, `Drops fall through the roof, and they make small dark spots on the ${under}.`], 'drip on the neck')
      else if (hours(now - 3 * HOUR, now).some(t => t > since && wetness(t, s) * e.rain > 0.15)) add('rain', [`The ${under} in here is still wet. The rain came through the roof.`, `There are wet spots on the ${under} in here, where the rain came through the roof.`])
    }
    return out
  }
  /** Nothing lacks: then a good home feels good, now and then. */
  #good(s: State, now: number, says: string, home: Home, slept: Slept | undefined): Fact | undefined {
    const e = exposure(s.built, s.x, s.z), b = s.body, night = slept ? hours(slept.from, slept.to) : []
    if (stepOf(s) !== 'well' || b.sick || b.wet > 0.2 || b.warm < 45 || /\b(cold|rain|snow)\b/i.test(says)) return
    const say = (say: string[], ...same: string[]): Fact => ({ key: 'good', say, same })
    if (e.rain < DRY && rainAt(now, s) > 0.2) return say(['It is dry in here, and the rain runs down outside.', 'The rain falls all round your home, and you are dry in the middle of it.', `Outside the rain goes on, and in here the ${e.floor ? 'floor' : 'ground'} is dry.`], 'dry under a roof', 'rain on the roof')
    if (e.rain < DRY && night.some(t => rainAt(t, s) > 0.3)) return say(['It rained while you slept, and your fur is dry.', 'You slept through the rain of the night, and it stayed outside.'])
    if (home.kind === 'house' && e.wind < 0.25 && wind(now, s) > 0.45) return say(['Outside the wind pulls at the trees, and in here the air is still.', 'The walls hold the wind back. You hear it, and you do not feel it.'])
    if (slept?.bed === true && b.warm > 55 && night.some(t => degreesAt(t, s) < COLD)) return say(['You lay soft, and the cold of the ground did not come to you.', 'The night was cold, and you are warm.', 'You lay soft all through the night, and nothing hurts.'], 'warm bed')
  }
}
/** lay: he lay down without his bed in that evening, and heard then where it is. */
type Slept = { from: number; to: number; bed: boolean | 'thin'; x: number; z: number; lay: boolean }
type Fact = { key: string; say: string[]; same: string[] }
/** Each hour from here to there. */
const hours = (from: number, to: number) => Array.from({ length: Math.max(1, Math.ceil((to - from) / HOUR)) }, (_, i) => from + i * HOUR)
