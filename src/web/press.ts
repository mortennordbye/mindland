/** A short press on a thing in the picture opens a small card that tells what it is. It only reads: nothing goes to the world, and he notices nothing. What is found is in found.ts, and the words are in told.ts. */
import { found, moves, stillAt, type Found, type Scene } from './found.ts'
import type { Look, V3 } from './pick.ts'
import { tell, type Told } from './told.ts'

const css = `
#press { position: fixed; left: 0; top: 0; z-index: 4; width: 270px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px); overflow: auto; background: #1c1914ed; color: #f3ece0; border-radius: 12px; padding: 13px 16px; font-size: 15px; line-height: 1.45; outline: none; overflow-wrap: anywhere }
#press h2 { margin: 0 26px 0 0; font-size: 18px; line-height: 1.35; font-weight: 700; color: #f0c27e } #press small { display: block; font-size: 15px; color: #b9ad99 } #press p { margin: 7px 0 0 }
#press button { position: absolute; right: 5px; top: 5px; width: 34px; height: 34px; background: none; border: 0; border-radius: 8px; color: #b9ad99; font: inherit; font-size: 20px; line-height: 1; cursor: pointer } #press :focus-visible { outline: 2px solid #d9a86c; outline-offset: -2px }
#pressed { position: fixed; left: 0; top: 0; z-index: 1; width: 26px; height: 26px; margin: -13px; border: 3px solid #f0c27e; border-radius: 50%; box-shadow: 0 0 0 1px #0006; pointer-events: none }
@media (pointer: coarse) { #press button { width: 44px; height: 44px; right: 0; top: 0 } #press h2 { margin-right: 32px } }`
const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]) => { const e = Object.assign(document.createElement(name), o); e.append(...inside); return e }
/** The boxes of the window that the card keeps free. */
const BOXES = '#head > *, #near > *, #needs, #talk, #tabs, #past, #buttons > *, #map, #panel, #post, #keys, #menu'

export type Rect = { x: number; y: number; w: number; h: number }
const over = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
/** Where the card goes: near the thing, never over it, and over no box while there is room. Where there is none it covers as little of the boxes as it can. */
export function placeOf(card: { w: number; h: number }, thing: Rect, boxes: readonly Rect[], room: { w: number; h: number }, edge = 12): { x: number; y: number } {
  const [right, low] = [Math.max(edge, room.w - card.w - edge), Math.max(edge, room.h - card.h - edge)], at = (v: number, most: number) => Math.min(most, Math.max(edge, v)), cx = thing.x + thing.w / 2, cy = thing.y + thing.h / 2
  const lines = (least: number, most: number, size: number, own: number, all: [number, number][]) => [...new Set([least, most, own, ...all.flatMap(([a, n]) => [a - size - 8, a + n + 8])].map(v => at(v, most)))]
  const xs = lines(edge, right, card.w, cx - card.w / 2, [[thing.x, thing.w], ...boxes.map(b => [b.x, b.w] as [number, number])]), ys = lines(edge, low, card.h, cy - card.h / 2, [[thing.y, thing.h], ...boxes.map(b => [b.y, b.h] as [number, number])])
  let best = { x: edge, y: edge }, least = Infinity
  for (const x of xs) for (const y of ys) {
    const me = { x, y, w: card.w, h: card.h }, cost = over(me, thing) * 1e6 + boxes.reduce((n, b) => n + over(me, b), 0) * 1e3 + Math.hypot(Math.max(0, x - cx, cx - x - card.w), Math.max(0, y - cy, cy - y - card.h)) + 0.1 * Math.hypot(x + card.w / 2 - cx, y + card.h / 2 - cy)
    if (cost < least) { least = cost; best = { x, y } }
  }
  return best
}

const SHORT = 600, STILL = 5, MARK = 17 // ms and pixels: a longer or a moving press is no press on a thing. MARK: half of the ring, with a little air
/** off: a press is for something else now, or the land is hidden. */
export type Window = { canvas: HTMLCanvasElement; ray(x: number, y: number): Look; screen(p: V3): [number, number] | null; shown(): Scene | undefined; off(): boolean }
export function openPress(w: Window): { /** Once for each picture. It costs nothing while no card is open. */ tick(): void; /** Does the press that ends now belong to a thing or to the card? */ takes(): boolean } {
  let open: { at: Found; words: string; card: HTMLElement; mark: HTMLElement; size: { w: number; h: number }; back: Element | null; timer: ReturnType<typeof setInterval>; put?: { x: number; y: number }; boxes: Rect[] } | undefined
  let down: { x: number; y: number; id: number; at: number } | undefined
  const fingers = new Set<number>() // by number, because the menu of the right button can keep the end of a press to itself

  const close = () => {
    if (!open) return
    const { card, mark, back, timer } = open, had = card.contains(document.activeElement)
    open = undefined; clearInterval(timer); card.remove(); mark.remove()
    if (had && back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true })
  }
  const write = (card: HTMLElement, t: Told) => { // only text: his own words are never read as markup
    card.querySelectorAll('h2, small, p').forEach(e => e.remove())
    card.append(el('h2', { id: 'press-name', dir: 'auto', textContent: t.name }), ...(t.sub ? [el('small', { dir: 'auto', textContent: t.sub })] : []), ...t.lines.map(textContent => el('p', { dir: 'auto', textContent })))
  }
  /** What stands there is looked up again: it can have moved, changed or gone. */
  const look = () => {
    if (!open) return
    const s = w.shown(), at = !w.off() && s ? stillAt(s, open.at) : undefined, t = at && tell(s!, at.of)
    if (!at || !t) return close()
    open.at = at
    const words = JSON.stringify(t)
    if (words !== open.words) { open.words = words; write(open.card, t) }
    open.size = { w: open.card.offsetWidth, h: open.card.offsetHeight }
    open.boxes = [...document.querySelectorAll<HTMLElement>(BOXES)].flatMap(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' ? [{ x: r.x, y: r.y, w: r.width, h: r.height }] : [] })
  }
  const tick = () => {
    if (!open) return
    if (moves(open.at.of)) { const s = w.shown(), at = s && stillAt(s, open.at); if (!at) return close(); open.at = at }
    const { at, card, mark, size } = open, p = w.screen([at.x, at.y, at.z]), seen = !!p && p[0] > 0 && p[1] > 0 && p[0] < innerWidth && p[1] < innerHeight
    mark.hidden = !seen
    if (!seen && open.put) return
    const [x, y] = p ?? [innerWidth / 2, innerHeight / 2], top = w.screen([at.x, at.y + at.r, at.z]), r = Math.min(Math.min(innerWidth, innerHeight) * 0.16, Math.max(MARK, top ? Math.abs(top[1] - y) : 0)), thing = { x: x - r, y: y - r, w: 2 * r, h: 2 * r }
    mark.style.transform = `translate(${x}px, ${y}px)`
    const me = open.put && { ...open.put, ...size }
    // It stays where it is while that is a good place, so that one can read it while the thing moves.
    if (me && !over(me, thing) && !open.boxes.some(b => over(me, b)) && Math.hypot(Math.max(0, me.x - x, x - me.x - me.w), Math.max(0, me.y - y, y - me.y - me.h)) < Math.max(140, r + 60) && me.x + me.w <= innerWidth && me.y + me.h <= innerHeight) return
    open.put = placeOf(size, thing, open.boxes, { w: innerWidth, h: innerHeight })
    card.style.transform = `translate(${Math.round(open.put.x)}px, ${Math.round(open.put.y)}px)`
  }
  const show = (at: Found) => {
    const s = w.shown(), t = s && tell(s, at.of), back = open ? open.back : document.activeElement
    close()
    if (!t) return
    if (!document.getElementById('press-css')) document.head.append(el('style', { id: 'press-css', textContent: css }))
    const card = el('div', { id: 'press', role: 'dialog', tabIndex: -1 }, el('button', { type: 'button', textContent: '×', ariaLabel: 'Close', onclick: close })), mark = el('div', { id: 'pressed' })
    card.setAttribute('aria-labelledby', 'press-name'); mark.setAttribute('aria-hidden', 'true')
    write(card, t); document.body.append(mark, card)
    open = { at, words: JSON.stringify(t), card, mark, back, size: { w: 0, h: 0 }, boxes: [], timer: setInterval(look, 500) }
    look(); tick(); card.focus({ preventScroll: true }) // so a screen reader reads it, and Tab goes to its button
  }

  const hitOf = (x: number, y: number): Found | undefined => { const s = w.shown(), at = s && found(s, w.ray(x, y)); return at && tell(s, at.of) ? at : undefined }
  const isPress = (e: { clientX: number; clientY: number; timeStamp: number }) => !!down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= STILL && e.timeStamp - down.at < SHORT
  w.canvas.addEventListener('pointerdown', e => { fingers.add(e.pointerId); down = e.button === 0 && fingers.size === 1 && document.pointerLockElement !== w.canvas ? { x: e.clientX, y: e.clientY, id: e.pointerId, at: e.timeStamp } : undefined })
  addEventListener('pointerup', e => { // before the window of the flying mode, which asks takes()
    fingers.delete(e.pointerId)
    if (!down || down.id !== e.pointerId) return
    if (!isPress(e) || w.off()) { down = undefined; return }
    const had = !!open, hit = hitOf(down.x, down.y)
    took = had || !!hit; down = undefined
    setTimeout(() => { took = false })
    if (hit) show(hit); else close()
  }, true)
  for (const end of ['pointercancel', 'blur']) addEventListener(end, () => { down = undefined; fingers.clear() })
  let took = false
  // One press closes one thing, and the card is the first.
  addEventListener('keydown', e => { if (e.code === 'Escape' && open && !document.querySelector('dialog[open]')) { e.stopImmediatePropagation(); close() } }, true)
  return { tick, takes: () => took }
}
