/** Round wood that rolls, wheels, and what comes along behind him: a cart, a sled, or a heavy thing that he drags. Only with "cart".
 *  The things themselves are own things of his (see own.ts), and what lies on them is a heap in them, so a life without this part still has all of it. cart.json only says which one he holds and what he has found out. */
import { join } from 'node:path'
import { HAULS, HIS_PULL, HORSE_AT, HORSE_PULL, LEADS, onWhat, after, paceOf, pullOf, tripAt, type CartShown, type Haul, type On, type Pose, type Under } from '../shared/cart.ts'
import { HOUR } from '../shared/clock.ts'
import { isOne, list, nameStuff, parse, plainOf, stuff, STUFF, type Have } from '../shared/craft.ts'
import { areaAt, findPath, ground, laidAt, waterNear, wideGrid, type Grid, type Pt } from '../shared/land.ts'
import { distanceTo, homeAt, placeFor, vesselOf, walkable, type Batch, type Built, type Goods, type Heap } from '../shared/made.ts'
import { does, isOwn, kilosOf, partsIn, theOwn } from '../shared/own.ts'
import { isLight, wetness, yearAt } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { oldNear } from '../shared/stories.ts'
import { inside, joined, roomIn, VESSELS } from '../shared/store.ts'
import { WATER } from '../shared/terrain.ts'
import { wearAt } from '../shared/trails.ts'
import { loadPart, saveLater } from './keep.ts'
import { isAre, pawsFull } from './paws.ts'
import type { Kind } from '../shared/matter.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import type { Try } from './trying.ts'

/** A round slice of a log. Four paws of wood, flat on both sides. */
export const SLICE: Omit<Kind, 'id' | 'at'> = { is: 'round slice of a log', one: 'round wood slice', many: 'round wood slices', kg: 1.6, stiff: 0.9, flat: 0.6, burns: 0.5, fuel: 1.6, heavy: 0.6, hue: 'brown', shape: 'ring', depth: 1, of: ['log'] }
const CALLED = ['slice', 'slices', 'wood slice', 'wood slices', 'slice of wood', 'slices of wood', 'round slice', 'round slices', 'round slice of wood', 'round slices of wood', 'slice of log', 'slices of log', 'round disc', 'round discs']
/** What he has found out: a log rolls, a load moves on logs, a log has round ends, two of them on a pole stay up, and the rest is a cart. word: he knows the word wheel, from the old cart or by himself, and before that nobody says it to him. hole: he made one in a slice. */
const STEPS = ['rolls', 'logs', 'slice', 'axle', 'cart', 'sled', 'word', 'hole'] as const
type Step = (typeof STEPS)[number]
/** id: what comes along. heap: it is a heap, on logs. lag: metres that he goes before it moves. lead: where the horse stood. from: where it stood. on: what the ground was like for the most part. */
type Trip = { id: string; heap?: true; logs?: true; path: Pt[]; start: number; lag: number; lead?: Pt; from: Pose; long: number }
type CartFile = { v: 1; pull?: string; trip?: Trip; tied: Record<string, string>; known: Partial<Record<Step, number>> }

const NEAR = 3, SEES = 30, DEEP = 0.3, STRONG = 0.9, LOG_TRIP = 6 // metres, and how sharp an edge must be for a log
const CART = /\b(carts?|wagons?|waggons?|trolleys?|barrows?|wheelbarrows?|handcarts?|carriages?)\b/, SLED = /\b(sleds?|sledges?|sleighs?)\b/, AXLE = /\b(axles?|axels?|wheel ?sets?|(pole|stick) (with|and) (the |two )*(wheels|(round )?(wood )?slices)|(two |the )?wheels (on|and|with) (a |the )?(pole|stick|axle))\b/
const WHEELS = /\b(wheels?|slices?|discs?|disks?|round (pieces?|ends?|slabs?|parts?)|rounds)\b/, LOGS = /\blogs?\b|\btrunks?\b/, ACROSS = /\b(ends? off|off (the|one|its|an|each) ends?|across(?! (the|a|my))|\w* ?that rolls?|to roll)\b/, THROUGH = /\b(through|middle|holes?|wheels?|roll\w*|turns?|turning|axles?|ends?|spins?)\b/
/** A round piece that is no wheel for him: wood for the fire, or a seat. */
const ROUND = /\b(wheels?|slices?|discs?|disks?)\b/, NO_WHEEL = /\b(fire\w*|fuel|burn\w*|sit\w*|seats?|stools?|bowls?|plates?|tables?|boards?|drum)\b/, NO_ROLL = /\b(keep\w*|stays?|still|stops?|from rolling|roll away|piles?|heaps?|walls?|roofs?|bridges?|gaps?|holes?|close|fill\w*|cover\w*|rain|dry\w*|fire|floor|beds?|rafts?|sit|seats?|not)\b/, BY = /^(beside|by|near|next to|under|behind|before|in front of|around|round|the ground|ground)\b/, DRAWS = /\b(bark|charcoal|pictures?|drawings?|sketch|berry colour)\b/
const PULLS = /^(pull|push|drag|haul|draw|tow|move|bring|take|carry|wheel|roll|transport|shove|return|get|use|walk)$/, HARD = /^(pull|push|drag|haul|draw|tow|shove|wheel|move|roll)$/, SHOVES = /^(push|kick|shove|nudge|spin|turn)$/
const CUTS = /^(cut|saw|chop|split|slice|carve|hew|hit|make|burn|scrape|shape|use|create|craft|build)$/, JOINS = /^(tie|put|push|stick|fit|join|attach|connect|fix|make|build|craft|create|use|assemble|bind|lash|set|place|lay|stack|lean|insert|slide|press|mount|fasten|weave|hang|thread|drill|bore)$/
const LOADS = /^(load|put|lay|place|stack|pile|set|throw|heap|store|fill|tie|add|drop|spread)$/, UNLOADS = /^(unload|empty|tip|dump|unpack|clear|unstack)$/, MENDS = /^(repair|mend|fix|bind|strengthen|patch|tighten|tie|lash|rebind)$/, LEAVES = /^(leave|release|drop|unhitch|unhook|let|park|stop|put)$/
const ON_IT = /\b(on|onto|in|into|off|from|with|to) (the |my |a |this )?(\w+ )?(carts?|wagons?|barrows?|wheelbarrows?|handcarts?|sleds?|sledges?|sleighs?)\b/
const WRAPS = /^(put|lay|place|hang|wrap|loop|throw|set|use)$/, HORSE = /\b(horse|mare|pony|stallion)\b/
/** All that he says of it is that a load is pulled with it. "A ladder to move heavy things up" and each other thing with a name is that thing. */
const TO_DRAG = /^(?:(?:something|a thing|with which|for|so|that|i|we|it|want|can|will|to) )*(?:drag|pull|haul|tow)\w*\b(?!.*\b(?:up|down|out)\b).*\b(?:logs?|wood|loads?|stones?|heavy|things|much|more|it|them|behind)\b/, OTHER = /\b(traps?|racks?|shelters?|houses?|roofs?|walls?|baskets?|nets?|rafts?|boats?|fences?|doors?|beds?|bridges?|ropes?|bags?|posts?|frames? for|fish|water)\b/
const TIES = /^(tie|hitch|harness|yoke|bind|attach|fasten|hook|rope|connect)$/, FREES = /^(untie|unhitch|unharness|free|release|loosen|unyoke|detach|unhook)$/
const IDEA_TO = /\b(?:to|towards|toward|into) (?:the |my )?([\p{L}' ]+?)(?=[.,;]| and | so | for | with | where |$)/u
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), r2 = (n: number) => Math.round(n * 100) / 100
const lengthOf = (p: readonly Pt[]) => p.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0), pose = (o: { x: number; z: number; turn?: number }): Pose => ({ x: o.x, z: o.z, turn: o.turn ?? 0 })
const front = (p: Pose, d: number): Pt => [p.x + Math.sin(p.turn) * d, p.z + Math.cos(p.turn) * d], kilosIn = (g: Goods) => Object.entries(g).reduce((n, [k, b]) => n + stuff(k).kg * b.n, 0)
const count = (h: Have, f: (k: string) => unknown) => Object.entries(h).reduce((n, [k, m]) => n + (f(k) ? m : 0), 0), isLong = (k: string) => (stuff(k).long ?? 0) >= 0.9, isBar = (k: string) => (stuff(k).long ?? 0) >= 0.5 && (stuff(k).stiff ?? 0) > 0.5, binds = (k: string) => (stuff(k).bend ?? 0) >= 0.6 && !stuff(k).leafy && !stuff(k).cloth
const some = (n: number, k: string) => `${n} ${n === 1 ? stuff(k).one : stuff(k).many}`
export class Carts implements Part {
  readonly name = 'cart' as const
  #l: Lends
  #file: string
  #f: CartFile
  #built: Built[] | undefined
  #shown: CartShown | undefined
  #said = '' // what the way of this walk was like
  constructor(l: Lends) {
    this.#l = l; this.#file = join(l.dir, 'cart.json')
    const f = loadPart<CartFile>(this.#file), only = <T>(o: Record<string, T> | undefined, is: string) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => typeof v === is)) as Record<string, T>
    this.#f = { v: 1, tied: only(f?.tied, 'string'), known: only(f?.known as Record<string, number>, 'number'), ...(typeof f?.pull === 'string' && { pull: f.pull }), ...(isTrip(f?.trip) && { trip: f.trip }) }
  }
  get #b() { return this.#l.body }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  get #tries() { return this.#b.tries!() }
  #keep() { this.#shown = undefined; saveLater(this.#file, this.#f) }
  #found(step: Step) { if (this.#f.known[step] === undefined) { this.#f.known = { ...this.#f.known, [step]: this.#now }; this.#keep() } }

  // ---- what is there

  #by(id: string | undefined) { return id === undefined ? undefined : this.#s.built.find(b => b.id === id && !b.held) }
  #heap(b: Built) { return this.#s.heaps.find(h => h.in === b.id) }
  /** The id of the slices, when this world has them. */
  #slice(make = false): string | undefined { const m = this.#b.grown?.matters, id = m?.matter.byIs(SLICE.is)?.id ?? (make ? m?.kindOf(SLICE, this.#now) : undefined); if (id && !this.#words) this.#names(id); return id }
  #words = false
  /** Words that he can have for a slice mean it. "Wheel" is not one of them, because it can be a name for something else of his. They are not saved: they are the same after each start. */
  #names(id: string) { const s = STUFF[id] as Kind | undefined; if (!s) return; this.#words = true; nameStuff(id, s, [...CALLED, s.one, s.many, ...(s.named ? [s.named] : []), ...(s.before ?? [])].filter((w, i, all) => all.indexOf(w) === i && (parse(w)?.what ?? id) === id)) }
  #kg(b: Built) { return kilosOf(partsIn(b)) + kilosIn(this.#heap(b)?.has ?? {}) }
  /** What it is by its parts. It stays a sled when he made it as one. */
  #sort(b: Built): Haul | undefined {
    if (!isOwn(b) || b.held || b.how === 'dig' || b.how === 'plant') return
    const h = partsIn(b), id = this.#slice(), wheels = id ? h[id] ?? 0 : 0, long = count(h, isLong), bars = count(h, isBar)
    if (wheels >= 2) return bars >= 4 && long >= 1 && count(h, binds) >= 2 ? 'cart' : long ? 'axle' : undefined
    return (b.haul === 'sled' || SLED.test(b.name.toLowerCase())) && long >= 2 && bars >= 3 && count(h, binds) ? 'sled' : undefined
  }
  /** One of these that his words mean, not further away than d. */
  #mine(text: string, d = NEAR): Built | undefined {
    const s = this.#s, t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `, near = s.built.filter(b => isOwn(b) && !b.held && distanceTo(b, s.x, s.z) < d).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z))
    const named = near.filter(b => t.includes(` ${b.name.toLowerCase()} `)).sort((a, b) => b.name.length - a.name.length)[0]
    const sort: Haul | undefined = CART.test(t) ? 'cart' : SLED.test(t) ? 'sled' : AXLE.test(t) || /\b(wheels|round slices)\b/.test(t) ? 'axle' : /\bshafts?\b/.test(t) ? 'cart' : undefined
    return named ?? (sort && near.find(b => b.haul === sort)) ?? (sort && near.find(b => (sort === 'cart' ? CART : sort === 'sled' ? SLED : AXLE).test(b.name.toLowerCase()))) ?? (sort === 'cart' ? near.find(b => b.haul === 'sled') : undefined)
  }
  #horse(b: Built) { const id = this.#f.tied[b.id]; return id === undefined ? undefined : this.#b.grown?.by('pets', p => p.led(id)) }
  /** Does he hold the shafts? What he holds then, in words. */
  get holds(): string | undefined { const b = this.#by(this.#f.pull); return b && (b.haul === 'cart' || (b.haul === 'sled') ? `the shafts of ${theOwn(b.name)}` : theOwn(b.name)) }

  // ---- what he sees

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep' || !isLight(now, s)) return []
    const out: Fact[] = [], f = this.#f, id = this.#slice(), say = (key: string, text: string, weight: number, again = 60) => out.push({ key: `cart ${key}`, text, weight, again })
    const near = s.heaps.filter(h => far(h, s) < NEAR), logs = Math.max(0, ...near.filter(h => !h.in).map(h => h.has.log?.n ?? 0)), slices = id ? near.reduce((n, h) => n + (h.has[id]?.n ?? 0), s.carry[id]?.n ?? 0) : 0
    const mine = s.built.filter(b => b.haul && !b.held && distanceTo(b, s.x, s.z) < NEAR), cart = mine.find(b => b.haul === 'cart'), axle = mine.find(b => b.haul === 'axle'), snow = yearAt(now, s).snow > 0.3, k = f.known
    const [old] = oldNear(s.x, s.z, 5)
    if (old?.name === 'broken cart') say('old wheel', 'The wheel of the old cart is a round slice of a thick log, and a pole goes through its middle.', 0.6)
    for (const b of mine) if (b.wear > 0.6 && b.haul !== 'sled') say(`loose ${b.id}`, `One of the ${this.#round} of ${theOwn(b.name)} moves from side to side, and what binds it is loose.`, 0.6, 20)
    if (axle && !cart && k.cart === undefined) say('axle', `The two ${this.#round} stand up by themselves with the pole between them. The pole stays over the ground, and all of it rolls a little when you touch it.`, 0.5)
    else if (slices && !mine.length && k.axle === undefined) say('slice', 'The round slice of wood rolls a little way on its edge when you touch it, and then it falls on its side.', 0.5)
    else if (k.axle !== undefined || k.cart !== undefined) { /* he knows all this of a log */ }
    else if (logs && k.rolls === undefined) say('log', 'The log is round. It moves a little under your foot.', 0.35)
    else if (logs >= 3 && k.logs === undefined) say('logs', 'One log lies across the others, and it rolls on them when you touch it.', 0.4)
    else if (logs && k.slice === undefined) say('end', 'The cut end of the log is flat and round.', 0.4)
    if (snow && k.sled === undefined && near.some(h => !h.in && h.has.pole)) say('snow', 'The pole slides easily over the snow when you touch it.', 0.4)
    if (cart && logs > 2 && !this.#heap(cart) && f.pull !== cart.id) say(`empty ${cart.id}`, `${theOwn(cart.name, true)} stands empty beside the logs.`, 0.3, 100)
    return out
  }
  told(keys: readonly string[]) { if (keys.includes('cart old wheel')) this.#found('word') }
  /** His word for them. */
  get #round() { return this.#f.known.word === undefined ? 'round slices' : 'wheels' }

  // ---- while time goes on

  pulse(s: State, now: number, event?: string): void {
    if (this.#sets) return
    const f = this.#f, a = s.activity
    if (event && /^Rolled a log\b/.test(event)) this.#found('rolls')
    if (!this.#words) this.#slice()
    if (s.built !== this.#built) {
      const built = s.built.map((b): Built => { const haul = this.#sort(b); return haul === b.haul || (!haul && !b.haul) || (!haul && b.held) ? b : haul ? { ...b, haul } : (({ haul: _, ...rest }) => rest)(b) })
      if (built.some((b, i) => b !== s.built[i])) { s.built = built; this.#keep() }
      this.#built = s.built
      for (const b of built) if (b.haul) this.#found(b.haul)
      for (const id of Object.keys(f.tied)) if (!built.some(b => b.id === id)) this.#frees(id)
    }
    const t = f.trip
    if (t) {
      if (a.kind === 'walk' && !a.about && !a.relief && a.path[0]![0] === t.path[0]![0] && a.path[0]![1] === t.path[0]![1]) { if (a.start !== t.start || !same(a.path, t.path)) { t.path = a.path; t.start = a.start; this.#keep() } }
      else this.settle()
    }
    const b = this.#by(f.pull)
    if (f.pull !== undefined && (!b || (a.kind !== 'idle' && a.kind !== 'walk') || (a.kind === 'walk' && (!!a.relief || (!f.trip && !a.goal))) || (a.kind === 'idle' && Math.hypot(s.x - this.#front(b)[0], s.z - this.#front(b)[1]) > 1.2))) {
      this.#lets()
      if (b && a.kind === 'drink') this.news(`You let go of ${theOwn(b.name)} to drink. It stands beside you.`)
    }
    this.#horses(s, now)
  }
  /** His paws are off it. It stands where it is. */
  #lets() { this.#onLogs = false; delete this.#f.pull; this.#keep() }
  /** The walk is over, or a part of it: the thing and all that lies on it is where it came to. */
  settle() {
    const s = this.#s, t = this.#f.trip
    if (!t) return
    delete this.#f.trip; this.#keep()
    const all = lengthOf(t.path), end = t.path.at(-1)!, b = t.heap ? undefined : this.#by(t.id), heap = t.heap ? s.heaps.find(h => h.id === t.id && !h.in) : undefined
    if (!b && !heap) return
    let walked = all
    if (Math.hypot(end[0] - s.x, end[1] - s.z) > 0.3) { // he stopped before its end
      let best = Infinity, gone = 0
      for (let i = 1; i < t.path.length; i++) { const [p, q] = [t.path[i - 1]!, t.path[i]!], d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = d ? Math.min(1, Math.max(0, ((s.x - p[0]) * (q[0] - p[0]) + (s.z - p[1]) * (q[1] - p[1])) / (d * d))) : 0, off = Math.hypot(p[0] + (q[0] - p[0]) * k - s.x, p[1] + (q[1] - p[1]) * k - s.z); if (off < best - 0.01) { best = off; walked = gone + d * k } gone += d }
      if (best > 3) return // he is somewhere else, and it is where it was
    }
    const to = tripAt(t, walked), x = r2(to.x), z = r2(to.z), went = Math.max(0, walked - t.lag)
    if (t.logs) this.#logsTo(x, z)
    if (heap) { s.heaps = s.heaps.map(h => (h === heap ? { ...h, x, z } : h)); return }
    s.built = this.#built = s.built.map(o => (o === b ? { ...o, x, z, turn: r2(to.turn) } : o))
    s.heaps = s.heaps.map(h => (h.in === b!.id ? { ...h, x, z } : h))
    if (s.items.some(i => i.on === b!.id)) s.items = s.items.map(i => (i.on === b!.id ? { ...i, x, z } : i))
    if (went > 0.2 && !t.logs) this.#tries.own.wears(b!.id, went * this.#kg(b!) * (b!.haul === 'cart' || b!.haul === 'axle' ? 2.2e-6 : b!.haul === 'sled' ? 4e-6 : 3e-5) * (1.6 - (b!.mix.body?.fit ?? 0.6)))
    this.#broken = !this.#by(b!.id)
  }
  /** The round logs come along: he lays the last one in front again. */
  #logsTo(x: number, z: number) {
    const s = this.#s, from = s.heaps.filter(h => !h.in && (h.has.log?.n ?? 0) > 0 && Math.hypot(h.x - x, h.z - z) < LOG_TRIP + 5).sort((a, b) => far(b, { x, z }) - far(a, { x, z })).find(h => h.has.log!.n >= 2)
    if (!from || Math.hypot(from.x - x, from.z - z) < 1.6) return
    const log = from.has.log!, { log: _, ...rest } = from.has, left: Goods = log.n > 2 ? { ...rest, log: { ...log, n: log.n - 2 } } : rest
    s.heaps = [...s.heaps.flatMap(h => (h !== from ? [h] : Object.keys(left).length ? [{ ...h, has: left }] : [])), { id: `h${++s.made}`, x: r2(x + 0.7), z: r2(z + 0.3), has: { log: { ...log, n: 2 } } }]
  }

  // ---- he walks with it

  #front(b: Built): Pt { return front(pose(b), this.#long(b) + (this.#horse(b) ? LEADS + HORSE_AT - this.#long(b) : 0)) }
  #long(b: Built) { return b.haul ? HAULS[b.haul].him : 0.9 }
  #broken = false
  /** Did it come to pieces on this part of his way? Then he stands there. */
  broke(): boolean { this.settle(); const was = this.#broken; this.#broken = false; return was }
  get pulls(): boolean { return this.#f.pull !== undefined }
  /** Before he looks for a way: the land as it is for what he pulls, and where he goes from. undefined: his paws are free. */
  sets(): { from: Pt; land: Grid } | undefined {
    const s = this.#s, f = this.#f
    this.settle()
    let b = this.#by(f.pull)
    if (!b) { if (f.pull !== undefined) this.#lets(); return }
    if (this.#tries.weak) { this.#lets(); return }
    const base = walkable(s.built.filter(o => o !== b)), cells = b.haul ? HAULS[b.haul].cells : 1, with_ = walkable(s.built), here = (p: Pt) => Math.hypot(p[0] - s.x, p[1] - s.z) < 0.35
    let from = this.#front(b)
    if (!here(from) && (with_.blocked(...from) || !reached(from, [s.x, s.z], with_)) && !this.#horse(b)) { // a wall is before it: he turns it round on the spot
      const turned = { ...b, turn: r2(Math.atan2(Math.sin(b.turn + Math.PI), Math.cos(b.turn + Math.PI))) }, other = this.#front(turned)
      if (!with_.blocked(...other) && reached(other, [s.x, s.z], with_)) { s.built = this.#built = s.built.map(o => (o === b ? turned : o)); b = turned; from = other }
    }
    return { from, land: wideGrid(base, cells) }
  }
  /** The way that he found: how far he comes on it with this weight, and how fast. to: where he wants to go. more: this is not the last part. */
  draws(found: Pt[], to: Pt, start: number, tempo: number, more: boolean): { path: Pt[]; tempo: number; stops: boolean; short: boolean; says: string } | undefined {
    const s = this.#s, b = this.#by(this.#f.pull)
    if (!b) return
    this.settle()
    const horse = this.#horse(b), from = this.#front(b), logs = this.#onLogs, off = Math.hypot(from[0] - s.x, from[1] - s.z), most = horse ? HORSE_PULL : HIS_PULL * (this.#tries.frail ? 0.6 : 1)
    const pre: Pt[] = off < 0.05 ? [[s.x, s.z]] : off < 0.35 ? [[s.x, s.z], from] : findPath([s.x, s.z], from, walkable(s.built)), way = this.#turns(b, from, found)
    const as = logs ? 'logs' : b.haul ?? 'bare', kg = this.#kg(b), out: Pt[] = [way[0]!], seen: Partial<Record<On, number>> = {}
    let time = 0, went = 0, why = ''
    go: for (let i = 1; i < way.length; i++) {
      const [p, q] = [way[i - 1]!, way[i]!], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(d / 0.5)), ux = (q[0] - p[0]) / (d || 1), uz = (q[1] - p[1]) / (d || 1)
      for (let k = 1; k <= n; k++) {
        const x = p[0] + ((q[0] - p[0]) * k) / n, z = p[1] + ((q[1] - p[1]) * k) / n, slope = (ground(x + ux * 0.7, z + uz * 0.7) - ground(x - ux * 0.7, z - uz * 0.7)) / 1.4, u = this.#under(x, z), pull = pullOf(as, kg, u, slope)
        const deep = !horse && ground(x, z) < WATER - DEEP || ground(x, z) < WATER - 0.6
        if (deep || pull > most || (logs && went >= LOG_TRIP)) { why = deep ? 'water' : pull > most ? (slope > 0.08 ? 'steep' : onWhat(u)) : 'far'; if (k > 1) out.push([p[0] + ((q[0] - p[0]) * (k - 1)) / n, p[1] + ((q[1] - p[1]) * (k - 1)) / n]); break go }
        time += d / n / paceOf(pull, most, as); went += d / n; seen[onWhat(u)] = (seen[onWhat(u)] ?? 0) + d / n
      }
      out.push(q)
    }
    const path = [...pre.slice(0, -1), ...out], lag = lengthOf([...pre.slice(0, -1), out[0]!]), end = path.at(-1)!, it = theOwn(b.name, true), short = why && why !== 'far' ? this.#stops(why, b, it, went) : !more && !why && Math.hypot(end[0] - to[0], end[1] - to[1]) > 1.2 ? this.#narrow(it, to) : ''
    this.#onLogs = false
    if (went < 0.3 && !(more && !why && off > 0.35)) return { path: [[s.x, s.z], [s.x, s.z]], tempo, stops: true, short: true, says: short || `You hold ${this.holds}. It does not move further.` }
    const at = horse && this.#b.grown?.by('pets', p => p.led(this.#f.tied[b.id]!)), lead: Pt | undefined = at ? [r2(at.x), r2(at.z)] : undefined, fast = tempo * (went / time)
    this.#f.trip = { id: b.id, path, start, lag, ...(lead && { lead }), from: pose(b), long: horse ? HORSE_AT : this.#long(b), ...(logs && { logs: true as const }) }
    this.#sets = true // his walk begins after this, so nothing looks at it yet
    if (lead) this.#b.grown?.by('pets', p => p.draws(this.#f.tied[b.id]!, [lead, ...after(path, lag)], start + (Math.max(0, lag - Math.hypot(lead[0] - from[0], lead[1] - from[1])) / (fast * 0.55)) * 1000, fast * 0.55, start + 6 * HOUR))
    this.#sets = false
    this.#keep()
    const main = (Object.entries(seen) as [On, number][]).sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'grass'
    return { path, tempo: fast, stops: !!why, short: !!why || !!short, says: short || this.#comes(b, it, main, !!horse, logs) }
  }
  #onLogs = false
  #sets = false
  /** The next part of a long way has no answer to go into. He hears it when he stands. */
  news(says: string) { this.#s.news = [...this.#s.news, says].slice(-6) }
  #under(x: number, z: number): Under {
    const s = this.#s, now = this.#now, trails = this.#b.grown?.part('trails') as { file?: Parameters<typeof wearAt>[0] } | undefined, area = areaAt(x, z), path = trails?.file ? wearAt(trails.file, x, z) : 0
    if (laidAt(x, z)) return { path: 1, wood: false, soft: false, snow: yearAt(now, s).snow, wet: 0 } // what he laid there is hard and flat
    return { path, wood: area === 'old forest' || area === 'pine slope', soft: ground(x, z) < WATER + 0.22, snow: yearAt(now, s).snow, wet: wetness(now, s) }
  }
  /** A round at the start, when his way goes back past it: it does not turn on the spot with him before it. */
  #turns(b: Built, from: Pt, found: Pt[]): Pt[] {
    const next = found.find(p => Math.hypot(p[0] - from[0], p[1] - from[1]) > 0.4), rest = found[0] && Math.hypot(found[0][0] - from[0], found[0][1] - from[1]) < 0.05 ? found.slice(1) : found
    if (!next) return [from, ...rest]
    const want = (p: Pt) => Math.atan2(next[0] - p[0], next[1] - p[1]), off = (a: number, c: number) => Math.atan2(Math.sin(c - a), Math.cos(c - a)), first = off(b.turn, want(from)), land = wideGrid(walkable(this.#s.built.filter(o => o !== b)), b.haul ? HAULS[b.haul].cells : 1)
    if (Math.abs(first) < 1.3) return [from, ...rest]
    for (const side of first > 0 ? [1, -1] : [-1, 1]) {
      const arc: Pt[] = []
      let at = from, h = b.turn
      for (let i = 0; i < 26; i++) { h += side * 0.26; at = [at[0] + Math.sin(h) * 0.3, at[1] + Math.cos(h) * 0.3]; if (land.blocked(...at)) break; arc.push(at); if (Math.abs(off(h, want(at))) < 0.3 && Math.hypot(next[0] - at[0], next[1] - at[1]) > 0.4 && reached(at, next, land)) return [from, ...arc, ...found.slice(found.indexOf(next))] }
    }
    return [from, ...rest]
  }
  #comes(b: Built, it: string, on: On, horse: boolean, logs: boolean): string {
    if (logs) { this.#found('logs'); return `The logs turn under ${theOwn(b.name)}, and it goes forwards. Each time you lay the last log in front again.` }
    const who = horse ? 'The horse walks behind you and pulls. ' : ''
    if (b.haul === 'cart' || b.haul === 'axle') return `${who}${it} rolls behind you${on === 'path' ? ', and on the flat path it goes easily' : on === 'forest' ? `. The ${this.#round} jump over the roots, and it is slow` : on === 'mud' ? `. The ${this.#round} go into the soft earth, and it is slow` : on === 'snow' ? `. The ${this.#round} go into the snow, and it is slow` : on === 'sand' ? `. The ${this.#round} go into the sand, and it is slow` : ''}.`
    if (b.haul === 'sled') return `${who}${it} slides behind you${on === 'snow' ? ', and on the snow it goes easily' : '. It scrapes over the ground, and it is slow'}.`
    return `You drag ${theOwn(b.name)} behind you. It scrapes over the ground, and you walk slowly.`
  }
  #stops(why: string, b: Built, it: string, went: number): string {
    const wheels = b.haul === 'cart' || b.haul === 'axle', rest = went < 0.3 ? `${it} does not move.` : `${it} stands still there, and you hold it.`
    if (why === 'water') return `The water is too deep there. ${rest}`
    if (why === 'steep') return `The way goes up there, and ${theOwn(b.name)} pulls you back. ${rest}`
    if (why === 'snow' && wheels) return `The ${this.#round} go deep into the snow. ${rest}`
    if (why === 'mud' && wheels) return `The earth is soft from the rain, and the ${this.#round} go deep into it. ${rest}`
    if (why === 'sand' && wheels) return `The ${this.#round} go deep into the sand. ${rest}`
    if (why === 'forest' && wheels) return `The ${this.#round} stand against the roots of the trees. ${rest}`
    return `You pull with all that you have. ${it} is too heavy for you there. ${rest}`
  }
  #narrow(it: string, to: Pt): string {
    const s = this.#s, home = homeAt(s.built, ...to, 0.4)
    return home ? `The opening of the ${home.kind} is too narrow for ${it.replace(/^The /, 'the ')}. It stands outside.` : waterNear(...to, 1.5) ? '' : reached([s.x, s.z], to, walkable(s.built)) ? `The way is too narrow there for ${it.replace(/^The /, 'the ')}, and it does not go further.` : ''
  }

  // ---- the horse

  #horses(s: State, now: number) {
    for (const [id, being] of Object.entries(this.#f.tied)) {
      const b = this.#by(id), at = this.#b.grown?.by('pets', p => p.led(being)), rope = b && Object.keys(this.#heap(b)?.has ?? {}).some(binds)
      if (!b || !at || !rope || at.hungry) { this.#frees(id, at?.hungry ? `${big(at.name)} pulled its head out of the rope, and it looks for grass.` : undefined); continue }
      if (this.#f.trip?.id === id) continue
      const [x, z] = front(pose(b), HORSE_AT)
      if (Math.hypot(at.x - x, at.z - z) > 0.15 || at.until - now < HOUR / 4) this.#b.grown?.by('pets', p => p.draws(being, Math.hypot(at.x - x, at.z - z) > 0.15 ? [[at.x, at.z], [x, z]] : [[x, z], [x + 0.001, z]], now, 0.7, now + HOUR, b.turn))
    }
  }
  #frees(id: string, says?: string) {
    const being = this.#f.tied[id]!, { [id]: _, ...rest } = this.#f.tied, s = this.#s, b = s.built.find(o => o.id === id)
    this.#f.tied = rest; this.#keep()
    this.#b.grown?.by('pets', p => p.free(being, this.#now))
    if (says && b && far(b, s) < SEES && s.activity.kind !== 'sleep') this.news(says)
  }
  #hitch(b: Built, words: string): string {
    const s = this.#s, all = this.#b.grown?.by('pets', p => p.drawers(words)), rope = Object.keys(this.#tries.have()).filter(binds).sort((x, y) => (stuff(y).bend ?? 0) - (stuff(x).bend ?? 0))[0]
    if (!all?.length) return 'There is no horse beside you that comes to your paw.'
    const horse = all[0]!
    if (!horse.his) return `${big(horse.name)} takes a step back when you lift the rope. It does not let you tie it.`
    if (!b.haul || b.haul === 'axle') return `${big(horse.name)} stands still. Nothing on ${theOwn(b.name)} is long enough to go along its sides.`
    if (!rope) return `Nothing in your paws goes round ${horse.name} and the shafts.`
    if (!Object.keys(this.#heap(b)?.has ?? {}).some(binds)) this.#moves({ [rope]: 1 }, b)
    this.#f.tied = { ...Object.fromEntries(Object.entries(this.#f.tied).filter(([, o]) => o !== horse.id)), [b.id]: horse.id }; this.#keep()
    this.#b.start({ kind: 'try', act: 'tie', start: this.#now, until: this.#now + HOUR / 10, then: { event: 'Put a rope on the horse' } })
    return `You lay the ${plainOne(rope)} round the shoulders of ${horse.name} and round the two shafts. It stands between them now, and ${theOwn(b.name)} moves with it.`
  }

  // ---- what he does

  attempt(t: Try): string | undefined {
    const things = t.things.map(o => this.word(o)), other = things.some((o, i) => o !== t.things[i]), says = this.#attempt(other ? { ...t, things } : t)
    return says ?? (other ? this.#tries.attempt({ ...t, things }) : undefined)
  }
  /** "2 wheels" are two slices, when he has such and nothing else here has this name. */
  word(o: string): string {
    const m = /^((?:the|my|a|an|one|two|three|both|\d+) )*(?:wooden |round |wood )*(wheel|disc|disk)(s?)$/i.exec(o.trim()), id = m && this.#slice()
    return m && id && (this.#tries.have()[id] ?? 0) > 0 && !this.#s.built.some(b => b.name.toLowerCase() === m[2]!.toLowerCase()) && !this.#s.items.some(i => i.name.toLowerCase().includes(m[2]!.toLowerCase()) && far(i, this.#s) < NEAR) ? o.replace(/(?:wooden |round |wood )*(wheel|disc|disk)(s?)$/i, 'round wood slice$2') : o
  }
  #attempt(t: Try): string | undefined {
    const both = LOADS.test(t.action.toLowerCase().trim()) ? t.things.flatMap(o => { const all = o.split(/\s*,\s*|\s+and\s+/i).filter(Boolean); return all.length > 1 && all.every(p => parse(p)) && new Set(all.map(p => parse(p)!.what)).size === all.length ? all : [o] }) : t.things // "sticks and logs"
    if (both.length > t.things.length && this.#mine(t.on ?? '')?.haul) t = { ...t, things: both }
    if (/^press$/i.test(t.action.trim()) && /\b(push|pull|drag|haul)\w*\b/i.test(t.idea ?? '') && t.things.length === 1 && this.#mine(t.things[0]!)?.haul) t = { ...t, action: 'push' }
    const makes = this.#sledOf(t) ?? this.#byRope(t) ?? this.#onPoles(t)
    if (makes !== undefined) return makes
    if (/\bwheels?\b/i.test([t.action, ...t.things, t.on, t.where, t.idea].join(' '))) this.#found('word')
    const act = t.action.toLowerCase().trim(), [word = '', ...more] = act.split(/\s+/), names = [t.on, ...t.things, more.join(' ')].filter((o): o is string => !!o), idea = (t.idea ?? '').toLowerCase(), what = names.join(' ').toLowerCase(), all = `${what} ${t.where ?? ''} ${idea}`.toLowerCase(), have = this.#tries.have(), id = this.#slice()
    const on = (t.on ?? '').toLowerCase().trim(), named = [...t.things, more.join(' ')].join(' ').toLowerCase(), said = BY.test(on) ? named : what, found = this.#mine(named) ?? (BY.test(on) ? undefined : this.#mine(on)) ?? ((LOADS.test(word) || UNLOADS.test(word)) && !t.on && ON_IT.test(idea) ? this.#mine(idea) : undefined) ?? (word === 'load' && !t.on && !t.where && t.things.length && t.things.every(o => have[parse(o)?.what ?? '']) ? this.#mine('cart') : undefined)
    if (/^(draw|sketch|paint)$/.test(word) && (DRAWS.test(all) || !found?.haul)) return
    // What has no wheels and no runners he drags only when it is that thing he pulls at, and when it is too large for his paws. A net, a tray and all that he lays on them have their own answers.
    const b = found && (found.haul || (HARD.test(word) && !does(found).small && this.#mine(named) === found)) ? found : undefined
    if (found && !b && (HARD.test(word) || UNLOADS.test(word) || word === 'load')) return
    if (WRAPS.test(word) && HORSE.test(what) && CART.test(all) && t.things.some(o => { const k = parse(o)?.what; return !!k && binds(k) && !!have[k] })) { const cart = b?.haul ? b : this.#mine('cart'); if (cart?.haul) return this.#hitch(cart, what) } // "put the rope on the horse, so that it pulls the cart"
    const fresh = /\b(another|second|new|one more)\b/.test(`${what} ${idea}`)
    const raises = b?.haul === 'sled' && !!id && !!this.#mine('axle') && /^(tie|bind|lash|put|lay|set|place|lift|fix|join|attach|fasten|make|build|stack)$/.test(word) && (AXLE.test(all) || /\bwheels\b/.test(all) || CART.test(idea)) // the sled goes on the wheels, and nothing is laid on it
    if (b && !fresh && !raises) {
      const says = this.#with(b, t, word, what, all, have)
      if (says !== undefined) return says
    }
    if (!b && HARD.test(word) && !LOADS.test(word) && (CART.test(said) || SLED.test(said))) {
      const [old] = oldNear(this.#s.x, this.#s.z, 4), there = this.#mine(what, SEES)
      if (there) return this.#take(there) ?? this.#laid + this.#leads(there, t, all) // some steps away: he walks round to its front first
      if (old?.name === 'broken cart') return this.#does('hit', 0.05, 'Tried out the old cart', 'You pull at the old cart. It turns a little on its one wheel. The other side has no wheel, and it digs into the ground.')
    }
    if (TIES.test(word) && !b && /\bhorse\b/.test(what)) return
    if (!b && (HARD.test(word) || UNLOADS.test(word) || word === 'load') && (CART.test(said) || SLED.test(said))) { const far_ = this.#mine(what, SEES); return far_ ? `${theOwn(far_.name, true)} stands some steps away from you.` : `There is no ${SLED.test(what) ? 'sled' : 'cart'} here.` }
    if (/^(pull|drag|haul|tow)$/.test(word) && have.log && t.things.length && t.things.every(o => parse(o)?.what === 'log') && !/\b(break|bark|branch\w*|apart|open|split)\b/.test(all)) return this.plain(t)
    // Round wood
    if (/^(roll|push|spin|kick|throw|use)$/.test(word) && id && have[id] && !t.on && t.things.length === 1 && parse(t.things[0]!)?.what === id && !/\b(pole|axle|stick|cart|holes?)\b/.test(all) && !NO_WHEEL.test(idea)) return this.#does('hit', 0.05, 'Tried out a round slice', 'You set the round slice on its edge and push. It rolls some steps by itself. Then it leans to one side and falls, because nothing holds it up.')
    const lies = t.things.map(o => parse(o)).reduce((n, p) => n + (p && have[p.what] ? stuff(p.what).kg * (p.n || have[p.what]!) : 0), 0), slides = (HARD.test(word) || word === 'put' || word === 'lay' || word === 'use') && (lies >= 10 || this.#mine(t.things.join(' '))) && !NO_ROLL.test(idea) && (/\b(logs|rollers)\b/.test((t.on ?? '').toLowerCase()) || /\b(on|over|across|along|under) (the |some |two |three |round |rolling |other )*(logs|rollers)\b|\brollers?\b/.test(all)) && /\b(roll\w*|move\w*|push\w*|pull\w*|drag\w*|along|forwards?|slid\w*)\b/.test(HARD.test(word) ? act : idea.replace(/\bmove (it|them|the \w+) (out|away)\b/, ''))
    if (SHOVES.test(word) && !b && LOGS.test(t.things.join(' ').toLowerCase()) && have.log && (!t.on || (!slides && (LOGS.test(on) || (/\broll\w*\b/.test(idea) && !/\b(fire|water|lake|stream|pool)\b/.test(on)))))) { const { on: _, ...rest } = t; return this.#tries.attempt({ ...rest, action: 'roll' }) }
    if (slides) { const says = this.#rollers(t, have); if (says !== undefined) return says }
    if (CUTS.test(word) && !CART.test(what) && !SLED.test(all) && (WHEELS.test(`${what} ${idea}`) || (/^(cut|saw|chop|hew)$/.test(word) && ACROSS.test(`${on} ${idea}`))) && (ROUND.test(`${what} ${idea}`) || (word !== 'split' && !NO_WHEEL.test(idea))) && t.things.every(o => { const k = parse(o)?.what; return k === undefined ? WHEELS.test(o.toLowerCase()) || LOGS.test(o.toLowerCase()) || /\baxe\b/.test(o.toLowerCase()) : k === 'log' || !!stuff(k).tool || k === 'flint' }) && (LOGS.test(what) || !!have.log) && !(id && t.things.some(o => parse(o)?.what === id))) return this.#slices(all, have)
    const slices = !!id && t.things.some(o => parse(o)?.what === id), onSlice = !!id && parse(on)?.what === id && THROUGH.test(all)
    if (id && have[id] && (slices || onSlice) && /\bholes?\b/.test(all) && !t.things.some(o => ['pole', 'log'].includes(parse(o)?.what ?? '')) && /^(cut|make|dig|press|push|put|rub|spin|drill|bore|hit|burn|scrape|carve|use|drive)$/.test(word)) return this.#holes(have, id)
    if (id && slices && word === 'use' && NO_WHEEL.test(idea)) return
    if (!JOINS.test(word) || !id || !(have[id] || this.#mine('axle')) || !(slices || onSlice || AXLE.test(what) || CART.test(all) || /\bwheels?\b/.test(all) || this.#mine(on)?.haul === 'axle')) return
    return this.#builds(t, word, all, have, id)
  }
  /** His paws know these words with this part. What comes of them when nothing else here has an answer. */
  plain(t: Try): string | undefined {
    const word = t.action.toLowerCase().trim().split(/\s+/)[0]!, have = this.#tries.have(), k = t.things.map(o => parse(o)?.what).find((o): o is string => !!o && !!have[o]), vessel = [...t.things, t.on ?? ''].find(o => VESSELS[parse(o)?.what ?? ''])
    if (word === 'load' && k && t.on) return this.#tries.attempt({ ...t, action: 'put' })
    const goods = word === 'load' && !t.on && t.things.length === 1 ? /^with (?:the |my |some )?(.+)$/i.exec(t.idea ?? '')?.[1] : undefined, g = goods && parse(goods)?.what // "load the basket with nuts"
    if (g && have[g]) return this.#tries.attempt({ action: 'put', things: [goods], on: t.things[0]! })
    const name = k && (have[k] === 1 ? plainOne(k) : plainOf(k)), is = name && have[k] !== 1 ? isAre(name) : 'is'
    if (word === 'load') return k ? `The ${name} ${is} here. Nothing stands beside you that carries ${is === 'is' ? 'it' : 'them'}.` : 'Nothing that you named lies here.'
    if (word === 'unload') { const v = vessel && parse(vessel)!.what, h = v && this.#s.heaps.find(h => vesselOf(h) === v && far(h, this.#s) < NEAR), goods = h ? Object.entries(inside(h)).map(([k, o]) => some(o.n, k)) : []; return goods.length ? `The ${plainOne(v!)} stands here with ${list(goods)} in it, as before.` : 'Nothing lies on it that comes off.' }
    if (!/^(pull|drag|haul|tow)$/.test(word)) return
    if (k === 'log') return this.#does('hit', 0.05, 'Tried out round logs', 'One end of the log comes up, and the other end digs into the ground. It moves a little, and it is heavy.')
    const stands = this.#s.built.find(b => !b.held && far(b, this.#s) < NEAR && t.things.some(o => o.toLowerCase().replace(/^(the|my|a) /, '') === b.name.toLowerCase())) // "fish trap" is no fish
    if (stands) return `You pull at ${theOwn(stands.name)} with both paws. It stays where it is.`
    return k ? `You pull at the ${name}. ${is === 'are' ? 'They come' : 'It comes'} a little way with you, and nothing more happens.` : 'You pull with both paws. It stays where it is.'
  }
  #does(act: 'tie' | 'stack' | 'hit' | 'cut' | 'burn' | 'press', hours: number, event: string, says: string): string { const now = this.#now; this.#b.start({ kind: 'try', act, start: now, until: now + Math.max(4000, hours * HOUR), then: { event } }); return says }
  /** Something with one that stands beside him. */
  #with(b: Built, t: Try, word: string, what: string, all: string, have: Have): string | undefined {
    const it = theOwn(b.name), foods = [...t.things, ...(word === 'load' && !t.things.some(o => parse(o)) ? [t.on ?? '', t.idea ?? ''] : [])].map(o => { const p = parse(o); return p && { what: p.what, n: p.n || (isOne(o) ? 1 : 0) } }).filter((p): p is { what: string; n: number } => !!p && !!have[p.what] && !(this.#mine(p.what))), goods = foods.filter(p => !(this.#slice() === p.what && b.haul)), text = t.action.toLowerCase()
    if (FREES.test(word) && this.#f.tied[b.id] !== undefined) { this.#frees(b.id); return this.#does('tie', 0.05, 'Took the rope off the horse', `You take the rope off. The horse steps out from between the shafts, and the rope lies on ${it}.`) }
    if (TIES.test(word) && HORSE.test(all) || (TIES.test(word) && this.#b.grown?.by('pets', p => p.drawers(what, true))?.length)) return this.#hitch(b, what)
    if (UNLOADS.test(word) || (/^(take|lift|get|remove)$/.test(word) && /\b(off|out|from)\b/.test(`${text} ${t.where ?? ''} ${t.on ?? ''}`) && !goods.length)) return this.#unload(b, goods)
    if (LEAVES.test(word) && this.#f.pull === b.id && !goods.length) return this.let(b.name)
    if (b.haul && /^(take|get|lift|grab|pick|remove|gather)$/.test(word) && t.things.length && (this.#mine(t.on ?? '') === b || this.#mine(t.where ?? '') === b)) { const p = parse(t.things[0]!), on = this.#heap(b)?.has; if (p) return on?.[p.what] ? this.#tries.gather(p.what, p.n || undefined) : `${big(plainOf(p.what))} do not lie on ${it}.` }
    if (!b.haul && !HARD.test(word)) return
    if (MENDS.test(word) && !(LOADS.test(word) && !goods.some(p => binds(p.what)) && goods.length) && (b.wear > 0.1 || !goods.length) && !/\b(load|logs|keep|down)\b/.test((t.idea ?? '').toLowerCase())) return b.wear > 0.1 ? this.#mends(b, goods.map(p => p.what), have) : MENDS.test(word) && word !== 'tie' && word !== 'bind' && word !== 'lash' ? `${theOwn(b.name, true)} is whole. Its parts hold.` : undefined
    if (t.things.some(o => VESSELS[parse(o)?.what ?? '']) && word === 'load' && !t.on && !ON_IT.test(all)) return
    if (b.haul && b.wear <= 0.1 && goods.length && goods.every(p => binds(p.what)) && MENDS.test(word) && /\b(strong\w*|firm\w*|tight\w*|hold\w*|bind|repair|mend|wheels?)\b/.test((t.idea ?? '').toLowerCase()) && !/\b(load|logs)\b/.test(all)) return `${theOwn(b.name, true)} is whole. Its parts hold.`
    if (b.haul && (LOADS.test(word) || word === 'use') && goods.length && roomIn(b) && (word === 'load' || this.#means(t, b))) return this.#load(b, goods, have)
    if (word === 'load') return b.haul === 'axle' ? `Nothing lies still on the pole between the ${this.#round}. It slides down on one side.` : `Nothing lies beside you that goes on ${it}.`
    if (!PULLS.test(word) && !/^(grab|hold|grip|lift|pick)$/.test(word)) return
    if (goods.length && !HARD.test(word) && b.haul && roomIn(b) && !/\b(home|to)\b/.test(all)) return
    if (word === 'use' && !/\b(pull|push|drag|move|bring|carry|take|haul|roll|transport|wheel|walk|go|home|get|fetch|try|test)\w*\b/.test(all)) return
    const logs = !b.haul && /\b(logs|rollers?)\b/.test(all) && (have.log ?? 0) >= 2
    const no = this.#take(b)
    if (no) return no
    if (/^(grab|hold|grip|lift|pick)$/.test(word)) return this.#held(b)
    this.#onLogs = logs
    const first = goods.length && roomIn(b) ? this.#moves(Object.fromEntries(goods.map(p => [p.what, p.n || have[p.what]!])), b) : {} // "push the cart with 3 logs"
    return `${Object.keys(first).length ? `You lay ${list(Object.entries(first).map(([k, n]) => some(n, k)))} on ${it}. ` : this.#laid}${this.#leads(b, t, all)}`
  }
  /** Does he lay it on the cart, or is the cart only where he is? */
  #means(t: Try, b: Built) { const on = (t.on ?? t.where ?? '').toLowerCase(); return !/\b(beside|by|near|next to|under|behind|before)\b|\w+ (that |which )?(is |sits |stands )?(on|in|off|from) (the|my|a) /.test(on) && (!!this.#mine(on) || (!t.on && /\b(on|onto|in|into)\b/.test(`${t.action} ${t.idea ?? ''}`)) || b.haul === undefined) }
  /** He takes the shafts. What is said: why he does not. */
  #laid = '' // what went from his paws to it when he took the shafts
  #take(b: Built): string | undefined {
    this.#laid = ''
    const s = this.#s, loose = Object.entries(s.carry).filter(([k]) => !stuff(k).tool)
    if (this.#b.heavy()) return pawsFull(this.#s, this.#b.heavy())
    if (this.#tries.weak) return `You take hold of ${theOwn(b.name)} and pull. Your legs are weak, and it does not move.`
    if (!b.haul && (b.how === 'dig' || b.how === 'plant')) return `${theOwn(b.name, true)} stands firm in the earth.`
    if (loose.length && roomIn(b) && distanceTo(b, s.x, s.z) < NEAR) { const on = Object.entries(this.#moves(Object.fromEntries(loose.map(([k, o]) => [k, o.n])), b, true)); if (on.length) this.#laid = `You lay ${list(on.map(([k, n]) => some(n, k)))} from your paws on ${theOwn(b.name)}. ` }
    if (Object.keys(s.carry).some(k => !stuff(k).tool) && this.#tries.load > 1.5) return pawsFull(s, '', `They do not hold ${b.haul ? 'the shafts' : theOwn(b.name)} too.`)
    this.#f.pull = b.id; this.#keep()
    return
  }
  #held(b: Built) { return `${this.#laid}You hold ${this.holds}. ${b.haul === 'cart' || b.haul === 'axle' ? 'It rolls when you take a step' : 'It comes with you when you take a step'}.` }
  /** "Poles and vines, to drag logs home": that is a sled, when it has two long poles and one across. */
  #sledOf(t: Try): string | undefined {
    const idea = (t.idea ?? '').toLowerCase(), have = this.#tries.have(), named = t.things.map(o => parse(o)).filter((p): p is { what: string; n: number } => !!p && !!have[p.what]), use = Object.fromEntries(named.map(p => [p.what, Math.min(p.n || have[p.what]!, have[p.what]!)]))
    if (!/^(tie|bind|lash|make|build|craft|create|construct|join|use)\b/i.test(t.action.trim()) || t.on || !TO_DRAG.test(idea) || SLED.test(idea) || CART.test(idea) || OTHER.test(idea) || named.length < t.things.length || count(use, isLong) < 2 || count(use, isBar) < 3 || !count(use, binds) || !named.every(p => isBar(p.what) || binds(p.what)) || use.log || (this.#slice() && use[this.#slice()!])) return
    return this.#tries.attempt({ ...t, action: 'tie', idea: 'a sled' })
  }
  /** A rope round a log, and he pulls. */
  #byRope(t: Try): string | undefined {
    const have = this.#tries.have(), rope = t.things.map(o => parse(o)?.what).find(k => !!k && binds(k) && !!have[k]), log = [t.on ?? '', ...t.things].some(o => parse(o)?.what === 'log')
    if (!rope || !log || !have.log || !TIES.test(t.action.toLowerCase().trim()) || !/\b(pull|drag|haul|tow)\w*\b/.test((t.idea ?? '').toLowerCase()) || t.things.some(o => { const k = parse(o)?.what; return k !== rope && k !== 'log' }) || OTHER.test((t.idea ?? '').toLowerCase())) return
    return this.#does('hit', 0.1, 'Tried out round logs', `You put the ${plainOne(rope)} round one end of the log and pull. That end comes up, and the other end digs into the ground. It moves a little, and it is heavy. You take the ${plainOne(rope)} off again.`)
  }
  /** A log on poles that lie there. They are too thin to carry it along. */
  #onPoles(t: Try): string | undefined {
    const have = this.#tries.have(), logs = parse(t.on ?? '')?.what === 'log' && (have.log ?? 0) > 2 && /^(lean|put|lay|place|stack|set|spread|press)\b/i.test(t.action.trim()) && /\broll\w*\b/i.test(t.idea ?? '') && t.things.length === 1 && parse(t.things[0]!)?.n === 1
    if (logs && parse(t.things[0]!)!.what === 'log' && !NO_ROLL.test((t.idea ?? '').toLowerCase())) { this.#found('logs'); return this.#does('hit', 0.1, 'Tried out round logs', 'The log lies across the others, and you push. They turn under it, and it goes forwards to the last one. There its front side goes down to the ground.') }
    if (!/^(lean|put|lay|place|stack|set|roll|push|pull|spread)\b/i.test(t.action.trim()) || parse(t.on ?? '')?.what !== 'pole' || !have.pole || !have.log || !t.things.length || !t.things.every(o => parse(o)?.what === 'log') || !/\b(roll|push|pull|move|slid)\w*\b/i.test(`${t.action} ${t.idea ?? ''}`) || NO_ROLL.test((t.idea ?? '').toLowerCase())) return
    return this.#does('hit', 0.1, 'Tried out round logs', 'The log lies across the poles, and you push. The thin poles turn under it, and it goes a little way. Then they lie side by side behind it, and the log lies on the ground.')
  }
  /** put_down: also what lies beside him goes on the cart or the sled that he names. undefined: it is no such place, or he has nothing of it. */
  puts(thing: string, on: string, many?: number): string | undefined {
    const b = !on || BY.test(on.trim().toLowerCase()) ? undefined : this.#mine(on), have = this.#tries.have(), all = thing.split(/\s*,\s*|\s+and\s+/).map(o => parse(this.word(o)))
    if (!b?.haul || !roomIn(b) || !all.length || !all.every(p => p && have[p.what])) return
    return this.#load(b, all.map((p, i) => ({ what: p!.what, n: many ?? (p!.n || (isOne(thing.split(/\s*,\s*|\s+and\s+/)[i]!) ? 1 : this.#s.carry[p!.what]?.n ?? 0)) })), have)
  }
  /** What he calls the cart, the sled or the wheels has another name here. undefined: it has this one, or none stands there. */
  called(name: string): string | undefined { const b = /^((the|my|a|two) )*((wooden|old|new|empty|full) )?(carts?|wagons?|barrows?|handcarts?|sleds?|sledges?|axles?|wheels|shafts?( of the (cart|sled))?)$/.test(name.trim().toLowerCase()) ? this.#mine(name, SEES) : undefined; return b?.haul ? b.name : undefined }
  /** pick_up: he takes the shafts. undefined: he means something else. */
  lift(name: string): string | undefined { const b = this.#mine(name); if (!b?.haul || (does(b).small && b.haul !== 'axle')) return; return this.#take(b) ?? this.#held(b) }
  /** put_down: he lets it stand. */
  let(name = ''): string | undefined { const b = this.#by(this.#f.pull); if (!b || (name && this.#mine(name) !== b && !/\bshafts?\b/.test(name))) return; this.#lets(); this.#b.changed(); return `You let go. ${theOwn(b.name, true)} stands beside you${this.#heap(b) ? ', with all that lies on it' : ''}.` }
  /** He goes with it to the place in his words, or some steps. */
  #leads(b: Built, t: Try, all: string): string {
    const go = this.#b.go!, bare = (o: string) => o.toLowerCase().replace(/^\s*(back )?(to|towards?|into|at|onto|on|over|up to|in|near|beside|by)\s+/, '').replace(/^(the|my) /, '').trim(), at = [t.on, t.where, ...t.things, t.action.replace(/^\S+\s*/, ''), IDEA_TO.exec(t.idea ?? '')?.[1], /\bhome\b/.test(all) ? 'home' : undefined]
    for (const o of at) if (o && bare(o) && this.#mine(o, SEES) !== b && !LOGS.test(o.toLowerCase()) && !(parse(o)?.n) && go(bare(o), true) !== undefined) return go(bare(o))!
    const s = this.#s, from = this.#front(b), h = Math.hypot(from[0] - s.x, from[1] - s.z) < 1 ? s.heading : b.turn, side = Math.abs(Math.atan2(Math.sin(h - b.turn), Math.cos(h - b.turn))) < 1.2 ? h : b.turn
    const land = wideGrid(walkable(s.built.filter(o => o !== b)), b.haul ? HAULS[b.haul].cells : 1)
    for (const d of [5, 3.5, 2.2]) for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) { const to: Pt = [from[0] + Math.sin(side + off) * d, from[1] + Math.cos(side + off) * d]; if (!land.blocked(...to) && reached(from, to, land)) return go(to)!.replace(/^You walked (to another spot|towards another spot)\.( You found no way to go nearer\.)?/, 'You walk some steps with it.').replace(/^You are already at another spot\. ?/, '') }
    this.#onLogs = false
    return `There is no room before ${theOwn(b.name)}, and it stays where it is.`
  }
  /** A load on round logs. */
  #rollers(t: Try, have: Have): string | undefined {
    const s = this.#s, logs = have.log ?? 0, named = t.things.map(o => parse(o)).filter((p): p is { what: string; n: number } => !!p && !!have[p.what]), other = named.filter(p => p.what !== 'log'), b = this.#mine(t.things.join(' '))
    if (b && !b.haul) return // see #with
    const heavy = s.heaps.filter(h => !h.in && !vesselOf(h) && far(h, s) < NEAR && Object.keys(h.has).some(k => (other.length ? other.some(p => p.what === k) : k === 'log'))).sort((x, y) => far(x, s) - far(y, s))[0]
    if (logs < 2 || (!other.length && logs < 3)) return logs ? this.#does('hit', 0.05, 'Tried out round logs', 'One log lies under it. It rolls a little, and then the front side goes down to the ground.') : undefined
    if (!heavy) return
    const on = !other.length, load: Goods = on ? { log: { ...heavy.has.log!, n: Math.max(1, heavy.has.log!.n - 2) } } : Object.fromEntries(Object.entries(heavy.has).filter(([k]) => other.some(p => p.what === k)))
    const rest = Object.fromEntries(Object.entries(heavy.has).flatMap(([k, o]) => { const n = o.n - (load[k]?.n ?? 0); return n > 0 ? [[k, { ...o, n }]] : [] })), id = `h${++s.made}`, h = s.heading
    const land = walkable(s.built), to = [4, 3, 2].flatMap(d => [0, 0.6, -0.6, 1.2, -1.2, 2].map((o): Pt => [heavy.x + Math.sin(h + o) * d, heavy.z + Math.cos(h + o) * d])).find(p => !land.blocked(...p) && reached([s.x, s.z], p, land) && Math.abs(ground(...p) - ground(heavy.x, heavy.z)) < 0.4)
    if (!to) return
    const [x, z] = to
    s.heaps = [...s.heaps.flatMap(o => (o !== heavy ? [o] : Object.keys(rest).length ? [{ ...o, has: rest }] : [])), { id, x: r2(x), z: r2(z), has: load }]
    this.#logsTo(x, z); this.#found('logs')
    const what = list(Object.entries(load).map(([k, o]) => some(o.n, k)))
    this.#b.go!([x - Math.sin(h) * 0.8, z - Math.cos(h) * 0.8]); this.#b.changed(`Rolled the ${on ? 'logs' : list(Object.keys(load).map(plainOf))} over round logs`)
    return `You lay ${what} across two round logs and push. The logs turn, and all of it goes forwards almost by itself. Each time you lay the last log in front again. It lies some steps further now.`
  }
  /** A log becomes round slices: with an edge that goes through it, or with fire and a stone that scrapes. */
  #slices(all: string, have: Have): string {
    const s = this.#s, now = this.#now, edge = Object.keys(have).filter(k => (stuff(k).sharp ?? 0) >= STRONG && (stuff(k).hard ?? 0) >= 0.7 && stuff(k).kg >= 0.4 && (stuff(k).tool || (stuff(k).sharp ?? 0) > 1)).sort((x, y) => stuff(y).sharp! - stuff(x).sharp!)[0]
    const fire = s.fires.some(o => o.until > now && far(o, s) < 2), scraper = Object.keys(have).find(k => (stuff(k).sharp ?? 0) >= 0.5 || k === 'flint'), burns = fire && !!scraper && (!edge || /\b(burn\w*|fire|char\w*|scrap\w*)\b/.test(all))
    if (!have.log) return `You have no log in your paws or beside you.`
    if (!edge && !burns) return this.#does('cut', 0.2, 'Tried out an edge on a log', scraper ? `The ${plainOne(scraper)} goes a little way into the log, all round it, and stops there. The log is too thick for this edge.` : 'Nothing that you hold goes into the log.')
    const id = this.#slice(true)
    if (!id) return 'The log splits along its length, and no round piece comes off it.'
    this.#tries.uses({ log: 1 })
    if (!burns) this.#tries.spend(edge!, 0.12)
    const hours = burns ? 2 : Math.max(0.4, 1.1 / stuff(edge!).sharp!)
    this.#b.start({ kind: 'try', act: burns ? 'burn' : 'cut', start: now, until: now + hours * HOUR, then: { good: { [id]: 2, stick: 3 }, event: 'Cut a log into round slices', skill: 'crafting', much: 0.04 } })
    this.#found('slice')
    return `${burns ? `You lay the log over the edge of the fire, turn it, and scrape the black wood away with the ${plainOne(scraper!)}. At last it breaks there, and then a second time.` : `You cut into the log all round with the ${plainOne(edge!)}, until a piece comes off, and then a second one.`} You have two round slices. Each one stands on its edge and rolls a little way, and then it falls on its side.`
  }
  /** He tries to make a hole in a slice. */
  #holes(have: Have, id: string): string {
    const edge = Object.keys(have).find(k => (stuff(k).sharp ?? 0) >= 0.5), fire = this.#s.fires.some(f => f.until > this.#now && far(f, this.#s) < 2)
    if (!edge && !fire) return this.#does('press', 0.1, 'Tried out a round slice', 'It leaves only a small mark in the middle of the slice. The wood is too hard for it.')
    this.#found('hole')
    const many = have[id]! > 1
    return this.#does('press', 0.3, 'Tried out a round slice', `${edge ? `You turn the ${plainOne(edge)} in the middle of the slice, and small pieces fall out` : 'You hold a glowing stick against the middle of the slice, and scrape the black wood out'}, until light comes through.${many ? ' You do the same with the other one.' : ''} ${many ? 'Each hole' : 'The hole'} is small and round.`)
  }
  /** Two slices on a pole, or a frame on them. undefined: he means something else. */
  #builds(t: Try, word: string, all: string, have: Have, id: string): string | undefined {
    const p_ = t.things.map(o => parse(o)).find(p => p?.what === id), second = !!p_ && p_.n !== 1 && (have[id] ?? 0) >= 2 && !CART.test(all) && !SLED.test(all) && !AXLE.test((t.on ?? '').toLowerCase()) && !this.#mine(t.on ?? '') && t.things.some(o => parse(o)?.what === 'pole')
    const s = this.#s, axle = second ? undefined : this.#mine('axle'), wants = CART.test(all) || SLED.test(all), open = (o: string) => parse(o)?.what, named = [...new Set(t.things.map(open).filter((k): k is string => !!k && !!have[k]))], thing = s.built.find(b => isOwn(b) && !b.held && (!b.haul || (b.haul === 'sled' && !!axle)) && distanceTo(b, s.x, s.z) < NEAR && ` ${all} `.includes(` ${b.name.toLowerCase()} `) && count(partsIn(b), isBar) >= 2)
    const poles = have.pole ?? 0, hole = Object.keys(have).find(k => (stuff(k).sharp ?? 0) >= 0.5) ?? (s.fires.some(f => f.until > this.#now && far(f, s) < 2) ? 'fire' : undefined), body = thing ? partsIn(thing) : {}
    const wheels = axle ? 0 : 2, bars = (k: string) => (named.length > 1 ? named.includes(k) : true) && isBar(k) && !stuff(k).tool && k !== 'log'
    const axled = !!axle && (this.#mine(t.on ?? '') === axle || this.#mine(t.things.join(' ')) === axle), said = (k: string) => Math.max(0, ...t.things.map(o => parse(o)).map(p => (p?.what === k ? p.n : 0)))
    if (axled && !thing && named.length && !named.some(bars) && !named.some(binds)) return this.#does('press', 0.1, 'Tried out round slices', `You lay the ${plainOf(named[0]!)} on the pole. The ${this.#round} roll a little, and all of it slides down on one side.`)
    if (axle && !wants && !named.some(isBar) && !thing) return
    if (!axle && !wants && !named.some(isBar) && !AXLE.test(all) && !/\b(poles?|sticks?|roll\w*|turn\w*|hole|through)\b/.test(all)) return
    if (!axle && ((have[id] ?? 0) < 2 || (!wants && !AXLE.test(all) && t.things.some(o => { const p = parse(o); return p?.what === id && p.n === 1 }) && t.things.filter(o => parse(o)?.what === id).length === 1))) return this.#does('press', 0.1, 'Tried out a round slice', named.some(isBar) ? 'The slice sits on one end of the pole and turns. The other end lies on the ground, because nothing holds it up there.' : 'The slice rolls a little way and falls on its side.')
    if (!axle && !hole) return this.#does('press', 0.1, 'Tried out round slices', 'The pole does not go into the slices. There is no hole in them, and nothing here makes one.')
    if (!axle && !poles) return this.#does('press', 0.1, 'Tried out round slices', 'There is no pole here to go through the two slices. They fall on their sides.')
    const left: Have = { ...have, pole: poles - (axle ? 0 : 1) }, use: Have = {}
    let n = count(body, isBar), long = count(body, isLong)
    for (const k of Object.keys(left).filter(bars).sort((x, y) => stuff(y).long! - stuff(x).long! || stuff(y).kg - stuff(x).kg)) while (n < 10 && (left[k] ?? 0) > (use[k] ?? 0) && (!said(k) || said(k) - (!axle && k === 'pole' ? 1 : 0) > (use[k] ?? 0)) && (k !== 'stick' || n < 8 || said(k))) { use[k] = (use[k] ?? 0) + 1; n++; if (isLong(k)) long++ }
    const lies = /^(put|lay|stack|set|place|lean)$/.test(word) && !wants && !named.some(binds) // he lays them there, and binds nothing
    let tied = count(body, binds) >= 2 ? 2 : count(body, binds)
    if (!lies) for (const k of Object.keys(left).filter(binds).sort((x, y) => stuff(y).bend! - stuff(x).bend!)) while (tied < 4 && (left[k] ?? 0) > (use[k] ?? 0)) { use[k] = (use[k] ?? 0) + 1; tied++ }
    const enough = long >= 2 && n >= 4 && tied >= 2
    if (axle || (wants && enough)) {
      if (!wants && !thing && !axled && !/\b(on|over|across|to|floor|frame|bed|top|carry|carries|load)\b/.test(all)) return
      if (long < 2 || n < 4) return this.#does('press', 0.15, 'Tried out round slices', n ? `What you lay on the pole tips over to one side and slides down. It is too little to lie still on two ${this.#round}.` : `Nothing that you took lies across the pole between the ${this.#round}.`)
      if (tied < 2) return this.#does('press', 0.15, 'Tried out round slices', 'The poles lie on it for a moment. When you move them, they slide down, because nothing binds them.')
      const parts: Have = { ...body }
      for (const o of [axle ? partsIn(axle) : { [id]: 2, pole: 1 } as Have, use]) for (const [k, m] of Object.entries(o)) parts[k] = (parts[k] ?? 0) + m
      const rope = Object.keys(use).find(binds), name = /\b((?:\w+ )?(?:cart|wagon|barrow|wheelbarrow|trolley))\b/.exec((t.idea ?? '').toLowerCase())?.[1]?.replace(/^(a|an|the|my|make|build|into|own|it|to|of|for|this|is) /, '') ?? (CART.test(all) ? 'cart' : `frame on ${this.#round}`)
      return this.#makes(thing && !thing.haul ? thing : { ...thing, id: thing?.id ?? axle?.id ?? `b${++s.made}`, name }, parts, axle ? use : { ...use, [id]: 2, pole: (use.pole ?? 0) + 1 }, 'cart', [axle, thing], `You lay the poles over the pole between the ${this.#round}, put others across them, and bind them where they meet${rope ? ` with the ${use[rope] === 1 ? plainOne(rope) : plainOf(rope)}` : ''}. It stands on its two ${this.#round}. When you lift the two long ends and take a step, all of it rolls after you. For you it is "${thing && !thing.haul ? thing.name : name}" now.`, 1.2)
    }
    return this.#makes({ id: `b${++s.made}`, name: AXLE.test((t.idea ?? '').toLowerCase()) && /\baxle\b/.test((t.idea ?? '').toLowerCase()) ? 'axle' : `pole with two ${this.#round}` }, { [id]: 2, pole: 1 }, { [id]: 2, pole: 1 }, 'axle', [], `You make ${this.#f.known.hole === undefined ? 'a hole' : 'the hole'} in the middle of each slice${this.#f.known.hole === undefined ? '' : ' wider'}${hole === 'fire' ? ' with a glowing stick' : ` with the ${plainOne(hole!)}`} and push the pole through both. The two slices stand up by themselves now. When you push the pole, they turn, and the pole stays over the ground.${wants ? tied < 2 ? ' Nothing here binds more poles on it.' : ' What you took is too little for more.' : ''}`, 0.8)
  }
  #makes(of: Pick<Built, 'id' | 'name'> & Partial<Built>, parts: Have, uses: Have, haul: Haul, old: (Built | undefined)[], says: string, hours: number): string {
    const s = this.#s, now = this.#now, n = Object.values(parts).reduce((a, m) => a + m, 0), main = Object.keys(parts).sort((x, y) => parts[y]! - parts[x]!)[0]!, was = old.find(o => o)
    const { held: _, ...is } = of, b: Built = { x: s.x, z: s.z, turn: s.heading, craft: 0.7, ...is, at: now, left: 0, wear: 0, what: 'own', how: 'tie', haul, work: 0.3 + 0.05 * n, mix: { body: { of: main, n, has: n, need: n, fit: 0.75, parts } } }
    const others = s.built.filter(o => !old.includes(o)), to = placeFor(b, others, s, 0, []) ?? (was ? { ...b, x: was.x, z: was.z, turn: was.turn } : null)
    if (!to) return 'There is no flat, free ground for it here.'
    this.#tries.uses(uses)
    for (const o of old) if (o && o.id !== b.id) { s.heaps = s.heaps.map(h => (h.in === o.id ? { ...h, in: b.id } : h)); s.built = s.built.filter(p => p.id !== o.id) }
    this.#b.face([to.x, to.z])
    this.#b.start({ kind: 'try', act: 'tie', start: now, until: now + hours * HOUR, then: { own: to, event: `Made ${/^\p{Lu}/u.test(b.name) ? b.name : `a thing: ${b.name}`}`, skill: 'crafting', much: 0.05 } })
    return says
  }
  #mends(b: Built, named: string[], have: Have): string {
    const id = this.#slice(), parts = partsIn(b), ok = (k: string) => binds(k) || (parts[k] ?? 0) > 0 || k === id, k = named.filter(ok).find(k => have[k]) ?? Object.keys(have).filter(binds)[0] ?? Object.keys(have).filter(k => ok(k) && !stuff(k).tool)[0]
    if (!k) return `What binds ${theOwn(b.name)} is loose, and nothing beside you goes round it.`
    this.#tries.uses({ [k]: 1 })
    this.#s.built = this.#s.built.map(o => (o === b ? { ...o, wear: Math.max(0, o.wear - (binds(k) ? 0.45 : 0.3)) } : o))
    return this.#does('tie', 0.4, `Mended the ${b.haul}`, `${binds(k) ? `You take the loose parts off, and bind them again with the ${plainOne(k)}.` : `You take a broken part out and put the ${plainOne(k)} in its place.`} ${theOwn(b.name, true)} holds again.`)
  }

  /** go_on: he mends it. undefined: he means something else. */
  mend(name: string): string | undefined { const b = this.#mine(name); return b?.haul && b.wear > 0.1 ? this.#mends(b, [], this.#tries.have()) : undefined }

  // ---- its load

  /** From his paws and from what lies beside him to the cart, each part as old and as wet as it is. Returns what went on it. */
  #moves(goods: Have, b: Built, paws = false): Have {
    const s = this.#s, out: Have = {}
    let free = roomIn(b) - kilosIn(this.#heap(b)?.has ?? {})
    for (const [k, want] of Object.entries(goods)) {
      let n = Math.min(want, Math.floor(free / stuff(k).kg + 1e-6))
      const from = (g: Goods): Goods => { const o = g[k], m = Math.min(n, o?.n ?? 0); if (!o || m < 1) return g; n -= m; this.#puts(b, k, { ...o, n: m }); out[k] = (out[k] ?? 0) + m; free -= m * stuff(k).kg; const { [k]: _, ...rest } = g; return o.n > m ? { ...rest, [k]: { ...o, n: o.n - m } } : rest }
      s.carry = from(s.carry)
      if (!paws) for (const h of this.#tries.heaps()) if (n > 0 && h.in !== b.id && !vesselOf(h)) { const has = from(h.has); if (has !== h.has) s.heaps = s.heaps.flatMap(o => (o.id !== h.id ? [o] : Object.keys(has).length ? [{ ...o, has }] : [])) }
    }
    return out
  }
  #puts(b: Built, k: string, o: Batch) { const s = this.#s, h = this.#heap(b); s.heaps = h ? s.heaps.map(p => (p === h ? { ...p, has: joined(p.has, k, o) } : p)) : [...s.heaps, { id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: { [k]: o } } satisfies Heap] }
  #load(b: Built, goods: { what: string; n: number }[], have: Have): string {
    const on = this.#heap(b)?.has ?? {}, want: Have = {}, it = theOwn(b.name)
    for (const p of goods) want[p.what] = Math.min(p.n || Infinity, (have[p.what] ?? 0) - (on[p.what]?.n ?? 0))
    for (const k of Object.keys(want)) if (!(want[k]! > 0)) delete want[k]
    if (!Object.keys(want).length) return `All of it lies on ${it} already.`
    const did = this.#moves(want, b), kg = kilosOf(did), full = Object.keys(want).some(k => (did[k] ?? 0) < want[k]!)
    if (!kg) return `There is no room for more on ${it}.`
    const all = Object.entries(this.#heap(b)!.has).map(([k, o]) => some(o.n, k))
    return this.#does('stack', 0.02 + 0.006 * kg, `Put the load on the ${b.haul}`, `You lay ${list(Object.entries(did).map(([k, n]) => some(n, k)))} on ${it}.${full ? ' There is no room for more.' : ''} On it ${all.length === 1 && all[0]!.startsWith('1 ') ? 'lies' : 'lie'} ${list(all)} now.`)
  }
  #unload(b: Built, goods: { what: string; n: number }[]): string {
    const s = this.#s, h = this.#heap(b), it = theOwn(b.name)
    if (!h) return `Nothing lies on ${it}.`
    const a = s.heading + 0.9, spot = [0, 1, -1, 2, -2, 3].map((i): Pt => [s.x + Math.sin(a + i * 0.7) * 0.9, s.z + Math.cos(a + i * 0.7) * 0.9]).find(p => !this.#b.blocked(...p) && distanceTo(b, ...p) > 0.1) ?? [s.x, s.z], off = goods.length ? Object.fromEntries(goods.filter(p => h.has[p.what]).map(p => [p.what, Math.min(p.n || Infinity, h.has[p.what]!.n)])) : Object.fromEntries(Object.entries(h.has).filter(([k]) => !(this.#f.tied[b.id] !== undefined && binds(k))).map(([k, o]) => [k, o.n]))
    if (!Object.keys(off).length) return `That does not lie on ${it}.`
    const rest = Object.fromEntries(Object.entries(h.has).flatMap(([k, o]) => (o.n > (off[k] ?? 0) ? [[k, { ...o, n: o.n - (off[k] ?? 0) }]] : []))), to = s.heaps.filter(o => !o.in && !vesselOf(o) && far(o, s) < 1.6)[0]
    let has: Goods = to?.has ?? {}
    for (const [k, n] of Object.entries(off)) has = joined(has, k, { ...h.has[k]!, n })
    s.heaps = [...s.heaps.flatMap(o => (o === h ? (Object.keys(rest).length ? [{ ...o, has: rest }] : []) : o === to ? [{ ...o, has }] : [o])), ...(to ? [] : [{ id: `h${++s.made}`, x: r2(spot[0]), z: r2(spot[1]), has }])]
    return this.#does('stack', 0.02 + 0.004 * kilosOf(off), `Took the load off the ${b.haul}`, `You take ${list(Object.entries(off).map(([k, n]) => some(n, k)))} off ${it}. ${Object.values(off).reduce((n, m) => n + m, 0) > 1 ? 'They lie' : 'It lies'} on the ground beside you now.`)
  }

  // ---- for the windows, and the end

  shows(): CartShown {
    if (this.#shown) return this.#shown
    const { pull, trip, tied } = this.#f, wheel = this.#slice()
    return this.#shown = { ...(pull !== undefined && { pull: { id: pull, ...(trip && { trip: { start: trip.start, lag: r2(trip.lag), long: trip.long, ...(trip.lead && { lead: trip.lead }) } }) } }), ...(Object.keys(tied).length && { tied }), ...(wheel && { wheel }) }
  }
  held(by: number): void { if (by > 0 && this.#f.trip) { this.#f.trip.start += by; this.#keep() } }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#keep() }
  close(): void { this.#shown = undefined }
}
/** Is all of it there? Half of a trip would put his cart nowhere. */
function isTrip(t: Trip | undefined): t is Trip {
  const n = (...all: unknown[]) => all.every(Number.isFinite), p = (o: unknown) => Array.isArray(o) && o.length === 2 && n(...o)
  return !!t && typeof t === 'object' && typeof t.id === 'string' && Array.isArray(t.path) && t.path.length > 0 && t.path.every(p) && n(t.start, t.lag, t.long, t.from?.x, t.from?.z, t.from?.turn) && (t.lead === undefined || p(t.lead))
}
const same = (a: Pt[], b: Pt[]) => a.length === b.length && a.every((p, i) => p[0] === b[i]![0] && p[1] === b[i]![1])
const plainOne = (k: string) => stuff(k).one
const reached = (from: Pt, to: Pt, g: Grid) => { const end = findPath(from, to, g).at(-1)!; return Math.hypot(end[0] - to[0], end[1] - to[1]) < 0.4 }
