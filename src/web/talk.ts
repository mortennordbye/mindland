import type { View } from '../shared/state.ts'
import { keep, read } from './store.ts'
import { enough, heard } from './words.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
type Said = { at: number; text: string; sent?: number; until?: number } // at: in his time, by which the world knows the words. sent: in the time here
const DAY = 24 * 3600_000
/** The box to talk to him. Your last words stay over it until he has heard them, also when you come back later. Gives back a function that takes each new view. */
export function talk(used: (name: string) => void): (v: View) => void {
  const form = $<HTMLFormElement>('talk'), who = $<HTMLInputElement>('who'), field = $<HTMLInputElement>('words'), send = $<HTMLButtonElement>('send'), note = $('note'), mine = $('mine'), [quote, state] = [...mine.children] as [HTMLElement, HTMLElement]
  const tell = (text: string) => { note.textContent = text; note.hidden = !text }
  let busy = false, next = false // busy: one goes out now. next: he pressed Send again before it was gone
  let last: Said | null = null, view: View | undefined, skew = 0
  try { const k = JSON.parse(read('said') ?? 'null') as Said | null; if (k && typeof k.text === 'string' && Date.now() - (k.sent ?? k.at) < DAY) last = k } catch { /* not ours */ }
  const drop = () => { last = null; keep('said', 'null'); mine.hidden = true }
  const write = (text: string) => { if (state.textContent !== text) state.textContent = text; quote.textContent = last!.text; mine.hidden = false }
  const draw = () => {
    if (!last || !view) return
    const w = view.words, now = Date.now(), late = now - (last.sent ?? last.at - skew) > 60_000
    if (last.until !== undefined) return now > last.until ? drop() : undefined
    if (w?.reached.includes(last.at)) { last.until = now + 120_000; keep('said', 'null'); return write('He heard you.') }
    if (w && !w.waiting.includes(last.at) && view.now > last.at) return drop() // nobody knows what became of them
    write(heard(view.state, !!view.cost, late))
    if (!view.cost && late) drop() // without a mind nothing more comes
  }
  setInterval(draw, 5000)
  form.onsubmit = async e => {
    e.preventDefault()
    const text = field.value.trim()
    if (!text) return
    if (busy) { next = true; return } // it goes out by itself as soon as it can
    busy = true
    let wait = 1, full = false
    try {
      const r = await fetch('say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, name: who.value.trim() }) })
      if (r.ok) {
        used(who.value.trim()); if (field.value.trim() === text) field.value = ''; wait = 2; tell('')
        last = { at: Number(r.headers.get('X-At')), text, sent: Date.now() }; keep('said', JSON.stringify(last))
        if (view) write(heard(view.state, !!view.cost))
      } else if (r.status === 429) { wait = Number(r.headers.get('Retry-After')) || 20; full = wait > 4; if (full) tell(enough(wait)); else next = true }
      else tell(r.status === 409 ? 'So many words wait for him that he cannot keep yours. Try again when he has heard them.' : 'He did not hear you. The world did not take the message.')
    } catch { tell('He did not hear you. No contact with the world.') }
    send.disabled = full
    setTimeout(() => {
      busy = send.disabled = false
      if (full) tell('')
      if (next) { next = false; form.requestSubmit() }
    }, Math.min(60, wait) * 1000)
  }
  return v => { view = v; skew = v.now - Date.now(); draw() }
}
