/**
 * What he notices by himself: what a thing could become that he has here and never made. One thing at most at one time, and only a fact. What each thing looks like is in could.ts.
 * trying.ts asks here when it tells him what is round him, and says when that has reached him.
 */
import { DAY, HOUR } from '../shared/clock.ts'
import { form, FORM_NAMES, stuff, type FormName, type Have, type Side } from '../shared/craft.ts'
import { stepOf } from '../shared/age.ts'
import { grows } from '../shared/grow.ts'
import { waterNear, type Pt } from '../shared/land.ts'
import { done, exposure, partOf, placeFor, roomNear, siteFor, type Batch, type Built, type Home } from '../shared/made.ts'
import { isLight, rainAt, wind } from '../shared/seasons.ts'
import { knownSource } from '../shared/seen.ts'
import { could, type Key } from './could.ts'
import { atEase, lowHome } from './feels.ts'
import type { Body } from './making.ts'
import { REACH } from './paws.ts'

/** What the trying lends to this file. can: a whole tree that can come down is within his reach. */
type Lends = { body: Body; have: () => Have; batches: (what: string) => Batch[]; weak: () => boolean; home: (kind: Home['kind']) => Home | undefined; goals: () => Pt[]; skill: (k: 'making fire') => number; can: () => boolean }
const DAYS_OF_ROOTS = 3 * DAY, ROOTS_AGAIN = 4 * DAY, EVENING = 3 * HOUR, DUSK = 2 * HOUR // so long he knows roots, so long until he can notice it again, and the evening: before the dark and after it began
const DARK_FEAR = 50, NOTICES = 2 * HOUR, ONCE_MORE = 20 * HOUR, POSTS = 72 * HOUR // so much fear is no danger yet in the dark; so long between two things that he notices, and until the same one can come again. POSTS: the same for what four posts carry

export class Notices {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #b() { return this.#p.body }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }

  #noticed: { key: Key; says: string } | undefined
  /** What he notices now: one thing at most, one that he never noticed first. Not in danger, not in the dark, and not soon again. */
  #notice() {
    const s = this.#s, now = this.#now, seen = (k: Key) => s.known[`saw ${k}`] ?? -Infinity, last = Math.max(-Infinity, ...Object.entries(s.known).flatMap(([k, at]) => (k.startsWith('saw ') ? [at] : [])))
    const sense = grows('sense'), dark = !isLight(now, s) // with "sense" one thing can come to him in the dark too: a fire. The dark itself makes some fear
    if (now - last < NOTICES || s.activity.kind === 'sleep' || (dark && !sense) || stepOf(s) !== 'well' || s.body.fear >= (dark ? DARK_FEAR : 25) || this.#p.weak() || this.#b.heavy()) return
    const have = this.#p.have()
    const rawRoots = sense && this.#rawRoots(dark, !!have.roots)
    const shelter = this.#p.home('shelter'), low = grows('home') && !!shelter && atEase(s, now) && lowHome(s)?.id === shelter.id
    if (Object.values(have).reduce((a, n) => a + n, 0) < (low ? 1 : 2) && !rawRoots) return
    const house = this.#p.home('house'), whole = (what: FormName, side?: Side) => !!house && partOf(house, what, side)?.left === 0, e = exposure(s.built, s.x, s.z), room = roomNear(s)
    const fine = Object.keys(have).filter(k => (stuff(k).tinder ?? 0) >= 0.5 && !stuff(k).long).flatMap(k => this.#p.batches(k).map(b => b.wet)) // with "sense" what is still damp is not called dry
    const all = could(have, {
      frame: !!shelter && done(partOf(shelter, 'frame') ?? { work: 1, left: 1 } as Built) >= 0.5, cover: s.built.some(b => b.what === 'cover'), posts: house?.parts.filter(p => p.what === 'post' && p.left <= 0).length ?? 0, beams: whole('beams'), roof: whole('roof', 'left') && whole('roof', 'right'), front: whole('wall', 'front'),
      shelterAt: () => room && typeof siteFor('shelter', s.built, s, this.#p.goals()) !== 'string', houseAt: () => room && typeof siteFor('house', s.built, s, this.#p.goals()) !== 'string', bedAt: () => room && !!placeFor({ id: '', what: 'bed of leaves', name: '', x: s.x, z: s.z, turn: 0, craft: 0, at: now, mix: {}, work: 1, left: 1, wear: 0 }, s.built, s, 0, this.#p.goals()),
      water: !!waterNear(s.x, s.z, REACH), fire: s.fires.some(f => f.until > now && this.#near(f) < 2), light: !dark, rain: rainAt(now, s) * e.rain, wind: wind(now, s) * e.wind, dry: fine.length && !(sense && Math.min(...fine) > 0.25) ? 1 - Math.min(...fine) : 0, skill: this.#p.skill('making fire'), tree: () => this.#p.can(), rawRoots,
      ...(grows('home') && { low: () => low && now - seen('post') >= POSTS && (!!house || typeof siteFor('house', s.built, s, this.#p.goals()) !== 'string') }),
    }, k => !(k === 'post' && low) && ((k === 'tree' ? !!s.woods?.length : false) || s.ways.some(w => w.key === k || (sense && `${w.key} ${w.of[0]}` === k && w.of.length === 1)) || s.built.some(b => b.what === k))).filter(o => now - seen(o.key) >= ONCE_MORE && (!dark || o.key === 'fire' || (rawRoots && o.key === 'cooked roots'))), fire = sense && have.fish ? all.find(o => o.key === 'fire') : undefined
    if (fire) return fire
    const roots = rawRoots ? all.find(o => o.key === 'cooked roots') : undefined
    if (roots) return roots
    const post = low && all.find(o => o.key === 'post') // it is rare that he has the wood for it beside his shelter
    if (post) return post
    // What one of the acts makes that he likes, or that he wonders about, comes first.
    const likes = this.#b.grown?.by('interest', p => p.acts), mine = likes?.size ? all.filter(o => FORM_NAMES.includes(o.key as FormName) && form(o.key as FormName).by.some(a => likes.has(a))) : []
    return mine.find(o => seen(o.key) === -Infinity) ?? all.find(o => seen(o.key) === -Infinity) ?? all.sort((a, b) => seen(a.key) - seen(b.key))[0]
  }
  /** Is it evening, can he make a fire, and has he roots or knows where some are, and never ate one from a fire? */
  #rawRoots(dark: boolean, has: boolean): boolean {
    const s = this.#s, now = this.#now, first = s.known['ate roots']
    return first !== undefined && now - first >= DAYS_OF_ROOTS && s.known['ate cooked roots'] === undefined && now - (s.known['saw cooked roots'] ?? -Infinity) >= ROOTS_AGAIN && s.ways.some(w => w.key === 'fire') && (has || !!knownSource(s, 'roots')) && (dark ? isLight(now - EVENING, s) : !isLight(now + DUSK, s))
  }
  get now() { return this.#noticed }
  /** He looks round: what he notices now, in words. */
  look(): string | undefined { this.#noticed = this.#notice(); return this.#noticed?.says }
  /** What he noticed has reached him, so it does not come again soon. */
  told() { if (this.#noticed) { this.#s.known[`saw ${this.#noticed.key}`] = this.#now; this.#noticed = undefined } }
}
