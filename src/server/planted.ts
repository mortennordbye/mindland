/**
 * Trees that he plants. He finds seeds under the trees and in the fruit, puts one into the earth, and sees what comes of it over years of his: a shoot, a small tree, a young tree and a grown one. Mice, hares and his own animals eat what is small, a fence of sticks keeps them away, and in a dry summer water helps.
 * planted.json in the folder of his life holds each of them. An older program does not read it, and there the trees are not in the land. Nothing in his world names them but the list of felled trees, and that one does not mind a place without a tree. Only with "plant". The rules are in src/shared/planted.ts.
 */
import { join } from 'node:path'
import { stepOf } from '../shared/age.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { parse, some, stuff, type Have } from '../shared/craft.ts'
import { blocked, felledAt, ground, putPlanted, treesNear, waterNear, type Place, type Pt } from '../shared/land.ts'
import { distanceTo, homeAt, type Built } from '../shared/made.ts'
import type { Kind } from '../shared/matter.ts'
import { animalSpots } from '../shared/animals.ts'
import { inSeason } from '../shared/nature.ts'
import { highOf, NAMES, nameSeed, RING, shareOf, SORTS, sortOf, STANDS, stageOf, thickOf, thinDays, treeOf, UNDER, UP, YOUNG, type Planted, type PlantShown, type PlantsShown, type SortName } from '../shared/planted.ts'
import { degreesAt, isLight, rainAt, seasonOf, YEAR, yearAt, yearDay } from '../shared/seasons.ts'
import { placeCalled } from '../shared/seen.ts'
import type { State } from '../shared/state.ts'
import { newTreesNear } from '../shared/grove.ts'
import { openedLand, terrain, type Tree } from '../shared/terrain.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import { SAVES, type Fact, type Lends, type Part } from './part.ts'
import { setBack } from './pause.ts'
import { sideOf } from './sights.ts'
import type { Hands } from './stone.ts'
import type { Try } from './trying.ts'

/** at: when he put it there. grew: until when its days are counted. wet: when it had water the last time. bitten: how often something ate it, and when. took: when he took what hangs on it. moved: he dug it up at another place. */
type Tree_ = Planted & { at: number; grew: number; wet: number; fence?: true; name?: string; bitten?: number; bite?: number; by?: string; took?: number; dead?: number; moved?: true; came?: true }
/** seeds: the trees under which he took seeds, and when. dug: how old the shoots in his paws are, in their days. */
export type PlantFile = { v: 1; next: number; all: Tree_[]; seeds: Record<string, number>; dug: Partial<Record<SortName, number[]>> }
export const MOST = 60
const NEAR = 2.2, SEES = 13, DRY = 4, WITHERS = 12, SEEDS_BACK = 8 * DAY, OFTEN = 96
const plain = (t = '') => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim()
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const sound = (p: Partial<Tree_> | null | undefined): p is Tree_ => !!p && typeof p === 'object' && typeof p.id === 'string' && NAMES.includes(p.kind!) && Math.abs(p.x!) < 1e5 && Math.abs(p.z!) < 1e5 && [p.x, p.z, p.turn, p.size, p.up, p.at, p.grew, p.wet].every(isNumber) && p.size! > 0 && p.size! < 14 && p.up! >= 0 && [p.bitten, p.bite, p.took, p.dead].every(n => n === undefined || isNumber(n)) && (p.name === undefined || typeof p.name === 'string') && (p.by === undefined || typeof p.by === 'string')
const EARTH = /\b(earth|ground|soil|hole|grass|clearing|forest)\b/, GROWS = /\b(grow\w*|trees?|plant\w*|sow\w*|sprout\w*|orchard|root\w*|shade)\b/, KEEPS = new RegExp(`${SAVES.source}|\\b(food|cold|fresh|squirrel)\\b`, 'i')
/** He wants that something grows. "Under the tree" and "in the shade" are only places. */
const SOWS = /\b(grow\w*|plant(s|ed|ing)?|sow\w*|sprout\w*|orchard)\b|(?<!\b(?:under|on|at|near|by|beside|from|to|behind|of|in|round|around) )\b(a|new|another|more|nut|apple|fruit) trees?\b/
const TREEISH = /\b(trees?|shoots?|saplings?|seedlings?|sprouts?|oaks?|pines?|plants?|acorns?|seeds?)\b/
const SEASON = { spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' } as const

export class Plants implements Part {
  readonly name = 'plant' as const
  hands: Hands | undefined
  #b: Body
  #file: string
  #f: PlantFile
  #shown: PlantsShown = { key: '', all: [] }
  #looked = -Infinity
  #sane = false
  #under: { x: number; z: number; day: number; all: { kind: SortName; at: Pt; key: string }[] } | undefined
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'planted.json')
    const f = loadPart<PlantFile>(this.#file), all = (Array.isArray(f?.all) ? f.all : []).filter(sound).filter((p, i, a) => a.findIndex(o => o?.id === p.id) === i).slice(0, MOST), numbers = (o: unknown) => Object.entries(o && typeof o === 'object' ? o : {})
    this.#f = {
      v: 1, all, next: Math.max(...[f?.next, 1, ...all.map(p => 1 + Number(/\d+$/.exec(p.id)?.[0] ?? 0))].filter(n => Number.isSafeInteger(n)) as number[]), seeds: Object.fromEntries(numbers(f?.seeds).filter(([, n]) => isNumber(n))) as Record<string, number>,
      dug: Object.fromEntries(numbers(f?.dug).filter(([k, v]) => NAMES.includes(k as SortName) && Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).filter(isNumber).slice(0, 20)])),
    }
  }
  get file(): PlantFile { return this.#f }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }

  #off(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }
  #down(p: Tree_) { return !!felledAt(p) }
  #near(far: number, ok: (p: Tree_) => boolean = () => true): Tree_[] { return this.#f.all.filter(p => !this.#down(p) && this.#off(p) < far && ok(p)).sort((a, b) => this.#off(a) - this.#off(b)) }
  /** The one of his trees that these words mean. any: also when they only say that it is a tree or a plant. */
  #meant(words: string, far = NEAR, any = true): Tree_ | undefined {
    const all = this.#near(far + 1), at = (p: Tree_) => this.#off(p) < far + (treeOf(p)?.trunk ?? 0), n = ` ${words} `
    return all.find(p => p.name && n.includes(` ${p.name.toLowerCase()} `)) ?? (YOUNG.test(words) || (any && TREEISH.test(words)) || NAMES.some(k => sortOf(k).words.test(words)) ? all.filter(at).find(p => sortOf(p.kind).words.test(words)) ?? (any || YOUNG.test(words) ? all.filter(at)[0] : undefined) : undefined)
  }
  /** What he calls it: his own name, or what it is. */
  #called(p: Tree_) { return p.name ?? this.#is(p) }
  #is(p: Tree_) { const st = stageOf(p.kind, p.up), n = sortOf(p.kind).name; return st === 'seed' ? `planted ${sortOf(p.kind).seeds}` : st === 'shoot' ? `${n.replace(/ tree$/, '')} shoot` : st === 'small' ? `small ${n}` : st === 'young' ? `young ${n}` : n }
  #the(p: Tree_) { return p.name ? p.name : `the ${this.#is(p)}` }

  // ---- a try

  attempt(t: Try): string | undefined {
    const h = this.hands
    if (!h || stepOf(this.#s) === 'dying' || this.#b.heavy()) return
    this.#name()
    const [word = '', ...more] = t.action.toLowerCase().trim().split(/\s+/), things = t.things.map(plain), at = [more.join(' '), t.on, t.where].map(plain).filter(Boolean).join(' , '), idea = plain(t.idea)
    return this.#sow(word, things, at, idea, h) ?? this.#pip(word, things, `${at} , ${idea}`, h) ?? this.#fence(word, things, at, idea, h) ?? this.#wet(word, things, at, idea, h) ?? this.#dig(word, things, at, h, idea)
  }
  gather(thing = '', many?: number): string | undefined {
    const h = this.hands, n = plain(thing)
    if (!h || !thing || this.#b.heavy()) return
    this.#name()
    if (/\b(acorns?|(pine|cone|spruce|oak|birch|rowan) seeds?|rowan berr(y|ies))\b/.test(n)) {
      const kind: SortName = /\b(acorns?|oak)\b/.test(n) ? 'oak' : /\bbirch\b/.test(n) ? 'birch' : /\browan\b/.test(n) ? 'rowan' : 'pine', id = this.#seed(kind)
      if (id && h.heaps().some(o => o.has[id])) return
      const from = this.#lying().find(o => o.kind === kind)
      if (!from) return
      const k = this.#make(kind), got = Math.max(1, Math.min(3, many ?? (parse(n)?.n || 3)))
      if (!k) return
      this.#set({ ...this.#f, seeds: { ...Object.fromEntries(Object.entries(this.#f.seeds).filter(([, a]) => this.#now - a < SEEDS_BACK)), [from.key]: this.#now } }); this.#under = undefined
      this.#b.face(from.at); h.give(k, got); h.do('dig', 0.06, { event: `Gathered ${some(got, k)}` })
      return `You have ${some(got, k)}. ${UNDER[kind]!.feel[got > 1 ? 0 : 1]}`
    }
    if (YOUNG.test(n) && this.holds(n, true)) return // it lies beside him, or he holds it
    if (YOUNG.test(n) && !YOUNG.test(n.replace(/\b(from|of|off|on|in|under|beside|near|at|by) .*$/, ''))) return // sticks from the small tree
    if (YOUNG.test(n)) return this.#dig('dig', [n], '', h)
    // What hangs on a tree of his.
    const p = this.#near(NEAR + 1.4, p => this.#bears(p) > 0 && (sortOf(p.kind).bears === 'fruit' ? /\b(fruits?|apples?)\b/ : /\bnuts?\b/).test(n))[0]
    if (!p || /\b(dried|cooked)\b/.test(n)) return
    const what = sortOf(p.kind).bears!, got = Math.min(this.#bears(p), Math.max(1, many ?? 9))
    this.#b.face([p.x, p.z]); this.#put(p, { took: this.#now }); h.give(what, got); h.do('press', 0.08 * got, { event: `Gathered ${some(got, what)}` })
    return `You have ${some(got, what)} from ${this.#the(p)}. You planted this tree.`
  }

  /** Seeds that lie under the trees near him now. */
  #lying(): { kind: SortName; at: Pt; key: string }[] {
    const s = this.#s, now = this.#now, d = yearDay(now, s), day = Math.floor(d)
    if (this.#under && Math.hypot(this.#under.x - s.x, this.#under.z - s.z) < 1.2 && this.#under.day === day) return this.#under.all
    const luck = (t: Tree) => terrain().chance(Math.round(t.x * 10), Math.round(t.z * 10) + Math.floor((now - s.born) / (YEAR * DAY)), 1230)
    const ripe = NAMES.filter(k => { const u = UNDER[k]; return u && (u.from < u.to ? d >= u.from && d < u.to : d >= u.from || d < u.to) })
    const all = !ripe.length ? [] : treesNear(s.x, s.z, 5).filter(t => Math.hypot(t.x - s.x, t.z - s.z) < t.trunk + NEAR).flatMap(t => { const kind = ripe.find(k => UNDER[k]!.model === t.model && t.size > UNDER[k]!.size && luck(t) < UNDER[k]!.luck); return kind ? [{ kind, at: [t.x, t.z] as Pt, key: `${t.x.toFixed(1)},${t.z.toFixed(1)}` }] : [] }).filter(o => !(now - (this.#f.seeds[o.key] ?? -Infinity) < SEEDS_BACK))
    this.#under = { x: s.x, z: s.z, day, all }
    return all
  }
  /** How much hangs on it now. */
  #bears(p: Tree_): number {
    const { bears } = sortOf(p.kind), now = this.#now
    if (!bears || p.dead || p.up < sortOf(p.kind).days || this.#down(p)) return 0
    const full = 3 + (this.#b.grown?.by('bees', b => b.helps(p)) ? 1 : 0), back = p.took === undefined ? 1 : Math.min(1, Math.max(0, (now - p.took) / ((bears === 'fruit' ? 4 : 8) * DAY)))
    return Math.floor(full * back * inSeason(bears, now, this.#s) + 1e-6)
  }

  /** A seed or a shoot goes into the earth. */
  #sow(word: string, things: string[], at: string, idea: string, h: Hands): string | undefined {
    if (/^(spread|scatter|throw)$/.test(word) && SOWS.test(idea) && !KEEPS.test(idea)) word = 'plant'
    if (word === 'dig' && !KEEPS.test(`${at} ${idea}`) && !things.some(o => parse(o) && h.have()[parse(o)!.what] && !stuff(parse(o)!.what).tool)) { const m = /\bholes? (for|to put|to plant) ((the|a|an|my|some|one|two|in|this) )*(nuts?|acorns?|seeds?|pips?|shoots?|saplings?|small trees?|young trees?)\b/.exec(`${things.join(' ')} ${at} ${idea}`), k = m?.[4]; if (k) { things = [k]; word = 'plant'; idea = `${idea} so that it grows` } }
    if (!/^(plant|sow|bury|dig|put|press|push|place|set|stick|lay|cover|grow|drop)$/.test(word)) return
    const s = this.#s, have = h.have(), said = `${at} , ${idea}`, plants = /^(plant|sow|grow)$/.test(word)
    let kind: SortName | undefined, use = '', young = false
    for (const o of things) {
      const k = parse(o)?.what
      if (!k) continue
      const shoot = NAMES.find(n => this.#kind(sortOf(n).shoot.is)?.id === k), seed = NAMES.find(n => this.#seed(n) === k)
      if (shoot && have[k]) { kind = shoot; use = k; young = true; break }
      if (seed && have[k]) { kind = seed; use = k; break }
    }
    // "Plant a tree": what he has for it.
    if (!kind && !plants && things.some(o => YOUNG.test(o))) { const n = NAMES.find(n => { const a = this.#kind(sortOf(n).shoot.is)?.id; return a && have[a] }); if (n) { kind = n; use = this.#kind(sortOf(n).shoot.is)!.id; young = true } }
    if (!kind && plants && things.concat(at).some(o => YOUNG.test(o) || /^(a |the |my |an )?((oak|pine|apple|nut|birch|rowan|new) )?trees?$/.test(o))) for (const n of NAMES) { const a = this.#kind(sortOf(n).shoot.is)?.id, b = n === 'nut' ? undefined : this.#seed(n); if (a && have[a]) { kind = n; use = a; young = true; break } if (b && have[b]) { kind ??= n; use ||= b } }
    if (!kind && plants && have.fruit && things.some(o => parse(o)?.what === 'fruit') && things.length === 1) { kind = 'apple'; use = 'fruit' } // the pips are in it
    const none = !kind && things.find(o => YOUNG.test(o))
    if (none && /^(plant|put|set|place|bury|press|push|lay|stick)$/.test(word) && !/\b(fence|round|around)\b/.test(said)) return `You have no ${none.replace(/^((the|a|my|this|that) )+/, '')} in your paws.`
    if (!kind) return
    if (use === 'nuts' && !(plants || (SOWS.test(idea) && !KEEPS.test(idea) && /^(dig|put|press|push|bury|place)$/.test(word)))) return // to bury nuts is to keep them
    if (!plants && (!(EARTH.test(said) || SOWS.test(said) || word === 'bury') || SAVES.test(idea))) return
    if (/^(put|place|set|lay|drop)$/.test(word) && !SOWS.test(said) && !/\b(earth|soil|hole|into|under)\b/.test(said)) return // he only lets it lie there
    if (/\b(basket|box|shelf|pot|fire|heap|pile|garden bed)\b/.test(at) && !EARTH.test(at)) return
    if (this.#f.all.length >= MOST) return h.fail('plant', 'The trees that you planted stand on all sides already. You keep it.', 0.05)
    if (yearAt(this.#now, s).snow > 0.5) return h.fail('plant', 'The ground is frozen as hard as stone under the snow. Your claws do not go into it.', 0.1)
    const spot = this.#spot(kind)
    if (typeof spot === 'string') return h.fail('plant', spot, 0.05)
    const now = this.#now, luck = (k: number) => terrain().chance(Math.round(spot[0] * 100), Math.round(spot[1] * 100), 1240 + k), [a, b] = sortOf(kind).sizes, ups = this.#f.dug[kind] ?? [], up = young ? ups[0] ?? 8 : 0
    h.use({ [use]: 1 })
    const p: Tree_ = { id: `p${this.#f.next}`, kind, x: spot[0], z: spot[1], turn: Math.round(luck(1) * 628) / 100, size: Math.round((a + (b - a) * luck(2)) * 1000) / 1000, up, at: now, grew: now, wet: now, ...(young && { moved: true as const, came: true as const }) }
    this.#set({ ...this.#f, next: this.#f.next + 1, all: [...this.#f.all, p], ...(young && { dug: { ...this.#f.dug, [kind]: ups.slice(1) } }) })
    this.#b.face(spot); h.do('plant', 0.25, { event: young ? 'Planted a young tree' : 'Planted the seed of a tree', skill: 'gardening', much: 0.04 }); this.#b.proud(5)
    if (this.#b.grown?.drives) this.#b.enjoy('plant a tree', 6)
    const one = use === 'nuts' ? 'nut' : stuff(use).one
    return young ? `You set the ${one} into a small hole and press the earth round its thin roots. It stands by itself.` : `You dig a small hole, lay the ${one} in it and push the earth over it. Nothing of it is to be seen now.`
  }
  /** Free ground for a whole tree: it never stands in his way, at his door or on what he built. Words: why not. */
  #spot(kind: SortName): Pt | string {
    const s = this.#s
    let why = 'There are stones and roots in the earth here. Your claws find no room for it.'
    for (const more of [0.75, 1, 1.35]) for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, Math.PI]) {
      const x = Math.round((s.x + Math.sin(s.heading + off) * more) * 100) / 100, z = Math.round((s.z + Math.cos(s.heading + off) * more) * 100) / 100, no = this.#taken(x, z, kind)
      if (!no) return [x, z]
      why = no
    }
    return why
  }
  #taken(x: number, z: number, kind: SortName): string | undefined {
    const s = this.#s, home = (b: Built) => !!b.site || b.what === 'door' || b.what === 'garden bed', r = sortOf(kind).trunk
    if (s.built.some(b => !b.held && distanceTo(b, x, z) < (home(b) ? 3 : 1.7))) return 'What you built stands close to this place. The roots of a tree go far, and you keep it.'
    if (waterNear(x, z, 0.8) || ground(x, z) < 0.25) return 'The ground here is wet, and water comes into the small hole. You keep it.'
    if (treesNear(x, z, 5).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + r + 1) || newTreesNear(x, z, 2.4).length || this.#f.all.some(p => Math.hypot(p.x - x, p.z - z) < 2.4)) return 'A tree stands so close here that its roots fill the earth. You keep it.'
    if (this.#goes(x, z, r + 0.75)) return 'There is no free ground here for a tree. You keep it.'
    if (blocked(x, z) || s.fires.some(f => Math.hypot(f.x - x, f.z - z) < 1.7) || !this.#round(x, z)) return 'There are stones and roots in the earth here. Your claws find no room for it.'
  }
  /** Does he, or an animal, come to a place here? A tree never stands on it. */
  #goes(x: number, z: number, r: number): boolean {
    const { den, door, water, rounds } = animalSpots(), { places, own } = this.#s.seen, at = openedLand().at
    return Math.hypot(at[0] - x, at[1] - z) < r + 2 || [den, door, water.stand, ...rounds.map(o => o.at), ...own.map(o => o.at), ...Object.values(places).flatMap(p => [p.spot, p.stand])].some(p => Math.hypot(p[0] - x, p[1] - z) < r)
  }
  /** Can he walk all round it? */
  #round(x: number, z: number) { for (let i = 0; i < 12; i++) for (const r of [0.85, RING]) if (blocked(x + Math.sin(i * 0.5236) * r, z + Math.cos(i * 0.5236) * r)) return false; return true }
  /** The small brown seeds in a fruit. */
  #pip(word: string, things: string[], rest: string, h: Hands): string | undefined {
    const have = h.have()
    if (!have.fruit || !/^(take|get|pick|cut|open|break|split|pull|dig|remove|search|hit|press)$/.test(word) || !things.some(o => parse(o)?.what === 'fruit' || /\b(pips?|(fruit|apple) seeds?)\b/.test(o) || (/\bseeds?\b/.test(o) && /\b(fruit|apple)\b/.test(rest))) || !/\b(pips?|seeds?)\b/.test(`${rest} ${things.join(' ')}`)) return
    const k = this.#make('apple')
    if (!k) return
    h.use({ fruit: 1 }); h.give(k, 2); h.do('cut', 0.08, { event: 'Took the pips out of a fruit' })
    return `You open the fruit. In the middle of it lie small brown seeds, smooth and hard. You have ${some(2, k)}, and the wet flesh of the fruit fell apart.`
  }
  /** Sticks round what is small. */
  #fence(word: string, things: string[], at: string, idea: string, h: Hands): string | undefined {
    const all = `${at} , ${idea} , ${things.filter(o => !parse(o)).join(' ')}`
    if (!/^(put|build|stick|lean|tie|weave|make|place|set|stack|press|push|surround|protect|guard|dig|lay|stand|plant|drive|hit)$/.test(word) || !(/\b(fence\w*|round|around|protect\w*|guard\w*|keep (them|it|the|animals|hares|mice)\b.*\b(away|out|off)|ring|circle|cage)\b/.test(all) || /^(surround|protect|guard)$/.test(word))) return
    if (/\b(garden|bed|house|home|shelter|fire|beds|hens?)\b/.test(all)) return
    const p = this.#meant(all, NEAR + 0.4, /\b(tree|shoot|plant|seed|acorn)\b/.test(all)), have = h.have(), said = things.map(o => parse(o)).filter(o => o !== undefined), of = said.find(o => have[o.what] && (o.what === 'stick' || o.what === 'pole'))?.what ?? (!said.length ? ['stick', 'pole'].find(k => have[k]) : undefined)
    if (!p || !of && said.length) return
    this.#b.face([p.x, p.z])
    if (p.fence) return h.fail('lean', `Sticks stand round ${this.#the(p)} already, close to each other.`, 0.05)
    if (!of || have[of]! < 4) return h.fail('lean', 'A few sticks stand round it, and between them there is room for each animal. They fall over, and you keep them.', 0.1)
    if (stageOf(p.kind, p.up) === 'young' || stageOf(p.kind, p.up) === 'grown') return h.fail('lean', `The sticks do not reach round ${this.#the(p)}. It is high, and its bark is hard.`, 0.1)
    h.use({ [of]: Math.min(6, have[of]!) }); this.#put(p, { fence: true }); h.do('lean', 0.4, { event: 'Put a fence round a young tree', skill: 'building', much: 0.02 })
    return `You push the sticks into the earth in a small ring, close to each other. ${this.#the(p)[0]!.toUpperCase()}${this.#the(p).slice(1)} is in the middle of them.`
  }
  #wet(word: string, things: string[], at: string, idea: string, h: Hands): string | undefined {
    const all = `${things.join(' , ')} , ${at} , ${idea}`
    if (!(word === 'water' || (/^(pour|give|splash|carry|spread|throw|bring|soak|sprinkle)$/.test(word) && /\bwater\b/.test(all))) || /\b(garden|bed|rows?|vegetables?|carrots?)\b/.test(all)) return
    const p = this.#meant(all, NEAR + 0.4)
    if (!p) return
    h.do('spread', 0.15, { event: 'Watered a young tree', skill: 'gardening', much: 0.01 })
    return this.#drinks(p)
  }
  #drinks(p: Tree_): string { const dry = this.#dry(p); this.#b.face([p.x, p.z]); this.#put(p, { wet: this.#now }); return `The water runs into the earth round ${this.#the(p)}, and the earth gets dark.${dry ? ' It drinks all of it at once.' : ''}` }
  /** The water of his garden, when no bed is beside him. */
  waters(): string | undefined { const p = this.#near(NEAR)[0]; return p && this.#drinks(p) }
  /** He takes a shoot with its roots. */
  #dig(word: string, things: string[], at: string, h: Hands, idea = ''): string | undefined {
    const what = [...things, at].filter(Boolean).join(' , ')
    if (!/^(dig|pull|take|lift|uproot|move|remove|gather|get|carry)$/.test(word) || !YOUNG.test(what) || /\b(branch|leaves|bark|stick)\b/.test(what.replace(/digging sticks?/g, ''))) return
    if (things.some(o => { const k = parse(o)?.what; return !!k && !stuff(k).tool && k !== 'digging stick' && !NAMES.some(n => this.#kind(sortOf(n).shoot.is)?.id === k) }) || /\b(poles?|logs?|wood|firewood|cut|down|fell)\b/.test(idea)) return // "take a pole, small tree": he wants the pole
    const p = this.#meant(what, NEAR, true), has = NAMES.some(n => { const k = this.#kind(sortOf(n).shoot.is)?.id; return k && h.have()[k] })
    if (!p && has && word !== 'dig') return
    if (!p) { // one that he did not plant, or none
      const s = this.#s, [tree] = treesNear(s.x, s.z, NEAR + 1).filter(t => Math.hypot(t.x - s.x, t.z - s.z) < t.trunk + NEAR - 0.4).sort((a, b) => a.trunk - b.trunk)
      if (!/^(dig|uproot|move|take|carry)$/.test(word) && !/\b(roots?|home|house|plant)\b/.test(idea)) return
      if (!tree) return 'No small tree stands beside you.'
      this.#b.face([tree.x, tree.z]); return h.fail('dig', 'You dig at the foot of the tree. Its roots go deep and far, and it does not move.', 0.3)
    }
    if (p.up < UP) return h.fail('dig', `Nothing green is there yet. Under the earth lies the ${sortOf(p.kind).seeds} that you put there, and you leave it.`, 0.05)
    this.#b.face([p.x, p.z])
    if (highOf(p.kind, p.size, p.up) > 1.5) return h.fail('dig', `You dig at the foot of ${this.#the(p)}. Its roots go deep and far, and it does not move.`, 0.3)
    const k = this.#put_(sortOf(p.kind).shoot)
    if (!k) return
    if (p.dead) { this.#set({ ...this.#f, all: this.#f.all.filter(o => o !== p) }); h.do('dig', 0.1, { event: 'Pulled up a dry shoot' }); return 'The dry stem comes out of the earth, and its roots are brown. You let it fall.' }
    this.#set({ ...this.#f, all: this.#f.all.filter(o => o !== p), dug: { ...this.#f.dug, [p.kind]: [...(this.#f.dug[p.kind] ?? []), p.up].slice(-20) } })
    h.give(k, 1); h.do('dig', 0.35, { event: 'Dug up a young tree', skill: 'gardening', much: 0.02 })
    return `You dig all round it, deep and slowly, and lift it out. You have ${some(1, k)}, with thin white roots and dark earth on them.${p.fence ? ' The sticks round it fell over.' : ''}`
  }

  /** "The small tree" in his paws has a name of its own. undefined: he holds none, or one stands beside him. */
  holds(name: string, lies = false): string | undefined {
    const n = plain(name), c = lies ? this.hands?.have() ?? {} : this.#s.carry
    if (!YOUNG.test(n) || this.#meant(n, NEAR)) return
    for (const k of NAMES) { const id = this.#kind(sortOf(k).shoot.is)?.id; if (id && c[id]) return stuff(id).one }
  }
  /** His own name for a tree. undefined: he means something else. */
  nameIt(thing: string, name: string): string | undefined {
    const n = plain(thing), p = this.#meant(n, NEAR + 1.5), to = name.trim().slice(0, 30)
    if (!p || !(YOUNG.test(n) || /\b(trees?|oaks?|pines?|birch(es)?|rowans?|plants?)\b/.test(n) || (p.name && n === p.name.toLowerCase()))) return
    const low = plain(to)
    if (!/^\p{L}[\p{L} '-]*$/u.test(to) || parse(low) || placeCalled(this.#s, low) || this.#f.all.some(o => o !== p && o.name?.toLowerCase() === low) || TREEISH.test(low)) return `"${to}" cannot be its name.`
    this.#put(p, { name: to }); this.#b.changed(`Named the tree ${to}`)
    return `The ${this.#is(p)} is called "${to}" now.`
  }

  // ---- time

  #dry(p: Tree_): boolean { const st = stageOf(p.kind, p.up); return !p.dead && (st === 'shoot' || st === 'small') && this.#now - p.wet > DRY * DAY && degreesAt(this.#now, this.#s) > 8 }
  pulse(s: State, now: number, event?: string): void {
    this.#name()
    // He finds the seeds when he eats a fruit. Not each time: a few of them are enough for him to see what they are.
    if (event && /^Ate (\S+ )?fruits?$/.test(event) && this.hands) { const id = this.#seed('apple'); if (!(id && this.hands.have()[id])) { const k = this.#make('apple'); if (k) { this.hands.give(k, 1); s.news = [...s.news, 'In the middle of the fruit was a small brown pip, smooth and hard. You did not eat it, and it is in your paw.'].slice(-6) } } }
    if (now - this.#looked < HOUR && now >= this.#looked) return
    this.#looked = now
    if (!this.#sane) { this.#sane = true; this.#past(now) }
    if (!this.#f.all.length) return this.#draw()
    // How the weather was since the last look, for all of them at once.
    let changed = false
    const cold = yearAt(now, s).snow > 0.2, eaters = this.#eaters(s, now)
    const all = this.#f.all.map(p => {
      if (this.#down(p)) { if (now - p.grew < DAY) return p; changed = true; return { ...p, grew: now, wet: now } } // it grows again out of its stump: see felled.ts
      const days = (now - p.grew) / DAY
      if (days < 1 / 24) return p
      changed = true
      let wet = p.wet, up = p.up, dead = p.dead
      const n = Math.min(400, Math.max(1, Math.ceil(days * 4))), step = days / n
      for (let i = 1; i <= n && !dead; i++) {
        const at = p.grew + i * step * DAY
        if (rainAt(at, s) > 0.05 || yearAt(at, s).snow > 0.1) wet = Math.max(wet, at)
        const st = stageOf(p.kind, up), thin = st === 'shoot' || st === 'small', thirst = (at - wet) / DAY
        if (yearAt(at, s).snow <= 0.2 && !(thin && thirst > DRY)) up += step
        if (st === 'shoot' && thirst > WITHERS) dead = at
      }
      // It does not come into his way: it stays thin as long as something of his is near, or he stands there.
      const edge = (u: number) => shareOf(p.kind, u) >= STANDS
      if (edge(up) && !edge(p.up) && !this.#free(p)) up = p.up
      // The trunk does not grow into what he built beside it, or over a thing that lies there.
      else if (thickOf(p.kind, up) > thickOf(p.kind, p.up) && !this.#room(p, thickOf(p.kind, up))) up = p.up
      const next: Tree_ = { ...p, up: Math.min(up, sortOf(p.kind).days + 1), wet, grew: now, ...(dead && { dead }) }
      if (next.fence && (treeOf(next)?.trunk ?? 0) > 0.3) delete next.fence // the trunk fills it, and the old sticks fall
      return dead || cold ? next : this.#bite(next, p, days, now, eaters)
    }).filter(p => !(p.dead && now - p.dead > 20 * DAY))
    if (changed) this.#set({ ...this.#f, all }); else this.#draw()
  }
  #free(p: Tree_) { const s = this.#s; return this.#off(p) > 1.5 && !homeAt(s.built, p.x, p.z, 1) && !s.built.some(b => !b.held && distanceTo(b, p.x, p.z) < (b.site ? 2 : 1.3)) && !s.heaps.some(h => this.#gap(h, p) < 0.9) && !s.fires.some(f => f.until > this.#now && this.#gap(f, p) < 1.3) && this.#round(p.x, p.z) }
  #room(p: Tree_, thick: number) { const s = this.#s; return this.#off(p) > thick + 0.3 && !s.built.some(b => !b.held && distanceTo(b, p.x, p.z) < thick + (b.site ? 1.6 : 0.9)) && !s.heaps.some(h => this.#gap(h, p) < thick + 0.05) && !s.fires.some(f => f.until > this.#now && this.#gap(f, p) < thick + 0.6) }
  /** The first look. While the switch was off his trees were not in the land, and he could build where one stood: then it is thin again. And a file can hold a time that has not come yet, but nothing of it happened later than now. */
  #past(now: number): void {
    const s = this.#s, over = (p: Tree_) => !!treeOf(p) && (!!homeAt(s.built, p.x, p.z) || s.built.some(b => !b.held && distanceTo(b, p.x, p.z) < thickOf(p.kind, p.up) + 0.1))
    if (this.#f.all.some(over)) this.#set({ ...this.#f, all: this.#f.all.map(p => (over(p) ? { ...p, up: thinDays(p.kind) } : p)) })
    const f = this.#f, late = (n?: number) => n !== undefined && (n > now || n < now - 1e13), t = (n: number) => (late(n) ? now : n)
    if (f.all.some(p => [p.at, p.grew, p.wet, p.bite, p.took, p.dead].some(late)) || Object.values(f.seeds).some(late)) this.#set({ ...f, all: f.all.map(p => ({ ...p, at: t(p.at), grew: t(p.grew), wet: t(p.wet), ...(p.bite !== undefined && { bite: t(p.bite) }), ...(p.took !== undefined && { took: t(p.took) }), ...(p.dead !== undefined && { dead: t(p.dead) }) })), seeds: Object.fromEntries(Object.entries(f.seeds).map(([k, n]) => [k, t(n)])) })
  }
  #gap(a: { x: number; z: number }, b: { x: number; z: number }) { return Math.hypot(a.x - b.x, a.z - b.z) }
  /** The animals of his that eat green things. */
  #eaters(s: State, now: number): { x: number; z: number; kind: string }[] { return (this.#b.grown?.by('pets', p => p.shows()?.all) ?? []).filter(b => ['cow', 'horse', 'hen', 'pig'].includes(b.kind) && b.path.length > 0).map(b => { const at = b.path.at(-1)! as readonly [number, number, ...number[]]; return { x: at[0], z: at[1], kind: b.kind } }) }
  /** Something eats of it now and then. Once in a day it can happen, and by the day and the place it is always the same. */
  #bite(p: Tree_, was: Tree_, days: number, now: number, eaters: { x: number; z: number; kind: string }[]): Tree_ {
    const st = stageOf(p.kind, was.up), day = Math.floor((now - p.at) / DAY)
    if (p.fence || (st !== 'seed' && st !== 'shoot') || day <= Math.floor((was.grew - p.at) / DAY) || (p.bite !== undefined && now - p.bite < 3 * DAY)) return p
    const shut = (o: { x: number; z: number }) => !!this.#b.grown?.by('farm', f => f.penned(o)), own = eaters.find(e => this.#gap(e, p) < 14 && shut(e) === shut(p)), luck = terrain().chance(Math.round(p.x * 100) + day, Math.round(p.z * 100), 1250), k = Math.min(3, Math.max(1, days))
    if (luck >= k * (st === 'seed' ? (p.kind === 'nut' || p.kind === 'oak' ? 0.045 : 0.02) : own ? 0.1 : 0.05)) return p
    const bitten = (p.bitten ?? 0) + 1
    if (st === 'seed') return { ...p, dead: now, by: 'mouse' }
    return { ...p, up: UP + 0.5, bitten, bite: now, by: own?.kind ?? (luck * 1000 % 2 < 1 ? 'hare' : 'mouse'), ...(bitten > 3 && { dead: now }) }
  }

  // ---- what he sees

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep') return []
    const out: Fact[] = [], h = this.hands, have = h?.have() ?? {}, light = isLight(now, s), year = yearAt(now, s), snow = year.snow > 0.2, sunny = light && rainAt(now, s) < 0.05
    const say = (key: string, text: string, weight: number, again = OFTEN, at?: { x: number; z: number }) => out.push({ key: `plant ${key}`, text, weight, again, ...(at && { spots: [[at.x, at.z]] as const }) })
    for (const p of this.#near(light ? SEES : NEAR).slice(0, 4)) {
      const off = this.#off(p), beside = off < NEAR + (treeOf(p)?.trunk ?? 0), st = stageOf(p.kind, p.up), n = sortOf(p.kind).name, green = p.kind === 'pine' ? 'needles' : 'leaves', name = p.name ? `${p.name}, the ${n} that you planted,` : `the ${n} that you planted`, Name = name[0]!.toUpperCase() + name.slice(1), high = highOf(p.kind, p.size, p.up)
      if (p.dead) { if (beside) say(`dead ${p.id}`, p.by === 'mouse' && p.up < UP ? `The earth is open where you put the ${sortOf(p.kind).seeds}, and only a bitten shell lies there.` : p.by ? `Only a short brown stub is left of ${name}. It was bitten off again and again.` : `${Name} is brown and dry, and its ${green} fall off when you touch it.`, 0.6, OFTEN, p); continue }
      if (st === 'seed') { if (beside && !snow) say(`seed ${p.id}`, `The earth is dark and flat where you put the ${sortOf(p.kind).seeds}. Nothing green is there.`, 0.32, 72, p); continue }
      if (p.bite !== undefined && now - p.bite < 4 * DAY) { say(`bitten ${p.id} ${p.bitten}`, `Something bit off the ${green} of ${name}. ${p.by === 'hare' ? 'Round droppings of a hare lie beside it.' : p.by === 'mouse' ? 'Tiny marks of teeth are on the stem.' : `Marks of the feet of the ${p.by} are beside it.`}`, 0.6, OFTEN, p); continue }
      if (this.#dry(p)) { if (beside || off < 6) say(`dry ${p.id}`, `The ${green} of ${name} hang down, and the earth round it is dry and grey.`, 0.62, 24, p); continue }
      if (this.#bears(p) > 0) { say(`bears ${p.id} ${Math.floor((now - s.born) / (YEAR * DAY))}`, `${sortOf(p.kind).bears === 'fruit' ? 'Red fruit hangs' : 'Nuts hang'} on ${name}.`, 0.6, OFTEN, p); continue }
      const size = st === 'shoot' ? (p.up < 9 && !p.moved ? undefined : 'as high as your paw') : high < 0.8 ? 'as high as your knee' : high < 1.4 ? 'as high as your head' : high < 3 ? 'higher than you' : st === 'grown' ? undefined : 'much higher than you, with a thin trunk'
      const text = st === 'shoot' && !size ? `A thin ${p.kind === 'pine' || year.leaves > 0.3 ? `green shoot with small ${green}` : 'bare shoot'} comes out of the earth where you put the ${sortOf(p.kind).seeds}.` : st === 'grown' ? `${Name} is a grown tree${sunny && (p.kind === 'pine' || year.leaves > 0.5) ? ', and its shade lies on the ground' : ''}.` : `${Name} is ${size}.`
      if (beside || st !== 'shoot') say(`${st} ${size ?? ''} ${p.id}`, text, st === 'shoot' && !size ? 0.62 : 0.42, OFTEN * 1.5, p)
      if (beside && light && !snow && !p.fence && st === 'shoot') say(`open ${p.id}`, `The grass round ${name} is short, and small animals walk there.`, 0.33, OFTEN, p)
    }
    const [lie] = this.#lying(), has = lie && this.#seed(lie.kind)
    if (lie && light) {
      say(`under ${lie.kind}`, snow ? `Small seeds lie on the snow under the tree beside you.` : UNDER[lie.kind]!.lie, 0.36, OFTEN)
      if (!snow && has && have[has]) say(`root ${lie.kind}`, UNDER[lie.kind]!.root, 0.44, OFTEN * 2)
    }
    const pip = this.#seed('apple')
    if (pip && have[pip]) say('pip', 'The brown pip from the fruit is hard and whole, and one end of it is pointed.', 0.34, OFTEN * 2)
    return out
  }
  told(): void {}

  #when(p: Tree_): string { const s = this.#s, year = (t: number) => Math.floor((t - yearDay(t, s) * DAY + 1000) / (YEAR * DAY)), n = year(this.#now) - year(p.at); return `in the ${SEASON[seasonOf(p.at, s)]}${n <= 0 ? '' : n === 1 ? ' of the last year' : ` ${['', '', 'two', 'three', 'four', 'five', 'six'][n] ?? 'many'} years ago`}` }
  look(name: string): { text: string; at: Pt } | undefined {
    const n = plain(name), p = this.#meant(n, 7, false) ?? (/^((the|my|a) )?((planted|young|small|my) )*(tree|plant|seed)s?$/.test(n) && !treesNear(this.#s.x, this.#s.z, 3).some(t => !this.#f.all.some(p => p.x === t.x && p.z === t.z)) ? this.#near(NEAR + 1)[0] : undefined)
    if (!p || (parse(n) && this.hands?.have()[parse(n)!.what] && !YOUNG.test(n) && !/\bplanted\b/.test(n))) return
    const st = stageOf(p.kind, p.up), at: Pt = [p.x, p.z], put = `You ${p.moved ? 'set it into the earth here' : 'put it into the earth'} ${this.#when(p)}.`
    if (p.dead) return { at, text: `It is brown and dry. ${put}` }
    if (st === 'seed') return { at, text: `Only ${yearAt(this.#now, this.#s).snow > 0.2 ? 'snow' : 'dark earth'} is there. Under it lies the ${sortOf(p.kind).seeds}. ${put}` }
    return { at, text: `${p.name ? `This is ${p.name}, ` : 'This is '}${/^[aeiou]/.test(this.#is(p)) ? 'an' : 'a'} ${this.#is(p)}. ${put}${this.#dry(p) ? ` Its ${p.kind === 'pine' ? 'needles' : 'leaves'} hang down.` : ''}${p.fence ? ' Sticks stand round it.' : ''}${this.#bears(p) > 0 ? ` ${sortOf(p.kind).bears === 'fruit' ? 'Fruit hangs' : 'Nuts hang'} on it.` : ''}` }
  }
  where(name: string): Place | undefined {
    const n = plain(name).replace(/^(the|a|that|my) /, ''), s = this.#s, own = /^(my )/.test(plain(name))
    const all = this.#f.all.filter(p => !this.#down(p) && (p.name?.toLowerCase() === n || (YOUNG.test(n) && !/\s(of|at|near)\s/.test(n)) || (/^(planted|own) /.test(n) && (TREEISH.test(n) || NAMES.some(k => sortOf(k).words.test(n)))) || (own && (n === 'tree' || n === 'trees' || n === sortOf(p.kind).name)))).filter(p => !NAMES.some(k => sortOf(k).words.test(n)) || sortOf(p.kind).words.test(n) || p.name?.toLowerCase() === n).sort((a, b) => Number(b.name?.toLowerCase() === n) - Number(a.name?.toLowerCase() === n) || this.#off(a) - this.#off(b)), p = all[0]
    if (!p || this.#off(p) > 400) return
    const to = Math.atan2(s.x - p.x, s.z - p.z), r = (treeOf(p)?.trunk ?? 0) + 0.75
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) { const q: Pt = [p.x + Math.sin(to + off) * r, p.z + Math.cos(to + off) * r]; if (!blocked(...q)) return { name: this.#called(p), at: [p.x, p.z], stand: q } }
  }

  // ---- what a window gets, and the file

  shows(): PlantsShown { return this.#shown }
  #draw(): void {
    if (!this.#s) return
    const now = this.#now, all = this.#f.all.map((p): PlantShown => { const bears = this.#bears(p); return { id: p.id, kind: p.kind, x: p.x, z: p.z, turn: p.turn, size: p.size, up: Math.floor(p.up * 2) / 2, ...(p.fence && { fence: true as const }), ...(this.#dry(p) && { dry: true as const }), ...(p.bite !== undefined && now - p.bite < 4 * DAY && { eaten: true as const }), ...(p.dead && { dead: true as const }), ...(bears && { bears }) } }), key = JSON.stringify(all)
    if (key !== this.#shown.key && (all.length || this.#shown.all.length)) this.#shown = { key, all }
    putPlanted(all.flatMap(p => (p.dead ? [] : treeOf(p) ?? [])))
  }
  #put(p: Tree_, more: Partial<Tree_>): void { this.#set({ ...this.#f, all: this.#f.all.map(o => (o === p ? { ...o, ...more } : o)) }) }
  #kind(is: string): Kind | undefined { return this.#b.grown?.matters?.matter.byIs(is) }
  /** The key of the seed of this kind of tree, when this world has it. */
  #seed(k: SortName): string | undefined { const { seed } = sortOf(k); return typeof seed === 'string' ? seed : this.#kind(seed.is)?.id }
  #make(k: SortName): string | undefined { const { seed } = sortOf(k); return typeof seed === 'string' ? seed : this.#put_(seed) }
  /** The kind is in the table and on the disk before a heap names it. */
  #put_(k: Omit<Kind, 'id' | 'at'>): string | undefined { const m = this.#b.grown?.matters, had = m?.matter.byIs(k.is), it = had ?? m?.matter.add(k, this.#now); if (it && !had) { m!.save(); this.#name() } return it?.id }
  #named = new Set<string>()
  #name(): void { if (this.#named.size < NAMES.length) for (const n of NAMES) { const { seed, also } = sortOf(n), k = this.#named.has(n) || typeof seed === 'string' ? undefined : this.#kind(seed.is); if (k) { this.#named.add(n); if (also) nameSeed(k, also) } } }

  held(by: number): void { if (by > 0) this.#set({ ...this.#f, all: this.#f.all.map(p => ({ ...p, at: p.at + by, grew: p.grew + by, wet: p.wet + by, ...(p.bite !== undefined && { bite: p.bite + by }), ...(p.took !== undefined && { took: p.took + by }), ...(p.dead !== undefined && { dead: p.dead + by }) })), seeds: Object.fromEntries(Object.entries(this.#f.seeds).map(([k, n]) => [k, n + by])) }) }
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)); this.#looked = -Infinity; this.#under = undefined }
  close(): void { putPlanted() }
  #set(f: PlantFile) { const had = this.#f.next > 1 || Object.keys(this.#f.seeds).length > 0; this.#f = f; this.#draw(); if (had || f.next > 1 || Object.keys(f.seeds).length) saveLater(this.#file, f) }
}
