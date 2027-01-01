import { candleNear } from '../shared/bees.ts'
import { isClosed, isCone, isOpen, opened as opened_ } from '../shared/finds.ts'
import { quench } from './hand.ts'
import { Digging } from './digging.ts'
import { connected, findPath, rocksNear, treesNear, waterNear, type Pt } from '../shared/land.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { FORMS, actOf, bedSides, byGood, exactly, fill, FOR_LATER, form, fuelIn, fuelOf, goodness, groupIn, isFoodWord, isOne, list, meant, missing, namesIn, noneOf, nothing, NOTHING, nothingNew, parse, partsOf, plainOf, share, some, spark, STEADY, stuff, STUFF, stuffIn, statesOf, foodState, saysRaw, takes, toDry, type Action, type FormName, type Have, type Mix, type Role, type Side, type Skill } from '../shared/craft.ts'
import { canKeep, potFood, vesselOf, CROPS, design, distanceTo, doorAt, done, exposure, FOOD, hash, HOT_ASH, homeAt, homesOf, HU, HV, isStray, keptFree, local, outOf, partOf, placeFor, placesOf, roofed, ROOM, roomNear, siteFor, standOf, treeNear, walkable, within, type Batch, type Built, type Fire, type Crop, type Food, type Goods, type Heap, type Home } from '../shared/made.ts'
import { amountAt, grubsNear, inSeason, MATERIALS, sourcesNear, take as takeFrom, type Material } from '../shared/nature.ts'
import { isLandmark, namePlace, knownPlaces, knownSource, KNOWS, placeCalled } from '../shared/seen.ts'
import { isTrap } from './belly.ts'
import { called as calledSo, isLoose, isStuff } from '../shared/names.ts'
import { BUILT, NOT_IN_IT, howFar, sideOf, wayTo, whereItIs, whyNone } from './sights.ts'
import { nearFire } from '../shared/body.ts'
import { atEase } from './feels.ts'
import { isLight, rainAt, sunAt, wetness, type Since, yearAt } from '../shared/seasons.ts'
import { AROUND, BEAM, begun, leakSays, leaky, letsIn, between, called, coverSays, farOf, goodsOf, halfDone, homeCalled, houseSays, LOOKS, nextOf, onlyPosts, stoodHere, stoodThere, wants } from './begun.ts'
import { didFail, FAILED, failedAt, LOW, needs, pathLength, type Activity, type Asked, type State, type Then, type Way } from '../shared/state.ts'
import { JOY } from '../shared/drive.ts'
import { covering, feedsIt, laidOn, meansOfFire } from '../shared/fire.ts'
import { BEGUN, honest, sumOf, worthOf } from '../shared/laws.ts'
import { lookOf, type Kind } from '../shared/matter.ts'
import { FEEDS, MIXES, type Came, type Round } from './grown.ts'
import { grows } from '../shared/grow.ts'
import { BARE, swift, workOf } from '../shared/swift.ts'
import { LONG_WORK, PIECE, SHAKES, slows } from '../shared/need.ts'
import { samePlace } from '../shared/work.ts'
import { dig, type Lie } from '../shared/deposits.ts'
import { isRawPlace, knownRaws, rawsNear, type RawPlace } from '../shared/raws.ts'
import { oldness } from '../shared/age.ts'
import { NO_STRENGTH, tooWeak } from './death.ts'
import { back, isMat, lie, matCalled, named, onBed, opened, rolls, weighs } from '../shared/apart.ts'
import { does, isOwn, joins, lookWords, theOwn, wished } from '../shared/own.ts'
import { another, aside, elsewise, forShelter, larger, noShelter, onPosts } from '../shared/which.ts'
import { actIn, Owns } from './own.ts'
import { asTree, Felling } from './felling.ts'
import { Woodwork } from './woodwork.ts'
import { deadWords, Firewood, ofLand } from './firewood.ts'
import type { Body } from './making.ts'
import { NO_PLAY, Playing } from './playing.ts'
import { forWords, kept, onlyKeeps, together, liesFor, mayTake, openIn, reasonOf, sameReason } from './reasons.ts'
import { words as wordsIn } from './alike.ts'
import { Clothes, noted } from './clothes.ts'
import { OVER } from '../shared/clothes.ts'
import { atHome, fallsThrough, hangsOn, inOn, inside, isLid, isUnder, roofOver, roomIn, staysIn } from '../shared/store.ts'
import { AIR, BARK, BRANCHES, CLAY, COAL, COOKS, EDGES, sure as surely } from '../shared/gets.ts'
import { Stores } from './stores.ts'
import { Woodstack } from './woodstack.ts'
import { Pegs } from './pegs.ts'
import { inWall, isPegs } from '../shared/pegs.ts'
import { ashSays, coalIn, COOKS_IT, Fires, laidToBurn, LATER, MOST_WOOD, onAsh, strikesFire, wishesFire } from './fires.ts'
import { Fishing, TRAPS_APART } from './fishing.ts'
import type { Hands } from './stone.ts'
import { tooSmall } from '../shared/stone.ts'
import { Notices } from './notices.ts'
import { homeSpot, kindOf, liesAt, Spots, type Said, type Target } from './spots.ts'
import { BESIDE, big, HOME, IN_BASKET, isAre, KNOWN, PAWS, pawsFull, put, REACH, SAME_HOUSE, them } from './paws.ts'

const MOST_LAID = 200
/** The heap as it lies, without what it was for. */
const bare = ({ for: _, since: _since, ...o }: Heap): Heap => o
const DAMP = 0.2, IN_HEAP = 30 // how much wetter it can be and is still the same. And a heap of so many things is full
const ROUND = 0.6 // metres: so much longer is the way out, and he knows it
/** What he lays it down for names a place for it. */
const ELSEWHERE = /\b(?:under|underneath|below|beneath|in|inside|by|beside|near) (?:(?:the|my|your|our|a) )*(?:\w+ )?(?:roof|house|hut|cabin|shelter|home|fire|fireplace|basket|floor)\b|\bon the (?:floor|ash|rack)\b/i
const ROOM_WIDE = 4, AT_FIRE = 2.5 // metres: with an act that does not walk first, what he lays from one side of his house to the other. And so near to a fire, wood is for it
/** His answer says already that he has it. */
const HAS_IT = /\byou (keep|hold|still hold|take|took)\b|What you hold/i
const LEAVES = new Set<Action>(['tie', 'stack', 'lean', 'weave', 'spread', 'hang', 'dry', 'cook', 'plant', 'burn']) // with these acts a thing leaves his paws
/** Can this lie on it? Flat stuff bears all things. From a round stone or a log all rolls off that is not soft or thin. */
const bears = (base: string, kinds: string[]) => { const b = stuff(base); return (b.flat ?? 0) >= 0.7 || (!b.tool && (b.heavy ?? 0) >= 0.9 && kinds.length > 0 && kinds.every(k => !stuff(k).hard && !stuff(k).heavy && !!(stuff(k).leafy || stuff(k).soft || stuff(k).bend || stuff(k).cloth))) }
const MOST_WAYS = 60, MOST_DISHES = 60
const SO_LITTLE = 'Something in it begins to change, but it is too little. Nothing comes of so little.'
const STRETCH = 2 // hours of work before he looks up again
const DULLS = 0.02 // what one hour of the form takes from a tool that helps with it. A sharp stone in the bare paw loses twice as much
const TOLD = { homes: 2, fires: 3 } // so many of them near him are in what he is told, so that it does not grow with his village
export type Try = { action: string; things: string[]; on?: string; where?: string; idea?: string }
const OPEN_SIDE = ' One side is open. You go in and out there.'
const PAST: Record<Action, string> = { tie: 'tied', stack: 'stacked', lean: 'leaned together', hit: 'hit', cut: 'cut', dig: 'dug', weave: 'woven', spread: 'spread out', press: 'pressed', rub: 'rubbed', burn: 'put to the fire', hang: 'hung up', dry: 'dried', cook: 'cooked', plant: 'put into the earth', throw: 'thrown', float: 'laid on the water', roll: 'rolled', blow: 'blown into' }
const CUTS = 4, TREE_BACK = 30, BARK_BACK = 40 // how often one tree gives wood, and his days until it can give all of it again
/** He wants to get into the cone, and not to bury it, to hang it up or to press it into clay. What he clearly says of the cone or its seeds comes before what he wants to do with them later. */
/** "The birch" is a tree for each act at a tree. Its bark, twigs and wood keep their words. */
const asLow = (o: string) => (/^((at|on|to|from|of|against|under|the|a|this|that|small|big|young|white) )*(birch|rowan|sapling)( tree| trunk)?$/i.test(o.trim()) ? asTree(o.toLowerCase()) : o)
const opens = (t: Try) => { const idea = (t.idea ?? '').trim(), said = `${t.action} ${idea}`, open = '(open|crack|break|smash|split)\\w*'; return new RegExp(`\\b${open} (it|((the|a|my|this) )?(\\w+ )?cone)\\b|\\b(get|take|pick|pull|shake)\\w* (out )?(the |its |some |at the )?(seeds|kernels|nuts)\\b`, 'i').test(said) || (/\b(open\w*|crack\w*|break\w*|broken?|smash\w*|split\w*|seeds?|kernels?|scales?|nuts?)\b/i.test(said) && !/\b(bury|plant\w*|grows?|tree|print|string|hangs?|necklace|holes?|ground|earth|soil)\b/i.test(idea)) }
const FELL = (cone: string) => (cone === 'cone' ? 'They fell out long ago.' : 'They fell out when it opened.') // the first one lay there open
/** How long it takes to take so many up from the ground, or off the plant. */
const takes_ = (what: string, n: number, slow = 1) => slow * (0.015 + 0.02 * stuff(what).kg) * n * HOUR + 3000
/** A tree by its place, because trees have no number. */
type Cut = '' | ' bark' | ' dead' | ' cone' // what came off a tree: living branches, bark, dead branches that his paws break, or its cone
type Src = { id: string; what: string; at: Pt; n: number; lie: Lie | undefined } // where something lies or grows within reach
const placeOf = (t: { x: number; z: number }, bark: Cut) => `${t.x.toFixed(1)},${t.z.toFixed(1)}${bark}`
const grown = (o: { at: number; left: number }, bark: boolean, now: number) => Math.min(CUTS, o.left + (CUTS * (now - o.at)) / ((bark ? BARK_BACK : TREE_BACK) * DAY))
/** What holds on to the earth or the rock is slow work, and without a tool he gets only a little of it at a time. */
const HOLDS: Partial<Record<Lie, number>> = { crust: 1.5, seep: 1.5, scar: 2, vein: 3 }, LITTLE = 3, DIGS = ['digging stick', 'stone axe']
/** The one or two pieces at the water count as so many metres further away than the slope beside it, where much lies. */
const FEW = 12
/** How the stuff of a slope looks where a stream carried it. What is grains lies there pressed together, and is grains again in his paw. */
const washed = (k: Kind) => (k.shape === 'grain' ? ' Here at the water it lies in small round pieces that the water made smooth, and in your paw they fall apart.' : ' It is small and round here, and the water made it smooth.')
const BED = ['bed', 'mat', 'rug', 'nest']
/** Work on a thing that stands there already. */
const WORK_ON = /\b(bind(s|ing)?|bound|tie[ds]?|tying|lash(ed|es|ing)?|finish(ed|es|ing)?|strengthen(ed|s|ing)?|stronger|firm(er|ly)?|mend(ed|s|ing)?|repair(ed|s|ing)?|fix(ed|es|ing)?|tight(er|ly|en)?|across|cross ?bars?|top bar|side by side|weave|woven|closed?|closing|secured?|fasten(ed|s)?|join(ed|s)?|reinforced?)\b/i
/** "Two tables", "a small table for my guests", "a bench on the other side of the fire": he wants one more of them. */
const oneMore = (idea: string, name: string) => { const last = name.toLowerCase().split(' ').at(-1)!, more = (re: string) => new RegExp(re, 'i').test(idea), works = /\b(mend|bind|repair|fix|strengthen|tie|lash|make|finish) (the|my) /i.test(idea); return more(`\\b(two|three|four|some|more|\\d+) ([\\w-]+ ){0,2}${last}s?\\b|\\b${last}s\\b`) || (!works && more(`\\b(small(er)?|little|bigger|larger|extra|other) ([\\w-]+ )?${last}\\b|\\bother (side|end) of (the|my)\\b`)) }
const MAKES = /^(make|build|craft|create|construct|form|shape|assemble)$/i
const SEEKS = /^(to )?(i )?(dig|find|look|search|get|open|loosen|turn|scratch|reach)\b/i // he digs for something, and makes nothing
const BURIED = /\b(roots?|clay)\b/i, SETS = /\b(posts?|poles?|stakes?|pegs?|mark\w*|signs?|fences?|stand\w*|holes?|pits?|garden|beds?|plant\w*|digging stick)\b/i
/** "A root dug up whole" with a stick: the root is what he wants, and no thing with that name. */
const digsUp = (act: Action, idea: string, on: string) => grows('sense') && act === 'dig' && BURIED.test(`${idea} ${on}`) && !SETS.test(idea)
const BY = /^(beside|by|near|under|next to|in front of) /i // the ground there, and not the thing itself
/** "A dry spot under the roof", "the place under my roof near the fire". */
const UNDER_ROOF = /^((on|in|at|to|the|a|my|some|dry|warm|free|bare|flat|clean|good) )*(spot|place|corner|side|space|floor|ground|boards) (right )?(under|below|beneath) ((the|my|our|this) )?((left|right|whole|worn) )?(half of (the|my) )?roof\b/i, OF_SHELTER = /\broof (of|on|over) (the |my )?shelter\b|\bshelter roof\b/i
const THIN = ' It is thin, and you feel the ground through it.' // a bed that is only begun
// ---- with "sense"
/** Right on the fire or over it, and not beside it. */
const NIGHTLONG = /\b((to|will|shall|must|should|can|it|that|they) lasts?|(all|whole|the|through the|for the) night|(till|until|by) (the )?(morning|dawn)|for long(er)?|long time)\b/i // so long shall the fire burn: it gets all the wood that he names, as far as it has room
const FIRE_ = String.raw`((the|my|our|a|hot|red|glowing|burning|warm|small|low) )*(fire|campfire|flames?|coals|embers)`
export const ON_FIRE = new RegExp(`^((right|straight|down) )?((on|onto|in|into|over|above) )?${FIRE_}$`), BY_FIRE = new RegExp(`^((right|down|close|near) )?(at|to|by|beside|near|next to|close to|around|in front of) ${FIRE_}\\b`)
/** His words for the fire as a place to lay something on, over or beside. */
export const LAID_ON_FIRE = new RegExp(`${ON_FIRE.source}|${BY_FIRE.source}`)
/** A flame takes these in a moment, and he worked long for them. */
const isDear = (k: string) => !!OVER[k] || k === 'pillow' || k === 'cloth' || k === 'basket'
const isFinished = (k: string) => isDear(k) || k === 'rope' || !!stuff(k).spun // he made it, and it goes only when he means that
/** With "sense": one answer for each of several things. A sentence that is the same for all of them is said once, and what he still holds is one list. */
const ALL = /^(?:all|everything)(?: of (?:it|them))?$/i
const once = (says: string[]): string => {
  if (!grows('sense')) return says.join(' ')
  const all = [...new Set(says.flatMap(t => t.split(/(?<=[.!?]) (?=[A-Z0-9"])/)))], held = all.flatMap(t => /^You still hold (\d[^.]*)\.$/.exec(t)?.[1] ?? []), end = held.length > 1 ? `You still hold ${list(held)}.` : ''
  return end ? [...all.filter(t => !/^You still hold \d/.test(t)), end].join(' ') : all.join(' ')
}
/** Why he takes it with him, and does not lay it down. */
const TAKES_ALONG = /\b(eat\w*|hunt\w*|go|going|with me|walk\w*|way|trip|explor\w*|hold|paws)\b/, STORE = /\b(shelf|shelves|box|chest|basket|pots?|bowl|rack|line|store|bed)\b/
const RISKY = 0.05 // from here on a food makes him ill often enough to matter: raw fish and raw mushrooms
const DRY_WORD = /\b(dry|dead|tinder|kindling|firewood)\b/i, WET = 0.3, DRY = 0.1 // from here on he sees that it is wet, as in dampOf() of store.ts, and up to here that it is dry
const SMALL_MEAL = 14 // what fills his belly a little
const FRESH_NEAR = 15 // metres
const COVERS: ReadonlySet<string> = new Set(['roof', 'wall']) // stuff that lies on these and is no part of them slides down
const GROUND_FIRST = /^((down|right) )?((on|onto|in|at|to|over) )?((the|my|this|bare|dry|wet|soft|green|open|long|flat) )*(ground|grass|floor|heap|earth|here)\b/i
const SOUP = /\b(pot|soup|stew|tea|boil\w*)\b/i
const NEXT_PART = /\b(next|other|another|second|third|fourth|new) (\w+ )?(corner|post)\b|\bbeams?\b/i
/** His words without "a" and "the", for a sentence with "no". */
const noun = (t: string) => t.trim().replace(/^(an?|the|some|any|my) /i, '')
const HOUSE_WORD = /\b(house|home|hut|cabin|shelter|posts?|poles?|building)\b/i // "the house" is also the first post of it
const ALL_OF_IT = /\b(house|home|hut|cabin|building)\b/i, PART_OF_IT = /\b(posts?|poles?|beams?|walls?|floor|door)\b/i, NOT_IT = /\b(shelter|roof|lean|leaning|fence|rack|bed|trees?|birds?|dog|cat|hens?|animals?|store|stones?|garden|pen|raft|boat)\b/i // his words for the house that he began, and for what is another thing
const LIE_THERE = new Set(['fish trap', 'bed of leaves', 'bridge', 'garden bed'])
/** Is it in a thing of his: on the shelf, in the basket? */
export const keeps = (h: Heap) => !!h.in || !!vesselOf(h)
/** The place of a fire, by its ash. */
const ASH = /^(on |in |into |onto |under |over )?((the|my|hot|warm|cold|old|red|glowing) )*ash(es)?$/i
const FIREPLACE = /^(on |in |into |onto |at )?((the|my) )*fire ?place$/i
const AT_ASH = /^((the|my|our|old|cold|warm|hot|grey|dead) )*((camp)?fire|fire ?place|ash(es)?|embers|coals)( of (the|my) fire)?$/
/** What he put there himself. */
export const LEFT = /\b(I|you) (have |had )?(left|laid|put|hid|dropped|brought|gathered|kept|stored)\b/i
const LIGHTS_IT = /^(hit|strike|rub|burn|light|kindle|spark)\b/i
export const FIRE_NEAR = 12 // metres: from further away "the fire" is one that he wants to have here
/** The words that stand round the name of a thing and do not make it another one, and his words for a part of a house. */
const OF_IT = /^(the|my|our|of|and|old|wet|dry|worn|whole|top|side|sides|end|ends|left|right|back|front|edge|upper|lower|corner|house|shelter|home|hut|roof|cover|posts?|beams?|walls?|floor|door|frame|rack|sticks|leaning|row|lean|to)$/, HOME_PART = /\b(house|home|hut|cabin|roof|posts?|beams?|walls?|floor|door|rafters?|corners?)\b/
/** His words for what he laid by, and for what still grows. */
const STORED = /\b(my|from|basket|pot|home|laid|left|kept|stored?)\b/i, WILD = /\b(new|fresh|wild|more|other|grow\w*|in the (ground|earth))\b/i
const DRIES_IT = /\b(dry|dries|dried|drying|smok\w*)\b/
/** What he means with each word: go on with a work or mend it, and lay something down where he lives. */
const MENDS = /^(repair|mend|patch|fix|finish|complete|continue|add)$/, STORES = /^(store|keep|bring|carry|take|save|leave|drop)$/
export const AT_HOME = /^((at|in|into|inside|under|below|to) )?((the|my|your) )*((roof (of|at) )((the|my|your) )*)?(home|house|hut|cabin|shelter)$|^(under|below) ((the|my|your) )*((home|house|hut|cabin|shelter)('s)? )?(roof|cover)( (of|over) (the |my |your )?(home|house|hut|cabin|shelter))?$/
/** Of what hangs there he takes only when he says that he means it. */
const FROM_STORE = /\b(from|on|off|under) (the |my )?(\w+ )?(rack|roof|line|beams?)\b|\bhang(s|ing)?\b/i
export const HUNG = /\b(hang\w*|hung|dried|roof|beams?|rack|line|down)\b/i
const FED = 45 // so full he looks for food to lay by, and not for his meal
const PUTS_ON: ReadonlySet<Action> = new Set(['tie', 'stack', 'lean', 'weave', 'spread', 'press', 'hang'])
/** Better than what he made is what grew: it goes into a work first. */
const MADE_OF_IT = new Set(['rope', 'board']), POOR = 0.5
/** What is still open in a part of a house, as he sees it. */
const gaps = (whole: number) => (whole >= 0.999 ? '' : whole >= 0.8 ? ' Only a narrow gap is left in it.' : whole >= 0.4 ? ' There are wide gaps in it.' : ' Most of it is still open.')
export { called }
/** What his eyes and his nose say of raw food, the same as the window shows. For the rest it only smells like food. A mushroom can make him ill, and his nose does not know which one. */
const NOSE: Record<string, string> = { roots: 'It smells sweet, of earth and of food, and your mouth gets wet.', grubs: 'It is soft and white, and it bends in your paw. It smells of wet earth and of food.', nuts: 'They are brown and hard, and paler at one end. They smell like food.', mushrooms: 'It has a round brown cap on a pale stem. It smells of earth and a little of food. Your nose does not tell you if it is good.', herbs: 'It smells strong and green, and like food. It weighs almost nothing.', fish: 'It smells of water and of food, and your mouth gets wet.' }
/** The name of a thing out of his idea: a few words for a thing, and not a sentence about what he wants. */
const ownName = (idea: string) => { const all = idea.split(/[,;:(]/)[0]!.replace(/^(a|an|the|my) /i, '').trim(), t = all.split(/\s+/).length > 5 ? all.replace(/ (around|round|for|to|so|that|beside|near|by|in|on|with|where|which) .*$/i, '') : all; return t.split(/\s+/).length > 5 || t.length > 40 || /^(to|close|fill|make|build|put|cover|fix|mend|block|keep|hold|stop|try|see) |^(save|store|dry|protect|hide) (it|them|the|my|this|these)\b/i.test(t) ? '' : t }
/** How a meal feels in his belly. gives: what it gave, had: what was in his belly before. */
export const filled = (gives: number, had: number) => `${gives < 5 ? 'It is light, and your belly hardly feels it.' : gives < 14 ? 'It is a little in your belly.' : gives < 26 ? 'Your belly has something in it now, and it is quieter.' : 'It lies heavy and good in your belly.'}${had + gives < 12 ? ' You are almost as empty as before.' : had + gives < LOW ? ' You are still hungry.' : ''}`
const an = (t: string) => (/^(steps|beams)/.test(t) ? t : `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`)
const kilos = (g: Goods) => Object.entries(g).reduce((n, [k, b]) => n + (k === 'basket' ? 0 : stuff(k).kg * b.n), 0)
const less = (g: Goods, what: string, n: number): Goods => { const { [what]: b, ...rest } = g; return !b || b.n - n <= 0 ? rest : { ...rest, [what]: { ...b, n: b.n - n } } }
/** How wet the ground is: the rain of the last hours. */
export function damp(now: number, life: Since) { let most = 0; for (let i = 0; i < 6; i++) most = Math.max(most, wetness(now - i * HOUR, life) * (1 - i / 6)); return Math.min(1, most * 1.3) }

/** His words with a space round each, so that one can look for whole words in them. */
const spaced = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
const fibrous = (what: string) => (stuff(what).bend ?? 0) > 0.5
/** With "home": he wants a larger shelter, and has only what goes on a small one. */
const HIGHER = ' A higher roof lies on beams, and beams lie on four posts of poles or logs, upright in the earth.'

/** Carrying, storing, trying things out, and building part by part. What can become of things is in src/shared/craft.ts. */
export class Trying {
  #b: Body
  #skill: (k: Skill) => number
  #practised: (k: Skill, what?: string, much?: number) => void
  readonly play: Playing
  readonly clothes: Clothes
  /** What stands ready to keep his things: the rack, the line. */
  readonly stores: Stores
  /** Where his things have their place at home, only with "order". */
  readonly spots: Spots | undefined

  /** What he puts together with ideas that no form fits: own.ts. */
  readonly own: Owns
  #lent: { what: string; worn: (much: number) => void } | undefined // an own thing that cuts does the work of a sharp stone just now

  /** Wood and his bare paws. */
  readonly #wood: Woodwork
  /** The dead branches that he sees, and what he heard of his wood. */
  readonly firewood: Firewood
  /** Whole trees. */
  readonly #felling: Felling
  /** Fish, and his trap. */
  readonly #fishing: Fishing
  /** His fires, and the pot over them. */
  readonly #fires: Fires
  /** What he notices by himself. */
  readonly #notices: Notices
  /** His work in the ground, with the flag for it. The world can get another ground, so it is asked for each time. */
  #digging: { of: unknown; is: Digging } | undefined
  get digging(): Digging | undefined {
    const earth = this.#b.grown?.earth
    if (earth && this.#digging?.of !== earth) this.#digging = { of: earth, is: new Digging(earth, {
      body: this.#b, have: () => this.have(), use: u => this.#use(u), lay: (k, n) => this.#lay(k, n), rate: () => this.#rate('latrine', {}), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says) => this.#fail(act, says, {}, 0.1), at: name => this.#at(name),
      practised: () => this.#practised('building', '', 0.03), news: says => { this.#s.news = [...this.#s.news, says].slice(-6) }, free: event => this.#free(event),
    }) }
    return earth && this.#digging!.is
  }

  /** His wood in rows along a wall, only with "order". */
  readonly woodstack: Woodstack | undefined
  /** Pegs in a wall, for his tools, only with "order". */
  readonly pegs: Pegs | undefined
  constructor(body: Body, skill: (k: Skill) => number, practised: (k: Skill, what?: string, much?: number) => void, dir: string, taken: (name: string) => boolean) {
    this.#b = body; this.#skill = skill; this.#practised = practised; this.spots = grows('order') ? new Spots(body, dir) : undefined
    const hands: Hands = {
      have: () => this.have(), heaps: () => this.heaps(), use: u => this.#use(u), give: (k, n) => { this.give(k, n) }, lay: (k, n, into) => this.#lay(k, n, 0, 0, 0, into), worn: (k, n) => this.#worn(k, n), do: (act, hours, then) => this.#do(act, hours, then),
      fail: (act, says, hours) => this.#fail(act, says, {}, hours), nature: (act, have, words) => this.#nature(act, have, words), skill, practised: (k, much) => practised(k, '', much), learn: (k, by, of) => this.#learn(k as Way['key'], by, of),
    }
    body.grown?.by('stone', p => { p.hands = hands }); for (const part of ['boat', 'bees', 'plant'] as const) body.grown?.by(part, p => { p.hands = hands })
    this.play = new Playing(body, { have: () => this.have(), use: u => this.#use(u), old: k => Math.max(0, ...this.#batches(k).map(b => b.old)), skill, practised, cone: t => this.coneOn(t), coned: t => this.#cutAt(t, ' cone', CUTS) })
    this.own = new Owns({
      body, use: h => this.#use(h), lay: (k, n) => this.#lay(k, n), goals: () => this.#goals(), skill: () => skill('crafting'), taken: n => taken(n) || !!this.#at(n), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says) => this.#fail(act, says), noFire: () => this.#fires.noFire(),
      again: (t, what, worn) => { this.#lent = { what, worn }; try { return this.attempt(t) } finally { this.#lent = undefined } },
    }, dir)
    this.#felling = new Felling({
      body, have: () => this.have(), worn: (k, much) => this.#worn(k, much), lay: (k, n, into) => this.#lay(k, n, 0, 0, 0, into), rate: () => this.#rate('board', {}), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says, hours) => this.#fail(act, says, {}, hours), left: (tree, bark) => this.branches(tree, bark ? ' bark' : '') / CUTS,
      practised: () => this.#practised('crafting', '', 0.03), news: says => { this.#s.news = [...this.#s.news, says].slice(-6) }, free: event => this.#free(event),
    })
    const dead = (tree: { x: number; z: number }) => Math.floor(this.branches(tree, ' dead') / 2)
    this.firewood = new Firewood({ body, left: dead })
    this.#wood = new Woodwork({ body, have: () => this.have(), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says, hours) => this.#fail(act, says, {}, hours), gets: got => this.#gets(got), left: dead, tree: () => this.firewood.tree(REACH) ?? treeNear(this.#s.x, this.#s.z), took: tree => this.#cutAt(tree, ' dead', 2), bark: tree => this.branches(tree, ' bark'), peeled: tree => this.#cutAt(tree, ' bark'), none: () => this.#noDead(), far: () => { const pine = wayTo(this.#s, 'pine', this.#now); return typeof pine === 'string' ? pine : `The pine is too far away to reach.${whereItIs(this.#s, pine.face, false, false)}` } })
    this.#fishing = new Fishing({ body, have: () => this.have(), skill, luck: salt => this.#luck(salt), worn: (k, much) => this.#worn(k, much), room: () => this.room, load: () => this.load, took: (id, n, what) => this.#took(id, n, what), gets: (got, verb) => this.#gets(got, verb) })
    this.#fires = new Fires({
      body, have: () => this.have(), heaps: () => this.heaps(), use: u => this.#use(u), batches: k => this.#batches(k), skill, luck: salt => this.#luck(salt), learn: (key, by, of) => this.#learn(key, by, of),
      do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says, have, hours) => this.#fail(act, says, have, hours), nothing: (act, have, idea) => this.#nothing(act, have, idea), thing: (name, ok, far) => this.#thing(name, ok, far), lies: name => this.#lies(name),
    })
    this.#notices = new Notices({ body, have: () => this.have(), batches: k => this.#batches(k), weak: () => this.weak, home: kind => this.#home(kind), goals: () => this.#goals(), skill, can: () => this.#felling.can() })
    this.stores = new Stores({
      over: () => this.load > this.room + 1e-6, hole: () => this.digging?.hole(), body, have: () => this.have(), heaps: () => this.heaps(), spill: at => this.#spill(at), down: (what, on, n) => this.layDown(what, on, n), thing: (name, ok) => this.#thing(name, ok), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says) => this.#fail(act, says, {}, 0.1),
      build: (what, act, have, idea) => this.#build(what, act, have, '', idea), learn: (act, of) => this.#learn('dried', act, [of]),
    })
    if (grows('order')) this.woodstack = new Woodstack({
      body, list: this.own.list, goals: () => this.#goals(), skill: () => skill('crafting'), taken: n => taken(n) || !!this.#at(n), gather: what => this.gather(what), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says) => this.#fail(act, says),
    })
    if (grows('order')) this.pegs = new Pegs({ body, list: this.own.list, stores: this.stores, have: () => this.have(), use: u => this.#use(u), skill: () => skill('crafting'), do: (act, hours, then) => this.#do(act, hours, then), fail: (act, says) => this.#fail(act, says) })
    this.clothes = new Clothes({
      body, have: () => this.have(), use: u => this.#use(u), batch: k => this.#batches(k)[0], all: k => this.#batches(k), give: (k, n, old, wet) => this.give(k, n, old, wet), lay: (k, on) => { const s = this.#s, b = this.#batches(k)[0]!; if (!s.carry[k]) { this.#use({ [k]: 1 }); s.carry = put(s.carry, k, 1, b.old, b.wet, b.air) } return this.layDown(k, on, 1) }, busy: (act, h, event) => this.#do(act, h, { event }), crafts: () => this.#skill('crafting'),
      change: (k, to) => { const s = this.#s, on = (g: Goods) => (g[k] ? { ...g, [k]: { ...g[k], ...(typeof to === 'function' ? to(g[k]) : to) } } : g), near = this.heaps().map(h => h.id); s.carry = on(s.carry); s.heaps = s.heaps.map(o => (near.includes(o.id) ? { ...o, has: on(o.has) } : o)) },
    })
  }
  static fresh() { return { carry: {}, heaps: [], fires: [], taken: {}, trees: {}, used: {}, ways: [], drew: null } }

  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  #near(p: { x: number; z: number }) { return Math.hypot(p.x - this.#s.x, p.z - this.#s.z) }
  #luck(salt: string) { return (hash(`${Math.floor(this.#now)} ${salt}`) % 10_000) / 10_000 }

  // ---- what he has

  get room() { const s = this.#s, mat = s.built.find(b => b.held && isMat(b)); return (PAWS + (this.#s.carry.basket ? IN_BASKET : s.built.some(b => b.held && isOwn(b) && does(b).room) ? IN_BASKET / 3 : 0) - (mat ? weighs(mat) : s.holding ? 0.5 : 0)) * (s.body.health < 20 ? 0.5 : 1) * (1 - 0.3 * oldness(s, this.#now)) + (this.#b.grown?.by('ride', r => r.room) ?? 0) }
  get load() { return kilos(this.#s.carry) }
  /** The heaps, boxes and shelves within reach. Inside a house and round it, all of it is near. */
  heaps(): Heap[] {
    const s = this.#s, h = homeAt(s.built, s.x, s.z, 0.8)
    return s.heaps.filter(o => !this.#behindWall(o)).filter(o => this.#near(o) < BESIDE || (h && homeAt(s.built, o.x, o.z, 0.8) === h) || (this.#site && !o.in && !vesselOf(o) && Math.hypot(o.x - this.#site.x, o.z - this.#site.z) < AROUND)).sort((a, b) => this.#near(a) - this.#near(b))
  }
  /** What hangs on his pegs is in his house, and from outside his paws do not come to it. */
  #behindWall(o: Heap) { const s = this.#s, b = this.pegs && o.in ? this.pegs.byId(o.in) : undefined; return !!b && homeAt(s.built, s.x, s.z)?.id !== b.pegs!.home }
  /** What he names for a work hangs on his pegs, and the wall is between him and it: he hears where it is, and nothing begins. */
  #hangsInside(t: Try): string | undefined {
    const s = this.#s
    if (!this.pegs || this.#lent || !s.heaps.some(h => this.#behindWall(h))) return
    const have = this.have(), said = [...t.things, ...Array.from((t.idea ?? '').matchAll(/\b(?:with|using) ((?:my|the) [\p{L} ]+?)(?= (?:to|so|and|on|in|for|from|round)\b|[.,]|$)/giu), m => m[1]!)]
    for (const o of said) {
      const k = this.own.find(o) ? undefined : parse(this.#exact(o))?.what, h = k && !have[k] ? s.heaps.find(h => h.has[k] && this.#near(h) < KNOWN && this.#behindWall(h)) : undefined, b = h && this.pegs.byId(h.in!)
      if (k && b) return `Your ${h.has[k]!.n === 1 ? `${stuff(k).one} hangs` : `${plainOf(k)} ${isAre(plainOf(k)) === 'are' ? 'hang' : 'hangs'}`} on the ${b.name} ${inWall(b)}.`
    }
  }
  #site?: Home // the house on which he works now: what lies beside it is beside him too
  /** What he gets now, and how much of it he has with what was in his paws before. */
  #gets(got: Have, verb = 'got', end = ''): string {
    const all = (g: Have) => list(Object.entries(g).map(([k, n]) => some(n, k))), had = this.#s.carry, kinds = Object.keys(got)
    if (!kinds.some(k => had[k])) return `You have ${all(got)}${end}.`
    const now = Object.fromEntries(Object.entries(got).map(([k, n]) => [k, n + (had[k]?.n ?? 0)]))
    return `You ${verb} ${all(got)}. You have ${kinds.length > 1 ? all(now) : now[kinds[0]!]} now.`
  }
  /** All that he can use now: in his paws, and beside him. */
  have(said = this.#said): Have {
    const out: Have = {}
    for (const g of [this.#s.carry, ...this.heaps().map(h => (said === undefined ? h.has : openIn(this.#s, h, said)))]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n
    if (this.#lent) out[this.#lent.what] ??= 1
    return out
  }
  /** Which of his things his words mean, for all that he does: see whichOf() in craft.ts. paws: only what he holds. What stands here or grows here with that name comes first. */
  #exact(thing: string, paws = false): string {
    const t = this.clothes.exact(thing, paws), what = parse(t)?.what, s = this.#s
    if (!what || this.#thing(t) || this.own.find(t) || this.#lies(t)) return t
    return paws ? exactly(t, k => s.carry[k]) : what !== 'fish' && this.#sources(what).length ? t : exactly(t, k => this.have()[k])
  }
  /** What he has of it in another state than he said: "You have 1 dry pot of clay here." Else he believes that it is gone. */
  #other(what: string, any = false): string { const have = this.#seen(), k = have[what] ? (any ? what : undefined) : statesOf(what).find(k => have[k]); return k ? ` You have ${some(have[k]!, k)} here${STUFF[`cooked ${k}`] ? (have[k]! > 1 ? ', and they are raw' : ', and it is raw') : ''}.` : '' }
  /** What he has here, without what swam into his trap by itself: he cannot know of that. */
  #seen(): Have { const s = this.#s, out: Have = {}; for (const g of [s.carry, ...this.heaps().filter(h => !s.built.some(b => b.id === h.in && isTrap(b))).map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n; return out }
  #batches(what: string): Batch[] { return [this.#s.carry, ...this.heaps().filter(h => this.#mayTake(h)).map(h => h.has)].flatMap(g => g[what] ?? []) }
  /** Only with "knack". What he says of the act that his paws do now: a pile that he laid down for another thing stays out of it. undefined: he does nothing now, and all that lies here is his. */
  #said: string | undefined
  #why: string | undefined // what he lays down now is for this
  #mayTake(h: Heap, said = this.#said): boolean { return said === undefined || mayTake(this.#s, h, said) }
  /** Does it with his words for it, and tells him of the piles that his paws left alone. named: the stuff that he named. */
  #sorted(said: string, named: string[], does: () => string): string {
    if (!grows('knack')) return does()
    const s = this.#s, before = this.#said, was = s.activity, all = [before, said].filter(Boolean).join(' '), saved = before === undefined ? this.heaps().filter(h => kept(s, h, all)) : []
    this.#said = all
    try {
      const had = does(), took = saved.flatMap(h => { const o = s.heaps.find(o => o.id === h.id)?.has, less_ = Object.keys(h.has).flatMap(k => { const n = h.has[k]!.n - (o?.[k]?.n ?? 0); return n > 0 ? [some(n, k)] : [] }); return less_.length ? [`You took ${list(less_)} that you kept ${forWords(h.for!)}.`] : [] }), says = took.length ? `${had} ${took.join(' ')}` : had, a = s.activity, left = before !== undefined || (a !== was && !(a.kind === 'try' && didFail(a.then.event))) ? [] : this.heaps().filter(h => !this.#mayTake(h)), told = `${says} `.toLowerCase()
      const of = left.flatMap(h => { const open = openIn(s, h, all), kinds = Object.keys(h.has).filter(k => !open[k]).filter(k => named.includes(k) || told.includes(` ${plainOf(k)}`) || told.includes(` ${stuff(k).one}`)); return kinds.length ? [liesFor(h, kinds)] : [] })
      return of.length ? `${says.replace(/^You have no [^.]* in your paws or beside you\. ?/, '')} ${once(of)}`.trim() : says // "beside you" would be no truth
    } finally { this.#said = before }
  }
  /** What he lays down now lies there for this. */
  layFor(why: string | undefined, lay: () => string): string {
    if (!why || !grows('knack')) return lay()
    const had = new Set(this.#s.heaps)
    this.#why = why
    try { const says = lay(), is = this.#s.heaps.find(h => !had.has(h) && h.for && sameReason(h.for, why)); return is ? `${says} ${Object.values(is.has).reduce((n, b) => n + b.n, 0) === 1 ? 'It lies' : 'They lie'} there ${forWords(why)}.` : says } finally { this.#why = undefined }
  }
  #fromPaws = false // what he holds goes first, and only then what lies there
  /** The heap that he takes it out of first, when he said where. */
  #outOf = ''
  #use(uses: Have) {
    const s = this.#s
    for (const [what, n] of Object.entries(uses)) {
      let left = n
      if (this.#fromPaws) { left -= Math.min(n, s.carry[what]?.n ?? 0); s.carry = less(s.carry, what, n - left) }
      const at = this.#outOf, all = this.heaps().filter(h => this.#mayTake(h)).sort((a, b) => (this.#said === undefined ? 0 : Number(kept(s, a, this.#said)) - Number(kept(s, b, this.#said)))) // in the cold he takes what he kept for something else last
      for (const h of at ? [...all.filter(h => h.id === at), ...all.filter(h => h.id !== at)] : all) { const k = Math.min(left, h.has[what]?.n ?? 0); if (k > 0) { this.#lifts(what, h); s.heaps = s.heaps.map(o => (o.id === h.id ? { ...o, has: less(o.has, what, k) } : o)).filter(o => Object.keys(o.has).length); left -= k } }
      if (left > 0) s.carry = less(s.carry, what, left)
    }
  }
  /** Into his paws, and on the ground in front of him what they do not hold. Returns how much is on the ground. */
  give(what: string, n: number, old = 0, wet = 0, air = 0): number {
    const s = this.#s, fits = what === 'basket' ? n : Math.max(0, Math.min(n, Math.floor((this.room - this.load) / stuff(what).kg + 1e-6)))
    if (fits) s.carry = put(s.carry, what, fits, old, wet, air)
    if (n > fits) this.#lay(what, n - fits, old, wet, air)
    return n - fits
  }
  #lay(what: string, n: number, old = 0, wet = 0, air = 0, into?: Heap) {
    const s = this.#s, h = into ?? this.#pileHere(what, wet), both = grows('order') && grows('knack') && h && !h.in && !h.into && s.heaps.includes(h) ? together(reasonOf(s, h), this.#why) : undefined, why = both ? { for: both.for, since: both.for ? this.#now : undefined } : grows('knack') && this.#why && !h?.in && !h?.into ? { for: this.#why, since: this.#now } : {}
    if (h) this.#laid.delete(`${h.id} ${what}`)
    if (h && s.heaps.some(o => o.id === h.id)) { s.heaps = s.heaps.map(o => { if (o.id !== h.id) return o; const { into: held, ...rest } = o; return { ...(both ? bare(o) : held && o.has[held] ? o : rest), ...(both && !both.for ? {} : why), has: put(o.has, what, n, old, wet, air) } }); return } // a basket that is gone holds nothing, also when a new one comes there
    const at = (i: number) => { const a = s.heading + 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.6; return { x: s.x + Math.sin(a) * 0.6, z: s.z + Math.cos(a) * 0.6 } }, { x, z } = (h ? undefined : grows('order') ? this.beside(what) : [0, 1, 2, 3, 4, 5].map(at).find(p => !this.#atAsh(p) && !(grows('knack') && s.heaps.some(o => o.for !== undefined && Math.hypot(o.x - p.x, o.z - p.z) < 0.35)))) ?? at(0) // on the ground is not on the ash
    s.heaps = [...s.heaps, h ? { ...h, ...why, has: put({}, what, n, old, wet, air) } : { id: `h${++s.made}`, x, z, ...why, has: put({}, what, n, old, wet, air) }]
  }
  /** With "order": free ground beside him that is not on the way to his door, not at a fire and not on his bed. undefined: there is none, and it lies before him. */
  beside(what = '', from = 0.6, turn = 0.5): { x: number; z: number } | undefined {
    const s = this.#s, room = homeAt(s.built, s.x, s.z), may = this.#belongs(what), land = walkable(s.built), ways = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], all = [from, 0.9, 1.3, 1.7, 2.1, 2.6].flatMap(r => ways.map(i => { const a = s.heading + turn + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.6; return { x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r } }))
    const free = all.filter(p => !keptFree(s, p.x, p.z, 0, may) && !this.#atAsh(p) && homeAt(s.built, p.x, p.z) === room && !land.blocked(p.x, p.z))
    if (room?.kind === 'house') { const wall = (p: { x: number; z: number }) => { const [u, v] = local(room, p.x, p.z); return Math.hypot(p.x - s.x, p.z - s.z) < 1.75 && (Math.abs(u) > HU - 0.6 || v < 0.6 - HV) }; free.sort((a, b) => Number(wall(b)) - Number(wall(a))) } // along a wall, when one is in reach
    return free.find(p => !s.heaps.some(o => !o.in && Math.hypot(o.x - p.x, o.z - p.z) < 0.35)) ?? free[0]
  }
  /** The fire beside him that he means with "ash". With "sense" one that is out comes first, so that nothing goes into the flames beside it. */
  #ashFirst(by: (a: Fire, b: Fire) => number): Fire | undefined { const burns = (f: Fire) => Number(grows('sense') && f.until > this.#now); return this.#s.fires.filter(f => this.#near(f) < BESIDE).sort((a, b) => burns(a) - burns(b) || by(a, b))[0] }
  /** With "sense": is this right on a fire, or on the ash of one? */
  #atAsh(h: { x: number; z: number }) { return grows('sense') && this.#s.fires.some(f => onAsh(h, f)) }
  /** His home, where what he lays down goes under the roof. */
  isHome(on: string): boolean { return AT_HOME.test(on.trim().toLowerCase()) }
  /** With "order": wet stuff does not go to the dry, because all of a kind in a heap is as wet as the rest. And a heap is only so large. */
  #alikeIn(h: Heap, what: string, wet = 0): boolean { const has = h.has[what]; return (!has || Math.abs(has.wet - wet) < DAMP) && Object.values(h.has).reduce((n, b) => n + b.n, 0) < IN_HEAP }
  /** Two piles for two things stay two. */
  #joins(h: Heap, what = '', wet = this.#s.carry[what]?.wet): boolean { if (grows('order') && !this.#alikeIn(h, what, wet)) return false; return !grows('knack') || (grows('order') ? !!together(reasonOf(this.#s, h), this.#why) : sameReason(reasonOf(this.#s, h), this.#why)) }
  /** What may lie at the fire and on his bed: what burns, what strikes a spark, stones for a ring and food, and something soft. */
  #belongs(what: string) { const k = STUFF[what]; return k ? { fire: fuelIn(what) > 0 || !!k.hard && !k.tool || !!k.food, bed: !!k.soft && !k.food } : {} }
  /** What lies on the ground so near that more of it goes there. */
  #pileHere(what = '', wet?: number) { const s = this.#s, kind = grows('order') && this.#atCamp() ? kindOf(what, true) : undefined, alike = (o: Heap) => kind !== undefined && this.#near(o) < BESIDE && Object.keys(o.has).some(k => kindOf(k, true) === kind) && homeAt(s.built, o.x, o.z) === homeAt(s.built, s.x, s.z); return s.heaps.filter(o => !o.in && !vesselOf(o) && this.#joins(o, what, wet) && (this.#near(o) < 1.6 || alike(o)) && !(grows('order') && doorAt(s.built, o.x, o.z)) && !this.#atAsh(o) && !s.built.some(b => !b.held && onBed([o], b).length) && !this.#stoneUnder(o)).sort((a, b) => Number(alike(b)) - Number(alike(a)) || this.#near(a) - this.#near(b))[0] }
  /** Is he at his home, with its rack and its fire? */
  #atCamp(): boolean { return homesOf(this.#s.built).some(h => !!roofed(h) && this.#near(h) < 9) }
  #laid = new Map<string, { x: number; z: number; n: number }>() // what he laid down himself, by its heap and its kind. It is not saved: after a new start he hears only that it lies there
  /** Did he lay all of this kind here himself, and is it still where he laid it? */
  #his(h: Heap, what: string) { const m = this.#laid.get(`${h.id} ${what}`), n = h.has[what]?.n ?? 0; if (!m || m.x !== h.x || m.z !== h.z || n > m.n) return false; m.n = n; return true }
  /** The same as #lay, and he did it himself. */
  #puts(what: string, n: number, b: Batch, into = this.#pileHere(what, b.wet)) {
    const s = this.#s, before = into?.has[what]?.n ?? 0, all = !before || this.#his(into!, what)
    this.#lay(what, n, b.old, b.wet, b.air, into)
    const h = into ? s.heaps.find(h => h.id === into.id) : s.heaps.at(-1)
    if (this.#laid.size > MOST_LAID) for (const k of this.#laid.keys()) if (!s.heaps.some(h => k.startsWith(`${h.id} `))) this.#laid.delete(k)
    if (h && all) this.#laid.set(`${h.id} ${what}`, { x: h.x, z: h.z, n: before + n })
  }
  /** The loose stones of the land on which this lies, when it lies on such. It lies just where they are then, so nothing more is saved. */
  #stoneUnder(h: Heap): string | undefined { const on = h.in ? undefined : this.#sources(undefined, [h.x, h.z], 0.02).find(o => bears(o.what, Object.keys(h.has))); return on && (on.n > 1 ? plainOf(on.what) : stuff(on.what).one) }
  /** What a heap on the ground lies on. */
  #under(h: { x: number; z: number }) { const home = homeAt(this.#s.built, h.x, h.z), floor = home && partOf(home, 'floor'); return floor && floor.left <= 0 ? 'floor' : 'ground' }
  /** The same for the next look. With "sense" it names the ash and his roof, as the answer did when he laid it there. While a fire burns there, no ash is to see. */
  #seenOn(h: Heap): string {
    const s = this.#s, on = this.#under(h)
    if (!grows('sense') || h.in) return on
    return this.#atAsh(h) && !s.fires.some(f => f.until > this.#now && onAsh(h, f)) ? 'ash' : (grows('order') && liesAt(s, h, on)) || (roofOver(s.built, h, -0.1) ? `${on} under your roof` : on)
  }
  /** "On the ground (close, behind you): 1 bunch of herbs, where you laid it." More kinds lie side by side. The word "heap" made him believe that his herbs slide down into one, and he carried them away again and again. */
  #lying(h: Heap, where: string, goods: string): string {
    const kinds = Object.keys(h.has), one = kinds.length === 1 ? kinds[0]! : undefined, bed = this.#s.built.find(b => !b.held && onBed([h], b).length), on = bed ? called(bed) : (h.in ? this.#b.grown?.by('boat', p => p.under(h)) : undefined) ?? this.#stoneUnder(h) ?? this.#seenOn(h), why = reasonOf(this.#s, h), his = kinds.map(k => this.#his(h, k)).every(Boolean)
    return `On the ${on} (${where}): ${goods}${one ? '' : ', side by side'}${his ? `, where you laid ${one && h.has[one]!.n === 1 ? 'it' : 'them'}` : ''}${why && grows('knack') ? `, ${forWords(why)}` : ''}.`
  }
  /** With "sense": out of which thing of his he takes it, or that it lay there. From "You have 3 sticks now" alone he believed that the sticks of his own basket were new ones. undefined: it comes from no store of his, but swam into his trap, or it is the empty basket itself. */
  #takesFrom(h: Heap, k: string, n: number): string | undefined {
    const b = h.in ? this.#s.built.find(b => b.id === h.in) : undefined, v = vesselOf(h), it = some(n, k), why = reasonOf(this.#s, h)
    if (!grows('sense') || v === k || (b && isTrap(b))) return
    if (v) return `You took ${it} out of your ${v}`
    if (b) { const at = inOn(b, called(b), this.#s.built); return `You took ${it} ${at.startsWith('on ') ? `off ${at.slice(3)}` : at.startsWith('in ') ? `out of ${at.slice(3)}` : `down from ${at}`}` }
    return `You took up ${!this.#his(h, k) ? `${it} that lay there` : `${n < h.has[k]!.n ? it : `the ${n > 1 ? it : stuff(k).one}`} that you laid down`}${why && grows('knack') ? ` ${forWords(why)}` : ''}`
  }
  /** Loose stuff that he names to lay something on, when it is here. bears: this can lie on it. Rocks, places and what somebody built are not loose. */
  #base(on: string, kinds: string[]): { of: string; bears: boolean; at?: Pt; into?: Heap; paws?: true } | undefined {
    const s = this.#s, n = on.toLowerCase().replace(/^(on|onto|on top of|over|upon) /, '').replace(/^(the|my|a|an|some) /, ''), what = BUILT.test(n) || isLandmark(n) || (/\b(rocks?|boulders?)\b/.test(n) && !/\bflat rocks?\b/.test(n)) || !isLoose(n) ? undefined : stuffIn(n)
    if (!what) return
    const into = s.heaps.filter(h => !h.in && !vesselOf(h) && h.has[what] && this.#near(h) < BESIDE).sort((a, b) => this.#near(a) - this.#near(b))[0], [src] = this.#sources(what), of = (n: number) => (n > 1 ? plainOf(what) : stuff(what).one), ok = bears(what, kinds)
    if (src) return { of: of(src.n), bears: ok, at: src.at }
    if (into) return { of: of(into.has[what]!.n), bears: ok, into }
    if (s.carry[what]) return { of: of(s.carry[what]!.n), bears: false, paws: true }
    return this.digging?.under(what) ? { of: plainOf(what), bears: false } : undefined
  }
  /** Without the basket his paws hold less: what is too much falls beside him. at: the heap that he just laid down, when the rest can lie somewhere else. The words for it, or nothing. */
  #spill(at?: string): string {
    const s = this.#s, fell: string[] = []
    let there = !at || !grows('sense')
    for (const [k, b] of Object.entries(s.carry).filter(([k]) => !stuff(k).tool)) { const over = this.load - this.room, m = Math.min(b.n, Math.ceil(over / stuff(k).kg - 1e-6)); if (over > 1e-6 && m > 0) { s.carry = less(s.carry, k, m); const to = this.#pileHere(k)?.id; this.#lay(k, m, b.old, b.wet, b.air); there ||= (to ?? s.heaps.at(-1)!.id) === at; fell.push(some(m, k)) } }
    return fell.length ? ` Your paws do not hold the rest: ${list(fell)} ${fell.length > 1 || !/^1 /.test(fell[0]!) ? 'lie' : 'lies'} ${there ? 'there too' : `on the ${this.#under(s)} beside you`}.` : ''
  }
  #worn(tool: string, much: number) { // a tool lasts for some time, and then it breaks
    const s = this.#s, now = (s.used[tool] ?? 0) + much * (tool === 'old knife' || tool === 'axe head' ? 0.25 : 1)
    if (this.#lent?.what === tool) return this.#lent.worn(much)
    s.used = { ...s.used, [tool]: now }
    if (now < 1) return
    s.used = { ...s.used, [tool]: 0 }
    this.#use({ [tool]: 1 })
    s.news = [...s.news, `The ${stuff(tool).one} broke.`].slice(-6)
  }

  /** They are used up: what lies beside him first, and then what he holds. */
  uses(h: Have) { this.#use(h) }
  /** A part of one is used up. At the end it is gone. */
  spend(what: string, part: number) { const s = this.#s, now = (s.used[what] ?? 0) + part; s.used = { ...s.used, [what]: now >= 0.99 ? 0 : now }; if (now >= 0.99) this.#use({ [what]: 1 }) }

  // ---- where he is

  /** A place that he knows by this name, in his own words: is he there? undefined: it is no place. */
  #at(on: string): { name: string; here: boolean } | undefined {
    const s = this.#s, plain = (t: string) => t.trim().toLowerCase().replace(/^(on|in|at|into|inside|onto|to|under|by|beside|near|next to|in front of)\s+/, '').replace(/^(the|my|a) /, ''), n = plain(on), old = placeCalled(s, n)
    const all = [...knownPlaces(s).filter(p => plain(p.name) === n), ...(old ? [old] : [])]
    return all[0] && { name: /^\p{Lu}/u.test(all[0].name) ? all[0].name : `the ${all[0].name}`, here: all.some(p => Math.min(this.#near({ x: p.at[0], z: p.at[1] }), this.#near({ x: p.stand[0], z: p.stand[1] })) < BESIDE) }
  }
  /** The same for a found thing that he lays down: only a thing that stands there, or a basket. */
  knownAt(on: string): { name: string; here: boolean } | undefined {
    const at = this.#at(on), n = at?.name.replace(/^the /, '').toLowerCase()
    return at && (this.#s.built.some(b => !b.held && b.name.toLowerCase() === n) || this.#s.heaps.some(h => vesselOf(h) === n)) ? at : undefined
  }
  /** Is what he names only the ground here, or something that stands in it? Things lie beside it then. */
  #ground(on: string): boolean {
    const s = this.#s, t = on.toLowerCase(), h = homeAt(s.built, s.x, s.z)
    return /\b(ground|grass|floor|heap|pile|here|earth|me|spot)\b/.test(t) || (/\bash(es)?\b/.test(t) && s.fires.some(f => this.#near(f) < BESIDE)) || (/tree|trunk/.test(t) && !!treeNear(s.x, s.z, 2.5)) || (!!h && /shelter|house|hut|home/.test(t)) || (BY.test(on) && !!(this.#thing(on.replace(BY, '')) || this.#base(on.replace(BY, ''), []))) || !!this.#at(on)?.here
  }

  // ---- taking and laying down

  /** Where the nearest thing of a kind lies or grows that he has seen, as he remembers it. */
  source(name: string, far = 200, least = 1): Pt | undefined {
    const s = this.#s, what = STUFF[name] ? name : stuffIn(name), field = this.#b.grown?.by('farm', f => f.source(STUFF[name] ? plainOf(name) : name))
    if (field) return field
    if (what?.startsWith('~')) { const off = (o: RawPlace) => Math.hypot(o.stand[0] - s.x, o.stand[1] - s.z) + (o.d.lie === 'wash' ? FEW : 0); return knownRaws(s, Math.min(far, KNOWS)).filter(o => o.what === what && o.n > 0).sort((a, b) => off(a) - off(b))[0]?.stand }
    const o = what && MATERIALS.includes(what as Material) ? knownSource(s, what as Material, least) : undefined
    return o && Math.hypot(o.at[0] - s.x, o.at[1] - s.z) < far ? o.at : undefined
  }
  /** The nearest place where it lies: a heap of his, or the land. Things in his paws do not count. */
  lies(name: string): Pt | undefined {
    const goes = this.play.sees(name) ?? this.play.look(name)?.at
    if (goes) return goes
    if (/\bbush/i.test(name) || BUILT.test(name)) return // a bed of leaves is no leaves
    if (!stuffIn(name)) name = groupIn(name, k => this.#s.heaps.some(h => h.has[k]) || this.source(k))?.what ?? name
    const s = this.#s, what = STUFF[name] ? name : stuffIn(name), far = (p: Pt) => Math.hypot(p[0] - s.x, p[1] - s.z)
    const grow = grows('sense') && !!this.source(name, 200) // also a single one
    const nearest = (least: number) => {
      const at = this.source(name, 200, least), hung = (h: Heap) => !!at && grows('sense') && !HUNG.test(name) && s.built.some(b => b.id === h.in && hangsOn(b)) // what hangs to dry stays there, so he means what grows, as in goNear() of world.ts
      const kept = (h: Heap) => grow && !STORED.test(name) && !!vesselOf(h) && !!what && !!stuff(what).food && s.body.food >= FED // his store is for eating. When he is not hungry he means where they grow
      const wild = grows('sense') && WILD.test(name) && !STORED.test(name) // "fresh roots in the ground" are never the ones in his basket
      return [...s.heaps.filter(h => what && (h.has[what]?.n ?? 0) >= least && !hung(h) && !kept(h) && !(wild && keeps(h)) && (!h.id.startsWith('w') || this.#near(h) < 14)).map((h): Pt => [h.x, h.z]), ...(at ? [at] : [])].sort((a, b) => far(a) - far(b))[0]
    }
    // With "home": who goes to "sticks" does not mean the single one that he left at his home, when he knows a place with more.
    return (grows('home') && !isOne(name) ? nearest(Math.max(2, parse(name)?.n ?? 0)) ?? nearest(2) : undefined) ?? nearest(1)
  }
  /** Which stuff his words mean within so many metres: the word for a thing, one of a group ("firewood", "tinder"), or the same thing in another state. ok: only these heaps count. */
  kindNear(name: string, far: number, ok: (h: Heap) => boolean = () => true): string | undefined {
    const near = this.#s.heaps.filter(h => this.#near(h) < far && ok(h)), has = (k: string) => near.some(h => h.has[k]) || !!this.source(k, far)
    return (parse(exactly(name, has)) ?? groupIn(name, has))?.what
  }
  #raws(at: Pt = [this.#s.x, this.#s.z], r = REACH) { return rawsNear(this.#s, at, r, this.#now) }
  #sources(what?: string, at: Pt = [this.#s.x, this.#s.z], r = REACH): Src[] { const s = this.#s; return [...sourcesNear(at, r).map(o => ({ id: o.id, what: o.what as string, at: o.at, n: amountAt(o, s.taken, this.#now, s), lie: undefined as Lie | undefined })), ...this.#raws(at, r).map(o => ({ id: o.id, what: o.what, at: o.at, n: o.n, lie: o.d.lie as Lie | undefined }))].filter(o => (!what || o.what === what) && o.n > 0).sort((a, b) => Number(a.lie === 'wash') - Number(b.lie === 'wash') || Math.hypot(a.at[0] - s.x, a.at[1] - s.z) - Math.hypot(b.at[0] - s.x, b.at[1] - s.z)) }
  /** All that grows or swims goes from its place into his paws here. */
  #took(id: string, n: number, what: string) {
    this.#b.grown?.feels?.got(this.#s, what, n); this.#b.grown?.ties?.took(this.#s, what, this.#now)
    const s = this.#s, raw = isRawPlace(id) && this.#raws().find(o => o.id === id)
    if (raw) { s.dug = dig(raw.d, n, s.dug ?? {}, this.#now).dug; s.seen = { ...s.seen, things: { ...s.seen.things, [id]: raw.n - n } }; return }
    s.taken = takeFrom(id, n, s.taken, this.#now, s).taken; s.seen = { ...s.seen, things: { ...s.seen.things, [id]: amountAt(id, s.taken, this.#now, s) } }
  }

  /** One go at what lies or grows there: how much of it his paws get, how slow that is, and what is gone from there then. */
  #goAt(src: Src) {
    const hard = (src.lie && HOLDS[src.lie]) ?? 1, tool = src.lie && DIGS.find(k => this.have()[k])
    return { n: tool || hard < 2 ? src.n : Math.min(src.n, LITTLE), slow: tool ? hard / 2 : hard, took: (n: number) => { this.#b.face(src.at); this.#took(src.id, n, src.what); if (tool) this.#worn(tool, 0.01 * hard) } }
  }
  /** With his drive: what he names for a try and does not have, but what lies or grows within reach. He takes it first, as "gather" does, and the time for it goes to the work. When something else that he names is not here, he takes nothing. */
  #fetch(t: Try): { t: Try; took?: { all: string[]; ms: number } } | string {
    const s = this.#s, now = this.#now, all = this.have(), idea = t.idea ?? '', none = { t }, lies = (k: string) => (k === 'fish' ? undefined : this.#sources(k)[0])
    // "Make a hat": what he does follows from what he has then.
    const then: Have = { ...all }; for (const o of t.things) { const p = parse(o); if (p && !all[p.what] && lies(p.what)) then[p.what] = p.n || 4 }
    const act = actOf(t.action, idea, then) ?? (MAKES.test(t.action.trim()) && wished(idea)?.sure ? 'tie' : undefined)
    if (!this.#b.grown?.drives || !act || this.#lent || this.#b.heavy() || tooWeak(s, act)) return none
    const need: { src: Src; n: number }[] = [], asks = new Map<string, number>(), wood = (act === 'cut' || act === 'hit') && !!treeNear(s.x, s.z)
    const other = (o: string) => /tree|fire|water|ground|\b(paws?|hands?|claws?|teeth)\b/i.test(o) || !!this.own.find(o) || !!this.#thing(o) || !!this.#lies(o)
    for (const o of t.things) {
      if (other(o)) continue
      const p = parse(o) ?? groupIn(o, k => all[k] || lies(k)), has = p ? all[p.what] ?? 0 : 0
      if (!p) return none // nobody knows what that is
      if ((wood && ['stick', 'pole', 'log', 'bark'].includes(p.what))) continue
      asks.set(p.what, (asks.get(p.what) ?? 0) + (p.n || (asks.has(p.what) || has ? 0 : o.toLowerCase().trim().endsWith(stuff(p.what).one) && stuff(p.what).one !== stuff(p.what).many ? 1 : Infinity)))
      if (!has && !lies(p.what)) return none
    }
    for (const [k, asked] of asks) { // the same stuff named two times is one need
      const n = asked - (all[k] ?? 0), src = n > 0 ? lies(k) : undefined
      if (!src) continue
      if (act === 'dig' && (k === 'roots' || k === 'clay' || src.lie)) return /\b(holes?|pits?|hollow|ditch|trench|channel|beds?|garden|pond|pool|cellar|path|steps?|heap|mound|dam)\b/i.test(idea) ? none : this.gather(plainOf(k), asked < Infinity ? n : undefined)
      need.push({ src, n })
    }
    const p = t.on && !other(t.on) && !this.#at(t.on) && t.things.length ? parse(t.on) : undefined, src = p && !all[p.what] && !asks.has(p.what) ? lies(p.what) : undefined
    if (src && ['stack', 'spread', 'lean'].includes(act) && stuff(src.what).soft && !p!.n) t = { ...t, on: 'ground' } // "on the long grass": it still grows there, and he works on it
    else if (src && ['hit', 'rub', 'tie', 'lean', 'stack', 'spread'].includes(act) && !(wood && ['stick', 'pole', 'log', 'bark'].includes(src.what))) need.push({ src, n: p!.n || 1 })
    let load = this.load, ms = 0
    const takes = need.map(({ src, n }) => { const o = this.#goAt(src), kg = stuff(src.what).kg, m = Math.min(n, o.n, Math.floor((this.room - load) / kg + 1e-6)); load += Math.max(0, m) * kg; return { k: src.what, m, o } }), full = takes.find(o => o.m < 1 && !all[o.k])
    if (full) return pawsFull(s, '', `${big(some(1, full.k))} is too much on top of it.`)
    const got = takes.filter(o => o.m > 0)
    for (const { k, m, o } of got) { o.took(m); this.give(k, m, 0, damp(now, s)); ms += takes_(k, m, o.slow); this.#b.enjoy(`gather ${k}`, 4) }
    return got.length ? { t, took: { all: got.map(o => some(o.m, o.k)), ms } } : { t }
  }
  /** The time for what he took goes to the work, and the work is not further for it. */
  #after({ all, ms }: { all: string[]; ms: number }, was: Activity, says: string): string {
    const s = this.#s, a = s.activity, what = list(all), only = a === was || !('until' in a)
    for (const o of only ? all.slice(1) : all) this.#b.changed(`Gathered ${o}`)
    this.#b.start(only ? { kind: 'try', act: 'spread', then: { event: `Gathered ${all[0]}` }, start: this.#now, until: this.#now + ms } : samePlace(a, a.kind === 'work' ? { ...a, until: a.until + ms, rate: (a.rate * (a.until - a.start)) / (a.until - a.start + ms) } : { ...a, until: a.until + ms }) as Activity)
    return `${says} For it you took ${what} that ${all.length < 2 && /^1 /.test(what) ? 'was' : 'were'} within reach.`
  }

  /** His words for what he takes. When fresh ones grow some steps away he means those. What hangs to dry he means only when he says so: else it stays there, and he hears of it. */
  #exactFresh(thing: string): string {
    const out = grows('sense') && /^(basket|pot)$/.test(parse(thing)?.what ?? '') ? /^(.+?) (?:from|out of|in|inside) (?:(?:my|the|your) )?(?:basket|pot)$/i.exec(thing.trim())?.[1] : undefined
    if (out && stuffIn(out)) return this.#exactFresh(out) // "long grass from my basket" is the grass, and the basket stays where it is
    const own = this.#exact(thing), k = parse(own)?.what, fresh = parse(thing)?.what
    const hung = own === thing && fresh && HUNG.test(thing) && !this.have()[fresh] ? statesOf(fresh).find(k => this.have()[k]) : undefined // "herbs from the rack" are the dried ones that hang there
    if (hung) return `${parse(thing)!.n || ''} ${plainOf(hung)} that hang there`.trim()
    if (own === thing || !k) return thing
    return HUNG.test(thing) || foodState(thing) || (!(fresh && this.source(fresh, FRESH_NEAR)) && !(grows('sense') && this.#hangsOnly(k))) ? own : thing
  }
  /** Is all that he has of it hung up? */
  #hangsOnly(k: string): boolean { const s = this.#s; return !s.carry[k] && !this.heaps().some(h => h.has[k] && !s.built.some(b => b.id === h.in && hangsOn(b))) }
  gather(thing = '', many?: number): string {
    const whole = grows('sense') ? this.stores.whole(thing, this.heaps()) : undefined, up = whole && !this.#b.heavy() ? this.stores.lift(whole, thing) : undefined
    if (up) return up
    thing = whole ?? thing // "the basket with the leaves" is the basket, and not the leaves
    thing = this.#b.grown?.by('plant', p => p.holds(thing, true)) ?? thing
    const own = this.#b.grown?.by('stone', p => p.takes(thing)) ?? this.#b.grown?.by('bees', p => p.gather(thing, many)) ?? this.#b.grown?.by('plant', p => p.gather(thing, many))
    if (own !== undefined) return own
    thing = this.#exactFresh(thing)
    const field = this.#b.grown?.by('farm', f => f.gather(thing))
    if (field !== undefined) return field
    // "Nuts or berries": the first one of these that is here. "Nuts and berries": both. When none of it is, he hears of each.
    const each = thing.split(/\s*(?:,|\band\b|\bor\b)\s*/i).filter(p => stuffIn(p))
    if (each.length > 1 && new Set(each.map(stuffIn)).size === each.length) {
      const none: string[] = [], not: string[] = []
      for (const [i, p] of each.entries()) {
        const { activity, carry } = this.#s, says = this.gather(p, many)
        if (this.#s.activity === activity && this.#s.carry === carry) { none.push(says); not.push(this.#truth(p, says)); continue }
        if (/\bor\b/i.test(thing)) return says
        return once([says, ...not, ...each.slice(i + 1).map(p => this.#alsoTakes(p, many))])
      }
      return [...new Set(none)].join(' ')
    }
    const s = this.#s, now = this.#now, land = ofLand(thing, s.built), heaps = this.heaps().filter(h => !land || !keeps(h)).sort((a, b) => (grows('knack') ? Number(!!a.for) - Number(!!b.for) : 0)), word = thing ? parse(thing) ?? (DRY_WORD.test(thing) ? groupIn(thing, k => heaps.some(h => h.has[k] && h.has[k]!.wet <= WET)) : undefined) ?? groupIn(thing, k => this.#sources(k).length || heaps.some(h => h.has[k] && !s.built.some(b => b.id === h.in && hangsOn(b)))) ?? groupIn(thing, k => heaps.some(h => h.has[k])) : undefined, what = word?.what
    if (/^(some |the )?water$/.test(thing) && waterNear(s.x, s.z, REACH)) return 'The water runs out between your paws, and they are empty again.'
    if (thing && !what && /^((the|my|our) )?catch$/i.test(thing.trim())) return this.gather('fish', many)
    const wood = deadWords(thing), heavy = this.#b.heavy(), off = () => { const tree = heavy ? undefined : this.firewood.tree(REACH); return tree && this.#wood.branches(tree) }, dead = wood === 'dead' || (wood && !what) ? off() : undefined
    if (dead) return dead
    if (thing && !what) return `There ${isAre(thing)} no ${noun(thing)} within reach that you can take.${wood ? this.#moreSticks() : ''}`
    if (heavy) return pawsFull(s, heavy)
    const lifted = what && this.stores.lift(what)
    if (lifted) return lifted
    const most = many ?? (word?.n || Infinity), dry = !!what && !stuff(what).food && DRY_WORD.test(thing) // he wants it for a fire: the dry ones first, and else he hears that they are wet
    const take = (k: string, n: number, from: () => void, slow = 1, old = 0, wet = 0, air = 0, out?: (m: number) => string | undefined): string => {
      const free = k === 'basket' ? n : Math.floor((this.room - this.load) / stuff(k).kg + 1e-6), m = Math.min(n, most, free)
      if (free < 1) return pawsFull(s, '', `${big(some(1, k))} is too much on top of it.`)
      if (m < 1) return 'You took nothing.'
      const where = out?.(m), got = where ? `${where}. You have ${some(m + (s.carry[k]?.n ?? 0), k)} now.` : this.#gets({ [k]: m }, 'took', ' now')
      const short = grows('sense') && Number.isFinite(most) && m < most && m === n
      many = m; from()
      this.#b.start({ kind: 'gather', what: k, many: m, ...(old && { old }), ...(wet && { wet }), ...(air && { air }), start: now, until: now + takes_(k, m, slow) })
      return `${got}${dry && wet > WET ? ` ${m > 1 ? 'They are' : 'It is'} wet.${this.#dryOne(k)}` : ''}${m < n && m === free ? ' More does not go into your paws.' : ''}${short ? this.#rest(k) : ''}`
    }
    const ash = s.fires.find(f => f.coal && this.#near(f) < REACH)
    if (ash && (what === 'charcoal' || (!what && !this.#sources().length))) return ash.until > now ? 'The fire burns. It is too hot to touch.' : take('charcoal', ash.coal!, () => { s.fires = s.fires.map(f => (f === ash ? { ...f, coal: ash.coal! - many! } : f)) })
    const row = this.#ripe(what)
    if (row >= 0) { const r = s.rows[row]!, n = 4 + Math.round(3 * (r.size ?? 0)) + (this.#b.grown?.by('bees', p => p.helps()) ? 1 : 0); let rest = 0; const says = take(r.what!, n, () => { const bed = this.#beds()[Math.floor(row / 3)]; if (bed) this.#b.grown?.ties?.took(s, r.what!, now, { of: bed, caught: true }); s.rows = s.rows.map((o, i) => (i === row ? null : o)); this.#lay('seeds', 1); if ((rest = n - many!) > 0) this.#lay(r.what!, rest) }); return rest ? `${says} ${big(some(rest, r.what!))} ${rest > 1 ? 'lie' : 'lies'} on the ground beside you.` : says }
    const heap = (h: Heap, k: string, b: Batch) => take(k, b.n, () => { this.#fishing.fromTrap(k, many!, h); this.#lifts(k, h); s.heaps = s.heaps.map(o => (o.id === h.id ? { ...o, has: less(o.has, k, many!) } : o)).filter(o => Object.keys(o.has).length) }, 0.2, b.old, b.wet, b.air, m => this.#takesFrom(h, k, m))
    const dries = dry ? heaps.find(h => h.has[what!] && h.has[what!]!.wet <= WET) : undefined
    if (dries && damp(now, s) > WET) return heap(dries, what!, dries.has[what!]!)
    const mine = LEFT.test(thing) ? this.heaps().find(h => h.has[what!]) : undefined // "the roots that I left" are not the ones that grow here
    if (mine) return heap(mine, what!, mine.has[what!]!)
    const full = what === 'fish' && !!this.#b.grown?.feels && this.heaps().some(h => h.has.fish && s.built.some(b => b.id === h.in && isTrap(b))), src = full ? undefined : this.#sources(what)[0] // with his drive the fish in his trap come before those that still swim
    if (src?.what === 'fish') return this.#fishing.fish(src.id)
    if (what === 'fish' && !src && !this.have().fish && this.play.tiny()) return this.play.tiny()
    if (src) { const o = this.#goAt(src); if (!src.lie) this.#b.face(src.at); const was = s.activity, says = take(src.what, o.n, () => o.took(many!), o.slow, 0, damp(now, s)); return s.activity === was ? says : says + (this.#b.grown?.by('farm', f => f.found(src.id)) ?? '') }
    const hung = grows('sense') && !HUNG.test(thing) && !(what && isFinished(what)) ? heaps.filter(h => s.built.some(b => b.id === h.in && hangsOn(b)) && (!what || h.has[what] || (!foodState(thing) && statesOf(what).some(k => h.has[k])))) : []
    for (const h of heaps) if (!hung.includes(h)) for (const [k, b] of Object.entries(what ? h.has : inside(h))) if (!what || k === what) return heap(h, k, b)
    const loose = what && !stuff(what).food && !this.source(what, FRESH_NEAR) ? hung.find(h => h.has[what]) : undefined // no store of food, and there is no other: he means this one
    if (loose) return heap(loose, what!, loose.has[what!]!)
    if (hung[0]) {
      const on = s.built.find(b => b.id === hung[0]!.in)!, k = (what && !hung[0].has[what] ? statesOf(what).find(k => hung[0]!.has[k]) : what) ?? Object.keys(hung[0].has)[0]!, n = hung[0].has[k]!.n
      return `${big(some(n, k))} ${n > 1 ? 'hang' : 'hangs'} ${inOn(on, called(on), s.built)}, and ${n > 1 ? 'they stay' : 'it stays'} there. ${n > 1 ? 'They come' : 'It comes'} down when you gather "${plainOf(k)} that ${isAre(plainOf(k)) === 'are' ? 'hang' : 'hangs'} there". There ${what ? `${isAre(plainOf(k))} no other ${plainOf(k)}` : 'is nothing else'} within reach${what ? '' : ' that you can take'}.${what ? this.#nearest(what) : ''}`
    }
    const broke = wood === 'wood' ? off() : undefined
    if (broke) return broke
    if (what) this.#b.grown?.feels?.sought(s, what)
    if (what === 'stick') this.firewood.sought()
    if (wood === 'dead') return this.#noDead()
    const why = what === 'fish' ? this.#fishing.noFish() : whyNone(s, now, what)
    const holds = what && s.carry[what] ? ` You hold ${some(s.carry[what]!.n, what)}.` : ''
    if (what === 'berries' && why) return `There are no berries within reach.${holds}${why}`
    if (!what) return 'There is nothing within reach that you can take.'
    // It can be in a thing of his that lies here. That comes first, also where the land has no more of it.
    const plain = plainOf(what), bed = s.built.find(b => !b.held && distanceTo(b, s.x, s.z) < BESIDE && Object.values(b.mix).some(m => partsOf(m)[what])), small = bed ? undefined : this.heaps().flatMap(h => Object.keys(h.has)).find(k => { const o = stuff(k).tool ? undefined : this.#opens(k); return !!o && 'gives' in o && !!o.gives[what] }), kept = land ? this.heaps().find(h => keeps(h) && h.has[what]) : undefined, at = kept?.in ? s.built.find(b => b.id === kept.in) : undefined, inn = kept ? (at ? called(at) : vesselOf(kept)) : bed ? called(bed) : small && stuff(small).one
    const spent = inn && !kept ? [] : sourcesNear([s.x, s.z], REACH).filter(o => o.what === what)
    if (spent.length && grows('sense')) s.seen = { ...s.seen, things: { ...s.seen.things, ...Object.fromEntries(spent.map(o => [o.id, 0])) } } // he sees now that it is empty, so the nearest is another one
    if (spent.length && !kept) return `There ${isAre(plain)} no ${plain} here now.${holds}${why}${grows('sense') ? this.#elsewhere(what) : ''}`
    const his = !inn && this.digging?.under(what) // what he laid is no loose stuff: he hears where it is, and it stays there until he takes it up
    const else_ = this.#elsewhere(what), names = inn && (kept || !(else_ && grows('home') && what === 'stick')) // his shelter is no place for sticks when he sees or knows another one
    return `There ${isAre(plain)} no ${inn || his ? 'loose ' : ''}${plain} within reach.${holds}${names ? ` The ${plain} here ${isAre(plain)} ${at ? inOn(at, inn!, s.built) : `in the ${inn}`}.` : his ? ` The ${plain} here lie in the ground, where you laid them.` : ''}${why}${else_}`
  }
  /** He wanted more than was there: what else of it is here, and where he knows of more. */
  #rest(k: string): string {
    const n = this.#seen()[k]! - (this.#s.carry[k]?.n ?? 0) || 0, grow = this.#sources(k).reduce((a, o) => a + o.n, 0), more = n + grow
    return more > 0 ? ` ${big(some(more, k))} ${more > 1 ? 'are' : 'is'} still here within reach.` : ` No more of it is here.${this.#nearest(k)}`
  }
  /** Does he want more of it than what he laid by here in a basket or on a shelf, and more of it grows within so many metres? Then he goes there. "From my basket" is his store, and a heap on the ground lies there for him to take. */
  wantsMore(thing: string, many: number | undefined, far: number): boolean {
    const p = parse(thing), want = many ?? p?.n ?? 0
    if (!grows('sense') || !p || !want || STORED.test(thing) || HUNG.test(thing) || this.#sources(p.what).length) return false
    const lie = this.heaps().filter(h => h.has[p.what]), n = lie.reduce((a, h) => a + h.has[p.what]!.n, 0), more = this.source(p.what, far, n + 1)
    return n > 0 && n < want && lie.every(keeps) && !!more && more === this.source(p.what, far)
  }
  /** What he tries on a thing of his or on his fire that stands some steps away and not here: which one it is. undefined: it is here, his words do not name it for certain, or it is no such try. */
  awayFrom(t: Try): { of: Built | Fire | Heap; name: string; near: number; stays: string } | undefined {
    const wood = this.woodstack?.away(t) ?? this.pegs?.away(t)
    if (wood) return wood
    const s = this.#s, on = (t.on ?? '').trim(), low = on.toLowerCase().replace(/^((right|down) )?(on|onto|in|into|inside|to|at|over|under) /, ''), idea = t.idea ?? '', here = (f: { x: number; z: number }) => this.#near(f) < BESIDE, burns = (f: Fire) => f.until > this.#now
    if (!grows('sense') || !on || BY.test(on) || GROUND_FIRST.test(on) || another(`${on} ${idea}`) || /^(throw|toss|hurl|fling|lob|cast|chuck|skip|skim|bounce|float|sail|launch|roll|stroke|milk|push|pull|sing)\b/i.test(t.action.trim())) return
    // What he uses has to come with him. What lies here does not walk.
    const have = this.have(), uses = t.things.flatMap(o => { const k = parse(this.#exact(o))?.what; return k && have[k] ? [k] : [] }), lie = uses.filter(k => !s.carry[k]), stays = lie.length ? ` The ${list(lie.map(plainOf))} ${lie.length > 1 || isAre(plainOf(lie[0]!)) === 'are' ? 'lie' : 'lies'} here beside you.` : ''
    if (!uses.length) return // to ride there or to climb on it is another thing
    const fire = ON_FIRE.test(low), ash = ASH.test(low)
    if (fire || ash) {
      const all = s.fires.filter(f => ash || burns(f)).sort((a, b) => this.#near(a) - this.#near(b)), of = all[0]
      const strikes = LIGHTS_IT.test(t.action.trim()) // a cold place for a fire far away keeps nobody from a fire here
      return !of || s.fires.some(f => here(f) && (ash || burns(f))) || ((fire || (strikes && !burns(of))) && this.#near(of) >= FIRE_NEAR) ? undefined : { of, name: burns(of) ? 'fire' : 'ash', near: this.#near(of), stays }
    }
    const k = parse(low)?.what, home = this.#home('house', BESIDE)
    if ((k === 'basket' || k === 'pot') && !have[k]) { const of = s.heaps.filter(h => vesselOf(h) === k && this.#near(h) < KNOWN).sort((a, b) => this.#near(a) - this.#near(b))[0]; return of && { of, name: k, near: this.#near(of), stays } }
    if ((k && isLoose(low) && (have[k] || this.#sources(k).length)) || this.#thing(on) || this.own.find(on) || this.#lies(on) || (home && HOME_PART.test(low))) return
    const of = this.#thing(on, b => b.what !== 'mailbox', KNOWN), rest = of && [called(of), of.name, of.what, ...BED].reduce((o, n) => o.replaceAll(` ${n.toLowerCase()} `, ' '), spaced(low)).trim()
    return of && this.#near(of) >= 1 && (rest ?? '').split(' ').every(w => !w || OF_IT.test(w)) ? { of, name: called(of).replace(/^(the|my|an?) /i, ''), near: distanceTo(of, s.x, s.z), stays } : undefined
  }
  /** The answer for one thing of "fish and herbs", when the other one went well. He does not walk for it now, so it has no words about how far he reaches. */
  #truth(p: string, says: string): string {
    const all = says.split('. '), left = all.map((o, i) => (i < all.length - 1 ? `${o}.` : o)).filter(o => !/ within reach\b| too far away |here that you can eat\./.test(o))
    return left.length === all.length || / (hang|hangs) /.test(left[0] ?? '') ? left.join(' ') : [grows('sense') && says.includes(' no loose ') ? this.#notHere(p).replace(' no ', ' no loose ') : this.#notHere(p), ...left].join(' ')
  }
  #notHere(p: string): string { const k = stuffIn(p)!, plain = plainOf(k); return `You see no ${plain} here.` }
  /** The second thing of "sticks and stones". He takes it up in the same go, and the time for it is added. What his paws do not do in the same go he hears, and it stays there. */
  #alsoTakes(p: string, many?: number): string {
    const dry = DRY_WORD.test(p)
    p = this.#exactFresh(p)
    const s = this.#s, now = this.#now, a = s.activity, word = parse(p)!, k = word.what, plain = plainOf(k), src = k === 'fish' ? undefined : this.#sources(k)[0], store = !HUNG.test(p), land = ofLand(p, s.built), lie = this.heaps().filter(h => h.has[k] && !(land && keeps(h)) && !(store && s.built.some(b => b.id === h.in && hangsOn(b)))), h = (dry && lie.find(h => h.has[k]!.wet <= WET)) || lie[0], ash = k === 'charcoal' ? s.fires.find(f => f.coal && this.#near(f) < REACH) : undefined
    if (ash && !h) return ash.until > now ? 'The fire burns, and the charcoal in it is too hot to touch.' : 'You did not take the charcoal. It lies in the ash.'
    if (!src && !h && !this.#sources(k).length) return this.#ripe(k) >= 0 ? `You did not take the ${plain}. They are where they were.` : this.#truth(p, this.gather(p, many))
    const o = src && !(dry && h && damp(now, s) > WET && h.has[k]!.wet <= WET) ? this.#goAt(src) : undefined, b = h?.has[k], wet = !stuff(k).food && dry && (o ? damp(now, s) : b?.wet ?? 0) > WET, held = a.kind === 'gather' ? stuff(a.what).kg * a.many : 0, n = Math.min(o?.n ?? b?.n ?? 0, many ?? (word.n || Infinity)), m = Math.min(n, Math.floor((this.room - this.load - held) / stuff(k).kg + 1e-6))
    if (a.kind !== 'gather' || (!o && !b)) return `You did not take the ${plain}. They are where they were.`
    if (m < 1) return `The ${plain} stay there. Your paws do not hold them too.`
    const from = o ? undefined : this.#takesFrom(h!, k, m)
    if (o) o.took(m); else { this.#fishing.fromTrap(k, m, h!); this.#lifts(k, h!); s.heaps = s.heaps.map(o => (o.id === h!.id ? { ...o, has: less(o.has, k, m) } : o)).filter(o => Object.keys(o.has).length) }
    this.give(k, m, o ? 0 : b!.old, o ? damp(now, s) : b!.wet, o ? 0 : b!.air)
    this.#b.changed(`Gathered ${some(m, k)}`)
    this.#b.start(samePlace(a, { ...a, until: a.until + takes_(k, m, o?.slow ?? 0.2) }) as Activity)
    return `${from ?? `You took ${some(m, k)}`} too.${wet ? ` The ${plain} ${isAre(plain)} wet.${this.#dryOne(k)}` : ''}${m < n ? ' More does not go into your paws.' : ''}`
  }
  /** All of them, in one order that stays: a row belongs to its bed by its number, also when another bed is not done yet. */
  #beds() { return this.#s.built.filter(b => b.what === 'garden bed') }
  rowsOf(bed: Built) { const i = this.#beds().findIndex(b => b.id === bed.id); return i < 0 ? [] : this.#s.rows.slice(i * 3, i * 3 + 3) }
  #ripe(what?: string) { const s = this.#s, beds = this.#beds(); return s.rows.findIndex((r, i) => r?.what && r.grown >= 1 && (!what || r.what === what) && beds[Math.floor(i / 3)] && distanceTo(beds[Math.floor(i / 3)]!, s.x, s.z) < REACH) }

  /** With "needs": he takes it out of a thing of his, and it is still in there. What is in a trap came there by itself. */
  #lifts(what: string, h: Heap) { const s = this.#s, { ties } = this.#b.grown ?? {}, of = ties && h.in ? s.built.find(b => b.id === h.in) : undefined; if (of) ties!.took(s, what, this.#now, { of, ...(isTrap(of) && { caught: true as const }) }) }
  /** He mends his thing or begins to take it apart: then he sees how it stands, and into his trap, also when he stops. */
  #pawsIn(b: Built) { this.#b.grown?.ties?.sees(this.#s, this.#now, b); if (isTrap(b)) this.#b.grown?.feels?.looked(this.#s, b, this.#now) }

  /** Where he laid dry ones himself, when these are wet. */
  #dryOne(k: string): string {
    const s = this.#s, h = s.heaps.filter(h => h.has[k] && h.has[k]!.wet <= WET && !h.id.startsWith('w') && this.#near(h) >= BESIDE && this.#near(h) < KNOWN).sort((a, b) => this.#near(a) - this.#near(b))[0]
    return h ? ` Dry ones lie where you laid them, ${howFar(this.#near(h))}, ${sideOf(s, h.x, h.z)}.` : ''
  }
  /** Where there is more of it: for sticks the dead branches that he sees too, with "home". */
  #elsewhere(what: string): string { return `${what === 'stick' ? this.firewood.says() : ''}${this.#nearest(what)}` }
  #noDead() { return `There are no dead branches within reach that you can break off.${this.#moreSticks()}` }
  #moreSticks() { this.firewood.sought(); return this.#elsewhere('stick') }
  #nearest(what: string) {
    const s = this.#s, at = this.source(what, grows('home') ? KNOWS : 30), said = at ? ` The nearest that you have seen ${isAre(plainOf(what))} ${howFar(this.#near({ x: at[0], z: at[1] }))}, ${sideOf(s, ...at)}.` : ''
    const own = s.heaps.filter(h => h.has[what] && !h.id.startsWith('w') && !(this.#b.grown?.feels && s.built.some(b => b.id === h.in && b.what === 'fish trap')) && this.#near(h) >= BESIDE && this.#near(h) < 200).sort((a, b) => this.#near(a) - this.#near(b))[0] // what he put by himself he remembers, also when it is far. A fish that swam into his trap he did not lay down, and he cannot know of it
    return own ? `${said} You once laid ${some(own.has[what]!.n, what)} down ${howFar(this.#near(own))}, ${sideOf(s, own.x, own.z)}.` : said
  }

  /** "Everything": each kind that he carries, his tools too. */
  layAll(on = ''): string { const kinds = Object.keys(this.#s.carry); return kinds.length ? once(kinds.map(k => this.layDown(k.startsWith('~') ? stuff(k).many : k, on))) : '' }
  /** What he wanted to lay down is still with him. */
  still(thing = ''): string {
    const s = this.#s, kinds = thing.split(/\s*,\s*|\s+and\s+/).map(p => parse(p)?.what), all = Object.entries(s.carry), of = all.filter(([k]) => kinds.includes(k)), item = of.length ? undefined : [...s.items, ...s.built].find(o => o.id === s.holding)
    return item ? `You still hold ${theOwn(item.name)}.` : all.length ? `You still hold ${list((of.length ? of : all).map(([k, b]) => some(b.n, k)))}.` : ''
  }

  layDown(thing = '', on = '', many?: number): string {
    if (grows('sense') && this.#s.carry.basket && this.stores.whole(thing) === 'basket') thing = 'basket'
    thing = this.#b.grown?.by('plant', p => p.holds(thing)) ?? thing
    const aboard = this.#b.grown?.by('boat', p => p.puts(thing, on, many))
    if (aboard) return aboard
    const load = thing && on ? this.#b.grown?.by('cart', p => p.puts(thing, on, many)) : undefined
    if (load) return load
    thing = this.#exact(thing, true)
    const stack = on ? this.woodstack?.means(on) : undefined
    if (stack) on = `the ${stack.name}`
    const said = grows('order') && on && !stack ? this.#saidHome(on) : undefined
    if (grows('sense') && !said && UNDER_ROOF.test(on.trim())) on = OF_SHELTER.test(on) ? 'under the roof of the shelter' : 'under the roof' // the floor there, and not the roof over it
    const s = this.#s, ash = ASH.test(on.trim()) || (grows('sense') && FIREPLACE.test(on.trim()) && !this.#thing(on)) ? this.#ashFirst((a, b) => this.#near(a) - this.#near(b)) : undefined
    if (ash && ash.until > this.#now) on = 'fire'
    else if (!ash && grows('sense') && ON_FIRE.test(on.trim().toLowerCase()) && this.forAsh(thing) && !s.fires.some(f => f.until > this.#now && this.#near(f) < BESIDE) && s.fires.some(f => this.#near(f) < BESIDE)) return this.layDown(thing, 'the ash', many) // the fire is out: wood and grass lie ready on its ash
    const word = thing ? parse(thing) ?? groupIn(thing, k => s.carry[k]) : undefined, parts = thing.split(/\s*,\s*|\s+and\s+/).filter(Boolean), kinds = parts.map(p => parse(this.#exact(p, true))?.what)
    const stone = (k: string) => !!stuff(k).hard && !stuff(k).tool, stones = word && stone(word.what) && !s.carry[word.what] ? Object.keys(s.carry).filter(stone) : []
    if (stones.length === 1) return this.layDown(plainOf(stones[0]!), on, many ?? (word!.n || undefined)) // the only stone that he holds is the one that he means
    if (stones.length) return `You have no ${plainOf(word!.what)} in your paws. You hold ${list(stones.map(k => some(s.carry[k]!.n, k)))}.`
    const stands = thing ? this.#thing(thing) : undefined
    if (stands && !(word && s.carry[word.what] && stuff(word.what).one.length >= called(stands).length)) return `You do not hold the ${called(stands)}. It ${LIE_THERE.has(stands.what) ? 'lies' : 'stands'} here.` // his fish trap is no fish
    const works_ = grows('sense') && thing && on && !(said && !said.floor) ? this.#ontoWork(parts, on, many) : undefined
    if (works_) return works_
    const foods = thing && !word?.n && isFoodWord(thing) ? Object.keys(s.carry).filter(k => stuff(k).food && k !== 'seeds') : [] // "the food" is all of it
    if (foods.length > 1) return once(foods.map(k => this.layDown(k, on, many)))
    const feeds = grows('sense') && ON_FIRE.test(on.trim().toLowerCase()) && s.fires.some(f => f.until > this.#now && this.#near(f) < 2), lies = (k: string) => (feeds && fuelIn(k) > 0 && !stuff(k).food && !stuff(k).tool && !isFinished(k) ? this.have()[k] ?? 0 : 0) // wood that lies beside the fire is there for it too
    if (parts.length > 1 && new Set(kinds).size === parts.length && kinds.every(k => k && (s.carry[k] || lies(k)))) return once(parts.map(p => this.layDown(p, on)))
    if (word && lies(word.what) && (many ?? (word.n || 1)) > (s.carry[word.what]?.n ?? 0)) return this.#ontoFire([[word.what, Math.min(many ?? (word.n || Infinity), lies(word.what))]])
    if (parts.length > 1 && kinds.some(k => k && s.carry[k]) && kinds.every(k => k)) return once(parts.map(p => this.layDown(p, on))) // what he has goes down, and of the rest he hears
    if (thing && (!word || !s.carry[word.what])) return `You have no ${word ? plainOf(word.what) : noun(thing)} in your paws.${this.#beside(this.#exact(thing))}`
    const what = word?.what, all = Object.entries(s.carry).filter(([k]) => (what ? k === what : !(stuff(k).tool && Object.keys(s.carry).some(o => !stuff(o).tool)))), n = many ?? (word?.n || Infinity)
    if (!all.length) return 'You carry nothing.'
    if (grows('sense') && !thing && many !== undefined && all.length > 1) return `You hold ${list(all.map(([k, b]) => some(b.n, k)))}, and you did not choose which ${many} of them. You still hold them all.`
    const rows_ = stack ?? (all.length === 1 ? this.#rows(all[0]![0], said, on) : undefined)
    const peg = rows_ || all.length !== 1 ? undefined : this.#peg(all[0]![0], said, on)
    if (peg && !this.pegs!.reaches(peg)) {
      const d = this.#near(peg), home = homesOf(s.built).find(h => h.id === peg.pegs!.home)
      if (this.#walks && !this.#walks.to && home && d < KNOWN) { this.goes = { at: [peg.x, peg.z], stand: standOf(peg), name: `the ${called(peg)}`, of: all[0]![0], store: peg.id, u: 0, v: 0, home, ...(!on && { free: true as const }) }; return `The ${called(peg)} ${isAre(called(peg))} ${howFar(d)}, ${sideOf(s, peg.x, peg.z)}. You still hold ${list(all.map(([k, b]) => some(Math.min(n, b.n), k)))}.` }
    } else if (peg) return this.pegs!.hangs(peg, { [all[0]![0]]: Math.min(n, all[0]![1].n) })
    if (rows_ && !this.woodstack!.reaches(rows_)) {
      const d = distanceTo(rows_, s.x, s.z), at: Pt = [rows_.x, rows_.z], home = homesOf(s.built).sort((a, b) => Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]))[0]
      if (this.#walks && !this.#walks.to && home && d < KNOWN) { this.goes = { at, stand: standOf(rows_), name: `the ${called(rows_)}`, of: all[0]![0], store: rows_.id, u: 0, v: 0, home, ...(!on && { free: true as const }) }; return `The ${called(rows_)} is ${howFar(d)}, ${sideOf(s, ...at)}. You still hold ${list(all.map(([k, b]) => some(Math.min(n, b.n), k)))}.` }
    } else if (rows_ && !stack) return this.layDown(thing, `the ${rows_.name}`, many)
    const home_ = this.#atHome(all.map(([k, b]) => [k, Math.min(n, b.n)]), said, !on)
    if (home_) return home_
    if (said && UNDER_ROOF.test(on.trim())) { const was = this.#old; this.#old = true; try { return this.layDown(thing, on, many) } finally { this.#old = was } }
    // Something soft that he lays on his bed makes it thicker, as when he spreads it there.
    const bed = on && !/\b(beside|next to|near|edge)\b/i.test(on) ? this.#thing(on) : undefined
    if (bed?.what === 'bed of leaves' && (bed.left > 0 || bed.wear > 0.1) && distanceTo(bed, s.x, s.z) < BESIDE && all.every(([k]) => stuff(k).soft && !stuff(k).food)) return this.attempt({ action: 'spread', things: all.map(([k, b]) => `${Math.min(n, b.n)} ${k}`), idea: 'a bed to sleep on', on: 'bed' })
    // Grass or reeds that he lays on the leaning sticks are a cover, as when he spreads them there. "In" and "under" the shelter stay the ground.
    const over = /\b(leaning (sticks|poles)|(sticks|poles|cover|roof) (of|on|over) (the |my )?(shelter|(leaning )?(sticks|poles))|shelter (roof|cover|frame|sticks|poles)|frame|cover)\b/i.test(on) && !/\b(in|into|inside|under|below|beside|next to|near|by|edge|ground|floor|house)\b/i.test(on) ? this.#home('shelter') : undefined, rows = over && partOf(over, 'frame')
    if (rows && rows.left > 0 && all.every(([k]) => form('frame').roles.lean!.is(stuff(k)) > 0)) return this.goOn(called(rows), STRETCH, Object.fromEntries(all.map(([k, b]) => [k, Math.min(n, b.n)])))
    if (rows && done(rows) >= 0.5 && all.every(([k]) => form('cover').roles.cover!.is(stuff(k)) > 0)) return this.attempt({ action: 'spread', things: all.map(([k, b]) => `${Math.min(n, b.n)} ${k}`), idea: 'a cover that keeps the rain off', on: 'leaning sticks' })
    const works = on ? this.#b.grown?.by('stone', p => p.lays(Object.fromEntries(all.map(([k, b]) => [k, Math.min(n, b.n)])), on)) : undefined
    if (works) { if (works.action === 'stack') this.layDown(thing, 'on the ground', many); return this.attempt(works) } // out of his paws first: these are the ones that he means
    const spot = on.trim().toLowerCase(), hot = s.fires.some(f => f.until > this.#now && this.#near(f) < 2), kept_ = `You still hold ${list(all.map(([k, b]) => some(Math.min(n, b.n), k)))}.`
    if (grows('sense') && (BY_FIRE.test(spot) || (!thing && ON_FIRE.test(spot)))) { // the ground beside it. Only raw food goes over the flames
      if (!(thing && hot && /^((right|down) )?(at|to) /.test(spot) && all.every(([k]) => STUFF[`cooked ${k}`]))) return s.fires.some(f => this.#near(f) < BESIDE) ? this.layDown(thing, 'on the ground', many) : `There is no fire here. ${kept_}`
    } else if (grows('sense') && ON_FIRE.test(spot)) {
      if (!hot) { const old = s.fires.filter(f => f.until <= this.#now && this.#near(f) < BESIDE).sort((a, b) => b.until - a.until)[0], none = this.#fires.noFire(); return `${none}${old && none.startsWith('There is no fire') ? ` ${ashSays(old, this.#now)}` : ''} ${kept_}` }
      const dear = all.filter(([k]) => isDear(k)).map(([k]) => k)
      if (dear.length) return this.#tooDear(dear)
    }
    const fuel = grows('sense') && hot && ON_FIRE.test(spot) && all.every(([k]) => fuelIn(k) > 0)
    if (fuel) return this.#ontoFire(all.map(([k, b]) => [k, Math.min(n, b.n)]))
    if (/^(the )?fire$/.test(spot) || (grows('sense') && (ON_FIRE.test(spot) || BY_FIRE.test(spot)))) return this.attempt({ action: 'burn', things: all.map(([k, b]) => `${Math.min(n, b.n)} ${k}`), on: 'fire' })
    const place = on.trim().toLowerCase(), home = grows('sense') && AT_HOME.test(place)
    const full = grows('sense') && what === 'basket' && Object.keys(s.carry).some(k => !stuff(k).tool && k !== 'basket'), stays = () => (full && Object.keys(s.carry).length ? ` You still hold ${list(Object.entries(s.carry).map(([k, b]) => some(b.n, k)))}.` : '') // what was in the basket, when only the basket goes there
    if (home && (full || /^(at|in|into|inside|under|below|to)\b|\b(home|house)$/.test(place))) return this.#layHome(all.map(([k, b]) => [k, Math.min(n, b.n)]), place)
    const kept = on && !BY.test(on) ? this.stores.lay(on, Object.fromEntries(all.map(([k, b]) => [k, Math.min(n, b.n)]))) : undefined // on the rack or the line it hangs
    if (kept) return `${kept}${stays()}`
    if (home) return this.#layHome(all.map(([k, b]) => [k, Math.min(n, b.n)]), place) // "shelter" alone is up under its roof for what can hang there, and the ground for the rest
    const inn = !on || !BY.test(on) || full ? this.stores.into(what, full && BY.test(on) ? '' : on, Object.fromEntries(all.map(([k, b]) => [k, Math.min(n, b.n)]))) : undefined // in the basket or the pot that stands there
    if (inn) return inn
    let into: Heap | undefined, holder: Built | undefined, slid = ''
    const own_ = on && !BY.test(on) && !GROUND_FIRST.test(on) ? this.#thing(on) : undefined, flat = !on || (!own_ && /\b(ground|grass|floor|heap|here)\b/.test(on.toLowerCase())), near = flat || BY.test(on) ? undefined : this.#thing(on)
    const overBed = (near?.what === 'bed' || near?.what === 'bed of leaves') && all.every(([k]) => OVER[k] || k === 'pillow')
    const low = overBed || near?.what === 'bed of leaves' || (near?.what === 'figure' && /ring|circle|fire|hearth/.test(near.name)) // nothing slides down from these
    if (!flat && !low) {
      holder = near
      const small = holder && roomIn(holder) ? all.filter(([k]) => fallsThrough(holder!, k)) : []
      if (small.length && small.length < all.length) return once(all.map(([k, b]) => this.layDown(k, on, Math.min(n, b.n))))
      const goods = () => Object.fromEntries(all.map(([k, b]) => [k, Math.min(n, b.n)])), not = holder ? all.filter(([k]) => !staysIn(holder!, k)) : []
      if (not.length && not.length < all.length) return once(all.map(([k, b]) => this.layDown(k, on, Math.min(n, b.n))))
      if (not.length) { const of = list(not.map(([k, b]) => (Math.min(n, b.n) === 1 ? stuff(k).one : plainOf(k)))), one = not.length === 1 && (isAre(of) === 'is' || Math.min(n, not[0]![1].n) === 1); return `The ${of} ${one ? 'falls' : 'fall'} down between the wood, and you take ${one ? 'it' : 'them'} up again. ${kept_}` }
      if (holder && (!roomIn(holder) || small.length)) { slid = (holder.what === 'garden bed' && holder.left <= 0 ? this.#b.grown?.by('farm', f => f.open(Object.keys(goods()))) : undefined) || halfDone(holder, goods()) || between(holder, goods()) || `It ${['frame', 'cover', 'roof'].includes(holder.what) ? 'slides down from' : 'does not stay on'} the ${called(holder)}. `; holder = undefined }
    }
    const away = flat || low || near || BY.test(on) ? undefined : this.#thing(on, () => true, KNOWN) // it stands some steps away: he goes there, or he hears where it is
    if (away && !this.#at(on)?.here) return `The ${called(away)} is too far away to reach. It stands ${howFar(this.#near(away))}, ${sideOf(s, away.x, away.z)}. ${kept_}`
    const base = flat || low || near || BY.test(on) ? undefined : this.#base(on, all.map(([k]) => k))
    if (base?.paws) return `The ${base.of} ${isAre(base.of)} in your paws, and ${isAre(base.of) === 'are' ? 'they do' : 'it does'} not lie on the ground.`
    if (base?.bears) into = base.into ?? s.heaps.find(h => !h.in && h.x === base.at![0] && h.z === base.at![1]) ?? { id: `h${++s.made}`, x: base.at![0], z: base.at![1], has: {} }
    if (!flat && !low && !holder && !base && !ash) {
      if ((this.#ground(on) || this.#b.grown?.by('stone', p => p.beside(on))) && (!slid || /^(in|inside|into) /i.test(on))) slid = ''
      else if (!slid && /\b(water|pool|stream|river|lake)$/.test(on.trim().toLowerCase()) && waterNear(s.x, s.z, REACH)) return this.play.float(all.map(([what, b]) => ({ what, n: Math.min(n, b.n) })))
      else if (!slid) { const at = this.#at(on); return at ? `${big(at.name)} is too far away to reach.` : `There is no "${on}" within reach.` }
    }
    if (holder) {
      into = s.heaps.find(h => h.in === holder!.id) ?? { id: `h${++s.made}`, x: holder.x, z: holder.z, in: holder.id, has: {} }
    }
    if (ash && on !== 'fire') into = s.heaps.find(h => (grows('sense') ? onAsh(h, ash) : !h.in && h.x === ash.x && h.z === ash.z)) ?? { id: `h${++s.made}`, x: ash.x, z: ash.z, has: {} } // beside no flame it only lies there
    if (overBed) into = s.heaps.find(h => !h.in && h.x === near!.x && h.z === near!.z) ?? { id: `h${++s.made}`, x: near!.x, z: near!.z, has: {} }
    const laid: string[] = [], store = holder?.store && this.woodstack ? holder : undefined, damp: string[] = [], pile = into ?? (holder ? undefined : this.#pileHere(all[0]![0])), there = pile && !pile.in ? Object.keys(pile.has) : [], kinds_ = all.map(([k]) => k), others = there.filter(k => !kinds_.includes(k) && !(base?.into && [plainOf(k), stuff(k).one].includes(base.of)))
    for (const [k, b] of all) {
      const free = holder ? Math.floor((roomIn(holder) - kilos((s.heaps.find(h => h.id === into!.id) ?? into!).has)) / stuff(k).kg + 1e-6) : Infinity, m = Math.min(n, b.n, free)
      if (m < 1) continue
      const had = store && s.heaps.find(h => h.id === into!.id)?.has[k]?.wet
      s.carry = less(s.carry, k, m); this.#puts(k, m, b, into && (s.heaps.find(h => h.id === into!.id) ?? into)); laid.push(some(m, k))
      if (store) damp.push(this.woodstack!.wetness(store, k, m, b.wet, had), m < Math.min(n, b.n) ? ` It is full, and you still hold ${some(b.n - m, k)}.` : '')
    }
    if (!laid.length) return `The ${called(holder!)} is full.`
    const fell = this.#spill(into?.id ?? pile?.id ?? s.heaps.at(-1)!.id)
    this.#b.changed(`Laid down ${list(laid)}`)
    // It joins what lies there: then he hears with what it lies.
    const joins = !holder && !overBed && !others.length && kinds_.length === 1 && there.includes(kinds_[0]!) ? `with the other ${plainOf(kinds_[0]!)} ` : '', beside = holder || overBed || !others.length ? '' : `, next to the ${list(others.map(plainOf))}`
    const open = !holder && !overBed && !ash && !base?.bears && near?.what !== 'bed of leaves' && homesOf(s.built).some(h => roofed(h) && atHome(s, h)) && this.stores.roof(s) === 'in the open' ? ', in the open' : '' // so near to his home he believes that it is under the roof
    return `${slid}${big(list(laid))} ${laid.length > 1 || !/^1 /.test(laid[0]!) ? 'lie' : 'lies'} ${joins}${holder ? inOn(holder, called(holder)) : overBed ? `on the ${called(near!)}` : ash ? 'on the ash' : base?.bears ? `on the ${base.of}` : near?.what === 'bed of leaves' ? `beside the ${called(near)}` : `on the ${this.#under(s)} beside you`} now${beside}${open}.${ash && on !== 'fire' ? ` ${ashSays(ash, this.#now)}` : ''}${fell}${/\b(rack|tray|flat|dry\w*)\b/i.test(on) && this.stores.never(kinds_) ? ` ${this.stores.never(kinds_)}` : ''}${damp.join('')}${stays()}`
  }

  /** He holds it, and all of it is there to burn. */
  forAsh(thing: string): boolean { const parts = thing.split(/\s*,\s*|\s+and\s+/).filter(Boolean), kinds = parts.map(p => parse(this.#exact(p, true))?.what); return kinds.length > 0 && kinds.every(k => !!k && !!this.#s.carry[k] && laidToBurn(k)) }
  /** What he named lies here already, so he looks for it no longer. */
  #beside(thing: string): string {
    const has = this.#seen(), k = (parse(thing) ?? groupIn(thing, k => has[k]))?.what, n = k ? has[k] ?? 0 : 0
    return k && n ? ` ${big(some(n, k))} ${n > 1 ? 'are' : 'is'} here beside you already.` : ''
  }
  /** With "sense": he puts wood down on the fire. All of it goes in while the fire has room, first what he holds, and the rest lies beside it. */
  #ontoFire(goods: [string, number][]): string {
    const s = this.#s, was = this.have()
    let says: string
    this.#fromPaws = true
    try { says = this.attempt({ action: 'burn', things: goods.map(([k, n]) => `${n} ${k}`), on: 'fire' }) } finally { this.#fromPaws = false }
    const now = this.have(), rest = goods.map(([k, n]): [string, number] => [k, n - was[k]! + (now[k] ?? 0)]).filter(([, n]) => n > 0)
    if (!rest.length || !goods.some(([k]) => (now[k] ?? 0) < was[k]!)) return says // all of it went in, or nothing did and he holds it
    const held = rest.map(([k, n]): [string, number] => [k, Math.min(n, s.carry[k]?.n ?? 0)]).filter(([, n]) => n > 0), says_ = `${says.replace(' You keep the rest.', '')} The fire takes no more now.`
    if (!held.length) return says_
    this.#down(Object.fromEntries(held))
    const words = list(held.map(([k, n]) => some(n, k)))
    this.#b.changed(`Laid down ${words}`)
    return `${says_} ${big(words)} ${held.length > 1 || held[0]![1] > 1 ? 'lie' : 'lies'} on the ${this.#under(s)} beside you now.`
  }
  #tooDear(dear: string[]): string { return `You keep the ${list(dear.map(k => stuff(k).one))}. A flame would take ${dear.length > 1 ? 'them' : 'it'}.` }
  /** With "sense": he puts it at the fire, and wants nothing else of it. undefined: his words say more, or it is another place. */
  #atFire(t: Try): string | undefined {
    const s = this.#s, on = [t.on, t.where].filter(Boolean).join(' ').trim().toLowerCase(), idea = (t.idea ?? '').toLowerCase(), word = t.action.toLowerCase().trim(), act = actOf(t.action, idea, this.have()), kinds = t.things.map(o => (parse(o) ?? groupIn(o, k => s.carry[k]))?.what).filter(k => k !== undefined && s.carry[k]) as string[], by = BY_FIRE.test(on)
    if ((!by && !ON_FIRE.test(on)) || !kinds.length || kinds.length < t.things.length || !act || !PUTS_ON.has(act) || /\b(to|and|can|will|it|them) dr(y|ies)\b|\bdrying\b|smok/.test(idea)) return
    if (!by) return kinds.some(isDear) && act !== 'tie' && act !== 'weave' ? this.#tooDear(kinds.filter(isDear)) : undefined
    if (!/^(put|lay|place|set|pile|heap|stack|spread|lean)$/.test(word) || namesIn(idea).some(o => o.first) || (!LATER.test(idea) && (meansOfFire(idea) === 'keep' || wishesFire(idea, act)))) return
    const raw = kinds.some(k => STUFF[`cooked ${k}`] || STUFF[`dried ${k}`]), at = /^((right|down) )?(at|to) /.test(on)
    return raw && !(at && /^(put|lay|place|set)$/.test(word)) ? undefined : once(t.things.map((o, i) => this.layDown(kinds[i], on, parse(o)?.n || undefined)))
  }

  /** His words for a spot at his home, only with "order". A thing of his that stands there and has this name comes first. */
  #saidHome(on: string): Said | undefined { const said = this.#old ? undefined : homeSpot(on), b = said && this.#thing(on); return b && !b.site ? undefined : said }
  #old = false // no spot is there that he can go to, and it is as before
  /** Where he has to go to lay it down, after an answer that it is not here. near() in acts.ts goes there. */
  goes: Target | undefined
  #walks: { free: boolean; to?: Target } | undefined // his legs go there first. free: he named no spot, so what he lays by goes where he keeps it. to: he has just come to this spot
  /** Does it, and when its place at home is some steps away, he only hears that, and `goes` says where. */
  walking<T>(free: boolean, does: () => T, to?: Target): T { const was = this.#walks; this.goes = undefined; this.#walks = { free, ...(to && { to }) }; try { return does() } finally { this.#walks = was } }
  /** Each kind has its own place, so he lays them down one after the other. Without a word his tools stay with him, and he hears that. undefined: it is one kind, or it goes to another place. */
  each(thing: string | undefined, on: string | undefined, free: boolean): string[] | undefined {
    const s = this.#s, every = !!thing && ALL.test(thing.trim()), parts = thing && !every ? thing.split(/\s*,\s*|\s+and\s+/).filter(Boolean) : Object.keys(s.carry).filter(k => every || !stuff(k).tool || Object.keys(s.carry).every(o => stuff(o).tool)).map(k => plainOf(k))
    return !this.spots || parts.length < (thing || parts.length === Object.keys(s.carry).length ? 2 : 1) || s.carry.basket || s.holding || !(on ? this.#saidHome(on) : free) || !parts.every(p => { const k = parse(this.#exact(p, true))?.what; return k && s.carry[k] }) ? undefined : parts
  }
  /** The answers for several kinds as one, and at the end what of it is still in his paws. */
  kept(says: string[], thing = ''): string {
    const s = this.#s, every = !thing || ALL.test(thing.trim()), of = every ? [] : thing.split(/\s*,\s*|\s+and\s+/).map(p => parse(this.#exact(p, true))?.what), held = Object.entries(s.carry).filter(([k]) => every || of.includes(k))
    return [...says.map(t => t.replace(/ ?\bYou still hold \d[^.]*\./g, '')), !s.died && held.length ? `You still hold ${list(held.map(([k, b]) => some(b.n, k)))}.` : ''].filter(Boolean).join(' ')
  }
  /** The wood stack in which this goes: he named the spot where it stands, or no spot at all and his wood has its place there. What is for the fire stays at the fire. He walked there for it: then it goes in, also when a fire is near. */
  #rows(k: string, said: Said | undefined, on: string): Built | undefined {
    const w = this.woodstack, { spots } = this, came = this.#walks?.to
    if (!w || !spots) return
    if (came?.store && came.of === k) return w.said(k, b => b.id === came.store)
    if (!onlyKeeps(this.#why, true) || ELSEWHERE.test(this.#why ?? '')) return
    if (on && !said) return w.withWood(on, k)
    if (said) return w.said(k, (b, holds) => spots.namesStack(said, k, b, holds))
    return this.#walks?.free && !this.#atWork(k) ? w.keeps(k, (h, b) => spots.elsewhere(h, k, b)) : undefined
  }
  /** The pegs on which this goes: he named them or their wall, or no spot at all and it has its place there. "The floor by the right wall" is the floor. */
  #peg(k: string, said: Said | undefined, on: string): Built | undefined {
    const { pegs, spots } = this, came = this.#walks?.to
    if (!pegs || !spots) return
    if (came?.store && came.of === k) return pegs.byId(came.store)
    const named = on ? pegs.means(on, k) : undefined
    if (named || !onlyKeeps(this.#why, true) || ELSEWHERE.test(this.#why ?? '')) return named
    if (said ? said.at !== 'kept' && !(said.at === 'in' && said.wall && !/\b(?:floor|ground|earth|boards|corner)\b/i.test(on)) : on || !this.#walks?.free || this.#atWork(k)) return
    return pegs.keeps(k, (h, b) => !said?.wall && spots.elsewhere(h, k, b), said?.wall)
  }
  /** With "order": it goes to the spot at his home that he named, or where its kind has its place. undefined: nothing of this is meant, and it lies beside him. */
  #atHome(goods: [string, number][], said: Said | undefined, free: boolean): string | undefined {
    const s = this.#s, [k] = goods[0]!, full = goods.length === 1 && k === 'basket' && Object.keys(s.carry).some(o => !stuff(o).tool && o !== 'basket')
    const came = this.#walks?.to?.of === k && !this.#walks.to.store ? this.#walks.to : undefined // he has walked there for it, and nothing that changed on the way sends him back
    if (!this.spots || (!said && !(free && this.#walks?.free && !full)) || (!said && !came && this.#atWork(k))) return
    const into_ = came?.into && s.heaps.find(h => h.id === came.into!.id), to = came && (!came.into || into_) ? { ...came, ...(into_ && { into: into_ }) } : this.spots.find(k, said, this.#why, h => this.#joins(h, k)), words = list(goods.map(([k, n]) => some(n, k)))
    if (!to) return
    const d = this.#near({ x: to.at[0], z: to.at[1] })
    const wall = !this.spots.open(to.at) // he does not reach through a wall
    if ((d > ROOM_WIDE || wall) && !this.#walks) return
    if (d > (this.#walks ? REACH : ROOM_WIDE) || wall) { this.goes = to; return `${big(to.name)} is ${howFar(d)}, ${sideOf(s, ...to.at)}. You still hold ${words}.` }
    const set = full ? this.stores.into('basket', '', {}, to.at) : undefined
    if (set) return set
    const into = to.into ?? { id: `h${++s.made}`, x: to.at[0], z: to.at[1], has: {} }, there = Object.keys(into.has), others = there.filter(o => !goods.some(([k]) => k === o)), joins = !others.length && goods.length === 1 && there.includes(k) ? `with the other ${into.has[k]!.n === 1 ? stuff(k).one : plainOf(k)} ` : ''
    for (const [k, n] of goods) { const b = s.carry[k]!; s.carry = less(s.carry, k, n); this.#puts(k, n, b, s.heaps.find(o => o.id === into.id) ?? into) }
    const fell = this.#spill(into.id)
    this.#b.face(to.at)
    this.#b.changed(`Laid down ${words}`)
    return `${big(words)} ${goods.length > 1 || goods[0]![1] > 1 ? 'lie' : 'lies'} ${joins}on the ${this.#seenOn(into)} now${others.length ? `, next to the ${list(others.map(plainOf))}` : ''}.${fell}`
  }
  /** What is for the fire stays at a fire that burns or was out for less than a day, if he does not say that he lays it by. In need he lays nothing by, and in the dark only when he names the place. */
  #atWork(k: string): boolean { const s = this.#s, now = this.#now; return !atEase(s, now) || !isLight(now, s) || (!(this.#why && onlyKeeps(this.#why)) && (fuelIn(k) > 0 || !!STUFF[`cooked ${k}`]) && s.fires.some(f => now - f.until < DAY && this.#near(f) < AT_FIRE)) }

  /** With "sense": he lays it down where he lives, on a free spot under the roof. When he is not there, he hears where it is and that he still has it. */
  #layHome(goods: [string, number][], on = ''): string {
    const s = this.#s, house = grows('home') && /\b(house|hut|cabin)\b/.test(on) ? homesOf(s.built).filter(h => h.kind === 'house' && !onlyPosts(h)) : grows('sense') && OF_SHELTER.test(on) ? homesOf(s.built).filter(h => h.kind === 'shelter' && roofed(h)) : [], homes = (house.length ? house : [...homesOf(s.built)]).sort((a, b) => Number(!!roofed(b)) - Number(!!roofed(a)) || this.#near(a) - this.#near(b)), h = homes.find(h => distanceTo(h.parts[0]!, s.x, s.z) < REACH && (roofed(h) || !homes.some(roofed))), words = list(goods.map(([k, n]) => some(n, k))), still = `You still hold ${words}.`, nameOf = (h: Home) => (h.kind === 'shelter' ? 'shelter' : roofed(h) || h.parts.some(p => p.what === 'wall') ? 'house' : h.parts.filter(p => p.what === 'post').length > 1 ? 'posts' : 'post') // the same rule as placesOf: posts are no house
    if (!h) return `${homes[0] ? `Your ${nameOf(homes[0])} ${isAre(nameOf(homes[0]))} ${howFar(this.#near(homes[0]))}, ${sideOf(s, homes[0].x, homes[0].z)}.` : 'You have built no home yet.'} ${still}`
    const free = ([x, z]: Pt) => within(h, x, z, -0.1) && !this.#atAsh({ x, z }) && !this.#b.blocked(x, z) && !s.built.some(b => !b.site && !b.held && distanceTo(b, x, z) < 0.05), near = (p: Pt) => this.#near({ x: p[0], z: p[1] })
    const full = goods.length === 1 && goods[0]![0] === 'basket' && Object.keys(s.carry).some(k => !stuff(k).tool && k !== 'basket') // the basket stands there with all that is in it
    const pile = s.heaps.filter(o => !full && !o.in && !vesselOf(o) && this.#joins(o, goods[0]![0]) && free([o.x, o.z]) && this.#near(o) < BESIDE).sort((a, b) => this.#near(a) - this.#near(b))[0]
    const wide = h.kind === 'house' ? [-1.4, -0.9, -0.4, 0.1, 0.6, 1.1] : [-0.85, -0.6, 0.6, 0.85, -0.3, 0.3, 0], deep = h.kind === 'house' ? [-1.2, -0.7, -0.2, 0.3, 0.8, 1.2] : [-0.7, -0.4, -0.1, 0.2], spot = pile ? undefined : wide.flatMap(u => deep.map(v => outOf(h, u, v))).filter(free).sort((a, b) => near(a) - near(b))[0]
    const set = full ? this.stores.into('basket', '', {}, spot) : undefined
    if (set) return set
    const into: Heap | undefined = pile ?? (spot && { id: `h${++s.made}`, x: spot[0], z: spot[1], has: {} })
    for (const [k, n] of goods) { const b = s.carry[k]!; s.carry = less(s.carry, k, n); this.#puts(k, n, b, into && (s.heaps.find(o => o.id === into.id) ?? into)) }
    const fell = this.#spill(into?.id)
    this.#b.changed(`Laid down ${words}`)
    return `${big(words)} ${goods.length > 1 || goods[0]![1] > 1 ? 'lie' : 'lies'} on the ${grows('order') && into && roofed(h) ? this.#seenOn(s.heaps.find(o => o.id === into.id) ?? into) : this.#under(into ?? s)}${grows('order') && into && roofed(h) ? '' : ' '}${into && roofed(h) ? (grows('order') ? '' : 'under your roof') : into && !/^post/.test(nameOf(h)) ? `in ${homeCalled(h, nameOf(h))}` : `${into ? '' : 'beside you, '}at your ${nameOf(h)}`} now.${fell}`
  }
  /** With "sense": "store the sticks at home", "bring the herbs under the roof". undefined: it is another word. */
  #keeps(t: Try, idea: string): string | undefined {
    const s = this.#s, word = t.action.toLowerCase().trim().split(/\s+/)[0]!, why = idea.toLowerCase(), said = [t.on, t.where].filter(Boolean).join(' ').trim().toLowerCase()
    if (!STORES.test(word) || !t.things.length) return
    const on = said || (/^(in|into|on|onto|under|beside|by|near|to|at) (the|my) \w+( \w+)?$/.test(why) ? why : ''), from = /\b(from|out of|off)\b/.test([...t.things, on].join(' '))
    const placed = !from && (HOME.test(on) || BY_FIRE.test(on) || ON_FIRE.test(on) || STORE.test(on)) && (word !== 'take' || /^(to|into|in|inside|on|onto|at|under|below|beside|by|home)\b/.test(on)) && !TAKES_ALONG.test(why)
    const along = from || (!placed && (/^(take|keep|save|carry)$/.test(word) || (word === 'bring' && TAKES_ALONG.test(why))))
    const goods: Record<string, number> = {}
    for (const o of t.things) {
      const p = parse(this.#exact(o, true)) ?? groupIn(o, k => s.carry[k]), had = p && s.carry[p.what]?.n
      if (word === 'take' && along && p && this.heaps().some(h => h.has[p.what])) return this.gather(`${o} ${on}`.trim())
      if (!had) return `You have no ${p ? plainOf(p.what) : o.slice(0, 40)} in your paws.${p && this.heaps().some(h => h.has[p.what]) ? ` ${big(some(this.have()[p.what]!, p.what))} ${this.have()[p.what]! > 1 ? 'are' : 'is'} here beside you already.` : p ? this.#loose(p.what) : ''}`
      goods[p.what] = Math.min(had, p.n || had)
    }
    const all = Object.entries(goods)
    if (along) return this.#holding(goods)
    if (/\b(hang\w*|dry|dries)\b/i.test(idea) && !BY_FIRE.test(on) && all.every(([k]) => STUFF[`dried ${k}`] || k.startsWith('dried '))) { const up = this.stores.attempt({ ...t, action: 'hang' }); if (up) return up }
    if ((!on && /^(drop|leave)$/.test(word)) || on === 'here') return once(all.map(([k, n]) => this.layDown(k, 'on the ground', n)))
    return on && (!HOME.test(on) || BY_FIRE.test(on) || (grows('order') && this.#saidHome(on))) ? once(all.map(([k, n]) => this.layDown(k, on, n))) : this.#layHome(all, on)
  }
  #holding(goods: Have): string { return `You hold ${list(Object.keys(goods).map(k => some(this.#s.carry[k]!.n, k)))} in your paws.` }

  // ---- food

  /** What he keeps for later: what hangs on the rack or under the roof, and dry food that he put away. In his paws it is no store. */
  #isStore(h: Heap, k: string) { return k.startsWith('dried ') || this.#s.built.some(b => b.id === h.in && hangsOn(b)) }
  /**
   * What there is to eat: first what is in his paws, then what is fresh beside him or grows within reach, and last what he keeps for later. In each of these first what does no harm, and then the most filling.
   * store: it is from what he keeps, and he did not name that.
   */
  eatable(name = '', exact = false): { what: string; n: number; take: (n: number) => void; old: number; store?: Heap; tells?: string } | undefined {
    const s = this.#s, want = name ? stuffIn(name) : undefined, said = foodState(name)
    if (name && !want && !/\b(food|meal|bite|anything|something)\b/i.test(name)) return
    const same = want ? statesOf(want) : [], eats = (k: string) => (want ? k === want || k.endsWith(` ${want}`) || same.includes(k) : k !== 'seeds') && !!stuff(k).food && (!said || said.test(stuff(k).one)) // cooked fish is only the cooked one
    const risky = (k: string) => (stuff(k).risk ?? 0) > RISKY, waits = (k: string) => !exact && risky(k) && !saysRaw(name) // what can make him ill waits while he has something safe, and he did not name it so himself
    const poor = (k: string) => Number(!want && k.startsWith('~') && stuff(k).food! < 4) // raw grain and raw potatoes only when he names them, or when nothing else is here
    const order = (a: string, b: string) => (exact ? Number(b === want) - Number(a === want) : 0) || Number(risky(a)) - Number(risky(b)) || poor(a) - poor(b) || byGood(a, b)
    const heaps = this.heaps(), old = (k: string) => Math.max(...this.#batches(k).map(b => b.old)), named = !!name && (HUNG.test(name) || /\bdry\b/i.test(name))
    const mine = (k: string, n: number, store?: Heap) => ({ what: k, n, old: old(k), ...(store && { store }), take: (n: number) => {
      this.#b.grown?.feels?.goods(s); this.#fishing.fromTrap(k, n, heaps.find(h => h.has[k]))
      if (s.carry[k]) { this.#fromPaws = true; try { this.#use({ [k]: n }) } finally { this.#fromPaws = false } } else this.#use({ [k]: n })
    } })
    if (name && FROM_STORE.test(name)) { // "fish from the rack" is that one, also when he holds another
      const h = heaps.filter(h => s.built.some(b => b.id === h.in && hangsOn(b))).find(h => Object.keys(h.has).some(eats)), k = h && Object.keys(h.has).filter(eats).sort(order)[0]
      if (h && k) return { what: k, n: h.has[k]!.n, old: h.has[k]!.old, take: n => { this.#b.grown?.feels?.goods(s); this.#outOf = h.id; try { this.#use({ [k]: n }) } finally { this.#outOf = '' } } }
    }
    const paws = Object.keys(s.carry).filter(eats).sort(order)[0]
    const loose = (k: string) => (s.carry[k]?.n ?? 0) + heaps.reduce((n, h) => n + (h.has[k] && !this.#isStore(h, k) ? h.has[k]!.n : 0), 0)
    if (paws && !waits(paws)) return mine(paws, named ? this.have()[paws]! : loose(paws))
    const lie = heaps.flatMap(h => Object.keys(h.has).filter(k => eats(k) && !this.#isStore(h, k)).map(k => ({ k, src: undefined as Src | undefined }))), grow = this.#sources().filter(o => o.what !== 'fish' && eats(o.what)).map(src => ({ k: src.what, src }))
    const fresh = [...lie, ...grow].sort((a, b) => order(a.k, b.k) || Number(!!a.src) - Number(!!b.src))[0], kept = heaps.flatMap(h => Object.keys(h.has).filter(k => eats(k) && this.#isStore(h, k)).map(k => ({ k, h }))).sort((a, b) => order(a.k, b.k)), hung = kept[0]
    const tells = () => this.#stays(kept, want, paws ? `${big(some(s.carry[paws]!.n, paws))} in your paws ${s.carry[paws]!.n > 1 ? 'are' : 'is'} raw.` : !fresh ? '' : fresh.src ? `The ${plainOf(fresh.k)} that you see here are raw.` : ((n: number) => (n ? `${big(some(n, fresh.k))} beside you ${n > 1 ? 'are' : 'is'} raw.` : 'You see nothing fresh to eat here.'))(this.#seen()[fresh.k] ?? 0))
    if (paws && (!fresh || waits(fresh.k)) && !(hung && !waits(hung.k))) return mine(paws, loose(paws))
    if (named && hung) return mine(hung.k, hung.h.has[hung.k]!.n)
    if (fresh && waits(fresh.k) && hung && !waits(hung.k)) return { ...mine(hung.k, hung.h.has[hung.k]!.n, hung.h), tells: tells() }
    if (fresh?.src) { const { src } = fresh; return { what: src.what, n: src.n, take: n => { this.#b.face(src.at); this.#took(src.id, n, src.what) }, old: 0 } }
    if (fresh) return mine(fresh.k, loose(fresh.k))
    return hung && { ...mine(hung.k, hung.h.has[hung.k]!.n, hung.k === want ? undefined : hung.h), tells: tells() } // "fish" that hangs there and is not dry yet is just what he names
  }
  /** With "learns": only a crumb of it on his tongue. */
  #crumb(words: string): string | undefined {
    return this.#b.grown?.by('learns', l => l.crumb(words, what => {
      const own = this.#batches(what), food = !own.length && this.eatable(plainOf(what))
      return own.length ? { what, old: Math.min(...own.map(b => b.old)) } : food ? { what: food.what, old: food.old } : what !== 'fish' && this.#sources(what)[0] ? { what, old: 0 } : undefined
    }))
  }
  #meal?: { of: number; foods: { what: string; food: number }[] } // not saved: after a new start of the program the meal is the food that it is named by
  /** Each food of the meal that he eats now, first the one that it is named by: what made him ill, else the first one. */
  meal(a: Extract<Activity, { kind: 'eat' }>): { what: string; food: number }[] { return this.#meal?.of === a.start && !a.dish ? [...this.#meal.foods].sort((p, q) => Number(q.what === a.what) - Number(p.what === a.what)) : [{ what: a.what, food: a.food }] }
  /** "Fish and nuts": first the one and then the other. */
  eat(name = ''): string {
    const each = name.split(/\s*(?:,|\band\b)\s*/i).filter(p => stuff(stuffIn(p) ?? '')?.food)
    if (each.length < 2 || new Set(each.map(stuffIn)).size < each.length) return this.#eats(name)
    let ate: Extract<Activity, { kind: 'eat' }> | undefined, felt = ''
    const says: string[] = [], not: string[] = [], foods: { what: string; food: number }[] = []
    for (const p of each) {
      const was = this.#s.activity, said = this.#eats(p), a = this.#s.activity
      if (a === was || a.kind !== 'eat') { if (!not.length && !ate) felt = said; not.push(ate || said.includes('here that you can eat') ? this.#notHere(p) : said); continue }
      felt = this.#felt; says.push(said.slice(0, said.length - felt.length).trim())
      const now: Extract<Activity, { kind: 'eat' }> = ate ? { ...a, food: a.food + ate.food, drink: a.drink + ate.drink, what: a.ill && !ate.ill ? a.what : ate.what, ...((a.ill || ate.ill) && { ill: true as const }), until: a.until + ate.until - ate.start } : a
      foods.push({ what: a.what, food: a.food })
      if (ate) { this.#b.start(now); this.#meal = { of: now.start, foods } }
      ate = this.#s.activity as typeof ate
    }
    return ate ? once([...says, ...not, filled(ate.food, this.#s.body.food)]) : felt || this.#eats(name)
  }
  /** What he keeps for later he does not eat by the way: he hears that it is there, each kind of it. raw: what else is here, and why he does not eat that by the way. */
  #stays(kept: { k: string; h: Heap }[], want: string | undefined, raw: string): string {
    const says = [...new Set(kept.map(o => o.h))].map((h, i, all) => {
      const on = this.#s.built.find(b => b.id === h.in), hangs = !!on && hangsOn(on), kinds = kept.filter(o => o.h === h).map(o => o.k), more = kinds.length > 1 || h.has[kinds[0]!]!.n > 1
      return `${big(list(kinds.map(k => some(h.has[k]!.n, k))))} ${more ? (hangs ? 'hang' : 'lie') : hangs ? 'hangs' : 'lies'} ${on ? inOn(on, called(on), this.#s.built) : 'beside you'}${i < all.length - 1 ? '.' : `, and you ate nothing of ${more || all.length > 1 ? 'them' : 'it'}.`}`
    })
    return [raw || (want ? `No ${plainOf(want)} here ${isAre(plainOf(want))} fresh.` : 'Nothing fresh to eat is here.'), ...says].join(' ')
  }
  #felt = '' // the last words of the last meal
  #eats(name = ''): string {
    const crumb = name ? this.#crumb(name) : undefined
    if (crumb !== undefined) return crumb
    name = this.#b.grown?.by('learns', l => l.whole(name)) ?? name
    const s = this.#s, now = this.#now, f = this.eatable(name)
    const own = !f && name ? stuffIn(name) : undefined
    if (own && !stuff(own).food && this.have()[own]) return `You bite on the ${plainOf(own)}. It is no food, and you spit it out.`
    const why = f ? '' : own === 'fish' ? this.#fishing.noFish() : whyNone(s, now, own)
    if (own === 'berries' && why) return `There are no berries here that you can eat.${why}`
    if (f?.store && !parse(name)?.n && needs(s, now).food >= LOW) return f.tells!
    if (!f) return name ? `There ${isAre(name)} no ${noun(name)} here that you can eat.${own && stuff(own).food ? (foodState(name) && this.#other(own, true)) || why + this.#nearest(own) : why}` : 'There is nothing to eat within reach.'
    const one = stuff(f.what), last = (t: string) => t.split(' ').at(-1)!, single = last(one.one) !== last(one.many) && !f.what.endsWith('fruit') && new RegExp(`\\b${last(one.one)}$`, 'i').test(name.trim())
    const bare = grows('sense') && !!name && !!one.risk && !f.what.startsWith('dried ') && one.one === one.many && !/\b(all|every|both|rest|more)\b/i.test(name) // "fish" is the word for one and for many. Raw, each one more is a risk
    const all = grows('sense') && !!name && !one.risk && f.what !== 'seeds' && !this.heaps().some(h => h.has[f.what]) ? Infinity : 5 // what is in his paws or grows here, and does no harm, he eats until he is full. Out of a store it is never more than five
    const keeps = !s.carry[f.what] && this.heaps().some(h => h.has[f.what] && this.#isStore(h, f.what)), small = keeps ? Math.max(1, Math.min(5, Math.round(SMALL_MEAL / one.food!))) : Infinity // of what he keeps for later one small meal, when he says no number
    const most = parse(name)?.n || Math.min(small, single || bare ? 1 : all) // "1 grub" and "grub" are one, so that he can taste with care. "Fruit" is any number
    const n = Math.max(1, Math.min(f.n, all, most, Math.ceil((98 - s.body.food) / one.food!)))
    if (s.body.food > 97) return 'Your belly is full.'
    const put = s.heaps.filter(h => h.has[f.what] && !h.id.startsWith('w') && !s.built.some(b => b.id === h.in && b.what === 'fish trap')), kept = put.filter(h => h.in || vesselOf(h)).map(h => h.id)
    f.take(n)
    const still = (id: string) => !!s.heaps.find(h => h.id === id)?.has[f.what], gone = kept.some(id => !still(id)) && !put.some(h => still(h.id)) ? ` No ${plainOf(f.what)} are left where you had put them.` : '' // else he looks for them later, and believes that they fell down
    const risk = 1 - (1 - (one.risk ?? 0) * (1 + f.old)) ** n, ill = this.#luck('eat') < risk
    this.#b.start({ kind: 'eat', what: f.what, food: one.food! * n * (f.old > 0.7 ? 0.8 : 1), drink: (one.drink ?? 0) * n, ...(ill && { ill: true as const }), start: now, until: now + 12_000 + 5000 * n })
    this.#b.changed()
    const raw = f.what === 'roots' ? `${n === 1 ? ' It is hard, and you chew for long. It tastes' : ' They are hard, and you chew for long. They taste'} of earth, and in the end a little sweet.` : f.what === 'fish' ? ' It is raw and cold.' : f.what === 'grubs' ? `${n === 1 ? ' It is soft and fat, and it tastes' : ' They are soft and fat, and they taste'} of nuts and earth.` : f.what === 'mushrooms' ? (this.#b.grown?.part('learns') ? ' They taste of earth, and they burn a little on your tongue.' : ' They taste of earth.') : f.old > 0.7 ? ' It did not smell fresh.' : ''
    const left = grows('sense') ? s.carry[f.what]?.n : undefined
    return `You ate ${some(n, f.what)}.${raw}${gone}${left ? ` You still hold ${some(left, f.what)}.` : ''} ${this.#felt = filled(one.food! * n * (f.old > 0.7 ? 0.8 : 1), s.body.food)}`
  }

  /** One piece of food for somebody else, from what he has or what lies within reach. */
  takeFood(name?: string): string | undefined {
    const free = (f = this.eatable('', true)) => (f?.store ? undefined : f), f = name ? this.eatable(name, grows('sense')) : free(this.eatable('fruit')) ?? free(this.eatable('berries')) ?? free() // nobody gets what he keeps for later, when he does not name it
    f?.take(1); return f?.what
  }

  // ---- things and homes near him

  /** A thing or a part by his words. */
  #thing(name: string, ok?: (b: Built) => boolean, far?: number): Built | undefined {
    const b = this.#things(name, ok, far)[0], n = spaced(name), full = (b: Built) => [b.name.toLowerCase(), called(b)].filter(o => n.includes(` ${o} `)).sort((a, b) => b.length - a.length)[0] ?? ''
    // "The mat of long grass" stands at the stream. Then the bed beside him, which one can call a mat too, is not what he means.
    return b && !full(b) && this.#s.built.some(o => !o.held && full(o).includes(' ')) ? undefined : b
  }
  /** All that his words can mean, the best first. */
  #things(name: string, ok: (b: Built) => boolean = () => true, far = BESIDE): Built[] {
    const s = this.#s, n = spaced(name), near = s.built.filter(b => !b.held && ok(b) && distanceTo(b, s.x, s.z) < far), whole = homesOf(s.built)
    const score = (b: Built) => {
      const own = [b.name.toLowerCase(), called(b), isOwn(b) ? '' : b.what, ...(isPegs(b) ? ['pegs', 'peg', 'hooks', 'hook'] : b.what === 'bed of leaves' ? BED : b.what === 'cover' ? ['roof'] : b.what === 'beams' && grows('sense') ? ['beam'] : b.what === 'drying rack' ? ['rack'] : b.what === 'line' && !this.have().rope ? ['rope'] : b.what === 'cold pit' ? ['pit', 'cellar', 'hole'] : b.what === 'storehouse' ? ['store', 'shed'] : []), LOOKS[b.what as FormName] ?? '', ...(b.site && b.what !== 'post' ? [whole.find(h => h.id === b.site)!.kind] : [])]
      return own.reduce((best, o, i) => (o && n.includes(` ${o} `) ? Math.max(best, (b.side && n.includes(` ${b.side} `) ? 20 : 0) + 10 - i * 2 + o.length / 20) : best), 0)
    }
    return near.map(b => ({ b, k: score(b) })).filter(o => o.k > 0).sort((a, b) => b.k - a.k || Number(b.b.left > 0) - Number(a.b.left > 0) || distanceTo(a.b, s.x, s.z) - distanceTo(b.b, s.x, s.z)).map(o => o.b)
  }
  /** Before he takes a thing apart: his words fit more than one, and none has just this name. Then he hears which ones there are, and all of them stay. undefined: it is clear. */
  #which(name: string, b: Built): string | undefined {
    const n = spaced(name).replace(/^ (the|my|your|an?) /, ' '), is = (o: Built) => [o.name.toLowerCase(), called(o)].some(c => ` ${c} ` === n), head = ` ${n.trim().replace(/ (of|at|by|in|on|under|beside|near|from) .*/, '').split(' ').at(-1)} `
    if (b.site || is(b)) return
    const has = (o: Built) => ` ${called(o).toLowerCase()} `.includes(head), other = has(b) ? undefined : this.#s.built.filter(o => !o.site && !o.held && has(o) && this.#near(o) < KNOWN).sort((a, b) => this.#near(a) - this.#near(b))[0]
    if (other) return `The ${called(b)} is beside you, and the ${called(other)} is ${howFar(this.#near(other))}, ${sideOf(this.#s, other.x, other.z)}. You took nothing apart.`
    const all = this.#things(name).filter(o => !o.site && has(o) === has(b)), names = [...new Set(all.map(called))]
    return names.length > 1 ? `Your word is for more than one thing here: ${list(names.map(o => `the ${o}`))}. You took none of them apart.` : undefined
  }
  #home(kind: Home['kind'], d = 2.6): Home | undefined { const s = this.#s; return homesOf(s.built).filter(h => h.kind === kind && distanceTo(h.parts[0]!, s.x, s.z) < d).sort((a, b) => this.#near(a) - this.#near(b))[0] }
  /** What a good tool and his practice do for this work. Only with "swift". */
  #swift(what: FormName, mix: Mix) { return grows('swift') ? swift(this.#s, workOf(what, mix), this.#now) : undefined }
  /** The tool that helped wears by the work: so much of it goes in one hour of the form. Only with "swift". */
  #dulls(b: Built, hours: number) {
    const { tool, own } = this.#swift(b.what as FormName, b.mix) ?? {}, much = hours * (tool === 'sharp stone' ? 2 : 1) * DULLS
    if (own) this.own.wears(own, much); else if (tool && stuff(tool).tool) this.#worn(tool, much)
  }
  /** How fast his work goes now: his practice, his tools, the rain, the dark and how he is. */
  #rate(what: FormName, mix: Mix): number {
    const s = this.#s, now = this.#now, f = form(what), have = this.have(), n = needs(s, now), wood = Object.values(mix).some(m => m.of && (stuff(m.of).heavy ?? 0) >= 0.3 && stuff(m.of).stiff)
    const quick = this.#swift(what, mix)?.rate // with "swift" his practice and his tools count in there, and not here
    let r = quick ?? 1 + 0.6 * this.#skill(f.skill)
    if (f.tool === 'dig') r *= quick ? BARE : have['digging stick'] ? 1.35 : have['stone axe'] ? 1 : BARE
    else if (f.tool === 'cut' && wood) r *= quick ? BARE : have['stone axe'] ? 1.3 : EDGES.some(k => have[k]) ? 1 : BARE
    if (!f.part && s.built.some(b => b.what === 'workbench' && b.left <= 0 && distanceTo(b, s.x, s.z) < 2.5)) r *= 1.3
    if (wetness(now, s) * exposure(s.built, s.x, s.z).rain > 0.2) r *= 0.7
    if (n.sleep < LOW) r *= 0.75
    if (this.frail) r *= 0.6
    r *= 1 - 0.4 * oldness(s, now)
    if (!isLight(now, s) && !nearFire(s.fires, [s.x, s.z], now) && !candleNear(s.x, s.z, now)) r *= 0.6
    return r
  }
  get weak() { const b = this.#s.body; return b.food <= 0 || b.water <= 0 || b.health < LOW || b.warm < 15 }
  /** What makes his steps and his work slow. With "needs" an empty belly never makes his steps slow: else he finds less food, and that kills him. Then only his long work is slow, see slowly(). */
  get frail() { const b = this.#s.body; return this.#b.grown?.needs ? b.health < LOW || b.warm < 15 : this.weak }
  /** Of 1: how fast long work goes with what hurts him. ms: how long it would take. Short work is never slower. */
  #slowly(ms: number) { const { needs } = this.#b.grown ?? {}; return needs && ms > LONG_WORK ? slows(needs.step) : 1 }

  // ---- trees

  /** How often he can still cut at a tree: branches, or bark. It grows back slowly. */
  branches(tree: { x: number; z: number }, what: Cut = ''): number { const o = this.#s.trees[placeOf(tree, what)]; return o ? Math.floor(grown(o, what === ' bark', this.#now) + 1e-6) : CUTS }
  /** Does a cone hang on this pine now? */
  coneOn(tree: { x: number; z: number }): boolean { return this.branches(tree, ' cone') >= CUTS }
  #cutAt(tree: { x: number; z: number }, what: Cut, n = 1) { const s = this.#s, now = this.#now, left = this.branches(tree, what); s.trees = { ...Object.fromEntries(Object.entries(s.trees).filter(([k, o]) => grown(o, k.endsWith(' bark'), now) < CUTS)), [placeOf(tree, what)]: { at: now, left: left - n } } }

  // ---- trying

  #do(act: Action, hours: number, then: Then) { const now = this.#now; this.#b.start({ kind: 'try', act, then, start: now, until: now + Math.max(4000, hours * HOUR / this.#slowly(hours * HOUR)) }) }
  /** It did not work. It cost time, and now and then a small piece of what he used. Wood as thick as his arm does not go away in one try. */
  #fail(act: Action, says: string, have: Have = {}, hours = 0.25): string {
    const thin = ['spread', 'dry', 'hang', 'plant', 'press'].includes(act) ? undefined : Object.keys(have).find(k => !stuff(k).tool && !stuff(k).hard && !stuff(k).food && !stuff(k).sticky && !stuff(k).cloth && !OVER[k] && !(grows('sense') && isFinished(k)) && stuff(k).kg < 1), lost = thin && this.#luck('lost') < 0.3
    if (lost) this.#use({ [thin]: 1 })
    this.#do(act, hours, { event: FAILED })
    return `${says}${lost ? ` ${big(some(1, thin))} ${(stuff(thin).stiff ?? 0) > 0.5 ? 'broke' : this.#grains({ [thin]: 1 }) ? 'ran away between your claws' : 'fell to pieces'}.` : ''}`
  }
  /** It is his now: he knows how it went. */
  #learn(key: Way['key'], by: Action, of: string[], used?: Have) {
    const s = this.#s, now = this.#now, stuff_ = [...of].sort(), old = s.ways.find(w => w.key === key && [...w.of].sort().join() === stuff_.join()), first = !s.ways.some(w => w.key === key), took = grows('knack') && used && Object.keys(used).length ? { took: used } : {}
    if (old) { s.ways = s.ways.map(w => (w === old ? { ...w, times: w.times + 1, at: now, ...took } : w)); return }
    s.ways = [...s.ways, { key, by, of: stuff_, at: now, times: 1, ...took }]
    if (s.ways.length > MOST_WAYS) { // the way that he used longest ago goes, but never the only one to a thing, and one with a name last
      const more = s.ways.filter(w => w.at < now && s.ways.some(o => o !== w && o.key === w.key)), gone = (more.length ? more : s.ways).reduce((a, b) => (Number(!!b.name) - Number(!!a.name) || b.at - a.at) < 0 ? b : a)
      s.ways = s.ways.filter(w => w !== gone)
    }
    if (first) { this.#b.proud(12); this.#b.touch(4); this.#b.changed(`Found out how to make ${this.#what(key)}: ${this.#from({ of: stuff_, by } as Way)}`) }
  }
  #what(key: Way['key']) { return key === 'fire' ? 'fire' : key === 'cooked' ? 'food soft over the fire' : key === 'dried' ? 'food that stays good' : key === 'pot' ? 'a pot that holds water' : (key as string).startsWith('~') ? plainOf(key) : an(LOOKS[key as FormName] ?? key) }
  #from(w: Pick<Way, 'of' | 'by'>) { return `${w.of.length ? `${list(w.of.map(k => (STUFF[k] && !stuff(k).tool ? plainOf(k) : k)))}, ` : ''}${PAST[w.by]}` }
  /** Is enough here for a way that he knows? A spark needs two hard stones, and wood gets hot only on wood. */
  #enough(w: Way, have: Have) { const n = (f: (k: string) => unknown) => w.of.filter(f).reduce((sum, k) => sum + (have[k] ?? 0), 0); return w.of.every(k => (have[k] ?? 0) > 0) && (w.key !== 'fire' || (w.by === 'hit' ? n(k => stuff(k).hard) : n(k => stuff(k).long && stuff(k).stiff! > 0.5) + 2 * n(k => stuff(k).hard && have.flint)) >= 2) }

  /** What these words mean of all that he has here, or what he does not have. */
  #named(things: string[], quiet = false): Have | string {
    const all = this.have(), out: Have = {}
    for (const thing of things) {
      const p = parse(thing) ?? groupIn(thing, k => all[k]), here = p && all[p.what]
      if (here) out[p.what] = Math.min(here, (out[p.what] ?? 0) + (p.n || Math.min(here, 4))); else if (!quiet) return p ? `You have no ${plainOf(p.what)} in your paws or beside you.${this.#other(p.what)}${this.#loose(p.what) || this.#onTree(p.what)}` : `There is no "${thing.slice(0, 40)}" in your paws or beside you.`
    }
    return out
  }

  attempt(t: Try): string {
    const inside = this.#hangsInside(t)
    if (inside) return inside
    if (!grows('knack')) return this.#attempts(t)
    const said = [t.on, t.where, t.idea].filter(Boolean).join(' '), act = actOf(t.action, t.idea ?? '', {}), burns = act === 'burn' || act === 'cook' || ON_FIRE.test((t.on ?? '').trim().toLowerCase())
    if (!burns && !wordsIn(said).size) return this.#attempts(t) // he does not say what it shall be, so nothing says that it is another thing
    return this.#sorted([t.action, ...t.things, burns ? 'fire' : said, act === 'cook' ? 'food' : '', // why he wants the flame does not make the poles of the house wood
       act === 'plant' ? 'garden' : ''].join(' '), t.things.flatMap(o => parse(o)?.what ?? []), () => this.#attempts(t))
  }
  #attempts(t: Try): string {
    t = { ...t, things: t.things.map(o => this.#exact(o)) }
    const { grown } = this.#b, mine = grown?.attempt(t) ?? (/^(taste|lick|nibble|bite)\b/i.test(t.action.trim()) ? this.#crumb([t.action, ...t.things].join(' ')) : undefined)
    if (mine !== undefined) return mine
    const wood = this.#lent ? undefined : this.woodstack?.attempt(t) ?? this.pegs?.attempt(t)
    if (wood !== undefined) return wood
    const uses = this.#uses(t)
    if (uses !== undefined) return uses
    const s = this.#s, was = s.activity, had = s.carry, stands = s.built.filter(b => b.what === 'post' && b.left > 0 && !b.held), aim = grows('sense') ? this.#workNamed(t) : undefined, first_ = this.#start(t), a = s.activity
    // He speaks of the next post or of a beam, and the open post comes first: he hears that, so that he does not wait for the other one.
    const on_ = a !== was && a.kind === 'work' && NEXT_PART.test(`${t.on ?? ''} ${t.idea ?? ''}`) ? stands.find(b => b.id === a.id) : undefined, first = on_ ? `The ${called(on_)} that you began is not done yet, and you go on with it. ${first_}` : first_
    const says = aim && a !== was && a.kind === 'try' && s.built.includes(aim) && !first.includes(called(aim)) ? `${first} The ${called(aim)} is as it was.` : first
    // To try what he never tried is a little joy in itself, whatever comes of it. The same again gives less and less.
    if (this.#b.grown?.drives && a !== was && a.kind === 'try') this.#b.enjoy('', JOY.attempt, `try ${a.act} ${[...new Set([...t.things, t.on ?? ''].map(o => parse(o)?.what).filter(o => o))].sort().join()}`)
    return a !== was && a.kind === 'try' && didFail(a.then.event) && !a.then.ask && !HAS_IT.test(says) ? says + this.#still(t, had, a.act) : says
  }
  /** "Use the trap: empty it", "open the mailbox", "use the fire on the fish". The thing exists, so he does that with it, or he sees at once that nothing comes of it. He never begins other work for these words. undefined: it is another try. */
  #uses(t: Try): string | undefined {
    const s = this.#s, word = t.action.toLowerCase().trim(), idea = (t.idea ?? '').toLowerCase(), on = [t.on, t.where].filter(Boolean).join(' ').toLowerCase(), all = `${word} ${idea}`, use = /^use\b/.test(word), one = t.things.length === 1 ? t.things[0]! : '', have = this.have()
    if (this.#lent) return
    if (/^(roll|rub)\b/.test(word) && /\b(ropes?|cords?|strings?|twine)\b/.test(idea) && t.things.length && t.things.every(o => { const k = parse(this.#exact(o))?.what; return k && (stuff(k).bend ?? 0) > 0.4 && !stuff(k).flat })) return this.attempt({ ...t, action: 'twist' }) // grass that he rolls between his paws turns into a rope
    const old = /^(put|lay|place|add|drop|set)\b/.test(word) && ASH.test(on) ? this.#ashFirst((a, b) => b.until - a.until) : undefined
    if (old && this.#now - old.until >= HOT_ASH && t.things.length && t.things.every(o => { const k = parse(o)?.what; return k && s.carry[k] && !stuff(k).food })) return once(t.things.map(o => this.layDown(o, on))) // on cold ash it only lies there
    if (/^(dig|bury|put|lay|place|push|hide|roast|bake|cook)\b/.test(word) && /\bash(es)?\b/.test(all)) { // roots in the hot ash
      const foods = t.things.filter(o => { const k = parse(this.#exact(o))?.what; return k && have[k] && STUFF[`cooked ${k}`] })
      if (foods.length && foods.length === t.things.length && s.fires.some(f => this.#near(f) < BESIDE)) return s.fires.some(f => f.until > this.#now && this.#near(f) < BESIDE) ? this.attempt({ action: 'cook', things: foods, on: 'fire' }) : `The fire is out. The ash is not hot, and the ${plainOf(parse(this.#exact(foods[0]!))!.what)} ${isAre(plainOf(parse(this.#exact(foods[0]!))!.what)) === 'are' ? 'stay' : 'stays'} raw in it. You took all of it out again.`
    }
    if (/^(cover|spread|lay|put|place|use|hide)\b/.test(word) && /\b(cover\w*|over|(from|off) the (rain|sun)|rain off|hide)\b/.test(all) && !/\b(roof|shelter|house|hut|sticks|fire|ground|dig|hole|pit)\b/.test(`${on} ${idea}`)) { // leaves over his herbs: no roof and no drying
      const said = [...t.things, t.on ?? '', ...idea.split(/\b(?:with|under|over|the)\b/)].map(o => parse(this.#exact(o))?.what).filter((k): k is string => !!k && !!have[k]), food = said.find(k => stuff(k).food), over = said.find(k => !stuff(k).food && (stuff(k).leafy ?? 0) > 0.3)
      if (food && over) {
        for (const k of [food, over]) if (s.carry[k]) this.layDown(k, 'on the ground')
        this.#do('spread', 0.05, { event: `Laid ${plainOf(over)} on ${plainOf(food)}` })
        return `You lay the ${plainOf(over)} over the ${plainOf(food)}. They are light, and nothing holds them there. They slide off, and all of it lies side by side on the ground.`
      }
    }
    if (!one) return
    const lies = this.#lies(one), k = parse(one)?.what
    if (lies?.id === 'top' && /\b(spin\w*|twirl\w*|twist\w*|danc\w*|turn\w*|use)\b/.test(all) && !/^(throw|float|burn|hit|cut|dig)$/.test(word)) {
      this.#b.enjoy(lies.name, 8, lies.id); this.#do('roll', 0.02, { event: `Spun the ${lies.name}` })
      return `You turn the ${lies.name} between your paws and let go. It dances on its point, and its stripes run into each other. Then it leans over, rolls and lies still.`
    }
    if (use && ON_FIRE.test(one.toLowerCase().trim()) && t.on && have[parse(t.on)?.what ?? '']) return this.attempt({ action: stuff(parse(t.on)!.what).food ? 'cook' : 'burn', things: [t.on], on: 'fire', ...(t.idea && { idea: t.idea }) })
    if (k && have[k] && stuff(k).food && use && /^(to )?(turn|flip)\b/.test(idea)) return this.stores.turned([k])
    if (k && stuff(k).food && use && /\b(take|bring|get) (\w+ ){1,3}down\b/.test(idea)) return this.gather(`${plainOf(k)} that hang there`)
    if (k === 'basket' && have.basket && use) { const [, what] = /^(?:to )?(?:put|store|keep|lay|carry) (.+?) in(?:to|side)? (?:it|(?:the|my) basket)\b/.exec(idea) ?? []; if (what && have[parse(this.#exact(what))?.what ?? '']) return this.attempt({ action: 'put', things: [what], on: 'basket' }) }
    if (k === 'pot' && have.pot && (use || /^(fill|dip|press|scoop)\b/.test(word)) && /\b(water|stream|river|lake|pool)\b/.test(`${on} ${idea}`) && !/\b(soup|stew|tea|cook|boil|plants?|garden|bed)\b/.test(idea)) {
      if (!waterNear(s.x, s.z, REACH)) return 'There is no water within reach.'
      this.#do('press', 0.02, { event: 'Filled a pot with water, and poured it out' })
      return 'The pot is full of water, and it is heavy. When you go, the water runs over the edge, and you pour it out again. You still hold the pot.'
    }
    if (lies?.id === 'cup' && !grows('cup') && (use || /^(fill|dip|press|scoop|put|hold)\b/.test(word)) && /\b(water|stream|river|lake|pool)\b/.test(`${on} ${idea}`) && !/\b(fire|ash|coals?|flames?)\b/.test(on)) {
      if (!waterNear(s.x, s.z, REACH)) return 'There is no water within reach.'
      this.#do('press', 0.02, { event: `Filled the ${lies.name} with water, and poured it out` })
      return `The ${lies.name} is full of water, up to the chip in its rim. It is small, and when you go, the water runs over the edge. You pour it out again. You still have the ${lies.name}.`
    }
    const b = this.#thing(one)
    if (!b || isOwn(b)) return
    const looks = /^(open|look|check|see|search|empty)\b/.test(word) || (use && (!idea || /^(to )?(open|look|check|see|search|empty|find|take|get)\b/.test(idea)))
    if (b.what === 'mailbox' && (looks || use)) return s.wild?.mail?.length ? `You open the mailbox and look into it. ${s.wild.mail.length > 1 ? 'Letters lie' : 'A letter lies'} in it.` : 'The mailbox is empty.'
    if (isTrap(b) && (looks || use)) {
      if (/\b(move|carry|bring|lift)\b/.test(all)) return `The ${called(b)} stays where it is. You cannot carry it.`
      if (/\b(mend|repair|fix|close|weave|finish)\b/.test(all)) return this.goOn(called(b))
      if (looks) { const h = s.heaps.find(h => h.in === b.id && Object.keys(h.has).length); this.#b.grown?.feels?.looked(s, b, this.#now); return h ? this.gather(plainOf(Object.keys(h.has)[0]!)) : `You look into the ${called(b)}. ${this.look(called(b))?.text ?? 'It is as it was.'}` }
    }
    if (use && b.left > 0 && /\b(finish|complete|go on|continue|end)\b/.test(idea)) return this.goOn(called(b))
    if (use && !k && !idea) return `You look at the ${called(b)} from all sides. It stays as it is.`
  }
  /** With "sense": the work that is not done and that he names in what he tries, also when it stands some steps away. What he uses would fit into it. */
  #workNamed(t: Try): Built | undefined {
    const have = this.#named(t.things, true) as Have, idea = t.idea ?? '', act = actOf(t.action, idea, have), words = [t.on, t.where, idea].filter(Boolean).join(' ')
    if (!act || !PUTS_ON.has(act) || !words) return
    const b = this.#thing(words, this.#isOpen, KNOWN)
    return b && !this.#aside(b, words) && Object.keys(have).some(k => Object.values(form(b.what as FormName).roles).some(r => !r.stays && r.is(stuff(k)) > 0)) ? b : undefined
  }
  #isOpen = (b: Built) => b.left > 0 && !isOwn(b) && !b.site && b.what in FORMS
  /** With "sense": sticks or grass for the work that stands beside him, whatever he calls that part of it: "a bar for the rack". What he says nothing of goes into it only when it fits there and nothing else comes of it. */
  #meantFor(t: Try, act: Action, have: Have, idea: string, what?: FormName): Built | undefined {
    const kinds = Object.keys(have).filter(k => !stuff(k).tool), words = [t.on, t.where, idea].filter(Boolean).join(' '), s = this.#s
    if (!PUTS_ON.has(act) || !kinds.length || toDry(idea) || FOR_LATER.test(idea) || BY.test([t.on, t.where].filter(Boolean).join(' ')) || (act === 'hang' && !WORK_ON.test(idea))) return
    const b = words ? this.#thing(words, this.#isOpen) : what ? undefined : s.built.filter(b => !b.held && this.#isOpen(b) && distanceTo(b, s.x, s.z) < REACH && form(b.what as FormName).by.includes(act)).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z))[0]
    if (!b || this.#aside(b, words) || another(idea) || oneMore(idea, called(b)) || bedSides(idea, t.on ?? '')) return
    if (namesIn(idea).some(o => o.first && o.what !== b.what && !have[o.what] && !(o.what === 'shelf' && b.what === 'drying rack') && !(o.what === 'some bed' && /^bed/.test(b.what)))) return
    const roles = Object.entries(form(b.what as FormName).roles).filter(([, r]) => !r.stays), fits = (k: string, all: typeof roles) => all.some(([, r]) => r.is(stuff(k)) > 0)
    return kinds.every(k => fits(k, roles)) && kinds.some(k => fits(k, roles.filter(([n, r]) => (b.mix[n]?.has ?? 0) < r.need - 1e-6))) ? b : undefined
  }
  /** With "sense": "repair the roof", "add sticks to the rack". undefined: it is another word, or nothing here is meant. */
  #mends(t: Try): string | undefined {
    const [word = '', ...rest] = t.action.toLowerCase().trim().split(/\s+/), s = this.#s
    if (!MENDS.test(word)) return
    // One thing that he can hold, and no other place for it: the answer is about that thing
    const only = !t.on && !t.where && t.things.length === 1 && !this.#thing(t.things[0]!) ? parse(t.things[0]!)?.what : undefined, here = only && this.have()[only]
    if (only && !OVER[only] && word !== 'add' && (stuff(only).tool || isDear(only))) return here ? `You see no broken place on the ${stuff(only).one}.` : `You have no ${stuff(only).one} in your paws or beside you.${this.#loose(only)}`
    if (only && stuff(only).food && word !== 'add') return this.#s.carry[only] ? this.#holding({ [only]: 1 }) : `You have no ${plainOf(only)} in your paws.${this.#loose(only)}`
    const open = (b: Built) => b.what !== 'mailbox' && (b.left > 0 || b.wear > 0.1), names = [t.on, ...t.things, t.where, rest.join(' '), t.idea].filter((o): o is string => !!o), thing = (ok: (b: Built) => boolean) => names.reduce<Built | undefined>((b, n) => b ?? this.#thing(n, ok), undefined)
    const b = thing(open) ?? (word === 'fix' || word === 'add' ? undefined : thing(() => true)), have = this.#named(t.things.filter(o => !this.#thing(o) || parse(o)?.n), true) as Have
    if (b) return this.goOn(called(b), STRETCH, Object.keys(have).length ? have : undefined)
    if (word === 'fix' || word === 'add') return
    const worn = names.find(n => OVER[stuffIn(n) ?? '']) ?? t.on ?? (rest.join(' ') || t.things.find(o => !parse(o)))
    if (worn) return this.goOn(worn)
    const near = s.built.filter(b => !b.held && open(b) && distanceTo(b, s.x, s.z) < BESIDE).sort((a, b) => Number(b.left > 0) - Number(a.left > 0) || distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z))[0]
    return this.goOn(near && called(near), STRETCH, near && Object.keys(have).length ? have : undefined)
  }
  /** With "between" he can climb. A nest, a fence, a horse and what floats have their own answer before this one. From a tree or a rock he sees no more than from the ground, and that is what he hears. */
  #climbs(t: Try): string {
    const s = this.#s, words = [t.on, ...t.things, t.where].filter(Boolean).join(' ').toLowerCase() || (t.idea ?? '').toLowerCase(), off = (o: { x: number; z: number }, r: number) => this.#near(o) - r
    const tree = treesNear(s.x, s.z, 6).filter(o => off(o, o.trunk) < BESIDE).sort((a, b) => off(a, a.trunk) - off(b, b.trunk))[0], rock = rocksNear(s.x, s.z, 8).filter(o => !tooSmall(o) && off(o, o.r) < BESIDE).sort((a, b) => off(a, a.r) - off(b, b.r))[0]
    const wood = /\b(trees?|trunk|branch(es)?|pines?|oaks?|birch(es)?|rowans?|olives?)\b/.test(words), stone = /\b(rocks?|boulders?|stones?)\b/.test(words), built = wood || stone ? undefined : s.built.find(b => !b.held && this.#near(b) < 2 * BESIDE && words.includes(b.name.replace(/^(the|my|an?) /, '').toLowerCase()))
    if (this.#b.heavy()) return pawsFull(s, this.#b.heavy())
    if (built || (words && !wood && !stone)) return `Your paws find no hold ${built ? `on the ${called(built)}` : 'there'} to climb up.`
    const up = stone && !wood ? undefined : tree
    if (!up && (wood || !rock)) return `There is no ${wood ? 'tree' : stone ? 'large rock' : 'tree and no large rock'} within reach.`
    const at = up ?? rock!
    this.#b.face([at.x, at.z])
    if (up && up.trunk < 0.12) return this.#fail('lean', 'You hold on to the trunk and pull. It is thin and bends down with you, and your feet stay on the ground.', {}, 0.05)
    this.#do('lean', 0.1, { event: up ? 'Climbed up a tree' : 'Climbed up on a rock' })
    return `You climb up ${up ? 'the trunk a little way' : 'on the rock'} and look round. You see no more than from the ground. Then you climb down again.`
  }
  /** With "sense": he does not know this word for his paws. What he sees then, and what they know. */
  #noWord(t: Try): string {
    const have = this.#named(t.things, true) as Have, kinds = Object.keys(have), of = list(kinds.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k)))), many = kinds.length > 1 || isAre(of) === 'are'
    if (MAKES.test(t.action.trim())) return kinds.length ? `You turn the ${of} round in your paws. You do not see yet how ${many ? 'they hold' : 'it holds'} together.` : 'You took nothing for it, and nothing comes of empty paws.'
    const says = this.#b.grown?.by('cart', c => c.plain(t)) ?? (/^(turn|flip)\b/i.test(t.action.trim()) && kinds.length ? this.stores.turned(kinds) : undefined)
    if (says) return says
    return `Your paws do not know how to "${t.action.slice(0, 40)}". They know how to ${list(['tie', 'stack', 'lean', 'hit', 'cut', 'dig', 'weave', 'spread', 'press', 'rub', 'burn', 'hang', 'dry', 'cook', 'plant', ...(grows('pets') ? ['stroke'] : []), ...(grows('cart') ? ['push', 'pull', 'load'] : [])])}.`
  }

  /** After a try that failed, in which it should have left his paws: what he named and still holds, by its name. A tool that he digs or hits with is in his paws as always. */
  #still(t: Try, had: Goods, act: Action): string {
    if (!LEAVES.has(act)) return ''
    const all = [...t.things, t.on ?? ''].map(o => parse(o)).filter(p => p !== undefined), held = [...new Set(all.map(p => p.what))].filter(k => had[k] && this.#s.carry[k])
    if (!held.length) return ''
    if (held.some(k => this.#s.carry[k]!.n < had[k]!.n)) return ' You still hold the rest.'
    return ` You still hold the ${list(held.map(k => ((all.find(p => p.what === k)!.n || had[k]!.n) === 1 ? stuff(k).one : plainOf(k))))}.`
  }
  #start(t: Try): string {
    const s = this.#s, word = t.action.toLowerCase().trim().split(/\s+/)[0]!, banks = !!this.#b.grown?.book && !/^(douse|extinguish|quench|put|smother)$/.test(word) && t.things.length > 0 && t.things.every(covering) && feedsIt(`${word} ${t.on ?? ''} ${t.idea ?? ''}`) && s.fires.some(f => f.until > this.#now && this.#near(f) < 2.6)
    if (banks) { this.#do('spread', 0.1, { event: 'Laid earth round the fire' }); return 'You lay it round the coals, and they stay red. The fire burns on as before.' }
    const wet = tooWeak(s, 'spread') ? undefined : quench(s, this.#now, t) // water or earth on a fire
    if (wet) { if (wet.event) this.#do('spread', 0.1, { event: wet.event }); return wet.says }
    const fed = grows('sense') ? this.#feedsAnimal(t) : undefined
    if (fed) return fed
    const taken = this.clothes.before(t) // what he wears and names comes off first
    if (typeof taken === 'string') return taken
    const spared = grows('sense') ? this.#spares(taken) : undefined
    if (spared) return `${this.#start({ ...taken, things: spared.wood })} You keep the ${list(spared.dear.map(k => stuff(k).one))}.`
    const mends = grows('sense') ? this.#fillsBasket(taken) ?? this.#feeds(taken) ?? this.#mends(taken) ?? this.#atFire(taken) : undefined
    if (mends !== undefined) return mends
    const go = this.#fetch(taken)
    if (typeof go === 'string') return go
    const was = s.activity, says = this.#tries(go.t)
    return go.took ? this.#after(go.took, was, says) : says
  }
  /** With "sense": "fill the basket with berries", "put the berries in the basket". They go in as they are. undefined: he means something else. */
  #fillsBasket(t: Try): string | undefined {
    const isIt = (o: string) => /^((in|into|inside|on|onto|over|above|on top of|across) )?(the |my |a )?basket$/i.test(o.trim()), have = this.have(), word = t.action.trim().replace(/ (the |my |a )?basket( with)?$/i, ''), goods = t.things.filter(o => !isIt(o)), kinds = goods.map(o => (parse(o) ?? groupIn(o, k => this.#s.carry[k]) ?? groupIn(o, k => have[k]))?.what)
    const named = isIt(t.on ?? '') || t.things.some(isIt) || word !== t.action.trim()
    if (/^(cover|close|spread|lay|put|place|stack)$/i.test(word) && named && kinds.length && kinds.every(k => k && isLid(k) && have[k]) && this.heaps().some(h => vesselOf(h) === 'basket')) return this.stores.into(undefined, 'in the basket', Object.fromEntries(goods.map((o, i) => [kinds[i]!, Math.min(have[kinds[i]!]!, parse(o)?.n || 1)])))
    if (!/^(fill|pack|put|lay|place|load)$/i.test(word) || !(isIt(t.on ?? '') || (!t.on && (goods.length < t.things.length || word !== t.action.trim()))) || wished(t.idea ?? '')?.sure || !goods.length || !have.basket || !kinds.every(k => k && k !== 'basket' && have[k])) return
    return this.stores.into(undefined, 'in the basket', Object.fromEntries(goods.map((o, i) => [kinds[i]!, Math.min(have[kinds[i]!]!, parse(o)?.n || Infinity)])))
  }
  /** With "sense": he lights or blows with sticks and grass, and names a blanket or a rope beside them. That is no wood. undefined: he names no such thing, or nothing else. */
  #spares(t: Try): { wood: string[]; dear: string[] } | undefined {
    if (!/^(light|blow|kindle|ignite)\b/i.test(t.action.trim()) && !(/^(rub|spin|drill|hit|strike|make|build|start|use)\b/i.test(t.action.trim()) && wishesFire(t.idea ?? '', 'rub'))) return
    const kind = (o: string) => parse(o)?.what, isIt = (o: string) => { const k = kind(o); return !!k && isFinished(k) }, dear = t.things.filter(isIt), wood = t.things.filter(o => !isIt(o)), have = this.#named(wood, true) as Have
    return dear.length && Object.keys(have).some(k => stuff(k).burns) ? { wood, dear: [...new Set(dear.map(o => kind(o)!))] } : undefined
  }
  /** With "sense": "feed berries to the bird", "share the fish with the fox". The animal gets it, also when a fire burns beside him. undefined: he names no animal. */
  #feedsAnimal(t: Try): string | undefined {
    const [, rest = ''] = /^(?:feed|give|offer|share)\b(.*)$/.exec(t.action.toLowerCase().trim()) ?? [undefined], { wild } = this.#b, at = [t.on, t.where].filter(Boolean).join(' ').trim().toLowerCase()
    if (!wild || !/^(feed|give|offer|share)\b/i.test(t.action.trim())) return
    // When the place or the word names the fire, it is the fire. "The bird near the fire" is the bird.
    const isFire = (o: string) => ON_FIRE.test(o) || (/^((right|down) )?(at|to) /.test(o) && BY_FIRE.test(o))
    if (isFire(at || rest.trim()) || (!at && isFire(rest.replace(/^.*?\b(?=(to|on|onto|into|in) )/, '')))) return
    const plain = (o: string) => o.replace(/^(the|a|an|my|some|that|this|small|little|\d+) /g, '').replace(/^(the|small|little) /, '').replace(/[.!?]+$/, ''), bare = (o: string) => plain(o.toLowerCase().trim().replace(/^.*\b(to|for|with|near|beside|at|before|in front of) (?=\S)/, ''))
    const first = (o: string) => plain(o.toLowerCase().trim().replace(/^.*\b(to|for|with) (?=\S)/, '').replace(/^(near|beside|at|by|before|in front of|next to) /, '').replace(/ (near|beside|at|by|before|in front of|next to|on|under|in) .*$/, ''))
    const isOne = (o: string) => !!o && (!!wild.find(o) || !!wild.missing(o)), finds = (all: (string | undefined)[], ok: (one: string, o: string) => boolean = () => true) => all.flatMap(o => (o ? [first(o), bare(o)].filter(one => isOne(one) && ok(one, o)) : []))[0]
    // The fish that he has is what he gives, and not who gets it.
    const has = this.have(), his = (one: string) => !!has[parse(one)?.what ?? ''], named = t.things.map(o => parse(o)?.what), goes = (one: string, o: string) => !his(one) || (/\b(to|for) (the )?\w+\W*$/i.test(o) && !named.includes(parse(one)?.what))
    const whom = finds([t.on, t.where]) ?? finds([rest, t.idea], goes) ?? (at ? undefined : finds(t.things.filter(o => t.things.length > 1 || !stuffIn(o)), one => !his(one)))
    if (!whom) return
    const gives = [...t.things, rest.replace(/\b(to|with|for) .*$/, '')].filter(o => o.trim() && bare(o) !== whom && first(o) !== whom), all = gives.map(o => (parse(o) ?? groupIn(o, k => has[k]))?.what).filter(k => k !== undefined), what = all.find(k => stuff(k).food) ?? all[0]
    if (!what) return wild.offer(whom, REACH)
        if (!stuff(what).food && stuff(what).burns && /\b(fire|campfire|flames?|coals|embers)\b/i.test(`${rest} ${t.idea ?? ''}`) && first(t.on ?? '') !== whom) return // it is the fire that gets it, for their good
    if (!stuff(what).food) return has[what] ? `The ${has[what] === 1 ? stuff(what).one : plainOf(what)} ${has[what] === 1 ? 'is' : isAre(plainOf(what))} no food, and you keep ${them(has[what]!, what)}.` : undefined
    if (!has[what] && !this.#sources(what).length) return `You have no ${plainOf(what)} in your paws or beside you.`
    const offers = () => wild.offer(whom, REACH, what), n = Math.max(0, ...gives.map(o => parse(o)).filter(o => o?.what === what).map(o => o!.n))
    return this.#b.grown?.by('pets', p => p.serves({ what, n }, offers)) ?? offers()
  }
  /** With "sense": "add sticks to the fire", "feed the fire", "put more on it". undefined: it is another word, no wood, or another place, as "feed the bird". */
  #feeds(t: Try): string | undefined {
    const [, rest] = /^(?:add|feed|(?:put|lay|throw|place)(?= (?:\w+ )?more\b))\b(.*)$/.exec(t.action.toLowerCase().trim()) ?? []
    if (rest === undefined) return
    const at = (o = '') => { const p = o.toLowerCase().trim().replace(/^(some |a few )?more\b ?/, ''); return ON_FIRE.test(p) || /^((right|down) )?(at|to) /.test(p) && BY_FIRE.test(p) }, on = [t.on, t.where].filter(Boolean).join(' ')
    if (!(on ? at(on) : at(rest) || at((t.idea ?? '').replace(/^.*\b(?=(to|on|onto|into) the )/, '')))) return
    const have = this.#named(t.things, true) as Have, kinds = Object.keys(have), held = kinds.filter(k => this.#s.carry[k])
    if ((t.things.length && !kinds.length) || !kinds.every(k => stuff(k).burns && !stuff(k).food && !isDear(k))) return
    if (!this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2)) return `${this.#fires.noFire()}${held.length ? ` You still hold the ${list(held.map(k => (this.#s.carry[k]!.n === 1 ? stuff(k).one : plainOf(k))))}.` : ''}`
    return this.#tries({ action: 'burn', things: t.things, on: 'fire' })
  }
  #tries(t: Try): string {
    const s = this.#s
    if (this.#b.grown?.book) {
      const natural = this.#natural(t)
      if (natural) return natural
      if (this.#toFire(t)) t = { ...t, action: 'burn' }
    }
    if (!this.#lent && !tooWeak(s, 'hit') && !this.#b.heavy() && !t.things.some(o => this.own.find(o))) { const wood = this.#felling.attempt(t) ?? this.#wood.before(t); if (typeof wood === 'string') return wood; t = grows('birch') && treeNear(s.x, s.z) ? { ...wood, things: wood.things.map(asLow), ...(wood.on && { on: asLow(wood.on) }), ...(wood.where && { where: asLow(wood.where) }) } : wood }
    // A thing that he invented has its own answers. All other throwing, floating and rolling is play.
    const own = !this.#lent && t.things.some(o => this.own.find(o))
    const was = s.activity, says = (own || tooWeak(s, 'dig') || this.#b.heavy() ? undefined : this.stores.attempt(t) ?? this.digging?.attempt(t)) ?? (own ? undefined : this.play.attempt(t)) ?? this.play.dug(this.#unused(t, () => this.#attempt(t))), a = s.activity
    if (a !== was && a.kind === 'try' && a.then.event === FAILED) s.activity = samePlace(a, { ...a, then: { ...a.then, event: failedAt(NOT_IN_IT.exec(says)?.[1]?.replace(/^/, 'dig for ') ?? this.#aim(t)) } })
    return says
  }
  /** With "sense": what he named for a work and what did not go into it. Else he believes that the second pole lies up there. */
  #unused(t: Try, tries: () => string): string {
    const s = this.#s, was = s.activity, had = this.have(), says = tries(), now = this.have()
    if (!grows('sense') || s.activity === was || s.activity.kind !== 'work' || / went into it\./.test(says)) return says
    const named = new Map(t.things.flatMap(o => { const p = parse(this.#exact(o)); return p && had[p.what] && !stuff(p.what).tool ? [[p.what, p.n] as const] : [] }))
    const rest = [...named].flatMap(([k, n]) => { const went = had[k]! - (now[k] ?? 0), left = n ? Math.min(n, had[k]!) - went : went ? 0 : had[k]!; return left > 0 ? [some(left, k)] : [] })
    return rest.length ? `${says} ${big(list(rest))} did not go into it.` : says
  }
  /** A thing that he found, in his paws or beside him, by its name or the end of it. */
  #lies(name: string): State['items'][number] | undefined {
    const s = this.#s, n = name.toLowerCase().trim(), only = n.replace(/^(the|my|an?|one|\d+) /, ''), here = s.items.filter(i => s.holding === i.id || this.#near(i) < REACH)
    return here.find(i => (parse(n) ? only === i.name : n.endsWith(i.name))) ?? calledSo(here, only, i => (s.holding === i.id ? 0 : this.#near(i)))
  }
  /** Does he mean the spool that is here: by its name, or by the thread on it? */
  #isSpool(thing: string): boolean {
    const s = this.#s, is = (i?: State['items'][number]) => i?.id.split('~')[0] === 'spool', lies = this.#lies(thing)
    return lies ? is(lies) : isStuff(thing) && parse(thing)?.what === 'thread' && s.items.some(i => is(i) && (s.holding === i.id || this.#near(i) < REACH))
  }
  /** The spool of red thread ties nothing. That does not say that thread is too weak. What stands already can be tied with something else, so only loose stuff is named. */
  #onSpool(t: Try, all: Have): string {
    const k = [...t.things, t.on ?? ''].filter(o => !this.#lies(o) && !this.#thing(o)).map(o => parse(o)).find(p => p && all[p.what]), one = k && (k.n === 1 || all[k.what] === 1)
    return `The thread stays on the spool, and ${k ? `the ${one ? stuff(k.what).one : stuff(k.what).many} ${one ? 'is' : 'are'} not tied` : 'nothing is tied with it'}.`
  }
  /** What somebody beside him sees him try: the act and the things. Never his own words for what it should become. */
  #aim(t: Try): string {
    const s = this.#s, act = t.action.toLowerCase().trim(), name = (o = '') => { const n = o.toLowerCase().trim(), p = parse(n) ?? groupIn(n, () => 1); return s.items.find(i => n.endsWith(i.name))?.name ?? (p ? (p.n === 1 ? stuff(p.what).one : plainOf(p.what)) : (this.#thing(n) ?? this.#lies(n))?.name) }
    if (!/^[a-z]{2,12}$/.test(act)) return ''
    const on = name(t.on), all = [...new Set(t.things.map(o => name(o)).filter(o => o !== undefined))], tool = /^(cut|hit|dig|carve|scrape|saw)$/.test(act), soft = all.filter(o => o !== 'tin spoon' && !Object.keys(STUFF).some(k => (plainOf(k) === o || stuff(k).one === o) && (stuff(k).hard || stuff(k).tool || stuff(k).sharp)))
    if (tool && (on ?? soft[0])) return `${act} the ${on ?? soft[0]}`
    return all.length ? `${act}${tool ? ' with' : ''} the ${all.slice(0, 2).join(' and the ')}` : ''
  }
  /** What only the laws can answer, before the forms: stuff that no form knows, words like "mix", and a fire without air. undefined: the rest goes on as always. */
  #natural(t: Try): string | undefined {
    const word = t.action.toLowerCase().trim().split(/\s+/)[0]!, mix = MIXES[word], idea = (t.idea ?? '').trim(), act = mix?.act ?? actOf(word, idea, this.have())
    // His fire comes first. The wood gets another end only when he clearly says so: charcoal, or ash.
    const place = [t.on, t.where].filter(Boolean).join(' '), wish = meansOfFire(`${word} ${idea}`) ?? meansOfFire(place, true), fires = act === 'burn' || (wish === 'coal' && /^(cover|bury|seal|close|heap|spread|pack|put|lay|place|roast|cook|heat|make)$/.test(word) && this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2))
    if (fires && (wish === 'coal' || wish === 'ash')) {
      const have = this.#named(t.things.filter(o => !covering(o))), wood = typeof have === 'string' ? {} : Object.fromEntries(Object.entries(have).filter(([k]) => stuff(k).burns && !stuff(k).hard))
      return Object.keys(wood).length ? this.#nature('burn', wood, wish === 'coal' ? 'without air' : '') : undefined
    }
    if (!act || tooWeak(this.#s, act) || this.#b.heavy()) return
    const have = this.#named(t.on && this.have()[parse(t.on)?.what ?? ''] ? [...t.things, t.on] : t.things), words = `${place} ${idea} ${mix?.more ?? ''}`
    if (typeof have === 'string' || (!mix && !Object.keys(have).some(k => k.startsWith('~')))) return
    if ((act === 'burn' && fuelOf(have) > 0) || wishesFire(idea, act) || this.#toFire(t)) return // new stuff feeds a fire like all that burns
    // He sees that no fire burns here, so nothing gets hot or black.
    if ((act === 'cook' || act === 'burn') && Object.keys(have).every(k => !stuff(k).burns && !spark(have, act, 1, 0, 0, 0).luck) && !this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2)) return this.#fail(act, this.#fires.noFire(), {}, 0.05)
    return this.#nature(act, have, words, mix && `You do not know how to "${t.action}".`, idea)
  }
  /** Nothing comes of it. With the laws there is stuff that is no wood and no stone, and the words fit that too. */
  #nothing(act: Action, have: Have, idea: string, words = ''): string {
    const own = grows('sense') ? Object.keys(have).filter(k => !stuff(k).tool || k === 'basket') : [], hot = this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2), it = own.length > 1 || have[own[0] ?? ''] !== 1 ? 'them' : 'it'
    if (own.length && own.every(isFinished)) { // he keeps what he made, so it did not come to pieces and did not get black
      if (act === 'cut' && Object.keys(have).some(k => stuff(k).sharp)) return `The edge leaves only a small mark. The ${list(own.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))} ${it === 'them' ? 'are' : 'is'} still whole.`
      if (act === 'cook' && hot) return `You hold ${it} to the heat for a moment and take ${it} away again. Nothing of that is food.`
    }
    if (!this.#b.grown?.book) return nothing(act, have, idea)
    const at = this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2)
    return (act === 'cook' || act === 'burn') && !at ? this.#fires.noFire() : nothingNew(act, have, idea, this.#grains(have), at && /\b(fire|flames?|coals|embers|glow)\b/.test(words))
  }
  /** Only grains: nothing holds them together. */
  #grains(have: Have): boolean { const m = this.#b.grown?.matters?.matter, kinds = Object.keys(have).filter(k => !stuff(k).tool); return !!m && kinds.length > 0 && kinds.every(k => m.byId(k)?.shape === 'grain') }
  /** Does it go into the fire beside him, whatever he calls that? */
  #toFire(t: Try): boolean {
    const word = t.action.toLowerCase().trim().split(/\s+/)[0]!, known = actOf(word, t.idea ?? '', this.have()), have = this.#named(t.things.filter(o => !covering(o)), true) as Have
    if (!known && !FEEDS.test(word)) return false
    if (known && !['spread', 'stack', 'lean', 'press', 'throw', 'dig', 'tie'].includes(known)) return false
    return fuelOf(have) > 0 && Object.keys(have).every(k => stuff(k).burns) && feedsIt(`${word} ${t.on ?? ''} ${t.where ?? ''} ${t.idea ?? ''}`) && this.#s.fires.some(f => f.until > this.#now && this.#near(f) < 2)
  }
  /** What nature does with it: a law, or the judge when one is there. says: the answer of today, when this is an end where nobody knows more. undefined: that answer holds. */
  #nature(act: Action, have: Have, words: string, says?: string, idea = words): string | undefined {
    const s = this.#s, now = this.#now, g = this.#b.grown
    if (!g?.book) return
    const all = this.have(), e = exposure(s.built, s.x, s.z), wet = rainAt(now, s) * e.rain > 0.1, light = isLight(now, s)
    const at: Round = { fire: s.fires.some(f => f.until > now && this.#near(f) < 2), water: !!waterNear(s.x, s.z, REACH), sun: light && !wet && sunAt(now, s).elevation > 15 ? 1 : 0, light, wet }
    // He does not name the stone that he grinds or hits with.
    const hard = ['stone', 'flat stone'], with_ = ['hit', 'rub', 'press'].includes(act) && !hard.some(k => have[k]) && hard.find(k => all[k]), stone = with_ ? { ...have, [with_]: 1 } : undefined, q = g.question(act, have, words, at, all), more = stone && g.question(act, stone, words, at, all)
    const came = (q && g.answer(q, now)) ?? (more && g.answer(more, now))
    if (came) return this.#came(act, came)
    if (q && says !== undefined && g.tooLittle(q)) return this.#fail(act, SO_LITTLE, {}, 0.2)
    if (!q || says === undefined || !g.asks(q, now, idea)) return
    this.#do(act, Math.min(1.5, 0.25 + 0.1 * kilos(Object.fromEntries(Object.entries(have).map(([k, n]) => [k, { n, old: 0, wet: 0 }])))), { event: FAILED, ask: { have, words, says, at } })
    return BEGUN
  }
  /** A law holds. What it takes is gone, and what it gives comes at the end of the work. */
  #came(act: Action, c: Came): string {
    const good = Object.keys(c.good).length > 0
    this.#use(c.uses)
    this.#do(act, c.hours, { ...(good && { good: c.good }), event: good ? `Made ${list(Object.keys(c.good).map(k => (c.good[k]! > 1 ? stuff(k).many : an(stuff(k).one))))}` : FAILED, skill: 'crafting', much: good ? 0.04 : 0.01 })
    this.#first(c)
    return `${c.sees}${good ? ` ${this.#gets(c.good)}` : ''}`
  }
  #first(c: Came) { for (const k of c.fresh) { this.#b.proud(12); this.#b.touch(4); this.#b.changed(`Found out that ${list(k.of.map(o => plainOf(this.#b.grown!.matters!.matter.byIs(o)!.id)))} can become ${an(k.one)}`) } }
  /** The work with a question is over. The judge has made a law of it by now, or he sees what he always saw. */
  #asked(act: Action, a: Asked): string | undefined {
    const s = this.#s, g = this.#b.grown, all = this.have(), have = Object.fromEntries(Object.entries(a.have).flatMap(([k, n]) => (all[k] ? [[k, Math.min(n, all[k])]] : []))), now = this.#now
    const q = g?.question(act, have, a.words, a.at, all), c = q && g!.answer(q, now)
    if (c) { this.#use(c.uses); for (const [k, n] of Object.entries(c.good)) this.give(k, n); this.#first(c) }
    s.news = [...s.news, c ? `${c.sees}${Object.keys(c.good).length ? ` You have ${list(Object.entries(c.good).map(([k, n]) => some(n, k)))}.` : ''}` : a.says].slice(-6)
    return c && Object.keys(c.good).length ? `Made ${list(Object.keys(c.good).map(k => (c.good[k]! > 1 ? stuff(k).many : an(stuff(k).one))))}` : undefined
  }

  #word = '' // his own word for the act that he does now
  #attempt(t: Try): string {
    this.#word = t.action.trim().toLowerCase()
    const s = this.#s, idea = (t.idea ?? '').trim() || (/^(roof|thatch|cover)$/i.test(t.action.trim()) ? t.action.trim().toLowerCase() : '')
    const use = /^use$/i.test(t.action.trim())
    let act = actOf(t.action, idea, this.have())! ?? (use ? actIn(idea, this.have()) : MAKES.test(t.action.trim()) && wished(idea)?.sure ? this.#joiner(t.things) : undefined)
    if (tooWeak(s, act ?? 'hit')) return NO_STRENGTH
    const kept = !this.#lent && t.on && act && ['tie', 'lean', 'spread', 'stack', 'weave'].includes(act) && t.things.some(o => this.own.find(o)) ? this.#whole(t.on, act, {}, idea, undefined, false, true) : undefined // with a thing of his own he works on it too
    if (kept) return kept
    const own = this.#lent ? undefined : this.own.with({ ...t, idea }, () => this.have(), things => this.#named(things))
    if (own !== undefined) return own
    const keeps = !act && !use && grows('sense') ? this.#keeps(t, idea) : undefined
    if (keeps !== undefined) return keeps
    if (!act && grows('between') && /^climb\b/i.test(t.action.trim())) return this.#climbs(t)
    if (!act) { const says = use ? 'You turn it round in your paws. Nothing comes of it.' : grows('sense') ? this.#noWord(t) : `You do not know how to "${t.action}".`; this.own.failed(t.action, this.#named(t.things, true) as Have, idea, says); return says }
    const blown = act === 'blow' && grows('sense') ? Object.keys(this.#named(t.things, true)) : []
    if (blown.some(isFinished) && blown.every(k => isFinished(k) || !stuff(k).burns)) return this.#fail('blow', NOTHING.blow, {}, 0.02)
    act = (act === 'throw' || act === 'roll') && this.play.atFire([t.on, t.where].filter(Boolean).join(' ').toLowerCase() || idea.toLowerCase()) ? (t.things.some(o => { const k = parse(o)?.what; return !!k && !!stuff(k).food }) ? 'cook' : 'burn') : NO_PLAY[act] ?? act
    if (this.#b.heavy()) return pawsFull(this.#s, this.#b.heavy())
    if (['cut', 'dig', 'press', 'rub'].includes(act) && this.#coneIn(t) && opens(t) && t.things.some(o => { const k = parse(o)?.what; return !!k && !!(stuff(k).hard || stuff(k).sharp) })) act = 'hit'
    if (act === 'dig' && t.things.length && namesIn(idea).some(o => o.first && o.what === 'digging stick') && t.things.every(o => { const k = parse(o)?.what; return k === 'stick' || k === 'pole' || !!(k && stuff(k).sharp) })) act = 'cut' // he wants to have one, and has only the stick for it
    const cone = this.#cone(t, act)
    if (cone) return cone
    const all = this.have(), have: Have = {}
    const open = new Set<string>() // what he named without a number
    let on = [t.on, t.where].filter(Boolean).join(' ').toLowerCase()
    const place = t.on && !this.#thing(t.on) && !parse(t.on) ? this.#at(t.on) : undefined
    if (place && !place.here && s.seen.own.some(o => o.name === place.name)) return `${place.name} is too far away to reach.`
    if (place?.here && !/tree|water|\b(posts?|beams?|walls?|roof|shelter|house)\b/.test(on)) on = 'ground'
    // Things that he found, like the pine cone. Nothing can be made of them, but he can hit one, and the smooth stone is hard.
    let found: State['items'][number] | undefined, blow = false
    for (const thing of t.things) {
      if (/^((my|your|both|bare|two|one|\d+) )*(paws?|hands?|claws?|teeth|mouth)$/i.test(thing.trim())) continue
      const p = parse(thing) ?? groupIn(thing, k => all[k]), here = p && all[p.what]
      if (here) { have[p.what] = Math.min(here, (have[p.what] ?? 0) + (p.n || here)); if (!p.n) open.add(p.what) }
      else if (act === 'hit' && this.#lies(thing)) { const item = this.#lies(thing)!; if (item.id === 'stone') blow = true; else found ??= item }
      else if (p && (act === 'cut' || act === 'hit') && ['stick', 'pole', 'log', 'bark'].includes(p.what) && treeNear(s.x, s.z)) on += ` tree ${thing.toLowerCase()}`
      else if (act === 'tie' && grows('lore') && !all.thread && this.#isSpool(thing)) return this.#onSpool(t, all)
      else if (p && this.#lies(thing)) return `The ${this.#lies(thing)!.name} stays as it is, and nothing comes of it.` // the clay cup is no clay
      else if (p && !/tree|fire|water|ground/.test(thing.toLowerCase()) && !this.#thing(thing)) return `You have no ${plainOf(p.what)} in your paws or beside you.${this.#other(p.what)}${this.#loose(p.what) || this.#onTree(p.what)}`
      else if (p || /tree|fire|water|ground|earth|grass|soil/.test(thing.toLowerCase()) || this.#thing(thing)) on += ` ${thing.toLowerCase()}`
      else { const item = this.#lies(thing); if (item?.id === 'spoon' && act === 'dig') continue; return item ? `The ${item.name} stays as it is, and nothing comes of it.` : `There is no "${thing.slice(0, 40)}" in your paws or beside you.` }
    }
    const beside = t.on && !this.#thing(t.on) ? parse(t.on) : undefined // "hit the flint on a stone". A bed of leaves is no leaves
    if (beside && act === 'dig' && !stuff(beside.what).tool) { /* "dig on the grass" is the ground there */ }
    else if (beside && all[beside.what] && !have[beside.what] && !/tree/.test(on)) have[beside.what] = beside.n || 1
    else if (beside && have[beside.what] === 1 && all[beside.what]! > 1 && stuff(beside.what).hard) have[beside.what] = 2
    // He does not name each small thing that his paws take up with it: the edge that cuts, the second stone, the pole that goes into the hole.
    const also = (ok: (k: string) => unknown) => Object.keys(all).filter(k => ok(k) && all[k]! > (have[k] ?? 0)).sort((a, b) => Number(!!s.carry[b]) - Number(!!s.carry[a]))[0], hard = (g: Have) => Object.entries(g).reduce((n, [k, m]) => n + (stuff(k).hard ? m : 0), 0)
    if (act === 'cut' && Object.keys(have).length && !Object.keys(have).some(k => stuff(k).sharp)) { const k = also(k => stuff(k).sharp && (stuff(k).sharp! >= 1 || !all['stone axe'])); if (k) have[k] = 1 }
    if (act === 'hit' && hard(have) === 1 && wishesFire(idea, act)) { const k = have.flint ? also(k => stuff(k).hard && !stuff(k).tool) : also(k => k === 'flint'); if (k) have[k] = (have[k] ?? 0) + 1 }
    const took = grows('sense') ? this.#fires.forFire(t, act, have, idea) : {}
    for (const [k, n] of Object.entries(took)) have[k] = (have[k] ?? 0) + n
    const upright = (k: string) => form('post').roles.post!.is(stuff(k)) > 0
    if (act === 'plant' && !have.seeds && Object.keys(have).some(upright)) act = 'dig'
    if (act === 'dig' && !Object.keys(have).some(upright) && /\b(posts?|poles?|house|corner)\b/i.test(idea) && !/latrine|toilet|privy/i.test(idea)) {
      const k = also(upright)
      if (k) have[k] = 1; else if (!Object.keys(have).some(k => !stuff(k).tool)) return this.#fail(act, `You open a deep hole. Nothing stands in it, and the earth falls back from its sides. ${noneOf(takes('post', 'post'))}`, {}, 0.4)
    }
    if (!Object.keys(have).length && !on.trim() && !['dig', 'burn', 'cut', 'hit'].includes(act)) return this.#fail(act, `You ${act} with empty paws. Nothing comes of it.`, {}, 0.05)
    if (beside && !all[beside.what] && this.#loose(beside.what) && Object.keys(have).length && ['stack', 'lean', 'tie', 'spread'].includes(act)) return `You have no ${plainOf(beside.what)} in your paws or beside you.${this.#loose(beside.what)}`
    const under = act === 'hit' && t.on ? s.items.find(i => t.on!.toLowerCase().trim().endsWith(i.name) && (s.holding === i.id || this.#near(i) < REACH)) ?? this.#lies(t.on) : undefined
    if (found && under?.id === 'stone') blow = true
    found ??= under
    if (blow && !found) return 'The smooth stone stays as it is, and nothing comes of it.'
    if (found) { // a thing that he found: it is nothing to make something of, and what he holds is hard or not
      const hard = blow || Object.keys(have).some(k => stuff(k).hard)
      if (!hard && !under) return `The ${found.name} stays as it is, and nothing comes of it.`
      if (hard && isCone(found.id)) found = this.#coneIn(t) ?? found // of two cones he takes the closed one
      if (hard && isClosed(found.id)) { s.items = s.items.filter(i => i !== found); if (s.holding === found.id) s.holding = null; return this.#seeds(act, 0.1, `The ${found.name} breaks into pieces, and small seeds fall out from under its scales.`) }
      if (!hard) return this.#fail(act, `You hit the ${found.name} with nothing hard, and it stays as it is.`, {}, 0.05)
      return this.#fail(act, isOpen(found.id) ? `The blow breaks some scales off the ${found.name}. No seeds are under them. ${FELL(found.id)}` : `The blow knocks on the ${found.name}. It stays whole, and nothing comes out of it.`, {}, 0.1)
    }
    const worn = this.clothes.attempt(act, have, on, idea)
    if (worn !== undefined) return worn
    const shelter = this.#home('shelter'), house = this.#home('house'), posts = house?.parts.filter(p => p.what === 'post' && p.left <= 0).length ?? 0
    const names = grows('home') && noShelter(have, idea, on) // a thing that is no shelter
    const near = {
      frame: !!shelter && done(partOf(shelter, 'frame') ?? { work: 1, left: 1 } as Built) >= 0.5, frameOpen: !!shelter && (partOf(shelter, 'frame')?.left ?? 0) > 0, cover: !!shelter && !!partOf(shelter, 'cover'), posts, beams: !!house && partOf(house, 'beams')?.left === 0, roof: !!house && !!partOf(house, 'roof'), under: !!shelter && homeAt(s.built, s.x, s.z)?.id === shelter.id, wall: !!house?.parts.some(p => p.what === 'wall'),
      water: !!waterNear(s.x, s.z, REACH), tree: !!treeNear(s.x, s.z), other: names, shelter: false,
    }
    // With "home": a larger shelter, a hut and poles upright in the earth begin with a post, also when he stands at his shelter.
    const high = grows('home') ? onPosts(act, have, idea, on, near, homesOf(s.built).some(h => h.kind === 'shelter' && roofed(h))) : undefined
    if (high) { const says = this.#build(high, act, have, on, idea); return says + this.#fires.tookIt(took, all, says) }
    // With "home": wood that he brings to his shelter goes into it, or he hears that it is whole. It begins no house.
    const brought = grows('home') && shelter && partOf(shelter, 'frame') ? forShelter(act, have, idea, on, near) : undefined
    // The sticks stand all: what he ties over its roof with something that covers goes to the roof, where it is thin.
    const over = brought === 'wood' && partOf(shelter!, 'frame')!.left <= 0 && /\b(roof|cover|thatch|thin)\b/.test(`${on} ${idea}`.toLowerCase()) && Object.keys(have).some(k => form('cover').roles.cover!.is(stuff(k)) > 0)
    if (brought === 'wood') { const says = this.#build(over ? 'cover' : 'frame', act, have, on, idea); return says + this.#fires.tookIt(took, all, says) }
    near.shelter = !!brought
    const beams = grows('sense') && house && t.on && BEAM.test(t.on.trim()) ? this.#onBeams(house, t, act, have, idea, on, near) : undefined
    if (beams) return beams
    // "Tie the grass on the roof", and no word of what it shall become: it goes where he puts it, before anything new comes of it.
    const onto = grows('sense') && !idea && t.on && (act === 'tie' || act === 'weave') && !BY.test(t.on) ? this.#ontoIt(t.on, act, have) : undefined
    if (onto) return this.goOn(called(onto), STRETCH, have)
    const plain = meant(act, have, idea, on, near), what = plain === 'rope' && !idea && t.on && this.#thing(t.on)?.what === 'bed of leaves' ? 'bed of leaves' : plain, guess = !what || (what === meant(act, have, '', on, near) && (what !== 'figure' || Object.keys(have).length > 1)) // his words led to no form: only the act and the stuff did
    const onIt = grows('sense') && !idea && t.on && what === 'rope' && !BY.test(t.on) ? this.#thing(t.on) ?? this.own.find(t.on) : undefined
    if (onIt) { const of = list(Object.keys(have).map(plainOf)); return this.#fail(act, `The ${of} ${isAre(of) === 'are' ? 'do' : 'does'} not hold on to the ${called(onIt).replace(/^(the|my) /i, '')}. ${isAre(of) === 'are' ? 'They come' : 'It comes'} off again, and all is as before.`, {}, 0.1) }
    // "Stack the pillow on the blanket": no figure stands up out of what he made. They lie there, and he can take them again.
    const made = grows('sense') && what === 'figure' && guess ? Object.keys(have).filter(isFinished) : []
    if (made.length) return Object.keys(have).some(k => s.carry[k]) ? once(Object.keys(have).flatMap(k => (s.carry[k] ? this.layDown(k, 'on the ground', have[k]) : []))) /* one can take others down with it */ : this.#fail(act, this.#nothing(act, have, idea), {}, 0.05)
    const into = grows('sense') ? this.#meantFor(t, act, have, idea, what) : undefined
    if (into && !(names && into.what === 'frame')) return this.goOn(called(into), STRETCH, have)
    const goesOn = (guess || what === 'shelf') && (t.on || /\b(bind|tie|finish|strengthen|firm|stronger|go on|more)\b/i.test(idea)) ? this.#begun(t.on || idea, act, have, idea) : undefined
    if (goesOn) return this.#build(goesOn, act, have, on, idea)
    const whole = t.on ? this.#whole(t.on, act, have, idea, what, guess) : undefined
    if (whole) return whole
    const says = this.#sides(act, have, on, idea) ?? (brought === 'other' ? undefined : this.#onShelter(act, have, on, idea, !!brought)) ?? this.#pile(act, have, idea) ?? (guess && !(act === 'dig' && SEEKS.test(idea)) && !digsUp(act, idea, on) ? this.own.makes(act, have, idea, open, true) : undefined) ?? this.#special(act, have, on, idea, open, t.on)
    if (says !== undefined) return says + this.#fires.tookIt(took, all, says)
    if (!what) {
      const own = this.own.makes(act, have, idea, open, false) ?? this.#nature(act, have, `${on} ${idea}`, this.#nothing(act, have, idea, `${t.on ?? ''} ${on} ${idea}`))
      if (own !== undefined) return own
      if (!joins(act) || !Object.keys(have).length) this.own.failed(act, have, idea, this.#nothing(act, have, idea, `${t.on ?? ''} ${on} ${idea}`))
      return this.#fail(act, this.#nothing(act, have, idea, `${t.on ?? ''} ${on} ${idea}`), have)
    }
    if (what === 'figure') this.own.known(act, have, idea)
    const f = form(what), short = guess && this.#b.grown?.book && !/tree/.test(on) && fill(f, have).short, other = short ? this.#nature(act, have, `${on} ${idea}`, this.#without(what, short, have)) : undefined // the act made him think of a form, and this stuff is not for it
    if (other !== undefined) return other
    return f.good ? this.#good(what, act, have) : this.#build(what, act, have, on, idea)
  }

  /** A pine cone that he does not hit. One from a tree is closed, and dry warm air opens it. The one from his first day was open already. */
  #cone(t: Try, act: Action): string | undefined {
    const s = this.#s, now = this.#now, item = this.#coneIn(t)
    if (!item || !(act === 'dry' || act === 'cook' || opens(t)) || t.things.some(o => parse(o)?.what && !stuff(parse(o)!.what).tool) || !['dry', 'hang', 'spread', 'cook', 'burn', 'press', 'rub', 'dig'].includes(act) || (act === 'dig' && !/^open/i.test(t.action.trim()))) return
    if (isOpen(item.id)) return this.#fail(act, `The scales of the ${item.name} are open and dry. No seeds are under them. ${FELL(item.id)}`, {}, 0.05)
    const fire = s.fires.some(f => f.until > now && this.#near(f) < 2), hot = act === 'cook' || act === 'burn'
    if (hot && !fire) return this.#fail(act, this.#fires.noFire(), {}, 0.05)
    if (['press', 'rub', 'dig'].includes(act)) return this.#fail(act, `The scales of the ${item.name} are closed and hard. They do not open between your paws.`, {}, 0.05)
    if (!fire && wetness(now, s) * exposure(s.built, s.x, s.z).rain > 0.1) return this.#fail(act, `The rain falls on the ${item.name}, and its scales stay closed.`, {}, 0.2)
    if (!fire && !isLight(now, s)) return this.#fail(act, 'The night air is cool and damp. It stays as it is.', {}, 0.2)
    const id = opened_(item.id)
    s.items = s.items.map(i => (i === item ? { ...i, id } : i)); if (s.holding === item.id) s.holding = id
    return this.#seeds(act, fire ? AIR.smoke : AIR.sun, `The ${item.name} gets dry and warm ${fire ? 'near the fire' : 'in the air'}. Its scales open one after the other, and small seeds fall out.`)
  }
  #coneIn(t: Try) { const n = [...t.things, t.on ?? ''].find(o => /\bcone$/i.test(o.trim())), item = n ? this.#lies(n) : undefined; return item && isCone(item.id) ? (isClosed(item.id) ? item : this.#s.items.find(i => isClosed(i.id) && (this.#s.holding === i.id || this.#near(i) < REACH)) ?? item) : undefined }
  #seeds(act: Action, hours: number, says: string): string { this.#do(act, hours, { good: { nuts: 1 }, event: 'Got seeds out of a pine cone', skill: 'crafting', much: 0.02 }); return `${says} They are hard and pale, like small nuts, and they smell like food. ${this.#gets({ nuts: 1 })}` } // food, and nothing for his garden: a pine is no carrot

  /** "Make a hat": what his paws do then follows from what he takes. */
  #joiner(things: string[]): Action | undefined {
    const have = this.#named(things, true) as Have, all = (f: (k: string) => unknown) => Object.keys(have).length > 0 && Object.keys(have).every(f)
    return !Object.keys(have).length ? undefined : all(k => fibrous(k) && !stuff(k).flat) ? 'weave' : Object.keys(have).some(fibrous) ? 'tie' : all(k => stuff(k).sticky) ? 'press' : 'stack'
  }
  /** He lays stuff on a work of his that is not done and that still takes it: "reeds on the left half of the roof". Then he goes on with it, and nothing slides down. On whole beams the roof comes next, and on the posts the beams. What the work does not take lies where it did before. undefined: he only lays it down. */
  #onlyLies = false
  #ontoWork(parts: string[], on: string, many?: number): string | undefined {
    const s = this.#s, low = on.trim().toLowerCase()
    if (this.#onlyLies) return
    if (BY.test(on) || GROUND_FIRST.test(on) && !/\bfloor\b/.test(low) || /^(in|into|inside|below|beneath|behind|against|at)\b/.test(low) || (AT_HOME.test(low) && !/\broof\b/.test(low)) || this.#b.heavy() || tooWeak(s, 'build')) return
    const b = this.#thing(on) ?? (/^((on|onto|over|across|to|the|my|top|of|four|all) )*posts$/.test(low) ? this.#home('house')?.parts.find(p => p.what === 'post') : undefined), goods: Have = {}
    if (!b || isOwn(b) || !(b.what in FORMS)) return
    const roles = (o: Pick<Built, 'what'>) => Object.entries(form(o.what as FormName).roles).filter(([n, r]) => !r.stays && !(b.what === 'drying rack' && n === 'lace')), fits = (k: string, o: Pick<Built, 'what' | 'mix'>, full = false) => !stuff(k).tool && !stuff(k).food && !isDear(k) && roles(o).some(([n, r]) => r.is(stuff(k)) > 0 && (full || (o.mix[n]?.has ?? 0) < r.need - 1e-6))
    const kind = (p: string) => parse(this.#exact(p, true)), has = (p: string) => { const k = kind(p)?.what; return k && s.carry[k] ? k : undefined }
    const home = b.site ? this.#home('house') : undefined, next = home?.id === b.site && b.left <= 0 && (b.what === 'beams' || b.what === 'post') ? nextOf(home!) : undefined
    const open = [b, ...(b.what === 'beams' && b.left <= 0 ? s.built.filter(o => o.site === b.site && o.what === 'roof') : [])].find(o => o.left > 0 && parts.some(p => { const k = has(p); return k && fits(k, o) }))
    const begins = open ? undefined : next === 'roof' && b.what === 'beams' ? 'the roof of the house' : next === 'beams' && b.what === 'post' ? 'beams' : undefined, work = open ?? (begins && { what: next!, mix: {} })
    if (!work) {
      const takes = COVERS.has(b.what) && parts.some(p => { const k = has(p); return k && fits(k, b, true) })
      if (!takes || (b.left <= 0 && b.wear > 0.1)) return
      const holds = parts.flatMap(p => { const k = has(p); return k ? [some(s.carry[k]!.n, k)] : [] })
      if (b.left > 0) return once([this.goOn(called(b), STRETCH, {}), `It needs no more of that. You still hold ${list(holds)}.`]) // all of it is in there, and only the work is left
      this.#onlyLies = true; try { return once([`The ${called(b)} is whole.${this.#leak(b)}`, ...parts.map(p => this.layDown(p, on, many))]) } finally { this.#onlyLies = false }
    }
    const goes = parts.filter(p => { const k = has(p); return k && fits(k, work) }), rest = parts.filter(p => !goes.includes(p))
    for (const p of goes) { const { what, n } = kind(p)!; goods[what] = Math.min(many ?? (n || Infinity), s.carry[what]!.n) }
    if (!goes.length) return
    const was = s.activity, built = s.built, says = this.goOn(open ? called(open) : begins!, STRETCH, goods), began = s.activity !== was || s.built !== built
    if (!began && b.what === 'post') return // they lie at the posts, ready for it
    return once([began ? says : `${says} You still hold ${list(Object.entries(goods).map(([k, n]) => some(n, k)))}.`, ...rest.map(p => this.layDown(p, on))])
  }
  /** With "sense": he names the beams of his house, and they lie there. Before they do, a rope has nothing to go round. What only binds hangs from them, or it goes round them and nothing comes of it: no wall and no half of the roof is meant. Wood and grass are still work on the roof, where it has room for them. undefined: his words are for another work. */
  #onBeams(house: Home, t: Try, act: Action, have: Have, idea: string, on: string, near: Parameters<typeof meant>[4]): string | undefined {
    const b = partOf(house, 'beams'), kinds = Object.keys(have).filter(k => !stuff(k).tool), of = list(kinds.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k)))), them = kinds.length > 1 || have[kinds[0]!]! > 1
    if (!kinds.length || !['tie', 'weave', 'hang', 'lean', 'stack', 'spread'].includes(act) || namesIn(idea).some(o => o.first && o.what !== 'beams' && o.what !== 'some roof' && !have[o.what])) return
    const mends = (role: string) => kinds.some(k => form('beams').roles[role]!.is(stuff(k)) > 0), binds = !mends('long') && kinds.every(k => (stuff(k).bend ?? 0) > 0 && !stuff(k).leafy)
    const needs = (p: Built) => p.left > 0 && Object.entries(form(p.what as FormName).roles).some(([n, r]) => !r.stays && (p.mix[n]?.has ?? 0) < r.need - 1e-6 && kinds.some(k => r.is(stuff(k)) > 0)), open = house.parts.find(p => p.what === 'roof' && form('roof').by.includes(act) && needs(p))
    if (!b || b.left > 0) return !binds ? undefined : b && needs(b) ? this.goOn(called(b), STRETCH, have) : this.#fail(act, b ? `The ${called(b)} are not done, and they need no more ${of}.` : `No beams lie on the posts, and the ${of} ${them ? 'have' : 'has'} nothing to go round. ${them ? 'They come' : 'It comes'} down again.`, {}, 0.05)
    if (open) return this.goOn(called(open), STRETCH, have)
    if (!binds && /\b(walls?|gaps?|holes?|wind)\b/i.test(idea) && house.parts.some(p => p.what === 'wall' && (p.left > 0 || p.wear > 0.1))) return // he closes the wall under it
    if (!binds) {
      const what = meant(act, have, idea, on, near), halves = (['left', 'right'] as const).map(d => partOf(house, 'roof', d))
      if (!(what === 'wall' || (what === 'roof' && halves.every(p => p && p.left <= 0 && p.wear <= 0.1)))) return
      if (b.wear > 0.1 && mends('long')) return this.goOn(called(b), STRETCH, have)
    }
    const hangs = binds && act === 'hang' ? this.stores.fromBeams(have) : undefined
    if (hangs) return hangs
    const worn = `The weather has worn the ${called(b)}, and ${of} alone ${them ? 'do' : 'does'} not mend them.`
    return this.#fail(act, binds ? `The ${of} ${them ? 'go' : 'goes'} round the beam, and nothing comes of it. You take ${them ? 'them' : 'it'} off again. ${b.wear > 0.1 ? worn : `The ${called(b)} are whole.`}` : b.wear > 0.1 ? worn : `The ${called(b)} are whole, and there is no room for more on them.`, {}, 0.05)
  }
  /** What he names, or an open part of the same home, that takes this stuff: it is not done, or the weather has worn it. A whole thing that it would fit is meant too, and he hears that it is whole. */
  #ontoIt(on: string, act: Action, have: Have): Built | undefined {
    const home = this.#home('house'), b = this.#thing(on) ?? (HOME_PART.test(on.toLowerCase()) ? home?.parts[0] : undefined), kinds = Object.keys(have).filter(k => !stuff(k).tool), house = b?.site && home?.id === b.site
    if (!b || isOwn(b) || !kinds.length || !(b.what in FORMS) || b.what === 'bed of leaves') return
    if (/\broof\b/i.test(on) && !/\bshelter\b/i.test(on) && home && partOf(home, 'beams')?.left === 0 && (partOf(home, 'roof') || kinds.some(k => form('roof').roles.rafters?.is(stuff(k)) || (stuff(k).long && stuff(k).stiff)))) return
    const all = [b, ...this.#s.built.filter(o => b.site && o.site === b.site && o !== b)].filter(o => form(o.what as FormName).by.includes(act)), roles = (o: Built) => Object.entries(form(o.what as FormName).roles).filter(([, r]) => !r.stays), takes = (r: Role) => kinds.some(k => r.is(stuff(k)) > 0)
    const open = all.find(o => o.left > 0 && roles(o).some(([n, r]) => takes(r) && (o.mix[n]?.has ?? 0) < r.need - 1e-6)), main = (o: Built) => roles(o).find(([n]) => n === 'cover') ?? roles(o).sort(([a], [b]) => (o.mix[b]?.n ?? 0) - (o.mix[a]?.n ?? 0))[0]
    return open ?? (house ? undefined : all.find(o => o.wear > 0.1 && takes(main(o)![1])) ?? all.find(o => o.left <= 0 && roles(o).some(([, r]) => takes(r))))
  }
  /** He works on a thing that he began, and calls it by its name: "weave the grass on the mat". The same act and stuff could become something else, but this is what he means. */
  #begun(on: string, act: Action, have: Have, idea: string): FormName | undefined {
    const b = this.#thing(on, b => b.left > 0 && !isOwn(b) && !b.site && b.what in FORMS), f = b && form(b.what as FormName)
    if (!f || !f.by.includes(act) || bedSides(idea, on) || this.#aside(b, `${on}, ${idea}`) || (!this.#says(b, idea, have) && elsewise(idea, act, b.what as FormName)) || !Object.keys(have).some(k => Object.values(f.roles).some(r => !r.stays && r.is(stuff(k)) > 0))) return
    return b.what as FormName
  }

  /** His idea is about this thing: it has its name, no other thing's name comes first, and it is no second one. "Bind the sticks of the rack so that it holds fish to dry." */
  #says(b: Built, idea: string, have: Have): boolean { return !another(idea) && !oneMore(idea, called(b)) && ` ${idea.toLowerCase()} `.includes(` ${called(b).toLowerCase().split(' ').at(-1)}`) && namesIn(idea).every(o => !o.first || have[o.what] || o.what === b.what || (o.what === 'shelf' && b.what === 'drying rack')) }
  /** The same with one that is done: it is mended, or he sees that it is whole. Else he would begin a second one without a wish for it. */
  #whole(on: string, act: Action, have: Have, idea: string, what: FormName | undefined, guess = false, own = false): string | undefined {
    const b = this.#thing(on, b => b.left <= 0 && !isOwn(b) && !b.site && b.what in FORMS && !['fence', 'figure', 'sign', 'garden bed', 'latrine', 'bed of leaves'].includes(b.what))
    if (!b || BY.test(on) || !form(b.what as FormName).by.includes(act) || (what && what !== b.what && !(b.what === 'drying rack' && (guess || what === 'shelf'))) || !this.#says(b, idea, have) || /\b(longer|larger|bigger|wider|higher)\b/i.test(idea) || this.#aside(b, `${on}, ${idea}`)) return
    // What he only puts on it or in it, and what is no part of such a thing, is not for this.
    const roles = Object.values(form(b.what as FormName).roles).filter(r => !r.stays), parts = Object.keys(have).filter(k => roles.some(r => r.is(stuff(k)) > 0))
    if (!WORK_ON.test(idea) || (!own && (!parts.length || Object.keys(have).some(k => stuff(k).food)))) return
    if (b.wear > 0.1 && !own) return this.goOn(called(b), STRETCH, have)
    return this.#fail(act, b.wear > 0.1 ? `The ${called(b)} is worn, and this does not mend it.` : `The ${called(b)} is whole. More does not make it firmer, and you keep it.`, {}, 0.05)
  }

  #aside(b: Built, words: string): boolean { return aside(words, [called(b), b.what, LOOKS[b.what as FormName] ?? '', ...(b.what === 'bed of leaves' ? BED : []), ...(grows('sense') ? [called(b).split(' ').at(-1)!, b.what.split(' ').at(-1)!] : [])]) }

  /** What lies or grows within reach, but he has not taken it. He sees it, so "you have none" alone would sound false. */
  #loose(what: string) { const [o] = this.#sources(what); return o ? ` ${big(some(o.n, what))} ${o.n > 1 ? 'are' : 'is'} within reach, and you have not taken ${o.n > 1 ? 'them' : 'it'}.` : '' }
  /** The same for what hangs on a tree there: dead branches are sticks. */
  #onTree(what: string) { return what === 'stick' ? this.firewood.says() : '' }
  /** He wants his shelter to be better, with something that makes no cover: stones on the roof, sticks over it, a line round its feet. He is told what the shelter still lacks. */
  #onShelter(act: Action, have: Have, on: string, idea: string, sure = false): string | undefined {
    const h = this.#home('shelter'), frame = h && partOf(h, 'frame'), kinds = Object.keys(have).filter(k => !stuff(k).tool), words = `${on} ${idea.toLowerCase()}`, is = (role: 'lean' | 'cover', k: string) => (role === 'lean' ? form('frame').roles.lean! : form('cover').roles.cover!).is(stuff(k)) > 0
    const house = this.#home('house'), roofless = house && !partOf(house, 'beams') && house.parts.filter(p => p.what === 'post' && p.left <= 0).length < 4 // a first post beside his shelter takes no roof yet, so his words mean the shelter
    if (!h || !frame || done(frame) < 0.5 || !kinds.length || (!sure && roofless !== undefined && !roofless) || !['tie', 'stack', 'lean', 'hang', 'press', 'spread', 'weave', 'dig'].includes(act) || !/\b(shelter|lean.?to|leaning (sticks|poles)|cover|roof|thatch)\b/.test(words)) return
    if ((grows('home') && !sure && (FOR_LATER.test(idea) || /\b(for|start|keep) (\w+ ){0,3}(fires?|hearth)\b/.test(words))) || namesIn(idea).some(o => o.first && !['some roof', 'some shelter', 'wall'].includes(o.what)) || /\b(house|hut|cabin|posts?|bed)\b/.test(words) || kinds.some(k => stuff(k).food) || bedSides(idea, on)) return
    const wood = kinds.some(k => is('lean', k)), leafy = kinds.some(k => is('cover', k))
    if (leafy) return wood && act !== 'dig' && form('cover').by.includes(act) ? this.#build('cover', act, have, on, idea) : undefined
    if (wood && act !== 'dig') return this.#build('frame', act, have, on, idea)
    const of = list(kinds.map(k => (have[k] === 1 ? k : plainOf(k)))), many = kinds.length > 1 || (have[kinds[0]!] !== 1 && isAre(of) === 'are'), lacks = frame.left > 0 ? this.#lacks(frame) : coverSays(h)
    return this.#fail(act, `${act === 'dig' ? 'The sticks of the shelter stand as before, and they do not move.' : `The ${of} ${many ? 'do' : 'does'} not stay on the shelter. ${many ? 'They slide' : 'It slides'} down, and the shelter is as before.`}${lacks && ` ${lacks}`}`, {}, 0.2)
  }

  /** What he used lies on the ground now, and he can take it again. */
  #down(have: Have) { const s = this.#s; for (const [k, n] of Object.entries(have)) { const b = s.carry[k], m = Math.min(n, b?.n ?? 0); if (b && m) { s.carry = less(s.carry, k, m); this.#puts(k, m, b) } } }
  /** Sides round a soft bed. Loose leaves hold nothing up, and the bed is no better with something beside it. */
  #sides(act: Action, have: Have, on: string, idea: string): string | undefined {
    const b = bedSides(idea, on) ? this.#thing('bed of leaves') : undefined, one = (k: string) => (have[k] === 1 ? k : plainOf(k)), hard = Object.fromEntries(Object.entries(have).filter(([k]) => !stuff(k).soft && !stuff(k).tool)), kinds = Object.keys(hard)
    if (!b || !kinds.length || (b.left > 0 && ['spread', 'stack', 'weave', 'press'].includes(act) && Object.keys(have).some(k => stuff(k).soft)) || (act === 'tie' && !fill(form('bed'), have).short)) return
    const of = list(kinds.map(one)), many = kinds.length > 1 || (have[kinds[0]!] !== 1 && isAre(of) === 'are'), bed = `The ${called(b)} is ${b.left > 0 ? `${farOf(b)}, as before.${THIN}` : 'as thick and as soft as before.'}`
    this.#down(hard); this.#do(act, 0.2, { event: `Put ${of} beside the bed` })
    return ['stack', 'spread', 'press'].includes(act) ? `You put the ${of} along the edge of the bed. ${bed}` : `The ${of} ${many ? 'stand' : 'stands'} up for a moment. The bed is too loose to hold ${many ? 'them, and they fall' : 'it, and it falls'} over beside it. ${bed}`
  }
  /** Wood or leaves in a heap, for later. It is no thing that stands: he can take from it at once. */
  #pile(act: Action, have: Have, idea: string): string | undefined {
    const s = this.#s, t = idea.toLowerCase(), kinds = Object.keys(have)
    if (!kinds.length || !['stack', 'spread', 'press', 'lean'].includes(act) || namesIn(idea).some(o => o.first) || toDry(idea) || s.fires.some(f => this.#near(f) < 2 && this.#now - f.until < 3 * HOUR)) return
    const wood = kinds.every(k => stuff(k).burns), fire = wood && (wishesFire(idea, act) || /\bfor (\w+ ){0,2}(fire|campfire)\b/.test(t)), heap = act === 'stack' && (/\b(pile|heap|stack|store|spare|supply|wood for)\b/.test(t) || (!idea && wood && kinds.some(k => stuff(k).stiff))) || (grows('sense') && wood && (/\b(firewood|tinder|kindling)\b/.test(t) ? act === 'stack' || act === 'spread' : act === 'stack' && /\b(dry (wood|sticks|grass)|wood that)\b/.test(t)))
    if (!fire && !heap) return
    this.#down(have); this.#do(act, 0.05, { event: `Put ${list(kinds.map(plainOf))} in a heap` })
    const what = list(Object.entries(have).map(([k, n]) => some(n, k)))
    return `${big(what)} ${kinds.length > 1 || !/^1 /.test(what) ? 'lie' : 'lies'} in a heap beside you.${fire ? ' Nothing in it is hot, and nothing burns.' : ''}`
  }

  /** Fire, food, clay in the fire, trees and seeds: here the place matters more than the form. */
  #special(act: Action, have: Have, on: string, idea: string, open: Set<string>, onto = ''): string | undefined {
    const s = this.#s, now = this.#now, kinds = Object.keys(have), all = (f: (k: string) => unknown) => kinds.length > 0 && kinds.every(f), fire = s.fires.filter(f => this.#near(f) < 2).sort((a, b) => this.#near(a) - this.#near(b))[0], burns = !!fire && fire.until > now
    const lays = burns && ['stack', 'spread', 'lean', 'press'].includes(act) && fuelOf(have) > 0 && all(k => stuff(k).burns) && laidOn(onto, idea) && !namesIn(idea).some(o => o.first) && (!wished(idea)?.sure || /\b(am|is|are|was)\b/i.test(idea) || (grows('sense') && NIGHTLONG.test(idea))) // "a hat" is no wood for the fire, and "I am not warm" is no name
    const words = `${idea} ${on}`.toLowerCase(), wantsFire = lays || wishesFire(idea, act) || strikesFire(act, have, idea)
    if (act === 'cook' && kinds.join() === 'pot') for (const o of idea.split(/[^\p{L}]+/u)) { const k = parse(o)?.what, n = k && stuff(k).food ? this.have()[k] : 0; if (n) { have[k!] = n; kinds.push(k!) } } // "cook the pot: fish soup"
    const food = kinds.filter(k => stuff(k).food && k !== 'seeds'), pot = have.pot ?? this.have().pot
    // Food over the fire or in the air.
    const sense = grows('sense'), onFire = sense && (act === 'dry' ? burns && COOKS_IT.test(words) : !DRIES_IT.test(words) && ['spread', 'stack', 'lean', 'hang', 'throw'].includes(act) && (ON_FIRE.test(onto.trim().toLowerCase()) || /\bpot\b/i.test(onto) && SOUP.test(idea) || (burns && COOKS_IT.test(words)))) // laid on the fire it cooks, and it dries only when he says so
    if (food.length && (act === 'cook' || act === 'burn' || (sense ? onFire : (act === 'hang' || act === 'dry') && burns && /fire|flame|smoke/.test(words) && !/dry/.test(words)))) {
      if (!burns) return this.#fail(act, this.#fires.noFire(), {}, 0.05)
      const isPot = pot && (food.length > 1 || kinds.includes('pot') || SOUP.test(words)), of = (k: string) => potFood(k.startsWith('~') ? this.#b.grown?.matters?.matter.byId(k)?.is ?? k : k), fits = food.filter(of)
      // One of each kind goes in first, and then more of each in their order, until the pot is full.
      const count: Have = Object.fromEntries(fits.slice(0, 5).map(k => [k, 1])), sum = () => Object.values(count).reduce((n, m) => n + m, 0)
      for (const k of Object.keys(count)) count[k] = Math.min(have[k]!, count[k]! + 5 - sum())
      const parts = Object.entries(count).flatMap(([k, n]) => Array.from({ length: n }, () => [k, of(k)!] as const)), stays = (all: string[]) => list(all.map(k => some(have[k]! - (count[k] ?? 0), k)))
      if (isPot && parts.length) {
        const no = food.filter(k => !of(k)), more = fits.filter(k => have[k]! > (count[k] ?? 0)), are = (all: string[]) => (all.length > 1 || have[all[0]!]! - (count[all[0]!] ?? 0) > 1 ? 'stay' : 'stays')
        return this.#fires.pot(act, parts, fire!, `${more.length ? ` The pot is full, and ${stays(more)} ${are(more)} outside.` : ''}${no.length ? ` ${big(stays(no))} ${are(no)} outside the pot.` : ''}`)
      }
      const cooks = food.filter(k => STUFF[`cooked ${k}`]), what = cooks[0] ?? food[0]!
      if (!cooks.length) return this.#fail(act, stuff(what).leafy ? 'It is black in a moment, and then it is ash.' : /^(cooked|dried) /.test(what) ? `It gets warm, and it smells good. It is ${what.startsWith('dried') ? 'dry' : 'cooked'} as before.` : 'It gets hot, and its juice drips into the fire and hisses. It is not better than before.', {}, 0.1)
      const each: Have = {}, skill = this.#skill('cooking')
      let room = 6
      for (const [i, k] of cooks.entries()) { const n = Math.min(have[k]!, Math.max(1, room - (cooks.length - 1 - i))); if (room < 1) break; each[k] = n; room -= n }
      const n = Object.values(each).reduce((a, m) => a + m, 0), burnt = this.#luck('cook') > 0.7 + skill && each[what]! > 1 ? 1 : 0, good = Object.fromEntries(Object.entries(each).map(([k, m]) => [`cooked ${k}`, m - (k === what ? burnt : 0)])), rest = food.filter(k => !open.has(k) || !each[k]).filter(k => have[k]! > (each[k] ?? 0))
      this.#use(each)
      this.#do('cook', COOKS.one + COOKS.each * n, { good, event: `Cooked ${list(Object.keys(each))} over the fire`, skill: 'cooking', key: 'cooked' })
      for (const k of Object.keys(each)) this.#learn('cooked', act, [k])
      const left = rest.length ? ` ${big(list(rest.map(k => some(have[k]! - (each[k] ?? 0), k))))} did not go over the fire.` : ''
      return `${Object.keys(each).map(k => (k === 'roots' ? 'The roots get soft and smell sweet.' : k === 'fish' ? 'The skin gets brown and cracks, and it smells very good.' : 'It gets soft and warm, and it smells good.')).filter((t, i, all) => all.indexOf(t) === i).join(' ')} ${this.#gets(good)}${burnt ? ' One fell into the fire.' : ''}${left}${this.stores.cooked(Object.keys(each))}`
    }
    if (food.length && (act === 'dry' || act === 'hang' || act === 'spread')) {
      const what = food.find(k => STUFF[`dried ${k}`]), wet = wetness(now, s) * exposure(s.built, s.x, s.z).rain > 0.1
      if (!what) {
        // A rack that is not done holds nothing, and he sees why.
        const half = this.#thing(`${onto} ${idea}`, b => b.left > 0 && !!design(b.what).keeps), them = kinds.length > 1 || have[kinds[0]!] !== 1
        const wet = sense && kinds.every(k => stuff(k).food) ? this.stores.never(kinds) : '', says = (half && halfDone(half, have).trim()) || wet || `${big(goodsOf(have))} ${them ? 'lie' : 'lies'} in the air. Nothing about ${them ? 'them' : 'it'} changes.`
        return this.#nature(act, have, words, says) ?? this.#fail(act, says, {}, 0.2) + (half ? '' : this.stores.firm(food))
      }
      if (wet) return this.#fail(act, 'The rain falls on it. It only gets wetter.', {}, 0.2)
      if (!burns && !isLight(now, s)) return this.#fail(act, 'The night air is cool and damp. It stays as it is.', {}, 0.2)
      const n = Math.min(have[what]!, 12)
      this.#use({ [what]: n })
      this.#do('hang', (burns ? AIR.smoke : AIR.sun) + AIR.each * n, { good: { [`dried ${what}`]: n }, event: `Dried ${what}`, skill: 'cooking', key: 'dried' })
      this.#learn('dried', act, [what])
      return `${burns ? 'In the warm smoke' : 'In the sun and the wind'} the water goes out of it. It gets small, hard and light. ${this.#gets({ [`dried ${what}`]: n })}`
    }
    const clay = kinds.find((k): k is keyof typeof CLAY.luck => k in CLAY.luck)
    if (clay && act === 'dry') {
      if (wetness(now, s) * exposure(s.built, s.x, s.z).rain > 0.1) return this.#fail(act, 'The rain makes it soft again.', {}, 0.2)
      this.#use({ [clay]: 1 }); this.#do('dry', CLAY.dries, { good: { 'dry pot': 1 }, event: 'Dried a pot' })
      return 'It gets pale and light, and it is hard to the touch. When you put a drop of water in it, the clay gets soft there.'
    }
    if (clay && (act === 'burn' || act === 'cook')) {
      if (!burns) return this.#fail(act, this.#fires.noFire(), {}, 0.05)
      const hot = !!this.#b.grown?.by('stone', p => p.hotter(2)), good = hot || this.#luck('pot') < CLAY.luck[clay]
      this.#use({ [clay]: 1 }); this.#do('burn', CLAY.burns, good ? { good: { pot: 1 }, event: 'Burned a pot of clay hard', skill: 'crafting' } : { event: 'A pot broke in the fire', skill: 'crafting' })
      if (!good) return `There is a loud crack in the fire. The pot is in pieces.${clay === 'soft pot' ? ' Steam comes out of the wet clay.' : ''}`
      this.#learn('pot', act, ['clay'])
      return hot ? 'The heat between the high stones is on all its sides. It glows bright orange, and nothing of it cracks. It is as hard as stone now, and it rings long when you knock on it. Water stays in it.' : 'It glows red, and then it is dark and hard. It rings when you knock on it. Water stays in it.'
    }
    if (act === 'plant' || (kinds.length === 1 && have.seeds && ['dig', 'spread', 'press'].includes(act))) return this.#plant(have, act)
    // A spear in the water is for the fish, also when he only says where he pushes it.
    if (['hit', 'press', 'cut'].includes(act) && (have.spear || (!kinds.length && /\bfish/.test(words))) && kinds.every(k => k === 'spear') && /\b(fish\w*|water|river|stream|pool|lake)\b/.test(words) && !namesIn(idea).some(o => o.first)) {
      const at = waterNear(s.x, s.z, REACH), src = this.#sources('fish')[0]
      if (!at) return this.#fail(act, 'There is no water within reach.', {}, 0.05)
      if (src) return this.#fishing.fish(src.id)
      this.#b.face(at)
      return this.#fail(act, `${have.spear ? 'You push the spear into the water. It meets only water.' : 'You put your paws into the water, and they meet only water.'} You see no fish here.`, {}, 0.3)
    }
    if (act === 'dry' && kinds.length && all(k => (stuff(k).soft || stuff(k).burns) && !stuff(k).food)) {
      const wet = Math.max(0, ...kinds.flatMap(k => this.#batches(k).map(b => b.wet))), it = list(kinds.map(plainOf)), many = kinds.length > 1 || isAre(it) === 'are'
      return wet < 0.1 ? this.#nature(act, have, words, `The ${it} ${many ? 'are' : 'is'} dry already.`) ?? this.#fail(act, `The ${it} ${many ? 'are' : 'is'} dry already.`, {}, 0.2) : this.clothes.dry(kinds, `the ${it}`, many)
    }
    // He looks for something in the ground.
    if (act === 'dig' && !kinds.some(k => !stuff(k).tool && !stuff(k).long) && (digsUp(act, idea, on) || !namesIn(idea).some(o => o.first))) {
      const under = /\b(roots?|clay|stones?|worms?|insects?|grubs?|beetles?|larvae?)\b/.exec(`${idea} ${words}`.toLowerCase())?.[1], k = under && stuffIn(under), winter = yearAt(now, s).snow > 0.3, opens = winter ? 'You open the hard, cold ground and feel in it.' : 'You open the ground a little and feel in it.'
      const food = /\b(food|eat|meal)\b/i.test(idea) && !/\b(holes?|pits?|grow\w*|plant\w*|seeds?|garden|keep\w*|stor(e|es|ing)|hid(e|es|ing))\b/i.test(idea), old = (!idea || (food && !under)) && !kinds.some(k => stuff(k).heavy && !stuff(k).tool) && !s.built.some(b => b.what === 'garden bed' && b.left > 0 && distanceTo(b, s.x, s.z) < BESIDE)
      if (k && this.#sources(k).length) return this.gather(under)
      const raws = this.#raws().filter(o => o.n), named = stuffIn(words) ?? stuffIn(idea), raw = raws.find(o => o.what === named) ?? (!idea && !under ? raws[0] : undefined)
      if (raw) return this.gather(plainOf(raw.what))
      if ((under === undefined ? old : /root/.test(under)) && sourcesNear([s.x, s.z], REACH).some(o => o.what === 'roots') && !inSeason('roots', now, s)) return this.#fail(act, `${opens} What is left of the roots is brown and soft, and there is nothing in it to eat.`, {}, 0.3)
      const alive = /\b(worms?|insects?|grubs?|beetles?|larvae?)\b/i.test(`${idea} ${words}`) // "roots or grubs": he takes what is there
      if (alive || (old && !this.#sources().some(o => o.what === 'roots' || o.what === 'clay'))) {
        const here = grubsNear([s.x, s.z], s.taken, now, s)
        if ('left' in here && here.left > 0) {
          const n = Math.min(here.left, Math.floor((this.room - this.load) / stuff('grubs').kg + 1e-6))
          if (n < 1) return pawsFull(s, '', 'There is no room in them for what moves in the ground.')
          if (Math.hypot(here.at[0] - s.x, here.at[1] - s.z) > 0.3) this.#b.face(here.at)
          s.taken = { ...s.taken, [here.id]: { at: now, left: here.left - n } }
          this.#b.start({ kind: 'gather', what: 'grubs', many: n, start: now, until: now + 0.3 * HOUR }); this.#b.changed()
          return `${opens} Something soft bends between your paws. ${this.#gets({ grubs: n }, 'took', ' now').slice(0, -1)}, white and fat.`
        }
        if ((alive || 'left' in here || here.wet) && !winter) return this.#fail(act, `${opens} ${'left' in here ? 'It is loose here, and nothing in it moves now.' : here.wet ? 'It is wet and cold, and nothing in it moves.' : `It is ${here.wood || wetness(now, s) * exposure(s.built, s.x, s.z).rain > 0.1 ? '' : 'dry and '}firm here, and nothing in it moves.`}`, {}, 0.3)
        if (alive) return this.#fail(act, `${opens} Nothing in it moves.`, {}, 0.3)
      }
      if (under) return this.#fail(act, `${opens} There ${under === 'clay' ? 'is no clay' : `are no ${under.replace(/s?$/, 's')}`} in it here.${k && grows('sense') ? this.#nearest(k) : ''}`, {}, 0.3)
      // Without an idea he only looks what is in it. A garden does not begin by itself.
      if (old) { const [here] = this.#sources().filter(o => o.what === 'roots' || o.what === 'clay'); const only = `${opens} There is only dark earth in it here.`; return here ? this.gather(here.what) : this.digging?.bare(only) ?? this.#fail(act, only, {}, 0.3) }
    }
    // A tree: branches and bark.
    if ((act === 'cut' || act === 'hit') && (/tree|branch|trunk/.test(words)) && !have.log) {
      const tree = treeNear(s.x, s.z), edge = (h: Have) => EDGES.find(k => h[k]) ?? (grows('stone') ? Object.keys(h).find(k => k[0] === '~' && stuff(k).tool && (stuff(k).sharp ?? 0) >= 0.7) : undefined), tool = have['stone axe'] ? 'stone axe' : edge(have) ?? (this.have()['stone axe'] ? 'stone axe' : edge(this.have()) ?? '')
      if (!tree) return this.#fail(act, 'There is no tree within reach.', {}, 0.05)
      const bark = /bark|skin/.test(words), left = this.branches(tree, bark ? ' bark' : '')
      this.#b.face([tree.x, tree.z])
      if (left < 1) { this.#b.changed(); return bark ? 'The bark is gone from this tree as high as you reach.' : 'This tree has no low branches any more.' }
      if (!tool) return this.#fail(act, 'The tree does not move. There is a small pale mark on the bark, and your paw hurts.' + this.firewood.says(), {}, 0.2)
      const axe = tool === 'stone axe', { hours, good } = (bark ? BARK : BRANCHES)[axe ? 'axe' : 'edge']
      this.#worn(tool, axe ? 0.04 : 0.09)
      this.#cutAt(tree, bark ? ' bark' : '')
      this.#do('cut', hours, { good: { ...good }, event: bark ? 'Took bark from a tree' : 'Cut branches from a tree', skill: 'crafting' })
      return `${bark ? 'The bark comes off in long pieces.' : axe ? 'The chips fly. A thick branch cracks and comes down.' : 'It takes long. You cut round a branch until it breaks.'} ${this.#gets(good)}`
    }
    // Fire.
    const forFire = act === 'burn' || (wantsFire && (['rub', 'hit'].includes(act) || (!!fire && now - fire.until < 3 * HOUR && ['press', 'stack', 'spread', 'lean', 'tie'].includes(act)))) || (!idea && act === 'rub' && all(k => stuff(k).burns || stuff(k).hard) && (kinds.length > 1 || (have.stick ?? 0) + (have.pole ?? 0) >= 2) && !kinds.every(k => stuff(k).bend) && !(kinds.length === 2 && have.stick === 1 && kinds.some(k => stuff(k).hard))) || (!idea && act === 'hit' && have.flint && kinds.some(k => stuff(k).tinder))
    const keeps = sense && forFire && act !== 'burn' && !lays ? kinds.filter(isFinished) : [], rest = Object.fromEntries(Object.entries(have).filter(([k]) => !keeps.includes(k)))
    if (keeps.length) return wantsFire && Object.keys(rest).length ? `${this.#special(act, rest, on, idea, open, onto) ?? this.#nothing(act, rest, idea)} You keep the ${list(keeps.map(k => (have[k] === 1 ? stuff(k).one : plainOf(k))))}.` : undefined // he rubs his rope and says nothing of the flames
    if (forFire && !kinds.length) return this.#fail(act, 'There is nothing in your paws that can burn.', {}, 0.05)
    const cold = forFire && burns && act === 'burn' && !fuelOf(have) ? this.#nature(act, have, words, this.#nothing(act, have, idea)) // the fire does not eat it
      : forFire && !wantsFire && act !== 'burn' && !spark(have, act, 1, 0, 0, 0).luck ? this.#nature(act, have, words, spark(have, act, 1, 0, 0, 0).says) : undefined // he said nothing of a fire, and none can come of it
    if (cold !== undefined) return cold
    if (forFire) { // "on dry grass" that still grows there is not in his paws, and he sees that
      const says = this.#fires.fire(act, have, fire, sense && burns && NIGHTLONG.test(idea) ? new Set() : open, { word: this.#word, on: onto ?? '', idea }), fine = parse(on)?.what
      return fine && stuff(fine).tinder && !have[fine] && / nothing (fine )?that catches /.test(says) ? `${says}${this.#loose(fine)}` : says
    }
    return undefined
  }

  #plant(have: Have, act: Action): string {
    const s = this.#s, now = this.#now, beds = this.#beds(), near = beds.map((b, i) => ({ i, d: b.left > 0 ? Infinity : distanceTo(b, s.x, s.z) })).filter(o => o.d < REACH).sort((a, b) => a.d - b.d), free = near.find(o => [0, 1, 2].some(k => !s.rows[o.i * 3 + k])) ?? near[0], i = free ? free.i : -1
    if (!have.seeds) return this.#fail(act, NOTHING.plant, {}, 0.2)
    if (i < 0) { this.#use({ seeds: 1 }); this.#do('plant', 0.2, { event: 'Put seeds into the grass' }); return 'The seeds are gone between the grass. The grass stands thick over them.' }
    while (s.rows.length < beds.length * 3) s.rows = [...s.rows, null]
    const row = [0, 1, 2].map(k => i * 3 + k).find(k => !s.rows[k])
    if (row === undefined) return 'All of the open earth here has plants.'
    this.#use({ seeds: 1 }) // nobody can see from a seed what it is
    const what = hash(`${now} seed`) % 6, crop = CROPS[what] as Crop | undefined
    this.#b.face([beds[i]!.x, beds[i]!.z])
    this.#do('plant', 0.4 * (1 - 0.4 * this.#skill('gardening')), { row: crop ?? '', event: 'Planted seeds', skill: 'gardening', key: String(row) })
    return 'The seeds lie in the loose earth, in a line. The earth is over them now.'
  }

  /** One kind of part is not there at all: what happens then, which kind it is, and if it lies beside him. */
  #without(what: FormName, role: string, have: Have): string {
    const r = form(what).roles[role]!, spent = Object.keys(have).find(k => r.is(stuff(k)) > 0), here = Object.keys(this.have()).find(k => !have[k] && r.is(stuff(k)) > 0)
    if ((role === 'head' || role === 'point') && Object.keys(have).some(k => (stuff(k).sharp ?? 0) >= 1)) return `What you hold has a sharp edge already. On the wood it turns and slips, and you take it off again. ${noneOf(takes(what, role))}`
    const own = Object.keys(have).filter(k => !stuff(k).tool || k === 'basket'), whole = grows('sense') && own.length > 0 && own.every(isFinished) // it stays whole
    if (whole && have[what]) return `You turn the ${stuff(what).one} round in your paws. It is ${an(stuff(what).one)} already, and it stays as it is.`
    return `${this.#grains(have) ? 'It runs through your claws. Nothing of it holds on to the rest.' : whole ? `Nothing new comes of it, and ${own.length > 1 || have[own[0]!]! > 1 ? 'they stay as they are' : 'it stays as it is'}.` : r.miss}${role === 'hammer' ? '' : spent ? ` All the ${plainOf(spent)} went into other parts of it.` : ` ${noneOf(takes(what, role))}`}${here ? ` The ${plainOf(here)} beside you ${isAre(plainOf(here)) === 'are' ? 'were' : 'was'} not used.` : ''}`.trim()
  }
  /** Something for the paws. */
  #good(what: FormName, act: Action, have: Have): string {
    const f = form(what), more: Have = { ...have }, all = this.have()
    // A tool that he did not name, but that lies in his paws, is used like that.
    for (const [, r] of Object.entries(f.roles)) if (r.stays && !Object.keys(more).some(k => r.is(stuff(k)) > 0)) { const k = Object.keys(this.#s.carry).filter(k => stuff(k).tool && r.is(stuff(k)) > 0)[0]; if (k) more[k] = 1 }
    if (what === 'sharp stone' && have.flint && !have.stone && !have['flat stone'] && (have.flint < 2)) { const k = ['stone', 'flat stone'].find(k => this.#s.carry[k] || all[k]); if (k) more[k] = 1 }
    const { mix, used, short, tool } = fill(f, more)
    if (short) return this.#nature(act, have, '') ?? this.#fail(act, this.#without(what, short, more), have)
    const part = share(f, mix)
    if (part < 0.99) { const r = Object.entries(f.roles).find(([k, r]) => !r.may && !r.stays && (mix[k]?.has ?? 0) < r.need)!; return this.#fail(act, `It begins to be ${an(what)}. Then the ${plainOf(mix[r[0]]!.of)} ${isAre(plainOf(mix[r[0]]!.of))} at an end. ${missing(part)}: ${takes(what, r[0])}.`, {}, 0.3) }
    const fit = goodness(f, mix), skill = this.#skill(f.skill), small = what === 'board' && !!tool && EDGES.includes(tool), sure = surely(what, fit, small, skill)
    if (this.#luck(what) > sure) { this.#use(what === 'sharp stone' ? used : {}); return this.#fail(act, what === 'sharp stone' ? (fit < 0.5 ? 'It breaks into round crumbs. None of them has an edge.' : 'It breaks in the wrong place. The pieces are thick and blunt.') : 'The edge goes in a little and sticks there. The wood does not open.', {}, 0.3) }
    const whole = Math.max(1, Math.round(f.good! * (small ? 0.67 : 1)))
    // A form counts pieces. New stuff can be small and light, and then less comes of it: never more than went in.
    const n = Object.keys(used).some(k => k.startsWith('~')) ? honest(sumOf(Object.entries(used).map(([k, n]) => ({ n: what === 'shavings' && !used.stick ? n / 4 : n, worth: worthOf({ ...stuff(k), id: k }) }))), [{ n: whole, worth: worthOf({ ...stuff(what), id: what }), fixed: true }])[0]!.n : whole
    if (n < 1) return this.#fail(act, `It begins to be ${an(what)}. But there is far too little of it, and it falls apart in your paws.`, {}, 0.2)
    const cut = this.#luck('cut') < (what === 'sharp stone' ? 0.1 : tool ? 0.03 : 0) ? 0.35 : 0
    if (what === 'shavings' && !used.stick) this.spend(Object.keys(used)[0]!, 0.25); else this.#use(used) // a thick piece gives them many times
    if (tool && stuff(tool).tool) this.#worn(tool, 0.05)
    this.#do(act, f.hours / (this.#rate(what, mix) * (small ? 0.6 : 1)), { good: { [what]: n }, event: `Made ${n > 1 ? `${n} ${stuff(what).many}` : `a ${stuff(what).one}`}`, skill: f.skill, much: 0.06, ...(cut && { hurt: cut }) })
    this.#learn(what, act, [...new Set([...Object.values(mix).map(m => m.of), ...(tool ? [tool] : [])])], used)
    const poor = Object.entries(f.roles).find(([k, r]) => r.poor && mix[k] && mix[k]!.fit < 0.62)?.[1].poor
    return `${f.works}${poor ? ` ${poor}` : ''} ${this.#gets({ [what]: n })}${cut ? ' The edge went into your paw, and it bleeds a little.' : ''}`
  }

  /** Something that stands: a thing, or a part of a home. It begins now and goes on until it is done. */
  #build(what: FormName, act: Action, have: Have, on: string, idea: string, hours = STRETCH): string {
    const s = this.#s, now = this.#now, f = form(what), words = ` ${on} ${idea.toLowerCase()} `
    const sides: Side[] = what === 'post' ? ['front left', 'front right', 'back right', 'back left'] : what === 'wall' ? ['back', 'left', 'right', 'front'] : what === 'roof' ? ['left', 'right'] : ['']
    const home = f.part && this.#home(f.part), said = sides.find(d => d && d.split(' ').every(w => words.includes(` ${w} `) || words.includes(`${w} `)))
    // What is begun already goes on.
    const fresh = !f.part && another(idea), open = f.part || fresh ? [] : s.built.filter(b => b.what === what && !b.held && b.left > 0 && distanceTo(b, s.x, s.z) < (words.includes(` ${called(b).toLowerCase()} `) ? BESIDE : 2) && !this.#aside(b, `${on}, ${idea}`))
    let old = open.find(b => words.includes(` ${called(b).toLowerCase()} `)) ?? open.at(0)
    const lies = what === 'bed of leaves' && !old && !fresh && s.built.find(b => b.what === what && !b.held && distanceTo(b, s.x, s.z) < 1.2 && !this.#aside(b, `${on}, ${idea}`))
    if (lies) return lies.wear > 0.1 ? this.goOn(called(lies)) : this.#fail(act, `The ${called(lies)} that lies here is as thick as it gets. More does not make it softer, and you keep it.`, {}, 0.05)
    // One who walked away thinks that he is still at his house. A new hole here would be another house, so he sees first where the old one stands.
    if (f.part === 'house' && !home && !/\b(new|another|different|second) (small |little |big )?(house|home|hut|cabin|place|room)\b/.test(words)) {
      const other = this.#unfinished()
      if (other) return this.#fail(act, `You look round before you begin. This is not where your house stands. ${this.#standsAt(other)}`, {}, 0.05)
    }
    let side: Side = ''
    if (home) {
      const of = (d: Side) => partOf(home, what, d)
      side = said ?? sides.find(d => { const p = of(d); return !p || p.left > 0 || (Object.keys(have).length && fill(f, have, p.mix).mix.fill && (p.mix.fill?.has ?? 0) < (p.mix.fill?.need ?? 5)) }) ?? (what === 'roof' ? leaky(home)?.side : undefined) ?? sides.find(d => of(d)!.wear > 0.1) ?? sides[0]!
      old = of(side)
      const over = old && old.what === 'cover' && old.left <= 0 && old.wear <= 0.1 && this.#over(old, have)
      if (over) return over
      if (old && old.left <= 0 && !(what === 'wall' && fill(f, have, old.mix).mix.fill?.has! > (old.mix.fill?.has ?? 0))) return old.wear > 0.1 ? this.goOn(called(old), STRETCH, grows('home') && what === 'frame' ? have : undefined) : this.#fail(act, `The ${called(old)} ${old.what === 'beams' || old.what === 'steps' ? 'are' : 'is'} whole, and there is no room for more on it.${old.what === 'frame' ? `${OPEN_SIDE}${coverSays(home) && ` ${coverSays(home)}`}` : ''}${this.#thin(old)}${what === 'roof' ? leakSays(home, old) : ''}${grows('home') && f.part === 'shelter' && larger(idea) ? HIGHER : ''}`, {}, 0.05)
    } else side = said ?? sides[0]!
    if (f.part === 'house' && what !== 'floor') {
      const posts = home?.parts.filter(p => p.what === 'post' && p.left <= 0) ?? [], light = !Object.keys(have).some(k => { const m = stuff(k); return ((m.heavy ?? 0) >= 1 && m.stiff) || (m.hard && m.heavy) })
      const why = what === 'beams' ? (posts.length < 4 ? (posts.length ? 'The other end has nothing to lie on. It hangs in the air and falls. Not every corner has a post.' : 'There is nothing up there that it can lie on. No posts stand here.') : '')
        : what === 'roof' ? (!home || partOf(home, 'beams')?.left !== 0 ? `There is nothing up there that carries it. It falls down on your head. ${!posts.length ? 'No posts stand here, and no beams lie on them.' : posts.length < 4 ? 'Not every corner has a post, and there are no beams.' : 'The posts stand, and no beams lie from post to post.'}` : '')
        : what === 'wall' && light && !old ? (!home || posts.filter(p => p.side!.includes(side)).length < 2 ? `There is nothing at the two ends that it can hold on to. It falls over. ${posts.length ? 'Not every corner has a post.' : 'No posts stand here.'}` : '')
        : what === 'door' ? (!home || done(partOf(home, 'wall', 'front') ?? { work: 1, left: 1 } as Built) < 0.8 ? 'There is no opening here where it can hang. The front wall is not there yet.' : '')
        : what === 'steps' && !home ? 'They lead to nothing. They are only a heap on the grass.' : ''
      if (why) return this.#fail(act, why, have)
    }
    if (what === 'cover' && (!home || done(partOf(home, 'frame') ?? { work: 1, left: 1 } as Built) < 0.5)) return this.#fail(act, `There is nothing up there that carries it. It falls to the ground. ${home ? 'The row of leaning sticks is not half done.' : 'No leaning sticks and no beams are here.'}`, {})
    if (what === 'frame' && treeNear(s.x, s.z, 1.6) && !old) have = { ...have }
    const { mix, used, short } = fill(f, have, old?.mix), tree = what === 'frame' && /tree|trunk|rock|wall/.test(words) && treeNear(s.x, s.z, 1.8)
    const bare = what === 'roof' && short === 'cover' && (mix.rafters?.has ?? 0) >= 1 // sticks lie on the beams also before the reeds come
    if (short && !bare && !(tree && short === 'ridge')) return this.#fail(act, this.#without(what, short, have), have)
    if (tree && !mix.ridge) mix.ridge = { of: 'pole', n: 0, has: 1, need: 1, fit: 0.9 }
    if (old) {
      if (!Object.keys(used).length && share(f, mix) * old.work <= old.work - old.left + 1e-6) return this.#fail(act, this.#lacks(old, f), {}, 0.05)
      this.#use(used)
      const more = what === 'wall' && old.left <= 0 ? 1.5 : 0 // clay on a wall that stood without it
      s.built = s.built.map(o => (o === old ? { ...o, mix, left: o.left + more, work: o.work + more, wear: o.wear * 0.7 } : o))
      return this.#stretch(s.built.find(o => o.id === old!.id)!, act, hours)
    }
    if (!roomNear(s)) return 'There is no room for one more thing here.'
    if (s.built.length >= ROOM.land) return 'You have made so many things in this land that you would lose sight of one more.'
    if (share(f, mix) < 0.15 && !bare) { const [k] = Object.entries(f.roles).find(([k, r]) => !r.may && (mix[k]?.has ?? 0) / r.need < 0.15)!; return this.#fail(act, `It is so little that nothing can be seen of it. You take it up again. ${missing(0)}: ${takes(what, k)}.`, {}, 0.1) }
    const id = `b${++s.made}`, name = what === 'figure' ? ownName(idea) || `heap of ${plainOf(Object.keys(have)[0] ?? 'stick')}` : what === 'latrine' && idea && !namesIn(idea).some(o => o.what === 'latrine') ? 'hole' : what === 'bed of leaves' ? `${/\b(rug|carpet)\b/i.test(idea) ? 'rug' : act === 'weave' && fibrous(mix.soft!.of) ? 'mat' : 'bed'} of ${plainOf(mix.soft!.of)}` : what
    const made: Built = { id, what, name, x: s.x, z: s.z, turn: s.heading, craft: Math.min(1, 0.15 + 0.7 * this.#skill(f.skill) + (this.have()['stone axe'] ? 0.12 : 0)), at: now, mix, work: f.hours, left: f.hours, wear: 0, ...(what === 'sign' && { words: idea.replace(/^.*?sign\W*(that says|with|:)?\W*/i, '').slice(0, 60) }) }
    let to: Built | null = null
    if (f.part) {
      const at = home ?? siteFor(f.part, s.built, s, this.#goals())
      if (typeof at === 'string') return this.#fail(act, at, {}, 0.1)
      to = { ...made, x: at.x, z: at.z, turn: at.turn, site: home?.id ?? `s${++s.made}`, side }
    } else if (what === 'fish trap') { const p = waterNear(s.x, s.z, REACH); if (p) to = { ...made, x: p[0], z: p[1] } }
    else if (what === 'line') to = this.stores.lineAt(made)
    else if (what === 'cold pit') to = this.stores.pitAt(made)
    else {
      const ring = what === 'fence' ? this.#b.grown?.by('farm', f => f.ring(words, made)) : undefined // round his garden or a pen each piece has its place
      if (typeof ring === 'string') return this.#fail(act, ring, {}, 0.02)
      to = ring ?? placeFor(made, s.built, s, 0, this.#goals(), s.fires)
    }
    const hers = this.#b.grown?.by('other', o => o.hers(to))
    if (hers) return this.#fail(act, hers, {}, 0.1)
    if (what === 'fish trap' && to && s.built.some(b => b.what === 'fish trap' && Math.hypot(b.x - to.x, b.z - to.z) < TRAPS_APART)) return this.#fail(act, 'Another trap lies in the water here. They push each other over, and the mouths close.', {}, 0.1)
    if (what === 'wall' && to && !this.#wayOut([...s.built, { ...to, left: 0 }], to)) return this.#fail(act, 'Something stands in the opening. With this wall there is no way in or out.', {}, 0.1)
    if (!to) return this.#fail(act, what === 'swing' ? 'There is no branch above you that is strong enough.' : what === 'bridge' ? 'It does not reach over water here, from bank to bank.' : what === 'fish trap' ? 'It lies on dry ground. No fish comes here.' : what === 'line' ? this.stores.noLine() : 'There is no flat, free ground for it here.', {}, 0.1)
    this.#use(used)
    s.built = [...s.built, to]
    if (bare) {
      const k = plainOf(mix.rafters!.of)
      this.#b.face(outOf(to, 0, 0)); this.#do(act, 0.3, { event: `Laid ${k} across the beams`, skill: f.skill })
      return `The ${k} ${isAre(k) === 'are' ? 'lie across the beams now, and they stay' : 'lies across the beams now, and it stays'} there. You see the sky between the wood, and nothing holds the rain back yet. ${noneOf(takes(what, 'cover'))}`
    }
    if (!STEADY[what] || what === 'cover' || what === 'frame') this.#b.face(what === 'cover' || what === 'frame' ? outOf(to, 0, -0.4) : [to.x, to.z]); else this.#b.face(outOf(to, 0, 0))
    return `${this.#stretch(to, act, hours)}${home ? '' : stoodHere(s, to, now)}`
  }
  /** Better stuff goes over the thin places of a roof that is whole already. It takes the place of the poorest. */
  #over(b: Built, have: Have): string | undefined {
    const s = this.#s, now = this.#now, f = form('cover'), m = b.mix.cover!, is = (k: string) => f.roles.cover!.is(stuff(k)), of = Object.keys(have).filter(k => is(k) > m.fit + 0.05).sort((x, y) => is(y) - is(x))[0]
    if (!of) return
    const parts = { ...partsOf(m) }, whole = Object.values(parts).reduce((a, n) => a + n, 0), n = Math.min(have[of]!, whole), was = plainOf(Object.keys(parts).sort((x, y) => is(x) - is(y))[0]!)
    for (let left = n; left > 0;) { const k = Object.keys(parts).sort((x, y) => is(x) - is(y))[0]!, go = Math.min(left, parts[k]!); parts[k]! -= go; left -= go; if (!parts[k]) delete parts[k] }
    parts[of] = (parts[of] ?? 0) + n
    this.#use({ [of]: n })
    const next = { ...b, mix: { ...b.mix, cover: { ...m, of: Object.keys(parts).sort((x, y) => parts[y]! - parts[x]!)[0]!, parts, fit: m.fit + (is(of) - m.fit) * (n / whole) } } }
    s.built = s.built.map(o => (o === b ? next : o))
    const ms = Math.max(0.2, (b.work * 0.35 * n) / whole / this.#rate('cover', b.mix)) * HOUR
    this.#b.start({ kind: 'work', id: b.id, act: f.by[0]!, rate: 0, mend: true, start: now, until: now + ms / this.#slowly(ms) })
    return `You lay the ${plainOf(of)} over the ${was}, where it was thin.${this.#thin(next) || ` ${f.works}`}`
  }
  /** Can he walk from the middle of the house to the grass in front of it? */
  #wayOut(built: Built[], h: { x: number; z: number; turn: number }) { return connected(outOf(h, -0.5, 0.2), outOf(h, -0.5, 3), walkable(built)) }
  /** What he sees when a whole thing is made of poor stuff. */
  #thin(b: Built) { const f = form(b.what as FormName), k = Object.keys(b.mix).find(k => b.mix[k]!.fit < 0.62 && f.roles[k]?.poor); return k ? ` ${f.roles[k]!.poor}${(b.mix[k]!.parts ?? { [b.mix[k]!.of]: 1 }).leaves ? ' The leaves are small and light, and they do not hold on to each other.' : ''}` : '' }
  #goals(): Pt[] { const s = this.#s; return [...placesOf(s).map(p => p.stand), ...s.items.filter(i => !i.on && i.id !== s.holding).map(i => [i.x, i.z] as Pt), ...sourcesNear([s.x, s.z], 8).map(o => o.at), ...rawsNear(s, [s.x, s.z], 6, this.#now).flatMap(({ d }) => [-0.4, 0, 0.4].map((k): Pt => [d.at[0] + k * d.long * d.way[0], d.at[1] + k * d.long * d.way[1]]))] }
  #lacks(b: Built, f = form(b.what as FormName)): string {
    if (grows('sense')) return `The ${called(b)} ${isAre(called(b))} not done.${b.what === 'bed of leaves' ? THIN : f.part ? gaps(share(f, b.mix)) : ''} ${wants(b.what as FormName, this.have(), b)}`
    const [k] = Object.entries(f.roles).filter(([, r]) => !r.may && !r.stays).sort(([a, x], [c, y]) => (b.mix[a]?.has ?? 0) / x.need - (b.mix[c]?.has ?? 0) / y.need)[0] ?? []
    const of = b.mix[k ?? '']?.of ?? 'wood'
    return `The ${called(b)} is not done. All the ${STUFF[of] ? stuff(of).many.replace(/^\w+ of /, '') : of} here ${isAre(STUFF[of] ? stuff(of).many : of) === 'are' ? 'are' : 'is'} in it already.${b.what === 'bed of leaves' ? THIN : f.part ? gaps(share(f, b.mix)) : ''} It takes ${takes(b.what as FormName, k ?? '')}.`
  }

  /** The house that he has begun and that has no whole roof yet. name: only when the words are about a house. Of two, the one with more of it. */
  #unfinished(name?: string): Home | undefined {
    if (name && !/\b(house|home|hut|posts?|beams?|roof|walls?|floor|door)\b/i.test(name)) return
    const whole = (h: Home) => h.parts.filter(p => p.left <= 0).length
    return homesOf(this.#s.built).filter(h => h.kind === 'house' && this.#near(h) < SAME_HOUSE && (['left', 'right'] as const).some(d => partOf(h, 'roof', d)?.left !== 0)).sort((a, b) => whole(b) - whole(a) || this.#near(a) - this.#near(b))[0]
  }
  #standsAt(h: Home) { const posts = h.parts.filter(p => p.what === 'post').length; return `The ${posts > 1 ? 'posts' : 'post'} that you set ${posts > 1 ? 'stand' : 'stands'} ${howFar(this.#near(h))}, ${sideOf(this.#s, h.x, h.z)}.` }

  /** With "home": the house that he began and that is not whole, when his words are for a house or for a part of one, or when he names nothing. The one beside him comes first, and then the one with more of it. */
  #house(name: string): Home | undefined {
    const roof = grows('sense') && /\broof\b/i.test(name), of = roof ? name.replace(/\broof\b/gi, ' ') : name // the roof of the house, where its beams lie. The one of the shelter has its own words
    if (!grows('home') || (name && (NOT_IT.test(of) || !(roof || ALL_OF_IT.test(name) || PART_OF_IT.test(name))))) return
    const here = this.#home('house'), whole = (h: Home) => h.parts.filter(p => p.left <= 0).length
    return homesOf(this.#s.built).filter(h => h.kind === 'house' && nextOf(h) && (!roof || nextOf(h) === 'roof') && this.#near(h) < SAME_HOUSE).sort((a, b) => Number(b === here) - Number(a === here) || whole(b) - whole(a) || this.#near(a) - this.#near(b))[0]
  }
  /** He goes on with a house of which no part is open: the next part that it can carry begins, of what he has here and in the way of his own tries. undefined: what is here is not enough for it, or he named another part. */
  #next(h: Home, name: string, hours: number, only?: Have): string | undefined {
    const what = nextOf(h)!, f = form(what), part = ALL_OF_IT.test(name) ? undefined : /\b(beam|wall|floor|door)/i.exec(name)?.[1]!.toLowerCase()
    if (part && !what.startsWith(part)) return
    const { used } = this.#fitting({ what, mix: {} }, only ?? this.have(), { mix: {}, used: {} }), { mix, short } = fill(f, used)
    if (short ? !(what === 'roof' && short === 'cover' && (mix.rafters?.has ?? 0) >= 1) : share(f, mix) < 0.15) return
    const stands = h.parts.some(p => p.what === what && p.side && name.toLowerCase().includes(p.side)), had = new Set(this.#s.built), says = this.#build(what, f.by[0]!, used, '', stands ? '' : name, hours), made = this.#s.built.find(b => !had.has(b))
    return !made || made.left < made.work ? says : `${says}${what === 'post' ? ` It stands at the ${made.side} corner of the house that you began.` : ''} ${big(list(Object.entries(used).map(([k, n]) => some(n, k))))} went into it.`
  }

  /** One stretch of work on a thing that is not done. */
  #stretch(b: Built, act: Action, hours = STRETCH): string {
    const s = this.#s, now = this.#now, f = form(b.what as FormName), ready = share(f, b.mix) * b.work - (b.work - b.left), quick = this.#rate(b.what as FormName, b.mix), rate = quick * this.#slowly(Math.min(b.left / quick, ready / quick, hours) * HOUR)
    if (rate < quick && this.#b.grown!.needs!.step === 4) hours = Math.min(hours, PIECE / HOUR) // his paws shake: only a short piece at a time
    const todo = Math.min(b.left, ready, hours * rate)
    if (todo < 0.01) return this.#lacks(b, f)
    const first = b.left === b.work, long = todo / rate
    this.#b.start({ kind: 'work', id: b.id, act, rate, start: now, until: now + long * HOUR })
    const poor = Object.entries(f.roles).find(([k, r]) => r.poor && b.mix[k] && b.mix[k]!.fit < 0.5)?.[1].poor
    // How far it came is told when he stops, in finish(): a voice or an animal can end the work before its time.
    return `You ${first ? 'began' : 'went on with'} the ${called(b)}${long > 0.7 ? `, for ${long > 1.6 ? 'a long time' : 'some time'}` : ''}.${poor ? ` ${poor}` : ''}`
  }
  /** What he sees when he looks up from his work. */
  #stopped(b: Built): string {
    const f = form(b.what as FormName)
    if (b.left <= 0) return `The ${called(b)} is done. ${f.works}${b.what === 'wall' && !b.mix.fill && b.mix.body!.fit < 0.6 ? ' The wind comes through it.' : ''}`
    return share(f, b.mix) * b.work - (b.work - b.left) < 0.01 ? `${this.#lacks(b, f)} It is ${farOf(b)}.` : `You stopped, and the ${called(b)} is ${farOf(b)}.${b.what === 'bed of leaves' ? THIN : ''}`
  }

  /** With "sense": where the same stuff is at an end, another that fits there takes its place: what grew first, and then what he made for such a use. Poor stuff he leaves, and what is not needed for the work to be done. */
  #fitting(b: Pick<Built, 'what' | 'mix'>, all: Have, first: { mix: Mix; used: Have }): { mix: Mix; used: Have } {
    const f = form(b.what as FormName), roles = Object.fromEntries(Object.entries(f.roles).filter(([, r]) => !r.may && !r.stays).map(([k, r]) => [k, { ...r, is: (s: Parameters<typeof r.is>[0]) => { const fit = r.is(s); return r.poor && fit < POOR ? 0 : fit } }]))
    let mix: Mix = { ...b.mix, ...first.mix }, used = { ...first.used }
    for (const made of [false, true]) {
      const more = fill({ ...f, roles }, Object.fromEntries(Object.entries(all).filter(([k]) => { const m = stuff(k); return !m.tool && !m.food && !m.cloth && !m.spun && !OVER[k] && MADE_OF_IT.has(k) === made }).map(([k, n]) => [k, n - (used[k] ?? 0)])), mix)
      mix = { ...mix, ...more.mix }
      for (const [k, n] of Object.entries(more.used)) used = { ...used, [k]: (used[k] ?? 0) + n }
    }
    return { mix, used }
  }
  /** The newest open part of his home, when he calls it by the name of all of it: "the house" is also its first post. */
  #ofHouse(name: string, far: number): Built | undefined { const s = this.#s; return HOUSE_WORD.test(name) ? s.built.filter(o => o.site && !o.held && o.left > 0 && distanceTo(o, s.x, s.z) < far).sort((a, b) => b.at - a.at)[0] : undefined }
  /** The place of a work of his that is not done or that is worn, by its name, so that he can walk to it first. Without a name the nearest one that is not done. undefined: he has none that he can mean, or it is too far away. */
  workAt(name = ''): Built | undefined {
    const s = this.#s, open = (b: Built) => b.what !== 'mailbox' && !isOwn(b) && (b.left > 0 || (!!name && b.wear > 0.1)), b = name ? this.#thing(name, open, KNOWN) ?? this.#ofHouse(name, KNOWN) : s.built.filter(b => !b.held && open(b) && distanceTo(b, s.x, s.z) < KNOWN).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z))[0]
    const house = !b || (name && b.site) ? this.#house(name) : undefined
    return house && !(b && (b.site === house.id || this.#isHome(name))) ? house.parts[0] : b
  }
  /** "My home" is the shelter in which he lives, as long as there is work on it. */
  #isHome(name: string) { return /\bhome\b/i.test(name) && !/\b(house|hut|cabin|building|posts?|poles?)\b/i.test(name) }
  /** Goes on with work, or mends what the weather has worn. */
  goOn(name = '', hours = STRETCH, only?: Have): string {
    if (!grows('knack')) return this.#goesOn(name, hours, only)
    const b = this.workAt(name)
    return this.#sorted([name, b && called(b), b?.what, b?.site && 'house'].filter(Boolean).join(' ') || 'work', [], () => this.#goesOn(name, hours, only))
  }
  #goesOn(name: string, hours: number, only?: Have): string { this.#site = this.#house(name); if (this.#site !== this.#home('house')) this.#site = undefined; try { return this.#goOn(name, hours, only) } finally { this.#site = undefined } }

  #goOn(name: string, hours: number, only?: Have): string {
    const s = this.#s
    if (tooWeak(s, 'build')) return NO_STRENGTH
    if (this.#b.heavy()) return pawsFull(this.#s, this.#b.heavy())
    const mended = name && this.clothes.mend(name)
    if (mended) return mended
    const open = (b: Built) => b.left > 0 || b.wear > 0.1, found = name ? this.#thing(name, open) ?? this.#thing(name) ?? this.own.find(name) ?? this.#ofHouse(name, BESIDE) : s.built.filter(o => !o.held && o.left > 0 && distanceTo(o, s.x, s.z) < BESIDE).sort((a, b) => b.at - a.at)[0]
    // His word is for the house that he began, and no part of it is open. A worn post that he names, and the open shelter that he calls his home, are what he means.
    const means = this.#house(name), other = means && found && (!name || !found.site || (found.site === means.id ? found.left > 0 : found.left > 0 && this.#isHome(name)) || (found.left <= 0 && found.wear > 0.1 && !ALL_OF_IT.test(name))), house = other ? undefined : means
    let b = house ? undefined : found?.what === 'roof' && !/\b(left|right)\b/i.test(name) ? leaky(homesOf(s.built).find(h => h.id === found.site)) ?? found : found // "the roof" is the half where the rain comes in
    if (b?.store && this.woodstack && b.left <= 0) return this.woodstack.mends(b)
    if (b && isPegs(b) && this.pegs) return this.pegs.mends(b)
    const ground = !b || (!name && b.left <= 0) ? this.#felling.goOn(name, hours) ?? this.#b.grown?.by('stone', p => p.goOn(name)) ?? this.#b.grown?.by('boat', p => p.goOn(name ?? '')) ?? this.digging?.goOn(name, hours) : undefined
    if (ground) return ground
    if (!b && ON_FIRE.test(name.trim().toLowerCase())) { const f = s.fires.filter(f => this.#near(f) < BESIDE).sort((a, b) => b.until - a.until)[0]; if (f) return f.until > this.#now ? `The fire burns${f.until - this.#now < HOUR ? ' low' : ''}. It eats wood, and it is never done.` : `The fire here is out. ${ashSays(f, this.#now)}` }
    if (house && !b && house === this.#site) {
      const next = this.#next(house, name, Math.min(4, Math.max(0.25, hours)), only)
      if (next) return next
      if (!found || found.site !== house.id || found.wear <= 0.1) return houseSays(s, house, this.#now)
      b = found
    }
    if (!b) {
      const stands = house ?? this.#unfinished(name), there = name && !stands ? this.#thing(name, undefined, KNOWN) : undefined
      return `${name ? `There is no "${name.slice(0, 40)}" beside you.` : 'There is no work beside you that is not done.'}${stands ? ` ${this.#standsAt(stands)}` : there ? ` The ${called(there)} is ${howFar(this.#near(there))}, ${sideOf(s, there.x, there.z)}.` : ''}`
    }
    if (b.what === 'mailbox') return 'There is nothing to do on it.'
    const f = form(b.what), all = only ?? this.have(), same = Object.fromEntries(Object.values(b.mix).filter(m => m.of && all[m.of]).map(m => [m.of, all[m.of]!]))
    if (b.left > 0) {
      const first = fill(f, same, b.mix), { mix, used } = grows('sense') ? this.#fitting(b, all, first) : first
      this.#use(used)
      const next = { ...b, mix: { ...b.mix, ...mix } }
      s.built = s.built.map(o => (o === b ? next : o))
      const went = grows('sense') && Object.keys(used).length ? ` ${big(list(Object.entries(used).map(([k, n]) => some(n, k))))} went into it.` : ''
      return this.#stretch(next, f.by[0]!, Math.min(4, Math.max(0.25, hours))) + went
    }
    if (b.wear <= 0.1) return `The ${called(b)} is whole.${this.#leak(b)}${name ? this.stores.drying(b, name) : ''}${b.what === 'frame' || b.what === 'cover' ? OPEN_SIDE : ''}`
    // The same stuff as before, or another that does the same work.
    const [role, m] = Object.entries(b.mix).find(([k]) => k === 'cover' || k === 'fill') ?? Object.entries(b.mix).sort((x, y) => y[1].n - x[1].n)[0]!, is = (k: string) => f.roles[role]?.is(stuff(k)) ?? 0, need = Math.max(1, Math.ceil(m.n * b.wear * 0.6))
    const of = all[m.of] ? m.of : Object.keys(all).filter(k => is(k) > 0).sort((x, y) => is(y) - is(x))[0], have = of ? Math.min(need, all[of]!) : 0
    const near = only && !of ? Object.keys(this.have()).find(k => is(k) > 0) : undefined
    if (near) return `The weather has worn the ${called(b)}. What you took does not mend it. The ${plainOf(near)} beside you ${isAre(plainOf(near)) === 'are' ? 'were' : 'was'} not used.`
    if (!of) return `The weather has worn the ${called(b)}. It was made of ${m.of}, and nothing here can take its place.${grows('sense') ? ` It takes ${takes(b.what, role)}.` : ''}`
    this.#use({ [of]: have })
    const swapped = { ...partsOf(m) } // new ones take the place of what is worn
    for (let left = have; left > 0;) { const k = Object.keys(swapped).filter(k => swapped[k]! > 0).sort((a, b) => swapped[b]! - swapped[a]!)[0]; if (!k) break; const n = Math.min(left, swapped[k]!); swapped[k]! -= n; left -= n; if (!swapped[k]) delete swapped[k] }
    swapped[of] = (swapped[of] ?? 0) + have
    const now = this.#now, hours_ = Math.max(0.2, b.work * 0.35 * b.wear * (have / need)) / this.#rate(b.what, b.mix)
    s.built = s.built.map(o => (o === b ? { ...o, wear: o.wear * (1 - have / need), mix: { ...o.mix, [role]: { ...m, parts: swapped, fit: m.fit + (is(of) - m.fit) * b.wear * (have / need) } } } : o))
    this.#pawsIn(b)
    this.#b.start({ kind: 'work', id: b.id, act: f.by[0]!, rate: 0, mend: true, start: now, until: now + hours_ * HOUR / this.#slowly(hours_ * HOUR) })
    return `You put ${of === m.of ? 'new ' : ''}${of} where the ${of === m.of ? 'old' : m.of} ${isAre(m.of) === 'are' && of !== m.of ? 'were' : 'was'} gone. The ${called(b)} is ${have < need ? 'better than before' : 'whole again'}.${this.#leak(b)}`
  }
  /** At one half of the roof: the other one is worn, and the rain comes in there. */
  #leak(b: Built): string { return b.what === 'roof' ? leakSays(homesOf(this.#s.built).find(h => h.id === b.site), b) : '' }

  /** What comes out of a small thing that he has. A tool is as worn as he used it. */
  #opens(k: string) { return opened(k, this.#s.ways, stuff(k).tool ? this.#s.used[k] ?? 0 : this.#taken(k)?.old ?? 0) }
  /** The one that #use takes first: what lies on the ground, and then what is in his paws. */
  #taken(k: string): Batch | undefined { return this.heaps().find(h => h.has[k])?.has[k] ?? this.#s.carry[k] }
  /** Takes a small thing apart that he carries or that lies beside him. undefined: he names no such thing. */
  #open(name: string): string | undefined {
    const s = this.#s, has = this.have(), k = named(name, k => has[k]), on = s.wears?.what
    if (on && !has[on] && named(name, k => k === on) === on) return `You wear the ${stuff(on).one} now.`
    const o = k && has[k] && this.#opens(k)
    if (!k || !o) return
    if (this.#b.heavy()) return pawsFull(this.#s, this.#b.heavy())
    if ('no' in o) return o.no
    if (k === 'basket' && !this.heaps().some(h => h.has.basket) && s.carry.basket!.n === 1) { const all = s.carry; s.carry = less(all, k, 1); const over = this.load > this.room + 1e-6; s.carry = all; if (over) return 'The basket is full of what you carry. Your paws alone do not hold all of it.' }
    const { wet } = this.#taken(k)!, worn = s.used[k]
    this.#use({ [k]: 1 })
    if (stuff(k).tool && worn) s.used = { ...s.used, [k]: 0, ...(o.gives['sharp stone'] && { 'sharp stone': Math.min(0.95, (s.used['sharp stone'] ?? 0) + worn) }) } // the edge is as blunt as before
    for (const [what, n] of Object.entries(o.gives)) this.#lay(what, n, 0, wet)
    this.#do('tie', 0.2, { event: `Took the ${stuff(k).one} apart` })
    return `You took the ${stuff(k).one} apart. ${Object.keys(o.gives).length ? `${lie(o.gives)} beside you now. ` : ''}${o.says}`
  }

  /** What he built and carries now, by its name. */
  #inPaws(name: string) { const n = name.trim().toLowerCase().replace(/^(the|my) /, ''); return this.#s.built.find(b => b.held && (matCalled(b, n) || [b.name.toLowerCase(), b.what].includes(n))) }
  takeApart(name: string): string {
    const wedge = this.#b.grown?.by('stone', p => p.takes(name))
    if (wedge) return wedge
    name = this.#b.grown?.by('cart', p => p.called(name)) ?? name
    const s = this.#s, now = this.#now, b = this.#thing(name) ?? this.own.find(name) ?? this.#inPaws(name), stands = !b && this.play.find(name)
    if (stands) return this.play.apart(stands)
    const up = b ? undefined : this.digging?.takeUp(name)
    if (up) return up
    const small = b ? undefined : this.#open(name)
    if (small) return small
    if (!b) { const there = grows('sense') ? this.#thing(name, undefined, KNOWN) : undefined; return `There is no "${name.slice(0, 40)}" beside you that you made.${there ? ` The ${called(there)} is ${howFar(this.#near(there))}, ${sideOf(s, there.x, there.z)}.` : ''}` }
    if (b.what === 'mailbox') return 'It stands firm. You cannot move it.'
    const which = this.#which(name, b)
    if (which) return which
    const on = s.items.find(i => i.on === b.id) ?? (s.heaps.find(h => h.in === b.id) && { name: isUnder(b) ? 'things that hang from it' : `things ${inOn(b, '').startsWith('on') ? 'on' : 'in'} it` })
    if (on) return `The ${on.name} would fall down.`
    const home = b.site && homesOf(s.built).find(h => h.id === b.site), above = home && (b.what === 'post' ? partOf(home, 'beams') : b.what === 'beams' ? partOf(home, 'roof') : b.what === 'frame' ? partOf(home, 'cover') : undefined)
    if (above) return `The ${called(above)} rests on it${grows('order') ? ', and it comes off first' : ''}.`
    const leans = home && b.what === 'post' && home.parts.find(p => p.what === 'wall' && (p.side === b.side!.split(' ')[0] || p.side === b.side!.split(' ')[1]))
    if (leans) return `The ${called(leans)} holds on to it, and would fall.`
    this.#pawsIn(b)
    this.#b.start({ kind: 'apart', id: b.id, start: now, until: now + 0.4 * HOUR })
    const good = Object.values(b.mix).some(m => Object.entries(partsOf(m)).some(([k, many]) => k !== 'clay' && back(b, many) > 0))
    if (grows('order')) {
      const gives = this.#goodOf(b), lost = Object.values(b.mix).some(m => Object.entries(partsOf(m)).some(([k, many]) => k !== 'clay' && many > back(b, many))), n = Object.values(gives).reduce((n, o) => n + o, 0)
      this.#apart = { id: b.id, gives }
      if (n) return `You took the ${called(b)} apart. ${big(list(Object.entries(gives).map(([k, n]) => some(n, k))))} ${n > 1 ? 'are' : 'is'} still good.${lost ? b.wear > 0.2 ? ' The rest is rotten.' : ' The rest broke.' : ''}`
    }
    return `You took the ${called(b)} apart. ${good ? 'Some of it is still good.' : 'Nothing of it is good for anything now.'}`
  }

  /** What is still good of it, and what he heard of it, so that as much comes out as he was told. */
  #goodOf(b: Built): Have { const out: Have = {}; for (const m of Object.values(b.mix)) for (const [k, many] of Object.entries(partsOf(m))) { const n = back(b, many); if (n && k !== 'clay') out[k] = (out[k] ?? 0) + n } return out }
  #apart: { id: string; gives: Have } | undefined
  /** With "order": the roof over them is gone. */
  #bare(was: readonly Heap[], lay: State['items']) {
    const s = this.#s, all = was.flatMap(h => s.heaps.filter(o => o.id === h.id && !roofOver(s.built, o, 0))), goods: Have = {}
    for (const h of all) for (const [k, b] of Object.entries(h.has)) goods[k] = (goods[k] ?? 0) + b.n
    const finds = s.items.filter(i => lay.includes(i) && !roofOver(s.built, i, 0)), names = [...Object.entries(goods).map(([k, n]) => some(n, k)), ...finds.map(i => `the ${i.name.replace(/^(the|my|an?) /, '')}`)], n = Object.values(goods).reduce((n, o) => n + o, finds.length)
    if (n) s.news = [...s.news, `${big(list(names))} that ${n > 1 ? 'were' : 'was'} under it ${n > 1 ? 'lie' : 'lies'} in the open now.`].slice(-6)
  }

  // ---- what comes out of it

  finish(a: Activity): boolean {
    const s = this.#s, b = this.#b
    if (a.kind === 'gather') { this.give(a.what, a.many, a.old, a.wet, a.air); b.enjoy(`gather ${a.what}`, 4); this.#free(`${CROPS.includes(a.what as Crop) ? 'Harvested' : 'Gathered'} ${some(a.many, a.what)}`); return true }
    if (a.kind === 'work') {
      const o = s.built.find(o => o.id === a.id)
      if (!o) { this.#free(''); return true }
      const left = Math.max(0, o.left - ((Math.min(this.#now, a.until) - a.start) / HOUR) * a.rate), ends = o.left > 0 && left < 0.01, f = form(o.what as FormName)
      s.built = s.built.map(p => (p === o ? { ...p, left: ends ? 0 : left, at: ends ? this.#now : p.at } : p))
      if (o.left > left) this.#dulls(o, o.left - left)
      this.#practised(f.skill, called(o), 0.02 + 0.012 * (o.left - left))
      const shook = !ends && b.grown?.needs?.step === 4 && Math.abs(a.until - a.start - PIECE) < 1000
      if (!a.mend) s.news = [...s.news, `${shook ? `${SHAKES} ` : ''}${this.#stopped(s.built.find(p => p.id === o.id)!)}`].slice(-6)
      if (a.mend) { this.#pawsIn(o); b.proud(8); this.#free(`Mended the ${called(o)}`); return true }
      b.proud(4 + (ends ? 14 : 0))
      if (b.grown?.drives) b.enjoy('', JOY.stretch, `work ${o.id}`) // he sees that it goes on
      if (ends) b.grown?.ties?.made(s, s.built.find(p => p.id === o.id)!, this.#now)
      if (ends) { b.enjoy(`build ${o.what}`, b.grown?.drives ? JOY.made : 15); this.#learn(o.what as FormName, a.act, Object.values(o.mix).filter(m => m.n).map(m => m.of), Object.values(o.mix).reduce<Have>((all, m) => { for (const [k, n] of Object.entries(partsOf(m))) all[k] = (all[k] ?? 0) + n; return all }, {})); if (o.what === 'garden bed') while (s.rows.length < 3 * this.#beds().length) s.rows = [...s.rows, null] }
      this.#free(ends ? `Built the ${called(o)}` : `Worked on the ${called(o)}`)
      return true
    }
    if (a.kind === 'apart') {
      const o = s.built.find(o => o.id === a.id)
      if (o) {
        const at = o.what === 'garden bed' ? this.#beds().indexOf(o) : -1
        if (at >= 0) s.rows = s.rows.filter((_, i) => Math.floor(i / 3) !== at)
        stoodThere(s, o, this.#now)
        const dry = grows('order') && (o.what === 'cover' || o.what === 'roof') ? s.heaps.filter(h => !h.in && roofOver(s.built, h, 0)) : [], lay = grows('order') ? s.items.filter(i => !i.on && i.id !== s.holding && roofOver(s.built, i, 0)) : [], told = this.#apart?.id === o.id ? this.#apart.gives : undefined
        s.built = s.built.filter(p => p !== o)
        this.#bare(dry, lay); this.#apart = undefined
        if (s.holding === o.id) s.holding = null
        if (!o.site) b.grown?.ties?.ended(o.id); else if (!s.built.some(p => p.site === o.site)) b.grown?.ties?.ended(o.site)
        if (told) for (const [k, n] of Object.entries(told)) this.#lay(k, n)
        else for (const m of Object.values(o.mix)) for (const [k, many] of Object.entries(partsOf(m))) { const n = back(o, many); if (n && k !== 'clay') this.#lay(k, n) }
      }
      this.#free(o ? `Took the ${called(o)} apart` : '')
      return true
    }
    if (a.kind !== 'try') return false
    const t = a.then
    if (t.tree) { this.#felling.end(a); return true }
    if (t.earth) { this.digging ? this.digging.end(a) : this.#free(''); return true }
    const asked = t.ask && this.#asked(a.act, t.ask)
    const over: Have = {}
    for (const [k, n] of Object.entries(t.good ?? {})) if (n > 0) { const lies = this.give(k, n); if (lies) over[k] = lies; if (k.startsWith('~')) b.enjoy(k, b.grown?.drives ? JOY.made : 15) }
    if (Object.keys(over).length) s.news = [...s.news, `Your paws are full. ${big(lie(over))} beside you.`].slice(-6)
    if (t.own) { this.own.born(t.own); this.woodstack?.stands(t.own); this.pegs?.stands(t.own); if (t.own.store || isPegs(t.own)) this.spots?.stacked(t.own); const is = s.built.find(p => p.id === t.own!.id); if (is && is.left <= 0) b.grown?.ties?.made(s, is, this.#now) }
    if (t.fire) {
      const now = this.#now, f = s.fires.find(o => o.id === t.fire!.id), long = b.grown?.by('stone', p => p.longer(t.fire!)) ?? 1, until = Math.min(now + MOST_WOOD * long * HOUR, Math.max(now, f?.until ?? 0) + t.fire.hours * long * HOUR), coal = Math.min(COAL.most, (f?.coal ?? 0) + (t.fire.hours > COAL.from ? COAL.each : 0))
      s.fires = f ? s.fires.map(o => (o === f ? { ...o, until, coal } : o)) : [...s.fires, { id: `f${++s.made}`, x: t.fire.x, z: t.fire.z, until, coal }].filter((o, _, all) => all.length <= ROOM.fires || o.until > now || all.filter(p => p.until > o.until).length < ROOM.fires) // cold ash goes, never a fire that burns
      this.#fires.danger(t.fire)
    }
    if (t.dish) {
      s.pot = { ...t.dish, at: this.#now }
      if (canKeep(t.dish.key) && !s.recipes.some(r => r.key === t.dish!.key)) { if (s.recipes.length >= MOST_DISHES) { const least = s.recipes.reduce((a, b) => (b.times < a.times ? b : a)); s.recipes = s.recipes.filter(r => r !== least) } s.recipes = [...s.recipes, { key: t.dish.key, name: t.dish.name, times: 0 }]; b.touch(2) }
      s.recipes = s.recipes.map(r => (r.key === t.dish!.key ? { ...r, times: r.times + 1 } : r)); b.proud(12)
    }
    if (t.row !== undefined) { s.rows = s.rows.map((r, i) => (i === Number(t.key) ? { planted: this.#now, grown: 0, wet: 0.3, old: 0, size: this.#skill('gardening'), ...(t.row && { what: t.row }) } : r)); b.proud(20) }
    if (t.hurt) { s.body.hurt = Math.min(1, s.body.hurt + t.hurt); b.changed('Got a small wound') }
    if (t.good || t.fire) b.proud(3)
    if (t.skill) this.#practised(t.skill, '', t.much ?? 0.045)
    this.#free(asked ?? t.event)
    return true
  }
  #free(event: string) { this.#s.activity = { kind: 'idle' }; this.#b.changed(event || undefined) }

  /** What goes on by itself while his paws are elsewhere: his things get older, and his trap catches. */
  traps() {
    this.own.age()
    this.play.tick()
    this.digging?.tick()
    this.#felling.tick()
    this.stores.tick()
    this.#fishing.tick()
  }

  // ---- in words

  /** What he sees when he looks closely at a material, a heap or something that he built. far: from so many metres he also sees a thing of his that keeps his goods. Only for a real look: with it a short name such as "rack" would count as the whole one. */
  look(name: string, far = 0): { text: string; at: Pt } | undefined {
    if (deadWords(name) === 'dead') return this.firewood.look()
    const holds = this.#inPaws(name), own = this.own.look(name) ?? (holds || this.#thing(name) ? undefined : this.play.look(name) ?? this.#b.grown?.by('stone', p => p.look(name)) ?? this.#b.grown?.by('boat', p => p.look(name)) ?? this.#b.grown?.by('bees', p => p.look(name)) ?? this.#b.grown?.by('plant', p => p.look(name)))
    if (own) { // what lies on his tray he sees too
      const b = grows('sense') ? this.#thing(name) : undefined, on = b && isOwn(b) ? this.stores.sees(b) : ''
      return on && !/^ Nothing /.test(on) ? { ...own, text: own.text + on } : own
    }
    if (AT_ASH.test(name.trim().toLowerCase()) && !this.#thing(name)) { // the fire that burns, and else the ash that is the least old
      const s = this.#s, f = s.fires.filter(f => this.#near(f) < 9).sort((a, b) => b.until - a.until)[0]
      if (f && grows('sense') && f.until > this.#now) return { at: [f.x, f.z], text: `The fire burns${f.until - this.#now < HOUR ? ', but it is low' : ''}.${this.#near(f) < BESIDE ? '' : whereItIs(s, [f.x, f.z])}` }
      if (f && f.until <= this.#now) return { at: [f.x, f.z], text: `The fire is out. ${ashSays(f, this.#now)}` }
    }
    const s = this.#s, near_ = holds ?? this.#thing(name), b = near_ ?? (grows('sense') && far ? this.#thing(name, b => b.what !== 'fish trap' && roomIn(b) > 0, far) : undefined), means = (isLandmark(name) && placeCalled(s, name)) || /\bbush/i.test(name) || BUILT.test(name) ? undefined : stuffIn(name), what = means && (s.carry[means] ? means : parse(this.#exact(name))?.what ?? means) // the bushes are a place, and not the berries
    if (b && b.what !== 'mailbox') this.#b.grown?.ties?.sees(s, this.#now, b)
    if (b && isPegs(b)) return { at: [b.x, b.z], text: `${lookWords(b)}${this.stores.sees(b)}${near_ ? '' : whereItIs(s, [b.x, b.z])}` }
    if (b && b.what !== 'mailbox') return { at: holds ? [s.x, s.z] : [b.x, b.z], text: `${holds && isMat(b) ? `${big(an(called(b)))}. You hold it${rolls(b) ? ', rolled up' : ' in your arms'}.` : b.left > 0 ? `It is ${farOf(b)}.${b.what === 'bed of leaves' ? THIN : ''}${grows('sense') && !isOwn(b) ? ` ${wants(b.what as FormName, this.have(), b)}` : ''}` : b.what === 'bed of leaves' ? `${big(an(called(b)))}. It is thick and soft.` : `${big(an(called(b)))}${Object.keys(b.mix).length ? ` of ${list([...new Set(Object.values(b.mix).map(m => m.of))])}` : ''}.`}${b.wear > 0.5 ? ' The weather has torn large holes in it.' : b.wear > 0.2 ? ' The weather has worn it.' : ''}${letsIn(b) ? ' The rain comes in there.' : ''}${this.#leak(b)}${b.words ? ` It says "${b.words}".` : ''}${b.what === 'fish trap' && b.left <= 0 ? this.#fishing.caught(b) : this.stores.sees(b)}${(b.what === 'garden bed' && b.left <= 0 && this.#b.grown?.by('farm', f => f.look(b))) || ''}${near_ ? '' : whereItIs(s, [b.x, b.z])}` }
    const cloth = this.clothes.look(name)
    if (cloth) return { at: [s.x, s.z], text: cloth }
    const stands = what ? this.stores.stands(what, name) : undefined
    if (stands) return stands
    const at = what && (this.have()[what] ? [s.x, s.z] as Pt : this.#sources(what)[0]?.at)
    if (!what || !at) return
    if (what.startsWith('~')) return { at, text: `${big(an(stuff(what).one))}. ${lookOf(stuff(what) as Kind)}${!this.have()[what] && this.#sources(what)[0]?.lie === 'wash' ? washed(stuff(what) as Kind) : ''}${stuff(what).food ? this.#lived(what) : ''}` }
    const m = stuff(what), wet = Math.max(0, ...this.#batches(what).map(b => b.wet)), like = [m.long && (m.long > 0.8 ? 'long' : ''), m.stiff && (m.stiff > 0.7 ? 'stiff' : ''), m.bend && 'easy to bend', m.sticky && 'sticky', m.sharp && 'sharp', m.hard && 'hard', m.soft && m.soft > 0.5 && 'soft', m.flat && m.flat > 0.6 && 'flat', m.heavy && m.heavy > 0.8 && 'heavy', m.leafy && m.leafy > 0.5 && (m.tight ?? 0) > 0.5 && (grows('sense') ? 'smooth and close, and rain does not come through it' : 'smooth, and water runs off it'), m.tinder && m.tinder > 0.5 && (wet > 0.4 ? 'fine' : 'dry and fine')].filter(Boolean) as string[]
    return { at, text: `${big(m.one.startsWith('fish') ? 'a fish' : an(m.one))}. ${like.length ? `It is ${list(like)}.` : m.food ? NOSE[what] ?? 'It smells like food.' : 'You turn it round in your paws.'}${wet > 0.4 ? ' It is wet now.' : grows('sense') && wet <= DRY && fuelIn(what) > 0 && !m.food && !like.includes('dry and fine') ? ' It is dry.' : ''}${m.food ? this.#lived(what) : ''}${this.#took_(what)}` }
  }
  /** Only with "knack": how much of it is here, and how much his last ones took. He counted it himself, and what he never made says nothing. */
  #took_(what: string): string {
    const all = grows('knack') ? this.#s.ways.filter(w => w.took?.[what]).sort((a, b) => b.at - a.at).filter((w, i, l) => l.findIndex(o => o.key === w.key) === i).slice(0, 2) : [], n = this.have()[what]
    return all.length ? `${n ? ` ${big(some(n, what))} ${n > 1 ? 'are' : 'is'} here.` : ''} ${all.map(w => `The last ${LOOKS[w.key as FormName] ?? w.key} that you made took ${w.took![what]}.`).join(' ')}` : ''
  }
  /** Is some of it here that is dry enough for a flame? */
  dry(k: string): boolean { return this.#batches(k).some(b => b.wet <= WET) }
  /** What he knows of a food because he ate it. */
  #lived(what: string) { const k = this.#s.known; return k[`ill ${what}`] ? ` You have eaten this before, and you were ${k[`well ${what}`] ? 'well after it, and one time ill' : 'ill after it'}.` : k[`well ${what}`] ? ` You have eaten this before, and you were well after it.${stuff(what).food! < 5 ? ' It hardly filled you.' : stuff(what).food! >= 12 ? ' It filled you well.' : ''}` : k[`ate ${what}`] ? ' You have eaten this before.' : '' }
  /** Food that he has here or sees close to him, and that he ate before. */
  #eaten(): string[] {
    const s = this.#s, here = Object.keys(STUFF).filter(k => stuff(k).food && (s.known[`ill ${k}`] || s.known[`well ${k}`]) && (this.have()[k] || (MATERIALS.includes(k as Material) && !!this.source(k, 8)))), ill = here.filter(k => s.known[`ill ${k}`]), well = here.filter(k => !ill.includes(k))
    // What fed him best, of all that he has eaten and was well after. What he cooked in a pot can fill him more, and nothing says how much.
    const ate = Object.keys(STUFF).filter(k => stuff(k).food && (grows('sense') ? s.known[`well ${k}`] || s.known[`ill ${k}`] : s.known[`well ${k}`] && !s.known[`ill ${k}`])).sort((a, b) => stuff(b).food! - stuff(a).food!), best = here.length && !this.#b.grown?.feels?.fed && !s.recipes.length && ate.length > 1 && stuff(ate[0]!).food! > stuff(ate[1]!).food! && ate[0]
    if (grows('sense')) { // one time ill says only that it was raw, and what filled him the most stays true
      const raw = ill.filter(k => STUFF[`cooked ${k}`] && stuff(`cooked ${k}`).risk! < stuff(k).risk!), rest = ill.filter(k => !raw.includes(k)), nameOf = (k: string) => plainOf(k).replace(/^(handfuls|bunches) of /, '')
      return [best && `Of all that you have eaten, ${nameOf(best)} filled you the most.`, well.length && `You have eaten ${list(well.map(plainOf))} before, and you were well after it.`,
        ...raw.map(k => `Raw ${nameOf(k)} made you ill one time${s.known[`well ${k}`] ? ', and not each time' : ''}.${s.known[`well cooked ${k}`] ? ` After ${nameOf(k)} from the fire you were well.` : ''}`), rest.length && `You were ill one time after you ate ${list(rest.map(plainOf))}.`].filter(o => typeof o === 'string')
    }
    return [best && `Of all that you have eaten and were well after, ${plainOf(best)} filled you the most.`, well.length && `You have eaten ${list(well.map(plainOf))} before, and you were well after it.`, ill.length && `You were ill one time after you ate ${list(ill.map(plainOf))}.`].filter(o => typeof o === 'string')
  }

  get notices() { return this.#notices.now }
  /** All that he was told has reached him. */
  told() { this.#fishing.told(); this.#notices.told(); this.firewood.told() }

  /** Facts about what he carries, what lies and stands near him, and what he knows of it. */
  /** With "order": it stands on the way to the door of his house. He sees that when he is at home. */
  #byDoor(p: { x: number; z: number }, r: number): string { const h = grows('order') ? doorAt(this.#s.built, p.x, p.z, r) : undefined; return h && this.#near(h) < 9 && local(h, p.x, p.z)[1] > HV ? ', close before the door of your house' : '' }
  /** With "order": he came out of his house, and this stood in his way, so that he went round it. He hears of the same thing one time in some days. undefined: nothing did. */
  wentRound(path: readonly Pt[]): string | undefined {
    const s = this.#s, [from, to] = [path[0], path.at(-1)], h = this.spots && from && homeAt(s.built, ...from)
    if (!h || h.kind !== 'house' || !roofed(h) || !to || homeAt(s.built, ...to)?.id === h.id) return
    const long = pathLength([...path]), round = (is: (b: Built) => boolean) => long - pathLength(findPath(from, to, walkable(s.built.filter(b => !is(b))))) > ROUND
    const low = homesOf(s.built).find(o => o.kind === 'shelter' && doorAt(s.built, o.x, o.z, 0.8) === h && round(b => b.site === o.id)), thing = low ? undefined : s.built.find(b => !b.site && !b.held && doorAt(s.built, b.x, b.z, 0.4)?.id === h.id && round(o => o === b)), id = low?.parts[0]!.id ?? thing?.id
    return id && this.spots!.round(id, this.#now, 3 * DAY) ? `Went round the ${low ? 'shelter' : called(thing!)} to get out of the door` : undefined
  }
  describe(where: (x: number, z: number) => string): string[] {
    const s = this.#s, now = this.#now, out: string[] = [], goods = (g: Goods) => list(Object.entries(g).map(([k, b]) => noted(k, b)))
    if (Object.keys(s.carry).length) out.push(`${s.carry.basket ? 'In your paws and your basket' : 'In your paws'}: ${goods(s.carry)}.${this.room - this.load < 0.6 ? ' You cannot carry more.' : ''}`)
    out.push(...this.clothes.wears())
    this.#fishing.inTrap = ''
    const near = this.heaps(), told = near.filter(h => !this.#atAsh(h)).slice(0, 4) // what lies on the ash comes on top of these, and takes no line from his stores
    for (const h of near.filter(h => told.includes(h) || this.#atAsh(h))) { const inn = h.in && s.built.find(b => b.id === h.in); if (inn && isTrap(inn)) this.#fishing.inTrap = inn.id; out.push(inn ? this.stores.tells(inn, h) : vesselOf(h) ? this.stores.tellsOf(h, where(h.x, h.z)) : this.#lying(h, where(h.x, h.z), goods(h.has))) }
    const cold = s.fires.filter(f => this.#near(f) < 9 && now - f.until >= 3 * HOUR).sort((a, b) => this.#near(a) - this.#near(b))
    if (cold.length > 1) out.push(`There is cold ash (${where(cold[0]!.x, cold[0]!.z)}), and in more places round it.${(f => (f ? ` Charcoal lies in the ash (${where(f.x, f.z)}).` : ''))(grows('sense') ? cold.find(f => (f.coal ?? 0) >= 1) : undefined)}`)
    const fires = s.fires.filter(f => this.#near(f) < 9 && !(cold.length > 1 && cold.includes(f))), close = new Set([...fires].sort((a, b) => Number(a.until <= now) - Number(b.until <= now) || this.#near(a) - this.#near(b)).slice(0, TOLD.fires))
    for (const f of fires) if (close.has(f)) out.push(f.until > now ? `The fire burns (${where(f.x, f.z)})${f.until - now < HOUR ? ', but it is low' : ''}.` : now - f.until < 3 * HOUR ? `The fire is out (${where(f.x, f.z)}). The ash is still warm.${coalIn(f)}` : `There is cold ash (${where(f.x, f.z)}).${coalIn(f)}`)
    // In a village only two homes are told part by part: the nearest one, and then one where work is open before one that is whole.
    const homes = homesOf(s.built).filter(h => this.#near(h) < 9), next = Math.min(...homes.map(h => this.#near(h))), open = (h: Home) => (this.#near(h) === next ? -1 : Number(h.parts.every(p => p.left <= 0))), first = new Set([...homes].sort((a, b) => open(a) - open(b) || this.#near(a) - this.#near(b)).slice(0, TOLD.homes))
    for (const h of homes) if (first.has(h)) {
      const say = (p: Built) => `${called(p)} of ${list([...new Set(Object.values(p.mix).filter(m => m.n).map(m => m.of))]) || 'nothing'}${p.left > 0 ? `, ${farOf(p)}` : p.wear > 0.5 ? ', with large holes' : p.wear > 0.2 ? ', worn by the weather' : ''}${letsIn(p) ? ', and the rain comes in there' : ''}`
      const posts = h.parts.filter(p => p.what === 'post' && p.left <= 0), rest = h.parts.filter(p => !posts.includes(p))
      out.push(`${h.kind === 'shelter' ? (isStray(h, s.built) ? (grows('order') ? 'The frame of a shelter' : 'Another shelter') : 'Your shelter') : 'What you build'} (${where(h.x, h.z)}${this.#byDoor(h, 0.8)}): ${[posts.length && `${posts.length} ${posts.length > 1 ? 'posts' : 'post'} at the ${posts.length > 1 ? 'corners' : 'corner'}`, ...rest.map(say)].filter(Boolean).join('; ')}.`)
    }
    out.push(...begun(s, now, 9))
    const things = s.built.filter(b => !b.site && !b.held && distanceTo(b, s.x, s.z) < 7).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z)).slice(0, 7)
    if (things.length) out.push(`What stands here: ${things.map(b => `${isPegs(b) ? `${b.name} ${inWall(b)}` : b.name === b.what || b.what === 'bed of leaves' ? b.name : `${b.what === 'figure' || isOwn(b) ? '' : `${b.what} `}"${b.name}"`}${b.words ? ` with the words "${b.words}"` : ''} (${where(b.x, b.z)}${b.left > 0 ? `, ${farOf(b)}` : ''}${this.#byDoor(b, 0.2)})`).join('; ')}.`)
    const have = this.have(), found = this.#b.grown?.known(have, s.ways) ?? [], fits = s.ways.filter(w => w.of.length && !(found.length && w.of.some(o => o.startsWith('~'))) && this.#enough(w, have) && !(w.key === 'cooked' && !s.fires.some(f => f.until > now && this.#near(f) < 3))).sort((a, b) => b.at - a.at).slice(0, 4)
    for (const w of fits) out.push(`You know a way with what you have here: ${w.name ? `"${w.name}", ` : ''}${this.#what(w.key)} (${this.#from(w)}).`)
    if (found.length) out.push(`What you found out: ${found.join(' ')}`)
    const notices = this.#notices.look(), dead = this.firewood.notice()
    if (notices) out.push(notices)
    if (dead) out.push(dead)
    return [...out, ...this.#felling.tell(where), ...(this.digging?.tell(where) ?? []), ...this.play.tell(where), ...this.#eaten()]
  }
  /** All that he found out, in words. */
  known(): string { return this.#s.ways.map(w => `${w.name ? `"${w.name}": ` : ''}${this.#what(w.key)} (${this.#from(w)})`).join('; ') }
  nameWay(what: string, name: string): string | undefined {
    const s = this.#s, n = what.toLowerCase().replace(/^(the|a|an) /, ''), w = s.ways.findLast(w => w.name?.toLowerCase() === n || w.key === n || this.#what(w.key).replace(/^(a|an) /, '') === n)
    const spot = w ? undefined : this.digging?.spot(what), seen = spot && namePlace({ ...s, x: spot[0], z: spot[1] }, 'here', name)
    if (seen) { s.seen = seen; this.#b.changed(); return `For you this place is "${name}" now.` }
    if (!w) return
    s.ways = s.ways.map(o => (o === w ? { ...o, name } : o)); this.#b.changed()
    return `For you it is "${name}" now.`
  }
}
