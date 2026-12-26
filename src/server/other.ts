/** Keeps the other raccoon: when she came, how much she trusts him, and what he knows of her. other.json in the folder of his life. Only with "other". */
import { join } from 'node:path'
import type { Being } from '../shared/being.ts'
import { DAY, dayOf, HOUR, MINUTE } from '../shared/clock.ts'
import { isWet, treesNear, type Pt, type Work } from '../shared/land.ts'
import { flowAt } from '../shared/play.ts'
import { campAhead, campAt, fireAt, homeOf, minds, NEAR_FOR, NOTICES, otherAt, printsAt, seesSmoke, ROOM, SHY, CALM, unsought, type CampThing, type Found, type OtherShown, type Sought } from '../shared/other.ts'
import { isLight, rainAt, wind, yearAt } from '../shared/seasons.ts'
import { clearness, knownPlaces, sees } from '../shared/seen.ts'
import { poseAt, type State } from '../shared/state.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

/** false: the picture has no body for her. Then no word names her, and he sees only her camp and her smoke. */
export const HER: boolean = true
/** since: when the land got somebody else. place: what the search found, until she comes. null: there is no fair place, and she never comes. sought: how far the search is. road: the way from his home over her water to her camp.
 *  times: on how many days they met. day: the last one. smokes: how often he heard of the smoke. stood: what stood at her camp when he was there the last time. back: her file was broken, so she comes back and was there before. */
export type OtherFile = { v: 1; since: number; place?: Found | null; sought?: Sought; being?: Being; shown?: OtherShown; road?: Pt[]; knows: { smoke?: number; prints?: number; camp?: number; her?: number }; times: number; day?: number; smokes: number; stood: string[]; back?: true }

const SMOKES = 4, AGAIN = 72 // so often he hears of the smoke before he knows the camp, and after so many of his hours again
const STAGE = 100, STOPS = 6.5, PRINTS = 6 // metres: one part of the way to the smoke, how far from the fire he stops, and from where he sees prints
const TRUST = 3, FAST = 4, RUSH = 5 // what one day with him gives, what it costs when he comes fast, and how near that is
const SLICE = 8 // ms of the search in one pulse, and its last step can take as long again. The search ends long before she comes
const AFAR = 40 // metres: nearer than this her smoke is not far off
const BESIDE = 1.6 // metres: so near he comes to her, and not into her
const SOON = 2 * MINUTE // so long what she did when he came is still what he sees
const off = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.hypot(a[0] - b[0], a[1] - b[1])
const wayOf = (wary: number) => (wary >= SHY ? 2 : wary > CALM ? 1 : 0)
const cpu = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }

const NEW: Partial<Record<CampThing['what'], string>> = {
  frame: 'A row of leaning sticks stands at her camp. It was not there before.', cover: 'Leaves lie on the leaning sticks at her camp. They were not there before.',
  'drying rack': 'A rack of thin sticks stands at her camp. It was not there before.', heap: 'A heap of sticks lies at her camp. It was not there before.',
}
const IS_SMOKE = /\bsmoke\b/i, IS_PRINTS = /\b((foot|paw) ?)?(prints?|tracks|steps)\b/i, IS_CAMP = /\b(camp|(ring|circle) of stones|(fire|stone) ring)\b/i, IS_HER = /\b(raccoons?|her|she|stranger)\b/i
const AT_CAMP = /\b(bed|leaves|ash(es)?|fire|frame|sticks|roof|cover|rack|heap|shelter|stones)\b/i, MINE = /\b(my|own)\b/i
/** "Her camp" and "the bed of the raccoon" are things of hers, and not she. */
const isHers = (t: string) => IS_HER.test(t) && (IS_CAMP.test(t) || AT_CAMP.test(t)), isHer = (t: string) => IS_HER.test(t) && !isHers(t)

export class Other implements Part {
  readonly name = 'other' as const
  #l: Lends
  #file: string
  #f: OtherFile
  #search?: Work<Found | undefined>
  #events: string[] = [] // what he saw for the first time. It becomes an event at the next pulse
  #rush = '' // the end of the walk that was too fast
  #ran = -Infinity
  constructor(l: Lends) { this.#l = l; this.#file = join(l.dir, 'other.json'); const f = loadPart<OtherFile>(this.#file); this.#f = { v: 1, since: 0, knows: {}, times: 0, smokes: 0, stood: [], ...(f ?? { back: true }) } }
  /** Her file was broken. The land gives her place again, and what he heard says what he knows of her and since when she is there at least. Only what she knows of him is lost. */
  #again(now: number): Partial<OtherFile> {
    const { said } = this.#l.body.grown ?? {}, knows: OtherFile['knows'] = {}
    for (const k of ['smoke', 'prints', 'camp', 'her'] as const) { const at = said?.when(`other ${k}`); if (at !== undefined) knows[k] = at }
    return { knows, smokes: knows.smoke ? 1 : 0, since: Math.min(now - DAY, ...Object.values(knows)) }
  }
  get file(): OtherFile { return this.#f }

  // ---- what she does with him

  pulse(s: State, now: number): void {
    for (const e of this.#events.splice(0)) this.#l.body.changed(e)
    if (!this.#f.since) this.#set(this.#f.back ? this.#again(now) : { since: now })
    const o = this.#f.shown
    if (!o) return this.#comes(s, now)
    if (s.activity.kind === 'sleep') return
    const p = poseAt(s, now), me: Pt = [p.x, p.z]
    if (off(me, o.camp) > 90) return // none of her places is so far from her camp
    const h = otherAt(o, now, s), her: Pt = [h.x, h.z], d = off(me, her)
    if (d > NOTICES) return
    const last = o.near ? Math.max(o.near.at, o.near.till ?? 0) : -Infinity, a = s.activity, held: OtherShown['near'] = { at: now, from: me, p: her }
    // He runs at her.
    const end = a.kind === 'walk' && !a.soft && !a.relief ? a.path.at(-1)! : undefined, rush = end && off(end, her) < RUSH ? end.join() : ''
    if (rush && rush !== this.#rush) { this.#rush = rush; this.#ran = now; this.#trust(-FAST); this.#see(held); return }
    const way = wayOf(o.wary)
    if (this.#f.day !== dayOf(now)) { this.#set({ times: this.#f.times + 1, day: dayOf(now) }); this.#trust(TRUST) } // once a day
    if (now > last + NEAR_FOR) { this.#see(now < minds(o) + HOUR ? held : { at: now, from: me }); return } // held: she was still on her way back
    if (wayOf(this.#f.shown!.wary) !== way) { this.#see(held); return } // she is another one to him from now on, and she begins from where she stands
    if (o.wary >= SHY && d < RUSH && now - o.near!.at > MINUTE && off(me, o.near!.from) > 2) { // he comes after her: she goes on
      const then = otherAt({ ...o, near: held }, now + NEAR_FOR / 2, s)
      if (off([then.x, then.z], her) > 2) { this.#see(held); return }
    }
    if (now - last > NEAR_FOR / 3) this.#see({ ...o.near!, till: now })
  }
  #trust(by: number) { const b = this.#f.being!, trust = Math.min(100, Math.max(0, b.trust + by)); this.#set({ being: { ...b, trust, met: true }, shown: { ...this.#f.shown!, wary: Math.round(100 - trust) / 100 } }) }
  #see(near: NonNullable<OtherShown['near']>) { this.#set({ shown: { ...this.#f.shown!, near } }) }

  /** She looks for a place while he lives on, and she comes one whole day later, while he sleeps. */
  #comes(s: State, now: number) {
    if (this.#f.place === undefined) {
      if (!this.#f.sought || off(this.#f.sought.home, homeOf(s)) > 20) { this.#search = undefined; this.#f = { ...this.#f, sought: unsought(s) } } // he lives somewhere else by now
      this.#search ??= campAhead(s, this.#f.sought)
      let done: Partial<OtherFile> = {} // what the search has done so far goes to the disk each time
      for (const from = cpu(); cpu() - from < SLICE;) { const r = this.#search.next(); if (r.done) { this.#search = undefined; done = { place: r.value ?? null, sought: undefined }; break } }
      this.#set(done)
    }
    const { place, since } = this.#f
    if (!place || now - since < DAY || s.activity.kind !== 'sleep') return
    if (off(homeOf(s), place.camp) < 120 || off([s.x, s.z], place.camp) < 120) { const { place: _, ...rest } = this.#f; this.#f = rest; this.#set({}); return } // he lives somewhere else by now
    const { camp, spots, ways, road } = place, { back, knows } = this.#f, came = back && Object.keys(knows).length ? since : now, shown: OtherShown = { camp, came, spots, ways, wary: 1, ...(knows.camp && { known: true as const }) }
    this.#set({ place: undefined, road, being: { id: 'raccoon', kind: 'raccoon', home: camp, came, trust: 0, met: false }, shown, back: undefined, ...(knows.camp && { stood: campAt(shown, now).map(c => c.what) }) })
  }

  // ---- what he sees of her

  #sees(s: State, now: number, me: Pt, at: Pt, high: number, far: number) { return sees({ x: me[0], z: me[1], heading: 0, wide: Math.PI }, at, high, far, Math.min(1, clearness(now, s))) }
  #print(s: State, now: number, me: Pt): Pt | undefined { // in the dark only the ones right before him. Hard rain takes them away
    const o = this.#f.shown!
    if (off(me, o.camp) > 60 || rainAt(now, s) > 0.5) return
    return printsAt(o, now).find(p => off(p, me) < (isLight(now, s) ? PRINTS : 1.5) && off(p, homeOf(s)) > 60)
  }
  #her(s: State, now: number, me: Pt): Pt | undefined { if (!HER) return; const { x, z } = otherAt(this.#f.shown!, now, s); return this.#sees(s, now, me, [x, z], 0.7, NOTICES) ? [x, z] : undefined }
  #camp(s: State, now: number, me: Pt): boolean { return this.#sees(s, now, me, this.#f.shown!.camp, 0.6, NOTICES) }

  tell(s: State, now: number): Fact[] {
    const o = this.#f.shown, { knows } = this.#f, out: Fact[] = [], spots = o && [o.camp]
    if (!o) return out
    const p = poseAt(s, now), me: Pt = [p.x, p.z], d = off(me, o.camp)
    if (!knows.camp && this.#f.smokes < SMOKES && d > AFAR && seesSmoke(o, s, now)) out.push({ key: 'other smoke', text: this.#smokeWords(s, me), weight: 0.8, again: AGAIN, spots })
    if (d > 90) return out
    if (!knows.prints && this.#print(s, now, me)) out.push({ key: 'other prints', text: this.#printWords(s, now), weight: 0.97, spots })
    const camp = this.#camp(s, now, me)
    if (camp && !knows.camp) out.push({ key: 'other camp', text: this.#campWords(s, now), weight: 0.95, spots })
    if (camp && knows.camp) for (const c of campAt(o, now)) { const text = NEW[c.what]; if (text && c.done > 0.3 && !this.#f.stood.includes(c.what)) { out.push({ key: `other new ${c.what}`, text, weight: 0.6, spots }); break } }
    if (this.#her(s, now, me)) {
      if (now - this.#ran < SOON && o.wary >= SHY && knows.her) out.push({ key: `other fast ${dayOf(now)}`, text: 'You come near fast, and the other raccoon goes away from you.', weight: 0.92, spots })
      if (!knows.her || dayOf(knows.her) !== dayOf(now)) out.push({ key: knows.her ? `other her ${dayOf(now)}` : 'other her', text: this.#herWords(s, now), weight: 0.9, spots })
    }
    return out
  }
  told(keys: readonly string[], now: number): void {
    for (const k of keys) {
      if (k === 'other smoke') { this.#set({ smokes: this.#f.smokes + 1 }); this.#knew('smoke', now) } else if (k === 'other prints') this.#knew('prints', now)
      else if (k === 'other camp') this.#knew('camp', now); else if (k.startsWith('other her')) this.#knew('her', now)
      else if (k.startsWith('other new ')) this.#set({ stood: [...new Set([...this.#f.stood, k.slice(10)])] })
    }
  }
  /** He knows it from now on. The first time is an event of his life. */
  #knew(what: keyof OtherFile['knows'], now: number) {
    if (this.#f.knows[what]) return
    this.#set({ knows: { ...this.#f.knows, [what]: now }, ...(what === 'camp' && { stood: campAt(this.#f.shown!, now).map(c => c.what), shown: { ...this.#f.shown!, known: true as const } }) })
    this.#events.push({ smoke: 'Saw smoke far away', prints: 'Saw footprints in the ground', camp: 'Saw a camp with a ring of stones', her: 'Saw a second raccoon' }[what])
  }

  /** For walk_to: "smoke" gives a point one stage (110 m at most) on the way to it, first to her water and then to her camp. "camp" and "raccoon" give the camp, only when he has seen it, or her, when she is in sight. */
  find(target: string, s: State, now: number): Pt | undefined { return this.way(target, s, now)?.to }
  /** The same with the name of where he comes to, so that no answer says he is at the smoke or at her when he is not. */
  way(target: string, s: State, now: number): { to: Pt; name: string; face: Pt } | undefined {
    const o = this.#f.shown, { knows, road } = this.#f
    if (!o || !road || MINE.test(target)) return
    const p = poseAt(s, now), me: Pt = [p.x, p.z], there = off(me, o.camp) < STOPS + 1.5, camp = { to: this.#stop(road, me), name: 'the camp', face: o.camp }
    if (HER && isHer(target) && (knows.her || knows.camp)) {
      const her = this.#her(s, now, me), d = her && off(her, me)
      return her ? { to: d! < BESIDE ? me : [her[0] + ((me[0] - her[0]) * BESIDE) / d!, her[1] + ((me[1] - her[1]) * BESIDE) / d!], name: 'the raccoon', face: her } : knows.camp && !there ? camp : undefined // at her camp he sees that she is not there
    }
    if ((IS_CAMP.test(target) || isHers(target)) && knows.camp) return camp
    if (!IS_SMOKE.test(target) || !(knows.smoke || seesSmoke(o, s, now))) return
    if (knows.camp) return camp
    const water = o.ways[0]!.at(-1)!, last = road.findLastIndex(q => off(q, water) < 0.1)
    if (off(me, water) < PRINTS || off(me, o.camp) < 30) return { ...camp, name: 'where the smoke goes up' }
    const on = (to: Pt) => ({ to, name: 'a place on the way to the smoke', face: o.camp })
    let next: Pt | undefined
    for (let i = 1; i <= last; i++) { const a = road[i - 1]!, b = road[i]!, n = Math.max(1, Math.ceil(off(a, b) / 4)); for (let k = 0; k <= n; k++) { const q: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; if (off(q, me) <= STAGE) next = q } }
    if (next && off(next, me) > 3) return on(next)
    const d = off(me, water), k = Math.min(1, STAGE / d)
    return on([me[0] + (water[0] - me[0]) * k, me[1] + (water[1] - me[1]) * k])
  }
  /** Before her camp, on his side of it when he is there already, else where the way comes in. */
  #stop(road: Pt[], me: Pt): Pt {
    const c = this.#f.shown!.camp, d = off(me, c)
    if (d < STOPS + 1.5) return [...me]
    for (let i = road.length - 1; i > 0; i--) if (off(road[i - 1]!, c) >= STOPS) { const a = road[i]!, b = road[i - 1]!, n = off(a, b) || 1; for (let m = 0; m <= n; m += 0.25) { const q: Pt = [a[0] + ((b[0] - a[0]) * m) / n, a[1] + ((b[1] - a[1]) * m) / n]; if (off(q, c) >= STOPS) return q } }
    return road[0]!
  }

  /** For look_at: what he sees of the smoke, the prints, the camp or her from where he stands. undefined: nothing of it is in sight. */
  look(target: string, s: State, now: number): string | undefined {
    const o = this.#f.shown
    if (!o || MINE.test(target)) return
    const p = poseAt(s, now), me: Pt = [p.x, p.z], turn = (at: Pt) => { if (s.activity.kind !== 'walk' && off(at, me) > 0.2) this.#l.body.face(at) }
    if (IS_SMOKE.test(target)) {
      if (!seesSmoke(o, s, now)) return
      turn(o.camp); this.#knew('smoke', now)
      return `The smoke ${off(me, o.camp) > AFAR ? 'far off ' : ''}is thin and grey. ${wind(now, s) > 0.4 ? 'The wind bends it' : 'It goes straight up'}, and it comes from one spot.`
    }
    if (off(me, o.camp) > 90) return
    const print = IS_PRINTS.test(target) ? this.#print(s, now, me) : undefined
    if (print) { turn(print); this.#knew('prints', now); return this.#printWords(s, now) }
    const her = isHer(target) ? this.#her(s, now, me) : undefined
    if (her) { const says = this.#herWords(s, now); turn(her); this.#knew('her', now); return says }
    const his = s.built.some(b => !b.held && off([b.x, b.z], me) < 12)
    if (!(IS_CAMP.test(target) || isHers(target) || (!his && off(me, o.camp) < 9 && AT_CAMP.test(target))) || !this.#camp(s, now, me)) return
    const says = this.#campWords(s, now, true)
    turn(o.camp); this.#knew('camp', now)
    this.#set({ stood: campAt(o, now).map(c => c.what) })
    return says
  }

  // ---- in words

  #smokeWords(s: State, me: Pt): string {
    const { camp } = this.#f.shown!, d = off(me, camp), on = (m: number): Pt => [me[0] + ((camp[0] - me[0]) * m) / d, me[1] + ((camp[1] - me[1]) * m) / d]
    let where = ''
    for (let m = 1; m < Math.min(45, d - 45) && !where; m++) if (isWet(...on(m))) where = flowAt(...on(m)) ? 'beyond the stream, ' : 'beyond the water, '
    if (!where && knownPlaces(s).some(p => p.name === 'tall rocks' && [20, 30, 40, 50, 60, 70, 80].some(m => m < d - 60 && off(p.at, on(m)) < 7))) where = 'behind the tall rocks, '
    return `Far off, ${where}a thin line of smoke stands over the ${treesNear(...on(d - 8), 16).length ? 'trees' : 'land'}.`
  }
  #printWords(s: State, now: number) { return `Prints of paws like your own are in the ${yearAt(now, s).snow > 0.3 ? 'snow' : 'mud'}. You did not make them.` }
  #campWords(s: State, now: number, all = false): string {
    const o = this.#f.shown!, fire = fireAt(o, now, s), has = new Set(campAt(o, now).filter(c => c.done > 0.3).map(c => c.what)), fresh = now - o.came < DAY / 2, p = poseAt(s, now), near = off([p.x, p.z], o.camp) < 10 // from further away nobody knows if ash is warm
    const ring = fire === 'burns' ? 'A small fire burns in a ring of stones, and a bed of leaves lies beside it.' : `A ring of stones${fire === 'cold' && fresh ? '' : near ? ` with ${fire} ash` : ' with ash'}, and a bed of leaves beside it.`
    const more = !all ? '' : `${has.has('cover') ? ' Leaning sticks with leaves on them make a roof over the bed.' : has.has('frame') ? ' A row of leaning sticks stands over the bed.' : ''}${has.has('drying rack') ? ' A rack of thin sticks stands there too.' : ''}`
    return `${ring}${more}${this.#f.knows.her ? '' : ' Somebody lives here.'}`
  }
  #herWords(s: State, now: number): string {
    const o = this.#f.shown!, h = otherAt(o, now, s), { near } = o, soon = !!near && !near.p && now - near.at < SOON, was = soon ? otherAt({ ...o, near: undefined }, near.at, s) : h, who = this.#f.knows.her ? 'The other raccoon' : 'A raccoon', home = off([was.x, was.z], o.camp) < 6, ring = home && off([was.x, was.z], o.camp) < 1.6, burns = fireAt(o, now, s) === 'burns'
    const does = { sit: ring ? (burns ? 'sits by a small fire' : 'sits beside a ring of stones') : 'rests on a bed of leaves', tend: ring ? (burns ? 'puts sticks on a small fire' : 'bends over a ring of stones') : 'works with her paws', sleep: 'lies on a bed of leaves with her eyes closed', forage: 'digs in the ground', drink: 'drinks at the water', walk: 'walks there', watch: 'stands there' }[was.does]
    const minding = !!near && now <= minds(o)
    if (!minding || h.does === 'sleep') return `${who} ${does}.`
    if (o.wary <= CALM) return h.does === 'tend' || h.does === 'forage' ? `${who} goes on with her work while you stand there.` : `${who} ${does}. She sees you${h.does === 'walk' ? ', and she walks on' : ', and she stays there'}.`
    if (o.wary < SHY) return soon ? `${who} looks up and stays where she is.` : `${who} stays where she is and looks at you.`
    const end = otherAt(o, near!.at + NEAR_FOR / 2, s), goes = off([end.x, end.z], [h.x, h.z]) > 1.5, up = { sit: ring ? 'stands up' : 'gets up', sleep: 'gets up' }[was.does as string], edge = treesNear(end.x, end.z, 6).length ? 'goes to the edge of the trees' : 'goes some steps away'
    if (!soon) return goes ? `${who} ${edge} and looks back at you.` : `${who} stands there and watches you.`
    return `${who} ${was.does === 'sleep' ? 'lies on a bed of leaves' : does} and turns to you. She ${goes ? `${up ? `${up}, ` : ''}${edge} and watches you` : `${up ?? 'stands still'} and watches you`}.`
  }

  /** What he sees when a thing of his would stand in hers. undefined: there is room for it. */
  hers(at: { x: number; z: number } | null | undefined): string | undefined { const o = this.#f.shown; return o && at && off([at.x, at.z], o.camp) < ROOM + 1.5 ? 'The ring of stones and the bed of leaves are here, and there is no room for it.' : undefined }
  shows(): OtherShown | undefined { return this.#f.shown }
  /** She lives on by the clock, as the weather does. Only the day before she comes waits with him. */
  held(by: number): void { if (by > 0 && this.#f.since && !this.#f.shown) this.#set({ since: this.#f.since + by }) }
  wentBack(now: number, by: number): void { if (this.#f.since) { this.#f = setBack(this.#f, now, by); this.#search = undefined; this.#set({}); this.#ran = -Infinity } }
  close(): void { this.#search = undefined; this.#events = [] }
  #set(f: Partial<OtherFile>) { this.#f = { ...this.#f, ...f }; saveLater(this.#file, this.#f) }
}
