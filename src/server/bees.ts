/**
 * Wild bees and what he does with them: the hum in an old tree, the way that they fly, the combs that he takes with or without smoke, a winter without honey, the swarm in the early summer, a hive that he puts there, and wax, candles and their light.
 * bees.json in the folder of his life holds the trees where he took something, his hives and the candles that burn. An older program does not read it, and nothing in his world names it. Honeycomb, honey, wax, candle and hollow log are kinds like any other. Only with "bees". The rules are in src/shared/bees.ts.
 */
import { join } from 'node:path'
import { stepOf } from '../shared/age.ts'
import { ALSO, after, beeTreesNear, BEES, BURN_MS, CANDLE, candleNear, COMB, DEEP, FILLS, flying, HANGS_FOR, HELPS, HOLE, HONEY, isComb, isWinter, keyOf, LOG, MOST, putCandles, SMOKE, SMOKES, SWARMS, TAKES, WAX, wild, WINTER, type BeeHome, type BeesShown, type Candle } from '../shared/bees.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { nameStuff, parse, some, stuff, type Action, type Have } from '../shared/craft.ts'
import { blocked, connected, treesNear, waterNear, type Place, type Pt } from '../shared/land.ts'
import { distanceTo, exposure, homeAt, homesOf } from '../shared/made.ts'
import type { Kind } from '../shared/matter.ts'
import { sourcesNear } from '../shared/nature.ts'
import { isLight, rainAt, YEAR, yearDay } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { terrain, type Tree } from '../shared/terrain.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { sideOf } from './sights.ts'
import type { Hands } from './stone.ts'
import type { Try } from './trying.ts'

/** comb: how many combs with honey, at this time. dead: when the last one starved. */
type Colony = { comb: number; at: number; dead?: number; smoke?: number }
/** A hive that he put there. since: when bees moved in. Without it nobody lives there. */
type Hive = Colony & { x: number; z: number; turn: number; of: 'basket' | 'log'; since?: number; left?: 'flowers' | 'rain' }
type Swarm = { x: number; z: number; y: number; at: number; year: number; gone?: true }
/** knows: the trees that he found. burnt: how much of the candle that he blew out is gone, in ms. */
export type BeesFile = { v: 1; trees: Record<string, Colony>; hives: Hive[]; candles: Candle[]; knows: string[]; swarm?: Swarm; burnt?: number }
const REACH = 2.1, HEARS = 15, FLOWN = 130, KEPT = 60, MOST_HIVES = 12, MOST_CANDLES = 24
const OFTEN = 72, SOMETIMES = 48
const plain = (t = '') => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim()
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const colony = (c: Partial<Colony> | null | undefined): c is Colony => !!c && typeof c === 'object' && isNumber(c.comb) && c.comb >= 0 && c.comb <= MOST && isNumber(c.at) && [c.dead, c.smoke].every(n => n === undefined || isNumber(n))
const FAR = 1e5 // metres: nothing of his is so far away
const placed = (o: { x?: unknown; z?: unknown } | null | undefined): boolean => !!o && typeof o === 'object' && isNumber(o.x) && isNumber(o.z) && Math.abs(o.x) < FAR && Math.abs(o.z) < FAR
const rows = <T>(v: unknown): T[] => (Array.isArray(v) ? v as T[] : [])
/** What smokes and does not burn with a flame. */
const smoulders = (k: string) => { const s = stuff(k); return !s.tool && !s.food && !!s.burns && ((s.leafy ?? 0) > 0 || !!s.tinder || k === 'bark') }
const isWick = (k: string) => ['thread', 'rope', 'vine'].includes(k) || !!stuff(k).spun
const WALLED = /\b(shelter|roof|walls?|floor|house|garden|food|fish|berries|carry|table|shelf)\b/

/** A place where bees live or lived: a tree or a hive of his. */
type Home = { key: string; x: number; z: number; r: number; tree?: Tree; hive?: Hive; c: Colony; off: number }

export class Bees implements Part {
  readonly name = 'bees' as const
  hands: Hands | undefined
  #b: Body
  #file: string
  #f: BeesFile
  #shown: BeesShown = { key: '', homes: [], candles: [] }
  #near: { x: number; z: number; all: Tree[] } | undefined
  #looked = -Infinity
  #words = false
  #sane = false
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'bees.json')
    const f = loadPart<BeesFile>(this.#file), w = f?.swarm
    this.#f = {
      v: 1, trees: Object.fromEntries(Object.entries(f?.trees && typeof f.trees === 'object' ? f.trees : {}).filter(([k, c]) => /^-?[\d.]+,-?[\d.]+$/.test(k) && colony(c))),
      hives: rows<Hive>(f?.hives).filter(h => placed(h) && colony(h) && isNumber(h.turn) && (h.of === 'basket' || h.of === 'log') && (h.since === undefined || isNumber(h.since))).slice(0, MOST_HIVES),
      candles: rows<Candle>(f?.candles).filter(c => placed(c) && isNumber(c.until)).slice(0, MOST_CANDLES), knows: rows<string>(f?.knows).filter(k => typeof k === 'string').slice(-KEPT),
      ...(w && placed(w) && isNumber(w.at) && isNumber(w.y) && isNumber(w.year) && { swarm: w }), ...(isNumber(f?.burnt) && { burnt: f.burnt }),
    }
    putCandles(this.#f.candles)
  }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }

  // ---- where they live

  #trees(): Tree[] { const s = this.#s; if (!this.#near || Math.hypot(this.#near.x - s.x, this.#near.z - s.z) > 6) this.#near = { x: s.x, z: s.z, all: beeTreesNear(s.x, s.z, FLOWN + 10) }; return this.#near.all }
  /** How the bees of this tree are now. Nobody writes down a tree that he never touched. */
  #of(t: { x: number; z: number }): Colony { return this.#f.trees[keyOf(t)] ?? { comb: wild(yearDay(this.#now, this.#s)), at: this.#now } }
  #homes(far: number): Home[] {
    const s = this.#s, off = (o: { x: number; z: number }, r: number) => Math.hypot(o.x - s.x, o.z - s.z) - r
    return [
      ...this.#trees().map(t => ({ key: keyOf(t), x: t.x, z: t.z, r: t.trunk, tree: t, c: this.#of(t), off: off(t, t.trunk) })),
      ...this.#f.hives.map(h => ({ key: keyOf(h), x: h.x, z: h.z, r: 0.25, hive: h, c: h, off: off(h, 0.25) })),
    ].filter(o => o.off < far).sort((a, b) => a.off - b.off)
  }
  #lives(o: Home) { return !o.c.dead && (!o.hive || o.hive.since !== undefined) }
  #put(o: Home, more: Partial<Colony>): void {
    if (o.hive) { this.#set({ ...this.#f, hives: this.#f.hives.map(h => (h === o.hive ? { ...h, ...more } : h)) }); return }
    const trees = { ...this.#f.trees, [o.key]: { ...o.c, ...more } }, all = Object.keys(trees)
    if (all.length > KEPT) delete trees[all.find(k => k !== o.key)!]
    this.#set({ ...this.#f, trees })
  }
  /** Do they help the plants here? */
  helps(at: { x: number; z: number } = this.#s): boolean {
    const s = this.#s, d = yearDay(this.#now, s), near = (o: { x: number; z: number }) => Math.hypot(o.x - at.x, o.z - at.z) < HELPS
    return d >= 4 && d < 38 && (this.#f.hives.some(h => h.since !== undefined && !h.dead && near(h)) || beeTreesNear(at.x, at.z, HELPS).some(t => !this.#of(t).dead))
  }
  /** How much blooms round a place in the summer, 0 to 1. */
  #blooms(x: number, z: number): number {
    const kind = terrain().kindAt(x, z), n = sourcesNear([x, z], 40).filter(o => ['herbs', 'berries', 'fruit', 'seeds', 'grass'].includes(o.what)).length + this.#s.built.filter(b => b.what === 'garden bed' && Math.hypot(b.x - x, b.z - z) < 40).length * 2
    return Math.min(1, n / 8 + (kind === 'wild meadow' || kind === 'garden' || kind === 'berry slope' ? 0.4 : 0))
  }

  // ---- a try

  /** His words: what he does, with what, and where. */
  attempt(t: Try): string | undefined {
    const h = this.hands
    if (!h || stepOf(this.#s) === 'dying' || this.#b.heavy()) return
    this.#name()
    const [word = '', ...more] = t.action.toLowerCase().trim().split(/\s+/), things = t.things.map(plain), at = [more.join(' '), t.on, t.where].map(plain).filter(Boolean).join(' , '), idea = plain(t.idea), all = [...things, at, idea].join(' , ')
    return this.#light(word, things, at, idea, h) ?? this.#candle(word, things, `${at} , ${idea}`, h) ?? this.#press(word, things, all, h) ?? this.#hollow(word, things, all, h) ?? this.#house(word, things, all, h) ?? this.#smoke(word, things, all, h) ?? this.#rob(word, things, at, idea, h) ?? this.#touch(word, things, at, h)
  }
  /** "Gather honeycomb", also from what lies on the ground: that is for the paws, as with all else. */
  gather(thing = '', many?: number): string | undefined {
    const h = this.hands, n = plain(thing)
    if (!h || !thing || this.#b.heavy()) return
    this.#name()
    if (/\b(hives?|hollow log)\b/.test(n)) { const own = this.#homes(REACH).find(o => o.hive); if (own) return this.#up(own, h) }
    if (!isComb(n) || !/\b(honey|combs?|honey ?combs?)( (from|in|inside|out of|of|behind) ((the|this|that|a|old|oak|hollow|wild|bees?) )*(trees?|oak|holes?|bees|hives?|nest)( (in|of) ((the|old|oak) )*(tree|bees|oak))?)?$/.test(n)) return
    const id = this.#kind(COMB)?.id, honey = this.#kind(HONEY)?.id, home = this.#homes(REACH).find(o => o.c.comb >= 1)
    if (h.heaps().some(o => (id && o.has[id]) || (honey && o.has[honey])) && !/\b(bees?|hives?|tree|hole)\b/.test(n)) return
    return home && this.#take(home, many ?? (parse(n)?.n || undefined), h)
  }

  /** pick_up: what hangs in the hole he takes in the same way. What lies on the ground is no comb of theirs. */
  lift(name: string): string | undefined { const h = this.hands, n = plain(name); return h && isComb(n) && !this.#s.heaps.some(o => [COMB, HONEY].some(k => { const id = this.#kind(k)?.id; return id && o.has[id] && Math.hypot(o.x - this.#s.x, o.z - this.#s.z) < 3 })) ? this.gather(name) : undefined }
  /** "Eat honey", and it still hangs behind the bees. undefined: he has some, or no comb is near. */
  eats(name: string): string | undefined {
    const n = plain(name), h = this.hands, comb = this.#kind(COMB)?.id, honey = this.#kind(HONEY)?.id
    if (comb && h?.have()[comb] && !(honey && h.have()[honey]) && /\bhoney\b/.test(n) && !/\bcombs?\b|honeycomb/.test(n)) return this.#b.tries?.().eat(stuff(comb).one) // the honey is in the comb that he holds
    const had = [COMB, HONEY].some(k => { const id = this.#kind(k)?.id; return id && h?.have()[id] }), o = isComb(n) && !had ? this.#homes(REACH).find(o => o.c.comb >= 1) : undefined
    return o && `The honey hangs in the ${o.hive ? 'hive' : 'hole of the tree'}, behind the bees. You have none in your paws.`
  }
  #flame() { const s = this.#s, now = this.#now; return s.fires.some(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 2.4) }
  #smoked(o: Home) { const now = this.#now, s = this.#s; return (o.c.smoke !== undefined && now - o.c.smoke < SMOKE * HOUR && now >= o.c.smoke) || s.fires.some(f => f.until > now && Math.hypot(f.x - o.x, f.z - o.z) - o.r < 1.4) }
  /** One who is weak, or whom they stung a short time ago, steps back before they are at him. Then he has no comb either. */
  #shy() { const b = this.#s.body; return b.health < 30 || b.hurt > 0.25 }
  /** They sting: it hurts and he is afraid, and that is all. */
  #sting(much: number): string {
    const b = this.#s.body
    b.fear = Math.min(100, (b.fear ?? 0) + 22); b.calm = Math.max(0, b.calm - 12)
    if (this.#shy()) return 'They come out in a dark cloud with a loud, high hum. You step back before they are at you.'
    b.hurt = Math.max(b.hurt, Math.min(0.4, b.hurt + much)); this.#b.touch(-6, 'the bees stung you')
    return 'They come out in a dark cloud with a loud, high hum, and they sting your nose and your paws. It burns like fire.'
  }
  /** The bees that his words are about, within his reach. */
  #here(): Home | undefined { const all = this.#homes(REACH); return all.find(o => this.#lives(o)) ?? all[0] }

  #rob(word: string, things: string[], at: string, idea: string, h: Hands): string | undefined {
    if (!TAKES.test(word)) return
    const said = [...things, at, idea], own = things.map(o => parse(o)?.what), id = this.#kind(COMB)?.id
    if (id && own.includes(id) && h.have()[id] && !/\b(bees?|hives?|hole|tree)\b/.test(`${at} ${idea}`)) return
    if (![...things, at].some(isComb) && !(isComb(idea) && /\b(get|take|reach|eat|taste|find|for|want|honey)\b/.test(idea))) return
    const home = this.#here()
    if (!home) return
    const all = /\b(all|every|everything|whole)\b/.test(said.join(' ')), n = things.map(o => (isComb(o) ? /^(\d+)\b/.exec(o)?.[1] : undefined)).find(Boolean)
    return this.#take(home, all ? MOST : n ? Number(n) : undefined, h)
  }
  /** What he gets of their combs. In the smoke or in the winter they sit still. Else he gets one, and then he must let go. */
  #take(home: Home, many: number | undefined, h: Hands): string | undefined {
    const s = this.#s, now = this.#now, lives = this.#lives(home), touch = home.c.comb - (home.tree ? DEEP : 0), there = Math.floor(touch + 1e-6), winter = isWinter(now, s), quiet = !lives || this.#smoked(home) || (winter && flying(now, s) === 0), where = home.hive ? (home.hive.of === 'log' ? 'the hollow log' : 'the basket') : 'the hole'
    this.#b.face([home.x, home.z]); this.#knows(home)
    if (home.hive && home.hive.since === undefined && !home.c.comb) return h.fail('dig', `Nothing is in ${where}. No bee lives there.`, 0.05)
    if (there < 1) { const hit = quiet ? '' : ` ${this.#sting(0.12)}`; return h.fail('dig', `You feel in ${where}. ${home.c.comb >= 1 ? 'The combs that you can touch are thin and empty. Others hang deeper than your arm goes.' : 'The combs there are thin and empty.'}${hit}`, 0.1) }
    if (!quiet && this.#shy()) return h.fail('dig', `You reach for ${where}. ${this.#sting(0)} You have no honeycomb.`, 0.05)
    const id = this.#make(COMB)
    if (!id) return
    const n = Math.max(1, Math.min(there, quiet ? many ?? 2 : 1)), left = home.c.comb - n
    this.#put(home, { comb: left, at: now }); h.give(id, n)
    h.do('dig', quiet ? 0.15 + 0.08 * n : 0.1, { event: 'Took honeycomb from the bees' })
    if (this.#b.grown?.drives) this.#b.enjoy('honey', 8, `bees ${home.key}`)
    const got = `You reach into ${where} and break off ${some(n, id)}, heavy and sticky.`, rest = left < 1 ? 'Nothing with honey in it hangs there any more.' : touch - n < 1 ? 'What hangs there still is deeper than your arm goes.' : left < WINTER ? 'Only a little honey hangs there still.' : 'Much honey hangs there still.'
    if (!lives) return `${got} No bee is there. ${rest}`
    return quiet ? `${got} ${this.#smoked(home) ? 'The bees sit still in the smoke, and only a few of them walk over your paw.' : 'The bees sit close together, cold and slow, and they do not fly.'} ${rest}` : `${got} ${this.#sting(0.22)} You let go and get away from ${where}.`
  }
  #touch(word: string, things: string[], at: string, h: Hands): string | undefined {
    if (!/^(hit|poke|shake|kick|knock|push|press|touch|throw|beat|strike|cut|dig|open|catch|grab|take)$/.test(word) || ![...things, at].some(o => /\b(bees?|hives?|swarms?|bees? nest)\b/.test(o))) return
    const w = this.#swarm()
    if (w) { this.#b.face([w.x, w.z]); return h.fail('press', 'The brown lump of bees is warm and soft, and it hums louder where you touch it. Some of them walk over your paw. They do not sting, and they do not come with you.', 0.1) }
    const o = this.#here()
    if (!o || !this.#lives(o)) return
    this.#b.face([o.x, o.z]); this.#knows(o)
    return h.fail('press', this.#smoked(o) ? 'The bees sit still in the smoke. Only a few of them walk to your paw.' : this.#sting(0.2), 0.1)
  }

  /** A bundle that only smoulders, held under them. */
  #smoke(word: string, things: string[], all: string, h: Hands): string | undefined {
    const o = this.#here(), about = BEES.test(all) || /\bhole\b/.test(all)
    const glows = about && /^(lean|put|hold|push|use|press|stick|lay|place|throw|hit)$/.test(word) && /\b(burning|glowing|hot)\b/.test(all) && !SMOKES.test(all)
    if (glows && o && h.have().stick) { if (!this.#fire(o)) return h.fail('burn', 'No fire burns near here, and the stick is cold.', 0.05); this.#b.face([o.x, o.z]); return h.fail('burn', this.#lives(o) ? 'The end of the stick glows and goes out again. Only a thin line of smoke comes from it, and the hum behind the hole gets louder.' : 'The end of the stick glows and goes out again. No bee comes out.', 0.05) }
    if (!o || !about || !(SMOKES.test(`${word} ${all}`) || (/^(burn|light|wave|blow)$/.test(word) && things.some(t => { const k = parse(t)?.what; return !!k && smoulders(k) }))) || /\b(fish|herbs?|meat|dry|candles?)\b/.test(all)) return
    const have = h.have(), said = things.map(t => parse(t)?.what).filter(k => k !== undefined && have[k] && smoulders(k)), of = said[0] ?? ['grass', 'leaves', 'bark', 'fern', 'reed'].find(k => have[k])
    this.#b.face([o.x, o.z])
    if (!of) return h.fail('burn', 'Nothing that smokes is in your paws or beside you.', 0.05)
    if (!this.#fire(o)) return h.fail('burn', 'No fire burns near here, and nothing in your paws smokes.', 0.05)
    h.use({ [of]: Math.min(have[of]!, 2) }); this.#put(o, { smoke: this.#now, comb: o.c.comb, at: o.hive ? o.c.at : this.#now }); h.do('burn', 0.15, { event: 'Held smoke under the bees' }); this.#knows(o)
    if (!this.#lives(o)) return 'Thick grey smoke goes up past the dark opening. No bee comes out.'
    return `The ${stuff(of).many.replace(/^\w+ of /, '')} glow and do not burn. Thick grey smoke goes up to the bees. They creep in between the combs, and the hum gets low and quiet.`.replace(/The (grass|bark|long grass) glow and do/, 'The $1 glows and does')
  }
  /** A fire so near that he comes from it with something that smokes. */
  #fire(o: { x: number; z: number }) { const now = this.#now, s = this.#s; return s.fires.some(f => f.until > now && (Math.hypot(f.x - o.x, f.z - o.z) < 14 || Math.hypot(f.x - s.x, f.z - s.z) < 14)) || !!candleNear(s.x, s.z, now) }

  // ---- honey, wax and light

  #press(word: string, things: string[], all: string, h: Hands): string | undefined {
    const id = this.#kind(COMB)?.id, have = h.have(), said = things.map(o => parse(o)).find(p => p?.what === id) ?? (things.some(o => /^((the|a|my) )?combs?$/.test(o)) ? { n: 0 } : undefined)
    if (!id || !have[id] || !said || !/^(press|squeeze|crush|mash|wring|strain|squash|melt|heat|warm|cook|burn|drip|drain|separate|hit|pound)$/.test(word)) return
    const hot = /^(melt|heat|warm|cook|burn)$/.test(word)
    if (hot && !this.#flame()) return h.fail('cook', 'No fire burns beside you. The comb stays as it is.', 0.05)
    const n = Math.min(have[id]!, said.n || 4), honey = this.#make(HONEY), wax = this.#make(WAX)
    if (!honey || !wax) return
    h.use({ [id]: n }); h.give(honey, n); h.give(wax, n); h.learn(wax, hot ? 'cook' : 'press', [id]); h.learn(honey, hot ? 'cook' : 'press', [id])
    h.do(hot ? 'cook' : 'press', 0.2 + 0.06 * n, { event: 'Pressed honey out of a comb', skill: 'cooking', much: 0.02 })
    return `${hot ? 'The comb gets soft in the heat, and the honey runs out of it.' : 'The thin walls of the comb break, and the honey runs out between your claws.'} What is left of the comb is pale and soft like clay, and it smells sweet. You have ${some(n, honey)} and ${some(n, wax)}.`
  }
  #candle(word: string, things: string[], rest: string, h: Hands): string | undefined {
    const wax = this.#kind(WAX)?.id, have = h.have(), said = things.map(o => parse(o)?.what), wish = /\bcandles?\b/.test(`${rest} ${things.filter(o => !parse(o)).join(' ')}`) || /^((\d+|a|the|some|two|three) )?(wax )?candles?$/.test(things.join(' '))
    if (!wax || !have[wax] || !/^(make|dip|press|roll|melt|pour|tie|weave|wrap|put|rub|cook|burn|heat|warm|twist|wind|form|shape|build|craft|cover|spread|push|stick|knead|create|hang)$/.test(word)) return
    const own = this.#kind(CANDLE)?.id
    if (own && have[own] && said.includes(own) && !said.includes(wax) && !/^(make|dip|roll|form|shape|build|craft|create)$/.test(word)) return // he does something with one that is done
    const string = said.find(k => !!k && !!have[k] && isWick(k)), soft = /^(melt|heat|warm|cook|burn)$/.test(word)
    if (!(said.includes(wax) && (string || wish || soft)) && !wish) return
    if (!said.includes(wax) && things.some(o => { const k = parse(o)?.what; return k && k !== this.#kind(CANDLE)?.id && !isWick(k) })) return
    const wick = string ?? (wish ? Object.keys(have).filter(isWick).sort((a, b) => Number(b === 'thread') - Number(a === 'thread'))[0] : undefined)
    if (!this.#flame()) return h.fail('press', `The wax is hard and only gets a little soft between your paws. ${wick ? `It does not hold round the ${stuff(wick).one.replace(/^ball of /, '')}.` : 'It keeps the marks of your claws.'}`, 0.15)
    if (!wick) return h.fail('cook', 'The wax gets clear and runs like water in the heat. When it is away from the fire it gets hard again. A blade of grass that fell into it has a smooth yellow skin of wax now.', 0.2)
    const id = this.#make(CANDLE), n = Math.min(have[wax]!, 4, Math.max(1, things.map(o => (parse(o)?.what === wax ? parse(o)!.n : 0)).find(Boolean) || 1))
    if (!id) return
    h.use({ [wax]: n, [wick]: 1 }); h.give(id, n); h.learn(id, 'press', [wax, wick])
    h.do('press', 0.3 + 0.15 * n, { event: `Made ${n > 1 ? some(n, id) : 'a candle'}`, skill: 'crafting', much: 0.05 })
    this.#b.proud(8)
    return `The wax runs in the heat of the fire. You lay it round the ${stuff(wick).one.replace(/^ball of /, '')}, thin skin over thin skin, and it gets hard and smooth. The end of the string looks out at the top. You have ${some(n, id)}.`
  }
  /** A candle gets a flame, or loses it. */
  #light(word: string, things: string[], at: string, idea: string, h: Hands): string | undefined {
    const s = this.#s, now = this.#now, all = [...things, at].join(' , ')
    if (!/\bcandles?\b/.test(`${all} , ${idea}`)) return
    const burns = candleNear(s.x, s.z, now), id = this.#kind(CANDLE)?.id, have = h.have()
    if (/^(blow|quench|extinguish|put|snuff|stop|pinch)$/.test(word) && burns && (/\bout\b/.test(`${all} ${idea}`) || !/^(put|blow)$/.test(word) || (word === 'blow' && /\bcandles?\b/.test(all)))) {
      if (!id) return
      this.#set({ ...this.#f, candles: this.#f.candles.filter(c => c !== burns), burnt: this.#burnt(burns, now) })
      h.give(id, 1); h.do('blow', 0.02, { event: 'Blew out a candle' }); this.#b.face([burns.x, burns.z])
      return 'You blow, and the small flame is gone. A thin line of smoke goes up from the string. You take the candle, and it is shorter than before.'
    }
    if (!/^(burn|light|kindle|ignite|use|put|set|place|stand|hold|start)$/.test(word) || !id || !have[id] || !(/\bcandles?\b/.test(all) || /\blight (the|a|my) candle/.test(idea))) return
    if (/^(use|put|set|place|stand|hold|start)$/.test(word) && !/\b(light\w*|burn\w*|flame|fire)\b/.test(`${at} ${idea}`)) return
    if (things.some(o => { const k = parse(o)?.what; return k && k !== id && !stuff(k).tool && !stuff(k).hard && !stuff(k).long })) return
    if (!this.#flame() && !burns) return h.fail('burn', 'There is no flame beside you. The string of the candle stays white.', 0.05)
    if (this.#f.candles.length >= MOST_CANDLES) return
    const spot = this.#spot(0.6) ?? [s.x + Math.sin(s.heading) * 0.6, s.z + Math.cos(s.heading) * 0.6], e = exposure(s.built, ...spot)
    if (rainAt(now, s) * e.rain > 0.05) return h.fail('burn', 'The string takes the flame. A drop of rain falls on it, and it is out again.', 0.05)
    h.use({ [id]: 1 }); this.#b.face([spot[0], spot[1]])
    this.#set({ ...this.#f, candles: [...this.#f.candles, { x: spot[0], z: spot[1], until: now + BURN_MS - (this.#f.burnt ?? 0) }], burnt: undefined })
    h.do('burn', 0.03, { event: 'Lit a candle' })
    return `The string takes the flame. It stands still and small and yellow, and it does not smoke.${isLight(now, s) ? '' : ' You see your paws, and what lies round you, in its light.'}`
  }

  /** How much of a candle is gone, in ms. */
  #burnt(c: Candle, now: number) { return Math.min(BURN_MS * 0.9, Math.max(0, BURN_MS - (c.until - now))) }

  // ---- a home for them

  #hollow(word: string, things: string[], all: string, h: Hands): string | undefined {
    const have = h.have()
    if (!have.log || !things.some(o => parse(o)?.what === 'log') || !(word === 'hollow' || (/\bhollow\w*\b/.test(all) && !/\bhollow (tree|oak)\b/.test(all)) || (/\b(bees?|hive|beehive)\b/.test(all) && /^(cut|carve|dig|burn|hit|scrape|chisel|open)$/.test(word))) || !/^(hollow|cut|carve|dig|burn|hit|scrape|chisel|make|open|build|craft|chop|shape|form)$/.test(word)) return
    if (!BEES.test(all) && this.#b.grown?.by('boat', p => p.water([this.#s.x, this.#s.z], 30))) return // at the water it becomes a boat
    if (/\b(boat|canoe|drum|trough|basin|flute|bench|water)\b/.test(all)) return
    const tool = Object.keys(have).filter(k => (stuff(k).sharp ?? 0) >= 0.4 || k === 'stone axe' || k === 'axe head').sort((a, b) => Number(b === 'stone axe') - Number(a === 'stone axe'))[0], hot = this.#flame() && (word === 'burn' || /\b(burn|coals?|fire|embers?)\b/.test(all))
    if (!tool && !hot) return h.fail('dig', 'The wood in the middle of the log is as hard as at its side. Your claws take off only thin lines.', 0.3)
    const id = this.#make(LOG)
    if (!id) return
    if (tool) h.worn(tool, 0.12)
    h.use({ log: 1 }); h.give(id, 1); h.learn(id, 'cut', ['log', ...(tool ? [tool] : [])]); h.do(hot && !tool ? 'burn' : 'cut', 1.4, { event: 'Made a hollow log', skill: 'crafting', much: 0.04 })
    return `${hot && !tool ? 'The red coals eat into the end of the log, and you scrape out what is black.' : 'You cut into the end of the log, deeper and deeper, and scrape the wood out.'} It takes a long time. The log is hollow now, dark inside, and it is open at one end.`
  }
  #swarm(r = 3.6): Swarm | undefined { const w = this.#f.swarm, s = this.#s; return w && !w.gone && this.#now - w.at < HANGS_FOR * DAY && this.#now >= w.at && Math.hypot(w.x - s.x, w.z - s.z) < r ? w : undefined }
  /** A basket or a hollow log goes to the bees, or stands ready for them. */
  #house(word: string, things: string[], all: string, h: Hands): string | undefined {
    if (!/^(put|hang|place|set|hold|stand|lay|leave|give|offer|use|build|make|spread|stack|lean|tie|press|catch|shake|bring|take|keep|try|collect)$/.test(word) || !/\b(bees?|swarms?|hives?|beehives?)\b/.test(all)) return
    const have = h.have(), log = this.#kind(LOG)?.id, said = things.map(o => parse(o)?.what), of = log && have[log] && (said.includes(log) || !said.includes('basket')) ? 'log' as const : have.basket ? 'basket' as const : undefined, w = this.#swarm(), s = this.#s
    if (!said.some(k => k && (k === log || k === 'basket')) && !(w && of && /^(catch|shake|take|collect|bring|hold)$/.test(word)) && !(of && /^(make|build)$/.test(word) && /\bhives?\b/.test(all))) return
    if (WALLED.test(all) && !/\b(hives?|swarms?)\b/.test(all)) return
    if (!of) return h.fail('stack', `You have no ${said.includes('basket') ? 'basket' : 'hollow log'} in your paws or beside you.`, 0.05)
    if (this.#f.hives.length >= MOST_HIVES) return
    const at = this.#spot(1)
    if (!at) return h.fail('stack', 'There is no flat, free ground for it here.', 0.05)
    h.use({ [of === 'log' ? log! : 'basket']: 1 })
    const now = this.#now, hive: Hive = { x: at[0], z: at[1], turn: Math.atan2(s.x - at[0], s.z - at[1]), of, comb: w ? 1 : 0, at: now, ...(w && { since: now }) }
    this.#set({ ...this.#f, hives: [...this.#f.hives, hive], ...(w && { swarm: { ...w, gone: true as const } }), knows: [...this.#f.knows, keyOf(hive)].slice(-KEPT) }); this.#b.face(at)
    h.do('stack', 0.3, { event: w ? 'Gave the bees a home' : 'Put up a home for bees', skill: 'building', much: 0.02 }); this.#b.proud(w ? 14 : 4)
    if (w && this.#b.grown?.drives) this.#b.enjoy('bees', 10, 'swarm')
    const name = of === 'log' ? 'hollow log' : 'basket'
    return w ? `You hold the ${name} under the brown lump and shake the branch. The bees fall into it like heavy rain. You stand the ${name} on the ground beside you. The others fly round it, and then they walk in, one after the other, until none is left outside.` : `The ${name} stands on the ground, with its dark opening to the side. Nothing lives in it.`
  }
  #up(o: Home, h: Hands): string {
    const v = o.hive!, name = v.of === 'log' ? 'hollow log' : 'basket'
    this.#b.face([o.x, o.z])
    if (v.since !== undefined && !v.dead) return h.fail('dig', `The ${name} is heavy and full of bees, and it hums under your paws. You leave it where it stands.`, 0.05)
    const id = v.of === 'log' ? this.#make(LOG) : 'basket', comb = Math.floor(v.comb), c = comb ? this.#make(COMB) : undefined
    if (!id) return h.fail('dig', 'It does not move.', 0.05)
    this.#set({ ...this.#f, hives: this.#f.hives.filter(h => h !== v) }); h.give(id, 1); if (c) h.give(c, comb)
    h.do('dig', 0.1, { event: 'Took up an empty hive' })
    return `You take up the ${name}. No bee is in it.${c ? ` Old combs are in it, and you have ${some(comb, c)}.` : ''}`
  }
  /** Free, dry ground in front of him. */
  #spot(far: number): Pt | undefined {
    const s = this.#s, inside = homeAt(s.built, s.x, s.z)?.kind === 'house'
    for (const more of [far, far + 0.35, Math.max(0.5, far - 0.3)]) for (const off of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
      const p: Pt = [s.x + Math.sin(s.heading + off) * more, s.z + Math.cos(s.heading + off) * more]
      if (!blocked(...p) && !waterNear(...p, 0.4) && (inside && far < 1 || s.built.every(b => b.held || b.what === 'floor' || distanceTo(b, ...p) > 0.35)) && s.fires.every(f => Math.hypot(f.x - p[0], f.z - p[1]) > 0.9) && this.#f.hives.every(h => Math.hypot(h.x - p[0], h.z - p[1]) > 0.8)) return p
    }
  }

  // ---- time

  pulse(s: State, now: number, event?: string): void {
    this.#name()
    if (event && /^Said: /.test(event)) return
    if (now - this.#looked < HOUR / 2 && now >= this.#looked) return
    this.#looked = now
    if (!this.#sane) { this.#sane = true; this.#past(now) }
    const f = this.#f, day = (at: number) => yearDay(at, s), days = (c: Colony) => (now - c.at) / DAY
    let next = f, seen: string | undefined
    // The bees of a tree or a hive: they fill their combs, and in the winter they eat them.
    const goes = <T extends Colony>(c: T, rich: number): T => { const n = after(c.comb, day(c.at), days(c), rich); return { ...c, comb: n.comb, at: now, ...(n.dead !== undefined && { dead: Math.min(now, c.at + n.dead * DAY) }) } }
    const trees = Object.entries(f.trees).flatMap(([k, c]): [string, Colony][] => {
      if (c.dead) return now - c.dead > YEAR * DAY ? [] : [[k, c]] // in another year new ones live there
      if (days(c) < 0.25) return [[k, c]]
      const n = goes(c, 1), full = !n.dead && n.comb >= wild(day(now)) - 0.05
      return full && !(n.smoke && now - n.smoke < DAY) ? [] : [[k, n]] // as if nobody had been there
    })
    const hives = f.hives.map(v => {
      if (v.since === undefined || v.dead || days(v) < 0.25) return v
      const bloom = day(now) >= FILLS[0] && day(now) < FILLS[1] ? this.#blooms(v.x, v.z) : 1, n = goes(v, bloom)
      const why = !n.dead && now - v.since > 3 * DAY ? !flying(now, s) ? undefined : (bloom < 0.2 ? 'flowers' as const : v.of === 'basket' && day(now) >= FILLS[1] && exposure(s.built, v.x, v.z).rain > 0.6 && !treesNear(v.x, v.z, 5).some(t => Math.hypot(t.x - v.x, t.z - v.z) < t.trunk + 2.2) ? 'rain' as const : undefined) : undefined
      if (!why) return n
      const { since, ...rest } = n
      if (Math.hypot(v.x - s.x, v.z - s.z) < 14 && s.activity.kind !== 'sleep') seen = 'The bees come out of their home in a dark cloud. They fly over the trees, and the hum gets low and is gone.'
      return { ...rest, left: why }
    })
    if (trees.length !== Object.keys(f.trees).length || trees.some(([k, c]) => f.trees[k] !== c) || hives.some((v, i) => v !== f.hives[i])) next = { ...next, trees: Object.fromEntries(trees), hives }
    const wet = (c: Candle) => rainAt(now, s) * exposure(s.built, c.x, c.z).rain > 0.05, candles = next.candles.filter(c => c.until > now && !wet(c)), out = next.candles.filter(c => c.until > now && wet(c)), id = this.#kind(CANDLE)?.id
    // The rain puts them out. They lie there, and one of them is short.
    if (out.length && id) { s.heaps = [...s.heaps, ...out.map(c => ({ id: `h${++s.made}`, x: c.x, z: c.z, has: { [id]: { n: 1, old: 0, wet: 0.3 } } }))]; if (s.activity.kind !== 'sleep' && out.some(c => Math.hypot(c.x - s.x, c.z - s.z) < 6)) seen = 'Drops of rain fall on the candle, and its flame is out.' }
    if (candles.length < next.candles.length) next = { ...next, candles, ...(out[0] && { burnt: this.#burnt(out[0], now) }) }
    next = this.#swarms(next, s, now)
    if (next !== f) this.#set(next); else this.#draw()
    if (seen) s.news = [...s.news, seen].slice(-6)
  }
  /** A file can hold a time that has not come yet. Nothing of it happened later than now. */
  #past(now: number): void {
    const f = this.#f, c = <T extends Colony>(c: T): T => ({ ...c, at: Math.min(c.at, now), ...(c.dead !== undefined && { dead: Math.min(c.dead, now) }), ...(c.smoke !== undefined && { smoke: Math.min(c.smoke, now) }) })
    const late = [...Object.values(f.trees), ...f.hives].some(o => Math.max(o.at, o.dead ?? 0, o.smoke ?? 0) > now) || f.hives.some(h => (h.since ?? 0) > now) || f.candles.some(o => o.until > now + BURN_MS) || (f.swarm?.at ?? 0) > now || !(Math.abs(f.burnt ?? 0) <= BURN_MS)
    if (late) this.#set({ ...f, trees: Object.fromEntries(Object.entries(f.trees).map(([k, o]) => [k, c(o)])), hives: f.hives.map(h => ({ ...c(h), ...(h.since !== undefined && { since: Math.min(h.since, now) }) })), candles: f.candles.map(o => ({ ...o, until: Math.min(o.until, now + BURN_MS) })), ...(f.swarm && { swarm: { ...f.swarm, at: Math.min(f.swarm.at, now) } }), burnt: undefined })
  }
  /** Once in a year some of them look for a new home near his. */
  #swarms(f: BeesFile, s: State, now: number): BeesFile {
    const d = yearDay(now, s), year = Math.round((now - d * DAY - s.born) / (YEAR * DAY)), w = f.swarm
    if (w && !w.gone && now - w.at >= HANGS_FOR * DAY) {
      const empty = f.hives.filter(h => h.since === undefined && !h.dead && Math.hypot(h.x - w.x, h.z - w.z) < 50)[0], fits = empty && terrain().chance(Math.round(w.x * 10), Math.round(w.z * 10) + year, 1211) < 0.7
      return { ...f, swarm: { ...w, gone: true }, ...(fits && { hives: f.hives.map(h => { if (h !== empty) return h; const { left, ...rest } = h; return { ...rest, since: now, comb: Math.max(1, h.comb), at: now } }) }) }
    }
    if (d < SWARMS[0] || d >= SWARMS[1] || (w && w.year === year) || !flying(now, s) || s.afloat) return f
    const [home] = homesOf(s.built), at = home ?? s, from = beeTreesNear(at.x, at.z, 260).find(t => !(f.trees[keyOf(t)]?.dead)) ?? f.hives.find(h => h.since !== undefined && !h.dead)
    if (!from) return f
    const luck = (t: Tree) => terrain().chance(Math.round(t.x * 10), Math.round(t.z * 10) + year, 1212)
    const all = treesNear(at.x, at.z, 38).filter(t => t.model !== 'great' && Math.hypot(t.x - at.x, t.z - at.z) > 9).sort((a, b) => luck(a) - luck(b)).slice(0, 14)
    for (const t of all) for (const off of [0, 0.8, -0.8, 1.6, -1.6]) {
      const a = Math.atan2(at.x - t.x, at.z - t.z) + off, r = t.trunk + 0.55, p: Pt = [t.x + Math.sin(a) * r, t.z + Math.cos(a) * r], stand: Pt = [t.x + Math.sin(a) * (r + 0.8), t.z + Math.cos(a) * (r + 0.8)]
      if (!blocked(...p) && !blocked(...stand) && s.built.every(b => b.held || distanceTo(b, ...p) > 1.5) && connected([s.x, s.z], stand)) return { ...f, swarm: { x: Math.round(p[0] * 100) / 100, z: Math.round(p[1] * 100) / 100, y: 1.55, at: now, year } }
    }
    return { ...f, swarm: { x: 0, z: 0, y: 0, at: now, year, gone: true } }
  }

  // ---- what he sees

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep') return []
    const out: Fact[] = [], h = this.hands, have = h?.have() ?? {}, light = isLight(now, s), fly = flying(now, s), winter = isWinter(now, s), inside = homeAt(s.built, s.x, s.z)?.kind === 'house'
    const say = (key: string, text: string, weight: number, again = OFTEN, at?: { x: number; z: number }) => out.push({ key: `bees ${key}`, text, weight, again, ...(at && { spots: [[at.x, at.z]] as const }) })
    if (!inside) {
      const all = this.#homes(HEARS)
      for (const o of all.slice(0, 3)) {
        const beside = o.off < REACH, lives = this.#lives(o), what = o.hive ? (o.hive.of === 'log' ? 'hollow log' : 'basket') : 'old oak', it = (is: string, text: string, weight: number, again?: number) => say(`${is} ${o.key}`, text, weight, again, o)
        if (o.hive && o.hive.since === undefined) {
          if (beside) it(`empty ${o.hive.left ?? ''}`, o.hive.left === 'rain' ? 'The basket is wet through from the rain, and the combs in it are black. No bee lives in it.' : o.hive.left ? 'No bee lives in your hive. Few flowers grow round it.' : `The ${what} that you put there is empty and dark.`, 0.34)
          continue
        }
        if (!lives) { if (beside || light) it('dead', beside ? `It is still at the ${what}. Many dead bees lie at its foot, and the combs in it are dry and empty.` : `No hum comes from the ${what} near you, and no bee flies there.`, beside ? 0.62 : 0.4, beside ? SOMETIMES : OFTEN); continue }
        if (!beside) { if (fly > 0.1 || o.off < 5) it('hum', fly > 0.1 ? `A deep hum comes from ${o.hive ? `the ${what}` : 'a thick old oak'} near you, and bees fly there and away again.` : `A very low hum comes from ${o.hive ? `the ${what}` : 'a thick old oak'} near you.`, 0.42, OFTEN); continue }
        const smoke = this.#smoked(o), much = o.c.comb
        if (smoke) it('smoke', 'Where the smoke goes, the bees sit still between their combs.', 0.6, 6)
        else if (winter && fly === 0) it(`winter ${much < 1.2 ? 'thin' : ''}`, much < 1.2 ? `The hum in the ${what} is very weak. Dead bees lie on the ground, and almost no honey is left in the combs.` : `The bees sit close together in the ${what}, and the hum is low. No bee flies.`, 0.55, SOMETIMES)
        else it('hole', o.hive ? `Bees go in and out of the ${what} that you put there.` : fly > 0.1 ? 'Bees go in and out of a dark hole in the old oak beside you, as high as your head.' : 'There is a dark hole in the old oak beside you, and it hums in it.', 0.55, SOMETIMES)
        if (light) it(`comb ${much >= WINTER ? 'full' : much >= 1 ? 'some' : 'none'}`, much >= WINTER ? `Inside the ${o.hive ? what : 'hole'} hang thick yellow combs, one beside the other. It smells sweet, of honey.` : much >= 1 ? `A few combs with honey hang inside the ${o.hive ? what : 'hole'}, and there are open places between them.` : `The combs inside the ${o.hive ? what : 'hole'} are thin and light, with no honey in them.`, 0.5, SOMETIMES)
      }
      // From the flowers they all go the same way.
      if (fly > 0.3 && !winter && !all.some(o => this.#lives(o))) {
        const o = this.#homes(FLOWN).find(o => this.#lives(o)), bloom = o && sourcesNear([s.x, s.z], 7).some(q => ['herbs', 'berries', 'fruit', 'seeds', 'grass'].includes(q.what))
        if (o && bloom) say(`line ${o.key}`, `Bees fly from flower to flower here. When they are full they all fly the same way, ${sideOf(s, o.x, o.z)}.`, 0.33, OFTEN)
      }
      const w = this.#swarm(26)
      if (w && light) {
        const near = Math.hypot(w.x - s.x, w.z - s.z) < 3.6, log = this.#kind(LOG)?.id
        say(`swarm ${w.year}${near ? ' near' : ''}`, near ? 'The brown lump on the branch is made of bees, hundreds of them, and each holds on to the next one. They have no comb here and no roof.' : `A brown lump, as large as your head, hangs on a branch ${sideOf(s, w.x, w.z)}. It moves and hums.`, near ? 0.62 : 0.55, 24, w)
        if (near) say(`looks ${w.year}`, have.basket || (log && have[log]) ? `A bee from the lump walks into the ${have.basket ? 'basket' : 'hollow log'} beside you, goes round in the dark, and comes out again.` : 'Some bees fly from the lump to each dark hole in the trees near it, look in and come back.', 0.6, 24, w)
      }
    }
    const kind = (k: { is: string }) => { const id = this.#kind(k)?.id; return id && have[id] ? id : undefined }
    if (kind(COMB)) say('has comb', 'The thin walls of the honeycomb break where your claws touch them, and honey runs out.', 0.36, OFTEN * 3)
    const wax = kind(WAX), hot = this.#flame()
    if (wax && hot) say('wax fire', 'The wax beside the fire is soft, and one side of it runs like water.', 0.4, OFTEN * 3)
    if (wax && !hot && Object.keys(have).some(isWick)) say('wax string', 'A little wax sticks to the string that you have, and there the string is smooth and stiff.', 0.36, OFTEN * 3)
    const candle = kind(CANDLE), lit = candleNear(s.x, s.z, now)
    if (candle && !lit && !light) say('candle', `You have a candle. ${hot ? 'The fire burns beside you.' : 'Its string is white and dry.'}`, 0.37, OFTEN * 2)
    if (lit && !light && rainAt(now, s) * exposure(s.built, lit.x, lit.z).rain <= 0.05) say('lit', 'The small flame of the candle stands still, and you see your paws in its light.', 0.35, 24)
    return out
  }
  told(keys: readonly string[]): void { const all = keys.flatMap(k => /^bees (?:line|hum|hole|comb \S+) (\S+)$/.exec(k)?.[1] ?? []); if (all.some(k => !this.#f.knows.includes(k))) this.#set({ ...this.#f, knows: [...new Set([...this.#f.knows, ...all])].slice(-KEPT) }) }
  #knows(o: Home) { if (!this.#f.knows.includes(o.key)) this.#set({ ...this.#f, knows: [...this.#f.knows, o.key].slice(-KEPT) }) }

  look(name: string): { text: string; at: Pt } | undefined {
    const n = plain(name), s = this.#s, now = this.#now
    if (/\bcandles?\b/.test(n)) { const c = candleNear(s.x, s.z, now, 6); return c && { at: [c.x, c.z], text: `The candle burns with a small yellow flame. ${c.until - now > BURN_MS * 0.55 ? 'It is long still.' : 'It is short, and wax has run down its side.'}` } }
    if (/\bswarm\b|\blump\b/.test(n)) { const w = this.#swarm(8); return w && { at: [w.x, w.z], text: 'The brown lump on the branch is made of bees. They hold on to each other, and it hums and moves a little.' } }
    if (!BEES.test(n) && !/\b(hole|hollow oak|old oak|oak with the hole)\b/.test(n)) return
    if (isComb(n) && this.#kind(COMB) && this.hands?.have()[this.#kind(COMB)!.id]) return
    const o = this.#homes(HEARS).find(o => /\bhives?\b/.test(n) ? !!o.hive : true)
    if (!o) return
    const lives = this.#lives(o), full = o.c.comb, where = o.hive ? (o.hive.of === 'log' ? 'hollow log' : 'basket') : 'dark hole in the old oak', at: Pt = [o.x, o.z]
    if (o.hive && o.hive.since === undefined) return { at, text: `The ${where} is empty, and no bee lives in it.` }
    if (!lives) return { at, text: `Nothing moves in the ${where}. Dead bees lie under it, and the combs are empty.` }
    return { at, text: `${flying(now, s) > 0.1 ? `Bees go in and out of the ${where}.` : `It hums in the ${where}, and no bee flies.`} ${full >= WINTER ? 'Behind them hang thick combs, full of honey.' : full >= 1 ? 'Behind them hang a few combs with honey.' : 'The combs behind them are thin and empty.'}` }
  }
  /** "The bees", "the bee tree", "the hive": where they fly to, or the one that he knows. */
  where(name: string): Place | undefined {
    const n = plain(name).replace(/^(the|a|that|my|where) /, ''), swarm = /^(bee )?swarm$|^lump of bees$/.test(n), hive = /^(bee ?)?hives?$/.test(n)
    const s = this.#s, hole = /^(dark )?hole( (in|of) (the )?((old|hollow|bee) )?(tree|oak|bees))?$/.test(n)
    if (hole) { const o = this.#homes(FLOWN).find(o => o.tree && (this.#f.knows.includes(o.key) || o.off < HEARS)); return o && this.#stand('tree with the bees', [o.x, o.z], o.r + 0.65) }
    if (swarm) { const w = this.#swarm(60); return w && this.#stand('swarm of bees', [w.x, w.z], 0.75) }
    if (!hive && !/^((wild|honey) )?(bees?|bee tree|bees tree|tree (with|of) (the )?(wild )?bees|bees nest|bee nest|honey tree|oak with (the )?bees|honey|line of bees|flying bees)$/.test(n)) return
    const known = this.#f.knows, all = this.#homes(FLOWN).filter(o => (hive ? o.hive : known.includes(o.key) || o.off < HEARS)).sort((a, b) => Number(this.#lives(b)) - Number(this.#lives(a)) || a.off - b.off)
    const o = all[0]
    if (o) return this.#stand(o.hive ? 'hive' : 'tree with the bees', [o.x, o.z], o.r + 0.65)
    const far = known.map(k => k.split(',').map(Number) as Pt).filter(p => Math.hypot(p[0] - s.x, p[1] - s.z) < 400).sort((a, b) => Math.hypot(a[0] - s.x, a[1] - s.z) - Math.hypot(b[0] - s.x, b[1] - s.z))[0], t = !hive && far && beeTreesNear(far[0], far[1], 1)[0]
    return t ? this.#stand('tree with the bees', [t.x, t.z], t.trunk + 0.65) : undefined
  }
  #stand(name: string, at: Pt, r: number): Place | undefined {
    const s = this.#s, to = Math.atan2(s.x - at[0], s.z - at[1])
    for (const more of [0, 0.4, 0.8]) for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) { const p: Pt = [at[0] + Math.sin(to + off) * (r + more), at[1] + Math.cos(to + off) * (r + more)]; if (!blocked(...p)) return { name, at, stand: p } }
  }

  // ---- what a window gets, and the file

  shows(): BeesShown { return this.#shown }
  #draw(): void {
    const s = this.#s, now = this.#now, f = this.#f, w = f.swarm
    // The trees with bees are the same for all: a window finds them itself. Here are only those where something is another way than it was.
    const step = (c: Colony) => Math.round((c.comb / MOST) * 5) / 5, smoke = (c: Colony) => (c.smoke !== undefined && now - c.smoke < SMOKE * HOUR ? { smoke: c.smoke } : {})
    const homes: BeeHome[] = [
      ...Object.entries(f.trees).map(([k, c]): BeeHome => { const [x, z] = k.split(',').map(Number) as Pt; return { x, z, turn: 0, of: 'tree', comb: step(c), ...(c.dead && { dead: true as const }), ...smoke(c) } }),
      ...f.hives.map((h): BeeHome => ({ x: h.x, z: h.z, turn: Math.round(h.turn * 100) / 100, of: h.of, comb: step(h), ...(h.dead && { dead: true as const }), ...(h.since === undefined && { empty: true as const }), ...smoke(h) })),
    ], swarm = w && !w.gone && now - w.at < HANGS_FOR * DAY ? { x: w.x, z: w.z, y: w.y, from: w.at } : undefined, candles = f.candles.filter(c => c.until > now)
    const key = JSON.stringify([homes, swarm, candles])
    if (s && key !== this.#shown.key) this.#shown = { key, homes, ...(swarm && { swarm }), candles }
  }

  #kind(k: { is: string }): Kind | undefined { return this.#b.grown?.matters?.matter.byIs(k.is) }
  /** The kind is in the table and on the disk before a heap names it. */
  #make(k: typeof COMB): string | undefined { const m = this.#b.grown?.matters, had = m?.matter.byIs(k.is), it = had ?? m?.matter.add(k, this.#now); if (it && !had) { m!.save(); this.#words = false; this.#name() } return it?.id }
  /** "Honey" and "wax" alone are words for them too. */
  #name(): void { if (this.#words) return; this.#words = true; for (const [is, also] of Object.entries(ALSO)) { const k = this.#kind({ is }); if (k) nameStuff(k.id, k, [...also, ...(k.before ?? [])]) } }

  held(by: number): void {
    if (!(by > 0)) return
    const f = this.#f, on = <T extends Colony>(c: T): T => ({ ...c, at: c.at + by, ...(c.dead && { dead: c.dead + by }), ...(c.smoke && { smoke: c.smoke + by }) })
    this.#set({ ...f, trees: Object.fromEntries(Object.entries(f.trees).map(([k, c]) => [k, on(c)])), hives: f.hives.map(h => ({ ...on(h), ...(h.since && { since: h.since + by }) })), candles: f.candles.map(c => ({ ...c, until: c.until + by })), ...(f.swarm && { swarm: { ...f.swarm, at: f.swarm.at + by } }) })
  }
  wentBack(now: number, by: number): void { const f = setBack(this.#f, now, by); this.#set({ ...f, candles: f.candles.map(c => ({ ...c, until: Math.min(c.until, now + BURN_MS) })) }); this.#looked = -Infinity }
  close(): void { putCandles() }
  #set(f: BeesFile) { const had = Object.keys(this.#f.trees).length || this.#f.hives.length || this.#f.candles.length || this.#f.knows.length || this.#f.swarm; this.#f = f; putCandles(f.candles); this.#draw(); if (had || Object.keys(f.trees).length || f.hives.length || f.candles.length || f.knows.length || f.swarm) saveLater(this.#file, f) }
}
