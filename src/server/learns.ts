/** Keeps what his tongue told him, which animal he saw eat what, and which question came to its end: learns.json in the folder of his life. Only with "learns". */
import { join } from 'node:path'
import { animalSpots, BIRDS } from '../shared/animals.ts'
import { dayNumber } from '../shared/clock.ts'
import { plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { isOpen, textOf } from '../shared/finds.ts'
import { waterNear, type Pt } from '../shared/land.ts'
import { fishSeen, SEEN, tongueOf, type Tongue } from '../shared/learns.ts'
import type { Kind } from '../shared/matter.ts'
import { amountAt, inSeason, sourcesNear, type Material } from '../shared/nature.ts'
import { smallFish } from '../shared/play.ts'
import { isLight, mist, rainAt } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

export type LearnsFile = { v: 1; tongue: Record<string, Tongue>; ate: Record<string, string>; asked: Record<string, { n: number; day: number }>; ended: string[]; animals: { id: string; at: number }[] } // animals: what an animal took of what grows, and when. It stands here and not in the save, so that an older program can read his life
/** So many kinds that his tongue knows, and so many that he saw an animal eat. */
export const MOST_KINDS = 80
/** So many questions that are open, and so many that came to an end. The oldest go first. */
export const MOST_ASKED = 200
/** So many takes of animals. What they took grows again before so many more are there. */
export const MOST_TAKES = 60
const THIRD = 3 // so often on one day the same answer comes, and then the world says that there is no more to it
const HURTS = 0.5, STAYS_OVER = 60 // a crumb of what has more risk than this costs him a little health, and never brings him under so much
const PAWS = 1.3, BANK = 2.5, NEAR = 3 // metres: what he reaches, the water that he stands at, and what he sees well
const OLD = 0.7 // as in Trying.eat(): from here on it does not smell fresh

const isAre = (what: string) => (/[^s]s$/.test(what) ? 'are' : 'is'), an = (t: string) => (/^[aeiou]/.test(t) ? 'an ' : 'a ') + t, big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const hash = (t: string) => { let h = 7; for (const c of t) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0; return (h >>> 0).toString(36) }
/** The last so many of them. */
const last = <T>(r: Record<string, T>, most: number): Record<string, T> => { const all = Object.entries(r); return all.length > most ? Object.fromEntries(all.slice(-most)) : r }
/** Where he is, or where the walk ends that he is on. */
const placeOf = (s: State): Pt => (s.activity.kind === 'walk' ? s.activity.path.at(-1)! : [s.x, s.z])

// ---- the ends of his questions

/** act: "look", "gather", "walk to", or his own word for a try. of: the thing in his words. says: the answer that he got. others: an animal took this one, and not he. */
export type Asks = { act: string; of: string; says: string; s: State; now: number; others?: (id: string, at: number) => boolean }
/** Each row: which question it is, and the last thing that the world can say to it. undefined: this is not the question, or the sentence would not be true. */
export const ENDS: Record<string, (o: Asks) => string | undefined> = {
  /** A cone that lies there open has lost its seeds. One that fell from a pine is closed, and has them. */
  'an open cone': ({ of, s }) => {
    if (!/\bcones?\b/i.test(of)) return
    const [x, z] = placeOf(s), cone = s.items.filter(i => i.id === s.holding || Math.hypot(i.x - x, i.z - z) < NEAR).filter(i => /^cone/.test(i.id)).sort((a, b) => Number(b.id === s.holding) - Number(a.id === s.holding) || Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]
    return cone && isOpen(cone.id) ? 'The scales of the cone stand open. There are no seeds between them.' : undefined
  },
  /** The look of a stuff is one fixed text for each kind, and of food his nose is in it too. */
  'the look of a stuff': ({ act, of, says }) => {
    const what = act === 'look' ? stuffIn(of) : undefined
    return what && says.startsWith(`${big(ownLook(what))}.`) ? `Your eyes ${stuff(what).food ? 'and your nose ' : ''}have told you all that they can about the ${plainOf(what)}.` : undefined
  },
  /** A small thing of the land has one text for ever. */
  'the look of a find': ({ act, of, says, s }) => (act === 'look' && s.items.some(i => i.name === of && says === textOf(i.id)) ? `Your eyes have told you all that they can about the ${of}.` : undefined),
  /** A small bird has one text for its kind, and no trust that grows. */
  'the look of a bird': ({ act, of, says }) => (act === 'look' && (of === 'bird' || (BIRDS as readonly string[]).includes(of)) && /^A (small|tiny|black) .*\b(breast|beak|bird)\.$/.test(same(says)) ? `Your eyes have told you all that they can about the ${of}.` : undefined),
  /** He took it here himself, and it is still growing. In the cold time the season is the reason, and not he. */
  'he took it here': ({ act, of, says, s, now, others }) => {
    const what = (act === 'gather' || act === 'pick up') && /^There (is|are) no /.test(says) ? stuffIn(of) as Material | undefined : undefined
    if (!what || what === 'fish') return
    const here = sourcesNear([s.x, s.z], PAWS).filter(o => o.what === what), his = here.find(o => { const t = s.taken[o.id]; return t && !others?.(o.id, t.at) })
    if (!his || here.some(o => amountAt(o, s.taken, now, s) >= 1) || inSeason(what, now, s) <= 0 || amountAt(his, {}, now, s) < 1) return
    return what === 'grass' ? 'The long grass here is short where you took it. It grows again.' : `You took the ${plainOf(what)} here, and ${isAre(plainOf(what)) === 'are' ? 'no new ones have' : 'no more of it has'} come yet.`
  },
  /** Only what is tied or woven in holds on sticks that lean. */
  'it slides down': ({ says }) => { const on = /(?:^|\. )It slides down from the ([\w ]+)\./.exec(says)?.[1]; return on && `What only lies on the ${on} slides down to the ground.` },
  /** What stands there as a whole, and is not carried. */
  'it stays where it is': ({ act, says, s }) => {
    const name = act === 'pick up' ? /^The (.+) stays where it is\. You cannot carry it\.$/.exec(says)?.[1] : undefined
    return name && s.built.some(b => b.what !== 'mailbox' && !b.held && Math.hypot(b.x - s.x, b.z - s.z) < 9) && name !== 'mailbox' ? `The ${name} ${isAre(name) === 'are' ? 'do' : 'does'} not come away in one piece.` : undefined
  },
  /** The fine stuff is wet, from the rain, the ground or the water. The answer comes only from spark() in craft.ts, below its limit. */
  'damp tinder': ({ says }) => (/It smokes a little\. Then the smoke goes away, because all of it is damp\./.test(says) ? 'The fine stuff is cold and damp between your fingers.' : undefined),
}
const ownLook = (what: string) => { const { one } = stuff(what); return one.startsWith('fish') ? 'a fish' : an(one) } // as in Trying.look()
/** What changes in an answer although it is the same one: what lies further away, and what a bird does just now. */
const same = (says: string) => says.replace(/ (Thin dead branches|The nearest that you have seen|You once laid|You hold|You still hold|What it picks) .*$/, '')

// ---- a crumb

/** A small part of something, or a tongue on it. "A bite of it" alone is a meal. */
const SMALL = /\b(crumbs?|nibbles?|licks?|(small|tiny|little|smallest|tiniest) (bit|bite|piece|part|taste|corner|edge)s?)\b/i, TONGUE = /^(taste|lick|nibble|bite)\b(?! (of|from)\b)/i
const salty = (what: string) => ((stuff(what) as Kind).salt ?? 0) >= 0.3
const TELLS: Record<Tongue, (what: string) => string> = {
  mild: what => { const s = stuff(what); return !s.food ? (salty(what) ? 'It is salty on your tongue. It is no food.' : 'It has almost no taste on your tongue. It is no food.') : `The crumb is mild on your tongue${s.drink ? ', and a little sweet' : ''}. Nothing burns.` },
  bitter: () => 'The crumb is a little bitter on your tongue.', // what is cooked or dried is seldom bad, so it does not frighten him away
  burns: what => `${stuff(what).food ? 'The crumb' : 'It'} burns on your tongue, and you spit it out.`,
  sour: () => 'The crumb is cold and a little sour on your tongue.',
}
const WAS: Record<Tongue, string> = { mild: 'was mild on your tongue', bitter: 'was a little bitter', burns: 'burned on your tongue', sour: 'was a little sour' }
const FISH = ['', 'One fish stands', 'Two fish stand', 'Three fish stand', 'Four fish stand']

export class Learns implements Part {
  readonly name = 'learns' as const
  #b: Body
  #file: string
  #f: LearnsFile
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'learns.json'); this.#f = { v: 1, tongue: {}, ate: {}, asked: {}, ended: [], animals: [], ...loadPart<LearnsFile>(this.#file) } }
  get file(): LearnsFile { return this.#f }

  /** A crumb, a lick, a nibble, a small bite of this thing. It costs nothing of it. reach: what of it he can reach, by the same rule as a meal, and how old it is: 1 is bad. undefined: the words do not say so, or it is not here. */
  crumb(words: string, reach: (what: string) => { what: string; old: number } | undefined): string | undefined {
    const verb = TONGUE.exec(words.trim())?.[1]?.toLowerCase(), of = verb || SMALL.test(words) ? stuffIn(words) : undefined, here = of ? reach(of) : undefined, what = here?.what
    if (!here || !what || (verb === 'bite' && !stuff(what).food)) return // with his teeth he also works on a stick
    const s = this.#b.state, now = this.#b.now(), fresh = here.old <= OLD || !stuff(what).food, tongue = fresh ? tongueOf(what) : 'sour'
    if (tongue === 'burns') { s.body.calm = Math.max(0, s.body.calm - 4); this.#hurts(what, now) }
    if (fresh) { const { [what]: _, ...rest } = this.#f.tongue; this.#set({ tongue: last({ ...rest, [what]: tongue }, MOST_KINDS) }) }
    this.#b.start({ kind: 'try', act: 'press', then: { event: `Tasted ${plainOf(what)}` }, start: now, until: now + 8000 })
    return fresh ? TELLS[tongue](what) : 'The crumb is sour on your tongue. It is not fresh.'
  }
  /** He wants only a crumb, and nothing of it is here: then the answer is about the thing itself. */
  whole(words: string): string | undefined { const what = SMALL.test(words) ? stuffIn(words) : undefined; return what && plainOf(what) }
  #hurts(what: string, now: number) {
    const { body } = this.#b.state, day = this.#day(now)
    if ((stuff(what).risk ?? 0) <= HURTS || body.health <= STAYS_OVER || this.#f.asked[HURT]?.day === day) return
    body.health = Math.max(STAYS_OVER, body.health - 2)
    this.#count(HURT, 1, day)
  }

  #day(now: number) { return dayNumber(this.#b.state.born, now) }
  #count(key: string, n: number, day: number) { const { [key]: _, ...rest } = this.#f.asked; this.#set({ asked: last({ ...rest, [key]: { n, day } }, MOST_ASKED) }) }
  /** He got this answer to this act on this thing. On the third time on one day: the closing fact for it, once on that day. A question that came to its end before gets it at the first time of a later day. Else undefined. */
  asked(act: string, of: string, says: string, now: number): string | undefined {
    const o: Asks = { act: act.toLowerCase().replaceAll('_', ' '), of: of.toLowerCase().replace(/\s*\(.*$/, '').trim(), says, s: this.#b.state, now, others: (id, at) => this.others(id, at) }
    let row = '', end: string | undefined
    for (const k in ENDS) if ((end = ENDS[k]!(o))) { row = k; break }
    if (!end || says.includes(end)) return // what has no end is not counted
    const key = `${o.act} ${row} ${hash(`${o.of} ${same(says)}`)}`, day = this.#day(now), had = Object.hasOwn(this.#f.asked, key) ? this.#f.asked[key] : undefined, n = had?.day === day ? had.n + 1 : 1, over = this.#f.ended.includes(key)
    this.#count(key, n, day)
    if (n !== (over ? 1 : THIRD)) return
    if (!over) this.#set({ ended: [...this.#f.ended, key].slice(-MOST_ASKED) })
    return end
  }

  /** An animal ate this, and he could see it (within its SIGHT and awake). */
  sawEat(animal: string, what: string, _now: number): void {
    if (!stuff(what)?.food || this.#f.ate[what] === animal) return
    const { [what]: _, ...rest } = this.#f.ate
    this.#set({ ate: last({ ...rest, [what]: animal }, MOST_KINDS) })
  }
  /** An animal takes this one now. It is asked before the take stands in his world. */
  took(id: string, at: number): void { this.#set({ animals: [...this.#f.animals.filter(o => o.id !== id), { id, at }].slice(-MOST_TAKES) }) }
  /** An animal took this one, and not he. at: the time that stands in state.taken. When he took from it later, or his world went back, the time is another one. */
  others(id: string, at: number): boolean { return this.#f.animals.some(o => o.id === id && o.at === at) }
  /** What he knows of this from his tongue and from the animals, at the end of a close look at it. says: what he sees. undefined: nothing, or he does not see it from near. */
  recalls(of: string, says: string): string | undefined {
    const what = stuffIn(of), { tongue, ate } = this.#f
    if (!what || !says.startsWith(`${big(ownLook(what))}.`)) return
    return [tongue[what] && (stuff(what).food ? `A crumb of it ${WAS[tongue[what]]}.` : tongue[what] === 'mild' ? salty(what) ? 'It was salty on your tongue.' : 'It had almost no taste on your tongue.' : `It ${WAS[tongue[what]]}.`), ate[what] && `You once saw ${an(ate[what])} eat ${plainOf(what)}.`].filter(Boolean).join(' ') || undefined
  }

  /** Can he see into the water that he stands at? */
  #looksIn(s: State, now: number) { return !!waterNear(s.x, s.z, BANK) && isLight(now, s) && rainAt(now, s) === 0 && mist(now, s) < 0.6 }
  #fish(s: State, now: number): string | undefined {
    const { n, where } = fishSeen(s, s.x, s.z, now)
    return n ? `${FISH[n] ?? 'Many fish stand'} still in the water ${where === 'here' ? 'not far from you' : `a little way ${where === 'upstream' ? 'up' : 'down'} the stream`}.` : undefined
  }
  /** What he sees in the water when he looks at it from the bank. undefined: dark, rain, too far, or he cannot be sure. */
  water(s: State, now: number): string | undefined {
    if (!this.#looksIn(s, now)) return
    const near = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z) < SEEN, w = animalSpots().water // the fish that play there are in no place where he can catch them
    const text = this.#fish(s, now)
    if (text) this.#b.grown?.said?.heard(this, [IN_WATER], now) // his look says it already, so it does not come a second time
    // Fish that he does not see still come into a trap, and small ones swim behind a dam. There "no fish" would not be true.
    if (!text && (s.built.some(b => b.what === 'fish trap' && b.left <= 0 && near(b)) || s.play?.dams.some(d => near(d) && smallFish(d, now)))) return
    return text ?? (w.r && Math.hypot(w.x - s.x, w.z - s.z) < w.r + 6 ? 'Red, white and golden fish swim slowly round in the water.' : 'You see no fish in the water here.')
  }

  /** At the water he sees the fish also when he does not ask for them. */
  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep' || !this.#looksIn(s, now)) return []
    const text = this.#fish(s, now)
    return text ? [{ key: IN_WATER, text, weight: 0.4, again: 24, spots: [[s.x, s.z]] }] : []
  }
  told(_keys: readonly string[], _now: number): void {}
  pulse(_s: State, _now: number, _event?: string): void {} // it learns only when he asks or sees
  held(_by: number): void {} // the times in state.taken stay too
  wentBack(now: number, by: number): void { if (this.#f.animals.length) this.#set({ animals: setBack(this.#f.animals, now, by) }) } // as those in state.taken
  close(): void {}
  /** It goes to the disk with the next file of his folder. Before the first thing that he learned there is no file. */
  #set(more: Partial<LearnsFile>) { this.#f = { ...this.#f, ...more }; saveLater(this.#file, this.#f) }
}
const HURT = 'a crumb hurt him', IN_WATER = 'fish in the water'
