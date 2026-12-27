/**
 * Keeps what he depends on: ties.json in the folder of his life. Four doors make a tie: it fed him, it kept him warm or dry, he drank there, he made it or named it. See src/shared/ties.ts. Only with "needs".
 * What it says is only what he saw or did. When a thing is not known for sure (where food is from, when he last looked), it says less.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { COMFORT, felt, type Round } from '../shared/body.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE } from '../shared/clock.ts'
import { isBed } from '../shared/clothes.ts'
import { stuff, stuffIn } from '../shared/craft.ts'
import type { BedAt } from '../shared/nights.ts'
import { inCave, waterNear } from '../shared/land.ts'
import { distanceTo, homeAt, homesOf, placesOf, roofed, type Built } from '../shared/made.ts'
import { called as calledSo, isStuff } from '../shared/names.ts'
import { sourcesNear } from '../shared/nature.ts'
import type { Worst } from '../shared/need.ts'
import { rainAt, wind } from '../shared/seasons.ts'
import { knownPlaces, knownWater } from '../shared/seen.ts'
import { isSpeech } from '../shared/speech.ts'
import { poseAt, SPEED, type State } from '../shared/state.ts'
import { changeSays, compared, credited, DRANK, FACTS_AGAIN, FED, FIRE, FIRE_NEAR, foundIn, goneSays, HELPS, isPlace, KEPT, keyOf, LEAST_WORTH, MADE, MOST_CREDIT, MOST_RUNS, MOST_TIES, NAMED, NEAR, nightSays, OFTEN, oneLine, RAINS, runFacts, seenNow, SELDOM, SHELTERS, tieId, trapCalled, TOLD_AGAIN, TOLD_PRESSED, unsureOf, unsureSays, WALKED, worthNow, type From, type Gave, type Move, type Run, type Tended, type Tie, type TiesFile } from '../shared/ties.ts'
import { isHis } from '../shared/visible.ts'
import type { KeptHabits } from '../shared/habits.ts'
import { grows } from '../shared/grow.ts'
import { isTrap as isTrapNow } from './belly.ts'
import { called } from './begun.ts'
import { load, saveLater, waits } from './keep.ts'
import { setBack } from './pause.ts'
import { brings, BROKE_TWICE, learn, onward, plainMove, SOON, USUAL_ACTS, usesOf } from './usual.ts'

const BY = 8, GARDEN_NEAR = 8, GONE_NEAR = 5, HAND = 1.5 // metres: how near a place is where he does something, from where he is told how his garden stands, from where he sees that a thing is gone, and what his paws reach
const SAME_VISIT = HOUR, NEXT = 6 * HOUR, BETWEEN = 2 * HOUR // when he comes back so soon it is the same visit. Between two mornings with the same line, and between two lines about any of his things
const BRINGS = 3 * HOUR // so long after he took it, what he does with it belongs to the place that he took it from
const OTHER = HOUR // so long after the last word of this program something that he did tells that another one ran
type Pt = { x: number; z: number }
/** Where he went, and what he does there. near: the tie that he came to. ids: the ties for which this visit has a run. seen: those that he did something with. bad: an act did not work. */
type Visit = { at: number; way: number; near?: string; ids: Set<string>; seen: Set<string>; acts: { of?: string; move: Move }[]; bad?: true } // of: the thing that the act belongs to

const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)
const base = (what: string) => what.replace(/^(cooked|dried) /, ''), sum = (all: number[]) => all.reduce((a, n) => a + n, 0)
const plain = (t: string) => t.trim().toLowerCase().replace(/^(the|my|your|an?) /, '')
const isTrap = (s: State, id?: string) => !!id && s.built.some(b => b.id === id && b.what === 'fish trap')

export class Ties {
  #file: string
  #f: TiesFile
  #fresh: boolean
  #opened = false
  #since: number
  #tended: (tie: Tie, how: Tended, at: number) => void = () => {}
  #visit: Visit | undefined
  #out: string | undefined // what he gathers with the act that begins now comes out of this thing. '': out of the land
  #took: { of: string; what: string; at: number } | undefined // the food that he took out of his trap or his garden, and has not brought anywhere yet
  #acted = -Infinity // when his paws last did something
  #looks: (() => void)[] = []
  #sees = new Set<string>() // what he sees in this thought. Of these nothing is unsure
  #says: (() => void) | undefined
  #pulse = ''
  /** start: when this program began, by the clock of his world. */
  constructor(dir: string, start: number) {
    this.#since = start
    this.#file = join(dir, 'ties.json'); this.#fresh = !existsSync(this.#file) && !waits(this.#file)
    this.#f = { v: 1, all: [], ...load<Partial<TiesFile>>(this.#file, {}) }
  }
  #set(f: Partial<TiesFile>) { this.#f = { ...this.#f, ...f }; saveLater(this.#file, this.#f) }
  #put(t: Tie) { this.#set({ all: this.#f.all.map(o => (o.id === t.id ? t : o)) }) }
  #drop(id: string) { this.#set({ all: this.#f.all.filter(t => t.id !== id) }); this.#visit?.ids.delete(id) }
  /** His habits with his things, see apart() in habits.ts. They go to the disk together with his world. */
  get habits(): KeptHabits | undefined { return this.#f.habits }
  keeps(habits: KeptHabits): void { const text = JSON.stringify(habits); if (text !== this.#habits && (this.#f.habits || habits.all.length || habits.last)) { this.#habits = text; this.#set({ habits }) } }
  #habits = ''
  get all(): readonly Tie[] { return this.#f.all }
  byId(id: string): Tie | undefined { return this.#f.all.find(t => t.id === id) }
  /** The one that he means with these words. Of two, the nearest. */
  byName(s: State, words: string): Tie | undefined { return calledSo(this.#f.all, plain(words), t => far(t, s)) }
  /** One listener, the habits. World sets it again after each new start. seen comes at once, so that what he does next can follow it. */
  onTended(f: (tie: Tie, how: Tended, at: number) => void): void { this.#tended = f }
  /** The clock was wrong, and his world went back with it: see pause.ts. */
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)); this.#visit = undefined; this.#took = undefined; this.#acted = -Infinity; this.#looks = []; this.#says = undefined }

  /**
   * Once after each start, and the time until which this program was there. When he did something after that and before this start, another program ran. Then nobody knows what he saw in that time: the ties stay, but not when he last looked.
   * What the start itself adds to the events comes after it, and speech comes also while he waits. Both are no sign of another program.
   */
  #on(s: State, now: number): boolean {
    const { by } = this.#f; let other = false
    if (!this.#opened) {
      this.#opened = true
      const start = Math.min(this.#since, now)
      if (by !== undefined && s.events.some(e => e.at > by + OTHER && e.at < start && !isSpeech(e.text) && isHis(e.text))) { other = true; this.#set({ from: {}, early: now, all: this.#f.all.map(({ before: _, prev: __, stays: ___, ...t }) => ({ ...t, guess: true as const, seen: now, runs: [], early: now })) }) }
    }
    if (by === undefined || now - by > 5 * MINUTE) this.#set({ by: now })
    return other
  }

  /** At each start. For a life from before this file, and after a time in which another program ran, what he built gets a tie, as far as there is room. When he made it nobody wrote down. `looks` are his last looks into his traps, from feels.json. Else it does nothing. is: "made" or "unknown", as belly.ts wrote it. */
  before(s: State, looks: Readonly<Record<string, { at: number; is?: string }>>, now: number): void {
    const fresh = this.#fresh, other = this.#on(s, now); this.#fresh = false
    if (!fresh && !other) return
    if (fresh && now - s.born > HOUR) this.#set({ early: now })
    const ids = [...new Set(s.built.filter(b => b.left <= 0 && !b.held && b.what !== 'mailbox' && !this.byId(b.site ?? b.id)).sort((a, b) => Number(!!looks[b.id]) - Number(!!looks[a.id]) || Number(!!b.site) - Number(!!a.site) || b.at - a.at).map(b => b.site ?? b.id))].slice(0, MOST_TIES - this.#f.all.length)
    for (const id of ids) {
      const t = this.#tie(s, id, now), o = looks[id], known = o && o.is !== 'unknown' && o.at <= now, day = known && o.is === 'made'
      if (!t) continue
      const { guess: _, ...rest } = t
      this.#put({ ...rest, worth: MADE, at: now, made: true, ...(!day && { old: true as const }), ...(known ? { seen: o.at, stays: o.at, since: day ? o.at : Math.min(t.since, o.at - 1) } : { guess: true as const }), ...(known && { look: /k:/.test(t.look) ? 'k:1' : 'd:4' }) }) // how it stood then nobody wrote down
    }
  }

  // ---- where things are, and what he can see of them

  #at(s: State, id: string): Pt | undefined {
    if (isPlace(id)) { const p = s.seen.places[id]; return p && { x: p.stand[0], z: p.stand[1] } }
    return s.fires.find(f => f.id === id) ?? homesOf(s.built).find(h => h.id === id) ?? s.built.find(b => b.id === id)
  }
  /** What the world tells him from here, by day and by night: all that lies within some steps, and in his own house all of it. */
  #sight(s: State, id: string, p: Pt): boolean {
    const at = this.#at(s, id)
    if (!at) return false
    if (isPlace(id)) return far(at, p) < BY
    if (s.fires.some(f => f.id === id)) return far(at, p) < FIRE_NEAR
    const parts = s.built.filter(b => b.site === id), b = parts.length ? undefined : s.built.find(b => b.id === id)
    if (b?.held) return true
    if (parts.length) return distanceTo(parts[0]!, p.x, p.z) < NEAR
    if (b?.what === 'garden bed') return distanceTo(b, p.x, p.z) < GARDEN_NEAR
    const h = homeAt(s.built, p.x, p.z, 0.8)
    return far(at, p) < NEAR || (!!h && homeAt(s.built, at.x, at.z, 0.8) === h)
  }
  #name(s: State, id: string): string | undefined {
    if (isPlace(id)) { const p = s.seen.places[id]; return p && (p.name ?? p.what) }
    const at = this.#at(s, id), home = homesOf(s.built).find(h => h.id === id), b = s.built.find(b => b.id === id)
    return home ? placesOf({ built: home.parts, heaps: [], fires: [] })[0]?.name : b ? called(b) : at && 'fire'
  }
  /** His tie to it. A new one is worth nothing yet. */
  #tie(s: State, id: string, now: number): Tie | undefined {
    const had = this.byId(id), at = this.#at(s, id), name = this.#name(s, id)
    if (had || !at || !name) return had
    const { early } = this.#f, parts = s.built.filter(b => b.id === id || b.site === id), old = early !== undefined && !(parts.length && parts.every(b => b.left <= 0 && b.at > early)) // a place or a fire: nobody can say if he knew it before
    const here = this.#sight(s, id, poseAt(s, now)), t: Tie = { id, name: plainName(name), x: at.x, z: at.z, since: now, worth: 0, at: now, gave: {}, seen: now, look: keyOf(s, id, now) ?? '', stays: now, n: 0, runs: [], ...(old && { early }), ...(!here && !isPlace(id) && { guess: true as const }) }
    const all = [...this.#f.all].sort((a, b) => worthNow(b, now) - worthNow(a, now)), stay = new Set(all.slice(0, MOST_TIES - 1))
    this.#set({ all: [...this.#f.all.filter(o => stay.has(o)), t] })
    return t
  }
  #credit(s: State, id: string, credit: number, now: number, what?: Gave): Tie | undefined {
    const t = this.#tie(s, id, now)
    if (!t) return
    const is = credited(t, credit, now, what)
    this.#put(is); return is
  }
  /** The run that this belongs to gave something. */
  #gives(id: string, got: number, now: number) {
    const t = this.byId(id), run = t?.runs.at(-1)
    if (!t || !run || got <= 0 || (!this.#visit?.ids.has(id) && now - run.at > DAY)) return
    const is = { ...t, runs: [...t.runs.slice(0, -1), { ...run, got: Math.max(run.got, got) }] }
    this.#put(is)
    if (run.got <= 0 && !isPlace(id)) this.#tended(is, 'gave', now)
  }

  // ---- where his food is from

  /** How many of this food he has, without what lies in his traps: what swam in there he cannot know. */
  #has(s: State, what: string) {
    const of = (g: Record<string, { n: number }>) => sum(Object.entries(g).filter(([k]) => base(k) === what).map(([, b]) => b.n)), all = s.heaps.filter(h => !isTrap(s, h.in))
    return { all: of(s.carry) + sum(all.map(h => of(h.has))), ground: sum(all.filter(h => !h.in).map(h => of(h.has))), paws: of(s.carry) }
  }
  /** More of a food than he can have by himself came from somebody else: a gift, an animal, the hand of the owner. Then nobody can say which one he eats. */
  #count(s: State) {
    const from = this.#f.from ?? {}, a = s.activity, next = { ...from }
    let other = false
    for (const [k, f] of Object.entries(from)) {
      const { all, ground } = this.#has(s, k), busy = ['gather', 'try', 'work'].includes(a.kind) || (a.kind === 'eat' && base(a.what) === k), rose = all > f.most, o: From = { ...f }
      if ((rose && !f.open) || (f.open && ground > f.ground)) { o.id = ''; delete o.kept }
      if (rose || !busy) { o.most = all + Number(rose && a.kind === 'eat' && base(a.what) === k); o.ground = ground } // the one that he eats now is not there any more
      if (rose || !busy) delete o.open
      if (o.id === f.id && o.most === f.most && o.ground === f.ground && o.open === f.open) continue
      next[k] = o; other = true
    }
    if (other) this.#set({ from: next })
  }

  // ---- what happens

  /** He takes food into his paws or into his mouth, before it leaves its place. of: the thing that it lay in. caught: it came there by itself, so the thing gives it. Else he had put it there, and the thing only kept it. Without `at` it is from the land: the nearest place that he knows. */
  took(s: State, what: string, now: number, at?: { of: Built; caught?: true }): void {
    this.#on(s, now)
    this.#out = at ? tieId(s, at.of.id) : ''
    if (!stuff(what)?.food) return
    if (this.#took && base(this.#took.what) === base(what)) this.#took = undefined // now it can be the one from here
    this.#count(s)
    const k = base(what), was = this.#f.from?.[k], { all, ground, paws } = this.#has(s, k), keep = (f: From | undefined) => { const { [k]: _, ...rest } = this.#f.from ?? {}; this.#set({ from: { ...rest, ...(f && { [k]: f }) } }) }
    if (at && !at.caught) { // out of his own store
      const id = tieId(s, at.of.id), { kept: _, ...f } = was ?? { id: '', most: all, ground }
      this.#acted = now; this.#touch(s, id, now)
      return keep({ ...f, ...(!paws && { kept: id }) })
    }
    const id = at ? tieId(s, at.of.id) : this.#land(s, k)
    if (at) { this.#acted = now; if (!this.byId(id)) this.#credit(s, id, 0, now); this.#touch(s, id, now) }
    keep({ id: all && was?.id !== id ? '' : id, most: all, ground, open: true })
    if (id) this.#gives(id, stuff(what).food!, now)
    if (at && id) this.#took = { of: id, what, at: now }
  }
  /** The place of the land where this food grows. '' when he has it from nowhere that has a name, or when it can be food that somebody laid there. */
  #land(s: State, what: string): string {
    if (!sourcesNear([s.x, s.z], NEAR).some(o => o.what === what) || s.heaps.some(h => !h.in && far(h, s) < NEAR && Object.keys(h.has).some(k => base(k) === what))) return ''
    const near = Object.entries(s.seen.places).map(([id, p]) => ({ id, d: Math.min(...[p.spot, p.stand].map(q => Math.hypot(q[0] - s.x, q[1] - s.z))) })).filter(p => p.d < BY).sort((a, b) => a.d - b.d)
    return near[0] && !(near[1] && near[1].d < near[0].d + 1) ? near[0].id : ''
  }
  /** A meal is in his belly. gave: points of food. before: his food before it. It gives the thing that the food came from, when only one can be meant. */
  fed(s: State, what: string, gave: number, before: number, now: number): Tie | undefined {
    this.#on(s, now)
    const k = base(what), f = this.#f.from?.[k], { all, ground } = this.#has(s, k)
    if (!f) return
    const { [k]: _, ...rest } = this.#f.from!, sure = gave > 0 && (f.open ? all <= f.most && ground <= f.ground : all < f.most), credit = Math.min(MOST_CREDIT, (gave / FED) * (2 - before / 100))
    this.#set({ from: { ...rest, ...(all && { [k]: { id: sure ? f.id : '', most: all, ground } }) } })
    if (!sure) return
    const kept = f.kept && f.kept !== f.id ? this.#credit(s, f.kept, credit * KEPT, now, 'keeps') : undefined, tie = f.id ? this.#credit(s, f.id, credit, now, 'food') : undefined
    for (const t of [kept, tie]) if (t) this.#gives(t.id, gave, now)
    const it = tie ?? kept
    return it && this.byId(it.id)
  }
  /** So many hours went by with this round him. It finds the home, the fire and the bed itself. Not for a time in which he waits. */
  sheltered(s: State, r: Round, hours: number, now: number): void {
    this.#on(s, now); this.#count(s)
    if (hours <= 0 || s.waits || s.died) return
    const p = poseAt(s, now), a = s.activity, credit = SHELTERS * hours, home = homeAt(s.built, p.x, p.z), warm = felt(r) >= COMFORT, cold = (without: Partial<Round>) => warm && felt({ ...r, ...without }) < COMFORT
    const cave = !home && inCave(p.x, p.z) ? Object.entries(s.seen.places).filter(([, k]) => k.what === 'cave' && Math.hypot(k.spot[0] - p.x, k.spot[1] - p.z) < 2 * BY).map(([id]) => id)[0] : undefined, over = home?.id ?? cave
    const gives = (id: string, what: Gave) => { if (this.#credit(s, id, credit, now, what)) this.#gives(id, 1, now) }
    if (over && rainAt(now, s) > RAINS && r.rain < 0.05 && (cave || roofed(home!))) gives(over, 'dry')
    if (over && cold({ roof: 0, walls: 0, wind: wind(now, s) })) gives(over, 'warm')
    const fire = r.fire > 0 && cold({ fire: 0 }) ? s.fires.filter(f => f.until > now).sort((a, b) => far(a, p) - far(b, p))[0] : undefined
    if (fire) gives(fire.id, 'warm')
    if (a.kind === 'sleep' && a.on && s.built.some(b => b.id === a.on && !b.held)) gives(a.on, 'rest')
  }
  /** The bed or mat of his that is nearest, as he last saw it. One that he carries is with him, and one that is gone he still believes to be there. */
  bed(s: State): BedAt | undefined {
    const beds = s.built.filter(b => isBed(b) || (b.what === 'bed' || b.what === 'bed of leaves') && b.held), gone = this.#f.all.filter(t => t.gave.rest && !beds.some(b => b.id === t.id) && !this.#at(s, t.id))
    if (beds.some(b => b.held)) return
    const all = [...beds.map(b => { const t = this.byId(b.id); return { name: called(b), x: t?.x ?? b.x, z: t?.z ?? b.z, sure: !t || far(t, b) < 1 } }), ...gone.map(t => ({ name: t.name, x: t.x, z: t.z, sure: false }))]
    return all.map(b => ({ ...b, d: far(b, s) })).sort((a, b) => a.d - b.d)[0]
  }
  /** He drank or washed: the basin beside him, or the place of the water. It gives the tie of it. */
  drank(s: State, now: number): Tie | undefined {
    this.#on(s, now)
    const water = waterNear(s.x, s.z, HAND), basin = water ? undefined : s.built.filter(b => b.what === 'stone basin' && !b.held && b.left <= 0 && distanceTo(b, s.x, s.z) < NEAR).sort((a, b) => far(a, s) - far(b, s))[0]
    const near = water && knownWater(s).filter(p => Math.min(...[p.at, p.stand].map(q => Math.hypot(q[0] - s.x, q[1] - s.z))) < BY)[0], id = basin?.id ?? near?.id
    if (!id) return
    this.#acted = now; this.#credit(s, id, DRANK, now, 'water')
    const v = this.#visit
    if (v?.near && v.near !== id && !isPlace(v.near) && v.seen.has(v.near)) this.#seen(s, id, now); else this.#touch(s, id, now) // he came for the thing that he looked into, and a drink beside it is no other visit
    this.#gives(id, 1, now)
    return this.byId(id)
  }
  /** A thing that he built is done. */
  made(s: State, b: Built, now: number): void {
    this.#on(s, now)
    const id = b.site ?? b.id, had = this.byId(id)
    if (b.what === 'mailbox') return
    this.#acted = now
    if (had) { this.#seen(s, id, now); const t = this.byId(id); return void (t && this.#put({ ...t, ...worthAtLeast(t, MADE, now) })) }
    const t = this.#tie(s, id, now)
    if (!t) return
    const { guess: _, ...rest } = t
    this.#put({ ...rest, worth: MADE, made: true })
    for (const o of this.#f.all) if (o.id !== id && o.name === t.name && !isPlace(o.id) && !b.site) this.#put(compared(o, now, true))
  }
  /** His own words for a wish or a step. It gives the ties that they name, the best match first. A thing of his that has no tie yet gets one. */
  named(s: State, words: string, now: number): Tie[] {
    this.#on(s, now)
    const things = [...homesOf(s.built).map(h => h.id), ...s.built.filter(b => !b.site && b.left <= 0 && b.what !== 'mailbox').map(b => b.id)].filter(id => !this.byId(id)).flatMap(id => { const at = this.#at(s, id), name = this.#name(s, id); return at && name ? [{ id, name: plainName(name), x: at.x, z: at.z }] : [] })
    const all = [...this.#f.all, ...things], full = [...new Set(all.map(t => t.name))].sort((a, b) => b.length - a.length), hits: { name: string; whole: boolean }[] = []
    let text = ` ${words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `
    const has = (w: string) => { const m = new RegExp(` ${w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}(e?s)? `, 'u').exec(text); if (m) text = text.replace(m[0], ' | '); return !!m } // each word names only one thing: "garden bed" is no bed
    for (const name of full) if (has(name)) hits.push({ name, whole: true })
    for (const name of full) { const parts = name.toLowerCase().split(/ (?:of|with|for) /)[0]!.split(' '); if (parts.length > 1 && !hits.some(h => h.name === name) && !isStuff(parts.at(-1)!) && has(parts.at(-1)!)) hits.push({ name, whole: false }) }
    return hits.flatMap(h => { const o = all.filter(t => t.name === h.name).sort((a, b) => far(a, s) - far(b, s))[0]!, t = this.#tie(s, o.id, now); if (!t) return []; const is = { ...t, ...worthAtLeast(t, NAMED, now) }; this.#put(is); return [is] })
  }

  /** A walk of his own will, or of his habit, is over. long: metres of all of it. The visit before it ends here. */
  walked(s: State, now: number, long: number): void {
    this.#on(s, now); this.#count(s)
    const v = this.#visit, p = poseAt(s, now)
    if (long <= WALKED && (!v?.near || this.#sight(s, v.near, p))) return // some steps at the same spot
    this.#leaves(now, long)
    if (long <= WALKED) return
    const near = this.#f.all.filter(t => this.#sight(s, t.id, p)).sort((a, b) => Number(isPlace(a.id)) - Number(isPlace(b.id)) || far(this.#at(s, a.id)!, p) - far(this.#at(s, b.id)!, p))[0]?.id
    this.#visit = { at: now, way: long, ids: new Set(), seen: new Set(), acts: [], ...(near && { near }) }
  }
  #leaves(now: number, long = 0) {
    const v = this.#visit
    this.#visit = undefined
    if (!v) return
    for (const id of v.ids) {
      const t = this.byId(id), run = t?.runs.at(-1)
      if (!t || !run) continue
      const is = compared({ ...t, runs: [...t.runs.slice(0, -1), { ...run, took: Math.max(0, Math.round((now - v.at - (long / SPEED) * 1000) / MINUTE)) }] }, now)
      const acts = v.acts.filter(o => o.of === id).map(o => o.move)
      this.#put(acts.length && !v.bad && !isPlace(id) ? learn(is, acts) : is)
    }
  }
  /** One act that his mind chose, after it began. For the usual way, and with s for the habits. worked: false ends what can be learned from this visit. */
  did(move: Move, worked: boolean, now: number, s?: State): void {
    move = plainMove(move)
    if (worked && s) this.#brings(move, now, s)
    if (s && move.name === 'eat') this.#ate(s)
    if (!USUAL_ACTS.has(move.name)) return
    if (worked && move.name !== 'look_at') this.#acted = now
    const v = this.#visit
    const out = this.#out; this.#out = undefined
    if (!v || now - v.at > SOON) return
    if (!worked) { v.bad = true; return }
    const on = s ? usesOf(move) : undefined, near = v.near && s ? this.#at(s, v.near) : undefined, it = on && near ? calledSo(this.#f.all.filter(t => far(t, near) < NEAR * 2), plain(on), t => far(t, s!)) : undefined
    const of = it?.id ?? (on && s && this.#other(s, plain(on), v.near) ? undefined : (move.name === 'gather' || move.name === 'eat') && out !== undefined ? out : move.name === 'eat' && !this.#gave(v, move) ? undefined : v.near)
    v.acts.push({ move, ...(of && { of }) })
    if (it) { if (s && it.id !== v.near && !isPlace(it.id)) this.#touch(s, it.id, now); this.#acts(it.id, 'used', now) } // he named it, so it is what he came for
  }
  /** Did he take this food out of the thing before, in the same visit? Else he eats something that he had with him, and the thing has no part in it. */
  #gave(v: Visit, eats: Move): boolean { const k = (m: Move) => stuffIn(String(m.input.what ?? '')), what = k(eats); return v.acts.some(o => o.of === v.near && o.move.name === 'gather' && (!what || !k(o.move) || k(o.move) === what)) }
  /** Do these words name something else than this thing, for which he has no tie: his basket, or another thing that he built? */
  #other(s: State, on: string, near: string | undefined): boolean {
    const b = calledSo(s.built.filter(b => far(b, s) < NEAR * 2).map(b => ({ id: tieId(s, b.id), name: called(b), x: b.x, z: b.z })), on, b => far(b, s))
    return b ? b.id !== near : !!stuffIn(on) || (/\bfire\b/.test(on) && !s.fires.some(f => f.id === near))
  }
  /** What he took there is not in his paws any more: he ate it, or it went another way. What he brings later is another one. */
  #ate(s: State) { if (this.#took && s.activity.kind !== 'gather' && !s.carry[this.#took.what]) this.#took = undefined }
  /** He lays down, hangs up or cooks what he took out of his trap or his garden: that is where the way with it goes on. */
  #brings(move: Move, now: number, s: State) {
    const from = this.#took, is = from && brings(move, from.what), t = from && this.byId(from.of), on = plain(String(move.input.on ?? ''))
    if (!from || !is) return
    this.#took = undefined
    if (!t || now - from.at > BRINGS) return
    const near = this.#visit?.near, to = is.cooks ? FIRE : on && !/^(ground|grass|floor|earth)$/.test(on) ? calledSo(this.#f.all.filter(o => !isPlace(o.id) && far(o, s) < NEAR * 2), on, o => far(o, s))?.id : near && !isPlace(near) ? near : undefined
    if (to && to !== t.id) this.#put(onward(t, { to, does: is.does }))
  }
  /** He looks at this thing or takes from it: he sees how it stands, now. */
  sees(s: State, now: number, thing: { id: string }): void { this.#on(s, now); this.#touch(s, tieId(s, thing.id), now) }
  /** He sees it, and it is what he came for. */
  #touch(s: State, id: string, now: number) { if (!this.byId(id)) return; if (this.#visit) this.#visit.near = id; this.#seen(s, id, now); this.#acts(id, 'seen', now) }
  /** One time in a visit. To stand beside a thing is no act on it. */
  #acts(id: string, how: 'seen' | 'used', now: number) { const v = this.#visit, t = this.byId(id); if (!v || !t || isPlace(id) || (how === 'seen' && v.seen.has(id))) return; v.seen.add(id); this.#tended(t, how, now) }
  /** as: how it stood when he saw it. */
  #seen(s: State, id: string, now: number, as = keyOf(s, id, now), at = this.#at(s, id), name = this.#name(s, id)) {
    const was = this.byId(id), v = this.#visit
    if (!was || as === undefined || !at) return
    let t: Tie = { ...seenNow(was, as, now, this.#acted >= was.seen), x: at.x, z: at.z, ...(name && { name: plainName(name) }) }
    const last = t.runs.at(-1), comes = v?.near === id && !v.ids.has(id)
    if (comes) {
      v.ids.add(id)
      if (last && v.at - (last.at + last.took * MINUTE) < SAME_VISIT) { v.seen.add(id); this.#put(t); return }
      const run: Run = { at: v.at, way: v.way, took: 0, got: 0, found: was.guess ? 'same' : foundIn(was.look, as) }
      t = { ...t, runs: [...t.runs, run].slice(-MOST_RUNS) }
    }
    this.#put(t)
    if (comes && !isPlace(id)) this.#tended(t, 'came', now)
  }
  /** He took it apart himself, or he carries it: it ends without a word. For the last part of a home it is the id of the home. */
  ended(id: string): void { const t = this.byId(id); if (t) { this.#drop(id); this.#tended(t, 'gone', this.#f.by ?? t.seen) } }

  // ---- what he is told. Only told() keeps it

  /** describe() shows him what stands beside him. What the world tells him from here counts as seen after told(), as it is now, by day and by night. Call it before says(). */
  looks(s: State, now: number): void {
    this.#on(s, now); this.#count(s); this.#ate(s)
    this.#looks = []; this.#sees = new Set(); this.#says = undefined
    if (s.activity.kind === 'sleep' || s.died) return
    const p = poseAt(s, now)
    for (const t of this.#f.all) {
      const key = keyOf(s, t.id, now)
      if (key !== undefined && this.#sight(s, t.id, p)) { const at = this.#at(s, t.id), name = this.#name(s, t.id); this.#sees.add(t.id); this.#looks.push(() => this.#seen(s, t.id, now, key, at, name)) }
      else if (key === undefined && far(t, p) < GONE_NEAR && (/^b:/.test(t.look) || worthNow(t, now) < LEAST_WORTH)) this.#looks.push(() => this.ended(t.id)) // cold ash goes, and nobody misses it
    }
  }
  /** At most one line: a thing that is gone, or one of which he does not know how it stands. worst: his worst need. A tie that can help with it comes first. */
  says(s: State, now: number, worst?: Worst): string | undefined {
    this.#says = undefined
    if (s.activity.kind === 'sleep' || s.died) return
    const p = poseAt(s, now), all = this.#f.all.filter(t => worthNow(t, now) >= LEAST_WORTH && !isPlace(t.id)), many = (t: Tie) => this.#many(t, s)
    const gone = all.find(t => !/^b:/.test(t.look) && far(t, p) < GONE_NEAR && keyOf(s, t.id, now) === undefined)
    if (gone) { this.#says = () => this.ended(gone.id); return goneSays(gone, many(gone)) }
    const pressed = !!worst && worst.step >= 2, critical = worst?.step === 4, pulse = worst ? `${worst.key} ${worst.pulse}` : '', helps = (t: Tie) => pressed && HELPS[worst.key].some(g => t.gave[g])
    const h = hourOf(now), last = Math.max(-Infinity, ...this.#f.all.map(t => t.told ?? -Infinity))
    const due = (t: Tie) => {
      const gap = now - (t.told ?? -Infinity)
      if (critical && helps(t)) return worst.pulse % 2 === 0 && pulse !== this.#pulse
      if (now - last < BETWEEN) return false
      if (t.n >= OFTEN) return gap >= SELDOM
      return gap >= (pressed ? TOLD_PRESSED : TOLD_AGAIN) || (h >= 4 && h < 10 && gap >= NEXT && dayOf(t.told!) < dayOf(now))
    }
    const score = (t: Tie) => worthNow(t, now) * Math.min(3, unsureOf(t, now)) * (helps(t) ? 2 : 1)
    const it = all.filter(t => !this.#sees.has(t.id) && unsureOf(t, now) >= 1 && due(t)).sort((a, b) => Number(helps(b)) - Number(helps(a)) || score(b) - score(a))[0]
    if (!it) return
    this.#says = () => { const t = this.byId(it.id); if (critical) this.#pulse = pulse; if (t) this.#put({ ...t, told: now, n: t.n + 1 }) }
    return unsureSays(it, s, now, many(it))
  }
  told(): void { const all = [...this.#looks, ...(this.#says ? [this.#says] : [])]; this.#looks = []; this.#sees = new Set(); this.#says = undefined; for (const f of all) f() }
  /** Has he more than one that he calls so, as far as he knows? With "sense" his traps have words that tell them apart. */
  #many(t: Tie, s: State): boolean | string {
    const trap = grows('sense') && s.built.find(b => b.id === t.id && isTrapNow(b))
    return trap ? trapCalled(s, trap) : this.#f.all.some(o => o.id !== t.id && o.name === t.name && !isPlace(o.id))
  }

  /** The facts about his way with one thing, for a quiet evening. It keeps nothing: asked() does, when it has reached him. */
  asks(s: State, now: number): { id: string; says: string } | undefined {
    const it = this.#f.all.filter(t => worthNow(t, now) >= LEAST_WORTH && now - (t.asked ?? -Infinity) >= FACTS_AGAIN).map(t => ({ t, all: runFacts(t, s, now, this.#many(t, s)) })).filter(o => o.all.length).sort((a, b) => Number(!!b.t.before) - Number(!!a.t.before) || b.t.runs.length - a.t.runs.length || worthNow(b.t, now) - worthNow(a.t, now))[0]
    return it && { id: it.t.id, says: oneLine(it.all) }
  }
  asked(id: string, now: number): void {
    const t = this.byId(id)
    if (!t) return
    const { before, ...rest } = t, over = before && changeSays(t)
    this.#put({ ...(over ? { ...rest, runs: t.runs.filter(r => r.at >= before.at) } : t), asked: now }) // a change is told once, and then it is his way
  }
  /** The same facts of all his ties, for a bored day. */
  facts(s: State, now: number): string[] { return this.#worthy(now).map(t => oneLine(runFacts(t, s, now, this.#many(t, s)))).filter(Boolean) }
  /** One line for each tie, for the dream, the most worth first: what it gave, when he last looked, how often he went. */
  forNight(s: State, now: number): string[] { return this.#worthy(now).map(t => nightSays(t, now, this.#many(t, s))) }
  #worthy(now: number) { return this.#f.all.filter(t => worthNow(t, now) >= LEAST_WORTH).sort((a, b) => worthNow(b, now) - worthNow(a, now)) }

  // ---- the usual way, for usual.ts

  /** A run of the usual way is over. After two in a row that did not work it is forgotten. */
  ran(id: string, worked: boolean): void {
    const t = this.byId(id)
    if (!t) return
    const { broke = 0, ...rest } = t
    if (worked) return this.#put(rest)
    const { usual: _, last: __, ...none } = rest
    this.#put(broke + 1 >= BROKE_TWICE ? none : { ...rest, broke: broke + 1 })
  }
  /** The same for the place where he brings what he took there. */
  wentOn(id: string, worked: boolean): void {
    const t = this.byId(id)
    if (!t?.then) return
    const { then: { broke = 0, ...then }, next: _, ...rest } = t
    this.#put(worked ? { ...t, then } : broke + 1 >= BROKE_TWICE ? rest : { ...t, then: { ...then, broke: broke + 1 } })
  }
}
const plainName = (name: string) => name.replace(/^(the|my|an?) /i, '')
const worthAtLeast = (t: Tie, worth: number, now: number) => (worthNow(t, now) < worth ? { worth, at: now } : {})
