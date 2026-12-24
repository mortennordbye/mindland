import { fill, form, list, missing, takes, type FormName, type Have, type Side } from '../shared/craft.ts'
import { distanceTo, homesOf, partOf, type Built, type Home } from '../shared/made.ts'
import type { State } from '../shared/state.ts'

/** What he sees standing there, in plain words. */
export const LOOKS: Partial<Record<FormName, string>> = { frame: 'row of leaning sticks', cover: 'cover on the sticks', post: 'post', beams: 'beams on the posts', steps: 'steps', roof: 'roof', wall: 'wall', floor: 'floor', door: 'door' }
export const called = (b: Built) => (b.name !== b.what ? b.name : `${b.side && ['wall', 'roof'].includes(b.what) ? `${b.side} ` : ''}${b.what === 'roof' && b.side ? 'half of the roof' : LOOKS[b.what as FormName] ?? b.what}`)
/** How far a work has come. more: hours that are done already, but not counted yet. */
export const farOf = (b: Built, more = 0) => { const k = 1 - (b.left - more) / b.work; return k < 0.2 ? 'only begun' : k < 0.45 ? 'less than half done' : k < 0.6 ? 'half done' : k < 0.85 ? 'more than half done' : 'almost done' }

const BESIDE = 3, AROUND = 6 // metres: what lies beside him, and beside the work
const MOST = 3, WALK = 60 // so many other works are told, and only those that are not further away
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), isAre = (t: string) => (/s$/.test(t) ? 'are' : 'is')
const poorCover = (b: Built) => (b.mix.cover?.fit ?? 1) < 0.5

/** What he has with him or beside the work. */
function haveAt(s: State, b: { x: number; z: number }): Have {
  const out: Have = {}
  for (const g of [s.carry, ...s.heaps.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < BESIDE || Math.hypot(h.x - b.x, h.z - b.z) < AROUND).map(h => h.has)]) for (const [k, o] of Object.entries(g)) out[k] = (out[k] ?? 0) + o.n
  return out
}
/** What still goes into it, and what of that he does not have. b: the same work, when it is begun. */
export function wants(what: FormName, have: Have, b?: Built): string {
  const f = form(what), mix = b?.mix ?? {}, open = Object.entries(f.roles).filter(([k, r]) => !r.may && !r.stays && (mix[k]?.has ?? 0) < r.need - 1e-6)
  if (!open.length) return 'All that it takes is in it, and only the work is not done.'
  const now = fill(f, have, mix).mix, words = (k: string) => takes(what, k), least = Math.min(...open.map(([k, r]) => (mix[k]?.has ?? 0) / r.need))
  const none = open.filter(([k]) => (now[k]?.has ?? 0) <= (mix[k]?.has ?? 0) + 1e-6), few = open.filter(([k, r]) => !none.some(([n]) => n === k) && now[k]!.has < r.need - 1e-6)
  const kinds = [...new Set(open.map(([k]) => words(k)))].join(', and ')
  return `${b ? `${missing(least)}: ${kinds}.` : `It takes ${kinds}.`}${none.length ? ` You have no ${[...new Set(none.map(([k]) => words(k).replace(/^an? /, '').replace(/ or an? /g, ' or ')))].join(', and no ')} here.` : few.length ? ' What you have here is a part of that.' : ' What you have here is enough for that.'}`
}

/** What the cover of a shelter still lets through. Empty when it is whole and close. */
export function coverSays(h: Home): string {
  const cover = partOf(h, 'cover')
  return !cover ? `Nothing lies on the sticks yet, and rain and wind come through. A cover takes ${takes('cover', 'cover')}.` : cover.left > 0 ? `The cover on the sticks is ${farOf(cover)}, and rain and wind come in where it is open. It takes ${takes('cover', 'cover')}.` : poorCover(cover) ? `The cover on the sticks is loose, and rain and wind come through it. ${big(takes('cover', 'cover'))} lie closer together than leaves.` : ''
}
const CORNERS: Side[] = ['front left', 'front right', 'back right', 'back left']
function shelter(h: Home, have: Have): string | undefined {
  const frame = partOf(h, 'frame'), cover = partOf(h, 'cover')
  if (frame && frame.left > 0) return `Your shelter is not done. The row of leaning sticks is ${farOf(frame)}.${(frame.mix.ridge?.has ?? 0) >= 1 ? ` The ${frame.mix.ridge!.n ? frame.mix.ridge!.of : 'tree'} at the top is there, and ${(frame.mix.lean?.has ?? 0) < 5 ? 'only a few sticks lean on it' : 'sticks lean on it, with open places between them'}.` : ''} ${wants('frame', have, frame)}${cover ? '' : ' Nothing lies on the sticks yet, and rain and wind come through.'}`
  if (!cover) return `Your shelter is not done. The row of leaning sticks stands. Nothing lies on the sticks yet, and rain and wind come through. A cover is missing. ${wants('cover', have)}`
  if (cover.left > 0) return `Your shelter is not done. The row of leaning sticks stands, and the cover on it is ${farOf(cover)}. Rain and wind come in where it is open. ${wants('cover', have, cover)}`
  if (poorCover(cover)) return `The cover of your shelter is whole, but it is loose, and rain and wind come through it. ${big(takes('cover', 'cover'))} lie closer together than leaves.`
}
function house(h: Home, have: Have): string | undefined {
  const part = (what: FormName, side?: Side) => partOf(h, what, side), whole = (b?: Built) => b?.left === 0, sides = (what: FormName, all: Side[]) => all.filter(d => whole(part(what, d)))
  const posts = CORNERS.filter(d => whole(part('post', d))), beams = whole(part('beams')), roof = sides('roof', ['left', 'right']), walls = sides('wall', ['back', 'left', 'right', 'front']), floor = whole(part('floor')), door = whole(part('door'))
  if (posts.length === 4 && beams && roof.length === 2 && walls.length === 4 && floor && door) return
  const stands = [
    posts.length === 4 ? 'a post at each corner' : posts.length ? `${posts.length > 1 ? 'posts' : 'a post'} at the ${list(posts)} corner` : '', beams && 'the beams on the posts', roof.length === 2 ? 'the roof' : roof.length ? `the ${roof[0]} half of the roof` : '',
    walls.length === 4 ? 'all the walls' : walls.length ? `the ${list(walls)} wall` : '', floor && 'the floor', door && 'the door'].filter(o => typeof o === 'string' && o) as string[]
  const gone = [posts.length < 4 && (posts.length ? 'posts at the other corners' : 'posts at the corners'), !beams && 'beams', roof.length < 2 && (roof.length ? 'the other half of the roof' : 'a roof'), walls.length < 4 && (walls.length ? 'the other walls' : 'walls'), !floor && 'a floor', !door && 'a door'].filter(o => typeof o === 'string')
  // What is begun goes before what is not. Then one part carries the next.
  const now = h.parts.find(p => p.left > 0 && p.what !== 'steps'), next: FormName = posts.length < 4 ? 'post' : !beams ? 'beams' : roof.length < 2 ? 'roof' : walls.length < 4 ? 'wall' : !floor ? 'floor' : 'door'
  const comes = roof.length < 2 && walls.length < 4 ? ' Rain and wind come in.' : roof.length < 2 ? ' Rain comes in.' : walls.length < 4 || !door ? ' Wind comes in.' : ''
  const why: Partial<Record<FormName, string>> = { post: 'Each post stands in a hole in the earth.', beams: 'The beams lie across from post to post, and nothing carries a roof without them.', roof: 'The roof lies on the beams.', wall: 'The walls stand between the posts.', floor: '', door: 'The door hangs in the front wall.' }
  return `What you build on posts is not a whole house yet.${stands.length ? ` There ${stands.length > 1 || isAre(stands[0]!.split(' at ')[0]!) === 'are' ? 'are' : 'is'} ${list(stands)}.` : ''} Still missing: ${list(gone as string[])}.${comes} ${now ? `The ${called(now)} is ${farOf(now)}. ${wants(now.what as FormName, have, now)}` : `${why[next]} ${wants(next, have)}`.trim()}`
}

/**
 * What he has begun and not finished, one text for each, the nearest first: what of it stands, what is missing against rain and wind, and what goes into the next part that he does not have there.
 * Facts only, no advice, and no numbers. Nothing begun: an empty list. It changes nothing.
 */
export function begun(state: State, _now: number, near = Infinity): string[] {
  const s = state, far = (b: { x: number; z: number }) => Math.hypot(b.x - s.x, b.z - s.z)
  const homes = homesOf(s.built).filter(h => far(h) < near).sort((a, b) => far(a) - far(b)).flatMap(h => (h.kind === 'shelter' ? shelter(h, haveAt(s, h)) : house(h, haveAt(s, h))) ?? [])
  const rest = s.built.filter(b => !b.site && !b.held && b.what !== 'mailbox' && b.left > 0 && distanceTo(b, s.x, s.z) < Math.min(near, WALK)).sort((a, b) => far(a) - far(b)).slice(0, MOST)
  return [...homes, ...rest.map(b => `The ${called(b)} is ${farOf(b)}. ${wants(b.what as FormName, haveAt(s, b), b)}`)]
}
