import type { Drawing, View } from '../shared/state.ts'
import type { Card, Of, Shot, Story } from '../shared/story.ts'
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
@media (max-width: 519px) { #wrapped .row { flex-wrap: wrap } #wrapped .others { order: 9; width: 100%; margin: 4px 0 0 } #wrapped .row { gap: 4px } #wrapped .row button { padding: 0 8px; font-size: 14px } #wrapped .acts button { padding: 0 12px } }`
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
  const bar = el('div', { className: 'bar' }, far, el('div', { className: 'row' }, ...tabs, others, el('span', { className: 'gap' }), pause, shut))
  box.className = ''
  box.replaceChildren(canvas, bar, acts, live, note); note.setAttribute('role', 'status')
  const play = (yes: boolean) => { playing = yes; pause.textContent = yes ? '\u23f8\ufe0e' : '\u25b6\ufe0e'; pause.title = yes ? 'Pause. Key: Space' : 'Play. Key: Space'; pause.setAttribute('aria-label', pause.title) }
  const url = (k: Of | null, n?: number) => { const u = new URL(location.href); if (k) u.searchParams.set('wrapped', k); else u.searchParams.delete('wrapped'); if (k && n !== undefined) u.searchParams.set('n', String(n)); else u.searchParams.delete('n'); history.replaceState(null, '', u) }

  // ---- the story
  async function load(k: Of, n?: number) {
    const mark = ++call
    of = k; story = null; cards = []; at = 0; sec = 0; aimed = -1; ready = false; acts.hidden = true; far.replaceChildren()
    for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.of === k))
    if (!film) url(k, n)
    const s = await get<Story>(`${o.own ? 'admin/' : ''}past/wrapped?of=${k}${k === 'away' && o.since ? `&since=${Math.floor(o.since)}` : ''}${n === undefined ? '' : `&n=${n}`}`)
    if (mark !== call || !open) return
    story = s ?? null
    cards = s ? s.cards : [{ kind: 'words', theme: 'night', seconds: 60, top: 'Wrapped', big: s === null ? 'Nothing to tell yet' : 'The story could not be read', small: s === null ? 'Come back when he has lived a little.' : 'Try again in a moment.' }]
    if (o.film) cards = cards.filter(c => !c.private) // a film can go to others
    far.replaceChildren(...(s ? cards.map(() => el('i', {}, el('b'))) : []))
    const all = s?.others ?? [], i = all.indexOf(s?.which ?? -1)
    others.hidden = all.length < 2; earlier.disabled = i <= 0; later.disabled = i >= all.length - 1; which.textContent = !s ? '' : k === 'day' ? `Day ${s.which}` : s.when
    if (s ? i === all.length - 1 : s === null && k === 'away') o.seen(s ?? null) // nothing was written down in that time: then the sign has nothing to show
    play(true); go(0)
  }
  function go(n: number) {
    if (!cards.length) return
    if (n >= cards.length) { sec = cards.at(-1)!.seconds; return }
    at = Math.max(0, n); sec = 0; ready = false
    const card = cards[at]!, end = card.kind === 'end' && !film
    acts.hidden = !end; live.textContent = spoken(card)
    ;[...far.children].forEach((e, i) => { (e.firstElementChild as HTMLElement).style.width = i < at ? '100%' : '0' })
    void prepare(at)
  }
  /** Gets the past and the land for a card. While a card of paper is shown, the next one can already get ready. */
  async function prepare(n: number) {
    const card = cards[n], mark = call
    if (!card) return
    if (card.drawing !== undefined && !drawn.has(card.drawing)) {
      const v = (await o.reel(card.drawing).catch(() => null))?.(card.drawing + 1000), d = (v?.state.drawings as Drawing[] | undefined)?.findLast(d => d.at <= card.drawing! + 2000)
      if (d) { const p = el('canvas', { width: 1000, height: 750 }); paint(p, d); drawn.set(card.drawing, p) }
    }
    if (card.shot && aimed !== n) {
      const s = card.shot, r = await o.reel(s.at).catch(() => null)
      if (mark !== call || !open || (n !== at && cards[at]?.shot)) return
      if (r) { await o.stage.aim(s, r(s.at), size().w / size().h).catch((e: unknown) => console.error('a shot of Wrapped:', e)); if (mark !== call || !open || (n !== at && n !== at + 1)) return; reel = r; aimed = n } else if (n === at) return go(n + 1) // this day cannot be read
    }
    if (n === at) { ready = true; if (cards[at + 1]?.shot && !card.shot) void prepare(at + 1); else if (cards[at + 1]?.shot) void o.reel(cards[at + 1]!.shot!.at).catch(() => null) }
  }

  // ---- each picture
  const size = () => (film ? { w: TALL[0], h: TALL[1], sharp: 1 } : { w: innerWidth, h: innerHeight, sharp: Math.min(devicePixelRatio, 1.5) })
  function draw(dt: number) {
    const card = cards[at], z = size(), k = film ? 1 : Math.min(devicePixelRatio, 2), w = Math.round(z.w * k), h = Math.round(z.h * k), still = calm.matches && !film
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (aimed === at && card?.shot) { aimed = -1; ready = false; void prepare(at) } }
    if (!card) { c.fillStyle = lookOf('night').back; c.fillRect(0, 0, w, h); return }
    let world: HTMLCanvasElement | undefined, rate = 1
    if (card.shot && ready && reel && aimed === at) {
      // The last card stays: its shot goes on from its beginning.
      const end = card.kind === 'end', m = timeAt(card.shot, end ? sec % card.seconds : sec, card.seconds), v = reel(m.now)
      rate = m.rate; quiet = { v, now: m.now }
      world = o.stage.draw(v, m.now, playing ? dt * rate : 0, sec, z, { still })
      o.hear(v, m.now)
    } else if (quiet) o.hear(quiet.v, quiet.now) // a time that stands still is silent
    const wait = !ready
    paintCard(c, w, h, card, sec, { ...(film && world ? { world } : {}), clear: !film, still, rate, ...(card.drawing !== undefined && drawn.has(card.drawing) ? { drawing: drawn.get(card.drawing)! } : {}), ...(film ? {} : { top: (bar.offsetHeight + 8) * k, bottom: acts.hidden ? 0 : (acts.offsetHeight + 14) * k }) })
    // A sheet of paper goes up from each new card. It also hides the land until all of it is there.
    const off = still ? (wait ? 0 : 1) : wait ? 0 : 1 - (1 - Math.min(1, sec / 0.55)) ** 3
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
    rec.onstop = () => { const whole = mine.stop; sound.end(); for (const t of stream.getVideoTracks()) t.stop(); film = null; note.hidden = true; box.classList.remove('film'); if (whole) give(new Blob(parts, { type: type.split(';')[0]! }), name(type.includes('mp4') ? 'mp4' : 'webm')); if (open) { aimed = -1; for (const e of [far, ...tabs, pause]) e.hidden = false; go(cards.length - 1) } }
    cards = cards.filter(c => !c.private); far.replaceChildren(...cards.map(() => el('i', {}, el('b'))))
    note.textContent = `The film is being made. It takes ${Math.round(cards.reduce((n, c) => n + c.seconds, 0) / 5) * 5} seconds. Keep this tab open.`; note.hidden = false
    film = mine; box.classList.add('film'); for (const e of [...tabs, pause]) e.hidden = true
    aimed = -1; play(true); rec.start(1000); go(0)
  }
  acts.append(...[['Tall picture', () => void still(TALL)], ['Wide picture', () => void still(WIDE)], ...(o.own ? [['Make a film', () => void shoot()]] as const : []), ['Again', () => go(0)]].map(([text, f]) => { const b = el('button', { textContent: text as string, onclick: f as () => void }); if (text === 'Again') b.className = 'soft'; return b }))

  // ---- hands and keys
  canvas.onclick = e => { if (film) return; const back = e.clientX < innerWidth * 0.3; go(back ? (sec > 1.5 && at ? at : at - 1) : at + 1) }
  box.onkeydown = e => {
    e.stopPropagation()
    if (e.metaKey || e.ctrlKey || e.altKey || film) return
    const on = e.target instanceof HTMLButtonElement
    if (e.key === 'PageUp') step(-1); else if (e.key === 'PageDown') step(1); else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !on)) go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === ' ' && !on) play(!playing); else return
    e.preventDefault()
  }
  box.onclose = () => { open = false; call++; if (film) film.rec.stop(); url(null); document.body.classList.remove('wraps'); if (quiet) o.hear(quiet.v, quiet.now); o.stage.end(); o.cover(false) }
  o.cover(true); document.body.classList.add('wraps')
  box.showModal(); box.tabIndex = -1; box.focus()
  frame()
  await load(of, o.n)
  if (o.film && story && open) await shoot()
}
