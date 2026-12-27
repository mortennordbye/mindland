/** He goes over the water: on a raft, in a boat, or in the water with his arms round a log. Where to, by which way, what the wind and the waves do, and how he comes back to dry land in every case. boat.ts has the things themselves, and world.ts asks here before each walk. */
import { stepOf } from '../shared/age.ts'
import { adrift, canWalk, deckOf, floatsAt, freeAt, FROZEN, goes, hangs, HOLDS_BAD, isBoat, isIsland, landing, nameOf, PARTS, ROUGH, Sea, spare, speed, type Afloat, type By, type Craft, type Drift, type Trip } from '../shared/boat.ts'
import { HOUR } from '../shared/clock.ts'
import { stuff } from '../shared/craft.ts'
import { findPath, isWet, nearestFree, type Pt } from '../shared/land.ts'
import { walkable } from '../shared/made.ts'
import { flowAt, windWay } from '../shared/play.ts'
import { isLight, mist, wind, yearAt } from '../shared/seasons.ts'
import { pathLength, poseAt, SPEED, STEP, type Activity, type State } from '../shared/state.ts'
import type { Boat } from './boat.ts'
import type { Body } from './making.ts'

type Walk = Extract<Activity, { kind: 'walk' }>
const PIECE = 22, FAR = 230, TO_IT = 90 // metres of the way over the water until he looks round again, how far a place can be from here so that he thinks of the water, and how far he goes to what carries him
const IN_WATER = -0.3 // metres from the top of the water to his feet, when he holds on to the wood
const AGAIN = 2 * HOUR // so long the water gives him after its first sign
const FAR_SHORE = 110 // metres over the water to a shore that he sees from here
const SMALLEST = 60 // square metres of water. In a pool there is nowhere to go

export class Sailing {
  #p: Boat
  #b: Body
  constructor(p: Boat, body: Body) { this.#p = p; this.#b = body }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  /** Ice lies on the still water. */
  iced(now: number): boolean { return yearAt(now, this.#s).snow > FROZEN }

  #sea: Sea | undefined
  /** The water round this point, with the ways that begin there. */
  sea(p: Pt): Sea { const had = this.#sea; return had && had.size && Math.hypot(had.from[0] - p[0], had.from[1] - p[1]) < 1.1 ? had : (this.#sea = new Sea(...p)) }

  // ---- where to

  /** Each walk of his asks here first. undefined: he walks as always. */
  way(to: Pt, name: string, face?: Pt): string | undefined {
    const s = this.#s, at = s.afloat, here: Pt = [s.x, s.z]
    if (at && !at.land) { const c = this.#craft(at); return this.#to(c, here, to, name, face) ?? `You found no way to ${name}.` }
    // Some steps to one side end at the water, as always. And who has just come over the water does not go back on it by himself.
    if ((!at && !this.#p.crafts.some(goes)) || this.#lands || name === 'another spot') return
    if (Math.hypot(to[0] - s.x, to[1] - s.z) < 1.5 || hangs(here, to, walkable(s.built))) return
    if (at) { const c = this.#craft(at); return this.#embark(c, to, name, face) ?? `You found no way to ${name}.` }
    const c = this.#p.near(TO_IT, goes)
    if (!c || Math.hypot(to[0] - s.x, to[1] - s.z) > FAR || canWalk(here, to, walkable(s.built))) return
    return this.#embark(c, to, name, face)
  }
  #lands = false
  /** His words for a place on the water or behind it. undefined: there is no such place here. */
  voyage(words: string, fishes = false): string | undefined {
    const s = this.#s, at = s.afloat, on = !!at && !at.land, c = at ? this.#craft(at) : this.#p.near(TO_IT, goes)
    if (!c) return
    const from = this.#p.at(c), sea = this.sea(from), t = words.toLowerCase(), g = walkable(s.built)
    if (sea.size < SMALLEST) return `The water here is small and narrow. The ${nameOf(c)} has no room to go anywhere.`
    if (/\bisland\b/.test(t)) { const to = this.#island(sea, [s.x, s.z]); return to ? this.#leave(c, to, 'the island') : on || at ? undefined : 'You look over the water. No land with water on all sides is here.' }
    if (/\b(ashore|back|home|to (the )?(shore|land|bank)|to land|return)\b/.test(t) && !/\b(other|far|opposite|across|along)\b/.test(t)) { if (!on && !at?.land) return; const to = this.#shore(c, sea) ?? at!.shore; return this.#leave(c, to, 'the shore') }
    if (/\balong\b/.test(t)) { const to = this.#along(sea, c); return to && this.#leave(c, to, 'a place further along the shore', true) }
    if (!fishes && /\b(across|over|other|far|opposite|another|cross)\b/.test(t)) { const to = this.#across(sea, g, [s.x, s.z]); if (to) return this.#leave(c, to, 'the other shore') }
    if (on && !fishes && !/\b(lake|water|out|middle|deep|open|further|on)\b/.test(t)) return
    if (on && fishes) return this.#p.fish()
    const to = this.#out(sea, [s.x, s.z])
    return to && this.#leave(c, to, 'the open water', true, fishes)
  }
  #leave(c: Craft, to: Pt, name: string, stays = false, fish = false) { const s = this.#s; return s.afloat && !s.afloat.land ? this.#to(c, [s.x, s.z], to, name, undefined, stays, fish) : this.#embark(c, to, name, undefined, stays, fish) }
  /** The far side: as far from here as the water goes, without a long way round. */
  #across(sea: Sea, g: ReturnType<typeof walkable>, me: Pt): Pt | undefined {
    const all: { at: Pt; d: number }[] = []
    for (const o of sea.all()) { const d = Math.hypot(o.at[0] - me[0], o.at[1] - me[1]); if (d > 6 && o.so < 1.5 * d + 4 && (!sea.has([o.at[0] + 1, o.at[1]]) || !sea.has([o.at[0] - 1, o.at[1]]) || !sea.has([o.at[0], o.at[1] + 1]) || !sea.has([o.at[0], o.at[1] - 1]))) all.push({ at: o.at, d }) }
    for (const o of all.sort((a, b) => b.d - a.d).slice(0, 400)) { const l = landing(o.at, g); if (l && !isIsland(l, g)) return l }
  }
  /** The nearest island in this water on which he does not stand. */
  #island(sea: Sea, me: Pt): Pt | undefined {
    const g = walkable(this.#s.built), done: Pt[] = [], big: Pt[] = []
    for (const o of [...sea.all()].filter(o => !sea.has([o.at[0] + 1, o.at[1]]) || !sea.has([o.at[0] - 1, o.at[1]]) || !sea.has([o.at[0], o.at[1] + 1]) || !sea.has([o.at[0], o.at[1] - 1])).sort((a, b) => a.so - b.so)) {
      const l = landing(o.at, g)
      if (!l || big.some(p => Math.hypot(p[0] - l[0], p[1] - l[1]) < 5) || done.some(p => Math.hypot(p[0] - l[0], p[1] - l[1]) < 3)) continue
      if (isIsland(l, g) && !hangs(me, l, g)) return l
      done.push(l); if (big.length < 400) big.push(l)
    }
  }
  /** Out where the shore is far on all sides, and not further than he needs for it. */
  #out(sea: Sea, me: Pt): Pt | undefined {
    let best: Pt | undefined, most = -Infinity
    for (const o of sea.all()) {
      if (o.so > 45 || (Math.round(o.at[0]) + Math.round(o.at[1])) % 2) continue
      let free = 0
      for (const r of [3, 6, 9, 12, 16]) { if ([0, 1, 2, 3, 4, 5, 6, 7].every(k => sea.has([o.at[0] + Math.sin(k * 0.785) * r, o.at[1] + Math.cos(k * 0.785) * r]))) free = r; else break }
      const v = free - 0.12 * o.so
      if (v > most && Math.hypot(o.at[0] - me[0], o.at[1] - me[1]) > 3) { most = v; best = o.at }
    }
    return best
  }
  #along(sea: Sea, c: Craft): Pt | undefined {
    const s = this.#s, [x, z] = this.#p.at(c)
    let best: Pt | undefined, most = -Infinity
    for (const o of sea.all()) { if (o.so < 16 || o.so > 34) continue; const edge = [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => !sea.has([o.at[0] + a!, o.at[1] + b!])) && [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => sea.has([o.at[0] + a!, o.at[1] + b!])), d = Math.hypot(o.at[0] - x, o.at[1] - z), v = (edge ? 10 : 0) + 6 * ((o.at[0] - x) * Math.sin(s.heading) + (o.at[1] - z) * Math.cos(s.heading)) / (d || 1); if (v > most) { most = v; best = o.at } }
    return best
  }
  /** The nearest land from which he can walk home. */
  #shore(c: Craft, sea = this.sea(this.#p.at(c))): Pt | undefined {
    const s = this.#s, g = walkable(s.built), set = s.afloat?.shore, no: Pt[] = []
    for (const o of [...sea.all()].filter(o => !sea.has([o.at[0] + 1, o.at[1]]) || !sea.has([o.at[0] - 1, o.at[1]]) || !sea.has([o.at[0], o.at[1] + 1]) || !sea.has([o.at[0], o.at[1] - 1])).sort((a, b) => a.so - b.so)) {
      const l = landing(o.at, g)
      if (!l || no.some(p => Math.hypot(p[0] - l[0], p[1] - l[1]) < 4)) continue
      if ((set && hangs(set, l, g)) || !isIsland(l, g)) return l
      no.push(l)
    }
  }
  /** Something about the other side, for one who stands at a large water. */
  over(s: State): string | undefined {
    if (mist(this.#now, s) > 0.3) return // the fog lies on the water
    if (this.#seen && Math.hypot(this.#seen.x - s.x, this.#seen.z - s.z) < 6) return this.#seen.says
    const me: Pt = [s.x, s.z], w = this.#p.water(), sea = w && this.sea(w), sees = (p?: Pt) => !!p && Math.hypot(p[0] - s.x, p[1] - s.z) < FAR_SHORE, says = !sea || sea.size < 250 ? undefined : sees(this.#island(sea, me)) ? 'Out in the water there is a small piece of land. The water goes round it on all sides.' : sees(this.#across(sea, walkable(s.built), me)) ? 'Behind the water you see another shore. In between, the water is dark, and you do not see the ground under it.' : undefined
    this.#seen = { x: s.x, z: s.z, ...(says && { says }) }
    return says
  }
  #seen: { x: number; z: number; says?: string } | undefined

  // ---- going

  /** What carries him. When nothing is there any more, a piece of dead wood lies at the shore: nobody stays on an island for ever. */
  #craft(at: Afloat): Craft { const s = this.#s, its = this.#p.byId(at.on), had = !at.land || (its && this.#reaches(its)) ? its : this.#p.near(30, c => goes(c) && this.#reaches(c)) ?? this.#p.near(30, c => this.#reaches(c)); if (had) { if (had.id !== at.on) at.on = had.id; return had } const w = this.#p.water([s.x, s.z], 40) ?? [s.x, s.z], c = this.#p.add({ kind: 'logs', n: 1, tied: 0, hold: 1, soak: 0.5, x: w[0], z: w[1], turn: 0, from: at.shore }); at.on = c.id; return c }
  /** Can he come to it from where he stands on the land? */
  #reaches(c: Craft): boolean { const s = this.#s, g = walkable(s.built), p = this.#p.at(c), stand = c.up ? freeAt(p, g) : landing(p, g); return !!stand && hangs([s.x, s.z], stand, g) }
  #by(c: Craft): By { return !goes(c) || (c.kind === 'logs' && c.hold < PARTS) || spare(c, this.#p.load(c, true)) < -3 ? 'log' : this.#p.mover(c).by }
  /** From the shore: he goes to it, and then over the water. */
  #embark(c: Craft, to: Pt, name: string, face?: Pt, stays = false, fish = false): string | undefined {
    const s = this.#s, g = walkable(s.built), now = this.#now, what = nameOf(c), island = !!s.afloat
    if (!island && this.iced(now)) { this.#b.face(this.#p.at(c)); return `Thin grey ice lies on the water, from shore to shore. The ${what} stands fast in it, and you stay on the land.` }
    const at = c.up ? this.#p.water([c.x, c.z], 5) ?? this.#p.water([c.x, c.z], 40) : this.#p.at(c), stand = at && (landing(at, g) ?? freeAt(at, g))
    if (!at || !stand) return
    if (this.sea(at).size < SMALLEST) return
    const path = findPath([s.x, s.z], stand, g), end = path.at(-1)!
    if (Math.hypot(end[0] - stand[0], end[1] - stand[1]) > 3) return Math.hypot(at[0] - s.x, at[1] - s.z) > 12 ? `Your ${what} lies on the water, and you cannot come to it on foot.` : undefined
    const by = this.#by(c), sea = this.sea(at)
    if (by === 'log') { to = this.#shore(c, sea) ?? to; name = 'the shore'; stays = fish = false } // in the cold water he goes the shortest way
    const route = this.#route(sea, to, stays, [s.x, s.z])
    if (!route) return
    if (by === 'log' && !island) return // ashore he does not go into the deep water for nothing
    const trip: Trip = { on: c.id, by, goal: to, name, ...(face && { face }), sea: route.sea, ...(route.land && { land: route.land }), ...(stays && { stays: true as const }), ...(fish && { fish: true as const }) }
    if (c.up) this.#p.change(c, { up: undefined, x: at[0], z: at[1] }); else this.#p.loosen(c)
    const left = this.#b.grown?.by('cart', p => p.let()) // no cart comes with him over the water
    if (pathLength(path) < 0.4) this.#board(trip)
    else { s.activity = { kind: 'walk', path, start: now, to: `the ${what}`, tempo: 1, trip }; this.#b.start(s.activity); this.#p.helm?.walks() }
    const w = wind(now, s)
    return `${left ? `${left} ` : ''}${by === 'log' ? 'You go into the water and lay your arms round the wood. It carries your head and your chest, and you push with your legs.' : `You push the ${what} away from the shore and ${c.kind === 'boat' ? 'sit down in it' : 'step on it'}. ${by === 'pole' ? 'The pole finds the ground under the water, and with each push you go on a little.' : by === 'paddle' ? 'You pull the paddle through the water, first on one side and then on the other.' : 'You lie down and pull the water back with your paws. It goes very slowly.'}`}${this.iced(now) ? ' The thin ice breaks in front of you, and it goes slowly.' : ''}${w > ROUGH && by !== 'log' ? ' High waves come from the side, and water jumps over the edge.' : ''} You are on the way to ${name}.`
  }
  /** From where he is on the water. */
  #to(c: Craft, from: Pt, to: Pt, name: string, face?: Pt, stays = false, fish = false): string | undefined {
    const a = this.#s.activity
    if (a.kind === 'walk' && a.trip) { const p = poseAt(this.#s, this.#now); Object.assign(this.#s, { x: p.x, z: p.z, heading: p.heading }); c = this.#p.change(c, { x: p.x, z: p.z, turn: p.heading }); from = [p.x, p.z] } // he turns round in the middle of a way
    if (this.#by(c) === 'log') { to = this.#shore(c) ?? to; name = 'the shore'; stays = fish = false }
    const route = this.#route(this.sea(from), to, stays || (isWet(...to) && floatsAt(...to)), from)
    if (!route) return
    const trip: Trip = { on: c.id, by: this.#by(c), goal: to, name, ...(face && { face }), sea: route.sea, ...(route.land && { land: route.land }), ...(!route.land && { stays: true as const }), ...(fish && { fish: true as const }) }
    if (!route.land && pathLength(route.sea) < 0.6) return `You are already at ${name}.`
    this.#go(trip)
    return `You ${trip.by === 'log' ? 'hold the wood and push with your legs' : trip.by === 'pole' ? 'push with the pole' : trip.by === 'paddle' ? 'pull the paddle through the water' : 'pull the water back with your paws'}, and the ${trip.by === 'log' ? 'wood' : nameOf(c)} goes on towards ${name}.`
  }
  /** Over the water, and out of it where the way on the land is short. */
  #route(sea: Sea, to: Pt, stays: boolean, me: Pt): { sea: Pt[]; land?: Pt } | undefined {
    if (!sea.size) return
    if (stays) { const p = sea.near(to); return p && { sea: sea.to(p) } }
    const s = this.#s, g = walkable(s.built), near = Math.hypot(to[0] - me[0], to[1] - me[1]) < FAR, own = s.afloat?.land ? me : undefined, edge: { at: Pt; v: number }[] = []
    for (const o of sea.all()) if (!sea.has([o.at[0] + 1, o.at[1]]) || !sea.has([o.at[0] - 1, o.at[1]]) || !sea.has([o.at[0], o.at[1] + 1]) || !sea.has([o.at[0], o.at[1] - 1])) edge.push({ at: o.at, v: o.so * 1.4 + 1.6 * Math.hypot(o.at[0] - to[0], o.at[1] - to[1]) })
    edge.sort((a, b) => a.v - b.v)
    const beside = own && hangs(own, to, g) ? undefined : sea.near(to, 2.7), step = beside && landing(beside, g)
    if (beside && step && hangs(step, to, g)) return { sea: sea.to(beside), land: step } // he wants to that very shore
    const no: Pt[] = []
    let second: { at: Pt; land: Pt } | undefined, looked = 0
    for (const o of edge) {
      if (no.some(p => Math.hypot(p[0] - o.at[0], p[1] - o.at[1]) < 3)) continue
      const l = landing(o.at, g)
      if (!l) continue
      if (++looked > 60) break
      if ((own && hangs(own, l, g)) || (near && !hangs(l, to, g))) { no.push(o.at); if (!second && !(own && hangs(own, l, g)) && !isIsland(l, g)) second = { at: o.at, land: l }; continue }
      return { sea: sea.to(o.at), land: l }
    }
    return second && { sea: sea.to(second.at), land: second.land }
  }

  /** He steps on it. From now on he is on the water, and his file says that he stands here. */
  #board(trip: Trip) {
    const s = this.#s, c = this.#p.byId(trip.on), h = this.#p.hands
    if (!c || !h) { s.activity = { kind: 'idle' }; return this.#b.changed() }
    const shore: Pt = s.afloat?.shore ?? this.#dry([s.x, s.z]), at = trip.sea![0]!
    const m = this.#p.mover(c)
    if (m.what && !s.carry[m.what] && !this.#p.heap(c)?.has[m.what]) this.#p.stow(c, m.what, 1) // it lay beside him on the shore
    this.#p.change(this.#p.byId(c.id)!, { up: undefined, moored: undefined, drift: undefined, left: undefined, from: shore, x: at[0], z: at[1] })
    s.afloat = { on: c.id, shore, deck: 0 }; s.x = at[0]; s.z = at[1]
    s.body.fear = Math.min(60, (s.body.fear ?? 0) + (this.#p.file.crossed ? 0 : 8))
    this.#go({ ...trip, by: this.#by(this.#p.byId(c.id)!) })
  }
  /** Dry land that hangs together with the rest of it. */
  #dry(p: Pt): Pt { const g = walkable(this.#s.built), c = nearestFree(...p, g); return !g.blocked(...p) || !c ? p : freeAt(p, g) ?? p }
  /** The next piece of the way over the water. */
  #go(trip: Trip) {
    const s = this.#s, now = this.#now, c = this.#p.byId(trip.on)!, all = trip.sea ?? [], first: Pt[] = [[s.x, s.z]]
    let left = PIECE, i = 1
    for (; i < all.length && left > 0; i++) { const a = first.at(-1)!, b = all[i]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > left + 4) { const k = left / d; first.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); left = 0; break } first.push(b); left -= d }
    const rest = [first.at(-1)!, ...all.slice(i)], end = first.at(-1)!, load = this.#p.load(c, true), w = wind(now, s), a = windWay(now), d = pathLength(first), along = d > 0.1 ? ((end[0] - s.x) * Math.sin(a) + (end[1] - s.z) * Math.cos(a)) / (Math.hypot(end[0] - s.x, end[1] - s.z) || 1) : 0
    const v = Math.max(0.05, speed(c, trip.by, load, w, along) * (this.iced(now) ? 0.4 : 1) * (s.body.sick || stepOf(s) !== 'well' ? 0.7 : 1))
    if (trip.by === 'log') this.#p.wets(1, s.afloat!.deck === IN_WATER ? 0 : 12, s.afloat!.deck === IN_WATER ? 0 : 10) // he is in the water himself
    s.afloat = { ...s.afloat!, deck: trip.by === 'log' ? IN_WATER : deckOf(c, load), ...(c.kind === 'logs' && c.n > 2 && { wide: true as const }), drift: undefined }
    if (s.afloat.drift === undefined) delete s.afloat.drift
    this.#b.start({ kind: 'walk', path: d > 0.01 ? first : [first[0]!, [first[0]![0] + 0.001, first[0]![1]]], start: now, to: trip.name, tempo: v / SPEED, trip: { ...trip, sea: rest } } as Walk)
  }
  /** A walk with a voyage in it is over. true: this file goes on with it. */
  arrives(a: Walk): boolean {
    const s = this.#s, trip = a.trip
    if (!trip) return false
    const p = poseAt(s, Infinity), c = this.#p.byId(trip.on)
    if (!s.afloat || s.afloat.land) { Object.assign(s, { x: p.x, z: p.z, heading: p.heading, activity: { kind: 'idle' } }); if (!c || this.#p.far(c) > 5) { this.#b.changed(`Walked to ${a.to}`); return true } this.#board(trip); return true }
    Object.assign(s, { x: p.x, z: p.z, heading: p.heading, activity: { kind: 'idle' } })
    if (!c) { this.#ashore(this.#craft(s.afloat), s.afloat.shore, trip); return true }
    this.#p.change(c, { x: p.x, z: p.z, turn: p.heading, hold: c.kind === 'boat' || trip.by === 'log' ? c.hold : Math.max(0, c.hold - pathLength(a.path) * 0.0007 * (c.beams ? 0.6 : 1) * (1 + 6 * Math.max(0, wind(this.#now, s) - 0.5))) })
    const says = trip.by === 'log' ? undefined : this.#danger(this.#p.byId(c.id)!)
    if (says === 'falls') { this.#falls(this.#p.byId(c.id)!); return true }
    if (says) { this.#b.changed(`Stopped on the water on the way to ${trip.name}`); this.#p.helm?.strange(says); return true }
    if (pathLength(trip.sea ?? []) > 0.5) { this.#go(trip); return true }
    if (trip.land) { this.#ashore(c, trip.land, trip); return true }
    this.#p.set({ ...this.#p.file, crossed: this.#now })
    this.#b.enjoy('the open water', 25); this.#b.changed(`Went out on the water with the ${nameOf(c)}`)
    if (trip.fish) this.#p.fish()
    return true
  }

  // ---- danger

  /** What he sees before it is serious. The second time in a short while it can come to an end: "falls". */
  #danger(c: Craft): string | undefined {
    const s = this.#s, now = this.#now, w = wind(now, s), free = spare(c, this.#p.load(c, true)), waves = w > ROUGH + (isBoat(c) ? 0.12 : 0), loose = c.kind === 'logs' && c.hold < HOLDS_BAD, warned = this.#p.file.warned !== undefined && now - this.#p.file.warned < AGAIN && now >= this.#p.file.warned
    if (!waves && !loose && free >= 0) return
    if (warned) return this.#p.luck('waves') < (waves ? 0.22 : 0) + (loose ? (c.hold < PARTS ? 0.6 : 0.12) : 0) + (free < 0 ? Math.min(0.5, -free * 0.08) : 0) ? 'falls' : undefined
    this.#p.set({ ...this.#p.file, warned: now })
    return waves ? `A wave runs over the ${nameOf(c)} and round your feet. The wind makes the next ones higher.` : loose ? 'A rope hangs in the water. Between two logs there is a gap, and it gets wider and closes again with each wave.' : `Water comes over the ${c.kind === 'boat' ? 'edge of the boat' : 'logs'} and runs round your feet.`
  }
  /** He is in the water. The wood floats, he holds on to it, and it brings him to the nearest shore. */
  #falls(c: Craft) {
    const s = this.#s, parts = c.kind === 'logs' && c.hold < HOLDS_BAD
    this.#p.wets(1, 18, 30); s.afloat!.deck = IN_WATER
    const sinks = (k: string) => !(stuff(k).burns || stuff(k).food), h = this.#p.heap(c), lost = !!h && Object.keys(h.has).some(sinks)
    if (h) { s.heaps = s.heaps.flatMap(o => { if (o.id !== h.id) return [o]; const has = Object.fromEntries(Object.entries(o.has).filter(([k]) => !sinks(k))); return Object.keys(has).length ? [{ ...o, has }] : [] }) }
    c = this.#p.change(c, parts ? { tied: 0, hold: 1 } : { hold: Math.max(0, c.hold - 0.2) })
    const to = this.#shore(c) ?? s.afloat!.shore, route = this.#route(this.sea([s.x, s.z]), to, false, [s.x, s.z]) ?? { sea: [[s.x, s.z] as Pt], land: s.afloat!.shore }
    s.news = [...s.news, `${parts ? 'The last ropes let go, and the logs went apart under your feet.' : c.kind === 'boat' ? 'A wave came over the side, and the boat rolled over.' : 'A wave took your feet away.'} You fell into the water. It was ${yearAt(this.#now, s).snow > 0.2 ? 'so cold that you could not breathe' : 'cold and dark'}. You got your arms round the wood, and it held you up.${lost ? ' What was heavy went down.' : ''}`].slice(-6)
    const pet = this.#b.grown?.by('pets', p => p.swims(to))
    if (pet) s.news = [...s.news, `${pet.charAt(0).toUpperCase()}${pet.slice(1)} swims to the shore with its head high.`]
    this.#go({ on: c.id, by: 'log', goal: to, name: 'the shore', sea: route.sea, ...(route.land && { land: route.land }) })
    this.#b.changed('Fell into the water')
  }

  // ---- dry land

  /** He steps out, and it stays at the shore. */
  #ashore(c: Craft, to: Pt, trip?: Trip) {
    const s = this.#s, g = walkable(s.built), was = s.afloat!, l = freeAt(to, g) ?? was.shore, wet = trip?.by === 'log', all = canWalk(l, was.shore, g), isle = !all && isIsland(l, g), at = this.#p.at(c)
    const goods = this.#p.unload(c, [l[0] + 0.4, l[1] + 0.3])
    Object.assign(s, { x: l[0], z: l[1], activity: { kind: 'idle' } })
    c = this.#p.byId(c.id)!
    if (all) { delete s.afloat; this.#p.change(c, { x: at[0], z: at[1], from: undefined, drift: undefined, left: at }) } else { s.afloat = { on: c.id, shore: was.shore, deck: 0, land: true, ...(isle && { isle: true as const }) }; this.#p.change(c, { x: at[0], z: at[1], drift: undefined, up: true }) }
    const first = !this.#p.file.crossed, name = trip?.name ?? 'the shore'
    this.#p.set({ ...this.#p.file, crossed: this.#now, ...(!wet && { warned: undefined }) }); this.#b.proud(first ? 25 : 4); this.#b.enjoy(isle ? 'the island' : 'the way over the water', 25)
    if (!wet) s.body.fear = Math.max(0, (s.body.fear ?? 0) - 8)
    s.news = [...s.news, `${wet ? 'Your feet found the ground, and you came out of the water. Your fur is wet through, and you shake.' : all ? `The ${nameOf(c)} touched the ground, and you stepped on the shore. It lies there at the edge of the water.` : `The ${nameOf(c)} touched the ground, and you stepped on the ${isle ? 'island' : 'shore'}. You pulled it up out of the water.`}${goods ? ' What lay on it lies beside you.' : ''}`].slice(-6)
    this.#b.changed(wet ? 'Came out of the water' : `Went over the water to ${name === 'another spot' ? 'another shore' : name}`)
    if (trip && !trip.stays && !wet && Math.hypot(trip.goal[0] - s.x, trip.goal[1] - s.z) > 1.5) { this.#lands = true; try { this.#p.helm?.walk(trip.goal, trip.name, trip.face) } finally { this.#lands = false } }
    else if (trip?.face) this.#b.face(trip.face)
  }
  /** At once back on the dry land from which he set out: his life ends, the program was off for long, or he falls asleep. It lies there beside him. */
  home(near = false): boolean {
    const s = this.#s, was = s.afloat
    if (!was) return false
    const c = this.#p.byId(was.on), by = near && !was.land && c ? this.#shore(c) : undefined, to = by && canWalk(by, was.shore, walkable(s.built)) ? by : was.shore, [x, z] = freeAt(to, walkable(s.built)) ?? to
    if (c) { if (!was.land) this.#p.unload(c, [x + 0.4, z + 0.3]); this.#p.beside(this.#p.byId(c.id)!, [x, z]) }
    delete s.afloat
    Object.assign(s, { x, z, ...(s.activity.kind === 'walk' || s.activity.kind === 'try' ? { activity: { kind: 'idle' as const } } : {}) })
    return true
  }

  // ---- wind

  /** Where the wind and the stream push it until the next pulse. much: 1 for one with nobody on it. */
  blown(p: Pt, now: number, much: number): Drift | undefined {
    const s = this.#s, w = wind(now, s), a = windWay(now), f = flowAt(...p), v = this.iced(now) ? 0 : much * 0.14 * Math.max(0, w - 0.42), vx = v * Math.sin(a) + (f ? f.way[0] * f.fast * 0.25 : 0), vz = v * Math.cos(a) + (f ? f.way[1] * f.fast * 0.25 : 0), fast = Math.hypot(vx, vz)
    if (fast < 0.004) return
    let t = 0
    for (; t < (STEP * 1.1) / 1000; t += 0.5 / fast) if (!floatsAt(p[0] + vx * (t + 0.5 / fast), p[1] + vz * (t + 0.5 / fast))) break
    return t > 0 ? { vx, vz, from: now, until: now + t * 1000 } : undefined
  }
  pulse(s: State, now: number) {
    const at = s.afloat, c = at && this.#p.byId(at.on)
    if (at?.land && s.activity.kind !== 'walk' && !(c && (c.up || this.#reaches(c)))) this.#craft(at) // what brought him here is gone, and another piece of wood lies at the shore
    if (!at || at.land || !c) return
    const sails = s.activity.kind === 'walk', [x, z] = sails ? [s.x, s.z] : adrift({ x: s.x, z: s.z, ...(at.drift && { drift: at.drift }) }, now)
    if (!sails && floatsAt(x, z)) { s.x = x; s.z = z }
    // What he laid down here lies on the wood, and goes with it.
    const near = s.heaps.filter(h => h.id !== c.load && !h.in && Math.hypot(h.x - s.x, h.z - s.z) < 1.5 && floatsAt(h.x, h.z)), had = this.#p.heap(c)
    if (near.length) {
      const has = { ...had?.has }; for (const h of near) for (const [k, b] of Object.entries(h.has)) has[k] = { n: (has[k]?.n ?? 0) + b.n, old: Math.max(has[k]?.old ?? 0, b.old), wet: Math.max(has[k]?.wet ?? 0, b.wet) }
      const id = had?.id ?? near[0]!.id; s.heaps = [...s.heaps.filter(h => h.id !== id && !near.includes(h)), { id, x: s.x, z: s.z, in: c.id, has }]; this.#p.change(c, { load: id })
    } else if (had && (had.x !== s.x || had.z !== s.z)) s.heaps = s.heaps.map(h => (h.id === had.id ? { ...h, x: s.x, z: s.z } : h))
    if (sails) return
    const o = this.#p.byId(c.id)!, held = this.#p.mover(o).by === 'pole' && wind(now, s) < 0.6, drift = s.waits || held ? undefined : this.blown([s.x, s.z], now, 0.6) // the pole stands in the ground and holds it
    const { drift: _, ...rest } = at
    s.afloat = { ...rest, deck: deckOf(o, this.#p.load(o, true)), ...(drift && { drift }) }
  }

  /** What he sees and feels out there. */
  tell(s: State, now: number, say: (key: string, text: string, weight: number, again?: number) => void) {
    const c = this.#p.byId(s.afloat!.on), w = wind(now, s), what = c && nameOf(c)
    if (!c || !what) return
    const load = this.#p.load(c, true), by = this.#p.mover(c).by, light = isLight(now, s)
    if (w > ROUGH) say('out waves', `High waves come, and water runs over the ${c.kind === 'boat' ? 'side of the boat' : 'logs'}.`, 0.9, 3)
    else if (spare(c, load) < 0) say('out deep', `Water comes over the ${c.kind === 'boat' ? 'side of the boat' : 'logs'} and runs round your feet.`, 0.85, 3)
    if (c.kind === 'logs' && c.hold < HOLDS_BAD) say('out loose', 'A rope hangs loose, and a gap opens and closes between two logs.', 0.8, 4)
    say('out', `You are on the ${what}, and there is deep water on all sides.`, 0.75, 3)
    if (this.iced(now)) say('out ice', `Thin grey ice lies on the water round the ${what}. It breaks where you push on it.`, 0.7, 12)
    if (s.afloat!.drift) say('out drift', `Nobody moves the ${what}, and still the shore goes by slowly. The wind pushes it.`, 0.6, 12)
    if (by === 'paws') say('out paws', `Your paws move the ${what} only a little.${light ? ' Through the clear water you see the ground, not far down.' : ''}`, 0.5)
    else if (by === 'pole' && w < 0.6 && s.activity.kind !== 'walk') say('out pole', `The pole stands in the ground under the water, and the ${what} stays where it is.`, 0.4)
    if (light && !this.iced(now)) say('out fish', 'Down in the deep water large fish stand still. They are longer than the ones at the shore.', 0.55, 48)
    if (light && w < 0.35) say('out calm', 'It is quiet here. No leaf moves, and the sky lies on the water.', 0.4, 48)
  }
}
