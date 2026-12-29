/** He rides his horse. Only with "ride". The way there is its trust: one that does not know him steps aside, one that is his lets him lean on its back, then sit there, then it walks some steps, and then it goes where he goes.
 *  While he sits up there his place is the place of the horse, and that is always ground where he can stand too: a way through deeper water is one stretch from bank to bank. So a life without this part goes on from there on foot.
 *  ride.json only says on which horse he sits, and how each horse knows it. The horse itself is in pets.json. */
import { join } from 'node:path'
import { DAY, dayOf, HOUR } from '../shared/clock.ts'
import { parse, stuff } from '../shared/craft.ts'
import { canReach, cellPt, ground, nearestFree, rocksNear, woodsNow, type Grid, type Pt } from '../shared/land.ts'
import { homeAt, walkable } from '../shared/made.ts'
import { FORD, HILL, horseLand, inWood, lengthOf, MOVES, SNOW, STEEP, TROT, WALK, WOOD, type RideMove, type RideShown } from '../shared/ride.ts'
import { isLight, rainAt, wind, yearAt } from '../shared/seasons.ts'
import { pathLength, pace, poseAt, SPEED, walkEnd, type State } from '../shared/state.ts'
import { openedLand } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { pawsFull } from './paws.ts'
import type { Pets, Steed } from './pets.ts'
import type { Try } from './trying.ts'

/** What a horse knows of it, and how it is from it. leaned, sat, walked: when he did it for the first time. rides: how often it went with him. failed: tries in a row that came to nothing. tired: 0 to 100. drink: 0 is very thirsty. rope, cloth: the stuff that it wears. */
type Knows = { leaned?: number; sat?: number; walked?: number; rides: number; failed: number; tired: number; drink: number; at: number; rope?: string; cloth?: string }
/** start: when this stretch began. long: its metres. falls: at its end he falls off. ford: through water where he cannot stand. */
type Stretch = { start: number; long: number; falls?: true; ford?: true }
type RideFile = { v: 1; on?: { id: string; since: number; trip?: Stretch }; horses: Record<string, Knows>; dice: number; packed?: true }

const NEAR = 3.5, REACH = 2.6, GROWN = 0.9, KNOWS = 50, TROTS = 4, TIRED = 85, ENOUGH = 60, ROOM = 10, SITS = 2 * HOUR, FIRST = 7 // metres, sizes, trust, rides, how tired, kilos, and metres of the first walk
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), r2 = (v: number) => Math.round(v * 100) / 100, clamp = (v: number, a = 0, b = 100) => Math.min(b, Math.max(a, v))
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const binds = (k: string) => (stuff(k).bend ?? 0) >= 0.95 && !stuff(k).leafy, COVERS = ['cloth blanket', 'woven blanket', 'cloth']
/** Words. What stands before the horse in them decides: "sit beside the horse" and "jump over the horse" are no way up. */
const RIDES = /^(ride|mount|straddle|bestride)$/, UP = /^(climb|jump|hop|leap|sit|get|swing|clamber|scramble|step|stand|crawl|go)$/, FROM = /^(climb|jump|hop|leap|get|step|stand|use|clamber)$/, LEANS = /^(lean|lie|rest|lay)$/, STROKES = /^(stroke|pet|pat|caress|cuddle|comfort|groom|scratch|brush|touch|rub)$/
const ASIDE = /\b(beside|by|near|next|behind|under|before|front|with|away|around|round|off|from|over|past|at|to|towards?|down|for|between|along|across|out)\b/i, HORSE = /\b(horse|mare|pony|stallion)\b/i, OTHER = /\b(raft|boat|cart|wagon|sled|sledge|sleigh|swing|log|waves?)\b/i
const HEAD = /\b(halter|bridle|reins?|head|nose|muzzle|mouth|ears|steer\w*)\b/i, HITCHES = /\b(shafts?|cart|wagon|sled|pulls?|pulling)\b/i, OFF = /\b(down|off)\b/i
/** What he does up there, and the horse stands or goes on under him. */
const STAYS = new Set(['walk_to', 'walk', 'turn', 'look_at', 'walk_softly_to', 'say', 'sing', 'talk_to_yourself', 'remember', 'wish', 'change_wish', 'choose_name', 'feel', 'keep_thought', 'go_over_thoughts', 'name_it', 'give_name'])

const bareTo = (o: string) => o.replace(/^(to|towards?|along|into) /i, '').replace(/^(the|my) /i, '').toLowerCase()

export class Rides implements Part {
  readonly name = 'ride' as const
  #l: Lends
  #file: string
  #f: RideFile
  #shown: { text: string; is: RideShown } | undefined
  #move: RideShown['move']
  #busy = false // he gets on or off just now, or a walk begins: nothing looks at it yet
  #feet = false // the horse does not come nearer to where he goes. The rest he goes on foot
  #saved = 0 // so much sooner was he there than on foot, in milliseconds
  constructor(l: Lends) {
    this.#l = l; this.#file = join(l.dir, 'ride.json')
    const f = loadPart<RideFile>(this.#file), num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or), all = f?.horses && typeof f.horses === 'object' && !Array.isArray(f.horses) ? Object.entries(f.horses).filter(([, k]) => k && typeof k === 'object') : []
    this.#f = {
      v: 1, dice: num(f?.dice, 0), ...(f?.packed === true && { packed: true as const }), ...(f?.on && typeof f.on === 'object' && typeof f.on.id === 'string' && { on: { id: f.on.id, since: num(f.on.since, 0), ...(f.on.trip && typeof f.on.trip === 'object' && { trip: { ...f.on.trip, start: num(f.on.trip.start, 0), long: num(f.on.trip.long, 0) } }) } }),
      horses: Object.fromEntries(all.map(([id, k]) => [id, { ...k, rides: num(k.rides, 0), failed: num(k.failed, 0), tired: clamp(num(k.tired, 0)), drink: clamp(num(k.drink, 80)), at: num(k.at, 0) }])),
    }
  }
  get file(): RideFile { return this.#f }
  get #b() { return this.#l.body }
  get #s(): State { return this.#b.state }
  get #now() { return this.#b.now() }
  get #pets(): Pets | undefined { return this.#b.grown?.part<Pets>('pets') }
  #keep() { saveLater(this.#file, this.#f) }
  #dice() { return chance(Math.abs(openedLand().seed % 1e6) + this.#f.dice++ * 13, 91) }
  #knows(id: string): Knows { return this.#f.horses[id] ??= { rides: 0, failed: 0, tired: 0, drink: 80, at: this.#now } }
  #steed(id?: string): Steed | undefined { return id === undefined ? undefined : this.#pets?.steeds().find(h => h.b.id === id) }
  /** The horse that carries him. */
  get #under(): Steed | undefined { return this.#steed(this.#f.on?.id) }
  get on(): boolean { return this.#f.on !== undefined }
  /** For the line of what is in his paws. */
  get holds(): string | undefined { const h = this.#under; return h && `You sit on the back of ${h.name}, and ${this.#knows(h.b.id).rope ? 'you hold its rope' : 'your paws are in its mane'}.` }
  /** Has he a horse that can carry him? Then he has words for it. */
  get words(): boolean { return !!this.#pets?.steeds().some(h => h.b.his !== undefined && h.size >= GROWN) }
  news(says: string) { this.#s.news = [...this.#s.news, says].slice(-6) }

  // ---- what he sees

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep' || s.activity.kind === 'walk' || !isLight(now, s)) return []
    const h = this.#under ?? this.#pets?.steeds().find(h => h.b.his !== undefined && h.size >= GROWN && far(h.at, s) < NEAR && h.at.does !== 'walk' && h.at.does !== 'run')
    if (!h || h.b.his === undefined || (h.b.name && !/^[\p{L}' ]+$/u.test(h.b.name))) return []
    const k = this.#f.horses[h.b.id], up = this.on, name = big(h.name), say = (key: string, text: string, weight: number, again = 60): Fact[] => [{ key: `ride ${key} ${h.b.id}`, text, weight, again, spots: [[h.at.x, h.at.z]] }]
    if (k && k.tired > ENOUGH) return say('tired', `There is sweat on the neck of ${h.name}, and it breathes fast.`, 0.6, 12)
    if (k && k.drink < 30) return say('dry', `The mouth of ${h.name} is dry, and it turns its head to where water is.`, 0.6, 12)
    if (up) return k?.walked === undefined ? say('waits', `${name} lifts a foot under you and sets it down again. Its ears turn back to you.`, 0.6, 20) : !k.cloth && k.rides > 2 ? say('bone', `The back of ${h.name} is hard under you, and you feel each of its bones.`, 0.3, 100) : []
    if (h.b.trust < ENOUGH && k?.rides) return say('ears', `${name} lays its ears back when you come to its side.`, 0.6, 20)
    if (!k || k.leaned === undefined) return say('back', `${name} stands still beside you. Its back is broad, and a little higher than your eyes.`, 0.45, 40)
    const step = this.#step(h)
    if (k.sat === undefined) return step ? say(`step ${step}`, `${name} stands beside ${step}. From there its back is no higher than your chest.`, 0.5, 40) : say('weight', `${name} knows the weight of your body on its side, and it does not step away.`, 0.45, 40)
    if (k.walked === undefined) return say('sat', `${name} turns its side to you and stands still.`, 0.4, 40)
    if (!k.rope && Object.keys(this.#have()).some(binds)) return say('head', `The head of ${h.name} is narrow behind the ears and broad below them.`, 0.35, 100)
    return []
  }
  told(): void {}
  #have() { return this.#b.tries?.().have() ?? {} }
  /** What he can get up from, beside the horse, in words. */
  #step(h: Steed): string | undefined {
    const s = this.#s, near = (o: { x: number; z: number }, r = 0) => far(o, h.at) < 2.4 + r && far(o, s) < 2.4 + r
    if (rocksNear(h.at.x, h.at.z, 3.5).some(o => o.r > 0.3 && o.r < 1.6 && near(o, o.r))) return 'the stone'
    if (woodsNow().list.some(o => near(o))) return 'the stump'
    const b = s.built.find(o => !o.held && o.left <= 0 && ['fence', 'bench', 'table', 'box', 'chair'].includes(o.what) && near(o, 0.4))
    return b ? `the ${b.what}` : s.heaps.some(o => !o.in && (o.has.log?.n ?? 0) >= 2 && near(o)) ? 'the logs' : undefined
  }

  // ---- how the horse is

  /** Time goes on for it: it rests, it eats and drinks by itself when nobody sits on it. */
  #lives(now: number) {
    const f = this.#f
    for (const [id, k] of Object.entries(f.horses)) {
      const h = (now - k.at) / HOUR, up = f.on?.id === id
      if (h < 0) { k.at = now; continue }
      if (h < 1 / 6) continue
      k.at = now
      k.tired = clamp(k.tired - (up ? 2 : 9) * h); k.drink = clamp(k.drink + (up ? -1.5 : 14) * h)
      this.#keep()
    }
  }
  /** Why it does not go with him now. He sees it. */
  #no(h: Steed): string | undefined {
    const s = this.#s, now = this.#now, k = this.#f.horses[h.b.id], name = big(h.name)
    if (this.#b.tries?.().weak) return 'Your legs are weak, and they do not hold you on the back of a horse.'
    if (!isLight(now, s)) return `It is dark. ${name} stands still and does not take a step.`
    if (wind(now, s) > 0.8 || rainAt(now, s) > 0.6) return `${name} stands with its tail to the ${rainAt(now, s) > 0.6 ? 'rain' : 'wind'} and its head low, and does not go.`
    if (h.b.food < 25) return `${name} pulls its head down to the ground and looks for food, and does not go.`
    if (h.thin > 0.45) return `${name} is thin. Its legs shake, and it does not go.`
    if (h.b.warm < 35) return `${name} shivers with cold, and does not go.`
    if (h.grey > 0.7) return `${name} is old. Its back is low, and it stands still.`
    if ((k?.drink ?? 80) < 15) return `The mouth of ${h.name} is dry. It looks for water, and does not go.`
    if ((k?.tired ?? 0) >= TIRED) return `${name} breathes fast, and its neck is wet with sweat. It does not take a step more.`
    return undefined
  }

  // ---- up and down

  /** The horse that he means with these words, before anything else in them. */
  #meant(words: readonly string[]): Steed | undefined {
    const all = this.#pets?.steeds() ?? [], t = ` ${words.join(' ').toLowerCase().replace(/[^\p{L}]+/gu, ' ')} `, named = all.find(h => h.b.name && t.includes(` ${h.b.name.toLowerCase()} `)), coat = all.filter(h => h.coat.split(' ').some(o => t.includes(` ${o} `))), others = / (other|wild|strange) /.test(t) ? all.filter(h => h.b.his === undefined) : [], these = coat.length ? coat : others.length ? others : all
    return named ?? (HORSE.test(t) && !/\b(wooden|clay|toy|picture|drawing) (\w+ )?horse\b|\bhorse (made|of|shape)/.test(t) ? these.find(h => h.b.his !== undefined) ?? these[0] : undefined)
  }
  /** Why he cannot come to it with his paws: it is too far away, he is indoors, or he is on the water. */
  #apart(h: Steed): string | undefined {
    const s = this.#s, name = big(h.name)
    if (s.afloat && !s.afloat.land) return `Water is between you and ${h.name}.`
    if (far(h.at, s) > REACH) return `${name} is too far away.`
    return homeAt(s.built, s.x, s.z) && !homeAt(s.built, h.at.x, h.at.z) ? `You are inside, and ${h.name} stands outside.` : undefined
  }
  #ties(id: string) { return Object.values(this.#b.grown?.by('cart', c => c.shows()?.tied) ?? {}).includes(id) }
  #act(event: string, long = 7000) { this.#b.start({ kind: 'try', act: 'lean', start: this.#now, until: this.#now + long, then: { event } }) }
  /** He wants to get up on it. */
  #mounts(h: Steed): string {
    const s = this.#s, b = h.b, name = big(h.name), pets = this.#pets!, now = this.#now
    if (this.#f.on?.id === b.id) return `You sit on the back of ${h.name}.`
    if (!isLight(now, s) && far(h.at, s) > 7) return 'You do not see the horse here.'
    const apart = this.#apart(h)
    if (apart) return apart
    if (h.at.does === 'walk' || h.at.does === 'run') return `${name} walks on, and you do not get hold of it.`
    if (h.size < GROWN) return `${name} is young. Its back is thin, and it bends under your paws.`
    this.#b.face([h.at.x, h.at.z])
    if (b.his === undefined || b.trust < KNOWS) { pets.sets(b, true); if (b.his === undefined && b.trust > 10) pets.likes(b, -0.5); this.#b.changed(); return b.trust < KNOWS ? `${name} steps aside when you come to its back, and keeps its eyes on you.` : `${name} lets you stand at its side. When your weight comes on its back, it steps away.` }
    if (this.#ties(b.id)) return `The two shafts are at the sides of ${h.name}, and there is no room for your legs.`
    const full = this.#b.heavy(), no = this.#no(h), k = this.#knows(b.id)
    if (full) return pawsFull(this.#s, full)
    if (no) return no
    if (k.tired > ENOUGH && b.trust < ENOUGH) { pets.sets(b, true); return `${name} lays its ears back and steps away from you.` }
    if (k.leaned === undefined) return this.#leans(h)
    const step = this.#step(h), miss = step ? 0 : k.failed >= 2 ? 0 : (k.rides > 5 ? 0.12 : 0.45) - (k.rope ? 0.12 : 0)
    if (this.#dice() < miss) {
      k.failed++; this.#keep()
      this.#move = { how: 'slip', id: b.id, at: now, from: [r2(s.x), r2(s.z), r2(s.heading)] }
      pets.sets(b, false); this.#act('Slid off the horse', 5500)
      return `You jump and lie across the back of ${h.name}, and then you slide down again on the same side. It stands still.`
    }
    const first = k.sat === undefined, wakes = h.at.does === 'lie' || h.at.does === 'sleep' ? `${name} gets up on its legs. ` : ''
    k.failed = 0; k.sat ??= now
    this.#move = { how: 'up', id: b.id, at: now, from: [r2(s.x), r2(s.z), r2(s.heading)] }
    this.#f.on = { id: b.id, since: now }; this.#feet = false; this.#keep()
    this.#busy = true
    try {
      Object.assign(s, { x: r2(h.at.x), z: r2(h.at.z), heading: h.at.heading }); this.#stands(h)
      pets.likes(b, 1); this.#b.enjoy(`ride ${b.id}`, first ? 30 : 8); if (first) this.#b.proud(12)
      this.#act('Got on the horse')
    } finally { this.#busy = false }
    const how = wakes + (step ? `You climb on ${step}, and from there on the back of ${h.name}.` : `You jump, hold on to ${k.rope ? 'the rope' : 'its mane'} and pull yourself up on the back of ${h.name}.`)
    return first ? `${how} It turns its head and looks at you, and stands still. You sit high over the ground, and it is warm under you.` : `${how}${k.cloth ? ` The ${stuff(k.cloth).one} is soft under you.` : ''} You sit there, and it waits.`
  }
  #leans(h: Steed): string {
    const apart = this.#apart(h), k = this.#knows(h.b.id), first = k.leaned === undefined, now = this.#now
    if (apart) return apart
    if (h.b.his === undefined || h.b.trust < KNOWS) { this.#pets!.sets(h.b, true); this.#b.changed(); return `${big(h.name)} steps aside when you lean on it, and keeps its eyes on you.` }
    k.leaned ??= now; this.#keep()
    this.#b.face([h.at.x, h.at.z]); this.#pets!.sets(h.b, false); this.#pets!.likes(h.b, 2); this.#act('Leaned on the horse')
    return `You lay your arms and your chest over the back of ${h.name}. ${first ? 'It turns its head, smells at your leg and stands still under your weight.' : 'It is warm, and it stands still under your weight.'}`
  }
  /** Free ground beside the horse. */
  #beside(h: { x: number; z: number; heading: number }): Pt | undefined {
    const g = walkable(this.#s.built), here = nearestFree(h.x, h.z, g, undefined, 12), can = here && canReach(cellPt(here), g)
    for (const r of [0.8, 1.05]) for (const a of [1.57, -1.57, 2.2, -2.2, 0.9, -0.9]) { const p: Pt = [r2(h.x + Math.sin(h.heading + a) * r), r2(h.z + Math.cos(h.heading + a) * r)]; if (!g.blocked(...p) && ground(...p) > -0.5 && can?.(p)) return p }
    return undefined
  }
  /** He is on the ground, beside it. There is always a way down. */
  #gets(how: 'down' | 'fall'): void {
    const f = this.#f, s = this.#s, h = this.#under
    if (!f.on) return
    const at = h?.at ?? { x: s.x, z: s.z, heading: s.heading }, p = this.#beside({ x: s.x, z: s.z, heading: at.heading })
    this.#move = { how, id: f.on.id, at: this.#now, from: [r2(s.x), r2(s.z), r2(at.heading)] }
    delete f.on; this.#feet = false; this.#keep()
    if (p) { Object.assign(s, { x: p[0], z: p[1] }); if (how === 'down') this.#b.face([at.x, at.z]) } else { const c = nearestFree(s.x, s.z, walkable(s.built)); if (c && walkable(s.built).blocked(s.x, s.z)) [s.x, s.z] = cellPt(c) }
    if (h) this.#pets!.sets(h.b, !p)
  }
  #stands(h: Steed) { const s = this.#s, p: Pt = [r2(s.x), r2(s.z)]; this.#pets!.carries(h.b, { path: [p, [p[0] + 0.001, p[1]]], start: this.#now - 1500, pace: WALK, until: this.#now + HOUR, turn: r2(s.heading) }) }

  /** Before each act of his: does it go up there? Else he gets down first. says: what he hears before the answer. done: there is no other answer. */
  before(name: string, input: Record<string, unknown>): { says: string; done?: true } | undefined {
    const h = this.#under
    if (!this.on || this.#s.activity.kind !== 'idle') return
    if (!h) { delete this.#f.on; this.#keep(); return }
    if (name === 'walk_to' || name === 'walk' || name === 'walk_softly_to') {
      if (typeof input.target === 'string' && this.#meant([input.target])?.b === h.b && !/ /.test(input.target.trim().replace(/^the /i, ''))) return { says: `You sit on the back of ${h.name}.`, done: true }
      const no = this.#no(h)
      if (!no) return
      this.#gets('down'); this.#b.changed(); return { says: `${no} You get down.` }
    }
    if (STAYS.has(name) || (name === 'try' && this.#mine({ action: String(input.action ?? ''), things: Array.isArray(input.things) ? input.things.map(String) : [], ...(typeof input.on === 'string' && { on: input.on }), ...(typeof input.idea === 'string' && { idea: input.idea }) }))) return
    this.#gets('down'); this.#b.changed()
    return { says: `You get down from ${h.name}.` }
  }

  // ---- words

  /** What he means, when it is about riding. */
  #mine(t: Try): { does: 'up' | 'lean' | 'down' | 'go' | 'stroke' | 'rope' | 'cloth' | 'bare'; h: Steed; of?: string } | undefined {
    const [word = '', ...more] = t.action.toLowerCase().trim().split(/[\s_]+/), rest = more.join(' '), names = [t.on, ...t.things, rest].filter((o): o is string => !!o), said = names.join(' '), idea = (t.idea ?? '').toLowerCase(), up = this.#under, h = this.#meant(names) ?? (up && !said.trim() ? up : undefined)
    if (!this.#pets?.steeds().length) return
    const have = this.#have(), stuffs = t.things.filter(o => !this.#meant([o])).map(o => parse(o)?.what).filter((k): k is string => !!k), rope = stuffs.find(k => binds(k) && have[k]), cloth = COVERS.find(k => stuffs.includes(k) && have[k]), all = `${said} ${t.where ?? ''} ${idea}`
    if (up) {
      if (/^(dismount|unmount|alight)$/.test(word) || (/^(get|climb|jump|slide|hop|step|come|go|swing|leap|drop|slip)$/.test(word) && OFF.test(`${rest} ${t.on ?? ''} ${t.things.join(' ')}`)) || (/^(stand|step|jump|get)$/.test(word) && /\b(on|to|onto) (the )?(ground|grass|earth)\b/i.test(said))) return { does: 'down', h: up }
      if (/^(ride|trot|gallop|steer)$/.test(word) && !OTHER.test(said)) return { does: 'go', h: up }
      if (/^(go|walk|travel|run|move)$/.test(word) && !stuffs.length && !OFF.test(all) && (h?.b === up.b || [t.on, t.where, ...t.things, rest].some(o => o && this.#b.go?.(bareTo(o), true) !== undefined))) return { does: 'go', h: up }
      if (STROKES.test(word) && (h?.b === up.b || !names.length) && !stuffs.length) return { does: 'stroke', h: up }
    }
    const gear = h && this.#f.horses[h.b.id]
    if (h && (gear?.rope || gear?.cloth) && (word === 'remove' || word === 'untie' || word === 'loosen' || (/^(take|pull)$/.test(word) && /\boff\b/.test(all))) && /\b(rope|halter|bridle|cloth|blanket|vine)\b/i.test(all)) return { does: 'bare', h, of: /\b(cloth|blanket)\b/i.test(all) && gear.cloth ? 'cloth' : gear.rope ? 'rope' : 'cloth' }
    const only = stuffs.length === 1 && !/\b(legs?|feet|foot|tail|back|basket|pack|carry|load|bags?)\b/i.test(all) // the rope is for the horse, and holds nothing on it
    if (h && rope && (/^(tie|put|make|wrap|loop|lay|fasten|bind|hang|knot|use|weave)$/.test(word) && HEAD.test(all) || only && /^(tie|put|wrap|loop|lay|fasten|bind|hang|knot|throw)$/.test(word)) && !HITCHES.test(all)) return { does: 'rope', h, of: rope }
    if (h && !stuffs.length && /^(tie|bind|fasten)$/.test(word) && t.things.some(o => this.#meant([o])) && !HITCHES.test(all)) return { does: 'rope', h, of: Object.keys(have).find(k => binds(k)) }
    if (h && cloth && /^(put|lay|spread|place|cover|hang|throw|use|tie|fasten)$/.test(word)) return { does: 'cloth', h, of: cloth }
    if (stuffs.length && !FROM.test(word)) return
    const way = `${rest} ${t.on ?? ''} ${t.things.join(' ')}`, onIt = new RegExp(`\\b(on|onto|upon|mount|ride|reach(?= (the |its )?back\\b))( to)? (the |its |my |his )?(back of )?(the |my )?(\\w+ )?(horse|mare|pony|stallion|back\\b${h?.b.name || this.#names() ? `|${this.#names()}` : ''})`, 'i')
    const bare = /^climb( up)? on( it)?$/.test(t.action.toLowerCase().trim()) && !t.on && !t.things.length // these words stand in his tool for the horse
    if ((RIDES.test(word) || bare) && !OTHER.test(said)) { const one = h ?? (names.length && !bare && !(word === 'ride' && !t.things.length && t.on && this.#b.go?.(bareTo(t.on), true) !== undefined) ? undefined : this.#pets.steeds().find(o => o.b.his !== undefined && far(o.at, this.#s) < 5)); return one && { does: 'up', h: one } }
    if (h && (LEANS.test(word) || (word === 'press' && /\b(back|chest|weight|body|belly)\b/.test(all.toLowerCase()))) && !stuffs.length && !ASIDE.test(way)) return { does: 'lean', h }
    if (h && UP.test(word) && !ASIDE.test(way) && !(word === 'stand' || word === 'go' || word === 'get' ? !/\b(on|onto|up)\b/i.test(way) : false)) return { does: 'up', h }
    if (FROM.test(word) && onIt.test(idea) && !/\b(off|down|beside|over|look|see|watch)\b/.test(idea)) { const one = this.#meant([idea]) ?? (/\bits back\b/.test(idea) ? h : undefined); if (one && far(one.at, this.#s) < NEAR) return { does: 'up', h: one } }
    if (word === 'use' && h && /\b(ride|sit on|mount)\b/.test(idea) && !stuffs.length) return { does: 'up', h }
    return undefined
  }
  /** Words that he has only for his horse, and he means something else with them. */
  #noHorse(t: Try): string | undefined {
    const act = t.action.toLowerCase().trim(), [word = ''] = act.split(/\s+/), s = this.#s
    if (!this.words || this.on || (s.afloat && !s.afloat.land)) return
    if (/^((get|climb|jump|step|slide|come)( down| off)( from.*)?|dismount)$/.test(act)) return 'You stand on the ground.'
    const it = RIDES.test(word) || /^(climb|get|sit|jump|hop)( up)? (on|onto)$/.test(act) ? [t.on, ...t.things].find(o => o && this.#pets!.kind(o)) : undefined
    return it && this.#pets!.keepsOff(it)
  }
  #names() { return (this.#pets?.steeds() ?? []).flatMap(h => (h.b.name ? [h.b.name.toLowerCase().replace(/[^\p{L} ]/gu, '.')] : [])).join('|') }
  attempt(t: Try): string | undefined {
    const m = this.#mine(t)
    if (!m) return this.#noHorse(t)
    const { h } = m, k = this.#f.horses[h.b.id], name = big(h.name), s = this.#s
    if (m.does === 'up') return this.#mounts(h)
    if (m.does === 'lean') return h.b.his !== undefined && this.#f.on?.id === h.b.id ? `You lay your chest on the neck of ${h.name}. It is warm.` : this.#leans(h)
    if (m.does === 'down') { if (s.activity.kind === 'walk') this.ends(); else this.#gets('down'); this.#b.changed('Got down from the horse'); return `You let yourself slide down from ${h.name}, and stand beside it.` }
    if (m.does === 'stroke') { this.#pets!.likes(h.b, 2); this.#b.changed('Stroked the horse'); return `You lay your paw on the neck of ${h.name}. It is warm, and one ear turns back to you.` }
    if (m.does === 'go') {
      const to = [t.on, t.where, ...t.things, t.action.replace(/^\S+\s*/, '')].filter((o): o is string => !!o && this.#meant([o])?.b !== h.b).concat(/\bhome\b/i.test(t.idea ?? '') ? ['home'] : /\b(?:to|towards?) ((?:the |my )?[^,.;]+)/i.exec(t.idea ?? '')?.[1] ?? []).map(bareTo).find(o => this.#b.go?.(o, true) !== undefined)
      const no = to && this.#no(h)
      if (no) { this.#gets('down'); this.#b.changed(); return `${no} You get down.` }
      return to ? this.#b.go!(to) : `You sit on the back of ${h.name}, and it waits. Its ears turn to where you look.`
    }
    const apart = this.#apart(h)
    if (apart) return apart
    if (h.b.his === undefined) { this.#pets!.sets(h.b, true); this.#b.changed(); return `${name} steps back from what you hold and looks at you.` }
    const of = m.of!
    if (m.does === 'bare') { const what = k![of as 'rope' | 'cloth']!; delete k![of as 'rope' | 'cloth']; this.#keep(); this.#b.tries?.().give(what, 1); this.#b.changed(`Took the ${stuff(what).one} off the horse`); return `You take the ${stuff(what).one} from ${h.name}. It shakes its head.` }
    if (m.does === 'rope') {
      if (k?.rope) return `${name} has the ${stuff(k.rope).one} round its head already.`
      if (!of) return `Nothing in your paws or beside you goes round the head of ${h.name} and holds.`
      this.#takes(of); this.#knows(h.b.id).rope = of; this.#keep(); this.#pets!.sets(h.b, false); this.#act('Put a rope on the horse')
      return `You lay the ${stuff(of).one} round the nose of ${h.name} and behind its ears, and tie it. It stays there, and when you pull a little, the head comes with it.`
    }
    if (k?.cloth) return `The ${stuff(k.cloth).one} lies on the back of ${h.name} already.`
    this.#takes(of); this.#knows(h.b.id).cloth = of; this.#keep(); this.#pets!.sets(h.b, false); this.#act('Put a cloth on the horse')
    return `You lay the ${stuff(of).one} on the back of ${h.name}. It smells at it, and the ${stuff(of).one} stays there.`
  }
  /** put_down: a rope or a cloth on the horse, also when it lies beside him. undefined: another place, or another thing. */
  puts(what: string | undefined, on: string): string | undefined {
    const k = what && parse(what)?.what
    if (!k || !this.#have()[k]) return
    const h = this.#meant([on]), is = stuff(k)
    if (h && (binds(k) || COVERS.includes(k))) return this.attempt({ action: 'put', things: [what], on })
    if (h && !is.food && !is.leafy && far(h.at, this.#s) < NEAR) return `You lay the ${is.one} on the back of ${h.name}. It slides off on the other side, and you take it up again.`
  }
  #takes(what: string) {
    const s = this.#s, less = (g: State['carry']) => { const { [what]: b, ...rest } = g; return b!.n > 1 ? { ...g, [what]: { ...b!, n: b!.n - 1 } } : rest }
    if (s.carry[what]) { s.carry = less(s.carry); return }
    const h = this.#b.tries!().heaps().find(h => h.has[what])
    if (h) s.heaps = s.heaps.map(o => (o.id === h.id ? { ...o, has: less(o.has) } : o)).filter(o => o.in || Object.keys(o.has).length)
  }

  // ---- he goes

  /** Before a way is sought: the land as it is for the horse. undefined: he goes on foot. told: he heard already why. */
  sets(): { land: Grid } | undefined {
    const h = this.#under
    if (!h) { if (this.on) { delete this.#f.on; this.#keep() } this.#unpacks(); return }
    this.#settle(false)
    const no = this.#feet ? `${big(h.name)} has no room to go on there. You get down and go on on foot.` : this.#no(h)
    if (no) { this.news(this.#feet ? no : `${no} You get down.`); this.#gets('down'); this.#afoot = this.#s.x; this.#unpacks(); return }
    return { land: horseLand(walkable(this.#s.built), this.#s.built) }
  }
  #afoot: number | undefined
  /** He got down for the last metres of this way. Asked once. */
  afoot(): boolean { const was = this.#afoot !== undefined; this.#afoot = undefined; return was }
  /** The way that was found: how fast, and how far this stretch goes. feet: it comes no nearer, so he is down already. more: the way goes on after it. */
  draws(found: Pt[], to: Pt, name: string, tempo: number, more: boolean): { path: Pt[]; tempo: number; stops: boolean; more: boolean; feet?: true; says: string } | undefined {
    const s = this.#s, h = this.#under, now = this.#now
    if (!h) return
    const walk = walkable(s.built), k = this.#knows(h.b.id), left = (p: Pt) => Math.hypot(to[0] - p[0], to[1] - p[1]), first = k.walked === undefined, it = big(h.name), kilos = this.#b.tries?.().load ?? 0
    const trots = k.rides >= TROTS && h.b.trust >= 75 && k.tired < 50 && tempo > 0.8, snow = yearAt(now, s).snow > 0.3, most = first ? FIRST : !k.rope && lengthOf(found) > 20 && this.#dice() < 0.2 ? 8 + 0.4 * lengthOf(found) : Infinity
    const out: Pt[] = [found[0]!]
    let went = 0, time = 0, wood = 0, fast = 0, dry = 0, dryAt: Pt[] = [], dryTime = 0, wet = false, end: 'ford' | 'steep' | 'stops' | undefined, crossed = false
    go: for (let i = 1; i < found.length; i++) {
      const [p, q] = [found[i - 1]!, found[i]!], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(d / 0.4))
      for (let j = 1; j <= n; j++) {
        const at: Pt = [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n], was: Pt = [p[0] + ((q[0] - p[0]) * (j - 1)) / n, p[1] + ((q[1] - p[1]) * (j - 1)) / n], deep = walk.blocked(...at), up = d < 0.05 ? 0 : (ground(...at) - ground(...was)) / (d / n)
        if (deep && !wet && dry > 0.3) { out.push(was); end = 'ford'; break go }
        if (wet && !deep && crossed) { out.push(at); went += d / n; time += d / n / FORD; dry = went; end = 'ford'; break go }
        if (!deep && (Math.abs(up) > STEEP * 1.4 || went >= most)) { out.push(was); end = went >= most ? 'stops' : 'steep'; break go }
        const trees = inWood(...at), v = deep ? FORD : trees ? WOOD : snow ? SNOW : Math.abs(up) > 0.35 ? HILL : trots ? TROT : WALK
        went += d / n; time += d / n / v; if (trees) wood += d / n; if (v === TROT) fast += d / n
        if (deep) { wet = true; crossed = true } else { dry = went; dryAt = [...out, at]; dryTime = time }
      }
      out.push(q)
    }
    let path = out, stretch = went
    if (wet && dry < went) { path = dryAt.length ? dryAt : [found[0]!, found[0]!]; stretch = dry; time = dryTime } // it does not stay in the water
    const last = path.at(-1)!, goes = end === 'ford' || (more && !end), near = left(last)
    if (stretch < 0.3 || (!goes && near > 1.3 && end !== 'stops')) { // it comes no nearer
      const nearer = stretch < 0.3 || canReach(last, walk)(to)
      if (stretch < 0.3) {
        if (left([s.x, s.z]) <= 1.3) return // he is there
        this.#gets('down'); return { path: [], tempo, stops: true, more: false, feet: true, says: `${it} has no room to go there. You get down.` }
      }
      if (nearer) this.#feet = true
    }
    const v = stretch / Math.max(0.1, time) * clamp(1.05 - kilos / 90, 0.75, 1) * Math.min(1, Math.max(0.6, tempo)), falls = first && this.#dice() < 0.7 - (k.rope ? 0.3 : 0) - (k.cloth ? 0.2 : 0)
    this.#f.on = { ...this.#f.on!, trip: { start: 0, long: stretch, ...(falls && { falls: true as const }), ...(wet && { ford: true as const }) } }
    this.#keep()
    const place = name === 'another spot' ? 'on' : `${this.#feet || end === 'stops' || end === 'steep' ? 'towards' : 'to'} ${name}`
    const says = first ? `${it} takes some slow steps with you on its back. You move from side to side, and hold on to ${k.rope ? 'the rope' : 'its mane'}. Then it stands still.`
      : `You ride ${place}. ${this.#feet ? 'For the last steps there is no room for the horse, and you go on foot.' : end === 'stops' ? `On the way ${h.name} stops and puts its head down to the ground.` : end === 'steep' ? `The ground goes up like a wall there, and ${h.name} stops before it.` : wet ? `${it} goes through the water, and your feet stay dry.` : fast > stretch / 2 ? `${it} trots, and you go up and down with its steps.` : wood > stretch / 2 ? `${it} goes slowly between the trees.` : `${it} walks under you, and the ground goes by.`}`
    return { path, tempo: v / SPEED, stops: !goes && !this.#feet, more: goes || this.#feet, says }
  }
  /** May this walk end before its end, for a voice? Not in the water. */
  get mayStop(): boolean { return !this.#f.on?.trip?.ford }
  /** This stretch is over: what it was for the horse. stood: he stands there now. */
  #settle(stood: boolean): void {
    const f = this.#f, t = f.on?.trip, h = this.#under
    if (!t || !h) return
    delete f.on!.trip
    const s = this.#s, k = this.#knows(h.b.id), kilos = this.#b.tries?.().load ?? 0, run = h.b.pace > 1.7
    k.tired = clamp(k.tired + t.long * (run ? 0.075 : 0.05) * (1 + kilos / 25)); k.drink = clamp(k.drink - t.long * 0.04 + (t.ford ? 60 : 0))
    this.#saved += Math.max(0, t.long / SPEED - t.long / h.b.pace) * 1000
    if (k.walked === undefined) k.walked = this.#now
    if (stood || t.long > 20) { k.rides++; this.#pets!.likes(h.b, k.tired > ENOUGH || h.b.food < 35 ? -Math.min(6, 1 + t.long / 40) : 0.5) }
    this.#keep()
    if (!t.falls || !stood) return
    this.#gets('fall')
    s.body.hurt = Math.max(s.body.hurt, Math.min(0.1, s.body.hurt + 0.06)); s.washed -= 12 * HOUR; s.body.calm = clamp(s.body.calm - 6)
    this.news(`${big(h.name)} takes a step to the side, and you slide off and fall to the ground. Your side hurts a little, and there is ${yearAt(this.#now, s).snow > 0.3 ? 'snow' : 'earth'} in your fur. ${big(h.name)} stands there and looks down at you.`)
    this.#b.changed('Fell off the horse')
  }
  /** So much sooner was he there than on foot. Asked once: he does not think more often because he rides. */
  spare(): number { const n = Math.min(this.#saved, HOUR / 2); this.#saved = 0; return n }

  // ---- what it carries for him

  /** So many kilos more he has room for while his horse is under him or beside him. */
  get room(): number { const h = this.#under ?? this.#pets?.steeds().find(h => h.b.his !== undefined && far(h.at, this.#s) < NEAR); return h && (this.on || (this.#f.horses[h.b.id]?.rides ?? 0) >= 1) && !this.#ties(h.b.id) && h.b.food >= 25 ? ROOM : 0 }
  /** He goes on foot, and what was too much for his paws stays there. */
  #unpacks(): void {
    const s = this.#s, tries = this.#b.tries?.()
    if (!this.#f.packed || !tries) return
    delete this.#f.packed; this.#keep()
    const most = tries.room - this.room, down: string[] = []
    for (const [k, b] of Object.entries(s.carry).sort(([a], [c]) => stuff(c).kg - stuff(a).kg)) {
      const over = tries.load - most, n = Math.min(b.n, Math.ceil(over / stuff(k).kg - 1e-6))
      if (over > 0.01 && n > 0 && !stuff(k).tool) { this.#busy = true; try { tries.layDown(k, '', n) } finally { this.#busy = false } down.push(n === 1 ? stuff(k).one : stuff(k).many) }
    }
    if (down.length) this.news(`The horse does not carry it any more. On the ground ${down.length > 1 || !/^(a|one) /.test(down[0]!) ? 'lie' : 'lies'} what was too much for your paws, ${down.join(' and ')}.`)
  }

  // ---- while time goes on

  pulse(s: State, now: number): void {
    if (this.#busy) return
    const f = this.#f, { on } = f, a = s.activity
    if (Object.keys(f.horses).length) this.#lives(now)
    if (this.room && !f.packed) { const tries = this.#b.tries?.(); if (tries && tries.load > tries.room - this.room + 0.01) { f.packed = true; this.#keep() } }
    if (!on) return
    const h = this.#under, walks = a.kind === 'walk' && !!a.ride, me = walks ? poseAt(s, now) : s
    const holds = h && h.b.his !== undefined && (h.b.job === 'ridden' || h.b.job === 'stroked' ? walks || far(h.at, me) < 3 : far(h.at, me) < 0.7)
    if (!holds) return this.#gone(walks)
    if (a.kind === 'walk' && a.ride) {
      if (on.trip && (on.trip.start !== a.start || Math.abs(on.trip.long - pathLength(a.path)) > 0.1)) { on.trip.start = a.start; on.trip.long = pathLength(a.path); this.#keep() }
      const p = h.b.path, q = a.path, same = p.length === q.length && Math.abs(h.b.start - a.start) < 1 && Math.abs(h.b.pace - pace(a)) < 1e-6 && p.every((o, i) => o[0] === q[i]![0] && o[1] === q[i]![1])
      if (!same || h.b.until < walkEnd(a) + HOUR / 2) this.#pets!.carries(h.b, { path: q, start: a.start, pace: pace(a), until: walkEnd(a) + HOUR, turn: undefined })
      return
    }
    if (a.kind === 'sing' || (a.kind === 'try' && a.then.event === 'Got on the horse')) return
    if (a.kind !== 'idle') { this.#off(h); return } // his body does something that nobody does up there
    this.#settle(true)
    if (!f.on) return
    if (now - Math.max(a.start ?? now, on.since) > SITS) { this.news(`${big(h.name)} puts its head down to the ground, and you slide down from its back.`); this.#gets('down'); this.#b.changed(); return }
    const off = Math.hypot(h.b.path.at(-1)![0] - s.x, h.b.path.at(-1)![1] - s.z) > 0.03 || Math.abs(Math.atan2(Math.sin(h.at.heading - s.heading), Math.cos(h.at.heading - s.heading))) > 0.03
    if (h.b.job !== 'ridden' || off || h.b.until - now < HOUR / 2) this.#stands(h)
  }
  /** He is off it where he is, and it steps aside. */
  #off(h?: Steed) { this.#move = { how: 'down', id: this.#f.on!.id, at: this.#now, from: [r2(this.#s.x), r2(this.#s.z), r2(this.#s.heading)] }; delete this.#f.on; this.#feet = false; this.#keep(); if (h) this.#pets!.sets(h.b, true) }
  /** The horse is not under him any more: he stands on the ground, and what he began ends there. */
  #gone(walks: boolean) {
    const s = this.#s, now = this.#now
    delete this.#f.on; this.#feet = false; this.#keep()
    if (!walks) return
    const p = poseAt(s, now), c = nearestFree(p.x, p.z, walkable(s.built)), to = c ? cellPt(c) : ([s.x, s.z] as Pt)
    this.#busy = true
    try { this.#b.start({ kind: 'walk', path: [to, [to[0] + 0.001, to[1]]], start: now, to: 'another spot' }) } finally { this.#busy = false }
  }
  /** His life ends, or the program needs him on the ground: he lies where he can stand. */
  ends(): void {
    const s = this.#s, a = s.activity, now = this.#now
    if (!this.on && !(a.kind === 'walk' && a.ride)) return
    if (a.kind === 'walk') { const p = poseAt(s, now), c = nearestFree(p.x, p.z, walkable(s.built)); const [x, z] = c ? cellPt(c) : [s.x, s.z]; Object.assign(s, { x, z, heading: p.heading, activity: { kind: 'idle', start: now } }) }
    if (this.on) this.#off(this.#under)
  }

  // ---- what the page gets

  shows(): RideShown | undefined {
    const f = this.#f, move = this.#move && this.#now - this.#move.at < MOVES[this.#move.how] + 8000 && this.#now >= this.#move.at - 1000 ? this.#move : undefined
    const gear = Object.fromEntries(Object.entries(f.horses).filter(([, k]) => k.rope || k.cloth).map(([id, k]) => [id, { ...(k.rope && { rope: true as const }), ...(k.cloth && { cloth: true as const }) }]))
    if (!f.on && !move && !Object.keys(gear).length) return undefined
    const is: RideShown = { ...(f.on && { on: f.on.id }), ...(move && { move }), ...(Object.keys(gear).length && { gear }) }, text = JSON.stringify(is)
    if (this.#shown?.text !== text) this.#shown = { text, is }
    return this.#shown.is
  }
  held(by: number): void { const f = this.#f; if (!(by > 0) || (!f.on && !Object.keys(f.horses).length)) return; for (const k of Object.values(f.horses)) k.at = Math.min(this.#now, k.at + by); if (f.on) { f.on.since = Math.min(this.#now, f.on.since + by); if (f.on.trip) f.on.trip.start += by } this.#keep() }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#keep() }
  close(): void { this.#shown = undefined }
}
export { ROOM as HORSE_ROOM }
export type { RideMove }
