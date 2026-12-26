import { GRADES, type WiseShown } from '../shared/wise.ts'

const css = `
#learned .grade { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px } #learned .steps { display: flex; gap: 4px } #learned .steps i { width: 13px; height: 13px; border-radius: 3px; box-shadow: inset 0 0 0 1.5px #d9a86c } #learned .steps .on { background: #d9a86c }
#learned p { overflow-wrap: anywhere } #learned :is(.quiet, .skills) { margin-top: 4px } #learned li { display: block; padding: 6px 0 } #learned ul { margin-top: 8px; border-bottom: 1px solid #35322b } #learned q { font: 16px/1.5 Georgia, serif; overflow-wrap: anywhere } #learned small { display: block; color: #a79f90; font-size: 14px }
#learned summary { cursor: pointer; color: #cfc7b8; font-size: 14px; padding: 6px 0 } #learned details ul { margin: 0 }`
const el = <K extends keyof HTMLElementTagNameMap>(name: K, o: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]) => { const e = Object.assign(document.createElement(name), o); e.append(...inside); return e }
const big = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1)

/** So many of his rules are open at once. The others wait behind one press, so that the part stays short on a phone. */
export const OPEN = 3
type Said = { words: string; says: string }
/** The part in words. null: the world does not say it, so the page shows nothing. */
export function learnedOf(w: WiseShown | undefined): { grade: string; step: number; next: string; rules: Said[]; more: Said[]; skills: string } | null {
  const grade = w && GRADES[w.grade]
  if (!grade) return null
  const to = GRADES[w.grade + 1], needs = w.next.filter(n => n.have < n.need).map(n => `${big(n.what)}: ${n.need === 1 ? 'not yet' : `${n.have} of ${n.need}`}.`)
  const rules = [...w.rules].sort((a, b) => Number(b.firm) - Number(a.firm) || b.for - a.for).map(r => ({ words: r.words, says: `It was so ${r.for === 1 ? 'one time' : `${r.for} times`}. ${r.firm ? 'Firm.' : 'Not firm yet.'}` }))
  return { grade, step: w.grade + 1, next: to ? [`Next: ${to}.`, ...needs].join(' ') : 'This is the last step.', rules: rules.slice(0, OPEN), more: rules.slice(OPEN), skills: w.skills.map(k => `${big(k.name)}: ${k.word}.`).join(' ') }
}

/** "What he has learned to do", in the details: his grade, what is missing for the next one, his own rules and his skills. Gives back what to call with each view. All of it is set as text, because he wrote the rules. */
export function openLearned(): (w: WiseShown | undefined) => void {
  document.head.append(el('style', { textContent: css }))
  const body = el('div'), part = el('section', { id: 'learned', hidden: true }, el('h2', { textContent: 'What he has learned to do' }), body)
  document.getElementById('diary')!.after(part)
  let was = ''
  const row = (r: Said) => el('li', {}, el('q', { dir: 'auto', textContent: r.words }), el('small', { textContent: r.says }))
  return w => {
    const l = learnedOf(w), key = JSON.stringify(l)
    if (key === was) return
    was = key; part.hidden = !l
    if (!l) return body.replaceChildren()
    const steps = el('span', { className: 'steps' }, ...GRADES.map((_, i) => el('i', { className: i < l.step ? 'on' : '' }))), open = !!body.querySelector('details')?.open
    steps.setAttribute('role', 'img'); steps.setAttribute('aria-label', `Step ${l.step} of ${GRADES.length}`)
    body.replaceChildren(el('p', { className: 'grade' }, l.grade, steps), el('p', { className: 'quiet', textContent: l.next }),
      ...(l.rules.length ? [el('ul', {}, ...l.rules.map(row))] : [el('p', { className: 'quiet', textContent: 'He has no rules of his own yet.' })]),
      ...(l.more.length ? [el('details', { open }, el('summary', { textContent: l.more.length === 1 ? 'One more rule' : `${l.more.length} more rules` }), el('ul', {}, ...l.more.map(row)))] : []),
      ...(l.skills ? [el('p', { className: 'skills', textContent: l.skills })] : []))
  }
}
