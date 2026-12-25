import { clockTime, DAY, dayNumber, HOUR } from '../shared/clock.ts'
import { sunAt } from '../shared/seasons.ts'
import { apply, bestTime, dayStart, type Break, type DaySum, type Mark, type Sum, type Thing } from '../shared/past.ts'
import { groundOf } from '../shared/craft.ts'
import type { Drawing, State, View } from '../shared/state.ts'
import type { LandMap } from './map.ts'
import type { lookBack } from './past.ts'
import type { places } from './known.ts'
import { paint } from './words.ts'

type Pt = [number, number]
/** What a picture is about: where it is, from how far, which side is its front, and since when it stands. */
export type Aim = { at: Pt; far: number; since: number; turn?: number; id?: string }
/** This file is a program of its own, and it has no land. So all that needs the land comes from the window. */
type Given = { map: LandMap; past: ReturnType<typeof lookBack>; own: boolean; name: string; state?: State; cover(on: boolean): void; picture(c: HTMLCanvasElement, v: View, of: Aim): Promise<void>; places: typeof places }
type Day = { d: number; n: number; sum: Sum; marks: Mark[]; fresh: string[]; news: Thing[] }

const css = `
#story { border: 0; outline: 0; padding: 0; margin: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; background: #1b1a17; color: #ece6da; overflow: hidden auto; font: 15px/1.5 -apple-system, system-ui, sans-serif }
#story .in { max-width: 1180px; margin: 0 auto; padding: 26px 24px 60px } #story header { display: flex; align-items: baseline; gap: 16px } #story header button { margin-left: auto } #story h1 { font-size: 26px; margin: 0 } #story h2 { font-size: 16px; margin: 38px 0 10px; color: #e6c79c }
#story button { background: #ffffff18; color: inherit; border: 0; border-radius: 6px; padding: 7px 14px; min-height: 40px; font: inherit; cursor: pointer } #story button:focus-visible, #story [tabindex]:focus-visible { outline: 2px solid #d9a86c; outline-offset: 2px } #story [aria-pressed=true] { background: #d9a86c; color: #1b1a17 }
#story .tiles { display: flex; flex-wrap: wrap; gap: 14px 44px; margin: 20px 0 0 } #story .tiles b { display: block; font-size: 30px; line-height: 1.2; font-weight: 600 } #story .tiles span, #story .q { color: #bdb5a6; font-size: 14px }
#story .day { display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); gap: 14px } #story .day canvas { width: 100%; display: block; border-radius: 10px; background: #2a2822; aspect-ratio: 1.6 } #story .day canvas + canvas { aspect-ratio: auto; height: 100%; object-fit: cover }
#story .about { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 12px 0 14px } #story .about p { flex: 1; min-width: 220px; margin: 0; overflow-wrap: anywhere }
#story .strip { display: flex; gap: 10px; overflow-x: auto; padding: 3px 3px 12px; scrollbar-width: thin; scrollbar-color: #ffffff40 transparent } #story .strip button { flex: none; width: 168px; padding: 6px 6px 8px; text-align: left; background: #ffffff0f; font-size: 13px; line-height: 1.35 } #story .strip canvas { width: 156px; height: 98px; border-radius: 4px; display: block; margin-bottom: 6px; background: #2a2822 } #story .strip [aria-pressed=true] { background: #d9a86c; color: #1b1a17 } #story .strip small { display: block; height: 2.7em; overflow: hidden; overflow-wrap: anywhere; opacity: .85; font-size: 13px }
#story .row { display: flex; gap: 8px; flex-wrap: wrap; margin: 0 0 14px } #story .many { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 20px 26px }
#story figure { margin: 0; position: relative } #story figcaption { display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 3px } #story figcaption b { font-weight: 600 } #story svg { display: block; width: 100%; overflow: visible; touch-action: pan-y } #story svg text { fill: #bdb5a6; font-size: 11px }
#story .tip { position: absolute; background: #f6f0e2; color: #2b2620; border-radius: 6px; padding: 4px 9px; font-size: 13px; pointer-events: none; white-space: nowrap; top: -12px; z-index: 1 } #story .tip b { margin-right: 6px }
#story .did { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; align-items: center; max-width: 720px } #story .did div { display: flex; align-items: center; gap: 8px; font-size: 14px } #story .did i { display: block; height: 16px; border-radius: 0 4px 4px 0; background: #cf8a3c; min-width: 2px }
#story .draws { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 16px } #story .draws canvas { width: 100%; border-radius: 4px; display: block } #story .draws p { margin: 5px 0 0; font-size: 14px; overflow-wrap: anywhere }
#story ul { list-style: none; margin: 0; padding: 0 } #story li { padding: 9px 0; border-top: 1px solid #ffffff1f; display: flex; gap: 16px } #story li > span:first-child { color: #bdb5a6; flex: none; width: 116px; font-size: 14px } #story .hand { font: 16px/1.5 Georgia, serif; white-space: pre-wrap; overflow-wrap: anywhere }
#story table { border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums } #story td, #story th { text-align: right; padding: 3px 9px; border-top: 1px solid #ffffff1f; font-weight: 400 } #story th { color: #bdb5a6 } #story details { margin-top: 16px; overflow-x: auto } #story summary { cursor: pointer; color: #bdb5a6; min-height: 32px }
@media (max-width: 700px) { #story .in { padding: 18px 16px 40px } #story .day { grid-template-columns: 1fr } #story .day canvas + canvas { height: auto; aspect-ratio: 1.6 } #story .many { grid-template-columns: 1fr 1fr; gap: 18px 16px } #story li { display: block } }`

function el<K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] { const e = document.createElement(name); Object.assign(e, o); e.append(...inside); return e }
const get = async <T>(path: string): Promise<T | null> => { try { const r = await fetch(path); return r.ok ? await r.json() as T : null } catch { return null } }
const NONE: Sum = { bars: {}, low: {}, skills: {}, did: {}, things: {}, made: 0, at: [0, 0], been: {} }
const big = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1)
const all = (s: Sum) => Object.values(s.things).flat()
/** What he made and what stands there now. Fires and heaps are in the record too, but he did not build them. */
const built = (s: Sum) => s.things.built ?? []
const nameOf = (t: Thing) => String(t.name ?? t.what ?? 'something')

/** Where most of his things stand. */
function middle(things: Thing[]): Pt | null {
  let best: Thing[] = []
  for (const t of things) { const near = things.filter(o => Math.hypot((o.x as number) - (t.x as number), (o.z as number) - (t.z as number)) < 7); if (near.length > best.length) best = near }
  return best.length ? [best.reduce((n, t) => n + (t.x as number), 0) / best.length, best.reduce((n, t) => n + (t.z as number), 0) / best.length] : null
}

const LIGHT = 6 // degrees of the sun over the land, so that a picture is not dark
const LEAST = 30, MOST = 160, EDGE = 5 // metres from side to side of the plan, and what is free round the things
/** What the picture of a day is about: the largest thing that is new, and of two as large the newest. Without one, his home. */
export function aimOf(news: Thing[], stands: Thing[], home: Pt | undefined, him: Pt): Aim {
  const time = (t: Thing) => Number(t.at) || 0, done = (t: Thing) => Number(!(Number(t.left) > 0)), spot = (t: Thing): Pt => [t.x as number, t.z as number]
  const thing = [...news].sort((a, b) => done(b) - done(a) || groundOf(b) - groundOf(a) || time(b) - time(a))[0], t = thing ?? stands.find(t => home && t.site && Math.hypot((t.x as number) - home[0], (t.z as number) - home[1]) < 0.5)
  return t ? { at: spot(t), far: 3.4 + 1.8 * Math.sqrt(groundOf(t)), since: thing ? time(thing) : 0, ...(typeof t.turn === 'number' && { turn: t.turn }), id: String(t.id) } : { at: home ?? middle(stands) ?? him, far: 10, since: 0 }
}
/** Which part of the land the plan shows. It is a square, and the page cuts it to w by h. mid: the middle, as long as all fits. */
export function planOf(stands: Pt[], mid: Pt, w: number, h: number): { x: number; z: number; across: number } {
  const wide = Math.min(1, w / h) || 1, high = Math.min(1, h / w) || 1, ends = (i: 0 | 1) => { const l = stands.map(p => p[i]); return [Math.min(...l) - EDGE, Math.max(...l) + EDGE] as const }
  if (stands.every(p => Math.abs(p[0] - mid[0]) + EDGE < (LEAST * wide) / 2 && Math.abs(p[1] - mid[1]) + EDGE < (LEAST * high) / 2)) return { x: mid[0], z: mid[1], across: LEAST }
  const [x0, x1] = ends(0), [z0, z1] = ends(1), across = Math.max(LEAST, (x1 - x0) / wide, (z1 - z0) / high)
  return across > MOST ? { x: mid[0], z: mid[1], across: MOST } : { x: (x0 + x1) / 2, z: (z0 + z1) / 2, across }
}

// ---- a small line over the days

const svg = (name: string, o: Record<string, string | number>, ...inside: (Node | string)[]) => { const e = document.createElementNS('http://www.w3.org/2000/svg', name); for (const k in o) e.setAttribute(k, String(o[k])); e.append(...inside); return e }
type Dot = { day: string; v: number | undefined }
/** Long lives have more days than points, so some days share one. */
function buckets(days: Day[], of: (s: Sum) => number | undefined, most = 180): Dot[] {
  const step = Math.ceil(days.length / most), out: Dot[] = []
  for (let i = 0; i < days.length; i += step) {
    const part = days.slice(i, i + step), v = part.map(d => of(d.sum)).filter(v => v !== undefined)
    out.push({ day: part.length > 1 ? `Days ${part[0]!.n} to ${part.at(-1)!.n}` : `Day ${part[0]!.n}`, v: v.length ? v.reduce((a, b) => a + b) / v.length : undefined })
  }
  return out
}
function chart(title: string, dots: Dot[], top: number, say: (v: number) => string, pick: ((i: number) => void)[]): HTMLElement {
  const W = 240, H = 74, x = (i: number) => (dots.length > 1 ? (i / (dots.length - 1)) * W : W / 2), y = (v: number) => H - (v / top) * H
  let path = '', pen = false
  dots.forEach((d, i) => { if (d.v === undefined) { pen = false; return } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.v).toFixed(1)}`; pen = true })
  const last = dots.findLast(d => d.v !== undefined), end = dots.lastIndexOf(last!), hair = svg('line', { y1: 0, y2: H, stroke: '#ece6da', 'stroke-width': 1, visibility: 'hidden' }), spot = svg('circle', { r: 4, fill: '#cf8a3c', stroke: '#1b1a17', 'stroke-width': 2, visibility: 'hidden' })
  const s = svg('svg', { viewBox: `0 0 ${W} ${H + 16}`, tabindex: 0, role: 'img', 'aria-label': `${title}: ${last ? say(last.v!) : 'nothing'} at the end. All numbers are in the table.` },
    ...[0, 0.5, 1].map(k => svg('line', { x1: 0, x2: W, y1: H - k * H, y2: H - k * H, stroke: '#38352e', 'stroke-width': 1 })),
    svg('path', { d: path, fill: 'none', stroke: '#cf8a3c', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), ...(last ? [svg('circle', { cx: x(end), cy: y(last.v!), r: 4, fill: '#cf8a3c', stroke: '#1b1a17', 'stroke-width': 2 })] : []), hair, spot,
    svg('text', { x: 0, y: H + 14 }, dots[0]?.day ?? ''), ...(dots.length > 1 ? [svg('text', { x: W, y: H + 14, 'text-anchor': 'end' }, dots.at(-1)!.day)] : []))
  const tip = el('div', { className: 'tip', hidden: true }), box = el('figure', {}, el('figcaption', {}, title, el('b', { textContent: last ? say(last.v!) : '' })), s, tip)
  let at = dots.length - 1
  // The line under the pointer shows on all charts of the group, so one day can be compared.
  const show = (i: number) => {
    const d = dots[i], on = !!d && d.v !== undefined
    for (const e of [hair, spot]) e.setAttribute('visibility', on ? 'visible' : 'hidden')
    tip.hidden = !on
    if (!on) return
    hair.setAttribute('x1', String(x(i))); hair.setAttribute('x2', String(x(i))); spot.setAttribute('cx', String(x(i))); spot.setAttribute('cy', String(y(d.v!)))
    tip.replaceChildren(el('b', { textContent: say(d.v!) }), d.day)
    tip.style.left = `${(x(i) / W) * 100}%`; tip.style.transform = `translateX(${-(x(i) / W) * 100}%)`
  }
  pick.push(show)
  const each = (i: number) => { at = Math.min(dots.length - 1, Math.max(0, i)); for (const p of pick) p(at) }
  s.addEventListener('pointermove', e => { const r = s.getBoundingClientRect(); each(Math.round((((e as PointerEvent).clientX - r.left) / r.width) * (dots.length - 1))) })
  s.addEventListener('pointerleave', () => { for (const p of pick) p(-1) })
  s.addEventListener('focus', () => each(at)); s.addEventListener('blur', () => { for (const p of pick) p(-1) })
  s.addEventListener('keydown', e => { const by = { ArrowLeft: -1, ArrowRight: 1 }[(e as KeyboardEvent).key]; if (by) { each(at + by); e.preventDefault() } })
  return box
}

let sheet: HTMLDialogElement | undefined
/** The page of his whole life: his days, what he made, how he was, and what he drew. */
export default async function story(o: Given) {
  if (!sheet) { document.head.append(el('style', { textContent: css })); sheet = el('dialog', { id: 'story' }); sheet.setAttribute('aria-label', 'His life'); document.body.append(sheet); sheet.addEventListener('keydown', e => e.stopPropagation()) }
  const box = sheet, inside = el('div', { className: 'in' }, el('p', { textContent: 'Loading his life.' }))
  let open = true
  box.replaceChildren(inside)
  box.onclose = () => { open = false; o.cover(false) }
  o.cover(true)
  box.showModal()
  const base = o.own ? 'admin/past/' : 'past/', [data] = await Promise.all([get<{ born: number; days: DaySum[]; breaks: Break[] }>(`${base}progress`).catch(() => null), o.map.ready])
  const shut = el('button', { textContent: 'Close', onclick: () => box.close() }), head = el('header', {}, el('h1', { textContent: `The life of ${(o.name || 'the raccoon').replace(/^The /, 'the ')}` }), shut)
  if (!data?.days.length) return inside.replaceChildren(head, el('p', { textContent: data ? 'There is no record yet.' : 'The record could not be read.' }))

  if (o.past.latest !== undefined && o.past.latest < data.born) return inside.replaceChildren(head, el('p', { textContent: 'His life begins in the morning.' }))
  let sum: unknown = NONE, had = new Set<string>(), whole = new Set<string>()
  const days: Day[] = data.days.map(r => {
    sum = apply(sum, r.sum)
    const s = sum as Sum, now = new Map(built(s).map(t => [String(t.id), t])), fresh = [...now].filter(([id]) => !had.has(id)).map(([, t]) => nameOf(t))
    const gone = [...had].filter(id => !now.has(id)).length
    const news = [...now].filter(([id, t]) => !had.has(id) || (!(Number(t.left) > 0) && !whole.has(id))).map(([, t]) => t) // also what he began on a day before and ended now
    had = new Set(now.keys()); whole = new Set([...now].filter(([, t]) => !(Number(t.left) > 0)).map(([id]) => id))
    const times = [...new Set(fresh)].map(f => { const n = fresh.filter(o => o === f).length; return n > 1 ? `${f} (${n})` : f })
    return { d: r.d, n: dayNumber(data.born, dayStart(r.d)), sum: s, marks: r.marks, news, fresh: [...(times.length ? [`New: ${times.join(', ')}`] : []), ...(gone ? [`${gone} ${gone === 1 ? 'thing' : 'things'} gone`] : [])] }
  }), last = days.at(-1)!
  const caption = (d: Day) => { const m = d.marks.filter(m => m.kind !== 'visit' && !/^Caught no /.test(m.text)).map(m => m.text); return [...d.fresh, ...m.filter(t => !/^built\b/i.test(t) || !d.fresh.length)].slice(0, 6).join('. ') || 'A quiet day' }

  // ---- the line of days
  const photo = el('canvas', { width: 960, height: 600 }), plan = el('canvas', { width: 640, height: 640 }), about = el('p'), visit = el('button', { textContent: 'Go to this day' }), strip = el('div', { className: 'strip' })
  let chosen = last
  const jobs: (() => Promise<void>)[] = []
  let busy = false
  /** One picture at a time, with a rest after it. */
  const work = async () => { if (busy) return; busy = true; while (jobs.length && open) { await jobs.shift()!().catch((e: unknown) => console.error('a picture of his life:', e)); await new Promise(r => setTimeout(r, 60)) } busy = false }
  async function shoot(c: HTMLCanvasElement, d: Day, ok = () => true) {
    const first = aimOf(d.news, [], undefined, d.sum.at), noon = dayStart(d.d) + 0.55 * DAY, end = Math.min(dayStart(d.d + 1), o.past.latest ?? Infinity) - 1000
    let t = Math.min(Math.max(noon, first.since + 60_000), end), v = await o.past.moment(t) // not before the new thing stood there
    if (v && sunAt(t, v.state).elevation < LIGHT) { // too dark to see it: then the last light in which he was at it already
      while (t > noon && sunAt(t, v.state).elevation < LIGHT) t -= HOUR / 4
      const lit = await o.past.moment(t)
      if (lit?.state.built.some(b => b.id === first.id)) v = lit
    }
    if (!v || !open || !ok()) return
    const home = o.places(v.state).find(p => /\b(house|home|hut|shelter|nest)\b/i.test(p.name))?.at
    await o.picture(c, v, d.news.length ? first : aimOf([], built(d.sum), home, [v.state.x, v.state.z]))
  }
  function choose(d: Day) {
    chosen = d; pick.value = String(days.indexOf(d))
    for (const b of strip.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.d === String(d.d)))
    about.replaceChildren(el('b', { textContent: `Day ${d.n}. ` }), `${caption(d)}.`)
    const stands = built(d.sum).length ? built(d.sum) : all(d.sum)
    o.map.picture(plan, d.sum.things, planOf(stands.map(t => [t.x as number, t.z as number]), middle(stands) ?? d.sum.at, plan.clientWidth, plan.clientHeight), d.sum.at)
    jobs.unshift(() => shoot(photo, d, () => chosen === d)); void work()
  }
  visit.onclick = () => { box.close(); void o.past.go(bestTime(chosen.d, chosen.marks)) }
  // The days on which something new stood there. When there are too many, some of them, spread over his life.
  const news = days.filter(d => d === days[0] || d === last || d.fresh.length || d.marks.some(m => m.kind === 'end' || m.kind === 'back')), some = news.length > 48 ? news.filter((d, i) => d === last || i % Math.ceil(news.length / 47) === 0) : news
  const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); const b = e.target as HTMLElement, d = days.find(d => String(d.d) === b.dataset.d)!; jobs.push(() => shoot(b.querySelector('canvas')!, d)) } void work() }, { root: strip, rootMargin: '0px 100px' })
  strip.append(...some.map(d => { const b = el('button', { onclick: () => choose(d) }, el('canvas', { width: 312, height: 196 }), el('b', { textContent: `Day ${d.n}` }), el('small', { textContent: caption(d) })); b.dataset.d = String(d.d); return b }))
  const pick = el('input', { type: 'range', min: '0', max: String(days.length - 1), value: String(days.length - 1), oninput: () => choose(days[Number(pick.value)]!) })
  pick.style.cssText = 'width:100%;height:28px;accent-color:#d9a86c;margin:0'; pick.setAttribute('aria-label', 'Choose a day')

  // ---- the numbers
  const lines = el('div'), row = el('div', { className: 'row' })
  function numbers(many: number) {
    for (const b of row.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.many === String(many)))
    const part = days.slice(-many), keys = (k: 'bars' | 'skills') => [...new Set(part.flatMap(d => Object.keys(d.sum[k])))], shared: ((i: number) => void)[] = []
    const things = Math.max(4, ...part.map(d => d.sum.made)), whole = (v: number) => String(Math.round(v))
    const did = new Map<string, number>()
    for (const d of part) for (const [k, n] of Object.entries(d.sum.did)) { const name = k === 'went behind a' ? 'went behind a tree' : k; did.set(name, (did.get(name) ?? 0) + n) } // the record keeps three words
    const most = [...did].sort((a, b) => b[1] - a[1]).slice(0, 12), skills = keys('skills')
    const head = ['Day', 'Made', ...keys('bars').map(big), ...skills.map(big)], rows = part.slice(-400).reverse()
    const table = el('details', {}, el('summary', { textContent: 'The same numbers as a table' }))
    table.ontoggle = () => { if (table.open && !table.querySelector('table')) table.append(el('table', {}, el('tr', {}, ...head.map(t => el('th', { textContent: t }))), ...rows.map(d => el('tr', {}, ...[d.n, d.sum.made, ...keys('bars').map(k => d.sum.bars[k] ?? ''), ...skills.map(k => (d.sum.skills[k] === undefined ? '' : Math.round(d.sum.skills[k]! * 100)))].map(v => el('td', { textContent: String(v) })))))) }
    lines.replaceChildren(
      el('div', { className: 'many' }, chart('Things he made', buckets(part, s => s.made), things, whole, shared), ...keys('bars').map(k => chart(big(k), buckets(part, s => s.bars[k]), 100, whole, shared))),
      ...(skills.length ? [el('h2', { textContent: 'What he is good at' }), el('div', { className: 'many' }, ...skills.map(k => chart(big(k), buckets(part, s => s.skills[k]), 1, v => `${Math.round(v * 100)} of 100`, shared)))] : []),
      el('h2', { textContent: 'What he did most' }), el('div', { className: 'did' }, ...most.flatMap(([k, n]) => { const i = el('i'); i.style.width = `${(n / most[0]![1]) * 80}%`; return [el('span', { textContent: big(k) }), el('div', {}, i, String(n))] })), table)
  }
  for (const [text, many] of [['His whole life', 1e6], ['Last 30 days', 30], ['Last 7 days', 7]] as const) { const b = el('button', { textContent: text, onclick: () => numbers(many) }); b.dataset.many = String(many); row.append(b) }

  // ---- his drawings, the names, and what only the page behind the scenes may show
  const draws = el('div', { className: 'draws' }), older = el('button', { textContent: 'Older drawings', hidden: true }), when = (at: number) => `Day ${dayNumber(data.born, at)}, ${clockTime(at)}`
  let from: number | undefined, drawn = 0
  older.onclick = async () => {
    const r = await get<{ at: number; list: Drawing[] }>(`past/drawings${from === undefined ? '' : `?before=${from}`}`)
    if (!r) return
    from = r.at; older.hidden = r.at === 0; drawn += r.list.length
    draws.append(...r.list.map(d => { const c = el('canvas', { width: 400, height: 300 }); paint(c, d); return el('div', {}, c, el('p', {}, d.title, el('br'), el('span', { className: 'q', textContent: when(d.at) }))) }))
    if (!drawn) draws.replaceWith(el('p', { className: 'q', textContent: 'No drawings yet.' }))
  }
  const list = (items: [string, string, boolean?][], none: string) => (items.length ? el('ul', {}, ...items.map(([a, b, hand]) => el('li', {}, el('span', { textContent: a }), el('span', { textContent: b, className: hand ? 'hand' : '' })))) : el('p', { className: 'q', textContent: none }))
  const named = days.flatMap(d => d.marks.filter(m => m.kind === 'name')).map(m => [when(m.at), m.text] as [string, string])
  const his = o.state ? (o.state as unknown as { seen?: { places?: Record<string, { at: number; name?: string }>; own?: { name: string }[] } }).seen : undefined
  for (const p of Object.values(his?.places ?? {})) if (p.name) named.push([when(p.at), p.name])
  for (const p of his?.own ?? []) named.push(['A place', p.name])
  const more: Node[] = []
  if (o.own) {
    type Text = { text: string; at: number }
    const [m, w] = await Promise.all([get<{ selves: Text[]; dreams: Text[] }>('admin/memory'), get<(Text & { is: string })[]>('admin/wishes')])
    const texts = (l: Text[]) => l.map(t => [when(t.at), t.text, true] as [string, string, boolean])
    more.push(el('h2', { textContent: 'How he sees himself' }), list(texts(m?.selves ?? []), 'Nothing yet.'), el('h2', { textContent: 'His dreams' }), list(texts([...(m?.dreams ?? [])].reverse().slice(0, 40)), 'No dreams yet.'),
      el('h2', { textContent: 'His wishes' }), list((w ?? []).map(t => [when(t.at), `${t.text} (${{ open: 'still open', done: 'came true', dropped: 'let go' }[t.is] ?? t.is})`]), 'No wishes yet.'))
  }
  const tile = (n: string | number, text: string) => el('div', {}, el('b', { textContent: typeof n === 'number' ? n.toLocaleString('en') : n }), el('span', { textContent: text }))
  inside.replaceChildren(head,
    el('div', { className: 'tiles' }, tile(last.n, last.n === 1 ? 'day old' : 'days old'), tile(last.sum.made, 'things he made'), tile(built(last.sum).length, 'of them stand there now'), tile(days.reduce((n, d) => n + (d.sum.did.drew ?? 0), 0), 'drawings'), tile(days.reduce((n, d) => n + d.marks.filter(m => m.kind === 'visit').length, 0), 'visits')),
    ...(data.breaks.length ? [el('p', { className: 'q', textContent: `His life was put back ${data.breaks.length === 1 ? 'once' : `${data.breaks.length} times`}: ${data.breaks.map(b => `from ${when(b.at)} to ${when(b.to)}`).join('; ')}. The days between stay in this record, but he does not remember them.` })] : []),
    el('h2', { textContent: 'His home, day by day' }), el('div', { className: 'day' }, photo, plan), el('div', { className: 'about' }, about, visit), pick, strip,
    el('h2', { textContent: 'How he was' }), row, lines, el('h2', { textContent: 'His drawings, the newest first' }), draws, older, el('h2', { textContent: 'Names he gave' }), list(named, 'He has given no names yet.'), ...more)
  numbers(1e6)
  choose(last)
  strip.scrollLeft = strip.scrollWidth
  for (const b of strip.children) seen.observe(b)
  older.click()
}
