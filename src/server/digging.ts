/**
 * His work in the ground, behind the flag "ground": he digs, heaps earth up, makes the ground flat, lays stones and boards on it, and puts a wall of earth into a stream. trying.ts asks here, with the tool that is there already.
 * No earth comes or goes: what he takes out lies beside it. Nothing here tells him that it could be done. What the ground is like is in shared/ground.ts, and where it is kept in earth.ts.
 */
import { DAY } from '../shared/clock.ts'
import { actOf, list, parse, plainOf, some, stuff, STUFF, type Action, type Have } from '../shared/craft.ts'
import { JOY } from '../shared/drive.ts'
import { even, HIGHEST, lay, lift, openStill, type AreaFile } from '../shared/ground.ts'
import { ground, inCave, isWet, rocksNear, treesNear, WATER, type Pt } from '../shared/land.ts'
import { grows } from '../shared/grow.ts'
import { distanceTo, homeAt, homesOf, HV, isStray, outOf, vesselOf, within } from '../shared/made.ts'
import { sourcesNear } from '../shared/nature.ts'
import { placeCalled } from '../shared/seen.ts'
import { across, HOLDS } from '../shared/play.ts'
import { poseAt, type Activity, type Then } from '../shared/state.ts'
import { isRing } from '../shared/stone.ts'
import { oldNear } from '../shared/stories.ts'
import { STEP } from '../shared/terrain.ts'
import { samePlace } from '../shared/work.ts'
import type { Kind } from '../shared/matter.ts'
import { called } from './begun.ts'
import type { Earth, How, Job } from './earth.ts'
import type { Body } from './making.ts'
import { DOOR, FIRE, howFar, twoPlaces, wantsWay } from './path.ts'
import { isAre } from './paws.ts'
import type { Try } from './trying.ts'

/** What his paws can do for it. rate: how fast he digs now. at: a place that he knows by this name. */
type Paws = { body: Body; have: () => Have; use: (h: Have) => void; lay: (k: string, n: number) => void; rate: () => number; do: (act: Action, hours: number, then: Then) => void; fail: (act: Action, says: string) => string; at: (name: string) => { name: string; here: boolean } | undefined; practised: () => void; news: (says: string) => void; free: (event: string) => void }
const LOADS = 30, PIECE_TAKES = 0.1, STRETCH = 2 // loads of earth in an hour with a good tool, the hours for one laid piece, and how long he works before he looks up
const NEAR = 3.6, CREST = 0.42 // metres to work that he goes on with, and how high a wall in a stream stands over the water
const LOST = 'You cannot dig here now. The earth does not move under your paws.'
const SMALL = 'small open place', THIN = 0.04 // so deep he goes when only the grass comes off, for a fire
const HALF = 0.3, FROM_FIRE = 1.1, LONGEST = 24, AT_HOME = 14 // metres of a path between two places: half of its width, how far from the second place it ends, how long it can be, and how far from his door a fire is still the one at his home
/** The two places in the name of such a path. */
const ENDS = / from (?:the )?(.+?) to (?:the )?(.+)$/
const the = (name: string) => (/^\p{Lu}/u.test(name) ? name : `the ${name}`)
const LEAST = 0.6 // so much of the ground must be free for the work
const TOOLS = /\b(digging stick|stick|spoon|stone axe|axe|spear|paws?|hands?|claws?|sharp stone)\b/, SOIL = /\b(earth|soil|dirt|mud|turf|sod|ground)\b/
/** Words for other things that he makes, which have their own answers. */
const OTHER = /\b(latrine|toilet|privy|garden|beds?|seeds?|plant\w*|sow\w*|posts?|poles?|house|hut|shelter|roof|walls? of|fire|hearth|ring|circle|roots?|grubs?|worms?|insects?|clay|steps|stairs|tower|figure|bridge|bury|burrow|grave|food|eat|traps?|fish|table|bench|mat)\b/
/** He wants bare earth for a fire. A pit, a garden, or what he looks for near a fire is something else. */
const OPENS = /^(dig|clear|clean|scrape|scratch|sweep|rake|open|remove|prepare)$/, FOR_FIRE = /\b(patch|spot|place|ground|earth|space|area|clearing|circle|ring)\b.*\b(for|where|under|to (make|light|build|have|start))\b.*\b(camp)?fires?\b(?! ?wood)|\b(camp)?fire ?(place|spot|site|bed)\b|\bhearth\b/
const NOT_FIRE = /\b(pits?|holes?|hollow|ditch|trench|cellar|garden|seeds?|plant\w*|sow\w*|grow\w*|ash|ashes|embers|coals?|posts?|latrine|toilet|stones|bed for)\b|\b(near|beside|by|next to|from|around|round) (the |a |my )?(camp)?fires?\b|\b(not|never) (meant )?(for|to (make|light|build|have|start)) (a |the |any |my )?(camp)?fires?\b|\b(no|without) (a |any )?(camp)?fires?\b/, FOR_FOOD = /\b(roots?|clay|worms?|grubs?|food|eat)\b/, COOKS = /\b(cook|roast)\w*\b/
const IS = {
  dam: /\bdams?\b|\b(wall|bank|ridge|heap|dike)\b.*\b(across|in|into)\b.*\b(stream|water|river)\b|\bhold(s|ing)? (back )?(the )?(water|stream|river)( back)?\b|\b(stop|block|close)(s|ing)? (the )?(stream|river)\b/,
  close: /\b(fill|close|cover)\w*\b.*\b(hole|pit|hollow|ditch|trench|dent)\b/, flat: /\b(flat\w*|level\w*|even|smooth\w*|terrace)\b/, path: /\b(path|trail|road|track|walkway|way)\b/, yard: /\b(yard|terrace|courtyard|patio|square|paving|pavement|floor)\b/,
  bank: /\b(bank|ridge|rampart|dike|low wall|wall|edge)\b/, heap: /\b(heap|mound|hill|hillock|pile)\b/, hole: /\b(holes?|pit|hollow|ditch|trench|pool|pond|cellar|bowl|dent|den)\b/,
}
const ACROSS = /\b(over|across) (the |a |this )?(\w+ )?(stream|water|river)\b/
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Along his look, and to his left. */
const local = (j: Pick<Job, 'x' | 'z' | 'turn'>, x: number, z: number): [f: number, v: number] => { const s = Math.sin(j.turn), c = Math.cos(j.turn), a = x - j.x, b = z - j.z; return [a * s + b * c, a * c - b * s] }
const out = (j: Pick<Job, 'x' | 'z' | 'turn'>, f: number, v: number): Pt => { const s = Math.sin(j.turn), c = Math.cos(j.turn); return [j.x + f * s + v * c, j.z + f * c - v * s] }
/** So far round its middle a piece of work changes the ground. */
const reach = (j: Job) => (j.how === 'hole' ? j.r + 1 + 2 * heapOf(j) : j.how === 'heap' ? j.r + 1.4 : j.how === 'bank' ? j.l + 1.2 : j.how === 'close' ? j.r : j.how === 'dam' ? j.r + 5.6 : Math.hypot(j.l, j.r + 0.7) + 0.4)
/** Half of the width of the heap beside a hole. */
const heapOf = (j: Job) => Math.max(0.9, 1.15 * j.r)
const farOf = (k: number) => (k < 0.2 ? 'only begun' : k < 0.45 ? 'less than half done' : k < 0.6 ? 'half done' : k < 0.85 ? 'more than half done' : 'almost done')
/** What can lie on the ground and stay there: hard pieces, wood that is flat or heavy, and small grains. */
const lies = (k: string) => { const s = stuff(k) as Partial<Kind> & ReturnType<typeof stuff>; return !s.tool && !s.food && !s.soft && !s.cloth && !s.sticky && (k === 'board' || k === 'log' || k === 'pole' || s.shape === 'grain' || s.shape === 'plate' || (s.hard ?? 0) >= 0.6) && s.kg >= 0.25 }

export class Digging {
  #p: Paws; #earth: Earth
  constructor(earth: Earth, paws: Paws) { this.#earth = earth; this.#p = paws }
  get #s() { return this.#p.body.state }
  get #now() { return this.#p.body.now() }
  #far(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }

  // ---- what cannot be dug

  /** Why the ground at this point stays as it is, or undefined. */
  #stands(x: number, z: number): string | undefined {
    const s = this.#s, d = (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z)
    if (treesNear(x, z, 3).some(t => d(t) < t.trunk + 0.7)) return 'The roots of a tree go all through the ground here. Your paws do not get between them.'
    const stump = s.woods?.find(f => f.down !== undefined && d(f) < 1)
    if (stump) return 'The stump and the roots of the old tree sit tight in the ground here. Your paws do not get between them.'
    if (rocksNear(x, z, 5).some(r => d(r) < r.r + 0.4)) return 'Under the grass there is only rock here. Your paws find no end of it.'
    if (inCave(x, z)) return 'The floor of the cave is rock. Your paws find no earth in it.'
    if (oldNear(x, z, 4).some(o => Math.hypot(o.at[0] - x, o.at[1] - z) < 1 || o.solids.some(p => d(p) < p.r + 0.5))) return 'What stands here has stood on this ground for a long time. It would fall.'
    const b = s.built.find(b => !b.held && distanceTo(b, x, z) < 0.45)
    if (b || homeAt(s.built, x, z, 0.4)) return `The ${b ? called(b) : 'shelter'} stands on this ground. It would not stand there any more.`
    if (s.fires.some(f => d(f) < 0.8)) return 'The fire place is on this ground.'
    if (s.play?.towers.some(t => !t.fell && d(t) < 0.5)) return 'Your tower of stones stands on this ground.'
    if (sourcesNear([x, z], 0.6).some(o => o.what === 'berries')) return 'The roots of the bushes go all through the ground here.'
  }
  #may(j: Job): (x: number, z: number, y: number, up: boolean) => boolean {
    const known = new Map<string, { free: boolean; seed: number; bed: boolean }>()
    return (x, z, y, up) => {
      const key = `${x},${z}`
      let o = known.get(key)
      if (!o) { const seed = this.#earth.seed(x, z); known.set(key, o = { free: !this.#stands(x, z) && this.#earth.laid(x, z) === undefined, seed, bed: seed < WATER }) }
      // Nobody digs under the water: only what he put there himself comes out again. And only a wall is built into it.
      return o.free && (up ? !o.bed || j.how === 'dam' || y <= o.seed : y >= WATER + 0.06 || y >= o.seed)
    }
  }

  // ---- how the ground shall be

  /** The change that a point shall have, in metres. undefined: it is no part of this work. */
  #want(j: Job): (x: number, z: number) => number | undefined {
    const E = this.#earth, h = (x: number, z: number) => E.high(x, z)
    if (j.how === 'hole') {
      const w = heapOf(j), [a, b] = out(j, 0, -(j.r + 0.6 + w)), top = Math.min(HIGHEST - 0.1, 0.35 + 1.1 * j.deep)
      return (x, z) => { const d = Math.hypot(x - j.x, z - j.z), e = Math.hypot(x - a, z - b); return d <= j.r ? Math.min(h(x, z), -j.deep * (1 - ease(j.r * 0.35, j.r + 0.1, d))) : e < w && d > j.r + 0.3 ? Math.max(h(x, z), top * (1 - e / w)) : undefined }
    }
    if (j.how === 'heap') return (x, z) => { const d = Math.hypot(x - j.x, z - j.z); return d <= j.r ? Math.max(h(x, z), j.deep * (1 - (0.85 * d) / j.r)) : d > j.r + 0.3 && d < j.r + 1.1 ? Math.min(h(x, z), -0.14) : undefined }
    if (j.how === 'bank') return (x, z) => { const [f, v] = local(j, x, z), a = Math.abs(f); return Math.abs(v) > j.l ? undefined : a <= j.r ? Math.max(h(x, z), j.deep * (1 - (0.8 * a) / j.r)) : a > j.r + 0.2 && a < j.r + 1.1 ? Math.min(h(x, z), -0.24) : undefined }
    if (j.how === 'path') return (x, z) => { const [f, v] = local(j, x, z), a = Math.abs(v); return Math.abs(f) > j.l ? undefined : a <= j.r ? Math.min(h(x, z), -j.deep) : a < j.r + 0.7 ? Math.max(h(x, z), 0.09) : undefined }
    if (j.how === 'close') return (x, z) => (h(x, z) && Math.hypot(x - j.x, z - j.z) <= j.r ? 0 : undefined)
    if (j.how === 'dam') return (x, z) => {
      const [f, v] = local(j, x, z), a = Math.abs(v), seed = E.seed(x, z), top = WATER + CREST - Math.max(0, Math.abs(f) - 0.35) * 1.15
      if (a <= j.r + 0.9 && Math.abs(f) < 2) return seed < top && v > -j.r - 1.2 ? Math.max(h(x, z), top - seed) : undefined
      const e = Math.hypot(f / 2.6, (v - j.r - 3.3) / 2.1) // the earth comes from a round place on the bank
      return e < 1 ? Math.min(h(x, z), -0.42 * (1 - ease(0.5, 1.05, e))) : undefined
    }
    return (x, z) => { const [f, v] = local(j, x, z); return Math.abs(f) <= j.l && Math.abs(v) <= j.r ? j.level! - E.seed(x, z) : undefined } // flat
  }
  /** Where a piece may lie. */
  #ok(j: Job): (x: number, z: number) => boolean {
    return (x, z) => { const [f, v] = local(j, x, z); return (j.r === 0 || (Math.abs(f) <= j.l && Math.abs(v) <= j.r)) && !isWet(x, z) && !this.#stands(x, z) }
  }
  /** Moves at most so many loads, or lays so many pieces. Returns how many it were, and if more is left. */
  #work(j: Job, most: number, dry = false): { n: number; more: boolean } {
    const E = this.#earth, R = reach(j)
    let n = 0, more = false
    if (E.areas.lost(j.x, j.z, R + 1.5)) return { n, more: true } // the file went away while he worked
    if (j.how === 'lay') {
      const kind = this.#key(j.kind!), here = kind ? this.#p.have()[kind] ?? 0 : 0, r = j.r ? Math.hypot(j.l, j.r) + 0.3 : Math.sqrt((j.all * 0.25) / Math.PI) + 0.6, ok = this.#ok(j)
      const [x, z] = j.first ? out(j, -j.l, 0) : [j.x, j.z], far = j.first ? 2 * j.l + 0.6 : r // the nearest free point comes first, so a path grows from its first end
      if (dry) { E.areas.change(x, z, far, a => { n = lay({ ...a, laid: { ...a.laid } }, x, z, j.kind!, most, ok, far).used; return a }); return { n, more: false } }
      E.change(x, z, far, this.#now, a => { const l = lay(a, x, z, j.kind!, Math.min(here, most), ok, far); n = l.used; return l.area })
      if (n) this.#p.use({ [kind!]: n })
      return { n, more: j.did + n < j.all }
    }
    const f = (a: AreaFile) => { const o = even(a, j.x, j.z, R, this.#want(j), most, (x, z) => E.seed(x, z), this.#may(j), j.how === 'dam' ? 0.6 : undefined); n = o.moved; more = o.left > 0 && o.moved > 0; return dry ? a : o.area }
    if (dry) E.areas.change(j.x, j.z, R, f); else E.change(j.x, j.z, R, this.#now, f)
    return { n, more }
  }
  /** The stuff itself, by the name that lies in the ground: a kind that he found out about has another key. */
  #key(kind: string): string | undefined { return STUFF[kind] ? kind : this.#p.body.grown?.matters?.matter.byIs(kind)?.id }

  // ---- what he wants

  /** undefined: it is no work in the ground, and the answers of always hold. */
  attempt(t: Try): string | undefined {
    const act = t.action.toLowerCase().trim(), word = act.split(/\s+/)[0]!, idea = (t.idea ?? '').toLowerCase().replace(/^(to |for |so that )?(i |we )?(can |want to |will )?(make |dig |build |have |lay |get )?/, ''), head = idea.replace(/\b(to|from|for|between|beside|near|by|around|round|in front of|behind|so|where|along|with|under)\b.*$/, '').replace(/\b(camp)?fire ?(?=(pit|hole|hollow)\b)/, '').trim()
    const spot = OPENS.test(word) ? this.#forFire(t) : undefined
    if (spot !== undefined) return spot
    const have: Have = {}, all = this.#p.have(), said_: Have = {} // so many he names. Without a number it is all that he has
    let soil = false, tool = false
    for (const o of t.things) {
      const low = o.toLowerCase(), p = parse(o), n = p && all[p.what]
      if (p && n && lies(p.what)) have[p.what] = Math.min(n, (have[p.what] ?? 0) + (p.n || n)), said_[p.what] = (said_[p.what] ?? 0) + (p.n || n)
      else if (SOIL.test(low)) soil = true
      else if (TOOLS.test(low)) tool = true
      else return
    }
    const kinds = Object.keys(have), where = `${t.on ?? ''} ${t.where ?? ''}`.toLowerCase(), said = `${act} ${head}`, whole = `${said} ${idea} ${where}`
    const does = actOf(word, idea, all), digs = does === 'dig' || /^(heap|pile|mound|scoop|level|flatten|even|smooth|clear|close|fill|terrace|pave)$/.test(word), makes = /^(make|build|create|form|shape|construct|do|use)$/.test(word)
    if (OTHER.test(head) || (kinds.length && ACROSS.test(idea) && !IS.dam.test(whole) && !/\b(path|trail|road|track|walkway|channel|yard|floor)\b/.test(head) && !IS.hole.test(head))) return // that is a bridge
    if (kinds.length && grows('order')) {
      const way = kinds.length === 1 && !soil ? wantsWay(t) : undefined, kind = kinds[0]!
      if (way) return this.#lays(way.from, way.to, kind, said_[kind]! < all[kind]! ? have[kind]! : Infinity)
      if (twoPlaces(t) && IS.path.test(whole)) return // a path that he does not want now, or another thing beside it
    }
    if (kinds.length) {
      if (this.#inHouse(head, `${where} ${idea}`)) return // the floor between his posts is the one of the house
      if (does !== 'spread' && word !== 'pave' && does !== 'press' && !makes && !(does === 'stack' && (IS.path.test(head) || IS.yard.test(head)))) return
      const plain = !head && (!where.trim() || SOIL.test(where) || /\b(grass|here|path|yard)\b/.test(where))
      if (kinds.length > 1 || soil || !(plain || IS.path.test(said) || IS.yard.test(said) || /^(the |on |over )*(bare |flat |wet )*(ground|earth)$/.test(head) || word === 'pave')) return
      return this.#start('lay', t, `${head} ${where}`, kinds[0]!, have[kinds[0]!]!, said_[kinds[0]!]! < all[kinds[0]!]!)
    }
    if (!digs && !(makes || ((does === 'spread' || does === 'stack' || does === 'press') && soil))) return
    if (IS.dam.test(`${said} ${idea} ${where}`)) return this.#start('dam', t, whole)
    if (IS.close.test(whole)) return this.#start('close', t, whole)
    if (/^(level|flatten|even|smooth|terrace)$/.test(word) || IS.flat.test(head) || (IS.yard.test(head) && !/\bfloor\b/.test(head))) return this.#start('flat', t, whole)
    if (IS.path.test(head)) return this.#start('path', t, whole)
    if (makes && !soil && !SOIL.test(whole)) return
    if (/^(heap|pile|mound)$/.test(word) || IS.heap.test(head)) return this.#start(IS.bank.test(head) ? 'bank' : 'heap', t, whole)
    if (IS.bank.test(head)) return this.#start('bank', t, whole)
    if (IS.hole.test(head) || (does === 'dig' && (soil || tool || !t.things.length) && IS.hole.test(whole))) return this.#start('hole', t, whole)
    if (does === 'dig' && /\b(deep\w*|wide\w*|big\w*|large\w*|more|further)\b/.test(whole) && this.#open('hole')) return this.#start('hole', t, whole)
  }
  /** Where a post stands at each corner, his word for the floor is for the house. His words for a path or a yard stay what they are. */
  #inHouse(head: string, rest: string): boolean {
    const s = this.#s, says = /\bfloor\b/.test(head) && !/\b(yard|terrace|courtyard|patio|square|paving|pavement|path|trail|road|track|walkway|way|shelter|lean to|outside|front of|beside|next to|near)\b/.test(`${head} ${rest}`)
    const h = says && homesOf(s.built).find(h => h.kind === 'house' && within(h, s.x, s.z, 0.8))
    return !!h && h.parts.filter(p => p.what === 'post' && p.left <= 0).length >= 4
  }
  /** He clears a spot for a fire: only the grass goes off, so it is quick, and the earth is really bare there after it. */
  #forFire(t: Try): string | undefined {
    const words = [t.action, ...t.things, t.idea ?? '', t.on ?? '', t.where ?? ''].join(' ').toLowerCase()
    if (!FOR_FIRE.test(words) || NOT_FIRE.test(words) || (FOR_FOOD.test(words) && !COOKS.test(words)) || t.things.some(o => { const k = parse(o)?.what; return k && !TOOLS.test(o.toLowerCase()) && !SOIL.test(o.toLowerCase()) })) return
    const j = this.#plan('hole', '', 'thin')
    if (typeof j === 'string') return this.#p.fail('dig', j || 'The earth is bare here already, where you opened the ground.')
    return this.#go(j, STRETCH, 'You begin to take the grass off in a small round spot in front of you.', 'dig')
  }
  /** He only scratches at the ground, where nothing is in it. The place stays open. */
  bare(says: string): string | undefined { const j = this.#plan('hole', '', true); return typeof j === 'string' ? undefined : this.#go(j, STRETCH, `${says} The earth that you took out lies beside it.`, 'dig') }

  #open(how?: How): Job | undefined { return this.#earth.jobs.filter(j => (!how || j.how === how) && this.#far(j) < NEAR + Math.max(j.r, j.how === 'lay' || j.how === 'path' ? j.l : 0) * 0.6).sort((a, b) => Number(!!a.done) - Number(!!b.done) || this.#far(a) - this.#far(b))[0] }
  #start(how: How, t: Try, words: string, kind?: string, n = 0, some = false): string {
    const place = how === 'dam' ? undefined : [t.on, t.where].flatMap(o => (o && !/^(to|towards?|from|between|along) /i.test(o) ? this.#p.at(o) ?? [] : []))[0]
    if (place && !place.here) return `${big(place.name)} is too far away to reach.`
    const act: Action = how === 'lay' ? 'spread' : how === 'flat' ? 'press' : 'dig', old = this.#open(how), most = some ? n : Infinity // "4 stones" are 4 stones, and the rest stays his. The floor is as large as before, so it is only begun
    if (old && !old.done && how !== 'close' && (how !== 'lay' || (this.#key(old.kind!) === kind && (!IS.path.test(words) && !IS.yard.test(words) || (IS.path.test(words) ? IS.path : IS.yard).test(old.name))))) return this.#again(old, most) ?? this.#go(old, STRETCH, undefined, act, most)
    const j = this.#plan(how, words, false, kind, n)
    return typeof j === 'string' ? this.#p.fail(act, j) : this.#go(j, STRETCH, undefined, act, most)
  }

  // ---- a path between two places

  /** A place at his home, or one that he knows. off: so far from it the path begins or ends. most: so far at most, when its edge or what is at it takes more room. */
  #place(name: string, beside: { x: number; z: number }): { name: string; x: number; z: number; off: number; most: number } | undefined {
    const s = this.#s, n = name.replace(/^(?:the|my|our) /, ''), by = (o: { x: number; z: number }) => Math.hypot(o.x - beside.x, o.z - beside.z), bare = n.replace(/^(?:(?:old|big|small|little|own|new) )+/, '')
    if (DOOR.test(n)) { const h = homesOf(s.built).filter(h => h.kind === 'house').sort((a, b) => by(a) - by(b))[0], [x, z] = h ? outOf(h, -0.5, HV + 0.5) : []; return x === undefined || z === undefined ? undefined : { name: 'door', x, z, off: 0, most: 0.6 } }
    if (FIRE.test(n)) { const near = (all: readonly { x: number; z: number }[]) => all.filter(f => by(f) < AT_HOME).sort((a, b) => by(a) - by(b))[0], f = near(s.fires) ?? near(s.built.filter(isRing)); return f && { name: 'fire', x: f.x, z: f.z, off: FROM_FIRE, most: FROM_FIRE } }
    const p = placeCalled(s, n) ?? (bare !== n ? placeCalled(s, bare) : undefined)
    return p && { name: p.name.toLowerCase() === n ? p.name : n, x: p.at[0], z: p.at[1], off: FROM_FIRE, most: 3 }
  }
  /** What stands or lies at this point of the line, with its verb. kind: the stones that he lays are not in their own way. */
  #inWay(x: number, z: number, kind: string): string | undefined {
    const s = this.#s, d = (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z), heap = s.heaps.find(o => !o.in && d(o) < 0.25 && Object.keys(o.has).some(k => k !== kind))
    if (isWet(x, z) || ground(x, z) < WATER + 0.08) return 'Water is'
    if (this.#stands(x, z)) {
      const b = s.built.find(b => !b.held && distanceTo(b, x, z) < 0.45), homes = homesOf(s.built), h = homeAt(s.built, x, z, 0.4) ?? (b?.site ? homes.find(h => h.id === b.site) : undefined), old = oldNear(x, z, 4).find(o => Math.hypot(o.at[0] - x, o.at[1] - z) < 1 || o.solids.some(p => d(p) < p.r + 0.5)), name = h ? '' : b ? called(b) : old?.name
      if (h?.kind === 'house') return 'Your house stands'
      if (h) return isStray(h, s.built) ? 'The row of leaning sticks stands' : `The ${homes.some(o => o.kind === 'house' && Math.max(...h.parts.map(p => p.at)) < Math.min(...o.parts.map(p => p.at))) ? 'old ' : ''}shelter stands`
      if (name) return `${/^\p{Lu}/u.test(name) ? name : `The ${name}`} ${/\bbeds?\b/.test(name) ? 'lie' : 'stand'}${isAre(name) === 'are' ? '' : 's'}`
      if (s.fires.some(f => d(f) < 0.8)) return 'A fire place is'
      if (s.play?.towers.some(t => !t.fell && d(t) < 0.5)) return 'Your tower of stones stands'
      if (s.woods?.some(f => f.down !== undefined && d(f) < 1)) return 'The stump of a tree stands'
      return treesNear(x, z, 3).some(t => d(t) < t.trunk + 0.7) ? 'A tree stands' : rocksNear(x, z, 5).some(r => d(r) < r.r + 0.4) || inCave(x, z) ? 'Rock is' : 'A bush grows'
    }
    const all = heap && Object.entries(heap.has), vessel = heap && vesselOf(heap)
    if (vessel) return `The ${vessel} stands`
    return !all ? undefined : all.length > 1 ? `A heap of ${list(all.map(([k]) => plainOf(k)))} lies` : `${some(all[0]![1].n, all[0]![0])} ${all[0]![1].n === 1 ? 'lies' : 'lie'}`
  }
  /** The path from the first place to the second one, or why there is none. It never goes another way. */
  #between(from: string, to: string, kind: string): Omit<Job, 'id'> | string {
    const s = this.#s, home = this.#place('door', s) ?? s, a = this.#place(from, home), b = this.#place(to, home), no = a ? (b ? undefined : to) : from
    if (!a || !b) return DOOR.test(no!) ? 'There is no house of yours here.' : FIRE.test(no!) ? 'There is no fire or ash at your home.' : `You know no "${no!.slice(0, 40)}" here.`
    const far = Math.hypot(b.x - a.x, b.z - a.z), line = { x: a.x, z: a.z, turn: Math.atan2(b.x - a.x, b.z - a.z) }, over = (f: number, o: (x: number, z: number) => string | undefined) => { for (const v of [0, -HALF, HALF]) { const is = o(...out(line, f, v)); if (is) return is } }, shut = (f: number) => over(f, (x, z) => this.#stands(x, z))
    if (far > LONGEST) return `${big(the(b.name))} is too far away from ${the(a.name)}.`
    let p = a.off, q = far - b.off
    while (p < a.most && p < q && shut(p)) p += 0.1
    while (q > far - b.most && p < q && shut(q)) q -= 0.1
    if (q - p < 0.8) return `${big(the(b.name))} is only a few steps from ${the(a.name)}.`
    const [f, v] = local(line, s.x, s.z)
    if (Math.hypot(f - Math.min(q, Math.max(p, f)), v) > NEAR + 1) return `${big(the(a.name))} is too far away to reach.`
    for (let at = p; at <= q + 0.01; at += 0.2) { const is = over(at, (x, z) => this.#inWay(x, z, kind)); if (is) return `${is} between ${the(a.name)} and ${the(b.name)}.` }
    const [x, z] = out(line, (p + q) / 2, 0), is = STUFF[kind] && kind.startsWith('~') ? (stuff(kind) as Kind).is : kind
    return { how: 'lay', name: `path of ${plainOf(kind)} from ${the(a.name)} to ${the(b.name)}`, x, z, turn: line.turn, r: HALF, l: (q - p) / 2, deep: 0, kind: is, all: 0, did: 0, at: this.#now, first: true }
  }
  /** Lays it, or goes on with it. What is on the line now counts, and not what was there before. */
  #lays(from: string, to: string, kind: string, most: number): string {
    if (this.#lost()) return LOST
    const j = this.#between(from, to, kind)
    if (typeof j === 'string') return this.#p.fail('spread', j)
    const E = this.#earth, { done: _, ...had } = E.jobs.find(o => o.how === 'lay' && o.name === j.name && o.kind === j.kind && Math.hypot(o.x - j.x, o.z - j.z) < 3) ?? ({} as Partial<Job>), did = had.did ?? 0, { n } = this.#work(j as Job, 1e4, true)
    if (!n) return this.#p.fail('spread', `Something lies on all of the way ${ENDS.exec(j.name)![0].trim()} already.`)
    return this.#go({ ...j, ...(had.id && { id: had.id }), did, all: did + n } as Job, STRETCH, undefined, 'spread', most)
  }
  /** He goes on with such a path. undefined: it is another work. */
  #again(j: Job, most = Infinity): string | undefined { const [, from, to] = (j.first && ENDS.exec(j.name)) || [], kind = from && this.#key(j.kind!); return from && to && kind ? this.#lays(from, to, kind, most) : undefined }

  /** The work as it lies there in front of him, or why it cannot be. */
  #plan(how: How, words: string, small: boolean | 'thin' = false, kind?: string, n = 0): Job | string {
    const s = this.#s, E = this.#earth, large = /\b(big|large|wide|great|deep|long)\b/.test(words), base = { x: s.x, z: s.z, turn: s.heading, all: 0, did: 0, at: this.#now, how, deep: 0, r: 1, l: 1, name: how as string }
    if (this.#lost()) return LOST
    // A path goes to the place that he names.
    const goal = IS.path.test(words) ? /\b(?:to|towards?) (?:the |my )?([\p{L} ]+)/u.exec(words)?.[1]?.trim() : undefined, to = goal && placeCalled(s, goal)
    if (to && this.#far({ x: to.at[0], z: to.at[1] }) > 2) base.turn = Math.atan2(to.at[0] - s.x, to.at[1] - s.z)
    let tries: Omit<Job, 'id'>[]
    const ahead = (d: number, o: Partial<Job>, turns = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14]) => turns.map(a => ({ ...base, x: s.x + Math.sin(base.turn + a) * d, z: s.z + Math.cos(base.turn + a) * d, turn: base.turn + a, ...o }))
    if (how === 'hole') {
      const old = this.#open('hole')
      if (old && small && this.#far(old) < 2 && (small === true || !!old.done && openStill(Math.floor(this.#now / DAY) - E.day(old.x, old.z)) > 0.5)) return ''
      if (old && old.deep < 1.1 && small !== 'thin') { const { done: _, ...o } = old, more: Job = { ...o, name: 'hole', r: Math.min(2, o.r + 0.3), deep: Math.min(1.1, o.deep + 0.25), did: 0 }, can = this.#work(more, 1e5, true).n; if (can > 5 && this.#free(more).part >= LEAST) return { ...more, all: can } }
      tries = ahead(small ? 0.85 : large ? 1.7 : 1.35, small ? { r: 0.5, deep: small === 'thin' ? THIN : 0.14, name: SMALL } : { r: large ? 1.3 : 0.9, deep: large ? 0.7 : 0.45, name: 'hole' })
    } else if (how === 'heap') tries = ahead(1.5, { r: large ? 1.3 : 0.9, deep: large ? 0.7 : 0.45, name: 'heap of earth' })
    else if (how === 'bank') tries = ahead(1.6, { r: 0.8, l: 1.6, deep: 0.45, name: 'bank of earth' })
    else if (how === 'path') tries = ahead(2.4, { r: 0.35, l: 2.2, deep: 0.05, name: 'path' })
    else if (how === 'flat') { const half = IS.yard.test(words) || large ? 2 : 1; tries = ahead(half + 0.5, { r: half, l: half, name: /\byard\b/.test(words) ? 'yard' : /\bterrace\b/.test(words) ? 'terrace' : 'flat ground' }) }
    else if (how === 'lay') {
      const is = STUFF[kind!] && kind!.startsWith('~') ? (stuff(kind!) as Kind).is : kind!, of = plainOf(kind!)
      tries = IS.path.test(words) ? ahead(3.2, { r: 0.55, l: 3, name: `path of ${of}` }) : IS.yard.test(words) ? ahead(2.6, { r: 2.1, l: 2.1, name: `${/\bterrace\b/.test(words) ? 'terrace' : /\bfloor\b/.test(words) ? 'floor' : 'yard'} of ${of}` }) : ahead(1, { r: 0, l: 0, name: `ground with ${of}`, all: n })
      tries = tries.map(j => ({ ...j, kind: is }))
    } else if (how === 'close') {
      const old = this.#open('hole') ?? this.#open()
      tries = [{ ...base, x: old?.x ?? s.x, z: old?.z ?? s.z, r: old ? Math.min(6, reach(old) + 0.3) : 2.6, name: 'ground where the hole was' }]
    } else {
      const a = [0, 0.8, 1.6, 2.4, 3.2].flatMap(d => [0, 0.7, -0.7, 1.5, -1.5].map(q => across(s.x + Math.sin(s.heading + q) * d, s.z + Math.cos(s.heading + q) * d))).find(o => o)
      if (!a) return 'There is no stream within reach that is so narrow that earth could lie across it.'
      const turn = Math.atan2(a.way[0], a.way[1]), mine = local({ x: a.x, z: a.z, turn }, s.x, s.z)[1] > 0 // the earth comes from the bank where he stands
      tries = [{ ...base, x: a.x, z: a.z, turn: mine ? turn : turn + Math.PI, r: a.wide / 2, l: 1, name: 'wall of earth in the stream' }]
      if (a.wide > 3.9) return 'The stream is too wide here. What you put into it, the water takes along.'
    }
    let best: Omit<Job, 'id'> | undefined, most = 0, why = ''
    for (const j of tries) {
      if (how === 'flat') j.level = this.#level(j)
      const free = this.#free(j as Job)
      if (free.part > most + 0.12) { best = j; most = free.part }
      why ||= free.why
      if (free.part > 0.93) break
    }
    if (!best || most < LEAST) return why || 'The ground here does not let itself be dug.'
    const j = best as Job, { n: can } = this.#work(j, how === 'lay' ? (j.r ? 1e4 : n) : 1e5, true)
    if (can < (small === 'thin' ? 1 : small ? 6 : 3)) return how === 'close' ? (s.built.some(b => b.what === 'cold pit' && !b.held && Math.hypot(b.x - j.x, b.z - j.z) < 2.5) ? 'The lid of the cold pit lies on the hole.' : 'There is no hole here that you dug.') : how === 'flat' ? 'The ground is flat here already.' : how === 'lay' ? 'Something lies on all of the ground here already.' : how === 'path' ? 'The ground is bare here already, and your feet find the way.' : 'The earth slides back as soon as you take it away.'
    if (how === 'dam') { // the water shall not stand in what he built
      const [ux, uz] = this.#up(j)
      if (s.built.some(b => !b.held && b.what !== 'fish trap' && (b.x - j.x) * ux + (b.z - j.z) * uz > 0 && Math.hypot(b.x - j.x, b.z - j.z) < 12 && ground(b.x, b.z) < WATER + HOLDS + 0.05)) return 'What you built up the stream stands very low. The water would come into it.'
    }
    return { ...j, all: can }
  }
  /** Against the stream. The turn of a wall can be either way. */
  #up(j: Job): Pt { const a = across(j.x, j.z), w = a?.way ?? [Math.sin(j.turn), Math.cos(j.turn)]; return [-w[0], -w[1]] }
  #level(j: Omit<Job, 'id'>): number { let sum = 0, n = 0; for (let f = -j.l; f <= j.l; f += STEP) for (let v = -j.r; v <= j.r; v += STEP) { const p = out(j, f, v); if (!this.#stands(...p)) { sum += ground(...p); n++ } } return n ? sum / n : ground(j.x, j.z) }
  /** How much of the ground for this work is free, and what stands on the rest. */
  #free(j: Job): { part: number; why: string } {
    const r = j.how === 'dam' ? j.r + 1 : j.how === 'lay' && !j.r ? 0.8 : j.how === 'hole' ? j.r + 0.5 : j.r, l = j.how === 'hole' || j.how === 'heap' ? r : j.how === 'dam' ? 0.5 : j.how === 'bank' ? j.r : Math.max(j.l, 0.8), w = j.how === 'bank' ? j.l : r
    let n = 0, ok = 0, why = ''
    if (j.how === 'close') return { part: 1, why }
    for (let f = -l; f <= l + 0.01; f += STEP) for (let v = -w; v <= w + 0.01; v += STEP) {
      const p = out(j, f, v), no = this.#stands(...p) ?? (j.how !== 'dam' && ground(...p) < WATER + 0.08 ? 'The ground is full of water here. What you take out, the water fills again at once.' : undefined)
      n++
      if (!no) ok++; else why ||= no
    }
    return { part: ok / n, why }
  }

  // ---- the work itself

  /** Is the file of the ground here lost? It is looked for first, because nobody knows before it is read. */
  #lost(): boolean { const s = this.#s, { areas } = this.#earth; areas.near(s.x, s.z, 9); return areas.lost(s.x, s.z, 9) }

  #go(job: Job, hours: number, says: string | undefined, act: Action, most = Infinity): string {
    const E = this.#earth, lays = job.how === 'lay', first = !E.job(job.id)
    if (this.#lost()) return LOST
    const rest = Math.max(1, job.all - job.did), here = lays ? Math.min(most, this.#p.have()[this.#key(job.kind!) ?? ''] ?? 0) : Infinity
    if (lays && !here) return `You have no more ${plainOf(this.#key(job.kind!) ?? job.kind!)} here for the ${job.name}.`
    const each = lays ? 1 / PIECE_TAKES : LOADS * this.#p.rate(), n = Math.max(1, Math.min(rest, here, Math.floor(each * hours * (rest < each * hours * 1.3 ? 1.3 : 1)))), j = first ? E.add(job) : E.put(job), long = n / each, [x, z] = j.first ? out(j, 2 * j.l * ((j.did + n / 2) / j.all) - j.l, 0) : [j.x, j.z] // on a path he is where the next stones come
    // He stands at the edge of it, on the side where he is now.
    this.#p.do(act, long, { event: `Worked on the ${j.name}`, earth: { id: j.id, how: lays ? 'lay' : 'dig', x, z, n, did: 0, from: j.did / j.all, to: Math.min(1, (j.did + n) / j.all), ...(lays && { of: this.#key(j.kind!)! }), edge: this.#edge(j) } })
    this.#p.body.changed()
    if (says) return says
    const time = `${j.first && here < rest ? (j.did + here === 1 ? ' It is only one, and it lies where the path begins.' : ` ${here === 1 ? 'This one is' : 'These are'} enough for ${howFar((j.did + here) / j.all)} ${the(ENDS.exec(j.name)![2]!)}.`) : ''}${long > 1.6 ? ' It takes a long time.' : ''}`
    if (!first && j.did) return j.how === 'close' ? `You go on and push more earth back into the hole.${time}` : `You go on with the ${j.name}.${time}`
    const what = lays ? `You lay ${plainOf(this.#key(j.kind!)!)} into the ground${this.#p.body.grown?.matters?.matter.byId(this.#key(j.kind!)!)?.shape === 'grain' ? '' : ', one beside the other,'} and press them down.` : {
      hole: 'You dig. The earth that you take out lies in a heap beside the hole.', heap: 'You take earth from the ground all round and heap it up in the middle.', bank: 'You take earth from both sides and heap it up in a long line.', path: 'You take the grass off in a long line and put it to both sides. Bare earth is under it.',
      flat: 'You take earth away where the ground is high, and put it where it is low.', close: 'You push the earth back to where it came from.', dam: 'You carry earth from the bank and press it into the stream. The water goes round it, and it is brown now.',
    }[j.how as Exclude<How, 'lay'>]!
    return `${what}${time}`
  }
  /** Where he stands while he works: a step from the middle of it, so that he does not stand in his own hole. */
  #edge(j: Job): number { return j.how === 'hole' || j.how === 'heap' ? j.r + 0.35 : j.how === 'dam' ? j.r + 1.2 : 0.8 }

  /** A part of the work is done, by the time that is over. all: the stretch ends now. */
  #due(a: Extract<Activity, { kind: 'try' }>, end: boolean): { job: Job; more: boolean } | undefined {
    const s = this.#s, now = this.#now, e = a.then.earth!, job = this.#earth.job(e.id)
    if (!job) return
    const due = Math.floor(Math.min(1, Math.max(0, (now - a.start) / Math.max(1, a.until - a.start))) * e.n + 1e-6) - e.did
    if (due < 1 || (!end && due < Math.max(4, e.n / 8) && e.did + due < e.n)) return { job, more: job.did < job.all }
    const { n, more } = this.#work(job, due), next = this.#earth.put({ ...job, did: Math.min(job.all, job.did + n) })
    if (!end && s.activity === a) s.activity = samePlace(a, { ...a, then: { ...a.then, earth: { ...e, did: e.did + due } } })
    if (job.how === 'dam') this.#earth.holds(job.id, job.x, job.z, this.#up(job), now)
    return { job: next, more: more && n > 0 }
  }
  /** The world goes on: the earth moves while he works, the water rises, and no grass comes where he goes. */
  tick(): void {
    const s = this.#s, now = this.#now, a = s.activity
    this.#earth.tick(now)
    if (a.kind === 'try' && a.then.earth) this.#due(a, false)
    else if (a.kind !== 'sleep') { const p = poseAt(s, now); this.#earth.tread(p.x, p.z, now) }
  }
  /** The stretch is over, or something ended it. */
  end(a: Extract<Activity, { kind: 'try' }>): void {
    const o = this.#due(a, true), b = this.#p.body
    if (!o) { this.#p.free(''); return }
    const E = this.#earth, { job } = o, done = job.did >= job.all || !o.more, out_ = job.how === 'lay' && !done && !(this.#p.have()[this.#key(job.kind!) ?? ''] ?? 0)
    const j = done ? E.put({ ...job, done: true }) : job
    this.#p.practised()
    b.proud(4 + (done ? 10 : 0))
    const made = done && j.name !== SMALL // to scratch the ground open is no work that he can be glad of again and again
    if (made) b.enjoy(`earth ${j.how}`, b.grown?.drives ? JOY.made : 15) // the same joy as from something that he built
    else if (b.grown?.drives) b.enjoy('', JOY.stretch, `earth ${j.id}`)
    const how = this.#like(j), pool = j.how === 'dam' && done ? E.pools.find(p => p.id === j.id) : undefined
    if (j.how === 'close' && done) E.drop(E.jobs.filter(o => o.id !== j.id && !E.pools.some(p => p.id === o.id) && o.how !== 'lay' && Math.hypot(o.x - j.x, o.z - j.z) + o.r < j.r).map(o => o.id).concat(j.id))
    if (j.how === 'close' && !done) this.#p.news('You stopped, and the hole is not full yet.')
    else if (j.name === SMALL && j.deep === THIN) this.#p.news(done ? 'The grass is off in the small round spot, and the earth is bare there.' : 'You stopped, and some grass is still on the small round spot.')
    else if (j.first && !done) { const [, from, to] = ENDS.exec(j.name)!; const one = stuff(this.#key(j.kind!)!).one; this.#p.news(`${out_ ? '' : 'You stopped. '}${!j.did ? `No ${one} lies between ${the(from!)} and ${the(to!)} yet.${out_ ? '' : ' You still have all that you wanted to lay.'}` : j.did === 1 ? `Only one ${one} lies there, where the path begins at ${the(from!)}.` : `The path begins at ${the(from!)} and reaches ${howFar(j.did / j.all)} ${the(to!)}.`}${out_ ? ` You have no more ${plainOf(this.#key(j.kind!)!)} here.` : ''}`) }
    else if (j.name !== SMALL) this.#p.news(done ? j.how === 'close' ? 'The ground is as it was before you dug here. Only the grass is gone.' : `The ${j.name} is done.${how && ` ${how}`}${j.how === 'dam' ? (pool ? ` No water comes through, and behind it the water ${pool.rise < 0.12 ? 'begins to rise' : 'stands higher than before'}.` : ' But the water still finds a way round it.') : ''}` : `You stopped, and the ${j.name} is ${farOf(j.did / j.all)}.${out_ ? ` You have no more ${plainOf(this.#key(j.kind!)!)} here.` : how && ` ${how}`}`)
    this.#p.free(j.first && !j.did ? '' : done ? j.how === 'close' ? 'Closed a hole in the ground' : j.how === 'lay' ? `Laid the ${j.name}` : j.how === 'hole' ? (j.name === SMALL ? 'Opened the ground a little' : 'Dug a hole') : `Made the ${j.name}` : `Worked on the ${j.name}`)
  }
  /** How deep or how high it is, as his body measures it. */
  #like(j: Job): string {
    const h = Math.abs(this.#earth.high(j.x, j.z)), as = h < 0.09 ? '' : h < 0.2 ? 'as your paw is long' : h < 0.42 ? 'as your arm is long' : h < 0.7 ? 'as your belly' : 'as your neck'
    return !as ? '' : j.how === 'hole' ? `It is as deep ${as}.`.replace('deep as your belly', 'deep as your belly is high').replace('deep as your neck', 'deep as your neck is high') : j.how === 'heap' || j.how === 'bank' ? `It is as high ${as}.` : ''
  }

  goOn(name: string, hours: number): string | undefined {
    const n = name.toLowerCase().replace(/^(the|my|a) /, ''), j = this.#earth.jobs.filter(j => !j.done && this.#far(j) < NEAR + Math.max(j.r, j.l) && (!n || this.#is(j, n))).sort((a, b) => b.at - a.at)[0]
    if (j) return this.#again(j) ?? this.#go(j, Math.min(4, Math.max(0.25, hours)), undefined, j.how === 'lay' ? 'spread' : j.how === 'flat' ? 'press' : 'dig')
    const done = n && this.#earth.jobs.find(j => this.#far(j) < NEAR + Math.max(j.r, j.l) && this.#is(j, n))
    return done ? `The ${done.name} is done.` : undefined
  }
  #is(j: Job, n: string) { return j.name.includes(n) || n.includes(j.name) || n.split(/\s+/).at(-1) === j.name.split(' ')[0] || (j.how === 'dam' && /\bdam\b/.test(n)) || (/^(digging|earth|ground)$/.test(n) && j.how !== 'lay') }
  /** Did he lay this stuff into the ground within his reach? */
  under(what: string): boolean { const { x, z } = this.#s; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = this.#earth.laid(x + a * 0.5, z + b * 0.5); if (k && this.#key(k) === what) return true } return false }
  /** Takes up what he laid. */
  takeUp(name: string): string | undefined {
    const s = this.#s, E = this.#earth, n = name.toLowerCase().replace(/^(the|my|a) /, ''), want = parse(n)?.what, got: Record<string, number> = {}, near: Pt[] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
    const lie = near.map(([a, b]) => E.laid(s.x + a, s.z + b)).find(k => k && (this.#key(k) === want || E.jobs.some(j => j.kind === k && this.#is(j, n) && this.#far(j) < NEAR + j.l)))
    if (!lie || E.areas.lost(s.x, s.z, 3)) return
    E.change(s.x, s.z, 1.6, this.#now, a => { const only = Object.fromEntries(Object.entries(a.laid).filter(([, k]) => k === lie)), o = lift({ ...a, laid: only }, s.x, s.z, 1.5, 12); Object.assign(got, o.got); if (!o.got[lie]) return a; const laid = { ...a.laid }; for (const k in only) if (!(k in o.area.laid)) delete laid[k]; return { ...a, laid } })
    const many = got[lie] ?? 0, key = this.#key(lie)
    if (!many || !key) return
    this.#p.lay(key, many)
    for (const j of E.jobs) if (j.how === 'lay' && j.kind === lie && this.#far(j) < NEAR + j.l) { const { done: _, ...rest } = j; E.put({ ...rest, did: Math.max(0, j.did - many) }) }
    this.#p.do('dig', many * PIECE_TAKES * 0.5, { event: `Took ${plainOf(key)} up from the ground` })
    this.#p.body.changed()
    return `You take the ${plainOf(key)} up from the ground. They lie beside you now, and where they were the earth is bare.`
  }

  /** The hole beside him that he dug: its middle, how wide it is and how deep it is now. For a lid: stores.ts. */
  hole(): { x: number; z: number; r: number; deep: number } | undefined { const j = this.#earth.jobs.filter(j => j.how === 'hole' && j.name !== SMALL && this.#far(j) < NEAR).sort((a, b) => this.#far(a) - this.#far(b))[0]; return j && { x: j.x, z: j.z, r: j.r, deep: -this.#earth.high(j.x, j.z) } }

  // ---- in words

  /** A name of his own for a piece of his work beside him. */
  spot(what: string): Pt | undefined { const n = what.toLowerCase().replace(/^(the|my|a) /, ''), j = this.#earth.jobs.filter(j => this.#is(j, n) && this.#far(j) < NEAR + Math.max(j.r, j.l)).sort((a, b) => this.#far(a) - this.#far(b))[0]; return j && [j.x, j.z] }
  /** Facts for his eyes, only of what is near. */
  tell(where: (x: number, z: number) => string): string[] {
    const s = this.#s, E = this.#earth, out: string[] = [], h = E.high(s.x, s.z), kind = E.laid(s.x, s.z), key = kind && this.#key(kind), own = (j: Job) => { const o = s.seen.own.find(o => Math.hypot(o.at[0] - j.x, o.at[1] - j.z) < Math.max(1.5, j.r)); return o ? `, "${o.name}"` : '' }
    if (key) out.push(`You stand on the ${plainOf(key)} that you laid.`)
    else if (h < -0.2) out.push('You stand in the ground that you dug out, lower than the grass round you.')
    else if (h > 0.2) out.push('You stand on earth that you heaped up, higher than the grass round you.')
    const jobs = E.jobs.filter(j => this.#far(j) < 9).sort((a, b) => this.#far(a) - this.#far(b)).slice(0, 4)
    if (jobs.length) out.push(`What you made in the ground here: ${jobs.map(j => { const bare = j.how !== 'lay' && openStill(Math.floor(this.#now / DAY) - E.day(j.x, j.z)); return `the ${j.name}${own(j)} (${where(j.x, j.z)}${j.done ? '' : j.first && j.did < 2 ? `, ${j.did ? 'only one piece' : 'nothing'} lies there yet` : `, ${farOf(j.did / j.all)}`}${bare !== false && bare < 0.5 ? ', and grass grows on it again' : ''})` }).join('; ')}.`)
    else if (!key && E.day(s.x, s.z) && openStill(Math.floor(this.#now / DAY) - E.day(s.x, s.z)) > 0.5) out.push('The ground is bare earth here, where you worked in it.')
    for (const p of E.pools) if (this.#far(p) < 12 && p.rise > 0) out.push(`Behind your wall of earth ${p.rise < 0.12 ? 'the water begins to rise' : p.rise < 0.26 ? 'the water stands higher than below it' : 'the water stands high, and it is still and dark'} (${where(p.x, p.z)}).`)
    return out
  }
}
