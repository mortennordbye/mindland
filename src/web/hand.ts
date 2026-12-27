/** The hand of the owner in the window: a click on a thing opens a small menu, and from a list one puts things on the ground. It is a part of the admin page, so a visitor never gets this file. The world does the act: src/server/hand.ts. */
import type { Ask, GIFTS } from '../server/hand.ts'
import type { Deed } from '../shared/hand.ts'
import { clockTime, dayNumber } from '../shared/clock.ts'
import { design, distanceTo, homesOf, HU, HV, level, local, standing, within, type Built } from '../shared/made.ts'
import { some } from '../shared/craft.ts'
import { learn, type Kinds } from '../shared/kinds.ts'
import { poseAt, type State } from '../shared/state.ts'
import { openLand } from '../shared/terrain.ts'
import { LIST_STYLE, openList, type El } from './handlist.ts'
import { openPhotos, pictureOf, type Kit } from './photos.ts'
import type { Grove } from '../shared/grove.ts'
import { putFelled, putGrove } from '../shared/land.ts'

type V3 = [number, number, number]
/** What the hand needs of the window. x and y are pixels of the page. changed: the list or the button changed. */
export type Eye = { canvas: HTMLCanvasElement; ray(x: number, y: number): { from: V3; way: V3 }; screen(p: V3): [number, number] | null; world(): { s: State; now: number; kinds?: Kinds; grove?: Grove | undefined } | undefined; kit(): Kit; changed(): void }
export type Hit = { x: number; z: number; of?: string }
type Shown = { of?: string; name?: string; acts?: Button[]; sky: Button[]; put: typeof GIFTS; pocket: { id: string; name: string }[]; waits: string[]; today: number; most: number; log: (Deed & { undo: boolean })[] }
type Button = { act: string; label: string; no?: string }

/** Which part of a home is at this point: the roof is above, a wall is at its side, and the floor is between them. */
function partAt(s: State, id: string, x: number, y: number, z: number): Built {
  const h = homesOf(s.built).find(h => h.id === id)!, [u, v] = local(h, x, z), of = (what: Built['what'], side?: string) => h.parts.find(p => p.what === what && (!side || p.side === side))
  if (h.kind === 'shelter') return of('cover') ?? h.parts[0]!
  const side = Math.abs(u) / HU > Math.abs(v) / HV ? (u < 0 ? 'left' : 'right') : v < 0 ? 'back' : 'front'
  return (y - level(h) > 1.65 ? of('roof', u < 0 ? 'left' : 'right') ?? of('beams') : side === 'front' && u > -1.1 && u < 0.1 ? of('door') : undefined) ?? (Math.max(Math.abs(u) / HU, Math.abs(v) / HV) > 0.8 ? of('wall', side) : undefined) ?? of('floor') ?? h.parts.toSorted((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]!
}
/** What lies under the mouse: the first thing on the way of the look, else the ground. */
export function pick(s: State, { from, way }: { from: V3; way: V3 }, only = false): Hit | undefined {
  // Small things are easier to hit when the way of the look only has to come near them.
  let small: { of: string; x: number; z: number; t: number } | undefined, least = 1
  const near = (of: string, x: number, y: number, z: number, r: number) => { const t = (x - from[0]) * way[0] + (y - from[1]) * way[1] + (z - from[2]) * way[2], d = Math.hypot(from[0] + way[0] * t - x, from[1] + way[1] * t - y, from[2] + way[2] * t - z) / (r + 0.012 * t); if (t > 0 && d < least) { least = d; small = { of, x, z, t } } }
  if (!only) {
    for (const i of s.items) if (i.id !== s.holding) { const on = s.built.find(b => b.id === i.on); near(`items:${i.id}`, i.x, standing(s.built, i.x, i.z) + 0.08 + ((on && design(on.what).surface) ?? 0), i.z, 0.16) }
    for (const h of s.heaps) if (!h.in) near(`heaps:${h.id}`, h.x, standing(s.built, h.x, h.z) + 0.12, h.z, 0.3)
  }
  const homes = homesOf(s.built), loose = s.built.filter(b => !b.held && !b.site)
  for (let t = 0.3, step = 0.06; t < 140; t += step, step = Math.min(0.3, 0.05 + t * 0.006)) {
    const x = from[0] + way[0] * t, y = from[1] + way[1] * t, z = from[2] + way[2] * t
    if (small && t > small.t - 0.05) return small
    if (y > 80) return
    const g = standing(s.built, x, z)
    if (!only) {
      const b = loose.find(b => Math.abs(b.x - x) < 2.5 && Math.abs(b.z - z) < 2.5 && distanceTo(b, x, z) < 0.04 && y < g + highOf(b))
      if (b) return { x, z, of: `built:${b.id}` }
      const h = homes.find(h => Math.abs(h.x - x) < 4 && Math.abs(h.z - z) < 4 && within(h, x, z, 0.12) && y < (h.kind === 'house' ? level(h) + 2.9 - 1.2 * (Math.abs(local(h, x, z)[0]) / HU) : standing(s.built, h.x, h.z) + 1.25 - 0.8 * Math.max(0, -local(h, x, z)[1])))
      if (h) return { x, z, of: `built:${partAt(s, h.id, x, y, z).id}` }
    }
    if (y <= g) return { x, z }
  }
  return
}
const highOf = (b: Built) => { const D = design(b.what); return b.what === 'bed of leaves' ? 0.22 : Math.max(0.3, (D.surface ?? 0) + 0.12, D.seat && b.what !== 'swing' ? D.seat + 0.35 : 0, b.what === 'garden bed' ? 0.35 : b.what === 'mailbox' ? 1.2 : 0) }

const STYLE = `
  .acts { display: flex; flex-wrap: wrap; gap: 6px } .acts button, #menu .go { background: #f6f0e2; color: #2b2620; border: 0; border-radius: 8px; padding: 7px 13px } .acts button:disabled { background: #38342c; color: #bdb5a6; cursor: default } .soft { background: #38342c; color: #ece6da; border: 0; border-radius: 8px; padding: 7px 13px }
  #hand .item .soft { padding: 3px 10px; margin: 6px 0 0 } #hand .item.undone { opacity: .6 }
  @media (pointer: coarse) { .acts button, #menu .go, .soft { min-height: 40px } }`
const OVER = `
  * { box-sizing: border-box } [hidden] { display: none !important }
  :host { position: fixed; inset: 0; z-index: 2; pointer-events: none; color: #ece6da; font: 15px/1.5 -apple-system, system-ui, sans-serif }
  button, input { font: inherit; color: inherit } button { cursor: pointer } :focus-visible { outline: 2px solid #d9a86c; outline-offset: 2px } p { margin: 0 }
  #menu { position: absolute; z-index: 5; width: 276px; background: #1b1a17f2; border-radius: 10px; padding: 13px; pointer-events: auto; max-height: calc(100vh - 32px); overflow: auto; scrollbar-width: thin; scrollbar-color: #ffffff40 transparent }
  #menu .what { display: flex; gap: 10px; align-items: center; margin: 0 24px 10px 0 } #menu .what > i { width: 64px; height: 64px; flex: none; background: #2a2822; border-radius: 8px; padding: 2px } #menu .what > i:has([hidden]) { display: none } #menu .what div { min-width: 0 } #menu small { color: #bdb5a6; font-size: 13px }
  #menu h2 { font-size: 17px; line-height: 1.3; color: #ece6da; margin: 0; overflow-wrap: anywhere } #menu .x { position: absolute; right: 8px; top: 8px; width: 30px; height: 30px; background: none; border: 0; color: #bdb5a6; font-size: 20px; line-height: 1 }
  #menu p { margin: 8px 0 0; color: #cfc7b8; font-size: 14px } #menu .bad, #hint .bad { color: #ffb08f } #menu .foot { display: flex; gap: 8px; margin-top: 12px }
  #ring { position: absolute; width: 64px; height: 28px; margin: -14px 0 0 -32px; border: 2px solid #f0c98e; border-radius: 50%; box-shadow: 0 0 0 1px #0006, inset 0 0 10px #f0c98e55 }
  #side { position: absolute; right: 16px; top: 232px; bottom: 87px; width: 452px; display: flex; flex-direction: column } #side #list { position: relative; flex: 1; min-height: 0 }
  #hint { position: fixed; left: 50%; top: 70px; transform: translateX(-50%); width: max-content; max-width: min(560px, calc(100vw - 32px)); background: #1b1a17f2; border-radius: 8px; padding: 9px 16px; font-size: 14px; pointer-events: auto } #hint .soft { padding: 3px 10px; margin: -3px -6px -3px 12px }
  .over #side { top: 64px; bottom: 84px; width: 480px } .over #hint { top: 228px; left: calc(50vw - 75px); max-width: max(280px, calc(100vw - 860px)) }
  @media (max-height: 800px) { #side { bottom: 84px } } @media (max-width: 900px) { #side, .over #side { width: calc(100vw - 378px) } .over #side { bottom: 236px } }
  @media (max-width: 700px), (max-height: 500px) { #side, .over #side, .past #side { left: 16px; right: 16px; top: auto; bottom: max(16px, env(safe-area-inset-bottom)); width: auto; max-width: 460px; margin-left: auto; gap: 8px } #side #list { flex: 0 1 auto } #hint, .over #hint { position: static; transform: none; align-self: center; max-width: 100% } .moves #list { display: none } }
  @media (max-width: 700px) { .past #side { bottom: 270px } }${LIST_STYLE}`

/** eye: the picture. The hand is on while its button is pressed, and while the admin page is open. page: where the look of the page "Hand" goes. */
export function openHand(eye: Eye, behind: ShadowRoot, el: El) {
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' }), all = el('div'), side = el('div'), hint = el('div'), ring = el('div')
  side.id = 'side'; hint.id = 'hint'; ring.id = 'ring'; hint.setAttribute('role', 'status')
  behind.append(el('style', '', STYLE)); root.append(el('style', '', STYLE + OVER), all); all.append(ring, side); side.append(hint); document.body.append(host)
  let menu: HTMLElement | undefined, moving: { of: string; name: string } | undefined, spot: Hit | undefined, mouse: { x: number; y: number } | undefined, note: { text: string; bad: boolean; undo?: number | undefined } | undefined
  let shown = 0, page: HTMLElement | undefined, born = 0, on = false, admin = false, past = false, listed = false, turns = false, later: ReturnType<typeof setTimeout> | undefined, filled = 0, answer: ((yes: boolean) => void) | undefined, line = Promise.resolve(), last = { x: 0, y: 0, t: -1e9 }
  const busy = new Set<string>() // what is on its way to the world
  const photos = openPhotos(eye.kit), list = openList(el, photos, { changed: () => { note = undefined; paint() }, shut: () => shut(), put: () => { const at = spot && eye.screen([spot.x, standing(world()?.s.built ?? [], spot.x, spot.z), spot.z]); if (spot) lay(spot, ...(at ?? [innerWidth / 2 - 140, innerHeight / 3])) } })
  side.append(list.box)
  /** The world as the window shows it, and nothing in the past. This file is in a program of its own beside the window, so it opens the land for itself. */
  const world = () => { const w = eye.world(); if (w) { openLand(w.s.land); putFelled(w.s.woods); putGrove(w.grove); learn(w.kinds) } return w }
  const works = () => !past && (on || admin)
  const close = () => { menu?.remove(); menu = undefined; shown++; answer?.(false) }
  const get = async (of?: string, at?: number) => { const r = await fetch(`admin/hand?${new URLSearchParams({ ...(of && { of }), ...(at !== undefined && { at: String(at) }) })}`).catch(() => undefined); return r?.ok ? (r.json() as Promise<Shown>).catch(() => null) : null }
  const post = async (act: Ask): Promise<{ done?: string; ask?: string; waits?: string; no?: string }> => {
    try {
      const r = await fetch('admin/hand', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: JSON.stringify(act) }) })
      return r.ok || r.status === 409 ? await r.json() as object : { no: 'It did not work.' }
    } catch { return { no: 'No contact with the world.' } }
  }
  const button = (text: string, cls: string, what: () => void, no?: string) => { const b = el('button', cls, text) as HTMLButtonElement; b.disabled = !!no; if (no) b.title = no; b.onclick = what; return b }

  // ---- what stands on the page

  /** The list, the line above and the ring, as they are now. */
  function paint() {
    const c = !past && list.chosen, busy = !past && (moving || c || spot), what = list.label().replace(/^1 /, ''), many = /^\d/.test(what), touch = matchMedia('(pointer: coarse)').matches, press = touch ? 'Press' : 'Click', esc = (t: string) => (touch ? '' : ` Esc: ${t}`)
    const open = listed && !past
    if (open !== !list.box.hidden) { list.box.hidden = !open; if (open) void fill() }
    all.classList.toggle('over', admin); all.classList.toggle('moves', !!moving); all.classList.toggle('past', past)
    list.fix(!!spot)
    const text = past ? (on && !admin ? 'This is the past. The hand works only now.' : '') : note ? note.text : moving ? `${press} where the ${moving.name.toLowerCase()} goes.${esc('leave it there.')}`
      : c && spot ? `Press "Put here", or ${press.toLowerCase()} on another place.${esc('put it back in the list.')}` : c ? `${press} where the ${what} ${many ? 'go' : 'goes'}.${esc(`put ${many ? 'them' : 'it'} back in the list.`)}` : spot ? `Choose in the list what goes there.${esc('leave it.')}` : ''
    hint.hidden = !text
    hint.replaceChildren(el('span', note?.bad ? 'bad' : '', text), ...(note?.undo ? [button('Undo', 'soft', () => { const n = note!.undo!; note = undefined; putIt({ act: 'undo', n }, innerWidth / 2 - 140, innerHeight / 3) })] : []))
    document.body.style.setProperty('--hand', `${moving || c ? side.offsetHeight : 100}px`) // on a phone the buttons for flying stand above it
    eye.canvas.style.cursor = moving || c ? 'crosshair' : ''
    if (!busy) ring.hidden = true
    else if (!turns) { turns = true; requestAnimationFrame(turn) }
  }
  /** The ring goes with the mouse, or stays on the chosen spot while the picture turns. */
  function turn() {
    const w = world(), free = !!moving || !!list.chosen, m = mouse
    if (!w || !(free || spot)) { ring.hidden = true; turns = false; return }
    const hit = spot ?? (m && pick(w.s, eye.ray(m.x, m.y), true)), p = hit && eye.screen([hit.x, standing(w.s.built, hit.x, hit.z), hit.z])
    ring.hidden = !p; if (p) { ring.style.left = `${p[0]}px`; ring.style.top = `${p[1]}px` }
    requestAnimationFrame(turn)
  }
  /** Puts back what is in the hand, and forgets the spot. */
  const stay = () => { moving = spot = note = undefined; if (list.chosen) list.choose(); else paint() }
  const listing = (now: boolean) => { if (listed === now) return; listed = now; paint(); eye.changed() }
  /** Closes the list. When the button was pressed, it comes up again too. */
  const shut = () => { stay(); if (on) show(false); else listing(false) }
  function show(now: boolean) { on = now; close(); if (!now) stay(); listed = now; paint(); eye.changed() }
  async function fill() {
    const mine = ++filled, o = await get()
    if (mine !== filled) return // a newer one is on its way
    if (o) list.fill(o.put, o.pocket)
    clearTimeout(later); if (!o || o.waits.length) later = setTimeout(() => { if (listed && !past) void fill() }, 5000) // what waits can still come into the pocket, or out of it
  }

  /** A box beside the spot that was clicked, whole on the page. */
  const open = (x: number, y: number, title: string, ...inside: (Node | string)[]) => {
    close()
    const box = menu = el('div', '', button('×', 'x', close), ...(inside[0] instanceof HTMLElement && inside[0].className === 'what' ? [] : [el('h2', '', title)]), ...inside)
    box.id = 'menu'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title); (box.firstChild as HTMLElement).setAttribute('aria-label', 'Close')
    all.append(box)
    const sheets = [list.box, behind.getElementById('sheet')].map(e => e?.getBoundingClientRect()).filter(r => r?.width && r.left > 340).map(r => r!.left), right = Math.min(innerWidth, ...sheets.filter(l => x < l)) // beside the list and the page, not over them
    box.style.left = `${Math.max(12, x + 302 < right ? x + 26 : Math.min(right - 288, x - 302))}px`; box.style.top = `${Math.max(12, Math.min(innerHeight - box.offsetHeight - 12, y - 20))}px`
    return box
  }
  const undoOf = async (a: Ask, r: { done?: string }) => (r.done && a.act !== 'undo' ? (await get())?.log.find(d => d.undo && `${d.text}.` === r.done)?.id : undefined)
  const after = () => { if (listed) void fill(); if (page?.isConnected && !page.hidden && !past) void draw(page) }
  /** Does the act. When the world asks first, the question stands in the box with a yes and a no. A second press while it is on its way does nothing. */
  const act = async (a: Ask, x: number, y: number, title: string) => {
    const key = JSON.stringify(a)
    if (busy.has(key)) return
    busy.add(key)
    const r = await post(a), n = await undoOf(a, r)
    busy.delete(key); after()
    if (!works()) return // in the past, or with the hand off, a yes would still act on now
    if (r.ask) return void open(x, y, title, el('p', '', r.ask), el('div', 'foot', button('Yes', 'go', () => void act({ ...a, sure: true }, x, y, title)), button('No', 'soft', close)))
    open(x, y, title, el('p', r.no ? 'bad' : '', r.done ?? r.waits ?? r.no ?? ''), ...(n ? [el('div', 'foot', button('Undo', 'soft', () => void act({ act: 'undo', n }, x, y, title)))] : []))
    if (r.done && !n) { const mine = shown; setTimeout(() => { if (shown === mine) close() }, 3500) }
  }
  /** The same for what comes from the list. The answer stands in the line above, so the ground stays free for the next one. Quick ones go one after the other, and each waits for the answer to the question before it. */
  const putIt = (a: Ask, x: number, y: number) => {
    const key = a.what === 'note' ? 'note' : a.act === 'back' ? `back ${a.what}` : JSON.stringify(a) // there is only one of a letter and of a thing in the pocket
    if (busy.has(key)) return
    busy.add(key)
    line = line.then(async () => {
      let r = await post(a)
      if (r.ask) {
        busy.delete(key)
        if (!works()) return
        const yes = new Promise<boolean>(done => { open(x, y, 'Put it there?', el('p', '', r.ask!), el('div', 'foot', button('Yes', 'go', () => answer?.(true)), button('No', 'soft', close))); answer = done })
        const sure = await yes
        answer = undefined
        if (!sure) return
        close(); busy.add(key)
        r = await post({ ...a, sure: true })
      }
      const undo = await undoOf(a, r)
      if (!r.no && a.act === 'put' && a.what === 'note') list.clear(a.words)
      if (!r.no && a.act !== 'undo') { if (spot && spot.x === a.x && spot.z === a.z) spot = undefined; if (a.act === 'back' && list.chosen?.id === a.what) list.choose() }
      after()
      if (!works()) return
      const mine = note = { text: r.done ?? r.waits ?? r.no ?? '', bad: !!r.no, undo }
      paint()
      setTimeout(() => { if (note === mine) { note = undefined; paint() } }, 7000)
    }).catch(() => undefined).finally(() => busy.delete(key))
  }
  const lay = (at: Hit, x: number, y: number) => {
    const a = list.ask()
    close()
    if (a.what === 'note' && !a.words?.trim()) { note = { text: 'The letter has no words.', bad: true }; return paint() }
    putIt({ ...a, x: at.x, z: at.z }, x, y)
  }
  /** A place for the next thing: the list opens, and the ring stays there. */
  const here = (hit: Hit) => { close(); note = undefined; spot = hit; listing(true); paint() }
  /** "1 stick" and "It lies beside him", with the picture when there is one. */
  const head = (s: State, now: number, of: string, name: string) => {
    const [l, id] = of.split(':') as [string, string], o = [...s.items, ...s.heaps, ...s.built].find(o => o.id === id), heap = l === 'heaps' ? s.heaps.find(h => h.id === id) : undefined, kinds = Object.entries(heap?.has ?? {}), him = poseAt(s, now), far = o ? Math.hypot(o.x - him.x, o.z - him.z) : 0
    const stands = l === 'built' && !/bed of leaves|floor|roof|cover|bridge/.test((o as Built | undefined)?.what ?? '')
    return el('div', 'what', el('i', '', photos.show(document.createElement('img'), l === 'built' ? undefined : pictureOf(id, name))), el('div', '', el('h2', '', kinds.length === 1 ? some(kinds[0]![1].n, kinds[0]![0]) : name), el('small', '', `It ${stands ? 'stands' : 'lies'} ${far < 1.8 ? 'beside him' : `${Math.round(far)} m from him`}`)))
  }
  const click = async (x: number, y: number) => {
    const w = world()
    if (!w) return
    const hit = pick(w.s, eye.ray(x, y), !!moving || !!list.chosen)
    if (moving) { const m = moving; stay(); if (hit) await act({ act: 'move', of: m.of, x: hit.x, z: hit.z }, x, y, m.name); return }
    if (list.chosen) return void (hit && lay(hit, x, y))
    if (!hit) return close()
    const mine = ++shown, o = await get(hit.of)
    if (mine !== shown || !o || !works()) return
    if (!hit.of || !o.name) return here(hit)
    const { of } = hit, name = o.name, why = [...new Set(o.acts!.flatMap(a => (a.no ? [a.no] : [])))]
    void photos.make(Object.values(o.put).flat().map(t => t.id))
    open(x, y, name, head(w.s, w.now, of, name), el('div', 'acts', ...o.acts!.map(a => button(a.label, '', () => {
      if (a.act !== 'move') return void act({ act: a.act, of }, x, y, name)
      close(); stay(); moving = { of, name }; paint()
    }, a.no))), ...why.map(t => el('p', '', t)), el('div', 'foot', button('Put something here', 'soft', () => here({ x: hit.x, z: hit.z }))))
  }
  let down: { x: number; y: number; id: number } | undefined
  eye.canvas.addEventListener('pointerdown', e => { down = e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined })
  addEventListener('pointerup', e => {
    const d = down; down = undefined
    if (!d || d.id !== e.pointerId || !(on || admin) || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return // a drag turns the picture
    const twice = e.timeStamp - last.t < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 8 // a double click is one click
    last = { x: e.clientX, y: e.clientY, t: e.timeStamp }
    if (twice) return
    void click(e.clientX, e.clientY)
  })
  addEventListener('pointermove', e => { mouse = e.pointerType !== 'touch' && e.composedPath()[0] === eye.canvas ? { x: e.clientX, y: e.clientY } : undefined })
  // After a press with the mouse a button or a box to tick does not keep the keys: they go on to be for flying. With the keyboard it stays where it is.
  root.addEventListener('click', e => { if ((e as MouseEvent).detail) setTimeout(() => { const o = root.activeElement; if (o instanceof HTMLButtonElement || (o instanceof HTMLInputElement && o.type === 'checkbox')) o.blur() }) })
  // One press closes one thing: the menu, then what is in the hand, then the list. After that come the letter, the admin page and the details.
  addEventListener('keydown', e => {
    if (e.code !== 'Escape' || document.querySelector('dialog[open]')) return
    if (menu) close()
    else if (moving || spot || list.chosen) stay()
    else if ((listed || (on && !admin)) && !document.getElementById('post')?.getClientRects().length) shut()
    else return
    e.stopImmediatePropagation()
  }, true)
  list.box.hidden = true; paint()

  /** The page "Hand": the sky, the pocket, and what the hand did. at: a moment of the past, and then nothing can be done. */
  async function draw(box: HTMLElement, at?: number) {
    page = box
    const o = await get(undefined, at), when = (t: number) => `Day ${dayNumber(born, t)}, ${clockTime(t)}`
    born = world()?.s.born ?? born
    if (!o) return box.replaceChildren(el('p', 'q', 'Nothing to show.'))
    const middle = (e: string) => ({ x: innerWidth / 2 - 140, y: innerHeight / 3, title: e }), run = (a: Ask, title: string) => { const m = middle(title); void act(a, m.x, m.y, title) }
    const why = Map.groupBy(o.sky.filter(a => a.no), a => a.no!)
    box.replaceChildren(
      ...(at === undefined ? [
        el('p', 'q', 'Click on a thing in his world, or on the ground to put something there. He is never told whose hand it was, and nothing comes or goes while he looks.'),
        el('h2', '', 'Weather and small wonders'), el('div', 'acts', ...o.sky.map(a => button(a.label, '', () => run({ act: a.act }, a.label), a.no))), ...[...why].map(([no, all]) => el('p', 'q', `${all.map(a => a.label).join(', ')}: ${no}`)),
        el('h2', '', 'In your pocket'), el('p', 'q', o.pocket.length ? `${o.pocket.map(p => p.name).join(', ')}. Click on the ground to put it back.` : 'Nothing.'),
        ...(o.waits.length ? [el('h2', '', 'Waits until he looks away'), ...o.waits.map(t => el('p', 'q', t))] : []),
        el('h2', '', 'Strange things today'), el('p', 'q', `${o.today || 'None yet'}. More than ${o.most} on one day can make him afraid, so then it asks first.`),
      ] : []),
      el('h2', '', 'What the hand did, the newest first'), ...(o.log.length ? o.log.map(d => el('div', `item${d.undone ? ' undone' : ''}`, d.text, el('small', '', `${when(d.at)}${d.undone ? '. Taken back' : ''}`),
        ...(d.strange ? [el('small', '', d.seen ? `He saw it on ${when(d.seen).replace('Day', 'day')}: "${d.fact}"` : d.undone ? '' : 'He has not seen it yet.')] : []), ...(d.took ? [el('p', 'own', d.took)] : []),
        ...(d.undo && at === undefined ? [button('Undo', 'soft', () => run({ act: 'undo', n: d.id }, 'Undo'))] : []))) : [el('p', 'q', 'Nothing yet.')]))
  }
  return {
    draw, show, isOn: () => on, listed: () => listed && !past, high: () => side.offsetHeight, // of the list
    /** The admin page opens or closes. It lies where the list is, so the list goes away, and comes back after it. */
    admin(now: boolean) { admin = now; close(); stay(); listed = on && !now; paint() },
    /** In the past nothing can be done. */
    past(now: boolean) { if (now === past) return; past = now; close(); stay(); eye.changed() },
  }
}
