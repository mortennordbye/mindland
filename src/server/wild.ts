import { canReach, findPath, inCave, waterNear, type Pt } from '../shared/land.ts'
import { animalSpots, BIRDS, birdAt, ROAM, butterflies, BUTTERFLIES, butterflyAt, FRIEND, hogAt, hogName, hogWalkEnd, jumpOf, JUMP, seat, stayOf, stayStart, type Hog, type Letter } from '../shared/animals.ts'
import { DAY, dayNumber, dayOf, HOUR, hourOf, timeWords } from '../shared/clock.ts'
import { FINDS, isFruit, isLetter, LATE, lateFind, textOf } from '../shared/finds.ts'
import { degreesAt, frost, isLight, mist, moonLight, rainAt, rainbow, seasonOf, snowfall, yearAt, yearDay } from '../shared/seasons.ts'
import { homeAt, homesOf, outOf, walkable } from '../shared/made.ts'
import { aside, step } from './faults.ts'
import { lookPlace, sight, whereItIs } from './sights.ts'
import { plainOf, stuff } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { earlyWords } from '../shared/learns.ts'
import type { Firewood } from './firewood.ts'
import type { Learns } from './learns.ts'
import type { Eyes, Pets } from './pets.ts'
import { inSeason, sourcesNear } from '../shared/nature.ts'
import { poseAt, walkEnd, type Item, type State } from '../shared/state.ts'
import { landmarksNear, WET } from '../shared/landmarks.ts'
import { from, knownPlaces, placeCalled } from '../shared/seen.ts'
import { openedLand } from '../shared/terrain.ts'
import { cleanWords, visitorName } from './speech.ts'
import type { Clock } from './time.ts'
import { Beasts } from './beasts.ts'
import { ducksAt, out, sleepsIn } from '../shared/beasts.ts'

const LOOK = 40_000 // how often it looks round for something new
const PART = 'the hedgehog, the things that arrive and what he notices' // for the log
const AN_HOUR = 3, WAKES = 2 * HOUR // at most so many facts in one of his hours, and so long between two that end a rest
const LYING = 4, STAYS = 4 * DAY // things he never touched: how many, and how long
export const FULL = 5 // letters in the mailbox
const LETTERS = 12 // letters he took out and did not lay on a shelf or a table
const ROUND_DEN = 40, FROM_DEN = 60 // metres: so far from its den the hedgehog goes to look at a house, and so far it comes with him
const HIS_WATER = 60 // metres: water so near his home is where things for him come to the bank
const A_DAY = 9 // most trust in one day
const HEARS = 6 // metres: so near an animal hears a soft voice
const SEASON = { spring: 'It is spring. New leaves come out on the trees.', summer: 'It is summer. The days are long and the meadow is full of flowers.', autumn: 'It is autumn. The leaves turn yellow and red.', winter: 'It is winter. The days are short and the trees are almost bare.' }
const an = (name: string) => (/^[aeiou]/.test(name) ? 'an ' : 'a ') + name
const big = (text: string) => text[0]!.toUpperCase() + text.slice(1)
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
/** Is he in a house or in the cave? There he does not see the sky. */
export const indoors = (s: State, p: { x: number; z: number }) => inCave(p.x, p.z) || homeAt(s.built, p.x, p.z)?.kind === 'house' && homeAt(s.built, p.x, p.z)!.parts.some(b => b.what === 'roof' && b.left <= 0)
const near = (s: State, x: number, z: number) => { const all = knownPlaces(s).filter(p => p.name !== 'heap' && !p.name.startsWith('bed') && Math.hypot(p.at[0] - x, p.at[1] - z) < 25); return all.length ? `near the ${all.reduce((a, b) => (Math.hypot(b.at[0] - x, b.at[1] - z) < Math.hypot(a.at[0] - x, a.at[1] - z) ? b : a)).name}` : 'not far from you' }

/** What the world lets the animals do. */
export type Host = { readonly grown?: { by<R>(name: 'learns', what: (l: Learns) => R): R | undefined; by<R>(name: 'pets', what: (p: Pets) => R): R | undefined }; state: State; now(): number; clock: Clock; changed(event?: string): void; acts(a: State['activity']): void; held(): { id: string; name: string } | undefined; readonly making: { post(moved: boolean): 'new' | 'moved' | false; tries: { coneOn(tree: { x: number; z: number }): boolean; firewood: Firewood; look(name: string): { text: string; at: Pt } | undefined } } }

/** The hedgehog, the things that arrive, the letters, and what he notices of all this. No requests to Claude: habits and chance are enough. */
export class Wild {
  #w: Host
  #fun: (name: string, much: number) => void
  #stir: () => void
  #food: (name?: string) => string | undefined
  #timer: (() => void) | undefined
  #scare: (() => void) | undefined
  #looked: number
  #soft = -Infinity
  readonly beasts: Beasts

  /** fun: something is new to him. stir: it ends a rest. food: takes one piece of what he has to eat, and says what it was. */
  constructor(world: Host, fun: (name: string, much: number) => void, stir: () => void, food: (name?: string) => string | undefined) {
    this.#w = world
    this.#food = food
    this.#fun = fun
    this.#stir = stir
    this.#looked = world.now()
    this.beasts = new Beasts({
      host: world, notice: (...a) => this.#notice(...a), result: (text, event) => this.#result(text, event), near: (x, z) => near(this.#s, x, z), indoors: p => indoors(this.#s, p), hog: { go: (to, stay) => this.#go(to, 'ball', stay) },
    })
    this.#eyes = {
      notice: (...a) => this.#notice(...a), result: (text, event) => this.#result(text, event), near: (x, z) => near(this.#s, x, z), indoors: p => indoors(this.#s, p), arm: () => this.#arm(),
      parks: kind => { if (kind === FRIEND) this.#parks(); else this.beasts.parks(kind) },
      another: () => { this.beasts.anotherHog(); Object.assign(this.#d.hog, { name: null, trust: 10, met: false }) },
      gives: (whom, what) => this.offer(whom, 1.6, what), other: t => this.#find(t) ?? this.#missing(t) ?? undefined,
    }
    this.#arm()
  }
  #eyes: Eyes
  /** The animals of "pets", see pets.ts. undefined: it is off, or it says nothing to this. */
  #pets<R>(what: (p: Pets) => R): R | undefined { return this.#w.grown?.by('pets', p => { p.attach(this.#eyes); return what(p) }) }
  /** The hedgehog has chosen him: pets.ts moves it now, and here it stays in its den. */
  #parks() { const { den } = animalSpots(), now = this.#w.now(); Object.assign(this.#d.hog, { path: [den, [den[0] + 0.001, den[1]]], start: now - 1000, then: 'den', until: now + HOUR / 3 }) }

  get #s() { return this.#w.state }
  get #d() { return this.#w.state.wild }
  stop() { this.#timer?.(); this.#scare?.(); this.beasts.stop() }

  #arm(least = 0) {
    this.#timer?.()
    const now = this.#w.now()
    this.#timer = step(this.#w.clock, PART, () => Math.max(50, least, Math.min(this.#d.hog.until - now, this.#looked + LOOK - now, (this.#pets(p => p.due) ?? Infinity) - now)), () => this.#tick(), least => this.#arm(least))
  }

  #tick() {
    const now = this.#w.now()
    this.#pets(p => { if (now >= p.due) p.tick(now) })
    if (now >= this.#d.hog.until) { if (this.#pets(p => p.has(FRIEND))) this.#parks(); else this.#plan() }
    this.#roam(now)
    if (now >= this.#looked + LOOK) {
      const from = Math.max(this.#looked, now - 2 * LOOK)
      this.#looked = now
      this.#arrive()
      this.#closeness((now - from) / HOUR)
      this.beasts.closeness((now - from) / HOUR)
      this.#pets(p => p.closeness((now - from) / HOUR))
      this.#look(from)
      this.beasts.sees()
      this.#pets(p => p.sees())
    }
  }

  /** Birds come to where he is. The list is for all windows, so that they show the same birds. */
  #roam(now: number) {
    const d = this.#d, last = d.roam?.at(-1), { x, z } = poseAt(this.#s, now), [mx, mz] = openedLand().at, out = Math.hypot(x - mx, z - mz) > ROAM
    if (!last ? !out : now - last.at < 45_000 || (out ? !!last.far && Math.hypot(x - last.x, z - last.z) < 10 : !last.far)) return
    d.roam = [...(d.roam ?? []), out ? { at: now, x, z, far: true as const } : { at: now, x: mx, z: mz }].slice(-8)
  }

  // ---- what he notices

  #awake() { return this.#s.activity.kind !== 'sleep' && this.#s.activity.kind !== 'toilet' }

  /** A fact, told once. "every" keeps the same kind of fact away for some time. A rare one ends a rest. */
  #notice(kind: string, text: string, every: number, much: number, rare = false, event = text): boolean {
    const d = this.#d, now = this.#w.now()
    d.noticed = d.noticed.filter(t => now - t < HOUR)
    if (!this.#awake() || now - (d.told[kind] ?? -Infinity) < every || d.noticed.length >= AN_HOUR) return false
    d.told[kind] = now
    d.noticed.push(now)
    this.#tell(text)
    this.#fun(kind, much)
    if (rare && now - (d.told.wake ?? -Infinity) > WAKES) { d.told.wake = now; this.#stir() }
    this.#w.changed(event)
    return true
  }
  /** What comes from his own act is told always. */
  #result(text: string, event = text) { this.#tell(text); this.#w.changed(event) }
  #tell(text: string) { const d = this.#d; d.news = [...d.news.filter(n => n.text !== text), { at: this.#w.now(), text }].slice(-6) }

  /** Late in the autumn the land shows, step by step, that the year goes on. Each is true at this moment, and most of the time he hears of none. */
  sign(now: number) {
    const s = this.#s, d = this.#d, day = yearDay(now, s), y = yearAt(now, s), h = hourOf(now), light = isLight(now, s), lived = dayNumber(s.born, now)
    if (day < 28 || day > 45) return
    const tell = (kind: string, text: string, every: number) => { if (this.#notice(`sign ${kind}`, text, every, 12, true)) { d.told.sign = now; return true } }
    // Also in the dark, and before every other sign: he sees the white ground, and without the word he takes it for snow.
    if (frost(now, s) > 0.4 && tell('frost', 'Frost has come in the cold of the night. It lies thin and white on the grass, and the grass is stiff and breaks under your paws.', 2 * DAY)) return
    if (y.snow > 0.3 || now - (d.told.sign ?? -Infinity) < DAY / 3) return
    if (h > y.dusk - 0.5 && h < y.dusk + 1 && day > 30 && lived > 4 && tell('dark', 'The dark comes earlier than it did some days ago.', 4 * DAY)) return
    if (light && degreesAt(now, s) < 5 && tell('breath', 'Your breath stands white in front of your mouth.', 4 * DAY)) return
    if (light && y.leaves < 0.6 && lived > 4 && tell('leaves', 'Many leaves have fallen. You see more sky between the branches than some days ago.', 24 * DAY)) return
    if (!light || lived < 4) return
    // What he knows and what grows here now, but less than before.
    const less = (['nuts', 'roots', 'mushrooms', 'herbs'] as const).filter(k => { const is = inSeason(k, now, s); return is > 0 && is < 0.7 && inSeason(k, now - 3 * DAY, s) > is + 0.15 })
    const here = less.length ? sourcesNear([s.x, s.z], 10).find(o => less.some(k => k === o.what) && s.seen.things[o.id] !== undefined) : undefined
    if (here) tell(here.what, `There are fewer ${plainOf(here.what)} now than some days ago.`, 12 * DAY)
  }

  /** Everything new since the last look round. */
  #look(from: number) {
    const s = this.#s, d = this.#d, now = this.#w.now(), born = s.born
    if (!this.#awake()) return
    const me = poseAt(s, now), hog = hogAt(d.hog, now)
    for (const i of s.items) if (i.came && !i.mine && !isFruit(i.id) && far(i, me) < 6) this.#notice(i.id, `Something new lies ${near(s, i.x, i.z)}: ${an(i.name)}.`, Infinity, 20, true)
    if (hog.does !== 'den' && far(hog, me) < 7 && !sleepsIn(s, now)) {
      if (!d.hog.met) { if (this.#notice(FRIEND, `A ${FRIEND} comes through the grass ${near(s, hog.x, hog.z)}.`, Infinity, 25, true)) d.hog.met = true }
      else if (hog.does === 'sit' && far(hog, me) < 1.6) this.#notice('beside', `${this.name()} sits down beside you.`, 12 * HOUR, 15, true)
      else this.#notice(FRIEND, `${this.name()} is back, ${near(s, hog.x, hog.z)}.`, 12 * HOUR, 12, true)
    }
    const season = seasonOf(now, s)
    if (dayNumber(born, now) > 1 && isLight(now, s)) this.#notice(`it is ${season}`, SEASON[season], 24 * DAY, 10)
    if (snowfall(now, s) > 0.1) this.#notice('snow', 'Snow falls from the sky.', 6 * DAY, 25, true)
    if (indoors(s, me)) return
    this.sign(now)
    if (rainbow(now, s) > 0.5) this.#notice('rainbow', 'A rainbow stands over the trees.', DAY, 25, true)
    if (mist(now, s) > 0.6) this.#notice('mist', 'Mist lies over the grass.', 5 * DAY, 10)
    if (!isLight(now, s) && moonLight(now, s) > 0.96 && rainAt(now, s) === 0) this.#notice('moon', 'The full moon is over the trees.', 5 * DAY, 15)
    for (let i = 0; i < BIRDS.length; i++) {
      const b = birdAt(s, i, now)
      if (b?.perch && b.landed > from && far(b, me) < 6) this.#notice('bird', `${big(an(BIRDS[i]!))} lands ${b.perch.on}.`, 7 * HOUR, 10)
    }
    for (const n of new Set([Math.floor(from / JUMP), Math.floor(now / JUMP)])) { const j = jumpOf(n); if (j && j.at > from && j.at + 900 <= now && far(me, animalSpots().water) < animalSpots().water.r + 4) this.#notice('fish', 'A fish jumps out of the water and falls back.', DAY, 12) }
    if (butterflies(s, now)) for (let i = 0; i < BUTTERFLIES; i++) if (far(butterflyAt(i, now), me) < 1.5) this.#notice('butterfly', 'A butterfly flies round you.', 1.5 * DAY, 10)
  }

  /** Is one of this kind near him now? The same that stand in the list of the animals. */
  near(kind: string): boolean { return this.#near(() => '').some(t => { const name = t.replace(/ \(.*$/, ''); return !name.startsWith('nest of ') && (name === kind || name.endsWith(` ${kind}`)) }) }
  /** An animal is with him for which he can sit still: no bird, because one is always near. */
  get company(): boolean { const s = this.#s, d = this.#d, now = this.#w.now(), hog = hogAt(d.hog, now); return (hog.does !== 'den' && far(hog, poseAt(s, now)) < 6) || !!this.#pets(p => p.near(() => ''))?.length || this.beasts.near(() => '').some(t => !/^(nest of|duck|swallow|bat) /.test(t)) }
  #near(where: (x: number, z: number) => string): string[] {
    const s = this.#s, d = this.#d, now = this.#w.now(), me = poseAt(s, now), hog = hogAt(d.hog, now), animals: string[] = this.#pets(p => p.near(where)) ?? []
    const does = { walk: 'it walks', sniff: 'it looks for food', eat: 'it eats', drink: 'it drinks', look: 'it stands still', sit: 'it sits', ball: 'it is rolled up', den: '' }
    if (hog.does !== 'den' && far(hog, me) < 6) animals.push(`${d.hog.name ? `${d.hog.name} the ${FRIEND}` : FRIEND} (${where(hog.x, hog.z)}, ${does[hog.does]})`)
    for (let i = 0; i < BIRDS.length; i++) { const b = birdAt(s, i, now); if (b?.perch && far(b, me) < 5) animals.push(`${BIRDS[i]} (${b.perch.on}, ${where(b.x, b.z)})`) }
    animals.push(...this.beasts.near(where))
    return animals
  }
  /** For describe(): the facts he has not been told, then the animals near him. */
  tell(where: (x: number, z: number) => string): { news: string; near: string } {
    const s = this.#s, d = this.#d, now = this.#w.now(), animals = this.#near(where)
    const news = d.news.map(n => `${now - n.at > HOUR / 2 ? `Earlier, ${timeWords(n.at)}: ` : ''}${n.text}\n`).join('')
    this.#read = d.news
    return {
      news,
      near: [
        d.mail.length && this.#box && `The flag of the mailbox is up: ${d.mail.length === 1 ? 'a letter is' : `${d.mail.length} letters are`} in it.`, yearAt(now, s).snow > 0.5 && 'Snow lies on the ground.',
        animals.length && `Animals near you: ${animals.slice(0, 4).join('; ')}.`,
      ].filter(Boolean).map(t => `\n${t}`).join(''),
    }
  }
  #read: { at: number; text: string }[] = []
  /** The news of the last tell() has reached him. */
  told() { const d = this.#d; d.news = d.news.filter(n => !this.#read.includes(n)); this.#read = [] }
  name() { return big(hogName(this.#d)) }
  get #box() { return this.#s.built.some(b => b.what === 'mailbox') }

  // ---- the hedgehog

  /** The ground with the things that he built on it. */
  get #land() { return walkable(this.#s.built) }

  /** It is out in the morning and before the night, only at midday in winter, and not in the rain. */
  #hours(now: number) {
    const s = this.#s, y = yearAt(now, s), h = hourOf(now)
    if (rainAt(now, s) > 0.3) return false
    return y.snow > 0.3 ? h > 11 && h < 14.5 : (h > y.dawn + 0.6 && h < y.dawn + 4) || (h > y.dusk - 4.5 && h < y.dusk + 1)
  }

  #go(to: Pt, then: Hog['then'], stay: number) {
    const g = this.#d.hog, now = this.#w.now(), p = hogAt(g, now), inside = p.does === 'den', home = then === 'den', { den: DEN, door: DOOR } = animalSpots()
    const path = findPath(inside ? DOOR : [p.x, p.z], home ? DOOR : to, this.#land)
    if (inside) path.unshift(DEN)
    const end = path.at(-1)!, there = !home || Math.hypot(end[0] - DOOR[0], end[1] - DOOR[1]) < 0.5
    if (home && there) path.push(DEN)
    Object.assign(g, { path, start: now, then: there ? then : 'sniff' }) // from far away it goes home in parts, and never straight through a tree or the water
    g.until = hogWalkEnd(g) + (there ? stay : 2000)
    this.#w.changed()
    this.#arm()
  }

  #stand(then: Hog['then'], stay: number, to?: { x: number; z: number }) {
    const g = this.#d.hog, now = this.#w.now(), p = hogAt(g, now), a = to ? Math.atan2(to.x - p.x, to.z - p.z) : p.heading
    Object.assign(g, { path: [[p.x, p.z], [p.x + Math.sin(a) * 0.001, p.z + Math.cos(a) * 0.001]], start: now, then, until: now + stay })
    this.#w.changed()
    this.#arm()
  }

  /** The next thing it does. */
  #plan() {
    const s = this.#s, g = this.#d.hog, now = this.#w.now(), at = hogAt(g, now), me = poseAt(s, now), lies = (i: Item) => isFruit(i.id) && i.id !== s.holding && !i.on
    if (at.does === 'eat') {
      const bite = s.items.find(i => lies(i) && far(i, at) < 0.6)
      if (bite) {
        s.items = s.items.filter(i => i !== bite)
        if (far(me, at) < 6 && this.#awake()) { this.#trust(7); this.#with(6); this.#result(`${this.name()} ate the food.`); this.#w.grown?.by('learns', l => l.sawEat(FRIEND, bite.what ?? 'fruit', now)) } else this.#trust(2)
      }
    }
    const bed = this.beasts.hogSleeps()
    if (bed === 'yes') { g.until = now + HOUR / 3; return }
    if (bed !== 'no') return this.#go(bed, 'ball', HOUR / 2)
    if (!this.#hours(now) || (at.does === 'ball' && g.trust < 20 && Math.random() < 0.5)) {
      if (at.does === 'den') { g.until = now + HOUR / 3; return }
      return this.#go(animalSpots().door, 'den', HOUR / 2)
    }
    if (at.does === 'den' && Math.random() < 0.5) { g.until = now + HOUR / 4; return } // not always at the same minute
    const [dx, dz] = animalSpots().door, home = (p: { x: number; z: number }, most: number) => far(p, { x: dx, z: dz }) < most
    const food = s.items.find(i => lies(i) && far(i, at) < 7 && home(i, FROM_DEN) && !this.#land.blocked(i.x, i.z))
    if (food) { const d = far(food, at) || 1, k = Math.min(0.24, d) / d; return this.#go([food.x + (at.x - food.x) * k, food.z + (at.z - food.z) * k], 'eat', 20_000) }
    const quiet = this.#awake() && s.activity.kind !== 'walk' && !indoors(s, me)
    if (quiet && home(me, FROM_DEN) && g.trust > 50 && far(me, at) < 5 + g.trust / 10 && Math.random() < 0.7) { // it comes to him and stays
      const gap = g.trust > 75 ? 0.6 : 1.1
      if (far(me, at) > gap + 0.4) for (let i = 0; i < 8; i++) { const a = me.heading + (i % 2 ? -1 : 1) * (0.7 + i * 0.35), p: Pt = [me.x + Math.sin(a) * gap, me.z + Math.cos(a) * gap]; if (!this.#land.blocked(...p)) return this.#go(p, 'sit', 90_000) }
      return this.#stand('sit', 60_000, me)
    }
    const spots = [...animalSpots().rounds, ...homesOf(s.built).filter(h => home(h, ROUND_DEN)).map(h => ({ at: outOf(h, 0.8, 2.6), then: 'look' as const }))].filter(p => !this.#land.blocked(...p.at)).filter(p => far({ x: p.at[0], z: p.at[1] }, me) > (g.trust > 50 ? 0.8 : 3) && far({ x: p.at[0], z: p.at[1] }, at) > 1), fire = s.fires.find(f => f.until > now && far(f, at) < 14), warm: Pt = fire ? [fire.x + 0.75, fire.z + 0.75] : [at.x, at.z]
    if (fire && g.trust > 35 && !this.#land.blocked(...warm) && Math.random() < 0.4) return this.#go(warm, 'sit', 120_000)
    const spot = spots[Math.floor(Math.random() * spots.length)]
    if (spot) this.#go([spot.at[0] + Math.random() * 0.3, spot.at[1] - Math.random() * 0.3], spot.then, 25_000 + Math.random() * 50_000)
    else this.#stand('sniff', 30_000)
  }

  #trust(much: number) {
    const g = this.#d.hog, day = dayOf(this.#w.now())
    if (g.day !== day) Object.assign(g, { day, gained: 0 })
    const add = much > 0 ? Math.min(much, A_DAY - g.gained) : much // it takes days, whatever he does
    if (add > 0) g.gained += add
    g.trust = Math.min(100, Math.max(0, g.trust + add))
  }

  /** Being quiet near it is enough, but it takes long. */
  #closeness(hours: number) {
    const s = this.#s, g = hogAt(this.#d.hog, this.#w.now())
    if (g.does !== 'den' && g.does !== 'ball' && s.activity.kind !== 'walk' && this.#awake() && far(s, g) < 4) { this.#trust(6 * hours); if (g.does !== 'walk') this.#with((g.does === 'sit' && far(s, g) < 1.6 ? 24 : 10) * hours) }
  }
  /** It is small company, and more when the two know each other. It never takes the place of a voice. */
  #with(much: number) {
    const b = this.#s.body, t = this.#d.hog.trust, most = 15 + 0.35 * t
    if (t >= 20 && b.company < most) b.company = Math.min(most, b.company + (much * t) / 100)
  }

  /** He walks: birds on the way fly up, and the hedgehog may be afraid. Called at the start of each walk. */
  walks() { aside(PART, () => this.#passes()) }
  #passes() {
    this.#scare?.()
    this.beasts.walks()
    this.#pets(p => p.walks())
    const s = this.#s, d = this.#d, a = s.activity, now = this.#w.now()
    if (a.kind !== 'walk') return
    const end = walkEnd(a)
    /** The first time on this walk when he is near it. */
    const first = (at: (t: number) => { x: number; z: number } | null, reach: number) => { for (let t = now; t <= end + 200; t += 200) { const p = at(t); if (p && far(p, poseAt(s, t)) < reach) return t } }
    for (let i = 0; i < BIRDS.length; i++) for (let n = stayOf(i, now); n <= stayOf(i, end); n++) {
      const p = seat(s, i, n)
      if (!p || p.y > 3.5 || d.flushed[i]?.[0] === n) continue
      const t = first(t => (stayOf(i, t) === n && t > stayStart(i, n) ? birdAt(s, i, t)?.perch ?? null : null), a.soft ? 0.9 : 2.2)
      if (t) { d.flushed[i] = [n, t]; break }
    }
    const g = d.hog, at = hogAt(g, now)
    if (at.does === 'den' || sleepsIn(s, now)) return
    const it = a.to === hogName(d), reach = a.soft ? (g.trust < 25 ? 0.6 : 0) : g.trust < 30 ? 2.4 : g.trust < 60 ? 1.4 : 0
    if (it && at.does !== 'ball') this.#stand('look', Math.max(20_000, end - now + 25_000), s) // it stops and looks who comes
    const t = reach ? first(t => hogAt(g, t), reach) : undefined
    if (t) this.#scare = step(this.#w.clock, PART, () => t - now, () => {
      if (hogAt(g, this.#w.now()).does === 'den') return
      this.#stand('ball', 35_000)
      this.#trust(a.soft ? 0 : it ? (grows('sense') ? -2 : -6) : grows('sense') ? -0.5 : -1)
      if (it) this.#result(`${this.name()} rolled up into a ball when you came.`)
    })
  }

  /** Birds near him are a little company when he speaks to them or feeds them, less than the hedgehog that knows him. Once in half an hour. */
  #birds() {
    const b = this.#s.body, now = this.#w.now(), most = 20
    if (b.company >= most || now - this.#sang < HOUR / 2 || !BIRDS.some((_, i) => { const o = birdAt(this.#s, i, now); return !!o?.perch && far(this.#s, o) < 9 })) return
    this.#sang = now; b.company = Math.min(most, b.company + 4)
  }
  #sang = 0

  /** What he says near it. A soft voice is good, a loud one is not. */
  said(text: string): string | undefined {
    const heard = this.#pets(p => p.said(text)) ?? this.#hears(text)
    this.#birds()
    this.beasts.said(text)
    const now = this.#w.now(), g = hogAt(this.#d.hog, now)
    if (g.does === 'den' || far(this.#s, g) > (grows('sense') ? HEARS : 4)) return heard
    if (text.includes('!') || (text.length > 6 && text === text.toUpperCase())) { this.#trust(-3); if (this.#d.hog.trust < 50) this.#stand('ball', 20_000) }
    else if (now - this.#soft > HOUR / 2) { this.#soft = now; this.#trust(2) }
    return heard
  }

  /** With "pets": one of the old animals, when he names it and it is near. It hears him, and he sees that. */
  #hears(text: string): string | undefined {
    if (!grows('pets') || text.includes('!') || (text.length > 6 && text === text.toUpperCase()) || /\b(go|get|keep|stay) (away|off|out|back)\b|\b(leave|shoo|scram|stop)\b/i.test(text)) return // a loud or an angry voice
    const own = this.#d.hog.name, words = [...(own && text.toLowerCase().includes(own.toLowerCase()) ? [own] : []), ...(text.toLowerCase().match(/\p{L}+/gu) ?? [])].filter(o => o !== 'fish' && o !== 'birds')
    for (const o of words) { const it = this.#find(o); if (it && !this.#hides(it.name) && Math.hypot(it.at[0] - this.#s.x, it.at[1] - this.#s.z) < HEARS) return `${big(it.name)} turns ${/duck|magpie|bird|tit|robin|sparrow|crow|jay|owl/.test(it.name) ? `${it.name.includes('duck') ? 'her' : 'its'} head` : 'its ears'} to you.` }
    return undefined
  }

  /** Its face cannot be seen: it is rolled up, it sleeps, or its head is under the water. A frog shows nothing at all. */
  #hides(name: string): boolean {
    const now = this.#w.now(), kind = this.beasts.kind(name)
    if (name === hogName(this.#d)) return ['ball', 'den'].includes(hogAt(this.#d.hog, now).does)
    return kind === 'frog' || (kind === 'duck' ? (ducksAt(this.#s, now)[0]?.dips ?? 0) > 0 : out(this.#s, now).some(o => o.kind === kind && ['sleep', 'fly', 'climb'].includes(o.at.does)))
  }

  // ---- what he can do with animals and things

  /** An animal by its name: where it is, and where to stand to be near it. */
  find(target: string): { name: string; at: Pt; stand: Pt; on?: string } | null {
    return this.#pets(p => p.find(target)) ?? this.#find(target)
  }
  #find(target: string): { name: string; at: Pt; stand: Pt; on?: string } | null {
    const s = this.#s, d = this.#d, now = this.#w.now(), hog = hogAt(d.hog, now), t = target.toLowerCase(), own = d.hog.name?.toLowerCase()
    const by = (x: number, z: number, gap: number): Pt => { const l = Math.hypot(s.x - x, s.z - z) || 1, k = Math.min(gap, l) / l; return [x + (s.x - x) * k, z + (s.z - z) * k] }
    if (t === FRIEND || (own && [own, `${own} the ${FRIEND}`].includes(t))) return hog.does === 'den' || far(hog, s) > 14 ? null : { name: hogName(d), at: [hog.x, hog.z], stand: by(hog.x, hog.z, 0.7) }
    if (t === 'fish') { const w = animalSpots().water, l = far(s, w) || 1, k = Math.min(1, w.r / l), beside = waterNear(s.x, s.z, 1.3); return l > 40 && !beside ? null : beside && l > w.r + 4 ? { name: 'the fish', at: beside, stand: [s.x, s.z] } : { name: 'the fish', at: [w.x + (s.x - w.x) * k * 0.6, w.z + (s.z - w.z) * k * 0.6], stand: beside ? [s.x, s.z] : w.stand } }
    const [bird] = BIRDS.map((name, i) => ({ name, b: birdAt(s, i, now) })).filter(o => o.b?.perch && (t === 'bird' || t === 'birds' || t === o.name)).sort((a, b) => far(a.b!, s) - far(b.b!, s))
    return bird ? { name: `the ${bird.name}`, at: [bird.b!.x, bird.b!.z], stand: by(bird.b!.x, bird.b!.z, bird.b!.perch!.low ? 1.3 : 0.6), on: bird.b!.perch!.on } : this.beasts.find(target)
  }
  /** What to answer for an animal that is not in sight, or null when it is no animal at all. */
  missing(target: string): string | null {
    return this.#pets(p => p.missing(target)) ?? this.#missing(target)
  }
  #missing(target: string): string | null {
    const own = this.#d.hog.name
    if (own && own.toLowerCase() === target.toLowerCase()) return `You do not see ${own} now.`
    const kind = this.beasts.kind(target)
    if (kind) return `You do not see ${/^(the )?[A-Z]/.test(target) ? target : `a ${kind}`} now.`
    return this.#kind(target) ? `You do not see ${/^(fish|birds)$/i.test(target) ? `any ${target}` : `a ${target}`} now.` : null
  }
  #kind(target: string) { return target.toLowerCase() === FRIEND || /^(birds?|fish)$/i.test(target) || (BIRDS as readonly string[]).includes(target.toLowerCase()) }

  /** What he sees when he looks closely. */
  look(target: string): { text: string; at: Pt } | string {
    const s = this.#s, d = this.#d, item = s.items.find(i => i.name === target && i.id === s.holding) ?? s.items.filter(i => i.name === target).sort((a, b) => far(a, s) - far(b, s))[0]
    if (item) {
      if (s.holding !== item.id && far(item, s) > 3) return `The ${target} is too far away to see it well.${whereItIs(s, [item.x, item.z], false, false)}`
      const letter = d.read[item.id]
      return { text: letter ? this.#quote(letter) : (!item.what && textOf(item.id)) || `It is ${an(item.name)}.`, at: s.holding === item.id ? [s.x, s.z] : [item.x, item.z] }
    }
    if (/^splinters?\b.*\b(palm|paw|hand|finger|skin)/i.test(target)) return { text: 'The skin of your paw is whole. There is no splinter in it.', at: [s.x, s.z] } // an older world said that one sat there, and he can still remember it
    const made = this.#w.making.tries.look(target) ?? this.#pets(p => p.look(target)) ?? this.beasts.look(target)
    if (made) return made
    const place = placeCalled(s, target)
    if (place) { const p = from(s, place, target); return { text: lookPlace(s, this.#w.now(), p), at: p.at } }
    const found = this.find(target)
    if (!found) return this.missing(target) ?? sight(s, this.#w.now(), target, t => this.#w.making.tries.coneOn(t), t => this.#w.making.tries.firewood.on(t))
    const hog = hogAt(d.hog, this.#w.now()), t = d.hog.trust
    if (found.name === hogName(d)) return {
      at: found.at,
      text: hog.does === 'ball' ? 'It is a ball of brown spines. You cannot see its face.' : `It has a brown coat of spines, a pale face, a black wet nose and small round ears.${yearAt(this.#w.now(), s).snow < 0.1 ? ' There is dark earth on its nose.' : ''} ${
        t < 25 ? (grows('learns') ? earlyWords(t, hog.does !== 'walk') : 'It watches you and keeps away.') : t < 50 ? 'It sniffs towards you, and goes on with what it does.' : t < 75 ? 'It looks up at you and stays calm.' : 'It knows you. It comes close when you are still.'}`,
    }
    if (found.name === 'the fish') return { at: found.at, text: far(s, animalSpots().water) < animalSpots().water.r + 6 ? 'Red, white and golden fish swim slowly round in the water.' : 'You see only the water here.' }
    const what: Record<string, string> = { robin: 'A small brown bird with an orange breast.', 'blue tit': 'A tiny bird with a blue back and a yellow breast.', blackbird: 'A black bird with a yellow beak.', sparrow: 'A small brown and grey bird.' }, picks = found.on === 'on the grass' && yearAt(this.#w.now(), s).snow < 0.1 ? ' What it picks out of the grass is smaller than the tip of your claw.' : ''
    return { at: found.at, text: `${what[found.name.slice(4)]!}${picks}` }
  }

  nameIt(animal: string, name: string): string {
    const d = this.#d, t = animal.toLowerCase(), n = name.replace(/[^\p{L}\p{M}\p{N}' -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24).trim()
    const taken = !n || this.#kind(n) || !!placeCalled(this.#s, n) || this.#s.items.some(i => i.name === n.toLowerCase()), used = taken || n.toLowerCase() === d.hog.name?.toLowerCase() || !!this.beasts.kind(n), other = this.#pets(p => p.nameIt(animal, used ? '' : n, name)) ?? this.beasts.nameIt(animal, this.#pets(p => p.kind(n)) || taken || n.toLowerCase() === d.hog.name?.toLowerCase() ? '' : n, name)
    if (other) return other
    if (t !== FRIEND && t !== d.hog.name?.toLowerCase()) return this.#kind(animal) ? `You cannot tell one ${animal.replace(/s$/, '')} from another.` : `There is no "${animal}" to name.`
    if (!d.hog.met) return `You have not seen a ${FRIEND} yet.`
    if (taken || this.beasts.kind(n)) return `"${name.slice(0, 40)}" cannot be its name.`
    d.hog.name = n
    this.#w.changed(`Named the ${FRIEND} ${n}`)
    return `The ${FRIEND} is ${n} now.`
  }

  /** A piece of food from his paw, from what he has with him, or from what grows within reach. */
  #piece(name?: string): Item | null {
    const s = this.#s, held = this.#w.held()
    if (held && isFruit(held.id) && (!name || (s.items.find(i => i.id === held.id)?.what ?? 'fruit') === name)) return s.items.find(i => i.id === held.id) ?? null
    const what = this.#food(name)
    if (!what) return null
    let n = 1
    while (s.items.some(o => o.id === `fruit${n}`)) n++
    s.items.push({ id: `fruit${n}`, name: stuff(what).one.replace(/^(handful|bunch) of /, 'piece of '), x: s.x, z: s.z, came: this.#w.now(), ...(what !== 'fruit' && { what }) })
    return s.items.at(-1)!
  }

  /** what: the food that he names. Without it he gives the first that he has. */
  offer(animal: string, reach: number, what?: string): string {
    const other = this.#pets(p => p.offer(animal, k => this.#piece(what ?? k), what !== undefined)) ?? this.beasts.offer(animal, () => this.#piece(what))
    if (other) return other
    const s = this.#s, d = this.#d, now = this.#w.now(), found = this.find(animal)
    if (!found) return this.missing(animal) ?? `There is no "${animal}" here.`
    const hog = found.name === hogName(d), fish = found.name === 'the fish', water = fish ? waterNear(s.x, s.z, reach) : null, away = Math.hypot(found.at[0] - s.x, found.at[1] - s.z)
    if (fish && !water) return 'There is no water within reach.'
    if (!fish && away > (hog ? 5 : 9)) return `${big(found.name)} is too far away.`
    const fruit = this.#piece(what)
    if (!fruit) return 'You have no food, and there is none within reach.'
    if (s.holding === fruit.id) s.holding = null
    const a = Math.atan2(found.at[0] - s.x, found.at[1] - s.z), l = Math.min(0.6, away / 2), p: Pt = [s.x + Math.sin(a) * l, s.z + Math.cos(a) * l]
    if (!hog) {
      const at = water ?? p
      s.items = s.items.filter(i => i !== fruit)
      d.fed = [...d.fed.filter(f => now - f.at < 20 * 60_000), { at: now, x: at[0], z: at[1] }].slice(-4)
      this.#fun(`food for ${fish ? 'fish' : 'birds'}`, 12)
      if (!fish) this.#birds()
      this.#w.changed(`Gave food to ${fish ? 'the fish' : 'the birds'}`)
      return fish ? found.at[0] === water![0] ? 'You threw small bits of food into the water. They sink.' : 'You threw small bits of food into the water. The fish come up to eat.' : 'You left small bits of food on the grass for the birds.'
    }
    Object.assign(fruit, { x: p[0], z: p[1], came: now })
    this.#w.changed(`Put food on the grass for ${found.name}`)
    this.#stand('look', d.hog.trust < 30 ? 15_000 : 3000, s) // it waits, and then it comes
    return `You put the food on the grass. ${this.name()} looks at it.`
  }

  /** Does he live somewhere else now? Then he has been at the other home in the mornings, for 2 days and longer, and not at the one with the box. */
  #moved(now: number): boolean {
    const s = this.#s, told = this.#d.told, box = s.built.find(b => b.what === 'mailbox')
    if (!box) return false
    if (far(box, s) < 25) { delete told['other home']; return false }
    if (!homesOf(s.built).some(h => far(h, s) < 6)) return false
    return now - (told['other home'] ??= now) > 2 * DAY
  }

  // ---- things that arrive

  #arrive() {
    const s = this.#s, d = this.#d, now = this.#w.now()
    const old = s.items.filter(i => i.came && !i.mine && i.id !== s.holding && !i.on && now - i.came > (isFruit(i.id) ? DAY : STAYS) && far(i, s) > 3)
    if (old.length) { s.items = s.items.filter(i => !old.includes(i)); for (const i of old) if (!(i.id in d.told)) d.gone = d.gone.filter(id => id !== i.id); else delete d.told[i.id]; this.#w.changed() }
    const h = hourOf(now)
    const was = h > 5.5 && h < 9 && dayNumber(s.born, now) > 2 && this.#w.making.post(this.#moved(now))
    if (was) {
      this.#notice('mailbox', `${was === 'new' ? 'A post with a small box on it stands near your home. Nobody was there when it came.' : 'The post with the small box stands near this home now. Nobody was there when it came.'}${d.mail.length ? ' Its flag is up: there is a letter in it.' : ''}`, 0, 25, true)
      this.#w.changed('A mailbox stands near the home')
    }
    if (now < d.next) return
    const here = new Set(s.items.map(i => i.id)), left = FINDS.filter(f => !here.has(f.id) && !d.gone.includes(f.id))
    d.next = now + (left.length ? 0.7 + 1.5 * Math.random() : 6 + 12 * Math.random()) * DAY // the first year is full of them. After that they are rare, but they never end
    if (s.items.filter(i => i.came && !i.mine && !isFruit(i.id)).length >= LYING) return
    let f = left[Math.floor(Math.random() * left.length)]
    const names = new Set([...s.items.map(i => i.name), ...d.gone.filter(id => id.includes('~')).map(id => lateFind(Number(id.split('~')[1])).name)])
    for (let i = 0; !f && i < 60; i++) { const one = lateFind(Math.floor(Math.random() * LATE)); if (!here.has(one.id) && !d.gone.includes(one.id) && (i >= 40 || !names.has(one.name))) f = one } // two can differ only in their knots. He gets a name again only when others are hard to find
    const lives = homesOf(s.built)[0]
    if (f?.where === 'pool' && lives && far(s, lives) > HIS_WATER) { d.next = now + HOUR; return } // it comes when he is at home again
    const at = f && this.#spot(f.where)
    if (!f || !at) return
    d.gone = [...d.gone, f.id].slice(-(FINDS.length + 400))
    s.items.push({ id: f.id, name: f.name, x: at[0], z: at[1], came: now })
    this.#w.changed()
  }

  /** The bank where things for him come out of the water: at the fish when he lives near them, else at the water that is nearest to his home. */
  #bank(home: Pt, can: (p: Pt) => boolean): { x: number; z: number; r: number } | undefined {
    const w = animalSpots().water
    if (w.r && Math.hypot(w.x - home[0], w.z - home[1]) < HIS_WATER) return w
    const near = landmarksNear(...home, HIS_WATER).find(l => WET.has(l.name) && can(l.stand))
    return near && { x: near.stand[0], z: near.stand[1], r: 0 }
  }
  /** A free spot that he can walk to, at the water or round his home, and not under his eyes. */
  #spot(where: 'pool' | 'garden'): Pt | null {
    const s = this.#s, home = homesOf(s.built)[0], me: Pt = home ? outOf(home, 0, home.kind === 'house' ? 2.6 : 1.6) : openedLand().at, can = canReach(me, this.#land)
    const w = where === 'pool' ? this.#bank(me, can) : { x: me[0], z: me[1], r: 5 }
    if (!w) return null
    for (let i = 0; i < 200; i++) {
      const a = Math.random() * 6.283, r = w.r + Math.random() * (where === 'pool' ? 5 : 10), x = Math.round((w.x + Math.cos(a) * r) * 100) / 100, z = Math.round((w.z + Math.sin(a) * r) * 100) / 100
      if (this.#land.blocked(x, z) || !!homeAt(s.built, x, z, 0.5) || far({ x, z }, this.#s) < 3 || (where === 'pool' && !waterNear(x, z, 0.7))) continue
      if (can([x, z])) return [x, z]
    }
    return null
  }

  // ---- letters

  /** A letter from a window. Before he has a mailbox it waits. False when there are too many. */
  post(text: string, from: string): boolean {
    const d = this.#d
    if (d.mail.length >= FULL) return false
    d.mail.push({ at: this.#w.now(), from: visitorName(from, this.#s.name), text })
    if (d.mail.length > 1 || !this.#box || !this.#notice('letter', 'The flag of the mailbox goes up. A letter is in it.', 0, 20, true)) this.#w.changed()
    return true
  }

  /** The words are from outside: in quotes, and without quotes of their own, so that they cannot look like a fact. */
  #quote(l: Letter) { return `The letter${l.from ? ` is from "${cleanWords(l.from)}". It` : ''} says: "${cleanWords(l.text)}"` }

  letterIn(id: string) { const l = this.#d.read[id]; return l ? this.#quote(l) : '' }
  read(): string {
    const s = this.#s, d = this.#d, held = this.#w.held()
    if (!d.mail.length) return 'The mailbox is empty.'
    if (held) return `Your paws are full. You hold the ${held.name}.`
    const letter = d.mail.shift()!, base = `letter of day ${dayNumber(s.born, letter.at)}`
    let n = 1, k = 1, name = base
    while (d.read[`letter${n}`]) n++
    while (s.items.some(i => i.name === name)) name = `${base} (${++k})`
    const id = `letter${n}`
    s.items.push({ id, name, x: s.x, z: s.z, came: this.#w.now(), mine: true })
    s.holding = id
    d.read[id] = letter
    s.body.company = Math.max(s.body.company, Math.min(55, s.body.company + 12)) // words on paper are a little company
    const loose = s.items.filter(i => isLetter(i.id) && !i.on && i.id !== id)
    for (const i of loose.slice(0, Math.max(0, loose.length + 1 - LETTERS))) { s.items = s.items.filter(o => o !== i); delete d.read[i.id] }
    this.#w.changed('Read a letter')
    return `${this.#quote(letter)} You hold the letter.`
  }

  write(text: string): string {
    this.#d.answers = [...this.#d.answers, { at: this.#w.now(), text: text.slice(0, 1500) }].slice(-5)
    this.#w.changed('Put a letter in the mailbox')
    return 'Your letter is in the mailbox. Whoever writes to you can take it.'
  }
}
