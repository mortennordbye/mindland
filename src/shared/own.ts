/**
 * An own thing: what he puts together with an idea that this land has no form for. It has the name out of his words, and what it can do follows only from what it is made of.
 * Pure functions, for the world and the windows. Nothing here knows what he dreamed of.
 */
import { list, namesIn, nothing, NOTHING, plainOf, shelterFrame, stuff, stuffIn, toDry, type Action, type Have } from './craft.ts'
import type { Built } from './made.ts'
import { isPegs, pegWords } from './pegs.ts'
import { stackWords } from './stack.ts'

/** The acts that put things together. */
const JOINS: Partial<Record<Action, string>> = { tie: 'tied together', hang: 'tied together so that they hang', weave: 'woven into each other', stack: 'laid one on the other', lean: 'leaned against each other', press: 'pressed together', plant: 'set into the earth', dig: 'set into the earth', spread: 'laid over each other' }
export const joins = (act: Action) => act in JOINS
const UP = new Set<Action | undefined>(['plant', 'dig']), STANDS = new Set<Action | undefined>(['plant', 'dig', 'stack', 'lean'])

// ---- what his words call it

/** How a thing is. None of these is a thing, so it is never the whole name of one. */
const LOOKS = 'flat|small|little|tiny|big|bigger|large|larger|long|short|thin|thick|wide|narrow|round|square|deep|low|high|tall|stiff|strong|firm|sturdy|tight|loose|soft|hard|light|heavy|simple|rough|smooth|sharp|new|old|good|better|nice|pretty|dry|wet|warm|cool|clean|open|closed|curved|straight|second|other|raised|real|proper|own|fine|plain'
const MADE = 'tied|woven|bound|standing|hanging|leaning|lying|laid|pushed|pressed|bent|wrapped', LOOK = new RegExp(`^(${LOOKS}|${MADE})$`)
/** "A flat woven tray": here it says how the tray is. In "a ring woven from grass" the name is over. */
const MADE_SO = new RegExp(`^((?:(?:${LOOKS}|${MADE}) )*)(${MADE}|round) (?!(?:together|tight|tightly|close|up|down|out|with|from|of|in|into|on|onto|to|at|by|over|under|round (?:a|an|the|my|it|them|this|his|its|each)|around|across|against|between|and|or|so|for|that|which|it|them|the|a|an|my|this|his) |(?:together|tight|tightly|close|up|down|out|it|them)$)`)

const VERBS = /^((to|i|we|want|try|trying|will|would|like|let me|and|just|maybe|make|build|create|construct|craft|get|have|form|see|become|becomes|it|is|be|could|can|put together)\s+)+/
const CUT = /\s*\b(for|to|so|that|which|who|with|without|by|on|onto|in|into|inside|at|from|where|made|like|because|since|as|but|than|and|or|when|while|if|under|over|above|around|round|against|between|near|beside|behind|across|along|out|held|tied|woven|bound|standing|hanging|leaning|lying|holding|far|up|down|laid|put|set|pushed|pressed|bent|wrapped)\b.*$/
const NOT_FIRST = /^(what|if|how|why|it|its|them|they|this|these|those|not|no|nothing|anything|everything|more|better|again|up|down|together|tight|close|closed|fill|cover|fix|mend|hold|keep|stop|find|open|shut|test|check|discover|learn|look|know|add|use|do|go|bring|carry|take|move|sit|eat|catch|protect|stay|help|give|turn|lay|join|connect|attach|stand|(holds|keeps|goes|turns|stays|does|gives|has|looks|takes|sits|stands|stops|makes|carries|catches|covers|fills|works|moves|lets|comes|feels)|something|bigger|smaller|longer|shorter|wider|taller|higher|stronger|tighter|thicker|softer|harder|warmer)\b/
/** Words for no certain thing. */
const GENERAL = /^(some|any|every)?things?$|^(something|shape|form|lump|bundle|piece|part|row|line|layer|heap|pile|stack|hole|pit|point|edge|end|tip|handle|grip|side|gap|top|base|bottom|ground|place|spot|space|corner|structure|construction|object|tool|stuff|way|test|knot|bond|link|joint|surface|one|kind|sort|bit|cut|spark|light|heat|warmth|smoke|ash|food|meal|drink|protection|weight|support|prop|windbreak|screen|barrier|shade|wood|tinder|supply|store|patch|area|clearing|circle|ring|half|halves|length|strand|opening)s?$/
const HOME = /\b(shelter|house|home|hut|cabin|den|roof|lean|posts?|beams?|rafters?|gaps?|sleep|sleeping|lie|lying|bed|nest|fire|campfire|flame|spark|burn|burns|bundle)\b/
const WEATHER = /\bwind ?(break|shield|screen)|\b(from|against|off) the (wind|rain|cold|snow)\b|\b(wind|rain|snow|cold) (out|off|away)\b|\bkeep\w* (me |my \w+ )?(dry|warm)\b/
/**
 * What he wants to make, when it is nothing that this land has a form for. sure: his words name a thing. Without it they only say what it is for, and name is empty.
 * undefined: he means something that is known, or a home, a fire or a place to sleep. Then the forms and their answers count.
 */
export function wished(idea: string): { name: string; sure: boolean } | undefined {
  const all = idea.toLowerCase().replace(/[^\p{L}\p{N} ,.;:'’()!?-]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (!all || namesIn(idea).some(o => o.first) || (WEATHER.test(all) && !/\b(umbrella|parasol|hat|cap|cloak|cape|coat|cloth|clothes|shawl|scarf|jacket|shirt|dress|poncho|robe|gloves?|mittens?|socks?|shoes?|boots?|hood|vest|sweater|trousers|pants)\b/.test(all)) || toDry(all) || shelterFrame(all)) return
  const does = /^(it|they|this|that|these) (?!(is|are|be|becomes?|will be|could be|can be)\b)/.test(all) // "it holds more than my paws" names nothing
  const first = all.split(/[,.;:()!?]/)[0]!.trim(), said = first.replace(VERBS, ''), aim = /^to /.test(first) && said === first.slice(3), // "to warm my paws" says what for
    kind = /^(an?|the|my|our|some|one|two|three|its|this) /.exec(said), of_ = (kind ? said.slice(kind[0].length) : said), so = MADE_SO.exec(of_), rest = (so ? so[0] + of_.slice(so[0].length).replace(CUT, '') : of_.replace(CUT, '')).trim(), words = rest ? rest.split(' ') : []
  const of = words.indexOf('of'), head = (of > 0 ? words[of - 1] : words.at(-1)) ?? '', short = of > 0 && words.length > 4 ? words.slice(0, of) : words
  if (!does && !aim && head.length > 2 && short.length <= (kind ? 4 : 3) && (!!so || !NOT_FIRST.test(rest)) && !GENERAL.test(head) && !LOOK.test(head) && !stuffIn(head) && !HOME.test(rest)) return { name: short.join(' ').slice(0, 30).trim(), sure: true }
  return HOME.test(all) ? undefined : { name: '', sure: false }
}

// ---- does it hold

const sum = (h: Have, f: (k: string) => number) => Object.entries(h).reduce((n, [k, m]) => n + m * f(k), 0)
const binds = (k: string) => { const b = stuff(k).bend ?? 0; return b >= 0.6 ? b : 0 }, glues = (k: string) => { const s = stuff(k).sticky ?? 0; return s >= 0.5 ? s : 0 }
const leg = (k: string) => ((stuff(k).long ?? 0) >= 0.5 && (stuff(k).stiff ?? 0) > 0.5 ? 1 : 0), solid = (k: string) => (stuff(k).hard || (stuff(k).heavy ?? 0) >= 0.6 ? 1 : 0), light = (k: string) => (stuff(k).soft || stuff(k).leafy ? 1 : 0)
export const kilosOf = (h: Have) => sum(h, k => stuff(k).kg)
const inside = (k: string) => k === 'basket' || k.endsWith('pot'), DRY = new Set(['nuts', 'seeds']), CRUMBS = new Set(['shavings', 'charcoal', 'berry colour'])
const many = (k: string) => /[^s]s$/.test(plainOf(k)) && !/grass$/.test(plainOf(k)), big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
/** Can these parts stay together after this act? grip: 0 to 1, how tight. why: what he sees when they do not. */
export function holds(act: Action, h: Have): { grip: number } | { why: string } {
  const kinds = Object.keys(h), any = (f: (k: string) => unknown) => kinds.some(f), no = (why = nothing(act, h)) => ({ why }), grip = (n: number) => ({ grip: Math.min(1, Math.max(0.15, n)) })
  const bind = sum(h, binds), glue = sum(h, glues), rest = sum(h, k => (binds(k) || glues(k) ? 0 : stuff(k).kg)), count = sum(h, () => 1), cup = any(inside)
  const slips = kinds.find(k => stuff(k).food && !DRY.has(k)), crumbs = kinds.find(k => CRUMBS.has(k) || DRY.has(k))
  if (slips) return no(`The ${plainOf(slips)} ${many(slips) ? 'slide' : 'slides'} out of it again. ${many(slips) ? 'They are' : 'It is'} smooth, and nothing holds on to ${many(slips) ? 'them' : 'it'}.`)
  if (crumbs && glue < 1 && !cup && !(act === 'weave' && bind >= 4) && !h.bark) return no(`The ${plainOf(crumbs)} ${many(crumbs) ? 'fall' : 'falls'} through between the rest, and ${many(crumbs) ? 'lie' : 'lies'} on the ground.`)
  if (count < 2 && !UP.has(act) && !(bind >= 1 || (act === 'press' && glue))) return no(NOTHING[act])
  const heavy = kinds.find(k => solid(k)) ?? kinds.find(k => leg(k))
  switch (act) {
    case 'tie': case 'hang': {
      const carries = 4 * bind + 1.5 * glue
      if (!bind && !(h.resin! > 0 && count > 1)) return no('Nothing here goes round the rest and holds it. When you let go, it falls apart.')
      if (rest > carries) return no(`It holds for a moment. Then the ${plainOf(heavy ?? kinds[0]!)} ${many(heavy ?? kinds[0]!) ? 'pull' : 'pulls'} it open, because so much weight is in it and so little goes round it.`)
      return grip(rest ? carries / (2 * rest + 1) : 0.8)
    }
    case 'weave': {
      const flex = sum(h, k => (binds(k) ? 1 : 0)), falls = kinds.find(k => stuff(k).hard && !inside(k))
      if (flex < 2) return no('It does not bend round. It breaks at each turn.')
      if (falls && stuff(falls).kg * h[falls]! > 0.5 * flex) return no(`The ${plainOf(falls)} ${many(falls) ? 'fall' : 'falls'} through it. There is not enough round ${many(falls) ? 'them' : 'it'}.`)
      return grip(0.35 + 0.06 * bind)
    }
    case 'stack': {
      const under = sum(h, k => (solid(k) ? stuff(k).kg : 0)), top = sum(h, k => (light(k) && !solid(k) ? stuff(k).kg : 0)), round = sum(h, k => (stuff(k).hard && !stuff(k).flat ? 1 : 0)), wood = sum(h, leg)
      if ((!under && !glue && wood < 4) || (top > under + wood * 0.3 && !glue) || (round > 7 && !glue)) return no(NOTHING.stack)
      return grip(0.4 + 0.2 * glue + (h['flat stone'] || h.log ? 0.2 : 0))
    }
    case 'lean': return sum(h, leg) >= 3 || (sum(h, leg) && any(solid) && sum(h, solid) >= 2) ? grip(0.35 + 0.15 * bind) : no(NOTHING.lean)
    case 'press':
      if (!glue && !cup) return no(NOTHING.press)
      return rest > 3 * glue + (cup ? 4 : 0) ? no('It holds for a moment. Then the parts fall out of it again. There is too little between them that sticks.') : grip(0.4 + 0.15 * glue)
    case 'plant': case 'dig': {
      const loose = kinds.find(k => !leg(k) && !solid(k) && !binds(k) && !glues(k))
      if (!any(leg)) return no(nothing(act, h))
      return loose && !bind && !glue ? no(`The ${plainOf(kinds.find(leg)!)} ${many(kinds.find(leg)!) ? 'stand' : 'stands'} in the earth for a moment. The ${plainOf(loose)} ${many(loose) ? 'slide' : 'slides'} down to the ground, because nothing holds ${many(loose) ? 'them' : 'it'} up there.`) : grip(0.55 + 0.1 * bind)
    }
    case 'spread': return (bind && count > sum(h, k => (binds(k) >= 1 ? 1 : 0))) && any(k => !light(k) || h.vine || h.rope) || (glue && count > 1) ? grip(0.35 + 0.08 * (bind + glue)) : no(NOTHING.spread)
    default: return no(NOTHING[act])
  }
}

// ---- what it is, and what it can do

const NONE: Have = {}
export const partsIn = (b: Built): Have => b.mix.body?.parts ?? NONE
const gripOf = (b: Built) => b.mix.body?.fit ?? 0.5
/** edge: it cuts. far: longer than he is. room: small things stay in it. rings, rattles: what is in it knocks when it moves. over: how much of the rain it keeps off what is under it, 0 to 1. wide: the air holds it a little. high: it goes up over his head. */
export type Does = { kg: number; small: boolean; high: boolean; edge: boolean; far: boolean; room: boolean; floats: boolean; rings: boolean; rattles: boolean; pipes: boolean; over: number; soft: boolean; burns: boolean; wide: boolean; bends: boolean }
export function doesOf(act: Action | undefined, h: Have): Does {
  const kinds = Object.keys(h), kg = kilosOf(h), n = (f: (k: string) => unknown) => sum(h, k => (f(k) ? 1 : 0)), long = n(k => (stuff(k).long ?? 0) >= 0.9), hard = n(k => stuff(k).hard && !stuff(k).tool), flex = n(binds)
  const broad = sum(h, k => (stuff(k).leafy && !stuff(k).food && k !== 'board' ? stuff(k).tight ?? 0 : (stuff(k).flat ?? 0) >= 0.7 && !stuff(k).hard ? 1 : 0)), roof = act !== 'stack' && act !== 'press' && act !== 'weave' && long >= (act === 'lean' || UP.has(act) ? 2 : 4) && broad >= 2.5 && (flex > 0 || act === 'lean')
  const edge = n(k => (stuff(k).sharp ?? 0) >= 0.5) > 0, high = roof || UP.has(act) || (act === 'lean' && long > 0) || (long > 0 && act !== 'stack' && act !== 'weave'), small = !long && !STANDS.has(act) && kg <= 2.6
  return {
    kg, small, high, edge, far: long > 0, room: (act === 'weave' && flex >= 4) || kinds.some(k => inside(k) && k !== 'soft pot') || ((h.bark ?? 0) >= 2 && !!act && ['tie', 'hang', 'press'].includes(act)), floats: sum(h, k => (stuff(k).hard || (stuff(k).sticky && stuff(k).sticky! < 1) || inside(k) && k !== 'basket' ? stuff(k).kg : 0)) < 0.35 * kg,
    rings: hard >= 2 && act !== 'stack' && act !== 'press' && act !== 'weave', rattles: kinds.some(k => DRY.has(k)) && act !== 'press', pipes: !!h.reed && act !== 'weave', over: roof ? Math.min(0.6, broad / 14) : 0,
    soft: sum(h, k => (stuff(k).food ? 0 : stuff(k).soft ?? 0)) >= 2.4 && !hard && !edge && !high && act !== 'lean', burns: sum(h, k => (stuff(k).burns ? stuff(k).kg : 0)) > 0.5 * kg, wide: n(k => stuff(k).leafy && !stuff(k).food && k !== 'board') >= 2 && kg < 2.2 && !hard, bends: flex > 0 && !long && flex >= n(leg),
  }
}
const known = new WeakMap<Have, Map<Action | undefined, Does>>()
export function does(b: Built): Does {
  const h = partsIn(b)
  let by = known.get(h)
  if (!by) known.set(h, by = new Map())
  let d = by.get(b.how)
  if (!d) by.set(b.how, d = doesOf(b.how, h))
  return d
}
export const isOwn = (b: Built) => b.what === 'own'
/** He can take it up and use it: it is in his paws, or it is light and does not stand in the earth. */
export const lifts = (b: Built) => !!b.held || (!UP.has(b.how) && does(b).kg < 6)
/** How much of the rain it takes from a spot. */
export const dryUnder = (b: Built, x: number, z: number) => (isOwn(b) && !b.held && Math.hypot(b.x - x, b.z - z) < 0.8 ? does(b).over * (1 - b.wear) : 0)
/** Nobody walks through a thing that stands. One steps over a small one, and goes in under a high one with a cover. */
export const inTheWay = (b: Built) => !does(b).small && !does(b).over
export const seatHere = (b: Built) => isOwn(b) && does(b).soft
/** How soon the weather takes it: the parts in the middle, and what holds badly goes sooner. It never lasts for ever. */
export const frailOf = (b: Built, of: Record<string, number>) => { const h = partsIn(b), n = sum(h, () => 1) || 1; return Math.max(0.3, sum(h, k => of[k] ?? 0.4) / n) * (1.5 - gripOf(b)) }

// ---- in words

const an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`
/** "The kite", but "Bobo" when he gave it a name of its own. */
export const theOwn = (name: string, first = false) => (/^\p{Lu}/u.test(name) ? name : `${first ? 'The' : 'the'} ${name}`)
const partWords = (h: Have) => list(Object.entries(h).map(([k, n]) => (n === 1 ? an(stuff(k).one) : plainOf(k))))
/** How its parts hold to each other: "tied together". Empty for an act that puts nothing together. */
export const joinWords = (act: Action) => JOINS[act] ?? ''
/** "Sticks, ferns and a vine, tied together." */
export const madeWords = (act: Action, h: Have) => `${big(partWords(h))}, ${sum(h, () => 1) === 1 && !UP.has(act) ? `${act === 'press' ? 'pressed to a form' : 'bent round and knotted'}` : UP.has(act) && Object.keys(h).length > 1 ? 'put together and set into the earth' : JOINS[act]}.`
export const gripWords = (grip: number) => (grip >= 0.7 ? 'It holds tight.' : grip >= 0.4 ? 'It holds, and it moves a little when you touch it.' : 'It only just holds. The parts slip a little each time that you touch it.')
/** The word for it when his own words name nothing. */
export const plainName = (act: Action, h: Have) => { const [k = 'stick'] = Object.entries(h).sort((a, b) => Number(binds(a[0]) >= 1) - Number(binds(b[0]) >= 1) || b[1] * stuff(b[0]).kg - a[1] * stuff(a[0]).kg).map(o => o[0]), of = plainOf(k); return `${act === 'weave' ? 'weave' : act === 'press' ? 'lump' : act === 'stack' || act === 'spread' ? 'heap' : act === 'lean' ? 'cone' : UP.has(act) ? 'mark' : 'bundle'} of ${of}` }
/** What he sees when he looks closely. Only what the eye and the paw can tell. */
export function lookWords(b: Built): string {
  if (b.store) return stackWords(b)
  if (isPegs(b)) return pegWords(b)
  const d = does(b), h = partsIn(b)
  return [
    madeWords(b.how ?? 'tie', h), b.haul === 'sled' ? 'Two smooth poles lie under it, one on each side.' : b.haul && 'It stands on two round slices of wood, and it rolls when you push it.', gripWords(gripOf(b) * (1 - 0.6 * b.wear)), d.edge && 'There is a sharp edge on it.', d.far && 'It is longer than you are.', d.room && 'There is room inside it, and small things stay in it.', d.over > 0 && 'It is wide above, and the ground under it lies in the shade.',
    d.soft && 'It is soft, and it gives way under your paw.', d.kg < 0.8 ? 'It weighs almost nothing.' : d.kg > 7 && 'It is heavy.', b.wear > 0.6 ? 'It is almost in pieces.' : b.wear > 0.25 && 'It is worn, and some of it hangs loose.',
  ].filter(Boolean).join(' ')
}

export type Used = { says: string; wear: number; act: Action }
/** Where he tries it out: is water in reach, a wind, a tree, the sun, and can he lift it. */
export type Round = { water: boolean; wind: boolean; tree: boolean; lifts: boolean; sun: boolean }
const sound = (h: Have, d: Does) => (d.rings ? `The ${Object.keys(h).filter(k => stuff(k).hard).map(plainOf)[0]} knock on each other, and it rings.` : d.rattles ? `The ${plainOf(Object.keys(h).find(k => DRY.has(k))!)} jump about in it, and it rattles.` : '')
/**
 * What comes of it when he tries it out. words: the act, where, and what he wants of it. Only what its parts can do happens, whatever its name is.
 */
export function useOf(b: Built, words: string, r: Round): Used {
  const d = does(b), h = partsIn(b), t = words.toLowerCase(), is = (w: RegExp) => w.test(t), out = (says: string, wear = 0.03, act: Action = 'hang'): Used => ({ says, wear, act }), noise = sound(h, d), wood = Object.keys(h).some(leg)
  if (is(/\b(water|floats?|floating|boat|raft|ship|sails?|sailing|swims?|swimming|sinks?|pool|lake|river|stream)\b/)) return !r.water ? out('There is no water within reach.', 0) : !r.lifts ? out('It does not move from its place, and the water is not under it.', 0) : d.floats ? out('You lay it on the water. It floats. It turns slowly and goes a little way from you, and you pull it back. It is wet now.', 0.06) : out('You lay it on the water. It goes down at once. You feel for it on the ground under the water, and take it out again.', 0.06)
  if (is(/\b(fly|flies|flying|flew|wings?|kite|glides?|glider|throw|thrown|throws|air|sky|jump|parachute|arrow)\b/)) return !r.lifts ? out('You push at it from below. One side goes up a little and falls back. It stays on the ground.', 0.08, 'hit')
    : d.wide ? out(`You throw it up. It turns round in the air and comes down slowly, a few steps away.${r.wind ? ' The wind pushes it to one side.' : ''} It does not stay up.`, 0.1, 'hit') : out(`You throw it up. It comes straight down and hits the ground${d.kg > 1 ? ' hard' : ''}.${noise ? ` ${noise}` : ''} The parts sit looser than before.`, 0.14, 'hit')
  if (is(/\b(blow|whistles?|flute|pipes?|horn|breath)\b/)) return d.pipes ? out('You blow over the ends of the reeds. A low, soft sound comes out.', 0.02, 'press') : out('You blow on it. Only your breath comes out on the other side.', 0.01, 'press')
  if (is(/\b(hit|hits|beat|beats|knock|knocks|drums?|drumming)\b/) && !noise) return out((h.bark ?? 0) >= 2 ? 'You knock on it. A deep, hollow sound comes out of it.' : wood ? 'You knock on it. There is a dull sound of wood, and nothing rings after it.' : 'You knock on it. It gives a short, dull sound.', 0.05, 'hit')
  if (is(/\b(shake|sounds?|noise|music|rings?|rattles?|drums?|bells?|play|sing|sings|knock|beat|loud)\b/)) return out(noise ? `You shake it. ${noise}` : (h.bark ?? 0) >= 2 && !is(/\b(shake|rattles?)\b/) ? 'You beat on it with your paws. A deep, hollow sound comes out of it.' : r.lifts && Object.keys(h).some(k => stuff(k).leafy) ? 'You shake it. It rustles a little, and that is all.' : 'You shake it. No sound comes from it.', 0.05, 'hit')
  if (is(/\b(cuts?|cutting|carve|chop|slice|knife|saw|sharp)\b/)) return d.edge ? out('You pull it over a blade of grass, and the grass falls in two. The edge on it cuts.', 0.03, 'cut') : out('You press it down and pull. There is no edge on it, and it leaves only a dent.', 0.04, 'cut')
  if (is(/\b(digs?|digging|earth|soil|scrape|rake|hoe)\b/)) return wood ? out('Its end goes a little way into the earth. Then the parts bend against each other, and you pull it out again.', 0.1, 'dig') : out('It bends on the earth and does not go in.', 0.08, 'dig')
  if (is(/\b(reach|reaches|hook|branch|branches|high|higher|far)\b/)) return d.far && r.lifts ? out('You hold it up with both paws. Its end goes far over your head, to where your paws do not reach.', 0.03, 'lean') : out('You hold on to it and stretch. You come no higher than before.', 0.02, 'lean')
  if (is(/\b(wear|wears|wearing|head|hat|cap|crown|mask|coat|cloak|cape|shoes?|boots?|necklace|collar|belt|clothes|body|neck|feet|foot|put (it )?on)\b/)) return !r.lifts || (!d.bends && !d.room) ? out('You put it on. It slides off you again.', 0.03) : out(`You put it on. It goes round you, and it moves a little with each step.${d.edge ? ' The edge scratches you.' : d.soft ? ' It is soft on your fur.' : ''} You take it off again.`, 0.04)
  if (is(/\b(sit|sits|sitting|seat|lean on|soft|rest|lie|ride|rides|riding)\b/)) return d.soft ? out('You sit down on it. It gives way under you, and it is soft.', 0.03, 'press') : out(`You sit down on it. ${d.edge || Object.keys(h).some(k => stuff(k).hard) ? 'It is hard, and an edge presses into you.' : 'It cracks under you and is not soft.'} It stays where it is.`, 0.09, 'press')
  if (is(/\b(rain|sun|shade|roof|umbrella|under|dry)\b/)) return d.over ? out('You stand under it. There is less light here, and a part of the sky is gone behind it.', 0, 'lean') : out('You look up. It covers nothing over you.', 0, 'lean')
  if (is(/\b(shadows?|hours?|time|sundial|clock)\b/) && r.sun) return out(d.high ? 'Its shadow lies on the ground, long and thin. It points away from the sun.' : 'Its shadow lies close round it on the ground.', 0, 'lean')
  if (is(/\b(carry|carries|holds?|holding|inside|put .* in|fill|keep|keeps|catch|catches|trap)\b/)) return d.room ? out('You lay a bunch of grass and a small stone in it and lift it. Both stay in it.', 0.03) : out('You lay a small stone in it. The stone falls through to the ground.', 0.02)
  if (is(/\b(moves?|moving|rolls?|rolling|drives?|driving|wheels?|cart|wagon|push|pull|sledge|sled|machine|run|runs|walks?|walking|turns?)\b/)) return b.haul ? out('You push it. It goes a little way over the ground, and it stands still again.', 0.01, 'hit') : r.lifts ? out('You push it over the grass. It goes as far as you push it, and then it lies still.', 0.08, 'hit') : out('You push it. It shakes, and it stays where it is.', 0.08, 'hit')
  if (is(/\b(talks?|talking|speaks?|friend|alive|lives?|answers?|listens?|dance|dances|hug|greets?)\b/)) return out('It does not move, and no sound comes from it. It is as you made it.', 0.01, 'press')
  return out(`You turn it round and try it on all sides. ${noise || 'It does nothing by itself.'}${d.edge ? ' The edge on it is sharp.' : ''}`, 0.03)
}
