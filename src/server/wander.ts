import { blocked, canReach, findPath, treesNear, waterNear, type Pt } from '../shared/land.ts'
import { dayNumber, HOUR, hourOf } from '../shared/clock.ts'
import { stuff, type Action, type FormName, type Have } from '../shared/craft.ts'
import { design, homesOf, inPot, outOf, partOf, quality, roofed, siteFor, walkable, type Built, type Home } from '../shared/made.ts'
import { awakeHours, LOW, needs, type Stroke, wideAwake } from '../shared/state.ts'
import { grubsNear, sourcesNear } from '../shared/nature.ts'
import { knownPlaces, knownSources, knownWater, standAt } from '../shared/seen.ts'
import { rainAt, yearAt, yearDay } from '../shared/seasons.ts'
import type { World } from './world.ts'

/** Points all over the land, 13 m apart, from where he looks round. */
const SQUARE = 13, RINGS = 5, MOST_RINGS = 11 // he looks at the land in squares of this size, so many round his base, and later further out

/** What a step was for: his body, his work, or nothing that he needs. */
export type For = 'body' | 'work' | 'free'
/** One thing that he wants to be there, what it takes, and what he does with it. The first one of a list that he can find is used. */
type Plan = { there: boolean; takes: [string[], number][]; act: Action; things: () => string[]; idea: string; where?: string; at?: Pt }

/** The words for a kind. New matter has a key that is no word, and his paws only know words. */
const said = (k: string) => (k.startsWith('~') ? stuff(k).many : k)
/** Simple good sense, for a life without a mind: water, food, warmth, a roof, a fire, tools, a house, and stores for the winter. Nothing here is ever told to a mind. */
export class Sense {
  #w: World
  #chance: () => number
  #base: Pt | undefined // where his things lie, in front of his shelter
  #old: Pt | undefined // where they lay before he had a roof for them
  #look = 0 // the direction of the shelter from there. The house comes on the other side
  #tried = 0
  #pool: Pt | undefined // where his traps lie
  #in = false // his things lie inside
  #calm = new Map<string, number>() // what did not work, and until when he leaves it

  constructor(world: World, chance: () => number = Math.random) { this.#w = world; this.#chance = chance }

  get #s() { return this.#w.state }
  get #t() { return this.#w.making.tries }
  #pick<T>(a: T[]): T { return a[Math.floor(this.#chance() * a.length)]! }
  #far(p: Pt) { return Math.hypot(p[0] - this.#s.x, p[1] - this.#s.z) }
  #home(kind: Home['kind']) { return homesOf(this.#s.built).find(h => h.kind === kind) }
  /** Goes there. True when he is there already. */
  #to(p: Pt, near = 0.6): boolean {
    if (this.#far(p) <= near) return true
    this.#w.goTo(p)
    return this.#s.activity.kind === 'idle' // there is no way that is nearer
  }
  /** What lies at his base and in his paws. */
  #all(): Have {
    const out: Have = {}
    for (const g of [this.#s.carry, ...this.#s.heaps.filter(h => this.#base && Math.hypot(h.x - this.#base[0], h.z - this.#base[1]) < 3).map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n
    return out
  }

  /** One step. Afterwards his body is busy, or it is free again at once. */
  step(): For {
    const w = this.#w, s = this.#s, now = w.now(), n = needs(s, now), h = hourOf(now), t = this.#t, shelter = this.#home('shelter'), house = this.#home('house')
    if (!this.#base) this.#settle(house ?? shelter)
    if (house && !this.#in && roofed(house) && house.parts.filter(p => p.what === 'wall' && p.left <= 0).length > 2) { this.#in = true; this.#old = this.#base; this.#base = outOf(house, 0.5, 0.5); this.#look = house.turn + Math.PI }
    const roof = house && partOf(house, 'roof', 'left')?.left === 0 && partOf(house, 'roof', 'right')?.left === 0 ? outOf(house, -0.5, 0.4) : shelter && outOf(shelter, 0, 0.05), fire = s.fires.filter(f => f.until > now).sort((a, b) => this.#far([a.x, a.z]) - this.#far([b.x, b.z]))[0]
    const bed = s.built.filter(b => (b.what === 'bed' || b.what === 'bed of leaves') && b.left <= 0 && !b.held).sort((a, b) => quality(b) - quality(a))[0]
    if (s.holding) { w.putDown(); return 'free' }
    if (n.water < 45 || (n.water < 80 && waterNear(s.x, s.z, 1.2))) { if (waterNear(s.x, s.z, 1.2)) w.drink(); else this.#toWater(); return 'body' }
    // The cold kills faster than hunger, so then the fire comes first.
    if (n.warm < 20 && n.food > 0 && this.#warm(n.warm, fire, roof)) return 'body'
    if (n.food < 50 && this.#eat(n.food)) return 'body'
    if (n.toilet < LOW) { w.relieve(); return 'body' }
    const night = (h >= 21 || h < 4) && awakeHours(s, now) > 9
    if ((night || n.sleep < LOW) && !wideAwake(s, now)) {
      const place: Pt | undefined = bed ? [bed.x, bed.z] : roof
      // Wood on the fire first, when the night is cold and the fire is near his bed.
      if (place && fire && fire.until - now < 7 * HOUR && Math.hypot(fire.x - place[0], fire.z - place[1]) < 4 && !this.#off('night wood') && this.#wood() && this.#feed(fire, 'night wood')) return 'body'
      if (!place || this.#to(place, 1)) w.sleep()
      return 'body'
    }
    if (this.#warm(n.warm, fire, roof)) return 'body'
    if (n.clean < LOW) { if (waterNear(s.x, s.z, 1.2)) w.wash(); else this.#toWater(); return 'body' }
    if (s.body.sick && n.health < 60 && roof) { if (this.#to(roof, 0.8)) w.rest(90); return 'body' }
    if (n.calm < LOW) { if (!roof || this.#to(roof, 1)) w.rest(40); return 'body' }
    if (rainAt(now, s) > 0.4 && roof && n.warm < 60) { if (this.#to(roof, 0.8)) w.rest(30); return 'body' }
    // In the morning he works, and later the day is his own.
    const early = dayNumber(s.born, now) <= 6, y = yearDay(now, s), hours = early ? 13 : y > 22 && y < 38 ? 10 : 7
    if (h - 6.5 < hours && this.#work()) return 'work'
    return this.#free()
  }

  /** Looks for flat, free ground for a shelter and a house, not far from here. */
  #settle(home?: Home) {
    if (home) { this.#base = outOf(home, 0, home.kind === 'shelter' ? 1.5 : 3.2); this.#look = home.turn + (home.kind === 'shelter' ? Math.PI : 0); return }
    const s = this.#s, land = walkable(s.built), goals = sourcesNear([s.x, s.z], 20).map(o => o.at)
    for (let i = 0; i < 400; i++) {
      const r = 2 + i / 40, a = this.#chance() * 6.283, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, look = this.#chance() * 6.283
      if (land.blocked(x, z)) continue
      const end = findPath([s.x, s.z], [x, z], land).at(-1)!
      if (Math.hypot(end[0] - x, end[1] - z) > 0.2) continue
      if (typeof siteFor('shelter', s.built, { x, z, heading: look }, goals) !== 'string' && typeof siteFor('house', s.built, { x, z, heading: look + Math.PI }, goals) !== 'string') { this.#base = [x, z]; this.#look = look; return }
    }
    this.#base = [s.x, s.z]
  }
  /** Is there room for a house where his things lie? If not, he finds a better spot near them, and takes them there. */
  #ground(): boolean {
    const s = this.#s, land = walkable(s.built), from = this.#base!, goals = sourcesNear(from, 20).map(o => o.at), fits = (x: number, z: number, look: number) => typeof siteFor('house', s.built, { x, z, heading: look + Math.PI }, goals) !== 'string'
    if (fits(...from, this.#look)) return true
    for (let i = 0; i < 300; i++) {
      const r = 1.5 + i / 40, a = this.#chance() * 6.283, x = from[0] + Math.cos(a) * r, z = from[1] + Math.sin(a) * r, look = this.#chance() * 6.283
      if (land.blocked(x, z) || !fits(x, z, look)) continue
      const end = findPath(from, [x, z], land).at(-1)!
      if (Math.hypot(end[0] - x, end[1] - z) > 0.2) continue
      this.#old = from; this.#base = [x, z]; this.#look = look
      return true
    }
    return false
  }
  #face(to: number) { this.#w.turn(((this.#s.heading - to) * 180) / Math.PI) }

  #spring: Pt | undefined // the last water that he found
  /** The nearest water: near him, or else a lake or a river that he has seen. */
  #water(): Pt | undefined {
    const s = this.#s, land = walkable(s.built)
    for (let r = 2; r < 16; r += 1.5) for (let i = 0; i < 16; i++) { const p: Pt = [s.x + Math.cos(i * 0.393) * r, s.z + Math.sin(i * 0.393) * r]; if (!land.blocked(...p) && waterNear(...p, 1) && Math.hypot(...findPath([s.x, s.z], p, land).at(-1)!.map((v, k) => v - p[k]!) as [number, number]) < 0.3) return this.#spring = p }
    if (this.#spring && this.#off(`water ${this.#spring}`)) this.#spring = undefined
    let at: Pt | undefined
    for (const known of knownWater(s)) { const p = standAt(s, known); if (!this.#off(`water ${p}`)) { at = p; break } }
    return at && this.#spring ? (this.#far(at) < this.#far(this.#spring) ? at : this.#spring) : at ?? this.#spring
  }
  /** To the nearest water. When there is no way to it, he leaves it for some hours and tries another one, or looks for new water. */
  #toWater() {
    const at = this.#water()
    if (!at) this.#explore()
    else if (this.#to(at) && !waterNear(this.#s.x, this.#s.z, 1.2)) this.#leave(`water ${at}`, 6)
  }
  /** More water, some steps along the bank. */
  #beside(from: Pt): Pt | undefined {
    const s = this.#s, land = walkable(s.built)
    for (let r = 3.5; r < 12; r += 0.8) for (let i = 0; i < 16; i++) { const p: Pt = [from[0] + Math.cos(i * 0.393) * r, from[1] + Math.sin(i * 0.393) * r]; if (!land.blocked(...p) && waterNear(...p, 1) && Math.hypot(...findPath([s.x, s.z], p, land).at(-1)!.map((v, k) => v - p[k]!) as [number, number]) < 0.3) return p }
  }
  #off(what: string) { return (this.#calm.get(what) ?? 0) > this.#w.now() }
  #leave(what: string, hours: number) { this.#calm.set(what, this.#w.now() + hours * HOUR) }

  // ---- the land that he has not seen

  #been = new Set<string>()
  #rings = RINGS
  /** Goes to the nearest part of the land where he has not been. When he has seen all that is near, he looks further out. False when it is late. */
  #explore(): boolean {
    const s = this.#s, now = this.#w.now()
    const i = Math.round(s.x / SQUARE), j = Math.round(s.z / SQUARE)
    if (this.#far([i * SQUARE, j * SQUARE]) < 6) this.#been.add(`${i},${j}`)
    if (this.#off('explore') || hourOf(now) > 17 || rainAt(now, s) > 0.3) return false
    const [bi, bj] = (this.#base ?? [s.x, s.z]).map(v => Math.round(v / SQUARE)) as Pt, all: [string, Pt][] = []
    for (let i = bi - this.#rings; i <= bi + this.#rings; i++) for (let j = bj - this.#rings; j <= bj + this.#rings; j++) if (!this.#been.has(`${i},${j}`) && !blocked(i * SQUARE, j * SQUARE)) all.push([`${i},${j}`, [i * SQUARE, j * SQUARE]])
    const can = canReach([s.x, s.z], walkable(s.built)), next = all.filter(a => can(a[1])).sort((a, b) => this.#far(a[1]) - this.#far(b[1]))[0]
    if (!next && this.#rings < MOST_RINGS) { this.#rings += 2; return this.#explore() }
    if (!next) { this.#leave('explore', 72); return false }
    if (this.#to(next[1], 2)) { this.#been.add(next[0]); this.#w.rest(2) }
    return true
  }

  /** To a fire, or he makes one, or he goes under his roof. */
  #warm(warm: number, fire: { x: number; z: number } | undefined, roof: Pt | undefined | false): boolean {
    const s = this.#s, now = this.#w.now()
    if (warm >= 38 && !(s.body.wet > 0.5 && warm < 65)) return false
    if (fire) { if (this.#to([fire.x, fire.z], 1.45)) this.#w.rest(40); return true }
    const all = this.#all()
    if (this.#base && !this.#off('warm') && this.#wood() && (this.#in || rainAt(now, s) < 0.15)) { if (!this.#fine(all) && this.#tinder()) return true; if (this.#to(this.#base, 0.45)) this.#light('warm'); return true }
    if (roof && warm < 25) { if (this.#to(roof, 0.8)) this.#w.rest(60); return true }
    return false
  }

  // ---- food

  #eat(level: number): boolean {
    const s = this.#s, have = this.#t.have(), all = this.#all(), good = (k: string) => !!stuff(k).food && k !== 'seeds' && k !== 'herbs' && (!stuff(k).risk || level < 12 || k === 'roots'), pot = inPot(s.pot, this.#w.now())
    if (pot && pot.x !== undefined && this.#far([pot.x, pot.z!]) < 12) { if (this.#to([pot.x, pot.z!], 1.6)) this.#w.eat(); return true }
    const now = this.#w.now(), fire = s.fires.find(f => f.until > now && this.#far([f.x, f.z]) < (level > 15 ? 30 : 2)), raw = ['roots', 'fish', 'mushrooms'].find(k => have[k] && (s.carry[k] || (fire && this.#far([fire.x, fire.z]) < 2)))
    if (fire && raw && !this.#off('cook')) { if (!this.#to([fire.x, fire.z], 1.45)) return true; this.#leave('cook', 0.3); this.#t.attempt({ action: 'cook', things: [raw], on: 'fire' }); return this.#busy() }
    // What does not keep is eaten first.
    const mine = Object.keys(have).filter(good).sort((a, b) => (stuff(a).keeps ?? 1e4) - (stuff(b).keeps ?? 1e4))[0]
    if (mine) { this.#w.eat(said(mine)); return this.#busy() }
    const grows = ['fruit', 'berries', 'nuts', 'roots', ...(level < 25 ? ['mushrooms'] : [])].flatMap(k => { const at = this.#source(k); return at ? [{ k, at, d: this.#far(at) + (k === 'roots' ? 8 : 0) }] : [] }).sort((a, b) => a.d - b.d)[0]
    const winter = yearAt(now, s).snow > 0.4 || !grows
    if (winter && this.#base && Object.keys(all).some(good) && this.#to(this.#base, 1.2)) { const k = Object.keys(this.#t.have()).find(good); if (k) this.#w.eat(said(k)); return this.#busy() }
    if (winter && this.#base && Object.keys(all).some(good)) return true
    if (grows) { if (this.#to(grows.at, 0.9)) { this.#w.eat(grows.k); return this.#busy() } return true }
    // Wet ground and old wood: he opens it once at each spot in a day.
    const dig = `dig ${Math.round(s.x / 3)},${Math.round(s.z / 3)}`, grubs = level < 40 && yearAt(now, s).snow < 0.1 && !this.#off(dig) ? grubsNear([s.x, s.z], s.taken, now, s) : undefined
    if (grubs && ('left' in grubs || grubs.wet || grubs.wood)) { this.#leave(dig, 24); this.#t.attempt({ action: 'dig', things: [], idea: 'grubs' }); return this.#busy() }
    const fish = this.#source('fish')
    if (fish && level < 40) { if (all.spear && !s.carry.spear && this.#base && this.#far(this.#base) < 30) { if (this.#to(this.#base, 0.8)) this.#t.gather('spear'); return true } if (this.#to(fish, 1)) { this.#t.gather('fish'); return this.#busy() } return true }
    if (this.#explore()) return true
    // Where there was food before, there may be some again.
    const again = level < 40 && this.#reach(knownSources(s)).filter(o => ['fish', 'fruit', 'roots', 'nuts', 'berries'].includes(o.what) && !this.#off(`again ${o.id}`)).sort((a, b) => this.#far(a.at) - this.#far(b.at) + (a.what === 'fish' ? -20 : 0) - (b.what === 'fish' ? -20 : 0))[0]
    if (!again) return false
    if (this.#to(again.at, 1)) { this.#leave(`again ${again.id}`, 12); this.#w.rest(1) }
    return true
  }
  /** Only what he can walk to from here. */
  #reach<T extends { at: Pt }>(all: T[]): T[] { if (!all.length) return all; const can = canReach([this.#s.x, this.#s.z], walkable(this.#s.built)); return all.filter(o => can(o.at)) }
  #source(what: string): Pt | undefined { const at = this.#t.source(what); return at && this.#reach([{ at }])[0]?.at }
  #busy() { return this.#s.activity.kind !== 'idle' }

  // ---- fire

  #fine(have: Have) { return ['grass', 'bark', 'leaves', 'resin'].find(k => have[k]) }
  #tinder(n = 4) { const k = ['grass', 'bark', 'leaves'].find(k => this.#source(k)); return !!k && this.#fetch(k, n) }
  #wood() { const have = this.#all(); return (have.stick ?? 0) >= 4 || (have.pole ?? 0) >= 2 || (have.log ?? 0) >= 1 }
  #feed(f: { x: number; z: number }, name: string): boolean {
    if (!this.#base || !this.#to(this.#base, 0.9)) return this.#busy()
    const have = this.#t.have(), what = have.log ? '1 log' : (have.stick ?? 0) >= 4 ? `${Math.min(12, have.stick!)} sticks` : (have.pole ?? 0) >= 2 ? '2 poles' : ''
    this.#leave(name, 1.5)
    if (!what || this.#far([f.x, f.z]) > 2) return false
    this.#t.attempt({ action: 'burn', things: [what], on: 'the fire' })
    return this.#busy()
  }
  #light(name: string) {
    this.#face(this.#look + 1.57)
    const have = this.#t.have(), fine = this.#fine(have), stones = (have.flint ?? 0) >= 2 ? ['2 flint'] : have.flint && have.stone ? ['1 flint', '1 stone'] : []
    const wood = have.log ? '1 log' : (have.pole ?? 0) >= 2 ? `${Math.min(3, have.pole!)} poles` : `${Math.min(10, have.stick ?? 0)} sticks`
    if (/^[0-3] sticks/.test(wood) || (!stones.length && wood === '1 log')) return this.#leave(name, 3)
    this.#t.attempt({ action: stones.length ? 'hit' : 'rub', things: [...stones, ...(fine ? [`1 ${fine}`] : []), wood], idea: 'fire' })
    if (++this.#tried % 6 === 0) this.#leave(name, 3)
  }

  // ---- work

  #work(): boolean {
    const s = this.#s, now = this.#w.now(), all = this.#all(), shelter = this.#home('shelter'), house = this.#home('house'), y = yearDay(now, s), part = (what: FormName, side?: Built['side']) => { const b = house && partOf(house, what, side); return b?.left === 0 }
    const of = (what: FormName, side: Built['side'], act: Action, takes: Plan['takes']): Plan => ({ there: !!part(what, side), takes, act, things: () => [], idea: `${side ? `${side} ` : ''}${what} of the house`, ...(side && { where: side }) })
    const tool = (what: string, act: Action, takes: Plan['takes']): Plan => ({ there: !!all[what], takes, act, things: () => [], idea: what })
    const dry = part('roof', 'left') && part('roof', 'right') // a house needs no shelter beside it
    const leafy = ['fern', 'reed', 'grass', 'bark'], tie = ['vine', 'rope']
    if (this.#old && this.#move()) return true
    // What is begun, or worn, comes first.
    const mend = s.built.find(b => b.what !== 'mailbox' && !b.held && !(dry && design(b.what).part === 'shelter') && (b.wear > 0.35 || b.left > 0) && !this.#off(b.id) && this.#base && Math.hypot(b.x - this.#base[0], b.z - this.#base[1]) < (b.what === 'fish trap' ? 30 : 6))
    if (mend) {
      const m = Object.values(mend.mix).find(m => m.has < m.need) ?? mend.mix.cover ?? mend.mix.fill ?? Object.values(mend.mix).sort((a, b) => b.n - a.n)[0]
      if (m && (m.has < m.need || mend.left <= 0) && (all[m.of] ?? 0) < Math.min(6, Math.ceil(m.need - m.has) || 3) && this.#fetch(m.of, 8)) return true
      if (mend.what === 'fish trap' && m && !s.carry[m.of]) { if (this.#to(this.#base!, 0.7)) { this.#t.gather(m.of, 6); if (!this.#busy()) this.#leave(mend.id, 12) } return true }
      if (this.#to(mend.site ? this.#base! : [mend.x, mend.z], 1.2)) { this.#t.goOn(name_(mend)); if (!this.#busy()) this.#leave(mend.id, 12) }
      return true
    }
    const plans: Plan[] = [
      { there: (!!shelter && partOf(shelter, 'frame')?.left === 0) || dry, takes: [[['stick'], 10], [['pole'], 1]], act: 'lean', things: () => [], idea: 'shelter' },
      { there: !shelter || partOf(shelter, 'cover')?.left === 0 || dry, takes: [[leafy, 12]], act: 'spread', things: () => [], idea: 'cover for the shelter' },
      { there: s.built.some(b => b.what === 'bed of leaves' || b.what === 'bed'), takes: [[['leaves', 'grass'], 6]], act: 'spread', things: () => [], idea: 'bed to sleep on', ...(shelter && { at: outOf(shelter, 0, 0.05) }) },
      { there: s.fires.some(f => f.until > now) || this.#off('fire') || (rainAt(now, s) > 0.1 && !this.#in) || (y > 6 && y < 24 && hourOf(now) < 16), takes: [[['flint'], 2], [['grass', 'bark', 'leaves'], 1], (all.log ? [['log'], 1] : [['stick', 'pole'], 5])], act: 'hit', things: () => [], idea: 'fire' },
      tool('sharp stone', 'hit', [[['flint'], 2]]), tool('stone axe', 'tie', [[['sharp stone'], 1], [['stick'], 1], [tie, 1]]), tool('digging stick', 'cut', [[['stick'], 1], [['sharp stone'], 1]]),
      tool('basket', 'weave', [[['vine', 'reed'], 8]]), tool('spear', 'tie', [[['sharp stone'], 1], [['pole'], 1], [tie, 1]]),
    ]
    for (const p of plans) if (!p.there && !this.#off(p.idea) && this.#make(p)) return true
    // Food for the days without fruit.
    const food = Object.entries(all).reduce((n, [k, b]) => n + ((stuff(k).keeps ?? 0) > 250 ? stuff(k).food! * b : 0), 0), want = y > 20 && y < 38 ? 620 : 120
    if (food < want && !this.#off('store')) { for (const k of ['nuts', 'roots']) if (this.#source(k) && this.#fetch(k, 12)) return true; if (y > 20 && this.#explore()) return true; this.#leave('store', 4) }
    const wood = (all.stick ?? 0) * 0.4 + (all.pole ?? 0) * 1.5 + (all.log ?? 0) * 5, lots = y > 28 && y < 46 ? 45 : 6
    if (wood < lots && !this.#off('sticks')) { if ((all.stick ?? 0) < 12 && this.#source('stick') ? this.#fetch('stick', 12) : this.#cut()) return true; this.#leave('sticks', 4) }
    if (y > 24 && ['grass', 'bark', 'leaves'].reduce((n, k) => n + (all[k] ?? 0), 0) < 6 && !this.#off('tinder')) return this.#tinder(6) || (this.#leave('tinder', 4), false)
    if (s.built.some(b => b.what === 'fish trap')) { const trap = s.built.find(b => b.what === 'fish trap' && s.heaps.some(h => h.in === b.id && h.has.fish)), h = trap && s.heaps.find(h => h.in === trap.id); if (trap && h && !this.#off('trap')) { this.#leave('trap', 6); if (this.#to([trap.x, trap.z], 1.3)) this.#t.gather('fish'); else this.#leave('trap', 0.2); return true } }
    if (y > 16 && !this.#off('trap place') && s.built.filter(b => b.what === 'fish trap').length < 2) {
      const first = s.built.find(b => b.what === 'fish trap')
      this.#pool ??= this.#base && this.#water()
      if (first && this.#pool && Math.hypot(this.#pool[0] - first.x, this.#pool[1] - first.z) < 3.4) this.#pool = this.#beside([first.x, first.z]) // two traps at one spot get in each other's way
      if (this.#make({ there: false, takes: [[['reed', 'vine', 'stick'], 10]], act: 'weave', things: () => [], idea: 'fish trap', at: this.#pool })) return true
      this.#leave('trap place', 24)
    }
    const rest: Plan[] = [
      ...(['front left', 'front right', 'back right', 'back left'] as const).map(c => of('post', c, 'dig', [[['pole'], 1]])),
      of('beams', '', 'tie', [[['pole'], 4], [tie, 4]]),
      ...(['left', 'right'] as const).map(c => of('roof', c, 'spread', [[['pole', 'stick'], c === 'left' ? 4 : 4], [['bark', 'reed', 'fern', 'grass'], 12]])),
      ...(['back', 'left', 'right', 'front'] as const).map(c => of('wall', c, 'weave', [[['stick'], 14], [['clay'], 5]])),
      of('floor', '', 'spread', [[['stone', 'flat stone'], 4], [['pole'], 12]]), of('door', '', 'hang', [[['bark'], 3], [tie, 2]]),
    ]
    const posts = rest.slice(0, 4).every(p => p.there), beams = part('beams')
    if (!house && !this.#off('ground') && !this.#ground()) this.#leave('ground', 24)
    if (!house && this.#off('ground')) return false
    // The one carries the other, so they come in this order.
    for (const [i, p] of rest.entries()) if (!p.there && (i < 4 || posts) && (!/roof/.test(p.idea) || beams) && !this.#off(p.idea)) { if (this.#make(p)) return true }
    return false
  }

  /** Collects what a plan takes, brings it to his base, and does it there. False: it does not go now. */
  #make(p: Plan): boolean {
    const all = this.#all(), used: string[] = []
    for (const [any, n] of p.takes) {
      let more = n
      for (const k of any) { const m = Math.min(more, all[k] ?? 0); if (m > 0) { used.push(`${m} ${k}`); more -= m } }
      if (more <= 0) continue
      const [find] = any.flatMap(k => { const at = this.#source(k); return at ? [{ k, d: this.#far(at) }] : [] }).sort((a, b) => a.d - b.d)
      if (find && this.#fetch(find.k, more)) return true
      if (any.some(k => k === 'pole' || k === 'log' || k === 'stick') && this.#cut()) return true
      if (!find && this.#explore()) return true
      this.#leave(p.idea, 6)
      return false
    }
    const at = p.at ?? this.#base
    if (at && !this.#to(at, 0.45)) return true
    this.#face(p.act === 'hit' && p.idea === 'fire' ? this.#look + 1.57 : / of the house/.test(p.idea) ? this.#look + Math.PI : this.#look)
    this.#t.attempt({ action: p.act, things: used.filter(u => !/^floor/.test(p.idea) || !/stone$/.test(u)), idea: p.idea, ...(p.where && { where: p.where }) })
    if (!this.#busy()) { this.#leave(p.idea, 6); return false }
    const event = this.#s.activity.kind === 'try' ? this.#s.activity.then.event : ''
    if (/did not work/.test(event)) {
      if (++this.#tried % 4 === 0) this.#leave(p.idea, 8)
    }
    return true
  }
  /** Wood from a tree, when he has an edge for it. */
  #cut(): boolean {
    const s = this.#s, all = this.#all(), tool = ['stone axe', 'sharp stone'].find(k => s.carry[k]), full = this.#t.room - this.#t.load < 6 && Object.keys(s.carry).some(k => !stuff(k).tool)
    if (this.#off('cut') || (!tool && !all['stone axe'] && !all['sharp stone'])) return false
    if (full || !tool) {
      if (!this.#base || !this.#to(this.#base, 0.7)) return true
      if (full) this.#t.layDown(); else this.#t.gather(all['stone axe'] ? 'stone axe' : 'sharp stone')
      return true
    }
    const from = this.#base ?? [s.x, s.z], tree = treesNear(from[0], from[1], 45).filter(a => this.#t.branches(a) > 0).sort((a, b) => this.#far([a.x, a.z]) - a.trunk - this.#far([b.x, b.z]) + b.trunk)[0]
    if (!tree) return false
    const d = this.#far([tree.x, tree.z]), k = (tree.trunk + 0.4) / d
    if (d > tree.trunk + 1.4 && !this.#to([tree.x + (s.x - tree.x) * k, tree.z + (s.z - tree.z) * k], 1)) return true
    this.#t.attempt({ action: 'cut', things: [tool], on: 'the tree', idea: 'branches' })
    if (!this.#busy() || this.#far([tree.x, tree.z]) > tree.trunk + 1.6) this.#leave('cut', 6)
    return this.#busy()
  }
  /** Brings his things under the new roof. */
  #move(): boolean {
    const s = this.#s, t = this.#t, h = s.heaps.find(h => !h.in && Math.hypot(h.x - this.#old![0], h.z - this.#old![1]) < 2 && this.#base && Math.hypot(h.x - this.#base[0], h.z - this.#base[1]) > 1.6), mine = Object.keys(s.carry).filter(k => !stuff(k).tool)
    if (!h && !mine.length) { this.#old = undefined; return false }
    const k = h && Object.keys(h.has)[0]!
    if (mine.length && (!k || t.room - t.load < stuff(k).kg)) { if (this.#to(this.#base!, 0.5)) t.layDown() ; return true }
    if (h && this.#to([h.x, h.z], 0.9)) { t.gather(k && said(k)); if (!this.#busy()) this.#old = undefined }
    return true
  }
  /** Where he goes for it: near, but a place with more of it is worth some steps. */
  #best(what: string): Pt | undefined { const s = this.#s, seen = (o: { id: string }) => s.seen.things[o.id] ?? 0; return this.#reach(knownSources(s).filter(o => o.what === what && seen(o) > 0)).sort((a, b) => this.#far(a.at) - 6 * seen(a) - this.#far(b.at) + 6 * seen(b))[0]?.at }
  /** Gets some of a material to his base. */
  #fetch(what: string, n: number): boolean {
    const t = this.#t, s = this.#s, kg = stuff(what).kg, full = t.room - t.load < kg || (s.carry[what]?.n ?? 0) >= Math.max(1, n)
    if (full && this.#base) {
      if (this.#to(this.#base, 0.7)) { for (const k of Object.keys(s.carry)) if (!stuff(k).tool) { t.layDown(k && said(k), 'ground'); break } }
      return true
    }
    if (full) return false
    const at = this.#best(what)
    if (!at) return false
    if (this.#to(at, 0.9)) { t.gather(what, Math.max(1, n)); if (!this.#busy()) { this.#leave(what, 4); return false } }
    return true
  }

  // ---- the rest of the day

  #free(): For {
    const w = this.#w, s = this.#s, dice = this.#chance()
    if (dice < 0.35) w.rest(20 + 40 * this.#chance())
    else if (dice < 0.42 && w.making.colours().length) w.draw('lines by chance', scribble(this.#chance))
    else if (dice < 0.5) w.making.sing('la la la')
    else w.walkTo(this.#pick([...knownPlaces(s), ...s.items]).name)
    if (s.activity.kind === 'idle' && w.state.activity.kind === 'idle') w.rest(20)
    return 'free'
  }
}
const name_ = (b: Built) => `${b.side ?? ''} ${b.what}`.trim()

/** Without a mind there are no pictures, only lines. */
function scribble(chance: () => number): Stroke[] {
  return Array.from({ length: 5 }, () => {
    const x = 20 + chance() * 60, y = 15 + chance() * 45, a = chance() * 6, b = chance() * 0.6 - 0.3, r = 4 + chance() * 14
    return { colour: 'black' as const, width: 1 + chance() * 2, points: Array.from({ length: 24 }, (_, i) => [x + Math.cos(a + i * 0.3) * r * (1 + b * i * 0.1), y + Math.sin(a + i * 0.3) * r]).flat().map(n => Math.round(n * 10) / 10) }
  })
}

/** Moves the body with simple good sense, for a world without a mind. */
export async function wander(world: World): Promise<void> {
  const sense = new Sense(world)
  for (;;) {
    await world.settled()
    if (world.state.died) return
    world.canAct() // no mind, but the body looks after itself
    if (world.state.activity.kind === 'idle') sense.step()
    await world.settled()
    await world.clock.wait(1500 + Math.random() * 3000)
  }
}
