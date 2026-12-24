/** His own drive: how used he is to things, what he likes to do, and how cared-for his place is. Pure: no disk, no clock. */
import { DAY } from './clock.ts'
import type { Built } from './made.ts'

/** How used he is to one thing. n fades by half in HALF. at: the last time. */
export type Habit = { n: number; at: number }
export type Liking = { n: number; liked: number; at: number }     // liked: -1 to 1, a slow mean of how he felt after it
export type DriveFile = { v: 1; used: Record<string, Habit>; acts: Record<string, Liking>; care: { at: number; level: number } }
export const HALF = 10 * DAY         // 10 of his days
export const MOST_USED = 2000        // names. The one that he met longest ago goes
export const FLOOR = 0.08            // the least share of joy that an old thing still gives
export const fresh: () => DriveFile = () => { throw new Error('not built yet') }
/** 0: new to him. It grows with each meeting and fades with time. */
export function usedTo(h: Habit | undefined, now: number): number { throw new Error('not built yet') }
/** The joy that this meeting gives, and the file after it. much: what it would give when it is new. Pure. */
export function met(d: DriveFile, name: string, much: number, now: number): { much: number; drive: DriveFile } { throw new Error('not built yet') }
/** 0 to 1. High when little that he met in the last days was new, and his fun is low. */
export function boredom(d: DriveFile, fun: number, now: number): number { throw new Error('not built yet') }
/** A fact about himself, or nothing. No advice. */
export function boredWords(level: number, was: number): string | undefined { throw new Error('not built yet') }
/** After an act: how he felt goes into what he likes. kind: 'walk', 'look', 'gather', or the action of a try, or the skill of what he made. */
export function did(d: DriveFile, kind: string, pleased: number, now: number): DriveFile { throw new Error('not built yet') }
export function likes(d: DriveFile, kind: string): number { throw new Error('not built yet') } // -1 to 1
/** How cared-for the place round a point is, 0 to 1: how many different things stand within 30 m, how whole they are, and how much of the ground is laid or coloured. */
export function careAt(built: readonly Built[], x: number, z: number, laid?: (x: number, z: number) => boolean): number { throw new Error('not built yet') }
export function careWords(now: number, was: number): string | undefined { throw new Error('not built yet') }
