/**
 * What he can do at the places with a story: the hidden key, the box, the well, the tracks. Where they are is in src/shared/stories.ts, what they look like in src/shared/olden.ts.
 * Each answer is what he sees and feels at this moment. Nothing says what a thing is for, and no way is the only one: a hard blow opens the box too.
 */
import { grows } from '../shared/grow.ts'
import { DAY, HOUR } from '../shared/clock.ts'
import { stuffIn, stuff, type Action } from '../shared/craft.ts'
import { caveToWorld, waterNear, type Pt } from '../shared/land.ts'
import { drawnAs, FAR, flowerOf, flowersUp, isOld, MOST_FLOWERS, MOST_MARKS, MOST_PICTURES, motifWords, nameOf, oldId, PAINT, partsOfId, plateText, printsAt, smokeAt, sunOf, textOfOld, warmAsh, type Mark, type Olden, type Paint } from '../shared/olden.ts'
import { placeCalled } from '../shared/seen.ts'
import { isLight, sunAt, yearAt } from '../shared/seasons.ts'
import { poseAt, type Item, type State, type Then } from '../shared/state.ts'
import { drawnIn, oldNear, oldOf, squaresNear, storyIn, wideOf, type Old, type OldName, type Story } from '../shared/stories.ts'
import { PIECE, terrain, type Cave } from '../shared/terrain.ts'
import { stepOf } from '../shared/age.ts'
import { NO_STRENGTH, tooWeak } from './death.ts'
import type { Body } from './making.ts'
import { sideOf } from './sights.ts'
import type { Trying } from './trying.ts'

const AGAIN = 24 * DAY // so long until the hollow tree has new nuts
/** His own words for these places. */
const WORDS: Partial<Record<OldName, RegExp>> = {
  'old boat': /\bboat\b/, 'standing stones': /\b(standing|tall|high) stones?\b|\bstone circle\b/, 'old stump': /\bstump\b/, 'old fireplace': /\b(old )?(fire ?place|hearth)\b/, 'hollow tree': /\b(hollow|hole)\b/, 'broken cart': /\b(cart|wagon|wheel)\b/, 'old well': /\b(well|lid|stone lid)\b/,
  'painted rock': /\b(rock|painting|drawings?|picture)\b/, 'wooden chest': /\b(chest|box|lock|lid|keyhole|trunk)\b/, 'marked stone': /\b(marked|flat|cut) stone\b|\bstone\b/, 'stone pile': /\b(pile|cairn|stones)\b/, 'low mound': /\b(mound|earth|hill|ground)\b/, 'small den': /\b(den|hole|burrow)\b/, 'grass hollow': /\b(hollow|feathers?|nest)\b/, 'marked tree': /\b(marked tree|cuts?|marks?)\b/,
}
/** A small thing that is hidden there, before he took it. */
const HID: Partial<Record<OldName, string>> = {
  'old boat': 'Under its seat something small is stuck.', 'standing stones': 'At the foot of the widest stone is a small hole, and something lies in it.', 'old stump': 'Between two of its roots something small is stuck.', 'old fireplace': 'In the ash lies something small and hard.',
  'hollow tree': 'Deep in the hole lies something small and hard.', 'broken cart': 'Something small is bound under its floor.', 'old well': 'Between two stones of the wall something small is stuck.', 'stone pile': 'Between the lowest stones is something pale and flat.',
}
/** What he can take from it as material, and the word that he says for it. */
const GOODS: Partial<Record<OldName, [what: string, many: number, words: RegExp][]>> = {
  'old boat': [['board', 3, /\b(boards?|planks?|wood)\b/], ['rope', 1, /\brope\b/]], 'broken cart': [['pole', 2, /\b(poles?|shafts?)\b/], ['board', 2, /\b(boards?|planks?|wood|floor)\b/], ['rope', 1, /\brope\b/]],
  'hollow tree': [['nuts', 4, /\b(nuts?|food|store)\b/]], 'old fireplace': [['charcoal', 4, /\b(charcoal|coal|ash(es)?)\b/]], 'stone pile': [['flat stone', 3, /\b(flat )?stones?\b/]],
}
const HIDDEN = /\b(something|key|thing|small|pale|dark|hard|hidden|plate|piece|object)\b/
const lower = (t: string) => t[0]!.toLowerCase() + t.slice(1)
const an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`, called = (o: Old) => (o.name === 'standing stones' ? o.name : an(o.name))
const TRAIL = { tracks: /\b(foot ?prints?|foot ?marks?|prints?|tracks?|trail|spoor)\b/, feathers: /\b(feathers?|trail)\b/, marks: /\b(marked trees?|next tree|cuts?|marks?)\b/ } as const
type Told = { action: string; things: string[]; on?: string; where?: string; idea?: string }

/** Where a life already was when these places came: what he built and laid down, where he is, and the land that he knows well. A place that stands there all at once would be a lie. */
export function lived(s: State): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [], add = (x: number, z: number, r: number) => { if (Number.isFinite(x) && Number.isFinite(z)) out.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, r }) }
  add(s.x, s.z, 12)
  for (const b of s.built ?? []) add(b.x, b.z, 5)
  for (const o of [...(s.heaps ?? []), ...(s.fires ?? []), ...(s.items ?? [])]) add(o.x, o.z, 3)
  for (const o of s.seen?.own ?? []) add(...o.at, 5)
  for (const [id, p] of Object.entries(s.seen?.places ?? {})) if (id.endsWith(':cave') || p.name) add(...p.spot, 6)
  const pieces: Record<string, number> = {}
  for (const id of Object.keys(s.seen?.things ?? {})) { const k = id.split(':')[0]!; pieces[k] = (pieces[k] ?? 0) + 1 }
  for (const [k, n] of Object.entries(pieces)) if (n > 5) { const [i, j] = k.split(',').map(Number); add((i! + 0.5) * PIECE, (j! + 0.5) * PIECE, 34) }
  return out
}

export class Stories {
  #b: Body
  #t: Trying
  #last = 0
  constructor(body: Body, tries: Trying) { this.#b = body; this.#t = tries }
  get #s() { return this.#b.state }
  get #now() { return this.#b.now() }
  get #old(): Olden { return this.#s.seen.old ?? { met: {}, did: {} } }
  #keep(more: Partial<Olden>) { const s = this.#s; s.seen = { ...s.seen, old: { ...this.#old, ...more } } }
  #did(o: Old, what: string) { return this.#old.did[`${o.id}/${what}`] }
  #do(o: Old, what: string, n: number) { this.#keep({ did: { ...this.#old.did, [`${o.id}/${what}`]: n } }) }
  #far(at: Pt) { return Math.hypot(at[0] - this.#s.x, at[1] - this.#s.z) }
  #tell(text: string) { const s = this.#s; if (!s.news.includes(text)) s.news = [...s.news, text].slice(-6) }
  /** It takes some time, and then this happened. */
  #work(act: Action, hours: number, event: string, more: Partial<Then> = {}) { const now = this.#now; this.#b.start({ kind: 'try', act, start: now, until: now + Math.max(4000, hours * HOUR), then: { event, ...more } }) }

  // ---- what is near him

  /** The place where he stands, if there is one: near enough to touch it. */
  here(): Old | undefined { const s = this.#s; return oldNear(s.x, s.z, 6).filter(o => this.#far(o.at) < wideOf(o.name) + 1.7).sort((a, b) => this.#far(a.at) - this.#far(b.at))[0] }
  /** A cave with old drawings, or a painted rock: a wall that takes a mark. */
  #wall(): { id: string; at: Pt; n: number; cave?: Cave } | undefined {
    const s = this.#s, o = this.here()
    if (o?.name === 'painted rock') return { id: o.id, at: o.at, n: o.n }
    const c = terrain().cavesNear(s.x, s.z, 4)[0], n = c && drawnIn(c)
    return n !== undefined ? { id: `${Math.floor(c!.x / PIECE)},${Math.floor(c!.z / PIECE)}:cave`, at: caveToWorld(c!, 0, -1.4), n, cave: c! } : undefined
  }
  #items(ok: (i: Item) => boolean, reach = 1.8) { const s = this.#s; return s.items.filter(i => isOld(i.id) && ok(i) && (i.id === s.holding || this.#far([i.x, i.z]) < reach)) }
  #hides(o: Old) { return storyIn(o.of)?.hides.includes(o.id) && !this.#did(o, 'hid') ? HID[o.name] : undefined }
  #left(o: Old) { return (GOODS[o.name] ?? []).filter(([what]) => { const at = this.#did(o, what); return at === undefined || (what === 'nuts' && this.#now - at > AGAIN) }) }
  #small(o: Old): string { const story = storyIn(o.of)!; return story.kind === 'plate' ? oldId('plate', o.of, String(story.hides.indexOf(o.id))) : oldId('key', o.of, story.sign) }

  // ---- what he sees

  /** What is there, from close by. */
  near(o: Old): string {
    const s = this.#s, now = this.#now, left = this.#left(o).map(g => g[0]), has = (w: string) => left.includes(w), story = storyIn(o.of), open = !!this.#did(o, 'open'), own = this.#marksOf(o.id)
    const text = (): string => {
      switch (o.name) {
        case 'old boat': return `The boat lies on its side, half in the sand. Its wood is grey and dry.${has('board') ? ' Some boards of it are loose.' : ' Holes are where the loose boards were.'}${has('rope') ? ' A rope goes from its front into the sand.' : ''}`
        case 'standing stones': { const e = sunAt(now, s).elevation; return `The stones are higher than you, and they stand in a circle. Grey moss is on them. On two sides they stand like a gate.${e > -1 && e < 10 && isLight(now, s) ? ' The low sun stands right in one of the two gates, and its light goes through the whole circle.' : ''}` }
        case 'old stump': return this.#did(o, 'iron') ? 'The stump is grey and soft. A deep crack is in its top, where the iron was.' : `The stump is grey and soft.${(this.#did(o, 'loose') ?? 0) > 0 ? ' The head of an axe is in its top. It moves a little in the crack.' : ' The head of an axe sticks deep in its top, brown with rust. It has no handle.'}`
        case 'old fireplace': return `Black stones lie in a circle, and two flat ones are beside them, as wide as a seat.${warmAsh(o, now, s) ? ' The ash is still warm. Nobody is here. The grass beside one of the flat stones is pressed down.' : ' The ash is cold.'}${has('charcoal') ? ' Pieces of charcoal lie in it.' : ''}`
        case 'hollow tree': return `The tree is so thick that it has a room in it. The hole is as high as your chest.${has('nuts') ? ' Nuts lie in it on dry leaves, in a small heap.' : ' Dry leaves lie in it.'}`
        case 'broken cart': return `The cart has one wheel left, and moss grows on it.${grows('cart') ? ' The wheel is a round slice of a thick log. A hole is in its middle, and a pole goes through the hole to the other side, where no wheel is.' : ''}${has('pole') ? ' Two long poles stick out of its front.' : ''}${has('board') ? ' Its floor is of boards, and some are loose.' : ''}${has('rope') ? ' An old rope hangs from its side.' : ''}`
        case 'old well': return open ? 'The wall is round, and the flat stone lies beside it. Far down in the dark is water, with a small round piece of sky in it, and your own head. A rope goes down, with a small bucket on it.' : `A flat stone lies on the round wall, wider than the wall itself.${(this.#did(o, 'moved') ?? 0) > 0 ? ' On one side is a dark gap, as wide as your paw.' : ''} When you put your ear on it, you hear a drop fall, and long after it another one.`
        case 'painted rock': return `Red and black lines are on the smooth side of the rock. ${story ? this.picture(story) : ''}${own}`
        case 'wooden chest': return open ? 'The box stands open. Dry grass lies in it.' : `The box is of dark wood, with iron on its corners. The lid does not move. In its front is a small hole, and over the hole a ${story?.sign ?? 'line'} is scratched.${(this.#did(o, 'blows') ?? 0) > 0 ? ' A crack goes through the lid.' : ''}`
        case 'marked stone': return open ? 'The flat stone lies on its back. Beside it is a small hole with bark on its sides.' : 'Three cuts are in the top of the stone, one over the other. The earth round its edge is loose.'
        case 'marked tree': return `Three old cuts are in the bark, one over the other, as high as your head. Under them a line is cut. ${this.#on(o.of) ?? ''}`.trim()
        case 'stone pile': return `Somebody laid these stones one on the other, the large ones below.${has('flat stone') ? ' The flat ones on top are loose.' : ''}`
        case 'low mound': return open ? 'There is an open hole in the ground, and loose earth round it.' : 'The ground is a little higher here, in a long shape. The grass on it is short, and the earth is soft.'
        case 'small den': return `The hole goes in between two roots. The earth at its edge is pressed smooth, and some hairs hang there.${open ? ' It is empty now.' : ' Nobody is in it. Something in it shines a little.'}`
        case 'grass hollow': return `The grass is pressed down in a circle, and feathers lie in it, long and short.${open ? '' : ' Something lies between them.'}`
      }
    }, hid = this.#hides(o)
    return `${text()}${hid ? ` ${hid}` : ''}`
  }
  /** What the lines on the painted rock show. */
  picture(story: Story): string { const it = drawnAs(story.shows!), them = /stones/.test(it) ? 'them' : 'it'; return `They show a box, and on the box a ${story.sign}. Beside it they show ${it}, with a key under ${them}. Behind ${them} is this: ${sunOf(story.side)}.` }
  #marksOf(id: string): string {
    const all = this.#old.marks?.[id] ?? [], paws = all.filter(m => 'paw' in m).length, drawn = all.length - paws
    return `${paws ? ` ${paws > 1 ? 'Prints of your own paw are' : 'A print of your own paw is'} there too.` : ''}${drawn ? ' What you drew there is still on it.' : ''}`
  }
  /** Where the trail goes on from here. */
  #on(square: string): string | undefined { const next = this.#next(square); return next && `${storyIn(square)!.kind === 'marks' ? 'The line points' : 'They go on'} ${sideOf(this.#s, ...next.to)}.` }
  #next(square: string, many = 1): { to: Pt; face: Pt; last: boolean } | undefined {
    const story = storyIn(square), end = story && oldOf(story.end)
    if (!story?.trail.length || !end) return
    const all: Pt[] = [...story.trail, end.at], i = all.reduce((best, p, k) => (this.#far(p) < this.#far(all[best]!) ? k : best), 0), reach = this.#far(all[i]!) < 4.5 ? i + many : i, k = Math.min(all.length - 1, reach), at = all[k]!, last = k === all.length - 1
    if (last) return { to: end.stand, face: end.at, last }
    if (story.kind !== 'marks') return { to: at, face: all[k + 1]!, last }
    const d = this.#far(at) || 1, tree = terrain().treesNear(...at, 1)[0], r = (tree?.trunk ?? 0.6) + 0.7
    return { to: [at[0] + ((this.#s.x - at[0]) * r) / d, at[1] + ((this.#s.z - at[1]) * r) / d], face: at, last }
  }
  /** The trail that he can see from here. reach: how near one of its spots is. */
  #trail(reach: number, x = this.#s.x, z = this.#s.z): { kind: 'marks' | 'tracks' | 'feathers'; square: string } | undefined {
    const s = this.#s, now = this.#now
    if (!isLight(now, s)) return
    for (const q of squaresNear(x, z, reach)) {
      const k = q.story?.kind
      if (!q.story?.trail.length || (k !== 'marks' && k !== 'tracks' && k !== 'feathers') || (k === 'tracks' && printsAt(now, s) < 0.25) || (k === 'feathers' && yearAt(now, s).snow > 0.5)) continue
      const end = oldOf(q.story.end)!, all = [...q.story.trail, end.at]
      if (all.some((p, i) => { const n = all[i + 1] ?? p, l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, u = k === 'marks' ? 0 : Math.min(1, Math.max(0, ((x - p[0]) * (n[0] - p[0]) + (z - p[1]) * (n[1] - p[1])) / l / l)); return Math.hypot(p[0] + (n[0] - p[0]) * u - x, p[1] + (n[1] - p[1]) * u - z) < reach })) return { kind: k, square: q.key }
    }
  }
  #trailText(t: { kind: 'marks' | 'tracks' | 'feathers'; square: string }): string {
    const on = this.#on(t.square) ?? ''
    return t.kind === 'marks' ? `Three old cuts are in the bark of a tree here, one over the other. Under them a line is cut. ${on}` : t.kind === 'tracks' ? `Footprints are in the ${yearAt(this.#now, this.#s).snow > 0.3 ? 'snow' : 'wet ground'} here, small and round, with four toes, one before the other. ${on}` : `A long feather lies in the grass, and some steps on another one, and then one more. ${on}`
  }
  /** Smoke that he can see from here, far away. */
  #smoke(): Old | undefined { const s = this.#s, now = this.#now; return isLight(now, s) || sunAt(now, s).elevation > -6 ? oldNear(s.x, s.z, 170).find(o => o.name === 'old fireplace' && smokeAt(o, now, s, this.#far(o.at)) > 0.3) : undefined }

  /** What he comes past between two moments. It is called each time when the world looks at him. */
  pass() {
    const s = this.#s, now = this.#now, a = s.activity, from = Math.max(this.#last, now - 600_000)
    this.#last = now
    if (a.kind === 'sleep' || s.died || !s.woke) return
    for (let t = a.kind === 'walk' ? Math.max(from, a.start) : now; ; t = Math.min(now, t + 4000)) {
      const p = poseAt(s, t)
      for (const o of oldNear(p.x, p.z, 7)) if (!this.#old.met[o.id] && Math.hypot(o.at[0] - p.x, o.at[1] - p.z) < wideOf(o.name) + 1.9) this.#meet(o)
      if (t >= now) break
    }
    const c = terrain().cavesNear(s.x, s.z, 2)[0], n = c && drawnIn(c), id = c && `${Math.floor(c.x / PIECE)},${Math.floor(c.z / PIECE)}:cave`
    if (n !== undefined && !this.#old.met[id!]) { this.#met(id!, 'Came to old drawings on the wall of a cave'); this.#tell(`Old drawings are on the wall of the cave, red and black: ${motifWords(n)}.`) }
    this.#seen()
    if (s.drew?.on === 'rock' && a.kind !== 'draw') this.#stays()
  }
  #met(id: string, event: string) { this.#keep({ met: { ...this.#old.met, [id]: this.#now } }); this.#b.enjoy(id, 25); this.#b.proud(8); this.#b.touch(3); this.#b.changed(event) }
  #meet(o: Old) { this.#met(o.id, `Came to ${called(o)}`); this.#tell(this.near(o)) }
  /** Smoke, footprints, feathers and open flowers: once a day at most. */
  #seen() {
    const now = this.#now, told = this.#old.told ?? {}, once = (key: string, event: string, text: () => string, days = 0.7) => {
      if (now - (told[key] ?? -Infinity) < days * DAY) return
      const first = told[key] === undefined
      this.#keep({ told: { ...Object.fromEntries(Object.entries(this.#old.told ?? {}).filter(([, at]) => now - at < 60 * DAY)), [key]: now } }); this.#tell(text())
      if (first) { this.#b.touch(2); this.#b.changed(event) }
    }
    const smoke = this.#smoke()
    if (smoke) once(`smoke ${smoke.id}`, 'Saw smoke far away', () => `Far away thin smoke goes up over the land, ${sideOf(this.#s, ...smoke.at)}.`)
    const t = this.#trail(4)
    if (t) once(`trail ${t.square}`, { marks: 'Saw old cuts in a tree', tracks: 'Saw footprints in the ground', feathers: 'Saw feathers on the ground, one after the other' }[t.kind], () => this.#trailText(t), 1)
    for (const f of this.#old.flowers ?? []) if (flowersUp(f, now) >= 1 && this.#far([f.x, f.z]) < 8) once(`flower ${f.x} ${f.z}`, 'Saw new flowers open', () => `Where you put the small seeds, tall ${f.colour} flowers stand. You have seen none like them.`, 1e6)
  }

  /** When he looks at something that belongs here. undefined: it does not. */
  look(target: string): { text: string; at: Pt } | undefined {
    const s = this.#s, now = this.#now, t = target.toLowerCase().trim(), item = this.#items(i => i.name === t)[0]
    if (item) { const { what, square, more } = partsOfId(item.id), at: Pt = s.holding === item.id ? [s.x, s.z] : [item.x, item.z]; return { at, text: what === 'plate' ? (this.#fits(square) ?? plateText(storyIn(square)!, Number(more))) : textOfOld(item.id) } }
    if (/\bsmoke\b/.test(t)) { const o = this.#smoke(); if (o) return { at: o.at, text: `Thin smoke goes up far away, ${sideOf(s, ...o.at)}. You do not see a fire under it.` } }
    const trail = this.#trail(9)
    if (trail && TRAIL[trail.kind].test(t) && this.here()?.id !== storyIn(trail.square)!.end) return { at: this.#next(trail.square)!.to, text: this.#trailText(trail) }
    const f = /\b(flowers?|sprouts?|seedlings?)\b/.test(t) && (this.#old.flowers ?? []).find(f => this.#far([f.x, f.z]) < 5)
    if (f) { const up = flowersUp(f, now), snow = yearAt(now, s).flowers < 0.15; return { at: [f.x, f.z], text: up < 0.15 ? 'The earth is dark where you put the seeds. Nothing stands there yet.' : up < 1 ? 'Small green plants stand where you put the seeds. You do not know them.' : snow ? 'Only dry brown stems stand there now.' : `The flowers are ${f.colour}, and they stand as high as your belly. They smell sweet.` } }
    const w = this.#wall()
    if (w?.cave && /\b(cave|wall|drawings?|paintings?|pictures?)\b/.test(t)) return { at: w.at, text: `Old drawings are on the wall of the cave, red and black: ${motifWords(w.n)}. A finger drew them, not a claw.${this.#marksOf(w.id)}` }
    const o = this.#meant(t)
    if (!o) return
    const d = this.#far(o.at)
    return { at: o.at, text: d < wideOf(o.name) + 3 ? this.near(o) : `${FAR[o.name]}${d > 14 ? ' It is too far away to see more.' : ''}` }
  }
  /** The place that he means: by the name that he gave it, by its plain name, or by a word that fits what stands beside him. Only one that he has seen. */
  #meant(t: string): Old | undefined {
    const s = this.#s, p = placeCalled(s, t), o = p?.id ? oldOf(p.id) : undefined
    if (o || p) return o
    const here = this.here(), w = t.replace(/^(the|a|an) /, '')
    if (here && WORDS[here.name]?.test(w)) return here
    return oldNear(s.x, s.z, 45).find(o => s.seen.places[o.id] && w.split(' ').every(x => o.name.split(' ').includes(x)))
  }
  /** Where he goes when he follows a trail or goes to the smoke. */
  way(target: string): { to: Pt; name: string; face: Pt } | undefined {
    const t = target.toLowerCase(), trail = this.#trail(9), smoke = /\bsmoke\b/.test(t) ? this.#smoke() : undefined
    if (smoke) return { to: smoke.stand, name: 'where the smoke goes up', face: smoke.at }
    if (!trail || !TRAIL[trail.kind].test(t) || this.#items(i => i.name === t).length) return
    const next = this.#next(trail.square, trail.kind === 'marks' ? 1 : 2)
    return next && { to: next.to, face: next.face, name: next.last ? `where the ${trail.kind === 'marks' ? 'line points' : trail.kind === 'tracks' ? 'footprints go' : 'feathers go'}` : trail.kind === 'marks' ? 'the next marked tree' : trail.kind === 'tracks' ? 'the next footprints' : 'the next feather' }
  }

  // ---- what he does

  #paw(id: string, x?: number, z?: number): string {
    const s = this.#s, name = nameOf(id), free = !s.holding && !this.#b.heavy(), a = s.heading
    if (s.items.some(i => i.id === id)) return ''
    s.items = [...s.items, { id, name, x: x ?? s.x + Math.sin(a) * 0.45, z: z ?? s.z + Math.cos(a) * 0.45, mine: true }]
    if (free) s.holding = id
    return `${this.#textOf(id)}${free ? '' : ' It lies in front of you now.'}`
  }
  #textOf(id: string) { const { what, square, more } = partsOfId(id); return what === 'plate' ? plateText(storyIn(square)!, Number(more)) : textOfOld(id) }
  #takeHid(o: Old): string { const id = this.#small(o); this.#do(o, 'hid', this.#now); const says = this.#paw(id); this.#b.face(o.at); this.#b.proud(6); this.#work('dig', 0.08, `Found ${an(nameOf(id))}`); return `You get it out with your claws. It is ${lower(says)}` }
  #takeGoods(o: Old, [what, many]: [string, number, RegExp]): string {
    this.#do(o, what, this.#now); this.#b.face(o.at)
    this.#work('hit', what === 'board' || what === 'pole' ? 0.3 : 0.08, `Took ${stuff(what).many} from ${called(o)}`, { good: { [what]: many } })
    return what === 'nuts' ? 'You put your arm into the hole and take the nuts out. They are dry, and they smell good.' : what === 'charcoal' ? 'You take the charcoal out of the ash.' : what === 'rope' ? 'You pull the rope off. It is old and stiff, and it holds.' : what === 'flat stone' ? 'You take the flat stones from the top of the pile.' : `You pull at the loose ${stuff(what).many}. They come off one after the other, with a long sound.`
  }
  /** What the last place of a mystery gives him. */
  #prize(o: Old, says: string, event: string, act: Action, hours = 0.15): string {
    const story = storyIn(o.of)!, p = story.prize, id = oldId(p, o.of), stuff_ = p === 'knife' ? 'old knife' : p === 'pot' ? 'pot' : ''
    this.#do(o, 'open', this.#now); this.#b.face(o.at); this.#b.proud(25); this.#b.touch(10)
    this.#work(act, hours, event, stuff_ ? { good: { [stuff_]: 1 } } : {})
    const what = stuff_ ? (p === 'knife' ? 'a knife with a handle of bone. Its edge is thin and bright.' : 'a hard pot of clay with a dark skin. It has no crack.') : lower(this.#paw(id))
    if (o.name === 'small den') { const more = oldId((['button', 'glass', 'bead'] as const)[Math.floor(o.n * 3)]!, o.of), s = this.#s; s.items = [...s.items.filter(i => i.id !== more), { id: more, name: nameOf(more), x: o.stand[0], z: o.stand[1], mine: true }]; return `${says} ${what} Beside it ${an(nameOf(more))} rolls out on the ground.` }
    return `${says} ${what}`
  }
  /** The three pieces of one plate, beside each other. */
  #fits(square: string): string | undefined {
    const all = this.#items(i => partsOfId(i.id).what === 'plate' && partsOfId(i.id).square === square, 2.2), story = storyIn(square)
    if (all.length < 3 || !story) return
    const it = drawnAs(story.shows!), them = /stones/.test(it) ? 'them' : 'it'
    return `The edges of the three pieces fit into each other, and the plate is whole on the ground. Its picture is whole too. In the middle is ${it}. Beside ${them} is a small heap of earth with a cross on top, on the same side as this: ${sunOf(story.side)}.`
  }
  #open(o: Old, act: Action): string | undefined {
    switch (o.name) {
      case 'marked stone': return this.#prize(o, 'You get your paws under the edge and push. The stone goes up, stands for a moment, and falls over on its back. Under it is a small hole with bark on its sides. In it lies', 'Found something under a marked stone', act, 0.3)
      case 'low mound': return this.#prize(o, 'You dig. The earth is soft, and no root is in it. Then your claws knock on wood. It is a thin old lid, and it breaks. Under it lies', 'Dug something out of a low mound', act, 0.5)
      case 'small den': return this.#prize(o, 'You put your arm into the hole, up to the shoulder. It is dry in there, and nobody is at home. You feel grass and small hard things, and you pull out', 'Found something in a small den', act)
      case 'grass hollow': return this.#prize(o, 'You move the feathers to one side. Between them lies', 'Found something between feathers', act, 0.05)
    }
  }
  #chest(o: Old, key: Item | undefined, act: Action, hard?: string): string | undefined {
    if (key) {
      const { square, more } = partsOfId(key.id)
      if (square !== o.of) return this.#nothing(act, `The key goes into the hole, but it does not turn. The ${more} on it is not like what is scratched on the box.`)
      this.#b.changed('Opened an old box with a key')
      return this.#prize(o, 'The key goes in, and it turns with a hard sound. Something in the box moves, and the lid comes up. On dry grass lies', 'Found something in an old box', act)
    }
    if (act !== 'hit' && act !== 'cut') return this.#nothing(act, 'You pull at the lid. It moves by less than a hair and stops with a sound of iron.')
    const n = (this.#did(o, 'blows') ?? 0) + (hard === 'stone axe' ? 2 : hard ? 1 : 0)
    if (!hard) return this.#nothing(act, 'You hit the lid with your paw. The box gives a deep empty sound, and your paw hurts.')
    this.#do(o, 'blows', n)
    return n >= 6 ? this.#prize(o, 'The crack in the lid opens, and a piece of it falls into the box. You break the rest away. On dry grass lies', 'Broke an old box open', act, 0.4) : this.#nothing(act, `The ${hard} jumps back from the hard wood. ${n > 3 ? 'The crack in the lid is long now.' : 'A thin crack is in the lid.'}`, 0.3)
  }
  #nothing(act: Action, says: string, hours = 0.05): string { this.#work(act, hours, 'Tried something'); return says }
  #lid(o: Old, act: Action, long?: string): string {
    const n = (this.#did(o, 'moved') ?? 0) + (long ? 2 : 1)
    this.#b.face(o.at); this.#do(o, 'moved', n)
    if (n < 2) return this.#nothing(act, 'You push with your whole body. The stone makes a deep sound and moves by the width of your paw. Cold air comes out of the gap.', 0.3)
    this.#do(o, 'open', this.#now); this.#b.proud(15); this.#b.touch(5); this.#work(act, 0.3, 'Opened an old well')
    return `${long ? `You put the ${long} into the gap and lean on it. The stone` : 'You push again. The stone'} moves aside and falls into the grass. Cold air comes up. Far down in the dark is water, and a rope goes down to it, with a small bucket on it.`
  }
  #ring(o: Old, hard?: string): string {
    const n = (this.#did(o, 'rang') ?? 0) + 1, s = this.#s
    if (!hard) return this.#nothing('hit', 'The stone is cold and rough under your paw. It gives no sound.')
    this.#do(o, 'rang', n); s.body.calm = Math.min(100, s.body.calm + 4); this.#b.enjoy('the standing stones', 22); this.#work('hit', 0.05, 'Knocked on a standing stone, and it rang')
    return `You knock on the stone with the ${hard}. ${['It rings, deep and long, and you feel it in your belly.', 'This one gives a higher sound, clear like a drop that falls in a cave.', 'This one rings for so long that the first stone begins to ring with it.'][(n - 1) % 3]!}`
  }
  #iron(o: Old, act: Action): string {
    const n = (this.#did(o, 'loose') ?? 0) + 1
    this.#b.face(o.at); this.#do(o, 'loose', n)
    if (n < 3) return this.#nothing(act, n === 1 ? 'The iron sits fast. It gave a short sound, and brown dust fell out of the crack.' : 'The iron moves from side to side now, and the crack is wider.', 0.2)
    this.#do(o, 'iron', this.#now); this.#b.proud(12); this.#work(act, 0.2, 'Got an axe head out of an old stump', { good: { 'axe head': 1 } })
    return 'The crack opens, and the iron comes out into your paws. It is the head of an axe, heavy and brown. One side of it is still sharp. The hole for the handle is full of rust.'
  }
  #paint(w: { id: string; at: Pt }, with_: Paint, act: Action): string {
    this.#b.face(w.at); this.#t.spend(with_, 0.2); this.#mark(w.id, { at: this.#now, paw: with_ }); this.#b.enjoy('a mark on the wall', 20); this.#work(act, 0.08, 'Left the print of a paw on a rock wall')
    return `You rub ${with_ === 'clay' ? 'clay' : `the ${with_}`} on your paw and press it on the rock. When you take it away, your paw is there, with all its fingers, ${with_ === 'clay' ? 'red' : with_ === 'charcoal' ? 'black' : 'dark red'}.`
  }
  #mark(id: string, m: Mark) { const marks = this.#old.marks ?? {}, all = [...(marks[id] ?? []), m], drawn = all.filter(m => 'strokes' in m), paws = all.filter(m => 'paw' in m); this.#keep({ marks: { ...marks, [id]: [...drawn.slice(-MOST_PICTURES), ...paws.slice(-MOST_MARKS)] } }) }

  /** He draws at a wall that takes a mark: it needs no sheet. */
  draws(): boolean { const w = this.#wall(), s = this.#s; if (!w || this.#far(w.at) > 3.2) return false; this.#b.face(w.at); s.drew = { x: w.at[0], z: w.at[1], on: 'rock' }; return true }
  /** What he drew there stays on the rock, and not on a sheet. */
  #stays() { const s = this.#s, d = s.drawings.at(-1), at = s.drew!; s.drew = null; const w = this.#wall(); if (d && w && Math.hypot(w.at[0] - at.x, w.at[1] - at.z) < 1) this.#mark(w.id, { at: d.at, strokes: d.strokes, ...(d.hand !== undefined && { hand: d.hand }) }) }

  /** Water from the well, when it is open. */
  water(): Pt | undefined { const s = this.#s, o = this.here(); return o?.name === 'old well' && this.#did(o, 'open') && !waterNear(s.x, s.z, 1.3) ? o.at : undefined }

  /** He reaches for something that is hidden, closed in or loose here. undefined: it is nothing of these. */
  gather(what = ''): string | undefined {
    const o = this.here(), t = what.toLowerCase().trim()
    if (!o || this.#b.heavy() || stepOf(this.#s) === 'dying') return
    if (this.#hides(o) && (!t || HIDDEN.test(t) || nameOf(this.#small(o)).includes(t))) return this.#takeHid(o)
    if (o.name === 'old stump' && !this.#did(o, 'iron') && /\b(axe|iron|head|metal)\b/.test(t)) return this.#iron(o, 'dig')
    if (['small den', 'grass hollow'].includes(o.name) && !this.#did(o, 'open') && (!t || HIDDEN.test(t) || t.includes(nameOf(oldId(storyIn(o.of)!.prize, o.of))))) return this.#open(o, 'dig')
    const g = this.#left(o).find(([k, , words]) => words.test(t) || (!t && k !== 'rope')) ?? (t ? undefined : this.#left(o)[0])
    return g && this.#takeGoods(o, g)
  }
  /** He takes a small thing by its name that is still hidden here. */
  pickUp(name: string): string | undefined {
    const s = this.#s, o = this.here(), t = name.toLowerCase()
    if (!o || s.items.some(i => i.name === t) || s.holding) return
    return (this.#hides(o) && (HIDDEN.test(t) || nameOf(this.#small(o)) === t)) || ['small den', 'grass hollow'].includes(o.name) ? this.gather(name) : undefined
  }
  /** A key that he puts down at the box is a key that he tries. */
  putDown(on?: string): string | undefined { const s = this.#s, o = this.here(), key = s.items.find(i => i.id === s.holding && partsOfId(i.id).what === 'key'); return key && isOld(key.id) && o?.name === 'wooden chest' && !this.#did(o, 'open') && /\b(chest|box|lock|hole|lid)\b/.test((on ?? '').toLowerCase()) ? this.#chest(o, key, 'press') : undefined }

  /** He tries something with things. undefined: it has nothing to do with a story, and the common rules answer. */
  attempt(t: Told): string | undefined {
    if (tooWeak(this.#s, t.action)) return // the common rules tell it
    const s = this.#s, act = t.action as Action, on = [t.on, t.where].filter(Boolean).join(' ').toLowerCase(), idea = (t.idea ?? '').toLowerCase(), words = `${t.things.join(' ')} ${on} ${idea}`.toLowerCase(), have = this.#t.have()
    const items = this.#items(i => words.includes(i.name) || (partsOfId(i.id).what === 'key' && /\bkey\b/.test(words)) || (partsOfId(i.id).what === 'plate' && /\bplate\b|\bpieces\b/.test(words)) || (partsOfId(i.id).what !== 'cloth' && new RegExp(`\\b${partsOfId(i.id).what}\\b`).test(words))) /* there is woven cloth too, so this one needs its whole name */, of = (what: string) => items.find(i => partsOfId(i.id).what === what)
    if (t.things.some(x => stuffIn(x) === 'axe head') && have['axe head'] && ['tie', 'press', 'lean', 'weave'].includes(act) && Object.keys(have).some(k => /^(stick|pole)$/.test(k) && words.includes(k))) return this.#nothing(act, 'The hole in the iron is full of rust and old wood. The stick does not go in, and the head falls off again.', 0.2)
    const o = this.here(), named = o && (WORDS[o.name]!.test(on) || WORDS[o.name]!.test(t.things.join(' ').toLowerCase()) || (!on && WORDS[o.name]!.test(idea))), hard = [...t.things, ...(t.on ? [t.on] : [])].map(k => stuffIn(k)).find(k => k && have[k] && stuff(k).hard) ?? (items.some(i => partsOfId(i.id).what === 'key') ? 'key' : undefined)
    // Things in his paw, wherever he is.
    if (of('plate')) { const says = this.#fits(partsOfId(of('plate')!.id).square); if (says) { this.#b.proud(12); this.#work(act, 0.05, 'Put the pieces of a plate together'); return says } if (items.filter(i => partsOfId(i.id).what === 'plate').length > 1) return this.#nothing(act, 'Two of the pieces fit into each other at one edge. On the other side a part is still missing.') }
    if (of('flute') && !/^(burn|cut|throw|dig|float|tie|weave|stack|plant|cook|dry)$/.test(act) && (/^(press|hit|rub|blow|play)$/.test(t.action) || /\b(play|blow|note|tune|sound|music|song|sing)/.test(idea))) { s.body.calm = Math.min(100, s.body.calm + 8); this.#b.enjoy('the flute', 20); this.#b.touch(2); this.#work('press', 0.1, 'Played on a wooden flute'); return 'You blow into the flute. At first there is only air, and then a low soft note comes, and one more. When you lift a finger, it goes higher.' }
    if (of('cloth') && !(o && named) && ['spread', 'tie', 'hang', 'press', 'wear'].includes(t.action) && !/\b(dry|dries|tree|branch|ground|fire)\b/.test(`${on} ${idea}`)) { s.glow = Math.max(s.glow, this.#now + 4 * HOUR); this.#work('spread', 0.03, 'Put a warm cloth round his shoulders'); return 'You lay the cloth round your shoulders. The wind does not go through it, and it gets warm under it.' }
    if (of('bag') && ['plant', 'dig', 'spread', 'press', 'cut'].includes(act)) return this.#sow(of('bag')!)
    if (named && stepOf(s) === 'dying' && /^(press|hit|push|pull|open|lift|roll)$/.test(t.action) && !/\b(fire|flame|sparks?|warm)\b/.test(idea)) return NO_STRENGTH // no lid and no stone moves for him. A fire he can still make
    // Lines and prints on a wall.
    const w = this.#wall(), ink = (Object.keys(PAINT) as Paint[]).find(k => have[k] && t.things.some(x => stuffIn(x) === k))
    if (w && ink && ['press', 'rub', 'spread', 'hit'].includes(act) && !/\b(fire|ground|bed|shelter)\b/.test(on)) return this.#paint(w, ink, act)
    if (!o || ['burn', 'cook', 'plant', 'weave', 'dry', 'hang'].includes(act)) return
    const digs = act === 'dig' && (!on || /\b(ground|earth|grass|here)\b/.test(on)) && !/\b(post|latrine|toilet|roots?)\b/.test(words)
    if (o.name === 'wooden chest' && !this.#did(o, 'open') && (named || of('key'))) return this.#chest(o, of('key'), act, hard && hard !== 'key' ? hard : undefined)
    if (!named && !digs && !(HIDDEN.test(on) && this.#hides(o))) return
    const more = (GOODS[o.name] ?? []).some(([, , w]) => w.test(words)) || ['old well', 'old stump'].includes(o.name) // he named another thing here
    if (this.#hides(o) && act !== 'hit' && (HIDDEN.test(words) || !more)) return this.#takeHid(o)
    const long = [...t.things].map(k => stuffIn(k)).find(k => k && have[k] && (stuff(k).stiff ?? 0) > 0.5 && (stuff(k).long ?? 0) >= 0.5) ?? undefined
    if (o.name === 'old well' && !this.#did(o, 'open')) return this.#lid(o, act, long)
    if (o.name === 'standing stones' && act === 'hit') return this.#ring(o, hard)
    if (o.name === 'old stump' && !this.#did(o, 'iron')) return this.#iron(o, act)
    if (['marked stone', 'small den', 'grass hollow'].includes(o.name) && !this.#did(o, 'open')) return this.#open(o, act)
    if (o.name === 'low mound' && !this.#did(o, 'open')) return act === 'dig' ? this.#open(o, act) : this.#nothing(act, 'The earth gives way a little under your paws. It is loose.')
    const g = this.#left(o).find(([, , w]) => w.test(words)) ?? (['cut', 'hit', 'dig'].includes(act) ? this.#left(o)[0] : undefined)
    return g && this.#takeGoods(o, g)
  }
  #sow(bag: Item): string {
    const s = this.#s, a = s.heading, x = Math.round((s.x + Math.sin(a) * 0.7) * 100) / 100, z = Math.round((s.z + Math.cos(a) * 0.7) * 100) / 100
    if (this.#b.blocked(x, z) || terrain().ground(x, z) < 0) return this.#nothing('plant', 'The seeds do not go into the ground here. You put them back into the bag.')
    s.items = s.items.filter(i => i !== bag)
    if (s.holding === bag.id) s.holding = null
    this.#keep({ flowers: [...(this.#old.flowers ?? []), { x, z, colour: flowerOf(partsOfId(bag.id).square), at: this.#now }].slice(-MOST_FLOWERS) })
    this.#b.proud(12); this.#work('plant', 0.2, 'Put strange seeds into the ground')
    return 'You open the bag and lay the seeds into the earth, one beside the other. Then you push the earth over them.'
  }
}
