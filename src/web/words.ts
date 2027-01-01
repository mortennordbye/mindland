import { clockTime, HOUR } from '../shared/clock.ts'
import { lightHours, type Since } from '../shared/seasons.ts'
import { form, partsOf, share, stuff, type Action, type Form } from '../shared/craft.ts'
import type { Built } from '../shared/made.ts'
import { isHis, visible } from '../shared/visible.ts'
import { COLOURS, PAPER, type Drawing, type State } from '../shared/state.ts'

const DOING = { wash: 'Washing', drink: 'Drinking', water: 'Watering his plants', draw: 'Drawing', write: 'Writing', sing: 'Singing' }
const ACT: Record<Action, string> = { tie: 'Tying something', stack: 'Putting things on each other', lean: 'Leaning something', hit: 'Hitting something', cut: 'Cutting something', dig: 'Digging', weave: 'Weaving something', spread: 'Spreading something out', press: 'Pressing something', rub: 'Rubbing something', burn: 'Busy with fire', hang: 'Hanging something up', dry: 'Drying something', cook: 'Cooking', plant: 'Planting', throw: 'Throwing something', float: 'At the water', roll: 'Rolling something', blow: 'Blowing' }
/** The event of a try is written when it begins, and it tells the end already. So only work that has one end only is told by it. What can fail, and what he makes, stays the act. */
const NOW: Record<string, string> = { Hung: 'Hanging', Cooked: 'Cooking', Dried: 'Drying', Put: 'Putting', Laid: 'Laying', Peeled: 'Peeling', Took: 'Taking', Cut: 'Cutting', Worked: 'Working', Harvested: 'Harvesting', Planted: 'Planting', Scattered: 'Scattering', Threshed: 'Threshing', Crushed: 'Crushing', Carved: 'Carving', Hollowed: 'Hollowing', Tied: 'Tying', Pushed: 'Pushing', Pulled: 'Pulling', Rolled: 'Rolling', Filled: 'Filling', Poured: 'Pouring', Blew: 'Blowing', Lit: 'Lighting', Opened: 'Opening', Closed: 'Closing', Held: 'Holding', Pressed: 'Pressing', Milked: 'Milking', Watered: 'Watering', Baked: 'Baking', Threw: 'Throwing', Mended: 'Mending', Played: 'Playing', Knocked: 'Knocking', Spun: 'Spinning', Broke: 'Breaking', Dug: 'Digging', Let: 'Letting' }
/** Events with more than one end, in words that are the same for each of them. */
const SAME: [end: RegExp, words: string][] = [[/^(?:Made|Tried to make) a fire$/, 'Trying to make a fire'], [/^Caught /, 'Trying to catch fish'], [/^Dug (?:something out|up the nuts)/, 'Digging'], [/^Tasted /, 'Tasting something'], [/^(?:Broke|Worked on) a stone block$/, 'Working on a stone block'], [/^(?:Burned a pot of clay hard|A pot broke in the fire)$/, 'Burning a pot of clay'], [/^(?:Put stones on each other|Built a high tower of stones)/, 'Putting stones on each other'], [/^(?:Built a dam across|Put .+ into) the stream$/, 'Building a dam'], [/^Drove a wedge into a rock|^Split a rock/, 'Working on a rock']]
function trying(act: Action, event: string): string {
  const same = SAME.find(([end]) => end.test(event))?.[1]
  if (same) return same
  const [verb = '', ...rest] = (visible(event) ?? '').split(' '), of = rest.join(' ').replace(/(?:,| and it) .*$/, '')
  return NOW[verb] && of ? `${NOW[verb]} ${verb === 'Threw' ? of.replace(/ (?:into the (?:water|air)|at a tree)$/, '') : of}` : ACT[act]
}
const builds = (s: State, id: string) => { const b = s.built.find(b => b.id === id); return !!b && b.what !== 'mailbox' && form(b.what).skill === 'building' }
/** A thing that he made, by its name. Of a home it is one part: the left wall, or one half of the roof. */
export const named = (b: Built) => (b.site && ['wall', 'roof'].includes(b.what) ? `${b.side} ${b.what === 'roof' ? 'half of the roof' : b.what}` : b.name)
/** What he does, in words. Never how it ends. */
export function doing(s: State, sitting = false): string {
  const a = s.activity, name = (id: string) => { const b = s.built.find(b => b.id === id); return b ? named(b) : 'work' }
  if (s.died) return `Dead, of ${s.died.why}`
  switch (a.kind) {
    case 'walk': return a.about ? 'Walking about' : `Walking to ${a.to}`
    case 'rest': return a.awake ? 'Lying awake' : `Resting ${a.on ? `on the ${name(a.on)} ` : ''}until ${clockTime(a.until)}${a.meanwhile ? `, ${a.meanwhile}` : ''}`
    case 'sleep': return `Asleep${a.on ? ` in the ${name(a.on)}` : ''} until about ${clockTime(a.until)}`
    case 'toilet': return a.on ? 'At the latrine' : 'Behind a tree'
    case 'eat': return `Eating ${a.dish ?? stuff(a.what)?.many ?? a.what}`
    case 'gather': return `Gathering ${stuff(a.what)?.many ?? a.what}`
    case 'try': if (a.then?.tree) return 'Cutting down a tree'
      if (a.then?.earth) return a.then.earth.how === 'lay' ? `Laying ${stuff(a.then.earth.of ?? 'stone')?.many ?? 'stones'}` : a.act === 'press' ? 'Making the ground flat' : 'Digging'
      return a.then?.event.startsWith('Tried out ') ? `Trying out ${a.then.event.slice(10)}` : a.then?.fire && !a.then.event.startsWith('Put ') ? 'Trying to make a fire' : trying(a.act, a.then?.event ?? '')
    case 'work': return `${a.mend ? 'Mending' : builds(s, a.id) ? 'Building' : 'Working on'} the ${name(a.id)}`
    case 'apart': return `Taking the ${name(a.id)} apart`
    case 'idle': return sitting ? 'Sitting on the ground' : 'Standing still'
    default: return DOING[a.kind]
  }
}

/** How far a thing is, in words. k: 0 to 1. */
export const partDone = (k: number) => PART.find(([most]) => k < most)?.[1] ?? 'almost done'

/** The same for the box under his name. While he rests or sleeps it also says how long that still takes for the person who looks, when the world knows it. fast: in a short night no time of theirs is true. */
export function doesFor(s: State, now: number, sitting = false, fast = false): string {
  const a = s.activity, rests = !s.died && !fast && (a.kind === 'rest' || a.kind === 'sleep') && a.until > now
  return `${doing(s, sitting)}${rests ? `, ${left(a.until - now)} your time` : ''}`
}

const PART: [number, string][] = [[0.1, 'only begun'], [0.22, 'still far from done'], [0.29, 'a quarter done'], [0.37, 'a third done'], [0.47, 'almost half done'], [0.55, 'half done'], [0.63, 'a little over half done'], [0.71, 'two thirds done'], [0.85, 'three quarters done'], [0.99, 'almost done']]
const LEAST = 60_000, AFTER = 5000 // AFTER: the world needs a moment to say what comes next
/**
 * How far his work is, and until when he is at it, all from the state. whole: it is a thing that he makes in more than one stretch. Else it is only this act.
 * now and then: how much is done at this moment and at the end of this stretch, 0 to 1. It never says that a thing gets done when the material is not there.
 */
export function progress(s: State, now: number): { whole: boolean; now: number; then: number; until: string; facts: string } | null {
  const a = s.activity
  if (s.died || (a.kind !== 'work' && a.kind !== 'gather' && a.kind !== 'try' && a.kind !== 'apart') || a.until - a.start < LEAST || now > a.until + AFTER) return null
  const until = `Until ${clockTime(a.until)}, ${left(a.until - now)}`, b = a.kind === 'work' && !a.mend ? s.built.find(b => b.id === a.id) : undefined
  const dug = a.kind === 'try' ? a.then.earth ?? a.then.tree : undefined
  if (dug) { const { from, to } = dug, k = from + (to - from) * Math.min(1, Math.max(0, (now - a.start) / (a.until - a.start))); return { whole: true, now: k, then: to, until, facts: to > 0.995 ? a.kind === 'try' && a.then.tree ? 'Then the tree falls' : 'Then it is done' : `Then it is ${partDone(to)}` } }
  if (a.kind !== 'work' || !b?.work || b.what === 'mailbox') return { whole: false, now: Math.min(1, Math.max(0, (now - a.start) / (a.until - a.start))), then: 1, until, facts: '' }
  const rest = (t: number) => Math.max(0, b.left - (Math.max(0, Math.min(t, a.until) - a.start) / HOUR) * a.rate), done = 1 - rest(now) / b.work, then = 1 - rest(a.until) / b.work
  if (rest(a.until) < 0.01) return { whole: true, now: done, then: 1, until, facts: `Then the ${named(b)} ${b.what === 'beams' || b.what === 'steps' ? 'are' : 'is'} done` }
  // When what is in it is not enough for all of it, he stops there. More can lie beside him, so this speaks only of what is in it.
  const { roles } = form(b.what), enough = share({ roles } as Form, b.mix), has = (k: string) => (b.mix[k]?.has ?? 0) / roles[k]!.need
  const k = then > enough - 0.02 ? Object.keys(roles).filter(k => !roles[k]!.may && !roles[k]!.stays && has(k) < 1).sort((x, y) => has(x) - has(y))[0] : undefined
  const m = k ? b.mix[k] : undefined, counts = m && Object.keys(partsOf(m)).length === 1 && m.n === m.has // one kind, and each piece counts as one
  return { whole: true, now: done, then, until, facts: `Then it is ${partDone(then)}${!k ? '' : counts ? `: ${m.n} of ${roles[k]!.need} ${stuff(m.of).many} ${m.n === 1 ? 'is' : 'are'} in it` : ', because more has to go into it'}` }
}

/** What a visitor reads under his own words, until he has heard them. thinks: he has a mind now. late: they wait for a while already. */
export function heard(s: State, thinks: boolean, late = false): string {
  if (s.activity.kind === 'sleep') return thinks ? 'He sleeps. He hears your words when he wakes up.' : 'He sleeps, and he did not wake up.'
  if (!thinks) return `He heard you. ${s.lastThought ? 'He cannot answer, because his mind is off now.' : 'He cannot answer yet, because he has no mind.'}`
  return s.waits ? 'His mind rests now. Your words wait for him.' : late ? 'Your words wait for him.' : 'Your words go to him.'
}
/** An event tells it to him. A visitor reads about him. What somebody said stays as it is. */
export const ofHim = (text: string) => (text.includes('"') ? text : text.replace(/\byour\b/g, 'his').replace(/\byou\b/g, 'him'))
/** The time in the time of the person who looks. */
export function left(ms: number): string { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` }
const LONG = 140
/** While he rests: the last thing that he said aloud or did, and how long ago. Else nothing. then: now is a moment of the past. */
export function lastOf(s: State, now: number, then = false): string {
  if (s.died || !['idle', 'rest', 'sleep'].includes(s.activity.kind)) return ''
  const did = s.events.findLast(e => e.at <= now && !e.text.startsWith('Said:') && visible(e.text)), said = s.said && s.said.at <= now ? s.said : null
  const last = said && said.at >= (did?.at ?? -Infinity) ? said : did
  if (!last) return ''
  const ago = now - last.at, when = ago < 60_000 ? (then ? 'Just then' : 'Just now') : `${left(ago)} ${then ? 'before' : 'ago'}`
  if (last === said) { const t = said.text.replace(/\s+/g, ' ').trim(); return `${when}, he ${said.song ? 'sang' : 'said'}: "${t.length > LONG ? `${t.slice(0, LONG).trimEnd()}...` : t}"` }
  const t = ofHim(visible(last.text)!).replace(/\.$/, '')
  return isHis(t) ? `${when}, he ${t[0]!.toLowerCase()}${t.slice(1)}.` : `${when}: ${t}.`
}
/** What the details say of his mind. thinks: undefined in the past, where nobody knows if it was on. */
export function mindWords(s: State, thinks?: boolean): string {
  if (s.died && !s.lastThought) return ''
  if (!s.lastThought) return thinks ? 'No thought yet.' : `No mind yet.${s.activity.kind === 'sleep' ? '' : ' He moves by chance.'}`
  return `Last thought at ${clockTime(s.lastThought)}.${thinks === false && !s.died ? ' His mind is off now.' : ''}`
}
/** Somebody wrote so often that he must wait. */
export const enough = (seconds: number) => `That is enough for now. Try again in ${seconds <= 60 ? 'a minute' : seconds <= 5400 ? 'some minutes' : 'some hours'}.`

/** The light over one day as a strip of colours. It follows the season: the light is shorter in winter. */
export function lightOf(now: number, life: Since): string {
  const l = lightHours(now, life), at = (hour: number) => `${((hour / 24) * 100).toFixed(1)}%`
  return `linear-gradient(90deg, #1d2748 0 ${at(l.from - 0.8)}, #e08a5c ${at(l.from + 0.4)}, #8fc3ea ${at(l.from + 2.3)} ${at(l.to - 3.1)}, #e98a4c ${at(l.to - 0.7)}, #1d2748 ${at(l.to + 0.7)} 100%)`
}

/** Draws the lines of a picture on paper, up to a number of points. */
export function paint(c: HTMLCanvasElement, d: Drawing | undefined, left = Infinity, bare = false) { // bare: on rock, without paper
  const x = c.getContext('2d')!, k = c.width / PAPER[0]
  if (!bare) x.fillStyle = '#efe6d2', x.fillRect(0, 0, c.width, c.height)
  x.lineCap = x.lineJoin = 'round'
  const shake = d?.hand === undefined ? 0 : (1 - d.hand) * 0.85 * k // a paw that draws often is more sure
  for (const s of d?.strokes ?? []) {
    const n = Math.min(s.points.length / 2, left)
    left -= n
    if (n < 1) break
    x.strokeStyle = COLOURS[s.colour]; x.lineWidth = s.width * k
    x.beginPath(); x.moveTo(s.points[0]! * k, s.points[1]! * k)
    for (let j = 1, far = 0; j < n; j++) {
      const [a, b, c, e] = s.points.slice(j * 2 - 2, j * 2 + 2).map(v => v * k) as [number, number, number, number], parts = shake ? Math.max(1, Math.ceil(Math.hypot(c - a, e - b) / (1.6 * k))) : 1
      for (let i = 1; i <= parts; i++, far++) x.lineTo(a + ((c - a) * i) / parts + shake * Math.sin(far * 1.7 + a) * Math.sin(far * 0.63), b + ((e - b) * i) / parts + shake * Math.sin(far * 1.3 + b) * Math.cos(far * 0.71))
    }
    x.stroke()
  }
}
/** The address of what he saw last. null: there is no such picture. '': nobody looks at it now, so nothing is loaded and what is there stays. */
export const eyesOf = (lastThought: number | null, thinks: boolean, open: boolean): string | null => (!lastThought || !thinks ? null : open ? `eyes.jpg?${lastThought}` : '')
