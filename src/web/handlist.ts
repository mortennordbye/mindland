/** The list of the hand: each thing that can be put into the world, with its picture. One is chosen here, and the click on the ground is in hand.ts. A part of the admin page. */
import type { Ask, GIFTS } from '../server/hand.ts'
import { some, stuff } from '../shared/craft.ts'
import { pictureOf, type openPhotos } from './photos.ts'

export type El = (tag: string, cls?: string, ...inside: (Node | string)[]) => HTMLElement
type Thing = { id: string; name: string }
export type Choice = Thing & { group: string }
const POCKET = 'In your pocket', big = (t: string) => t[0]!.toUpperCase() + t.slice(1), an = (t: string) => (/^an? /.test(t) ? t : `${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}`)

export const LIST_STYLE = `
  #list { display: flex; flex-direction: column; gap: 10px; background: #1b1a17f2; border-radius: 12px; padding: 14px; pointer-events: auto; font-size: 14px; line-height: 1.4 }
  #list h2 { margin: 0 30px 0 0; font-size: 17px; color: #ece6da } #list .x { position: absolute; right: 8px; top: 8px; width: 34px; height: 34px; background: none; border: 0; color: #bdb5a6; font-size: 20px; line-height: 1 }
  #list input:not([type=checkbox]), #list textarea { width: 100%; background: #38342c; color: #ece6da; border: 0; border-radius: 6px; padding: 8px 11px; font: inherit } #list ::placeholder { color: #bdb5a6; opacity: 1 }
  .chips { display: flex; flex-wrap: wrap; gap: 6px } .chips button { background: #38342c; border: 0; border-radius: 7px; padding: 5px 10px } .chips [aria-pressed=true] { background: #d9a86c; color: #1b1a17; font-weight: 600 }
  .tiles { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; position: relative; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; align-content: start; grid-auto-rows: max-content; scrollbar-width: thin; scrollbar-color: #ffffff40 transparent }
  .tiles h3 { grid-column: 1 / -1; margin: 4px 0 0; font-size: 14px; color: #e6c79c } .tiles p { grid-column: 1 / -1; margin: 8px 0; color: #bdb5a6 }
  .tiles button { display: flex; flex-direction: column; align-items: center; min-height: 106px; background: #2a2822; border: 2px solid transparent; border-radius: 8px; padding: 4px 4px 7px; font-size: 13px; line-height: 1.2; overflow-wrap: anywhere } .tiles button:hover { background: #322f28 } .tiles [aria-pressed=true] { border-color: #d9a86c; background: #3a3427 } .tiles button:focus-visible { outline-offset: -2px }
  .tiles i { display: block; width: 72px; max-width: 100%; height: 66px; flex: none } img { display: block; width: 100%; height: 100%; object-fit: contain }
  .foot-of { border-top: 1px solid #ffffff1c; padding-top: 11px; display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center } .foot-of > i { width: 76px; height: 70px; flex: none } .foot-of .text { flex: 1; min-width: 110px } .foot-of b { display: block } .foot-of small { display: block; color: #bdb5a6; font-size: 13px }
  .foot-of label { display: flex; align-items: center; gap: 7px; color: #bdb5a6; font-size: 13px } .foot-of label.long { flex-basis: 100% } #list .foot-of input[type=number] { width: 62px; padding: 5px 4px 5px 9px; color-scheme: dark } #list input[type=checkbox] { accent-color: #d9a86c; width: 16px; height: 16px; margin: 0 }
  .ways { display: grid; gap: 7px; justify-items: end } .foot-of.fixed small { display: none }
  .foot-of .go { margin-top: 5px; background: #f6f0e2; color: #2b2620; border: 0; border-radius: 8px; padding: 7px 13px }
  @media (max-width: 700px), (max-height: 500px) {
    #list { flex: 0 1 auto; height: 50vh; min-height: 0; gap: 8px; padding: 11px } .tiles button { min-height: 96px; font-size: 12px } .tiles i { height: 58px } #list input:not([type=checkbox]), #list textarea { font-size: 16px }
    #list.one { height: auto; padding: 8px 46px 8px 10px } #list.one > :not(.foot-of, .x) { display: none } #list.one .foot-of { border: 0; padding: 0; gap: 8px } #list.one .foot-of > i { width: 44px; height: 40px } #list.one small { display: none } #list.one .ways { display: flex; align-items: center; gap: 8px } #list.one .foot-of .text { min-width: 58px; line-height: 1.25 } #list.one .foot-of input[type=number] { width: 52px } #list.one label:not(.long) { max-width: 84px; line-height: 1.2 } #list.one .word { display: none } #list:not(.one) .foot-of { display: none }
  }
  @media (max-height: 500px) { #list:not(.one) { height: calc(100vh - 82px) } }
  @media (pointer: coarse) { .chips button { min-height: 40px } }`

/** changed: another thing is chosen, or none. shut: the button that closes. put: "Put here" was pressed. */
export function openList(el: El, photos: ReturnType<typeof openPhotos>, on: { changed(): void; shut(): void; put(): void }) {
  const button = (text: string, cls: string, what: () => void) => { const b = el('button', cls, text) as HTMLButtonElement; b.type = 'button'; b.onclick = what; return b }
  const picture = (id?: string) => el('i', '', photos.show(document.createElement('img'), id))
  const shut = button('×', 'x', () => (chosen && !find.getClientRects().length ? choose() : on.shut())), find = el('input') as HTMLInputElement, chips = el('div', 'chips'), tiles = el('div', 'tiles'), foot = el('div', 'foot-of'), box = el('section', '', shut, el('h2', '', 'What you can put there'), find, chips, tiles, foot)
  const many = el('input') as HTMLInputElement, words = el('textarea') as HTMLTextAreaElement, leaf = el('input') as HTMLInputElement
  many.type = 'number'; many.min = '1'; many.max = '20'; many.value = '3'; leaf.type = 'checkbox'; words.rows = 3; words.maxLength = 600; words.placeholder = 'What the letter says'; words.setAttribute('aria-label', 'What the letter says'); find.type = 'search'; find.setAttribute('aria-label', 'Search the things')
  box.id = 'list'; shut.setAttribute('aria-label', 'Close'); box.setAttribute('aria-label', 'What you can put there'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Go to a group')
  let groups: [string, Thing[]][] = [], chosen: Choice | undefined, drawn = '', fixed = false, own = 0, b = el('b')

  const counted = () => chosen && ['To build with', 'Food'].includes(chosen.group), n = () => Math.min(20, Math.max(1, Math.round(Number(many.value)) || 1))
  /** "3 sticks", "basket", "white shell": what goes there, without an article. */
  const label = () => (!chosen ? '' : counted() ? some(n(), chosen.id) : chosen.group === 'Tools' ? stuff(chosen.id).one : chosen.name.replace(/^an? /, ''))
  const mark = (name: string) => { for (const c of chips.children) c.setAttribute('aria-pressed', String(c.textContent === name)) }
  const tile = (t: Thing, group: string) => {
    const e = button('', '', () => choose(chosen?.id === t.id && chosen.group === group ? undefined : { ...t, group }))
    e.append(picture(group === POCKET ? pictureOf(t.id, t.name) : t.id), big(t.name)); e.dataset.key = `${group} ${t.id}`; e.setAttribute('aria-pressed', String(chosen?.id === t.id && chosen.group === group))
    return e
  }
  function draw() {
    const q = find.value.trim().toLowerCase(), some = groups.map(([g, all]) => [g, all.filter(t => t.name.toLowerCase().includes(q))] as const).filter(([, all]) => all.length)
    tiles.replaceChildren(...(some.length ? some.flatMap(([g, all]) => [el('h3', '', g), ...all.map(t => tile(t, g))]) : [el('p', '', 'Nothing here has this name.')]))
  }
  function choose(c?: Choice) {
    chosen = c
    for (const e of tiles.querySelectorAll<HTMLElement>('button')) e.setAttribute('aria-pressed', String(!!c && e.dataset.key === `${c.group} ${c.id}`))
    leaf.checked = false
    box.classList.toggle('one', !!c); feet(); on.changed()
    tiles.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); own = tiles.scrollTop // the lines below take some of its room
  }
  /** What stands below the list for the chosen thing: the same choices as each kind of thing has on the server. */
  function feet() {
    foot.hidden = !chosen; foot.classList.toggle('fixed', fixed)
    if (!chosen) return
    const name = label(), c = chosen, gift = c.group !== 'Special' && c.group !== POCKET
    b = el('b', '', big(counted() ? name : an(name)))
    foot.replaceChildren(picture(c.group === POCKET ? pictureOf(c.id, c.name) : c.id), el('div', 'text', b, el('small', '', `Click on the ground where ${counted() && n() > 1 ? 'they go' : 'it goes'}.`), ...(fixed ? [button('Put here', 'go', on.put)] : [])),
      ...(gift ? [el('div', 'ways', ...(counted() ? [el('label', '', el('span', 'word', 'How many'), many)] : []), el('label', '', leaf, 'Wrapped in a leaf'))] : []), ...(c.id === 'note' ? [el('label', 'long', words)] : []))
  }
  many.setAttribute('aria-label', 'How many'); many.oninput = () => { b.textContent = big(label()); on.changed() }
  const top = (h: HTMLElement) => h.offsetTop
  find.oninput = () => { draw(); tiles.scrollTop = 0; mark('All') }
  tiles.onscroll = () => { if (Math.abs(tiles.scrollTop - own) < 2) return; own = -9; mark(tiles.scrollTop < 8 ? 'All' : [...tiles.querySelectorAll('h3')].findLast(h => top(h) <= tiles.scrollTop + 40)?.textContent ?? 'All') } // own: where a press on a group went, and that group stays marked
  feet()

  return {
    box, choose, label,
    get chosen() { return chosen },
    /** A letter is gone when it lies there, so the next one is a new one. */
    clear(sent?: string) { if (words.value === sent) words.value = '' },
    /** at: a spot was chosen before the thing. */
    fix(at: boolean) { if (at !== fixed) { fixed = at; feet() } },
    fill(put: typeof GIFTS, pocket: Thing[]) {
      const key = JSON.stringify([put, pocket])
      if (key === drawn) return
      drawn = key; groups = [...(pocket.length ? [[POCKET, pocket] as [string, Thing[]]] : []), ...Object.entries(put)]
      const at = tiles.scrollTop
      if (!chips.children.length) chips.append(...['All', ...Object.keys(put)].map(g => button(g, '', () => {
        if (find.value) { find.value = ''; draw() }
        const h = [...tiles.querySelectorAll('h3')].find(h => h.textContent === g)
        tiles.scrollTop = h ? top(h) : 0; own = tiles.scrollTop; mark(g)
      })))
      if (!chips.querySelector('[aria-pressed=true]')) mark('All')
      find.placeholder = `Search ${Object.values(put).flat().length} items`
      draw(); tiles.scrollTop = at
      if (chosen?.group === POCKET && !pocket.some(p => p.id === chosen!.id)) choose()
      void photos.make(Object.values(put).flat().map(t => t.id))
    },
    /** What the world gets with the place. */
    ask: (): Ask => (chosen!.group === POCKET ? { act: 'back', what: chosen!.id } : { act: 'put', what: chosen!.id, n: n(), words: words.value, gift: leaf.checked }),
  }
}
