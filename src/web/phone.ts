import { keep, read } from './store.ts'

/** What is a phone: a narrow window, or a low one under a finger. So a phone on its side is one too, and a low window on a computer is not. The class "phone" on the page says it to all styles. */
export const PHONE = '(max-width: 700px), (max-height: 500px) and (pointer: coarse)'
export const isPhone = () => document.body.classList.contains('phone')
/** It lies on its side: the boxes stand to his left, and not over and under him. */
export const onSide = () => isPhone() && innerWidth > 500 && innerHeight <= 500

/** What can be open over his world. The browser keeps the first five for the next visit. alone: all is hidden. */
const KEPT = ['time', 'bars', 'map', 'fly', 'alone'] as const
export type Part = (typeof KEPT)[number] | 'talk' | 'menu'
export const keptOf = (text: string | null): Part[] => KEPT.filter(p => (text ?? '').split(' ').includes(p))
/** What one sees of it. The menu takes the place of all else, and the bars wait while one talks. */
export const seenOf = (on: readonly Part[]): Part[] => (on.includes('alone') ? ['alone'] : on.includes('menu') ? ['menu'] : on.filter(p => p !== 'bars' || !on.includes('talk')))
/** One press opens it, or closes it when one sees it. Over the lowest line stands one box at a time. */
export function press(on: readonly Part[], what: Part): Part[] {
  const left = on.filter(p => p !== what && p !== 'menu' && (p !== 'talk' || what === 'time'))
  return seenOf(on).includes(what) ? left : [...left, what]
}
/** What he does, for the one line: false marks the words that it leaves out there. */
export function inLine(text: string): [words: string, stays: boolean][] {
  const [, does = text, time = ''] = /^(.+?)(, [^,]+ your time)$/.exec(text) ?? [], m = /^(Asleep)( in the .+?)?( until )(about )(.+)$/.exec(does)
  return [...(m ? [[m[1]!, true], [m[2] ?? '', false], [m[3]!, true], [m[4]!, false], [m[5]!, true]] : [[does, true]]) as [string, boolean][], ...(time ? [[time, false] as [string, boolean]] : [])]
}
export function writeDoes(at: HTMLElement, text: string): void {
  if (at.textContent === text) return
  const span = (...inside: (Node | string)[]) => { const e = document.createElement('span'); e.append(...inside); return e }
  at.replaceChildren(span(...inLine(text).filter(([t]) => t).map(([t, stays]) => (stays ? t : span(t)))))
}

const $ = (id: string) => document.getElementById(id)
/** The buttons of the window in the order of the menu. They are the same buttons as on a computer, with all that they do. */
const MENU = ['look-back', 'his-life', 'wrap', 'show-mind', 'has', 'howmade', 'letter', 'show-map', 'show-fly', 'sound', 'open', 'hand', 'admin', 'hide-all', 'open-text', 'loud']
/** These stand over the land while they are on, because the menu is not there then. */
const isOn = (b: HTMLElement) => ['open', 'hand', 'admin'].includes(b.id) && [b.ariaExpanded, b.ariaPressed].includes('true')
/** To a button, or to "Menu" when the button is in there. */
export const focusOn = (b: HTMLElement): void => (b.getClientRects().length ? b : $('to-menu'))?.focus({ preventScroll: true })

/** On a phone: one line about him, three buttons and a menu. bars: shows or hides his bars. Gives back what puts new buttons in their place. */
export function openPhone(o: { bars(on: boolean): void }) {
  const is = matchMedia(PHONE), body = document.body, menu = $('menu')!, tops = $('buttons')!, toMenu = $('to-menu')!, dots = $('dots')!, homes = new Map<HTMLElement, Comment>()
  let on = keptOf(read('phone'))
  function place() {
    let n = 0
    for (const b of MENU.map($)) {
      if (!b || (!is.matches && !homes.has(b))) continue
      if (!homes.has(b)) { const home = new Comment(b.id); b.before(home); homes.set(b, home) }
      const to = !is.matches ? null : isOn(b) ? tops : menu, had = document.activeElement === b, was = b.previousSibling
      if (!to) { if (was !== homes.get(b)) homes.get(b)!.after(b) }
      else if (to === tops) { if (b.parentNode !== tops) { tops.append(b); if (document.activeElement === toMenu) focusOn(b) } }
      else if (menu.children[n++] !== b) menu.insertBefore(b, menu.children[n - 1] ?? null)
      if (had && b.previousSibling !== was) focusOn(b)
    }
    const news = !!$('wrap')?.querySelector('i')?.textContent || $('letter')!.classList.contains('new')
    for (const [b, name] of [[toMenu, on.includes('menu') ? 'Close' : 'Menu'], [dots, 'Show the buttons']] as const) { b.classList.toggle('new', news); b.ariaLabel = news ? `${name}, something new` : name }
  }
  function show() {
    const seen = seenOf(on)
    body.classList.toggle('phone', is.matches); body.dataset.shows = seen.join(' ')
    for (const [id, part] of [['line', 'time'], ['happy', 'bars'], ['to-talk', 'talk'], ['to-menu', 'menu']] as const) $(id)!.ariaExpanded = String(seen.includes(part))
    for (const [id, part] of [['show-map', 'map'], ['show-fly', 'fly']] as const) $(id)!.ariaPressed = String(on.includes(part))
    toMenu.textContent = seen.includes('menu') ? 'Close' : 'Menu'
    place(); o.bars(seen.includes('bars'))
    dispatchEvent(new Event('resize')) // the map draws itself again
  }
  const toggle = (what: Part) => { on = press(on, what); keep('phone', keptOf(on.join(' ')).join(' ')); show() }
  for (const [id, part] of [['line', 'time'], ['happy', 'bars'], ['to-menu', 'menu'], ['show-map', 'map'], ['show-fly', 'fly']] as const) $(id)!.onclick = () => toggle(part)
  $('to-talk')!.onclick = () => { toggle('talk'); if (on.includes('talk')) $('words')!.focus({ preventScroll: true }) } // at once, or a phone does not bring its keys
  $('hide-all')!.onclick = () => { toggle('alone'); dots.focus({ preventScroll: true }) }
  dots.onclick = () => { toggle('alone'); toMenu.focus({ preventScroll: true }) }
  const shut = () => { if (seenOf(on).includes('menu')) toggle('menu') }
  // The menu closes before its button does its work. Only the sound leaves it open, because how loud it is stands there too.
  menu.addEventListener('click', e => { const b = (e.target as Element).closest('button'); if (!b || b.id === 'sound') return; if (b.id === 'show-mind' && b.ariaPressed !== 'true') on = on.filter(p => p !== 'time' && p !== 'bars') /* it needs the room */; shut(); if (!e.detail) toMenu.focus({ preventScroll: true }) }, true)
  addEventListener('pointerdown', e => { if (!(e.target as Element).closest?.('#menu, #tabs')) shut() })
  addEventListener('keydown', e => { if (e.code === 'Escape' && is.matches && seenOf(on).includes('menu')) { shut(); toMenu.focus({ preventScroll: true }) } })
  is.addEventListener('change', show)
  const look = new MutationObserver(place)
  for (const id of ['open', 'hand', 'admin', 'letter', 'wrap']) look.observe($(id)!, { attributes: true, attributeFilter: ['class', 'aria-expanded', 'aria-pressed'], childList: true, characterData: true, subtree: true })
  show()
  return { place, toggle }
}
