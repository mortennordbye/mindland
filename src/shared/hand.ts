/**
 * What the hand of the owner leaves in the world: weather for a time, things that burn, things under leaves, and what it did. The acts are in src/server/hand.ts.
 * The windows and the world work out the same from it, also for a moment of the past. He is never told whose hand it was.
 */
import { MINUTE } from './clock.ts'
import type { Built, Heap } from './made.ts'
import type { Item, Row } from './state.ts'

export type SkyKind = 'rain' | 'sun' | 'wind' | 'fog' | 'bow' | 'star'
/** A weather or a wonder that was sent, and its time. It always ends. */
export type Sky = { kind: SkyKind; from: number; until: number }
const RISE = 2 * MINUTE
/** How much of it there is now, 0 to 1. It comes and goes slowly. */
export const skyAt = (kind: SkyKind, now: number, sky?: Sky[]) => (sky ?? []).reduce((most, o) => (o.kind === kind && now > o.from && now < o.until ? Math.max(most, Math.min(1, (now - o.from) / RISE, (o.until - now) / RISE)) : most), 0)

export type ListName = 'items' | 'built' | 'heaps'
/** One thing in one of the lists of the world. */
export type Piece = { list: 'items'; o: Item } | { list: 'built'; o: Built; rows?: Row[] } | { list: 'heaps'; o: Heap }
/** A thing that burns because of the hand. fire: its flames in the list of fires. heat: 0 to 1. eaten and all: hours of burning that are over, and that it takes. */
export type Burn = { fire: string; list: ListName; of: string; from: number; at: number; heat: number; eaten: number; all: number; deed: number; to?: number; site?: string; home?: string } // to: until when its flames go by themselves. site, home: of which home it is a part, and what that home is
/** Under leaves: it is there, but he does not see it until he is close. behind: what the leaves lie at. */
export type Hid = { id: string; x: number; z: number; behind: 'tree' | 'bush' | ''; pieces: Piece[]; deed: number }
/** One act of the hand. fact: what he was told when he saw it. took: his next thought about it. */
export type Deed = { id: number; at: number; act: string; text: string; strange?: true; seen?: number; fact?: string; took?: string; undone?: number }
/** Something is not as he knew it, and he has not seen it yet. far: from so many metres he sees it. */
export type Sign = { of: string; kind: 'gone' | 'here' | 'fire' | 'other'; x: number; z: number; far: number; text: string; deed: number; name?: string } // name: of a thing that is gone
export type Pocketed = { id: string; name: string; at: number; x: number; z: number; pieces: Piece[] }
/** was and is: before the act, and after it. When it is another now, he has touched it. */
export type Undo = { deed: number; until: number; changes: { list: ListName; id: string; was: Piece | null; is: string | null }[]; pocket?: Pocketed[]; hid?: Hid[]; sky?: Sky[]; signs: Sign[]; fires: string[] }
/** An act that waits until he looks away, and its end. key: two asks that are the same in all have the same one. made: his own things that the owner said yes for. */
export type Waiting = { ask: Ask; key: string; until: number; text: string; made: string[] }
export type Ask = { act: string; of?: string; x?: number; z?: number; what?: string; n?: number; words?: string; gift?: boolean; sure?: boolean }
/** Only the page behind the scenes has this. waits: not there when nothing waits. gifts: what is in a leaf that he has not opened. */
export type HandState = { log: Deed[]; pocket: Pocketed[]; signs: Sign[]; undo: Undo[]; gifts: Record<string, { find?: string; name?: string; what?: string; n?: number }>; last?: number; waits?: Waiting[] }
export const freshHand = (): HandState => ({ log: [], pocket: [], signs: [], undo: [], gifts: {} })

const OWN = ' You made it with your own paws.'
export const madeIt = (text: string) => text + OWN
const STRANGE = /(is|are) not where (it|they) (stood|lay)\.|not there before\.$|^Under the leaves .+ lies? |stood somewhere else before\.|lay somewhere else before\.|in (its|their) old place again\.| (is|are) (broken|taken apart)\. (Its|Their) (parts|pieces) lie | burns?\. Smoke comes up from (it|them)\.|^Black ash lies where |black on one side\. The flames are gone\.|^Found .+ in a leaf$/
const STAR = 'A star falls across the sky, and then it is gone.'
export { STAR }
/** Is this one of the strange things that the hand did, as he saw it? For the count in his days, and for what a visitor may know. */
export const isStrange = (text: string) => STRANGE.test(text)
/** How strong the memory of it is: most for what he made himself. */
export const HAND_MARKS: [RegExp, number][] = [[/You made it with your own paws\.$/, 0.8], [STRANGE, 0.5], [/^A star falls across/, 0.45]]
/** The same fact as one beside him would say it. */
export const fromBeside = (text: string) => text.replace(OWN, '').replace(/\bYour\b/g, 'His').replace(/\byour\b/g, 'his')
