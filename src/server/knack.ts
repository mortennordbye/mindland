/**
 * Only with "knack": what he did well three times his body does by itself when one piece is missing. He cooks and no fire burns: his paws light it first. He ties with a rope and has none: they twist it first.
 * Only one piece, only with stuff that lies beside him and is for nothing else, and only what he knows well. Each step is the act that he has anyway, and he reads all of it in the order in which it happened.
 */
import { actOf, parse, STUFF, stuff } from '../shared/craft.ts'
import { unwished } from '../shared/fire.ts'
import { exposure } from '../shared/made.ts'
import { rainAt } from '../shared/seasons.ts'
import type { State, Way } from '../shared/state.ts'
import { notHis } from './pace.ts'
import { BESIDE } from './paws.ts'
import { FIRE_NEAR, ON_FIRE } from './trying.ts'
import type { World } from './world.ts'

const WELL = 3, SPARKS = 2, STICKS = 4 // times that he did it, and so often he tries to get a flame
const ROPE = /\b(?:ropes?|cords?|strings?|twine)\b/i
const NO_FIRE = /\b(?:no|not|never|without|later|tomorrow|before)\b|n't\b/i
type Answer = [says: string, ok: boolean, worked: boolean]
type Does = (name: string, input: Record<string, unknown>) => Promise<Answer>

const known = (s: State, key: Way['key']) => s.ways.filter(w => w.key === key).sort((a, b) => b.times - a.times || b.at - a.at)
const well = (s: State, key: Way['key']) => known(s, key).reduce((n, w) => n + w.times, 0) >= WELL
/** What came between two steps, so that his body does no more by itself. */
export function between(world: World, was: { woke: number; events: ReadonlySet<unknown> }): 'voice' | 'came' | undefined {
  const s = world.state
  return s.unheard.length ? 'voice' : s.died || s.woke !== was.woke || s.waits || s.activity.kind !== 'idle' || notHis(s.events.filter(e => !was.events.has(e)).map(e => e.text)).length ? 'came' : undefined
}

/** What is missing for this act and what his body can do about it. undefined: nothing, or it is no thing that he knows well. */
export function missing(world: World, name: string, input: Record<string, unknown>): 'fire' | 'rope' | undefined {
  const s = world.state, { tries } = world.making, str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : ''), things = name === 'put_down' ? [str('what')] : Array.isArray(input.things) ? input.things.filter((t): t is string => typeof t === 'string') : []
  if ((name !== 'try' && name !== 'put_down') || world.state.activity.kind !== 'idle') return
  const on = str('on').trim().toLowerCase(), wish = `${str('action')} ${str('idea')} ${str('where')}`, act = name === 'try' ? actOf(str('action'), str('idea'), {}) : ON_FIRE.test(on) ? 'cook' : undefined, kinds = things.map(t => parse(t)?.what), near = (p: { x: number; z: number }, far: number) => Math.hypot(p.x - s.x, p.z - s.z) < far
  if (act === 'cook') {
    if ((on && !ON_FIRE.test(on)) || unwished(wish).no || NO_FIRE.test(wish)) return // beside it, in the sun or without a flame is something else
    const have = tries.have('fire food')
    if (!well(s, 'fire') || !kinds.some(k => k && have[k] && STUFF[`cooked ${k}`]) || s.fires.some(f => f.until > world.now() && near(f, FIRE_NEAR)) || rainAt(world.now(), s) * exposure(s.built, s.x, s.z).rain > 0.2) return // in the rain no spark lives, and he does not even try
    return known(s, 'fire').some(w => w.by === 'hit') && sparkOf(world) ? 'fire' : undefined // he strikes it as he does. Without stones, sticks or dry grass he hears as always that no fire burns
  }
  if (act !== 'tie' || !well(s, 'rope') || !things.some(t => ROPE.test(t) || parse(t)?.what === 'rope') || things.some(t => /\bor\b/i.test(t)) || tries.have().rope) return
  if (kinds.some(k => k && k !== 'rope' && !tries.have()[k])) return // something else is missing too
  return ropeOf(world) ? 'rope' : undefined
}
/** What he strikes a fire with: two hard stones, one handful of dry fine stuff, and sticks. His poles and logs are for building, and no hand takes them for this. */
function sparkOf(world: World): string[] | undefined {
  const { tries } = world.making, have = tries.have('fire food'), all = Object.keys(have), stones = all.filter(k => stuff(k).hard && !stuff(k).tool).sort((a, b) => Number(b === 'flint') - Number(a === 'flint')), fine = all.filter(k => stuff(k).tinder && !stuff(k).food && tries.dry(k)).sort((a, b) => stuff(b).tinder! - stuff(a).tinder!)[0]
  const [a, b] = stones, hard = a && b ? [`1 ${a}`, `1 ${b}`] : a && have[a]! >= 2 ? [`2 ${a}`] : undefined
  return hard && fine && have.stick ? [...hard, `1 ${fine}`, `${Math.min(STICKS, have.stick)} stick`] : undefined
}
/** The stuff that lies here for a rope as he made it before. */
function ropeOf(world: World): { by: string; k: string; n: number } | undefined {
  const have = world.making.tries.have('rope')
  return known(world.state, 'rope').flatMap(w => { const k = w.of[0]!, n = w.took?.[k] ?? Math.ceil(3 / (stuff(k).bend || 1)); return w.of.length === 1 && (have[k] ?? 0) >= n ? [{ by: w.by, k, n }] : [] })[0]
}

/** His body does the missing piece. says: what his paws did. goes: the act itself can come now. */
export async function first(world: World, what: 'fire' | 'rope', does: Does): Promise<{ says: string[]; goes: boolean }> {
  const s = () => world.state, was = { woke: s().woke, events: new Set(s().events) }, says: string[] = []
  const one = async (input: Record<string, unknown>) => { const [t] = await does('try', input); says.push(t); await world.settled(); return !between(world, was) }
  if (what === 'rope') { const o = ropeOf(world); return o ? { goes: (await one({ action: o.by, things: [`${o.n} ${o.k}`], idea: 'a rope' })) && !!world.making.tries.have().rope, says } : { says, goes: true } }
  const burns = () => s().fires.some(f => f.until > world.now() && Math.hypot(f.x - s().x, f.z - s().z) < BESIDE)
  for (let i = 0; i < SPARKS && !burns(); i++) { const things = sparkOf(world); if (!things || !(await one({ action: 'hit', things, idea: 'a fire' }))) return { says, goes: false } }
  return { says, goes: burns() }
}
