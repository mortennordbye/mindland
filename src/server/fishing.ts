/**
 * Fish: with his paws or the spear, and in the trap that lies in the water and catches by itself. When he sees into his trap, feels.ts writes that down.
 * trying.ts asks here. How a trap is made, and what else he takes, is there.
 */
import { dayNumber, HOUR, timeWords } from '../shared/clock.ts'
import type { Have } from '../shared/craft.ts'
import { grows } from '../shared/grow.ts'
import { waterNear } from '../shared/land.ts'
import { hash, type Built, type Heap } from '../shared/made.ts'
import { amountAt, inSeason, sourcesNear, take as takeFrom } from '../shared/nature.ts'
import { called } from './begun.ts'
import { emptyTrap, isTrap, trapNear } from './belly.ts'
import type { Body } from './making.ts'
import { pawsFull, put, REACH } from './paws.ts'
import { howFar, sideOf, whyNone } from './sights.ts'
import { AGO } from './today.ts'

/** What the trying lends to this file. room, load: kilos that he can carry, and that he carries now. */
type Lends = { body: Body; have: () => Have; skill: (k: 'fishing') => number; luck: (salt: string) => number; worn: (tool: string, much: number) => void; room: () => number; load: () => number; took: (id: string, n: number, what: string) => void; gets: (got: Have, verb: string) => string }
export const TRAP_EACH = 9, TRAP_TORN = 0.9, TRAPS_APART = 2 // hours between two looks at a trap, the wear at which the fish swim through it, and metres between two traps

/** With "sense": why his trap is empty, as he sees it on the trap. A look at it names the holes itself. */
export const holesIn = (b: Built): string => (!grows('sense') || b.wear <= 0.5 ? '' : ` There are large holes in it${b.wear > TRAP_TORN ? ', and a fish swims out through them' : ''}.`)

export class Fishing {
  #p: Lends
  constructor(lends: Lends) { this.#p = lends }
  get #b() { return this.#p.body }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }

  /** With his drive: he takes it out of a trap of his, so he sees into it, and he knows later where it was from. */
  fromTrap(what: string, n: number, h?: Heap) { const s = this.#s, b = h?.in ? s.built.find(b => b.id === h.in && isTrap(b)) : undefined, feels = this.#b.grown?.feels; if (b && feels) { feels.got(s, what, n, b); feels.looked(s, b, this.#now) } }
  /** He wants fish, and none is here. Beside his trap he sees that it is empty. */
  noFish(): string { const feels = this.#b.grown?.feels, b = feels && trapNear(this.#s); if (!b) return whyNone(this.#s, this.#now, 'fish') + this.#trapFar(); feels.looked(this.#s, b, this.#now); this.#b.grown?.ties?.sees(this.#s, this.#now, b); return ` ${emptyTrap(b)}${holesIn(b)}` }
  /** With "sense": his trap that is not here, and when he last looked into it. What is in it now he does not know. */
  #trapFar(): string {
    const s = this.#s, now = this.#now, looks = this.#b.grown?.feels?.looks, b = grows('sense') && looks ? s.built.filter(b => isTrap(b)).sort((a, b) => this.#near(a) - this.#near(b))[0] : undefined, o = b && looks![b.id]
    if (!b) return ''
    const day = o && AGO[dayNumber(s.born, now) - dayNumber(s.born, o.at)]
    return ` Your ${called(b)} lies in the water ${howFar(this.#near(b))}, ${sideOf(s, b.x, b.z)}.${!o || o.is === 'unknown' ? '' : o.is === 'made' ? ' You have not looked into it since you made it.' : ` You last looked into it ${day ? `${day}, ${timeWords(o.at)}` : 'many days ago'}.`}`
  }

  /** With the paws it is hard. A spear is better. */
  fish(id: string): string {
    const s = this.#s, now = this.#now, spear = s.carry.spear || this.#p.have().spear, skill = this.#p.skill('fishing'), luck = this.#p.luck('fish'), chance = (spear ? 0.62 : 0.24) + 0.35 * skill
    const at = waterNear(s.x, s.z, REACH)
    if (at) this.#b.face(at)
    if (spear) this.#p.worn('spear', 0.03)
    if (this.#p.room() - this.#p.load() < 0.4) return pawsFull(s)
    const until = now + 0.35 * HOUR
    if (luck > chance) { this.#b.start({ kind: 'try', act: spear ? 'hit' : 'dig', start: now, until, then: { event: 'Caught no fish', skill: 'fishing' } }); return spear ? 'You push the spear into the water. The fish turns away faster.' : luck > 0.7 ? 'You put your paws into the water. The fish are gone at once.' : 'You touch one. It is smooth and slides out of your paws.' }
    const n = Math.min(spear && luck < chance * 0.3 ? 2 : 1, amountAt(id, s.taken, now, s))
    this.#p.took(id, n, 'fish')
    this.#b.start({ kind: 'try', act: spear ? 'hit' : 'dig', start: now, until, then: { good: { fish: n }, event: 'Caught a fish', skill: 'fishing' } })
    return `${s.carry.fish ? this.#p.gets({ fish: n }, 'caught') : `You have ${n > 1 ? 'two fish' : 'a fish'}.`} ${n > 1 ? 'They are' : 'It is'} cold and strong, and ${n > 1 ? 'they do' : 'it does'} not move any more.`
  }

  /** The trap catches by itself, slowly. The water wears it. Fish swim by in all water, and where some live it catches more: it takes one of those as long as there are any. Looked at once in a while. */
  tick() {
    const s = this.#s, now = this.#now
    for (const t of s.built) if (t.what === 'fish trap' && t.left <= 0 && !(s.activity.kind === 'apart' && s.activity.id === t.id)) { // no fish swims in while his paws are in it
      const h = s.heaps.find(h => h.in === t.id), n = h?.has.fish?.n ?? 0, n_ = Math.floor((now - t.at) / (TRAP_EACH * HOUR))
      if (n_ < 1) continue
      s.built = s.built.map(o => (o === t ? { ...o, at: now, wear: Math.min(1, o.wear + 0.02) } : o))
      if (n >= 3 || t.wear > TRAP_TORN || s.built.some(o => o.what === 'fish trap' && o.left <= 0 && o.id !== t.id && Math.hypot(o.x - t.x, o.z - t.z) < TRAPS_APART && s.built.findIndex(b => b.id === o.id) < s.built.findIndex(b => b.id === t.id))) continue
      const src = sourcesNear([t.x, t.z], 3).find(o => o.what === 'fish'), lives = !!src && amountAt(src.id, s.taken, now, s) >= 1, much = (lives ? 0.95 : 0.8) * inSeason('fish', now, s) * (1 - 0.5 * t.wear)
      if ((hash(`${t.id} ${Math.floor(now / HOUR)}`) % 1000) / 1000 > much) continue
      if (lives) s.taken = takeFrom(src.id, 1, s.taken, now, s).taken
      s.heaps = h ? s.heaps.map(o => (o === h ? { ...o, has: put(o.has, 'fish', 1) } : o)) : [...s.heaps, { id: `h${++s.made}`, x: t.x, z: t.z, in: t.id, has: { fish: { n: 1, old: 0, wet: 0 } } }]
    }
  }
  /** What he sees in his trap. */
  caught(t: Built) { this.#b.grown?.feels?.looked(this.#s, t, this.#now); const n = this.#s.heaps.find(h => h.in === t.id)?.has.fish?.n ?? 0; return n < 1 ? ` No fish is in it now.${grows('sense') && t.wear > TRAP_TORN ? ' A fish swims out through such holes.' : ''}` : n < 2 ? ' A fish is in it.' : ' Some fish are in it.' }

  inTrap = '' // the trap beside him, when he is told of the fish in it
  /** What he heard of the trap beside him has reached him. */
  told() { const trap = this.inTrap && this.#s.built.find(b => b.id === this.inTrap); if (trap) this.#b.grown?.feels?.looked(this.#s, trap, this.#now); this.inTrap = '' }
}
