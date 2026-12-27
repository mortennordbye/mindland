/**
 * The birches, rowans, dead trees and large bushes in his life: when they come, how they grow, and how he sees and names them. Only with "birch". Where they stand is in shared/grove.ts.
 * grove.json in the folder of his life holds when they came and what is gone, and nothing else: an older program does not read it. It has the time of each step, so a picture of the past has the plants of that time.
 */
import { join } from 'node:path'
import { DAY } from '../shared/clock.ts'
import { isYoung } from '../shared/felled.ts'
import { animalSpots } from '../shared/animals.ts'
import { bushShare, KNOWN, newBushesNear, newTreesNear, plantsOf, roseOpen, STANDS, STEP_DAYS, stands, treeShare, TREE_STEPS, type Bush, type Grove } from '../shared/grove.ts'
import { asMade, bushesNear, ground, plantedNow, putGrove, treesNear, type Pt, type Tree } from '../shared/land.ts'
import { grows } from '../shared/grow.ts'
import { distanceTo } from '../shared/made.ts'
import { sourceOf } from '../shared/nature.ts'
import { isLight, yearAt } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { openedLand, PIECE } from '../shared/terrain.ts'
import { CELL } from '../shared/trails.ts'
import type { Body } from './making.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

type Wear = Readonly<Record<string, number>> // how much his feet wore each metre, see trails.ts
const PATH = 0.15 // some walks over the same metre: there begins a path. Where he went one time there is none
const SEEN = 40 // metres round each step of his: so far he knows each tree
const SEES = 9 // metres: so near he sees what kind of tree it is
const off = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z)

// ---- how they come and grow

/** The spots where he was, as far as anybody knows: his steps in the ground, what he took and built, and the places that he saw from near. */
function steps(s: State, wear: Wear): Pt[] {
  const out: Pt[] = [[s.x, s.z], [openedLand().at[0], openedLand().at[1]]]
  for (const k of Object.keys(wear)) { const [a, b] = k.split(',').map(Number); out.push([(a! + 0.5) * CELL, (b! + 0.5) * CELL]) }
  for (const id of Object.keys(s.taken)) { const o = sourceOf(id); if (o) out.push([o.at[0], o.at[1]]) }
  for (const o of [...s.built, ...s.heaps, ...s.fires, ...s.items]) out.push([o.x, o.z])
  for (const o of s.seen.own) out.push(o.at)
  return out.filter(p => p.every(Number.isFinite))
}
/** The first moment of these plants in a life. */
export function begin(s: State, now: number, wear: Wear): Grove {
  const all = steps(s, wear), known = new Set<string>(), n = Math.ceil(SEEN / KNOWN) + 1
  for (const p of new Set(all.map(([x, z]) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`))) {
    const [a, b] = p.split(',').map(v => (Number(v) + 0.5) * 6) as [number, number], i = Math.floor(a / KNOWN), j = Math.floor(b / KNOWN)
    for (let q = j - n; q <= j + n; q++) for (let k = i - n; k <= i + n; k++) { const dx = Math.max(k * KNOWN - a, 0, a - (k + 1) * KNOWN), dz = Math.max(q * KNOWN - b, 0, b - (q + 1) * KNOWN); if (Math.hypot(dx, dz) < SEEN) known.add(`${k},${q}`) }
  }
  const g: Grove = { at: now, up: 0, home: [...known].flatMap(k => k.split(',').map(Number)), gone: [], steps: [now] }
  return { ...g, gone: inHisWay(s, g, wear) }
}
/** Those that stand where something of his is or where he walks: on his things, his fires, ground that he dug or cleared, a path, the place in front of a landmark, and where an animal comes out. They are gone, because he keeps such a place free. A path that his feet make later keeps the shoots away too. later: only the shoots give way, because what stands stays. But when the switch was off for some time he could build where one stood, and then his thing is there. */
export function inHisWay(s: State, g: Grove, wear: Wear = {}, later = false): string[] {
  const gone = new Set(g.gone), pieces = new Set<string>(), spots: { x: number; z: number; r: number }[] = []
  for (let k = 0; k < g.home.length; k += 2) pieces.add(`${Math.floor((g.home[k]! * KNOWN) / PIECE)},${Math.floor((g.home[k + 1]! * KNOWN) / PIECE)}`)
  const add = (x: number, z: number, r: number) => { spots.push({ x, z, r }); pieces.add(`${Math.floor(x / PIECE)},${Math.floor(z / PIECE)}`) }
  for (const b of s.built) if (!b.held) add(b.x, b.z, 2.6)
  for (const o of s.fires) add(o.x, o.z, 2)
  for (const o of [...s.heaps, ...s.items]) add(o.x, o.z, 1.2)
  for (const o of s.seen.own) add(...o.at, 1.6)
  for (const o of plantedNow()) add(o.x, o.z, 1.6)
  for (const p of Object.values(s.seen.places)) { add(...p.spot, 1.2); add(...p.stand, 1.4) }
  add(...openedLand().at as Pt, 3)
  const { den, door, water, rounds } = animalSpots()
  for (const p of [den, door, water.stand, ...rounds.map(o => o.at)]) add(...p, 1.2)
  const feet = new Set(Object.keys(wear).filter(k => wear[k]! >= PATH)), walked = (x: number, z: number, r: number) => { const n = Math.ceil((r + 0.4) / CELL); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (feet.has(`${Math.floor(x / CELL) + a},${Math.floor(z / CELL) + b}`)) return true; return false }
  const dug = (x: number, z: number) => [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) => Math.abs(ground(x + a!, z + b!) - asMade(() => ground(x + a!, z + b!))) > 0.04)
  for (const key of pieces) {
    const [i, j] = key.split(',').map(Number) as [number, number], { trees, bushes } = plantsOf(i, j)
    for (const o of [...trees, ...bushes]) {
      const r = 'r' in o ? o.r : o.trunk
      const standing = later && stands(o, 'kind' in o)
      if (standing ? s.built.some(b => !b.held && off(b, o.x, o.z) < 4 && distanceTo(b, o.x, o.z) < r) || s.fires.some(f => off(f, o.x, o.z) < r) : !gone.has(o.id) && (spots.some(p => off(p, o.x, o.z) < p.r + r) || dug(o.x, o.z) || (feet.size && walked(o.x, o.z, r)))) gone.add(o.id)
    }
  }
  return gone.size === g.gone.length ? (g.gone as string[]) : [...gone]
}

/** What each kind is when he meets the first one. */
const FIRST: Record<'birch' | 'rowan' | 'dead' | Bush['kind'], string> = {
  birch: 'A birch stands here. Its bark is white, with thin dark marks.', rowan: 'A rowan stands here, a thin tree with smooth grey bark.', dead: 'A dead tree stands here. Its wood is grey, and it has no bark.',
  hazel: 'A hazel grows here, a large bush with many straight stems.', rose: 'A wild rose grows here, a wide bush with thorns on its stems.', willow: 'A willow grows here at the water, a bush with long thin twigs.',
}
type GroveFile = { v: 1 } & Grove
const sound = (g: Partial<GroveFile> | undefined): g is GroveFile => !!g && Number.isFinite(g.at) && Number.isInteger(g.up) && g.up! >= 0 && g.up! <= TREE_STEPS && [g.home, g.gone, g.steps].every(Array.isArray) && g.home!.length % 2 === 0 && [...g.home!, ...g.steps!].every(Number.isFinite) && g.gone!.every(id => typeof id === 'string')
export class Groves implements Part {
  readonly name = 'birch' as const
  #b: Body
  #file: string
  #g: Grove | undefined
  #things = ''
  constructor(l: Lends) {
    this.#b = l.body; this.#file = join(l.dir, 'grove.json')
    const f = loadPart<GroveFile>(this.#file)
    if (sound(f)) { const { v: _, ...g } = f; this.#g = g }
    putGrove(this.#g)
  }
  get grove(): Grove | undefined { return this.#g }
  shows(): Grove | undefined { return this.#g }
  #set(g: Grove) { this.#g = g; putGrove(g); saveLater(this.#file, { v: 1, ...g } satisfies GroveFile); this.#b.changed() }

  tell(s: State, now: number): Fact[] {
    if (!this.#g || !isLight(now, s) || s.activity.kind === 'sleep') return []
    const out: Fact[] = [], seen = new Set<string>(), first = (kind: keyof typeof FIRST, o: { x: number; z: number }) => { if (!seen.has(kind)) { seen.add(kind); out.push({ key: `birch first ${kind}`, text: FIRST[kind], weight: 0.35, spots: [[o.x, o.z]] }) } }
    for (const t of treesNear(s.x, s.z, SEES)) if (t.model === 'birch' || t.model === 'rowan' || t.model === 'dead') first(t.model, t)
    for (const o of bushesNear(s.x, s.z, SEES)) first(o.kind, o)
    const small = [...newTreesNear(s.x, s.z, SEES).filter(o => !stands(o)), ...newBushesNear(s.x, s.z, SEES).filter(o => !stands(o, true))]
    if (small.length > 1 && yearAt(now, s).snow < 0.2) out.push({ key: 'birch shoots', text: 'Thin young trees and bushes come up out of the ground here.', weight: 0.45, spots: [[small[0]!.x, small[0]!.z]] })
    return out
  }
  told(): void {}
  /** The world stood still for so long: the next step waits too. */
  held(by: number): void { if (this.#g && by > 0) { this.#g = { ...this.#g, at: this.#g.at + by }; saveLater(this.#file, { v: 1, ...this.#g } satisfies GroveFile) } } // nobody sees a change, so no window hears of it
  wentBack(now: number, by: number): void { if (this.#g) this.#set(setBack(this.#g, now, by)) }
  close(): void {}
  /** These are no more. */
  ends(...ids: string[]): void { if (this.#g) this.#set({ ...this.#g, gone: [...new Set([...this.#g.gone, ...ids])] }) }

  pulse(s: State, now: number): void {
    const things = `${s.built.map(b => (b.held ? '' : b.id))}|${s.heaps.map(h => h.id)}|${s.fires.map(f => f.id)}|${s.seen.own.length}`
    if (!this.#g) {
      const trails = this.#b.grown?.part<Part & { reading: boolean; file?: { wear: Wear } }>('trails')
      if (trails?.reading) return // where he walked is not known yet
      this.#things = things
      return this.#set(begin(s, now, trails?.file?.wear ?? {}))
    }
    putGrove(this.#g)
    const wear = () => this.#b.grown?.part<Part & { file?: { wear: Wear } }>('trails')?.file?.wear ?? {}
    let g = this.#g
    if (things !== this.#things) { this.#things = things; const gone = inHisWay(s, g, {}, true); if (gone !== g.gone) g = { ...g, gone } }
    if (g.up < TREE_STEPS && now - g.at >= STEP_DAYS * DAY) {
      if (yearAt(now, s).snow > 0.2) g = { ...g, at: now - (STEP_DAYS - 1) * DAY } // it looks again tomorrow
      else if (s.activity.kind !== 'walk' && !this.#onHim(s, g)) g = { ...g, gone: inHisWay(s, g, wear(), true), up: g.up + 1, at: now, steps: [...(g.steps ?? []), now] }
    }
    if (g !== this.#g) this.#set(g)
  }
  /** Would one of them stand where he is, after this step? */
  #onHim(s: State, g: Grove): boolean {
    const near = (all: { x: number; z: number; r: number }[]) => all.some(o => off(o, s.x, s.z) < o.r + 0.4), tree = treeShare(g.up + 1), bush = bushShare(g.up + 1), pieces = plantsOf(Math.floor(s.x / PIECE), Math.floor(s.z / PIECE))
    return (tree >= STANDS && near(pieces.trees.map(t => ({ x: t.x, z: t.z, r: t.trunk * tree })))) || (bush >= STANDS && near(pieces.bushes.map(o => ({ x: o.x, z: o.z, r: o.r * bush }))))
  }
}

// ---- his words for them

type Named = { tree: RegExp; model: Tree['model'] } | { bush: RegExp; kind: Bush['kind'] }
const HOW = '(?:(?:nearest|next|another|other|different|new|big|small|tall|old|young|white|thin|wild|standing) )*'
const NAMES: Named[] = [
  { tree: new RegExp(`^${HOW}birch(es)?( trees?)?$`), model: 'birch' }, { tree: new RegExp(`^${HOW}rowans?( trees?)?$`), model: 'rowan' }, { tree: new RegExp(`^${HOW}(dead|grey) trees?$`), model: 'dead' },
  { bush: new RegExp(`^${HOW}hazels?( bush(es)?)?$`), kind: 'hazel' }, { bush: new RegExp(`^${HOW}roses?( bush(es)?)?$`), kind: 'rose' }, { bush: new RegExp(`^${HOW}willows?( bush(es)?)?$`), kind: 'willow' },
]
/** The kind that these words name: a tree, or a bush. undefined: none of them, or they are not in his land. */
export const namedTree = (t: string): Tree['model'] | undefined => { const n = grows('birch') ? NAMES.find(n => 'tree' in n && n.tree.test(t)) : undefined; return n && 'model' in n ? n.model : undefined }
export const namedBush = (t: string): Bush['kind'] | undefined => { const n = grows('birch') ? NAMES.find(n => 'bush' in n && n.bush.test(t)) : undefined; return n && 'kind' in n ? n.kind : undefined }
export const bushName = (k: Bush['kind']) => (k === 'rose' ? 'wild rose' : k)
/** One word for a tree. */
export const treeName = (t: Pick<Tree, 'model'>) => (t.model === 'pine' ? 'pine' : t.model === 'birch' ? 'birch' : t.model === 'rowan' ? 'rowan' : t.model === 'dead' ? 'dead tree' : 'tree')
/** What he sees of a tree of these kinds. undefined: it is another one. */
export function treeLook(t: Tree, now: number, s: State): string | undefined {
  const y = yearAt(now, s), young = isYoung(t), bare = y.leaves < 0.3
  if (t.model === 'birch') return `${young ? 'It is a young birch with a thin white trunk.' : 'The birch has white bark with thin dark marks.'} ${bare ? 'Its thin twigs are bare.' : `Its small ${y.fall > 0.5 ? 'yellow' : 'green'} leaves ${young ? 'move in the air' : 'hang on long thin twigs'}.`}`
  if (t.model === 'rowan') return `The rowan has smooth grey bark. ${bare ? 'Its twigs are bare.' : `Each of its ${y.fall > 0.5 ? 'yellow and red' : 'green'} leaves is made of many small ones in two rows.`}`
  if (t.model === 'dead') return 'The tree is dead, and it still stands. It has no bark and no leaves, and its wood is grey.'
  if (t.model === 'pine' && young) return 'It is a young tree with dark needles, and its branches go down to the ground.'
}
/** The nearest bush of this kind that he sees. */
export const bushOf = (s: { x: number; z: number }, kind?: Bush['kind'], r = 18): Bush | undefined => (grows('birch') ? bushesNear(s.x, s.z, r).filter(o => !kind || o.kind === kind).sort((a, b) => off(a, s.x, s.z) - a.r - off(b, s.x, s.z) + b.r)[0] : undefined)
export function bushLook(o: Bush, now: number, s: State): string {
  const y = yearAt(now, s), bare = y.leaves < 0.3, fall = y.fall > 0.5
  if (o.kind === 'hazel') return `Many straight stems of the hazel come out of one foot. ${bare ? 'They are bare.' : `Its leaves are round and ${fall ? 'yellow and brown' : 'soft'}.`}`
  if (o.kind === 'willow') return `The willow stands close to the water. ${bare ? 'Its long thin twigs are bare.' : `Its leaves are long and narrow${fall ? ', and they are yellow and brown' : ''}.`}`
  return `The stems of the wild rose bend over to all sides, and they have thorns. ${bare ? 'No leaves are on them.' : roseOpen(y) ? 'Pink flowers are open on it.' : fall ? 'Its leaves are yellow and brown.' : 'It has small green leaves and no flowers.'}`
}
/** "The bush", "the bushes": the nearest one that stands there, when he names no kind. */
export const anyBush = (s: { x: number; z: number }, t: string): Bush | undefined => (/^(\w+ ){0,2}(bush|bushes|shrubs?)$/.test(t) ? bushOf(s) : undefined)
/** The small ones that come up near him, when he names them. undefined: his words mean something else, or none is here. */
export function shootsLook(s: State, now: number, t: string): { text: string; at: Pt } | undefined {
  if (!grows('birch') || !/^(\w+ ){0,2}(shoots?|saplings?|young (trees?|bush(es)?|plants?))$/.test(t)) return
  const o = [...newTreesNear(s.x, s.z, SEES).filter(o => !stands(o)), ...newBushesNear(s.x, s.z, SEES).filter(o => !stands(o, true))].sort((a, b) => off(a, s.x, s.z) - off(b, s.x, s.z))[0]
  return o && { text: `The young plants are thin, and they bend when the wind comes. ${yearAt(now, s).leaves < 0.3 ? 'Their twigs are bare.' : 'Small leaves are on them.'}`, at: [o.x, o.z] }
}
/** A bush that his paws reach. */
export const bushAt = (s: { x: number; z: number }): Bush | undefined => { const o = bushOf(s, undefined, 4); return o && off(o, s.x, s.z) < o.r + 1.3 ? o : undefined }
