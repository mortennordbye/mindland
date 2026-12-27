/** What survived days teach him: wise.json in the folder of his life. Only with "wise". It reads what happens to him and makes marks and tallies of it. His dream makes rules of the tallies, and the ladder follows from all of them. */
import { join } from 'node:path'
import { wetAfter } from '../shared/body.ts'
import { DAY, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { plainOf, SKILLS, STUFF, stuff, stuffIn, type Skill } from '../shared/craft.ts'
import { exposure, skillAt, type Built } from '../shared/made.ts'
import { BAD_TIME, EDGES, needStep } from '../shared/need.ts'
import { HARD, LEAST_NIGHT, underAt } from '../shared/nights.ts'
import { dryUnder } from '../shared/own.ts'
import { degreesAt, wetness } from '../shared/seasons.ts'
import { signsOf } from '../shared/signs.ts'
import { didFail, poseAt, roundAt, STEP, type State } from '../shared/state.ts'
import { driesUp, hangsOn, inOn, isDried, isUnder, roofOver } from '../shared/store.ts'
import { earned, GRADES, newWise, nextOf, MOST_RULES, type Count, type Grade, type MarkKind, type Rule, type Wise, type WiseShown } from '../shared/wise.ts'
import { isDeed } from '../shared/speech.ts'
import { better, further } from './better.ts'
import { plainly } from './daylist.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { againSays, AT_ONCE, ateSays, badSays, bedSays, builtSays, burnsSays, count, dangerSays, driedSays, eveOf, fireSays, groundSays, hold, hungerEnds, hungerSays, isOpen, leftSays, mark, MARK, near, NIGHTLY, nightly, oftenOf, openSays, restSays, roofSays, saysWhy, slidSays, stayedSays, trapSays, turnedSays, waySays, WELL_AFTER, type Said } from './wise-marks.ts'
import { seed } from './wise-seed.ts'

type Food = { id: string; what: string; where: string }
/** One sleep. warm, air: the least of it. bed: he lay soft. roof: all the time under his own cover. fire: one that burned beside him when he lay down. held: how long the world waited in it. foods: what he had left near him. hung: what hung from the leaning sticks there. */
type Sleep = { at: number; warm: number; air: number; bed: boolean; bare?: 'ground' | 'floor'; roof: boolean; fire?: string; foods: Food[]; hung?: { id: string; what: string }[]; held?: number }
/** What this file must know from one event to the next. It is in the file, so a new start of the program counts nothing twice and forgets nothing. */
export type Memo = {
  sleep?: Sleep
  /** The night of one evening, all its sleeps together. */
  night?: { eve: number; under: number; all: number; air: number; warm: number; did: string[] }
  /** When he lay down for his last night. */
  lay?: number
  /** Each food that he has: how much, and since when, as the mean of all of it. */
  stock: Record<string, { n: number; at: number }>
  eat?: { what: string; n: number; start: number; before: number; since?: number; sick?: true }
  /** What he ate, and nobody knows yet if he stays well. */
  waits: { what: string; n: number; at: number }[]
  traps: Record<string, { at: number; n: number }>
  rain?: { at: number; last: number; wet: number; most: number; roof: boolean; open: boolean; in?: Under } // roof, open: was he so all the time. in: since when he is under a roof without a break
  /** What hung through a night and is counted, so that one bunch counts once. */
  stays?: string[]
  fires: Record<string, number>
  hungry: number
  sick?: { at: number; rest: number; seen: number; by?: string }
  danger?: string
  failed: { act: string; of: string[]; at: number }[]
  laid?: { what: string; on: string }
  noFlame?: true
  /** The night of his last rule. */
  proved?: number
  /** His rules as they stand in his thoughts. They change at night, or when one falls. */
  says: string[]
  /** What was not as he holds it, and he may not have heard it yet. */
  not: { key: string; text: string; at: number }[]
}
/** at: when he came under the roof, and how wet. most: the wettest that he was there. out: how wet he would be outside, as his body counts it, and open: the wettest of that. fell: the rain that came down on him, and falls: the rain outside in the same time. In a long rain even a few drops make him as wet as one outside, and then only these tell the two apart. seen: until when it is counted. */
type Under = { at: number; wet: number; most: number; out?: number; open?: number; fell?: number; falls?: number; seen?: number }
export type WiseFile = Wise & { memo: Memo }

const NEAR = 3, SEES = 14 // metres: he sees into the trap, and he sees what lies there
const COLD_AIR = 3, COLD_BODY = 30, WARM_BODY = 40, FROST = 0
const LESS = 0.5 // half of what it is outside, or less: that is much less
const WET = 0.1, SHOWER = HOUR, OVER = HOUR // how wet he gets in a rain and is still dry, the least rain that counts, and how long it is dry before the rain is over
const DAYS_LATER = 2 * DAY, NEWS = DAY, FAILED_LONG = 6 * DAY, MOST_FAILED = 12, MOST_OPEN = 8, LONG_RULE = 140 // letters. A rule that is longer is refused and never cut: the half of it can say something else
const SIGN = 'sign ', SIGN_AGAIN = 24 // hours
const BASIC: ReadonlySet<Skill> = new Set(['building', 'crafting', 'making fire', 'fishing', 'cooking'])
/** For the owner: how far a skill is, by the steps that he feels himself. */
const HOW: [number, string][] = [[0.9, 'does it without a thought'], [0.75, 'is a master of it'], [0.5, 'is good at it'], [0.25, 'knows it'], [0.03, 'begins to know it'], [0, 'not learned']]
const isTrap = (b: Built) => b.what === 'fish trap' && !b.held && b.left <= 0
const nightOf = (now: number) => dayOf(now - DAY / 2) // from noon to noon
const memo = (now: number): Memo => ({ stock: {}, waits: [], traps: {}, fires: {}, hungry: now, failed: [], says: [], not: [] })
const isGroup = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)
/** A file that is not whole counts as none: then he starts again from what his life still proves. */
function read(file: string): WiseFile | undefined {
  const f = loadPart<WiseFile>(file), m = f?.memo
  const ok = f?.v === 1 && [f.marks, f.rules].every(Array.isArray) && isGroup(f.tallies) && Object.hasOwn(GRADES, f.grade!) && m && [m.stock, m.traps, m.fires].every(isGroup) && [m.waits, m.failed, m.says, m.not].every(Array.isArray) && Number.isFinite(m.hungry)
  return ok ? f as WiseFile : undefined
}

export class Wisdom implements Part {
  readonly name = 'wise' as const
  #b: Body
  #dir: string
  #file: string
  #f: WiseFile | undefined
  #dirty = false
  // As they were at the last pulse. After a new start the first pulse only looks.
  #seen: { ways: State['ways']; taken: State['taken']; news: State['news']; asked: unknown; dried: Set<string> } | undefined
  #shown: { key: string; is: WiseShown } | undefined
  constructor(l: Lends) { this.#b = l.body; this.#dir = l.dir; this.#file = join(l.dir, 'wise.json'); this.#f = read(this.#file) }

  // ---- what the others ask

  /** All of it. Before the first pulse of a life that has no file yet it is empty. */
  get file(): Wise { return this.#f ?? newWise() }
  /** His rules, as they stand in his thoughts: at most twelve, and the same words until the next night. */
  rulesOf(): string[] { return this.#f?.memo.says ?? [] }
  /** What has enough behind it for a rule, and has none yet. For the dream. */
  talliesOf(): { key: string; text: string }[] {
    const f = this.#f
    if (!f || f.memo.proved === nightOf(this.#b.now())) return []
    return Object.entries(f.tallies).filter(([k]) => isOpen(f, k)).sort(([k, a], [l, b]) => worth(f, l) - worth(f, k) || b.for - b.against - (a.for - a.against) || b.last - a.last).slice(0, MOST_OPEN)
      .map(([key, t]) => ({ key, text: `${t.text}${oftenOf(f, key)}` }))
  }
  /** A rule in his own words, from his dream. false: nothing that happened stands behind it, the words cannot reach him or do not say what comes of what, or this night has one already. */
  prove(key: string, words: string): boolean {
    const f = this.#f, now = this.#b.now(), says = plainly(words, LONG_RULE)
    if (!f || f.memo.proved === nightOf(now) || !says || !isOpen(f, key) || !saysWhy(says, f.tallies[key]!.text)) return false
    hold(f, key, says, now)
    f.memo.proved = nightOf(now)
    this.#words(now); this.#climbs(); this.#keep()
    return true
  }
  gradeOf(): Grade { return this.#f?.grade ?? 0 }
  shows(): WiseShown | undefined {
    const f = this.#f, s = this.#b.state, now = this.#b.now()
    if (!f) return
    const is: WiseShown = {
      grade: f.grade, next: nextOf(f), rules: standingIn(f).map(r => ({ words: r.words, for: r.for, firm: r.is === 'firm' })),
      skills: SKILLS.map(name => ({ name, at: skillAt(s.skills[name], now) })).filter(o => BASIC.has(o.name) || o.at >= 0.03).map(({ name, at }) => ({ name, word: HOW.find(([from]) => at >= from)![1] })),
    }, key = JSON.stringify(is)
    if (this.#shown?.key !== key) this.#shown = { key, is }
    return this.#shown!.is
  }

  /** One thing that was not as he holds it, once. And what he sees because of what he lived through: two at most, and the same one again only after a day. */
  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep') return []
    const not = (this.#f?.memo.not ?? []).filter(o => now - o.at < NEWS).map(o => ({ key: `wise ${o.key} ${o.at}`, text: o.text, weight: 0.5 }))
    const heard = (key: string) => { const at = this.#b.grown?.said?.when(SIGN + key); return at !== undefined && now - at < SIGN_AGAIN * HOUR }
    return [...not, ...signsOf(s, now, this.file, heard, this.#b.grown?.needs?.stores).map(o => ({ key: SIGN + o.key, text: o.text, weight: 0.45, again: SIGN_AGAIN }))]
  }
  told(keys: readonly string[], _now: number): void { const m = this.#f?.memo; if (m?.not.some(o => keys.includes(`wise ${o.key} ${o.at}`))) { m.not = m.not.filter(o => !keys.includes(`wise ${o.key} ${o.at}`)); this.#keep() } }

  // ---- what happens

  pulse(s: State, now: number, event?: string): void {
    if (!this.#f) { this.#f = { ...newWise(), memo: memo(now) }; seed(this.#f, this.#dir, s, now); this.#words(now); this.#climbs(); this.#dirty = true }
    const deed = event && isDeed('', event) ? event : ''
    this.#ate(s, now, deed)
    this.#stock(s, now)
    this.#sleeps(s, now)
    this.#ill(s, now, deed)
    this.#weather(s, now)
    this.#fires(s, now, deed)
    this.#traps(s, now)
    this.#works(s, now, deed)
    this.#lands(s, now, deed)
    this.#fed(s, now)
    const m = this.#m, not = m.not.filter(o => now - o.at < NEWS)
    if (not.length < m.not.length) { m.not = not; this.#dirty = true }
    if (this.#dirty) { this.#climbs(); this.#keep() }
  }
  get #m(): Memo { return this.#f!.memo }
  #mark(kind: MarkKind, now: number, text: string, more?: Count[]) { mark(this.#f!, kind, now, text, more); this.#dirty = true }
  /** Events for the tallies. When one is against a rule that he holds, he hears of it. */
  #count(all: readonly (Said | undefined)[], now: number) {
    for (const o of all) {
      const hit = o && count(this.#f!, o, now)
      if (!o) continue
      this.#dirty = true
      if (!hit) continue
      const fell = hit.is === 'fallen'
      this.#m.not = [...this.#m.not.filter(n => n.key !== o.key), { key: o.key, text: `${fell && hit.against > 1 ? 'Again it was not so' : 'This time it was not so'}. ${o.text}`, at: now }]
      if (fell) this.#words(now)
    }
  }
  #climbs() {
    const f = this.#f!, to = earned(f)
    if (to === f.grade) return
    f.grade = to; this.#dirty = true
    further(this.#b, to)
  }
  /** What stands in his thoughts from now on, each one whole. */
  #words(now: number) { this.#m.says = standingIn(this.#f!).map(r => r.words); this.#dirty = true }

  /** From the first bite until he knows how it was for him. */
  #ate(s: State, now: number, deed: string) {
    const m = this.#m, a = s.activity
    if (a.kind === 'eat' && !a.dish && STUFF[a.what] && (m.eat?.start !== a.start || m.eat.what !== a.what)) {
      const had = m.stock[a.what], left = stockOf(s)[a.what] ?? 0
      m.eat = { what: a.what, n: Math.max(1, Math.round(a.food / stuff(a.what).food!)), start: a.start, before: s.body.food, ...(had && left < had.n && { since: had.at }) }; this.#dirty = true
    }
    const e = m.eat
    if (e && deed.startsWith('Became ill from ')) { e.sick = true; this.#dirty = true }
    if (e && deed.startsWith('Ate ')) {
      delete m.eat; this.#dirty = true
      if (e.sick) { const says = ateSays(e.what, e.n, true); this.#count(says, now); m.waits = []; if (m.sick) m.sick.by = says[0]!.key } else if (!s.body.sick) {
        const same = m.waits.find(o => o.what === e.what && now - o.at < AT_ONCE)
        if (same) same.n += e.n; else m.waits.push({ what: e.what, n: e.n, at: now })
        if (needStep('food', e.before) >= 3) this.#count(hungerSays(e.what, s.body.food >= EDGES.food[1]!), now)
      }
      if (e.since !== undefined && !e.sick) {
        if (isDried(e.what) && now - e.since >= DAYS_LATER) this.#mark('stored', now, MARK.dried(e.what), ['dried'])
        else {
          if (m.lay !== undefined && e.since < m.lay) this.#mark('stored', now, MARK.stored(e.what))
          if (now - e.since >= DAYS_LATER && Object.hasOwn(this.#f!.tallies, `bad ${e.what}`)) this.#count([badSays(e.what, false)], now)
        }
      }
    }
    if (s.body.sick && m.waits.length) { m.waits = []; this.#dirty = true } // nobody knows which of them it was
    for (const o of m.waits.filter(o => now - o.at >= WELL_AFTER)) { m.waits = m.waits.filter(p => p !== o); this.#count(ateSays(o.what, o.n, false), now); this.#dirty = true }
  }
  /** What he has of each food, and since when. What he takes from a heap is on its way to his paws for a short time. */
  #stock(s: State, now: number) {
    const m = this.#m, has = stockOf(s), a = s.activity, busy = a.kind === 'gather' ? a.what : ''
    for (const k of new Set([...Object.keys(has), ...Object.keys(m.stock)])) {
      const n = has[k] ?? 0, was = m.stock[k]
      if (n === (was?.n ?? 0) || (k === busy && n < (was?.n ?? 0))) continue
      if (!n) delete m.stock[k]; else m.stock[k] = !was ? { n, at: now } : n > was.n ? { n, at: (was.at * was.n + now * (n - was.n)) / n } : { n, at: was.at }
      this.#dirty = true
    }
  }
  #sleeps(s: State, now: number) {
    const m = this.#m, a = s.activity, was = m.sleep
    if (was && (a.kind !== 'sleep' || a.start !== was.at)) { delete m.sleep; this.#dirty = true; this.#woke(s, was, now) }
    if (a.kind !== 'sleep') return
    const p = poseAt(s, now), roof = !!roofOver(s.built, p) || s.built.some(b => dryUnder(b, p.x, p.z) > 0.5), air = degreesAt(now, s), { warm } = s.body
    if (!m.sleep) {
      const { on, lack } = underAt(s, now, p), fire = s.fires.find(f => f.until > now && Math.hypot(f.x - p.x, f.z - p.z) < SEES)
      m.sleep = { at: a.start, warm, air, bed: lack < HARD, ...(on !== 'layer' && lack >= 0.8 && { bare: on }), roof, ...(fire && { fire: fire.id }), foods: foodsOf(s, p), hung: hungOf(s, p) }; this.#dirty = true
    } else if (warm < m.sleep.warm || air < m.sleep.air || roof !== m.sleep.roof) { Object.assign(m.sleep, { warm: Math.min(warm, m.sleep.warm), air: Math.min(air, m.sleep.air), roof: roof && m.sleep.roof }); this.#dirty = true }
  }
  /** What the sleep that is over was for him. More sleeps after one evening are one night. */
  #woke(s: State, o: Sleep, now: number) {
    const m = this.#m, long = now - o.at - (o.held ?? 0), eve = eveOf(o.at)
    this.#words(now)
    if (!nightly(o.at)) return
    const n = m.night = { eve, under: 0, all: 0, air: Infinity, warm: Infinity, did: [], ...(m.night?.eve === eve && m.night) }, once = (what: string, ok: boolean, then: () => void) => { if (ok && !n.did.includes(what)) { n.did.push(what); then() } }
    n.all += long; if (o.roof) n.under += long
    n.air = Math.min(n.air, o.air); n.warm = Math.min(n.warm, o.warm)
    const whole = LEAST_NIGHT * HOUR
    once('night', n.under >= whole, () => this.#mark('night', now, MARK.night))
    once('cold', n.all >= whole && (n.air < COLD_AIR || n.warm < COLD_BODY), () => this.#mark('cold', now, n.air < FROST ? MARK.frost : MARK.cold, n.air < FROST ? ['frost'] : []))
    if (long < whole) return
    m.lay = o.at
    if (o.air < COLD_AIR && o.bed && o.roof) this.#count([bedSays(o.warm >= WARM_BODY)], now)
    if (o.bare && this.#b.grown?.needs?.sore(now)) this.#count([groundSays(o.bare)], now)
    if (o.fire) this.#count(burnsSays(s.fires.some(f => f.id === o.fire && f.until > now)), now)
    this.#stayed(s, o.hung ?? [], now)
    // One place says one thing in a morning: something is gone, or all of it is there.
    const by = Map.groupBy(o.foods.filter(f => f.where), f => f.where)
    for (const [where, all] of by) this.#count(leftSays(where, all.every(f => s.heaps.some(h => h.id === f.id && h.has[f.what]))), now)
  }
  /** What slid down from the leaning sticks once, and now hung there until the morning. */
  #stayed(s: State, all: readonly { id: string; what: string }[], now: number) {
    const m = this.#m, key = `slides ${STICKS}`, slid = Object.hasOwn(this.#f!.tallies, key) ? this.#f!.tallies[key]!.text : '', up = all.filter(o => s.heaps.some(h => h.id === o.id && h.in && h.has[o.what]) && slid.includes(` ${plainOf(o.what)} `)), ids = up.map(o => `${o.id} ${o.what}`), fresh = up.find(o => !m.stays?.includes(`${o.id} ${o.what}`))
    if (fresh) this.#count([stayedSays(fresh.what, STICKS)], now)
    if (ids.length) m.stays = ids; else delete m.stays
  }
  #ill(s: State, now: number, deed: string) {
    const m = this.#m, a = s.activity
    if (s.body.sick && !m.sick) { m.sick = { at: now, rest: 0, seen: now }; this.#mark('ill', now, MARK.ill) }
    if (m.sick) {
      if (a.kind === 'sleep' || a.kind === 'rest') m.sick.rest += Math.max(0, now - m.sick.seen)
      m.sick.seen = now; this.#dirty = true
      if (!s.body.sick) { const { at, rest } = m.sick; delete m.sick; this.#mark('healed', now, MARK.healed); this.#count([restSays(rest * 3 >= now - at)], now) }
    }
    const from = /^Was (?:in danger|almost dead) from (.+)$/.exec(deed)?.[1]
    if (from) { m.danger = from; this.#dirty = true; if (from === 'illness' && m.sick?.by) near(this.#f!, m.sick.by, now) }
    if (m.danger && /^Was (alive and )?out of danger/.test(deed)) { const says = dangerSays(m.danger); delete m.danger; this.#count([says], now); near(this.#f!, says.key, now) }
    if (BAD_TIME.test(deed) && /^\w+ hungry/.test(deed)) { const by = /\. (.+) ended it$/.exec(deed)?.[1]; if (by) this.#mark('hunger', now, hungerEnds(by)) }
  }
  /** A rain from its first drop until it is dry again for some time. */
  #weather(s: State, now: number) {
    const m = this.#m, o = m.rain, p = s.activity.kind === 'walk' || s.activity.kind === 'sleep' ? poseAt(s, now) : s
    if (wetness(now, s) > 0.1) {
      const roof = !!roofOver(s.built, p), open = exposure(s.built, p.x, p.z).rain > 0.5 // a cave and a thick tree keep some of it off
      if (!o) m.rain = { at: now, last: now, wet: s.body.wet, most: 0, roof, open, ...(roof && { in: { at: now, wet: s.body.wet, most: s.body.wet, seen: now } }) }
      else { o.last = now; o.most = Math.max(o.most, s.body.wet - o.wet); o.roof &&= roof; o.open &&= open; if (roof) { o.in ??= { at: now, wet: s.body.wet, most: 0, seen: now }; o.in.most = Math.max(o.in.most, s.body.wet); outside(s, now, p, o.in) } else delete o.in }
      this.#dirty = true
    } else if (o && now - o.last >= OVER) {
      delete m.rain; this.#dirty = true
      if (o.last - o.at < SHOWER) return
      // Dry is who was dry all the time. Who came in wet and got no wetter was only under a roof.
      const dry = o.wet + o.most < WET, wetter = o.most >= WET, i = o.in && o.last - o.in.at >= SHOWER / 2 ? o.in : undefined, got = i ? i.most - i.wet : 0, out = i ? (i.open ?? i.wet) - i.wet : 0
      if (dry) this.#mark('rain', now, MARK.dry); else if (i && (i.fell ?? 0) <= (i.falls ?? 0) * LESS) this.#mark('rain', now, got < WET ? MARK.waited : got <= out * LESS ? MARK.less : MARK.under)
      if (dry || wetter) { if (o.roof) this.#count([roofSays(dry)], now); else if (o.open) this.#count([openSays(!dry)], now) }
    }
  }
  #fires(s: State, now: number, deed: string) {
    const m = this.#m, lit = deed === 'Made a fire'
    for (const f of s.fires) if (f.until > now) {
      if (m.fires[f.id] === undefined) { m.fires[f.id] = now; this.#dirty = true }
      const h = hourOf(now), from = m.fires[f.id]!
      if (h >= 5 && h < 12 && now - from >= (h + 2) * HOUR) { m.fires[f.id] = now; this.#dirty = true; this.#mark('fire', now, MARK.burned, ['burned']) } // from the late evening until the morning. The next night begins anew
    }
    for (const id in m.fires) if (!s.fires.some(f => f.id === id && f.until > now)) { delete m.fires[id]; this.#dirty = true }
    if (!lit && deed !== 'Tried to make a fire') return
    this.#count(fireSays(lit, wetness(now, s) > 0.1 && exposure(s.built, s.x, s.z).rain > 0.5), now)
    if (lit) { this.#mark('fire', now, m.noFlame ? MARK.flame : MARK.fire, m.noFlame && ['turned']); delete m.noFlame } else { m.noFlame = true; this.#dirty = true }
  }
  /** He looks into his trap when he stands at it, and what goes out of it then goes into his paws. */
  #traps(s: State, now: number) {
    const m = this.#m, at = s.activity.kind !== 'walk' && s.activity.kind !== 'sleep' && s.activity.kind !== 'apart'
    for (const t of s.built.filter(isTrap)) {
      const n = s.heaps.find(h => h.in === t.id)?.has.fish?.n ?? 0, o = m.traps[t.id], here = at && Math.hypot(t.x - s.x, t.z - s.z) < NEAR
      if (!o) { m.traps[t.id] = { at: now, n }; this.#dirty = true; continue }
      if (here) {
        if (n < o.n && !n) { this.#mark('trap', now, MARK.trap); better(this.#b, 'fishing') }
        if (now - o.at >= NIGHTLY && dayOf(now) > dayOf(o.at) && n >= o.n) this.#count([trapSays(n > 0)], now)
      }
      if (n !== o.n || (here && now - o.at > HOUR)) { m.traps[t.id] = { at: here ? now : o.at, n }; this.#dirty = true }
    }
    for (const id in m.traps) if (!s.built.some(b => b.id === id)) { delete m.traps[id]; this.#dirty = true }
  }
  /** What he finished, what he found out, and what did not work before it did. */
  #works(s: State, now: number, deed: string) {
    const m = this.#m, had = this.#seen?.ways, turned: string[] = []
    if (didFail(deed)) {
      const [, act = '', things = ''] = /^Tried to (\w+) (.+)\. It did not work$/.exec(deed) ?? [], of = [...new Set(things.split(/,| and /).map(stuffIn).filter(k => k !== undefined))].sort()
      if (of.length) { m.failed = [...m.failed.filter(o => now - o.at < FAILED_LONG && !(o.act === act && same(o.of, of))), { act, of, at: now }].slice(-MOST_FAILED); this.#dirty = true }
    }
    if (had && s.ways !== had) for (const w of s.ways) {
      if (w.times <= (had.find(o => o.key === w.key && o.by === w.by && same(o.of, w.of))?.times ?? 0)) continue
      if (w.key !== 'dried' || !s.heaps.some(h => h.has[`dried ${w.of[0]}`] && hangs(s, h.in))) this.#count([waySays(w.key, w.by, w.of)], now) // what dried where it hung, #lands counts
      const was = m.failed.find(o => o.act === w.by && same(o.of, w.of))
      if (was) { m.failed = m.failed.filter(o => o !== was); turned.push(turnedSays(was.act, was.of)); this.#dirty = true }
    }
    const name = /^(?:Built the|Made a thing:) (.+)$/.exec(deed)?.[1]
    if (name) this.#mark('work', now, builtSays(name))
    for (const t of turned) this.#mark('work', now, t, ['turned'])
  }
  /** What the land and his things answer: what he laid somewhere, what dried, went bad or grew again. */
  #lands(s: State, now: number, deed: string) {
    const m = this.#m, was = this.#seen, learns = this.#b.grown?.by('learns', l => l.file.asked), under = s.heaps.filter(h => hangs(s, h.in)), dried = new Set(under.flatMap(h => Object.keys(h.has).filter(isDried)))
    const what = /^Laid down (.+)$/.exec(deed)?.[1]
    if (what) { const k = stuffIn(what), on = s.built.filter(b => isUnder(b) && Math.hypot(b.x - s.x, b.z - s.z) < NEAR + 1)[0]; if (k) { m.laid = { what: k, on: on ? STICKS : '' }; this.#dirty = true } }
    if (was) {
      if (learns && learns !== was.asked && m.laid?.on) for (const [k, v] of Object.entries(learns)) if (k.startsWith('put down it slides down') && (was.asked as typeof learns | undefined)?.[k] !== v) { this.#count([slidSays(m.laid.what, m.laid.on)], now); delete m.laid; break }
      for (const k of dried) if (!was.dried.has(k) && !this.#carried(k)) this.#count([driedSays(k.slice('dried '.length))], now)
      for (const t of s.news) if (!was.news.includes(t) && /smells? bad\. You cannot eat that any more\.$/.test(t)) { const k = stuffIn(t.split(/ (in|on|under) /)[0]!); if (k) this.#count([badSays(k), driesUp(k) && s.built.some(b => hangsOn(b) && t.includes(` ${inOn(b, b.name, s.built)} `)) ? driedSays(k, false) : undefined], now) }
      if (s.taken !== was.taken) for (const [id, t] of Object.entries(s.taken)) {
        const old = was.taken[id], k = t.what
        if (old && old.left < 1 && k && k !== 'fish' && t.at - old.at >= DAY && !this.#b.grown?.by('learns', l => l.others(id, t.at) || l.others(id, old.at))) this.#count([{ ...againSays(k, true), daily: true }], now)
      }
      const gone = /^Walked to where (.+) (?:was|were)$/.exec(deed)?.[1], k = gone && stuffIn(gone)
      if (k && Object.entries(s.taken).some(([, t]) => t.what === k && now - t.at < 6 * DAY)) this.#count([againSays(k, false)], now)
    }
    this.#seen = { ways: s.ways, taken: s.taken, news: s.news, asked: learns, dried }
  }
  /** Did he have it before, so that it did not become dry here? */
  #carried(what: string): boolean { const o = this.#m.stock[what]; return !!o && this.#b.now() - o.at > 0 }
  /** The longest row of days without strong hunger. */
  #fed(s: State, now: number) {
    const f = this.#f!, m = f.memo
    if (needStep('food', s.body.food) >= 3) { if (now - m.hungry > HOUR) this.#dirty = true; m.hungry = now; return }
    const days = Math.floor((now - m.hungry) / DAY)
    if (days > (f.counts?.fed ?? 0)) { f.counts = { ...f.counts, fed: days }; this.#dirty = true }
  }

  // ---- his files and his clock

  /** For so long nothing happened to him. What he measures from then moves with it, and what is over stays. */
  held(by: number): void {
    const m = this.#f?.memo
    if (!m || !(by > 0)) return
    const on = <T extends { at: number }>(o: T): T => ({ ...o, at: o.at + by })
    m.hungry += by
    if (m.sleep) m.sleep.held = (m.sleep.held ?? 0) + by
    if (m.rain) { m.rain.at += by; m.rain.last += by; if (m.rain.in) { m.rain.in.at += by; if (m.rain.in.seen) m.rain.in.seen += by } }
    if (m.sick) { m.sick.seen += by; m.sick.at += by }
    m.waits = m.waits.map(on)
    for (const k in m.fires) m.fires[k]! += by
    this.#keep()
  }
  wentBack(now: number, by: number): void { if (this.#f) { this.#f = setBack(this.#f, now, by); this.#seen = undefined; this.#keep() } }
  close(): void {}
  #keep() { this.#dirty = false; saveLater(this.#file, this.#f) }
}
const STICKS = 'leaning sticks'
/** Is this a thing on which food dries by itself? */
const hangs = (s: State, id: string | undefined): boolean => !!id && s.built.some(b => b.id === id && hangsOn(b))
/** What hangs from the leaning sticks near him. */
const hungOf = (s: State, p: { x: number; z: number }) => s.heaps.filter(h => h.in && Math.hypot(h.x - p.x, h.z - p.z) < SEES && s.built.some(b => b.id === h.in && isUnder(b))).flatMap(h => Object.keys(h.has).map(what => ({ id: h.id, what })))
/** How wet he would be by now without the roof, by the rule of his body. */
function outside(s: State, now: number, p: { x: number; z: number }, i: Under): void {
  const here = roundAt(s, now, p), r = { ...here, fire: 0, roof: 0 }, lets = 1 - here.roof
  i.out ??= i.wet
  for (let t = i.seen ?? now; t < now;) { const step = Math.min(STEP, now - t); t += step; const rain = wetness(t, s), h = step / HOUR; i.falls = (i.falls ?? 0) + rain * h; i.fell = (i.fell ?? 0) + rain * lets * h; i.out = wetAfter(i.out, { ...r, rain }, h); i.open = Math.max(i.open ?? 0, i.out) }
  i.seen = now
}
const same = (a: readonly string[], b: readonly string[]) => [...a].sort().join() === [...b].sort().join()
/** What a rule is worth to him: one that keeps him from harm most, how a thing is made least, because his paws know that. */
const worth = (f: Wise, key: string): number => (f.tallies[key]?.hard ? 2 : key.startsWith('made ') ? 0 : 1)
/** At most twelve: the firm ones first, then what they are worth, then what was so most often, then the newest. In the order in which they became what they are, so that one more changes only the end. */
const standingIn = (f: Wise): Rule[] => f.rules.filter(r => r.is !== 'fallen').sort((a, b) => Number(b.is === 'firm') - Number(a.is === 'firm') || worth(f, b.key) - worth(f, a.key) || b.for - a.for || b.at - a.at).slice(0, MOST_RULES).sort((a, b) => a.at - b.at)
/** All food of his, in his paws and in his heaps. What swims in the trap is not his yet. */
function stockOf(s: State): Record<string, number> {
  const out: Record<string, number> = {}, traps = new Set(s.built.filter(b => b.what === 'fish trap').map(b => b.id))
  for (const g of [s.carry, ...s.heaps.filter(h => !h.id.startsWith('w') && !traps.has(h.in ?? '')).map(h => h.has)]) for (const [k, b] of Object.entries(g)) if (STUFF[k]?.food) out[k] = (out[k] ?? 0) + b.n
  return out
}
/** The food that lies near him, and where. What is almost bad is not in it: that goes by itself. */
function foodsOf(s: State, p: { x: number; z: number }): Food[] {
  return s.heaps.filter(h => !h.id.startsWith('w') && Math.hypot(h.x - p.x, h.z - p.z) < SEES).flatMap(h => {
    const b = s.built.find(b => b.id === h.in), where = !h.in ? 'on the ground' : !b || b.what === 'fish trap' || b.what === 'own' ? '' : inOn(b, b.what, s.built)
    return where ? Object.entries(h.has).filter(([k, g]) => STUFF[k]?.food && g.old < 0.6).map(([what]) => ({ id: h.id, what, where })) : []
  })
}
