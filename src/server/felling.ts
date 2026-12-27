/**
 * He cuts down a whole tree. It is a work of some hours, and the cut stays as deep as it is when he stops. At the end the tree falls away from him or down the slope, and a stump and its wood lie there.
 * trying.ts asks here before the forms. A tree where something of his stands does not come down, and the largest ones never do. What is left of the land is in shared/felled.ts.
 */
import { BIRDS, birdAt, stayOf } from '../shared/animals.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { namesIn, parse, stuff, type Action, type Have } from '../shared/craft.ts'
import { JOY } from '../shared/drive.ts'
import { grows } from '../shared/grow.ts'
import { newTreesNear } from '../shared/grove.ts'
import { broad, GROWN, hoursOf, isDown, share, STEP_DAYS, tall, tooBig, isYoung, type Felled } from '../shared/felled.ts'
import { blocked, ground, putFelled, treesNear, type Pt } from '../shared/land.ts'
import { distanceTo, halfOf, outOf, treeNear, type Heap } from '../shared/made.ts'
import { yearAt } from '../shared/seasons.ts'
import type { Groves } from './grove.ts'
import type { Activity, Then } from '../shared/state.ts'
import { squaresNear } from '../shared/stories.ts'
import { wished } from '../shared/own.ts'
import type { Tree } from '../shared/terrain.ts'
import { placeOf } from '../shared/work.ts'
import { called } from './begun.ts'
import type { Body } from './making.ts'
import type { Try } from './trying.ts'

/** left: how much of its low branches or of its bark is there still, 0 to 1. */
type Paws = { body: Body; have: () => Have; worn: (tool: string, much: number) => void; lay: (k: string, n: number, into: Heap) => void; rate: () => number; do: (act: Action, hours: number, then: Then) => void; fail: (act: Action, says: string, hours: number) => string; left: (tree: Tree, bark: boolean) => number; practised: () => void; news: (says: string) => void; free: (event: string) => void }
const STRETCH = 2, WEARS = 0.06 // hours before he looks up, and what an hour takes from the axe
const MANY = 60, MOST = 240 // trees in the list: from the first number on it lets go of what nobody misses, and the second one it never passes. One tree needs hours and is back after a season, so he hardly comes there
const FAR = 2.4 // metres to the tree that he goes on with
/** Only these words cut. "Make", "get" or "split" near a trunk is work with something else. */
const CUTS = /^(fell|cut|chop|hack|hew|saw|axe)$/
/** A tree, and not only a part of it. */
const T = '(tree|trunk|pine)s?(?! ?(s )?(branch|branches|bark|twigs?|leaves|fruits?|nuts?|roots?|stump|house)\\b)'
/** He says that all of it comes down. This counts also when he names what he wants of it. */
const DOWN = new RegExp(`\\bfell(ing)? (?!asleep)|\\bfell$|\\bdown (?!from)((the|this|that|a|an|one|my|whole|small|big|old|young|thin|tall|dead|nearest) )*${T}\\b|\\b${T} (all the way |right )?down\\b|\\b${T} ((to|will|shall|should|would|can|must) )?(falls?|comes? down|topples?)\\b`)
/** "Cut it down": the tree, when he names no part of it as the thing that he is at. */
const IT_DOWN = /\b(cut|chop|hack|hew|saw)(ing)? (it )?down$|\b(cut|chop|hack|hew|saw)(ing)? it down\b/
const WHOLE = new RegExp(`\\b(whole|entire|complete) ${T}\\b|\\b(through|deeper into|further into) ((the|this|whole) )*${T}\\b`), TRUNK = /\btrunk\b/, TREE = new RegExp(`\\b${T}\\b`)
/** Parts of a tree and other stuff at it, and what else an edge does at a trunk. */
const PART = /\b(branch|branches|twigs?|sticks?|poles?|bark|leaves|fruits?|firewood|kindling|vines?|resin|sap|nuts|grass|reeds?|ferns?|moss|flowers?|herbs|berries|roots?|mushrooms?|nest|ropes?|swing|boards?|shavings)\b/
const MARK = /\b(marks?|carve|sign|signs|letters?|words?|names?|pictures?|faces?|steps?|holes?|hollow|smooth|sharpen|sharp|test|try|sounds?|drum|hang|pattern|lines?|notch|thin|chips?|crumbs)\b/, NOT = /\b(not|never|without|no|instead of|fallen|lying)\b/
/** What his paws go on with, when he says only that he goes on. */
const ON = /^((the|my|this|that|a|at|on|of|in|with|begun|open|half|whole|big|small|old|down) )*(tree|trunk|pine|cut|cutting|felling|chopping|tree trunk|cut (in|on|of) the (tree|trunk)|cutting (down )?(the |this )?(whole )?(tree|trunk)( down)?|chopping (down )?(the |this )?(tree|trunk)( down)?|felling (the |this )?(tree|trunk))$/

/** A birch and a rowan are trees for the axe. Without them in his land these are only words. */
export const asTree = (t: string) => (grows('birch') ? t.replace(/\b(birch(es)?|rowans?|saplings?)( trees?)?\b/g, 'tree') : t)

export class Felling {
  #p: Paws
  constructor(paws: Paws) { this.#p = paws }
  get #s() { return this.#p.body.state }
  get #now() { return this.#p.body.now() }
  #far(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }
  #of(t: { x: number; z: number }): Felled | undefined { return this.#s.woods?.find(f => f.x === t.x && f.z === t.z) }
  #put(f: Felled) {
    const s = this.#s, rest = (s.woods ?? []).filter(o => o.x !== f.x || o.z !== f.z)
    // Only what nobody misses goes from a long list: a cut that he left, and then a tree that is nearly as before and has nothing in its way. A stump never goes, because the whole tree would stand there at once.
    if (rest.length >= MANY) { const left = rest.filter(o => !isDown(o)).sort((a, b) => a.at - b.at)[0] ?? rest.find(o => (o.up ?? 0) >= GROWN - 1 && !this.#taken(o)); if (left) rest.splice(rest.indexOf(left), 1) }
    s.woods = [...rest, f]; putFelled(s.woods)
  }

  /** undefined: he does not mean a whole tree. */
  attempt(t: Try): string | undefined {
    const word = t.action.toLowerCase().trim().split(/\s+/)[0]!, plain = (o = '') => asTree(o.toLowerCase().replace(/[^\p{L} ]+/gu, ' ').replace(/ +/g, ' ').trim())
    if (!CUTS.test(word)) return
    // What he cuts is something else: a log, a pole, grass.
    if (t.things.some(o => { const k = parse(o)?.what; return k ? !stuff(k).tool : !TREE.test(plain(o)) && !/^(axe|knife|stone|edge|blade|paws?|claws?|hands?)$/.test(plain(o).split(' ').at(-1)!) })) return
    const idea = plain(t.idea), at = [t.action, ...t.things, t.on, t.where].map(plain).filter(Boolean), said = [...at, idea], any = (r: RegExp) => said.some(o => r.test(o))
    if (word !== 'fell' && (!any(TREE) || any(NOT))) return
    const tree = treeNear(this.#s.x, this.#s.z), begun = tree && this.#of(tree), else_ = any(PART) || any(MARK) || namesIn(t.idea ?? '').length > 0 || (!!wished(t.idea ?? '')?.sure && !/\b(tree|trunk|pine|cut|cutting|deeper|through|wood|logs?|timber|fall|down)\b/.test(idea))
    const down = any(DOWN) || (any(IT_DOWN) && ![t.on, t.where].some(o => PART.test(plain(o))))
    if (word !== 'fell' && !down && (else_ || !(any(WHOLE) || any(TRUNK) || begun))) return
    if (!tree && newTreesNear(this.#s.x, this.#s.z, 2.2).length) return // only shoots stand here, see woodwork.ts
    if (!tree) return this.#p.fail('cut', 'There is no tree within reach.', 0.05)
    return this.#cut(tree, STRETCH, t.things.map(o => parse(o)?.what))
  }
  goOn(name: string, hours: number): string | undefined {
    const n = asTree(name.toLowerCase().trim()), all = treesNear(this.#s.x, this.#s.z, 4)
    if (n && !ON.test(n)) return
    const f = this.#s.woods?.filter(f => !isDown(f) && this.#far(f) < FAR).sort((a, b) => b.at - a.at)[0], tree = f && all.find(t => t.x === f.x && t.z === f.z)
    return tree && this.#cut(tree, Math.min(3, Math.max(0.25, hours)))
  }

  #cut(tree: Tree, hours: number, named: (string | undefined)[] = []): string {
    const p = this.#p, have = p.have(), axe = have['stone axe'] ? 'stone axe' : have['axe head'] ? 'axe head' : '', edges = Object.keys(have).filter(k => (stuff(k).sharp ?? 0) > 0).sort((a, b) => Number(named.includes(b)) - Number(named.includes(a)) || stuff(b).sharp! - stuff(a).sharp!), small = axe ? undefined : edges[0], was = this.#of(tree)
    p.body.face([tree.x, tree.z])
    if (tooBig(tree)) return p.fail('cut', `This tree is ${tree.model === 'great' ? 'much wider than you are long' : 'thicker than your arms reach'}. ${axe ? 'The axe takes thin chips from its skin, and under them the wood is hard and old. The tree does not feel it.' : 'It does not move.'}`, 0.2)
    if (was && isDown(was)) return p.fail('cut', 'The wood of this young tree is wet and tough. The axe sticks in it, and the tree only shakes.', 0.1)
    if (!axe) return p.fail('cut', small ? `You cut into the trunk, all round it. The cut gets as deep as your claws are long. Then the ${stuff(small).one} sits in the wood and goes no deeper, and the tree stands as before.` : 'The tree does not move. There is a small pale mark on the bark, and your paw hurts.', small ? 0.4 : 0.2)
    const no = this.#holds(tree) ?? (this.#way(tree) === undefined ? 'You look up along the trunk. On each side something of yours lies in the way, and the tree would come down on it.' : undefined)
    if (no) return p.fail('cut', no, 0.05)
    if (!was && this.#full) return p.fail('cut', 'Stumps stand in many places where you have been with the axe. You look up into this tree and lower the axe.', 0.05)
    const all = hoursOf(tree) / (p.rate() * (axe === 'stone axe' ? 1 : 0.6)), from = was?.cut ?? 0, rest = (1 - from) * all, long = rest < hours * 1.25 ? rest : hours, to = rest <= long + 1e-6 ? 1 : from + long / all
    p.do('cut', long, { event: 'Cut at a tree', skill: 'crafting', much: 0.03, tree: { x: tree.x, z: tree.z, edge: tree.trunk + 0.32, from, to } })
    p.body.changed()
    return `${from > 0.02 ? `You go on where the trunk is open. The cut goes ${deep(from)}.` : `You hit the trunk low down, again and again at the same place. The chips fly, and a pale mouth opens in the wood.`}${long > 1.4 ? ' It takes a long time.' : ''}`
  }

  /** Is there a tree within his reach that an axe brings down? */
  can(): boolean { const t = treeNear(this.#s.x, this.#s.z); return !!t && !this.#full && !tooBig(t) && !this.#of(t) && !this.#holds(t) && this.#way(t) !== undefined }

  /** Nothing in the longest list can go. */
  get #full() { return (this.#s.woods?.length ?? 0) >= MOST }
  /** Is something in the way of a tree that grows here? */
  #taken(f: Felled) { const s = this.#s; return s.built.some(b => !b.held && distanceTo(b, f.x, f.z) < 1.2) || this.#far(f) < 1.8 || s.heaps.some(h => Math.hypot(h.x - f.x, h.z - f.z) < 0.9) }

  /** What stands or lives at this tree, so that it cannot come down. */
  #holds(tree: Tree): string | undefined {
    const s = this.#s, b = s.built.find(b => !b.held && distanceTo(b, tree.x, tree.z) < tree.trunk + 1.5)
    if (b) return `The ${called(b)} is at this tree. ${/s$/.test(called(b)) && !/ss$/.test(called(b)) ? 'They' : 'It'} would come down with it.`
    const wild = s.wild.beasts, den = (kind: 'squirrel' | 'fox', r: number) => { const d = wild?.all[kind]?.den; return !!d && Math.hypot(d[0] - tree.x, d[1] - tree.z) < tree.trunk + r }
    if (wild?.nests.some(n => Math.hypot(n.tree[0] - tree.x, n.tree[1] - tree.z) < 0.1)) return 'High in this tree is a nest. You lower the axe.'
    if (den('squirrel', 0.6)) return 'Small claws have scratched the bark all the way up this tree. A squirrel lives in it. You lower the axe.'
    if (den('fox', 0.9)) return 'There is a hole at the foot of this tree, and it smells strongly of fox. You lower the axe.'
    if (squaresNear(tree.x, tree.z, 1).some(q => q.story?.kind === 'marks' && q.story.trail.some(([x, z]) => Math.hypot(x - tree.x, z - tree.z) < 0.1))) return 'Somebody cut signs into the bark of this tree, long ago. You lower the axe.'
  }
  /** The side of the tree where he stands. While he works, the place at the trunk where the window shows him. */
  #side(tree: Tree): number { const a = this.#s.activity, at = a.kind === 'try' && a.then.tree?.x === tree.x && a.then.tree.z === tree.z ? placeOf(this.#s) : undefined; return at ? at.turn + Math.PI : Math.atan2(this.#s.x - tree.x, this.#s.z - tree.z) }
  /** The side to which it falls: away from him, and more down the slope the steeper it is. Never on what he built. undefined: there is no free side. */
  #way(tree: Tree): number | undefined {
    const s = this.#s, off = this.#side(tree) + Math.PI, H = tall(tree), sx = ground(tree.x + 2, tree.z) - ground(tree.x - 2, tree.z), sz = ground(tree.x, tree.z + 2) - ground(tree.x, tree.z - 2), slope = Math.hypot(sx, sz) / 4, down = Math.atan2(-sx, -sz)
    // Points on the ground that his things cover. The whole crown comes down, so it must miss each of them.
    const points: Pt[] = [], homes = new Set<string>(), near = (o: { x: number; z: number }) => Math.hypot(o.x - tree.x, o.z - tree.z) < H + broad(tree, H / 2) + 4
    for (const b of s.built) {
      if (b.held || !near(b) || (b.site && homes.has(b.site))) continue
      if (b.site) homes.add(b.site)
      const [w, d] = halfOf(b), n = Math.ceil(w / 0.3), m = Math.ceil(d / 0.3)
      for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) points.push(outOf(b, (i / Math.max(1, n)) * w, (j / Math.max(1, m)) * d))
    }
    for (const o of [...s.fires.filter(f => f.until > this.#now), ...s.heaps]) if (near(o)) points.push([o.x, o.z])
    const free = (a: number) => points.every(([px, pz]) => { const x = px - tree.x, z = pz - tree.z, on = x * Math.sin(a) + z * Math.cos(a), side = Math.abs(x * Math.cos(a) - z * Math.sin(a)); return on < 0 || on > H + 0.5 || side > broad(tree, on) + 0.5 })
    let best: number | undefined, most = -Infinity
    for (let i = 0; i < 24; i++) {
      const a = off + (i * Math.PI) / 12, away = Math.cos(a - off)
      if (away < 0.17 || !free(a)) continue // never to the side where he stands
      const good = away + Math.min(1.6, slope * 4) * Math.cos(a - down)
      if (good > most) { most = good; best = a }
    }
    return best === undefined ? undefined : Math.round(Math.atan2(Math.sin(best), Math.cos(best)) * 1000) / 1000
  }

  /** The stretch is over, or something ended it. */
  end(a: Extract<Activity, { kind: 'try' }>): void {
    const p = this.#p, w = a.then.tree!, now = this.#now, tree = treesNear(w.x, w.z, 1).find(t => t.x === w.x && t.z === w.z), part = Math.min(1, Math.max(0, (now - a.start) / Math.max(1, a.until - a.start))), cut = w.from + (w.to - w.from) * part
    if (!tree) { p.free(''); return }
    const have = p.have()
    p.worn(have['stone axe'] ? 'stone axe' : 'axe head', WEARS * ((Math.min(now, a.until) - a.start) / HOUR))
    p.practised()
    const way = this.#way(tree), no = this.#holds(tree)
    const side = Math.round(Math.atan2(Math.sin(this.#side(tree)), Math.cos(this.#side(tree))) * 100) / 100
    if (cut < 0.995 || way === undefined || no) {
      this.#put({ x: tree.x, z: tree.z, cut: Math.round(Math.min(0.97, cut) * 1000) / 1000, at: now, way: way ?? 0, side })
      if (p.body.grown?.drives) p.body.enjoy('', JOY.stretch, `tree ${tree.x}`); p.body.proud(4)
      p.news(no ?? `You stopped. The cut goes ${deep(cut)}, and the tree still stands.`); p.free('Cut at a tree'); return
    }
    const got = this.#wood(tree)
    this.#put({ x: tree.x, z: tree.z, cut: 1, at: now, way, down: now, up: 0 })
    const [x, z] = this.#spot(tree), heap: Heap = { id: `h${++this.#s.made}`, x, z, has: {} }
    for (const [k, n] of Object.entries(got)) if (n) p.lay(k, n, heap)
    this.#birds(tree)
    p.body.proud(16); p.body.enjoy('fell a tree', p.body.grown?.drives ? JOY.made : 15)
    p.news(`The trunk creaks and cracks. The tree leans over, slowly and then fast, and falls ${Math.cos(way - side) < -0.6 ? 'away from you' : 'beside you'} with a loud crash. The ground shakes, and leaves and dust fly up. A stump is left. You cut the tree to pieces, and its wood lies in a heap beside you.`.replace(tree.model === 'pine' || tree.model === 'dead' ? 'leaves and dust' : '\0', tree.model === 'dead' ? 'dry splinters' : 'needles and dust'))
    p.free('Cut down a tree')
  }
  /** Where its wood lies: free ground within his reach, so far from him that no log lies on his tail, and not at the stump. */
  #spot(tree: Tree): Pt {
    const s = this.#s, off = Math.atan2(tree.x - s.x, tree.z - s.z), here = ground(s.x, s.z)
    const free = (x: number, z: number) => [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].every(([a, b]) => !blocked(x + a!, z + b!) && Math.abs(ground(x + a!, z + b!) - here) < 0.6) && Math.hypot(x - tree.x, z - tree.z) > tree.trunk + 0.9 && s.built.every(b => b.held || distanceTo(b, x, z) > 0.9) && s.heaps.every(h => Math.hypot(h.x - x, h.z - z) > 1) && s.fires.every(f => Math.hypot(f.x - x, f.z - z) > 1.3)
    for (const d of [1.7, 2, 2.3, 1.5]) for (const a of [1.6, -1.6, 2, -2, 1.2, -1.2, 2.5, -2.5, 3.1]) { const p: Pt = [s.x + Math.sin(off + a) * d, s.z + Math.cos(off + a) * d]; if (free(...p)) return p }
    return [s.x - Math.sin(off) * 1.3, s.z - Math.cos(off) * 1.3]
  }
  /** What is in it to carry. Branches and bark that he took before are not in it any more. */
  #wood(t: Tree): Have {
    if (isYoung(t)) { const some = this.#p.left(t, false); return { pole: 1, stick: 1 + Math.round(t.size * some), bark: this.#p.left(t, true) > 0.5 ? 1 : 0 } } // a thin one of the later trees
    if (t.model === 'dead') return { log: Math.floor(t.size / 3), pole: 1, stick: 2 + Math.round(t.size * this.#p.left(t, false)) }
    if (t.model === 'birch' || t.model === 'rowan') { const n = Math.max(1, Math.round((t.size - 2) * 0.45)), some = this.#p.left(t, false); return { log: n, pole: 1 + Math.round(n * some), stick: 3 + Math.round((n + 2) * some), bark: Math.round((n + 1) * this.#p.left(t, true)) } }
    const n = t.model === 'pine' ? 2 + Math.floor((t.size - 4) * 0.4) : t.model === 'olive' ? 2 + Math.round(t.size * 1.4) : 3 + Math.round(t.size * 3.5), some = this.#p.left(t, false)
    return { log: n, pole: 1 + Math.round(n * some), stick: 3 + Math.round((n + 2) * some), bark: Math.round((n + 1) * this.#p.left(t, true)) }
  }
  /** The birds that sit near it fly up. */
  #birds(t: Tree) { const s = this.#s, now = this.#now; for (let i = 0; i < BIRDS.length; i++) { const b = birdAt(s, i, now); if (b?.perch && Math.hypot(b.x - t.x, b.z - t.z) < 18) s.wild.flushed = { ...s.wild.flushed, [i]: [stayOf(i, now), Math.round(now)] } } }

  /** The world goes on: at each stump a young tree grows slowly. Not in the frost, and not where he stands or where something of his is. */
  tick(): void {
    const s = this.#s, now = this.#now
    putFelled(s.woods)
    const due = s.woods?.filter(f => isDown(f) ? now - f.at > STEP_DAYS * DAY : now - f.at > 4 * STEP_DAYS * DAY)
    if (!due?.length) return
    const cold = yearAt(now, s).snow > 0.2
    s.woods = s.woods!.flatMap(f => {
      if (!due.includes(f)) return [f]
      if (!isDown(f)) return [] // the bark closes over a cut that he left
      const dead = grows('birch') && newTreesNear(f.x, f.z, 0.1).find(t => t.model === 'dead')
      if (dead) { this.#p.body.grown?.part<Groves>('birch')?.ends(dead.id); return [] } // no young tree comes out of a dead one: its stump falls apart
      if (cold || this.#taken(f)) return [{ ...f, at: now - (STEP_DAYS - 1) * DAY }] // it looks again tomorrow
      const up = (f.up ?? 0) + 1
      return up >= GROWN ? [] : [{ ...f, up, at: now }]
    })
    if (!s.woods.length) delete s.woods
    putFelled(s.woods); this.#p.body.changed()
  }
  /** Facts for his eyes, of the nearest ones. */
  tell(where: (x: number, z: number) => string): string[] {
    const near = (this.#s.woods ?? []).filter(f => this.#far(f) < 9).sort((a, b) => this.#far(a) - this.#far(b)).slice(0, 3)
    return near.map(f => !isDown(f) ? `A tree is cut open low on its trunk (${where(f.x, f.z)}). The cut goes ${deep(f.cut)}, and the tree stands.` : `There is the stump of a tree that you cut down (${where(f.x, f.z)}).${!f.up ? '' : f.up < 3 ? ' Thin green twigs come out of it.' : share(f) < 0.4 ? ' A young tree grows out of it.' : ' A tree grows there again, smaller than the one before.'}`)
  }
}
/** How far the cut goes, in words. */
const deep = (k: number) => (k < 0.15 ? 'only a little way into the wood' : k < 0.4 ? 'less than half through' : k < 0.6 ? 'half through' : k < 0.85 ? 'more than half through' : 'almost through')
