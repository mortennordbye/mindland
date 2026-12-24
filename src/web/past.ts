import { clockTime, DAY, dayNumber, dayOf, HOUR, hourOf, MINUTE } from '../shared/clock.ts'
import type { Pt } from '../shared/land.ts'
import { type Been, dayStart, dayTo, indexAt, OFF, replay, wayOf, type DayRecord, type Life, type Mark, type Moment } from '../shared/past.ts'
import { sits } from '../shared/gestures.ts'
import { learn } from '../shared/kinds.ts'
import { live, SPEED, type State, type View } from '../shared/state.ts'
import { typing } from './keys.ts'
import { doing, lightOf, ofHim } from './words.ts'

type Kept = Omit<View, 'now' | 'cost'>
type Day = { d: number; list: Moment<Kept>[]; walks: { t: number; s: State }[]; events: Mark[]; marks: Mark[]; off: [number, number][]; been: Been; got: number; grows: boolean }
/** The moment that the window shows instead of now. rate: how fast the time goes. fresh: it is not the next moment after the last one. */
export type Then = { view: View; now: number; rate: number; fresh: boolean }

const KEEP = 8, RATES = [1, 10, 60]
const css = `
.past #talk, .past #letter, .past #post, .past #open-text, .past #sees, .past #cost, .past #next, .past #band { display: none !important }
.past::after { content: ""; position: fixed; inset: 0; box-shadow: inset 0 0 0 3px #d9a86c, inset 0 0 90px #3a2a1477; pointer-events: none; z-index: 1 }
#time .ways { display: flex; gap: 14px; margin: 11px 0 -8px } #time .ways button { background: none; border: 0; padding: 5px 0; min-height: 30px; color: #e6c79c; font: inherit; font-size: 14px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: #d9a86c80 }
#then { color: #e6c79c; margin-top: 7px } #then b { font-weight: 600 }
#past { grid-area: past; min-height: 64px; display: flex; align-items: center; gap: 8px 14px; background: #1b1a17e6; border-radius: 10px; padding: 7px 12px; font-size: 14px }
#past[hidden] { display: none }
#past button { background: #ffffff18; color: inherit; border: 0; border-radius: 6px; min-width: 36px; min-height: 36px; padding: 0 10px; font: inherit; cursor: pointer; white-space: nowrap } #past button:disabled { opacity: .4; cursor: default } #past [aria-pressed=true] { background: #d9a86c; color: #1b1a17 } #past .now { background: #f6f0e2; color: #2b2620 }
#past > div { display: flex; align-items: center; gap: 6px } #past label { white-space: nowrap; color: #cfc7b8 }
#past input[type=number] { color-scheme: dark; width: 62px; background: #ffffff18; color: inherit; border: 0; border-radius: 6px; padding: 6px 4px 6px 9px; min-height: 36px; font: inherit; font-size: 16px }
#past .lines { flex: 1; min-width: 180px; display: block; position: relative; padding: 0 9px }
#hours { position: relative; height: 24px; cursor: pointer; touch-action: none; border-radius: 6px } #hours::before { content: ""; position: absolute; inset: 7px 0; border-radius: 5px; background: var(--day) }
#hours i { position: absolute; top: 8px; width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: #f6f0e2; box-shadow: 0 0 0 2px #1b1a17; pointer-events: none } #hours i.big { background: #ffb35c } #hours i.ill, #hours i.end { background: #ff8a6b } #hours i.dream { background: #c9b6ff } #hours i.strange { background: #8fe0c8 }
#hours s { position: absolute; top: 7px; bottom: 7px; background: repeating-linear-gradient(45deg, #1b1a17 0 3px, #6b6558 3px 6px); pointer-events: none }
#hours b { position: absolute; top: 0; width: 4px; height: 24px; margin-left: -2px; border-radius: 2px; background: #fff; box-shadow: 0 0 0 2px #1b1a17; pointer-events: none }
#life { display: block; width: 100%; height: 20px; margin: 1px 0 0; accent-color: #d9a86c; cursor: pointer; background: none }
@container low (max-width: 1208px) { #past { flex-wrap: wrap } #past .lines { order: -1; flex-basis: 100% } #past .play { margin-left: auto } }
@container low (max-width: 519px) { #past { padding: 7px 10px; gap: 6px } #past button { padding: 0 8px } #past > div { gap: 4px } #past .word { display: none } #past input[type=number] { width: 56px } }
@media (pointer: coarse) { #time .ways button { min-height: 40px } }
@media (pointer: coarse) and (min-height: 501px) { #past button, #past input[type=number] { min-height: 40px } #hours { height: 40px; border: 8px solid transparent; border-width: 8px 0 } #life { height: 32px } }
@media (max-width: 700px) { #time .ways { gap: 0 12px; flex-wrap: wrap } }
@media (max-width: 519px) and (max-height: 640px) { .past #needs { display: none !important } /* the smallest phones have room for one of the two */ }`

const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(name); Object.assign(e, o); e.append(...inside); return e }
export const get = async <T>(path: string): Promise<T | null> => { const r = await fetch(path); return r.ok ? r.json() as Promise<T> : null }
const linkOf = (born: number, t: number) => `#day-${dayNumber(born, t)}-${clockTime(t).replace(':', '.')}`
const howFar = (from: number, to: number) => { const n = dayOf(to) - dayOf(from); return n === 0 ? 'earlier today' : n === 1 ? 'yesterday' : `${n} of his days ago` }

/**
 * Shows any moment of his life again. The window goes on to get the news from the world, and shows them when one comes back.
 * live: the newest view. changed: the page must be written again, with its lists when it is whole. own: the page behind the scenes is open.
 */
export function lookBack(o: { live(): { view: View; now: number } | undefined; changed(whole: boolean): void; own(): boolean }) {
  document.head.append(el('style', { textContent: css }))
  const days = new Map<number, Promise<Day | null>>()
  let life: Life | null = null, mine = false, on = false, playing = false, rate = 1, t = 0, day: Day | null = null, at = -1, view: View | null = null, fresh = false, call = 0, loading = false, painted = 0, note = '', backNow = false
  let dreams: Mark[] = [], lifeGot = 0

  // ---- the parts on the page
  const enter = el('button', { textContent: 'Look back', title: 'Go back in time. Key: T' }), story = el('button', { textContent: 'His life', title: 'How he has changed' }), then = el('p', { id: 'then', hidden: true }), said = el('b'), rest = el('span')
  then.append(said, rest); then.setAttribute('role', 'status')
  document.getElementById('last')!.before(then) // it stands where else the window says what he does
  document.getElementById('time')!.append(el('div', { className: 'ways' }, enter, story))
  const button = (text: string, label: string, f: () => void) => { const b = el('button', { textContent: text, title: label, onclick: f }); b.setAttribute('aria-label', label); return b }
  const back = button('\u2039', 'The day before. Key: Page Up', () => step(-1)), next = button('\u203a', 'The next day. Key: Page Down', () => step(1))
  const number = el('input', { type: 'number', min: '1', inputMode: 'numeric' }), many = el('span'), hours = el('div', { id: 'hours', tabIndex: 0 }), hand = el('b'), whole = el('input', { id: 'life', type: 'range', step: '1' })
  number.setAttribute('aria-label', 'Day of his life'); whole.setAttribute('aria-label', 'His whole life, day by day')
  hours.setAttribute('role', 'slider'); hours.setAttribute('aria-label', 'Hour of this day'); hours.setAttribute('aria-valuemin', '0'); hours.setAttribute('aria-valuemax', '1440')
  const play = button('\u25b6', 'Play. Key: P', () => run(!playing)), event = button('\u23ed', 'To the next event. Key: N', () => void nextEvent())
  const rates = RATES.map(r => button(`${r}\u00d7`, r === 1 ? 'As fast as it was' : `${r} times as fast`, () => { rate = r; paint() }))
  const bar = el('section', { id: 'past', hidden: true }, el('div', {}, back, el('label', {}, el('span', { className: 'word', textContent: 'Day ' }), number, ' ', many), next), el('div', { className: 'lines' }, hours, whole), el('div', { className: 'play' }, play, ...rates, event, Object.assign(button('Now', 'Back to now. Key: T', () => leave()), { className: 'now' })))
  bar.setAttribute('aria-label', 'Look back')
  document.getElementById('needs')!.after(bar)

  // ---- the record
  const first = () => (life?.days.length ? dayStart(life.days[0]![0]) : 0), today = () => dayOf(o.live()?.now ?? Date.now())
  const there = (d: number) => !!life && dayTo(life.days, d, 1) === d
  /** This day went on after its record was read. */
  const old = (r: Day) => r.grows && performance.now() - r.got > 3000
  function load(d: number): Promise<Day | null> {
    let p = days.get(d)
    if (p) { days.delete(d); days.set(d, p); return p }
    const grows = d >= today()
    p = get<DayRecord<Kept>>(`past/day?d=${d}&kinds`).then(r => {
      if (!r) return null
      const list = replay(r.lines); for (const m of list) learn(m.v.kinds)
      const seen = new Set<string>(), events: Mark[] = []
      for (const m of list) for (const e of m.v.state.events.slice(-12)) { const id = `${e.at} ${e.text}`; if (e.at >= dayStart(d) && !seen.has(id)) { seen.add(id); events.push({ ...e, text: ofHim(e.text), kind: 'first' }) } }
      return { d, list, walks: list.map(m => ({ t: m.t, s: m.v.state })), events: [...events, ...r.marks].sort((a, b) => a.at - b.at), marks: r.marks, off: r.off, been: r.been, got: performance.now(), grows }
    }).catch(() => null)
    days.set(d, p)
    void p.then(r => { if (!r) days.delete(d) })
    if (days.size > KEEP) days.delete(days.keys().next().value!)
    return p
  }
  async function readLife() { mine = o.own(); life = await get<Life>(`${mine ? 'admin/' : ''}past/life`).catch(() => null) ?? life; dreams = life?.marks.filter(m => m.kind === 'dream') ?? []; lifeGot = performance.now() }

  // ---- going there
  /** Shows a moment. A day without a record gives the nearest one that has, or the next one on the way there. hour: it keeps the hour. stay: the time goes on by itself. */
  async function go(to: number, way: -1 | 0 | 1 = 0, { hour = false, stay = false } = {}): Promise<void> {
    const now = o.live()
    if (!now) return
    const mark = ++call
    loading = true
    if (!life || !there(dayOf(to))) await readLife()
    if (mark !== call) return
    if (!life?.days.length) { loading = false; return tell(life ? 'There is no record yet.' : 'The record could not be read.') }
    if (to >= now.now - 1000) { loading = false; return leave() }
    to = Math.max(to, first())
    const d = dayTo(life.days, dayOf(to), way)
    if (d === undefined || (way > 0 && dayStart(d) >= now.now - 1000)) { loading = false; return leave() }
    if (d !== dayOf(to)) to = hour ? dayStart(d) + to - dayStart(dayOf(to)) : d > dayOf(to) ? dayStart(d) : dayStart(d + 1) - MINUTE
    if (to >= now.now - 1000) { loading = false; return leave() }
    const had = await days.get(d)
    if (had && old(had) && to > (had.list.at(-1)?.t ?? 0)) days.delete(d)
    const r = await load(d)
    if (mark !== call) return
    loading = false
    if (!r?.list.length) { playing = false; return tell('This day could not be read.') }
    // The record of this day begins later: the way back goes on to the day before.
    if (way < 0 && !hour && on && day?.d === d && to < r.list[0]!.t && t <= r.list[0]!.t && d > dayOf(first())) return go(dayStart(d) - MINUTE, -1)
    if (!on) { on = true; document.body.classList.add('past'); bar.hidden = then.hidden = false; enter.textContent = 'Back to now' }
    if (!stay || dayOf(t) !== d) fresh = true
    day = r; at = -1; note = ''
    t = Math.max(to, r.list[0]!.t)
    draw(); if (!location.hash.startsWith('#at-')) link(); paint()
  }
  function leave() {
    call++
    if (!on) return
    on = playing = loading = false; view = null; day = null
    document.body.classList.remove('past'); bar.hidden = then.hidden = true; enter.textContent = 'Look back'
    history.replaceState(null, '', location.pathname + location.search)
    backNow = true
    o.changed(true)
  }
  const tell = (text: string) => { note = text; if (on) paint(); else { then.hidden = !text; said.textContent = text; rest.textContent = ''; setTimeout(() => { if (!on) then.hidden = true }, 4000) } }
  const step = (n: -1 | 1) => void go(t + n * DAY, n, { hour: true })
  const run = (yes: boolean) => { playing = yes; if (yes) note = '' /* it was about the moment before */; link(); paint() }
  let linked = 0
  /** The address opens the same moment again. */
  function link() { const s = life && linkOf(life.born, t); if (!s || location.hash === s || performance.now() - linked < 400) return; linked = performance.now(); history.replaceState(null, '', s) }
  function fromLink() {
    const exact = /^#at-(\d{13})$/.exec(location.hash)
    if (exact) return void go(Number(exact[1]))
    const m = /^#day-(\d{1,6})-(\d\d)[.:](\d\d)$/.exec(location.hash), v = o.live()
    if (!m || !v || Number(m[2]) > 23 || Number(m[3]) > 59) return
    void go(dayStart(dayOf(v.view.state.born) + Number(m[1]) - 1) + Number(m[2]) * HOUR + Number(m[3]) * MINUTE + 500)
  }
  async function nextEvent() {
    if (!day || !life) return
    const mark = ++call, gone = () => call !== mark || !on
    for (let d: Day | null = day, from = t; d; ) {
      const e = [...d.events, ...dreams.filter(m => dayOf(m.at) === d!.d)].sort((a, b) => a.at - b.at).find(e => e.at > from + 500 && !/^(Walked|Stood)\b/.test(e.text))
      if (e) { await go(e.at + 50); note = e.text; return paint() }
      if (old(d)) { // newer events may be in the record by now
        days.delete(d.d)
        d = await load(d.d)
        if (gone()) return
        continue
      }
      if (performance.now() - lifeGot > 3000) { await readLife(); if (gone()) return }
      const n: number | undefined = life && dayTo(life.days, d.d + 1, 1)
      if (n === undefined) return leave()
      d = await load(n); from = 0
      if (gone()) return
    }
    loading = false; tell('This day could not be read.')
  }

  // ---- each frame
  function draw() {
    if (!day) return
    const was = at
    at = indexAt(day.list, t)
    const m = day.list[at] ?? day.list[0]!
    view = { ...m.v, now: t, cost: null, state: live(m.v.state, Math.max(m.t, Math.min(t, m.t + OFF))) }
    painted = performance.now()
    o.changed(at !== was)
  }
  const standing = () => day?.off.find(([a, b]) => t > a + OFF && t < b)
  function frame(dt: number): Then | null {
    if (!on || !view || !day) { if (!backNow) return null; backNow = false; const v = o.live(); return v ? { view: v.view, now: v.now, rate: 1, fresh: true } : null }
    if (playing && !loading) {
      t += dt * 1000 * rate
      const still = standing()
      if (still) { t = still[1]; fresh = true } // nothing happened then
      if (t >= (o.live()?.now ?? Infinity) - 500) { leave(); return null }
      if (dayOf(t) !== day.d) void go(t, 1, { stay: true })
      else if (day.grows && t > day.list.at(-1)!.t + 5000 && performance.now() - day.got > 5000) void go(t, 1, { stay: true })
      else if (rate > 1 && dayStart(day.d + 1) - t < rate * 20_000 && there(day.d + 1)) void load(day.d + 1)
      link()
    }
    const i = dayOf(t) === day.d ? indexAt(day.list, t) : at
    if (i !== at || (playing && performance.now() - painted > 250)) draw()
    paintHand()
    const was = fresh
    fresh = false
    return { view, now: view.now = dayOf(t) === day.d ? t : view.now, rate: playing ? rate : 1, fresh: was }
  }

  // ---- how it looks
  let shownDay = '', shownText = '', written = false // written: somebody types a day now
  function paintHand() {
    if (!life || !day) return
    const does = doing(view!.state, sits(view!.state, t)), text = `${clockTime(t)} ${loading} ${note} ${does}`
    if (text === shownText) return
    shownText = text
    document.getElementById('doing')!.textContent = does
    hand.style.left = `${(hourOf(t) / 24) * 100}%`
    hours.setAttribute('aria-valuenow', String(Math.floor(hourOf(t) * 60))); hours.setAttribute('aria-valuetext', clockTime(t))
    const left = life.breaks.find(b => t > b.to && t < b.at), still = standing()
    said.textContent = `The past, ${howFar(t, o.live()?.now ?? t)}. `
    rest.textContent = loading ? 'Loading.' : left ? 'This time was taken back later. He does not remember it.' : still ? 'The world stood still at this time.' : t < day.list[0]!.t + 1 && day.d === life.days[0]![0] ? 'His first moment.' : `${note || does}.`.replace(/\.\.$/, '.')
  }
  function paint() {
    if (!life || !day) return
    if (mine !== o.own()) void readLife().then(() => { shownDay = ''; paint() })
    const from = life.days[0]![0], to = today(), n = dayNumber(life.born, t), key = `${day.d} ${day.got} ${to} ${mine}`
    play.textContent = playing ? '\u23f8' : '\u25b6'; play.title = playing ? 'Pause. Key: P' : 'Play. Key: P'; play.setAttribute('aria-label', play.title)
    RATES.forEach((r, i) => rates[i]!.setAttribute('aria-pressed', String(r === rate)))
    shownText = ''; paintHand()
    if (!written) number.value = String(n)
    whole.min = String(from); whole.max = String(to); whole.value = String(day.d); whole.disabled = from === to
    if (key === shownDay) return
    shownDay = key
    number.max = String(dayNumber(life.born, dayStart(to))); many.textContent = `of ${number.max}`
    back.disabled = day.d <= from; next.disabled = false
    hours.style.setProperty('--day', lightOf(t, view?.state ?? life))
    const place = (at: number) => `${(Math.min(DAY, Math.max(0, at - dayStart(day!.d))) / DAY) * 100}%`
    hours.replaceChildren(
      ...day.off.map(([a, b]) => { const s = el('s'); s.style.left = place(a); s.style.width = `${((Math.min(b, dayStart(day!.d + 1)) - a) / DAY) * 100}%`; return s }),
      ...marks().map(m => { const i = el('i', { className: m.kind === 'first' || m.kind === 'made' || m.kind === 'name' ? 'big' : m.kind }); i.style.left = place(m.at); return i }), hand)
  }
  const marks = () => (day ? [...day.marks, ...dreams.filter(m => dayOf(m.at) === day!.d)] : [])

  // ---- hands and keys
  const hourAt = (e: PointerEvent, of: HTMLElement) => { const r = of.getBoundingClientRect(); return Math.min(0.9999, Math.max(0, (e.clientX - r.left) / r.width)) * DAY }
  const near = (e: PointerEvent) => { const w = hours.clientWidth, x = hourAt(e, hours); return marks().map(m => ({ m, far: (Math.abs(m.at - dayStart(day!.d) - x) / DAY) * w })).filter(q => q.far < 7).sort((a, b) => a.far - b.far)[0]?.m }
  let drag = false
  const seek = (to: number) => { if (!day) return; const end = o.live()?.now ?? Infinity; if (dayStart(day.d) + to >= end - 1000) return; t = dayStart(day.d) + to; note = ''; fresh = true; if (t < day.list[0]!.t) t = day.list[0]!.t; if (day.grows && t > day.list.at(-1)!.t) void go(t); else draw(); paint() }
  hours.onpointerdown = e => { drag = true; hours.setPointerCapture(e.pointerId); const m = near(e); seek(m ? m.at + 50 - dayStart(day!.d) : hourAt(e, hours)); if (m) { note = m.text; paint() } }
  hours.onpointermove = e => { if (drag) seek(hourAt(e, hours)); else hours.title = near(e)?.text ?? '' }
  hours.onpointerup = hours.onpointercancel = () => { drag = false; linked = 0; link() }
  hours.onkeydown = e => {
    const by = { ArrowLeft: -10, ArrowRight: 10, ArrowDown: -60, ArrowUp: 60 }[e.key]
    if (e.key === 'Home') seek(0); else if (by) void go(t + by * MINUTE, by < 0 ? -1 : 1); else return
    e.preventDefault(); e.stopPropagation()
  }
  whole.oninput = () => { const d = Number(whole.value); number.value = String(dayNumber(life!.born, dayStart(d))); void go(dayStart(d) + (t - dayStart(dayOf(t)))) }
  number.oninput = () => { written = true }; number.onblur = () => { written = false; paint() }
  number.onchange = () => { const n = Math.round(Number(number.value)); written = false; if (!life || !(n >= 1)) return paint(); void go(Math.min(dayStart(dayOf(life.born) + n - 1) + (t - dayStart(dayOf(t))), (o.live()?.now ?? Infinity) - MINUTE)) }
  number.onkeydown = e => { if (e.key === 'Enter') number.blur() }
  const start = () => void go((o.live()?.now ?? 0) - HOUR)
  enter.onclick = () => (on ? leave() : start())
  addEventListener('hashchange', fromLink)
  addEventListener('keydown', e => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return
    if (e.code === 'KeyT') return on ? leave() : start()
    if (!on) return
    if (e.code === 'KeyP') run(!playing)
    if (e.code === 'Comma' || e.code === 'Period') void go(t + (e.code === 'Comma' ? -HOUR : HOUR), e.code === 'Comma' ? -1 : 1)
    if (e.code === 'KeyN') void nextEvent()
    if (e.code === 'PageUp' || e.code === 'PageDown') { step(e.code === 'PageUp' ? -1 : 1); e.preventDefault() }
  })

  // ---- the way of the day, for the map
  let lately: { t: number; s: Pick<State, 'activity'> }[] = [], before: { way: Pt[][]; been: Been } = { way: [], been: {} }, wayDay = 0
  return {
    frame, fromLink, go, story, tell,
    get on() { return on },
    get latest() { return o.live()?.now },
    get now(): View | null { return on ? view : null },
    repaint: () => { if (on) paint() },
    get at() { return on ? Math.floor(t) : undefined },
    /** One moment, whole, without going there. */
    async moment(to: number): Promise<View | null> {
      const r = await load(dayOf(to)), m = r?.list[Math.max(0, indexAt(r.list, to))]
      return m ? { ...m.v, now: to, cost: null, state: live(m.v.state, Math.max(m.t, Math.min(to, m.t + OFF))) } : null
    },
    /** The moments of the day of this time, to play them again. */
    async reel(to: number): Promise<((now: number) => View) | null> {
      const had = await days.get(dayOf(to))
      if (had && old(had) && to > (had.list.at(-1)?.t ?? 0)) days.delete(had.d)
      const r = await load(dayOf(to))
      if (!r?.list.length) return null
      let i = -1, made = 0, v = {} as View
      return now => {
        const j = Math.max(0, indexAt(r.list, now)), m = r.list[j]!, t = performance.now()
        if (j !== i || t - made > 200 || now < v.now) { i = j; made = t; v = { ...m.v, now, cost: null, state: live(m.v.state, Math.max(m.t, Math.min(now, m.t + OFF))) } }
        v.now = now
        return v
      }
    },
    /** Each new view from the world. */
    news(v: View) {
      const d = dayOf(v.now)
      if (d !== wayDay) { lately = []; wayDay = d; setTimeout(() => void get<typeof before>('past/way').then(w => { if (w) before = w }).catch(() => undefined), 2500) }
      const last = lately.at(-1), a = v.state.activity
      if (last && last.s.activity.kind === a.kind && (a.kind !== 'walk' || (last.s.activity as typeof a).start === a.start)) return
      lately.push({ t: v.now, s: { activity: a } })
    },
    way: (): Pt[][] => (on && day ? wayOf(day.walks, t, SPEED) : [...before.way, ...wayOf(lately, o.live()?.now ?? 0, SPEED)]),
    get been() { return on && day ? day.been : before.been },
  }
}
