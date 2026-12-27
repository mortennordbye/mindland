/** The stuff of "farm" and the work on it: what he sows, what he harvests, and the way from the ear to the bread. All of it are kinds of matter.json, so an older program knows them from there. */
import type { FieldCrop } from '../shared/farm.ts'
import { CANON_KINDS } from '../shared/canon.ts'
import { parse, stuff, type Action, type Have } from '../shared/craft.ts'
import { waterNear } from '../shared/land.ts'
import type { Kind } from '../shared/matter.ts'
import { exposure } from '../shared/made.ts'
import { isLight, rainAt } from '../shared/seasons.ts'
import type { State, Then } from '../shared/state.ts'
import { HOUR } from '../shared/clock.ts'
import type { Body } from './making.ts'
import { SAVES } from './part.ts'
import type { Try } from './trying.ts'

type Raw = Omit<Kind, 'id' | 'at'>
const kind = (is: string, one: string, many: string, kg: number, more: Partial<Raw> = {}): Raw => ({ is, one, many, kg, shape: 'lump', depth: 0, of: [], ...more })
/** By what each one is. food: 43 is about one day of his. */
export const FARM_KINDS = {
  cabbage: kind('cabbage', 'head of cabbage', 'heads of cabbage', 0.7, { food: 15, drink: 2, keeps: 300, hue: 'green' }),
  onion: kind('onion', 'onion', 'onions', 0.1, { food: 4, keeps: 500, hue: 'brown' }),
  potato: kind('potato', 'potato', 'potatoes', 0.12, { food: 3, risk: 0.04, keeps: 420, hue: 'brown' }),
  'cooked cabbage': kind('cooked cabbage', 'head of cooked cabbage', 'heads of cooked cabbage', 0.7, { food: 21, drink: 2, keeps: 50, depth: 1, of: ['cabbage'], hue: 'green' }),
  'cooked onion': kind('cooked onion', 'cooked onion', 'cooked onions', 0.1, { food: 7, keeps: 60, depth: 1, of: ['onion'], hue: 'yellow' }),
  'cooked potato': kind('cooked potato', 'cooked potato', 'cooked potatoes', 0.12, { food: 9, keeps: 60, depth: 1, of: ['potato'], hue: 'yellow' }),
  'carrot seeds': kind('carrot seeds', 'handful of carrot seeds', 'handfuls of carrot seeds', 0.02, { shape: 'grain', hue: 'brown' }),
  'cabbage seeds': kind('cabbage seeds', 'handful of cabbage seeds', 'handfuls of cabbage seeds', 0.02, { shape: 'grain', hue: 'black' }),
  'onion seeds': kind('onion seeds', 'handful of onion seeds', 'handfuls of onion seeds', 0.02, { shape: 'grain', hue: 'black' }),
  'grain ears': kind('grain ears', 'bunch of grain ears', 'bunches of grain ears', 0.15, { leafy: 0.4, burns: 0.4, shape: 'thread', hue: 'yellow' }),
  'dry grain ears': kind('dry grain ears', 'bunch of dry grain ears', 'bunches of dry grain ears', 0.12, { leafy: 0.4, burns: 0.8, shape: 'thread', hue: 'yellow' }), // some stand wild, so they are not always what became of fresh ones
  grain: kind('grain', 'handful of grain', 'handfuls of grain', 0.1, { food: 3, keeps: 2000, shape: 'grain', hue: 'yellow', depth: 1, of: ['dry grain ears'] }),
  flour: kind('flour', 'handful of flour', 'handfuls of flour', 0.1, { food: 3, keeps: 900, shape: 'grain', hue: 'white', depth: 2, of: ['grain'] }),
  dough: kind('dough', 'lump of dough', 'lumps of dough', 0.25, { food: 6, risk: 0.05, keeps: 20, hue: 'white', depth: 3, of: ['flour'] }),
  'flat bread': kind('flat bread', 'flat bread', 'flat breads', 0.2, { food: 17, keeps: 160, shape: 'plate', hue: 'brown', depth: 4, of: ['dough'] }),
  'dry beans': kind('dry beans', 'handful of dry beans', 'handfuls of dry beans', 0.08, { food: 9, keeps: 2000, hue: 'brown', depth: 1, of: ['beans'] }),
  dung: kind('dung', 'piece of dung', 'pieces of dung', 0.3, { hue: 'brown' }),
  ash: (() => { const { id: _, at: _at, ...a } = CANON_KINDS.find(k => k.is === 'ash') as Kind; return { ...a, one: 'handful of ash', many: 'handfuls of ash' } })(),
} satisfies Record<string, Raw>
export type FarmStuff = keyof typeof FARM_KINDS
/** Other words of his for them. "Ears" alone can be those of the dog. */
export const ALSO: Partial<Record<FarmStuff, string[]>> = {
  'grain ears': ['ears of grain', 'ear of grain', 'sheaf of grain', 'sheaves of grain', 'stalks of grain'], 'dry grain ears': ['dry ears of grain', 'dry ear of grain', 'dry sheaf of grain'], grain: ['grains', 'grain seeds', 'grain seed', 'seeds of grain', 'kernels', 'wheat', 'barley', 'oats', 'corn'],
  'flat bread': ['bread', 'loaf', 'loaves', 'flatbread', 'loaf of bread'], 'dry beans': ['dried beans', 'dry bean'], dung: ['manure', 'droppings'], ash: ['ash', 'ashes', 'wood ash'], cabbage: ['cabbages'], potato: ['potato tubers'], 'cabbage seeds': ['seeds of cabbage', 'cabbage seed'], 'carrot seeds': ['seeds of carrots', 'seeds of carrot', 'carrot seed'], 'onion seeds': ['seeds of onions', 'onion seed'],
}
/** What he puts into the earth for each one, and how many pieces for one row. */
export const SOWS: Record<FieldCrop, Partial<Record<string, number>>> = { carrots: { 'carrot seeds': 1 }, cabbage: { 'cabbage seeds': 1 }, onions: { 'onion seeds': 1, onion: 2 }, potatoes: { potato: 2 }, beans: { beans: 1, 'dry beans': 1 }, grain: { grain: 1, 'dry grain ears': 1 } }
/** What stands in the row: a key of the fixed table, or a kind. */
export const FRUIT: Record<FieldCrop, FarmStuff | 'carrots' | 'beans'> = { carrots: 'carrots', cabbage: 'cabbage', onions: 'onion', potatoes: 'potato', beans: 'beans', grain: 'grain ears' }
export const cropOf = (is: string): FieldCrop | undefined => (Object.keys(SOWS) as FieldCrop[]).find(c => SOWS[c][is] !== undefined || FRUIT[c] === is)
export const SEED_OF: Partial<Record<FieldCrop, FarmStuff>> = { carrots: 'carrot seeds', cabbage: 'cabbage seeds', onions: 'onion seeds' }

const BESIDE = 1.6, big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const EARS = /\b(grains?|wheat|barley|oats|corn|ears?|kernels)\b/i, THRESH = /\b(thresh\w*|husks?|chaff|get (the )?grains? out|out of the ears|loose grains?)\b/i
/** Only with water flour is dough. */
const WETS = /\b(water|dough|wet|bread)\b/i
const FIRE = /\b(fire|flames?|embers?|coals?|ash(es)?|hot stones?|hot flat stones?)\b/i, AIR = /\b(dry|dries|dried|drying|sun|wind|air)\b/i

/** What he has here, and how the work on it goes. farm.ts has one. */
export class FarmStuffs {
  #b: Body
  constructor(body: Body) { this.#b = body }
  get #m() { return this.#b.grown?.matters }
  /** The key in STUFF. make: also when this world did not have it before. */
  key(is: string, make = false): string | undefined {
    if (is === 'carrots' || is === 'beans' || is === 'seeds') return is
    const had = this.#m?.matter.byIs(is)?.id
    if (had || !make) return had
    const id = this.#m?.kindOf(FARM_KINDS[is as FarmStuff], this.#b.now())
    if (id) this.words()
    return id
  }
  /** What a key is, for the farm. */
  is(key: string | undefined): string { return key === undefined ? '' : key.startsWith('~') ? this.#m?.matter.byId(key)?.is ?? '' : key }
  /** His other words for them. "A grain of sand" stays sand. */
  words(): void {
    const m = this.#m?.matter
    if (!m) return
    for (const [is, words] of Object.entries(ALSO)) { const id = m.byIs(is)?.id; if (id) m.also(id, words) }
    const ears = m.byIs('dry grain ears')?.id ?? m.byIs('grain ears')?.id
    if (ears && !m.byIs('grain')) m.also(ears, ['grain', 'grains', 'wheat']) // he has not seen it loose yet
    const sand = m.byIs('sand')?.id
    if (sand && m.byIs('grain')) m.also(sand, ['grain of sand', 'grains of sand', 'sand grain', 'sand grains'])
  }
  /** All that is in his paws and beside him. */
  have(): Have {
    const s = this.#b.state, out: Have = {}
    for (const g of [s.carry, ...this.#heaps().map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n
    return out
  }
  #heaps() { const s = this.#b.state; return s.heaps.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < 3) }
  n(is: string): number { const k = this.key(is); return k ? this.have()[k] ?? 0 : 0 }
  use(key: string, n: number): void {
    const s = this.#b.state, less = (has: State['carry'], m: number) => { const { [key]: b, ...rest } = has; return b && b.n > m ? { ...has, [key]: { ...b, n: b.n - m } } : rest }
    let left = n
    const c = Math.min(left, s.carry[key]?.n ?? 0)
    if (c) { s.carry = less(s.carry, c); left -= c }
    for (const h of this.#heaps()) { const m = Math.min(left, h.has[key]?.n ?? 0); if (m > 0) { s.heaps = s.heaps.map(o => (o.id === h.id ? { ...o, has: less(o.has, m) } : o)).filter(o => Object.keys(o.has).length); left -= m } }
  }
  start(act: Action, hours: number, then: Then): void { const now = this.#b.now(); this.#b.start({ kind: 'try', act, start: now, until: now + Math.max(4000, hours * HOUR), then }) }
  /** What he names of this list, by what it is, and how many of it he has and means. */
  named(t: Try): { key: string; is: string; n: number }[] {
    const have = this.have(), out: { key: string; is: string; n: number }[] = []
    for (const o of t.things) {
      let p = parse(o)
      if ((!p || (!have[p.what] && this.is(p.what) === 'grain')) && EARS.test(o)) { const ears = ['dry grain ears', 'grain ears'].map(is => this.key(is)).find(k => k && have[k]); if (ears) p = { what: ears, n: p?.n ?? 0 } } // the grain is still in its ears
      if (p && have[p.what]) out.push({ key: p.what, is: this.is(p.what), n: Math.min(have[p.what]!, p.n || have[p.what]!) })
    }
    return out
  }

  /** From the ear to the bread, and what he cooks and dries of the field. undefined: it is not mine. */
  works(t: Try): string | undefined {
    const [word = '', ...rest] = t.action.toLowerCase().trim().split(/\s+/), all = this.named(t), get = (...is: string[]) => all.find(o => is.includes(o.is)), text = [rest.join(' '), t.on, t.where, t.idea].filter(Boolean).join(' ')
    if (!all.length) return
    const s = this.#b.state, now = this.#b.now(), fire = s.fires.some(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < 2.2), stones = all.filter(o => (stuff(o.key).hard ?? 0) >= 0.5 || ['stone', 'flat stone'].includes(o.key)).length, here = this.have()
    const others = (...is: string[]) => all.filter(o => !is.includes(o.is) && !stuff(o.key).hard && !stuff(o.key).tool && o.key !== 'pot')
    // The grains come out of the dry ears.
    const wetEars = get('grain ears'), ears = get('dry grain ears')
    if ((wetEars || ears) && /^(thresh|hit|beat|rub|press|crush|pound|shake|use|stamp|roll|strip)$/.test(word) && !others('grain ears', 'dry grain ears', 'stick', 'pole').length) {
      if (!ears) { this.start('hit', 0.1, { event: 'Tried something. It did not work' }); return 'The grains sit fast in the ears. They are soft, and a little white juice comes out.' }
      const n = Math.min(ears.n, 8), key = this.key('grain', true)!
      this.use(ears.key, n); this.start('hit', 0.1 + 0.06 * n, { event: 'Threshed grain', good: { [key]: n, grass: Math.max(1, Math.round(n / 3)) }, skill: 'gardening', much: 0.01 })
      return 'The dry ears break open. The grains jump out and lie in a heap, and the light husks fly away in the wind. The empty straw stays.'
    }
    const grain = get('grain')
    if (grain && all.length === 1 && (/^(thresh|winnow)$/.test(word) || THRESH.test(text) || (word === 'blow' && !FIRE.test(text)))) return 'The grains lie loose already. No ear and no husk is left on them.'
    if (grain && /^(cook|burn|roast|fry|heat|bake|boil)$/.test(word) && fire && !others('grain').length) { this.start('cook', 0.1, { event: 'Tried something. It did not work' }); return 'The grains get hot and jump. Some are brown now, and they are as hard as before.' }
    const loose = grain ?? get('flour')
    if (loose && all.length === 1 && (word === 'dry' || (/^(hang|spread|lay|put)$/.test(word) && AIR.test(text) && !FIRE.test(text)))) return `The ${stuff(loose.key).many.replace(/^\w+ of /, '')} is dry already, and it stays as it is.`
    if (grain && /^(grind|rub|crush|hit|press|pound|mill|use|roll)$/.test(word) && !others('grain').length) {
      const flat = here['flat stone'] ?? 0, round = (here.stone ?? 0) + (here.flint ?? 0)
      if (!flat || (flat < 2 && !round)) { this.start('rub', 0.05, { event: 'Tried something. It did not work' }); return stones || flat || round ? 'The grains jump away to the sides. Under the stone one breaks, and it is white inside.' : 'The grains are hard. They roll away between your paws.' }
      const n = Math.min(grain.n, 6), key = this.key('flour', true)!
      this.use(grain.key, n); this.start('rub', 0.1 + 0.09 * n, { event: 'Crushed grain to flour', good: { [key]: n }, skill: 'cooking', much: 0.01 })
      return 'The grains crack between the stones. You rub for long, and they become a fine white flour.'
    }
    const flour = get('flour'), dough = get('dough'), heat = /^(bake|cook|burn|roast|fry|heat)$/.test(word) || (/^(put|lay|place|spread|press|use|lean|stack|hang|throw)$/.test(word) && FIRE.test(text))
    if (dough && heat) {
      if (!fire) { this.start('cook', 0.05, { event: 'Tried something. It did not work' }); return 'No fire burns here. The dough stays soft and cold.' }
      const n = Math.min(dough.n, 4), key = this.key('flat bread', true)!, stone = (here['flat stone'] ?? 0) > 0 && !/\bash(es)?\b/i.test(text)
      this.use(dough.key, n); this.start('cook', 0.3 + 0.1 * n, { event: 'Baked flat bread', good: { [key]: n }, skill: 'cooking', key: 'cooked' }); this.#b.proud(6)
      return `${stone ? 'The flat stone is hot at the edge of the fire. The dough hisses on it, and gets brown spots.' : 'The dough lies in the hot ash. It swells a little, and its skin gets hard and brown. You knock the ash off.'} It smells warm and good.`
    }
    if (dough && word === 'press' && all.length === 1) { this.start('press', 0.05, { event: 'Pressed the dough flat' }); return 'The dough gets flat and round under your paws. It is soft and cold, and it sticks a little.' }
    if (flour && (/^(mix|stir|press|knead|wet|make|use|pour|roll|float|blend|combine|rub|stack|spread|put)$/.test(word) && (WETS.test(`${text} ${t.things.join(' ')}`) || (/^(mix|stir|knead|wet|make|pour|blend|press)$/.test(word) && !SAVES.test(text))) || heat) && !others('flour', 'grain').length) {
      const pot = !!here.pot && /\b(pot|water)\b/i.test([text, ...t.things].join(' ')), water = waterNear(s.x, s.z, BESIDE) || (pot && waterNear(s.x, s.z, 6)) || s.built.some(b => b.what === 'stone basin' && (b.water ?? 0) > 0.03 && Math.hypot(b.x - s.x, b.z - s.z) < BESIDE)
      if (!water) { this.start('press', 0.05, { event: 'Tried something. It did not work' }); return heat && fire ? 'A little of the flour falls into the heat, and it is black at once. It is only dust, and nothing holds it together.' : 'The flour is dry. It runs between your claws, and nothing holds it together. There is no water here.' }
      if (flour.n < 2) return 'It is so little flour that it only sticks to your paws.'
      const n = Math.min(4, Math.floor(flour.n / 2)), key = this.key('dough', true)!
      this.use(flour.key, n * 2); this.start('press', 0.1 + 0.04 * n, { event: 'Made dough', good: { [key]: n }, skill: 'cooking', much: 0.01 })
      return 'The flour takes the water, and it sticks to your paws. You press it for some time, and then it is one soft, smooth lump.'
    }
    // Soft over the fire. In a pot with other food the old way of the pot goes on.
    const raw = get('potato', 'onion', 'cabbage', 'dry beans')
    if (raw && (/^(cook|roast|burn|bake|boil|fry|grill)$/.test(word) || (/^(put|lay|place|spread|stack|lean|hang|throw|use)$/.test(word) && FIRE.test(text) && !AIR.test(text)))) {
      if (all.some(o => o !== raw && !!stuff(o.key).food && !['potato', 'onion', 'cabbage', 'dry beans'].includes(o.is))) return
      if (!fire) return
      const done: Have = {}
      let n = 0
      for (const o of all.filter(o => ['potato', 'onion', 'cabbage', 'dry beans'].includes(o.is))) { const m = Math.min(o.n, 6 - n); if (m < 1) continue; n += m; this.use(o.key, m); done[o.is === 'dry beans' ? 'cooked beans' : this.key(`cooked ${o.is}`, true)!] = m }
      this.start('cook', 0.25 + 0.05 * n, { event: `Cooked ${stuff(raw.key).many.replace(/^\w+ of /, '')} over the fire`, good: done, skill: 'cooking', key: 'cooked' })
      return { potato: 'The skin gets black, and inside they are soft and yellow like the sun in the evening. They smell of earth and smoke.', onion: 'The sharp smell goes away, and a sweet one comes. They are soft and brown.', cabbage: 'The leaves get soft and dark, and steam comes out between them.', 'dry beans': 'They are hard for a long time, and then they are soft.' }[raw.is]!
    }
    // In the sun and the wind.
    const damp = wetEars ?? get('beans')
    if (damp && all.length === 1 && (word === 'dry' || (/^(hang|spread|lay|put)$/.test(word) && AIR.test(text) && !FIRE.test(text)))) {
      if (rainAt(now, s) > 0.1 && exposure(s.built, s.x, s.z).rain > 0.3) return big('the rain falls on them. They only get wetter.')
      if (!fire && !isLight(now, s)) return 'The night air is cool and damp. They stay as they are.'
      const n = Math.min(damp.n, 10), key = this.key(damp === wetEars ? 'dry grain ears' : 'dry beans', true)!
      this.use(damp.key, n); this.start('dry', 0.8 + 0.05 * n, { event: damp === wetEars ? 'Dried grain ears' : 'Dried beans', good: { [key]: n }, skill: 'cooking', key: 'dried' })
      return damp === wetEars ? 'The wind goes through the ears, and they get pale and light. They rustle when you touch them.' : 'The beans get small and hard, and they rattle in your paw.'
    }
    return
  }
}
