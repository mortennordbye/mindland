import type { View } from '../shared/state.ts'

const el = <K extends keyof HTMLElementTagNameMap>(name: K, style: string, text = '') => { const e = document.createElement(name); e.style.cssText = style; e.textContent = text; return e }
type Page = { title: string; text: string; at: number; hand: number }

/** The text that he leaves open on the table: a button under the clock, and the sheet itself. Only textContent, it is his writing. */
export function openPage(): (p: View['page']) => void {
  const button = el('button', 'background:#f6f0e2;color:#2b2620;border:0;border-radius:8px;padding:7px 13px;min-height:36px;max-width:min(330px,calc(100vw - 32px));font:inherit;font-size:14px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap')
  const sheet = el('dialog', 'border:0;outline:0;border-radius:4px;padding:34px 34px 26px;width:min(560px,calc(100vw - 32px));max-height:min(720px,calc(100dvh - 48px));overflow-y:auto;background:#f1e8d4;color:#33271d;box-shadow:0 18px 60px #0009')
  const title = el('h1', 'font:700 26px/1.25 "Bradley Hand","Segoe Print",Georgia,serif;margin:0 0 16px;overflow-wrap:anywhere'), text = el('p', 'font:20px/1.6 "Bradley Hand","Segoe Print",Georgia,serif;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 22px'), close = el('button', 'background:#33271d;color:#f1e8d4;border:0;border-radius:6px;padding:8px 16px;font:inherit;cursor:pointer;min-height:40px', 'Close')
  sheet.append(title, text, close); title.id = 'page-title'; sheet.setAttribute('aria-labelledby', title.id)
  sheet.tabIndex = -1
  button.id = 'open-text'
  button.hidden = true
  document.getElementById('head')!.append(button) // right under the clock, however high that is
  document.body.append(sheet)
  close.onclick = () => sheet.close()
  sheet.onclick = e => { const r = sheet.getBoundingClientRect(); if (e.target === sheet && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) sheet.close() } // beside the paper, not on its edge
  sheet.addEventListener('keydown', e => e.stopPropagation()) // the arrow keys scroll the sheet, not the garden
  button.onclick = async () => {
    button.disabled = true
    try {
      const r = await fetch('page')
      if (!r.ok) return
      const p = await r.json() as Page
      title.textContent = p.title
      // The words of a beginner do not stand in one line.
      text.replaceChildren(...p.text.split(/(\s+)/).map((w, i) => {
        if (!w.trim()) return document.createTextNode(w)
        const s = el('span', `display:inline-block;transform:translateY(${((1 - p.hand) * 2.6 * Math.sin(i * 2.1)).toFixed(1)}px) rotate(${((1 - p.hand) * 2.4 * Math.sin(i * 1.3 + 1)).toFixed(1)}deg)`, w)
        return s
      }))
      sheet.showModal(); sheet.focus(); sheet.scrollTop = 0 // the focus on the button at the end would show the end
    } catch { /* no contact with the world: the page says so already */ } finally { button.disabled = false }
  }
  return p => { button.hidden = !p; if (p) button.textContent = `On his table: ${p.title}` }
}
