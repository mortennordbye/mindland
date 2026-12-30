/** What a part of the world must have that tells him facts and keeps a file of its own: things that hang, what he learns, what he knows of places, his paths, how the land answers, who else lives there, how fast his paws are. Each is behind its own switch, and grown.ts holds them. */
import type { Grow } from '../shared/grow.ts'
import type { State } from '../shared/state.ts'
import { aside, Unclear } from './faults.ts'
import type { Body } from './making.ts'
import type { Try } from './trying.ts'

/** One fact for him. key: the same fact has the same key. weight: 0 to 1, the heavier one is said first.
 *  spots: the places that it is about. Of two facts about one place he hears only the heavier one in a look, and the other one can come in a later look.
 *  again: after so many of his hours it may be said again; not given: never, until the key changes. */
export type Fact = { key: string; text: string; weight: number; again?: number; spots?: readonly (readonly [number, number])[] }

/** What a part gets from the world. In the constructor body.state is not there yet: what needs it waits for the first pulse. */
export type Lends = { dir: string; body: Body }

/** One part. All of it is behind its switch. */
export type Part = {
  readonly name: Grow
  /** The facts that are true now. It changes nothing, and it is fast. */
  tell(s: State, now: number): Fact[]
  /** These keys reached him. */
  told(keys: readonly string[], now: number): void
  /** A try of his. undefined: it is not mine. */
  attempt?(t: Try): string | undefined
  /** At each pulse and after each change. event: the text of the event, when there was one. Not when he is dead or has not begun. */
  pulse?(s: State, now: number, event?: string): void
  /** What a window gets. Small. The same object as long as nothing changed. */
  shows?(): unknown
  held(by: number): void
  wentBack(now: number, by: number): void
  /** Stops what still runs. It writes nothing: his files can be older ones by now. */
  close(): void
}

/** What he wants to keep, to dry, to store or to hang is never used up by a part that has another use for it: "put flour in the basket, keep it for the winter" makes no dough. */
export const SAVES = /\b(keep\w*|kept|stor(e|es|ed|ing)|sav(e|es|ed|ing)|safe|hide|hid(den|ing)|dry|dries|dried|drying|hang\w*|later|winter|tomorrow|cold day)\b/i

const broken = new WeakSet<Part>()
/** Asks a part for something. After a fault it is quiet until the next start, and his world goes on. */
export function asked<R>(p: Part, what: () => R): R | undefined {
  if (broken.has(p)) return
  let r: R | undefined
  let his: Unclear | undefined // he said it so that nobody can read it: that is no fault of the part, and he hears it
  if (!aside(p.name, () => { try { r = what() } catch (e) { if (!(e instanceof Unclear)) throw e; his = e } })) { broken.add(p); return }
  if (his) throw his
  return r
}
