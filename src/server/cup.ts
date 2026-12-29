/**
 * The clay cup keeps water. He fills it, carries it, drinks from it and pours it out, and a fire, the rain and the frost do with it what they do with water.
 * cup.json in the folder of his life holds how much is in it, so the saved form of his world stays the same, and an older program has an empty cup. Only with "cup".
 * What he hears is what he sees or feels of it, and never what it is good for.
 */
import { join } from 'node:path'
import { FROZEN } from '../shared/boat.ts'
import { HOUR } from '../shared/clock.ts'
import { after, feel, HOT, isCup, much, NONE, STEAMS, WARM, type CupShown, type Feel, type Filled, type Much } from '../shared/cup.ts'
import { waterNear } from '../shared/land.ts'
import { design, exposure, vesselOf } from '../shared/made.ts'
import { degreesAt, rainAt, yearAt } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'
import type { Try } from './trying.ts'

type Item = State['items'][number]
/** at: until when it is counted. x, z, held: where it was then. saw: how it was when he last saw it. fire: since then it got warm beside a fire. An older program does not read it. */
type Cup = Filled & { at: number; x: number; z: number; held?: true; fire?: true; saw: { much: Much; feel: Feel } }
/** sip: he drinks from it since this time, and how much it was. */
type File = { v: 1; all: Record<string, Cup>; sip?: { start: number; water: number; heat: number } }

const REACH = 1.8, BESIDE = 2.6, SEES = 4, CLOSE = 0.62, JUMP = 1.6 // metres. JUMP: it lies further from where he had it than he can put it, so it flew
const LONGEST = 72, GIVES = 30, OUT = 0.1 // hours; and what a full cup is for his thirst, and how much of a stone basin it takes
const FILLS = /^(fill|refill|dip|scoop|draw|put|press|hold|use|take|collect|get|lower|sink|submerge|catch)$/, SURE = /^(fill|refill|dip|scoop)$/, DRINKS = /^(drink|sip|slurp|lick)$/, POURS = /^(pour|empty|tip|spill|throw|dump|drain)$/
const SETS = /^(put|place|set|stand|lay|stack|heat|warm|cook|boil|burn|hang|hold|press|keep|leave|use|move|bring|lean)$/
const WATER = /\b(water|stream|river|lake|pool|pond|brook|basin)\b/, FIRE = /\b(fire|flames?|coals|embers|campfire|hearth)\b/, CUP = /\bcup\b/
const NONE_NEAR = 'There is no water within reach.'
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const sound = (c: Partial<Cup> | null | undefined): c is Cup => !!c && [c.water, c.heat, c.at, c.x, c.z].every(isNumber) && !!c.saw && typeof c.saw.much === 'string' && typeof c.saw.feel === 'string'
const LEVEL: Record<Much, string> = { none: 'It is empty.', little: 'A little water is at the bottom of it.', half: 'It is about half full of water.', full: 'It is full of water, up to the chip in its rim.' }
const ICE: Record<Exclude<Much, 'none'>, string> = { little: 'A little ice is at the bottom of it.', half: 'It is about half full of ice.', full: 'It is full of ice.' }
const ORDER: Much[] = ['none', 'little', 'half', 'full']

export class Cups implements Part {
  readonly name = 'cup' as const
  #b: Body
  #file: string
  #f: File
  #shown: CupShown | undefined
  #told: { key: string; id: string; text: string } | undefined
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'cup.json')
    const f = loadPart<File>(this.#file)
    this.#f = { v: 1, all: Object.fromEntries(Object.entries(f?.all && typeof f.all === 'object' ? f.all : {}).filter(([, c]) => sound(c))), ...(f?.sip && isNumber(f.sip.start) && isNumber(f.sip.water) && isNumber(f.sip.heat) && { sip: f.sip }) }
  }
  get file(): File { return this.#f }
  get #s() { return this.#b.state }
  #keep() { saveLater(this.#file, this.#f) }
  #at(i: Item): [number, number] { const s = this.#s; return s.holding === i.id ? [s.x, s.z] : [i.x, i.z] }
  #off(i: Item) { const [x, z] = this.#at(i); return Math.hypot(x - this.#s.x, z - this.#s.z) }
  /** The cup in his paws, or the nearest one within reach. */
  #here(reach = REACH): Item | undefined { const s = this.#s; return s.items.filter(i => isCup(i.id) && this.#off(i) <= reach).sort((a, b) => Number(b.id === s.holding) - Number(a.id === s.holding) || this.#off(a) - this.#off(b))[0] }
  #of(i: Item): Cup { const [x, z] = this.#at(i), now = this.#b.now(); return this.#f.all[i.id] ?? { water: 0, heat: Math.max(1, degreesAt(now, this.#s)), at: now, x, z, saw: { much: 'none', feel: 'cold' } } }
  /** It is so from now on, and he sees it himself: it is no news for him. */
  #set(i: Item, of: Filled & { fire?: true }) {
    const [x, z] = this.#at(i), { fire, ...c } = of
    this.#f.all = { ...this.#f.all, [i.id]: { ...c, at: this.#b.now(), x, z, ...(this.#s.holding === i.id && { held: true as const }), ...(fire && c.heat > WARM && { fire }), saw: { much: much(c.water), feel: feel(c) } } }
    this.#keep()
  }
  /** It lies in a basket or in another thing without a flat top: there it falls over. */
  #lies(i: Item, s: State): boolean { const b = s.built.find(b => b.id === i.on), h = b ? undefined : s.heaps.find(h => h.id === i.on); return b ? b.what !== 'own' && !design(b.what).surface : !!h && !!vesselOf(h) }

  // ---- time

  pulse(s: State, now: number): void {
    let all: File['all'] | undefined
    for (const i of s.items) {
      if (!isCup(i.id)) continue
      const c = this.#f.all[i.id], held = s.holding === i.id, [x, z] = this.#at(i)
      if (!c) { if (i.mine) { all ??= { ...this.#f.all }; all[i.id] = { ...this.#of(i), ...(held && { held: true as const }) } } continue }
      const hours = Math.min(LONGEST, (now - c.at) / HOUR), moved = Math.hypot(x - c.x, z - c.z), spills = c.water > 0 && c.heat >= 0 && (this.#lies(i, s) || (!held && moved > (c.held ? Infinity : 0.3)) || (!held && !!c.held && this.#off(i) > JUMP))
      if (hours < 1 / 60 && !spills && moved < 0.01 && !!c.held === held) continue
      const e = exposure(s.built, x, z), fire = held ? 0 : Math.max(0, ...s.fires.filter(f => f.until > now).map(f => { const d = Math.hypot(f.x - x, f.z - z); return d < 1 ? 1 : d < 2 ? 2 - d : 0 }))
      const next = after(spills ? { ...c, water: 0 } : c, { fire: fire * 0.95, rain: rainAt(now, s) * e.rain, air: degreesAt(now, s), frost: !held && yearAt(now, s).snow > FROZEN }, Math.max(0, hours))
      const { held: _, fire: was, ...rest } = c, sees = this.#off(i) < SEES && !this.#news(i.name, { ...c, ...next }) // small changes that he sees and does not think about
      all ??= { ...this.#f.all }
      all[i.id] = { ...rest, ...next, ...(sees && { saw: { much: much(next.water), feel: feel(next) } }), at: now, x, z, ...(held && { held: true as const }), ...(((fire > 0 && next.heat > WARM) || (was && !(sees && next.heat <= WARM))) && { fire: true as const }) }
    }
    const gone = Object.keys(all ?? this.#f.all).filter(id => !s.items.some(i => i.id === id))
    if (gone.length) { all ??= { ...this.#f.all }; for (const id of gone) delete all[id] }
    if (all) { this.#f.all = all; this.#keep() }
  }

  // ---- what he hears

  /** What is not as it was when he last saw it. */
  tell(s: State): Fact[] {
    this.#told = undefined
    for (const i of s.items) {
      const c = this.#f.all[i.id]
      if (!c || this.#off(i) > SEES || (s.holding !== i.id && this.#lies(i, s))) continue
      const text = this.#news(i.name, c)
      if (!text) continue
      this.#told = { key: `${i.id} ${much(c.water)} ${feel(c)}`, id: i.id, text }
      return [{ key: this.#told.key, text, weight: 0.75, again: 0.05, spots: [this.#at(i)] }]
    }
    return []
  }
  #news(name: string, c: Cup): string | undefined {
    const m = much(c.water), f = feel(c), { saw } = c, less = ORDER.indexOf(m) < ORDER.indexOf(saw.much), more = ORDER.indexOf(m) > ORDER.indexOf(saw.much), the = `the ${name}`
    if (m === 'none') return !less ? undefined : c.heat > STEAMS ? `The water in ${the} is gone. The cup is empty, dry and hot.` : `No water is in ${the} any more.`
    if (f === 'ice') return saw.feel !== 'ice' || saw.much === 'none' ? `What is in ${the} is ice, white and hard.` : undefined
    const melted = saw.feel === 'ice' ? `The ice in ${the} is water again.` : '', steam = f === 'steam' && saw.feel !== 'steam' ? `White steam comes up from ${the}.` : '', much_ = less ? `Less water is in ${steam || melted ? 'it' : the} than before.` : more ? `Rain fell into ${the}, and more water is in it than before.` : ''
    return [melted, steam, much_].filter(Boolean).join(' ') || undefined
  }
  told(): void {
    const t = this.#told, c = t && this.#f.all[t.id]
    this.#told = undefined
    if (!t || !c) return
    const item = this.#s.items.find(i => i.id === t.id), { fire, ...rest } = c
    this.#f.all = { ...this.#f.all, [t.id]: { ...rest, ...(fire && c.heat > WARM && { fire }), saw: { much: much(c.water), feel: feel(c) } } }; this.#keep()
    if (item) this.#answers(item.name, c, t.text)
  }
  /** He sees what comes of it, also when he only sits there. That can be an answer to what he wondered. */
  #answers(name: string, c: Cup, text: string) { this.#b.grown?.by('interest', p => p.came({ name: 'try', input: { things: [name] }, result: text, news: [], failed: false, by: c.fire ? 'fire' : 'air' })) }
  /** He laid it into a basket. */
  falls(i: Item): string | undefined {
    const c = isCup(i.id) ? this.#f.all[i.id] : undefined
    if (!c || c.water < NONE || c.heat < 0 || !this.#lies(i, this.#s)) return
    this.#set(i, { ...c, water: 0 })
    return 'It falls over, and the water runs out.'
  }
  /** How it is, when he looks at it closely. */
  looks(name: string): string | undefined {
    const i = this.#s.items.find(i => i.name === name && isCup(i.id))
    if (!i || this.#off(i) > SEES) return
    const c = this.#of(i), m = much(c.water), f = feel(c)
    const sees = this.#news(name, m !== 'none' && (f === 'steam' || f === 'ice') ? { ...c, saw: { much: m, feel: 'cold' } } : c) // steam and ice he sees each time that he looks
    if (sees) this.#answers(name, c, sees)
    if (this.#f.all[i.id]) this.#set(i, c)
    return m === 'none' ? LEVEL.none : f === 'ice' ? ICE[m] : `${LEVEL[m]}${f === 'steam' ? ' White steam comes up from it.' : f === 'warm' ? ' It is warm.' : ''}`
  }
  /** Beside its name, when something is in it. */
  holds(id: string): string { const c = this.#f.all[id]; return !c || c.water < NONE ? '' : c.heat < 0 ? 'with ice in it' : 'with water in it' }

  // ---- what he does

  attempt(t: Try): string | undefined {
    const word = t.action.toLowerCase().trim().split(/\s+/)[0]!, i = this.#here(), things = t.things.map(o => o.toLowerCase().trim()), idea = (t.idea ?? '').toLowerCase(), on = [t.on, t.where, ...things.filter(o => !CUP.test(o))].filter(Boolean).join(' ').toLowerCase()
    if (!i || !(things.some(o => CUP.test(o)) || (!things.length || things.every(o => /^(\w+ )?water$/.test(o))) && CUP.test(`${on} ${idea}`)) || things.some(o => !CUP.test(o) && !/^(the |some |cold |hot |warm |fresh )*(water|stream|river|(camp)?fire)( .*)?$/.test(o))) return
    const all = `${on} ${idea} ${things.join(' ')}`
    if (DRINKS.test(word) || (word === 'use' && /^(to )?drink\b/.test(idea))) return this.drink(true)
    if (POURS.test(word) || /^(to )?(pour|empty)\b/.test(idea)) return this.#pours(i, all)
    if (FIRE.test(on) || (SETS.test(word) && FIRE.test(all) && !(WATER.test(on) && !on.includes('fire')))) return SETS.test(word) || /^(heat|warm|boil)/.test(idea) ? this.toFire(true) : undefined
    if (FILLS.test(word) && (WATER.test(on) || things.some(o => /\bof (the )?water\b/.test(o)) || (WATER.test(idea) && (SURE.test(word) || /^(to )?(fill|get|take|fetch|collect|scoop|draw) /.test(idea))))) return this.#fills(i)
  }
  #fills(i: Item): string {
    const s = this.#s, c = this.#of(i)
    if (c.heat < 0 && c.water >= NONE) return `The ice sits fast in the ${i.name}. Water runs over it and off again.`
    if (s.holding && s.holding !== i.id) return `The ${i.name} stands beside you, and you hold something else.`
    const at = this.#water()
    if (!at) return NONE_NEAR
    this.#take(i); this.#b.face(at)
    const now = this.#b.now(), was = much(c.water)
    this.#set(i, { water: 1, heat: Math.min(13, Math.max(3, degreesAt(now, s))) })
    this.#b.enjoy(i.name, 10, i.id); this.#b.changed(`Filled the ${i.name} with water`)
    return was === 'full' ? `The ${i.name} is full of fresh water.` : `The ${i.name} is full of water, up to the chip in its rim. You hold it, and the water stays in it.`
  }
  /** The stream, the lake, or a stone basin with rain in it, and there the cup takes some out. */
  #water(): [number, number] | undefined { const s = this.#s, p = waterNear(s.x, s.z, 1.3); if (p) return p; const b = s.built.find(b => b.what === 'stone basin' && !b.held && b.left <= 0 && (b.water ?? 0) >= OUT && Math.hypot(b.x - s.x, b.z - s.z) < REACH); if (!b) return; s.built = s.built.map(o => (o === b ? { ...b, water: b.water! - OUT } : o)); return [b.x, b.z] }
  #take(i: Item) { const s = this.#s; if (s.holding === i.id) return; s.holding = i.id; delete i.on; delete i.slot; if (i.came) i.mine = true }
  #pours(i: Item, all: string): string {
    const c = this.#of(i), s = this.#s
    if (c.water < NONE) return `The ${i.name} is empty. Nothing comes out of it.`
    if (c.heat < 0) return `You turn the ${i.name} over. The ice sits fast in it.`
    const now = this.#b.now(), fire = FIRE.test(all) && s.fires.some(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < BESIDE)
    this.#take_(i); this.#set(i, { ...c, water: 0 }); this.#b.changed(`Poured the water out of the ${i.name}`)
    return fire ? `It hisses, and a little white steam comes up. The fire burns on. The ${i.name} is empty.` : `The water runs out, and the ground drinks it. The ${i.name} is empty.`
  }
  #take_(i: Item) { if (!this.#s.holding && !this.#b.heavy()) this.#take(i) }
  /** He stands it beside the fire. sure: he said it in a try. undefined: he holds no cup, or no fire is known here. */
  toFire(sure = false): string | undefined {
    const s = this.#s, now = this.#b.now(), i = this.#here(), off = (f: { x: number; z: number }) => Math.hypot(f.x - s.x, f.z - s.z), all = [...s.fires].sort((a, b) => off(a) - off(b)), f = all.find(f => f.until > now)
    if (!i || (!sure && s.holding !== i.id)) return
    if (!f || off(f) > 60) return all.length || sure ? `No fire burns here.${s.holding === i.id ? ` You still hold the ${i.name}.` : ''}` : undefined
    if (off(f) > BESIDE) return 'The fire is too far away to reach.'
    const c = this.#of(i), d = Math.max(0.01, off(f)), turn = [0, 0.5, -0.5, 1, -1].find(a => !this.#b.blocked(f.x + Math.sin(a + Math.atan2(s.x - f.x, s.z - f.z)) * CLOSE, f.z + Math.cos(a + Math.atan2(s.x - f.x, s.z - f.z)) * CLOSE)) ?? 0, a = (d > 0.02 ? Math.atan2(s.x - f.x, s.z - f.z) : 0) + turn
    if (s.holding === i.id) s.holding = null
    delete i.on; delete i.slot
    Object.assign(i, { x: f.x + Math.sin(a) * CLOSE, z: f.z + Math.cos(a) * CLOSE })
    this.#set(i, c); this.#b.face([f.x, f.z]); this.#b.changed(`Put the ${i.name} beside the fire`)
    return `The ${i.name} stands close beside the fire. ${c.water < NONE ? 'It is empty.' : c.heat < 0 ? 'Ice is in it.' : c.heat < WARM ? 'The water in it is cold.' : 'The water in it is warm.'}`
  }
  /** He drinks from it. said: he spoke of the cup. undefined: none is here with water that he could drink, so it is about other water. */
  drink(said = false): string | undefined {
    const i = this.#here(), c = i && this.#of(i), s = this.#s
    if (!i || !c || (!said && c.water < 0.15)) return
    if (c.water < NONE) return `The ${i.name} is empty.`
    if (c.heat < 0) return `The water in the ${i.name} is ice. You lick it, and your tongue gets cold.`
    if (c.heat > HOT) return `The water in the ${i.name} is hot. It hurts your lips, and you do not drink it.`
    const water = c.water, now = this.#b.now()
    this.#take_(i); this.#set(i, { ...c, water: c.water - water }); this.#f.sip = { start: now, water, heat: c.heat }; this.#keep()
    if (c.heat > WARM) s.body.warm = Math.min(100, s.body.warm + 6 * water)
    this.#b.face(this.#at(i)); this.#b.start({ kind: 'drink', start: now, until: now + 6000 })
    return `You drank the water from the ${i.name}. ${c.heat > WARM ? 'It was warm, and the warmth goes down into your belly.' : 'It was cold and clear.'} It is a small drink, and the cup is empty.`
  }
  /** Where the nearest cup stands that he can drink from, when that is not within his reach already. */
  full(far: number): Item | undefined { const s = this.#s; return s.items.filter(i => isCup(i.id) && this.#off(i) < far && !this.#lies(i, s) && (c => c.water >= 0.15 && c.heat >= 0 && c.heat <= HOT)(this.#of(i))).sort((a, b) => this.#off(a) - this.#off(b))[0] }
  /** How much a drink that began then was for his thirst, when it came out of the cup. Once. */
  drunk(start: number): number | undefined { const p = this.#f.sip; if (!p) return; delete this.#f.sip; this.#keep(); return p.start === start ? GIVES * p.water : undefined }

  /** For the windows. The same object as long as nothing that one sees is new. */
  shows(): CupShown | undefined {
    const next: CupShown = {}
    for (const [id, c] of Object.entries(this.#f.all)) if (c.water >= NONE) next[id] = { water: Math.round(c.water * 25) / 25, ...(c.heat > STEAMS && { steams: true as const }), ...(c.heat < 0 && { ice: true as const }) }
    if (JSON.stringify(next) !== JSON.stringify(this.#shown ?? {})) this.#shown = Object.keys(next).length ? next : undefined
    return this.#shown
  }
  held(by: number): void { if (by > 0 && Object.keys(this.#f.all).length) { this.#f.all = Object.fromEntries(Object.entries(this.#f.all).map(([k, c]) => [k, { ...c, at: c.at + by }])); this.#keep() } }
  wentBack(now: number, by: number): void { this.#f = setBack(this.#f, now, by); this.#keep() }
  close(): void { this.#told = undefined }
}
