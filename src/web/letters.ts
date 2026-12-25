import { clockTime, dayNumber } from '../shared/clock.ts'
import type { View } from '../shared/state.ts'
import { focusOn } from './phone.ts'
import { keep, read } from './store.ts'
import { enough } from './words.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
/** The button for letters: write one to him, and read his. Gives back a function that takes each new view. */
export function letters(used: (name: string) => void): (v: View) => void {
  const button = $<HTMLButtonElement>('letter'), form = $<HTMLFormElement>('post'), page = $<HTMLTextAreaElement>('page'), from = $<HTMLInputElement>('from'), note = $('posted'), send = $<HTMLButtonElement>('deliver'), list = $('answers').querySelector('ul')!
  let newest = 0, box = true
  const label = () => { const fresh = newest > Number(read('letters') ?? 0); button.textContent = !form.hidden ? 'Close' : fresh ? 'He wrote a letter' : 'Letter'; button.classList.toggle('new', fresh) }
  const show = (on: boolean) => { form.hidden = !on; button.setAttribute('aria-expanded', String(on)); if (on) { keep('letters', String(newest)); ($('answers').hidden ? page : form).focus({ preventScroll: true }); form.scrollTop = 0 } label() }
  button.onclick = () => show(!!form.hidden)
  const close = () => { show(false); focusOn(button) }
  $('shut').onclick = close
  addEventListener('keydown', e => { if (e.key === 'Escape' && form.getClientRects().length) close() })
  form.onsubmit = async e => {
    e.preventDefault()
    const text = page.value.trim(), name = from.value.trim()
    if (!text || send.disabled) return
    send.disabled = true
    let wait = 2
    try {
      const r = await fetch('letter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(name ? { text, name } : { text }) })
      if (r.ok) { used(name); page.value = ''; wait = 60; note.textContent = box ? 'Your letter is in his mailbox.' : 'Your letter waits. He gets it when a mailbox stands at his home.' }
      else if (r.status === 429) { wait = Number(r.headers.get('Retry-After')) || 60; note.textContent = enough(wait) }
      else note.textContent = r.status === 409 ? 'The mailbox is full. Try again when he has read his letters.' : 'The world did not take the letter.'
    } catch { note.textContent = 'No contact with the world.' }
    setTimeout(() => { send.disabled = false; note.textContent = '' }, Math.min(wait, 60) * 1000)
  }
  return v => {
    box = v.state.built.some(b => b.what === 'mailbox')
    const all = v.state.wild.answers, last = all.at(-1)?.at ?? 0
    if (last === newest) return
    newest = last
    $('answers').hidden = !all.length
    list.replaceChildren(...all.toReversed().map(a => {
      const li = document.createElement('li'), t = document.createElement('time')
      t.textContent = `Day ${dayNumber(v.state.born, a.at)}, ${clockTime(a.at)}`
      li.append(t, a.text)
      return li
    }))
    if (!form.hidden) keep('letters', String(newest))
    label()
  }
}
