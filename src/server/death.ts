/**
 * Danger, fear, age and death: what his body tells him at each step, and the one place where his life ends.
 * What makes him weak is in src/shared/body.ts, how old he is and which step he is at in src/shared/age.ts.
 * He dies only from his own life. While his mind cannot act because of us, "waits" holds his body, and nothing here goes on.
 */
import { DANGER, GREY, GROWN, mostHealth, OLD, stepOf, WEAK, yearsOf, type Died, type Step } from '../shared/age.ts'
import { ground, type Pt } from '../shared/land.ts'
import { homeAt, homesOf, outOf, walkable } from '../shared/made.ts'
import { course, killer } from '../shared/body.ts'
import { isDeed } from '../shared/speech.ts'
import { live, poseAt, roundAt, type State } from '../shared/state.ts'
import { deathOf, setDeath } from './revisions.ts'

/** What he knows of death from the start, as everybody does. A fact of life, no advice. */
export const KNOWS = ' Everything that lives gets old and dies one day: the trees, the animals, and you too. A body without water, food or warmth dies much sooner. What comes after death, nobody has told you.'

const goes = (s: State, now: number) => course(s.body, roundAt(s, now, s))
/** What his body tells him about his life now. Facts, as he feels them. */
export function tells(s: State, now: number): string[] {
  const step = stepOf(s), up = goes(s, now) === 'better', fear = s.body.fear ?? 0
  const how: Record<Step, string> = {
    well: '', dead: '',
    weak: up ? 'You are weak, but a little strength comes back.' : 'You are weak. Your legs are heavy.',
    danger: up ? 'You are still very weak. Your paws shake, but it does not get worse any more.' : 'You are very weak. It is hard to stand, and your paws shake. Your body is close to its end.',
    dying: up ? 'You were almost dead. You can hardly stand, but your breath is deeper than before.' : 'You are dying. It gets dark before your eyes, your legs give way, and your breath is short. You are still here.',
  }
  const afraid = fear < 25 ? '' : (step === 'dying' || step === 'danger') && fear >= 65 ? 'Your heart beats hard and fast. You are afraid to die.' : fear >= 38 ? 'Your heart beats fast. You are afraid.' : 'You are uneasy, and your ears turn to each sound.'
  return [how[step], afraid].filter(Boolean)
}
/** How old he feels. */
export function ageWords(s: State, now: number): string {
  const y = yearsOf(s, now)
  if (y < GROWN) return 'You are young.'
  if (y < GREY) return 'You are grown up, and your body is as strong as it can be.'
  if (y < OLD) return 'You are getting old. The hair on your face turns grey, and your legs are slower than before.'
  return mostHealth(s, now) >= WEAK - 1 ? 'You are old. Your face is grey, your steps are slow and you tire soon.' : 'You are very old. Your face is white, and each morning your body has less strength than the morning before.'
}
/** With so little strength he cannot build, cut or dig. He can still walk some steps, eat, drink and make a fire. */
export const tooWeak = (s: State, act: string) => stepOf(s) === 'dying' && /^(tie|stack|lean|cut|dig|weave|hang|build)$/.test(act)
export const NO_STRENGTH = 'Your paws shake and let it fall. There is not enough strength in them.'
export const FEW_STEPS = 12 // metres that a dying body goes before it sits down

const RISEN = 5 // of his health
/** What happened to him between two looks: the events, and if his body wakes him. */
export function turned(s: State, now: number): { event: string; wakes: boolean } | undefined {
  const step = stepOf(s), why = goes(s, now) === 'age' ? 'old age' : killer(s.body, roundAt(s, now, s)), far = step === 'dying' ? 2 : step === 'danger' ? 1 : 0
  if (far > s.brink && why) { s.brink = far; return { event: far === 2 ? `Was almost dead from ${why}` : `Was in danger from ${why}`, wakes: true } }
  if (s.brink && !far && s.body.health >= Math.min(DANGER + 10, mostHealth(s, now) - 1)) { const was = s.brink === 2 || s.events.findLast(e => isDeed(/^Was (in danger|almost dead) from/, e.text))?.text.startsWith('Was almost'); s.brink = 0; return { event: was ? 'Was alive and out of danger, after he was almost dead' : 'Was out of danger', wakes: false } }
  if (s.brink === 2 && far < 2 && s.body.health >= RISEN) s.brink = 1 // he is some way from the end. If he falls again, it is told again and wakes him
  return undefined
}

/** Is his life over at this moment? Only when his own time goes on. */
export const over = (s: State) => !s.died && !s.waits && !!s.woke && s.body.fade >= 1

/** A place for the grave: where he lies, or in front of the house, the hut or the water that he died in. */
function graveFor(s: State, at: Pt): Pt {
  const land = walkable(s.built), free = ([x, z]: Pt) => !land.blocked(x, z) && !homeAt(s.built, x, z, 0.6) && ground(x, z) > -0.3
  const home = homeAt(s.built, ...at, 0.6), from = home ? outOf(home, 1.2, 3) : at
  for (let r = 0; r < 14; r += 0.5) for (let a = 0; a < 6.28; a += 0.7) { const p: Pt = [from[0] + Math.sin(a) * r, from[1] + Math.cos(a) * r]; if (free(p)) return p }
  return at
}
/** The end of his life. The note on the disk comes first, so that a crash cannot bring him back. */
export function die(dir: string, s: State, now: number): State {
  const why = killer(s.body, roundAt(s, now, s)) ?? 'illness', p = poseAt(s, now), a = s.activity
  setDeath(dir, { at: now, why })
  return laid(s, { at: now, why, grave: graveFor(s, [p.x, p.z]) }, p, a.kind === 'sleep' ? a.on : undefined)
}
function laid(s: State, died: Died, p: { x: number; z: number; heading: number }, bed?: string): State {
  const has = Object.keys(s.carry).length > 0
  return {
    ...s, x: p.x, z: p.z, heading: p.heading, died, waits: null, brink: 0, unheard: [], news: [], habits: { ...s.habits, doing: null },
    activity: { kind: 'sleep', start: died.at, until: Number.MAX_SAFE_INTEGER, bed: !!bed, ...(bed && { on: bed }) }, // his eyes are closed, and nothing wakes him
    holding: null, items: s.items.map(i => (i.id === s.holding ? { ...i, x: p.x + 0.4, z: p.z + 0.3 } : i)), built: s.built.some(b => b.held) ? s.built.map(b => (b.held ? { ...b, held: undefined, x: p.x + 0.8, z: p.z + 0.5 } : b)) : s.built,
    carry: {}, heaps: has ? [...s.heaps, { id: `h${s.made + 1}`, x: p.x - 0.6, z: p.z + 0.4, has: s.carry }] : s.heaps, made: s.made + (has ? 1 : 0),
  }
}
/** At a start: the note and the world must say the same. A crash can come between the two. */
export function agree(dir: string, s: State): State {
  const d = deathOf(dir)
  if (d && !s.died) { const at = d.at || s.body.at, p = poseAt(s, at); return laid(s, { at, why: d.why, grave: graveFor(s, [p.x, p.z]) }, p) }
  if (s.died && !d) setDeath(dir, { at: s.died.at, why: s.died.why })
  return s
}
