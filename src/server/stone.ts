/**
 * He breaks large rocks: he sees a crack, opens it with wedges, water, frost or fire, and at the end the rock lies in two halves with blocks beside it. Then the ring of stones round his fire.
 * stone.json in the folder of his life holds what he did to which rock, and nothing else: an older program does not read it, and the land itself stays as it is. The blocks are stuff like any other. Only with "stone". The rules are in src/shared/stone.ts.
 */
import { join } from 'node:path'
import { stepOf } from '../shared/age.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { parse, some, stuff, type Action, type Have, type Skill } from '../shared/craft.ts'
import { JOY } from '../shared/drive.ts'
import { blocked, ground, rocksNear, waterNear, type Pt } from '../shared/land.ts'
import { distanceTo, homeAt, type Built, type Heap } from '../shared/made.ts'
import type { Kind } from '../shared/matter.ts'
import { heatOf } from '../shared/laws.ts'
import { isLight, rainAt, yearAt } from '../shared/seasons.ts'
import { atRock, BLOCK, COALS, COOLS, DRESS, FIRE_REACH, FLAT, FREEZES, hasCrack, HEARTH, hearthOf, HEATS, hoursFor, IN_CRACK, isAtRock, isElsewhere, isRing, keyOf, LONGER, NOT_ROCK, opensRock, piecesOf, ROCK, SOAK, SQUARED, STAYS_HOT, STRETCH, SWELLS, tooLarge, tooSmall, WEDGES, wedgesFor, type StoneShown, type Worked } from '../shared/stone.ts'
import type { Place } from '../shared/land.ts'
import type { State, Then } from '../shared/state.ts'
import type { Rock } from '../shared/terrain.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { pawsFull } from './paws.ts'
import type { Try } from './trying.ts'

/** What his paws lend to this file: see Trying. */
export type Hands = {
  have: () => Have; heaps: () => Heap[]; use: (uses: Have) => void; give: (k: string, n: number) => void; lay: (k: string, n: number, into?: Heap) => void; worn: (tool: string, much: number) => void
  nature: (act: Action, have: Have, words: string) => string | undefined // what a law makes of it here. undefined: no law covers it
  do: (act: Action, hours: number, then: Then) => void; fail: (act: Action, says: string, hours: number) => string; skill: (k: Skill) => number; practised: (k: Skill, much: number) => void; learn: (key: string, by: Action, of: string[]) => void
}
/** The work that goes on now. start: when it began, so that it is told from every other one. */
type Job = { kind: 'drive' | 'dress' | 'ring'; start: number; until: number; rock?: string; at?: [number, number]; with?: Have; tool?: string }
/** dress: how much of the block that he works on is flat already, 0 to 1. */
export type StoneFile = { v: 1; rocks: Record<string, Worked>; job?: Job; dress?: number }
const NEAR = 2.6, SEES = 12, KEPT = 300 // metres from the side of a rock to his paws, and to his eyes; so many rocks he remembers
const OFTEN = 96, SOMETIMES = 60 // of his hours until the same fact can come again
const DIGS = /^(mine|quarry|excavate)$/, STRIKES = /^(hit|cut|strike|knock|break|smash|chip|crack|pound|hammer|bang|beat|crush|split|cleave|chisel|carve|chop|drive|wedge|pry|lever|force|ram|open|mine|quarry|excavate)$/, PUTS = /^(press|put|push|insert|place|stick|jam|lean|use|set|dig|rub|make|do|try|work|tap)$/, POURS = /^(pour|splash|soak|douse|wet|spread|throw|press|put|use|quench|cool)$/
const WATER = /\b(water|snow|ice)\b/, FIRE = /\b(fire|flames?|burn\w*|heat\w*|hot|kindle|light)\b/
const isStone = (k: string) => { const s = stuff(k); return !s.tool && (s.hard ?? 0) >= 0.7 && (s.heavy ?? 0) >= 0.7 }
/** What drives a wedge or takes chips off a stone. */
const hammers = (k: string) => { const s = stuff(k); return k === 'stone axe' || k === 'axe head' || ((s.hard ?? 0) >= 0.7 && (s.heavy ?? 0) >= 0.6 && !s.sharp) }
const plain = (t = '') => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim()
/** A stick or a pole: thin and stiff enough for a crack. */
const isWood = (k: string) => { const s = stuff(k); return !s.tool && (s.long ?? 0) > 0.4 && (s.stiff ?? 0) > 0.5 && !!s.burns && !s.flat && k !== 'log' }
/** A stick with a hard point is a good wedge too. It is a tool of his, so it goes in only when he names it. */
const POINTED = 'digging stick'
/** More words for what comes out of a rock. Only a world that has the kind knows them. */
const ALSO = { [BLOCK.is]: ['block', 'blocks', 'block of stone', 'blocks of stone', 'block of rock', 'blocks of rock', 'rock block', 'rock blocks'], [SQUARED.is]: ['square stone', 'square stones', 'squared block', 'squared blocks', 'square block', 'square blocks', 'square stone block', 'square stone blocks', 'squared stone block', 'squared stone blocks', 'cut stone', 'cut stones', 'dressed stone', 'dressed stones'] }
const RING_WORDS = /^(hearth|fire ?(place|ring|pit)|(stone )?ring( of stones)?( (round|around) the (fire|ash))?|stones (round|around) the (fire|ash)|oven|kiln|furnace)$/, FIRE_ONLY = /^(on |into |at |over )?(the |my |a )?(red |hot )?(fire|flames?|embers?|coals?)$/

const GOES_ON = /^((the|a|my) )?((\w+ing|split|break|open|drive|large|big|cracked) (at |on |in )?(the |a |my )?)*(rock|boulder|crack|wedges?)\b/
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
/** One rock of the file, as it must be. A broken one is left out, and the others stay. */
const sound = (key: string, w: Worked | null | undefined): boolean => !!w && typeof w === 'object' && isNumber(w.x) && isNumber(w.z) && keyOf(w) === key && isNumber(w.open) && isNumber(w.wedges) && [w.wet, w.swelled, w.heat, w.hot, w.split].every(n => n === undefined || isNumber(n))

export class Stone implements Part {
  readonly name = 'stone' as const
  hands: Hands | undefined
  #b: Body
  #file: string
  #f: StoneFile
  #shown: StoneShown = { key: '', rocks: [] } // also before the first one: from that a window knows that it draws the cracks
  #rocks: { x: number; z: number; all: Rock[] } | undefined
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'stone.json')
    const f = loadPart<StoneFile>(this.#file)
    this.#f = { v: 1, rocks: Object.fromEntries(Object.entries(f?.rocks && typeof f.rocks === 'object' ? f.rocks : {}).flatMap(([k, w]) => (sound(k, w) ? [[k, w]] : []))), ...(f?.job && typeof f.job === 'object' && isNumber(f.job.start) && isNumber(f.job.until) && { job: f.job }), ...(isNumber(f?.dress) && { dress: f.dress }) }
    this.#draw()
  }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }

  // ---- rocks

  /** The rocks round him that are large enough, the nearest side first. They never change, so they are looked up only when he went on. */
  #near(s: State): (Rock & { off: number })[] {
    if (!this.#rocks || Math.hypot(this.#rocks.x - s.x, this.#rocks.z - s.z) > 1.5) this.#rocks = { x: s.x, z: s.z, all: rocksNear(s.x, s.z, SEES + 4).filter(r => !tooSmall(r)) }
    return this.#rocks.all.map(r => ({ ...r, off: Math.hypot(r.x - s.x, r.z - s.z) - r.r })).sort((a, b) => a.off - b.off)
  }
  #of(r: { x: number; z: number }): Worked | undefined { return this.#f.rocks[keyOf(r)] }
  #cracked(r: Rock): boolean { return hasCrack(r) || !!this.#of(r)?.crack }
  #put(r: { x: number; z: number }, more: Partial<Worked>) {
    const key = keyOf(r), was = this.#f.rocks[key] ?? { x: r.x, z: r.z, open: 0, wedges: 0 }, rocks = { ...this.#f.rocks, [key]: { ...was, ...more } }, all = Object.keys(rocks)
    if (all.length > KEPT) { const idle = all.find(k => k !== key && !rocks[k]!.split && !rocks[k]!.open); if (idle) delete rocks[idle] }
    this.#set({ ...this.#f, rocks }); this.#draw()
  }
  /** The rock that he means: the one that he works on, one with a crack, or the nearest one. */
  #aim(crack: boolean): (Rock & { off: number }) | undefined {
    const all = this.#near(this.#s).filter(r => r.off < NEAR), whole = all.filter(r => !this.#of(r)?.split)
    return whole.find(r => (this.#of(r)?.open ?? 0) > 0 || this.#of(r)?.wedges) ?? (crack ? whole.find(r => this.#cracked(r)) : undefined) ?? whole.find(r => this.#cracked(r) && r.off < whole[0]!.off + 1) ?? whole[0] ?? all[0]
  }

  // ---- a try

  attempt(t: Try): string | undefined {
    const h = this.hands
    if (!h || stepOf(this.#s) === 'dying' || this.#b.heavy()) return // then the answer is the same as for each other work
    const [first = '', ...more] = t.action.toLowerCase().trim().split(/\s+/), word = first, things = t.things.map(plain), rest = [more.join(' '), t.on, t.where].map(plain).filter(Boolean), idea = plain(t.idea), at = [...rest, idea].join(' , '), all = [...things, at].join(' , ')
    return this.#blows(word, things, rest, idea, h) ?? this.#ring(word, things, rest.join(' , '), idea, h) ?? this.#pieces(word, things, rest, idea, h) ?? this.#melt(word, things, at, h) ?? this.#roll(word, all, h) ?? this.#square(word, things, at, h) ?? this.#rock(t, word, things, rest, idea, h)
  }

  /** What he does to a large rock. undefined: he means something else, also when he does it on the rock or beside it. */
  #rock(t: Try, word: string, things: string[], rest: string[], idea: string, h: Hands): string | undefined {
    const all = [...things, ...rest, idea].join(' , ')
    if (/^(burn|light|kindle|ignite)$/.test(word)) { const by = /\b(rock|boulder)\b/.test(all) && this.#aim(false); if (by) this.#b.face([by.x, by.z]); return } // his fire goes to a free spot in front of him, and that is at the rock
    // The place that he names wins over his idea. With a crack alone, another thing in his idea is the one that has it, but "blocks for my house" is only what he strikes for.
    const other = (o: string) => isElsewhere(o) || this.#s.built.some(b => !isRing(b) && !parse(b.name) && !WEDGES.test(b.name) && !isAtRock(plain(b.name)) && o.replace(/^((on|at|to|in|into|against|under|over|of|the|my) )+/, '') === plain(b.name)), names = (o: string) => /\b(rocks?|boulders?)\b/.test(o), bare = idea.replace(/\bfor (a |the |my |this )?(\w+ )?\w+$/, '')
    if (rest.some(other) ? !rest.some(o => isAtRock(o) && !/^((in|into|the|a) )*(cracks?|gap)$/.test(o)) : !rest.some(names) && !things.some(names) && isElsewhere(STRIKES.test(word) ? bare : idea)) return
    const opens = opensRock(idea) || opensRock([word, ...rest].join(' ')), inCrack = IN_CRACK.test(idea) && !NOT_ROCK.test(idea), named = rest.some(isAtRock), sits = !!this.#sits(), deeper = sits && STRIKES.test(word) && (WEDGES.test(all) || /\b(deeper|further|farther)\b/.test(idea)) && !NOT_ROCK.test(idea), pushed = named && WEDGES.test(idea) && /^(lean|press|put|push|insert|place|stick|jam|set)$/.test(word) && things.some(o => { const k = parse(o)?.what; return !!k && (isWood(k) || k === POINTED) }), crack = inCrack || pushed || rest.some(o => isAtRock(o) && /\b(cracks?|clefts?|gap|opening|wedges?)\b/.test(o))
    const isRock = (o: string) => /^((a|the|this|that) )?(rock|boulder)$/.test(o) || (ROCK.test(o) && isAtRock(o)), kinds = things.filter(o => !isRock(o)).map(o => parse(o)?.what).filter(k => k !== undefined), blocks = [BLOCK, SQUARED].map(k => this.#kind(k.is)?.id), wood = kinds.find(k => isWood(k) || k === POINTED) ?? (inCrack ? rest.map(o => parse(o)?.what).find(k => !!k && (isWood(k) || k === POINTED)) : undefined), sticks = t.on ? [...t.things, t.on] : t.things, soft = kinds.find(k => !hammers(k) && !stuff(k).sharp && !isWood(k) && k !== POINTED && k !== 'pot'), hits = kinds.some(hammers)
    const digs = DIGS.test(word) && !rest.length && things.every(o => { const k = parse(o)?.what, n = o.replace(/^((\d+|a|an|the|my|some) )+/, ''); return isRock(o) || (k !== undefined && (n === stuff(k).one || n === stuff(k).many)) }) && kinds.every(k => hammers(k) || stuff(k).sharp || isWood(k)), strikes = STRIKES.test(word) || opens
    if (!named && !opens && !inCrack && !deeper && !digs && !things.some(isRock) && !(WEDGES.test(things.join(' , ')) && !rest.length && STRIKES.test(word) && hits)) return
    const wet = POURS.test(word) && !hits && !wood && !soft && (/^(pour|splash|soak|douse|wet)$/.test(word) || WATER.test(things.join(' , ')) || (WATER.test(idea) && kinds.every(k => k === 'pot'))), out = /\b(pull\w*|take|taking|get|remove|draw)\b.*\b(out|off|from|back)\b/.test(idea) && /\b(wedges?|sticks?|wood|it)\b/.test(idea)
    if (!wet && !out && !opens && !inCrack && !(crack && WEDGES.test(idea)) && NOT_ROCK.test(crack && wood && rest.some(names) ? bare : idea)) return
    if (kinds.some(k => blocks.includes(k)) && !opens) return
    if (!wet && (!(STRIKES.test(word) || PUTS.test(word) || opens) || (/^(dig|rub|lean)$/.test(word) && !crack && !opens))) return
    if (!crack && !opens && kinds.length && kinds.every(k => k === 'flint') && rest.every(o => /^(on )?(a )?rock$/.test(o))) return // one hard stone on another one
    if (soft && !opens && !(crack && PUTS.test(word))) return
    const rock = this.#aim(crack || WEDGES.test(all))
    if (!rock) return digs || strikes ? h.fail('hit', 'There is no large rock within your reach.', 0.05) : undefined
    const was = this.#of(rock), have = h.have(), face = () => this.#b.face([rock.x, rock.z])
    if (wet) { face(); return this.#water(rock, h) }
    if (was?.split) { if (!strikes) return; face(); return h.fail('hit', 'The rock lies open here, in two halves. The blow leaves a small white mark on the clean face, and nothing comes off.', 0.2) }
    if (!this.#cracked(rock) && !strikes && !hits) return
    face()
    if (tooLarge(rock)) return h.fail('hit', 'The rock is higher than you and goes deep into the ground. A little white dust flies up, and your paws hurt.', 0.3)
    const hammer = this.#hammer(have, t.things), wedge = WEDGES.test(all)
    if (!this.#cracked(rock)) return h.fail('hit', hammer ? 'A small chip flies off, and white dust lies on the rock. It is whole, from one side to the other. Your paws hurt from the blow.' : 'The rock does not move, and your paws hurt.', 0.3)
    if (out) return this.#out(rock, was, h)
    if (soft && !opens) return h.fail('press', `The ${stuff(soft).one} does not hold in the crack, and it comes out again.`, 0.1)
    if (was?.wedges && !wood && (strikes || hits)) return this.#drive(rock, was, hammer, undefined, h)
    if (wood || wedge) {
      if (strikes || hits) { if (crack || opens || wedge || hits || deeper) return this.#drive(rock, was, hammer, this.#wood(have, sticks), h) } else if (crack) return this.#into(rock, was, this.#wood(have, sticks), h)
      return h.fail('hit', `The wood jumps back from the rock, and the rock does not move. A crack runs through it, ${this.#width(was?.open ?? 0)}.`, 0.2)
    }
    if (strikes || hits) return h.fail('hit', `${hammer ? 'The blow sounds hollow. White dust falls into the crack, and the crack stays as it is.' : 'The rock does not move, and your paws hurt. There is a crack in it.'} It is ${this.#width(was?.open ?? 0)}.`, 0.3)
    return crack ? h.fail('dig', `You scrape a little dust out of the crack. It goes deeper than your claws reach, and it is ${this.#width(was?.open ?? 0)}.`, 0.1) : undefined
  }
  #width(open: number) { return open < 0.02 ? 'as wide as the thin end of a stick' : open < 0.35 ? 'a little wider than the thin end of a stick' : open < 0.7 ? 'as wide as your paw' : 'so deep that it goes nearly through the rock' }
  /** Wood goes into the crack, and nobody hits it. */
  #into(rock: Rock, was: Worked | undefined, wood: string | undefined, h: Hands): string {
    const sits = was?.wedges ?? 0
    if (!wood) return h.fail('press', 'Nothing beside you is thin and stiff enough to go into the crack.', 0.1)
    if (sits >= wedgesFor(was?.open ?? 0)) return h.fail('press', 'Wood sits in the crack already, and there is no room beside it.', 0.1)
    h.use({ [wood]: 1 }); this.#put(rock, { wedges: sits + 1, of: wood }); h.do('press', 0.1, { event: 'Put wood into the crack of a rock' })
    return `The thin end of the ${stuff(wood).one} goes into the crack. Then it is too thick, and it stands there and holds.`
  }
  #out(rock: Rock, was: Worked | undefined, h: Hands): string {
    if (!was?.wedges) return h.fail('press', 'There is nothing in the crack that you can take.', 0.05)
    if (was.open > 0.02) return h.fail('press', 'The wood sits so fast in the crack that it does not come out.', 0.2)
    this.#put(rock, { wedges: was.wedges - 1 }); h.give(was.of ?? 'stick', 1); h.do('press', 0.1, { event: 'Took wood out of the crack of a rock' })
    return 'The wood comes out of the crack, and you have it again.'
  }
  /** The rock beside him in which his wood sits. */
  #sits(): (Rock & { off: number }) | undefined { return this.#near(this.#s).find(r => r.off < NEAR && !this.#of(r)?.split && !!this.#of(r)?.wedges) }
  /** He takes the wedge, or the stick in the crack. undefined: none sits here, or he means another one. */
  takes(name: string): string | undefined {
    const n = plain(name).replace(/^(the|my|a|that) /, ''), h = this.hands, r = this.#sits()
    if (!h || !r || !(/^((wood|wooden) )?wedges?( of wood)?$/.test(n) || /^(wedges?|sticks?|poles?|wood) .*\b(crack|cleft|rock|boulder)$/.test(n)) || this.#s.built.some(b => b.name.toLowerCase() === n)) return
    if (this.#b.heavy()) return pawsFull(this.#s, this.#b.heavy())
    this.#b.face([r.x, r.z])
    return this.#out(r, this.#of(r), h)
  }
  #hammer(have: Have, things: string[]): string | undefined { const said = things.map(o => parse(o)?.what), all = Object.keys(have).filter(hammers); return all.sort((a, b) => Number(said.includes(b)) - Number(said.includes(a)) || Number(b === 'stone') - Number(a === 'stone') || stuff(a).kg - stuff(b).kg)[0] }
  #wood(have: Have, things: string[]): string | undefined { const said = things.map(o => parse(o)?.what), all = Object.keys(have).filter(k => isWood(k) || (k === POINTED && said.includes(k))); return all.sort((a, b) => Number(said.includes(b)) - Number(said.includes(a)) || Number(b === 'stick') - Number(a === 'stick'))[0] }

  /** A wedge goes into the crack, and blow after blow it goes deeper. */
  #drive(rock: Rock, was: Worked | undefined, hammer: string | undefined, wood: string | undefined, h: Hands): string {
    const open = was?.open ?? 0, sits = was?.wedges ?? 0, more = sits < wedgesFor(open)
    if (!hammer) return more && wood ? this.#into(rock, was, wood, h) : h.fail('hit', 'You push on the wood in the crack with your paws. It does not go deeper.', 0.2)
    if (more && !wood && !sits) return h.fail('hit', 'Nothing beside you is thin and stiff enough to go into the crack.', 0.1)
    if (more && !wood) return h.fail('hit', 'The wood in the crack is in as deep as it goes, and beside it the crack is wide and empty.', 0.2)
    if (more) { h.use({ [wood!]: 1 }); this.#put(rock, { wedges: sits + 1, of: wood! }) }
    const all = hoursFor(rock) / (0.8 + 0.6 * h.skill('building')), left = (1 - open) * all, hours = left < STRETCH * 1.25 ? left : STRETCH
    this.#begin('drive', hours, h, { rock: keyOf(rock), tool: hammer }, { event: 'Drove a wedge into a rock', skill: 'building', much: 0.03, key: atRock(rock) })
    const the = hammer === 'stone axe' ? 'back of the axe' : stuff(hammer).one
    return `${more ? `You put the thin end of a ${stuff(wood!).one} into the crack${sits ? ', beside the one before,' : ''} and hit it with the ${the}.` : `You hit the wood in the crack with the ${the}.`} Each blow drives it a little deeper.${hours > 1.4 ? ' It takes a long time.' : ''}`
  }

  /** Water comes to the rock: on a rock that is hot, on dry wedges, or into the crack. */
  #water(rock: Rock & { off: number }, h: Hands): string {
    const s = this.#s, now = this.#now, was = this.#of(rock), pot = !!s.carry.pot, snow = yearAt(now, s).snow > 0.4, hot = this.#hot(was, now)
    if (was?.split) return h.fail('spread', 'The water runs down the clean faces of the two halves and into the ground.', 0.1)
    if (!waterNear(s.x, s.z, pot ? 60 : 9) && !snow && !s.built.some(b => b.what === 'stone basin' && (b.water ?? 0) > 0.1 && Math.hypot(b.x - s.x, b.z - s.z) < (pot ? 60 : 9))) return h.fail('spread', 'The water is far from here. What your paws hold of it has run out before you are at the rock.', 0.3)
    if (hot || was?.heat) { // the fire at it goes out too
      const by = s.fires.filter(f => f.until > now && Math.hypot(f.x - rock.x, f.z - rock.z) - rock.r < FIRE_REACH)
      if (by.length) s.fires = s.fires.map(f => (by.includes(f) ? { ...f, until: now } : f))
      if (hot && !tooLarge(rock)) {
        h.do('spread', 0.2, { event: 'Threw cold water on a hot rock' })
        const open = Math.min(1, (was!.open ?? 0) + COOLS)
        this.#put(rock, { open, crack: true, heat: 0, how: 'fire' })
        if (open >= 0.999) { this.#split(rock); return 'The water hisses and jumps, and white steam comes up. Then there is a loud crack. The whole rock opens, and its two halves stand apart. ' + this.#lie(rock) }
        return `The water hisses and jumps, and white steam comes up. There is a loud crack in the rock. ${this.#wide(open)}`
      }
      this.#put(rock, { heat: 0 })
      return h.fail('spread', tooLarge(rock) ? 'The water hisses, and a thin skin comes off the rock. Under it the rock is whole.' : 'The water hisses a little on the rock. It is only warm, and it stays as it is.', 0.2)
    }
    if (!this.#cracked(rock)) return h.fail('spread', 'The water runs down the side of the rock and into the ground. The rock is wet and dark now.', 0.1)
    if (was?.wet) return h.fail('spread', was.wedges ? 'The wood in the crack is wet already.' : 'The crack is full of water already.', 0.1)
    if (was?.wedges && was.swelled && now - was.swelled < DAY) return h.fail('spread', 'The wood in the crack is still thick and wet. It takes no more water.', 0.1)
    h.do('spread', 0.2, { event: 'Put water on a rock' }); this.#put(rock, { wet: now })
    return was?.wedges ? 'The water runs over the wedges and into the crack. The dry wood drinks it and gets dark.' : `The water runs into the crack and stands in it.${this.#frost(now) ? ' It is so cold that a thin skin of ice comes on it.' : ''}`
  }
  #frost(now: number) { return yearAt(now, this.#s).snow > 0.25 }
  #hot(w: Worked | undefined, now: number) { return !!w && (w.heat ?? 0) >= HEATS && now - (w.hot ?? 0) < STAYS_HOT * HOUR }
  #wide(open: number) { return open < 0.35 ? 'The crack is a little wider than before.' : open < 0.7 ? 'The crack is as wide as your paw.' : 'The crack goes nearly through the rock.' }

  /** A block that he breaks lies there in pieces. Nothing of it is gone. */
  #pieces(word: string, things: string[], rest: string[], idea: string, h: Hands): string | undefined {
    const have = h.have(), id = this.#kind(BLOCK.is)?.id, said = things.map(o => parse(o)?.what), sharp = /\b(sharp\w*|flakes?|blades?|knife|axe)\b/.test(idea)
    if (!id || !have[id] || !said.includes(id) || !said.every(k => k === id || (k && (hammers(k) || stuff(k).sharp))) || !STRIKES.test(word) || !(sharp || /^(break|smash|split|crush|cleave)$/.test(word) || /\b(break\w*|split\w*|half|halves|crush\w*|pieces|smaller|gravel)\b/.test(idea)) || !rest.every(o => /^(on )?(the |a )?(ground|earth|stone|rock)$/.test(o))) return
    const tool = Object.keys(have).filter(k => (k !== id || have[id]! > 1) && hammers(k)).sort((a, b) => Number(b === 'stone') - Number(a === 'stone'))[0]
    if (!tool) return h.fail('hit', 'Nothing here is as hard as the block. It stays whole.', 0.2)
    h.use({ [id]: 1 }); h.lay('stone', sharp ? 3 : 4); if (sharp) h.give('sharp stone', 1)
    h.do('hit', 0.4, { event: 'Broke a stone block' })
    return `The block breaks under the blows of the ${stuff(tool).one}. ${sharp ? 'One thin piece has a sharp edge, and you have it. The' : 'The'} rough pieces lie beside you. They are stones like the others here.`
  }
  /** His breath alone goes into the fire. He named no wood, so none goes in. */
  #blows(word: string, things: string[], rest: string[], idea: string, h: Hands): string | undefined {
    const said = [...things, ...rest]
    if (!/^(blow|fan|puff)$/.test(word) || !said.length || !said.every(o => FIRE_ONLY.test(o)) || /\bout\b/.test(idea) || parse(idea)) return
    const f = this.#s.fires.filter(f => f.until > this.#now && Math.hypot(f.x - this.#s.x, f.z - this.#s.z) < 2)[0]
    if (!f) return
    this.#b.face([f.x, f.z])
    return h.fail('blow', this.round(f).walls >= 0.5 ? 'You blow in between the high stones. The coals there get white for a moment, and then red again.' : 'You blow into the fire. For a moment the flames are bright, and it is warm on your face.', 0.02)
  }
  /** Does he name the large rock beside him? What he lays there lies on the ground at its side. */
  beside(on: string): boolean { return isAtRock(plain(on)) && !!this.#aim(false) }
  /** What he lays down round a fire makes a ring, and wood that he puts on a crack goes into it. undefined: it lies down as anything else. */
  lays(all: Have, on: string): Try | undefined {
    const kinds = Object.keys(all), n = plain(on), things = kinds.map(k => `${all[k]} ${stuff(k).many}`), s = this.#s
    if (!kinds.length || !n) return
    if (kinds.every(isStone) && HEARTH.test(n) && !/\b(beside|next|near)\b/.test(n) && s.fires.some(f => Math.hypot(f.x - s.x, f.z - s.z) < 3)) return { action: 'stack', things, on: 'around the fire' }
    if (kinds.length === 1 && (isWood(kinds[0]!) || kinds[0] === POINTED) && isAtRock(n) && /\b(cracks?|cleft)\b/.test(n) && !/\b(beside|next|near|under)\b/.test(n) && this.#aim(true)) return { action: 'press', things: [`1 ${stuff(kinds[0]!).one}`], on: 'the crack in the rock' }
  }

  /** A block gets flat sides. */
  #square(word: string, things: string[], at: string, h: Hands): string | undefined {
    const have = h.have(), kind = this.#kind(BLOCK.is), all = [...things, at].join(' , ')
    if (!kind || !have[kind.id] || !/\bblocks?\b/.test(all) || !things.concat(at.split(' , ').slice(0, 1)).some(o => parse(o)?.what === kind.id || /^((the|a|this|\d+) )?((large|big|rough|heavy) )?blocks?$/.test(o))) return
    if (!(/^(cut|hit|rub|carve|chisel|square|dress|shape|smooth|flatten|chip|trim|grind|knap)$/.test(word) || (/^(make|form|use|try|work|press)$/.test(word) && FLAT.test(at) && !/\b(walls?|floor|steps?|stairs|house|path|fire|roof|door)\b/.test(at))) || /\b(break\w*|split\w*|half|halves|crush\w*|small pieces|gravel|dust|ring|wedges?|powder|sand)\b/.test(all)) return
    const said = things.map(o => parse(o)?.what), tool = Object.keys(have).filter(k => k !== kind.id && (stuff(k).hard ?? 0) >= 0.7 && k !== this.#kind(SQUARED.is)?.id).sort((a, b) => Number(said.includes(b)) - Number(said.includes(a)) || stuff(b).hard! - stuff(a).hard!)[0]
    if (!tool) return h.fail('cut', 'Your claws leave thin white lines on the block. Nothing here is as hard as it is.', 0.2)
    const left = (1 - (this.#f.dress ?? 0)) * DRESS / (0.8 + 0.6 * h.skill('crafting')), hours = Math.min(left, STRETCH + 0.5)
    this.#begin('dress', hours, h, { tool }, { event: 'Worked on a stone block', skill: 'crafting', much: 0.03 }, 'hit')
    return `You hit the edge of the block with the ${stuff(tool).one}, again and again. Small chips jump off, and the rough side gets flat.${hours > 1.4 ? ' It takes a long time.' : ''}`
  }
  /** A block that is too heavy for what he holds goes over its edges. */
  #roll(word: string, all: string, h: Hands): string | undefined {
    if (!/^(roll|push|tip|turn|move|drag|carry)$/.test(word)) return
    const s = this.#s, k = [BLOCK, SQUARED].map(o => this.#kind(o.is)?.id).find(k => k && all.split(' , ').some(o => parse(o)?.what === k)), from = h.heaps().find(o => k && o.has[k])
    if (!k || !from) return
    const has = Object.keys(s.carry).find(o => isStone(o) && stuff(o).kg > 4)
    if (has) return h.fail('roll', `You have a ${stuff(has).one} already. With the second one nothing moves.`, 0.05)
    const b = from.has[k]!
    s.heaps = s.heaps.map(o => (o === from ? { ...o, has: Object.fromEntries(Object.entries(o.has).flatMap(([q, v]) => (q !== k ? [[q, v]] : v.n > 1 ? [[q, { ...v, n: v.n - 1 }]] : []))) } : o)).filter(o => Object.keys(o.has).length)
    s.carry = { ...s.carry, [k]: { ...b, n: 1 } }
    h.do('roll', 0.15, { event: `Rolled a ${stuff(k).one}` })
    return 'You tip the block over its edge, and then again. It is heavy, and it goes with you where you go.'
  }

  /** Stones round his fire. */
  #ring(word: string, things: string[], on: string, idea: string, h: Hands): string | undefined {
    const have = h.have(), said = things.map(o => ({ o, p: parse(o) })), of = said.filter(o => o.p && have[o.p.what] && isStone(o.p.what))
    if (!of.length || of.length < said.length || !/^(stack|lean|spread|press|tie|put|place|lay|set|pile|build|make|arrange|line|surround|dig|use|raise)$/.test(word)) return
    const text = `${on} , ${idea}`, atFire = /\b(fire|flames?|ash|coals)\b/.test(on), beside = this.#s.fires.some(f => Math.hypot(f.x - this.#s.x, f.z - this.#s.z) < 3)
    // Only stones for a fire. A wall, a row at a path and a circle to sit in are what they always were.
    if (!HEARTH.test(text) && !(atFire && (!/^(press|put|use|dig)$/.test(word) || /\b(ring|circle|round|around|walls?)\b/.test(text))) && !(beside && /\b(ring|circle) of (\w+ )?stones?\b/.test(text) && !/\b(sit|seat|rest|for|along|path|garden|bed|house|home|tree|water|game)\b/.test(text))) return
    if (/\b(heat|hot|warm|cook\w*|dry|bake|roast|melt|start|light|spark\w*)\b/.test(idea) && !HEARTH.test(text)) return
    const s = this.#s, now = this.#now, old = this.#hearth(s, 3), fire = s.fires.filter(f => Math.hypot(f.x - s.x, f.z - s.z) < 3).sort((a, b) => Number(b.until > now) - Number(a.until > now) || Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0], at: Pt | undefined = old ? [old.x, old.z] : fire ? [fire.x, fire.z] : this.#free()
    if (!at) return h.fail('stack', 'There is no flat, free ground for it here.', 0.05)
    const use: Have = {}
    for (const { p } of of) use[p!.what] = Math.min(have[p!.what]!, (use[p!.what] ?? 0) + (p!.n || 12))
    const n = Object.values(use).reduce((a, b) => a + b, 0)
    this.#b.face(at)
    this.#begin('ring', Math.min(2, 0.2 + 0.12 * n), h, { at: [at[0], at[1]], with: use }, { event: 'Laid stones round the fire', skill: 'building', much: 0.02 }, 'stack')
    return `You lay ${Object.entries(use).map(([k, n]) => some(n, k)).join(' and ')} ${fire ? (fire.until > now ? 'round the fire' : 'round the old ash') + (n > 1 ? ', close to each other' : '') : 'in a round row, with a free place in the middle'}.`
  }
  /** Something that is no wood lies in the coals of a fire with high walls. Else the charcoal beside it would only be more wood for the fire. */
  #melt(word: string, things: string[], at: string, h: Hands): string | undefined {
    if (!/^(burn|cook|blow|fan|melt|smelt|heat|roast|bake|fire|feed|puff|put|place|use|try)$/.test(word)) return
    const s = this.#s, here = this.heat({}), have = h.have(), mm = this.#b.grown?.matters?.matter, out: Have = {}, cold = !here.walls && !!this.#hearth(s, 2.6) && !s.fires.some(f => f.until > this.#now && Math.hypot(f.x - s.x, f.z - s.z) < 2.6)
    if ((here.walls < 0.5 && !cold) || (/^(put|place|use|try)$/.test(word) && !FIRE.test(at) && !/\bcoals?\b/.test(at))) return
    for (const o of [...things, ...at.split(' , ')]) { const p = parse(o); if (p && have[p.what] && !stuff(p.what).tool && out[p.what] === undefined) out[p.what] = Math.min(have[p.what]!, p.n || 12) }
    const ores = ['malachite', 'burnt malachite', 'broken malachite', 'ground malachite'].map(is => mm?.byIs(is)?.id).filter(k => k !== undefined), ore = ores.find(k => out[k])
    if (!ore) return
    if (have.charcoal && !out.charcoal && /\bcoals?|charcoal|blow|\bair\b/.test(`${word} ${at}`)) out.charcoal = Math.min(have.charcoal, 12)
    if (!out.charcoal) return
    if (cold) return h.fail('burn', 'Between the stones there is only cold ash, and the charcoal stays black.', 0.1)
    const only = { [ore]: out[ore]!, charcoal: out.charcoal }, fire = s.fires.find(f => f.until > this.#now && Math.hypot(f.x - s.x, f.z - s.z) < 2.6)
    if (fire) this.#b.face([fire.x, fire.z])
    return h.nature('burn', only, `${/^(blow|fan|puff)$/.test(word) ? 'blow ' : ''}${at} fire`) ?? h.fail('burn', /\b(blow\w*|fan\w*)\b/.test(`${word} ${at}`) ? 'It gets black between the coals, and that is all. There is only a little of it.' : `The ${stuff(ore).one} gets hot between the coals, and it does not run. The coals are red. Only where a wind comes in, they are white.`, 0.5)
  }
  #free(): Pt | undefined {
    const s = this.#s
    for (const more of [1.1, 1.4, 0.95]) for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, Math.PI]) { const p: Pt = [s.x + Math.sin(s.heading + off) * more, s.z + Math.cos(s.heading + off) * more]; if (!blocked(...p) && !this.#b.blocked(...p) && !waterNear(...p, 0.5) && s.built.every(b => b.held || distanceTo(b, ...p) > 0.6) && s.heaps.every(h => Math.hypot(h.x - p[0], h.z - p[1]) > 0.6)) return p }
  }

  // ---- the work goes on

  #begin(kind: Job['kind'], hours: number, h: Hands, more: Partial<Job>, then: Then, act: Action = 'hit') {
    h.do(act, hours, then)
    const a = this.#s.activity
    if (a.kind === 'try') this.#set({ ...this.#f, job: { kind, start: a.start, until: a.until, ...more } })
  }
  pulse(s: State, now: number): void {
    const j = this.#f.job, a = s.activity
    if (j && !(a.kind === 'try' && a.start === j.start) && this.hands) {
      this.#set({ ...this.#f, job: undefined })
      // Nobody was there when it ended: he was dead, or the switch was off. How far he came is not known, so nothing is added.
      if (now - j.until < HOUR) this.#end(j, Math.min(1, Math.max(0, (now - j.start) / Math.max(1, j.until - j.start))), s, this.hands)
    }
    this.#words()
    if (now - this.#looked >= HOUR / 4 || now < this.#looked) { this.#weather(s, now); this.#looked = now }
  }
  #looked = -Infinity
  #end(j: Job, part: number, s: State, h: Hands): void {
    const hours = ((j.until - j.start) / HOUR) * part, say = (text: string) => { s.news = [...s.news, text].slice(-6) }
    if (part < 0.02) return
    if (j.kind === 'drive') {
      const w = this.#f.rocks[j.rock!], rock = w && rocksNear(w.x, w.z, 0.5).find(r => keyOf(r) === j.rock)
      if (!w || !rock || w.split) return
      const open = Math.min(1, w.open + (hours * (0.8 + 0.6 * h.skill('building'))) / hoursFor(rock))
      if (j.tool === 'stone axe') h.worn(j.tool, 0.03 * hours)
      this.#put(rock, { open, how: 'wood' }); this.#b.proud(5)
      if (this.#b.grown?.drives) this.#b.enjoy('', JOY.stretch, `rock ${j.rock}`)
      if (open >= 0.995) { this.#split(rock); say(`A deep crack goes through the rock, and the ground shakes a little. The rock lies open in two halves with clean, bright faces. ${this.#lie(rock)}`) } else say(`You stopped. ${this.#wide(open)} The rock still holds together.`)
      return
    }
    if (j.kind === 'dress') {
      const from = this.#kind(BLOCK.is), done = (this.#f.dress ?? 0) + (hours * (0.8 + 0.6 * h.skill('crafting'))) / DRESS
      if (!from || !h.have()[from.id]) return
      if (done < 0.98) { this.#set({ ...this.#f, dress: done }); say('You stopped. One side of the block is flat, and the others are still rough.'); return }
      const to = this.#make(SQUARED)
      if (!to) return
      h.use({ [from.id]: 1 }); h.give(to.id, 1); this.#set({ ...this.#f, dress: undefined }); this.#b.proud(8); h.learn(to.id, 'hit', [from.id, ...(j.tool ? [j.tool] : [])])
      say('The block has flat sides now, and straight edges. It stands on each side and does not move.')
      return
    }
    const have = h.have(), use = Object.fromEntries(Object.entries(j.with ?? {}).map(([k, n]) => [k, Math.min(have[k] ?? 0, Math.max(1, Math.round(n * part)))] as const).filter(([, n]) => n > 0)), more = Object.values(use).reduce((a, n) => a + n, 0)
    if (!more) return
    const [x, z] = j.at!, old = s.built.find(b => isRing(b) && Math.hypot(b.x - x, b.z - z) < 1)
    h.use(use)
    const parts = { ...(old && old.mix.body?.parts) }
    for (const [k, n] of Object.entries(use)) parts[k] = (parts[k] ?? 0) + n
    const all = Object.values(parts).reduce((a, n) => a + n, 0), of = Object.keys(parts).sort((a, b) => parts[b]! - parts[a]!)[0]!, mix = { body: { of, parts, n: all, has: all, need: 0, fit: 1 } }
    if (old) s.built = s.built.map(b => (b === old ? { ...b, mix } : b)); else s.built = [...s.built, { id: `b${++s.made}`, what: 'figure', name: 'ring of stones', x, z, turn: s.heading, craft: 0.5, at: this.#now, mix, work: 1, left: 0, wear: 0 }]
    this.#b.proud(6)
    const is = this.#count(parts), fire = s.fires.find(f => Math.hypot(f.x - x, f.z - z) < 1), burns = !!fire && fire.until > this.#now, what = !fire ? 'the free place in the middle' : burns ? 'the fire' : 'the old ash'
    say(is.walls >= 0.5 ? `The heavy stones stand round ${what}, close to each other. Little wind comes through them.` : is.ring ? `The ring of stones is closed.${burns ? ' The flames stay inside it.' : ''}` : `The stones lie round ${what}. There are open places between them.`)
  }
  /** The rock opens for good, and its pieces lie beside it. */
  #split(rock: Rock): void {
    const s = this.#s, now = this.#now, h = this.hands, block = this.#make(BLOCK), p = piecesOf(rock), gravel = this.#b.grown?.matters?.matter
    this.#put(rock, { open: 1, split: now, wedges: 0, wet: undefined, heat: undefined, hot: undefined, swelled: undefined })
    const heap: Heap = { id: `h${++s.made}`, ...this.#spot(rock), has: {} }, raw = gravel?.byIs('gravel')
    for (const [k, n] of [[block?.id, p.block], ['flat stone', p['flat stone'] + (block ? 0 : p.block)], [raw?.id ?? 'stone', p.gravel]] as const) if (k && h) h.lay(k, n, heap)
    if (!this.#here(rock)) return // water or frost did it, and he does not know yet
    this.#b.proud(16)
    if (this.#b.grown?.drives) this.#b.enjoy('split a rock', JOY.made)
    this.#b.changed('Split a rock into two halves') // no way that he knows: sticks and stones alone make no block, so he must not hear that they do
  }
  /** Is he awake and so near that he hears and sees it? */
  #here(r: { x: number; z: number }) { const s = this.#s; return s.activity.kind !== 'sleep' && Math.hypot(r.x - s.x, r.z - s.z) < 25 }
  #lie(r: Rock) { return `${this.#kind(BLOCK.is) ? 'Blocks of stone' : 'Pieces of stone'} lie beside it.${this.#stands(r)}` }
  /** What stands so near to the rock that he looks at it first. */
  #stands(r: Rock): string { const h = this.#s.built.find(b => !b.held && (b.what === 'frame' || b.what === 'wall') && distanceTo(b, r.x, r.z) < r.r + 0.6); return h ? ` Your ${h.what === 'wall' ? 'house' : 'shelter'} beside it stands as before.` : '' }
  /** Where the pieces lie: on free ground at the rock, on his side. */
  #spot(rock: Rock): { x: number; z: number } {
    const s = this.#s, to = Math.atan2(s.x - rock.x, s.z - rock.z), here = ground(rock.x, rock.z)
    for (const more of [0.75, 1, 1.3, 1.7]) for (const off of [0.5, -0.5, 0.9, -0.9, 0, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]) {
      const x = rock.x + Math.sin(to + off) * (rock.r + more), z = rock.z + Math.cos(to + off) * (rock.r + more)
      if (!blocked(x, z) && Math.abs(ground(x, z) - here) < 1.2 && Math.hypot(x - s.x, z - s.z) > 0.6 && !waterNear(x, z, 0.3) && s.built.every(b => b.held || distanceTo(b, x, z) > 0.5) && s.heaps.every(h => Math.hypot(h.x - x, h.z - z) > 0.7) && s.fires.every(f => Math.hypot(f.x - x, f.z - z) > 1)) return { x, z }
    }
    return { x: s.x, z: s.z }
  }
  /** Rain, frost and fire work on the rocks that he began, also when he is far away. */
  #weather(s: State, now: number): void {
    for (const f of s.fires) if (f.until > now) for (const r of rocksNear(f.x, f.z, 6)) {
      if (tooSmall(r) || Math.hypot(f.x - r.x, f.z - r.z) - r.r > FIRE_REACH || this.#of(r)?.split) continue
      const w = this.#of(r), since = w?.hot !== undefined && now - w.hot < HOUR ? (now - w.hot) / HOUR : 0
      this.#put(r, { heat: Math.min(9, (w?.hot !== undefined && now - w.hot < STAYS_HOT * HOUR ? w.heat ?? 0 : 0) + since), hot: now })
    }
    const wet = rainAt(now, s) > 0.2, ice = this.#frost(now)
    for (const w of Object.values(this.#f.rocks)) {
      if (w.split) continue
      if (w.wedges && !w.wet && wet && !(w.swelled && now - w.swelled < DAY)) { this.#put(w, { wet: now }); continue }
      if (!w.wet || now - w.wet < SOAK * HOUR) continue
      if (!w.wedges && !ice) { if (now - w.wet > DAY) this.#put(w, { wet: undefined }); continue } // it dried out
      const open = Math.min(1, w.open + (ice ? FREEZES : SWELLS)), rock = rocksNear(w.x, w.z, 0.5).find(r => keyOf(r) === keyOf(w))
      this.#put(w, { open, wet: undefined, swelled: now, how: ice ? 'ice' : 'water' })
      if (open >= 0.995 && rock) { this.#split(rock); if (this.#here(w)) s.news = [...s.news, 'There is a loud, deep sound from a rock near you, and then it is still again.'].slice(-6) }
    }
  }

  // ---- his fire

  #hearth(s: State, far: number, at: { x: number; z: number } = s) { return s.built.filter(b => isRing(b) && Math.hypot(b.x - at.x, b.z - at.z) < far).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0] }
  #count(parts: Have) { const all = Object.entries(parts).filter(([k]) => isStone(k)); return hearthOf(all.reduce((a, [, n]) => a + n, 0), all.reduce((a, [k, n]) => a + n * stuff(k).kg, 0)) }
  /** What stands round this fire: a ring, and how much of a wall. */
  round(f: { x: number; z: number }): { ring: boolean; walls: number } { const b = this.#hearth(this.#s, 0.8, f); return b ? this.#count(b.mix.body?.parts ?? {}) : { ring: false, walls: 0 } }
  /** So much longer the same wood burns there. */
  longer(f: { x: number; z: number }): number { return this.round(f).ring ? LONGER : 1 }
  /** Where the fire of a hearth goes that has none. */
  place(): Pt | undefined { const s = this.#s, b = this.#hearth(s, 2.4); return b && [b.x, b.z] }
  /** What the laws ask of the fire beside him: is it one of charcoal, and how much stands round it. */
  heat(have: Have): { coal: boolean; walls: number } {
    const s = this.#s, now = this.#now, f = s.fires.filter(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 2.6).sort((a, b) => this.round(b).walls - this.round(a).walls)[0]
    return f ? { coal: (have.charcoal ?? 0) >= COALS, walls: this.round(f).walls } : { coal: false, walls: 0 }
  }
  /** Is the fire beside him as hot as this without his breath? */
  hotter(than: number): boolean { return heatOf({ fire: true, ...this.heat({}), blown: false, sun: 0 }) > than }

  // ---- what he sees

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep') return []
    const out: Fact[] = [], h = this.hands, have = h?.have() ?? {}, has = (f: (k: string) => unknown) => Object.keys(have).find(k => f(k)), near = this.#near(s), hammer = has(hammers), wood = this.#wood(have, [])
    const light = isLight(now, s), inside = homeAt(s.built, s.x, s.z)?.kind === 'house', snow = yearAt(now, s).snow > 0.4
    for (const [i, r] of (inside ? [] : near).entries()) {
      // Of two rocks at his side only the nearer one is "beside you". In the dark he sees no further than a few steps, but for the light of a fire.
      const w = this.#of(r), key = keyOf(r), spots = [[r.x, r.z]] as const, beside = r.off < NEAR && !i, fact = (is: string, text: string, weight: number, again?: number) => out.push({ key: `rock ${is} ${key}`, text, weight, spots, ...(again && { again }) })
      if (r.off > SEES) break
      if (!beside && !light && r.off > NEAR && !s.fires.some(f => f.until > now && Math.hypot(f.x - r.x, f.z - r.z) - r.r < 5)) continue
      const hot = beside && this.#hot(w, now), burns = hot && s.fires.some(f => f.until > now && Math.hypot(f.x - r.x, f.z - r.z) - r.r < FIRE_REACH)
      if (w?.split) { if (now - w.split < 3 * DAY || beside) fact('split', `The rock ${beside ? 'beside' : 'near'} you lies in two halves. Their faces are clean and bright${s.heaps.some(o => Object.keys(o.has).some(k => k === this.#kind(BLOCK.is)?.id) && Math.hypot(o.x - r.x, o.z - r.z) < r.r + 3) ? ', and blocks of stone lie there' : ''}.`, 0.5); continue }
      if (hot) fact('hot', `The rock beside ${burns ? 'the fire' : 'you'} is so hot that you cannot touch it.`, 0.5, SOMETIMES)
      if (!this.#cracked(r)) continue
      if (!w?.open && !w?.wedges) {
        // A crack that he only passes: one in a day, and when he knows some such rocks it is nothing new.
        if (beside || (!snow && Object.keys(this.#f.rocks).length < 3 && !(now - this.#passed < DAY))) fact(beside ? 'crack' : 'far', beside ? 'A thin crack runs through the rock beside you.' : 'A thin dark crack runs through a large rock near you.', beside ? 0.42 : 0.3, beside ? OFTEN * 2 : undefined)
        if (beside && hammer && wood) fact('fits', `The crack in the rock is as wide as the thin end of the ${stuff(wood).one}.`, 0.4, OFTEN)
        continue
      }
      // What is in the crack now, and not what once was in it.
      const ice = w.how === 'ice' && this.#frost(now), thick = !ice && !!w.wedges && w.how === 'water' && !!w.swelled && now - w.swelled < DAY, is = ice ? 'ice' : thick ? 'thick' : w.wedges ? 'wood' : 'open', wide = w.open < 0.02 ? '' : w.open < 0.35 ? 'The crack is a little wider than before.' : this.#wide(w.open)
      if (!beside) { if (w.open >= 0.35) fact(`seen ${is}`, `A rock near you has a wide, dark crack${w.wedges ? ', and wood sits in it' : ''}.`, 0.4, OFTEN); continue }
      fact(`open ${Math.floor(w.open * 5)} ${is}`, `${ice ? 'Ice stands in the crack of the rock.' : thick ? 'The wood in the crack of the rock drank the water and is thick.' : w.wedges ? 'Wood sits in the crack of the rock beside you.' : 'A crack runs through the rock beside you.'} ${wide}`.trim(), 0.5, SOMETIMES)
      if (w.wedges && !w.wet && !thick && !ice) fact('dry', 'The wood in the crack is dry and light. At its sides there is a thin gap to the stone.', 0.38, OFTEN)
    }
    const say = (key: string, text: string, weight = 0.36, again = OFTEN) => out.push({ key: `stone ${key}`, text, weight, again })
    const block = this.#kind(BLOCK.is)?.id, squared = this.#kind(SQUARED.is)?.id, fire = s.fires.filter(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 2.6)[0], old = this.#hearth(s, 2.6), is = old ? this.#count(old.mix.body?.parts ?? {}) : undefined
    if (block && have[block] && has(k => k !== block && k !== squared && (stuff(k).hard ?? 0) >= 0.9)) say('rough', 'The stone block is rough. At one edge a small chip is gone, and the place under it is flat.')
    const loose = Object.entries(have).filter(([k]) => isStone(k)).reduce((n, [, m]) => n + m, 0)
    if (fire && !old && loose >= 5) say('open fire', 'The heat of the fire goes away to all sides. The stones that lie here are warm on the side to the flames.')
    if (fire && is?.ring) {
      if (is.walls < 0.5) say('ring', 'The flames stay inside the ring of stones, and the wood burns slowly. Over the low stones the air comes in from all sides.')
      else say('walls', 'Between the high stones the fire is much hotter than an open one. The stones glow a little on the inside.')
      const mm = this.#b.grown?.matters?.matter, there = (name: string) => { const k = mm?.byIs(name); return k && have[k.id] ? k : undefined }, white = there('chalk'), green = there('malachite') ?? there('burnt malachite')
      if (is.walls >= 0.5) {
        if (white) say('white stone', `White dust comes off the ${white.one} beside you. The heat of the fire between the high stones comes as far as there.`, 0.4)
        if (have['dry pot'] || have['soft pot']) say('pot', 'The high stones are hot on all sides of the fire, and the air between them shakes.', 0.4)
        if (have.charcoal) say('coal', 'The coals between the high stones are red. At one gap, where air comes in, they are white.', 0.41)
        if (have.charcoal && green) say('green', `A little dust of the ${green.one} fell into the coals, and the flame was green there for a moment.`, 0.43)
      }
    }
    const beads = this.#kind('copper beads')?.id
    if (beads && (have[beads] ?? 0) >= 4 && hammer) say('beads', 'One of the red beads is flat and bright on one side, where it lay under a stone.', 0.45)
    return out
  }
  #passed = -Infinity // when he heard of a crack in passing
  /** What he heard of a rock is a rock that he can go back to. */
  told(keys: readonly string[], now = this.#now): void { for (const k of keys) { if (k.startsWith('rock far ')) this.#passed = now; const at = /^rock \S+.* (-?[\d.]+),(-?[\d.]+)$/.exec(k), r = at && this.#rocks?.all.find(r => keyOf(r) === `${at[1]},${at[2]}`); if (r && !this.#of(r)) this.#put(r, {}) } }
  /** He looks at a rock closely. */
  look(name: string): { text: string; at: Pt } | undefined {
    const n = plain(name)
    if (RING_WORDS.test(n.replace(/^(the|my|a) /, ''))) {
      const b = this.#hearth(this.#s, SEES), is = b && this.#count(b.mix.body?.parts ?? {}), f = b && this.#s.fires.find(f => Math.hypot(f.x - b.x, f.z - b.z) < 1)
      return b && { at: [b.x, b.z], text: `${is!.walls >= 0.5 ? 'High, heavy stones stand' : 'Stones lie'} in a ring${is!.ring ? ', close to each other' : ', with open places between them'}. ${!f ? 'The place in the middle is free.' : f.until > this.#now ? 'The fire burns in the middle.' : 'Old ash lies in the middle.'}` }
    }
    if (!ROCK.test(n) && !/^((the|a) )?(rock|crack|wedges?)\b/.test(n)) return
    const light = isLight(this.#now, this.#s), r = this.#near(this.#s).find(r => r.off < (light ? SEES : NEAR) && (!/crack|wedge|split|halves/.test(n) || this.#cracked(r)))
    if (!r) return
    const w = this.#of(r), at: Pt = [r.x, r.z]
    if (w?.split) return { at, text: 'The rock lies in two halves. Their faces are clean and bright, and small lights shine in the stone.' }
    if (!this.#cracked(r)) return { at, text: `The rock is grey and hard${tooLarge(r) ? ', and higher than you' : ''}. It is whole on all sides.${this.#hot(w, this.#now) ? ' It is so hot that you cannot touch it.' : ''}` }
    return { at, text: !w?.open && !w?.wedges ? 'A thin crack runs through the rock, from the top down to the ground. The thin end of a stick fits into it.' : `A crack runs through the rock, ${this.#width(w.open)}.${w.wedges ? ` ${w.wedges > 1 ? 'Some wedges' : 'A wedge'} of wood ${w.wedges > 1 ? 'sit' : 'sits'} in it.` : ''}${w.wet ? ' It is wet inside.' : ''}` }
  }
  /** "The rock with the crack": the one that he began, or the nearest one that he knows of or sees now. Any other name of a rock is the name of a place, and he hears that he knows none. */
  where(name: string): Place | undefined {
    const n = plain(name).replace(/^(the|a|that|my) /, ''), ring = RING_WORDS.test(n) ? this.#hearth(this.#s, 400) : undefined, split = /^((split|open|broken) (rock|boulder)|quarry|(rock|boulder) (in|with) (the )?two halves)$/.test(n)
    if (ring) { const s = this.#s, to = Math.atan2(s.x - ring.x, s.z - ring.z); for (const off of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) { const p: Pt = [ring.x + Math.sin(to + off) * 1.1, ring.z + Math.cos(to + off) * 1.1]; if (!blocked(...p) && !this.#b.blocked(...p)) return { name: 'ring of stones', at: [ring.x, ring.z], stand: p } } }
    if (!split && !/^(((large|big|grey|gray|cracked|great) )*(rock|boulder)( with (the|a|my) ((thin|dark|wide|wooden) )*(crack|wedges?))?|crack( in the (large |big )?rock)?|wedges?( in the (crack|(large |big )?rock))?)$/.test(n)) return
    const s = this.#s, eyes = isLight(this.#now, s) ? SEES : NEAR, seen = this.#near(s).filter(r => r.off < eyes && this.#cracked(r) && !this.#of(r)).map(r => ({ x: r.x, z: r.z, open: 0, wedges: 0 }) as Worked), all = [...Object.values(this.#f.rocks), ...seen].filter(w => (split ? w.split : !w.split && (w.crack || w.open || w.wedges || rocksNear(w.x, w.z, 0.5).some(r => keyOf(r) === keyOf(w) && hasCrack(r))))).map(w => ({ w, far: Math.hypot(w.x - s.x, w.z - s.z) })).sort((a, b) => Number(!!b.w.open || !!b.w.wedges) - Number(!!a.w.open || !!a.w.wedges) || a.far - b.far)[0]
    if (!all || all.far > 400) return
    const { w } = all, r = rocksNear(w.x, w.z, 0.5).find(r => keyOf(r) === keyOf(w))
    if (!r) return
    const to = Math.atan2(s.x - w.x, s.z - w.z)
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) { const p: Pt = [w.x + Math.sin(to + off) * (r.r + 0.8), w.z + Math.cos(to + off) * (r.r + 0.8)]; if (!blocked(...p)) return { name: w.split ? 'split rock' : 'rock with the crack', at: [w.x, w.z], stand: p } }
  }
  /** The rock in which his wedge sits, when he names it as his work and stands some steps from it. */
  work(name: string, far: number): Place | undefined { const s = this.#s, p = GOES_ON.test(plain(name)) && !this.#sits() ? this.where('rock with the wedge') : undefined, w = p && this.#f.rocks[keyOf({ x: p.at[0], z: p.at[1] })]; return w?.wedges && Math.hypot(p!.at[0] - s.x, p!.at[1] - s.z) < far ? p : undefined }
  /** He goes on with the rock that he began, or with the block that is flat on some sides. */
  goOn(name: string): string | undefined {
    const n = plain(name), h = this.hands, r = this.#sits(), block = this.#kind(BLOCK.is)?.id
    if (h && block && this.#f.dress && h.have()[block] && (n ? /\b(blocks?|squared? stones?)\b/.test(n) : !r)) return this.#square('hit', [stuff(block).one], '', h)
    if (h && !r && n && GOES_ON.test(n)) return this.#near(this.#s).some(r => r.off < NEAR && this.#of(r)?.split) ? 'The rock lies open in two halves. Nothing on it is left to do.' : undefined
    if (!h || !r || (n && !GOES_ON.test(n))) return
    this.#b.face([r.x, r.z])
    const have = h.have()
    return this.#drive(r, this.#of(r), this.#hammer(have, []), this.#wood(have, []), h)
  }

  shows(): StoneShown { return this.#shown }
  #draw(): void {
    const rocks = Object.values(this.#f.rocks).filter(w => w.open || w.wedges || w.crack || w.split).map(w => ({ x: w.x, z: w.z, open: Math.round(w.open * 10) / 10, wedges: w.wedges, ...(w.crack && { crack: true as const }), ...(w.split && { split: true as const }) })), key = rocks.map(r => `${keyOf(r)} ${r.open}${r.wedges}${r.split ? 's' : ''}`).join()
    if (key !== (this.#shown.key)) this.#shown = { key, rocks }
  }

  #words(): void { const m = this.#b.grown?.matters?.matter; if (m) for (const [is, words] of Object.entries(ALSO)) { const id = m.byIs(is)?.id; if (id) m.also(id, words) } }
  #kind(is: string): Kind | undefined { return this.#b.grown?.matters?.matter.byIs(is) }
  /** The kind is in the table and on the disk before a heap names it. */
  #make(k: typeof BLOCK): Kind | undefined { const m = this.#b.grown?.matters, had = m?.matter.byIs(k.is), it = had ?? m?.matter.add(k, this.#now); if (it && !had) m!.save(); this.#words(); return it }

  /** No time for his body, but his act goes on to its end, and the job with it. When the program was off for long, his act ends now: see sleptThrough() in pause.ts. */
  held(by: number): void {
    const j = this.#f.job, a = this.#s.activity, late = j ? this.#now - j.until : 0
    if (by > 0 && j && late > 0 && a.kind === 'try' && a.start === j.start) this.#set({ ...this.#f, job: { ...j, start: j.start + late, until: j.until + late } })
  }
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)); this.#looked = -Infinity }
  close(): void {}
  #set(f: StoneFile) { this.#f = f; if (f.job || Object.keys(f.rocks).length || f.dress) saveLater(this.#file, f) }
}
