import type { Drawing, View } from '../shared/state.ts'
import { clockTime } from '../shared/clock.ts'
import type { Card, Of, Shot, Story, Thing } from '../shared/story.ts'
import { lookOf, paintCard, spoken } from './cards.ts'
import type { Stage } from './stage.ts'
import { paint } from './words.ts'

/** What the window gives: this file is a program of its own and has no land. reel: the moments of a day, to play again. film: only make the film and close. */
export type Given = { of: Of; n?: number; film?: boolean; own: boolean; since?: number; stage: Stage; reel(at: number): Promise<((now: number) => View) | null>; hear(v: View, now: number): void; record(): { tracks: MediaStreamTrack[]; end(): void }; cover(on: boolean): void; seen(s: Story | null): void }

const css = `
#wrapped { border: 0; padding: 0; margin: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; background: transparent; color: #fffaf0; overflow: hidden; font: 15px/1.4 "Avenir Next", "Segoe UI", system-ui, sans-serif; outline: 0; user-select: none; -webkit-user-select: none } #wrapped::backdrop { background: transparent }
.wraps > :not(#world, #wrapped) { opacity: 0 !important; pointer-events: none !important }
#wrapped canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: pointer; touch-action: manipulation } #wrapped.film { background: #0b0c22 } #wrapped.film canvas { object-fit: contain; cursor: default }
#wrapped .bar { position: absolute; left: 0; right: 0; top: 0; padding: max(10px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left)); display: grid; gap: 8px; pointer-events: none } #wrapped .bar > * { pointer-events: auto }
#wrapped .far { display: flex; gap: 4px; pointer-events: none !important } #wrapped .far i { flex: 1; height: 4px; border-radius: 2px; background: #0000003d; overflow: hidden } #wrapped .far b { display: block; height: 100%; width: 0; background: #fffaf0 }
#wrapped .row { display: flex; gap: 6px; align-items: center; pointer-events: none } #wrapped .row > * { pointer-events: auto } #wrapped .row .gap { flex: 1; pointer-events: none }
#wrapped button { background: #150b14b8; color: #fffaf0; border: 0; border-radius: 8px; min-height: 40px; min-width: 40px; padding: 0 13px; font: inherit; font-weight: 600; cursor: pointer; white-space: nowrap } #wrapped button[aria-pressed=true] { background: #fffaf0; color: #2b1420 } #wrapped button:focus-visible { outline: 3px solid #fffaf0; outline-offset: 2px; box-shadow: 0 0 0 2px #150b14 } #wrapped button:disabled { opacity: .55; cursor: default }
#wrapped .acts { position: absolute; left: 0; right: 0; bottom: 0; padding: 0 max(14px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left)); display: flex; flex-wrap: wrap; gap: 8px; justify-content: center } #wrapped .acts button { background: #fffaf0; color: #2b1420; min-height: 44px; padding: 0 18px } #wrapped .acts .soft { background: #150b14b8; color: #fffaf0 }
#wrapped .note { position: absolute; left: 0; right: 0; bottom: 14px; margin: 0 auto; width: max-content; max-width: 90vw; background: #150b14e0; border-radius: 8px; padding: 8px 14px; pointer-events: none } #wrapped .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) } #wrapped [hidden] { display: none }
#wrapped .others { display: flex; align-items: center; gap: 4px; margin-left: 8px } #wrapped .others[hidden] { display: none } #wrapped .which { background: #150b14b8; color: #fffaf0; border-radius: 8px; padding: 0 12px; line-height: 40px; font-weight: 600; white-space: nowrap } #wrapped .others button { font-size: 22px; line-height: 1 } #wrapped .others button:disabled { opacity: .35; cursor: default }
#wrapped .far i.new { margin-left: 6px } #wrapped .list { position: absolute; right: max(16px, env(safe-area-inset-right)); top: 76px; width: 310px; max-height: calc(100dvh - 92px); box-sizing: border-box; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #ffffff40 transparent; background: #150b14d9; border-radius: 10px; padding: 12px 8px 10px }
#wrapped .list h2 { margin: 0 8px 6px; font-size: 16px; color: #fffaf0 } #wrapped .list li { display: block; padding: 0; border: 0 } #wrapped .list ol { list-style: none; margin: 0; padding: 0 } #wrapped .list ol ol { margin: 0 0 6px 50px; font-size: 14px }
#wrapped .list button { display: flex; gap: 10px; width: 100%; min-height: 0; min-width: 0; padding: 5px 8px; background: none; border-radius: 6px; color: #d8cfc6; font-weight: 400; text-align: left; white-space: normal } #wrapped .list ol ol button { padding: 3px 8px; gap: 7px; color: #b9aea4 } #wrapped .list button:hover { background: #ffffff14 } #wrapped .list button:focus-visible { outline-offset: -2px; box-shadow: none }
#wrapped .list time { color: #a99d92; font-weight: 600; font-variant-numeric: tabular-nums } #wrapped .list ol ol time { font-weight: 400 } #wrapped .list button[aria-expanded=true], #wrapped .list .on { color: #fff; font-weight: 700 } #wrapped .list button[aria-expanded=true] time, #wrapped .list ol ol .on, #wrapped .list .on time { color: #ffd166; font-weight: 700 } #wrapped .list ol ol .on { font-weight: 400 }
#wrapped .list ol ol span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden } #wrapped .list .all { margin-top: 8px; padding-top: 9px; border-top: 1px solid #ffffff2a; border-radius: 0; color: #e6c79c; text-decoration: underline } #wrapped .list .back { position: sticky; top: -12px; z-index: 1; margin: 0 0 4px; padding: 9px 8px; background: #2b1c29; color: #e6c79c } #wrapped .list ol ol .day { color: #e6c79c; text-decoration: underline } #wrapped .did { display: none }
@media (min-width: 900px) { #wrapped .list:not([hidden]) ~ .acts { right: 334px } }
@media (max-width: 899px) { #wrapped .did { display: block } #wrapped .list { display: none } #wrapped .list.open { display: block; left: max(8px, env(safe-area-inset-left)); right: max(8px, env(safe-area-inset-right)); top: auto; bottom: max(8px, env(safe-area-inset-bottom)); width: auto; max-height: 50dvh; background: #150b14fa } #wrapped .list button { padding: 9px 8px } #wrapped .list ol ol button { padding: 8px } }
@media (max-width: 899px) and (orientation: landscape) { #wrapped .list.open { left: auto; width: 300px; top: 62px; max-height: none } }
@media (max-width: 519px) { #wrapped .far { gap: 2px } #wrapped .far i.new { margin-left: 3px } #wrapped .did { order: 8; margin-left: auto } #wrapped .row { flex-wrap: wrap } #wrapped .others { order: 7; margin: 0 } #wrapped .row { gap: 4px } #wrapped .row button { padding: 0 8px; font-size: 14px } #wrapped .acts button { padding: 0 12px } }`
const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(name); Object.assign(e, o); e.append(...inside); return e }
const get = async <T>(path: string): Promise<T | null | undefined> => { try { const r = await fetch(path); return r.ok ? await r.json() as T : undefined } catch { return undefined } }
const NAMES: [Of, string][] = [['day', 'Day'], ['away', 'While away'], ['season', 'Season'], ['year', 'Year']]
const TALL = [1080, 1920] as const, WIDE = [1200, 630] as const, FOOT = 'Mindland. He lives there on his own, also when nobody looks.'
const SLOW = 3200, AFTER = 1700 // ms: the end of a shot goes as fast as it was, and so long after it the shot ends

/** The moment that a shot shows after so many seconds. What took long goes by fast, and its end does not. */
export function timeAt(s: Shot, sec: number, seconds: number): { now: number; rate: number } {
  const long = seconds * 1000, t = sec * 1000, end = s.at + AFTER
  if (s.at - s.from <= long - AFTER) return { now: end - long + t, rate: 1 }
  const slow = end - SLOW, fast = long - SLOW, rate = (slow - s.from) / fast
  return t < fast ? { now: s.from + t * rate, rate } : { now: slow + t - fast, rate: 1 }
}

/** Is this scene in the list at the side? One that lost its only card has nothing to play. */
export const listed = (c: { day?: number }, i: number, cards: { scene?: number; line?: string }[]) => c.day !== undefined || cards.some(o => o.scene === i && o.line !== undefined)
let sheet: HTMLDialogElement | undefined
const drawn = new Map<number, HTMLCanvasElement>()
/** Wrapped: the cards of a story go on by themselves over the land of the window. */
export default async function wrapped(o: Given) {
  if (sheet?.open) return
  if (!sheet) { document.head.append(el('style', { textContent: css })); sheet = el('dialog', { id: 'wrapped' }); sheet.setAttribute('aria-label', 'Wrapped'); document.body.append(sheet) }
  const box = sheet, canvas = el('canvas'), c = canvas.getContext('2d')!, far = el('div', { className: 'far' }), acts = el('div', { className: 'acts', hidden: true }), live = el('p', { className: 'live' }), note = el('p', { className: 'note', hidden: true })
  live.setAttribute('aria-live', 'polite')
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let story: Story | null = null, cards: Card[] = [], at = 0, sec = 0, playing = true, open = true, aimed = -1, film: { rec: MediaRecorder; stop: boolean } | null = null, call = 0, reel: ((now: number) => View) | null = null, last = performance.now(), quiet: { v: View; now: number } | null = null, busy = false, of = o.of, ready = false

  // ---- the parts on the page
  const button = (text: string, label: string, f: () => void) => { const b = el('button', { textContent: text, title: label, onclick: () => { f() } }); b.setAttribute('aria-label', label); return b }
  const tabs = NAMES.filter(([k]) => k !== 'away' || o.since || o.of === 'away').map(([k, name]) => { const b = button(k === 'away' && !o.since ? '3 days' : name, { day: 'His last day', away: o.since ? 'While you were away' : 'His last three days', season: 'His season', year: 'His year' }[k], () => void load(k)); b.dataset.of = k; return b })
  const pause = button('\u23f8\ufe0e', 'Pause. Key: Space', () => play(!playing)), shut = button('\u2715', 'Close. Key: Escape', () => box.close())
  const earlier = button('\u2039', 'The one before. Key: Page Up', () => step(-1)), later = button('\u203a', 'The one after. Key: Page Down', () => step(1)), which = el('span', { className: 'which' })
  const others = el('div', { className: 'others', hidden: true }, earlier, which, later)
  const step = (by: number) => { const l = story?.others ?? [], to = l[l.indexOf(story?.which ?? -1) + by]; if (to !== undefined && !film) void load(of, to) }
  const panel = el('nav', { className: 'list', hidden: true, id: 'wrapped-list' }), did = button('All he did', 'The list of what he did', () => { opens(!panel.classList.contains('open')); if (panel.classList.contains('open')) (panel.querySelector<HTMLElement>('[aria-expanded=true]') ?? panel.querySelector('button'))?.focus() })
  const opens = (yes: boolean) => { panel.classList.toggle('open', yes); did.setAttribute('aria-expanded', String(yes)) } // on a narrow screen the list is behind this button
  did.classList.add('did'); did.hidden = true; did.setAttribute('aria-controls', panel.id); panel.setAttribute('aria-label', 'What he did')
  const bar = el('div', { className: 'bar' }, far, el('div', { className: 'row' }, ...tabs, others, did, el('span', { className: 'gap' }), pause, shut))
  box.className = ''
  box.replaceChildren(canvas, bar, panel, acts, live, note); note.setAttribute('role', 'status')
  const play = (yes: boolean) => { playing = yes; pause.textContent = yes ? '\u23f8\ufe0e' : '\u25b6\ufe0e'; pause.title = yes ? 'Pause. Key: Space' : 'Play. Key: Space'; pause.setAttribute('aria-label', pause.title) }
  const url = (k: Of | null, n?: number) => { const u = new URL(location.href); if (k) u.searchParams.set('wrapped', k); else u.searchParams.delete('wrapped'); if (k && n !== undefined) u.searchParams.set('n', String(n)); else u.searchParams.delete('n'); history.replaceState(null, '', u) }

  // ---- the list at the side: the scenes with their steps, or all things of the day
  let story1: { cards: Card[]; at: number } | null = null, one = 0, rows: { scene: HTMLElement; steps: HTMLElement; cards: HTMLElement[] }[] = [], lines: HTMLElement[] = [] // story1: the story waits there while one thing of the full list is played
  const time = (at: number) => el('time', { textContent: clockTime(at) })
  const row = (f: () => void, ...inside: (Node | string)[]) => el('button', { onclick: f }, ...inside)
  /** After a choice in the list. On a narrow screen it goes away, so that one sees him. */
  const chosen = () => { play(true); if (getComputedStyle(did).display !== 'none') { opens(false); box.focus() } }
  function scenes() {
    lines = []
    const s = story!, list = s.scenes!, all = s.things
    rows = list.map((c, i) => {
      const cuts = cards.flatMap((card, n) => (card.scene === i && card.line !== undefined ? [n] : [])), steps = el('ol', { hidden: true, id: `wrapped-scene-${i}` }), marks: HTMLElement[] = []
      for (const n of cuts) { const b = row(() => { go(n); chosen() }, time(cards[n]!.shot!.at), el('span', { textContent: cards[n]!.line! })); marks[n] = b; steps.append(el('li', {}, b)) }
      if (c.day !== undefined) steps.append(el('li', {}, Object.assign(row(() => { void load('day', c.day); chosen() }, `See all of day ${c.day}`), { className: 'day' })))
      const scene = row(() => { if (cuts.length) { go(cuts[0]!); chosen() } else marked(i) }, ...(c.day === undefined ? [time(c.at)] : []), el('span', { textContent: c.name }))
      scene.setAttribute('aria-controls', steps.id)
      return { scene, steps, cards: marks }
    })
    panel.replaceChildren(el('h2', { textContent: title() }), el('ol', {}, ...rows.flatMap((r, i) => (listed(list[i]!, i, cards) ? [el('li', {}, r.scene, r.steps)] : []))), ...(all?.length ? [Object.assign(row(() => { full(); lines[0]?.focus() }, `All ${all.length} things of this day`), { className: 'all' })] : []))
    marked()
  }
  const title = () => (story!.of === 'away' ? 'What he did, day by day' : story!.which === story!.now ? 'What he did today' : `What he did on day ${story!.which}`)
  function full() {
    const all = story!.things!
    rows = []
    lines = all.map((t, i) => row(() => { thing(i); chosen() }, time(t.at), el('span', { textContent: t.line })))
    panel.replaceChildren(Object.assign(row(() => { back(); scenes(); (rows.find(r => r.scene.getAttribute('aria-expanded') === 'true')?.scene ?? panel.querySelector('button'))?.focus() }, '\u2039 Back to the story'), { className: 'back' }), el('h2', { textContent: `All ${all.length} things of ${story!.which === story!.now ? 'today' : `day ${story!.which}`}` }), el('ol', {}, ...lines.map(b => el('li', {}, b))))
    panel.scrollTop = 0; marked()
  }
  /** Shows in the list which part is played now. scene: opens this one, also when it has no cut. */
  function marked(scene = cards[at]?.scene) {
    const set = (b: HTMLElement | undefined, on: boolean) => { if (!b) return; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); if (on && !panel.contains(document.activeElement)) b.scrollIntoView({ block: 'nearest' }) }
    rows.forEach((r, i) => { r.scene.setAttribute('aria-expanded', String(i === scene)); r.steps.hidden = i !== scene; const now = cards[at]?.line === undefined ? at - 1 : at; r.cards.forEach((b, n) => set(b, n === now)) })
    lines.forEach((b, i) => set(b, !!story1 && i === one))
  }
  const dayOfStory = (at: number) => `Day ${story!.which}, ${clockTime(at)}`
  /** Plays one thing of the full list. He goes on after it, until one chooses another one or goes back. */
  function thing(i: number) {
    const t: Thing | undefined = story!.things![i]
    if (!t) return
    story1 ??= { cards, at }; one = i
    cards = [{ kind: 'shot', theme: story1.cards.find(c => c.scene === t.scene)?.theme ?? 'moss', seconds: 5, top: dayOfStory(t.at), big: t.big, shot: t.shot }]
    aimed = -1; far.hidden = true; go(0)
  }
  function back() { if (!story1) return; cards = story1.cards; const n = story1.at; story1 = null; far.hidden = false; aimed = -1; go(n) }

  // ---- the story
  async function load(k: Of, n?: number) {
    const mark = ++call
    story1 = null; far.hidden = false; panel.hidden = did.hidden = true; opens(false)
    of = k; story = null; cards = []; at = 0; sec = 0; aimed = -1; ready = false; acts.hidden = true; far.replaceChildren()
    for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.of === k))
    if (!film) url(k, n)
    const s = await get<Story>(`${o.own ? 'admin/' : ''}past/wrapped?of=${k}${k === 'away' && o.since ? `&since=${Math.floor(o.since)}` : ''}${n === undefined ? '' : `&n=${n}`}`)
    if (mark !== call || !open) return
    story = s ?? null
    cards = s ? s.cards : [{ kind: 'words', theme: 'night', seconds: 60, top: 'Wrapped', big: s === null ? 'Nothing to tell yet' : 'The story could not be read', small: s === null ? 'Come back when he has lived a little.' : 'Try again in a moment.' }]
    if (o.film) cards = cards.filter(c => !c.private) // a film can go to others
    bars(!!s)
    if (s?.scenes?.length && !o.film) { panel.hidden = did.hidden = false; scenes() }
    const all = s?.others ?? [], i = all.indexOf(s?.which ?? -1)
    others.hidden = all.length < 2; earlier.disabled = i <= 0; later.disabled = i >= all.length - 1; which.textContent = !s ? '' : k === 'day' ? (s.which === s.now ? 'Today so far' : `Day ${s.which}`) : s.when
    if (s ? s.which !== s.now && i === all.filter(d => d !== s.now).length - 1 || k === 'away' : s === null && k === 'away') o.seen(s ?? null) // nothing was written down in that time: then the sign has nothing to show
    if (!box.contains(document.activeElement) || document.activeElement!.matches(':disabled')) box.focus() // the button that was pressed can be gone: the keys go on working
    play(true); go(0)
  }
  const bars = (yes: boolean) => far.replaceChildren(...(yes ? cards.map((c, i) => el('i', { className: i && c.scene !== cards[i - 1]!.scene ? 'new' : '' }, el('b'))) : []))
  function go(n: number) {
    if (!cards.length) return
    if (story1 && n) return void (story!.things![one + n] && thing(one + n)) // the thing before or after it
    if (n >= cards.length) { sec = cards.at(-1)!.seconds; return }
    at = Math.max(0, n); sec = 0; ready = false
    const card = cards[at]!, end = card.kind === 'end' && !film
    acts.hidden = !end; if (!film) marked(); live.textContent = spoken(card)
    ;[...far.children].forEach((e, i) => { (e.firstElementChild as HTMLElement).style.width = i < at ? '100%' : '0' })
    void prepare(at)
  }
  /** Gets the past and the land for a card. While a card of paper is shown, the next one can already get ready. */
  async function prepare(n: number): Promise<void> {
    const card = cards[n], mark = call
    if (!card) return
    if (card.drawing !== undefined && !drawn.has(card.drawing)) {
      const v = (await o.reel(card.drawing).catch(() => null))?.(card.drawing + 1000), d = (v?.state.drawings as Drawing[] | undefined)?.findLast(d => d.at <= card.drawing! + 2000)
      if (d) { const p = el('canvas', { width: 1000, height: 750 }); paint(p, d); drawn.set(card.drawing, p) }
    }
    if (card.shot && aimed !== n) {
      const s = card.shot, r = await o.reel(s.at).catch(() => null)
      if (mark !== call || !open || (n !== at && cards[at]?.shot)) return
      if (r) {
        const shown = await o.stage.aim(s, r(s.at), (size().w - right()) / size().h).catch((e: unknown) => void console.error('a shot of Wrapped:', e))
        if (mark !== call || !open || (n !== at && n !== at + 1) || cards[n] !== card) return
        if (shown === false && !story1) { cards.splice(n, 1); aimed = -1; bars(true); if (rows.length) scenes(); return n === at ? go(n) : prepare(n) } // the animal cannot be seen from anywhere, so the scene goes out. It stays in the full list
        reel = r; aimed = n
      } else if (n === at) { if (story1) { ready = true; return } return go(n + 1) } // this day cannot be read
    }
    if (n === at) { ready = true; if (cards[at + 1]?.shot && !card.shot) void prepare(at + 1); else if (cards[at + 1]?.shot) void o.reel(cards[at + 1]!.shot!.at).catch(() => null) }
  }

  // ---- each picture
  const size = () => (film ? { w: TALL[0], h: TALL[1], sharp: 1 } : { w: innerWidth, h: innerHeight, sharp: Math.min(devicePixelRatio, 1.5) })
  /** So many pixels at the right side are under the list. */
  const right = () => (film || panel.offsetWidth > innerWidth * 0.6 || !panel.offsetWidth ? 0 : panel.offsetWidth + 24)
  /** On a phone the open list is over the lower part: the heights between which one can see him. */
  const free = (): [number, number] | undefined => (!film && panel.offsetWidth > innerWidth * 0.6 ? [bar.offsetHeight, innerHeight - panel.offsetHeight] : undefined)
  function draw(dt: number) {
    const card = cards[at], z = size(), k = film ? 1 : Math.min(devicePixelRatio, 2), w = Math.round(z.w * k), h = Math.round(z.h * k), still = calm.matches && !film, side = right(), soft = !!card?.shot && !story1 && card.scene !== undefined && story?.of === 'day' && cards[at - 1]?.scene === card.scene // the next cut of the same scene
    if (film && soft && !ready) return // the picture before stays until this one is there
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (aimed === at && card?.shot) { aimed = -1; ready = false; void prepare(at) } }
    if (!card) { c.fillStyle = lookOf('night').back; c.fillRect(0, 0, w, h); return }
    let world: HTMLCanvasElement | undefined, rate = 1
    if (card.shot && ready && reel && aimed === at) {
      // The last card stays: its shot goes on from its beginning.
      const end = card.kind === 'end', m = timeAt(card.shot, end ? sec % card.seconds : sec, card.seconds), v = reel(m.now)
      rate = m.rate; quiet = { v, now: m.now }
      world = o.stage.draw(v, m.now, playing ? dt * rate : 0, sec, z, { still, soft, right: side, ...(free() && { free: free()! }) })
      o.hear(v, m.now)
    } else if (quiet) o.hear(quiet.v, quiet.now) // a time that stands still is silent
    const wait = !ready
    paintCard(c, w, h, card, sec, { ...(film && world ? { world } : {}), clear: !film, still, rate, right: side * k, ...(card.drawing !== undefined && drawn.has(card.drawing) ? { drawing: drawn.get(card.drawing)! } : {}), ...(film ? {} : { top: (bar.offsetHeight + 8) * k, bottom: acts.hidden ? 0 : (acts.offsetHeight + 14) * k }) })
    // A sheet of paper goes up from each new card. It also hides the land until all of it is there.
    const off = soft ? 1 : still ? (wait ? 0 : 1) : wait ? 0 : 1 - (1 - Math.min(1, sec / 0.55)) ** 3
    if (off < 1) { const l = lookOf(card.theme); c.fillStyle = l.hills[1]; c.fillRect(0, 0, w, h * (1 - off)); c.fillStyle = l.sun; c.fillRect(0, h * (1 - off) - h * 0.012, w, h * 0.012) }
  }
  function frame() {
    if (!open) return
    requestAnimationFrame(frame)
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), card = cards[at]
    last = now
    if (busy) return
    if (card && ready && playing) {
      sec += dt
      if (sec >= card.seconds && card.kind !== 'end' && at < cards.length - 1) go(at + 1)
      else if (sec >= card.seconds && film && !film.stop) { film.stop = true; film.rec.stop() }
      const b = far.children[at]?.firstElementChild as HTMLElement | null
      if (b) b.style.width = `${Math.min(100, (sec / cards[at]!.seconds) * 100)}%`
    }
    draw(dt)
  }

  // ---- what one can keep
  const name = (end: string) => `${(story!.name.normalize('NFD').replace(/[^\w]+/g, '') || 'raccoon').toLowerCase()}-${story!.id}.${end}`
  function give(blob: Blob, file: string) {
    const f = new File([blob], file, { type: blob.type })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) return void navigator.share({ files: [f] }).catch(() => undefined) // a phone has its own way to save and send
    const a = el('a', { href: URL.createObjectURL(blob), download: file }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  /** One picture with the real land and the main facts. */
  async function still([w, h]: readonly [number, number]) {
    if (!story || busy) return
    busy = true
    for (const b of acts.children) (b as HTMLButtonElement).disabled = true
    try {
      const p = el('canvas', { width: w, height: h }), view = story.view, r = view && await o.reel(view.at).catch(() => null), card: Card = { kind: 'end', theme: story.theme, seconds: 1, top: `${story.name}. ${story.when}`, big: story.title, rows: story.facts.map(name => ({ name })), ...(view && r && { shot: { from: view.at, at: view.at, x: view.x, z: view.z } }) }
      let world: HTMLCanvasElement | undefined
      if (view && r) {
        const v = r(view.at)
        await o.stage.aim(card.shot!, v, w / h)
        for (let i = 0; i < 3; i++) { world = o.stage.draw(v, view.at, 0, 0, { w, h, sharp: 1 }, { still: true, big: true }); if (i < 2) await new Promise(r => requestAnimationFrame(r)) } // the shadows and the water need a picture before
      }
      const c = p.getContext('2d')!
      paintCard(c, w, h, card, 9, { still: true, foot: /^His last /.test(`${story!.when}`) || /^His last /.test(story!.title) ? 'Mindland. He lived there on his own.' : FOOT, ...(world && { world }) })
      const blob = await new Promise<Blob | null>(done => p.toBlob(done, 'image/jpeg', 0.93))
      if (blob) give(blob, name('jpg').replace('.jpg', w > h ? '-wide.jpg' : '-tall.jpg'))
    } catch (e) { console.error('The picture could not be made:', e) } finally {
      busy = false; aimed = -1; ready = false; last = performance.now()
      for (const b of acts.children) (b as HTMLButtonElement).disabled = false
      void prepare(at)
    }
  }
  /** The whole story as a film, in real time, with the sounds of the land. */
  async function shoot() {
    const type = typeof MediaRecorder === 'undefined' ? undefined : ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t))
    if (!story || !type || !canvas.captureStream) { note.textContent = 'This browser cannot make a film.'; note.hidden = false; setTimeout(() => { note.hidden = true }, 5000); return }
    canvas.width = TALL[0]; canvas.height = TALL[1]
    const stream = canvas.captureStream(30), sound = o.record(); for (const t of sound.tracks) stream.addTrack(t)
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9_000_000 }), parts: Blob[] = [], mine = { rec, stop: false }
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    rec.onstop = () => { const whole = mine.stop; sound.end(); for (const t of stream.getVideoTracks()) t.stop(); film = null; note.hidden = true; box.classList.remove('film'); if (whole) give(new Blob(parts, { type: type.split(';')[0]! }), name(type.includes('mp4') ? 'mp4' : 'webm')); if (open) { aimed = -1; for (const e of [far, ...tabs, pause]) e.hidden = false; if (story?.scenes?.length) { panel.hidden = did.hidden = false; scenes() } go(cards.length - 1) } }
    cards = cards.filter(c => !c.private); bars(true); panel.hidden = did.hidden = true
    note.textContent = `The film is being made. It takes ${Math.round(cards.reduce((n, c) => n + c.seconds, 0) / 5) * 5} seconds. Keep this tab open.`; note.hidden = false
    film = mine; box.classList.add('film'); for (const e of [...tabs, pause]) e.hidden = true
    aimed = -1; play(true); rec.start(1000); go(0)
  }
  acts.append(...[['Tall picture', () => void still(TALL)], ['Wide picture', () => void still(WIDE)], ...(o.own ? [['Make a film', () => void shoot()]] as const : []), ['Again', () => go(0)]].map(([text, f]) => { const b = el('button', { textContent: text as string, onclick: f as () => void }); if (text === 'Again') b.className = 'soft'; return b }))

  // ---- hands and keys
  canvas.onclick = e => { if (film) return; const back = e.clientX < innerWidth * 0.3; go(back ? (sec > 1.5 && at ? at : at - 1) : at + 1) }
  box.onclick = () => { setTimeout(() => { if (open && !box.contains(document.activeElement)) box.focus() }) } // the window takes the focus from a button after a press (fly.ts), and the keys must go on working here
  box.onkeydown = e => {
    e.stopPropagation()
    if (e.metaKey || e.ctrlKey || e.altKey || film) return
    const on = e.target instanceof HTMLButtonElement
    if (e.key === 'PageUp') step(-1); else if (e.key === 'PageDown') step(1); else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !on)) go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === ' ' && !on) play(!playing); else return
    e.preventDefault()
  }
  box.oncancel = e => { if (panel.classList.contains('open')) { e.preventDefault(); opens(false); did.focus() } } // first the list goes away
  box.onclose = () => { open = false; call++; if (film) film.rec.stop(); url(null); document.body.classList.remove('wraps'); if (quiet) o.hear(quiet.v, quiet.now); o.stage.end(); o.cover(false) }
  o.cover(true); document.body.classList.add('wraps')
  box.showModal(); box.tabIndex = -1; box.focus()
  frame()
  await load(of, o.n)
  if (o.film && story && open) await shoot()
}
