/**
 * All that he did on a day as scenes: things that belong together stand together, such as the poles, the posts and the beams of his house. For Wrapped.
 * It reads only what a window may know, and the words come from rules. A new kind of event needs nothing here: it is told in its own words.
 */
import { hogAt } from '../shared/animals.ts'
import { out } from '../shared/beasts.ts'
import { DAY, HOUR, hourOf } from '../shared/clock.ts'
import { cornerOf, HIGH, homeAt, homesOf, HU, HV, outOf, roofed, TOP, type Built } from '../shared/made.ts'
import { indexAt, type Mark, type Moment } from '../shared/past.ts'
import { beingAt } from '../shared/pets.ts'
import { knownPlaces } from '../shared/seen.ts'
import { poseAt, type State } from '../shared/state.ts'
import type { Big, Scene, Step, Tale, Theme, Thing } from '../shared/story.ts'
import { isHis } from '../shared/visible.ts'
import { alike, words } from './alike.ts'
import { called } from './begun.ts'
import type { Kept } from './past.ts'

const FIRST = ', for the first time', round = (n: number) => Math.round(n * 10) / 10
const up = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1), low = (t: string) => t.slice(0, 1).toLowerCase() + t.slice(1)
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`)
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = (n: number) => NUMBERS[n] ?? String(n)
const times = (n: number) => (n === 2 ? 'twice' : `${n} times`)
/** "3 bunches of long grass" to "long grass". */
export const plainFood = (t: string) => t.replace(/^(?:some|a|an|\d+) /, '').replace(/^(?:handfuls?|pieces?|bunch(?:es)?|armfuls?) of /, '').replace(/(, | and )\d+ (?:(?:handfuls?|heads?|bunch(?:es)?|armfuls?) of )?/g, '$1')

/** A cause of stirs.ts for one who looks. */
const ofHim = (t: string) => t.replace(/\byour\b/g, 'his').replace(/\b(with|meet|beside|woke|stung) you\b/g, '$1 him').replace(/\byou were\b/g, 'he was').replace(/^You were\b/, 'He was').replace(/^You\b/, 'He').replace(/\byou\b/g, 'he')

/** The things of a time that he did or that one beside him could see, each once and in order. i: the number of its moment. */
export function* eventsOf(inside: Moment<Kept>[], from: number, to: number): Generator<{ at: number; text: string; i: number }> {
  const seen = new Set<string>()
  for (const [i, m] of inside.entries()) for (const e of m.v.state.events.slice(-12)) {
    const id = `${e.at} ${e.text}`
    if (e.at < from || e.at >= to || seen.has(id)) continue
    seen.add(id)
    yield { at: e.at, text: e.text.replace(/\.$/, ''), i }
  }
}

/** What a scene can be about. weak: such a thing goes with its neighbours. */
type Topic = 'home' | 'fire' | 'animals' | 'voice' | 'made' | 'stuff' | 'self' | 'art' | 'garden' | 'water' | 'sky' | 'bed' | 'life' | 'own' | 'said'
const WEAK = new Set<Topic>(['stuff', 'self'])
const THEMES: Record<Topic, Theme> = { home: 'moss', fire: 'fire', animals: 'dawn', voice: 'night', made: 'leaf', stuff: 'moss', self: 'water', art: 'dawn', garden: 'leaf', water: 'water', sky: 'water', bed: 'night', life: 'night', own: 'leaf', said: 'dawn' }
/** What an event is about, and how good it is to look at. The first one that fits counts. */
const KINDS: [is: RegExp, topic: Topic, k: number][] = [
  [/^(?:Built|Finished) /, 'made', 66], [/^Worked on /, 'made', 40], [/^Mended /, 'made', 40], [/^Tried to make a fire/, 'fire', 32], [/^Made a fire/, 'fire', 48], [/^Put wood on the fire/, 'fire', 10], [/^Cooked /, 'fire', 42],
  [/^Made /, 'made', 50], [/^Changed /, 'made', 24], [/^Lay awake$/, 'bed', 40], [/^Sang /, 'art', 45], [/^Played /, 'art', 45], [/^Drew /, 'art', 50], [/^(?:Wrote|Put a letter) /, 'art', 42], [/^Gave food to |^Put food on the grass for |^Stroked |^Saw that /, 'animals', 46], [/^Milked /, 'animals', 44],
  [/^Saw an? [a-z ]*(?:slope|egg|camp)/, 'own', 34], [/^Saw smoke |^Saw new |^Saw old |^Saw foot|^Saw feathers /, 'own', 34], [/^Saw /, 'animals', 34], [/^(?:Planted|Harvested|Watered|Pulled weeds|Dug a row) ?/, 'garden', 44],
  [/^Caught /, 'water', 44], [/^Went (?:out on|over) the water/, 'water', 52], [/^(?:Gathered|Took|Picked up) (?:\d+ )?fish$/, 'water', 34], [/^(?:Broke|Cut|Peeled) /, 'made', 34], [/^(?:Hung|Dried) /, 'made', 30], [/^Tried something\. |^Tried to /, 'own', 30],
  [/^Gathered /, 'stuff', 16], [/^(?:Laid|Put|Picked|Took) /, 'stuff', 5], [/^Ate /, 'self', 20], [/^Drank /, 'self', 12], [/^Washed/, 'self', 20], [/^Walked /, 'stuff', 0],
]
const FOOD_WITH_FIRE = 1.5 * HOUR
/** What he needs for a house: he fetches it for the work that comes after it. */
const TIMBER = /\b(?:poles?|logs?|boards?|vines?|ropes?|digging stick)$/

type Item = Thing & { topic: Topic; k: number; text: string; s: State; begun: number; key: string; target?: string; food?: string; who?: string[]; first?: true; still?: string; aside?: true } // aside: it stands only in the full list, because it is no scene of its own
type Part = { items: Item[]; topic: Topic }

const ANIMALS = new Set(['dog', 'cat', 'hen', 'pig', 'cow', 'horse', 'hedgehog', 'fox', 'squirrel', 'mouse', 'magpie'])
const BIRDS = new Set(['bird', 'birds', 'tit', 'tits', 'robin', 'robins', 'blackbird', 'sparrow', 'swallow', 'swallows', 'duck', 'ducks'])
/** The animals that a text names, in that order. */
const named = (text: string) => [...new Set(text.toLowerCase().split(/[^a-z]+/).flatMap(w => (ANIMALS.has(w) ? [w] : BIRDS.has(w) ? ['birds'] : [])))]
const POLITE = /\b(?:hello|hi|hey|good|morning|day|evening|night|goodnight|little|young|old|like|want|will|may|can|going|here|there)\b/g
/** What he says to an animal, without the greeting and without its name. */
const beyond = (text: string) => { const t = text.toLowerCase(); return words(t.replace(POLITE, ' ').replace(/[a-z]+/g, w => (ANIMALS.has(w) || BIRDS.has(w) ? ' ' : w))) }
/** Does he say nearly the same to an animal as before? Half of the shorter one is in the other one, or it is a bare greeting. a: the older one. After a bare greeting other words are new. */
const greets = (a: string, b: string) => { const p = beyond(a), q = beyond(b), [few, many] = p.size < q.size ? [p, q] : [q, p]; return !q.size || (!!p.size && 2 * [...few].filter(w => many.has(w)).length >= few.size) }
/** How high they are, in metres. */
const SIZE: Record<string, number> = { dog: 0.6, cat: 0.35, hen: 0.4, pig: 0.7, cow: 1.3, horse: 1.6, hedgehog: 0.2, fox: 0.45, squirrel: 0.25, mouse: 0.1, magpie: 0.25, birds: 0.15 }
/** Where the first of these animals is that is near him, and how high it is: for the camera. */
const seen = (who: string[], v: Kept, t: number, me: { x: number; z: number }): Pick<Thing['shot'], 'see' | 'size'> => { for (const w of who) { const see = whereIs(w, v, t, me); if (see) return { see, size: SIZE[w] ?? 0.3 } } return {} }
/** Where the middle of a part of his home is, so that the camera has the part in the picture on which he works. */
function placeOf(b: Built): Pick<Thing['shot'], 'see' | 'up'> {
  const s = b.side, [u, v] = b.what === 'post' ? cornerOf(s) : b.what === 'wall' ? (s === 'back' ? [0, -HV] : s === 'front' ? [0, HV] : [s === 'left' ? -HU : HU, 0]) : b.what === 'roof' ? [s === 'left' ? -HU / 2 : HU / 2, 0] : b.what === 'door' || b.what === 'steps' ? [0, HV] : [0, 0]
  const [x, z] = outOf(b, u!, v!)
  return { see: [round(x), round(z)], up: b.what === 'beams' ? HIGH : b.what === 'roof' ? round((HIGH + TOP) / 2) : ['floor', 'steps'].includes(b.what) ? 0.1 : 0.8 }
}
/** Where an animal of this kind is at a time, when it is near him. */
function whereIs(kind: string, v: Kept, t: number, me: { x: number; z: number }): [number, number] | undefined {
  const s = v.state, all = [...(v.next?.pets?.all ?? []).filter(b => b.kind === kind).map(b => beingAt(b, t, s)), ...out(s, t).filter(b => b.kind === kind).map(b => b.at)]
  if (kind === 'hedgehog') { const g = hogAt(s.wild.hog, t, s.built); if (g.does !== 'den') all.push(g as never) }
  const near = all.map(p => ({ p, far: Math.hypot(p.x - me.x, p.z - me.z) })).filter(a => a.far < 14).sort((a, b) => a.far - b.far)[0]
  return near && [round(near.p.x), round(near.p.z)]
}
/** A quote that one can read in some seconds: whole sentences as long as there is room, and never other words than his. */
function short(text: string, most = 105): string {
  if (text.length <= most) return text
  const ends = [0, ...[...text.matchAll(/[.!?](?= )/g)].map(m => m.index + 2), text.length + 1], runs = ends.slice(0, -1).flatMap(a => { const b = ends.findLast(e => e > a && e - 1 - a <= most); return b ? [text.slice(a, b - 1)] : [] })
  if (runs[0] && runs[0].length > 24 && text.startsWith(runs[0])) return runs[0]
  return runs.sort((a, b) => b.length - a.length)[0] ?? `${text.slice(0, text.lastIndexOf(' ', most))}...`
}

/** All things of a time: what he did, what one saw beside him, and the weather and the visits that the facts have. */
function itemsOf(list: Moment<Kept>[], marks: Mark[], from: number, to: number, big: Big[]): Item[] {
  const inside = list.filter(m => m.t < to), items: Item[] = [], news = new Set(marks.filter(m => m.text.endsWith(FIRST)).map(m => `${m.at} ${m.text.slice(0, -FIRST.length)}`)), heard = [...new Set(inside.flatMap(m => m.v.state.heard))].filter(t => t >= from && t < to).sort((a, b) => a - b), answered = new Set<number>()
  const put = (at: number, text: string, o: Partial<Item> & Pick<Item, 'topic' | 'k'>, s: State, begun = at, start = at - 6000): Item => {
    const p = poseAt(s, at), it: Item = { at: Math.round(at), line: text, big: `${text}.`, scene: 0, shot: { from: Math.round(Math.max(from, Math.min(start, at - 4000))), at: Math.round(at), x: round(p.x), z: round(p.z) }, text, s, begun: Math.max(from, begun), key: text, ...o }
    items.push(it); return it
  }
  const told: string[] = []
  for (const { at, text, i } of eventsOf(inside, from, to)) {
    const v = inside[i]!.v, s = v.state, a = inside[i - 1]?.v.state.activity, busy = a && 'until' in a && a.kind !== 'rest' && a.kind !== 'sleep' ? a : undefined, begun = busy ? Math.max(busy.start, at - 6 * HOUR) : at, start = busy ? Math.max(busy.start, at - 45_000) : at - 6000
    const said = /^Said: "([^]*)"$/.exec(text)?.[1]
    if (said !== undefined) {
      const voice = heard.findLast(t => t < at && at - t < HOUR / 3), who = named(said), see = voice === undefined ? seen(who, v, at + 2000, poseAt(s, at)) : {}
      if (voice !== undefined) answered.add(voice)
      const it = put(at, text, { topic: voice !== undefined ? 'voice' : who.length ? 'animals' : 'said', k: voice !== undefined ? 46 : 32, ...(who.length && voice === undefined && { who }), key: `said ${who[0] ?? ''}` }, s)
      // He says it while the words are shown: the shot begins a little before.
      it.line = `"${said}"`; it.big = `"${short(said)}"`; it.shot = { ...it.shot, at: Math.round(at + 2000), said: true, ...see }
      // Nearly the same greeting is told once a day.
      if (voice === undefined) { if (told.some(o => who.length ? greets(o, short(said)) : alike(o, said) || alike(said, o))) it.aside = true; else told.push(who.length ? short(said) : said) }
      continue
    }
    const hit = KINDS.find(([is]) => is.test(text)), first = news.has(`${at} ${text}`), it = put(at, text, { topic: hit?.[1] ?? 'own', k: hit?.[2] ?? 34, ...(first && { first }) }, s, begun, start)
    const [verb = '', ...rest] = text.split(' '), of = rest.join(' '), who = it.topic === 'animals' ? named(text) : []
    if (it.topic === 'animals') { it.who = who; Object.assign(it.shot, seen(who, v, at, it.shot)); if (who.length && !it.shot.see && /^Saw (?!that )/.test(text)) it.aside = true } // an animal that is not there any more is no picture
    it.line = text.replace(/^Gathered /, 'Fetched ').replace(/ on the posts$/, '').replace(/^Saw that /, '')
    if (text.startsWith('Saw that ')) it.line = up(it.line)
    if (verb === 'Ate' || verb === 'Cooked') it.food = plainFood(of.replace(/ over the fire$/, ''))
    if (verb === 'Drank') it.food = 'water'
    if (it.topic === 'stuff' || it.topic === 'water') { const [what = '', where] = of.replace(/^(?:down|up) /, '').split(/ (?=(?:in|on) (?:the|a) )/); it.food = plainFood(what); it.key = `${verb} ${it.food.replace(/s$/, '')} ${where ?? ''}`.trim() } else if (it.topic !== 'made') it.key = text.replace(/\d+ /g, '')
    if (it.topic === 'water' && verb === 'Gathered' && s.built.some(b => b.what === 'fish trap' && Math.hypot(b.x - it.shot.x, b.z - it.shot.z) < 4)) it.line = `Took ${of} from the trap`
    // What he built is found by its name and its time, or by the work itself, so the story knows if it is a part of his home.
    const id = a?.kind === 'work' ? a.id : undefined, thing = /^(?:Built|Finished|Worked on) /.test(text) || (verb === 'Mended' && id) ? s.built.find(b => (id ? b.id === id : b.left <= 0 && Math.abs(b.at - at) < 1000 && `the ${called(b)}` === of)) : undefined, home = thing?.site ? homesOf(s.built).find(h => h.id === thing.site) : undefined
    if (thing) { it.target = thing.what; if (home) Object.assign(it.shot, { built: true }, placeOf(thing)); else it.shot.see = [round(thing.x), round(thing.z)] }
    if (home) {
      it.topic = 'home'; if (verb === 'Built') it.k = 74 // a new part of his home is always shown
      const same = home.parts.filter(b => b.what === thing!.what && b.left <= 0), name = `${of.replace(/ on the posts$/, '')} of his ${home.kind}`
      if (verb === 'Built' && thing!.what === 'post') { it.line = same.length > 1 ? `Now ${word(same.length)} posts stand` : 'Put up a post'; it.still = same.length > 1 ? `Now ${word(same.length)} posts of his ${home.kind} stand.` : `The first post of his ${home.kind} stands.` } else it.line = `${verb} ${name}`
    }
    if (it.topic === 'fire') { const f = s.fires.find(f => Math.hypot(f.x - it.shot.x, f.z - it.shot.z) < 4); if (f) it.shot.see = [round(f.x), round(f.z)] }
    it.big = it.still ?? `${isHis(text) && !text.startsWith('Saw that ') ? `He ${low(it.line)}` : it.line}${first ? FIRST : ''}.`
    if (text === 'Lay awake') it.big = ['He lay awake for a while.', ofHim(v.next?.stirs?.why[0] ?? '')].join(' ').trim()
    if (first) { it.line += FIRST; it.k = Math.max(it.k + 12, hit?.[2] === 0 ? 0 : 40) }
    if (it.topic === 'stuff' && verb === 'Walked') it.k = 0
  }
  // The third time that he speaks to the same animal is not as new as the first.
  const spoken = new Map<string, number>()
  for (const it of items) if (it.shot.said && it.who) { const w = it.who[0]!, n = spoken.get(w) ?? 0; spoken.set(w, n + 1); it.k = Math.max(18, it.k - 4 * n) }
  // ---- what is no event: the weather, an animal that came close, and a voice that he did not answer
  const more: Record<string, [topic: Topic, k: number, text: (b: Big) => string]> = {
    rain: ['sky', 30, () => 'It rained, and he was out in it'], snow: ['sky', 42, () => 'It snowed, and he was out in it'], wetsleep: ['sky', 36, () => 'He slept in the rain'], rainbow: ['sky', 52, () => 'A rainbow stood over the land'], hog: ['animals', 33, b => `${up(b.of ?? 'The hedgehog')} came close to him`],
    danger: ['life', 90, b => `He ${b.of}`], back: ['life', 100, () => 'He came back from death'], end: ['life', 100, b => `Here his life ended. He ${b.of}`],
  }
  const at = (t: number) => inside[Math.max(0, indexAt(inside, t))]!.v
  for (const b of big) {
    const m = more[b.key]
    if (!m) continue
    const v = at(b.at), text = m[2](b), it = put(b.at, text, { topic: m[0], k: m[1] }, v.state, b.at, b.from)
    if (b.key === 'rainbow') it.shot.sky = true
    if (b.key === 'hog') { it.who = ['hedgehog']; Object.assign(it.shot, seen(it.who, v, b.at, it.shot)); if (!it.shot.see) it.aside = true }
  }
  heard.forEach((t, i) => { if (!(i && t - heard[i - 1]! < HOUR) && ![...answered].some(a => a >= t && a - t < HOUR)) put(t, 'Somebody spoke to him', { topic: 'voice', k: 40 }, at(t).state, t, t - 2000) })
  items.sort((a, b) => a.at - b.at)
  // ---- what goes with what comes later
  const nap = (a: State['activity']) => a.kind === 'sleep' && a.short !== undefined && a.until - a.start < HOUR // a short sleep in the evening. The day goes on after it
  const bed = inside.find(m => m.v.state.activity.kind === 'sleep' && !nap(m.v.state.activity) && m.t >= from && hourOf(m.t) > 17)?.t
  items.forEach((it, i) => {
    if (it.topic === 'made' && !it.target && TIMBER.test(it.text) || (it.topic === 'stuff' && TIMBER.test(it.text))) { const work = items.slice(i + 1).find(o => o.topic === 'home' && o.target); if (work && work.begun - it.at < 3 * HOUR) { it.topic = 'home'; if (!it.first && it.k) it.k = Math.min(38, it.k + (it.text.startsWith('Gathered ') ? 16 : 0)) } }
    if (it.topic === 'self' && it.food && it.food !== 'water' && items.some(o => o.text.startsWith('Cooked ') && it.at > o.at && it.at - o.at < FOOD_WITH_FIRE)) it.topic = 'fire'
    if (it.topic === 'made' && !it.target && it.text.startsWith('Made ')) it.target = it.text.slice(5)
    if (bed !== undefined && bed - it.at < (it.shot.said ? 0.2 : 0.4) * HOUR && it.at - bed < 0.2 * HOUR && ['self', 'animals', 'stuff', 'said'].includes(it.topic)) { it.topic = 'bed'; if (it.shot.said) it.k = Math.max(it.k, 36) }
  })
  if (items.some(i => i.topic === 'bed')) { const n = items.findIndex(i => i.topic === 'bed'); for (let i = n - 1; i >= 0 && items[i]!.topic === 'self' && items[n]!.at - items[i]!.at < HOUR; i--) items[i]!.topic = 'bed' }
  return items
}

// ---- things that belong together

const MOST = 12, FAR = 1.7 // scenes of a day, and how little two scenes may have to do with each other to be one
const weight = (p: Part) => p.items.reduce((n, i) => n + (WEAK.has(i.topic) ? 0 : i.k), 0)
/** The topic that has the most to look at. */
const topicOf = (items: Item[]): Topic => { const n = new Map<Topic, number>(); for (const i of items) n.set(i.topic, (n.get(i.topic) ?? 0) + i.k * (WEAK.has(i.topic) ? 0.25 : i.shot.said ? 0.6 : 1)); return [...n].sort((a, b) => b[1] - a[1])[0]![0] }
/** How little two parts of a day that follow each other have to do with each other. */
function apart(a: Part, b: Part): number {
  const gap = Math.max(0, b.items[0]!.begun - a.items.at(-1)!.at) / HOUR, long = (b.items.at(-1)!.at - a.items[0]!.begun) / HOUR, same = a.topic === b.topic, special = [a, b].some(p => ['voice', 'life', 'bed'].includes(p.topic))
  const weak = WEAK.has(a.topic) || WEAK.has(b.topic), small = Math.min(weight(a), weight(b))
  const other = same ? 0 : special ? 3 : WEAK.has(a.topic) && WEAK.has(b.topic) ? 0.3 : weak ? 0.7 : a.topic === 'water' && b.topic === 'fire' ? 0.4 : 1 + Math.min(1.5, small / 45)
  return other + gap * (same && a.topic === 'home' ? 0.35 : same ? 0.55 : 0.9) + (same && a.topic === 'home' ? 0 : Math.max(0, long - 5) * 0.25 + Math.max(0, a.items.length + b.items.length - 14) * 0.1)
}
function partsOf(items: Item[]): Part[] {
  const parts: Part[] = items.map(i => ({ items: [i], topic: i.topic }))
  const join = (i: number, n: number) => { const all = parts.slice(i, i + n).flatMap(p => p.items); parts.splice(i, n, { items: all, topic: topicOf(all) }) }
  for (;;) {
    let least = Infinity, at = 0, n = 2
    for (let i = 0; i + 1 < parts.length; i++) {
      const d = apart(parts[i]!, parts[i + 1]!), c = parts[i + 2], b = parts[i + 1]!
      if (d < least) { least = d; at = i; n = 2 }
      // He goes on with his house after some words to the dog or some roots: that is one work.
      if (c && c.topic === parts[i]!.topic && (WEAK.has(b.topic) ? !WEAK.has(c.topic) : c.topic === 'home' && ['animals', 'said', 'made', 'sky'].includes(b.topic))) { const w = 0.5 + 0.4 * apart(parts[i]!, c) + Math.min(1, weight(b) / 160); if (w < least) { least = w; at = i; n = 3 } }
    }
    if (parts.length < 2 || (least > FAR && parts.length <= MOST)) break
    join(at, n)
  }
  // A long work on a house has parts of its own: first the posts, then the beams.
  return parts.flatMap(p => {
    if (p.topic !== 'home') return [p]
    const out: Part[] = []
    let now: Item[] = [], target = ''
    p.items.forEach((it, i) => {
      const next = p.items.slice(i).find(o => o.topic === 'home' && o.target)?.target ?? target
      if (next !== target && now.filter(o => o.k >= 14).length >= 3 && p.items.slice(i).filter(o => o.k >= 14).length >= 3) { out.push({ items: now, topic: 'home' }); now = [] }
      target = next; now.push(it)
    })
    return [...out, { items: now, topic: 'home' }]
  })
}

// ---- what a scene is called

function nameOf(p: Part): string {
  const items = p.items, best = [...items].sort((a, b) => b.k - a.k || a.at - b.at), top = best[0]!, about = items.filter(i => i.topic === p.topic), hour = hourOf(top.at), s = top.s
  const foods = [...new Set(items.flatMap(i => (/^(?:Ate|Cooked) /.test(i.text) ? [i.food!] : [])))].slice(0, 2), eaten = items.some(i => i.text.startsWith('Ate ')), meal = !eaten ? '' : hour < 10.5 ? 'breakfast' : 'food'
  const things = [...new Set(best.filter(i => ['stuff', 'home'].includes(i.topic) && i.food && i.k > 0 && !i.text.startsWith('Put the ')).map(i => i.food!))].slice(0, 3)
  const by = () => {
    const { x, z } = top.shot, home = homesOf(s.built).find(h => h.kind === 'house' && Math.hypot(h.x - x, h.z - z) < 4.5) ?? homeAt(s.built, x, z)
    if (s.fires.some(f => f.until > top.at && Math.hypot(f.x - x, f.z - z) < 4)) return ' by the fire'
    if (home) return home.kind === 'house' ? (roofed(home) ? ' at his house' : home.parts.filter(b => b.what === 'post' && b.left <= 0).length > 1 ? ' by the posts of his house' : '') : ' at his shelter'
    const own = new Set(s.seen.own.map(o => o.name)), near = knownPlaces(s).filter(o => !own.has(o.name) && /^(?:pool|stream|lake|river|pond|great tree|garden bed|old boat)$/.test(o.name)).map(o => ({ o, far: Math.hypot(o.at[0] - x, o.at[1] - z) })).sort((a, b) => a.far - b.far)[0]
    return near && near.far < 7 ? ` by the ${near.o.name}` : ''
  }
  switch (p.topic) {
    case 'home': {
      const home = homesOf(s.built).find(h => h.parts.some(b => b.what === top.target)), kind = home?.kind ?? 'house', posts = about.filter(i => i.target === 'post' && i.text.startsWith('Built ')).length, targets = [...new Set(about.flatMap(i => (i.target && i.text !== `Made ${i.target}` ? [i.line.replace(/^\S+ (?:on )?/, '').replace(FIRST, '').replace(/ of his .+$/, '')] : [])))]
      if (posts) return posts > 1 ? `${up(word(posts))} posts for his ${kind}` : `A post for his ${kind}`
      if (!targets.length) return `${things.length ? up(list(things)) : 'Work'} for his ${kind}`
      if (about.every(i => !i.target || i.text.startsWith('Mended '))) return `Repairs on his ${kind}`
      return targets.length === 1 ? `${up(targets[0]!)} of his ${kind}` : `Work on his ${kind}`
    }
    case 'fire': {
      const made = items.some(i => i.text === 'Made a fire'), fish = items.find(i => i.topic === 'water')
      if (made) return `${fish ? 'Fish, fire' : 'Fire'}${meal ? ` and ${meal}` : foods.length ? ` and ${foods[0]}` : ''}`
      return foods.length ? `${up(foods[0]!)}${meal === 'breakfast' ? ' for breakfast' : ''}` : items.some(i => i.text.startsWith('Tried to make')) ? 'No fire' : 'At the fire'
    }
    case 'animals': {
      const all = about.flatMap(i => i.who ?? []), many = new Map(all.map(w => [w, all.filter(o => o === w).length])), most = Math.max(...many.values()), who = [...many].filter(([, n]) => n * 2 > most).map(([w]) => w), where = by()
      return who.length === 1 ? `With the ${who[0]}${where}` : who.length === 2 ? `The ${who[0]} and the ${who[1]}${where.length < 16 ? where : ''}` : who.length ? `Animals${where || ' near him'}` : top.line
    }
    case 'voice': return 'Somebody spoke to him'
    case 'said': return 'What he said'
    case 'bed': { const ate = foods.filter(f => f !== 'water'); return ate.length ? `${up(ate[0]!)}, and to bed` : 'To bed' }
    case 'garden': return 'In his garden'
    case 'sky': return top.shot.sky ? 'A rainbow' : top.text.startsWith('It snowed') ? 'In the snow' : 'In the rain'
    case 'life': return top.text.startsWith('He came back') ? 'Back from death' : top.text.startsWith('Here') ? 'The end of his life' : 'In danger'
    case 'art': return top.text === 'Sang a song' ? 'A song' : top.text.startsWith('Drew') ? 'A picture' : top.line
    case 'made': return top.text.startsWith('Mended ') ? `${up(top.text.slice(7))}, mended` : /^(?:Broke|Cut|Peeled) /.test(top.text) && !/ (?:off|from) an? /.test(top.text) ? top.line.replace(FIRST, '') : up(top.text.replace(/^\S+ (?:on )?/, ''))
    case 'water': return top.line.endsWith('from the trap') ? 'Fish from the trap' : top.line
    case 'self': case 'stuff': {
      const all = things.length ? things : [...new Set(items.flatMap(i => (i.food ? [i.food] : [])))].slice(0, 3)
      return p.topic === 'self' && eaten && hour < 10.5 && foods.length ? `${up(list(foods))} for breakfast` : all.length ? up(list(all)) : top.line
    }
    default: return top.line.replace(FIRST, '')
  }
}

/** The steps of a scene. Small things that he did again and again are one step with a count. A walk alone is no step. */
function stepsOf(p: Part): Step[] {
  const out: (Step & { key: string; n: number })[] = [], n = new Map<string, number>()
  let tried = false
  for (const i of p.items) {
    if (!i.k) continue
    const again = i.text.startsWith('Tried ') || (i.k <= 32 && ['stuff', 'self'].includes(i.topic)), old = again ? out.find(o => o.key === i.key) : undefined
    if (old) { old.n++; continue }
    const kind = i.key.split(' ')[0]!, many = (n.set(kind, (n.get(kind) ?? 0) + 1), n.get(kind)!)
    let big = i.big
    if (i.text === 'Tried to make a fire') { tried = true; big = 'He tried to make a fire. It did not burn.' }
    if (i.text === 'Made a fire' && tried && !i.first) big = 'Then it burned.'
    out.push({ key: i.key, n: 1, line: i.shot.said ? i.big : i.line, big, shot: i.shot, theme: THEMES[p.topic], k: Math.max(1, i.k - (many > 1 && i.k < 40 ? (i.topic === 'stuff' ? 2 : 6) * (many - 1) : 0)), ...(i.first || i.k >= 60 ? { sure: true as const } : {}), ...(i.text.startsWith('Drew a picture') && { drew: true as const }) })
  }
  return out.map(({ key: _, n, ...s }) => (n > 1 ? { ...s, line: counted(s.line, n), big: `He ${low(counted(s.line, n))}.` } : s))
}
/** "Fetched 3 sticks", so many times, is "Fetched sticks 5 times". */
const counted = (line: string, n: number) => { if (line.startsWith('Tried ')) return line.replace(/(?=\. It did not work$|$)/, ` ${times(n)}`); const [verb = '', ...rest] = line.split(' '), of = rest.join(' '), what = plainFood(of); return `${verb} ${what}${/^1 [a-z ]+$/.test(of) && !/ of |s$|fish$/.test(of) ? 's' : ''} ${times(n)}` }

/** The day, or a part of it, in scenes. big: the good moments of its facts. */
export function scenesOf(list: Moment<Kept>[], marks: Mark[], from: number, to: number, big: Big[]): Tale {
  const items = itemsOf(list, marks, from, to, big), walks = items.filter(i => i.aside || i.text.startsWith('Walked ')), scenes: Scene[] = []
  const parts = partsOf(items.filter(i => !walks.includes(i)))
  // A scene that has its name from what he ate shows him eating, and not only a fire that did not burn.
  for (const p of parts) if (p.topic === 'fire' && !p.items.some(i => /^(?:Made a fire|Cooked )/.test(i.text))) { const ate = p.items.find(i => i.text.startsWith('Ate ')); if (ate) ate.k = Math.max(...p.items.map(i => i.k)) + 1 }
  for (const p of parts) { for (const i of p.items) i.scene = scenes.length; scenes.push({ name: nameOf(p), at: p.items[0]!.at, steps: stepsOf(p) }) }
  // A walk goes with what he did when he was there, and so does what is only in the full list.
  for (const w of walks) { const n = scenes.findLastIndex(s => s.at <= w.at), next = items.find(i => i.at >= w.at && !walks.includes(i)); w.scene = Math.max(0, next && next.at - w.at < HOUR ? next.scene : n) }
  return { scenes, things: items.map(({ at, line, big, scene, shot }) => ({ at, line, big, scene, shot })) }
}
