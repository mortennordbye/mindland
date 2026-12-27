/**
 * Wood and his bare paws: he breaks dead branches off a tree, he bends and breaks a stick, and he cuts at a piece of wood that shall become a thing.
 * trying.ts asks here before the forms, because the forms only know what becomes of stuff. The answers are facts of what the wood does.
 */
import { actOf, namesIn, parse, plainOf, stuff, type Action, type Have } from '../shared/craft.ts'
import { DEAD } from '../shared/gets.ts'
import { grows } from '../shared/grow.ts'
import { wished } from '../shared/own.ts'
import type { Then } from '../shared/state.ts'
import type { Tree } from '../shared/terrain.ts'
import type { Body } from './making.ts'
import { deadWords } from './firewood.ts'
import type { Try } from './trying.ts'

/** left: how many times something still comes off this tree with his paws. tree: the one within his reach, first one where something is left. took: it came off now. none: the words when no dead branches are within his reach. far: the same when no pine is. */
type Paws = { body: Body; have: () => Have; do: (act: Action, hours: number, then: Then) => void; fail: (act: Action, says: string, hours: number) => string; left: (tree: Tree) => number; tree: () => Tree | undefined; took: (tree: Tree) => void; none: () => string; far: () => string; gets: (got: Have) => string }
/** Words for what paws do with wood, and words for the parts of a tree that they reach. */
const BREAKS = /^(snap|break|crack|pull|tear|rip|bend|twist|pluck|split)$/, TAKES = /^(take|get|collect|gather|pick)$/, BRANCH = /\b(branch|branches|twigs?)\b/, BARK = /\bbark\b/
const MAKES = /^(make|build|craft|construct|create|form|shape)$/, PIECES = /\b(pieces?|half|halves|parts?|firewood|kindling|wood|chips?|short|shorter|smaller|length)\b/, CARVED = /\b(hooks?|bowls?|cups?|dish|plates?|mugs?|spoons?|forks?|combs?|figures?|figurines?|statue|toys?|dolls?|whistles?|flutes?|pipes?|pegs?|pins?|needles?|buttons?|beads?|handles?|masks?|dice)$/, HOLLOW = /\b(bowl|cup|dish|plate|mug|pot|spoon)\b/
const HITS = /^(hit|strike|knock|kick|cut|chop|saw)$/, PINE = /^((?:the |a |this |that |old |big |small |nearest )*)(?:pine|fir)(?: tree)?(?= beside me$| here$|$)/i
/** One piece, and not "4 logs" or "sticks". */
const single = (o: string) => { const k = parse(o); return !k || !!stuff(k.what).tool || (k.n <= 1 && !/s$/.test(o.trim())) }

export class Woodwork {
  #p: Paws
  constructor(paws: Paws) { this.#p = paws }

  /** What he sees, or the same try in words that the forms know. */
  before(t: Try): Try | string {
    const tree = this.#p.tree(), word = t.action.toLowerCase().trim().split(/\s+/)[0]!, off = !tree && grows('home') && (HITS.test(word) || BREAKS.test(word)) ? [...t.things, t.on ?? ''].find(o => PINE.test(o)) : undefined
    if (off !== undefined) return this.#p.far()
    if (tree && grows('home') && (HITS.test(word) || BREAKS.test(word))) t = { ...t, things: t.things.map(o => o.replace(PINE, '$1tree')), ...(t.on && { on: t.on.replace(PINE, '$1tree') }) } // the pine beside him is the tree
    const idea = (t.idea ?? '').toLowerCase(), at = `${t.on ?? ''} ${t.where ?? ''}`.toLowerCase(), said = `${t.things.join(' ')} ${at} ${idea}`.toLowerCase()
    const all = this.#p.have(), has = t.things.map(o => parse(o)?.what).filter((k): k is string => !!k && !!all[k]), edge = Object.keys(all).some(k => (stuff(k).sharp ?? 0) > 0), tool = has.some(k => stuff(k).hard || stuff(k).tool)
    const home = grows('home') && !tool, bare = !tool && !namesIn(t.idea ?? '').some(o => o.first)
    // With "home": "cut dead branches" and "break sticks on the pine" are what his paws do with the dead ones. An edge that he names cuts the living ones, as before.
    if (home && word !== 'split' && (HITS.test(word) || BREAKS.test(word) || TAKES.test(word))) {
      const from = (what: string) => deadWords(`${what} on ${at}`) === 'dead', dead = (!all.stick || /\bdead\b/.test(said) || BRANCH.test(said)) && (from(t.things.join(' ')) || (HITS.test(word) && !edge && from(`${idea} on ${t.things.join(' ')}`)))
      if (dead) return tree ? this.branches(tree) : this.#p.none()
    }
    if (tree && !tool && (BREAKS.test(word) || TAKES.test(word) || /^(peel|strip|scrape)$/.test(word))) {
      if (BARK.test(said) && !all.bark) {
        if (edge) return { ...t, action: 'cut', on: `the bark of the tree` }
        this.#p.body.face([tree.x, tree.z])
        return this.#p.fail('cut', 'The bark sits tight on the wood. Your claws only leave thin lines in it.', 0.1)
      }
      if (word !== 'split' && ((BRANCH.test(said) && (!all.stick || /\b(tree|dead)\b/.test(said))) || (BREAKS.test(word) && !t.things.some(o => parse(o)) && /\btree\b/.test(`${t.things.join(' ')} ${at}`.toLowerCase())))) return this.branches(tree)
    }
    // A piece of wood that he holds.
    const wood = has.length === 1 && ['stick', 'pole', 'log'].includes(has[0]!) ? has[0]! : undefined
    if (wood && bare && BREAKS.test(word) && word !== 'split' && !/\b(stones?|rock|axe|flint)\b/.test(at)) return this.#bends(wood)
    const thing = has.some(k => stuff(k).burns && stuff(k).stiff) && has.every(k => stuff(k).burns ? stuff(k).stiff : stuff(k).sharp) ? has.find(k => stuff(k).burns)! : undefined, want = wished(t.idea ?? ''), name = want?.sure ? want.name : HOLLOW.exec(idea)?.[0]
    if (thing && name && !PIECES.test(name) && (MAKES.test(word) ? CARVED.test(name) && t.things.every(single) : actOf(word, t.idea ?? '', all) === 'cut')) return edge ? this.#carves(thing, name) : this.#p.fail('cut', DENT, 0.1)
    return this.#asMade(t, word, has, want?.sure === true, all)
  }

  /** The thin dead ones low on the trunk come off without a tool. They are only sticks, and there are few. */
  branches(tree: Tree): string {
    this.#p.body.face([tree.x, tree.z])
    if (this.#p.left(tree) < 1) return this.#p.fail('hit', 'The dead branches that you reach are gone from this tree. The living ones bend, and they do not break off.', 0.05)
    this.#p.took(tree)
    const good: Have = { ...DEAD.good }
    this.#p.do('hit', DEAD.hours, { good, event: 'Broke dead branches off a tree', skill: 'crafting', much: 0.01 })
    return `You pull at a thin dead branch low on the trunk. It breaks off with a dry crack, and then some more. The thick ones do not move. ${this.#p.gets(good)}`
  }
  #bends(wood: string): string {
    return this.#p.fail('hit', wood === 'stick' ? 'The stick bends and cracks in the middle. Its two halves still hold together on one side, and it is a stick as before.' : wood === 'pole' ? 'The pole bends a little and springs back. It is too thick for your paws.' : 'You pull at the log and push on it. It is far too thick to break.', 0.05)
  }
  /** Of one piece of wood comes a plain form that he knows, or only chips. */
  #carves(wood: string, name: string): string {
    return this.#p.fail('cut', `Chips fall on your feet. The edge follows the lines in the wood and not your paw. There are some flat places on the ${plainOf(wood).replace(/s$/, '')} now, and it does not look like ${/s$/.test(name) ? '' : /^[aeiou]/.test(name) ? 'an ' : 'a '}${name}.`, 0.5)
  }
  /** "Make a hat of grass": the word says nothing about the paws, so the stuff decides what they do. */
  #asMade(t: Try, word: string, has: string[], sure: boolean, all: Have): Try {
    if (!MAKES.test(word) || !sure || !has.length || has.every(k => stuff(k).food) || actOf(word, t.idea ?? '', all)) return t
    const every = (f: (k: string) => unknown) => has.every(f), laces = has.some(k => (stuff(k).bend ?? 0) > 0.5)
    const act: Action = every(k => (stuff(k).bend ?? 0) > 0.5) ? 'weave' : has.some(k => stuff(k).sticky) ? 'press' : laces ? 'tie' : every(k => stuff(k).hard) ? 'stack' : 'tie'
    return { ...t, action: act }
  }
}
/** Nothing here is sharp. */
const DENT = 'The wood only gets a dent. Nothing here cuts it.'
