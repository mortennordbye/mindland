import { GROUPS, howMade, hoursWords, type Card, type Fit, type Group, type Now, type Part } from '../shared/howmade.ts'
import { DEEP } from '../shared/gets.ts'
import type { AreaFile } from '../shared/ground.ts'
import type { State } from '../shared/state.ts'
import { typing } from './keys.ts'

const css = `
#made { border: 0; border-radius: 12px; padding: 0; background: #1b1a17f5; color: #ece6da; width: min(calc(100vw - 24px), 940px); max-width: none; height: calc(100dvh - 24px); max-height: 860px; overflow: hidden }
#made[open] { display: flex; flex-direction: column } #made::backdrop { background: #0007 }
#made header { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 14px 8px } #made header h2 { margin: 0; font-size: 18px; color: inherit }
#made button { font: inherit; color: inherit; cursor: pointer; border: 0; border-radius: 6px } #made :is(header, .trail, .chips) button { background: #ffffff18; padding: 7px 14px; min-height: 40px }
#made .body { overflow-y: auto; min-height: 0; flex: 1; outline: none; padding: 0 14px 16px } #made p { margin: 6px 0; font-size: 14px; color: #b9b2a4 } #made h3 { margin: 18px 0 8px; font-size: 14px; color: #dcb377 }
#made details { font-size: 15px; line-height: 1.45 } #made summary { cursor: pointer; color: #dcb377; font-weight: 600; font-size: 14px; padding: 6px 0 } #made details p { color: inherit; font-size: 15px } #made details ul { margin: 6px 0; padding-left: 20px } #made details li { display: list-item; list-style: disc; border: 0; padding: 0; margin: 4px 0 } #made td span { white-space: nowrap } #made td span button { white-space: normal }
#made .chips, #made .trail { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; align-items: center } #made .chips button { font-size: 14px; padding: 6px 12px } #made .chips [aria-pressed=true] { background: #d9a86c; color: #1b1a17; font-weight: 600 } #made .trail span { color: #b9b2a4; font-size: 14px }
#made .cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start } #made article { background: #ffffff0d; border-radius: 12px; padding: 12px 14px; min-width: 0 }
#made h4 { margin: 0 0 8px; display: flex; justify-content: space-between; align-items: start; gap: 10px; font-size: 16px } #made h4 span { flex: none; font-weight: 400; font-size: 13px; padding: 2px 9px; border-radius: 9px; color: #fff; background: #3d6c8f } #made h4 .can { background: #457238 } #made h4 .missing { background: #a0562f } #made h4 .seldom { background: #7d6420 }
#made table { width: 100%; border-collapse: collapse; font-size: 14px } #made :is(th, td) { text-align: left; vertical-align: baseline; padding: 5px 6px 5px 0; border-bottom: 1px solid #ffffff1c; overflow-wrap: anywhere } #made th { color: #b9b2a4; font-weight: 400; font-size: 13px } #made :is(th, td):first-child { width: 14px } #made :is(th, td):nth-child(2) { width: 34% } #made :is(th, td):nth-child(3) { width: 52px }
#made td button { background: none; padding: 1px 2px; margin: -1px -2px; text-align: left; text-decoration: underline; text-decoration-color: #ece6da66; text-underline-offset: 3px } #made td button:is(:hover, :focus-visible) { background: #ffffff18 } #made td b button { font-weight: 700 }
#made .fits { list-style: none; margin: 0; padding: 0 } #made .fits button { display: block; width: 100%; text-align: left; background: none; padding: 9px 8px; min-height: 44px; font-size: 15px } #made .fits li { border-bottom: 1px solid #ffffff14 } #made .fits button:is(:hover, :focus-visible) { background: #ffffff18 } #made .fits small { display: block; color: #b9b2a4; font-size: 13px }
@media (max-width: 700px) { #made .cards { grid-template-columns: minmax(0, 1fr) } #made { max-height: none } } @media (pointer: coarse) { #made td button { padding: 6px 4px; margin: -3px -4px } }`
const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]) => { const e = Object.assign(document.createElement(name), o); e.append(...inside); return e }

const NOW: Record<Now, string> = { made: 'Made', can: 'He can make it now', seldom: 'Seldom works now', missing: 'A part is missing' }, POINT = [['○', 'He has none and knows no place'], ['◐', 'Too little of it'], ['●', 'He has it or knows a place']] as const
/** The filters. What seldom works is still something that he can make. */
const FILTERS: [name: string, of: Now[]][] = [['All', ['made', 'can', 'seldom', 'missing']], ['He can make it now', ['can', 'seldom']], ['A part is missing', ['missing']], ['Made', ['made']]]
/** One step on the way in: a card, a part of a card, or one material. */
type Step = { name: string; card?: string; part?: string; thing?: string }

/** "How it is made": all that he can build or make, its parts, and what is missing now. A press on a part or on a material shows how that is made in turn. Key: H. Gives back what to call now and then while the page runs: it works only while the sheet is open. */
export function openHowMade(o: { shown(): { s: State; now: number } | undefined; areas(): Record<string, AreaFile> | undefined }): () => void {
  document.head.append(el('style', { textContent: css }))
  const button = el('button', { id: 'howmade', textContent: 'How it is made', title: 'All that he can build or make, and how. Key: H' }), shut = el('button', { textContent: 'Close' }), body = el('div', { className: 'body', tabIndex: -1 }), sheet = el('dialog', { id: 'made' }, el('header', {}, el('h2', { textContent: 'How it is made' }), shut), body)
  sheet.setAttribute('aria-label', 'How it is made'); document.querySelector('#time .ways #has')!.after(button); document.body.append(sheet)
  let was = '', trail: Step[] = [], filter = 0, told = true, tops: number[] = []

  const go = (to: Step[]) => { const back = to.length < trail.length; if (!back) tops[trail.length] = body.scrollTop; trail = to; was = ''; draw(); body.scrollTop = back ? tops[to.length] ?? 0 : 0; body.focus({ preventScroll: true }) }
  const press = (name: string, title: string, step: Step) => el('button', { type: 'button', textContent: name, title, onclick: () => go([...trail, step]) })
  function row(c: Card, p: Part) {
    const point = el('span', { textContent: POINT[p.point][0], title: POINT[p.point][1] }), more = p.more ? [`and ${p.more} more`] : []
    point.setAttribute('role', 'img'); point.setAttribute('aria-label', POINT[p.point][1])
    const name = p.of ? press(p.name, 'How it is made', { name: p.name, card: p.of }) : p.fits.length ? press(p.name, 'What fits, and how he gets it', { name: p.name, card: c.key, part: p.name }) : p.name
    const fits = p.fits.flatMap((f, i) => { const b = press(f.name, 'How he gets it', { name: big(f.name), thing: f.key }); return [el('span', {}, f.best ? el('b', {}, b) : b, i < p.fits.length - 1 ? ',' : ''), ' '] })
    return el('tr', {}, el('td', {}, point), el('td', {}, name, ...(p.may ? [' (not needed)'] : [])), el('td', { textContent: p.pieces }), el('td', {}, ...fits, ...more))
  }
  function cardOf(c: Card) {
    const own = c.group === 'own', heads = ['', 'Part', 'Pieces', ...(own ? [''] : ['What fits (best in bold)'])].map(t => el('th', { textContent: t, scope: 'col' }))
    return el('article', {}, el('h4', {}, c.name, el('span', { className: c.now, textContent: NOW[c.now] })), ...(c.parts.length ? [el('table', {}, el('thead', {}, el('tr', {}, ...heads)), el('tbody', {}, ...c.parts.map(p => row(c, p))))] : []), el('p', { textContent: [c.hours && `${own ? 'Took' : 'Takes'} ${hoursWords(c.hours)} of his time.`, ...c.says].filter(Boolean).join(' ') }))
  }
  const cards = (of: Card[]) => el('div', { className: 'cards' }, ...of.map(cardOf))
  function intro() {
    const d = el('details', { open: told }, el('summary', { textContent: 'How building works' }),
      el('p', { textContent: 'It is not like Minecraft. There is no fixed list of items and no crafting table. He says what he does in his own words: "I tie three flat stones on two sticks with rope, for a shelf." The world then looks at the materials:' }),
      el('ul', {}, ...([['Each material has properties', ', such as long, stiff, flat, sharp, or easy to bend.'], ['Each thing has parts that need a property.', ' A shelf needs something flat on top, something stiff as legs, and something that binds. Vines, rope or reeds all bind, but vines hold better.'], ['Wrong material gives a true result', ', such as "Everything rolls off it." He learns from that.'], ['He gets better with practice.', ' Good material and skill make a thing that lasts longer.'], ['He can also invent things', ' that are on no list, and find new materials with fire, water and grinding.']] as const).map(([b, t]) => el('li', {}, el('b', { textContent: b }), t))),
      el('p', { textContent: 'This page is only for you. He does not see it, because he must find out by himself.' }))
    d.ontoggle = () => { told = d.open }
    return d
  }
  function inside(all: ReturnType<typeof howMade>): Node[] {
    const step = trail.at(-1), by = (keys: string[]) => all.cards.filter(c => keys.includes(c.key))
    if (!step) {
      const chips = el('div', { className: 'chips' }, ...FILTERS.map(([name, of], i) => { const b = el('button', { type: 'button', textContent: `${name} (${all.cards.filter(c => of.includes(c.now)).length})`, onclick: () => { filter = i; was = ''; draw() } }); b.setAttribute('aria-pressed', String(i === filter)); return b })), left = all.cards.filter(c => FILTERS[filter]![1].includes(c.now))
      chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Show only')
      const none: Partial<Record<Group, string>> = { own: 'Nothing of his own stands now.' }
      return [intro(), chips, el('p', { textContent: '● He has it or knows a place where it lies. ◐ Too little of it. ○ Missing. Press on a part or a material to see how he gets it.' }), ...(Object.keys(GROUPS) as Group[]).flatMap(g => { const of = left.filter(c => c.group === g); return of.length || (filter === 0 && none[g]) ? [el('h3', { textContent: GROUPS[g] }), of.length ? cards(of) : el('p', { textContent: none[g]! })] : [] }), ...(left.length ? [] : [el('p', { textContent: 'Nothing now.' })])]
    }
    const way = el('div', { className: 'trail' }, el('button', { type: 'button', textContent: 'Back', onclick: () => go(trail.slice(0, -1)) }), el('span', { textContent: ['All', ...trail.map(t => t.name)].join(' › ') }))
    if (step.thing) {
      const m = all.source(step.thing), ways = by(m.ways)
      return [way, el('h3', { textContent: m.name }), ...m.says.map(t => el('p', { textContent: t })), ...(ways.length ? [cards(ways)] : [])]
    }
    const card = by([step.card!])[0], part = step.part && card?.parts.find(p => p.name === step.part)
    if (!part) return [way, ...(card ? [cards([card])] : [])]
    const fit = (f: Fit) => { const m = all.source(f.key), b = press('', 'How he gets it', { name: m.name, thing: f.key }); b.append(f.best ? el('b', { textContent: m.name }) : m.name, `, ${f.n} ${f.n === 1 ? 'piece' : 'pieces'}`, el('small', { textContent: [...m.says, ...(m.ways.length ? [`He can get it by work: ${by(m.ways).map(c => c.name.toLowerCase()).join(', ')}.`] : [])].join(' ') })); return el('li', {}, b) }
    return [way, el('h3', { textContent: `${card!.name}. ${part.name}` }), el('p', { textContent: 'One of these is enough. The best is in bold.' }), el('ul', { className: 'fits' }, ...part.fits.map(fit)), ...(part.more ? [el('p', { textContent: `${part.more} more materials fit too.` })] : [])]
  }
  function draw() {
    const v = o.shown()
    if (!sheet.open || !v) return
    const all = howMade(v.s, v.now, deep(o.areas())), key = JSON.stringify([all.cards, trail.flatMap(t => (t.thing ? [all.source(t.thing)] : []))])
    if (key === was) return
    was = key
    const now = document.activeElement, at = now instanceof HTMLElement && body.contains(now) && now !== body ? [...body.querySelectorAll('button, summary')].indexOf(now) : -1, top = body.scrollTop
    body.replaceChildren(...inside(all))
    body.scrollTop = top; if (at >= 0) (body.querySelectorAll('button, summary')[at] as HTMLElement | undefined)?.focus({ preventScroll: true })
  }
  const open = (on: boolean) => { if (on) { was = ''; trail = []; tops = []; sheet.showModal(); draw(); body.scrollTop = 0; body.focus({ preventScroll: true }) } else sheet.close() }
  button.onclick = () => open(true); shut.onclick = () => open(false)
  sheet.onclick = e => { if (e.target === sheet) open(false) }
  sheet.onclose = () => { body.replaceChildren() } // closed, it holds nothing
  sheet.addEventListener('keydown', e => { if (e.code !== 'KeyH') e.stopPropagation() }) // the arrow keys do not move the camera behind it
  addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e) && document.body.classList.contains('here') && (sheet.open || !document.querySelector('dialog[open]'))) open(!sheet.open) })
  return draw
}
/** Did he dig a deep hole anywhere? */
const deep = (areas: Record<string, AreaFile> = {}) => Object.values(areas).some(a => Object.values(a.high).some(h => h <= -DEEP))
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
