/** The hand of the owner in the window: a click on a thing or a place opens a small menu. It is a part of the admin page, so a visitor never gets this file. The world does the act: src/server/hand.ts. */
import type { Ask, GIFTS } from '../server/hand.ts'
import type { Deed } from '../shared/hand.ts'
import { clockTime, dayNumber } from '../shared/clock.ts'
import { design, distanceTo, homesOf, HU, HV, level, local, standing, within, type Built } from '../shared/made.ts'
import type { State } from '../shared/state.ts'

type V3 = [number, number, number]
/** What the menu needs of the picture. x and y are pixels of the page. */
export type Eye = { canvas: HTMLCanvasElement; ray(x: number, y: number): { from: V3; way: V3 }; screen(p: V3): [number, number] | null; world(): { s: State; now: number } | undefined }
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
  #menu { position: absolute; z-index: 5; width: 264px; background: #1b1a17f2; border-radius: 10px; padding: 12px 14px 14px; pointer-events: auto; max-height: calc(100vh - 32px); overflow: auto; scrollbar-width: thin; scrollbar-color: #ffffff40 transparent }
  #menu h2 { font-size: 17px; color: #ece6da; margin: 0 28px 8px 0; overflow-wrap: anywhere } #menu .x { position: absolute; right: 8px; top: 8px; width: 30px; height: 30px; background: none; border: 0; color: #bdb5a6; font-size: 20px; line-height: 1 }
  .acts { display: flex; flex-wrap: wrap; gap: 6px } .acts button, #menu .go { background: #f6f0e2; color: #2b2620; border: 0; border-radius: 8px; padding: 7px 13px } .acts button:disabled { background: #38342c; color: #bdb5a6; cursor: default } #menu .soft, #hand .soft { background: #38342c; color: #ece6da; border: 0; border-radius: 8px; padding: 7px 13px }
  #menu p { margin: 8px 0 0; color: #cfc7b8; font-size: 14px } #menu .bad { color: #ffb08f } #menu label { display: grid; gap: 3px; margin-top: 9px; font-size: 14px; color: #bdb5a6 } #menu label.line { display: flex; grid-template-columns: none; gap: 8px; align-items: center; color: #ece6da; padding: 0 }
  #menu select, #menu input:not([type=checkbox]), #menu textarea { width: 100%; font: inherit; color: #ece6da; background: #38342c; border: 0; border-radius: 6px; padding: 7px 9px } #menu input[type=checkbox] { accent-color: #d9a86c; width: 17px; height: 17px } #menu .foot { display: flex; gap: 8px; margin-top: 12px }
  #ring { position: absolute; width: 54px; height: 24px; margin: -12px 0 0 -27px; border: 2px solid #f0c98e; border-radius: 50%; box-shadow: 0 0 0 1px #0006, inset 0 0 10px #f0c98e55 } #hint { position: absolute; left: 50%; top: 18px; transform: translateX(-50%); background: #1b1a17f2; border-radius: 8px; padding: 9px 16px; pointer-events: auto }
  #hand .item .soft { padding: 3px 10px; margin: 6px 0 0 } #hand .item.undone { opacity: .6 }
  @media (pointer: coarse) { .acts button, #menu .go, #menu .soft { min-height: 40px } }`

/** eye: the picture. root: where the menu goes. changed: the page must be read again. */
export function openHand(eye: Eye, root: ShadowRoot, el: (tag: string, cls?: string, ...inside: (Node | string)[]) => HTMLElement, free: () => boolean) {
  root.append(el('style', '', STYLE))
  let menu: HTMLElement | undefined, moving: { of: string; name: string } | undefined, ring: HTMLElement | undefined, hint: HTMLElement | undefined, shown = 0, page: HTMLElement | undefined, born = 0
  const close = () => { menu?.remove(); menu = undefined; shown++ }, stay = () => { moving = undefined; ring?.remove(); hint?.remove(); ring = hint = undefined; eye.canvas.style.cursor = '' }
  const get = async (of?: string, at?: number) => { const r = await fetch(`admin/hand?${new URLSearchParams({ ...(of && { of }), ...(at !== undefined && { at: String(at) }) })}`); return r.ok ? r.json() as Promise<Shown> : null }
  const post = async (act: Ask): Promise<{ done?: string; ask?: string; waits?: string; no?: string }> => {
    try {
      const r = await fetch('admin/hand', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: JSON.stringify(act) }) })
      return r.ok || r.status === 409 ? await r.json() as object : { no: 'It did not work.' }
    } catch { return { no: 'No contact with the world.' } }
  }
  const button = (text: string, cls: string, what: () => void, no?: string) => { const b = el('button', cls, text) as HTMLButtonElement; b.disabled = !!no; if (no) b.title = no; b.onclick = what; return b }
  /** A box beside the spot that was clicked, whole on the page. */
  const open = (x: number, y: number, title: string, ...inside: (Node | string)[]) => {
    close()
    const box = menu = el('div', '', button('×', 'x', close), el('h2', '', title), ...inside)
    box.id = 'menu'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title); (box.firstChild as HTMLElement).setAttribute('aria-label', 'Close')
    root.append(box)
    const sheet = root.getElementById('sheet')!.getBoundingClientRect(), right = sheet.left > 640 && x < sheet.left ? sheet.left : innerWidth // beside the page, not over it
    box.style.left = `${Math.max(12, x + 290 < right ? x + 26 : Math.min(right - 276, x - 290))}px`; box.style.top = `${Math.max(12, Math.min(innerHeight - box.offsetHeight - 12, y - 20))}px`
    return box
  }
  /** Does the act. When the world asks first, the question stands in the box with a yes and a no. */
  const act = async (a: Ask, x: number, y: number, title: string) => {
    const r = await post(a)
    if (r.ask) { open(x, y, title, el('p', '', r.ask), el('div', 'foot', button('Yes', 'go', () => void act({ ...a, sure: true }, x, y, title)), button('No', 'soft', close))); return }
    const box = open(x, y, title, el('p', r.no ? 'bad' : '', r.done ?? r.waits ?? r.no ?? '')), n = r.done && a.act !== 'undo' ? (await get())?.log.find(d => d.undo)?.id : undefined
    if (menu !== box) return
    if (n) box.append(el('div', 'foot', button('Undo', 'soft', () => void act({ act: 'undo', n }, x, y, title))))
    if (r.done && !n) { const mine = shown; setTimeout(() => { if (shown === mine) close() }, 3500) }
    if (page?.isConnected && !page.hidden) void draw(page)
  }
  /** The menu of a place: what can be put there. */
  const place = (o: Shown, hit: Hit, x: number, y: number) => {
    const what = el('select') as HTMLSelectElement, many = el('input') as HTMLInputElement, words = el('textarea') as HTMLTextAreaElement, leaf = el('input') as HTMLInputElement, at = { x: hit.x, z: hit.z }
    for (const [group, all] of Object.entries(o.put)) { const g = el('optgroup') as HTMLOptGroupElement; g.label = group; for (const p of all) { const c = el('option', '', p.name) as HTMLOptionElement; c.value = p.id; c.dataset.group = group; g.append(c) } what.append(g) }
    many.type = 'number'; many.min = '1'; many.max = '20'; many.value = '3'; leaf.type = 'checkbox'; words.rows = 3; words.maxLength = 600
    const lines = [el('label', '', 'How many', many), el('label', '', 'What the letter says', words), el('label', 'line', leaf, 'Wrapped in a leaf, as a present')] as const
    const fits = () => { const g = what.selectedOptions[0]?.dataset.group; lines[0].hidden = g !== 'To build with' && g !== 'Food'; lines[1].hidden = what.value !== 'note'; lines[2].hidden = g === 'Special' }
    what.onchange = fits; what.value = 'stick'; fits()
    open(x, y, 'Put something here', el('label', '', 'What', what), ...lines, el('div', 'foot', button('Put here', 'go', () => void act({ act: 'put', what: what.value, n: Number(many.value), words: words.value, gift: leaf.checked && !lines[2].hidden, ...at }, x, y, 'Put here'))),
      ...(o.pocket.length ? [el('p', '', 'From your pocket:'), el('div', 'acts', ...o.pocket.map(p => button(p.name, '', () => void act({ act: 'back', what: p.id, ...at }, x, y, p.name))))] : []))
  }
  const click = async (x: number, y: number) => {
    const w = eye.world()
    if (!w) return
    const hit = pick(w.s, eye.ray(x, y), !!moving)
    if (moving) { const m = moving; stay(); if (hit) await act({ act: 'move', of: m.of, x: hit.x, z: hit.z }, x, y, m.name); return }
    if (!hit) return close()
    const mine = ++shown, o = await get(hit.of)
    if (mine !== shown || !o) return
    if (!hit.of || !o.name) return place(o, hit, x, y)
    const { of } = hit, name = o.name, why = [...new Set(o.acts!.flatMap(a => (a.no ? [a.no] : [])))]
    open(x, y, name, el('div', 'acts', ...o.acts!.map(a => button(a.label, '', () => {
      if (a.act !== 'move') return void act({ act: a.act, of }, x, y, name)
      close(); moving = { of, name }; eye.canvas.style.cursor = 'crosshair'
      root.append(ring = el('div'), hint = el('div', '', `Click where the ${name.toLowerCase()} goes. Esc: leave it there.`)); ring.id = 'ring'; hint.id = 'hint'; ring.hidden = true
    }, a.no))), ...why.map(t => el('p', '', t)), el('div', 'foot', button('Put something here', 'soft', () => place(o, hit, x, y))))
  }
  let down: { x: number; y: number; id: number } | undefined
  eye.canvas.addEventListener('pointerdown', e => { down = e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined })
  addEventListener('pointerup', e => {
    const d = down; down = undefined
    if (!d || d.id !== e.pointerId || !free() || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return // a drag turns the picture
    void click(e.clientX, e.clientY)
  })
  addEventListener('pointermove', e => {
    if (!moving || !ring) return
    const w = eye.world(), hit = w && pick(w.s, eye.ray(e.clientX, e.clientY), true), p = hit && eye.screen([hit.x, standing(w.s.built, hit.x, hit.z), hit.z])
    ring.hidden = !p; if (p) { ring.style.left = `${p[0]}px`; ring.style.top = `${p[1]}px` }
  })
  addEventListener('keydown', e => { if (e.code === 'Escape' && (menu || moving)) { e.stopImmediatePropagation(); close(); stay() } }, true)

  /** The page "Hand": the sky, the pocket, and what the hand did. at: a moment of the past, and then nothing can be done. */
  async function draw(box: HTMLElement, at?: number) {
    page = box
    const o = await get(undefined, at), when = (t: number) => `Day ${dayNumber(born, t)}, ${clockTime(t)}`
    born = eye.world()?.s.born ?? born
    if (!o) return box.replaceChildren(el('p', 'q', 'Nothing to show.'))
    const middle = (e: string) => ({ x: innerWidth / 2 - 140, y: innerHeight / 3, title: e }), run = (a: Ask, title: string) => { const m = middle(title); void act(a, m.x, m.y, title) }
    const why = Map.groupBy(o.sky.filter(a => a.no), a => a.no!)
    box.replaceChildren(
      ...(at === undefined ? [
        el('p', 'q', 'Click on a thing or on the ground in his world. He is never told whose hand it was, and nothing comes or goes while he looks.'),
        el('h2', '', 'Weather and small wonders'), el('div', 'acts', ...o.sky.map(a => button(a.label, '', () => run({ act: a.act }, a.label), a.no))), ...[...why].map(([no, all]) => el('p', 'q', `${all.map(a => a.label).join(', ')}: ${no}`)),
        el('h2', '', 'In your pocket'), el('p', 'q', o.pocket.length ? `${o.pocket.map(p => p.name).join(', ')}. Click on the ground to put it back.` : 'Nothing.'),
        ...(o.waits.length ? [el('h2', '', 'Waits until he looks away'), ...o.waits.map(t => el('p', 'q', t))] : []),
        el('h2', '', 'Strange things today'), el('p', 'q', `${o.today || 'None yet'}. More than ${o.most} on one day can make him afraid, so then it asks first.`),
      ] : []),
      el('h2', '', 'What the hand did, the newest first'), ...(o.log.length ? o.log.map(d => el('div', `item${d.undone ? ' undone' : ''}`, d.text, el('small', '', `${when(d.at)}${d.undone ? '. Taken back' : ''}`),
        ...(d.strange ? [el('small', '', d.seen ? `He saw it on ${when(d.seen).replace('Day', 'day')}: "${d.fact}"` : d.undone ? '' : 'He has not seen it yet.')] : []), ...(d.took ? [el('p', 'own', d.took)] : []),
        ...(d.undo && at === undefined ? [button('Undo', 'soft', () => run({ act: 'undo', n: d.id }, 'Undo'))] : []))) : [el('p', 'q', 'Nothing yet.')]))
  }
  return { draw, close: () => { close(); stay() } }
}
