import type { View } from '../shared/state.ts'
import { keep, read } from './store.ts'
import { enough, heard } from './words.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
type Said = { at: number; text: string; until?: number }
const DAY = 24 * 3600_000
/** The box to talk to him. Your last words stay over it until he has heard them, also when you come back later. Gives back a function that takes each new view. */
export function talk(used: (name: string) => void): (v: View) => void {
  const form = $<HTMLFormElement>('talk'), who = $<HTMLInputElement>('who'), field = $<HTMLInputElement>('words'), send = $<HTMLButtonElement>('send'), note = $('note'), mine = $('mine'), [quote, state] = [...mine.children] as [HTMLElement, HTMLElement]
  const tell = (text: string) => { note.textContent = text; note.hidden = !text }
  let last: Said | null = null, view: View | undefined, skew = 0
  try { const k = JSON.parse(read('said') ?? 'null') as Said | null; if (k && typeof k.text === 'string' && Date.now() - k.at < DAY) last = k } catch { /* not ours */ }
  const drop = () => { last = null; keep('said', 'null'); mine.hidden = true }
  const write = (text: string) => { if (state.textContent !== text) state.textContent = text; quote.textContent = last!.text; mine.hidden = false }
  const draw = () => {
    if (!last || !view) return
    const w = view.words, now = Date.now(), late = now + skew - last.at > 60_000
    if (last.until !== undefined) return now > last.until ? drop() : undefined
    if (w?.reached.includes(last.at)) { last.until = now + 120_000; keep('said', 'null'); return write('He heard you.') }
    if (w && !w.waiting.includes(last.at) && view.now > last.at) return drop() // nobody knows what became of them
    write(heard(view.state, !!view.cost, late))
    if (!view.cost && late) drop() // without a mind nothing more comes
  }
  setInterval(draw, 5000)
  field.onkeydown = e => { if (e.key === 'Enter' && send.disabled && field.value.trim()) tell('Wait a moment before you say more.') } // a form with a disabled button does not send, and says nothing
  form.onsubmit = async e => {
    e.preventDefault()
    const text = field.value.trim()
    if (!text || send.disabled) return
    send.disabled = true
    let wait = 0
    try {
      const r = await fetch('say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, name: who.value.trim() }) })
      if (r.ok) {
        used(who.value.trim()); field.value = ''; wait = 20; tell('')
        last = { at: Number(r.headers.get('X-At')), text }; keep('said', JSON.stringify(last))
        if (view) write(heard(view.state, !!view.cost))
      } else if (r.status === 429) { wait = Number(r.headers.get('Retry-After')) || 20; tell(enough(wait)) }
      else tell('He did not hear you. The world did not take the message.')
    } catch { tell('He did not hear you. No contact with the world.') }
    setTimeout(() => { send.disabled = false; tell('') }, Math.min(60, Math.max(wait, 4)) * 1000)
  }
  return v => { view = v; skew = v.now - Date.now(); draw() }
}
