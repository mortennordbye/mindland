import { groveNow, newTreesNear } from '../shared/grove.ts'
import { standing, woodsNow, type Pt } from '../shared/land.ts'
import { thingsOf, walkedOn, type Been, type Thing } from '../shared/past.ts'
import { yearAt } from '../shared/seasons.ts'
import { poseAt, type State, type View } from '../shared/state.ts'
import { typing } from './keys.ts'
import { open as openIn, places as placesOf, seenOf, type Named } from './known.ts'
import { FINE, WIDE, type Tile } from './worker.ts'
import { changes } from './ground.ts'
import { drawOnMap as drawOther } from './other.ts'
import { drawOnMap as drawTrails } from './trails.ts'

/** What the map shows: a state, its time, where he walked on that day, and the squares where he walked before. */
export type Shown = { s: State; next?: View['next']; now: number; way: () => Pt[][]; been: Been }
type Area = { x: number; z: number; across: number } // the middle, and the metres from side to side
export type LandMap = { tick(): void; picture(c: HTMLCanvasElement, things: Record<string, Thing[]>, area: Area, him?: Pt): void; ready: Promise<void> }
type Make = (how: 'fine' | 'wide', i: number, j: number) => Promise<Tile>

/** Metres from side to side: of the small map, of the large one at first, and how near and how far that one goes. */
const SMALL = 130, LARGE = 260, NEAREST = 50, FARTHEST = 2600
const TREES_TO = 430 // on a wider map the single trees are too small to see

// ---- the ground: squares that the workers make. The wide ones come first, and the fine ones with the trees lie over them.

const SHARP = 480 // pixels of a fine square. Its ground is softer than its trees
class Ground {
  #make: Make
  #had = new Map<string, HTMLCanvasElement>()
  #asked = new Map<string, Promise<void>>()
  /** It counts up with each square that comes. */
  fresh = 0
  constructor(make: Make) { this.#make = make }

  #woods = woodsNow(); #grove = groveNow()
  /** Other trees stand now: the squares with trees are drawn again. */
  trees() { if (this.#woods === woodsNow() && this.#grove === groveNow()) return; this.#woods = woodsNow(); this.#grove = groveNow(); for (const k of [...this.#had.keys()]) if (k.startsWith('fine')) this.#had.delete(k); this.fresh++ }

  #get(how: 'fine' | 'wide', i: number, j: number) {
    const key = `${how},${i},${j}`, c = this.#had.get(key)
    if (c) { this.#had.delete(key); this.#had.set(key, c); return c } // the oldest ones are first
    if (!this.#asked.has(key)) this.#asked.set(key, this.#make(how, i, j).then(t => {
      this.#asked.delete(key); this.#had.set(key, drawn(t)); this.fresh++
      for (const list = [...this.#had.keys()].filter(k => k.startsWith(how)); list.length > (how === 'fine' ? 60 : 160);) this.#had.delete(list.shift()!)
    }))
    return undefined
  }
  /** Draws what is there, and asks for the rest. Gives back what is still to come. */
  draw(x: CanvasRenderingContext2D, size: number, a: Area): Promise<void>[] {
    const k = size / a.across, x0 = a.x - a.across / 2, z0 = a.z - a.across / 2, wait: Promise<void>[] = []
    x.fillStyle = '#8fa06a'; x.fillRect(0, 0, size, size); x.imageSmoothingQuality = 'high'
    for (const [how, side] of [['wide', WIDE.side], ['fine', FINE.side]] as const) {
      if (how === 'fine' && a.across > TREES_TO) continue
      for (let j = Math.floor(z0 / side); j * side < z0 + a.across; j++) for (let i = Math.floor(x0 / side); i * side < x0 + a.across; i++) {
        const c = this.#get(how, i, j), u = Math.round((i * side - x0) * k), v = Math.round((j * side - z0) * k)
        if (c) x.drawImage(c, u, v, Math.round(((i + 1) * side - x0) * k) - u, Math.round(((j + 1) * side - z0) * k) - v)
        else wait.push(this.#asked.get(`${how},${i},${j}`)!)
      }
    }
    return wait
  }
}
function drawn(t: Tile): HTMLCanvasElement {
  const { side, wide } = t.fine ? FINE : WIDE, soft = document.createElement('canvas')
  soft.width = soft.height = wide
  soft.getContext('2d')!.putImageData(new ImageData(t.pixels, wide, wide), 0, 0)
  if (!t.fine) return soft
  const c = document.createElement('canvas'), k = SHARP / side, x = (c.width = c.height = SHARP, c.getContext('2d')!), to = (a: number, from: number) => (a - from * side) * k
  x.imageSmoothingQuality = 'high'; x.drawImage(soft, 0, 0, SHARP, SHARP)
  for (const r of t.rocks) { const u = to(r.x, t.i), v = to(r.z, t.j), w = r.r * k; x.fillStyle = '#23261f66'; x.beginPath(); x.ellipse(u + w * 0.25, v + w * 0.3, w, w * 0.85, r.x, 0, 7); x.fill(); x.fillStyle = r.wood ? '#7a5c3c' : '#8b877b'; x.beginPath(); x.ellipse(u, v, w, w * 0.85, r.x, 0, 7); x.fill(); x.fillStyle = '#b4b0a2'; x.beginPath(); x.ellipse(u - w * 0.2, v - w * 0.25, w * 0.55, w * 0.4, r.x, 0, 7); x.fill() }
  for (const o of standing([...t.trees, ...newTreesNear((t.i + 0.5) * side, (t.j + 0.5) * side, side * 0.75).filter(o => o.x >= t.i * side && o.x < (t.i + 1) * side && o.z >= t.j * side && o.z < (t.j + 1) * side)]).sort((a, b) => a.z - b.z)) {
    const u = to(o.x, t.i), v = to(o.z, t.j), r = Math.max(2.5, (o.model === 'great' ? 5.2 : o.model === 'olive' ? 1.6 * o.size : o.model === 'far' ? 5 * o.size : o.model === 'dead' ? 0.4 : 0.24 * o.size) * k)
    x.fillStyle = '#1d2c1255'; x.beginPath(); x.ellipse(u + r * 0.25, v + r * 0.3, r, r, 0, 0, 7); x.fill()
    if (o.model === 'pine') { // a dark star
      for (const [much, colour] of [[1, '#2f4a2c'], [0.55, '#3f6138']] as const) { x.fillStyle = colour; x.beginPath(); for (let i = 0; i < 16; i++) { const q = r * much * (i % 2 ? 0.62 : 1.1), a = i * 0.3927 + o.turn; x.lineTo(u + Math.cos(a) * q, v + Math.sin(a) * q) } x.fill() }
      continue
    }
    for (let i = 0; i < 7; i++) { // a crown of some round parts
      const a = i * 2.4 + o.x, q = i ? r * 0.52 : 0
      x.fillStyle = i % 3 === 1 ? '#6d8f45' : i % 3 === 2 ? '#4f7034' : '#5c7f3b'
      x.beginPath(); x.arc(u + Math.cos(a) * q, v + Math.sin(a) * q, r * (i ? 0.5 : 0.72), 0, 7); x.fill()
    }
    x.fillStyle = '#a3bd6a55'; x.beginPath(); x.arc(u - r * 0.28, v - r * 0.3, r * 0.42, 0, 7); x.fill()
  }
  return c
}

// ---- what lies on the ground

const HOUSE = /\b(house|home|hut|shelter|bed|nest)\b/i
const homeOf = (list: Named[]) => list.find(p => HOUSE.test(p.name))?.at

/** Where the names go: beside their spots, or on the other side when the map ends there. u, v: the spot. w: how long the name is. dot: the size of all of it. Where names would lie over each other, the first one stays, and none lies on the mark of his home. */
export function namesOn<T extends { u: number; v: number; w: number; home?: boolean }>(all: T[], size: number, dot: number): (T & { a: number })[] {
  const taken = all.filter(p => p.home).slice(0, 1).map(p => [p.u - 9 * dot, p.v - 9 * dot, p.u + 9 * dot, p.v + 8 * dot]), h = 15 * dot
  return all.flatMap(p => {
    const { u, v, w } = p
    if (u < 0 || v < 0 || u > size || v > size) return []
    const a = u + 12 * dot + w < size ? u + 12 * dot : u - 12 * dot - w, r = [a - 3 * dot, v - h / 2, a + w + 3 * dot, v + h / 2]
    if (taken.some(t => r[0]! < t[2]! - 0.5 && r[2]! > t[0]! + 0.5 && r[1]! < t[3]! - 0.5 && r[3]! > t[1]! + 0.5)) return [] // half a pixel: the name of his home begins just where its mark ends, and a sum is never exact
    taken.push(r)
    return [{ ...p, a }]
  })
}

/** The parts of one home are one mark, and what lies in a box or on a shelf has none. */
const marksOf = (all: Record<string, Thing[]>) => Object.entries(all).flatMap(([key, list]) => list.filter((t, i) => !t.in && (!t.site || list.findIndex(o => o.site === t.site) === i)).map(t => ({ ...t, key, ...(t.site && (['frame', 'cover'].includes(String(t.what)) ? { w: 2.1, d: 1.5 } : { w: 3.6, d: 3.4 })) }) as Thing))
function things(x: CanvasRenderingContext2D, k: number, to: (p: Pt) => Pt, all: Record<string, Thing[]>) {
  for (const t of marksOf(all)) {
    if (t.key === 'fires' || t.key === 'heaps') { // a fire is a red spot, and a heap a small brown one
      const [u, v] = to([t.x as number, t.z as number])
      x.fillStyle = t.key === 'fires' ? '#d9481f' : '#8a6238'; x.strokeStyle = '#f3e2c0'; x.lineWidth = 1
      x.beginPath(); x.arc(u, v, Math.max(t.key === 'fires' ? 2.6 : 1.8, 0.4 * k), 0, 7); x.fill(); x.stroke()
      continue
    }
    const [u, v] = to([t.x as number, t.z as number]), w = Math.max(3.5, (typeof t.w === 'number' ? t.w : 0.9) * k), d = Math.max(3.5, (typeof t.d === 'number' ? t.d : t.what === 'bridge' ? 4.8 : 0.7) * k)
    x.save(); x.translate(u, v); x.rotate(-(typeof t.turn === 'number' ? t.turn : 0))
    x.fillStyle = '#6b4526'; x.strokeStyle = '#f3e2c0'; x.lineWidth = 1
    x.beginPath(); x.roundRect(-w / 2, -d / 2, w, d, Math.min(2, w / 4)); x.fill(); x.stroke()
    x.restore()
  }
}
function house(x: CanvasRenderingContext2D, [u, v]: Pt, r: number) {
  x.fillStyle = '#fff6df'; x.strokeStyle = '#3a2a1a'; x.lineWidth = 1.4; x.lineJoin = 'round'
  x.beginPath(); x.moveTo(u - r, v); x.lineTo(u, v - r * 0.95); x.lineTo(u + r, v); x.lineTo(u + r * 0.68, v); x.lineTo(u + r * 0.68, v + r * 0.8); x.lineTo(u - r * 0.68, v + r * 0.8); x.lineTo(u - r * 0.68, v); x.closePath(); x.fill(); x.stroke()
}
function him(x: CanvasRenderingContext2D, [u, v]: Pt, heading: number, r: number) {
  x.save(); x.translate(u, v); x.rotate(-heading) // heading 0 looks down the map, and it turns to the right side of the map
  x.fillStyle = '#e8672e'; x.strokeStyle = '#fff'; x.lineWidth = Math.max(1.5, r * 0.35); x.lineJoin = 'round'
  x.beginPath(); x.moveTo(0, r * 1.25); x.lineTo(r * 0.8, -r * 0.75); x.lineTo(0, -r * 0.32); x.lineTo(-r * 0.8, -r * 0.75); x.closePath(); x.stroke(); x.fill()
  x.restore()
}
/** Mist over all that he has not seen. It is open round what he knows and where he walked, with a soft edge. */
function mist(x: CanvasRenderingContext2D, size: number, a: Area, circles: [number, number, number][]) {
  const n = 220, c = document.createElement('canvas'), y = (c.width = c.height = n, c.getContext('2d')!), k = n / a.across
  y.fillStyle = '#dcdfd8f7'; y.fillRect(0, 0, n, n)
  y.globalCompositeOperation = 'destination-out'
  for (const [px, pz, metres] of circles) {
    const u = (px - a.x + a.across / 2) * k, v = (pz - a.z + a.across / 2) * k, r = Math.max(1.5, metres * k)
    if (u < -r || v < -r || u > n + r || v > n + r) continue
    const g = y.createRadialGradient(u, v, r * 0.45, u, v, r)
    g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); y.fillStyle = g; y.fillRect(u - r, v - r, 2 * r, 2 * r)
  }
  x.imageSmoothingEnabled = true; x.drawImage(c, 0, 0, size, size)
}

const css = `
#map { position: fixed; top: calc(max(16px, env(safe-area-inset-top)) + 50px); right: 16px; width: 148px; height: 148px; z-index: 1; transition: right .3s }
#map canvas, #bigmap canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block }
#map > div { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 3px #1b1a17cc, 0 4px 18px #0006; cursor: crosshair }
#larger { position: absolute; right: -2px; bottom: -2px; width: 40px; height: 40px; border: 0; border-radius: 50%; background: #1b1a17e6; color: #ece6da; font: 18px/1 system-ui; cursor: pointer; padding: 0 }
.details #map { right: 396px } #buttons:has(#admin[aria-expanded=true]) ~ #map { right: 512px }
@media (max-width: 900px) { #buttons:has(#admin[aria-expanded=true]) ~ #map { display: none } }
.phone #map { width: 104px; height: 104px; right: var(--right) } .phone:not([data-shows~=map]) #map { display: none }
@media (max-height: 500px) { .past #map { width: 104px; height: 104px } }
@media (min-width: 601px) { .phone.details #map { right: 396px } } @media (max-height: 340px) { .phone:is(.details, .past) #map { display: none } }
#bigmap { border: 0; border-radius: 12px; padding: 12px; background: #1b1a17f5; color: #ece6da; max-width: none; max-height: none; width: min(calc(100vw - 24px), calc(100dvh - 96px)); overflow: hidden } #bigmap::backdrop { background: #0007 }
#bigmap .land { position: relative; width: 100%; aspect-ratio: 1; border-radius: 8px; overflow: hidden; cursor: grab; touch-action: none }
#bigmap .land p { position: absolute; left: 8px; bottom: 8px; background: #1b1a17cc; border-radius: 6px; padding: 4px 10px; font-size: 14px; pointer-events: none }
#bigmap .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px } #bigmap button { background: #ffffff18; color: inherit; border: 0; border-radius: 6px; padding: 7px 12px; min-height: 40px; font: inherit; font-size: 14px; cursor: pointer } #bigmap [aria-pressed=true] { background: #d9a86c; color: #1b1a17 } #bigmap .end { margin-left: auto }
@media (max-height: 500px) { #bigmap[open] { display: flex; flex-direction: row-reverse; gap: 10px; width: fit-content; height: calc(100dvh - 24px) } #bigmap .land { width: auto; height: 100% } #bigmap .row { flex-flow: column; align-items: stretch; margin: 0 } #bigmap .end { margin: auto 0 0 } }
@media (prefers-reduced-motion: reduce) { #map { transition: none } }`

const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: Node[]) => { const e = Object.assign(document.createElement(name), o); e.append(...inside); return e }

/**
 * A small round map that goes with him, and a large one to drag and to zoom. They follow the moment that is shown, also in the past. He never gets them.
 * tile: makes a square of the land.  * fly: the camera goes to a spot. back: it goes back to him.
 */
export function openMap(o: { tile: Make; shown(): Shown | undefined; wet(): Pt[]; fly(x: number, z: number): void; back(): void }): LandMap {
  document.head.append(el('style', { textContent: css }))
  const small = [el('canvas'), el('canvas')] as const, big = [el('canvas'), el('canvas')] as const
  const round = el('div', { title: 'Click on a spot to look there' }, ...small), larger = el('button', { id: 'larger', textContent: '\u2922', title: 'Large map. Key: M' })
  const whole = el('button', { textContent: 'All the land' }), knows = el('button', { textContent: 'What he knows' }), nearer = el('button', { textContent: '+', title: 'Nearer' }), farther = el('button', { textContent: '\u2212', title: 'Farther' }), toHim = el('button', { textContent: 'Back to him', className: 'end' }), shut = el('button', { textContent: 'Close' })
  const part = el('p', { textContent: 'He knows only this part.' }), square = el('div', { className: 'land' }, ...big, part), sheet = el('dialog', { id: 'bigmap' }, el('div', { className: 'row' }, knows, whole, nearer, farther, toHim, shut), square)
  larger.setAttribute('aria-label', 'Open the large map'); sheet.setAttribute('aria-label', 'Map')
  nearer.setAttribute('aria-label', 'Nearer'); farther.setAttribute('aria-label', 'Farther')
  round.setAttribute('role', 'img'); round.setAttribute('aria-label', 'Map of the land. Press M for the large one')
  document.body.append(el('div', { id: 'map' }, round, larger), sheet)
  const had = new Map<HTMLCanvasElement, string>()
  const land = new Ground(o.tile), look: Area = { x: 0, z: 0, across: LARGE } // look: what the large map shows
  let more = false // some things that he remembers have no place yet
  let known = true, was = '', last = -Infinity, state: State | undefined
  const scale = (size: number, a: Area) => { const k = size / a.across; return { k, to: ([p, q]: Pt): Pt => [(p - a.x + a.across / 2) * k, (q - a.z + a.across / 2) * k] } }

  /** The quiet part: ground, things, names. It is drawn again only when one of them is new. */
  function still(c: HTMLCanvasElement, v: Shown, size: number, names: boolean, a: Area) {
    const { trails, other } = v.next ?? {}, s = v.s, snow = Math.round(yearAt(v.now, s).snow * 5) / 5, pools = o.wet(), places = placesOf(s), all = thingsOf(s), known_ = known && seenOf(s) ? openIn(s, walkedOn(v.been, v.way()), a) : null, mist_ = known_?.open ?? null
    if (known_?.more) more = true
    const key = JSON.stringify([size, a, land.fresh, snow, all, places.map(p => [p.name, p.at]), mist_, changes.version, pools.length, trails?.key, other?.known && other.camp])
    if (had.get(c) === key) return
    had.set(c, key)
    c.width = c.height = size
    const x = c.getContext('2d')!, { k, to } = scale(size, a), dot = names ? Math.max(size / 640, 0.85 * Math.min(devicePixelRatio, 2)) : size / 150 // on a small screen the names stay large enough to read
    land.draw(x, size, a)
    if (snow) { x.fillStyle = `rgba(240,244,250,${0.5 * snow})`; x.fillRect(0, 0, size, size) }
    const spot = ([a, b]: Pt, colour: string) => { const [u, w] = to([a, b]); if (u < 0 || w < 0 || u > size || w > size) return; x.fillStyle = colour; x.fillRect(u - wide / 2, w - wide / 2, wide, wide) }, wide = Math.max(1, 0.5 * k + 1) // where he worked in the ground: brown earth, and grey where something lies on it
    changes.each((a, b, laid) => spot([a, b], laid ? '#a9a59b' : '#80633f'))
    for (const p of pools) spot(p, '#457782') // the water that a wall of earth holds back stands over its banks
    const px = (a: number, b: number): [number, number] => to([a, b])
    if (trails) drawTrails(x, trails, px)
    if (other?.known) drawOther(x, other, px) // before that only who flies there finds her
    things(x, k, to, all)
    if (mist_) mist(x, size, a, mist_)
    const home = homeOf(places)
    if (home) house(x, to(home), names ? 9 * dot : 7 * dot)
    if (!names) return
    x.font = `600 ${13 * dot}px -apple-system, system-ui, sans-serif`; x.textBaseline = 'middle'; x.lineJoin = 'round'
    const mine = Object.values(all).flat().filter(t => typeof t.name === 'string' && t.name && t.name !== t.what).map(t => ({ name: String(t.name), at: [t.x as number, t.z as number] as Pt }))
    for (const { name, u, v, a, home: his } of namesOn([...places.filter(p => p.at === home), ...places, ...mine].map(p => { const [u, v] = to(p.at); return { name: p.name, u, v, w: x.measureText(p.name).width, home: p.at === home } }), size, dot)) {
      if (!his) { x.fillStyle = '#fff6df'; x.strokeStyle = '#3a2a1a'; x.lineWidth = dot; x.beginPath(); x.arc(u, v, 3.5 * dot, 0, 7); x.fill(); x.stroke() }
      x.strokeStyle = '#20180fd0'; x.lineWidth = 3.5 * dot; x.strokeText(name, a, v); x.fillStyle = '#fffaf0'; x.fillText(name, a, v)
    }
  }
  /** The part that moves: his way of the day, and he himself. */
  function moving(c: HTMLCanvasElement, v: Shown, size: number, r: number, a: Area) {
    c.width = c.height = size
    const x = c.getContext('2d')!, { to } = scale(size, a), p = poseAt(v.s, v.now)
    x.lineCap = x.lineJoin = 'round'; x.beginPath()
    for (const line of v.way()) line.forEach((q, i) => (i ? x.lineTo(...to(q)) : x.moveTo(...to(q))))
    x.strokeStyle = '#2a1b1066'; x.lineWidth = r * 0.42; x.stroke(); x.strokeStyle = '#ffe9b0d0'; x.lineWidth = r * 0.2; x.stroke()
    him(x, to([p.x, p.z]), p.heading, r)
  }
  /** Four times a second at most, and only when something on it is new. */
  function tick(at = false) {
    const t = performance.now()
    if (!at && t - last < 250) return
    const v = o.shown()
    if (!v) return
    last = t; land.trees()
    const p = poseAt(v.s, v.now), key = `${p.x.toFixed(1)},${p.z.toFixed(1)},${p.heading.toFixed(1)},${sheet.open},${known},${land.fresh},${Math.floor(v.now / 1_200_000)},${v.next?.trails?.key},${v.next?.other?.known}`
    if (!at && !more && key === was && v.s.built === state?.built && v.s.activity === state.activity) return // the rest of a state from the stream is new with it
    was = key; state = v.s; more = false
    const can = !!seenOf(v.s)
    whole.hidden = knows.hidden = !can
    if (!can) known = false
    whole.setAttribute('aria-pressed', String(!known)); knows.setAttribute('aria-pressed', String(known)); part.hidden = !known
    const sharp = Math.min(devicePixelRatio, 2), list = sheet.open ? big : small, size = Math.round((sheet.open ? square : round).clientWidth * sharp)
    if (!size) return
    const a = sheet.open ? look : { x: Math.round(p.x), z: Math.round(p.z), across: SMALL }
    still(list[0], v, size, sheet.open, a); moving(list[1], v, size, (sheet.open ? 11 : 8) * sharp, a)
  }
  const spot = (e: MouseEvent, of: HTMLElement, a: Area): Pt => { const r = of.getBoundingClientRect(); return [a.x + ((e.clientX - r.left) / r.width - 0.5) * a.across, a.z + ((e.clientY - r.top) / r.height - 0.5) * a.across] }
  const his = () => { const v = o.shown(), p = v && poseAt(v.s, v.now); return { x: p?.x ?? 0, z: p?.z ?? 0 } }
  round.onclick = e => o.fly(...spot(e, round, { ...his(), across: SMALL }))

  // The large map: drag it, zoom with the wheel or with two fingers. A click without a drag sends the camera there.
  let soon = 0
  const again = () => { soon ||= requestAnimationFrame(() => { soon = 0; tick(true) }) }
  /** The spot under the pointer stays where it is. */
  const zoom = (much: number, at?: Pt) => { const was = look.across, p = at ?? [look.x, look.z]; look.across = Math.min(FARTHEST, Math.max(NEAREST, was * much)); const k = look.across / was; look.x = p[0] + (look.x - p[0]) * k; look.z = p[1] + (look.z - p[1]) * k; again() }
  const fingers = new Map<number, { x: number; y: number }>()
  let far = 0
  square.onpointerdown = e => { if (!fingers.size) far = 0; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); square.setPointerCapture(e.pointerId) }
  square.onpointermove = e => {
    const f = fingers.get(e.pointerId)
    if (!f) return
    const k = look.across / square.clientWidth, x = e.clientX - f.x, y = e.clientY - f.y, other = [...fingers].find(([id]) => id !== e.pointerId)?.[1]
    if (other) { const long = Math.hypot(f.x - other.x, f.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y); if (now > 10) zoom(long / now, spot(e, square, look)) }
    far += Math.hypot(x, y); look.x -= (x * k) / fingers.size; look.z -= (y * k) / fingers.size
    Object.assign(f, { x: e.clientX, y: e.clientY }); again()
  }
  square.onpointerup = e => { if (!fingers.delete(e.pointerId) || fingers.size || far > 5) return; o.fly(...spot(e, square, look)); sheet.close() }
  square.onpointercancel = e => { fingers.delete(e.pointerId) }
  square.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.min(60, Math.max(-60, e.deltaY)) * 0.004), spot(e, square, look)) }, { passive: false })
  nearer.onclick = () => zoom(1 / 1.6); farther.onclick = () => zoom(1.6)
  const open = (on: boolean) => { if (on === sheet.open) return; if (on) { Object.assign(look, his(), { across: LARGE }); sheet.showModal(); (known ? knows : whole).focus(); tick(true) } else sheet.close() }
  sheet.onclose = () => tick(true)
  sheet.onclick = e => { if (e.target === sheet) open(false) }
  larger.onclick = () => open(true)
  shut.onclick = () => open(false)
  toHim.onclick = () => { o.back(); open(false) }
  whole.onclick = () => { known = false; tick(true) }
  knows.onclick = () => { known = true; tick(true) }
  addEventListener('keydown', e => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
    if (e.code === 'KeyM' && (sheet.open || !document.querySelector('dialog[open]'))) open(!sheet.open)
  })
  sheet.addEventListener('keydown', e => { if (e.code !== 'KeyM') e.stopPropagation() }) // the arrow keys do not move the camera behind it
  addEventListener('resize', () => tick(true))
  return {
    ready: Promise.resolve(), tick: () => tick(),
    picture(c, all, area, at) {
      const x = c.getContext('2d')!, k = c.width / area.across, to = ([a, b]: Pt): Pt => [(a - area.x + area.across / 2) * k, (b - area.z + area.across / 2) * k], id = String(++pictures)
      c.dataset.map = id
      const paint = () => { const wait = land.draw(x, c.width, area); things(x, k, to, all); if (at) him(x, to(at), 0.6, 7); return wait }
      const wait = paint()
      if (wait.length) void Promise.all(wait).then(() => { if (c.dataset.map === id) paint() }) // the ground comes a little later
    },
  }
}
let pictures = 0
