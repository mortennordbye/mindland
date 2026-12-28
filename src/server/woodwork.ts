/**
 * Wood and his bare paws: he breaks dead branches off a tree, he bends and breaks a stick, and he cuts at a piece of wood that shall become a thing.
 * trying.ts asks here before the forms, because the forms only know what becomes of stuff. The answers are facts of what the wood does.
 */
import { actOf, namesIn, parse, plainOf, stuff, type Action, type Have } from '../shared/craft.ts'
import { DEAD, PEEL } from '../shared/gets.ts'
import { wished } from '../shared/own.ts'
import type { Then } from '../shared/state.ts'
import type { Tree } from '../shared/terrain.ts'
import { newBushesNear, newTreesNear, roseOpen, stands, type Bush } from '../shared/grove.ts'
import { grows } from '../shared/grow.ts'
import { yearAt } from '../shared/seasons.ts'
import { bushAt, bushName, namedBush, type Groves } from './grove.ts'
import type { Body } from './making.ts'
import { deadWords } from './firewood.ts'
import type { Try } from './trying.ts'

type At = Pick<Tree, 'x' | 'z'>
/** left: how many times something still comes off this tree with his paws. tree: the one within his reach, first one where something is left. took: it came off now. none: the words when no dead branches are within his reach. far: the same when no pine is. */
type Paws = { body: Body; have: () => Have; do: (act: Action, hours: number, then: Then) => void; fail: (act: Action, says: string, hours: number) => string; left: (tree: At) => number; tree: () => Tree | undefined; took: (tree: At) => void; none: () => string; far: () => string; bark: (tree: At) => number; peeled: (tree: At) => void; gets: (got: Have) => string }
/** Words for what paws do with wood, and words for the parts of a tree that they reach. */
const BREAKS = /^(snap|break|crack|pull|tear|rip|bend|twist|pluck|split)$/, TAKES = /^(take|get|collect|gather|pick)$/, BRANCH = /\b(branch|branches|twigs?)\b/, BARK = /\bbark\b/, BUSH = /\b(hazel|rose|willow|bush)\b/
const MAKES = /^(make|build|craft|construct|create|form|shape)$/, PIECES = /\b(pieces?|half|halves|parts?|firewood|kindling|wood|chips?|short|shorter|smaller|length)\b/, CARVED = /\b(hooks?|bowls?|cups?|dish|plates?|mugs?|spoons?|forks?|combs?|figures?|figurines?|statue|toys?|dolls?|whistles?|flutes?|pipes?|pegs?|pins?|needles?|buttons?|beads?|handles?|masks?|dice)$/, HOLLOW = /\b(bowl|cup|dish|plate|mug|pot|spoon)\b/
const HITS = /^(hit|strike|knock|kick|cut|chop|saw)$/, PINE = /^((?:the |a |this |that |old |big |small |nearest )*)(?:pine|fir)(?: tree)?(?= beside me$| here$|$)/i
/** He wants a plant of "birch" out of his way: what he names, and that all of it goes. */
const GROWTH = '(?:bush(?:es)?|shrubs?|shoots?|saplings?|seedlings?|undergrowth|thickets?|hazels?|willows?|(?:wild )?roses?|young (?:plants?|trees?|birch(?:es)?|rowans?|pines?))(?! (?:twigs?|stems?|sticks?|stalks?|branch|branches|leaves|poles?|rods?))'
const PLANT = new RegExp(`\\b${GROWTH}\\b`), SMALL = /\b(shoots?|saplings?|seedlings?|undergrowth|young|small|thin)\b/, OUT = '(?:clear(?:ing)?|remov(?:e|ing)|uproot(?:ing)?|fell(?:ing)?|get(?:ting)? rid of|(?:cut|chop|hack|pull|tear|rip|dig|take|taking|cutting|chopping|pulling|digging)(?: (?:down|up|out|away|off)))'
const GOES = new RegExp(`\\b(?:${OUT}|(?:cut|chop|hack|pull|tear|rip|dig|take|taking|cutting|chopping|pulling|digging) (?:it|them) (?:all )?(?:down|up|out|away|off)|make (?:room|space)|out of (?:the|my) way)\\b`), GOES_IT = new RegExp(`\\b${OUT} (?:(?:the|this|that|these|those|all|a|small|thin|large|big|whole|of|away) )*${GROWTH}\\b`), OTHER = /\b(berry|berries|nuts?|grubs?|worms?|mushrooms?|clay|herbs?|twigs?|branch|branches|bark)\b|(?<!(with|by) (its|the|their|all|all its) )\broots?\b/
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
    const home = grows('home') && !tool, bush = bushAt(this.#p.body.state), bare = !tool && !namesIn(t.idea ?? '').some(o => o.first)
    const hands = BREAKS.test(word) || TAKES.test(word), away = grows('birch') ? this.#clears(t, bush, all) : undefined
    if (away) return away
    if (bush && hands && /\b(flowers?|blossoms?|roses|hips?|nuts?|berr(y|ies)|fruits?)\b/.test(t.things.join(' ').toLowerCase()) && !t.things.some(o => all[parse(o)?.what ?? ''])) return this.#picks(bush, /\b(flowers?|blossoms?|roses)\b/.test(t.things.join(' ').toLowerCase()))
    if (tree && (BARK.test(said) || (tree.model === 'birch' && /\b(peel|strip)\b/.test(`${word} ${idea}`) && /\bbirch\b/.test(said))) && (hands || /^(peel|strip|scrape|cut)$/.test(word) || /\b(peel|strip)\b/.test(idea)) && (!all.bark || /\b(birch|tree|trunk)\b/.test(said))) {
      if (tree.model === 'dead') { this.#p.body.face([tree.x, tree.z]); return this.#p.fail('cut', 'No bark is left on this dead tree. The wood under your paw is grey and dry.', 0.05) }
      if (tree.model === 'birch' && !edge) return this.#peels(tree)
    }
    if (bush && word !== 'split' && (hands || /^(cut|chop)$/.test(word)) && (!tree || BUSH.test(said)) && (BUSH.test(said) ? !t.things.some(o => parse(o)?.what !== 'stick' && all[parse(o)?.what ?? '']) || BRANCH.test(said) : BRANCH.test(said) && !all.stick)) return this.#twigs(bush)
    if (bush && t.things.length && t.things.every(o => namedBush(o.toLowerCase().replace(/^(the|a|an|this|that) /, '')) === bush.kind || /^(the |a |this |that )?bush$/i.test(o))) { // his whole paw on it, and no part of it named
      this.#p.body.face([bush.x, bush.z])
      return this.#p.fail('hit', `The stems of the ${bushName(bush.kind)} bend and spring back, and it stands as before.`, 0.1)
    }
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
  /** The same at a bush. Its living stems bend, and they stay on it. */
  #twigs(bush: Bush): string {
    const name = bushName(bush.kind)
    this.#p.body.face([bush.x, bush.z])
    if (this.#p.left(bush) < 1) return this.#p.fail('hit', `The dry twigs that you reach are gone from this ${name}. The living ones bend, and they do not break off.`, 0.05)
    this.#p.took(bush)
    const good: Have = { ...DEAD.good }
    this.#p.do('hit', DEAD.hours, { good, event: `Broke dry twigs off a ${name}`, skill: 'crafting', much: 0.01 })
    return `${bush.kind === 'rose' ? 'You take hold of a dry stem of the wild rose, between its thorns.' : `You reach into the ${name} and pull at a dry twig.`} It breaks off with a small crack, and then some more. The living ones bend and stay on. ${this.#p.gets(good)}`
  }
  /** What stands in his way goes: small shoots come out with his paws, and a bush needs an edge. undefined: he means something else. */
  #clears(t: Try, bush: Bush | undefined, all: Have): string | undefined {
    const low = (o = '') => o.toLowerCase(), named = [t.action, ...t.things, t.on, t.where].map(low).join(' '), idea = low(t.idea), s = this.#p.body.state
    if (!GOES_IT.test(`${named} , ${idea}`) && !(PLANT.test(named) && GOES.test(`${named} , ${idea}`))) return
    if (OTHER.test(`${named} ${idea}`)) return
    const part = this.#p.body.grown?.part<Groves>('birch'), edge = Object.keys(all).filter(k => (stuff(k).sharp ?? 0) > 0).sort((a, b) => stuff(b).sharp! - stuff(a).sharp!)[0], axe = !!all['stone axe'] || !!all['axe head']
    const shoots = [...newTreesNear(s.x, s.z, 2.2).filter(o => !stands(o)), ...newBushesNear(s.x, s.z, 2.2).filter(o => !stands(o, true))], out = shoots.filter(o => o.size < 1.3 || edge)
    if (shoots.length && (!bush || SMALL.test(`${named} ${idea}`))) {
      const [first] = shoots
      this.#p.body.face([first!.x, first!.z])
      if (!out.length) return this.#p.fail('hit', 'You pull at the thin trunk. It bends and springs back, and its roots hold.', 0.1)
      part?.ends(...out.map(o => o.id))
      this.#p.do('dig', 0.15 + 0.1 * out.length, { event: 'Pulled up young plants', skill: 'gardening', much: 0.01 })
      return `You take hold of ${out.length > 1 ? 'the thin shoots, one after the other,' : 'the thin shoot'} close to the ground and pull. ${out.length > 1 ? 'They come out with their roots, and the ground is' : 'It comes out with its roots, and the ground is'} open here.`
    }
    if (!bush) return
    const name = bushName(bush.kind)
    this.#p.body.face([bush.x, bush.z])
    if (!edge) return this.#p.fail('hit', `You pull at the stems of the ${name} with all your weight. They bend and spring back, and its foot sits fast in the ground.`, 0.2)
    part?.ends(bush.id)
    const good: Have = { stick: bush.kind === 'rose' ? 2 : 2 + Math.round(1.5 * bush.size) }
    this.#p.do('cut', (axe ? 0.5 : 1) * bush.size, { good, event: `Cut down a ${name}`, skill: 'crafting', much: 0.02 })
    return `You cut through stem after stem close to the ground${bush.kind === 'rose' ? ', and the thorns catch in your fur' : ''}. Nothing of the ${name} stands any more, and the place is open. ${this.#p.gets(good)}`
  }
  /** He reaches for what a bush has no more of, or never had. */
  #picks(bush: Bush, flower: boolean): string {
    const { state: s } = this.#p.body, open = flower && bush.kind === 'rose' && roseOpen(yearAt(this.#p.body.now(), s))
    this.#p.body.face([bush.x, bush.z])
    return this.#p.fail('hit', open ? 'You take a pink flower between two claws. Its thin leaves fall apart, and nothing of it stays in your paw.' : `There is ${flower ? 'no flower' : 'nothing to eat'} on this ${bushName(bush.kind)}.`, 0.05)
  }
  #peels(tree: Tree): string {
    this.#p.body.face([tree.x, tree.z])
    if (this.#p.bark(tree) < 1) return this.#p.fail('cut', 'The bark is gone from this birch as high as you reach.', 0.05)
    this.#p.peeled(tree)
    const good: Have = { ...PEEL.good }
    this.#p.do('cut', PEEL.hours, { good, event: 'Peeled bark off a birch', skill: 'crafting', much: 0.01 })
    return `You get a claw under the white bark of the birch. It comes off round the trunk in thin sheets. ${this.#p.gets(good)}`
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
