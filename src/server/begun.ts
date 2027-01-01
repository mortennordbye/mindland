import { fill, form, list, missing, partsOf, plainOf, stuff, takes, type FormName, type Have, type Side, type Stuff } from '../shared/craft.ts'
import { OVER } from '../shared/clothes.ts'
import { distanceTo, homeAt, homesOf, isStray, leaks, local, partOf, roofed, type Built, type Home } from '../shared/made.ts'
import { DAY, dayOf, HOUR } from '../shared/clock.ts'
import { grows } from '../shared/grow.ts'
import { isOwn, partsIn, theOwn } from '../shared/own.ts'
import type { State } from '../shared/state.ts'
import { mayTake } from './reasons.ts'
import { where } from './sights.ts'

/** The beams of his house, as the place where he puts something: "beam", "the front beam", "beams on the posts of pole and rope". */
export const BEAM = /^((on|onto|over|across|round|around|to|from|under|the|my|a|one|both|top|front|back|left|right|end|of) )*beams?\b/i
/** With "sense": this half of the roof is worn, and the rain comes in there. */
export const letsIn = (b: Built) => grows('sense') && b.what === 'roof' && b.left <= 0 && b.wear > 0.2 && leaks(b) > 0.25
/** With "sense": the half of the roof of his house that the weather has worn, when clearly more rain comes in there than through the other one. */
export function leaky(h: Home | undefined): Built | undefined {
  const all = h?.kind === 'house' && grows('sense') ? (['left', 'right'] as const).map(d => partOf(h, 'roof', d)) : [], [bad, good] = all.every(p => p && p.left <= 0) ? [...all as Built[]].sort((a, b) => leaks(b) - leaks(a)) : []
  return bad && good && letsIn(bad) && leaks(bad) - leaks(good) > 0.15 ? bad : undefined
}
/** The same as a sentence, for when he looks at the other half or works there. Empty: there is no such half, or it is the one that he is at. */
export function leakSays(h: Home | undefined, at?: Built): string { const b = leaky(h); return b && b.id !== at?.id ? ` The weather has ${b.wear > 0.5 ? 'torn large holes in' : 'worn'} the ${called(b)}, and the rain comes in there.` : '' }
/** The roof over this spot, where rain comes through: "roof", or the half that is the worn one. */
export function roofAbove(built: Built[], x: number, z: number, own = ''): string { const h = homeAt(built, x, z), b = leaky(h); return b && (local(h!, x, z)[0] < 0 ? 'left' : 'right') === b.side ? called(b).replace(/the roof$/, `${own || 'the'} roof`) : 'roof' }
/** What he sees standing there, in plain words. */
export const LOOKS: Partial<Record<FormName, string>> = { frame: 'row of leaning sticks', cover: 'cover on the sticks', post: 'post', beams: 'beams on the posts', steps: 'steps', roof: 'roof', wall: 'wall', floor: 'floor', door: 'door' }
export const called = (b: Built) => (b.name !== b.what ? b.name : `${b.side && ['wall', 'roof'].includes(b.what) ? `${b.side} ` : ''}${b.what === 'roof' && b.side ? 'half of the roof' : LOOKS[b.what as FormName] ?? b.what}`)
/** How far a work has come. more: hours that are done already, but not counted yet. */
export const farOf = (b: Built, more = 0) => { const k = 1 - (b.left - more) / b.work; return k < 0.2 ? 'only begun' : k < 0.45 ? 'less than half done' : k < 0.6 ? 'half done' : k < 0.85 ? 'more than half done' : 'almost done' }

/** "Your shelter", and "the shelter that you began" as long as it has no whole roof and nobody named it. */
export const homeCalled = (h: Home, kind: string = h.kind) => (h.kind === 'shelter' && !roofed(h) && !(partOf(h, 'cover')?.left === 0) && !h.parts.some(p => p.home) ? 'the shelter that you began' : `your ${kind}`)
/** What he laid or hung there, in words: "the herbs", "the bunch of herbs". */
export const goodsOf = (have: Have) => `the ${list(Object.entries(have).map(([k, n]) => (n === 1 ? stuff(k).one : plainOf(k))))}`
/** Why a thing that is not done keeps nothing: what is not there yet, and which way the things go. until: so long the first words are true. The window shows the legs of a rack first, and then what lies across them. */
const OPEN: Partial<Record<Built['what'], { until?: number; first?: string; is: string; go: string }>> = {
  frame: { is: 'Some of its sticks are not there yet', go: 'slide down' },
  'drying rack': { until: 4 / 7, first: 'There is no stick across it', is: 'Not all the sticks across it are there', go: 'fall through' }, line: { is: 'It is not tied at both ends', go: 'fall down' }, shelf: { is: 'There are open places in it from side to side', go: 'fall through' },
  box: { is: 'It is not closed on all sides', go: 'fall out' }, storehouse: { is: 'Its floor and its sides are not whole', go: 'fall through' }, 'cold pit': { is: 'The lid covers only a part of the hole', go: 'slide off' }, table: { is: 'Its upper side is not whole', go: 'fall through' }, workbench: { is: 'Its upper side is not whole', go: 'fall through' },
}
/** "The drying rack is only half done. There is no stick across it, and the herbs fall through. " Empty for a thing that is done, and for one that keeps nothing. */
export function halfDone(b: Built, have: Have): string {
  const o = b.left > 0 ? OPEN[b.what] : undefined, bare = grows('sense') && b.what === 'drying rack' && (b.mix.legs?.has ?? 0) < form('drying rack').roles.legs!.need - 1e-6 ? 'Some of its sticks are not there yet' : '', far = farOf(b), kinds = Object.keys(have), [go, ...way] = o?.go.split(' ') ?? []
  return o ? `The ${called(b)} is ${/^(half|less)/.test(far) ? 'only ' : ''}${far}. ${bare || (1 - b.left / b.work <= (o.until ?? 0) ? o.first : o.is)}, and ${goodsOf(have)} ${go}${kinds.length > 1 || have[kinds[0]!] !== 1 ? '' : 's'} ${way.join(' ')}. ` : ''
}
/** With "sense": "The roots fall through between the vines and the stick of the flat. " Why nothing stays on a thing of his own that is open between its sticks. Empty for one that is not. */
export function between(b: Built, have: Have): string {
  const h = isOwn(b) ? partsIn(b) : {}, kinds = Object.keys(h), goods = Object.keys(have), open = kinds.some(k => (stuff(k).long ?? 0) >= 0.5 && (stuff(k).stiff ?? 0) > 0.5) && !kinds.some(k => (stuff(k).flat ?? 0) >= 0.7)
  if (!grows('sense') || !open || !['tie', 'weave', 'hang', 'spread'].includes(b.how ?? '') || Object.values(h).reduce((n, m) => n + m, 0) < 2) return ''
  const falls = goodsOf(have), one = goods.length === 1 && have[goods[0]!] === 1
  return `T${falls.slice(1)} ${one ? 'falls' : 'fall'} through between ${goodsOf(h)} of ${theOwn(b.name)}. `
}

const MOST_STOOD = 12, LATELY = 10 * DAY, SAME_SPOT = 1.5 // so many old spots he remembers, for so long, and so near it is the same spot
const LAY = new Set(['fish trap', 'bed of leaves', 'bridge']), WAS = new Set(['garden bed', 'latrine', 'line', 'cold pit'])
type Spot = { what: string; name: string; x: number; z: number }
const here = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) < SAME_SPOT
const alike = (a: Spot, b: Spot) => a.what === b.what && (!['own', 'figure'].includes(a.what) || a.name === b.name)
/** The old spots are among the times that he knows, each with a name such as "gone fish trap/fish trap/12.3/-4.5". So his saved form is the same as before. */
const GONE = /^gone ([^/]*)\/(.*)\/(-?[\d.]+)\/(-?[\d.]+)$/
const oldSpots = (s: State, now: number) => Object.entries(s.known).flatMap(([key, at]) => { const m = GONE.exec(key); return m ? [{ key, at, what: m[1]!, name: m[2]!, x: Number(m[3]), z: Number(m[4]), late: now - at < LATELY }] : [] }).sort((a, b) => a.at - b.at)
/** It is gone now. He remembers where it stood. What he carried stood nowhere, and one part of a home that still stands is no spot of its own. */
export function stoodThere(s: State, b: Built, now: number): void {
  if (b.held || (b.site && s.built.some(o => o.site === b.site && o.id !== b.id))) return
  const old = oldSpots(s, now), stay = old.filter(o => o.late && !(alike(o, b) && here(o, b))).slice(1 - MOST_STOOD)
  for (const o of old) if (!stay.includes(o)) delete s.known[o.key]
  s.known[`gone ${b.what}/${called(b)}/${b.x.toFixed(1)}/${b.z.toFixed(1)}`] = now
}
/** He begins a new one where an old one of its kind was until lately: one fact, with a space before it, and else nothing. */
export function stoodHere(s: State, b: Built, now: number): string {
  const old = oldSpots(s, now).findLast(o => o.late && alike(o, b) && here(o, b))
  return old ? ` ${/^\p{Lu}/u.test(old.name) ? old.name : `Your old ${old.name}`} ${LAY.has(old.what) ? 'lay' : WAS.has(old.what) ? 'was' : 'stood'} just here.` : ''
}

const BESIDE = 3 // metres: what lies beside him
export const AROUND = 6 // metres: what lies beside the work
const LAID = 200 // metres
const MOST = 3, WALK = 60 // so many other works are told, and only those that are not further away
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), isAre = (t: string) => (/s$/.test(t) ? 'are' : 'is')
const poorCover = (b: Built) => (b.mix.cover?.fit ?? 1) < 0.5

/** All that he can say of a work: its name, what it is, and that it is a part of the house. */
export const workWords = (b: Built): string => [called(b), b.what, b.site && 'house'].filter(Boolean).join(' ')
/** What he has with him or beside the work. With "knack" not what he laid there for another thing. */
function haveAt(s: State, b: { x: number; z: number }, work: string): Have {
  const out: Have = {}
  for (const g of [s.carry, ...s.heaps.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < BESIDE || Math.hypot(h.x - b.x, h.z - b.z) < AROUND).filter(h => mayTake(s, h, work)).map(h => h.has)]) for (const [k, o] of Object.entries(g)) out[k] = (out[k] ?? 0) + o.n
  return out
}
/** One part of a work that is still open. takes: what goes into it, in words. fits: what of his own goes into it now, the best first. state: how far that goes. binds: it holds the rest together. */
type Open = { takes: string; fits: string[]; state: 'none' | 'part' | 'enough'; binds: boolean }
/** What still goes into a work, as data, so that nobody has to read it out of the words. far: how much is missing, only for a work that is begun. */
export type Wants = { open: Open[]; far?: string; have: Have }
const POOR = 0.5
/** b: the same work, when it is begun. It counts as his paws do: what goes into one part is not there for the next one, and what goOn() in trying.ts leaves where it is does not count. */
export function wantsOf(what: FormName, have: Have, b?: Pick<Built, 'mix'>): Wants {
  const f = form(what), mix = b?.mix ?? {}, inIt = (k: string): Have => (mix[k] ? partsOf(mix[k]) : {}), open = Object.entries(f.roles).filter(([k, r]) => !r.may && !r.stays && (mix[k]?.has ?? 0) < r.need - 1e-6)
  const roles = Object.fromEntries(open.map(([k, r]) => [k, { ...r, is: (s: Stuff) => { const fit = r.is(s); return r.poor && fit < POOR && !Object.keys(inIt(k)).some(o => stuff(o) === s) ? 0 : fit } }]))
  const now = fill({ ...f, roles }, Object.fromEntries(Object.entries(have).filter(([k]) => { const s = stuff(k); return !s.tool && !s.food && !s.cloth && !s.spun && !OVER[k] })), mix).mix
  return { have, ...(b && open.length && { far: missing(Math.min(...open.map(([k, r]) => (mix[k]?.has ?? 0) / r.need))) }), open: open.map(([k, r]) => {
    const is = now[k] ? partsOf(now[k]) : {}, fits = Object.keys(is).filter(o => is[o]! > (inIt(k)[o] ?? 0)).sort((x, y) => r.is(stuff(y)) - r.is(stuff(x)))
    return { takes: takes(what, k), fits, state: !fits.length ? 'none' : now[k]!.has < r.need - 1e-6 ? 'part' : 'enough', binds: k === 'lace' }
  }) }
}
const WHOLE = 'All that it takes is in it, and only the work is not done.'
/** What of his own goes into it, and which part is not there: "you have poles here, and long grass that binds them, enough for that". here: also "with you". */
function hasFor(w: Wants, here: string): string {
  const not = (all: Open[]) => [...new Set(all.map(o => `no ${o.takes.replace(/^an? /, '').replace(/ or an? /g, ' or ')}`))].join(', and ')
  const of = (state: Open['state']) => w.open.filter(o => o.state === state), enough = of('enough'), part = of('part'), none = not(of('none'))
  if (!enough.length && !part.length) return `you have ${none} ${here}`
  if (!grows('sense')) return none ? `you have ${none} ${here}` : `what you have here is ${part.length ? 'a part of' : 'enough for'} that`
  const said = new Set<string>(), name = (k: string) => (w.have[k] === 1 && !/ of /.test(stuff(k).one) ? `a ${stuff(k).one}` : plainOf(k)), it = w.open.length > 1 ? 'them' : 'it'
  /** Each kind one time. What binds, and is not in the words for it, he hears with what it does. */
  const words = (o: Open, few: boolean): string[] => {
    const kinds = o.fits.filter(k => !said.has(k)), names = list(kinds.map(few ? plainOf : name)); for (const k of kinds) said.add(k)
    return !names ? [] : [`${few ? 'not enough ' : ''}${names}${!o.binds || kinds.every(k => o.takes.includes(plainOf(k))) ? '' : few ? ` to bind ${it}` : ` that ${kinds.length < 2 && !/s$/.test(names.replace(/grass$/, '')) ? 'binds' : 'bind'} ${it}`}`]
  }
  const [first, ...more] = [...enough.flatMap(o => words(o, false)), ...part.flatMap(o => words(o, enough.length > 0))]
  return `you have ${[`${first} ${here}`, ...more].join(', and ')}${part.length ? (enough.length && more.some(m => m.startsWith('not enough')) ? '' : ', a part of that') : none ? '' : ', enough for that'}${none && `, and ${none}`}`
}
/** What still goes into it, and what of that he has. */
export function wants(what: FormName, have: Have, b?: Pick<Built, 'mix'>): string { const w = wantsOf(what, have, b); return w.open.length ? `${w.far ? `${w.far}: ` : 'It takes '}${kindsOf(w)}. ${big(hasFor(w, 'here'))}.` : WHOLE }
const kindsOf = (w: Wants) => [...new Set(w.open.map(o => o.takes))].join(', and ')
/** The same in the words for a thought. near: he is at the work, and else it is only what he carries. */
export function stillTakes(w: Wants, near: boolean): string { const has = hasFor(w, near ? 'here' : 'with you'); return w.open.length ? `It still takes ${kindsOf(w)}${fitsIn(w) ? `. ${big(has)}` : `, and ${has}`}.` : WHOLE }
/** Has he anything that goes into it? */
export const fitsIn = (w: Wants): boolean => w.open.some(o => o.fits.length > 0)

/** What the cover of a shelter still lets through. Empty when it is whole and close. */
export function coverSays(h: Home): string {
  const cover = partOf(h, 'cover')
  return !cover ? `No cover lies on the sticks, and rain and wind come through. A cover takes ${takes('cover', 'cover')}.` : cover.left > 0 ? `The cover on the sticks is ${farOf(cover)}, and rain and wind come in where it is open. It takes ${takes('cover', 'cover')}.` : poorCover(cover) ? `The cover on the sticks is loose, and rain and wind come through it. ${big(takes('cover', 'cover'))} lie closer together than leaves.` : ''
}
// ---- with his drive these are the words. They speak of his own work, that he began it, and they are not the same on each day
const COUNT = ['', 'a post', 'two posts', 'three posts', 'a post at each corner']
/** What stands of a house, in words. */
const hasOf = (posts: number, beams: boolean, roof: number, walls: string[], floor: boolean, door: boolean) => [COUNT[posts]!, beams && 'beams', roof === 2 ? 'a roof' : roof && 'one half of a roof', walls.length === 4 ? 'all its walls' : walls.length && `a ${list(walls)} wall`, floor && 'a floor', door && 'a door'].filter(o => typeof o === 'string' && o) as string[]
/** What a house has and what it does not have. on: how many parts of this kind are only begun. Nobody says that they are not there. */
function hasAndNot(posts: number, beams: boolean, roof: number, walls: string[], floor: boolean, door: boolean, on: (what: FormName) => number, way: number): string {
  const has = hasOf(posts, beams, roof, walls, floor, door)
  const no = [posts + on('post') < 4 && (posts || on('post') ? 'no posts at the other corners' : 'no posts'), !beams && !on('beams') && 'no beams', roof + on('roof') < 2 && (roof || on('roof') ? 'no other half of the roof' : 'no roof'), walls.length + on('wall') < 4 && (walls.length || on('wall') ? 'no other walls' : 'no walls'), !floor && !on('floor') && 'no floor', !door && !on('door') && 'no door'].filter(o => typeof o === 'string')
  const stands = has.length ? (way ? `The house that you began has ${list(has)}.` : `You began a house. It has ${list(has)}.`) : way ? 'No part of the house that you began is whole yet.' : 'You began a house, and no part of it is whole yet.'
  return no.length ? `${stands} It ${way || !has.length ? '' : 'still '}has ${list(no)}.` : stands
}
// ---- with "home": he has one shelter that is whole, and what he began elsewhere is not it
/** Of this house there is nothing but posts that are only begun. */
export const onlyPosts = (h: Home): boolean => h.kind === 'house' && h.parts.every(p => p.what === 'post' && p.left > 0)
const ELSEWHERE = 9, TELLS = 3 // metres: from further away he hears of it only on each third day
function stray(s: State, h: Home, d: number): string {
  const at = where(s, h, d), row = partOf(h, 'frame'), cover = partOf(h, 'cover')
  return `${big(at)}${at.includes(',') ? ',' : ''} stands another row of leaning sticks, ${row && row.left > 0 ? farOf(row) : cover ? 'and its cover is not whole' : 'with no cover on it'}. It is no part of your home.`
}
/** What he began on posts. more: also what a post at each corner would carry. It says what stands, and what comes on it. It speaks of a house, and nobody can take it for his shelter. */
function posts_(h: Home, has: string[], next: string, comes: string, way: number, built: readonly Built[], more: boolean): string {
  const by = homesOf(built as Built[]).some(o => o.kind === 'shelter' && Math.hypot(o.x - h.x, o.z - h.z) < 2 * AROUND), apart = by && !has.some(o => /beams|roof|wall/.test(o)), now = h.parts.find(p => p.left > 0 && p.what !== 'steps')
  // Only a begun post stands there, perhaps from a pole that was meant for his shelter: nobody says that he began a house.
  if (onlyPosts(h)) { const many = h.parts.length > 1, it = `${many ? 'posts' : 'a post'}`; return `${way ? `${by ? 'Outside your shelter' : 'There'} ${many ? 'are' : 'is'} ${it} that you began.` : `You began ${it}${by ? ' outside your shelter' : ''}.`}${by ? ` ${many ? 'They are' : 'It is'} no part of the shelter.` : ''}${more ? ' A post at each corner would carry beams and the roof of a house, high enough to stand under.' : ''}`.trimEnd() }
  const is = way ? `${by ? 'Outside your shelter is' : 'There is'} the house that you began.${apart ? ' It is no part of the shelter.' : ''}` : `You began a house${by ? ' outside your shelter' : ''}${apart ? ', and it is no part of the shelter' : ''}.`
  return `${is} ${has.length ? `It has ${list(has)}.` : now ? `Only ${now.what === 'beams' ? 'the beams' : now.what === 'roof' ? 'a part of the roof' : `a ${now.what}`} of it ${now.what === 'beams' ? 'are' : 'is'} begun.` : ''}${comes}${next && ` ${next}`}`.replace(/ {2,}/g, ' ')
}
const CORNERS: Side[] = ['front left', 'front right', 'back right', 'back left']
/** The parts of a house in their order: one carries the next. */
const ORDER: [FormName, (Side | undefined)[]][] = [['post', CORNERS], ['beams', [undefined]], ['roof', ['left', 'right']], ['wall', ['back', 'left', 'right', 'front']], ['floor', [undefined]], ['door', [undefined]]]
/** The part of this house that comes next. undefined: all of it is whole. */
export const nextOf = (h: Home): FormName | undefined => ORDER.find(([what, sides]) => sides.some(d => partOf(h, what, d)?.left !== 0))?.[0]
/** With "home": what the next post is, and that the wood which lies here can be it. */
function postSays(have: Have): string {
  const is = form('post').roles.post!.is, k = Object.keys(have).filter(k => is(stuff(k)) > 0).sort((a, b) => is(stuff(b)) - is(stuff(a)))[0], one = k && have[k] === 1
  return `A post is a pole or a log that stands upright in the earth.${k ? ` The ${one ? stuff(k).one : plainOf(k)} that you have here ${one ? 'is' : 'are'} long and thick enough to stand like that${one ? '' : ', each as one post'}.` : ' You have no poles or logs here.'}`
}
function shelter(h: Home, have: Have): string | undefined {
  const frame = partOf(h, 'frame'), cover = partOf(h, 'cover')
  if (frame && frame.left > 0) return `Your shelter is not done. The row of leaning sticks is ${farOf(frame)}.${(frame.mix.ridge?.has ?? 0) >= 1 ? ` The ${frame.mix.ridge!.n ? frame.mix.ridge!.of : 'tree'} at the top is there, and ${(frame.mix.lean?.has ?? 0) < 5 ? 'only a few sticks lean on it' : 'sticks lean on it, with open places between them'}.` : ''} ${wants('frame', have, frame)}${cover ? '' : ' No cover lies on the sticks, and rain and wind come through.'}`
  // The world does not keep whether it had one before and it burned, so the words are true for both.
  if (!cover) return `Your shelter is a row of leaning sticks, and rain and wind come through. No cover lies on them. ${wants('cover', have)}`
  if (cover.left > 0) return `Your shelter is not done. The row of leaning sticks stands, and the cover on it is ${farOf(cover)}. Rain and wind come in where it is open. ${wants('cover', have, cover)}`
  if (poorCover(cover)) return `The cover of your shelter is whole, but it is loose, and rain and wind come through it. ${big(takes('cover', 'cover'))} lie closer together than leaves.`
}
/** He has nothing here that goes into the next part, and he laid some of it down somewhere else: he remembers where. With a space before it, or nothing. */
function laid(s: State, h: Home, what: FormName, have: Have): string {
  const f = form(what), open = Object.values(f.roles).filter(r => !r.may && !r.stays), fits = (k: string) => open.some(r => r.is(stuff(k)) > 0), d = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z)
  if (Object.keys(have).some(fits)) return ''
  const heap = s.heaps.filter(o => !o.id.startsWith('w') && !s.built.some(b => b.id === o.in && b.what === 'fish trap') && Object.keys(o.has).some(fits) && Math.hypot(o.x - h.x, o.z - h.z) >= AROUND && d(o) < LAID).sort((a, b) => d(a) - d(b))[0], k = heap && Object.keys(heap.has).find(fits)
  return heap && k ? ` You once laid ${heap.has[k]!.n === 1 ? `a ${stuff(k).one}` : plainOf(k)} down ${where(s, heap, d(heap))}.` : ''
}
/** more: he hears what it could carry too. */
function house(h: Home, have: Have, way: number, s: State, more: boolean): string | undefined {
  const part = (what: FormName, side?: Side) => partOf(h, what, side), whole = (b?: Built) => b?.left === 0, sides = (what: FormName, all: Side[]) => all.filter(d => whole(part(what, d)))
  const posts = CORNERS.filter(d => whole(part('post', d))), beams = whole(part('beams')), roof = sides('roof', ['left', 'right']), walls = sides('wall', ['back', 'left', 'right', 'front']), floor = whole(part('floor')), door = whole(part('door'))
  const next = nextOf(h)
  if (!next) return
  const stands = [
    posts.length === 4 ? 'a post at each corner' : posts.length ? `${posts.length > 1 ? 'posts' : 'a post'} at the ${list(posts)} corner` : '', beams && 'the beams on the posts', roof.length === 2 ? 'the roof' : roof.length ? `the ${roof[0]} half of the roof` : '',
    walls.length === 4 ? 'all the walls' : walls.length ? `the ${list(walls)} wall` : '', floor && 'the floor', door && 'the door'].filter(o => typeof o === 'string' && o) as string[]
  const gone = [posts.length < 4 && (posts.length ? 'posts at the other corners' : 'posts at the corners'), !beams && 'beams', roof.length < 2 && (roof.length ? 'the other half of the roof' : 'a roof'), walls.length < 4 && (walls.length ? 'the other walls' : 'walls'), !floor && 'a floor', !door && 'a door'].filter(o => typeof o === 'string')
  // What is begun goes before what is not. Then one part carries the next.
  const now = h.parts.find(p => p.left > 0 && p.what !== 'steps')
  const comes = roof.length < 2 && walls.length < 4 ? ' Rain and wind come in.' : roof.length < 2 ? ' Rain comes in.' : walls.length < 4 || !door ? ' Wind comes in.' : ''
  const why: Partial<Record<FormName, string>> = { post: 'Each post stands in a hole in the earth.', beams: 'The beams lie across from post to post, and nothing carries a roof without them.', roof: 'The roof lies on the beams.', wall: 'The walls stand between the posts.', floor: '', door: 'The door hangs in the front wall.' }
  if (grows('home')) return `${posts_(h, hasOf(posts.length, beams, roof.length, walls, floor, door), next === 'post' ? 'Beams come on it when a post stands at each corner.' : now ? '' : why[next]!, roof.length ? comes : '', way, s.built, more)} ${now ? `The ${called(now)} ${isAre(called(now))} ${farOf(now)}. ${wants(now.what as FormName, have, now)}` : next === 'post' ? postSays(have) : wants(next, have)}${laid(s, h, now?.what as FormName ?? next, have)}`
  if (grows('drive')) return `${hasAndNot(posts.length, beams, roof.length, walls, floor, door, what => h.parts.filter(p => p.what === what && p.left > 0).length, way)}${comes} ${now ? `The ${called(now)} ${isAre(called(now))} ${farOf(now)}. ${wants(now.what as FormName, have, now)}` : `${why[next]} ${wants(next, have)}`.trim()}`
  return `What you build on posts is not a whole house yet.${stands.length ? ` There ${stands.length > 1 || isAre(stands[0]!.split(' at ')[0]!) === 'are' ? 'are' : 'is'} ${list(stands)}.` : ''} Still missing: ${list(gone as string[])}.${comes} ${now ? `The ${called(now)} is ${farOf(now)}. ${wants(now.what as FormName, have, now)}` : `${why[next]} ${wants(next, have)}`.trim()}`
}

/** The same for this house alone, for one who wants to go on with it. */
export const houseSays = (s: State, h: Home, time: number): string => house(h, haveAt(s, h, `${h.kind} house`), dayOf(time) % 2, s, false) ?? ''

/**
 * What he has begun and not finished, one text for each, the nearest first: what of it stands, what is missing against rain and wind, and what goes into the next part that he does not have there.
 * Facts only, no advice, and no numbers. Nothing begun: an empty list. It changes nothing.
 */
export function begun(state: State, time: number, near = Infinity): string[] {
  const s = state, drive = grows('drive'), way = dayOf(time) % 2, far = (b: { x: number; z: number }) => Math.hypot(b.x - s.x, b.z - s.z)
  // Beside it he hears the same at each look, so the longer words come only in each third hour. The dream has them always.
  const elsewhere = (h: Home) => isStray(h, s.built), seldom = near < Infinity && Math.floor(time / HOUR) % TELLS !== 0, homes = homesOf(s.built).filter(h => far(h) < near && !(elsewhere(h) && (far(h) >= ELSEWHERE ? dayOf(time) % TELLS : seldom))).sort((a, b) => far(a) - far(b)).flatMap(h => (elsewhere(h) ? stray(s, h, far(h)) : h.kind === 'shelter' ? (drive ? shelter(h, haveAt(s, h, `${h.kind} house`))?.replace(/^Your shelter is not done\./, way ? 'The shelter that you began is not done.' : 'You began a shelter, and it is not done.').replace(/^Your shelter is a row/, way ? 'The shelter that you began is a row' : 'You began a shelter. It is a row') : shelter(h, haveAt(s, h, `${h.kind} house`))) : house(h, haveAt(s, h, `${h.kind} house`), way, s, !seldom)) ?? [])
  const rest = s.built.filter(b => !b.site && !b.held && b.what !== 'mailbox' && b.left > 0 && distanceTo(b, s.x, s.z) < (drive ? near : Math.min(near, WALK))).sort((a, b) => far(a) - far(b)).slice(0, MOST)
  return [...homes, ...rest.map(b => (drive ? `${way ? `The ${called(b)} that you began` : `You began the ${called(b)}. It`} is ${farOf(b)}.${far(b) < WALK ? ` ${wants(b.what as FormName, haveAt(s, b, workWords(b)), b)}` : ''}` : `The ${called(b)} is ${farOf(b)}. ${wants(b.what as FormName, haveAt(s, b, workWords(b)), b)}`))]
}
