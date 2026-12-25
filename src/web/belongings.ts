import { belongings, farIn, type Owned } from '../shared/belongings.ts'
import type { Thing } from '../shared/past.ts'
import { thingsOf } from '../shared/past.ts'
import { poseAt } from '../shared/state.ts'
import { places } from './known.ts'
import { typing } from './keys.ts'
import type { LandMap, Shown } from './map.ts'

const css = `
#things { border: 0; border-radius: 12px; padding: 14px; background: #1b1a17f5; color: #ece6da; width: min(calc(100vw - 24px), 940px); max-width: none; height: min(calc(100dvh - 24px), 620px); max-height: none; overflow: hidden }
#things[open] { display: grid; grid-template: auto 1fr / 1fr 1.1fr; gap: 12px 16px } #things::backdrop { background: #0007 }
#things header { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center } #things header h2 { margin: 0; font-size: 18px; color: inherit }
#things .where { position: relative; border-radius: 8px; overflow: hidden; align-self: start; width: 100%; aspect-ratio: 1; max-height: 100% } #things canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block }
#things .list { overflow-y: auto; min-height: 0; outline: none } #things h3 { margin: 14px 0 4px; font-size: 14px; color: #dcb377 } #things h3:first-child { margin-top: 0 } #things p { margin: 4px 0; color: #b9b2a4; font-size: 14px }
#things ul { list-style: none; margin: 0; padding: 0 } #things li { border-bottom: 1px solid #ffffff14 }
#things li > * { display: block; width: 100%; box-sizing: border-box; text-align: left; background: none; border: 0; border-radius: 6px; color: inherit; font: inherit; font-size: 15px; padding: 7px 8px; overflow-wrap: anywhere } #things li button { cursor: pointer; min-height: 44px } #things li button:is(:hover, :focus-visible, .on) { background: #ffffff18 }
#things small { display: block; color: #b9b2a4; font-size: 13px } #things header button { background: #ffffff18; color: inherit; border: 0; border-radius: 6px; padding: 7px 14px; min-height: 40px; font: inherit; cursor: pointer }
@media (max-width: 700px) { #things[open] { grid-template: auto auto 1fr / 1fr } #things .where { aspect-ratio: auto; height: 30dvh } #things { height: calc(100dvh - 24px) } }`
const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]) => { const e = Object.assign(document.createElement(name), o); e.append(...inside); return e }

/** "Things": what he has on him, what he keeps and how fresh it is, what lies in the world and where, and what he has built. A press on a thing takes the camera there. Key: I. Gives back what to call now and then while the page runs. */
export function openThings(o: { map: LandMap; shown(): Shown | undefined; fly(x: number, z: number): void }): () => void {
  document.head.append(el('style', { textContent: css }))
  const button = el('button', { id: 'has', textContent: 'Things', title: 'What he has, and where. Key: I' }), shut = el('button', { textContent: 'Close' }), list = el('div', { className: 'list', tabIndex: -1 }), ground = el('canvas'), marks = el('canvas')
  const where = el('div', { className: 'where' }, ground, marks), sheet = el('dialog', { id: 'things' }, el('header', {}, el('h2', { textContent: 'His things' }), shut), where, list)
  sheet.setAttribute('aria-label', 'His things'); marks.setAttribute('role', 'img'); marks.setAttribute('aria-label', 'Map with a dot for each thing')
  const ways = document.querySelector('#time .ways')!; ways.children[1]!.after(button); document.body.append(sheet)
  let was = '', drawn = '', picked = ''
  const row = (t: Owned) => {
    const name = t.name, says = [t.note, t.far === undefined ? '' : farIn(t.far)].filter(Boolean).join(', '), inside = [name, ...(says ? [el('small', { textContent: says })] : [])]
    if (!t.at) return el('li', {}, el('span', {}, ...inside))
    const b = el('button', { type: 'button', title: 'Show it in the world', className: t.id === picked ? 'on' : '' }, ...inside)
    b.onclick = () => { sheet.close(); o.fly(...t.at!) }
    b.onpointerenter = b.onfocus = () => { if (picked !== t.id) { picked = t.id; dots() } }
    return el('li', {}, b)
  }
  let all: Owned[] = [], area = { x: 0, z: 0, across: 60 }
  function dots() {
    const w = marks.clientWidth * devicePixelRatio, h = marks.clientHeight * devicePixelRatio, x = marks.getContext('2d')!, size = Math.max(w, h)
    if (!w) return
    marks.width = w; marks.height = h
    const k = size / area.across
    for (const t of [...all].sort((a, b) => Number(a.id === picked) - Number(b.id === picked))) {
      const on = t.id === picked, u = (t.at![0] - area.x) * k + w / 2, v = (t.at![1] - area.z) * k + h / 2
      x.beginPath(); x.arc(u, v, (on ? 9 : 5) * devicePixelRatio, 0, 7); x.fillStyle = on ? '#ff8a3d' : '#ffe2a8'; x.fill(); x.lineWidth = 2 * devicePixelRatio; x.strokeStyle = '#2a1b10'; x.stroke()
    }
  }
  function tick() {
    const v = o.shown()
    if (!sheet.open || !v) return
    const has = belongings(v.s, v.now, places(v.s).map(p => ({ name: p.name, at: [p.at[0], p.at[1]] as const }))), key = JSON.stringify(has, (k, n) => (k === 'far' ? Math.round(n) : n))
    if (key !== was) {
      was = key
      const at = document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? [...list.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1, top = list.scrollTop
      const part = (title: string, of: Owned[], none: string) => [el('h3', { textContent: title }), of.length ? el('ul', {}, ...of.map(row)) : el('p', { textContent: none })]
      list.replaceChildren(...part('On him', has.on, 'His paws are empty.'), ...part('In store', has.store, 'He keeps nothing yet.'), ...part('Lies in the world', has.lies, 'Nothing.'), ...part('What he has built', has.built, 'Nothing yet.'))
      list.scrollTop = top; if (at >= 0) list.querySelectorAll('button')[at]?.focus({ preventScroll: true })
    }
    all = [...has.store, ...has.lies, ...has.built]
    const p = poseAt(v.s, v.now), xs = [p.x, ...all.map(t => t.at![0])], zs = [p.z, ...all.map(t => t.at![1])], mid = (n: number[]) => (Math.min(...n) + Math.max(...n)) / 2
    // Everything is on the map, but one thing that lies very far away must not make all others too small to see.
    area = { x: mid(xs), z: mid(zs), across: Math.min(900, Math.max(36, 1.25 * (Math.max(where.clientWidth, where.clientHeight) / Math.max(1, Math.min(where.clientWidth, where.clientHeight))) * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)))) }
    const size = Math.round(Math.max(where.clientWidth, where.clientHeight) * devicePixelRatio), now = JSON.stringify([key, size, p.x.toFixed(1), p.z.toFixed(1)])
    if (now === drawn || !size) return
    drawn = now
    ground.width = ground.height = size; Object.assign(ground.style, { width: `${size / devicePixelRatio}px`, height: `${size / devicePixelRatio}px`, left: `${(where.clientWidth - size / devicePixelRatio) / 2}px`, top: `${(where.clientHeight - size / devicePixelRatio) / 2}px`, inset: 'auto' })
    ground.style.left = `${(where.clientWidth - size / devicePixelRatio) / 2}px`; ground.style.top = `${(where.clientHeight - size / devicePixelRatio) / 2}px`
    o.map.picture(ground, thingsOf(v.s) as Record<string, Thing[]>, area, [p.x, p.z])
    dots()
  }
  const open = (on: boolean) => { if (on) { was = drawn = picked = ''; sheet.showModal(); tick(); list.focus({ preventScroll: true }) } else sheet.close() }
  button.onclick = () => open(true); shut.onclick = () => open(false)
  sheet.onclick = e => { if (e.target === sheet) open(false) }
  sheet.addEventListener('keydown', e => { if (e.code !== 'KeyI') e.stopPropagation() }) // the arrow keys do not move the camera behind it
  addEventListener('keydown', e => { if (e.code === 'KeyI' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e) && document.body.classList.contains('here') && (sheet.open || !document.querySelector('dialog[open]'))) open(!sheet.open) })
  return tick
}
