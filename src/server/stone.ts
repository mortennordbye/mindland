/**
 * He breaks large rocks: he sees a crack, opens it with wedges, water, frost or fire, and at the end the rock lies in two halves with blocks beside it. Then the ring of stones round his fire.
 * stone.json in the folder of his life holds what he did to which rock, and nothing else: an older program does not read it, and the land itself stays as it is. The blocks are stuff like any other. Only with "stone". The rules are in src/shared/stone.ts.
 */
import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { parse, some, stuff, type Action, type Have, type Skill } from '../shared/craft.ts'
import { JOY } from '../shared/drive.ts'
import { blocked, ground, rocksNear, waterNear, type Pt } from '../shared/land.ts'
import { distanceTo, type Built, type Heap } from '../shared/made.ts'
import type { Kind } from '../shared/matter.ts'
import { heatOf } from '../shared/laws.ts'
import { rainAt, yearAt } from '../shared/seasons.ts'
import { atRock, BLOCK, COALS, COOLS, DRESS, FIRE_REACH, FLAT, FREEZES, hasCrack, HEARTH, hearthOf, HEATS, hoursFor, isRing, keyOf, LONGER, piecesOf, QUARRY, ROCK, SOAK, SQUARED, STAYS_HOT, STRETCH, SWELLS, tooLarge, tooSmall, WEDGES, wedgesFor, type StoneShown, type Worked } from '../shared/stone.ts'
import type { Place } from '../shared/land.ts'
import type { State, Then } from '../shared/state.ts'
import type { Rock } from '../shared/terrain.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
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
const HIT = /^(hit|cut|press|dig|rub|tie|throw|use|stack|lean|spread)$|^(strike|knock|break|smash|chip|crack|pound|hammer|bang|beat|crush|split|drive|push|put|place|insert|jam|force|ram|stick|set|carve|chop|open|tap|make|do|try|work)$/
const WATER = /\b(water|snow|ice)\b/, COLD = /\b(cold|wet|pour|cool|quench|douse|splash)\b/, FIRE = /\b(fire|flames?|burn\w*|heat\w*|hot|kindle|light)\b/
const isStone = (k: string) => { const s = stuff(k); return !s.tool && (s.hard ?? 0) >= 0.7 && (s.heavy ?? 0) >= 0.7 }
/** What drives a wedge or takes chips off a stone. */
const hammers = (k: string) => { const s = stuff(k); return k === 'stone axe' || k === 'axe head' || ((s.hard ?? 0) >= 0.7 && (s.heavy ?? 0) >= 0.6 && !s.sharp) }
const plain = (t = '') => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim()
/** A stick or a pole: thin and stiff enough for a crack. */
const isWood = (k: string) => { const s = stuff(k); return !s.tool && (s.long ?? 0) > 0.4 && (s.stiff ?? 0) > 0.5 && !!s.burns && !s.flat && k !== 'log' }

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
    this.#f = { v: 1, rocks: f?.rocks && typeof f.rocks === 'object' ? f.rocks : {}, ...(f?.job && { job: f.job }), ...(typeof f?.dress === 'number' && { dress: f.dress }) }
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
    if (!h) return
    const word = t.action.toLowerCase().trim().split(/\s+/)[0] ?? '', things = t.things.map(plain), rest = [t.action.toLowerCase().trim().split(/\s+/).slice(1).join(' '), t.on, t.where].map(plain).filter(Boolean), idea = plain(t.idea), at = [...rest, idea].join(' , '), all = [...things, at].join(' , ')
    return this.#ring(word, things, rest.join(' , '), idea, h) ?? this.#melt(word, things, at, h) ?? this.#roll(word, all, h) ?? this.#square(word, things, at, h) ?? this.#rock(t, word, things, rest.join(' , '), idea, all, h)
  }

  #rock(t: Try, word: string, things: string[], on: string, idea: string, all: string, h: Hands): string | undefined {
    const digs = QUARRY.test(word) || /\b(quarry\w*|mining|mine (the|this|a|some|for) )/.test(all), wedge = WEDGES.test(all)
    const named = ROCK.test(all) || /\b(rocks?|boulder|wedges?)\b/.test(on) || things.some(o => /^((a|the|this|that) )?(rock|boulder)$/.test(o)) || (/\b(rocks?|boulders?)\b/.test(idea) && /\b(split\w*|break\w*|open|crack\w*|apart|halves|half|pieces|blocks?)\b/.test(idea))
    // Without the word for a rock: nuts, a log or a block beside the rock are what he means, and a stick that he cuts to a wedge is no blow on the rock.
    if (!/^(mine|quarry|excavate)$/.test(word) && !(ROCK.test(`${on} , ${things.join(' , ')}`) || /\b(rocks?|boulders?)\b/.test(all) || /\bwedges?\b/.test(on) || /\b(in|into|inside) (the |a |this )?cracks?\b/.test(idea))) {
      const kinds = things.map(o => parse(o)?.what).filter(k => k !== undefined), soft = kinds.filter(k => !hammers(k) && !stuff(k).sharp), edge = kinds.some(k => stuff(k).sharp)
      if (kinds.some(k => k === this.#kind(BLOCK.is)?.id || k === this.#kind(SQUARED.is)?.id) || soft.some(k => !isWood(k)) || (soft.length && (edge || !/^(wedge|pry|lever|hit|press|put|push|drive|insert|hammer)$/.test(word)))) return
    }
    // What he takes a stone for, to make an edge, is his paw stone and not the rock.
    if (!named && !digs && !wedge) return
    if (!digs && !ROCK.test(`${on} , ${things.join(' , ')}`) && !wedge && !/\brocks?\b/.test(on) && /\b(sharp\w*|flakes?|blade|axe|knife|spark|fire ?pit)\b/.test(idea)) return
    const rock = this.#aim(/\bcrack|\bwedge/.test(all)), wet = WATER.test(all) || (/^(pour|splash|soak|douse|wet)$/.test(word)), here = !!rock && rock.off < NEAR
    if (!here) return digs || (ROCK.test(all) && /^(hit|cut|split|break|crack|strike|smash|chip)$/.test(word)) ? h.fail('hit', 'There is no large rock within your reach.', 0.05) : undefined
    this.#b.face([rock.x, rock.z])
    if (this.#b.heavy()) return `Your paws are full. You hold the ${this.#b.heavy()}.`
    if (wet && !/^(burn|cook|float|dig)$/.test(word)) return this.#water(rock, h)
    if (/^(burn|light|kindle|ignite)$/.test(word) || (FIRE.test(all) && /^(rub|burn)$/.test(word))) return // his fire goes to a free spot in front of him, and that is at the rock
    if (!HIT.test(word) && !QUARRY.test(word)) return
    if (/^(spread|stack|lean|tie)$/.test(word) && !wedge) return
    const was = this.#of(rock), have = h.have()
    if (was?.split) return h.fail('hit', 'The rock lies open here, in two halves. The blow leaves a small white mark on the clean face, and nothing comes off.', 0.2)
    if (tooLarge(rock)) return h.fail('hit', 'The rock is higher than you and goes deep into the ground. A little white dust flies up, and your paws hurt.', 0.3)
    const hammer = this.#hammer(have, t.things)
    if (!this.#cracked(rock)) return h.fail('hit', hammer ? 'A small chip flies off, and white dust lies on the rock. It is whole, from one side to the other. Your paws hurt from the blow.' : 'The rock does not move, and your paws hurt.', 0.3)
    const wood = this.#wood(have, t.things)
    if (!wedge && !was?.wedges && !things.some(o => parse(o)?.what === wood)) return h.fail('hit', hammer ? 'The blow sounds hollow. White dust falls into the crack, and the crack stays as it is. It is as wide as the thin end of a stick.' : 'The rock does not move, and your paws hurt. The crack is as wide as the thin end of a stick.', 0.3)
    return this.#drive(rock, was, hammer, wood, h)
  }
  #hammer(have: Have, things: string[]): string | undefined { const said = things.map(o => parse(o)?.what), all = Object.keys(have).filter(hammers); return all.sort((a, b) => Number(said.includes(b)) - Number(said.includes(a)) || Number(b === 'stone') - Number(a === 'stone') || stuff(a).kg - stuff(b).kg)[0] }
  #wood(have: Have, things: string[]): string | undefined { const said = things.map(o => parse(o)?.what), all = Object.keys(have).filter(isWood); return all.sort((a, b) => Number(said.includes(b)) - Number(said.includes(a)) || Number(b === 'stick') - Number(a === 'stick'))[0] }

  /** A wedge goes into the crack, and blow after blow it goes deeper. */
  #drive(rock: Rock, was: Worked | undefined, hammer: string | undefined, wood: string | undefined, h: Hands): string {
    const open = was?.open ?? 0, sits = was?.wedges ?? 0, more = sits < wedgesFor(open)
    if (!hammer) return h.fail('hit', 'You push the wood into the crack with your paws. It goes in a little way and falls out again. Nothing hard and heavy is beside you.', 0.2)
    if (more && !wood && !sits) return h.fail('hit', 'Nothing beside you is thin and stiff enough to go into the crack.', 0.1)
    if (more && !wood) return h.fail('hit', 'The wood in the crack is in as deep as it goes, and beside it the crack is wide and empty.', 0.2)
    if (more) { h.use({ [wood!]: 1 }); this.#put(rock, { wedges: sits + 1 }) }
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
        if (open >= 0.999) { this.#split(rock); return 'The water hisses and jumps, and white steam comes up. Then there is a loud crack. The whole rock opens, and its two halves stand apart. Blocks of stone lie beside it.' }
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

  /** A block gets flat sides. */
  #square(word: string, things: string[], at: string, h: Hands): string | undefined {
    const have = h.have(), kind = this.#kind(BLOCK.is), all = [...things, at].join(' , ')
    if (!kind || !have[kind.id] || !/\bblocks?\b/.test(all) || !things.concat(at.split(' , ').slice(0, 1)).some(o => parse(o)?.what === kind.id || /^((the|a|this|\d+) )?((large|big|rough|heavy) )?blocks?$/.test(o))) return
    if (!(/^(cut|hit|rub|press|carve|chisel|square|dress|shape|smooth|flatten|chip|trim|grind|knap)$/.test(word) || (/^(make|form|use|try|work)$/.test(word) && FLAT.test(at))) || /\b(crush\w*|small pieces|gravel|dust|ring|wedges?|powder|sand)\b/.test(all)) return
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
    if (!k || (!from && !s.carry[k])) return
    if (Object.keys(s.carry).some(o => isStone(o) && stuff(o).kg > 4)) return h.fail('roll', `You have a ${stuff(k).one} already. With the second one nothing moves.`, 0.05)
    const b = from!.has[k]!
    s.heaps = s.heaps.map(o => (o === from ? { ...o, has: Object.fromEntries(Object.entries(o.has).flatMap(([q, v]) => (q !== k ? [[q, v]] : v.n > 1 ? [[q, { ...v, n: v.n - 1 }]] : []))) } : o)).filter(o => Object.keys(o.has).length)
    s.carry = { ...s.carry, [k]: { ...b, n: 1 } }
    h.do('roll', 0.15, { event: `Rolled a ${stuff(k).one}` })
    return 'You tip the block over its edge, and then again. It is heavy, and it goes with you where you go.'
  }

  /** Stones round his fire. */
  #ring(word: string, things: string[], on: string, idea: string, h: Hands): string | undefined {
    const have = h.have(), said = things.map(o => ({ o, p: parse(o) })), of = said.filter(o => o.p && have[o.p.what] && isStone(o.p.what))
    if (!of.length || of.length < said.length || !/^(stack|lean|spread|press|tie|put|place|lay|set|pile|build|make|arrange|line|surround|dig|use|raise)$/.test(word)) return
    const text = `${on} , ${idea}`
    if (!HEARTH.test(text) && !(/\b(fire|flames?|ash)\b/.test(on) && !/\bon (the |my )?(fire|flames?)\b/.test(on))) return
    if (/\b(ring|circle|wall|row) (of|for|round|around) (the |my |a )?(house|bed|garden|shelter|tree|water)\b/.test(text)) return
    const s = this.#s, now = this.#now, old = this.#hearth(s, 3), fire = s.fires.filter(f => Math.hypot(f.x - s.x, f.z - s.z) < 3).sort((a, b) => Number(b.until > now) - Number(a.until > now) || Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0], at: Pt | undefined = old ? [old.x, old.z] : fire ? [fire.x, fire.z] : this.#free()
    if (!at) return h.fail('stack', 'There is no flat, free ground for it here.', 0.05)
    const use: Have = {}
    for (const { p } of of) use[p!.what] = Math.min(have[p!.what]!, (use[p!.what] ?? 0) + (p!.n || 12))
    const n = Object.values(use).reduce((a, b) => a + b, 0)
    this.#b.face(at)
    this.#begin('ring', Math.min(2, 0.2 + 0.12 * n), h, { at: [at[0], at[1]], with: use }, { event: 'Laid stones round the fire', skill: 'building', much: 0.02 }, 'stack')
    return `You lay ${Object.entries(use).map(([k, n]) => some(n, k)).join(' and ')} ${fire ? (fire.until > now ? 'round the fire, close to each other' : 'round the old ash, close to each other') : 'in a round row, with a free place in the middle'}.`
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
      this.#end(j, Math.min(1, Math.max(0, (now - j.start) / Math.max(1, j.until - j.start))), s, this.hands)
    }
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
      if (open >= 0.995) { this.#split(rock); say('A deep crack goes through the rock, and the ground shakes a little. The rock lies open in two halves with clean, bright faces. Blocks of stone and flat stones lie beside it.') } else say(`You stopped. ${this.#wide(open)} The rock still holds together.`)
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
    const is = this.#count(parts)
    say(is.walls >= 0.5 ? 'The stones stand high round the fire place, close to each other. Little wind comes through them.' : is.ring ? 'The ring of stones is closed. The ash and the flames stay inside it.' : 'The stones lie round the fire place. There are open places between them.')
  }
  /** The rock opens for good, and its pieces lie beside it. */
  #split(rock: Rock): void {
    const s = this.#s, now = this.#now, h = this.hands, block = this.#make(BLOCK), p = piecesOf(rock), gravel = this.#b.grown?.matters?.matter
    this.#put(rock, { open: 1, split: now, wedges: 0, wet: undefined, heat: undefined, hot: undefined, swelled: undefined })
    const heap: Heap = { id: `h${++s.made}`, ...this.#spot(rock), has: {} }, raw = gravel?.byIs('gravel')
    for (const [k, n] of [[block?.id, p.block], ['flat stone', p['flat stone'] + (block ? 0 : p.block)], [raw?.id ?? 'stone', p.gravel]] as const) if (k && h) h.lay(k, n, heap)
    this.#b.proud(16)
    if (this.#b.grown?.drives) this.#b.enjoy('split a rock', JOY.made)
    if (block) h?.learn(block.id, 'hit', ['stone', 'stick'])
  }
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
      if (open >= 0.995 && rock) { this.#split(rock); if (Math.hypot(w.x - s.x, w.z - s.z) < 25 && s.activity.kind !== 'sleep') s.news = [...s.news, 'There is a deep crack from a rock near you, and then it is still again.'].slice(-6) }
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
    for (const r of near) {
      const w = this.#of(r), key = keyOf(r), spots = [[r.x, r.z]] as const, beside = r.off < NEAR, fact = (is: string, text: string, weight: number, again?: number) => out.push({ key: `rock ${is} ${key}`, text, weight, spots, ...(again && { again }) })
      if (r.off > SEES) break
      if (w?.split) { if (now - w.split < 3 * DAY || beside) fact('split', `The rock ${beside ? 'beside' : 'near'} you lies in two halves. Their faces are clean and bright${s.heaps.some(o => Object.keys(o.has).some(k => k === this.#kind(BLOCK.is)?.id) && Math.hypot(o.x - r.x, o.z - r.z) < r.r + 3) ? ', and blocks of stone lie there' : ''}.`, 0.5); continue }
      if (!this.#cracked(r)) { if (beside && this.#hot(w, now)) fact('hot', 'The rock beside the fire is so hot that you cannot touch it.', 0.5, SOMETIMES); continue }
      if (!w?.open && !w?.wedges) {
        // A crack that he only passes: one in a day, and when he knows some such rocks it is nothing new.
        if (beside || (Object.keys(this.#f.rocks).length < 3 && !(now - this.#passed < DAY))) fact(beside ? 'crack' : 'far', beside ? 'A thin crack runs through the rock beside you.' : 'A thin dark crack runs through a large rock near you.', beside ? 0.42 : 0.3, beside ? OFTEN * 2 : undefined)
        if (beside && hammer && wood) fact('fits', `The crack in the rock is as wide as the thin end of the ${stuff(wood).one}.`, 0.4, OFTEN)
      } else {
        const how = w.how === 'water' && w.wedges ? 'The wood in the crack of the rock drank the water and is thick. ' : w.how === 'ice' ? 'Ice stands in the crack of the rock. ' : w.wedges ? 'Wood sits fast in the crack of the rock. ' : ''
        fact(`open ${Math.floor(w.open * 5)} ${w.how ?? ''}`, `${how}${this.#wide(w.open)}`, 0.5, SOMETIMES)
        if (beside && w.wedges && !w.wet && w.how === 'wood') fact('dry', 'The wood in the crack is dry and light. Wood that is wet is thicker than dry wood.', 0.38, OFTEN)
      }
      if (beside && this.#hot(w, now)) fact('hot', 'The rock beside the fire is so hot that you cannot touch it.', 0.5, SOMETIMES)
    }
    const say = (key: string, text: string, weight = 0.36, again = OFTEN) => out.push({ key: `stone ${key}`, text, weight, again })
    const block = this.#kind(BLOCK.is)?.id, squared = this.#kind(SQUARED.is)?.id, fire = s.fires.filter(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 2.6)[0], old = this.#hearth(s, 2.6), is = old ? this.#count(old.mix.body?.parts ?? {}) : undefined
    if (block && have[block] && has(k => k !== block && k !== squared && (stuff(k).hard ?? 0) >= 0.9)) say('rough', 'The stone block is rough. Where a hard stone hits its edge, a small chip comes off, and a flat place is left.')
    const loose = Object.entries(have).filter(([k]) => isStone(k)).reduce((n, [, m]) => n + m, 0)
    if (fire && !old && loose >= 5) say('open fire', 'The wind takes the heat of the fire to all sides. The stones beside it do not burn, and near the flames they stay warm for long.')
    if (fire && is?.ring) {
      if (is.walls < 0.5) say('ring', 'The flames stay inside the ring of stones, and the wood burns slowly. Over the low stones the wind still comes in.')
      else say('walls', 'Between the high stones the fire is much hotter than an open one. The stones glow a little on the inside.')
      const mm = this.#b.grown?.matters?.matter, there = (name: string) => { const k = mm?.byIs(name); return k && have[k.id] ? k : undefined }, white = there('chalk'), green = there('malachite') ?? there('burnt malachite')
      if (is.walls >= 0.5) {
        if (white) say('white stone', `White dust comes off the ${white.one} beside you. In a common fire it stays as it is.`, 0.4)
        if (have['dry pot'] || have['soft pot']) say('pot', 'The heat comes to all sides between the high stones, and not to one side only.', 0.4)
        if (have.charcoal) say('coal', 'Charcoal burns without smoke. Where air is blown into it, it gets white and very hot.', 0.41)
        if (have.charcoal && green) say('green', `Where dust of the ${green.one} falls into the hot coals, the flame gets green.`, 0.43)
      }
    }
    const beads = this.#kind('copper beads')?.id
    if (beads && (have[beads] ?? 0) >= 4 && hammer) say('beads', 'The red beads are soft for a stone. A blow leaves a flat, bright place on them.', 0.45)
    return out
  }
  #passed = -Infinity // when he heard of a crack in passing
  /** What he heard of a rock is a rock that he can go back to. */
  told(keys: readonly string[], now = this.#now): void { for (const k of keys) { if (k.startsWith('rock far ')) this.#passed = now; const at = /^rock \S+.* (-?[\d.]+),(-?[\d.]+)$/.exec(k), r = at && this.#rocks?.all.find(r => keyOf(r) === `${at[1]},${at[2]}`); if (r && !this.#of(r)) this.#put(r, {}) } }
  /** He looks at a rock closely. */
  look(name: string): { text: string; at: Pt } | undefined {
    const n = plain(name)
    if (!ROCK.test(n) && !/^((the|a) )?(rock|crack|wedges?)\b/.test(n)) return
    const r = this.#near(this.#s).find(r => r.off < SEES && (!/crack|wedge|split|halves/.test(n) || this.#cracked(r)))
    if (!r) return
    const w = this.#of(r), at: Pt = [r.x, r.z]
    if (w?.split) return { at, text: 'The rock lies in two halves. Their faces are clean and bright, and small lights shine in the stone.' }
    if (!this.#cracked(r)) return { at, text: `The rock is grey and hard${tooLarge(r) ? ', and higher than you' : ''}. It is whole on all sides.${this.#hot(w, this.#now) ? ' It is so hot that you cannot touch it.' : ''}` }
    return { at, text: !w?.open && !w?.wedges ? 'A thin crack runs through the rock, from the top down to the ground. The thin end of a stick fits into it.' : `${this.#wide(w.open)}${w.wedges ? ` ${w.wedges > 1 ? 'Some wedges' : 'A wedge'} of wood ${w.wedges > 1 ? 'sit' : 'sits'} in it.` : ''}${w.wet ? ' It is wet inside.' : ''}` }
  }
  /** "The rock with the crack": the nearest one that he knows of. */
  where(name: string): Place | undefined {
    const n = plain(name)
    if (!/\b(rock|boulder|crack|quarry)\b/.test(n)) return
    const s = this.#s, split = /\b(split|halves|open|quarry|blocks?)\b/.test(n), all = Object.values(this.#f.rocks).filter(w => (split ? w.split : !w.split)).map(w => ({ w, far: Math.hypot(w.x - s.x, w.z - s.z) })).sort((a, b) => Number(!!b.w.open) - Number(!!a.w.open) || a.far - b.far)[0]
    if (!all || all.far > 400) return
    const { w } = all, r = rocksNear(w.x, w.z, 0.5).find(r => keyOf(r) === keyOf(w))
    if (!r) return
    const to = Math.atan2(s.x - w.x, s.z - w.z)
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) { const p: Pt = [w.x + Math.sin(to + off) * (r.r + 0.8), w.z + Math.cos(to + off) * (r.r + 0.8)]; if (!blocked(...p)) return { name: w.split ? 'split rock' : 'rock with the crack', at: [w.x, w.z], stand: p } }
  }
  /** He goes on with the rock that he began. */
  goOn(name: string): string | undefined {
    const n = plain(name), h = this.hands, r = this.#near(this.#s).find(r => r.off < NEAR && !this.#of(r)?.split && !!this.#of(r)?.wedges)
    if (!h || !r || (n && !/\b(rock|boulder|crack|wedges?|stone|splitting)\b/.test(n))) return
    this.#b.face([r.x, r.z])
    const have = h.have()
    return this.#drive(r, this.#of(r), this.#hammer(have, []), this.#wood(have, []), h)
  }

  shows(): StoneShown { return this.#shown }
  #draw(): void {
    const rocks = Object.values(this.#f.rocks).filter(w => w.open || w.wedges || w.crack || w.split).map(w => ({ x: w.x, z: w.z, open: Math.round(w.open * 10) / 10, wedges: w.wedges, ...(w.crack && { crack: true as const }), ...(w.split && { split: true as const }) })), key = rocks.map(r => `${keyOf(r)} ${r.open}${r.wedges}${r.split ? 's' : ''}`).join()
    if (key !== (this.#shown.key)) this.#shown = { key, rocks }
  }

  #kind(is: string): Kind | undefined { return this.#b.grown?.matters?.matter.byIs(is) }
  /** The kind is in the table and on the disk before a heap names it. */
  #make(k: typeof BLOCK): Kind | undefined { const m = this.#b.grown?.matters, had = m?.matter.byIs(k.is), it = had ?? m?.matter.add(k, this.#now); if (it && !had) m!.save(); return it }

  held(by: number): void { const j = this.#f.job; if (by > 0 && j) this.#set({ ...this.#f, job: { ...j, start: j.start + by, until: j.until + by } }) }
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)); this.#looked = -Infinity }
  close(): void {}
  #set(f: StoneFile) { this.#f = f; if (f.job || Object.keys(f.rocks).length || f.dress) saveLater(this.#file, f) }
}
