import { clothIn, covered, exact, HOLES, OVER, stateOf } from '../shared/clothes.ts'
import { list, plainOf, some, stuff, type Action, type Have } from '../shared/craft.ts'
import { exposure, type Batch } from '../shared/made.ts'
import { nearFire } from '../shared/body.ts'
import { isLight, snowfall, wetness, wind } from '../shared/seasons.ts'
import { FAILED, type State } from '../shared/state.ts'
import { pawsFull } from './paws.ts'
import type { Try } from './trying.ts'
import type { Body } from './making.ts'

/** What the trying lends to this file. */
type Paws = { body: Body; have(): Have; use(uses: Have): void; batch(what: string): Batch | undefined; all(what: string): Batch[]; change(what: string, to: Partial<Batch> | ((b: Batch) => Partial<Batch>)): void; give(what: string, n: number, old: number, wet: number): number; lay(thing: string, on: string): string; busy(act: Action, hours: number, event: string): void; crafts(): number }
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
/** "the woven cloak", "the cloak of cloth". */
const the = (what: string) => `the ${what === 'cloth' ? what : stuff(what).one}`
const ON = /\b(wear|wearing|dress|put (it |this )?on|(round|around|on|over|onto|to) (me|myself|my (body|back|shoulders|neck|fur|chest))|(from|off) my (shoulders|neck|back))\b|^ ?(my |the )?(shoulders|back|body|neck|me|myself)\b/, OFF = /\b(take (it |this )?off|undress)\b/
const DRIES = /\b(dry|dries|dried|drying|wet|damp|water out|warm (it|them) (up )?(at|by|over|near))\b/

/** What he does with a blanket or a cloak: puts it on, takes it off, lays it on his bed, dries it, mends it. */
export class Clothes {
  #p: Paws
  constructor(paws: Paws) { this.#p = paws }
  get #s() { return this.#p.body.state }

  /** His words with the right name in them. "Blanket" means the one that he has. */
  exact(thing: string, down = false): string {
    if (down && this.worn(thing)) this.#off()
    const have = this.#p.have()
    return exact(thing, k => have[k])
  }
  /** He names what he has on. */
  worn(thing: string) { const w = this.#s.wears; return w && clothIn(thing, k => k === w.what) === w.what && !this.#p.have()[w.what] ? w : undefined }

  /** Takes it off, into his paws or on the ground. Returns if it fell there. */
  #off(): boolean { const s = this.#s, w = s.wears!; s.wears = undefined; this.#p.body.changed(`Took off ${the(w.what)}`); return this.#p.give(w.what, 1, w.old, w.wet) > 0 }
  /** Before he tries something: what he wears and names comes off first, and "off" alone is all that he wants. */
  before(t: Try): Try | string {
    const w = t.things.length ? t.things.some(o => this.worn(o)) : this.#s.wears && OFF.test(`${t.on} ${t.idea}`)
    if (w && OFF.test(`${t.action} ${t.on} ${t.idea}`)) return this.wear()
    if (w && !this.#p.body.heavy() && !(ON.test(`${t.on} ${t.idea}`) && t.things.length === 1)) this.#off()
    else if (w && t.things.length === 1) return this.wear(t.things[0])
    return { ...t, things: t.things.map(o => this.exact(o)) }
  }

  /** Puts it on. Without a thing, or with "off", he takes off what he wears. */
  wear(thing = ''): string {
    const s = this.#s, w = s.wears, have = this.#p.have()
    if (this.#p.body.heavy()) return pawsFull(this.#s, this.#p.body.heavy())
    if (!thing) {
      if (!w) return 'You wear nothing. There is only your own fur.'
      const falls = this.#off()
      return `You took off ${the(w.what)}. ${falls ? 'It lies on the ground beside you.' : 'It is in your paws.'}`
    }
    const what = clothIn(thing, k => have[k] && OVER[k])
    if (!what || !OVER[what]) return `There is no "${thing.slice(0, 40)}" that you can wear.`
    if (!have[what]) return w?.what === what ? `You wear ${the(what)} already.` : `You have no ${stuff(what).one} in your paws or beside you.`
    const { old, wet } = this.#p.all(what).at(-1)! // the one that use() takes: what lies on the ground comes first
    this.#p.use({ [what]: 1 })
    s.wears = { what, old, wet }
    if (w) this.#p.give(w.what, 1, w.old, w.wet)
    this.#p.busy('hang', 0.02, `Put on ${the(what)}`)
    return `${big(the(what))} hangs from your shoulders now.${wet > 0.5 ? ' It is wet and cold on you.' : ''}${w ? ` You took off ${the(w.what)} for it.` : ''}`
  }

  /** What he does with it by "try". undefined: it is only a thing like others here, for example for the fire. */
  attempt(act: Action, have: Have, on: string, idea: string): string | undefined {
    const what = Object.keys(have).find(k => OVER[k]) ?? Object.keys(have).find(k => k === 'pillow' || k === 'cloth'), words = `${on} ${idea}`.toLowerCase(), more = Object.keys(have).filter(k => k !== what && !stuff(k).tool)
    const wipes = Object.keys(have).find(k => stuff(k).cloth || (stuff(k).leafy && stuff(k).soft))
    if (wipes && ['rub', 'press', 'dry', 'spread'].includes(act) && /\b(fur|(dry|wipe) (me|myself|my (body|back|legs|tail)))\b/.test(words) && /\b(dry|wet|wipe|water)\b/.test(words)) return this.#rubs(wipes)
    if (!what || act === 'burn' || act === 'hit' || act === 'dig') return
    if (OVER[what] && !more.length && OFF.test(words)) return `You do not wear ${the(what)}.`
    if (OVER[what] && !more.length && ['tie', 'hang', 'spread', 'press', 'lean', 'stack'].includes(act) && ON.test(words) && !/\b(sleep|bed|lie|lying|night)\b/.test(words)) return this.wear(what)
    if (!more.length && (act === 'dry' || act === 'cook' || (['hang', 'spread', 'lean', 'press'].includes(act) && DRIES.test(words)))) return this.dry([what], the(what))
    if (what === 'cloth' && !more.length && ['tie', 'hang', 'spread', 'press'].includes(act) && (ON.test(words) || /\bmy (head|neck|ears|feet|foot|paws?|legs?|tail)\b/.test(words)) && !/\b(wound|cut|bandage)\b/.test(words)) { this.#p.busy(act, 0.05, FAILED); return 'It lies soft and warm round you for a moment. Nothing holds it there, and it slides off when you move.' }
    if (OVER[what] && more.length && (/\b(mend|patch|repair|fix|holes?|torn|worn)\b/.test(words) || (act === 'weave' && more.every(k => this.#fits(what, k))))) return this.mend(what)
    if (!more.length && what !== 'cloth' && ['spread', 'stack', 'hang', 'press', 'lean'].includes(act) && !/\b(door|opening|entrance|shelter|roof|wall|gap|holes?|wind|curtain)\b/.test(words)) return this.#p.lay(what, /\b(bed|mat|nest)\b/.test(words) ? 'bed' : '')
  }

  /** Holds it in the air or at the fire until the water is out of it, or for some time. name: "the ferns". */
  dry(kinds: string[], name: string, many = false): string {
    const s = this.#s, now = this.#p.body.now(), wet = Math.max(...kinds.flatMap(k => this.#p.all(k).map(b => b.wet))), it = big(name), is = many ? 'are' : 'is', e = exposure(s.built, s.x, s.z), fire = nearFire(s.fires, [s.x, s.z], now)
    if (wet < 0.1) return `${it} ${is} dry already.`
    if (wetness(now, s) * e.rain > 0.1 && fire < 0.3) { this.#p.busy('hang', 0.1, FAILED); return `The ${snowfall(now, s) > 0 ? 'snow' : 'rain'} falls on ${many ? 'them, and they do' : 'it, and it does'} not get drier.` }
    const each = fire > 0.3 ? 0.9 : isLight(now, s) ? 0.3 : 0.12, hours = Math.min(1, wet / each), left = wet - each * hours, them = many ? 'them' : 'it'
    for (const k of kinds) this.#p.change(k, b => ({ wet: Math.max(0, b.wet - each * hours) }))
    this.#p.busy('hang', hours, `Dried ${name}`)
    return `${fire > 0.3 ? `You hold ${them} to the fire and turn ${them}, and ${many ? 'they steam' : 'it steams'}.` : `The air goes through ${them}.`} ${left < 0.1 ? `${it} ${is} dry now.` : left < 0.4 ? `${it} ${is} almost dry.` : `${it} ${is} still wet. The water goes out of ${them} slowly.`}`
  }
  /** Rubs his own fur with it. The water goes from him into the stuff. */
  #rubs(k: string): string {
    const s = this.#s, b = this.#p.batch(k)!, takes = (stuff(k).cloth ? 0.7 : 0.4) * (1 - b.wet)
    if (s.body.wet < 0.1) return 'Your fur is dry already.'
    this.#p.change(k, { wet: Math.min(1, b.wet + 0.5 * s.body.wet) })
    s.body = { ...s.body, wet: s.body.wet * (1 - takes) }
    this.#p.busy('rub', 0.15, 'Dried his fur')
    return `The ${plainOf(k)} ${takes < 0.1 ? 'is wet already, and your fur stays as it is.' : `takes water out of your fur. ${s.body.wet < 0.15 ? 'You are dry now.' : 'You are less wet than before.'}`}`
  }

  #fits(what: string, k: string) { return what.startsWith('cloth') ? !!stuff(k).spun || !!stuff(k).cloth : !!stuff(k).leafy && !!stuff(k).bend && !stuff(k).flat }
  /** New strands where it was worn thin. undefined: he does not name one. */
  mend(thing: string): string | undefined {
    const s = this.#s, have = this.#p.have(), what = clothIn(thing, k => have[k] || s.wears?.what === k)
    if (!what || !OVER[what]) return
    const w = have[what] ? undefined : s.wears?.what === what ? s.wears : undefined, all = w ? [w] : this.#p.all(what), b = all.toSorted((x, y) => y.old - x.old)[0], it = big(the(what))
    if (!b) return
    if (b.old < 0.1) return `${it} is whole.`
    const need = Math.max(1, Math.ceil(b.old * (what.startsWith('cloth') ? 2 : 5))) * (w ? 1 : this.#p.all(what).filter(o => o.old >= 0.1).reduce((m, o) => m + o.n, 0)), of = Object.keys(have).filter(k => this.#fits(what, k)).sort((x, y) => have[y]! - have[x]!)[0]
    if (!of) return `${it} is worn, and there are thin places in it. Nothing here can take their place. It takes ${what.startsWith('cloth') ? 'thread or cloth' : 'long grass or reeds'}.`
    const n = Math.min(need, have[of]!), part = 1 - n / need, old = b.old * part
    this.#p.use({ [of]: n })
    if (w) s.wears = { ...w, old }; else this.#p.change(what, o => ({ old: o.old * part }))
    this.#p.busy('weave', Math.max(0.2, b.old * (n / need)) / (1 + 0.6 * this.#p.crafts()), `Mended ${the(what)}`)
    return `You put ${stuff(of).spun ? 'thread' : plainOf(of)} where ${the(what)} was worn thin. It is ${n < need ? 'better than before' : 'whole again'}.`
  }

  // ---- in words

  /** A closer look. */
  look(name: string): string | undefined {
    const what = clothIn(name, k => this.#p.have()[k]) ?? (/\bcloth\b/.test(name) ? 'cloth' : /\b(thread|yarn)\b/.test(name) ? 'thread' : undefined), w = what && this.worn(name), b = w || (what && this.#p.batch(what))
    if (!what || !b) return
    const like = what === 'thread' ? 'It is long, thin and strong.' : what === 'pillow' ? 'It is soft and full.' : !what.startsWith('woven') ? 'It is soft and close, and it is warm in your paws.' : 'It is thick, and water runs off it.'
    return `${big(what === 'thread' || what === 'cloth' ? some(1, what).replace(/^1/, 'a') : `a ${stuff(what).one}`)}. ${like}${b.wet > 0.5 ? ' It is wet now, and cold.' : ''}${b.old > HOLES ? ' There are holes in it.' : b.old > 0.2 ? ' It is worn thin in some places.' : ''}`
  }
  /** What he has on, and what it does for him now. */
  wears(): string[] {
    const s = this.#s, w = s.wears, now = this.#p.body.now()
    if (!w) return []
    const e = exposure(s.built, s.x, s.z), falls = snowfall(now, s) > 0 ? 'snow' : 'rain', rains = wetness(now, s) * e.rain > 0.1, blows = wind(now, s) * e.wind > 0.5, woven = !w.what.startsWith('cloth')
    const says = w.wet > 0.5 ? 'It is wet and heavy, and hardly warms you.' : w.old > HOLES ? `There are holes in it, and the ${rains ? falls : 'wind'} comes through.` : rains ? (falls === 'snow' ? (woven ? 'Most of the snow falls off it.' : 'The snow melts into it.') : woven ? 'Most of the rain runs off it.' : 'The rain goes into it.') : blows ? 'It keeps a part of the wind off you.' : w.old > 0.25 ? 'It is worn thin in some places.' : ''
    return [`You wear ${the(w.what).replace(/^the/, 'a')}.${says && ` ${says}`}`]
  }
  /** What lay over him, for the words about his sleep. */
  static under(s: State, p: { x: number; z: number }): string { const { blanket } = covered(s, p); return blanket ? ` under ${the(blanket.what)}` : '' }
  static wet(s: State, p: { x: number; z: number }): string { const { blanket } = covered(s, p); return blanket && blanket.wet > 0.5 ? ` ${big(the(blanket.what))} on you is wet and cold.` : '' }
}
/** "2 woven blankets (wet)" */
export const noted = (k: string, b: Batch) => { const is = stateOf(k, b); return some(b.n, k) + (is.length ? ` (${list(is)})` : b.old > 0.7 && !OVER[k] ? ' (they smell old)' : '') }
