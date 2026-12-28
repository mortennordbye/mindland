/**
 * The field of "farm": each crop has a seed of its own, it grows in five stages, and weeds, tired earth, birds, a hare, a mouse and his own animals take from it. A fence that is closed all round keeps out what cannot fly.
 * The rows stay in world.json as before: what stands there, when it was sown, how far it is and how wet it is. All else is in farm.json in the folder of his life. So an older program, or a life without the switch, goes on with the same rows by the old rule.
 * What he does with the harvest is in farm-stuff.ts, the fences are in farm-fence.ts, and the pure rules are in src/shared/farm.ts.
 */
import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { list, parse, some, stuff } from '../shared/craft.ts'
import { DAYS, FIELD, partOf, speed, stageOf, tires, yieldOf, type BedShown, type FarmShown, type FieldCrop, type Grown, type RowShown, type WildShown } from '../shared/farm.ts'
import { canReach, waterNear, type Pt } from '../shared/land.ts'
import { distanceTo, exposure, hash, homeAt, walkable, type Built, type Crop } from '../shared/made.ts'
import { sourcesNear, type Source } from '../shared/nature.ts'
import { isOwn } from '../shared/own.ts'
import { degreesAt, isLight, rainAt, yearAt, yearDay } from '../shared/seasons.ts'
import { poseAt, type Row, type State } from '../shared/state.ts'
import { openedLand } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { closed, free, inside, isFence, PIECE, swung, type Ring, type Slot } from './farm-fence.ts'
import { cropOf, FarmStuffs, FRUIT, SEED_OF, SOWS, type FarmStuff } from './farm-stuff.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import type { Try } from './trying.ts'

type Who = 'hare' | 'mouse' | 'birds' | 'hen' | 'pig' | 'cow' | 'horse'
/** p: when it was sown, as in the row of world.json: then both speak of the same plants. old: sown without this switch, it keeps the old speed and nothing eats of it. ripe, dry: hours since it was ripe, and hours of dry air on the stem since then. thirst: how much it lost in dry earth. */
type RowMore = { p: number; old?: true; kin: number; eaten: number; thirst: number; ripe: number; dry: number }
/** last, tired: for each row, what stood there and how poor the earth is. trace: what ate there, and when. */
type BedMore = { weeds: number; tired: number[]; last: string[]; rows: (RowMore | null)[]; trace?: { who: Who; crop: Grown; at: number } }
/** Work of his paws that has an end: what it does then, with these beds or rows. It counts only when the event comes. what: the key that he sows in the row. */
type Doing = { event: string; does: 'cut' | 'weed' | 'feed' | 'save' | 'sow' | 'water'; at: { bed: string; row?: number; what?: string }[]; much?: number }
type Pen = { thirst: number; closed: number }
/** gates: the pieces of fence that stand open now, and where they belong. hinged: those that he has opened at some time. */
export type FarmFile = {
  v: 1; at?: number; beds: Record<string, BedMore>; kin: Partial<Record<FieldCrop, number>>; taken: Record<string, number>; seen: string[]; rings: Ring[]; gates: Record<string, Slot>; hinged: string[]; pens: Record<string, Pen>
  figures: Record<string, { x: number; z: number; at: number }>; dung: number; doing?: Doing; dice: number
}

const REACH = 1.5, NEXT = 3.4, SEES = 8, WILD = 7, KEEPS_OFF = 10, FIGURE = 6, FEARS = 5 * DAY, STEP = HOUR / 2 // metres, and how long the birds fear a new figure
const DRY_STEM = 40, FALLS = 11 * 24, SPENT = 9 * 24 // hours: so long grain and beans need to dry on the stem, until the dry ears are empty, and until flowers and soft fruit are over
const AGAIN = 14 * DAY, MOST_WILD = 12
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), tenth = (v: number) => Math.round(v * 10) / 10
const FULL: Record<Grown, string> = { carrots: 'carrots with high green tops', cabbage: 'cabbage with large leaves that begin to close', onions: 'onions with tall green leaves', potatoes: 'potatoes in flower', beans: 'beans in flower', grain: 'tall green grain', tomatoes: 'tall plants of tomatoes', pumpkins: 'long plants of pumpkins', flowers: 'tall green plants' }
const YOUNG: Partial<Record<Grown, string>> = { beans: 'young beans that begin to climb', grain: 'young grain like thick grass', tomatoes: 'young plants', pumpkins: 'young plants', flowers: 'young plants' }
const RIPE: Partial<Record<Grown, string>> = { grain: 'ripe gold grain with hanging ears', cabbage: 'ripe cabbage, round and firm', flowers: 'flowers in bloom' }
const WORDS: [RegExp, FieldCrop][] = [[/\bcarrots?\b/i, 'carrots'], [/\bcabbages?\b/i, 'cabbage'], [/\bonions?\b/i, 'onions'], [/\bpotato(es)?\b/i, 'potatoes'], [/\bbeans?\b/i, 'beans'], [/\b(grain|wheat|barley|oats|corn|ears of|sheaf|sheaves)\b/i, 'grain']]
const MIX: [RegExp, Grown][] = [[/\btomato(es)?\b/i, 'tomatoes'], [/\bpumpkins?\b/i, 'pumpkins']]
/** All that stands ripe, and not one plant by its name. */
const ALL_RIPE = /^((all|the|my|some|ripe|fresh|of|food|from|in|out) )*(vegetables?|crops?|harvest|plants?|food|rows?)( (from|in|of|out of) (the |my )*(garden|garden bed|bed|field|rows?))?$/i
const FIELD_WORDS = /\b(garden|beds?|rows?|field|plot|patch|soil|earth|plants?|crops?|furrow)\b/i, BUILDS = /\b(fence|roof|hat|basket|rope|shelter|house|wall|necklace|toy|figure|doll|picture|soup|stew|new garden|another|second|new bed)\b/i
/** How it stands wild, and what he finds of it there. */
const STANDS: Record<FieldCrop, string> = {
  grain: 'Between the grass stand thin stalks with heavy ears. There are hard grains in them.', carrots: 'A plant with fine leaves and a dry flat head stands there. The head is full of small seeds, and the root smells of carrot.', cabbage: 'A dry plant with thick leaves stands there. In its thin pods are small round cabbage seeds.',
  onions: 'Tall round leaves stand between the grass. They smell sharp, like onion.', potatoes: 'Low plants with dark leaves stand there. Where the earth is open, something round and brown looks out of it.', beans: 'A thin plant climbs up on the others there. Pods with beans hang on it.',
}
const HOLDS: Record<FieldCrop, [is: FarmStuff | 'beans', n: number][]> = { grain: [['dry grain ears', 3]], carrots: [['carrot seeds', 2]], cabbage: [['cabbage seeds', 2]], onions: [['onion', 3]], potatoes: [['potato', 3]], beans: [['beans', 2]] }
const is = (crop: string) => (crop === 'grain' || crop === 'cabbage' ? 'is' : 'are')
const LEAVES: Record<Who, (crop: string) => string> = {
  hare: c => `Something has bitten off leaves of the ${c} in your garden. Small round droppings lie beside them.`, mouse: c => `Some of the ${c} in your garden ${is(c)} gnawed. The marks of small teeth are in ${is(c) === 'is' ? 'it' : 'them'}.`,
  birds: c => `Something has picked at the ${c} in your garden. Small prints of birds are in the loose earth.`,
  hen: c => `The ${c} in your garden ${is(c)} picked at, and the earth is scratched open. A feather of a hen lies there.`, pig: c => `The ${c} in your garden ${is(c)} pushed over, and the earth is turned. The prints of a pig are in it.`, cow: c => `The ${c} in your garden ${is(c)} bitten down. The prints of a cow are in the earth.`, horse: c => `The ${c} in your garden ${is(c)} bitten down. The round prints of a horse are in the earth.`,
}
const bare = (): BedMore => ({ weeds: 0, tired: [0, 0, 0], last: ['', '', ''], rows: [null, null, null] })
const isPen = /\b(pen|pens|coop|paddock|yard|enclosure|corral|animals?|hens?|chickens?|cows?|pigs?|horses?)\b/i

export class Farm implements Part {
  readonly name = 'farm' as const
  readonly stuff: FarmStuffs
  #l: Lends
  #file: string
  #f: FarmFile
  #shown?: { text: string; is: FarmShown }
  constructor(l: Lends) {
    this.#l = l; this.#file = join(l.dir, 'farm.json'); this.stuff = new FarmStuffs(l.body)
    const f = loadPart<FarmFile>(this.#file) ?? {}, map = <T>(v: Record<string, T> | undefined): Record<string, T> => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), arr = <T>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []), num = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or)
    const beds = Object.fromEntries(Object.entries(map(f.beds)).filter(([, b]) => b && typeof b === 'object').map(([id, b]) => [id, {
      weeds: clamp(num(b.weeds)), tired: [0, 1, 2].map(i => clamp(num(arr(b.tired)[i]))), last: [0, 1, 2].map(i => String(arr(b.last)[i] ?? '')), ...(b.trace && LEAVES[b.trace.who] && { trace: b.trace }),
      rows: [0, 1, 2].map(i => { const r = arr(b.rows)[i]; return r && typeof r === 'object' && typeof r.p === 'number' ? { p: r.p, ...(r.old && { old: true as const }), kin: clamp(num(r.kin)), eaten: clamp(num(r.eaten)), thirst: clamp(num(r.thirst)), ripe: num(r.ripe), dry: num(r.dry) } : null }),
    } satisfies BedMore]))
    this.#f = { v: 1, ...(typeof f.at === 'number' && { at: f.at }), beds, kin: map(f.kin), taken: map(f.taken), seen: arr(f.seen), rings: arr(f.rings).filter(r => r && [r.x, r.z, r.turn, r.w, r.d].every(Number.isFinite)), gates: map(f.gates), hinged: arr(f.hinged).filter(id => typeof id === 'string'), pens: map(f.pens), figures: map(f.figures), dung: num(f.dung), ...(f.doing && typeof f.doing.event === 'string' && Array.isArray(f.doing.at) && { doing: { ...f.doing, at: f.doing.at.filter(o => o && typeof o === 'object') } }), dice: num(f.dice) }
  }
  get file(): FarmFile { return this.#f }
  get #s(): State { return this.#l.body.state }
  get #now() { return this.#l.body.now() }
  get #pets() { return this.#l.body.grown }
  #keep() { saveLater(this.#file, this.#f) }
  #dice() { return chance(Math.abs(openedLand().seed % 1e6) + this.#f.dice++ * 13, 47) }
  #skill() { return this.#s.skills.gardening?.level ?? 0 }

  // ---- the beds

  /** All of them in the order of the rows in world.json. */
  #all(): Built[] { return this.#s.built.filter(b => b.what === 'garden bed') }
  #more(b: Built): BedMore { return (this.#f.beds[b.id] ??= bare()) }
  /** The beds that he works on in one go: those within his reach, and each one that lies beside one of them. The near ones come first. */
  #garden(): Built[] {
    const out = this.#near(REACH), rest = this.#near(20).filter(b => !out.includes(b))
    for (const b of out) for (const o of [...rest]) if (far(b, o) < NEXT) { out.push(o); rest.splice(rest.indexOf(o), 1) }
    return out
  }
  #rowsOf(beds: Built[]): (Row | null)[] { return beds.flatMap(b => [0, 1, 2].map(i => this.#row(b, i) ?? null)) }
  /** He begins to water: which beds, and what stands in them. While he does it he can take some steps, so the end must not look again at what is near. */
  waters(): { beds: number; rows: (Row | null)[] } {
    const beds = this.#garden().filter(b => this.#rowsOf([b]).some(r => r)), rows = this.#rowsOf(beds)
    if (beds.length) { this.#f.doing = { event: 'Watered the plants', does: 'water', at: beds.map(b => ({ bed: b.id })) }; this.#keep() }
    return { beds: beds.length, rows }
  }
  /** The rows that he has watered now. */
  watered(): (Row | null)[] { const d = this.#f.doing; return this.#rowsOf(d?.does === 'water' ? this.#all().filter(b => d.at.some(o => o.bed === b.id)) : this.#near(REACH)) }
  #near(d: number, all = this.#all()): Built[] { const s = this.#s; return all.filter(b => !b.held && b.left <= 0 && distanceTo(b, s.x, s.z) < d).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z)) }
  #row(b: Built, i: number) { return this.#s.rows[this.#all().indexOf(b) * 3 + i] ?? null }
  #put(b: Built, i: number, row: State['rows'][number]) { const at = this.#all().indexOf(b) * 3 + i; this.#s.rows = this.#s.rows.map((r, k) => (k === at ? row : r)) }
  /** What stands in a row. */
  crop(what: string | undefined): Grown { return what === undefined ? 'flowers' : what === 'tomatoes' || what === 'pumpkins' ? what : cropOf(this.stuff.is(what)) ?? 'flowers' }
  /** Each row of the world has its other half here. One that came while this switch was off keeps its promise. */
  #matches(now: number) {
    const s = this.#s, beds = this.#all(), f = this.#f
    beds.forEach((b, k) => {
      const had = f.beds[b.id]
      if (!had && ![0, 1, 2].some(i => s.rows[k * 3 + i])) return
      const m = this.#more(b)
      for (let i = 0; i < 3; i++) {
        const r = s.rows[k * 3 + i], x = m.rows[i]
        if (!r) { if (x) m.rows[i] = null; continue }
        if (x?.p === r.planted) continue
        const crop = this.crop(r.what), fresh = f.at !== undefined && now - r.planted < HOUR
        m.rows[i] = { p: r.planted, ...(!fresh && { old: true as const }), kin: fresh && r.what ? f.kin[crop as FieldCrop] ?? 0 : 0, eaten: 0, thirst: 0, ripe: 0, dry: 0 }
      }
    })
    for (const id of Object.keys(f.beds)) if (!beds.some(b => b.id === id)) delete f.beds[id]
  }

  // ---- time

  #talks = false
  pulse(s: State, now: number, event?: string): void {
    if (!this.#talks) { this.#talks = true; this.stuff.words() }
    const f = this.#f
    this.#matches(now)
    this.#ends(event)
    if (f.at === undefined || s.waits || now < f.at) { if (f.at === undefined || s.waits) f.at = now; this.#keep(); return }
    const gone = now - f.at
    if (gone < 60_000) return
    f.at = now
    // A long time without him, such as one with the program off, is a day at the most, and nothing takes from the plants in it.
    const calm = gone > DAY / 2
    for (let left = Math.min(gone, DAY); left > 0; left -= STEP) this.#lives(s, now - left + Math.min(STEP, left), Math.min(STEP, left) / HOUR, calm)
    this.#animals(now, Math.min(gone, DAY) / HOUR, calm)
    this.#sees(s, now)
    this.#keep()
  }
  #lives(s: State, t: number, h: number, calm: boolean) {
    const air = degreesAt(t, s), wet = rainAt(t, s), light = isLight(t, s), f = this.#f, warm = clamp((air - 3) / 14), rows = [...s.rows], me = poseAt(s, this.#now), awake = s.activity.kind !== 'sleep'
    let changed = false
    this.#all().forEach((b, k) => {
      const m = f.beds[b.id]
      if (!m) return
      if (b.left <= 0) m.weeds = clamp(m.weeds + (h * 0.0045 * warm) * (m.rows.some(r => r) ? 1 : 0.6))
      for (let i = 0; i < 3; i++) {
        const r = rows[k * 3 + i], x = m.rows[i]
        if (!r || !x) { m.tired[i] = clamp(m.tired[i]! - h * 0.0012); continue }
        changed = true
        const crop = this.crop(r.what), n = { ...r, wet: clamp(r.wet + h * (wet > 0 ? 3 * wet * exposure(s.built, b.x, b.z).rain : x.old ? -1 / 24 : -1 / 56)) }
        if (n.grown < 1) {
          n.grown = Math.min(1, n.grown + (x.old ? (n.wet > 0 && air > 2 ? h / (24 * (r.what ? 2.5 : 3)) : 0) : (h / (24 * DAYS[crop])) * speed({ air, light, wet: n.wet, weeds: m.weeds, tired: m.tired[i]!, kin: x.kin })))
          if (!x.old && n.wet <= 0 && !calm) x.thirst = clamp(x.thirst + h * 0.008 * warm)
        } else {
          x.ripe += h
          if (crop === 'grain' || crop === 'beans') { x.dry = Math.max(0, x.dry + (wet > 0 ? -3 * h : h * (light ? 1.4 : 0.6))); if (x.ripe > FALLS && !calm) { rows[k * 3 + i] = null; m.rows[i] = null; m.last[i] = crop; continue } }
          else if (!FIELD.includes(crop as FieldCrop) && x.ripe > (x.old ? 7 * 24 : SPENT)) { rows[k * 3 + i] = null; m.rows[i] = null; continue }
        }
        if (air < -1 && !calm && !x.old) { x.eaten = clamp(x.eaten + h * 0.02); if (x.eaten >= 0.95) { rows[k * 3 + i] = null; m.rows[i] = null; continue } } // the frost takes what still stands there
        rows[k * 3 + i] = n
      }
      if (!calm && b.left <= 0 && !(awake && far(me, b) < KEEPS_OFF)) this.#guests(s, b, m, k, rows, t, h, light)
    })
    if (changed) s.rows = rows
  }
  /** What comes to a bed while he is away or sleeps. They leave a part of each plant. */
  #guests(s: State, b: Built, m: BedMore, k: number, rows: State['rows'], t: number, h: number, light: boolean) {
    const shut = this.shut(b), birds = light && !this.#scares(b, t)
    for (let i = 0; i < 3; i++) {
      const r = rows[k * 3 + i], x = m.rows[i]
      if (!r || !x || x.old) continue
      const crop = this.crop(r.what), stage = stageOf(r.grown), leafy = ['carrots', 'cabbage', 'beans'].includes(crop)
      const who: Who | undefined = birds && ((stage === 0 && ['grain', 'beans'].includes(crop)) || (stage === 4 && crop === 'grain')) ? 'birds' : shut || light ? undefined : leafy && stage > 0 ? 'hare' : stage === 4 && ['grain', 'potatoes', 'carrots', 'beans'].includes(crop) ? 'mouse' : undefined
      if (!who || this.#dice() > h * (who === 'birds' ? 0.03 : 0.035)) continue
      this.#eaten(m, i, who, crop, 0.06 + 0.08 * this.#dice(), t)
    }
  }
  #eaten(m: BedMore, i: number, who: Who, crop: Grown, much: number, at: number) { const x = m.rows[i]!; x.eaten = Math.min(0.8, x.eaten + much); m.trace = { who, crop, at } }
  /** The ground of a bed, with its ring when it has one. */
  #ground(b: Built): Ring { return this.#f.rings.find(r => r.bed === b.id) ?? { id: '', x: b.x, z: b.z, turn: b.turn, w: 1.7, d: 1.3 } }
  #closed = new Map<string, { of: string; is: boolean }>()
  #shuts(key: string, r: Ring): boolean {
    const s = this.#s, of = s.built.filter(o => !o.held && far(o, r) < 9).map(o => `${o.id}${o.x},${o.z},${o.turn}${o.what === 'fence' ? Number(o.left > 0) : ''}`).join(), had = this.#closed.get(key)
    if (had?.of === of) return had.is
    const is = s.built.some(o => isFence(o) && far(o, r) < 6 || o.what === 'wall' && far(o, r) < 6) && closed(s.built, r)
    this.#closed.set(key, { of, is })
    return is
  }
  /** Is it closed all round, so that nothing on legs comes in? */
  shut(b: Built): boolean { return this.#shuts(b.id, this.#ground(b)) }
  /** The same, and a fence does it, and not the walls of his house. */
  #fenced(b: Built): boolean { return this.shut(b) && !homeAt(this.#s.built, b.x, b.z) }
  /** A figure that stands there since a short time only. The birds get used to it. */
  #scares(b: Built, t: number): boolean {
    const f = this.#f
    let does = false
    for (const o of this.#s.built) {
      if (o.held || o.left > 0 || !(o.what === 'figure' || (isOwn(o) && /\b(scare\w*|crow|figure|man|person|raccoon|doll|puppet|flag|bird)\b/i.test(o.name))) || far(o, b) > FIGURE) continue
      const had = f.figures[o.id]
      if (!had || far(had, o) > 0.6) f.figures[o.id] = { x: o.x, z: o.z, at: t }
      if (t - f.figures[o.id]!.at < FEARS) does = true
    }
    return does
  }

  // ---- his animals, only with "pets"

  #pens(): Ring[] { return this.#f.rings.filter(r => !r.bed) }
  #hour = 0
  #animals(now: number, h: number, calm: boolean) {
    const g = this.#pets, all = g?.by('pets', p => p.grazers()) ?? [], s = this.#s, f = this.#f
    if (!all.length || calm) return
    for (const b of this.#all()) {
      const m = f.beds[b.id]
      if (!m || b.left > 0 || !m.rows.some((r, i) => r && !r.old && stageOf(this.#row(b, i)?.grown ?? 0) > 0) || this.shut(b)) continue
      const rows = [0, 1, 2].filter(i => m.rows[i] && !m.rows[i]!.old && stageOf(this.#row(b, i)?.grown ?? 0) > 0), i = rows[Math.floor(this.#dice() * rows.length)]!
      for (const a of all) {
        const d = far(a, b)
        if (a.eats && d < 2.4) { this.#eaten(m, i, a.kind as Who, this.crop(this.#row(b, i)!.what), 0.08 * h, now); g!.by('pets', p => p.fills(a.id, 8 * h)) }
        else if (d < 14 && a.food < 70 && a.free && this.#dice() < 0.1 * h && !this.penned(a)) { const side = this.#dice() * 6.283; g!.by('pets', p => p.leads(a.id, [b.x + Math.sin(side) * 1.5, b.z + Math.cos(side) * 1.5], HOUR / 2)) }
      }
    }
    for (const r of this.#pens()) {
      const pen = (f.pens[r.id] ??= { thirst: 0, closed: 0 }), shut = this.#shuts(r.id, r), here = all.filter(a => inside(r, a, 0.1))
      if (!shut || !here.length) { pen.thirst = 0; pen.closed = 0; continue }
      pen.closed += h
      const basin = s.built.find(b => b.what === 'stone basin' && !b.held && (b.water ?? 0) > 0.03 && inside(r, b, 0.3))
      if (basin) s.built = s.built.map(b => (b === basin ? { ...b, water: Math.max(0, b.water! - 0.004 * h * here.length) } : b))
      pen.thirst = basin || waterNear(r.x, r.z, 1.6) || rainAt(now, s) > 0.2 ? 0 : pen.thirst + h
      if (pen.thirst > 14) for (const a of here) g!.by('pets', p => p.suffers(a.id, h))
      for (const a of here) if (a.food < 60) {
        const heap = s.heaps.find(o => !o.in && inside(r, o, 0.3) && Object.keys(o.has).some(k => a.likes(k))), k = heap && Object.keys(heap.has).find(k => a.likes(k))
        if (heap && k) { const { [k]: v, ...rest } = heap.has; s.heaps = s.heaps.map(o => (o === heap ? { ...o, has: v!.n > 1 ? { ...o.has, [k]: { ...v!, n: v!.n - 1 } } : rest } : o)).filter(o => Object.keys(o.has).length); g!.by('pets', p => p.fed(a.id, k)) }
      }
    }
    // The large ones leave dung in the grass, a little now and then.
    if ((this.#hour += h) < 6) return
    this.#hour = 0
    const cow = all.filter(a => a.his && a.kind !== 'hen')[0], key = cow && this.stuff.key('dung', true)
    if (cow && key && s.heaps.filter(o => o.has[key]).length < 3) s.heaps = [...s.heaps, { id: `h${++s.made}`, x: Math.round((cow.x + 0.5) * 100) / 100, z: Math.round((cow.z + 0.4) * 100) / 100, has: { [key]: { n: 2, old: 0, wet: 0 } } }]
  }
  /** Is this spot in a closed pen? There it finds no more grass by itself after some time. */
  penned(p: { x: number; z: number }): boolean { return this.#pens().some(r => inside(r, p, 0.1) && this.#shuts(r.id, r)) }
  /** No more grass stands there. */
  bare(p: { x: number; z: number }): boolean { return this.#pens().some(r => inside(r, p, 0.1) && (this.#f.pens[r.id]?.closed ?? 0) > 30) }
  /** The middle of a pen near this spot that stands open, or in which it is already. Animals of his go there for the night. */
  penFor(p: { x: number; z: number }): { x: number; z: number } | undefined { return this.#pens().find(r => (inside(r, p) || (far(r, p) < 18 && !this.#shuts(r.id, r))) && free(r, this.#s.built, this.#f.gates).length < 4) }

  // ---- what grows wild

  #here?: { at: string; all: { src: Source; crop: FieldCrop }[] }
  /** The wild ones near a point. A place in the land has always the same one: grain, seeds and beans in the open meadows from late spring, potatoes and onions where roots grow, and in an old garden all of them. */
  #wild(x: number, z: number, r: number): { src: Source; crop: FieldCrop }[] {
    const seed = openedLand().seed, key = `${seed},${Math.round(x / 4)},${Math.round(z / 4)},${r}`
    if (this.#here?.at !== key) this.#here = { at: key, all: sourcesNear([Math.round(x / 4) * 4, Math.round(z / 4) * 4], r + 3).flatMap(src => {
      const h = hash(`${seed} ${src.id} field`), crop = src.what === 'seeds' ? ([undefined, 'grain', 'grain', 'beans', 'carrots', 'cabbage', 'onions'] as const)[h % 7]
        : src.what !== 'roots' ? undefined : src.area === 'garden' ? (['potatoes', 'beans', 'carrots', 'cabbage', 'onions', 'grain'] as const)[h % 6] : ([undefined, undefined, 'potatoes', 'onions', undefined] as const)[h % 5]
      return crop ? [{ src, crop }] : []
    }) }
    const day = yearDay(this.#now, this.#s), now = this.#now
    return this.#here.all.filter(o => (o.src.what === 'seeds' ? day >= 15 && day < 38 : day < 37 || day > 46) && !(now - (this.#f.taken[o.src.id] ?? -Infinity) < AGAIN) && Math.hypot(o.src.at[0] - x, o.src.at[1] - z) < r)
  }
  /** He took what the land has there. What grew between it comes along. */
  found(id: string): string {
    const s = this.#s, o = this.#wild(s.x, s.z, 4).find(o => o.src.id === id)
    if (!o) return ''
    this.#f.taken[id] = this.#now
    this.#lay(HOLDS[o.crop]); this.#keep()
    return ` ${{ grain: 'Stalks with dry ears of grain stood there too. You lay some of the ears beside you.', carrots: 'There stood a wild carrot with a dry head. You shake its seeds out and lay them beside you.', cabbage: 'There stood an old cabbage with dry pods. You lay its seeds beside you.', onions: 'There were wild onions too. You lay them beside you.', potatoes: 'There were potatoes in the earth too, round and brown. You lay them beside you.', beans: 'Beans climbed up there too. You lay them beside you.' }[o.crop]}`
  }
  #lay(what: [is: string, n: number][]) {
    const s = this.#s, a = s.heading + 0.5, near = s.heaps.find(h => !h.in && far(h, s) < 1), has = { ...near?.has }
    for (const [is, n] of what) { const k = this.stuff.key(is, true); if (k) has[k] = { ...(has[k] ?? { old: 0, wet: 0 }), n: (has[k]?.n ?? 0) + n } }
    s.heaps = near ? s.heaps.map(h => (h === near ? { ...h, has } : h)) : [...s.heaps, { id: `h${++s.made}`, x: s.x + Math.sin(a) * 0.6, z: s.z + Math.cos(a) * 0.6, has }]
  }
  #sees(s: State, now: number) {
    if (s.activity.kind === 'sleep' || !isLight(now, s)) return
    const me = poseAt(s, now), f = this.#f
    for (const o of this.#wild(me.x, me.z, WILD)) if (!f.seen.includes(o.src.id)) f.seen = [...f.seen, o.src.id].slice(-60)
  }
  /** For his way: where he has seen one wild, or his own bed with it. */
  source(name: string): Pt | undefined {
    const crop = WORDS.find(([r]) => r.test(name))?.[1], s = this.#s
    if (!crop) return
    const bed = this.#near(60).find(b => [0, 1, 2].some(i => { const r = this.#row(b, i); return r && this.crop(r.what) === crop && r.grown >= 1 }))
    if (bed) return [bed.x, bed.z]
    const all = this.#wild(s.x, s.z, 120).filter(o => o.crop === crop && this.#f.seen.includes(o.src.id)), can = all.length ? canReach([s.x, s.z], walkable(s.built)) : undefined // some stand where no way goes
    return all.filter(o => can!(o.src.at)).sort((a, b) => Math.hypot(a.src.at[0] - s.x, a.src.at[1] - s.z) - Math.hypot(b.src.at[0] - s.x, b.src.at[1] - s.z))[0]?.src.at
  }

  /** What he calls the plants in his garden, when he stands before it: then he looks at the bed. undefined: something else is meant. */
  called(name: string): string | undefined {
    const n = name.trim().toLowerCase(), crop = this.#crop(n), [b] = this.#near(REACH + 1).filter(b => [0, 1, 2].some(i => { const r = this.#row(b, i); return r && (!crop || this.crop(r.what) === crop) }))
    if (!b || /\b(seeds?|flour|bread|cooked)\b/.test(n) || !(crop || /^((the|my|young|small|ripe|green) )*(plants?|crops?|rows?|vegetables?|field|seedlings?|garden)$/.test(n))) return
    return crop && Object.keys(this.stuff.have()).some(k => cropOf(this.stuff.is(k)) === crop) ? undefined : b.name
  }
  /** "Pour water on the plants": that is to water them. */
  pours(t: Try): boolean {
    const word = t.action.toLowerCase().trim().split(/\s+/)[0]!, all = [...t.things, t.on, t.where, t.idea].filter(Boolean).join(' '), place = [t.on, t.where, t.idea, ...t.things.filter(o => !/^(\w+ )*water$/i.test(o))].filter(Boolean).join(' ')
    if (!this.#near(REACH).length || !/\bwater\w*\b/i.test(`${word} ${all}`) || !/^(water|pour|spread|throw|put|use|press|sprinkle|splash|spray|give|empty|hit|carry|bring|wet)$/.test(word) || /\b(dig|ditch|channel|basin|fire|flour|dough|out of)\b/i.test(all)) return false
    return (FIELD_WORDS.test(place) || !!this.#crop(place)) && t.things.every(o => /\bwater\b/i.test(o) || !!parse(o) && ['pot', 'cup', 'bowl'].includes(parse(o)!.what) || (!this.stuff.have()[parse(o)?.what ?? ''] && !!this.#crop(o)) || /\b(plants?|garden|bed|pot|bowl|cup|shell|leaf)\b/i.test(o))
  }
  /** What he laid on the open earth of a bed, and did not cover. */
  open(kinds: string[]): string | undefined {
    if (!kinds.length || !kinds.every(k => { const is = this.stuff.is(k), c = cropOf(is); return c && SOWS[c][is] !== undefined || is === 'seeds' })) return
    return 'You lay it on the loose earth of the garden bed, and no earth is over it. '
  }

  // ---- the work of his paws

  #does(d: Doing, act: Parameters<FarmStuffs['start']>[0], hours: number, then: Omit<Parameters<FarmStuffs['start']>[2], 'event'> = {}) { this.#f.doing = d; this.#keep(); this.stuff.start(act, hours, { ...then, event: d.event }) }
  /** What he began is done when its event comes. Something else came in between: then nothing of it happened. */
  #ends(event?: string) {
    const f = this.#f, d = f.doing, a = this.#s.activity
    if (!d || (a.kind === 'try' && a.then.event === d.event) || (a.kind === 'water' && d.does === 'water') || 'left' in a) return
    delete f.doing
    if (event !== d.event || d.does === 'water') return
    for (const o of d.at) {
      const b = this.#all().find(b => b.id === o.bed), i = o.row, m = b && this.#more(b)
      if (!b || !m) continue
      if (d.does === 'weed') m.weeds = 0
      else if (d.does === 'feed') m.tired = m.tired.map(t => clamp(t - (d.much ?? 0)))
      else if (i === undefined) continue
      else if (d.does === 'sow') { if (o.what && !this.#row(b, i)) this.#put(b, i, { planted: this.#now, grown: 0, wet: 0.3, old: 0, size: this.#skill(), what: o.what as Crop }) }
      else if (m.rows[i]) {
        const crop = this.crop(this.#row(b, i)?.what), x = m.rows[i]!
        if (d.does === 'save') { x.eaten = Math.min(0.8, x.eaten + 0.3); f.kin[crop as FieldCrop] = clamp((f.kin[crop as FieldCrop] ?? 0) + 0.25) }
        else { m.tired[i] = tires(m.tired[i]!, crop, m.last[i]!); m.last[i] = crop; m.rows[i] = null; this.#put(b, i, null) }
      }
    }
    if (d.does === 'sow') this.#matches(this.#now)
  }
  #face(b: Built) { this.#l.body.face([b.x, b.z]) }
  /** Which crop he means with these words. */
  #crop(text: string): Grown | undefined { return WORDS.find(([r]) => r.test(text))?.[1] ?? MIX.find(([r]) => r.test(text))?.[1] }
/** What is ripe in his garden, of this crop or of all: he takes all of it in one go. */
  #cut(crop?: Grown): { b: Built; i: number }[] { return this.#garden().flatMap(b => [0, 1, 2].flatMap(i => { const r = this.#row(b, i), c = r && this.crop(r.what); return r && c !== 'flowers' && r.grown >= 1 && (!crop || c === crop) ? [{ b, i }] : [] })) }

  /** For the hand that takes: what is ripe, the weeds, the ash of a dead fire, and what grows wild. undefined: the old way knows it. */
  gather(thing: string): string | undefined {
    const text = thing.toLowerCase(), s = this.#s, body = this.#l.body
    if (/\bweeds?\b/.test(text) && !/\b(sea|water)\b/.test(text)) return this.#weed()
    if (body.heavy()) return
    if (/^((the|some|cold|grey|wood) )*ash(es)?$/.test(text)) {
      const fire = s.fires.find(o => o.until <= this.#now && far(o, s) < REACH), key = fire && this.stuff.key('ash', true)
      if (!key) return
      this.stuff.start('press', 0.05, { event: 'Gathered ash', good: { [key]: 3 } })
      return 'You take the grey ash out of the cold fireplace. It is light, and it runs between your claws.'
    }
    const crop = this.#crop(text), seeds = /\bseeds?\b/.test(text)
    const two = WORDS.filter(([r]) => r.test(text)).map(([, c]) => c), more = !seeds && two.length > 1 ? two.flatMap(c => this.#cut(c)) : []
    if (more.length) return this.#harvest(more)
    if (thing && !crop) { const ripe = ALL_RIPE.test(text.trim()) && (/ripe|vegetable|crop|harvest|garden|field|bed/.test(text)) ? this.#cut() : []; return ripe.length ? this.#harvest(ripe) : undefined }
    const here = seeds ? undefined : this.#cut(crop)
    if (here?.length) return this.#harvest(here)
    if (!crop) return
    const key = this.stuff.key(seeds ? `${crop.replace(/s$/, '')} seeds` : FRUIT[crop as FieldCrop] ?? crop), wild = this.#wild(s.x, s.z, REACH + 0.3).find(o => o.crop === crop)
    if (key && this.stuff.have()[key] && !wild) return // it lies beside him
    if (wild) { this.#f.taken[wild.src.id] = this.#now; const all = HOLDS[wild.crop].map(([is, n]) => [this.stuff.key(is, true)!, n] as const); this.#keep(); body.face(wild.src.at); this.stuff.start('dig', 0.15, { event: `Gathered ${some(all[0]![1], all[0]![0])}`, good: Object.fromEntries(all) }); return `You took ${list(all.map(([k, n]) => some(n, k)))}.` }
    return this.#unripe(crop)
  }
  /** One of his rows that is not ready: he sees it, and it stays. */
  #unripe(crop: Grown): string | undefined {
    for (const b of this.#near(REACH)) for (let i = 0; i < 3; i++) { const r = this.#row(b, i); if (r && r.grown < 1 && this.crop(r.what) === crop && r.grown > 0.28) return ['carrots', 'potatoes', 'onions'].includes(crop) ? `You push a little earth to the side. The ${crop} under it are still small. You push the earth back.` : crop === 'grain' ? 'The ears are green, and there is nothing hard in them yet. You leave them.' : `The ${crop} here ${crop === 'cabbage' ? 'is' : 'are'} not ripe yet. You leave ${crop === 'cabbage' ? 'it' : 'them'}.` }
    return undefined
  }
  /** What one ripe row gives: the harvest, and a handful of seeds of the crops that have some. */
  #yields(b: Built, i: number) {
    const r = this.#row(b, i)!, m = this.#more(b), x = m.rows[i] ?? { p: r.planted, old: true as const, kin: 0, eaten: 0, thirst: 0, ripe: 0, dry: 0 }, crop = this.crop(r.what), field = FIELD.includes(crop as FieldCrop) && !x.old, stem = (crop === 'grain' || crop === 'beans') && x.dry >= DRY_STEM && !x.old
    const n = field ? yieldOf(crop as FieldCrop, { size: r.size ?? 0, eaten: x.eaten, thirst: x.thirst, tired: m.tired[i]!, kin: x.kin }) : 4 + Math.round(3 * (r.size ?? 0))
    const is = !field ? r.what! : crop === 'grain' ? (stem ? 'dry grain ears' : 'grain ears') : crop === 'beans' ? (stem ? 'dry beans' : 'beans') : FRUIT[crop as FieldCrop], key = !field || is === 'carrots' || is === 'beans' ? is : this.stuff.key(is, true)!
    const more = field ? SEED_OF[crop as FieldCrop] : 'seeds', seed = more && this.stuff.key(more, true)
    return { b, i, crop, field, stem, n: n + (n > 0 && this.#l.body.grown?.by('bees', p => p.helps(b)) ? 1 : 0), key, seed, eaten: x.eaten > 0.25, pale: m.tired[i]! > 0.45 }
  }
  #harvest(at: { b: Built; i: number }[]): string {
    const all = at.map(o => this.#yields(o.b, o.i)), got: Record<string, number> = {}, seeds: Record<string, number> = {}
    for (const o of all) { got[o.key] = (got[o.key] ?? 0) + o.n; if (o.seed) seeds[o.seed] = (seeds[o.seed] ?? 0) + 1; this.#l.body.grown?.ties?.took(this.#s, o.key, this.#now, { of: o.b, caught: true }) }
    const took = list(Object.entries(got).map(([k, n]) => some(n, k))), n = all.reduce((n, o) => n + o.n, 0), kinds = [...new Map(all.map(o => [o.key, o])).values()], good = { ...got }
    for (const [k, n] of Object.entries(seeds)) good[k] = (good[k] ?? 0) + n
    this.#face(all[0]!.b)
    this.#does({ event: `Harvested ${took}`, does: 'cut', at: all.map(o => ({ bed: o.b.id, row: o.i })) }, all[0]!.crop === 'grain' ? 'cut' : 'dig', 0.1 + 0.08 * all.length + 0.02 * n, { good, skill: 'gardening', much: 0.02 * Math.min(3, all.length) })
    const how = ({ crop, stem }: (typeof all)[number]) => ({ carrots: 'You pull the carrots out by their tops, and dark earth falls off.', cabbage: 'You bite through the thick stems of the cabbage.', onions: 'You pull the onions up, and their skins rustle.', potatoes: 'You dig for the potatoes with both paws, and one after the other they lie open in the earth.', beans: stem ? 'The brown pods of the beans break open in your paws.' : 'You pull the pods off and open them.', grain: stem ? 'You cut the dry stalks near the ground. They rustle, and some grains fall.' : 'You cut the stalks near the ground.', tomatoes: '', pumpkins: '', flowers: '' })[crop]
    return [`You took ${took}.`, ...kinds.slice(0, 2).map(how), all.some(o => o.eaten) && 'Something has eaten of them before you.', all.some(o => o.field && o.crop === 'beans') ? 'Where the beans stood the earth is dark, with small white knots on the roots.' : all.some(o => o.pale) && 'Some are small, and the earth there is pale.', all.some(o => o.field && o.seed) && 'From the head of one that stood long you shake a handful of seeds.'].filter(Boolean).join(' ')
  }
  #weed(): string | undefined {
    const beds = this.#garden(), all = beds.filter(b => this.#more(b).weeds >= 0.12), much = all.reduce((n, b) => n + this.#more(b).weeds, 0)
    if (!beds.length) return
    if (!all.length) return 'Hardly a weed stands in the garden bed.'
    this.#face(all[0]!)
    this.#does({ event: 'Pulled weeds out of the garden', does: 'weed', at: all.map(b => ({ bed: b.id })) }, 'dig', 0.1 + 0.35 * much, { good: { grass: Math.max(1, Math.round(3 * much)) }, skill: 'gardening', much: 0.015 })
    return `You pull the weeds out with their roots${all.length > 1 ? ', in one bed after the other' : ''}. The earth between the rows is open again.`
  }

  attempt(t: Try): string | undefined {
    const act = t.action.toLowerCase().trim(), [word = '', ...rest] = act.split(/\s+/), text = [rest.join(' '), t.on, t.where, t.idea].filter(Boolean).join(' '), names = [rest.join(' '), ...t.things, t.on].filter(Boolean).join(' '), all = `${names} ${text}`
    return this.#gate(word, all, names) ?? this.#sows(t, word, text) ?? this.#feeds(t, word, all) ?? this.#field(t, word, text, names) ?? this.stuff.works(t)
  }
  /** Pulls weeds, takes a harvest, keeps seeds, draws a row. */
  #field(t: Try, word: string, text: string, names: string): string | undefined {
    const beds = this.#near(REACH), held = this.stuff.named(t)
    if (!beds.length) return
    if (word === 'weed' || ((/\bweeds?\b/i.test(names) || (/\b(weeds?|weeding)\b/i.test(t.idea ?? '') && held.every(o => stuff(o.key).tool || (stuff(o.key).sharp ?? 0) > 0) && !/\b(path|way|water|river|lake|stream)\b/i.test(t.idea ?? ''))) && /^(pull|dig|cut|use|press|hit|remove|clear|tear|rub|gather|take|throw)$/.test(word) && !/\b(rope|basket|weave)\b/i.test(text))) return this.#weed()
    const crop = this.#crop(names), idea = t.idea ?? ''
    if ((/^(save|keep|collect|choose|pick)$/.test(word) || /\b(save|keep|collect|choose)\b.*\b(seeds?|best|largest|biggest)\b/i.test(idea)) && /\bseeds?\b|\bbest\b|\b(larg|bigg)est\b/i.test(`${names} ${idea}`)) {
      const [at] = this.#cut(this.#crop(`${names} ${idea}`)), c = at && this.crop(this.#row(at.b, at.i)!.what), m = at && this.#more(at.b).rows[at.i]
      if (at && c && FIELD.includes(c as FieldCrop) && m && !m.old && m.eaten < 0.6) {
        const [is, n] = Object.entries(SOWS[c as FieldCrop]).at(c === 'onions' || c === 'grain' ? 0 : -1)! as [string, number], key = this.stuff.key(is, true)!
        this.#face(at.b)
        this.#does({ event: `Kept seeds of the best ${c}`, does: 'save', at: [{ bed: at.b.id, row: at.i }] }, 'cut', 0.25, { good: { [key]: n * 2 }, skill: 'gardening', much: 0.03 })
        return `You look for the largest and strongest of the ${c}. From them you take ${some(n * 2, key)}. The others still stand there.`
      }
    }
    const digs = held.every(o => stuff(o.key).tool || (stuff(o.key).sharp ?? 0) > 0 || (cropOf(o.is) === crop && (!!this.#cut(crop).length || (/^(harvest|reap|pull|cut|dig)$/.test(word) && !!this.#unripe(crop!))))), takes = /^(harvest|reap|pull|pick|dig|cut|lift|take|use)$/.test(word)
    if (takes && crop && digs && !BUILDS.test(text) && !/\b(plant|sow|seeds?)\b/i.test(idea)) { const at = this.#cut(crop); return at.length ? this.#harvest(at) : this.#unripe(crop) }
    if (/^(harvest|reap)$/.test(word) && !crop) { const at = this.#cut(); if (at.length) return this.#harvest(at); return 'Nothing in the garden is ripe yet.' }
    if (/^(use|take|cut|pull|dig|pick)$/.test(word) && !held.length && /\b(harvest|reap|take what is ripe|ripe)\b/i.test(text) && FIELD_WORDS.test(names) && !BUILDS.test(text)) { const at = this.#cut(); return at.length ? this.#harvest(at) : 'Nothing in the garden is ripe yet.' }
    if ((/^(dig|hoe|rake|loosen)$/.test(word) || (word === 'use' && held.length > 0 && held.every(o => stuff(o.key).tool))) && digs && /\b(rows?|furrow|line|holes? for (the )?seeds?|loose\w*)\b/i.test(`${names} ${idea}`) && !BUILDS.test(`${text} ${names}`) && !/\b(garden bed|deep|large|long)\b/i.test(idea)) {
      const b = beds.find(b => [0, 1, 2].some(i => !this.#row(b, i)))
      if (!b) return
      this.#face(b); this.stuff.start('dig', 0.1, { event: 'Dug a row in the garden' })
      return 'You draw a line through the loose earth with your claws. It is open and dark, and nothing lies in it.'
    }
    return undefined
  }
  #sows(t: Try, word: string, text: string): string | undefined {
    const means = /\b(sow|sowing|plant|planting|grows?)\b/i.test(text), sure = /^(sow|plant|seed)$/.test(word) || (means && /^(throw|spread|scatter|press|bury|drop)$/.test(word) && (this.#near(REACH).length > 0 || (!this.#garden().length && /\b(sow|sowing|plant|planting|so that|it grows?|they grow)\b/i.test(text) && !/\b(sun|wind|dry\w*)\b/i.test(text))))
    if (!sure && !(/^(dig|bury|put|press|push|spread|scatter|set|lay|drop|use|place)$/.test(word) && (/\b(rows?|earth|soil|garden bed)\b/i.test(t.on ?? '') && !/\b(dry|dried|drying|sun|wind)\b/i.test(text) || /\b(sow|plant|planting|sowing|grow|bury|garden|furrow|(in|into|under) (the )?(\w+ )?(earth|soil|rows?|bed))\b/i.test(text)))) return
    const held = this.stuff.named(t).filter(o => cropOf(o.is) && SOWS[cropOf(o.is)!][o.is] !== undefined), it = held[0], s = this.#s
    if (/\b(feed|for (the |my |a )?(animals?|birds?|hens?|cows?|pigs?|horses?|mouse|mice|squirrel)|make (a|an)|compost)\b/i.test(text)) return
    if (!it) { const what = t.things.map(o => parse(o)?.what).find(k => k && this.stuff.have()[k]), is = this.stuff.is(what); return sure && is === 'carrots' && this.#near(REACH).length ? 'You push the carrot back into the earth. It stands there like before, and gets no larger. You take it out again.' : undefined }
    const crop = cropOf(it.is)!, least = SOWS[crop][it.is]!, plain = stuff(it.key).many.replace(/^\w+ of /, ''), beds = this.#garden(), open = beds.flatMap(b => [0, 1, 2].filter(i => !this.#row(b, i)).map(i => ({ b, i }))), b = open[0]?.b
    if (!sure && (/\b(harvest|reap|save|weeds?)\b/i.test(text) || (beds.length && !b) || (!!this.#cut(crop).length && !/\b(sow|sowing|plant|planting|grow|bury|(in|into|under) (the )?(\w+ )?(earth|soil))\b/i.test(text)))) return // what stands there ripe is meant, and not what he holds
    if (!beds.length) { if (!sure) return; this.stuff.start('plant', 0.1, { event: 'Tried something. It did not work' }); return `You push the ${plain} between the grass. The roots of the grass are thick there, and no earth is open. You pick the ${plain} up again.` }
    if (!b) return 'All of the open earth here has plants.'
    // One row of each that he names, and again, until the earth or the seeds are at their end.
    const left = held.map(o => ({ ...o, crop: cropOf(o.is)!, least: SOWS[cropOf(o.is)!][o.is]! })), rows: { bed: string; row: number; what: string; crop: FieldCrop }[] = [], uses: Record<string, number> = {}
    for (let more = true; more;) { more = false; for (const o of left) if (o.n >= o.least && open[rows.length]) { const { b, i } = open[rows.length]!; rows.push({ bed: b.id, row: i, what: this.stuff.key(FRUIT[o.crop], true)!, crop: o.crop }); o.n -= o.least; uses[o.key] = (uses[o.key] ?? 0) + o.least; more = true } }
    if (!rows.length) return `${(this.stuff.have()[it.key] ?? 0) > it.n ? 'You take one' : 'You have only one'} ${stuff(it.key).one}. It is not enough for a row.`.replace(/one (handful|bunch) /, 'one $1 ')
    const all = this.#all(), one = Object.keys(uses).length < 2, crops = [...new Set(rows.map(r => r.crop))], pale = open.slice(0, rows.length).some(o => this.#more(o.b).tired[o.i]! > 0.45)
    while (s.rows.length < all.length * 3) s.rows = [...s.rows, null]
    for (const [k, n] of Object.entries(uses)) this.stuff.use(k, n)
    this.#face(b)
    this.#does({ event: `Planted ${list(crops)} in the garden`, does: 'sow', at: rows.map(({ bed, row, what }) => ({ bed, row, what })) }, 'plant', (0.12 + 0.28 * rows.length) * (1 - 0.4 * this.#skill()), { row: rows[0]!.what as Crop /* the first row also by the old way, so that he stands at it and an older program ends it */, key: String(all.indexOf(b) * 3 + rows[0]!.row), skill: 'gardening' })
    const said = one ? plain : list(Object.keys(uses).map(k => stuff(k).many.replace(/^\w+ of /, ''))), them = !one || /s$/.test(plain)
    return `${one && crop === 'potatoes' ? 'Each potato lies in a hole of its own.' : `The ${said} ${them ? 'lie' : 'lies'} in the loose earth, in ${rows.length > 1 ? 'lines' : 'a line'}.`} The earth is over ${them ? 'them' : 'it'} now.${pale ? ' It is pale and falls apart between your claws.' : ''}`
  }
  /** Dung and ash on the earth. */
  #feeds(t: Try, word: string, all: string): string | undefined {
    const it = this.stuff.named(t).find(o => o.is === 'dung' || o.is === 'ash'), [b] = this.#near(REACH)
    if (!it || !b || !/^(spread|put|lay|dig|press|throw|scatter|mix|use|rub|plant|strew|feed)$/.test(word) || !FIELD_WORDS.test(all)) return
    const n = Math.min(it.n, 3)
    this.stuff.use(it.key, n); this.#face(b)
    this.#does({ event: `Scattered ${it.is} over the garden`, does: 'feed', at: [{ bed: b.id }], much: n * (it.is === 'dung' ? 0.25 : 0.12) }, 'spread', 0.2, { skill: 'gardening', much: 0.01 })
    return it.is === 'dung' ? 'You work the dung into the earth. It smells strong, and the earth gets dark and crumbly.' : 'The grey ash goes into the earth. The rain and your paws mix it in, and the earth gets darker.'
  }

  // ---- the fence

  /** Where a new piece of fence goes, when he builds it for a bed or a pen. undefined: it goes where he stands, as before. A text: why it cannot go there. */
  ring(words: string, made: Built): Built | string | undefined {
    const s = this.#s, f = this.#f, pen = isPen.test(words) && !/\b(keep|out|against|garden|beds?|crops?|plants?)\b/i.test(words), [bed] = this.#near(5)
    const last = s.built.filter(b => isFence(b) && far(b, s) < 5).length > 0, begun = f.rings.filter(r => far(r, s) < 5 && (pen ? !r.bed : r.bed || !FIELD_WORDS.test(words)) && free(r, s.built, f.gates).length).sort((a, b) => far(a, s) - far(b, s))[0]
    let r = last ? begun : undefined
    if (!r && !pen && bed && (FIELD_WORDS.test(words) || /\b(round|around|close|protect|carrots?|cabbage|onions?|potatoes|beans|grain)\b/i.test(words))) r = f.rings.find(r => r.bed === bed.id) ?? { id: `r${bed.id}`, x: bed.x, z: bed.z, turn: bed.turn, w: 2 * PIECE, d: PIECE, bed: bed.id }
    if (!r && pen) for (const d of [2.6, 3.4, 4.4]) {
      const at = [0, 0.8, -0.8, 1.6, -1.6, 2.4, 3.1].map(a => ({ x: s.x + Math.sin(s.heading + a) * d, z: s.z + Math.cos(s.heading + a) * d })).find(p => !s.built.some(b => !b.held && !b.site && far(b, p) < 2.9 || b.site && far(b, p) < 4.6) && !waterNear(p.x, p.z, 2) && [-1, 0, 1].every(u => [-1, 0, 1].every(v => !this.#l.body.blocked(p.x + u * 1.5, p.z + v * 1.5))))
      if (at) { r = { id: `r${made.id}`, ...at, turn: s.heading, w: 2 * PIECE, d: 2 * PIECE }; break }
    }
    if (!r) return
    const open = free(r, s.built, f.gates).filter(p => !s.built.some(b => !isFence(b) && !b.held && b.id !== r.bed && far(b, p) < 0.5)).sort((a, b) => far(a, s) - far(b, s))
    if (!open.length) return
    if (inside(r, s, 0.1) && free(r, s.built, f.gates).length === 1) return 'You stand inside, and this is the last open side. You go in and out here.'
    if (!f.rings.some(o => o.id === r.id)) f.rings = [...f.rings, r].slice(-20)
    this.#keep()
    return { ...made, x: open[0]!.x, z: open[0]!.z, turn: open[0]!.turn }
  }
  /** Opens and closes a piece of the fence, climbs over it, and lets his animals in and out. */
  #gate(word: string, all: string, names: string): string | undefined {
    const s = this.#s, f = this.#f, fence = s.built.filter(b => isFence(b) && b.left <= 0 && distanceTo(b, s.x, s.z) < 3).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z)), body = this.#l.body
    const about = /\b(fence|gate|pen|coop)\b/i.test(all), lets = /\b(let|lead|bring|drive|call|send|take|herd|shut|lock) .*\b(in|inside|into|out|home)\b/i.test(`${word} ${all}`) && isPen.test(all.replace(/\bpen\b/gi, ''))
    if (!fence.length || !(about || lets) || /^(tie|weave|stack|lean|dig|hit|build|make)$/.test(word) && !/\b(open|close|shut|let)\b/i.test(all)) return
    if (/^(climb|jump|step|go)$/.test(word) || /\b(climb|jump|get|step) (over|out)\b/i.test(all)) {
      const b = fence[0]!, side = [0.7, -0.7].map(v => ({ x: b.x + Math.sin(b.turn) * v, z: b.z + Math.cos(b.turn) * v })).sort((p, q) => far(q, s) - far(p, s))[0]!
      if (distanceTo(b, s.x, s.z) > REACH) return
      if (body.blocked(side.x, side.z)) return 'You look over the fence. Behind it is no room for you to stand.'
      body.start({ kind: 'walk', path: [[s.x, s.z], [side.x, side.z]], start: this.#now, to: 'the other side of the fence', tempo: 0.5 })
      return 'You climb up on the fence, and down on the other side.'
    }
    const opens = /\bopen(s|ed)?\b/i.test(`${word} ${all}`), shuts = /\b(close|closes|shut|shuts|lock)\b/i.test(`${word} ${all}`), gate = fence.find(b => f.gates[b.id])
    if (lets) {
      const out = /\b(out|outside)\b/i.test(all), r = this.#pens().filter(r => far(r, s) < 7).sort((a, b) => far(a, s) - far(b, s))[0]
      if (!r) return
      const kinds = /\bhens?|chickens?/i.test(names + all) ? ['hen'] : ['cow', 'pig', 'horse'].filter(k => new RegExp(`\\b${k}s?\\b`, 'i').test(all)), them = (this.#pets?.by('pets', p => p.grazers()) ?? []).filter(a => a.his && far(a, s) < 18 && inside(r, a) === out && (!kinds.length || kinds.includes(a.kind)))
      if (!them.length) return `None of them ${out ? 'is in there' : 'is near here'}.`
      if (this.#shuts(r.id, r)) return 'The fence is closed all round. No side is open for them.'
      const went = them.filter((a, i) => { const [x, z] = out ? [r.x + (s.x - r.x) * 2.2 + i * 0.4, r.z + (s.z - r.z) * 2.2] : [r.x + (i % 3 - 1) * 0.7, r.z + (Math.floor(i / 3) - 0.5) * 0.7]; return this.#pets!.by('pets', p => p.leads(a.id, [x, z], HOUR)) })
      if (!went.length) return 'They stand still and look at you. They do not find the way.'
      const who = went.length > 1 ? `the ${went.every(a => a.kind === went[0]!.kind) ? `${went[0]!.kind}s` : 'animals'}` : went[0]!.called
      this.stuff.start('roll', 0.1, { event: out ? `Let ${who} out of the pen` : `Let ${who} into the pen` })
      return `You walk behind them with open arms. ${big(who)} ${went.length > 1 ? 'go' : 'goes'} ${out ? 'out' : 'in'} through the opening.`
    }
    if (opens && !gate) {
      const b = fence.find(b => f.rings.some(r => free(r, [b]).length < free(r, []).length)), r = b && f.rings.find(r => free(r, [b]).length < free(r, []).length)
      if (!b || !r) return
      const to = swung(b, r)
      if (body.blocked(to.x, to.z) && far(to, s) > 0.6) return 'You pull at the fence. It does not turn, because something stands in its way.'
      f.gates[b.id] = { x: b.x, z: b.z, turn: b.turn }; if (!f.hinged.includes(b.id)) f.hinged = [...f.hinged, b.id].slice(-20); this.#keep()
      s.built = s.built.map(o => (o.id === b.id ? { ...o, ...to } : o))
      this.stuff.start('lean', 0.03, { event: 'Opened the fence' })
      return 'You lift one end of the fence and swing it out. There is an opening beside it.'
    }
    if (opens) return 'One side of the fence is open already.'
    if (!shuts) return
    if (!gate) return fence.length ? 'No piece of the fence here stands open.' : undefined
    const to = f.gates[gate.id]!
    if (s.items.some(i => !i.on && far(i, to) < 0.2) || distanceTo({ ...gate, ...to }, s.x, s.z) < 0.15) return 'You stand in the opening yourself.'
    delete f.gates[gate.id]; this.#keep()
    s.built = s.built.map(o => (o.id === gate.id ? { ...o, ...to } : o))
    this.stuff.start('lean', 0.03, { event: 'Closed the fence' })
    const r = f.rings.find(r => far(r, to) < 3)
    return `You swing the fence back, and it stands in its line again.${r && this.#shuts(r.id, r) ? ' No side is open.' : ' There is still a gap on another side.'}`
  }

  // ---- in words

  /** His beds near him, in the place of the old line about the garden. Empty: none is near. */
  garden(): string {
    const all = this.#near(SEES).slice(0, 2).map(b => this.#says(b))
    return all.length ? `\nIn your garden ${all[0]}${all[1] ? ` In the next bed ${all[1]}` : ''}` : ''
  }
  /** One bed as he sees it. */
  #says(b: Built): string {
    const m = this.#f.beds[b.id], rows = [0, 1, 2].map(i => { const r = this.#row(b, i); return r ? this.#plant(this.crop(r.what), r.grown, m?.rows[i] ?? undefined) : '' }), full = [...new Set(rows.filter(Boolean))], open = rows.filter(r => !r).length, dry = [0, 1, 2].some(i => { const r = this.#row(b, i); return r && r.wet <= 0 }), damp = [0, 1, 2].some(i => (this.#row(b, i)?.wet ?? 0) > 0)
    const says = [...full, ...(open && full.length ? [open > 1 ? 'open earth' : 'an open row'] : [])], weeds = m?.weeds ?? 0, white = yearAt(this.#now, this.#s).snow > 0.5 && exposure(this.#s.built, b.x, b.z).rain > 0.5
    return `${full.length ? `there ${/^(small|young) (grain |cabbage )?plants?\b|^small cabbage plants/.test(says[0]!) || /s\b|^(carrots|beans)/.test(says[0]!.split(' ').find(w => !['ripe', 'young', 'tall', 'small', 'bitten', 'dry'].includes(w)) ?? '') ? 'are' : 'is'} ${list(says)}.` : white ? 'nothing grows. Snow lies on the earth.' : 'nothing grows. The earth lies open.'}${full.length ? (white ? ' Snow lies on the earth.' : dry ? ' The earth is pale and dry.' : damp ? ' The earth is damp.' : '') : ''}${weeds > 0.65 ? ' Weeds stand thick between the rows.' : weeds > 0.3 ? ' Weeds grow between the rows.' : ''}`
  }
  #plant(crop: Grown, grown: number, x?: RowMore): string {
    const stage = stageOf(grown), mixed = !FIELD.includes(crop as FieldCrop) && stage < 3, name = mixed ? 'plants' : crop, stem = !!x && (crop === 'grain' || crop === 'beans') && x.dry >= DRY_STEM
    return stage === 0 ? `a dark row with ${mixed ? 'seeds' : crop} in it` : stage === 1 ? (mixed ? 'small plants with two leaves' : `small ${name === 'grain' || name === 'cabbage' ? `${name} plants` : name} with two leaves`)
      : `${x && x.eaten > 0.3 ? 'bitten ' : ''}${stage === 2 ? YOUNG[crop] ?? `young ${name}` : stage === 3 ? FULL[crop] : stem ? (crop === 'grain' ? 'dry pale grain with hanging ears' : 'dry beans in brown pods') : RIPE[crop] ?? `ripe ${name}`}`
  }
  /** More about the bed that he looks at. */
  look(b: Built): string { return ` ${big(this.#says(b))}${this.#tired(b) && !/Snow lies/.test(this.#says(b)) ? ' The earth is pale and falls apart between your claws.' : ''}${this.#fenced(b) ? ' The fence closes it, and no side is open.' : ''}` }
  #tired(b: Built) { return (this.#f.beds[b.id]?.tired ?? []).some(t => t > 0.45) }

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep' || s.waits) return []
    const out: Fact[] = [], light = isLight(now, s), put = (key: string, text: string, weight: number, again: number | undefined, at: { x: number; z: number }) => out.push({ key: `farm ${key}`, text, weight, ...(again !== undefined && { again }), spots: [[at.x, at.z]] })
    if (light) for (const o of this.#wild(s.x, s.z, WILD).sort((a, b) => Math.hypot(a.src.at[0] - s.x, a.src.at[1] - s.z) - Math.hypot(b.src.at[0] - s.x, b.src.at[1] - s.z)).slice(0, 2)) put(`wild ${o.crop}`, STANDS[o.crop], 0.55, 72, { x: o.src.at[0], z: o.src.at[1] })
    // All his beds are one garden for him: of two that have the same, he hears it once.
    const beds = this.#near(SEES), trace = light && beds.flatMap(b => { const t = this.#f.beds[b.id]?.trace; return t && now - t.at < 2 * DAY && [0, 1, 2].some(i => { const r = this.#row(b, i); return r && this.crop(r.what) === t.crop }) ? [{ b, t }] : [] }).sort((a, b) => b.t.at - a.t.at)[0], pale = beds.find(b => this.#tired(b))
    if (trace) put('trace', LEAVES[trace.t.who](trace.t.crop), 0.6, 48, trace.b)
    if (pale) put('tired', 'The earth in your garden is pale, and it falls apart between your claws.', 0.4, 120, pale)
    for (const b of beds) {
      const m = this.#f.beds[b.id], r = this.#f.rings.find(r => r.bed === b.id), fences = r ? s.built.filter(o => isFence(o) && o.left <= 0 && far(o, r) < 2.4).length : 0
      if (!m) continue
      if (this.#fenced(b)) put(`shut ${b.id}`, 'The fence closes your garden, and no side of it is open.', 0.4, undefined, b); else if (fences > 1) put(`gap ${b.id}`, 'The fence stands along a part of your garden. On the other side the grass goes up to the earth.', 0.4, 72, b)
      if ([0, 1, 2].some(i => { const row = this.#row(b, i); return row && row.grown >= 1 && this.crop(row.what) === 'grain' && (m.rows[i]?.dry ?? 0) >= DRY_STEM })) put('ears', 'The ears of the grain rustle in the wind. Here and there a grain falls out on the earth.', 0.45, 72, b)
    }
    // What lies in his paws or beside him, and shows what is in it.
    const have = this.stuff, open = light && this.#near(REACH + 0.5).some(b => [0, 1, 2].some(i => !this.#row(b, i))), fire = s.fires.some(f => f.until > now && far(f, s) < 3), water = !!waterNear(s.x, s.z, 1.6)
    if (have.n('potato')) put('shoots', 'A small white shoot comes out of one of the potatoes.', 0.4, 120, s)
    if (open && ['carrot seeds', 'cabbage seeds', 'onion seeds', 'grain', 'beans'].some(k => have.n(k as FarmStuff))) put('falls', 'A seed falls out of your paw on the open earth, and it is gone between the dark crumbs.', 0.4, 96, s)
    if (have.n('dry grain ears')) put('loose', 'The grains sit loose in the dry ears. Some roll out when you press them.', 0.4, 72, s)
    else if (have.n('grain ears')) put('soft', 'The grains in the fresh ears are still soft. The ears that lie in the sun get pale.', 0.35, 96, s)
    if (have.n('grain') && !have.n('flour')) put('white', 'One of the grains is broken. It is white inside, like dust.', 0.38, 96, s)
    if (have.n('flour') && water) put('sticks', 'Your wet paw touches the flour. It sticks together there in a soft lump.', 0.4, 72, s)
    if (have.n('dough') && fire) put('crust', 'The dough lies near the fire. On the warm side it has a thin hard skin.', 0.45, 48, s)
    for (const r of this.#pens()) if (far(r, s) < 7) {
      const pen = this.#f.pens[r.id], shut = this.#shuts(r.id, r)
      if (shut) put(`pen ${r.id}`, inside(r, s) ? 'The fence stands all round you, and no side is open.' : 'The fence closes a piece of grass all round.', 0.4, inside(r, s) ? 10 : undefined, r)
      if (shut && (pen?.thirst ?? 0) > 9) put(`thirst ${r.id}`, 'The animals in the pen lick at the ground. There is no water behind the fence.', 0.65, 16, r)
      else if (shut && this.bare(r) && (this.#f.pens[r.id]?.closed ?? 0) > 30) put(`grass ${r.id}`, 'The grass in the pen is eaten down to the earth.', 0.55, 24, r)
      else if (!shut && Object.keys(this.#f.gates).some(id => s.built.some(b => b.id === id && far(b, r) < 4))) put(`open ${r.id}`, 'One side of the pen stands open.', 0.35, 24, r)
    }
    for (const [id, o] of Object.entries(this.#f.figures)) if (now - o.at > FEARS && far(o, s) < SEES && light) { const b = s.built.find(b => b.id === id); if (b && /^[\p{L} ']+$/u.test(b.name)) put(`used ${id} ${Math.round(o.at / HOUR)}`, `There are droppings of birds on the ${b.name} beside your garden.`, 0.45, undefined, b) }
    return out
  }
  told(): void {}

  // ---- what the page gets

  shows(): FarmShown {
    const now = this.#now, s = this.#s, me = poseAt(s, now), beds = this.#all().filter(b => b.left <= 0 && !b.held).map((b): BedShown => {
      const m = this.#f.beds[b.id] ?? bare(), rows = [0, 1, 2].map((i): RowShown | null => {
        const r = this.#row(b, i), x = m.rows[i], crop = r && this.crop(r.what)
        return r && crop ? { crop, stage: stageOf(r.grown), part: tenth(partOf(r.grown)), dry: r.wet > 0 ? 0 : tenth(clamp(0.4 + (x?.thirst ?? 0))), eaten: tenth(x?.eaten ?? 0), ...(x && (crop === 'grain' || crop === 'beans') && x.dry >= DRY_STEM && { stem: true as const }) } : null
      }), wet = [0, 1, 2].flatMap(i => this.#row(b, i)?.wet ?? [])
      return { bed: b.id, rows, dry: wet.length ? tenth(1 - wet.reduce((a, v) => a + v, 0) / wet.length) : 0.5, weeds: tenth(m.weeds), tired: tenth(m.tired.reduce((a, v) => a + v, 0) / 3), ...(this.shut(b) && { shut: true as const }) }
    })
    const wild = this.#wild(me.x, me.z, 40).slice(0, MOST_WILD).map((o): WildShown => ({ id: o.src.id, crop: o.crop, x: Math.round(o.src.at[0] * 100) / 100, z: Math.round(o.src.at[1] * 100) / 100, stage: 4, much: 1 }))
    const gates = s.built.filter(b => isFence(b) && (this.#f.hinged.includes(b.id) || this.#f.gates[b.id])).map(b => b.id)
    const is = { beds, wild, ...(gates.length && { gates }) }, text = JSON.stringify(is)
    if (this.#shown?.text !== text) this.#shown = { text, is }
    return this.#shown.is
  }
  held(by: number): void {
    const f = this.#f
    if (!(by > 0) || f.at === undefined) return
    f.at = Math.min(this.#now, f.at + by); for (const o of Object.values(f.figures)) o.at += by; for (const k of Object.keys(f.taken)) f.taken[k]! += by; for (const b of Object.values(f.beds)) if (b.trace) b.trace.at += by
    this.#keep()
  }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#keep() }
  close(): void { this.#shown = undefined; this.#closed.clear() }
}
