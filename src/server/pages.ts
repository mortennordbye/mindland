import { join } from 'node:path'
import { load, save } from './keep.ts'
import { Shelf } from './shelf.ts'
import { cut } from './speech.ts'

export type Page = { id: number; title: string; text: string; at: number; changed: number; hand: number } // hand: how sure the writing is, 0 to 1
type File = { next: number; pages: Page[]; open: number }
export const LONGEST_PAGE = 12_000, LONGEST_PART = 3000
const MOST_NEAR = 60_000 // so many letters stay in the file that is written again each time. The texts that he touched last are in it
const plain = (t: string) => t.trim().toLowerCase()

/** What he wrote and kept in the house. It has no end. Only the one that lies open on the table can be read by others. */
export class Pages {
  #file: string
  #f: File = { next: 1, pages: [], open: 0 }
  #old: Shelf<Page>

  constructor(dir: string) {
    this.#file = join(dir, 'pages.json')
    this.#f = load(this.#file, this.#f)
    this.#old = new Shelf(dir, 'pages', p => p.id)
  }
  #save() {
    const f = this.#f, size = () => f.pages.reduce((n, p) => n + p.text.length, 0)
    if (size() > MOST_NEAR) {
      let left = size()
      const go = [...f.pages].sort((a, b) => a.changed - b.changed).filter(p => left > MOST_NEAR / 2 && ((left -= p.text.length), true))
      f.pages = this.#old.put(go, f.pages)
    }
    save(this.#file, f)
  }
  /** An old one that he works on again lies with the new ones. */
  #near(p: Page): Page {
    const here = this.#f.pages.find(o => o.id === p.id)
    if (here) return here
    const made = { ...p }
    this.#f.pages = [...this.#f.pages, made]
    return made
  }

  /** All of them, those that he touched last at the end. */
  get all(): readonly Page[] { return this.#old.with(this.#f.pages) }
  get open(): Page | null { return this.#f.open ? this.all.find(p => p.id === this.#f.open) ?? null : null }
  find(title: string) { return this.all.find(p => plain(p.title) === plain(title)) }

  /** Is there room for it? A new one always has. */
  room(title: string, text: string): boolean {
    const old = this.find(title)
    return !old || old.text.length + text.slice(0, LONGEST_PART).length + 2 <= LONGEST_PAGE
  }
  /** A new page, or more text at the end of an old one. null: there is no room. */
  write(title: string, text: string, hand: number, now: number): 'new' | 'more' | null {
    const old = this.find(title), part = cut(text, LONGEST_PART)
    if (!this.room(title, text)) return null
    if (old) { const p = this.#near(old); Object.assign(p, { text: `${p.text}\n\n${part}`, changed: now, hand }) }
    else this.#f.pages = [...this.#f.pages, { id: this.#f.next++, title: cut(title, 80), text: part, at: now, changed: now, hand }]
    this.#save()
    return old ? 'more' : 'new'
  }
  rename(p: Page, title: string): Page { const mine = this.#near(p); mine.title = cut(title, 80); this.#f.pages = [...this.#f.pages]; this.#save(); return mine }
  lay(p: Page | null) { this.#f.open = p?.id ?? 0; this.#save() }
}
