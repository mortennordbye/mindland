/** The other raccoon: where her camp is, what stands there, and where she is at a time. The server and the page work out the same. Only with "other". */
import type { Pt } from './land.ts'
import type { Since } from './seasons.ts'
import type { State } from './state.ts'

export type Does = 'sleep' | 'sit' | 'tend' | 'walk' | 'forage' | 'drink' | 'watch'
export type CampThing = { what: 'fire ring' | 'bed of leaves' | 'frame' | 'cover' | 'drying rack' | 'heap'; x: number; z: number; turn: number; done: number } // done: 0 to 1
export type OtherShown = { camp: Pt; came: number; spots: Pt[]; ways: Pt[][]; wary: number; near?: { at: number; from: Pt }; known?: true }
// spots: water and up to 3 places where she forages. ways[i]: the way from the camp to spots[i], found once. wary: 0 to 1, from her trust. near: he came near at this time, from this side. known: he has seen the camp, so the map shows it.
/** A fair place for her camp: dry, even, free, 180 to 260 m from his home and from where his life began, water within 40 m, a way to it on foot, no place with a story within 30 m. undefined: the land has none; then she never comes. */
export function campFor(_s: State): Pt | undefined { return undefined }
/** What stands at her camp now: by the whole days since she came. Day 0: fire ring and bed of leaves. Day 3: a frame. Day 6: its cover. Day 12: a drying rack. Day 20 and on: nothing more for now. */
export function campAt(_o: OtherShown, _now: number): CampThing[] { return [] }
/** Where she is and what she does. By the hour, the weather and the day number, with chance(n, salt). When `near` is younger than half an hour of his, she stands at the far edge of the camp, turned to him. */
export function otherAt(o: OtherShown, _now: number, _life: Since): { x: number; z: number; heading: number; does: Does } { return { x: o.camp[0], z: o.camp[1], heading: 0, does: 'sit' } }
/** Her fire burns and gives smoke: in the morning and the evening, not in rain. */
export function smokes(_o: OtherShown, _now: number, _life: Since): boolean { return false }
/** He can see the smoke from here: it smokes, it is light, no rain or fog, he is under no roof and no thick trees, and it is within 420 m. */
export function seesSmoke(_o: OtherShown, _s: State, _now: number): boolean { return false }
/** Where her prints are in the mud today: at most 2 points at her water, never nearer than 60 m to his home. */
export function printsAt(_o: OtherShown, _now: number): Pt[] { return [] }
