/**
 * Only with "knack": all that a work needs, fetched in one act. He walks to where he knows that it lies or grows, one kind after the other, takes it, walks back and lays it down there.
 * It has no paws of its own: each step is a walk, a gather or a put_down as he has them anyway, with their time. Between two steps a voice, an animal, a need that hurts or the night ends it.
 */
import type Anthropic from '@anthropic-ai/sdk'
import { groupIn, list, parse, plainOf, some, stuff } from '../shared/craft.ts'
import { homesOf, type Heap } from '../shared/made.ts'
import { grows } from '../shared/grow.ts'
import { isLight } from '../shared/seasons.ts'
import { hangsOn } from '../shared/store.ts'
import { isTrap } from './belly.ts'
import { between } from './knack.ts'
import { BESIDE } from './paws.ts'
import { mayTake, reasonIn } from './reasons.ts'
import { STAYS } from './spots.ts'
import { given, said } from './then.ts'
import type { World } from './world.ts'

const word = (description: string) => ({ type: 'string', description })
/** These words are tested: he takes it by himself when a work needs several things. */
export const BRING: Anthropic.Tool = {
  name: 'bring', description: 'Fetch things for a work or a place, and come back with them. You go to where you know that they lie or grow, one after the other, take them, walk back, and lay them down there.',
  input_schema: { type: 'object', additionalProperties: false, required: ['to', 'things'], properties: {
    to: word('The work or the place that you bring them to.'),
    things: { type: 'array', description: 'All that it needs and that is not there yet.', items: { type: 'object', additionalProperties: false, required: ['what', 'how_many'], properties: { what: word('The thing.'), how_many: { type: 'number', description: 'How many.' } } } },
  } },
}
/** Four poles are two walks with full paws, and one more is for the rest. After that he looks up and thinks again: a longer row would be half a day without a thought. */
const WALKS = 3
const TRIES = 3 // spots that he goes to for one kind
const FURTHEST = 150, MOST_KINDS = 6, MOST = 20 // metres, and what he can want in one act
const THERE = 2.5 // metres: so near he has come to it
type Pt = [number, number]
type Near = (name: string, input: Record<string, unknown>, free: () => void) => Promise<[string, boolean, boolean]>
type Want = { k: string; n: number; tries: number; why: string; at?: string } // at: the spot where he was for it last
const far = (a: { x: number; z: number }, [x, z]: Pt) => Math.hypot(a.x - x, a.z - z)
const HERE = /^(?:to )?(?:here|this (?:place|spot)|where (?:i|you) (?:am|are|stand)|the ground)?$/i, HOUSE = /\b(?:house|hut|cabin|posts?|beams?|rafters?|roof|walls?|floor|door)\b/i

/** What he wants, as he said it. The model can send text for the list, or "3 poles" as the thing. */
export function wanted(things: unknown): { what: string; n: number }[] {
  return given(things).flatMap(o => {
    const i = o && typeof o === 'object' ? (o as Record<string, unknown>) : { what: o }, what = said(i.what ?? i.thing), n = Number(i.how_many ?? 0)
    return what ? [{ what, n: Math.min(MOST, Math.max(1, Math.round(n >= 1 ? n : (parse(what)?.n ?? 0) || 1))) }] : []
  }).slice(0, MOST_KINDS)
}

export async function bring(world: World, near: Near, input: Record<string, unknown>): Promise<[string, boolean, boolean]> {
  const { tries } = world.making, s = () => world.state, has = (k: string) => s().carry[k]?.n ?? 0, named = (said(input.to) ?? '').replace(/^(?:to|at|on) /i, ''), all = wanted(input.things)
  if (!all.length) return ['Nothing happened. It was not clear which things.', false, false]
  // Where to. A work that he began has the pile for it. A place has not, and what he names and nobody knows is what he wants to begin.
  const bare = named.replace(/^(?:the|my) /i, ''), here = HERE.test(bare), b = here ? undefined : tries.workAt(bare) ?? (HOUSE.test(bare) ? tries.workAt('house') : undefined), house = !here && !b && HOUSE.test(bare) ? homesOf(s().built).find(h => h.kind === 'house') : undefined
  const at = b ? world.making.stand(b) : house ? world.making.stand(house.parts[0]!) : here ? undefined : world.standAt(bare), fire = /\bfire\b/i.test(bare)
  const basket = !!at && !b && !house && /\bbasket\b/i.test(bare) && !/\b(?:beside|by|near|next to|under|behind)\b.*\bbasket\b/i.test(named) // what he brings to his basket goes into it
  const stand: Pt = at ? [...at] : [s().x, s().z], where = !named || here ? undefined : /^(?:the|a|an|my|your) /i.test(named) ? named.replace(/^my /i, 'your ') : /^\p{Lu}/u.test(named) ? named : `the ${named}`, why = here || (at && !b && !house && !fire) ? undefined : reasonIn(where)
  const wants: Want[] = [], none: string[] = [], { woke } = s(), light = isLight(world.now(), s()), before = new Set(s().events), step = world.worst()?.step ?? 0, free = () => {}
  const lies = (h: Heap, k: string) => !!h.has[k] && far(h, stand) >= BESIDE && !s().built.some(b => b.id === h.in && (isTrap(b) || hangsOn(b))) && mayTake(s(), h, bare)
  /** Where he knows that it lies or grows, the nearest one first. A spot that was empty when he last saw it comes after all others: it grows again there. */
  const spot = (k: string): Pt | undefined => [tries.source(k, FURTHEST) ?? (s().heaps.some(h => lies(h, k)) ? undefined : tries.source(k, FURTHEST, 0)), ...s().heaps.filter(h => lies(h, k)).map((h): Pt => [h.x, h.z])].filter((p): p is Pt => !!p && far(s(), p) < FURTHEST).sort((a, b) => far(s(), a) - far(s(), b))[0]
  for (const { what, n } of all) {
    const k = parse(what)?.what ?? groupIn(what, k => has(k) || spot(k))?.what
    if (!k) { none.push(what); continue }
    const w = wants.find(w => w.k === k)
    if (w) w.n += n; else wants.push({ k, n, tries: 0, why: '' })
  }
  /** What ends it. dark: only the fetching, and he goes back with what he has. */
  let end = '', dark = false
  const ends = (): boolean => {
    const now = s(), need = world.worst()
    if (end) return true
    const by = between(world, { woke, events: before })
    if (by) end = by === 'voice' ? 'Somebody speaks to you.' : 'Something came between.'
    else if ((need?.step ?? 0) >= 3 && need!.step > step) end = HURTS[need!.key] ?? 'Your body wants something else first.'
    dark ||= light && !isLight(world.now(), now)
    return !!end
  }
  const go = async (to: Pt, name: string): Promise<boolean> => {
    if (far(s(), to) < 1) return !ends()
    world.goTo(to, name); await world.settled()
    return !ends() && far(s(), to) < THERE
  }
  const down = (k: string) => s().heaps.reduce((n, h) => n + (!h.in && far(h, stand) < BESIDE ? h.has[k]?.n ?? 0 : 0), 0), laid: Record<string, number> = {}, had = Object.fromEntries(wants.map(w => [w.k, has(w.k)]))
  let walks = 0, lost = false, fulls = false
  while (!end && !dark && !lost && walks < WALKS && wants.some(w => w.n > 0)) {
    let full = false
    for (const w of wants) {
      while (!full && !end && !dark && has(w.k) < w.n && w.tries < TRIES) {
        const p = spot(w.k)
        if (p && `${p}` === w.at && w.why) break // he was there just now, and it is empty
        if (!p) { w.why ||= `You know of no ${plainOf(w.k)} near you that you can take.`; break }
        w.at = `${p}`
        const d = far(s(), p) || 1, before_ = down(w.k), was = has(w.k), k = Math.min(0.5, d) / d
        if (!(await go([p[0] + (s().x - p[0]) * k, p[1] + (s().z - p[1]) * k], `the ${plainOf(w.k)}`))) { w.tries++; if (!end) w.why = `You did not get to the ${plainOf(w.k)}.`; continue }
        const [says] = await near('gather', { what: plainOf(w.k), how_many: w.n - has(w.k) }, free)
        await world.settled(); ends()
        const got = has(w.k) - was - Math.max(0, before_ - down(w.k))
        full = tries.room - tries.load < stuff(w.k).kg
        w.why = got > 0 || (FULL.test(says) && wants.some(o => o !== w && has(o.k) > 0)) ? '' : says // what is too much on top of the rest comes with the next walk, when his paws are empty
        if (has(w.k) < w.n && !full) w.tries++
      }
    }
    const holds = wants.filter(w => w.n > 0 && has(w.k) > 0)
    if (end || !holds.length) break
    walks++
    if (!(await go(stand, at && where ? where : 'the spot from before'))) { lost = !end; break }
    for (const w of holds) {
      const was = has(w.k), held = new Map(wants.map(o => [o, has(o.k)]))
      if (!was || w.n <= 0) continue
      const [says] = await near('put_down', { what: plainOf(w.k), how_many: Math.min(w.n, was), ...((tries.isHome(bare) || basket) && { on: bare }), ...(why && { for: why }), ...(grows('order') && { [STAYS]: true }) }, free)
      // A basket takes along what lies in it, and that is there then too.
      const n = was - has(w.k); for (const o of wants) { const m = held.get(o)! - has(o.k); if (m > 0) { laid[o.k] = (laid[o.k] ?? 0) + m; o.n -= m } }
      if (!n) { w.why = says; w.tries = TRIES }
      await world.settled()
      if (ends()) break
    }
    if (wants.every(w => w.n <= 0 || (w.tries >= TRIES && !has(w.k)))) break
    for (const w of wants) if (w.n > 0 && !w.why) w.tries = 0
    fulls ||= full
  }
  // What came of it, in the order in which it matters to him.
  const came = Object.entries(laid).filter(([, n]) => n > 0), now = s(), left = wants.filter(w => w.n > 0), hold = wants.filter(w => has(w.k) > 0 && (has(w.k) !== had[w.k] || w.n > 0)), out: string[] = []
  const inside = basket && came.every(([k, n]) => now.heaps.some(h => h.has.basket && far(h, stand) < BESIDE && (h.has[k]?.n ?? 0) >= n))
  if (named && !here && !at) out.push(`You see no ${bare.replace(/^your? /i, '')} yet${came.length ? ', so you brought it to where you stood' : ''}.`)
  if (came.length) out.push(`You walked back ${['', 'once', 'twice', 'three times'][walks] ?? 'many times'}. ${list(came.map(([k, n]) => some(n, k)))} ${inside ? (came.reduce((n, [, m]) => n + m, 0) > 1 ? 'are' : 'is') : came.reduce((n, [, m]) => n + m, 0) > 1 ? 'lie' : 'lies'} ${at ? `${inside ? 'in' : 'at'} ${where}` : 'there'} now${why && !(at && where && reasonIn(where) === why) ? `, for ${why}` : ''}.`)
  if (end) out.push(end)
  else if (dark && left.length) out.push('It became dark.')
  if (lost) out.push(`You did not get back to ${where ?? 'the spot from before'}.`)
  if (left.length) out.push(`${came.length ? 'Not there yet' : 'You brought nothing. Not there yet'}: ${list(left.map(w => some(w.n, w.k)))}.`, ...new Set(end ? [] : left.flatMap(w => (w.why ? [w.why] : []))))
  const other = Object.entries(now.carry).filter(([k]) => !wants.some(w => w.k === k))
  if (left.length && fulls && other.length && !end) out.push(`Your paws were full on the way, for you also hold ${list(other.map(([k, g]) => some(g.n, k)))}.`)
  if (none.length) out.push(`You know of no ${list(none.map(n => n.replace(/^(?:the|my|an?|some|\d+) /i, '')))} that you can take.`)
  if (hold.length && !now.died) out.push(`You still hold ${list(hold.map(w => some(has(w.k), w.k)))}.`)
  return [[...new Set(out)].join(' '), true, came.length > 0 || hold.length > 0]
}
const FULL = /^Your paws are full\b/
/** What he feels when a need ends it. */
const HURTS: Partial<Record<string, string>> = { food: 'Your belly hurts.', water: 'Your head hurts from thirst.', warm: 'You are so cold that it hurts.', sleep: 'You can hardly stay awake.', toilet: 'Your bladder hurts.', clean: 'Your skin burns.' }
