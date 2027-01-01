/**
 * Only with "order": a spot at his home that he names is that spot, and what he lays down at home without a word goes where he keeps its kind.
 * Where a kind has its place: a piece of his picture (picture.ts) comes first, then the place that he chose or that was used first (spots.json), then his oldest heap of it, then a free spot along a wall.
 * It only says where. Trying lays it there, and near() in acts.ts walks there first. Nothing here moves what lies already.
 */
import { join } from 'node:path'
import { plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { canReach, type Pt } from '../shared/land.ts'
import { builtBy, distanceTo, doorAt, homeAt, homesOf, HU, HV, keptFree, local, outOf, partOf, roofed, vesselOf, walkable, within, type Built, type Heap, type Home } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { isPegs } from '../shared/pegs.ts'
import { isStack } from '../shared/stack.ts'
import { hisHeaps } from '../shared/store.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import { halfWide, sayWhere, spotsOf, whereAt, type Spot, type Where } from './place.ts'
import { onlyKeeps } from './reasons.ts'

type Wall = 'left' | 'right' | 'back' | 'front'
/** What his words say. floor: he names the floor itself. heap: a heap of his, of this stuff or of what he holds. half: under which half of the roof. fire: the one by the fire. */
export type Said = { at: 'in' | 'out' | 'door' | 'heap' | 'kept'; home?: 'house' | 'shelter'; wall?: Wall; half?: 'left' | 'right'; heap?: string; floor?: true; under?: true; fire?: true }

const FIRST = /^(?:(?:right|down|back|out|on|onto|in|into|at|to|over|the|my|our|your|this|that|a|some|old|own|same|dry|warm|free|bare|flat|clean|good|big|small|little|loose) )+/
/** Behind these words stands where the thing is that he names first. */
const MORE = / (?:of|under|underneath|below|beneath|by|beside|near|next to|close to|in|inside|at|on|with|where|outside|behind|from|against|along|so|that|for) /
const SPOT = /\b(?:floor|ground|spot|place|corner|space|side|earth|boards)\b/, HEAP = /\b(?:heap|pile)\b/, HOUSE = /\b(?:house|home|hut|cabin)\b/, ROOF = /\b(?:roof|beams?|cover)\b/, UNDER = /\b(?:under|underneath|below|beneath)\b/
const KEPT = /\bwhere (?:i|you) (?:always )?(?:keep|kept)\b|^(?:(?:in|to|at|on) )?(?:its|their) (?:own |usual )?(?:place|spot)$/ // "where I keep it": the place of its kind
const BY_WALL = /\b(?:by|beside|near|next to|close to|at|along|against|behind|outside) (?:the |my )?(?:left|right|back|front) wall\b/
/** The spot at home that he means. undefined: he means something else, and it is as before. Words that are only the name of a part, such as "the right wall of the house", are work on it. */
export function homeSpot(on: string): Said | undefined {
  const t = on.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim(), bare = t.replace(FIRST, ''), cut = ` ${bare}`.search(MORE), head = cut < 1 ? (cut < 0 ? bare : '') : bare.slice(0, cut - 1), rest = bare.slice(head.length)
  const home = /\b(?:shelter|lean to)\b/.test(t) ? 'shelter' as const : /\b(?:house|hut|cabin)\b/.test(t) ? 'house' as const : undefined, wall = /\b(left|right|back|front) wall\b/.exec(t)?.[1] as Wall | undefined ?? (/\b(back|left|right) (?:\w+ )?corner\b/.exec(t)?.[1] as Wall | undefined), half = /\b(left|right) (?:half|side) of (?:the |my )?roof\b/.exec(t)?.[1] as 'left' | undefined
  const fire = /\b(?:fire|fireplace|hearth)\b/.test(rest), more = { ...(home && { home }), ...(half && { half }), ...(fire && { fire }) }, under = UNDER.test(t) && ROOF.test(t)
  if (HEAP.test(head)) { const of = stuffIn(/^ of (.+)/.exec(rest)?.[1]?.split(MORE)[0] ?? '') ?? stuffIn(head); return { at: 'heap', ...more, ...(of && { heap: of }), ...(under && { under }) } }
  if (KEPT.test(t)) return { at: 'kept', ...more }
  const spot = SPOT.test(head), by = BY_WALL.test(t) || /^(?:right |down |close |outside |inside )*(?:by|beside|near|next to|close to|at|along|against|behind|outside|in front of)\b/.test(t) || (spot && /^ (?:by|beside|near|next to|close to|at|along|against|outside|behind|in front of)\b/.test(rest)), out = /\b(?:outside|behind)\b/.test(t)
  if (by && /\bdoor\b/.test(t) && !wall) return { at: 'door', ...more }
  if (wall && (by || (spot && /^ (?:under|of|in|inside)\b/.test(rest))) && !under) return { at: out ? 'out' : 'in', wall, ...more }
  if (/\bbehind (?:the |my )?(?:house|home|hut|cabin)\b/.test(t)) return { at: 'out', wall: 'back', ...more }
  if (by && !under && HOUSE.test(t) && (out || /\b(?:by|beside|next to|near|close to|in front of) (?:the |my )?(?:house|home|hut|cabin)\b/.test(t))) return { at: 'out', ...(/\bin front of\b/.test(t) && { wall: 'front' as const }), ...more }
  if (under && (spot || /^(?:right |down )?(?:under|underneath|below|beneath) /.test(t))) return { at: 'in', ...(wall && { wall }), ...(/\bfloor\b/.test(head) && { floor: true as const }), ...more }
  if (spot && !by && !/\bside\b/.test(head) && (home || HOUSE.test(t) || /\bfloor\b/.test(head))) return { at: 'in', ...(/\bfloor\b/.test(head) && { floor: true as const }), ...more }
  return /^(?:(?:at|in|into|inside|to) )?(?:(?:the|my|your) )*(?:house|home|hut|cabin|shelter)$/.test(t) ? { at: 'in', ...more } : undefined
}

/** What lies together at home. undefined: it has no place of its own, as his clothes. Dry stuff and tools go under the roof. spoils: food that does not keep too, for a spot that he names. */
export type Kind = 'tools' | 'stones' | 'poles' | 'sticks' | 'dry stuff' | 'food'
export function kindOf(k: string, spoils = false): Kind | undefined {
  const s = stuff(k)
  if (!s || s.cloth || k.startsWith('~') || ['basket', 'pot', 'dry pot', 'soft pot', 'pillow'].includes(k) || /blanket|cloak/.test(k)) return
  return s.tool ? 'tools' : s.food ? (spoils || (s.keeps ?? 0) >= 200 ? 'food' : undefined) : s.hard ? 'stones' : (s.stiff ?? 0) > 0.5 ? ((s.long ?? 0) >= 0.9 ? 'poles' : 'sticks') : s.leafy || s.bend || s.tinder && !s.sticky ? 'dry stuff' : undefined
}
const OUTSIDE: ReadonlySet<Kind> = new Set(['stones', 'poles'])

/** A word of ours in an act of a row, that he never reads: it lies where he stands. */
export const STAYS = 'where_he_stands'
/** A later act in the same row works with it, or in this row he walked to another thing than his house: then it lies where he stands. */
export function staysHere(acts: readonly { name: string; input: unknown }[], i: number): boolean {
  const word = (o: unknown) => (typeof o === 'string' ? o : ''), of = (a: { input: unknown }) => (a.input ?? {}) as Record<string, unknown>, me = acts[i]!, what = word(of(me).what), kinds = what.split(/,| and /).map(p => stuffIn(p)).filter(Boolean)
  const went = acts.slice(0, i).findLast(a => /^walk/.test(a.name) || (a.name === 'put_down' && !!homeSpot(word(of(a).on)))), to = went && /^walk/.test(went.name) ? word(of(went).target) : undefined
  if (to !== undefined && !/^(?:(?:the|my|our) )*(?:house|home|hut|cabin)$/i.test(to.trim())) return true
  return acts.slice(i + 1).some(a => a.name === 'go_on' || [of(a).what, of(a).thing, of(a).on, ...(Array.isArray(of(a).things) ? of(a).things as unknown[] : [])].some(o => { const k = stuffIn(word(o)); return k !== undefined && (!kinds.length || kinds.includes(k)) }))
}

/** In the evening a tool that he lays down without a spot goes where he keeps it, also in the dark: that is what he puts it away for. */
export function putsAway(input: unknown): { on: string } | undefined { const { what, on } = (input ?? {}) as Record<string, unknown>, k = typeof what === 'string' && !on ? stuffIn(what) : undefined; return k && stuff(k).tool ? { on: 'where I keep it' } : undefined }

/** Where it goes. into: the heap that it joins. name: how he hears of the way there. free: he named no spot, so it can as well lie beside him. store: the wood stack in which it goes or the pegs on which it hangs, and no heap. */
export type Target = { at: Pt; stand: Pt; into?: Heap; name: string; free?: true; store?: string; of: string; u: number; v: number; home: Home }
type Place = { home: string; kind: Kind; u: number; v: number; next?: { u: number; v: number }; piece?: number; chose?: number; stack?: number } // next: he named another spot once. piece: the piece of his picture that gave it. chose: he chose it by his own words, and no piece up to this one counts any more. stack: the same for the day on which he made his wood stack or his pegs
type File = { v: 1; all: Place[]; round?: Record<string, number> } // round: when he last heard that he went round this thing

const isPlace = (p: Place | null) => !!p && typeof p === 'object' && typeof p.home === 'string' && typeof p.kind === 'string' && Number.isFinite(p.u) && Number.isFinite(p.v) && Math.hypot(p.u, p.v) < 9 && [p.piece, p.chose, p.stack].every(n => n === undefined || Number.isFinite(n)) && (p.next === undefined || (!!p.next && Number.isFinite(p.next.u) && Number.isFinite(p.next.v)))
function read(file: string): File {
  const f = loadPart<File>(file), round = f?.v === 1 && f.round && typeof f.round === 'object' && !Array.isArray(f.round) ? Object.fromEntries(Object.entries(f.round).filter(([, t]) => Number.isFinite(t))) : undefined
  return f?.v === 1 && Array.isArray(f.all) ? { v: 1, all: f.all.filter(isPlace), ...(round && { round }) } : { v: 1, all: [] }
}
const steps = (from: number, to: number, by: number) => Array.from({ length: Math.floor((to - from) / by + 1e-6) + 1 }, (_, i) => from + i * by)
export const AROUND = 9 // metres: how far from his house a heap still belongs to it
const IN = 0.4, OUT = 0.5, HEAPS = 0.44 // metres: from the middle of a wall to what lies along it, between two heaps (less than the 0.45 from one spot to the next, or the rounding of a processor takes each second spot)
/** The spots along a wall, in the directions of the house. */
const along = (w: Wall, out: boolean, off = 0): Pt[] => (w === 'left' || w === 'right' ? steps(out ? -1.4 : -1.2, out ? 1.4 : 0.6, 0.45).map(v => [(w === 'left' ? -1 : 1) * (out ? HU + OUT + off : HU - IN - off), v]) : w === 'back' ? steps(-1, 1, 0.4).map(u => [u, out ? -HV - OUT - off : -HV + IN + off]) : steps(0.6, out ? 1.5 : 1.15, 0.45).map(u => [u, out ? HV + OUT + off : HV - IN - off]))
/** What his words mean in the names of place.ts, which his picture has too. */
const spotIn = (said: Said): Spot | undefined => (said.at === 'door' ? 'beside the door' : !said.wall ? undefined : said.at === 'in' ? `inside by the ${said.wall} wall` : said.wall === 'back' ? 'behind the house' : said.wall === 'front' ? 'in front of the house' : `outside by the ${said.wall} wall`)
const WALLS: readonly Wall[] = ['right', 'left', 'back']

export class Spots {
  #file: string
  #f: File
  #b: Body
  constructor(body: Body, dir: string) { this.#b = body; this.#file = join(dir, 'spots.json'); this.#f = read(this.#file) }
  get #s() { return this.#b.state }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }

  /** why: what he lays it down for. joins: may it lie with this heap? keep: he named no spot. undefined: nothing here is meant, or no way goes there. */
  find(k: string, said: Said | undefined, why: string | undefined, joins: (h: Heap) => boolean): Target | undefined {
    const s = this.#s, homes = homesOf(s.built).filter(h => !!roofed(h)), fires = [...s.fires].sort((a, b) => this.#near(a) - this.#near(b))
    if (!homes.length) return
    const heaps = hisHeaps(s).filter(h => !h.in && !vesselOf(h)), toFire = (p: { x: number; z: number }) => Math.min(99, ...fires.map(f => Math.hypot(f.x - p.x, f.z - p.z)))
    if (said?.at === 'heap') {
      const of = said.heap ?? k, all = heaps.filter(h => h.has[of] && homes.some(o => Math.hypot(o.x - h.x, o.z - h.z) < AROUND) && (!said.under || homes.some(o => within(o, h.x, h.z)))), to = all.sort((a, b) => (said.fire ? Math.round(toFire(a) - toFire(b)) : 0) || this.#near(a) - this.#near(b))[0]
      if (to) return this.#to(this.#homeBy(homes, to), k, [to.x, to.z], `the ${plainOf(of)}`, to)
      if (!said.under) return
    }
    if (!said) { // he named no spot: only at his house, and only when nothing else is meant with it
      const h = homeAt(s.built, s.x, s.z), house = h && homes.includes(h) ? h : homes.filter(h => h.kind === 'house' && this.#near(h) < AROUND).sort((a, b) => this.#near(a) - this.#near(b))[0]
      const to = house?.kind === 'house' && kindOf(k) && onlyKeeps(why) ? this.#keeping(house, k, joins, undefined) : undefined
      return to && { ...to, free: true }
    }
    const here = homeAt(s.built, s.x, s.z), may = homes.filter(h => (!said.home || h.kind === said.home) && (!said.floor || said.home || !!partOf(h, 'floor') || !homes.some(o => partOf(o, 'floor'))))
    const h = said.fire && said.at === 'in' && !said.wall ? [...may].sort((a, b) => toFire(a) - toFire(b))[0] : may.find(h => h === here) ?? [...may].sort((a, b) => Number(b.kind === 'house') - Number(a.kind === 'house') || this.#near(a) - this.#near(b))[0]
    if (!h) return
    if (h.kind === 'shelter') return this.#inShelter(h, k, joins)
    if (said.at === 'kept') return this.#keeping(h, k, joins, undefined)
    const spot = spotIn(said)
    if (spot || said.at === 'out') {
      const there = spot && this.#first(h, k, this.#by(h, spot), joins)
      if (there && said.wall) this.#chose(h, k, there)
      if (there) return there
      const to: Pt | undefined = said.at === 'door' ? [0.65, HV + 0.5] : said.wall && along(said.wall, said.at !== 'in').at(said.wall === 'front' ? 0 : 2), all = [0, 0.45, 0.9].flatMap(off => ([...WALLS, 'front'] as const).flatMap(w => along(w, said.at !== 'in', off))), far = (p: Pt) => (to ? Math.hypot(p[0] - to[0], p[1] - to[1]) : 0)
      return this.#first(h, k, all.sort((a, b) => far(a) - far(b)), joins) // that spot is full: as near to it as it goes
    }
    // Under his roof. What he works with just now lies beside him there, and all else where he keeps it.
    const half = ([u]: Pt) => !said.half || (said.half === 'left' ? u < 0 : u > 0)
    return here === h && !onlyKeeps(why, true) ? this.#beside(h, k, half, joins) : this.#keeping(h, k, joins, half)
  }

  /** Do these words name the spot of this wood stack of his? "Outside by the right wall" does when it stands there, "beside the house" always, "where I keep my wood" when his wood goes in it, and "with the other sticks" when they lie in it and nowhere else. */
  namesStack(said: Said, k: string, b: Built, holds: readonly string[]): boolean {
    const s = this.#s, h = this.#homeBy(homesOf(s.built).filter(h => h.kind === 'house' && !!roofed(h)), b), spot = spotIn(said), of = said.heap ?? k
    if (!h || said.home === 'shelter' || said.under || said.fire) return false
    if (said.at === 'heap') return holds.includes(of) && !hisHeaps(s).some(o => !o.in && !vesselOf(o) && o.has[of] && Math.hypot(o.x - h.x, o.z - h.z) < AROUND)
    return said.at === 'kept' ? !this.elsewhere(h, k, b) : said.at === 'out' && !said.wall ? true : said.at === 'out' && !!spot && spotsOf(s, h, b, halfWide(b)).includes(spot)
  }
  /** Has this wood its place at another spot than where the stack stands? So it is when his picture has it there, or when he chose another wall for it after he made the stack. */
  elsewhere(h: Home, k: string, b: Built): boolean {
    const here = spotsOf(this.#s, h, b, halfWide(b)), had = isPegs(b) && kindOf(k) !== 'tools' ? undefined : this.#f.all.find(p => p.home === h.id && p.kind === kindOf(k)), may = whereAt(h), of = (p: { kind: string; of: string; home: string; where: Where }) => p.kind === 'stuff' && p.of === k && p.home === h.id && p.where !== 'gone' && may.includes(p.where)
    const open = this.#b.grown?.by('order', p => p.open().find(of)), done = this.#b.grown?.by('order', p => p.done().find(of)), wants = open ?? (done && done.id > Math.max(had?.stack ?? 0, had?.chose ?? 0) ? done : undefined)
    if (wants) return !here.includes(wants.where as Spot)
    return had?.chose !== undefined && !spotsOf(this.#s, h, (([x, z]) => ({ x, z }))(outOf(h, had.u, had.v))).some(o => here.includes(o))
  }
  /** His wood stack stands now, and it is newer than what he chose before for his wood. The same for his pegs and his tools. */
  stacked(b: Built) {
    const h = this.#homeBy(homesOf(this.#s.built).filter(h => h.kind === 'house' && !!roofed(h)), b), of: Kind[] = isPegs(b) ? ['tools'] : ['sticks', 'poles'], last = Math.max(0, ...(this.#b.grown?.by('order', p => p.done().map(p => p.id)) ?? []))
    if (!h) return
    this.#fromPicture(h)
    this.#set(this.#f.all.map(p => { const { chose: _, next: _n, ...rest } = p; return p.home === h.id && of.includes(p.kind) ? { ...rest, piece: Math.max(p.piece ?? 0, last), stack: last } : p }))
  }

  #homeBy(homes: Home[], p: { x: number; z: number }) { return [...homes].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]! }
  /** The place of this kind. inside: only under the roof, and where this says yes. */
  #keeping(h: Home, k: string, joins: (h: Heap) => boolean, inside: ((p: Pt) => boolean) | undefined): Target | undefined {
    const s = this.#s, kind = kindOf(k, !!inside || undefined), ok = (p: Pt) => !inside || (within(h, ...outOf(h, ...p)) && inside(p)), pick = (pts: Pt[]) => { const may = pts.filter(ok); return may.length ? this.#first(h, k, may, joins) : undefined }
    const piece = this.#b.grown?.by('order', p => p.open().find(p => p.kind === 'stuff' && p.of === k && p.home === h.id))
    const wanted = piece && this.#wanted(h, k, piece.where, joins, ok)
    if (wanted) return wanted
    this.#fromPicture(h)
    const had = kind && this.#f.all.find(p => p.home === h.id && p.kind === kind), newest = this.#b.grown?.by('order', p => p.done().find(p => p.kind === 'stuff' && p.of === k && p.home === h.id)), so = newest && newest.id > (had?.chose ?? 0) ? this.#wanted(h, k, newest.where, joins, ok) : undefined // what he wanted for this very stuff, as long as he chose nothing else since
    if (so) return so
    const was = had && pick([[had.u, had.v], ...this.#beside_([had.u, had.v])])
    if (was) return was
    const old = hisHeaps(s).filter(o => !o.in && !vesselOf(o) && joins(o) && (inside ? within(h, o.x, o.z) : Math.hypot(o.x - h.x, o.z - h.z) < AROUND) && ok(local(h, o.x, o.z)) && this.#same(k, joins)(o) && !doorAt(s.built, o.x, o.z) && !this.#atFire(o)).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).map(o => this.#to(h, k, [o.x, o.z], '', o)).find(t => t)
    const to = old ?? pick((kind && OUTSIDE.has(kind) && !inside ? [...along('right', true), ...along('left', true), ...along('back', true)] : WALLS.flatMap(w => along(w, false))).filter(([u, v]) => !this.#f.all.some(p => p.home === h.id && p.kind !== kind && Math.hypot(p.u - u, p.v - v) < 0.35)).sort((a, b) => Math.hypot(a[0] + 0.5, a[1] - HV) - Math.hypot(b[0] + 0.5, b[1] - HV))) ?? (inside ? this.#beside(h, k, inside, joins) : undefined)
    if (to) this.#used(h, k, to)
    return to
  }
  /** What he wanted is so: from then on that spot is the place of its kind, also when all of it is used up. */
  #fromPicture(h: Home) {
    for (const p of [...(this.#b.grown?.by('order', p => p.done()) ?? [])].reverse()) {
      const kind = p.kind === 'stuff' && p.home === h.id && p.where !== 'gone' ? kindOf(p.of, true) : undefined, had = this.#f.all.find(o => o.home === h.id && o.kind === kind)
      if (!kind || Math.max(had?.piece ?? 0, had?.chose ?? 0) >= p.id) continue
      const lies = hisHeaps(this.#s).find(o => !o.in && o.has[p.of] && spotsOf(this.#s, h, o).includes(p.where as Spot)), [u, v] = lies ? local(h, lies.x, lies.z) : this.#by(h, p.where as Spot)[0] ?? []
      if (u !== undefined && v !== undefined) this.#set([...this.#f.all.filter(o => o !== had), { home: h.id, kind, u, v, piece: p.id }])
    }
  }
  /** Where his picture has it. */
  #wanted(h: Home, k: string, where: Where, joins: (h: Heap) => boolean, ok: (p: Pt) => boolean): Target | undefined { return where === 'gone' || !whereAt(h).includes(where) ? undefined : this.#first(h, k, this.#by(h, where).filter(ok), joins) }
  /** The ground that has this name. place.ts says what a name means, here as in his picture, and where two names fit the one that he used comes first. */
  #by(h: Home, spot: Spot): Pt[] {
    const s = this.#s, [, side, w] = /^(inside|outside) by the (left|right|back|front) wall$/.exec(spot) ?? [], names = ([u, v]: Pt) => { const [x, z] = outOf(h, u, v); return spotsOf(s, h, { x, z }) }
    const pts: Pt[] = w ? [0, 0.25].flatMap(off => along(w as Wall, side === 'outside', off)) : spot === 'behind the house' ? [0, 0.45, 0.9].flatMap(off => along('back', true, off)) : spot === 'beside the door' ? [[0.65, HV + 0.5], [1, HV + 0.5], [1.1, HV + 0.9], [1.5, HV + 0.5], [-1.6, HV + 0.5], [-1.6, HV + 0.1]] : s.fires.filter(f => Math.hypot(f.x - h.x, f.z - h.z) < AROUND).flatMap(f => steps(0, 9, 1).map(i => local(h, f.x + 1.4 * Math.sin(i * 0.63), f.z + 1.4 * Math.cos(i * 0.63))))
    return pts.filter(p => names(p).includes(spot)).sort((a, b) => Number(names(b)[0] === spot) - Number(names(a)[0] === spot))
  }
  #beside_([u, v]: Pt): Pt[] { return [[u, v + 0.45], [u, v - 0.45], [u + 0.45, v], [u - 0.45, v]].filter(([a, b]) => (Math.abs(a!) < HU && Math.abs(b!) < HV) === (Math.abs(u) < HU && Math.abs(v) < HV) && (Math.abs(a!) > HU - 0.6 || b! < 0.6 - HV || Math.abs(b!) > HV)) as Pt[] } // still along a wall
  /** What he needs for a work under his roof: with the heap for it that lies there, else along the wall that is nearest to him, and in the middle only when no wall is free. */
  #beside(h: Home, k: string, half: (p: Pt) => boolean, joins: (h: Heap) => boolean): Target | undefined {
    const near = (p: Pt) => { const [x, z] = outOf(h, ...p); return this.#near({ x, z }) }
    const heap = hisHeaps(this.#s).filter(o => !o.in && within(h, o.x, o.z) && half(local(h, o.x, o.z)) && this.#same(k, joins)(o) && !doorAt(this.#s.built, o.x, o.z)).sort((a, b) => this.#near(a) - this.#near(b)).map(o => this.#to(h, k, [o.x, o.z], '', o)).find(t => t)
    return heap ?? this.#first(h, k, WALLS.flatMap(w => along(w, false)).filter(half).sort((a, b) => near(a) - near(b)), joins) ?? this.#first(h, k, steps(-1.35, 1.35, 0.45).flatMap(u => steps(-1.2, 1.1, 0.45).map((v): Pt => [u, v])).filter(half).sort((a, b) => near(a) - near(b)), joins)
  }
  #inShelter(h: Home, k: string, joins: (h: Heap) => boolean): Target | undefined {
    const near = (p: Pt) => { const [x, z] = outOf(h, ...p); return this.#near({ x, z }) }
    return this.#first(h, k, [-0.6, 0.6, -0.3, 0.3, 0, -0.85, 0.85].flatMap(u => [-0.1, -0.4, 0.2, -0.7].map((v): Pt => [u, v])).sort((a, b) => near(a) - near(b)), joins)
  }
  /** Is this a heap with the same kind in it, that it may lie in? */
  #same(k: string, joins: (h: Heap) => boolean) { const kind = kindOf(k, true); return (o: Heap) => !vesselOf(o) && joins(o) && Object.keys(o.has).some(n => (kind ? kindOf(n, true) === kind : n === k)) }
  /** The first of these that is free and that he can walk to. A heap of the same kind that lies there takes it in. */
  #first(h: Home, k: string, pts: Pt[], joins: (h: Heap) => boolean): Target | undefined {
    const s = this.#s, land = walkable(s.built), heaps = s.heaps.filter(o => !o.in), same = this.#same(k, joins)
    for (const p of pts) {
      const [x, z] = outOf(h, ...p), at = heaps.filter(o => Math.hypot(o.x - x, o.z - z) < HEAPS), into = at.find(same)
      if (into ? doorAt(s.built, into.x, into.z) : at.length || keptFree(s, x, z) || land.blocked(x, z) || s.built.some(b => !b.site && !b.held && b.what !== 'line' && distanceTo(b, x, z) < 0.1)) continue
      const to = this.#to(h, k, into ? [into.x, into.z] : [x, z], '', into)
      if (to) return to
    }
  }
  /** of: what goes there. He stands a step from it, on the side of the room or away from the wall. undefined: no way goes there. */
  #to(h: Home, of: string, at: Pt, name: string, into?: Heap): Target | undefined {
    const s = this.#s, land = walkable(s.built), [u, v] = local(h, ...at), inside = within(h, ...at), k = inside ? 0.6 : 1 + 0.6 / (Math.hypot(u, v) || 1), step = outOf(h, u * k, v * k), stand = land.blocked(...step) ? at : step
    if ((this.#near({ x: at[0], z: at[1] }) > 1.5 || !this.open(at)) && !canReach([s.x, s.z], land)(stand)) return
    const spot = h.kind === 'house' ? spotsOf(s, h, { x: at[0], z: at[1] })[0] : undefined, wall = spot && / by the \w+ wall$/.test(spot) ? sayWhere(h, spot).replace(/^(?:in|out)side (?:by )?/, '') : ''
    if (!this.open(at, { x: stand[0], z: stand[1] })) return // from there a wall would be in between
    return { at, of, stand, ...(into && { into }), name: name || (wall.startsWith('the ') ? `${wall} of your house` : h.kind === 'shelter' ? 'your shelter' : spot === 'behind the house' ? 'the back of your house' : spot === 'by the fire' ? 'the fire' : 'your house'), u, v, home: h }
  }
  /** Does nothing stand between him and that spot, such as a wall of his house? */
  open(at: Pt, s: { x: number; z: number } = this.#s): boolean { const { built } = this.#s; if (homeAt(built, ...at)?.id === homeAt(built, s.x, s.z)?.id) return true; const land = walkable(built), d = Math.hypot(at[0] - s.x, at[1] - s.z); return steps(0.1, d - 0.1, 0.1).every(m => !land.blocked(s.x + ((at[0] - s.x) * m) / d, s.z + ((at[1] - s.z) * m) / d)) }
  #atFire(p: { x: number; z: number }) { return this.#s.fires.some(f => Math.hypot(f.x - p.x, f.z - p.z) < 1.8) }

  // ---- what stays when the last of it is gone

  #set(all: Place[]) { const now = new Set(homesOf(this.#s.built).map(h => h.id)); this.#f = { ...this.#f, all: all.filter(p => now.has(p.home)) }; saveLater(this.#file, this.#f) }
  /** It was used, so it is the place of this kind from now on. What he chose stays. */
  #used(h: Home, k: string, { u, v }: Target) { const kind = kindOf(k); if (kind && !this.#f.all.some(p => p.home === h.id && p.kind === kind)) this.#set([...this.#f.all, { home: h.id, kind, u, v }]) }
  /** He named a wall for it. Another one than before counts when he names it two times one after the other. */
  #chose(h: Home, k: string, { u, v }: Target) {
    const kind = kindOf(k), had = this.#f.all.find(p => p.home === h.id && p.kind === kind), at = (p: { u: number; v: number }) => { const [x, z] = outOf(h, p.u, p.v); return spotsOf(this.#s, h, { x, z })[0] }, is = at({ u, v })
    if (!kind) return
    const stack = (kind === 'sticks' || kind === 'poles' || kind === 'tools') && this.#s.built.some(b => (kind === 'tools' ? isPegs(b) : isStack(b)) && Math.hypot(b.x - h.x, b.z - h.z) < AROUND) // then wood without a word goes in there, so also the first wall that he names needs a second time
    if (!had) return this.#set([...this.#f.all, { home: h.id, kind, u, v, ...(stack && { next: { u, v } }) }])
    const { next, ...rest } = had, to: Place = at(had) === is && (!stack || had.chose !== undefined) ? rest : next && at(next) === is ? { ...rest, u, v, chose: Math.max(0, ...(this.#b.grown?.by('order', p => p.done().map(p => p.id)) ?? [])) } : { ...rest, next: { u, v } }
    this.#set(this.#f.all.map(p => (p === had ? to : p)))
  }
  /** Did he hear of this way round lately? If not, he hears it now. */
  round(id: string, now: number, apart: number): boolean {
    const at = this.#f.round?.[id]
    if (at !== undefined && now >= at && now - at < apart) return false
    this.#f = { ...this.#f, round: { ...Object.fromEntries(Object.entries(this.#f.round ?? {}).filter(([k]) => builtBy(this.#s.built, k))), [id]: now } }; saveLater(this.#file, this.#f)
    return true
  }
}

/** Where something lies at his home, for the answer and for each later look, so that both name one place. on: what is under it, "floor" or "ground". undefined: no word of his home fits. */
export function liesAt(s: State, p: { x: number; z: number }, on: string): string | undefined {
  const homes = homesOf(s.built).filter(h => !!roofed(h)), low = homes.find(h => h.kind === 'shelter' && within(h, p.x, p.z))
  if (low) return `${on} under the roof of your shelter`
  const h = homes.filter(h => h.kind === 'house').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0], spot = h && spotsOf(s, h, p)[0]
  if (!h || !spot) return
  const wall = /^(in|out)side by the \w+ wall$/.exec(spot), where = sayWhere(h, spot).replace(/^inside /, '')
  return wall ? (wall[1] === 'in' ? `${on} ${where}, under your roof` : `${on} ${where} of your house`.replace(/, where no wall is of your house$/, ' of your house, where no wall is')) : spot === 'in the middle of the house' ? `${on} ${spot}, under your roof` : spot === 'in the doorway' ? `${on} in the doorway of your house` : spot === 'beside the door' || spot === 'behind the house' ? `${on} ${spot.replace('the house', 'your house')}${spot === 'beside the door' ? ' of your house' : ''}` : spot === 'by the fire' ? `${on} by the fire` : undefined
}
