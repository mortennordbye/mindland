/**
 * Rafts and boats: a log floats, logs that are tied carry him, a pole or a paddle moves them, and a hollow log is a boat. He finds each step by trying, and hears only what he can see.
 * boat.json in the folder of his life holds his logs, rafts and boats. Where he is on the water stands in his state as "afloat"; world.json says at the same time that he stands on dry land, so an older program, or this one without "boat", finds him there. The land itself stays as it is.
 * The rules are in src/shared/boat.ts, and the going is in src/server/sailing.ts.
 */
import { join } from 'node:path'
import { stepOf } from '../shared/age.ts'
import { adrift, BOAT_WORD, CARRIES, DEEPER, deckOf, FISHING, floatsAt, freeAt, FULL_OF_WATER, goes, GOES, HOLDS_BAD, HOLLOW, isBoat, isCraftWord, isRaft, landing, MOST_LOGS, nameOf, OVER_WATER, overWater, PADDLE, PADDLES, PARTS, ROUGH, spare, type BoatShown, type Craft } from '../shared/boat.ts'
import { DAY, dayNumber, HOUR } from '../shared/clock.ts'
import { parse, stuff, type Action, type Have } from '../shared/craft.ts'
import { ground, water as surface, waterNear, type Place, type Pt } from '../shared/land.ts'
import { walkable, type Heap } from '../shared/made.ts'
import type { Kind } from '../shared/matter.ts'
import { inSeason } from '../shared/nature.ts'
import { flowAt } from '../shared/play.ts'
import { isLight, rainAt, wind, yearAt } from '../shared/seasons.ts'
import type { Activity, State } from '../shared/state.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import { Sailing } from './sailing.ts'
import type { Hands } from './stone.ts'
import type { Try } from './trying.ts'

/** What the world lends: it walks on land, it tells him something at once, and it says that something is over. */
export type Helm = { walk: (to: Pt, name: string, face?: Pt) => string; strange: (text: string) => void; walks: () => void }
type Job = { kind: 'tie' | 'burn' | 'scrape' | 'paddle' | 'drag'; start: number; until: number; id?: string; n?: number; rope?: string; tool?: string; to?: Pt; rate?: number }
export type BoatFile = { v: 1; made: number; all: Craft[]; job?: Job; fished?: { day: number; n: number }; warned?: number; crossed?: number; missed?: string }
const NEAR = 3, SEES = 45, OFTEN = 96, SOMETIMES = 48 // metres to what his paws reach at the water, and to what he sees of it there. Then hours of his until the same fact comes again
const STRETCH = 1.3, TIES = 0.3, BURNS = 1.2, SCRAPES = 1.3, DRAGS = 30 // hours of one try, for one rope, to burn and to scrape one layer, and metres that he drags a log
const HEAVY = 40 // logs, rafts and boats that are remembered
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const plain = (t = '') => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim()
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'], big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const ropes = (k: string) => !!stuff(k) && (stuff(k).bend ?? 0) >= 1 && !stuff(k).cloth && !stuff(k).food
const cuts = (k: string) => (stuff(k).sharp ?? 0) > 0.3 || (stuff(k).hard ?? 0) >= 1
const WET_WORD = /\b(water|lake|pond|pool|stream|river|shore)\b/, LOGS = /\b(logs?|trunks?|tree trunks?)\b/
const PUSHES = /^(float|push|roll|put|throw|launch|slide|shove|press|drop|lay|drag|pull|haul|use|spread|stack|try|set|test)$/, TIES_ = /^(tie|weave|bind|lash|fasten|join|make|build|use|stack|press|connect|rope|knot|craft|construct|assemble|lean|repair|mend|fix)$/
const WATERS = /\b(water|lake|pond|pool)\b/, RUNS = /\b(stream|river|brook|ford|bridge)\b/
// What he wants on it, and what he wants with it on the land. Of the acts of his paws only some can mean the first: "use", "float", "press", "roll".
const ONTO = /\b(rid(e|ing)|sit|sitting|stand|standing|step|climb|get on|go|cross|push off|travel|explore|drift|sail|steer|row|move|rest|lie)\b/, BEARS = /\b(carr(y|ies)|holds?|bears?|strong|weight)\b/
const ON_LAND = /\b(ashore|out of the water|take (it|them) out|on land|dry|up|tie|tied|ropes?|vines?|mend|repair|fast|away|stay|fire|burn|roof|bed|wall|table|apart|dam)\b/
const NOT_A_BOAT = /\b(bowl|cup|flute|drum|box|basket|pot|bed|toy|small|little|bark|house|den|bridge|bench|drink|birds?|bees?|honey|nest|beetles?|grubs?|ants?|worms?|((keep|hold|carry|catch|for|of|with) (the |some |rain ?)?(water|rain)))\b/
const DIGS_OUT = /^(cut|dig|burn|scrape|carve|hollow|hit|rub|press|char|chop|gouge|use|make|build|chip|shape|scoop|craft|light)$/, HOT = /\b(burn\w*|fire|coals?|embers?|char\w*|glow\w*|flames?)\b/
const sound = (c: Partial<Craft> | null | undefined): c is Craft => !!c && typeof c === 'object' && typeof c.id === 'string' && (c.kind === 'logs' || c.kind === 'boat') && [c.n, c.tied, c.hold, c.soak, c.x, c.z, c.turn].every(isNumber) && c.n! >= 1 && c.n! <= MOST_LOGS

export class Boat implements Part {
  readonly name = 'boat' as const
  hands: Hands | undefined
  helm: Helm | undefined
  readonly sailing: Sailing
  #b: Body
  #file: string
  #f: BoatFile
  #shown: BoatShown = { key: '', all: [] }
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'boat.json')
    const f = loadPart<BoatFile>(this.#file)
    this.#f = { v: 1, made: isNumber(f?.made) ? f.made : 0, all: (Array.isArray(f?.all) ? f.all : []).filter(sound).map(({ drift: _, ...c }) => c), ...(f?.job && isNumber(f.job.start) && isNumber(f.job.until) && { job: f.job }), ...(isNumber(f?.fished?.day) && isNumber(f.fished.n) && { fished: f.fished }), ...(isNumber(f?.crossed) && { crossed: f.crossed }) }
    this.sailing = new Sailing(this, l.body)
  }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  get file(): Readonly<BoatFile> { return this.#f }

  // ---- what he has on the water

  get crafts(): readonly Craft[] { return this.#f.all }
  byId(id: string): Craft | undefined { return this.#f.all.find(c => c.id === id) }
  change(c: Craft, more: Partial<Craft>): Craft { const to = { ...c, ...more }; for (const k of Object.keys(to) as (keyof Craft)[]) if (to[k] === undefined) delete to[k]; this.set({ ...this.#f, all: this.#f.all.map(o => (o.id === c.id ? to : o)) }); return to }
  set(f: BoatFile) { this.#f = f; if (f.all.length || f.made) saveLater(this.#file, f) }
  drop(c: Craft) { this.set({ ...this.#f, all: this.#f.all.filter(o => o.id !== c.id) }) }
  add(c: Omit<Craft, 'id'>): Craft { const it = { ...c, id: `r${this.#f.made + 1}` }, all = [...this.#f.all, it]; this.set({ ...this.#f, made: this.#f.made + 1, all: all.length > HEAVY ? all.filter((o, i) => i || goes(o)) : all }); return it }
  /** The rope that held it at the shore is his again. */
  loosen(c: Craft) { if (c.moored) { this.change(this.byId(c.id)!, { moored: undefined, line: undefined }); this.hands?.give(c.line ?? 'rope', 1) } }
  /** Where it is now. */
  at(c: Craft): Pt { return this.#s?.afloat && !this.#s.afloat.land && this.#s.afloat.on === c.id ? [this.#s.x, this.#s.z] : adrift(c, this.#now) }
  far(c: Craft): number { const [x, z] = this.at(c); return Math.hypot(x - this.#s.x, z - this.#s.z) }
  /** The one that he means, within so many metres. ready: it carries him. */
  near(most: number, is: (c: Craft) => boolean = () => true): Craft | undefined { return this.#f.all.filter(c => is(c) && this.far(c) < most).sort((a, b) => Number(goes(b)) - Number(goes(a)) || this.far(a) - this.far(b))[0] }
  /** What lies on it and what he carries, in kilos. */
  load(c: Craft, on = this.#s.afloat?.on === c.id): number { const h = this.heap(c), kg = (g: Heap['has']) => Object.entries(g).reduce((sum, [k, b]) => sum + stuff(k).kg * b.n, 0); return (h ? kg(h.has) : 0) + (on ? kg(this.#s.carry) : 0) }
  heap(c: Craft): Heap | undefined { return c.load ? this.#s.heaps.find(h => h.id === c.load) : undefined }
  /** The water at which he stands is large and deep enough for it: where it would lie. */
  water(p: Pt = [this.#s.x, this.#s.z], most = NEAR): Pt | undefined {
    for (let r = 0.6; r <= most + 1.4; r += 0.4) for (let i = 0; i < 20; i++) { const q: Pt = [p[0] + Math.sin(i * 0.3142) * r, p[1] + Math.cos(i * 0.3142) * r]; if (floatsAt(...q) && !flowAt(...q)) return q }
  }
  #standsAtWater() { return !!waterNear(this.#s.x, this.#s.z, NEAR) }
  /** With the long side to the shore. */
  #turnAt(at: Pt): number { const l = landing(at, walkable(this.#s.built)) ?? [this.#s.x, this.#s.z]; return Math.atan2(l[0] - at[0], l[1] - at[1]) }

  // ---- a try

  attempt(t: Try): string | undefined {
    const h = this.hands, s = this.#s
    if (!h || stepOf(s) === 'dying') return
    const [word = '', ...more] = t.action.toLowerCase().trim().split(/\s+/), things = t.things.map(plain), rest = [more.join(' '), t.on, t.where].map(plain).filter(Boolean).join(' , '), idea = plain(t.idea), all = [word, ...things, rest, idea].filter(Boolean).join(' , ')
    if (s.afloat && !s.afloat.land) return this.#onWater(word, things, rest, idea, all, h)
    const heavy = this.#b.heavy()
    if (heavy) return
    return this.#sail(word, things, rest, idea, all) ?? this.#paddle(word, things, rest, idea, h) ?? this.#moor(word, things, rest, idea, all, h) ?? this.#stows(word, things, rest, h) ?? this.#hollow(word, things, rest, idea, all, h) ?? this.#ties(word, things, rest, idea, all, h) ?? this.#floats(word, things, rest, idea, h)
  }
  /** Is it about a log, a raft or a boat of his that lies near? */
  #about(text: string): Craft | undefined {
    const t = text.replace(/\bold boat\b/g, ''), n = NEAR + 1.5
    if (/\braft\b/.test(t)) return this.near(n, c => c.kind === 'logs')
    if (BOAT_WORD.test(t)) return this.near(n, c => c.kind === 'boat') ?? this.near(n, goes)
    return LOGS.test(t) ? this.near(n, c => !goes(c)) : undefined
  }

  /** On the water there is little that he can do with his paws. */
  #onWater(word: string, things: string[], rest: string, idea: string, all: string, h: Hands): string | undefined {
    const s = this.#s, c = this.byId(s.afloat!.on), what = c ? nameOf(c) : 'log'
    if (FISHING.test([word, ...things, rest, idea].join(' ')) && !/\b(eat|cook|dry)\b/.test(word)) return this.fish()
    const rod = things.map(o => parse(o)?.what).find(k => k === 'pole' || k === 'stick')
    if (rod && /\b(deep|depth|bottom)\b/.test(`${rest} ${idea}`)) return !h.have()[rod] ? `You have no ${rod} here.` : h.fail('press', surface(s.x, s.z) - ground(s.x, s.z) < (rod === 'pole' ? 2 : 0.9) ? `You push the ${rod} down into the water. Its end touches the ground there.` : `You push the ${rod} down into the water as far as your paw goes. Its end touches nothing.`, 0.05)
    const text = [...things, rest, idea].join(' , '), oar = things.every(o => /^((my|the|a|both|two) )*(paws?|hands?|poles?|paddles?|water|sticks?|boards?|arms?|raft|boat)$/.test(o)) // he moves it with his paws or with a pole, and he lays nothing down
    if (oar && /^(use|push|pull|press|hit|dig|paddle|row|pole|move|float)$/.test(word) && /\b(back|home|shore|land|bank)\b/.test(text) && !/\b(other|far|opposite|across|along)\b/.test(text)) { const says = this.sailing.voyage('to the shore'); if (says) return says }
    if (oar && /^(use|push|pull|press|hit|dig)$/.test(word) && (/\b(mov\w*|paddl\w*|row\w*|forwards?|further|go(es)?)\b/.test(text) || (things.length > 0 && WATERS.test(text)))) { const says = this.sailing.voyage(text.includes('other') || text.includes('across') ? text : 'further on the water'); if (says) return says }
    if (/^(burn|cook|dry|hang|cut|dig|rub|stack|lean|plant|blow|spread|hit)$/.test(word)) return this.#rocks(c, h)
    if (/^(throw|float)$/.test(word) && !isCraftWord(all) && !OVER_WATER.test(all)) return // a stone, or a leaf that he lets go
    if (GOES.test(word) || isCraftWord(all) || PADDLES.test(all) || OVER_WATER.test(all) || /^(swim|jump|dive|climb|go|move|turn|push)$/.test(word)) {
      if (/^(jump|dive|swim)$/.test(word)) return h.fail('float', `You put one paw over the edge. The water is cold and dark, and nothing is under it to stand on. You take the paw back.`, 0.05)
      if (c && /^(tie|bind|lash|fasten|repair|mend|fix|weave)$/.test(word)) return this.#tieUp(c, things, h, true)
      return this.sailing.voyage(`${rest} , ${idea} , ${things.join(' , ')}`) ?? h.fail('press', `The ${what} turns a little on the water.`, 0.05)
    }
    if (/^(taste|lick|eat|drink|wash|rinse|clean)$/.test(word)) return
    return this.#rocks(c, h)
  }
  #rocks(c: Craft | undefined, h: Hands): string { const what = c ? nameOf(c) : 'log'; return h.fail('press', c && isBoat(c) ? 'The boat rocks with each move of your paws, and there is no flat place in it to work on.' : `The ${what === 'log' ? 'wood' : what} rocks with each move of your paws, and what you lay down slides to the edge. You take it up again.`, 0.1) }

  /** "Paddle across the lake", "float the raft to the other shore", "fish from the raft". */
  #sail(word: string, things: string[], rest: string, idea: string, all: string): string | undefined {
    const to = `${rest} , ${idea}`, craft = isCraftWord(all) || PADDLES.test(all), fishes = FISHING.test(idea) || FISHING.test(rest)
    if (/^(make|build|tie|bind|cut|carve|burn|dig|hollow|scrape|pull|drag|haul|weave|lash|repair|mend|moor|load)$/.test(word)) return
    if (/^(ride|climb|sit|step|get|jump|stand|lie|balance)$/.test(word) && LOGS.test(all) && !craft && (WET_WORD.test(all) || /\bfloating\b/.test(all) || !this.hands?.have().log)) return this.#tooFew(word === 'balance' ? 'stand' : word)
    if (word === 'cross' && !craft && RUNS.test(all)) return // a ford or a bridge he crosses on his feet
    if (craft && things.length && things.every(o => /^(me|myself|my (body|self|feet|foot|paws?))$/i.test(o.trim())) && /^(lean|put|lay|place|set|use|press|stack)$/.test(word) && this.#about(to)) return this.sailing.voyage(`onto ${to}`)
    const s = this.#s, text = [...things, to].join(' , '), says_ = `${word} ${to}`
    if (s.afloat?.land && !this.near(NEAR + 1.5, goes) && LOGS.test(all) && !this.hands?.have().log && (OVER_WATER.test(all) || ONTO.test(to) || /\b(home|back|swim|shore|away)\b/.test(to))) return this.sailing.voyage('back')
    if (/^(use|float|press|roll)$/.test(word) && !ON_LAND.test(text)) {
      const c = this.#about([...things, to].join(' , '))
      if (c && goes(c) && craft) {
        if (word === 'press' && !c.up && BEARS.test(to)) { this.#b.face(this.at(c)); return this.hands!.fail('press', `You put one foot on the ${nameOf(c)}, and then your whole weight. It goes down a little, and it carries you.`, 0.1) }
        if (ONTO.test(to) || (word === 'use' && !idea)) return this.sailing.voyage(to, fishes)
      } else if (c && !c.up && !this.hands?.have().log && (/\b(rid(e|ing)|sit|stand|step|climb|get on|cross|rest|lie)\b/.test(to) || (word === 'press' && BEARS.test(to)))) return this.#tooFew('stand')
    }
    const goes_ = GOES.test(word) && (craft || OVER_WATER.test(all) || (!things.length && !rest) || WET_WORD.test(all) || (word !== 'cross' && this.near(6, goes) !== undefined))
    if (!goes_ && !(craft && (OVER_WATER.test(to.split(/\b(?:on|onto|into|to) the (?:water|lake)\b/).join('')) || (fishes && /\b(from|on|in|out)\b/.test(to)) || /^(ride|stand|sit|climb|step|go|jump|get|lie|swim)$/.test(word)))) return
    const c = this.near(90, goes)
    if (!c) return this.#tooFew(word)
    if (word === 'pole' && !craft && !WET_WORD.test(all) && !OVER_WATER.test(all)) return
    return this.sailing.voyage(`${word === 'cross' ? 'across ' : ''}${to} , ${things.join(' , ')}`, fishes)
  }
  /** He steps on what does not carry him. */
  #tooFew(word: string): string | undefined {
    const c = this.near(NEAR + 1, c => !c.up), h = this.hands!
    if (!c || !/^(ride|stand|sit|climb|step|go|jump|get|paddle|row|cross|float|sail|board|embark|pole|swim|lie|use)$/.test(word)) return
    this.#b.face(this.at(c)); this.#wets(0.6, 6, 4)
    const { n } = c, says = c.kind === 'boat' ? 'You sit down on the log. It rolls over at once, and you stand in the water.' : c.tied < n && n >= CARRIES ? 'You step on the logs. They go apart under your feet, and you stand in the water between them.' : n === 1 ? 'You climb on the log. It goes down under you and rolls over, and you stand in the water up to your belly. Then the log comes up again beside you.' : `You climb on the ${c.tied >= n ? 'two' : COUNT[n]} logs. They go down under you until the water is over your feet${c.tied >= n ? ', and there they stay' : ', and roll apart'}. You step back to the shore with wet fur.`
    return h.fail('press', says, 0.15)
  }
  #wets(wet: number, cold: number, fear: number) { const b = this.#s.body, w = yearAt(this.#now, this.#s); b.wet = Math.max(b.wet, wet); b.warm = Math.min(b.warm, Math.max(18, b.warm - cold * (1 + 1.2 * w.snow))); b.fear = Math.min(60, Math.max(b.fear, (b.fear ?? 0) + fear)) }
  wets(wet: number, cold: number, fear: number) { this.#wets(wet, cold, fear) }

  /** A log goes into still water and stays there. In a stream it goes away with the water, as before. */
  #floats(word: string, things: string[], rest: string, idea: string, h: Hands): string | undefined {
    const s = this.#s, isLog = (o: string) => parse(o)?.what === 'log' || LOGS.test(o) && !/\b(cabin|bench|house|wall)\b/.test(o), log = things.some(isLog) || (!things.length && LOGS.test(rest))
    if (!log || !PUSHES.test(word) || things.some(o => !isLog(o) && !/^((the|a|my) )?(water|lake|pool|pond|shore|raft)$/.test(o)) || /\b(fire|wash|clean|soak|bridge|dam|over the stream|wall|house|post|seat|bench)\b/.test(`${rest} ${idea}`)) return
    if (word !== 'float' && RUNS.test(`${rest} ${idea}`)) return
    if (word !== 'float' && word !== 'launch' && !WATERS.test(`${rest} ${idea} ${things.join(' ')}`) && !/\b(float\w*|swim\w*|sink\w*|raft)\b/.test(`${rest} ${idea}`)) return
    const have = h.have(), at = this.#standsAtWater() ? this.water() : undefined
    if (!at) return
    if (!have.log) { const c = this.near(NEAR + 1, c => c.kind === 'logs' && !goes(c)); if (!c) return; this.#b.face(this.at(c)); return h.fail('float', 'You push the wood down with your paw. It comes up again at once, and rocks.', 0.05) }
    const old = this.near(NEAR + 1.5, c => c.kind === 'logs' && !c.up && c.n < MOST_LOGS), asks = parse(things.find(isLog) ?? '')?.n ?? (/\blogs\b/.test(things.join(' ')) ? have.log : 1), n = Math.max(1, Math.min(asks, have.log, MOST_LOGS - (old?.n ?? 0))), wet = this.#wetOf('log')
    h.use({ log: n })
    const was = old?.n ?? 0, c = old ? this.change(old, { n: was + n, soak: (old.soak * was + wet * n) / (was + n) }) : this.add({ kind: 'logs', n, tied: 0, hold: 1, soak: wet, x: at[0], z: at[1], turn: this.#turnAt(at) })
    this.#b.face(this.at(c)); this.#b.proud(was ? 2 : 6)
    h.do('float', 0.1 + 0.08 * n, { event: 'Pushed a log into the water' })
    if (was) return `The log floats beside the other${was > 1 ? 's' : ''}. ${big(COUNT[c.n]!)} logs lie side by side on the water now${c.tied ? `, and ${c.tied} of them are fast to each other`.replace(/\d/, m => COUNT[Number(m)]!) : '. A small wave pushes them apart, and they come together again'}.`
    return `The ${n > 1 ? 'logs go' : 'log goes'} under and come${n > 1 ? '' : 's'} up again. ${n > 1 ? 'They float' : 'It floats'}, and more than half of the wood is under the water. When you press on ${n > 1 ? 'one' : 'it'} with your paw, it goes down a little, pushes back and rolls.${yearAt(this.#now, s).snow > 0.4 ? ' The water is so cold that your paws hurt.' : ''}`
  }
  #wetOf(k: string): number { const b = [this.#s.carry[k], ...this.#s.heaps.filter(h => Math.hypot(h.x - this.#s.x, h.z - this.#s.z) < NEAR).map(h => h.has[k])].filter(b => b !== undefined); return b.length ? 0.35 * Math.min(1, Math.max(...b.map(b => b.wet))) : 0 }

  /** Rope round logs that float side by side. */
  #ties(word: string, things: string[], rest: string, idea: string, all: string, h: Hands): string | undefined {
    if (!TIES_.test(word)) return
    const raft = (/\braft\b/.test(all) || (/^(tie|weave|bind|lash|fasten)$/.test(word) && /\bfloat\w*\b/.test(idea) && things.some(o => LOGS.test(o)))) && !/\b(little|small|toy|bark|tiny|leaves|leaf|sticks?)\b/.test(all), float = this.near(NEAR + 1.5, c => c.kind === 'logs'), logs = [...things, rest, idea].some(o => LOGS.test(o)), have = h.have(), named = things.some(o => ropes(parse(o)?.what ?? '')), whole = !!float && isRaft(float)
    if (!raft && (/\b(drag|pull|carry|home|roll)\b/.test(idea) || (whole && float.hold > 0.9) || (float?.n === 1 && !!have.log))) return // other logs, for something else
    if (whole && /^(use|press|stack|lean)$/.test(word) && !named && !/\b(ropes?|vines?|strong\w*|tight\w*|repair|mend|fix)\b/.test(all)) return
    const thin = raft && !float ? things.map(o => parse(o)?.what).find(k => k && /^(pole|stick|board)$/.test(k) && have[k]) : undefined
    if (thin && !things.some(o => LOGS.test(o)) && this.#standsAtWater()) return h.fail('tie', `You lay the ${stuff(thin).many} side by side on the water. They float, but they go under when you put only one paw on them. You take them out again.`, 0.1)
    if (!raft && !(float && logs && (word === 'tie' || (word === 'use' && named) || /^(bind|lash|fasten|join|connect|rope|knot|weave|repair|mend|fix)$/.test(word)) && !/\b(bench|bridge|wall|house|frame|table|post|beam|shelf|swing|bed|sledge|cart)\b/.test(all))) return
    if (!float && !(have.log ?? 0)) return raft && this.#standsAtWater() ? h.fail('tie', `You look at what lies here. ${have.stick || have.pole ? 'A stick floats, but it goes under when you put only one paw on it' : 'Nothing here is thick enough to float under your foot'}.`, 0.1) : undefined
    if (!float && (!this.#standsAtWater() || !this.water())) return raft ? h.fail('tie', 'You roll the logs together. On the dry ground they are so heavy that you can move only one of them at a time, and no deep water is beside you.', 0.2) : undefined
    let c = float, says = ''
    const more = Math.min(have.log ?? 0, (c && isRaft(c) ? 0 : 5) - (c?.n ?? 0)), said = things.map(o => parse(o)).find(o => o?.what === 'log')?.n
    if (raft && more > 0 && !(c && c.n >= CARRIES)) { // he does all of it in one go
      const at = this.water()!, n = Math.max(1, Math.min(said ? Math.max(1, said - (c?.n ?? 0)) : more, more)), wet = this.#wetOf('log'), was = c?.n ?? 0
      h.use({ log: n }); c = c ? this.change(c, { n: was + n, soak: (c.soak * was + wet * n) / (was + n) }) : this.add({ kind: 'logs', n, tied: 0, hold: 1, soak: wet, x: at[0], z: at[1], turn: this.#turnAt(at) })
      says = `You push ${n > 1 ? `${COUNT[n]} logs` : 'a log'} into the water, and ${n > 1 ? 'they float' : 'it floats'}${was ? ' beside the others' : ''}. `
    }
    if (!c) return
    return says + this.#tieUp(c, things, h)
  }
  #tieUp(c: Craft, things: string[], h: Hands, afloat = false): string {
    const have = h.have(), named = things.map(o => parse(o)?.what), rope = Object.keys(have).filter(ropes).sort((a, b) => Number(named.includes(b)) - Number(named.includes(a)) || (stuff(b).bend ?? 0) - (stuff(a).bend ?? 0))[0], mends = c.tied >= c.n && c.n > 1
    this.#b.face(this.at(c))
    if (c.kind === 'boat') return h.fail('tie', 'The boat is one piece of wood. There is nothing on it to tie.', 0.05)
    if (c.n < 2) return h.fail('tie', 'You lay your paws round the log. It is alone on the water, and there is no other one beside it to tie it to.', 0.1)
    if (mends && c.hold > 0.9) return h.fail('tie', 'You pull on the ropes. They are tight, and the logs do not move against each other.', 0.1)
    if (!rope && mends) return h.fail('tie', 'You pull the loose ends tight with your paws. The old ropes slip open again, and nothing beside you is long enough to go round the logs.', 0.15)
    if (!rope) return h.fail('tie', `You hold the logs together with your paws. When you let go, they drift apart. Nothing beside you goes round ${c.n > 2 ? 'them' : 'both of them'} and holds.`, 0.15)
    const left = mends ? Math.max(1, Math.ceil((1 - c.hold) * 2)) : c.n - c.tied, n = Math.min(left, have[rope]!, Math.floor(STRETCH / TIES)), poles = !c.beams && !afloat && named.some(k => k === 'pole' || k === 'stick') && (have.pole ?? 0) >= 2
    if (poles) { h.use({ pole: 2 }); c = this.change(c, { beams: true }) }
    this.#begin('tie', (n * TIES) / (0.8 + 0.5 * h.skill('crafting')), h, { id: c.id, n, rope, rate: mends ? 1 : 0 }, { event: 'Tied logs together', skill: 'crafting', much: 0.03 }, 'tie')
    return `${poles ? 'You lay two poles across the logs. ' : ''}You ${mends ? `pull the loose ends tight and put a new ${stuff(rope).one} beside them` : `put a ${stuff(rope).one} under one log and over the next one, and pull until they lie close together`}.${n > 2 ? ' Your paws are in the water all the time.' : ''}`
  }

  /** The way to a boat: fire on the wood, and a sharp thing takes the black part out. */
  #hollow(word: string, things: string[], rest: string, idea: string, all: string, h: Hands): string | undefined {
    if (!DIGS_OUT.test(word)) return
    const s = this.#s, begun = this.near(NEAR, c => c.kind === 'boat' && !isBoat(c)), log = [...things, rest].some(o => LOGS.test(o)) || (begun && (BOAT_WORD.test(all) || /\b(hollow|black|char\w*|inside)\b/.test(all)))
    const wants = HOLLOW.test(`${word} ${rest} ${idea}`) && !NOT_A_BOAT.test(all)
    if (isCraftWord(all) && /\braft\b/.test(all) || (!begun && !(wants && (log || BOAT_WORD.test(all)))) || (begun && !log && !wants)) return
    // The begun one, and not another log beside him that he wants for something else.
    if (begun && !wants && (NOT_A_BOAT.test(all) || !(/\b(hollow\w*|black|char\w*|inside|deeper)\b/.test(all) || (!idea && !this.hands!.have().log && /^(cut|dig|burn|scrape|carve|hollow|rub|char|chop|gouge|chip|scoop)$/.test(word) && !/\bfire\b/.test(rest))))) return
    if (begun && /^(cut|chop|hit)$/.test(word) && /\b(boards?|firewood|small|pieces|half|sticks?)\b/.test(all)) return
    const have = h.have(), floating = begun ? undefined : this.near(NEAR, c => c.kind === 'logs' && c.n === 1), fire = s.fires.find(f => f.until > this.#now && Math.hypot(f.x - s.x, f.z - s.z) < NEAR + 0.6)
    if (!begun && !have.log && !floating) return
    if (!begun && !this.water([s.x, s.z], DRAGS)) return h.fail('cut', 'You turn the log over with your paws. It is long and heavy, and the water is far from here.', 0.1)
    const hot = /^(burn|char|light)$/.test(word) || (HOT.test(`${things.join(' ')} ${idea} ${rest}`) && !/^(scrape|carve|gouge|scoop|chip)$/.test(word) && !(begun && (begun.char ?? 0) > 0 && /^(cut|dig|rub|hit)$/.test(word)))
    const sharp = Object.keys(have).filter(cuts), said = things.map(o => parse(o)?.what), tool = sharp.sort((a, b) => Number(said.includes(b)) - Number(said.includes(a)) || (stuff(b).sharp ?? 0) - (stuff(a).sharp ?? 0))[0]
    if (hot && !fire) return h.fail('burn', 'There is no fire beside you, and the wood lies there as it was.', 0.05)
    if (!hot && !tool) return h.fail('cut', 'Your claws leave thin lines on the log. Nothing here is sharp enough to go into it.', 0.2)
    let c = begun
    if (!c) {
      const a = s.heading + 0.9, spot: Pt = freeAt([s.x + Math.sin(a) * 1.1, s.z + Math.cos(a) * 1.1], walkable(s.built), 4) ?? [s.x, s.z], wet = floating ? floating.soak : this.#wetOf('log')
      if (have.log) h.use({ log: 1 }); else this.drop(floating!)
      c = this.add({ kind: 'boat', n: 1, tied: 0, hold: 1, soak: wet, x: spot[0], z: spot[1], turn: s.heading + 1.57, up: true, hollow: 0, char: 0 })
    }
    this.#b.face([c.x, c.z])
    if (hot) {
      if ((c.char ?? 0) >= DEEPER * 0.99) return h.fail('burn', 'The black wood glows a little on top and goes out. Under the thick black part the fire does not reach the fresh wood.', 0.2)
      this.#begin('burn', BURNS * (1 + 0.6 * c.soak), h, { id: c.id }, { event: 'Burned a hollow into a log' }, 'burn')
      return `You lay red coals from the fire on the log${(c.hollow ?? 0) > 0.05 ? ', down in the hollow,' : ', along its middle,'} and blow on them. The wood under them gets black${c.soak > 0.4 ? ', and it hisses, because it is wet' : ''}.`
    }
    const edge = 0.5 + 0.6 * Math.max(stuff(tool!).sharp ?? 0.35, 0.35) + 0.4 * h.skill('crafting'), black = (c.char ?? 0) > 0.01
    this.#begin('scrape', black ? Math.min(STRETCH, (SCRAPES * (c.char! / DEEPER)) / edge) : STRETCH, h, { id: c.id, tool, rate: edge }, { event: 'Hollowed a log', skill: 'crafting', much: 0.03 }, 'rub')
    return black ? `You scrape along the black wood with the ${stuff(tool!).one}. It comes off easily, and pale wood shows under it.` : `You scrape on the fresh wood with the ${stuff(tool!).one}. It is hard, and only thin pale pieces come off.`
  }

  #paddle(word: string, things: string[], rest: string, idea: string, h: Hands): string | undefined {
    if (!(PADDLES.test(`${idea} ${rest} ${things.join(' ')}`) || (/\b(push|pull|move)\b.*\bwater\b/.test(idea) && things.some(o => parse(o)?.what === 'board'))) || !/^(cut|carve|make|hit|rub|shape|whittle|split|scrape|craft|use|build|chop)$/.test(word)) return
    const have = h.have(), had = this.#kind(PADDLE.is)?.id
    if (word === 'use' && had && have[had] && !idea) return
    const wood = ['board', 'pole', 'log'].find(k => have[k] && (things.some(o => parse(o)?.what === k) || !things.some(o => ['board', 'pole', 'log'].includes(parse(o)?.what ?? '')))), tool = Object.keys(have).filter(cuts).sort((a, b) => (stuff(b).sharp ?? 0) - (stuff(a).sharp ?? 0))[0]
    if (!wood) return h.fail('cut', 'Nothing beside you is long and wide enough for that.', 0.05)
    if (wood !== 'board') return h.fail('cut', `The ${stuff(wood).one} is round. When you pull it through the air, it does not take much with it.`, 0.15)
    if (!tool) return h.fail('cut', 'Your claws leave thin lines on the board, and it keeps its form.', 0.2)
    this.#begin('paddle', 1 / (0.8 + 0.6 * h.skill('crafting')), h, { tool }, { event: 'Carved a paddle', skill: 'crafting', much: 0.03 }, 'cut')
    return `You cut the board thin at one end with the ${stuff(tool).one}, so that your paws go round it. The other end stays wide.`
  }

  /** Into the water, up on dry land, and fast to the shore. */
  #moor(word: string, things: string[], rest: string, idea: string, all: string, h: Hands): string | undefined {
    const c = this.#about([...things, rest].join(' , ')) ?? (/^(moor|anchor|beach|launch)$/.test(word) ? this.near(NEAR + 1.5) : undefined)
    if (!c || (c.kind === 'logs' && !isRaft(c) && !/\braft\b/.test(all) && !(/^(pull|drag|haul|lift|take|beach)$/.test(word) || /\b(ashore|out of the water|take (it|them) out|on land|dry (land|ground))\b/.test(`${rest} , ${idea}`)))) return
    if (c.kind === 'boat' && !isBoat(c) && !BOAT_WORD.test(all) && !/\bhollow/.test(all) && (this.hands?.have().log || /\b(dam|seat|sit|bench|soak|bridge|wall)\b/.test(all))) return // another log
    const the = `the ${nameOf(c)}`, to = `${rest} , ${idea}`, inWater = !c.up
    if ((/^(tie|moor|anchor|fasten|bind|lash|secure)$/.test(word) || (word === 'use' && things.some(o => ropes(parse(o)?.what ?? '')))) && (/\b(shore|bank|tree|trunk|root|stone|rock|post|bush|land|pole|ground|fast|drift\w*|away|stay\w*)\b/.test(to) || /^(moor|anchor|secure)$/.test(word))) {
      const have = h.have(), rope = Object.keys(have).filter(ropes).sort((a, b) => stuff(b).bend! - stuff(a).bend!)[0]
      this.#b.face(this.at(c))
      if (c.moored) return h.fail('tie', `A rope holds ${the} at the shore already.`, 0.05)
      if (!rope) return h.fail('tie', `Nothing beside you goes round the wood and holds. ${big(the)} moves a little with each wave.`, 0.05)
      h.use({ [rope]: 1 }); this.change(c, { moored: true, drift: undefined, ...(rope !== 'rope' && { line: rope }) }); h.do('tie', 0.15, { event: `Tied the ${nameOf(c)} to the shore` })
      return `You put the ${stuff(rope).one} round the wood and round a root at the shore. ${big(the)} pulls on it a little, and stays.`
    }
    if ((/^(pull|drag|haul|beach|lift|land)$/.test(word) || (/^(push|take|roll|put|move|carry|slide|lean|use)$/.test(word) && /\b(ashore|out of the water|on land|dry (land|ground)|on the (shore|bank|grass)|take (it|them) out|up)\b/.test(to))) && !/\b(into|in|to|toward|towards) the (water|lake|pond|pool)\b/.test(to)) {
      this.#b.face(this.at(c))
      if (!inWater) return h.fail('press', `${big(the)} lies on dry ground already.`, 0.05)
      if (c.kind === 'logs' && !isRaft(c) && /\blogs?\b/.test(all) && !c.tied) { this.drop(c); h.lay('log', c.n); h.do('press', 0.1 * c.n, { event: 'Pulled a log out of the water' }); return `You pull the ${c.n > 1 ? 'logs' : 'log'} out. ${c.n > 1 ? 'They lie' : 'It lies'} beside you on the shore, dark and wet.` }
      const on = landing(this.at(c), walkable(this.#s.built)) ?? [this.#s.x, this.#s.z]
      this.#lies(c, on); h.do('press', 0.25, { event: `Pulled the ${nameOf(c)} ashore` })
      return `You take hold of ${the} and pull. Its end comes up on the shore, and then all of it. Water runs out between the wood.`
    }
    if (/^(push|launch|shove|slide|roll|put|float|move|drag|pull|throw|press|use|carry|test)$/.test(word) && (word === 'launch' || word === 'float' || WATERS.test(to))) {
      if (inWater) { if (word !== 'float' && word !== 'test' && !goes(c)) return; if (goes(c) && (OVER_WATER.test(to) || /\b(cross|across|over|travel|explore|sail|ride|paddle)\b/.test(to))) return this.sailing.voyage(to); this.#b.face(this.at(c)); return h.fail('float', this.#lookOf(c), 0.05) }
      const at = this.water(this.at(c), 4) ?? this.water([this.#s.x, this.#s.z], 3)
      this.#b.face(this.at(c))
      if (at) { this.change(c, { up: undefined, x: at[0], z: at[1], turn: this.#turnAt(at) }); h.do('float', 0.2, { event: `Pushed the ${nameOf(c)} into the water` }); const o = this.byId(c.id)!; return `You push ${the} over the edge of the shore. ${o.kind === 'boat' && !isBoat(o) ? ((o.hollow ?? 0) < 0.4 ? 'It floats, rolls over, and lies there with the hollow under the water.' : 'It floats, and leans to one side. Its bottom is still thick and heavy.') : o.kind === 'boat' ? 'It floats high on the water, light and still, and the hollow stays dry.' : 'It floats.'}` }
      const far = this.water(this.at(c), DRAGS), end = far && landing(far, walkable(this.#s.built))
      if (!far || !end) return h.fail('press', `You push with all your strength, and ${the} moves only the length of your arm. No deep water is near.`, 0.2)
      this.#begin('drag', 0.2 + 0.02 * Math.hypot(end[0] - c.x, end[1] - c.z), h, { id: c.id, to: end }, { event: `Pulled the ${nameOf(c)} to the water` }, 'press')
      return `You take one end of ${the} and pull it over the ground towards the water, a little at a time.`
    }
  }
  /** It lies on land there, and nothing moves it. */
  #lies(c: Craft, at: Pt) { this.loosen(c); this.change(this.byId(c.id)!, { up: true, drift: undefined, x: at[0], z: at[1] }) }

  /** "Put the berries on the raft": they lie on it until he comes to a shore. */
  #stows(word: string, things: string[], rest: string, h: Hands): string | undefined {
    if (!/^(put|load|lay|place|stow|stack|set|throw|press|spread|pack)$/.test(word) || !/\b(on|onto|in|into|raft|boat|canoe)\b/.test(rest) || !isCraftWord(rest) || !things.length) return
    const c = this.near(NEAR + 1.5, goes), have = h.have(), what = things.map(o => parse(o)).filter(o => o && have[o.what])
    if (!c || !what.length || what.some(o => ropes(o!.what) && /\btie\b/.test(rest))) return
    const says: string[] = []
    for (const o of what) {
      const n = Math.min(o!.n ?? have[o!.what]!, have[o!.what]!), now = this.byId(c.id)!
      if (spare(now, this.load(now, false) + stuff(o!.what).kg * n) < 0) { says.push(`Under the ${n > 1 ? stuff(o!.what).many : stuff(o!.what).one} the ${nameOf(c)} goes down until the water comes over the wood, and you take ${n > 1 ? 'them' : 'it'} off again.`); continue }
      this.stow(now, o!.what, n); says.push(`The ${n > 1 ? stuff(o!.what).many : stuff(o!.what).one} ${n > 1 ? 'lie' : 'lies'} on the ${nameOf(c)} now.`)
    }
    this.#b.face(this.at(c)); h.do('press', 0.1, { event: `Put something on the ${nameOf(c)}` })
    return says.join(' ')
  }
  /** From his paws first, and then from beside him, on to it. */
  stow(c: Craft, what: string, n: number) {
    const s = this.#s, had = this.heap(c), held = Math.min(n, s.carry[what]?.n ?? 0), from = held ? s.carry[what] : s.heaps.find(o => o !== had && o.has[what] && Math.hypot(o.x - s.x, o.z - s.z) < NEAR)?.has[what]
    if (!from) return
    const less = <T extends Heap['has']>(g: T, m: number): T => { const { [what]: b, ...rest } = g; return (b && b.n > m ? { ...g, [what]: { ...b, n: b.n - m } } : rest) as T }
    if (held) s.carry = less(s.carry, held)
    let left = n - held
    for (const o of s.heaps) { const m = o === had || Math.hypot(o.x - s.x, o.z - s.z) > NEAR ? 0 : Math.min(left, o.has[what]?.n ?? 0); if (m) { s.heaps = s.heaps.map(h => (h === o ? { ...h, has: less(h.has, m) } : h)); left -= m } }
    s.heaps = s.heaps.filter(o => Object.keys(o.has).length)
    const put = (g: Heap['has']) => ({ ...g, [what]: { ...from, n: (g[what]?.n ?? 0) + n - left, old: Math.max(g[what]?.old ?? 0, from.old) } })
    if (had) { s.heaps = s.heaps.map(o => (o.id === had.id ? { ...o, has: put(o.has) } : o)); return }
    const id = `h${++s.made}`; s.heaps = [...s.heaps, { id, x: s.x, z: s.z, in: c.id, has: put({}) }]; this.change(c, { load: id })
  }
  /** On what a heap lies, when it lies on the wood. */
  under(h: Heap): string | undefined { const c = this.byId(h.in!); return c && nameOf(c) }
  /** He lays something down on the water, or on the raft at the shore. undefined: he means another place. */
  puts(what: string, on: string, many?: number): string | undefined {
    const lies = !this.#s.afloat && isCraftWord(what.toLowerCase()) && WATERS.test(` in the ${on}`) ? this.#about(what.toLowerCase()) : undefined
    if (lies) return this.attempt({ action: 'push', things: [what], on: 'the water' })
    if (!this.#s.afloat && !this.#s.carry.log && parse(what)?.what === 'log' && this.hands?.have().log && /^(on|in|into|to)? ?(the )?(water|lake|pool|pond)$/.test(on.trim().toLowerCase())) return this.attempt({ action: 'push', things: [many ? `${many} logs` : what], on: 'the water' })
    const s = this.#s, out = !!s.afloat && !s.afloat.land, c = out ? this.byId(s.afloat!.on) : isCraftWord(on.toLowerCase()) ? this.near(NEAR + 1.5, goes) : undefined, one = parse(what)
    if (!c) return
    const all = Object.entries(s.carry).filter(([k]) => (what ? k === one?.what : !stuff(k).tool)).map(([k, b]) => [k, Math.min(b.n, many ?? (one?.n || b.n))] as const), here = !all.length && !out && one ? this.hands?.have()[one.what] : undefined
    if (here) return this.attempt({ action: 'put', things: [`${Math.min(here, many ?? (one!.n || here))} ${stuff(one!.what).many}`], on: `the ${nameOf(c)}` }) // it lies beside him
    if (!all.length) return what ? 'You do not have that in your paws.' : 'You hold nothing that you can lay down.'
    const heavy = !out && all.find(([k, n]) => spare(c, this.load(c, false) + stuff(k).kg * n) < 0)
    if (heavy) return `Under the ${stuff(heavy[0]).many} the ${nameOf(c)} goes down until the water comes over the wood, and you take them up again.`
    for (const [k, n] of all) this.stow(this.byId(c.id)!, k, n)
    this.#b.changed(`Put something on the ${nameOf(c)}`)
    return `${all.map(([k, n]) => `The ${n > 1 ? stuff(k).many : stuff(k).one} ${n > 1 ? 'lie' : 'lies'} on the ${nameOf(c)} now.`).join(' ')}`
  }
  /** pick_up: a raft or a boat. undefined: he means another thing. */
  lift(name: string): string | undefined {
    const n = name.toLowerCase(), c = !this.#s.afloat && isCraftWord(n) ? this.#about(n) : undefined
    if (!c || !goes(c)) return
    this.#b.face(this.at(c))
    return `You put your paws under the edge of the ${nameOf(c)} and lift. It is far too heavy, and only one side comes up a little.`
  }
  /** What lay on it lies beside him on the shore. The pole and the paddle stay on it. */
  unload(c: Craft, at: Pt): boolean {
    const s = this.#s, h = this.heap(c), paddle = this.#kind(PADDLE.is)?.id
    if (!h) { if (c.load) this.change(c, { load: undefined }); return false }
    const stays = (k: string) => k === 'pole' || k === paddle, part = (is: boolean) => Object.fromEntries(Object.entries(h.has).filter(([k]) => stays(k) === is)), kept = part(true), goods = part(false), { in: _, ...rest } = h, [some, any] = [kept, goods].map(g => Object.keys(g).length > 0)
    s.heaps = s.heaps.flatMap(o => (o.id !== h.id ? [o] : [...(some ? [{ ...h, x: at[0], z: at[1], has: kept }] : []), ...(any ? [{ ...rest, id: some ? `h${++s.made}` : h.id, x: at[0], z: at[1], has: goods }] : [])]))
    if (!some) this.change(c, { load: undefined })
    return !!any
  }

  /** From the water he comes to fish that never swim to the shore. The more he took on one day, the fewer stay there. */
  fish(): string | undefined {
    const s = this.#s, h = this.hands, c = s.afloat && !s.afloat.land && this.byId(s.afloat.on)
    if (!h || !c) return
    const now = this.#now, day = dayNumber(s.born, now), took = this.#f.fished?.day === day ? this.#f.fished.n : 0, spear = !!(s.carry.spear || h.have().spear), luck = this.luck('fish'), chance = ((spear ? 0.72 : 0.42) + 0.3 * h.skill('fishing')) * 0.65 ** took * (0.45 + 0.55 * inSeason('fish', now, s)), act: Action = spear ? 'hit' : 'dig'
    if (spear) h.worn('spear', 0.02)
    if (luck > chance) { h.do(act, 0.45, { event: 'Caught no fish', skill: 'fishing' }); return took > 3 ? `You sit still at the edge of the ${nameOf(c)} and look down. Only one dark back goes by, far from your paws.` : `You sit still at the edge of the ${nameOf(c)}. A large fish comes up slowly. ${spear ? 'You push the spear down, and it is gone' : 'Your paw touches it, and it is gone'}.` }
    const n = luck < chance * 0.3 ? 2 : 1
    this.set({ ...this.#f, fished: { day, n: took + n } })
    h.do(act, 0.45, { good: { fish: n }, event: 'Caught a fish', skill: 'fishing', much: 0.04 })
    return `You sit still at the edge of the ${nameOf(c)} and wait. A fish comes up out of the deep water, and you get it.${n > 1 ? ' A second one comes to look, and you get that one too.' : ''}`
  }
  luck(salt: string): number { let a = 2166136261; for (const ch of `${salt} ${Math.floor(this.#now / 1000)} ${this.#s.made}`) a = Math.imul(a ^ ch.charCodeAt(0), 16777619) >>> 0; return ((a ^ (a >>> 13)) >>> 0) % 1000 / 1000 }

  // ---- work that takes time

  #begin(kind: Job['kind'], hours: number, h: Hands, more: Partial<Job>, then: Parameters<Hands['do']>[2], act: Action) { h.do(act, hours, then); const a = this.#s.activity; if (a.kind === 'try') this.set({ ...this.#f, job: { kind, start: a.start, until: a.until, ...more } }) }
  #end(j: Job, part: number, s: State, h: Hands) {
    const say = (text: string) => { s.news = [...s.news, text].slice(-6) }, c = j.id ? this.byId(j.id) : undefined, whole = part > 0.98
    if (part < 0.02) return
    if (j.kind === 'paddle') {
      if (!whole) return say('You stopped. The board has a thin end now, and it is not done.')
      const k = this.#make(PADDLE)
      if (!k || !h.have().board) return
      h.use({ board: 1 }); h.give(k.id, 1); this.#b.proud(8)
      return say('You hold a paddle. When you pull its wide end through the water, the water pushes back.')
    }
    if (!c) return
    if (j.kind === 'tie') {
      const n = Math.min(Math.floor((j.n ?? 1) * part + 0.02), h.have()[j.rope!] ?? 0), good = Math.min(1, 0.55 + 0.25 * (stuff(j.rope!).bend ?? 1))
      if (!n) return say('You stopped before the first knot was tight, and the logs drift apart again.')
      h.use({ [j.rope!]: n })
      if (j.rate) { const o = this.change(c, { hold: Math.min(good, c.hold + 0.5 * n) }); return say(o.hold > 0.7 ? 'The ropes are tight again, and the logs do not move against each other.' : 'The ropes hold a little better than before.') }
      const tied = Math.min(c.n, c.tied + n), o = this.change(c, { tied, hold: c.tied ? Math.min(c.hold, good) : good })
      if (isRaft(o)) { this.#b.proud(25); this.#b.changed('Made a raft'); return say(`The last knot is tight. ${big(COUNT[o.n]!)} logs lie on the water like a floor. You put a foot on them, and then your whole weight, and they carry you.`) }
      if (o.tied >= o.n) return say('The two logs hold together. You put your weight on them, and the water comes over your feet.')
      return say(`${big(COUNT[o.tied]!)} of the ${COUNT[o.n]} logs ${o.tied > 1 ? 'are' : 'is'} fast now. The ${o.n - o.tied > 1 ? 'others move' : 'other one moves'} up and down beside ${o.tied > 1 ? 'them' : 'it'}.`)
    }
    if (j.kind === 'burn') { this.change(c, { char: Math.min(DEEPER, (c.char ?? 0) + DEEPER * part) }); return say(whole ? 'The coals are out. Where they lay, the wood is black and soft, as deep as the tip of your claw.' : 'You took the coals away early. The wood is black there, but only on top.') }
    if (j.kind === 'scrape') {
      const black = c.char ?? 0, off = black > 0.01 ? black * part : 0.035 * part * (j.rate ?? 1), hollow = Math.min(1, (c.hollow ?? 0) + off), o = this.change(c, { hollow, char: black > 0.01 ? Math.max(0, black - off) : 0 })
      if (j.tool && stuff(j.tool).tool) h.worn(j.tool, 0.05 * part)
      if (isBoat(o)) { this.#b.proud(35); this.#b.changed('Made a boat out of a log'); return say('The last of the black wood is out. The log is hollow from one end to the other, with thin sides, and one push of your paw makes it rock.') }
      return say(this.#deep(o))
    }
    if (j.kind === 'drag' && j.to) { const x = c.x + (j.to[0] - c.x) * part, z = c.z + (j.to[1] - c.z) * part, at = freeAt([x, z], walkable(s.built)) ?? [c.x, c.z]; this.change(c, { x: at[0], z: at[1] }); Object.assign(s, { x: at[0], z: at[1] }); say(whole ? `The ${nameOf(c)} lies at the edge of the water.` : `The ${nameOf(c)} is a part of the way nearer to the water.`) }
  }
  #deep(c: Craft): string { const d = c.hollow ?? 0; return d < 0.12 ? 'There is a shallow line in the log now, as long as your arm.' : d < 0.36 ? 'The hollow in the log is as deep as your paw.' : d < 0.62 ? 'The hollow in the log goes from one end nearly to the other, and your arm goes into it up to the elbow.' : d < 0.86 ? 'The hollow in the log is so wide that you can sit in it. Its bottom is still thick.' : 'The sides of the hollow log are thin, and only some thick places are left at its ends.' }
  #kind(is: string): Kind | undefined { return this.#b.grown?.matters?.matter.byIs(is) }
  #make(k: typeof PADDLE): Kind | undefined { const m = this.#b.grown?.matters, had = m?.matter.byIs(k.is), it = had ?? m?.matter.add(k, this.#now); if (it && !had) m!.save(); return it }
  /** What he has here to move it: a paddle, a pole, or only his paws. */
  mover(c?: Craft): { by: 'paddle' | 'pole' | 'paws'; what?: string } { const have = { ...(c && this.heap(c)?.has), ...this.hands?.have() }, p = this.#kind(PADDLE.is)?.id; return p && have[p] ? { by: 'paddle', what: p } : have.pole ? { by: 'pole', what: 'pole' } : { by: 'paws' } }

  // ---- time

  #looked = -Infinity
  pulse(s: State, now: number): void {
    const j = this.#f.job, a = s.activity
    if (j && !(a.kind === 'try' && a.start === j.start) && this.hands) { this.set({ ...this.#f, job: undefined }); if (now - j.until < HOUR) this.#end(j, Math.min(1, Math.max(0, (now - j.start) / Math.max(1, j.until - j.start))), s, this.hands) }
    this.sailing.pulse(s, now)
    if (!this.#f.all.length || (now - this.#looked < HOUR / 7 && now >= this.#looked)) return
    const days = this.#looked === -Infinity ? 0 : Math.min(1, Math.max(0, now - this.#looked) / DAY); this.#looked = now
    if (s.waits) return
    for (const c of this.#f.all) {
      const his = s.afloat?.on === c.id && !s.afloat.land, soak = Math.min(1, Math.max(0, c.soak + (c.up ? -days / 5 * (rainAt(now, s) > 0.05 ? 0 : 1) : days / FULL_OF_WATER)))
      const [x, z] = his ? [s.x, s.z] : adrift(c, now)
      let o = this.change(c, { soak, x, z })
      if (his) continue
      const h = this.heap(o); if (h && Math.hypot(h.x - x, h.z - z) > 4) s.heaps = s.heaps.map(o => (o.id === h.id ? { ...o, x, z } : o)) // it went away with the pole on it
      if (o.kind === 'logs' && !o.up && o.tied && o.tied >= o.n) o = this.change(o, { hold: Math.max(0, o.hold - days * (0.02 + 0.25 * Math.max(0, wind(now, s) - 0.5))) })
      const d = o.up || o.moored || s.waits || ((!s.afloat || s.afloat.land) && this.far(o) < 6) || (s.afloat?.land && s.afloat.on === o.id && !goes(o)) ? undefined : this.sailing.blown([x, z], now, 1)
      this.change(o, { drift: d, ...(d && Math.hypot(d.vx, d.vz) > 0 && !o.left && goes(o) && { left: [x, z] as Pt }) })
    }
  }

  /** What he sees of it. */
  #lookOf(c: Craft): string {
    const n = big(COUNT[c.n]!)
    if (c.kind === 'boat') return isBoat(c) ? `The boat ${c.up ? 'lies on the shore' : 'floats high and light on the water'}. It is one long log, hollow and black on the inside.` : `${this.#deep(c)}${(c.char ?? 0) > 0.02 ? ' The wood in it is black and soft.' : ''}`
    if (isRaft(c)) return `The raft ${c.up ? 'lies on the shore' : 'lies on the water'}. ${n} logs are tied side by side.${c.hold < HOLDS_BAD ? ' The ropes hang loose between them.' : ''}${c.soak > 0.6 ? ' The wood is dark and heavy with water.' : ''}`
    if (c.n === 1) return 'The log floats on the water. It rolls a little to one side and back again.'
    return c.tied >= c.n ? 'The two logs are fast to each other. When you lean on them, water comes over them.' : c.tied ? `${n} logs float side by side, and ${COUNT[c.tied]} of them are fast to each other.` : `${n} logs float side by side. A small wave pushes them apart, and they come together again.`
  }
  look(name: string): { text: string; at: Pt } | undefined {
    const n = plain(name).replace(/^((the|a|an|my) )+/, '')
    if (!/^((floating |hollow |tied )?(logs?|raft|boat|canoe|dug ?out)( (in|on) the (water|lake|shore))?)$/.test(n)) return
    const c = this.#s.afloat && !this.#s.afloat.land ? this.byId(this.#s.afloat.on) : /raft/.test(n) ? this.near(SEES, c => c.kind === 'logs' && c.n > 1) : BOAT_WORD.test(n) || /hollow/.test(n) ? this.near(SEES, c => c.kind === 'boat') : /water|lake|floating/.test(n) || !this.hands?.have().log ? this.near(NEAR + 2) : undefined
    return c && { at: this.at(c), text: this.#lookOf(c) }
  }
  /** "The raft", "my boat": where he stands beside it. */
  where(name: string): Place | undefined {
    const n = plain(name).replace(/^((the|a|my) )+/, '')
    if (!/^(raft|boat|canoe|dug ?out|floating logs?|hollow log|log (in|on) the water)$/.test(n) || !this.#s) return
    const c = /raft/.test(n) ? this.near(400, isRaft) ?? this.near(400, c => c.kind === 'logs' && c.n > 1) : /log/.test(n) ? this.near(120, c => c.kind === 'logs' || !isBoat(c)) : this.near(400, c => c.kind === 'boat')
    const from = c && (c.left ?? this.at(c)), stand = c && from && (c.up ? freeAt(from, walkable(this.#s.built)) : landing(from, walkable(this.#s.built)) ?? freeAt(from, walkable(this.#s.built), 40)) // he goes to where he left it
    return stand && from ? { name: nameOf(c!), at: from, stand } : undefined
  }
  /** Where he wants to go, when that is a place on the water, or when he goes by raft or boat. undefined: any other place. */
  asks(target: string): string | undefined {
    const s = this.#s, on = !!s.afloat && !s.afloat.land, t = plain(target)
    if (!on && !s.afloat && !this.#f.all.length) return
    if (on && new RegExp(`^((the|my|a|on|onto|to) )*${/boat|canoe|dug/.test(t) ? '(boat|canoe|dug ?out)' : 'raft'}$`).test(t)) return `You are on the ${nameOf(this.byId(s.afloat!.on) ?? { kind: 'logs', n: 1 } as Craft)}.`
    if (!on && /^(on|onto|into|in|on to) (the |my |a )?(raft|boat|canoe|dug ?out)$/.test(t) && this.near(90, goes)) return this.sailing.voyage('out on the water')
    if (s.afloat && /^((back )?(to )?(the |my )?(main ?land|dry land|other land|land|shore|home|back))$/.test(t) && !(/home/.test(t) && s.built.some(b => b.what === 'bed' || b.what === 'bed of leaves' || b.what === 'frame'))) return this.sailing.voyage('back')
    if (!on && this.where(t)) { const p = this.where(t)!; return this.helm?.walk(p.stand, `the ${p.name}`, p.at) }
    if (/\b(old boat|stream|river|bed|house|hut|shelter|fire)\b/.test(t) || (!overWater(t) && !(on && /^(the )?(shore|land|bank|dry land|dry ground|ashore)$/.test(t)) && !(on && /^(the )?(lake|water)$/.test(t)))) return
    const by = waterNear(s.x, s.z, NEAR), runs = by && flowAt(...by)
    if (!on && (/^((to|into|by|at|near) )?(the )?(shore|bank|lake|water|pond|pool)\b/.test(t) || (/\balong\b/.test(t) && !isCraftWord(t)))) return
    if (!on && !s.afloat && !WATERS.test(t) && !isCraftWord(t) && !this.near(runs ? 5 : 12, goes)) return // the other side of what? Only beside his raft it is the lake
    return this.sailing.voyage(on && /^(the )?(shore|land|bank|dry land|dry ground|ashore)$/.test(t) ? 'ashore' : t)
  }
  /** "Gather fish" on the water, and "gather a log" when his logs float before him. */
  gather(what: string): string | undefined {
    if (/\bfish/i.test(what)) return this.fish()
    if (!LOGS.test(what.toLowerCase()) || (this.#s.afloat && !this.#s.afloat.land) || !this.hands || this.hands.have().log || !this.near(NEAR + 1.5, c => c.kind === 'logs' && !c.tied && !c.up)) return
    return this.#moor('pull', ['log'], '', 'out of the water', 'pull , log , out of the water', this.hands)
  }
  /** The raft is logs again. */
  apart(name: string): string | undefined {
    const h = this.hands, n = plain(name), c = /\braft\b/.test(n) ? this.near(NEAR + 1.5, c => c.kind === 'logs' && c.tied > 0) : LOGS.test(n) && !/\b(bench|bridge|wall)\b/.test(n) ? this.near(NEAR + 1.5, c => c.kind === 'logs' && c.tied > 0 && !isRaft(c)) : /\bold boat\b/.test(n) ? undefined : BOAT_WORD.test(n) ? this.near(NEAR + 1.5, isBoat) : undefined
    if (!h || !c || (this.#s.afloat && !this.#s.afloat.land)) return
    this.#b.face(this.at(c))
    if (c.kind === 'boat') return h.fail('tie', 'The boat is one piece of wood. There is nothing on it to open.', 0.05)
    this.loosen(c); this.unload(this.byId(c.id)!, [this.#s.x + 0.4, this.#s.z + 0.3])
    const left = this.heap(c); if (left) this.#s.heaps = this.#s.heaps.map(o => { if (o.id !== left.id) return o; const { in: _, ...rest } = o; return rest }) // the pole that lay on it
    if (c.beams) h.lay('pole', 2)
    this.drop(c); h.lay('log', c.n); h.do('tie', 0.1 * c.n, { event: `Took the ${nameOf(c)} apart` })
    return `You pull the knots open and roll the logs out of the water. ${big(COUNT[c.n]!)} logs lie beside you, dark and wet. The wet ropes broke between them.`
  }
  goOn(name: string): string | undefined {
    const n = plain(name), h = this.hands
    const on = this.#s.afloat && !this.#s.afloat.land ? this.byId(this.#s.afloat.on) : undefined
    if (h && on && /\b(raft|boat|canoe|logs?)\b/.test(n)) return this.#tieUp(on, [], h, true)
    if (!h || (this.#s.afloat && !this.#s.afloat.land) || (n && !/\b(raft|boat|canoe|logs?|dug ?out)\b/.test(n))) return
    const c = this.near(NEAR + 1.5, c => !goes(c) && (c.kind === 'boat' || c.n > 1) && (!n || (/boat|canoe|dug/.test(n) ? c.kind === 'boat' : /raft/.test(n) ? c.kind === 'logs' : true)))
    if (!c) { const r = n && this.near(NEAR + 1.5, c => isRaft(c) && c.hold < 0.9), done = n && !r && !(/\blogs?\b/.test(n) && !/hollow/.test(n)) ? this.near(NEAR + 1.5, c => goes(c) && (/raft/.test(n) ? c.kind === 'logs' : c.kind === 'boat')) : undefined; return r ? this.#tieUp(r, [], h) : done ? `The ${nameOf(done)} is whole. Nothing on it is left to do.` : undefined }
    return c.kind === 'logs' ? this.#tieUp(c, [], h) : this.#hollow((c.char ?? 0) > 0.01 ? 'scrape' : this.#s.fires.some(f => f.until > this.#now && Math.hypot(f.x - this.#s.x, f.z - this.#s.z) < NEAR + 0.6) ? 'burn' : 'scrape', ['log'], '', 'hollow', 'log hollow', h)
  }

  // ---- what he hears of it

  tell(s: State, now: number): Fact[] {
    if (s.activity.kind === 'sleep') return []
    const out: Fact[] = [], say = (key: string, text: string, weight: number, again = OFTEN) => out.push({ key: `boat ${key}`, text, weight, again }), light = isLight(now, s), have = this.hands?.have() ?? {}
    if (s.afloat && !s.afloat.land) return this.sailing.tell(s, now, say), out
    const at = waterNear(s.x, s.z, NEAR) && this.water(), bad = wind(now, s) > ROUGH
    if (s.afloat?.isle) say('island', 'There is water on all sides of this piece of land.', 0.5, SOMETIMES)
    const dead = s.afloat?.land && this.byId(s.afloat.on)
    if (dead && !goes(dead) && light && this.far(dead) < 14) say(`wood ${dead.id}`, 'A grey log lies in the water at the edge of this land. It floats, and each small wave moves it.', 0.65, SOMETIMES)
    if (at && light) {
      if (this.sailing.iced(now)) { if (this.#f.all.length) say('ice', 'Thin grey ice lies on the water, from this shore to the other one.', 0.45, SOMETIMES) } else {
        if (s.heaps.some(h => h.has.log && Math.hypot(h.x - s.x, h.z - s.z) < NEAR && waterNear(h.x, h.z, 0.9)) && !this.near(NEAR + 2)) say('end', 'A log lies here at the water. Where its end touches the water, each small wave lifts it.', 0.4)
        else { const far = this.sailing.over(s); if (far && (!this.#f.all.length || far.startsWith('Out'))) say(far.startsWith('Out') ? 'isle' : 'over', far, 0.3, OFTEN * 2) }
        if (bad && this.near(NEAR + 3, goes)) say('waves', 'High waves run over the water and break on the shore.', 0.6, 6)
      }
    }
    const c = this.near(light ? 14 : NEAR + 1, c => c !== dead || goes(c))
    if (c) {
      const beside = this.far(c) < NEAR + 2, stands = !c.up && this.sailing.iced(now), key = `${c.id} ${c.n} ${c.tied} ${Math.floor((c.hollow ?? 0) * 5)}`
      if (c.left && !c.drift) this.change(c, { left: undefined })
      if (c.kind === 'boat') {
        if (!isBoat(c)) { if (beside) say(`hollow ${key} ${(c.char ?? 0) > 0.02}`, (c.char ?? 0) > 0.02 ? 'The wood in the hollow of the log is black, and it breaks under your claw.' : (c.hollow ?? 0) < 0.03 ? 'The log beside you is whole and round on all sides.' : this.#deep(c), 0.45, SOMETIMES) } else if (c.up) say(`boat up ${c.id}`, 'Your boat lies on the shore, dry and light.', 0.42)
        else if (beside && !stands) say(`boat ${c.id}`, 'Your boat floats high on the water, and each small wave rocks it.', 0.45)
      } else if (isRaft(c)) {
        if (beside && c.hold < HOLDS_BAD) say(`loose ${c.id} ${Math.floor(c.hold * 6)}`, c.hold < PARTS * 1.6 ? 'The ropes of the raft are almost through. Between the logs there are gaps as wide as your paw.' : 'A rope on the raft hangs loose, and the logs under it move apart and together.', 0.6, 36)
        if (beside && spare(c, 0) < 1) say(`deep ${c.id}`, 'The logs of the raft are dark and full of water. They lie so deep that small waves run over them.', 0.55, SOMETIMES)
        if (beside && !stands && (c.up || (c.hold >= HOLDS_BAD && spare(c, 0) >= 0))) say(`raft ${c.id}`, c.up ? 'Your raft lies on the shore, and the wood gets dry.' : 'Your raft lies on the water like a floor, and it carries your weight.', 0.42)
      } else if (beside && !stands) say(`logs ${key}`, c.n === 1 ? 'Your log floats on the water. It does not sink, and it rolls when a wave comes.' : this.#lookOf(c), 0.45, SOMETIMES)
      if (beside && !c.up && !c.moored && !stands && goes(c)) say(`free ${c.id}`, `Nothing holds the ${nameOf(c)} at the shore. It moves a little with each wave.`, 0.44, SOMETIMES)
      if (beside && c.moored && !c.up) say(`fast ${c.id}`, `The rope holds the ${nameOf(c)} at the shore.`, 0.3)
    }
    for (const o of this.#f.all) if (o.left && goes(o) && this.far(o) > 5) {
      if (Math.hypot(o.left[0] - s.x, o.left[1] - s.z) < 7) { const sees = light && this.far(o) < SEES * 1.6; say(`gone ${o.id} ${Math.round(o.left[0])}`, sees ? `Your ${nameOf(o)} is not where you left it. It lies on the water some way off.` : `Your ${nameOf(o)} is not at the shore where you left it.`, 0.7, SOMETIMES) }
    }
    return out
  }
  told(keys: readonly string[]): void { for (const k of keys) { const id = /^boat gone (\S+)/.exec(k)?.[1], c = id && this.byId(id); if (c && Math.hypot(this.at(c)[0] - this.#s.x, this.at(c)[1] - this.#s.z) < SEES * 1.6) this.change(c, { left: undefined }) } }

  // ---- the window and the file

  shows(): BoatShown {
    const s = this.#s, all = this.#f.all.map(c => { const h = this.heap(c), on = s?.afloat?.on === c.id && !s.afloat.land; return { id: c.id, kind: c.kind, n: c.n, tied: c.tied, x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100, turn: Math.round(c.turn * 100) / 100, sink: Math.round((c.up ? 0 : deckOf(c, s ? this.load(c) - (on ? 0 : 8) : 0)) * 200) / 200, ...(c.up && { up: true as const }), ...(c.moored && { moored: true as const }), ...(c.beams && { beams: true as const }), ...(c.tied >= c.n && c.hold < HOLDS_BAD && { loose: true as const }), ...(c.kind === 'boat' && { hollow: Math.round((c.hollow ?? 0) * 20) / 20, ...((c.char ?? 0) > 0.02 && { char: true as const }) }), ...(c.drift && !on && { drift: c.drift }), ...(h && { has: Object.fromEntries(Object.entries(h.has).map(([k, b]) => [k, b.n])) }) } }), key = JSON.stringify(all)
    if (key !== this.#shown.key) this.#shown = { key, all }
    return this.#shown
  }
  /** No time for his body, but his act goes on to its end, and the job with it: the same as in stone.ts. */
  held(by: number): void { const j = this.#f.job, a = this.#s.activity, late = j && a.kind === 'try' && a.start === j.start ? Math.max(0, this.#now - j.until) : 0, on = <T extends { from: number; until: number }>(d: T): T => ({ ...d, from: d.from + by, until: d.until + by }); if (by > 0) { this.#looked += by; this.set({ ...this.#f, ...(j && late && { job: { ...j, start: j.start + late, until: j.until + late } }), all: this.#f.all.map(c => (c.drift ? { ...c, drift: on(c.drift) } : c)) }) } }
  wentBack(now: number, by: number): void { this.set(setBack(this.#f, now, by)); this.#looked = -Infinity }
  close(): void {}

  /** What the file of his life says while he is on the water or on an island: he stands on dry land, and what lies on the raft lies there with him. */
  plain(s: State): State {
    const { afloat: at } = s
    if (!at) return s
    const [x, z] = at.shore, load = this.byId(at.on)?.load, a = s.activity
    return { ...s, x, z, activity: a.kind === 'sleep' ? { kind: 'sleep', start: a.start, until: a.until, bed: false } : { kind: 'idle' }, heaps: load ? s.heaps.map(h => { if (h.id !== load) return h; const { in: _, ...o } = h; return { ...o, x, z } }) : s.heaps, afloat: { ...at, file: { x: s.x, z: s.z, heading: s.heading, activity: a, at: s.body.at } } }
  }
  /** At a start. He is on the water only if nobody else wrote this file since then, and what carries him is still there. Else he stands on the shore, and it lies beside him. */
  opens(s: State): State {
    const { afloat: at, ...rest } = s, f = at?.file, c = typeof at?.on === 'string' ? this.byId(at.on) : undefined
    if (at && f && c && Array.isArray(at.shore) && [f.x, f.z, f.heading, f.at, ...at.shore].every(isNumber) && f.at === s.body.at && Math.hypot(s.x - at.shore[0], s.z - at.shore[1]) < 0.01 && (at.land ? !!freeAt([f.x, f.z], walkable(s.built), 3) : floatsAt(f.x, f.z))) {
      const { file: _, ...a } = at
      return { ...rest, x: f.x, z: f.z, heading: f.heading, activity: f.activity as Activity, heaps: c.load && !at.land ? s.heaps.map(h => (h.id === c.load ? { ...h, x: f.x, z: f.z, in: c.id } : h)) : s.heaps, afloat: a }
    }
    // Another program was here in between: he stands on the shore from which he set out, and so it lies there too.
    for (const c of this.#f.all) if (c.from) this.beside(c, c.from)
    return rest
  }
  /** It lies on the water beside this place, or on the ground there. */
  beside(c: Craft, at: Pt) { const w = this.water(at, 5), spot = freeAt([at[0] + 1, at[1] + 0.6], undefined, 6) ?? at, no = { drift: undefined, left: undefined, load: undefined, from: undefined }; this.change(c, w ? { ...no, x: w[0], z: w[1], up: undefined, turn: Math.atan2(at[0] - w[0], at[1] - w[1]) } : { ...no, x: spot[0], z: spot[1], up: true }) }
}
