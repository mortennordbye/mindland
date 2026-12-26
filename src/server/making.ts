import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { blocked, waterNear, type Pt } from '../shared/land.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { list, STUFF, stuff, type Skill } from '../shared/craft.ts'
import { landmarksNear } from '../shared/landmarks.ts'
import { placeCalled } from '../shared/seen.ts'
import { cook, design, distanceTo, done, homeAt, homesOf, inPot, onDeck, partOf, placeFor, placesOf, practise, roofed, skillAt, standOf, STEPS, WALL_PLACES, type Built, type Food, type Home } from '../shared/made.ts'
import { COLOURS, type Activity, type Drawing, type Making as Work, type State } from '../shared/state.ts'
import { words } from './memory.ts'
import { Pages, type Page } from './pages.ts'
import { cut } from './speech.ts'
import { called, Trying } from './trying.ts'
import { does, isOwn, seatHere } from '../shared/own.ts'
import type { Grown } from './grown.ts'
import { isMat, matCalled, onBed, rolls, weighs } from '../shared/apart.ts'
import { restsOn } from '../shared/clothes.ts'
import { inOn } from '../shared/store.ts'

/** What the body lends to this file. */
export type Body = {
  readonly state: State; now(): number; changed(event?: string): void
  heavy(): string; blocked(x: number, z: number): boolean; face(p: Pt): void; start(a: Activity): void
  proud(much: number): void; touch(much: number): void
  /** id: the thing or the place itself, when its name can be the name of another one too. */
  enjoy(name: string, much: number, id?: string): void
  readonly grown?: Grown // what the flags of "grow" add: see grown.ts
}
const REACH = 1.3
const SIP = 0.25 // of a full basin, for one drink or one wash
const TIME = { write: 25_000, sing: 12_000 }
/** The skill behind each kind of work that is not a try. */
const NEEDS: Partial<Record<Activity['kind'], Skill>> = { water: 'gardening', draw: 'drawing', write: 'writing', sing: 'singing' }
const plain = (t: string) => t.trim().replace(/^(the|my) /i, '').toLowerCase()
/** What leaves a mark, and in which colours. */
const INKS: [string, (keyof typeof COLOURS)[]][] = [['charcoal', ['black']], ['berry colour', ['red', 'pink', 'purple']], ['clay', ['brown', 'orange']], ['resin', ['yellow']], ['grass', ['green']], ['fern', ['green']]]
const LIES_ON_TOP = 40
const SHEETS = ['bark', 'board', 'flat stone']

// He notices once that something goes better than before. Facts, in the order of the steps in STEPS.
const BETTER: Record<Skill, (last: string) => string[]> = {
  building: w => [`The joints of this ${w} are tight. The first joints that you made had gaps.`, `Your paws cut straight now. At the beginning your work leaned to one side.`, `This ${w} came together quickly, and you cannot feel one rough edge on it.`],
  crafting: () => ['Your paws find the right grip by themselves now.', 'What you make has fewer gaps and rough edges than before.', 'You see in a thing what it can become before you begin.'],
  'making fire': () => ['The smoke comes sooner now than it did the first times.', 'You feel in your paws when the wood is hot enough.', 'A flame comes up almost every time.'],
  fishing: () => ['The fish do not see your shadow so often now.', 'You wait longer than before, and the fish come closer.', 'Your paw is in the water before the fish turns.'],
  cooking: () => ['Less of the food burns now than the first times.', 'You can tell from the smell when the food is ready.', 'The food tastes of each thing in it. It did not at the start.'],
  gardening: () => ['The seeds lie in one straight line now.', 'The leaves of your plants are larger than those of the first rows.', 'The soil under your plants is dark and loose. It was hard at the start.'],
  drawing: () => ['The lines go more where you want them.', 'Your paw does not shake any more when you draw.', 'One line is enough now where it was three before.'],
  writing: () => ['The words stand in a straight line.', 'The words come faster than they did in the first texts.', 'You can read your own writing at one look. It was not so with your first words.'],
  singing: () => ['You hold a long note now without a break.', 'The high notes are as clear as the low ones.', 'Your voice carries over the water to the other side.'],
  throwing: () => ['What you throw goes more often where you look.', 'Your whole back is in the throw now, not only your paw.', 'You know where it comes down before it leaves your paw.'],
}

/** Writing, singing, drawings, names, what he carries that he built, and how all of his work gets better. The trying and the building are in trying.ts. */
export class Making {
  #b: Body
  #dir: string
  readonly pages: Pages
  readonly tries: Trying

  constructor(body: Body, dir: string) {
    this.#b = body; this.#dir = dir; this.pages = new Pages(dir)
    this.tries = new Trying(body, k => this.skill(k), (k, what, much) => this.#better(k, what, much), dir, n => !!this.#badName(n) || !!this.pages.find(n))
  }

  static fresh() { return { wall: Array.from({ length: WALL_PLACES }, () => null), board: null, built: [], made: 0, pot: null, recipes: [], skills: {}, news: [], ...Trying.fresh() } }

  get #s() { return this.#b.state }
  #me(): Pt { return [this.#s.x, this.#s.z] }
  #goals(): Pt[] { return [...this.#s.items.filter(i => !i.on && i.id !== this.#s.holding).map(i => [i.x, i.z] as Pt), ...placesOf(this.#s).map(p => p.stand), ...landmarksNear(this.#s.x, this.#s.z, 25).map(p => p.stand)] }

  // ---- practice

  skill(k: Skill) { return skillAt(this.#s.skills[k], this.#b.now()) }
  /** Known work goes faster. */
  pace(kind: Activity['kind']) { const k = NEEDS[kind]; return k ? 1 - 0.4 * this.skill(k) : 1 }
  practised(kind: Activity['kind']) { const k = NEEDS[kind]; if (k) this.#better(k) }
  #better(k: Skill, what = '', much?: number) {
    const s = this.#s, p = practise(s.skills[k], this.#b.now(), much), step = STEPS.filter(n => p.level >= n).length
    const had = s.skills[k], lost = had ? had.level - skillAt(had, this.#b.now()) : 0
    if (lost > 0.12) { p.told = Math.min(p.told, step); s.news = [...s.news, `Your paws are slower at ${k} than they were. It is long since you did it.`].slice(-6) }
    if (step > p.told) {
      s.news = [...s.news, [...BETTER[k](what || 'work'), `You do not have to think about ${k} any more. Your paws know it.`, `You cannot remember how it was before you were so good at ${k}.`][step - 1]!].slice(-6)
      p.told = step
      this.#b.proud(15); this.#b.touch(4)
    }
    s.skills = { ...s.skills, [k]: p }
  }

  // ---- the things that he built

  #near(p: Pt) { return Math.hypot(p[0] - this.#s.x, p[1] - this.#s.z) }
  held(): Built | undefined { return this.#s.built.find(b => b.id === this.#s.holding) }
  /** What fills his paws, so that he can do nothing else. A small own thing does not. */
  heavy() { const b = this.held(); return b && !(isOwn(b) && does(b).small) ? b.name : '' }
  /** loose: also by what a mat can be called, such as "nest". */
  find(name: string, loose = true): Built | undefined {
    const n = plain(name), all = this.#s.built.filter(b => !b.held), hit = all.filter(b => plain(b.name) === n)
    const found = hit.length ? hit : all.filter(b => (n.includes(' ') && /^\W/.test(plain(b.name).startsWith(n) ? plain(b.name).slice(n.length) : 'x')) || b.what === n || called(b) === n || (loose && matCalled(b, n)) || `${b.what} "${plain(b.name)}"` === n)
    return found.sort((a, b) => this.#near([a.x, a.z]) - this.#near([b.x, b.z]))[0]
  }
  stand(b: Built): Pt { return standOf(b, this.#s) }
  /** A table or a workbench that is done, for things to lie on. */
  surface(on: string | undefined) {
    const b = on ? this.#s.built.find(b => b.id === on) ?? this.find(on) : undefined
    return b && !b.held && b.left <= 0 && design(b.what).surface ? { name: b.id, at: [b.x, b.z] as Pt, stand: this.stand(b), surface: design(b.what).surface! } : undefined
  }
  nameOf(on: string) { return this.#s.built.find(b => b.id === on)?.name ?? on }
  /** The nearest finished thing of a kind within reach. */
  beside(what: Built['what'], reach = REACH) { return this.#s.built.filter(b => b.what === what && !b.held && b.left <= 0 && distanceTo(b, ...this.#me()) < reach).sort((a, b) => distanceTo(a, ...this.#me()) - distanceTo(b, ...this.#me()))[0] }

  #badName(name: string) {
    const n = plain(name)
    return n && (!!placeCalled(this.#s, n) || STUFF[n] || this.#s.items.some(i => plain(i.name) === n) || this.#s.built.some(b => (plain(b.name) === n && b.name !== b.what) || plain(b.home ?? '') === n)) ? `Something else is already called "${name}".` : ''
  }

  pickUp(b: Built): string {
    const s = this.#s
    if (distanceTo(b, ...this.#me()) > REACH) return `The ${b.name} is too far away to reach.`
    if (b.site || b.what === 'mailbox' || (design(b.what).fixed ?? false) || b.what === 'fish trap') return `The ${called(b)} stays where it is. You cannot carry it.`
    if (b.left > 0) return `The ${b.name} is not done. It would fall apart.`
    const no = this.#cannotMove(b) || this.tries.own.stays(b)
    if (no) return no
    if (isMat(b)) {
      const a = s.activity
      if (a.kind === 'sleep' ? a.on === b.id : a.kind === 'rest' && restsOn(s, s, a.on) === b) return `You ${a.kind === 'sleep' ? 'lie' : 'sit'} on the ${b.name}.`
      if (weighs(b) > this.tries.room - this.tries.load + 1e-6) return `Your paws are full. The ${b.name} is too much on top of it.`
    }
    s.built = s.built.map(o => (o === b ? { ...b, held: true as const } : o))
    s.holding = b.id
    this.#b.changed(`Picked up the ${b.name}`)
    if (isMat(b)) return rolls(b) ? `You rolled up the ${b.name}, and you hold it now.` : `You took up the ${b.name}, and you hold it in your arms now.`
    return `You hold the ${b.name}.`
  }
  #cannotMove(b: Built): string {
    const s = this.#s, on = s.items.find(i => i.on === b.id) ?? (b.what === 'bridge' ? s.items.find(i => i.id !== s.holding && onDeck(b, i.x, i.z)) : undefined)
    if (on) return `The ${on.name} lies on the ${b.name}.`
    const over = onBed(s.heaps, b).flatMap(h => Object.entries(h.has))
    if (over.length) return `The ${list(over.map(([k, o]) => (o.n > 1 ? stuff(k).many : stuff(k).one)))} ${over.length > 1 || over[0]![1].n > 1 ? 'lie' : 'lies'} on the ${b.name}.`
    if (s.heaps.some(h => h.in === b.id)) return `There are things ${inOn(b, b.name)}. It is too heavy.`
    return b.what === 'bridge' && onDeck(b, s.x, s.z) && Math.hypot(b.x - s.x, b.z - s.z) < design(b.what).d / 2 - 0.1 ? `You stand on the ${b.name}.` : ''
  }
  /** Does he mean the mat that he carries? */
  holdsMat(name: string) { const b = this.held(); return !!b && matCalled(b, name) }
  /** turn: degrees. At 0 it faces him. on: where he wants it, in his words. */
  putDown(turn: number, on = ''): string {
    const s = this.#s, b = this.held()!, to = placeFor(b, s.built, s, (turn * Math.PI) / 180, this.#goals())
    const hers = this.#b.grown?.by('other', o => o.hers(to))
    if (hers) return hers
    if (!to) return b.what === 'swing' ? 'There is no room for the swing here, and no strong branch above you.' : b.what === 'bridge' ? 'The bridge does not reach over water here, from bank to bank.' : `There is no room for the ${b.name} here.`
    s.built = s.built.map(o => (o === b ? to : o))
    s.holding = null
    this.#b.face([to.x, to.z])
    this.#b.changed(`Put down the ${b.name}`)
    if (isMat(b)) {
      const home = homeAt(s.built, to.x, to.z), meant = this.#homeMeant(on)
      return `The ${b.name} lies ${home && (home.kind === 'shelter' || roofed(home)) ? `in your ${home.kind}` : meant && meant.id !== home?.id ? `on the ground outside your ${meant.kind}` : 'there'} now.`
    }
    return `The ${b.name} stands ${b.what === 'bridge' ? 'over the water' : 'there'} now.`
  }

  /** The home that he wants a thing to lie in. "Beside the shelter" is not in it. */
  #homeMeant(on: string) {
    const n = plain(on), own = (h: Home) => plain(h.parts.find(p => p.home)?.home ?? '')
    if (/^(beside|by|near|next to|in front of|outside|behind) /.test(n)) return
    const all = homesOf(this.#s.built).sort((a, b) => this.#near([a.x, a.z]) - this.#near([b.x, b.z])), any = /\b(shelter|cover|roof|frame|house|home|hut|cabin|lean[- ]to)\b/.test(n)
    return all.find(h => own(h) && n.includes(own(h))) ?? (any ? all.find(h => n.includes(h.kind)) ?? all[0] : undefined)
  }

  /** The seat beside him, if there is one. */
  seat() {
    const b = this.#s.built.filter(b => !b.held && b.left <= 0 && design(b.what).seat && (!isOwn(b) || seatHere(b)) && distanceTo(b, ...this.#me()) < 1).sort((a, b) => distanceTo(a, ...this.#me()) - distanceTo(b, ...this.#me()))[0]
    return b && { on: b.id }
  }
  sat(on: string) { const b = this.#s.built.find(b => b.id === on); if (b) { this.#b.enjoy(b.what === 'swing' ? 'swing' : b.name, b.what === 'swing' ? 35 : 15, b.id); this.#b.touch(b.what === 'swing' ? 3 : 1) } }

  /** A stone basin holds the rain that fell into it. */
  basin(): Pt | undefined { const b = this.beside('stone basin'); return b && (b.water ?? 0) >= SIP ? [b.x, b.z] : undefined }
  /** What he took out of the basin beside him. */
  sip() { const s = this.#s, b = this.beside('stone basin'); if (b && !waterNear(s.x, s.z, REACH)) s.built = s.built.map(o => (o === b ? { ...o, water: Math.max(0, (o.water ?? 0) - SIP) } : o)) }

  // ---- food from the pot

  /** A bowl from the pot, when he stands at the fire or has the pot with him. */
  bowl(): { name: string; food: number } | undefined {
    const s = this.#s, dish = inPot(s.pot, this.#b.now())
    if (!dish || (!s.carry.pot && this.#near([dish.x ?? 1e3, dish.z ?? 0]) > 1.8)) return // the food goes with the pot
    s.pot = { ...dish, bowls: dish.bowls - 1 }
    return { name: dish.name, food: dish.food ?? 20 }
  }
  /** It warms, it calms, and a good one is a joy. */
  ate(name: string) {
    const s = this.#s, good = s.pot?.name === name ? s.pot.good : 0.6, b = s.body
    b.warm = Math.min(100, b.warm + 25); b.calm = Math.min(100, b.calm + 10 + 15 * good)
    this.#b.enjoy(name, 10 + 30 * good, `dish ${s.recipes.find(r => r.name === name)?.key ?? name}`); this.#b.touch(2 + 6 * good)
  }

  /** A name for a thing that he built, for his home, for a dish, a text, or something that he found out. */
  name(what: string, name: string): string {
    const s = this.#s, n = plain(what), to = name.trim().slice(0, 40)
    const homes = homesOf(s.built).filter(h => plain(h.parts.find(p => p.home)?.home ?? '') === n || [h.kind, 'home', 'hut', 'cabin'].includes(n)).sort((a, b) => this.#near([a.x, a.z]) - this.#near([b.x, b.z]))
    const held = this.held(), b = held && [plain(held.name), held.what].includes(n) ? held : homes[0] ? undefined : this.find(what)
    if ((homes[0] || b) && this.#badName(to)) return this.#badName(to)
    if (homes[0]) {
      const one = homes[0].parts.find(p => p.home) ?? homes[0].parts[0]!
      s.built = s.built.map(o => (o.id === one.id ? { ...o, home: to } : o))
      this.#b.changed(`Named the ${homes[0].kind} ${to}`)
      return `Your ${homes[0].kind} is called "${to}" now.`
    }
    if (b) {
      if (isOwn(b)) this.tries.own.list.renamed(b.name, to)
      s.built = s.built.map(o => (o === b ? { ...b, name: to } : o))
      this.#b.changed()
      return `The ${called(b)} is called "${to}" now.`
    }
    const dish = s.pot && (['dish', 'food', 'pot'].includes(n) || plain(s.pot.name) === n || s.pot.plain === n) ? s.pot : null, r = s.recipes.find(r => (dish ? r.key === dish.key : plain(r.name) === n))
    if (r) {
      s.recipes = s.recipes.map(o => (o === r ? { ...r, name: to } : o))
      if (s.pot?.key === r.key) s.pot = { ...s.pot, name: to }
      this.#b.changed()
      return `The dish is called "${to}" now. You know what goes in: ${r.key.replaceAll('+', ', ')}.`
    }
    const page = this.pages.find(what)
    if (!page) return this.tries.nameWay(what, to) ?? this.#b.grown?.name(what, to) ?? `You made nothing that is called "${what}".`
    if (this.pages.find(to)) return `Another text is already called "${to}".`
    const named = this.pages.rename(page, to)
    this.#b.changed()
    return `The text is called "${named.title}" now.`
  }

  // ---- marks that stay: writing and drawing

  /** The colours that he has with him now. */
  colours(): (keyof typeof COLOURS)[] { const have = this.tries.have(); return have.charcoal || have['berry colour'] ? [...new Set(INKS.flatMap(([k, c]) => (have[k] ? c : [])))] : [] }
  /** Takes what a text or a picture needs: something flat, and a little of what leaves a mark. Returns what is missing, in words. */
  #marks(sheet: boolean): string {
    const have = this.tries.have(), ink = ['charcoal', 'berry colour'].find(k => have[k]), flat = SHEETS.find(k => have[k])
    if (this.heavy()) return `Your paws are full. You hold the ${this.heavy()}.`
    if (!ink) return 'You have nothing here that leaves a mark.'
    if (sheet && !flat) return 'You have nothing flat here that a mark stays on.'
    this.tries.spend(ink, 0.3)
    if (sheet) this.tries.spend(flat!, 1)
    return ''
  }
  write(title: string, text: string): string {
    if (!this.pages.room(title, text)) return `There is no room for more on "${title}".`
    const no = this.#marks(!this.pages.find(title) || this.pages.find(title)!.text.length % 1500 > 1100)
    if (no) return no
    const done = this.pages.write(title, text, this.skill('writing'), this.#b.now()), now = this.#b.now()
    this.#b.start({ kind: 'write', start: now, until: now + TIME.write * this.pace('write') })
    return done === 'new' ? `You wrote "${title}". You keep it with your things.` : `You wrote more at the end of "${title}".`
  }
  read(title = ''): string {
    const p = title ? this.pages.find(title) : undefined
    if (p) return `${p.title}\n\n${p.text}`
    const all = this.pages.all, open = this.pages.open, names = (l: readonly Page[]) => l.map(p => `"${p.title}"${p === open ? ' (open on the table)' : ''}`).join('; ')
    if (!all.length) return `${title ? `There is no text called "${title}". ` : ''}You have written no texts.`
    // After years there are too many to look through all of them. Then a word that he still knows leads him to the text.
    const want = words(title), like = all.length <= LIES_ON_TOP || !want.size ? [] : all.filter(p => { const has = words(`${p.title} ${p.text}`); return [...want].every(w => has.has(w)) }).slice(-12), top = all.slice(-LIES_ON_TOP)
    return `${title ? `There is no text called "${title}". ` : ''}${like.length ? `These words stand in: ${names(like)}. ` : ''}${all.length > top.length ? `Your last texts lie on top: ${names(top)}. Older ones lie under them, and the oldest is "${all.reduce((a, b) => (b.at < a.at ? b : a)).title}".` : `Your texts: ${names(all)}.`}`
  }
  lay(title = ''): string {
    if (!this.beside('table')) return 'There is no table within reach.'
    const p = title ? this.pages.find(title) : null
    if (p === undefined) return `There is no text called "${title}".`
    this.pages.lay(p)
    this.#b.changed(p ? 'Left a text open on the table' : undefined)
    return p ? `"${p.title}" lies open on the table. Who looks in can read it.` : 'Nothing lies open on the table.'
  }
  sing(words: string): string {
    const now = this.#b.now()
    this.#s.said = { at: now, text: cut(words, 600), song: true }
    this.#b.start({ kind: 'sing', start: now, until: now + TIME.sing })
    return 'You sang it.'
  }
  /** Does he stand at a rock wall that takes a drawing? */
  wall?: () => boolean
  /** A place for a new picture: on the drawing board, or on something flat that he has. */
  canvas(): string {
    const s = this.#s, board = this.beside('drawing board'), rock = !board && !!this.wall?.(), no = this.#marks(!board && !rock), a = s.heading
    if (no) return no
    if (rock) return '' // on the rock itself: see stories.ts
    if (board) this.#b.face([board.x, board.z])
    s.drew = board ? null : { x: s.x + Math.sin(a) * 0.5, z: s.z + Math.cos(a) * 0.5, on: 'bark' }
    return ''
  }

  /** All drawings that he ever made, the newest first. */
  #drawings(): Drawing[] {
    let all = ''
    try { all = readFileSync(join(this.#dir, 'drawings.jsonl'), 'utf8') } catch { return [...this.#s.drawings].reverse() }
    return all.split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as Drawing] : [] } catch { return [] } }).reverse()
  }
  look(title = ''): string {
    const all = this.#drawings(), d = title ? all.find(d => plain(d.title) === plain(title)) : undefined
    if (!d) return `${title ? `There is no drawing called "${title}". ` : ''}${all.length ? `Your drawings, the newest first: ${all.slice(0, 40).map(d => `"${d.title}"`).join('; ')}.` : 'You have no drawings.'}`
    const s = this.#s, board = this.beside('drawing board')
    s.board = d.at === s.drawings.at(-1)?.at ? null : { drawing: d, until: this.#b.now() + HOUR }
    s.drew = board ? null : { x: s.x + Math.sin(s.heading) * 0.5, z: s.z + Math.cos(s.heading) * 0.5, on: 'bark' }
    this.#b.changed()
    return `"${d.title}" ${board ? 'is on the drawing board' : 'lies on the ground'} in front of you.`
  }
  hang(place: number, title = ''): string {
    const s = this.#s, i = Math.round(place) - 1, home = homeAt(s.built, ...this.#me()), wall = home && home.kind === 'house' && partOf(home, 'wall', 'back')
    if (!wall || done(wall) < 0.9) return 'There is no wall here that a drawing can hang on.'
    if (!(i >= 0 && i < WALL_PLACES)) return `The wall has ${WALL_PLACES} places.`
    const d = title ? this.#drawings().find(d => plain(d.title) === plain(title)) : null
    if (d === undefined) return `There is no drawing called "${title}".`
    if (!d && !s.wall[i]) return 'Nothing hangs there.'
    s.wall = s.wall.map((o, k) => (k === i ? d : d && o?.at === d.at ? null : o)) // one drawing hangs in one place
    if (d) this.#b.enjoy('the wall', 10)
    this.#b.changed(d ? `Hung a drawing on the wall: ${d.title}` : 'Took a drawing off the wall')
    return d ? `"${d.title}" hangs on the wall.` : 'The place on the wall is empty.'
  }

  // ---- what comes out of the work

  finish(a: Activity): a is Work {
    const s = this.#s, b = this.#b
    switch (a.kind) {
      case 'write': b.proud(30); b.enjoy('write', 12); this.practised('write'); this.#free('Wrote a text'); return true
      case 'sing': b.enjoy('sing', 18); b.touch(2); s.body.calm = Math.min(100, s.body.calm + 6); this.practised('sing'); this.#free('Sang a song'); return true
      default: return this.tries.finish(a)
    }
  }
  #free(event: string) { this.#s.activity = { kind: 'idle' }; this.#b.changed(event) }

  /** The post comes by when he has had a home with a roof for some days: one morning a box on a post stands near it. */
  post(moved = false): 'new' | 'moved' | false {
    const s = this.#s, now = this.#b.now(), home = homesOf(s.built).filter(h => !moved || this.#near([h.x, h.z]) < 6).find(h => roofed(h) && h.parts.every(p => now - p.at > 0) && now - Math.min(...h.parts.map(p => p.at)) > (h.kind === 'house' ? DAY / 2 : 6 * DAY)) // a few sticks are no address, but one who stays there lives there
    const old = s.built.find(b => b.what === 'mailbox')
    if (!home || (old && !moved)) return false
    for (let i = 0; i < 24; i++) {
      const a = home.turn + (i % 2 ? -1 : 1) * (0.5 + Math.floor(i / 2) * 0.25), r = 3.2 + (i % 3) * 0.5, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r
      if (blocked(x, z) || waterNear(x, z, 0.5) || this.#near([x, z]) < 1 || homeAt(s.built, x, z, 1.1) || this.#b.blocked(x, z) || s.heaps.some(h => Math.hypot(h.x - x, h.z - z) < 0.6)) continue
      s.built = [...s.built.filter(b => b !== old), { id: `b${++s.made}`, what: 'mailbox', name: 'mailbox', x, z, turn: Math.atan2(x - home.x, z - home.z), craft: 1, at: now, mix: {}, work: 0, left: 0, wear: 0 }]
      return old ? 'moved' : 'new'
    }
    return false
  }

  /** Facts about what he made and what he has. Only what is near or in his paws. */
  describe(where: (x: number, z: number) => string): string {
    const s = this.#s, now = this.#b.now(), out: string[] = []
    if (s.news.length) out.push(s.news.join(' ')) // told once: see told() of the world
    out.push(...this.tries.describe(where))
    const pot = inPot(s.pot, now), at = pot && this.#near([pot.x ?? 1e3, pot.z ?? 0])
    if (pot && (at! < 9 || s.carry.pot)) out.push(`In the pot${at! < 9 ? ' at the fire' : ' in your paws'}: ${pot.bowls} ${pot.bowls > 1 ? 'bowls' : 'bowl'} of ${pot.name}.`)
    const known = s.recipes.filter(r => r.times > 1 || r.name !== cook(r.key.split('+') as Food[], 0, 0).name).slice(-6)
    if (known.length && s.fires.some(f => f.until > now && this.#near([f.x, f.z]) < 2) && this.tries.have().pot) out.push(`Dishes you know: ${known.map(r => `${r.name} (${r.key.replaceAll('+', ', ')})`).join('; ')}.`)
    const home = homeAt(s.built, ...this.#me())
    if (home) {
      const n = this.pages.all.length, open = this.pages.open
      if (n) out.push(`You have ${n} ${n > 1 ? 'texts' : 'text'} that you wrote.${open ? ` "${open.title}" lies open on the table.` : ''}`)
      const hung = s.wall.flatMap((d, i) => (d ? [`"${d.title}" in place ${i + 1}`] : []))
      if (hung.length && home.kind === 'house') out.push(`On the wall: ${hung.join('; ')}.`)
    }
    return out.length ? `\n${out.join('\n')}` : ''
  }
}
