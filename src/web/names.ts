import { keep, read } from './store.ts'

/** The name of the person at this window: pick one used before, or type a new one. Only this browser knows the list. */
const MOST = 8
const known = (): string[] => { try { const l = JSON.parse(read('names') ?? '[]') as unknown; return Array.isArray(l) ? l.filter(n => typeof n === 'string') : [] } catch { return [] } }

export function names(...fields: HTMLInputElement[]) {
  const list = document.getElementById('names')!, last = read('who') ?? ''
  const show = () => list.replaceChildren(...known().map(n => { const o = document.createElement('option'); o.value = n; return o }))
  const set = (name: string) => { keep('who', name); for (const f of fields) f.value = name }
  for (const f of fields) {
    // A browser offers only names that fit to the text in the field. So the field is empty while you choose.
    f.onfocus = () => { f.placeholder = f.value || f.placeholder; f.dataset.was = f.value; f.value = '' }
    f.oninput = () => { f.dataset.typed = 'yes' }
    f.onblur = () => { set(f.dataset.typed ? f.value.trim() : f.dataset.was ?? ''); delete f.dataset.typed; f.placeholder = f.dataset.hint! }
    f.dataset.hint = f.placeholder
    f.onkeydown = e => {
      if ((e.key === 'Backspace' || e.key === 'Delete') && !f.value) { f.dataset.typed = 'yes'; f.placeholder = f.dataset.hint! } // the old name goes away
      if (e.key === 'Enter') { e.preventDefault(); f.blur() } // it takes the name, and does not send
    }
  }
  set(last)
  show()
  /** A name goes into the list when it was used. */
  return (name: string) => { if (name) { keep('names', JSON.stringify([name, ...known().filter(n => n !== name)].slice(0, MOST))); show() } }
}
