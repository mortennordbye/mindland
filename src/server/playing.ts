import { BIRDS, birdAt, hogAt, stayOf } from '../shared/animals.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { list, namesIn, parse, groupIn, plainOf, stuff, stuffIn, STUFF, type Action, type Have, type Skill } from '../shared/craft.ts'
import { ground, height, treesNear, water as levelAt, waterNear, WATER, type Pt } from '../shared/land.ts'
import { distanceTo, exposure, hash, type Heap } from '../shared/made.ts'
import { amountAt, sourcesNear, take } from '../shared/nature.ts'
import { across, blownDown, breaks, canGet, drifting, echoes, endOf, filledBy, FILLS, floating, floats, flowAt, flying, freshPlay, highOf, HOLE_STAYS, light, openWater, POOL, rise, rolling, rolls, runsOver, shaky, sinking, skipping, smallFish, softGround, TALL, TIGHT, tight, TRAIL_STAYS, drop, weighs, whereIs, WIDEST, windWay, type Dam, type Going, type Play, type Spot, type Tower } from '../shared/play.ts'
import { wind } from '../shared/seasons.ts'
import { didFail, FAILED, type Item, type Then } from '../shared/state.ts'
import { NO_STRENGTH, tooWeak } from './death.ts'
import type { Body } from './making.ts'
import { goes, howFar, runsOn, sideOf } from './sights.ts'
import { called } from '../shared/names.ts'
import { wishesFire } from './fires.ts'
import type { Try } from './trying.ts'

const REACH = 1.5
/** From the paw: ms until a thing leaves it, and until what he lays down is on the water. */
const LETS_GO = 1150, LAYS = 1300
const BESIDE = /\b(beside|by|near|next to|around|round|behind|under|away from)\b/ // it only says where he is
const MOST_GOING = 10, MOST_LOST = 12, MOST_TOWERS = 6, MOST_DAMS = 5, MOST_HOLES = 4, MOST_TRAILS = 4, MOST_CONES = 4
const DEEP = 0.45 // metres of water: what lies lower he does not see, and nobody gets it again
const SEES = 14 // metres from which he sees where a small thing comes to rest
const HIGHEST = 1.1 // metres: higher his paws do not lay a stone
const STONES = 900 // ms between two stones
/** What each word for an act means here. */
const WORDS: [Kind, RegExp][] = [['throw', /^(throw|toss|hurl|fling|lob|cast|chuck|skip|skim|bounce)$/], ['float', /^(float|sail|launch|swim)$/], ['roll', /^(roll|tumble)$/], ['blow', /^(blow|whistle|puff)$/], ['stack', /^(stack|pile|heap|balance|raise)$/]]
type Kind = 'throw' | 'float' | 'roll' | 'blow' | 'stack'
/** The same words when it is no play: what they meant before. */
export const NO_PLAY: Partial<Record<Action, Action>> = { throw: 'hit', float: 'spread', roll: 'spread', blow: 'burn' }
/** "To hold water" alone is a bowl, and "to stop the water" a roof. So it must be a dam by name, the water held back, or something about a stream. */
const DAM = /\bdams?\b|\bhold(s|ing)? back (the |some )?(water|stream|river)\b|\bhold(s|ing)? (the |some )?water back\b|\b(hold|stop|block|close)(s|ing)? (the )?(stream|river)\b/, ACROSS = /\b(across|in|into) the (stream|river)\b/
const HIGH = /\b(balanc\w*|on top of|one on|on each other|on one another|how (high|many|tall|far up)|high(er|est)?|tall(er|est)?|until|see (if|how|what)|stand|fall|falls)\b/
const WET = /\b(water|stream|river|lake|pool|pond)\b/
const TIMES = ['', 'once', 'two times', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times', 'ten times']
const MANY = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen']
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const far = (a: number, b: number) => Math.hypot(a, b)
/** What this file needs from the one that keeps his goods. */
export type Goods = { have(): Have; use(what: Have): void; old(what: string): number; skill(k: Skill): number; practised(k: Skill, what?: string, much?: number): void; cone(tree: { x: number; z: number }): boolean; coned(tree: { x: number; z: number }): void }
type Thing = { what: string; n: number; item?: Item }
type Part = Pick<Going, 'how' | 'path' | 'step' | 'end' | 'rings'>

/** Trying for its own sake: throwing, floating, rolling, stones on each other, a dam, a sound. What moves is in src/shared/play.ts. */
export class Playing {
  #b: Body
  #g: Goods
  #ticked = 0
  constructor(body: Body, goods: Goods) { this.#b = body; this.#g = goods }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  get #p(): Play { return (this.#s.play ??= freshPlay()) }
  #set(more: Partial<Play>) { this.#s.play = { ...this.#p, ...more } }
  #near(p: { x: number; z: number }) { return far(p.x - this.#s.x, p.z - this.#s.z) }
  #luck(salt: string) { return (hash(`${Math.floor(this.#now)} ${salt}`) % 10_000) / 10_000 }
  #news(text: string) { const s = this.#s; s.news = [...s.news, text].slice(-6) }
  get #awake() { return this.#s.activity.kind !== 'sleep' }

  // ---- what he does

  /** Is it play? undefined: no, and the rest of trying.ts looks at it. */
  attempt(t: Try): string | undefined {
    const idea = (t.idea ?? '').toLowerCase(), at = [t.on, t.where].filter(Boolean).join(' ').toLowerCase(), said = t.action.toLowerCase().trim().split(/\s+/)[0]!, word = said === 'use' && t.things.length === 1 && /\bwhistle\b/i.test(t.things[0]!) && !at && (!idea || (/\b(blow\w*|notes?|sounds?|sing|call|play|music|tones?|tune|loud)\b/.test(idea) && !/\b(hang|give|carve|cut|holes?|dig|look|tie|put)\b/.test(idea))) ? 'blow' : said, act = WORDS.find(([, r]) => r.test(word))?.[0], words = `${at} ${idea}`
    const dam = (DAM.test(words) || (act === 'stack' && ACROSS.test(words))) && !/\b(bridge|trap|net|fish|wash|drink|boat|raft|cross|bowl|basin|pots?|cups?|other (side|bank)|(go|get|walk) over|walk|float\w*|swim\w*|skip\w*|throw|splash)\b/.test(words) && act !== 'throw' && act !== 'float' && act !== 'roll' && act !== 'blow'
    if (/^(dig|scoop|hollow|open)$/.test(word) && !t.things.some(o => /\b(logs?|poles?|posts?)\b/i.test(o)) && !/\b(corner|home|stands?|upright)\b/.test(words) && /\b(holes?|pits?|wells?|water)\b/.test(words) && !/\b(posts?|poles?|latrine|toilet|privy|plant\w*|seeds?|garden|fire|trap|store|keep|hide|fish|roots?|grubs?|worms?|clay|channel|house|shelter)\b/.test(words) && !tooWeak(this.#s, 'dig') && !this.#b.heavy()) {
      const at = this.#wetSpot()
      if (at) { this.#do('dig', 0.3 * HOUR, 'Dug a hole near the water'); return `Your paws go down, deeper and deeper, and the earth gets dark.${this.#fills(at)}` }
    }
    const stands = /^(hit|push|knock|kick|pull|shake|topple|tip|break|destroy|smash|take)$/.test(word) && this.#named(t.things.join(' ').trim() && (t.things.some(o => stuffIn(o)) || !/^(hit|knock|kick|topple|break|destroy|smash)$/.test(word)) ? t.things.filter(o => !/\b(from|of|off) (the|my) /.test(o)).join(' ') : BESIDE.test(at) ? '' : at || t.things.join(' ')) // "push a stone on the tower" is no push at the tower
    if (stands) return tooWeak(this.#s, 'dig') ? NO_STRENGTH : this.apart(stands)
    if (!act && !dam) return
    if ((act === 'throw' || act === 'roll') && this.atFire(at || idea)) return // wood for the fire, or a fish over it
    const all = this.#things(t, act === 'float' || act === 'stack' || dam)
    if (!all) return
    const weak = tooWeak(this.#s, 'hit')
    if (dam) return weak ? NO_STRENGTH : this.#dam(all, word)
    if (act === 'stack') return this.#stack(all, idea, at)
    if (act === 'blow') return this.#blow(all, idea, at, t.things.some(o => /\bwhistle\b/i.test(o)))
    if (!all.length) return 'Your paw is empty, and it only moves the air.'
    if (this.#b.heavy()) return `Your paws are full. You hold the ${this.#b.heavy()}.`
    if (weak) return NO_STRENGTH
    if (act === 'float') return this.float(all, words)
    if (act === 'roll') return namesIn(idea).some(o => o.first) ? undefined : this.#roll(all[0]!) // clay rolled to a pot is work
    if (wishesFire(idea, 'hit') || /\b(break|breaks|crack|sharp|edge|split|smash|spark|knife|blade)\b/.test(idea)) return
    return this.#throw(all[0]!, words, /^(skip|skim|bounce)$/.test(word) || /\b(skip|skim|jump|bounce|hop)\w*\b/.test(idea))
  }

  /** Do his words name a fire that burns near him? */
  atFire(words: string) { return /\b(fire|flames?|hearth|campfire)\b/.test(words) && !BESIDE.test(words) && !/\b(not|away)\b/.test(words) && this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2) }
  /** The tower or the dam that he speaks of, when it is near. */
  #named(text: string, reach = 2.4): Tower | Dam | undefined {
    const n = text.toLowerCase(), by = <T extends { x: number; z: number }>(all: T[]) => all.filter(o => this.#near(o) < reach).sort((a, b) => this.#near(a) - this.#near(b))[0]
    return /\b(tower|cairn)\b/.test(n) ? by(this.#p.towers.filter(t => !t.fell)) : /\bdam\b/.test(n) ? by(this.#p.dams.filter(d => !d.broke)) : undefined
  }
  find(name: string) { return this.#named(name) }
  /** He takes it down with his own paws, and all of it is his again. */
  apart(o: Tower | Dam): string {
    const now = this.#now
    this.#b.face([o.x, o.z])
    if ('of' in o) {
      this.#set({ towers: this.#p.towers.map(t => (t.id === o.id ? { ...t, fell: Math.round(now), why: 'paw' as const, at: t.at || now } : t)) }); this.#do('hit', 3000, 'Pushed his tower of stones over')
      return 'You push it. The tower leans, and the stones fall and roll on the ground.'
    }
    this.#set({ dams: this.#p.dams.map(d => (d.id === o.id ? { ...d, broke: Math.round(now), saw: true as const } : d)) }); this.#lay(o.has, this.#s.x, this.#s.z, 0, 1, true); this.#do('hit', 0.2 * HOUR, 'Took his dam apart')
    return 'You pull it apart, piece by piece. The water comes through and runs as before. What you took out lies beside you, wet.'
  }
  look(name: string): { text: string; at: Pt } | undefined {
    const o = this.#named(name, SEES)
    if (!o) return
    return { at: [o.x, o.z], text: 'of' in o ? `${big(MANY[o.of.length] ?? 'many')} stones stand on each other${this.#near(o) < 2.4 ? ', and nothing holds them but their own weight' : ''}.` : `It is made of ${list(Object.keys(o.has).map(k => plainOf(k)))}. ${o.at ? 'The water stands high behind it.' : 'It does not reach the other bank yet.'}` }
  }

  /** What he means, from his paws, from beside him and of the things that he found. undefined: something of it is not here. */
  #things(t: Try, many: boolean): Thing[] | undefined {
    const s = this.#s, have = this.#g.have(), out: Thing[] = [], held = s.items.find(i => i.id === s.holding)
    for (const name of t.things) {
      const n = name.toLowerCase().trim(), only = n.replace(/^(the|my|an?|one|\d+) /, ''), here = s.items.filter(i => !out.some(o => o.item === i) && (s.holding === i.id || this.#near(i) < REACH)), item = here.find(i => only === i.name || (!parse(n) && n.endsWith(i.name))) ?? called(here, only, i => (s.holding === i.id ? 0 : this.#near(i)))
      if (item) { out.push({ what: item.name, n: 1, item }); continue }
      if (/^(paws?|hands?|mouth|breath)$/.test(only)) continue
      const p = parse(name) ?? groupIn(name, k => have[k])
      const left = p ? (have[p.what] ?? 0) - out.reduce((m, o) => m + (!o.item && o.what === p.what ? o.n : 0), 0) : 0
      if (p && have[p.what] && left < 1) continue // he named all that he has of it already
      if (!p || !have[p.what]) { if (/\b(boat|ship|raft)\b/.test(n) && have.bark) { out.push({ what: 'bark', n: 1 }); continue } return }
      out.push({ what: p.what, n: Math.min(left, p.n || (many && /s$/.test(only) ? 60 : 1)) })
    }
    if (!out.length && held) out.push({ what: held.name, n: 1, item: held })
    return out
  }
  #name(o: Thing) { return o.item ? o.item.name : o.n > 1 ? plainOf(o.what) : stuff(o.what).one }
  #do(act: Action, ms: number, event: string, skill?: Skill, much = 0.03, hurt = 0) {
    const now = this.#now, then: Then = { event, ...(skill && { skill, much }), ...(hurt && { hurt }) }
    this.#b.start({ kind: 'try', act, then, start: now, until: now + Math.max(4000, ms) })
  }
  #no(act: Action, says: string) { this.#do(act, 0, FAILED); return says }

  /** What came of it. What never came before is worth the most, then what went another way than the last time, and the tenth equal one is worth little. fact: what he knows now. */
  #joy(kind: string, how: string, fact = '') {
    const p = this.#p, s = this.#s, b = this.#b, key = `play ${kind}: ${how}`, last = p.last[kind], fresh = !(key in s.known), other = !fresh && last?.how !== how, times = last?.how === how ? last.times + 1 : 1
    if (fresh) { b.proud(6); b.touch(3) } else if (other) { b.proud(2); b.touch(1) }
    b.enjoy(key, fresh || b.grown?.drives ? 20 : other ? 11 : Math.max(1, 8 - 2 * times)) // his drive counts by itself how often it was the same
    this.#set({ last: { ...p.last, [kind]: { how, times } } })
    if (fresh && fact) b.changed(`Found out that ${fact}`)
  }

  /** It leaves his paws. An item is where it comes to rest from now on, and the windows show it on its way. */
  #away(o: Thing, parts: Part[], after: number, has?: Have) {
    const s = this.#s, id = `g${++s.made}`, old = o.item ? 0 : this.#g.old(o.what), list_: Going[] = []
    let at = this.#now + after
    parts.forEach((p, i) => { const g: Going = { id: `${id}.${i}`, how: p.how, what: has ? 'boat' : o.item ? o.item.id : o.what, n: o.n, at: Math.round(at), step: Math.round(p.step), path: p.path, end: p.end, ...(p.rings?.length && { rings: p.rings }), ...(i < parts.length - 1 && { on: true as const }), ...(o.item && { item: o.item.id }), ...(old && { old }), ...(has && { has }) }; list_.push(g); at = endOf(g) })
    if (o.item) { const [x, z] = list_.at(-1)!.path.at(-1)!; s.items = s.items.map(i => { if (i !== o.item) return i; const { on: _, slot: __, ...rest } = i; return { ...rest, x, z, mine: true as const } }); if (s.holding === o.item.id) s.holding = null } else this.#g.use(has ?? { [o.what]: o.n })
    const all = [...this.#p.going, ...list_], over = all.slice(0, -MOST_GOING * 2)
    this.#set({ going: all.slice(-MOST_GOING * 2) })
    for (const g of over) if (!g.on) this.#rests(g) // too much is on its way: the first ones come to rest now
    return list_
  }

  /** On the water from here: with the stream, or down to the ground of it. */
  #onWater(o: Thing, from: Pt, i = 0, boat = false): Part {
    return boat || floats(o.what, o.item?.id) ? { how: 'floats', ...floating(boat ? 'boat' : o.what, from, hash(`${Math.floor(this.#now)} ${i} ${o.what}`), this.#p.dams, this.#now, o.item?.id) } : { how: 'sinks', ...sinking(from) }
  }

  /** He lays it on the water. */
  float(all: Thing[], words = ''): string {
    const s = this.#s, water = waterNear(s.x, s.z, REACH)
    if (!all.length) return 'You have nothing here that you could lay on the water.'
    if (!water) return this.#no('float', 'There is no water within reach.')
    this.#b.face(water)
    const d = far(water[0] - s.x, water[1] - s.z), from = (i: number): Pt => { const a = Math.atan2(water[0] - s.x, water[1] - s.z) + 0.25 * i * (i % 2 ? 1 : -1); for (const m of [0.55, 0.35, 0.15]) { const p: Pt = [s.x + Math.sin(a) * (d + m), s.z + Math.cos(a) * (d + m)]; if (ground(...p) < WATER - 0.05) return p } return water }
    const bark = all.find(o => o.what === 'bark'), more = all.filter(o => !o.item && ['leaves', 'fern', 'reed', 'grass', 'stick', 'vine', 'resin', 'clay'].includes(o.what))
    if (bark && more.length && /\b(boat|ship|raft|sail)\b/.test(words)) {
      const has: Have = { bark: 1, ...Object.fromEntries(more.map(o => [o.what, 1])) }, [g] = this.#away({ what: 'bark', n: 1 }, [this.#onWater({ what: 'bark', n: 1 }, from(0), 0, true)], LAYS, has)
      this.#do('float', LAYS + 3000, 'Let a small boat of bark go with the water', 'crafting', 0.05)
      this.#joy('boat', g!.end, 'a small boat of bark goes further with the water than a leaf')
      return `The bark lies on the water, with the ${list(more.map(o => this.#name({ ...o, n: 1 })))} on it. It stands well, and the water does not come in. ${this.#goes(g!)}`
    }
    // Three of a kind go each by itself. More of them lie together.
    const parts = all.slice(0, 4).flatMap(o => { const k = o.item ? 1 : Math.min(3, o.n); return Array.from({ length: k }, (_, i): Thing => ({ ...o, n: Math.floor(o.n / k) + (i < o.n % k ? 1 : 0) })) }).slice(0, 5)
    const gone = parts.map((o, i) => ({ o, g: this.#away(o, [this.#onWater(o, from(i), i)], LAYS + 500 * i)[0]! })), swim = gone.filter(x => x.g.how === 'floats'), down = gone.filter(x => x.g.how === 'sinks'), kinds = (l: typeof gone) => [...new Set(l.map(x => this.#name(all.find(o => o.what === x.o.what)!)))], s_ = (l: typeof gone) => kinds(l).length > 1 || (l.length > 1)
    const says: string[] = [], what = (l: typeof gone) => list([...new Set(l.map(x => { const o = all.find(o => o.what === x.o.what)!; return !o.item && o.n > 1 ? plainOf(o.what) : this.#a(this.#name(o)) }))])
    if (swim.length) says.push(`The ${list(kinds(swim))} ${s_(swim) ? 'lie' : 'lies'} on the water.`, this.#goes(swim[0]!.g, s_(swim)))
    if (swim.length > 1 && kinds(swim).length > 1 && swim[0]!.g.path.length > 6) { const on = swim.map(x => { const [a, b] = [x.g.path[0]!, x.g.path[Math.min(6, x.g.path.length - 1)]!]; return { x, d: far(b[0] - a[0], b[1] - a[1]) } }).sort((a, b) => b.d - a.d), first = this.#name({ ...on[0]!.x.o, n: 1 }), other = this.#name({ ...on.at(-1)!.x.o, n: 1 }); if (first !== other) says.push(`The ${first} is soon in front of the ${other}.`) }
    if (down.length) says.push(this.#sank(kinds(down), s_(down), down[0]!.g))
    const first = gone[0]!
    this.#do('float', LAYS + 3000, `${swim.length ? 'Let' : 'Put'} ${what(swim.length ? swim : down)} ${swim.length ? 'go with the water' : 'into the water'}`)
    this.#joy('float', `${first.g.item ?? first.o.what} ${first.g.end}`, `${this.#a(this.#name({ ...first.o, n: 1 }))} ${first.g.how === 'floats' ? 'stays on the water' : 'goes down in the water'}`)
    return says.join(' ')
  }
  /** Where the water takes it. */
  #goes(g: Going, many = false): string {
    const [x, z] = g.path[Math.min(5, g.path.length - 1)]!, them = many ? 'them' : 'it'
    return flowAt(g.path[0]![0], g.path[0]![1]) ? `The stream takes ${them} along, ${sideOf(this.#s, x, z)}, and ${many ? 'they turn' : 'it turns'} slowly round.` : `The water stands still here. ${many ? 'They hardly move' : 'It hardly moves'}.`
  }
  #sank(names: string[], many: boolean, g: Going) { const [x, z] = g.path.at(-1)!, deep = !g.item && levelAt(x, z) - ground(x, z) > DEEP; return `The ${list(names)} ${many ? 'go' : 'goes'} down at once. ${deep ? `The water is dark there, and you do not see ${many ? 'them' : 'it'} any more.` : `You see ${many ? 'them' : 'it'} on the ground under the water.`}` }

  #throw(o: Thing, words: string, skip: boolean): string {
    const s = this.#s, now = this.#now, id = o.item?.id, name = this.#name({ ...o, n: 1 }), kg = weighs(o.what, id), skill = this.#g.skill('throwing'), luck = this.#luck('throw')
    o = { ...o, n: 1 }
    if (kg >= 4) { return this.#no('throw', `The ${name} is too heavy to fly. You lift one end, and it falls down where it was.`) }
    const paw = (way: number): Spot => [s.x + Math.sin(way) * 0.35, s.z + Math.cos(way) * 0.35, height(s.x, s.z) + 0.85], ahead = (way: number, d: number): Pt => [s.x + Math.sin(way) * d, s.z + Math.cos(way) * d]
    const reach = Math.min(16, (3.5 + 9 / (0.7 + kg)) * (0.7 + 0.45 * skill + 0.25 * luck)), free = (way: number, d: number) => { while (d > 1 && s.built.some(b => !b.held && distanceTo(b, ...ahead(way, d)) < 0.4)) d -= 0.4; return d } // what he built stays whole
    const start = (way: number, ms = 0) => { this.#b.face(ahead(way, 1)); return ms }
    // The wind has a leaf and a feather. How strong he throws does not matter.
    if (light(o.what, id)) {
      const blows = wind(now, s) * exposure(s.built, s.x, s.z).wind, way = blows < 0.12 ? s.heading : windWay(now), way_ = drifting(paw(way), blows, way, hash(`${now} drift`)), parts: Part[] = [{ how: 'drifts', ...way_ }]
      start(way)
      if (way_.end === 'water') parts.push(this.#onWater(o, [way_.path.at(-1)![0], way_.path.at(-1)![1]]))
      const g = this.#away(o, parts, LETS_GO), [x, z] = way_.path.at(-1)!, d = far(x - s.x, z - s.z)
      this.#do('throw', LETS_GO + way_.path.length * way_.step, `Threw ${this.#a(name)} into the air`)
      this.#joy('wind', d < 1.5 ? 'down' : d < 6 ? 'some steps' : 'far', d < 1.5 ? '' : `the wind carries ${this.#a(name)}`)
      return d < 1.5 ? `The ${name} swings from side to side and comes down at your feet. The air stands still.` : `The wind takes the ${name}. It goes up, turns round, and comes down ${howFar(d)}, ${sideOf(s, x, z)}${g.length > 1 ? ', on the water' : way_.end === 'tree' ? ', at a tree' : ''}.`
    }
    // At what hangs in a tree.
    if (/\b(fruits?|nuts?|cones?|trees?|branch|branches|hang\w*)\b/.test(words) && !WET.test(words)) { const says = this.#atTree(o, name, words, reach, paw, skill); if (says) return says }
    // Over the water: a flat one jumps.
    const water = WET.test(words) || skip ? this.#waterWay(reach, skip || o.what === 'flat stone' || id === 'stone') : undefined
    if ((WET.test(words) || skip) && !water) return this.#no('throw', 'There is no water so near that your throw comes to it.')
    if (water && (o.what === 'flat stone' || id === 'stone')) {
      const calm = 1 - 0.6 * wind(now, s) - (flowAt(...ahead(water.way, water.d + 1)) ? 0.12 : 0), good = Math.max(0, Math.round((0.16 + 0.55 * skill + 0.5 * this.#luck('skip')) * calm * 7 - 1.6)), way = skipping(paw(water.way), water.way, good), last = way.path.at(-1)!, g = [{ how: 'flies' as const, ...way }], best = this.#p.last['skip best']?.times ?? 0
      start(water.way)
      const parts: Part[] = [...g, ...(way.end === 'water' ? [{ how: 'sinks' as const, ...sinking([last[0], last[1]]) }] : [])]
      this.#away(o, parts, LETS_GO)
      this.#do('throw', LETS_GO + way.path.length * way.step + 1200, way.times ? `Threw ${this.#a(name)}, and it jumped over the water ${TIMES[Math.min(10, way.times)]}` : `Threw ${this.#a(name)} into the water`, 'throwing', 0.05)
      this.#joy('skip', String(way.times), way.times && !Object.keys(s.known).some(k => /^play skip: [1-9]/.test(k)) ? `${this.#a(name)} can jump over the water` : '')
      if (way.times > best) { if (best) this.#b.proud(6); this.#set({ last: { ...this.#p.last, 'skip best': { how: 'best', times: way.times } } }) }
      return way.times ? `The ${name} touches the water and jumps up again, ${TIMES[Math.min(10, way.times)]}. ${way.end === 'water' ? 'Then it goes down.' : 'Then it lies on the other bank.'}${best && way.times > best ? ' It never jumped so often before.' : ''}` : `The ${name} goes into the water with its edge first and is gone.${way.end === 'water' ? ' Rings go out from there.' : ''}`
    }
    const way = water?.way ?? s.heading, d = water ? Math.min(reach, water.d + 0.8 + luck) : free(way, reach), arc = flying(paw(way), ahead(way, d)), end = arc.path.at(-1)!, at: Pt = [end[0], end[1]], parts: Part[] = [{ how: 'flies', ...arc, ...(arc.end === 'water' && { rings: [arc.path.length - 1] }) }]
    start(way)
    let says = '', how = arc.end as string
    if (arc.end === 'water') {
      const next = this.#onWater(o, at); parts.push(next)
      says = next.how === 'floats' ? `The ${name} falls into the water, goes under and comes up again. ${flowAt(...at) ? 'The stream takes it along.' : 'It lies there and hardly moves.'}` : `The ${name} falls into the water with a deep sound. Rings go out from there, wider and wider.`
      how = next.how === 'floats' ? 'water, floats' : 'water'
    } else if (arc.end === 'tree') says = `The ${name} knocks on a tree and falls down in front of it.`
    else {
      const on = rolls(o.what, id) ? rolling(o.what, at, way, 1.4, (x, z) => s.built.some(b => !b.held && distanceTo(b, x, z) < 0.15)) : undefined, last = on?.path.at(-1), more = last ? far(last[0] - at[0], last[1] - at[1]) : 0
      if (on && more > 0.4) { parts.push({ how: 'rolls', ...on, ...(on.end === 'water' && { rings: [on.path.length - 1] }) }); if (on.end === 'water') parts.push(this.#onWater(o, [last![0], last![1]])) }
      says = `The ${name} flies in a high arc and comes down ${howFar(far(at[0] - s.x, at[1] - s.z))}, ${sideOf(s, ...at)}.${more > 4 ? ` It goes on down the slope${on!.end === 'water' ? ' and into the water' : ''}.` : ''}`
      how = more > 4 ? 'on down the slope' : far(at[0] - s.x, at[1] - s.z) > 11 ? 'far' : 'ground'
    }
    const bird = arc.end !== 'tree' && BIRDS.findIndex((_, i) => { const b = birdAt(s, i, now); return b?.perch && far(b.x - at[0], b.z - at[1]) < 3.5 })
    if (typeof bird === 'number' && bird >= 0) { s.wild.flushed = { ...s.wild.flushed, [bird]: [stayOf(bird, now), Math.round(now + LETS_GO + arc.path.length * arc.step)] }; says += ` The ${BIRDS[bird]} that sat there flies up.` }
    this.#away(o, parts, LETS_GO)
    this.#do('throw', LETS_GO + arc.path.length * arc.step + 1500, `Threw ${this.#a(name)}${arc.end === 'water' ? ' into the water' : ''}`, 'throwing')
    this.#joy('throw', how)
    return says
  }
  #a(name: string) { return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}` }
  /** To the nearest water, or where the most of it lies in one line. */
  #waterWay(reach: number, long: boolean): { way: number; d: number } | undefined {
    const s = this.#s, all: { way: number; d: number; open: number }[] = []
    for (let i = 0; i < 48; i++) { const way = s.heading + (i / 48) * 2 * Math.PI; for (let d = 0.6; d < reach; d += 0.3) if (ground(s.x + Math.sin(way) * d, s.z + Math.cos(way) * d) < levelAt(s.x + Math.sin(way) * d, s.z + Math.cos(way) * d) - 0.05) { all.push({ way, d, open: long ? openWater(s.x + Math.sin(way) * d, s.z + Math.cos(way) * d, way) : 0 }); break } }
    return all.sort((a, b) => (long ? Math.min(b.open, 12) - Math.min(a.open, 12) + (a.d - b.d) * 1.5 : a.d - b.d))[0]
  }
  #atTree(o: Thing, name: string, words: string, reach: number, paw: (way: number) => Spot, skill: number): string | undefined {
    const s = this.#s, now = this.#now, trees = treesNear(s.x, s.z, Math.min(7, reach)).filter(t => far(t.x - s.x, t.z - s.z) < Math.min(7, reach)).sort((a, b) => far(a.x - s.x, a.z - s.z) - far(b.x - s.x, b.z - s.z)), cone = /\bcones?\b/.test(words), tree = (cone ? trees.find(t => t.model === 'pine' && this.#g.cone(t)) ?? trees.find(t => t.model === 'pine') : trees.find(t => t.model !== 'pine' && sourcesNear([t.x, t.z], 3.5).some(q => q.what === 'fruit' || q.what === 'nuts'))) ?? trees[0]
    if (!tree) return
    const src = tree.model === 'pine' ? undefined : sourcesNear([tree.x, tree.z], 3.5).filter(q => (q.what === 'fruit' || q.what === 'nuts') && amountAt(q, s.taken, now, s) > 0)[0], cones = s.items.filter(i => /^cone\d+$/.test(i.id)).length
    const hangs = src ? src.what : tree.model === 'pine' && cones < MOST_CONES && this.#g.cone(tree) ? 'cone' : '', a = Math.atan2(s.x - tree.x, s.z - tree.z), spot: Pt = src ? src.at : [tree.x + Math.sin(a) * (tree.trunk + 0.5), tree.z + Math.cos(a) * (tree.trunk + 0.5)], up = Math.max(ground(...spot), WATER) + 2.3, way = Math.atan2(spot[0] - s.x, spot[1] - s.z), hit = !!hangs && this.#luck('hit') < 0.34 + 0.55 * skill
    if (this.#near({ x: spot[0], z: spot[1] }) < 0.4) return
    this.#b.face(spot)
    const to: Pt = hit || !hangs ? spot : [spot[0] + Math.sin(way + 0.5) * 0.7, spot[1] + Math.cos(way + 0.5) * 0.7], arc = flying(paw(way), to, up), down = drop(arc.path, 'ground'), wet = down.end === 'water', last = down.path.at(-1)!
    this.#away(o, [{ how: 'flies', path: down.path, step: down.step, end: down.end }, ...(wet ? [this.#onWater(o, [last[0], last[1]])] : [])], LETS_GO)
    const thing = hangs === 'nuts' ? 'nuts' : hangs === 'cone' ? 'cone' : 'fruit', at = LETS_GO + arc.path.length * arc.step
    this.#do('throw', at + 2500, hit ? `Threw ${this.#a(name)}, and ${thing === 'nuts' ? 'nuts' : `a ${thing}`} fell down` : `Threw ${this.#a(name)} at a tree`, 'throwing', 0.05)
    this.#joy('tree', hit ? `${thing} fell` : hangs ? 'past' : 'nothing', hit ? `${this.#a(name)} brings down ${thing === 'nuts' ? 'nuts' : `a ${thing}`} from a tree` : '')
    if (!hit) return hangs ? `The ${name} goes past the ${thing} and falls down between the leaves.` : `The ${name} knocks on a branch. Nothing falls, and it comes down again.`
    const fall = drop([[spot[0] + 0.12, spot[1] + 0.12, up]], 'ground')
    if (hangs === 'cone') { this.#g.coned(tree); const id = `cone0${++s.made}`, [x, z] = fall.path.at(-1)!; s.items = [...s.items, { id, name: 'pine cone', x, z, mine: true }]; this.#set({ going: [...this.#p.going, { id: `g${id}`, how: 'flies', what: id, item: id, n: 1, at: Math.round(now + at), step: fall.step, path: fall.path, end: fall.end }] }) }
    else {
      s.taken = take(src!.id, 1, s.taken, now, s).taken
      s.seen = { ...s.seen, things: { ...s.seen.things, [src!.id]: amountAt(src!.id, s.taken, now, s) } }
      this.#set({ going: [...this.#p.going, { id: `g${++s.made}`, how: 'flies', what: hangs, n: 1, at: Math.round(now + at), step: fall.step, path: fall.path, end: fall.end }] })
    }
    return `The ${name} hits the branch, and it shakes. ${thing === 'nuts' ? 'Nuts come loose and fall' : `A ${thing} comes loose and falls`} to the ground.`
  }

  #roll(o: Thing): string {
    const s = this.#s, id = o.item?.id, name = this.#name({ ...o, n: 1 }), h = height(s.x, s.z)
    o = { ...o, n: 1 }
    let way = s.heading, low = 0
    for (let i = 0; i < 24; i++) { const a = s.heading + (i / 24) * 2 * Math.PI, p = (d: number): Pt => [s.x + Math.sin(a) * d, s.z + Math.cos(a) * d], fall = h - ground(...p(1.4)); if (fall > low + 0.02 && !treesNear(...p(0.6), 1.5).some(t => far(t.x - p(0.6)[0], t.z - p(0.6)[1]) < t.trunk + 0.15) && !s.built.some(b => !b.held && distanceTo(b, ...p(0.6)) < 0.3)) { low = fall; way = a } }
    if (!rolls(o.what, id)) return this.#no('roll', `The ${name} does not roll. It slides a little and lies still.`)
    const from: Pt = [s.x + Math.sin(way) * 0.55, s.z + Math.cos(way) * 0.55], run = rolling(o.what, from, way, 1, (x, z) => s.built.some(b => !b.held && distanceTo(b, x, z) < 0.15)), last = run.path.at(-1)!, d = far(last[0] - from[0], last[1] - from[1]), fell = h - (last[2] ?? 0)
    this.#b.face(from)
    this.#away(o, [{ how: 'rolls', ...run, ...(run.end === 'water' && { rings: [run.path.length - 1] }) }, ...(run.end === 'water' ? [this.#onWater(o, [last[0], last[1]])] : [])], LAYS)
    this.#do('roll', LAYS + run.path.length * run.step + 500, `Rolled ${this.#a(name)}${d > 5 ? ' down the slope' : ''}`)
    const end = run.end === 'water' ? 'water' : run.end === 'tree' ? 'tree' : run.end === 'stone' ? 'stone' : 'ground'
    this.#joy('roll', d < 2 && end !== 'water' ? 'stays' : `${d > 9 ? 'far' : 'near'}, ${end}`, d > 5 ? `${this.#a(name)} goes down a slope by itself` : '')
    if (d < 2 && end !== 'water') return `The ${name} turns over and lies still again.${low < 0.2 ? ' The ground is flat here.' : ''}`
    return `The ${name} goes down ${d < 2 ? 'the bank' : 'the slope'}${d > 6 ? ', faster and faster, and jumps where the ground falls away' : ''}. ${end === 'water' ? 'It falls into the water, and the water jumps up.' : end === 'tree' ? 'It knocks on a tree and stays there' : end === 'stone' ? 'It knocks on something hard and stays there' : 'It gets slower and comes to rest'}${end === 'water' ? '' : `, ${howFar(far(last[0] - s.x, last[1] - s.z))}, ${sideOf(s, last[0], last[1])}${fell > 1.5 ? ', below you' : ''}.`}`
  }

  // ---- stones on each other

  #stack(all: Thing[], idea: string, at: string): string | undefined {
    const s = this.#s, now = this.#now, p = this.#p, old = p.towers.find(t => !t.fell && this.#near(t) < REACH + 0.3)
    if (!all.length || all.some(o => o.item || !(o.what in TALL)) || namesIn(idea).some(o => o.first && o.what !== 'figure') || /\b(ring|circle|hearth|fire|wall|house|shelter|bed|leaves|dam|path|pile|heap|store|keep|hold|mark)\b/.test(`${idea} ${at}`)) return
    if (at && !/\b(ground|grass|here|stones?|tower|top|it|each other|rocks?|cairn|spot)\b/.test(at)) return
    if (!HIGH.test(idea) && (idea ? !(old && /\b(tower|cairn|stones?)\b/.test(idea)) : !old && all.reduce((n, o) => n + o.n, 0) < 2)) return
    if (this.#b.heavy()) return `Your paws are full. You hold the ${this.#b.heavy()}.`
    const place = old ?? this.#spot()
    if (!place) return this.#no('stack', 'There is no free, flat spot for it here.')
    const skill = this.#g.skill('building'), blows = wind(now, s) * exposure(s.built, place.x, place.z).wind, kinds = all.flatMap(o => Array.from({ length: o.n }, () => o.what)), of = [...(old?.of ?? [])], from = of.length, use: Have = {}
    // He takes the flat ones first only when he says so: they go up in the order of his words.
    let falls = false
    for (const [i, k] of kinds.entries()) { if (highOf([...of, k]) > HIGHEST) break; of.push(k); use[k] = (use[k] ?? 0) + 1; if (this.#luck(`stone ${i}`) < shaky(of, skill) * (1 + blows)) { falls = true; break } }
    if (of.length === from) return this.#no('stack', 'The tower is as high as you reach. Your paws do not come to its top any more.')
    this.#b.face([place.x, place.z]); this.#g.use(use)
    const ms = (of.length - from) * STONES + 800, t: Tower = { id: old?.id ?? `t${++s.made}`, x: place.x, z: place.z, of, at: now, from, each: STONES, ...(falls && { fell: Math.round(now + ms + 300), why: 'paw' as const }) }, high = highOf(of), record = !falls && high > p.best + 0.01 && of.length > 2
    this.#set({ towers: [...p.towers.filter(o => o.id !== t.id), t], ...(record && { best: high }) })
    const up = this.#p.towers.filter(o => !o.fell)
    if (up.length > MOST_TOWERS) this.#set({ towers: this.#p.towers.map(o => (o.id === up[0]!.id ? { ...o, fell: Math.round(now), why: 'wind' as const, at: 0 } : o)) }) // the oldest one falls. He sees its stones when he comes there
    if (this.#p.towers.length > 4 * MOST_TOWERS) this.#set({ towers: this.#p.towers.filter((o, i) => o.of.length || i > MOST_TOWERS) })
    this.#do('stack', ms + 1500, falls ? 'Put stones on each other, and they fell' : of.length > 4 && record ? 'Built a high tower of stones' : 'Put stones on each other', 'building', 0.02 + 0.004 * of.length)
    this.#joy('tower', falls ? (of.length < 4 ? 'falls soon' : 'falls') : of.length < 4 ? 'low' : of.length < 7 ? 'high' : 'very high', falls || of.length < 4 ? '' : 'stones stand on each other')
    if (record) { this.#b.proud(3 * of.length); this.#b.touch(of.length > 4 ? 4 : 1) }
    if (falls) return of.length < 3 ? 'The upper stone does not find a place on the lower one. It slides, and both lie on the ground.' : `${big(MANY[of.length - 1]!)} stones stand on each other. The next one leans, all of them move, and the tower falls down with a clatter.`
    const top = of.at(-1)!, rough = shaky([...of, 'stone'], skill) > 0.14
    return `${big(MANY[of.length] ?? 'many')} stones stand on each other.${top === 'flat stone' && !rough ? ' They lie well, and nothing moves.' : rough ? ' The tower trembles a little when you let go.' : ''}${record && p.best > 0 ? ' It is higher than all that you stacked before.' : ''}`
  }
  #spot(): { x: number; z: number } | undefined {
    const s = this.#s
    for (const d of [0.75, 1, 1.25]) for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5]) {
      const x = s.x + Math.sin(s.heading + off) * d, z = s.z + Math.cos(s.heading + off) * d
      if (!this.#b.blocked(x, z) && ground(x, z) > levelAt(x, z) + 0.05 && Math.abs(ground(x + 0.15, z) - ground(x - 0.15, z)) + Math.abs(ground(x, z + 0.15) - ground(x, z - 0.15)) < 0.14 && !s.built.some(b => !b.held && distanceTo(b, x, z) < 0.3) && !s.heaps.some(h => !h.in && far(h.x - x, h.z - z) < 0.45) && !s.fires.some(f => far(f.x - x, f.z - z) < 0.8) && !this.#p.towers.some(t => far(t.x - x, t.z - z) < 0.5)) return { x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 }
    }
  }

  // ---- the dam

  #dam(all: Thing[], word: string): string | undefined {
    const s = this.#s, now = this.#now, p = this.#p, water = waterNear(s.x, s.z, REACH + 0.5), goods = all.filter(o => !o.item && FILLS[o.what]).reduce<Thing[]>((l, o) => { const by = l.find(q => q.what === o.what); if (by) by.n += o.n; else l.push({ ...o }); return l }, [])
    if (!goods.length || all.some(o => o.item || !FILLS[o.what]) || /^(dig|cut|hit|burn|cook|dry|hang|rub|plant)$/.test(word)) return
    if (!water) return this.#no('stack', 'There is no stream within reach.')
    const at = across(...water), names = list(goods.map(o => this.#name(o))), many = goods.length > 1 || goods[0]!.n > 1, old = at && p.dams.find(d => !d.broke && far(d.x - at.x, d.z - at.z) < 2.2)
    if (!at || at.wide > WIDEST) return this.#no('stack', 'The water is wide here. What you lay into it is gone, and nothing of it comes up to the top.')
    if (!old && s.built.some(b => !b.held && (far(b.x - at.x, b.z - at.z) < 3 || (ground(b.x, b.z) < 0.05 && far(b.x - at.x, b.z - at.z) < POOL + 3)))) return this.#no('stack', 'Something that you built stands at the water here, and there is no room.')
    const has = { ...old?.has }, was = old ? filledBy(old.has) / old.need : 0, need = old?.need ?? Math.max(3, Math.round(at.wide * (1.3 + 2.2 * at.deep) * 10) / 10), use: Have = {}
    const hard = (g: Have) => ['stone', 'flat stone', 'log', 'flint', 'board', 'pole'].reduce((n, k) => n + FILLS[k]! * (g[k] ?? 0), 0)
    const part_ = (seal: boolean) => filledBy(Object.fromEntries(Object.entries(has).filter(([k]) => TIGHT.includes(k) === seal)))
    for (const o of goods) for (let i = 0; i < o.n; i++) { if (TIGHT.includes(o.what) ? part_(true) >= need * 0.4 : part_(false) >= need * 1.2) break; has[o.what] = (has[o.what] ?? 0) + 1; use[o.what] = (use[o.what] ?? 0) + 1 }
    if (!Object.keys(use).length) return 'The dam is thick and high already. More of it only rolls off.'
    if (hard(has) < 0.3 * filledBy(has)) { // nothing heavy holds it
      if (goods.every(o => floats(o.what))) return `Nothing heavy lies there that holds ${many ? 'them' : 'it'}. ${this.float(goods)}`
      this.#g.use(use); this.#do('stack', 0.1 * HOUR, FAILED)
      return `The water takes the ${names} away in a brown cloud. Nothing heavy lies there that holds ${many ? 'them' : 'it'}.`
    }
    this.#b.face([at.x, at.z]); this.#g.use(use)
    const part = filledBy(has) / need, closed = part >= 0.98, pieces = Object.values(use).reduce((a, b) => a + b, 0), work = Math.min(1.5, 0.05 * pieces) * HOUR
    const d: Dam = old ? { ...old, has, at: old.at || (closed ? Math.round(now + work) : 0) } : { id: `d${++s.made}`, x: Math.round(at.x * 1000) / 1000, z: Math.round(at.z * 1000) / 1000, way: [Math.round(at.way[0] * 1e4) / 1e4, Math.round(at.way[1] * 1e4) / 1e4], wide: Math.round(at.wide * 100) / 100, need, has, at: closed ? Math.round(now + work) : 0 }
    this.#set({ dams: [...p.dams.filter(o => o.id !== d.id), d] })
    const holds = this.#p.dams.filter(o => !o.broke)
    if (holds.length > MOST_DAMS) this.#breaks(holds[0]!, false)
    const done = closed && was < 0.98
    this.#do('stack', work, done ? 'Built a dam across the stream' : `Put ${names} into the stream`, 'building', 0.02 + 0.004 * pieces)
    if (done) { this.#b.proud(14); this.#joy('dam', 'closed', 'a dam holds the water of a stream back') } else this.#joy('dam', closed ? 'thicker' : part < 0.5 ? 'begun' : 'almost')
    if (done) return `The ${names} ${many ? 'reach' : 'reaches'} the other bank. The water cannot go on as before. It stands behind the dam and rises slowly.${tight(d) < 0.7 ? ' Much of it still runs through the holes between the stones.' : ''}`
    if (closed) return `The dam is thicker with the ${names}.${tight(d) > (old ? tight(old) : 0) + 0.02 ? ' It closes the holes, and less water runs through.' : ''}`
    return part < 0.5 ? `The ${names} ${many ? 'lie' : 'lies'} in the stream now. The water runs round ${many ? 'them' : 'it'}.` : `The ${names} ${many ? 'reach' : 'reaches'} almost to the other bank. The water runs fast through the gap.`
  }

  // ---- a sound, a hole, a voice, steps

  /** whistle: he names it, and then no fire near him is meant. */
  #blow(all: Thing[], idea: string, at: string, whistle: boolean): string | undefined {
    const s = this.#s, now = this.#now, o = all[0], f = o ? undefined : s.fires.filter(f => this.#near(f) < 2).sort((a, b) => this.#near(a) - this.#near(b))[0]
    if (f && /\b(fire|flames?|ash|embers?|coal|spark|glow)\b/.test(`${idea} ${at}`)) { this.#do('blow', 4000, FAILED); return f.until > now ? 'You blow into the fire. For a moment the flames are bright, and it is warm on your face.' : now - f.until < 3 * HOUR ? 'You blow on the ash. A red point comes and goes. There is nothing on it that catches it.' : 'You blow on the ash. It is cold and grey, and it flies up.' }
    if (!(whistle && o?.item?.id.split('~')[0] === 'whistle') && (wishesFire(idea, 'burn') || /\b(fire|flame|ash|embers?|coal|spark)\b/.test(`${idea} ${at}`) || (s.fires.some(f => this.#near(f) < 2 && now - f.until < 3 * HOUR) && !/\b(sound|note|sing|music|whistle|play)\b/.test(idea)))) return
    if (!o) return 'You blow into the air. It is warm at your mouth, and then it is gone.'
    const id = o.item?.id.split('~')[0], name = this.#name({ ...o, n: 1 })
    if (light(o.what, o.item?.id) && o.what !== 'grass') { const way = drifting([s.x + Math.sin(s.heading) * 0.4, s.z + Math.cos(s.heading) * 0.4, height(s.x, s.z) + 0.9], 0.02, s.heading, hash(`${now} blow`)); this.#away({ ...o, n: 1 }, [{ how: 'drifts', ...way }], 900); this.#do('blow', 5000, `Blew on ${this.#a(name)}`); this.#joy('blow', 'flies'); return `The ${name} flies up from your paw, turns round, and comes down in front of you.` }
    const sound = o.item ? (id === 'whistle' ? 'A high, soft note comes out of the whistle.' : id === 'bottle' || id === 'message' ? 'Your breath goes over the neck of the bottle, and it gives one low, round note.' : id === 'snail' ? 'There is a small hollow sound in the shell, and it is your own breath.' : id === 'spool' || id === 'key' ? `A thin whistle comes out of the ${name}.` : '')
      : o.what === 'reed' ? (this.#luck('reed') < 0.35 + 0.6 * this.#g.skill('singing') ? 'A clear note comes out of the reed and goes far over the land.' : 'A thin, high note comes out of the reed. It trembles, and breaks off.') : o.what === 'grass' ? 'The blade shakes between your paws and cries, thin and sharp.' : o.what === 'bark' ? 'The bark hums between your paws, and your lips tickle.' : o.what === 'pot' ? 'A deep, soft sound comes out of the pot.' : o.what === 'log' ? 'Your breath goes along the wood. There is no hole in it, and it stays silent.' : ''
    if (!sound || o.what === 'log') return this.#no('blow', sound || `You blow on the ${name}. It makes no sound.`)
    this.#do('blow', 6500, `Blew into ${this.#a(name)}, and it made a sound`, 'singing', 0.03)
    this.#joy('blow', /clear/.test(sound) ? `${o.what} clear` : id ?? o.what, `breath makes a sound in ${this.#a(name)}`)
    return sound
  }

  /** After he has dug: near the water the ground is wet, and his hole fills. */
  dug(says: string): string {
    const a = this.#s.activity
    if (a.kind !== 'try' || a.act !== 'dig' || a.start !== this.#now || !didFail(a.then.event) || !/^You open/.test(says)) return says
    const at = this.#wetSpot()
    return at ? says + this.#fills(at) : says
  }
  /** In front of him, where the water in the ground is not deep. */
  #wetSpot() {
    const s = this.#s, at = ground(s.x, s.z) > WATER + 1 || softGround(s.x, s.z, this.#now, s) === 'snow' || !waterNear(s.x, s.z, 3.2) ? undefined : this.#spot()
    return at && !this.#p.holes.some(h => far(h.x - at.x, h.z - at.z) < 0.7) ? at : undefined
  }
  #fills(at: { x: number; z: number }): string {
    this.#set({ holes: [...this.#p.holes, { id: `o${++this.#s.made}`, ...at, at: Math.round(this.#now + 3000) }].slice(-MOST_HOLES) })
    this.#joy('hole', 'fills', 'water comes into a hole near the stream')
    return ' Water comes up from below, slowly and brown, and the hole fills.'
  }
  /** A loud voice near a face of rock. */
  heard(words: string): string {
    const s = this.#s
    if (!/!|\b(hello|hey|hoo+|echo|ha+llo)\b/i.test(words) || !echoes(s.x, s.z)) return ''
    this.#joy('echo', 'comes back', 'the rock gives a loud voice back')
    return ' A moment later the end of it comes back from the rock, softer, in your own voice.'
  }
  /** Where he went. Soft ground keeps the marks of his feet. */
  walked(path: readonly Pt[], from: number) {
    const s = this.#s, now = this.#now, soft = [...path].reverse().map(p => softGround(p[0], p[1], now, s)), kind = soft.find(Boolean)
    if (!kind || path.length < 2 || far(path[0]![0] - path.at(-1)![0], path[0]![1] - path.at(-1)![1]) < 1) return
    const p = this.#p, last = path.slice(-14).map(([x, z]): Pt => [Math.round(x * 100) / 100, Math.round(z * 100) / 100])
    this.#set({ trails: [...p.trails.filter(t => now - t.at < TRAIL_STAYS), { at: Math.round(Math.max(from, now - 1)), in: kind, path: last }].slice(-MOST_TRAILS) })
    const key = `play marks in the ${kind}`
    if (soft[0] && now - (s.known[key] ?? -Infinity) > 2 * DAY) { this.#b.enjoy(key, 5); this.#news(kind === 'snow' ? 'Your feet left marks in the snow. They go back the way that you came.' : 'Your feet left marks in the wet ground. You see each toe in them.') }
  }

  // ---- what goes on by itself

  /** What has come to rest lies there now, and the wind, the rain and the animals have done their part. */
  tick() {
    const s = this.#s, p = s.play, now = this.#now, since = Math.min(HOUR, Math.max(0, now - (this.#ticked || now)))
    this.#ticked = now
    if (!p || s.died) return
    if (s.holding && p.going.some(g => g.item === s.holding)) this.#set({ going: this.#p.going.filter(g => g.item !== s.holding) }) // he has it in his paw
    const over = this.#p.going.filter(g => now >= endOf(g))
    if (over.length) {
      this.#set({ going: this.#p.going.filter(g => !over.includes(g)) })
      for (const g of over) if (!g.on) this.#rests(g)
    }
    if (p.towers.length) this.#towers(since)
    if (p.dams.length) this.#dams(since)
    if (p.holes.some(h => now - h.at > HOLE_STAYS)) this.#set({ holes: this.#p.holes.filter(h => now - h.at <= HOLE_STAYS) })
    if (p.lost.length) this.#finds()
  }
  #rests(g: Going) {
    const s = this.#s, now = this.#now, [x, z] = g.path.at(-1)!, item = g.item ? s.items.find(i => i.id === g.item) : undefined, near = this.#near({ x, z }) < SEES && this.#awake, name = g.has ? 'small boat' : item?.name ?? (STUFF[g.what] ? this.#name({ what: g.what, n: g.n }) : ''), many = !g.has && !item && g.n > 1
    let heap: string | undefined
    if (g.item ? !item : !canGet(x, z, 1.3) || (g.how === 'sinks' && levelAt(x, z) - ground(x, z) > DEEP)) return // deep in the water it is gone
    if (!item) heap = this.#lay(g.has ?? { [g.what]: g.n }, x, z, g.old ?? 0, g.how === 'floats' || g.how === 'sinks' ? 1 : 0)
    if (g.how !== 'floats') return // he saw where it went when he did it
    const where = g.end === 'stone' ? `${many ? 'hang' : 'hangs'} at a stone in the water` : g.end === 'dam' ? `came to your dam and ${many ? 'stay' : 'stays'} there` : g.end === 'still' ? `came into still water and ${many ? 'lie' : 'lies'} at its edge` : `came to the bank and ${many ? 'lie' : 'lies'} there`
    if (near) this.#news(`The ${name} ${where}, ${howFar(this.#near({ x, z }))}, ${sideOf(s, x, z)}.`)
    else this.#set({ lost: [...this.#p.lost, { what: name, how: g.how, ...(heap && { heap }), ...(item && { item: item.id }), x, z, at: now }].slice(-MOST_LOST) })
  }
  /** He finds again what went away from him. */
  #finds() {
    const s = this.#s, now = this.#now
    for (const l of this.#p.lost) {
      const there = l.item ? s.items.some(i => i.id === l.item && i.x === l.x) && s.holding !== l.item : s.heaps.some(h => h.id === l.heap)
      if (there && now - l.at < 6 * DAY && !(this.#awake && this.#near(l) < 5)) continue
      this.#set({ lost: this.#p.lost.filter(o => o !== l) })
      if (!there || now - l.at >= 6 * DAY) continue
      this.#news(`Here ${/[^s]s$/.test(l.what) && !/grass/.test(l.what) ? 'lie' : 'lies'} the ${l.what} that the water took with it (${howFar(this.#near(l))}, ${sideOf(s, l.x, l.z)}).`)
      this.#joy('again', l.what); this.#b.changed(`Found the ${l.what} again that the water took`)
    }
  }
  /** On the ground, in a heap of its own. Its id begins with "w": he did not lay it there, so he does not know of it until he sees it. */
  #lay(has: Have, x: number, z: number, old = 0, wet = 0, mine = false): string {
    const s = this.#s, by = s.heaps.find(h => !h.in && h.id.startsWith(mine ? 'h' : 'w') && far(h.x - x, h.z - z) < 0.35), id = by?.id ?? `${mine ? 'h' : 'w'}${++s.made}`, all: Heap['has'] = { ...by?.has }
    for (const [k, n] of Object.entries(has)) { const b = all[k]; all[k] = b ? { n: b.n + n, old: (b.old * b.n + old * n) / (b.n + n), wet: (b.wet * b.n + wet * n) / (b.n + n) } : { n, old, wet } }
    s.heaps = by ? s.heaps.map(h => (h.id === id ? { ...h, has: all } : h)) : [...s.heaps, { id, x, z, has: all }]
    return id
  }
  #towers(since: number) {
    const s = this.#s, now = this.#now, blows = wind(now, s), hog = hogAt(s.wild.hog, now, s.built)
    for (const t of this.#p.towers) {
      const change = (more: Partial<Tower>) => this.#set({ towers: this.#p.towers.map(o => (o.id === t.id ? { ...o, ...more } : o)) }), near = this.#awake && this.#near(t) < SEES
      if (!t.fell) {
        const wind_ = this.#luck(t.id) < blownDown(t.of, blows * exposure(s.built, t.x, t.z).wind) * (since / HOUR), animal = highOf(t.of) > 0.3 && far(hog.x - t.x, hog.z - t.z) < 0.45 && this.#luck(`hog ${t.id}`) < 0.6
        if (now < t.at + 5000 || (!wind_ && !animal)) continue
        change({ fell: Math.round(now), why: wind_ ? 'wind' : 'animal' }); this.#b.changed(...(near ? ['The tower of stones fell'] : [])) // what he did not see is no memory
        if (near) { this.#news(wind_ ? 'A gust goes into your tower of stones. It leans, and falls down with a clatter.' : 'The hedgehog pushed against your tower of stones. The stones fall and roll round it.'); this.#joy('tower', wind_ ? 'the wind takes it' : 'an animal takes it') }
        else change({ at: 0 }) // he does not know it yet
      } else if (t.of.length && now > t.fell + 1400) {
        this.#lay(Object.fromEntries([...new Set(t.of)].map(k => [k, t.of.filter(o => o === k).length])), t.x, t.z, 0, 0, true)
        if (t.at) this.#set({ towers: this.#p.towers.filter(o => o.id !== t.id) }); else change({ of: [] })
      } else if (!t.of.length && this.#awake && this.#near(t) < 7) { this.#news('Your tower of stones does not stand any more. Its stones lie there on the ground.'); this.#b.changed('The tower of stones fell'); this.#set({ towers: this.#p.towers.filter(o => o.id !== t.id) }) }
    }
  }
  /** The water takes it. The heavy part of it lies at the bank. */
  #breaks(d: Dam, near: boolean) {
    this.#set({ dams: this.#p.dams.map(o => (o.id === d.id ? { ...o, broke: Math.round(this.#now), ...(near && { saw: true as const }) } : o)) })
    const side = d.wide / 2 + 0.35, has = Object.fromEntries(Object.entries(d.has).filter(([k]) => ['stone', 'flat stone', 'log', 'pole', 'board'].includes(k)).map(([k, n]) => [k, Math.floor(n * 0.6)]).filter(([, n]) => n as number > 0)) as Have
    for (const k of [1, -1]) { const x = d.x + d.way[1] * side * k, z = d.z - d.way[0] * side * k; if (canGet(x, z) && Object.keys(has).length) { this.#lay(has, x, z, 0, 1, true); break } }
  }
  #dams(since: number) {
    const s = this.#s, now = this.#now
    for (const d of this.#p.dams) {
      const near = this.#awake && this.#near(d) < 18
      if (d.broke) { // it stays until he knows of it
        const comes = this.#awake && this.#near(d) < 9
        if (now - d.broke < 5 * 60_000 || !(d.saw || comes || now - d.broke > 8 * DAY)) continue
        if (!d.saw && comes) { this.#news('The water took your dam. Only a part of it lies at the bank, and the stream runs as before.'); this.#b.changed('The dam broke') }
        this.#set({ dams: this.#p.dams.filter(o => o.id !== d.id) })
        continue
      }
      if (this.#luck(d.id) >= breaks(d, now, s) * (since / HOUR)) continue
      this.#breaks(d, near)
      this.#b.changed(...(near ? ['The dam broke'] : []))
      if (near) { this.#news('The rain made the stream strong. With a loud crack the water breaks through your dam and takes a part of it away.'); this.#joy('dam', 'broke', 'a strong stream breaks a dam') }
    }
  }

  // ---- what he sees of it

  /** Where a thing is that goes away from him, for his feet: a little in front of it. */
  sees(name: string): Pt | undefined {
    const now = this.#now, n = name.toLowerCase(), k = parse(name)?.what
    for (const g of this.#p.going.toReversed()) if ((g.has ? /\b(boat|ship|raft)\b/.test(n) : g.item ? n === this.#s.items.find(i => i.id === g.item)?.name : k === g.what) && !g.on) { const d = whereIs(g, Math.max(g.at, now)); if (!d || this.#near(d) > 40) continue; const p = whereIs(g, Math.max(g.at, now) + (this.#near(d) / 0.55) * 1000)!; return [p.x, p.z] }
  }
  /** Facts for his eyes, only of what is near. */
  tell(where: (x: number, z: number) => string): string[] {
    const s = this.#s, p = s.play, now = this.#now, out: string[] = [], water = waterNear(s.x, s.z, 2.2), way = water && goes(s, water)
    if (way) out.push(...[way, runsOn(s, now)].filter(Boolean))
    if (!p) return out
    for (const g of p.going) { const q = whereIs(g, now); if (g.how !== 'floats' || !q?.moves || this.#near(q) > 30) continue; const name = g.has ? 'small boat' : s.items.find(i => i.id === g.item)?.name ?? this.#name({ what: g.what, n: g.n }); out.push(`The ${name} ${!g.has && !g.item && g.n > 1 ? 'go' : 'goes'} along on the water (${where(q.x, q.z)}).`) }
    for (const t of p.towers) if (!t.fell && this.#near(t) < 7) out.push(`Your tower of ${MANY[t.of.length] ?? 'many'} stones stands (${where(t.x, t.z)}).`)
    for (const d of p.dams) if (!d.broke && this.#near(d) < 8) {
      const up = rise(d, now), fish = smallFish(d, now)
      out.push(!d.at ? `What you laid into the stream does not reach the other bank (${where(d.x, d.z)}).` : `Your dam lies across the stream (${where(d.x, d.z)}). ${up < 0.05 ? 'The water behind it begins to rise.' : runsOver(d, now, s) ? 'The rain has filled the pool behind it, and the water runs over the top.' : up < 0.18 ? 'A small pool stands behind it.' : 'Behind it the water stands high, and it is still and dark.'}${fish ? ' Small fish, no longer than your claw, swim in it.' : ''}`)
      if (fish && !(`play dam fish` in s.known)) this.#joy('dam', 'fish', 'small fish come into the pool behind a dam')
    }
    for (const h of p.holes) if (this.#near(h) < 3) out.push(`Water stands in the hole that you dug (${where(h.x, h.z)}).`)
    return out
  }
  /** The fish behind a dam are too small to be food. */
  tiny(): string { return this.#p.dams.some(d => this.#near(d) < 3.5 && smallFish(d, this.#now)) ? 'The fish here are no longer than your claw. They slip out between your paws.' : '' }
}
