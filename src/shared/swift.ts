/** How much faster his work goes with a good tool and with practice. Only with "swift". The help of a tool comes from what it is like, never from its name. */
import { form, FORMS, stuff, STUFF, type Action, type FormName, type Mix, type Stuff } from './craft.ts'
import { distanceTo, homeAt, skillAt, type Built } from './made.ts'
import { does, isOwn, lifts, partsIn } from './own.ts'
import type { State } from './state.ts'

/** Never faster than so many times the work of bare paws. A part of a home that takes a tool goes at BARE without one, so with all of this it goes about three times as fast as the hours in its form. */
export const MOST_SWIFT = 5
/** With bare paws the ground and thick wood take longer than the hours in the form. */
export const BARE = 0.65
const CUTS = 3, DIGS = 2.4, THIN = 0.7 // what the best edge gives in thick wood, what the best digging tool gives, and how much of the first is left in thin wood
const PRACTISED = 1.1, SOON = 0.6 // what the best practice gives. The first times teach the most
const NEAR = 3 // metres: what counts as lying beside him, as in trying.ts

/** What a tool is like for this work, each from 0 to 1. edge: how well it cuts. digs: how well it opens the ground. */
type Like = { edge: number; digs: number }
/** The table of stuff says nothing about how these are made, so it stands here: a long stiff shaft with a point. */
const POINTED: Record<string, number> = { 'digging stick': 1, spear: 0.8 }
const HANDLE = 0.3 // what a shaft adds to an edge: the whole arm is in it

const like = (sharp: number, shaft: boolean, long: boolean): Like => ({ edge: Math.min(1, sharp + (sharp && shaft ? HANDLE : 0)), digs: sharp >= 0.5 ? (long ? 0.8 : 0.35) : 0 })
const ofStuff = (k: string): Like => { const s = stuff(k); return POINTED[k] ? { edge: 0, digs: POINTED[k] } : like(s.sharp ?? 0, false, (s.long ?? 0) >= 0.9) }
const shaftIn = (s: Stuff) => (s.long ?? 0) >= 0.5 && (s.stiff ?? 0) >= 0.5
function ofOwn(b: Built): Like {
  const parts = Object.keys(partsIn(b)).filter(k => STUFF[k]), best = parts.map(ofStuff), d = does(b), it = like(Math.max(0, ...parts.map(k => stuff(k).sharp ?? 0)), parts.some(k => shaftIn(stuff(k))), d.far)
  return { edge: it.edge, digs: Math.max(it.digs, ...best.map(o => o.digs)) }
}

export type Swift = { rate: number; by?: string; tool?: string; own?: string } // by: the thing that helps, in his words. tool: its kind of stuff. own: its number, when it is a thing that he invented
/** What helps him most with this act, of all that is in his paws, on him or beside him. */
function helps(s: State, much: (l: Like) => number): Swift {
  let best: Swift = { rate: 1 }
  const see = (l: Like, o: Omit<Swift, 'rate'>) => { const rate = 1 + much(l); if (rate > best.rate) best = { rate, ...o } }
  const h = homeAt(s.built, s.x, s.z, 0.8), heaps = s.heaps.filter(o => Math.hypot(o.x - s.x, o.z - s.z) < NEAR || (h && homeAt(s.built, o.x, o.z, 0.8)?.id === h.id))
  for (const g of [s.carry, ...heaps.map(o => o.has)]) for (const [k, b] of Object.entries(g)) if (b.n > 0 && STUFF[k]) see(ofStuff(k), { by: stuff(k).one, tool: k })
  for (const b of s.built) if (isOwn(b) && b.left <= 0 && lifts(b) && (b.held || distanceTo(b, s.x, s.z) < NEAR)) see(ofOwn(b), { by: b.name, own: b.id })
  return best
}
/** What this work is: the act that its tool does, and the main kind of stuff in each part of it. */
export const workOf = (what: FormName, mix: Mix) => { const f = form(what); return { what, act: f.tool ?? f.by[0]!, stuff: Object.values(mix).flatMap(m => m.of || []) } }
/** Thick wood takes a good edge, thin wood less of it, and all else none. */
export function woodIn(all: readonly string[]): 'thick' | 'thin' | undefined {
  const wood = all.filter(k => STUFF[k] && stuff(k).stiff).map(stuff)
  return wood.some(o => (o.heavy ?? 0) >= 0.3) ? 'thick' : wood.some(shaftIn) ? 'thin' : undefined
}
/** How much faster this work goes with what he has in his paws, on him or beside him, and with his practice: 1 (bare paws, no practice) to MOST_SWIFT. by: the thing that helps, in his words. It changes nothing. */
export function swift(s: State, work: { what: FormName | string; act: Action; stuff: readonly string[] }, now: number): Swift {
  const wood = work.act === 'cut' ? woodIn(work.stuff) : undefined, k = Object.hasOwn(FORMS, work.what) ? form(work.what as FormName).skill : 'building'
  const tool = work.act === 'dig' ? helps(s, l => DIGS * l.digs) : wood ? helps(s, l => CUTS * l.edge ** 2 * (wood === 'thick' ? 1 : THIN)) : { rate: 1 }
  return { ...tool, rate: Math.min(MOST_SWIFT, tool.rate * (1 + PRACTISED * skillAt(s.skills[k], now) ** SOON)) }
}
