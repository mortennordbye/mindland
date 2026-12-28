import type { OnMind } from '../server/onmind.ts'
import { STEP_NAMES, type NeedKey } from '../shared/need.ts'
import { focusOn, isPhone } from './phone.ts'
import { keep, read } from './store.ts'

const css = `
#mind { width: min(330px, calc(100vw - 32px)); background: #1b1a17d9; border-radius: 10px; padding: 9px 15px 13px; font-size: 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; overflow-wrap: anywhere }
#mind header { display: flex; align-items: baseline; gap: 8px } .phone #mind header { flex-wrap: wrap; white-space: nowrap } #mind h2, #mind h3 { font-size: 14px; font-weight: 600; color: #e6c79c; margin: 0 } #mind h3 { margin-top: 11px } #mind header span, #mind .feels { color: #cfc7b8 }
#mind header button { margin-left: auto; background: #ffffff18; color: inherit; border: 0; border-radius: 6px; padding: 3px 11px; min-height: 26px; font: inherit; cursor: pointer }
#mind .thought { display: block; width: 100%; background: none; border: 0; padding: 0; margin: 6px 0 0; color: inherit; text-align: left; font: italic 16px/1.5 Georgia, serif; cursor: pointer } #mind .thought span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; overflow: hidden } #mind .thought[aria-expanded=true] span { display: block }
#mind .next { font-size: 15px } #mind li { display: block; border: 0; padding: 2px 0 2px 20px; position: relative } #mind li::before { content: ""; position: absolute; left: 2px; top: 8px; width: 8px; height: 8px; box-sizing: border-box; border-radius: 50%; border: 1.5px solid #d9a86c }
#mind li.now::before { background: #d9a86c } #mind li.done { color: #a9a192 } #mind li.done::before { content: "\\2713"; border: 0; left: 0; top: 2px; color: #8fbf5a }
#mind .body { margin: 5px 0 9px } #mind .body li { display: flex; align-items: center; gap: 10px; padding: 1px 0; line-height: 1.4 } #mind .body li::before { content: none } #mind .body div { flex: 1; min-width: 0 } #mind small { font-size: 13px; color: #bdb5a6 } #mind .body small { display: inline-block }
#mind .steps { display: flex; gap: 3px; flex: none } #mind .steps i { width: 14px; height: 7px; border-radius: 3px; background: #ffffff24 } #mind .steps i.on { background: #d9a86c } #mind .critical { color: #ffb08f } #mind .critical .steps i.on { background: #e5563f }
#mind .waits { margin-top: 11px } #mind .waits ~ .still, #mind .waits ~ .still li { color: #9a9284 } #mind .waits + h3 { margin-top: 3px; font-weight: 400 } #mind .waits ~ .still li::before { border-color: #6f695e; background: none } #mind .waits ~ .still li.done::before { color: #6f8a50 }
#mind .things li { padding: 3px 0 2px 20px; line-height: 1.4 } #mind .things li::before { top: 9px; background: #8fbf5a; border-color: #8fbf5a } #mind .things li.unsure::before { content: "?"; border: 0; background: none; top: 3px; left: 2px; height: auto; font-weight: 700; color: #e6c79c } #mind .things small { display: block } #mind .things span small { display: inline } #mind .wonders li::before { content: "?"; border: 0; top: 2px; height: auto; font-weight: 700; color: #e6c79c } #mind .learned { font-size: 13px; line-height: 1.45; color: #cfc7b8; margin-top: 2px }
#show-mind { background: #1b1a17cc; color: inherit; border: 0; border-radius: 8px; padding: 7px 13px; min-height: 36px; font: inherit; font-size: 14px; cursor: pointer }
@media (pointer: coarse) { #mind header button, #show-mind { min-height: 40px } }`
const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = Object.assign(document.createElement(name), o); e.append(...inside); return e }
/** How each need feels at its four steps, as a visitor reads it. The last step only for what can kill him. */
export const FEELS: Record<NeedKey, readonly string[]> = {
  food: ['A little hungry', 'Hungry', 'Hungry, and it hurts', 'Starving'], water: ['A little thirsty', 'Thirsty', 'Thirsty, and it hurts', 'Dying of thirst'], warm: ['A little cold', 'Cold', 'Cold, and it hurts', 'Freezing to death'],
  sleep: ['A little tired', 'Tired', 'So tired that it hurts'], toilet: ['Feels his bladder', 'His bladder is full', 'His bladder hurts'], clean: ['A little dirty', 'Dirty, and it itches', 'Dirty, and his skin burns'],
}
const AGAIN = 10_000, SOON = 700, LEAST = 120 // LEAST: with less room it lies over what is below

/**
 * "On his mind": the most important of what he thinks and plans, under the clock. Only a window that has the page behind the scenes makes it.
 * now: the moment that the window shows (at: only in the past), when he last thought, his day, and if he is dead. Gives back what to call now and then.
 */
export function openMind(now: () => { at: number | undefined; thought: number | null; day: number; dead: boolean } | undefined): () => void {
  document.head.append(el('style', { textContent: css }))
  const hide = el('button', { type: 'button', textContent: 'Hide' }), when = el('span'), inside = el('div'), box = el('section', { id: 'mind', hidden: true }, el('header', {}, el('h2', { textContent: 'On his mind' }), when, hide), inside), show = el('button', { id: 'show-mind', type: 'button', textContent: 'On his mind', hidden: true })
  box.setAttribute('aria-label', 'On his mind'); hide.setAttribute('aria-label', 'Hide what is on his mind')
  document.getElementById('time')!.after(box, show)
  const kept = read('mind')
  let open = kept ? kept !== 'off' : innerWidth > 700 && innerHeight > 760, mind: OnMind | null = null, drawn = '', asked = '', last = -Infinity, busy = false, long = 0

  const set = (on: boolean) => { open = on; keep('mind', on ? 'on' : 'off'); last = -Infinity; tick(); focusOn(on ? hide : show) }
  hide.onclick = () => set(false); show.onclick = () => set(!open) // in the menu of a phone it closes the box too
  // The arrow keys and the space bar are for the box when it has the focus, and not for flying.
  box.addEventListener('keydown', e => { if (/^(Space|Enter|Arrow)/.test(e.code)) e.stopPropagation() })

  function draw(m: OnMind, day: number, dead: boolean) {
    const text = JSON.stringify([m, day, dead, long === m.at])
    if (text === drawn) return
    drawn = text
    when.textContent = `${m.day === day ? '' : `Day ${m.day}, `}${m.clock}`
    const out: HTMLElement[] = [], next = m.plan?.now ?? m.plan?.steps.findIndex(s => !s.done), said = dead ? [m.thought, m.next].filter(Boolean).join(' ') : m.thought // for a dead one nothing comes next
    if (m.feeling) out.push(el('div', { className: 'feels', textContent: m.feeling[0]!.toUpperCase() + m.feeling.slice(1) }))
    if (!dead && m.body?.length) out.push(el('ul', { className: 'body' }, ...m.body.map(b => {
      const n = STEP_NAMES.indexOf(b.step), bar = el('span', { className: 'steps' }, ...[1, 2, 3, 4].map(i => el('i', { className: i <= n ? 'on' : '' })))
      bar.ariaHidden = 'true' // the words say it too
      return el('li', { className: b.step }, el('div', {}, FEELS[b.need][n - 1] ?? FEELS[b.need].at(-1)!, ' ', el('small', { textContent: b.since })), bar)
    })))
    if (said) {
      const b = el('button', { type: 'button', className: 'thought', title: 'Press to see all of it' }, el('span', { textContent: said, dir: 'auto' }))
      b.setAttribute('aria-expanded', String(long === m.at)); b.onclick = () => { long = long === m.at ? 0 : m.at; tick(); inside.querySelector<HTMLElement>('.thought')?.focus({ preventScroll: true }) }
      out.push(b)
    }
    const waits = !dead && m.waits, part = (name: string, ...what: HTMLElement[]) => out.push(el('h3', { textContent: name }), ...what)
    const quiet = (name: string, what: HTMLElement) => { if (waits) { what.classList.add('still'); out.push(el('p', { className: 'waits', textContent: waits }), el('h3', { className: 'still', textContent: name, dir: 'auto' }), what) } else part(name, what) }
    if (!dead && m.next) part('Next', el('p', { className: 'next', textContent: m.next, dir: 'auto' }))
    if (!dead && m.plan) quiet(waits ? m.plan.wish : `His plan: ${m.plan.wish}`, el('ul', {}, ...m.plan.steps.flatMap((s, i) => { if (waits && i !== next) return [] /* what waits is short */; const li = el('li', { className: s.done ? 'done' : i === next ? 'now' : '', textContent: s.text }); if (s.done) li.setAttribute('aria-label', `${s.text}, done`); return [li] })))
    else if (!dead && m.wants.length) quiet('What he wants', el('ul', {}, ...m.wants.map(w => el('li', { textContent: w }))))
    if (!dead && m.wonders?.length) part('What he wonders about', el('ul', { className: 'wonders' }, ...m.wonders.slice(0, 3).map(w => el('li', { textContent: w, dir: 'auto' }))))
    if (!dead && m.looksAfter?.length) part('What he looks after', el('ul', { className: 'things' }, ...m.looksAfter.map(t => el('li', { className: t.unsure ? 'unsure' : '' }, el('span', { dir: 'auto' }, t.name, el('small', { textContent: ` · ${t.routine}` })), el('small', { textContent: `${t.gave} ${t.seen}` })))))
    if (!dead && m.learned?.length) part('What he learned', ...m.learned.map(l => el('p', { className: 'learned', textContent: l, dir: 'auto' })))
    inside.replaceChildren(...out)
  }
  /** It ends above what stands below it: the bars, or on a phone the buttons and the field. */
  function fit() {
    const b = box.getBoundingClientRect()
    if (!b.height) return // the menu of a phone stands there now
    let end = innerHeight - 16
    for (const o of document.querySelectorAll('#foot > *')) { const r = o.getBoundingClientRect(); if (r.height && r.left < b.right && r.right > b.left) end = Math.min(end, r.top - 8) }
    box.style.maxHeight = `${Math.round(Math.max(LEAST, end - b.top))}px`
  }
  async function ask(key: string, at: number | undefined) {
    busy = true; last = performance.now()
    try { const r = await fetch(`admin/mind${at === undefined ? '' : `?at=${at}`}`); if (r.ok) { mind = (await r.json() as { mind: OnMind | null }).mind; asked = key } } catch { /* no contact with the world: the page says so already */ }
    busy = false
  }
  function tick() {
    const n = now()
    if (!n || document.hidden) return
    const key = `${n.at ?? 'now'} ${n.thought}`, since = performance.now() - last
    // A new thought or another moment is asked for at once. His wishes and his steps can change without one.
    if (open && !busy && since > SOON && (key !== asked || (n.at === undefined && since > AGAIN))) void ask(key, n.at).then(tick)
    // What he thought later is not shown in the past, also not until the answer comes.
    const fits = mind && (n.at === undefined || mind.at <= n.at)
    box.hidden = !open || !fits; show.hidden = open && !isPhone(); show.ariaPressed = isPhone() ? String(open) : null
    if (!open || !mind || !fits) return
    draw(mind, n.day, n.dead); fit()
  }
  new ResizeObserver(() => { if (!box.hidden) fit() }).observe(document.getElementById('time')!) // the box above it grows and shrinks
  return tick
}
