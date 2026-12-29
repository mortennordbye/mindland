import { stream } from './stream.ts'
import { asks, type Ask } from './angel.ts'
import { HisTime } from './his-time.ts'
import { openHand, type Eye } from './hand.ts'
import { howHeIs } from './life.ts'
import { doing, paint } from './words.ts'
import { LOW, needs, type Drawing, type Needs, type View } from '../shared/state.ts'
import { learn } from '../shared/kinds.ts'
import { openLand } from '../shared/terrain.ts'
import type { Step } from '../server/journal.ts'
import type { Moment, Self } from '../server/memory.ts'
import type { Night } from '../server/night.ts'
import type { Invention } from '../server/inventions.ts'
import type { Person } from '../server/people.ts'
import type { Taste } from '../server/taste.ts'
import type { Wish } from '../server/wishes.ts'
import type { Failing } from '../shared/failing.ts'
import { groveAt } from '../shared/grove.ts'
import { putFelled, putGrove } from '../shared/land.ts'

type Dated = { day: number; clock: string }
type StepView = Step & Dated
type MomentView = Moment & Dated & { now: number }
type Now = View & Dated & { needs: Needs; feeling: { word: string; why: string; own: boolean }; self: string; selves: number; named: boolean; sitting: boolean; evening?: 'can' | 'asked' }

// ---- the overlay
const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' })
host.hidden = true
const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.getElementById(id) as T
let stop: (() => void) | undefined
/** Builds elements. All text from him or from a voice goes in as text, never as HTML. */
function el(tag: string, cls = '', ...inside: (Node | string)[]): HTMLElement { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e }
const get = async <T>(path: string): Promise<T | null> => { const r = await fetch(path); return r.ok ? r.json() as Promise<T> : null }
// While the window shows a moment of the past, the lists show the same moment.
let then: number | undefined, soon: ReturnType<typeof setTimeout> | undefined, open = 'now'
const at = (sign = '?') => (then === undefined ? '' : `${sign}at=${then}`)
// An answer that comes after a newer question of the same kind is old, and nobody may see it.
const asked = new Map<string, number>()
const newest = (kind: string) => { const n = (asked.get(kind) ?? 0) + 1; asked.set(kind, n); return () => asked.get(kind) === n }
const money = (n: number) => `$${n.toFixed(n < 0.1 ? 4 : 2)}`

// ---- the stream of steps
const KINDS = { heard: 'Heard', mind: 'Came to mind', thought: 'Thought', self: 'To himself', said: 'Said aloud', did: 'Did', not: 'Tried', kept: 'Remembered', wish: 'Wishes', dream: 'Dreamed' }
type Kind = keyof typeof KINDS
const FILTERS: [string, Kind[]][] = [['All', []], ['To himself', ['self', 'thought']], ['Said aloud', ['said', 'heard']], ['Did', ['did', 'not']], ['Remembered', ['kept', 'mind']], ['Wishes', ['wish']], ['Dreams', ['dream']]]
let filter: Kind[] = []
const steps = new Map<number, StepView>()

const planOf = (i: Record<string, unknown>) => (i.steps ? `. His plan: ${[i.steps].flat().join('; ')}` : '')
function linesOf(s: StepView): [Kind, string][] {
  if (s.kind === 'event') return [['did', s.text ?? '']]
  if (s.kind === 'night') { const n = (...f: string[]) => s.night!.lines.filter(l => f.includes(l.fate)).length; return [['kept', `After his sleep: ${n('stored')} stored, ${n('joined')} joined, ${n('faint')} weak, ${n('gone')} let go. See Nights.`]] }
  if (s.kind === 'trouble') return [['not', s.text ?? '']]
  const out: [Kind, string][] = []
  if (s.kind === 'dream') {
    if (s.thinking) out.push(['thought', s.thinking])
    out.push(['dream', s.text || 'No dream.'])
    for (const t of s.stays ?? []) out.push(['kept', t])
    for (const t of s.wishes ?? []) out.push(['wish', t])
    if (s.who) out.push(['self', `Who I am: ${s.who}`])
    return out
  }
  for (const t of s.heard ?? []) out.push(['heard', t])
  for (const t of s.recalled ?? []) out.push(['mind', t])
  if (s.thinking) out.push(['thought', s.thinking])
  for (const t of s.self ?? []) out.push(['self', t])
  for (const d of s.did ?? []) {
    const i = (d.input ?? {}) as Record<string, unknown>, t = (k: string) => String(i[k] ?? '')
    if (d.ok === false) out.push(['not', `${d.name.replaceAll('_', ' ')}: ${d.result}`])
    else if (d.name === 'say') out.push(['said', t('words')])
    else if (d.name === 'talk_to_yourself') out.push(['self', t('words')])
    else if (d.name === 'wish') out.push(['wish', `${t('wish')}${i.when ? ` (${t('when')})` : ''}${planOf(i)}`])
    else if (d.name === 'change_wish') out.push(['wish', `Wish ${t('number')}: ${[t('wish'), t('when'), t('end')].filter(Boolean).join(', ')}${planOf(i)}. ${d.result ?? ''}`])
    else if (d.name === 'choose_name') out.push(['self', `My name is ${t('name')}.`])
    else if (d.name === 'remember') out.push(['kept', t('memory')])
    else if (d.name === 'feel') out.push(['self', `I feel ${t('feeling')}. ${t('why')}`])
    else if (d.name === 'write_diary') out.push(['did', `Wrote in his diary: ${t('entry')}`])
    else if (d.name === 'read_diary') out.push(['did', 'Read his diary.'])
    else if (d.name === 'draw') out.push(['did', `Drew "${t('title')}".`])
    else out.push(['did', d.result ?? `${d.name.replaceAll('_', ' ')} ${t('target') || t('thing')} ...`])
  }
  return out
}

/** "claude-haiku-5-5" is "Haiku 5.5". When the model of the night thought by day, it says why. */
const nameOf = (s: StepView) => { const [, name = '', of = ''] = /^claude-([a-z]+)-([\d-]+)$/.exec(s.model ?? '') ?? []; return [name ? `${name[0]!.toUpperCase()}${name.slice(1)} ${of.replaceAll('-', '.')}` : s.model ?? '', s.long === 'morning' ? 'after the night' : s.long === 'bored' ? 'because he was bored' : s.long ? 'because he was stuck' : ''].filter(Boolean).join(', ') }
function article(s: StepView): HTMLElement | null {
  const lines = linesOf(s).filter(([k]) => !filter.length || filter.includes(k))
  if (!lines.length) return null
  const head = el('header', '', el('span', '', `Day ${s.day}, ${s.clock}`), el('span', 'f', [s.feeling, s.mood].filter(f => f !== '').join(', ')))
  if (s.model) head.append(el('span', '', nameOf(s)))
  if (s.usd !== undefined) { const b = el('button', '', `${money(s.usd)}, sent text`); b.onclick = () => { page('raw'); picked = s.id; void raw() }; head.append(b) }
  return el('article', '', head, ...lines.map(([k, t]) => el('p', `line ${k}`, el('b', '', KINDS[k]), el('span', '', t))))
}
function drawSteps() {
  const list = [...steps.values()].sort((a, b) => b.id - a.id)
  $('steps').replaceChildren(...list.map(article).filter(a => a !== null))
  if (!$('steps').children.length) $('steps').append(el('p', 'q', list.length ? 'Nothing of this kind here.' : 'No steps yet. They come when he has his mind.'))
  $('more').hidden = !list.length || list.at(-1)!.id <= 1
}
async function older() { const n = asked.get('load'), l = await get<StepView[]>(`admin/steps?before=${Math.min(Infinity, ...steps.keys())}${at('&')}`); if (n !== asked.get('load')) return; for (const s of l ?? []) steps.set(s.id, s); drawSteps() }
function filters() { $('pick').append(...FILTERS.map(([name, kinds]) => {
  const b = el('button', '', name)
  b.setAttribute('aria-pressed', String(!kinds.length))
  b.onclick = () => { filter = kinds; for (const o of $('pick').children) o.setAttribute('aria-pressed', String(o === b)); drawSteps() }
  return b
})) }

// ---- what is now
const memo = (m: MomentView) => el('div', 'item', m.text, el('small', '', `Day ${m.day}, ${m.clock}${m.place ? `, ${m.place}` : ''}. ${m.feeling && `Felt ${m.feeling}. `}${{ happened: 'It happened', kept: 'He kept it', night: 'Stayed after a night', dream: 'A dream', small: 'A small thing of the day' }[m.kind]}. ${m.pale ? 'Let go. Only a piece of it can come back. ' : m.held ? `Of the day, not stored yet${m.worn ? ', and weak' : ''}. ` : m.worn || m.piece ? 'Unclear. ' : ''}Strength ${Math.round(m.now * 100)}, came back ${m.back} times`))
function drawNow(n: Now) {
  learn(n.kinds)
  const s = n.state
  openLand(s.land); putFelled(s.woods); putGrove(groveAt(n.next?.grove, n.now)) // this page is a program of its own beside the window, and how he is depends on where he is
  if (then === undefined) { news = n; his.take(n.now, n.speed) }
  angel(n); gifts(n)
  $('top').textContent = then !== undefined ? `Day ${n.day}, ${n.clock}` : n.cost ? `$${n.cost.today.toFixed(3)} of $${n.cost.limit.toFixed(2)}` : s.died ? 'He is dead' : s.lastThought ? 'His mind is off' : 'No mind yet'
  $('called').textContent = n.named ? n.name : 'He has none'
  $('doing').textContent = [howHeIs(s, n.now, n.name), s.died ? 'He has no thoughts any more, and nothing costs money. His diary, his memories and his days stay. You can bring him back here. A new life comes only if you decide it: npm run new-life.' : doing(s, n.sitting)].filter(Boolean).join(' ')
  $('feeling').textContent = n.feeling.word[0]!.toUpperCase() + n.feeling.word.slice(1)
  $('why').textContent = `${n.feeling.own ? `His own word. ${n.feeling.why}` : 'From his mood. He has not said a word for it lately.'} Mood ${Math.round(s.mood.level)} of 100.${n.next?.stirs?.why.length ? ` What got to him, in the words that he reads: ${n.next.stirs.why.join(' ')}` : ''}`
  if (s.died) { $('feeling').textContent = 'Nothing any more'; $('why').textContent = '' }
  $('self').textContent = n.self || 'Nothing yet. He may write it after a night.'
  $('selves').textContent = n.selves ? `Version ${n.selves}. The older ones are under Memory.` : ''
  const img = $<HTMLImageElement>('eyes'), src = `eyes.jpg?${s.lastThought}`
  $('seen').hidden = then !== undefined // his pictures are not kept
  $('sheet').classList.toggle('past', then !== undefined) // on a small screen the bar of the past stays under it
  $('him').classList.toggle('then', then !== undefined || !!howHeIs(s, n.now)) // the box with the time is higher in the past
  if (then === undefined && s.lastThought && img.getAttribute('src') !== src) { img.onload = () => { img.hidden = false; $('noeyes').hidden = true }; img.src = src }
}

// ---- the guardian angel: what only you can do for him
const his = new HisTime()
let news: Now | undefined
/** In a short night the clock and the bar go on between two news. */
setInterval(() => { if (news?.speed && then === undefined && !host.hidden) angel({ ...news, now: his.now }) }, 500)
let left = 0, sure = false, busy = false, no = '', drawn = '' // left: the death that you left in peace. no: why it did not work
function angel(n: Now) {
  const box = $('angel'), a = then === undefined ? asks(n.state, n.now, n.name, n.speed, n.evening) : undefined, peace = !!a?.died && left === a.died
  if (!a) { sure = false; no = '' }
  const goes = a?.done !== undefined, key = JSON.stringify([goes ? { ...a, bad: '', more: '', done: 0 } : a, peace, sure, busy, no])
  box.hidden = !a
  const tell = () => { if (a?.done === undefined) return; const [bad, more] = box.querySelectorAll('p'); bad!.textContent = a.bad; more!.textContent = a.more; box.querySelector<HTMLElement>('.passed i')!.style.width = `${a.done * 100}%` }
  if (key === drawn) return tell() // the button under your finger stays the same one
  drawn = key
  box.setAttribute('aria-live', goes ? 'off' : 'polite') // nobody wants to hear each minute
  box.classList.toggle('calm', !!a?.calm)
  if (!a) return void box.replaceChildren()
  const b = (text: string, what: () => void, cls = '') => { const e = el('button', cls, text) as HTMLButtonElement; e.disabled = busy; e.onclick = () => { what(); angel(n) }; return e }
  const act = (what: { act: string } = a) => { busy = true; sure = false; no = ''; void help(what, n) }, also = a.also, bar = el('div', 'passed', el('i', ''))
  box.replaceChildren(el('h2', '', a.title), el('p', a.calm ? '' : 'bad', a.bad), ...(peace ? [b('Ask me again', () => { left = 0 }, 'soft')] : [
    el('p', '', sure ? a.sure! : a.more), ...(no ? [el('p', 'bad', no)] : []),
    ...(sure ? [b('Yes, bring him back', () => act()), b('No', () => { sure = false }, 'soft')] : [...(goes ? [bar] : []), ...(also ? [b(also.button, () => act(also))] : []), b(a.button, a.sure ? () => { sure = true } : () => act(), goes ? 'soft' : ''), ...(a.died ? [b('Leave him in peace', () => { left = a.died! }, 'soft')] : [])]),
  ]))
  box.classList.toggle('two', !!also)
  tell()
}
/** One of his needs is met when you press it. The low ones have a frame. */
const NEEDS: [string, string][] = [['food', 'Food'], ['water', 'Water'], ['sleep', 'Sleep'], ['toilet', 'Toilet'], ['warm', 'Warmth'], ['clean', 'Clean'], ['health', 'Health'], ['calm', 'Calm'], ['fun', 'Fun'], ['company', 'Company'], ['purpose', 'Purpose'], ['all', 'All of it']]
let gave = '', given = ''
function gifts(n: Now) {
  const box = $('give'), s = n.state, off = then !== undefined || !!s.died || !!s.waits, has = needs(s, n.now), low = (k: string) => (has[k as keyof Needs] ?? 100) < LOW, key = JSON.stringify([off, busy, no, gave, s.activity.kind === 'sleep', NEEDS.map(([k]) => low(k))])
  box.hidden = off
  if (off) gave = ''
  if (key === given) return
  given = key
  box.replaceChildren(el('h2', '', 'Give him'), el('div', '', ...NEEDS.map(([k, name]) => {
    const e = el('button', low(k) ? 'low' : '', name) as HTMLButtonElement
    e.disabled = busy || (k === 'sleep' && s.activity.kind === 'sleep')
    e.onclick = () => { busy = true; no = ''; gave = name; gifts(n); void help({ act: 'give' }, n, k) }
    return e
  })), el('p', no && gave ? 'bad' : 'q', no && gave ? no : gave && !busy ? `${gave}: he has it now. He feels it, and he does not know from where it came.` : 'It fills at once. He feels it, and he does not know from where it comes.'))
}
async function help(a: { act: string }, n: Now, text = 'yes') {
  try {
    const r = await fetch(`admin/${a.act}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })
    no = r.ok ? '' : (await r.text()) || 'It did not work.'
  } catch { no = 'No contact with the world.' }
  busy = false
  const now = await get<Now>(`admin/now`).catch(() => null)
  if (then === undefined) drawNow(now ?? n)
}

// ---- the other pages
async function wishes() {
  const ok = newest('wishes'), list = await get<(Wish & Dated & { end: Dated | null; back: Dated | null })[]>(`admin/wishes${at()}`) ?? []
  if (!ok()) return
  const part = (name: string, is: Wish['is'], none: string) => {
    const some = list.filter(w => w.is === is)
    return [el('h2', '', name), ...(some.length ? some.map(w => el('div', 'item', el('p', 'own', w.text), ...(w.plan && then === undefined ? [el('p', '', w.works ? 'He works on this now. His plan:' : is === 'open' ? 'He has a plan that waits:' : 'His plan was:'), ...w.plan.map((p, i) => el('p', p.done ? 'q' : '', `${i + 1}. ${p.text}${p.done ? ' (done)' : ''}`))] : []), el('small', '', `Since day ${w.day}, ${w.clock}${w.end ? `. Ended on day ${w.end.day}, ${w.end.clock}` : ''}${w.when ? `. For: ${w.when}` : ''}${w.back && !w.end ? `. Comes back on day ${w.back.day}, ${w.back.clock}` : ''}`))) : [el('p', 'q', none)])]
  }
  $('wishes').replaceChildren(...part('What he wants', 'open', 'Nothing now. Only he writes here.'), ...part('Came true', 'done', 'Nothing yet.'), ...part('Let go', 'dropped', 'Nothing yet.'))
}
async function habits() {
  const ok = newest('habits'), list = await get<{ text: string; how: string }[]>(`admin/habits${at()}`) ?? []
  if (!ok()) return
  $('habits').replaceChildren(el('h2', '', 'What he does often, the strongest first'), ...(list.length ? list.map(h => el('div', 'item', el('p', 'own', h.text), el('small', '', h.how))) : [el('p', 'q', 'Nothing yet. A habit comes only from what he does himself, day after day.')]))
}
/** The ideas that this land has no form for. The first ones are worth a real form. */
async function inventions() {
  const ok = newest('inventions'), all = await get<(Invention & { parts: string; first: Dated; ended: Dated; later: boolean })[]>(`admin/inventions${at()}`) ?? [], times = (n: number) => (n === 1 ? 'once' : `${n} times`)
  if (!ok()) return
  $('inventions').replaceChildren(el('h2', '', 'What he tried to invent, the most wanted first'), ...(all.length ? all.map(o => el('div', 'item', el('p', 'big', `${o.name}${o.called ? `, now called "${o.called}"` : ''}`), ...(o.idea && o.idea.toLowerCase().replace(/^(an?|the) /, '') !== o.name ? [el('p', 'own', o.idea)] : []),
    el('p', '', `${o.act[0]!.toUpperCase()}${o.act.slice(1)}${o.parts ? `: ${o.parts}` : ''}.`), el('p', 'q', o.says), el('small', '', `${o.later ? `First on day ${o.first.day}, ${o.first.clock}` : `Tried ${times(o.tries)}, ${o.made ? `made ${times(o.made)}` : 'never made'}${o.used ? `, used ${times(o.used)}` : ''}. First on day ${o.first.day}, ${o.first.clock}, last on day ${o.ended.day}, ${o.ended.clock}`}.`)))
    : [el('p', 'q', 'Nothing yet. Here stands each idea of his that this land has no form for.')]))
}
/** What does not work in his life, and is not solved. */
async function failing() {
  const ok = newest('failing'), r = then === undefined ? await get<Dated & { list: (Omit<Failing, 'since' | 'last'> & { since: Dated; last: Dated })[] }>('admin/failing') : null, on = (d: Dated) => `day ${d.day}, ${d.clock}`
  if (!ok()) return
  const how = ({ times, since, last, now }: NonNullable<typeof r>['list'][number]) => (now ? `Open since ${on(since)}, and it is so now.` : times === 1 ? `Once, on ${on(last)}.` : `${times} times. Open since ${on(since)}, the last time on ${on(last)}.`)
  $('failing').replaceChildren(el('h2', '', 'What goes wrong, the worst first'), ...(!r ? [el('p', 'q', then === undefined ? 'It could not be counted now.' : 'Only how it is now is counted.')] : [
    el('p', 'q', `What is solved goes away by itself. Counted on ${on(r)}. It stands only on this page.`),
    ...(r.list.length ? r.list.map(f => el('div', 'item', el('p', '', f.text), el('small', '', how(f)), ...(f.words ? [el('p', 'line self', el('b', '', 'He'), el('span', '', f.words))] : []), ...(f.says ? [el('p', 'line', el('b', '', 'The land'), el('span', '', f.says))] : []))) : [el('p', 'q', 'Nothing goes wrong now.')]),
  ]))
}
async function people() {
  const ok = newest('people'), list = await get<(Person & { met: Dated; seen: Dated; later: boolean })[]>(`admin/people${at()}`) ?? []
  if (!ok()) return
  $('people').replaceChildren(el('h2', '', 'The people he knows, the last one first'), ...(list.length ? list.map(p => el('div', 'item', el('p', 'big', p.name),
    el('small', '', !p.visits ? `Only letters, the first on day ${p.met.day}, ${p.met.clock}` : p.later ? `First on day ${p.met.day}, ${p.met.clock}` : `Spoke last on day ${p.seen.day}, ${p.seen.clock}. First on day ${p.met.day}. ${p.visits === 1 ? 'One visit' : `${p.visits} visits`}, ${p.said} ${p.said === 1 ? 'sentence' : 'sentences'}`), ...p.kept.map(k => el('p', 'own', k.text))))
    : [el('p', 'q', 'Nobody yet. A person has a name here when they write it beside their words.')]))
}
async function memory() {
  const ok = newest('memory'), m = await get<{ moments: MomentView[]; selves: (Self & Dated)[]; dreams: (Self & Dated)[] }>(`admin/memory${at()}`), box = $('memory')
  if (!m) return
  const tastes = await get<(Omit<Taste, 'from'> & { from: (Dated & { felt: number; place: string })[] })[]>(`admin/tastes${at()}`) ?? []
  if (!ok()) return
  const taste = (t: (typeof tastes)[number]) => el('div', 'item', `${t.v > 0 ? 'Likes' : 'Does not like'} ${t.name}`, el('small', '', `${Math.round(Math.abs(t.v) * 100)} of 100, met ${t.n} times. ${t.told ? 'He knows it.' : 'He has not noticed it yet.'}${t.from.length ? ` It came from: ${t.from.map(f => `day ${f.day}, ${f.clock}${f.place ? `, ${f.place}` : ''} (${f.felt > 0 ? 'good' : 'bad'})`).join('; ')}` : ''}`))
  // The word in the search field stays when the moment moves.
  const was = root.getElementById('find') as HTMLInputElement | null, writes = !!was && root.activeElement === was, caret = was?.selectionStart ?? null
  const find = el('input') as HTMLInputElement, list = el('div')
  find.value = was?.value ?? ''
  find.id = 'find'; find.placeholder = 'Search his memories'; find.setAttribute('aria-label', 'Search his memories')
  const show = () => { const q = find.value.toLowerCase(), hits = m.moments.filter(x => `${x.text} ${x.place} ${x.feeling}`.toLowerCase().includes(q)).sort((a, b) => b.now - a.now); list.replaceChildren(el('p', 'q', `${hits.length} memories, the strongest first`), ...hits.slice(0, 300).map(memo)) }
  find.oninput = show; show()
  const texts = (a: (Self & Dated)[], none: string) => (a.length ? [...a].reverse().map(s => el('div', 'item', el('p', 'own', s.text), el('small', '', `Day ${s.day}, ${s.clock}`))) : [el('p', 'q', none)])
  box.replaceChildren(el('h2', '', 'Who he thinks he is, the newest first'), ...texts(m.selves, 'Nothing yet.'), el('h2', '', 'What he likes and does not like'), ...(tastes.length ? tastes.map(taste) : [el('p', 'q', then === undefined ? 'Nothing yet. It grows out of his days.' : 'Only how it is now is kept.')]), el('h2', '', 'Dreams'), ...texts(m.dreams, 'No dreams yet.'), el('h2', '', 'Memories'), find, list)
  if (writes) { find.focus({ preventScroll: true }); find.setSelectionRange(caret, caret) }
}
type NightView = Night & { id: number; night: number; slept: number; dream: string }
/** How he slept, in one line. */
function howSlept({ how, again, slept }: NightView) {
  const h = Math.round(slept), long = slept < 0.75 ? 'less than one hour' : `about ${h === 1 ? 'one hour' : `${h} hours`}`
  return how === 'whole' ? (again ? `He fell asleep again and slept ${long} more. So it was a whole night after all.` : `He slept well, for ${long}.`) : how === 'broken' ? `${again ? 'He fell asleep again, but only for' : 'He woke up too early, after'} ${long}.` : `He slept ${long}${again ? ' more' : ''}.`
}
function nightOf(n: NightView): HTMLElement[] {
  // Moments with the same end and the same reason stand in one row, as he would tell them.
  const rows = [...Map.groupBy(n.lines, l => (l.fate === 'stored' ? `${l.id}` : `${l.fate} ${l.into ?? l.why}`)).values()].sort((a, b) => ORDER.indexOf(a[0]!.fate) - ORDER.indexOf(b[0]!.fate) || Number(!!b[0]!.strong) - Number(!!a[0]!.strong))
  // Those that differ only in the number are one: "Gathered berries, 5 times".
  const texts = (all: Night['lines']) => [...Map.groupBy(all, l => l.text.replace(/^(\w+) \d+ /, '$1 '))].map(([t, same]) => { const n = same.reduce((n, l) => n + (l.times ?? 1), 0); const one = (n > 1 ? t : same[0]!.text).replace(/\.$/, ''); return n > 1 ? `${one}, ${n} times` : one })
  const row = (all: Night['lines']) => { const l = all[0]!; return el('div', `row ${l.fate}`, el('p', '', texts(all).join('. ')), el('p', '', el('b', '', l.strong ? 'Stored, strong.' : FATES[l.fate]), l.into ? ` "${l.into}"` : ` ${l.why}`)) }
  return [el('section', 'night', el('h3', '', n.how === 'nap' ? `Some sleep on day ${n.night}` : `The night after day ${n.night}`), el('p', 'q', howSlept(n)), ...rows.map(row), ...(n.dream ? [el('p', 'dreamt', `Dream: ${n.dream}`)] : []))]
}
const ORDER = ['stored', 'joined', 'faint', 'gone'], FATES = { stored: 'Stored.', joined: 'Joined to one:', faint: 'Weak and mixed up.', gone: 'Let go.' }
async function nights(before = Infinity) {
  const ok = newest('nights'), list = await get<NightView[]>(`admin/nights?before=${before}${at('&')}`) ?? [], box = $('nights')
  if (!ok()) return
  const older = el('button', 'more', 'Older nights')
  older.onclick = async () => { const n = box.querySelectorAll('.night').length; await nights(list.at(-1)!.id); older.remove(); const next = box.querySelectorAll<HTMLElement>('.night')[n]; if (next) { next.tabIndex = -1; next.focus() } }
  if (before === Infinity) box.replaceChildren(...(list.length ? [el('p', 'q', 'While he sleeps, his day is sorted. Here is what happened, what stays of it, and why.')] : [el('p', 'q', 'No night yet. After each sleep it stands here what he keeps of his day, and why.')]))
  box.append(...list.flatMap(nightOf), ...(list.length >= 10 ? [older] : []))
}
let shownDays = ''
async function days(before = Infinity, again = false) {
  type D = { day: number; usd: number; thoughts: number; mood: number | null; diary: { clock: string; text: string }[]; drawings: Drawing[]; dream: string }
  const ok = newest('days'), list = await get<D[]>(`admin/days?before=${before}${at('&')}`) ?? []
  if (!ok()) return
  const first = JSON.stringify(list)
  if (before === Infinity) { if (again && first === shownDays) return; shownDays = first } // nothing new: the page stays as it is
  const older = el('button', 'more', 'Older days'), last = list.at(-1)?.day ?? 1
  older.onclick = () => { older.remove(); void days(last) }
  if (before === Infinity) $('days').replaceChildren()
  $('days').append(...(list.length ? list.flatMap(d => {
    const draws = el('div', 'draws', ...d.drawings.map(p => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; paint(c, p); return el('div', '', c, el('p', 'q', p.title)) }))
    return [el('h2', '', `Day ${d.day}`), el('p', 'q', `${d.thoughts} thoughts, ${money(d.usd)}${d.mood === null ? '' : `, mood ${d.mood} of 100`}`), ...d.diary.map(e => el('div', 'item', el('p', 'own', e.text), el('small', '', `Diary, ${e.clock}`))), ...(d.dream ? [el('div', 'item', el('p', 'own', d.dream), el('small', '', 'Dream'))] : []), ...(d.drawings.length ? [draws] : [])]
  }) : before === Infinity ? [el('p', 'q', 'No days yet.')] : []), ...(last > 1 ? [older] : []))
}
let picked: number | undefined, shownRaw: number | undefined // picked: the step that somebody chose. Without it, the newest one of this moment
async function raw(again = false) {
  const ok = newest('raw'), id = picked ?? [...steps.values()].filter(s => s.usd !== undefined).sort((a, b) => b.id - a.id)[0]?.id
  type R = { system: string; tools: { name: string; description: string }[]; messages: { from: string; content: unknown }[]; model: string; tokens: Step['tokens']; usd: number }
  if (again && id === shownRaw) return
  const r = id === undefined ? null : await get<R>(`admin/raw?id=${id}`), box = $('raw')
  if (!ok()) return
  shownRaw = id
  if (!r) return box.replaceChildren(el('p', 'q', 'There is no request to show yet.'))
  const text = (c: unknown) => (Array.isArray(c) ? c.map(p => (typeof p === 'string' ? p : JSON.stringify(p, null, 1))).join('\n\n') : JSON.stringify(c, null, 1))
  box.replaceChildren(
    el('p', 'q', `Step ${id}. ${r.model}. New text ${r.tokens?.new} word parts, repeated text ${r.tokens?.cached}, answer ${r.tokens?.out}. ${money(r.usd)}. Pictures are left out here.`),
    el('h2', '', 'The text about him'), el('pre', '', r.system),
    ...(r.tools.length ? [el('h2', '', 'What he can do'), el('pre', '', r.tools.map(t => `${t.name}: ${t.description}`).join('\n'))] : []),
    ...r.messages.flatMap(m => [el('h2', '', m.from === 'him' ? 'He answers' : 'The world tells him'), el('pre', '', text(m.content))]))
  $('pages').scrollTop = r.messages.length > 2 ? $('pages').scrollHeight : 0 // the newest is at the end
}

let hand: ReturnType<typeof openHand> | undefined
const PAGES: Record<string, () => unknown> = { now: () => undefined, wishes, habits, inventions, failing, people, memory, nights: () => nights(), days, hand: () => hand?.draw($('hand'), then), raw: () => raw() }
/** The same page for another moment. */
const again: typeof PAGES = { ...PAGES, days: () => days(Infinity, true), raw: () => raw(true) }
function page(name: string) {
  open = name
  $('sheet').classList.toggle('half', name === 'hand') // on a phone he must see the land that he clicks on
  for (const p of Object.keys(PAGES)) $(p).hidden = p !== name
  $('pages').scrollTop = 0
  for (const b of root.querySelectorAll<HTMLElement>('nav button')) if (b.dataset.page === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current')
}

/** Shows or hides the overlay. The news comes only while it is open. */
function show(on: boolean) {
  host.hidden = !on
  hand?.admin(on)
  stop?.()
  stop = on ? stream('admin/news', {
    now: d => { if (then === undefined) drawNow(JSON.parse(d) as Now) },
    step: d => { if (then !== undefined) return; const s = JSON.parse(d) as StepView; steps.set(s.id, s); drawSteps(); if (open === 'hand') void PAGES.hand!() },
  }, ok => {
    $('sheet').classList.toggle('lost', !ok)
    if (!ok) return void ($('top').textContent = 'No contact with the world.')
    void load()
  }) : undefined
}

async function load() {
  const ok = newest('load'), now = then === undefined, [n, l] = await Promise.all([now ? null : get<Now>(`admin/then${at()}`), get<StepView[]>(`admin/steps${at()}`)])
  if (!ok() || now !== (then === undefined)) return // the window went somewhere else while this loaded
  steps.clear()
  for (const s of l ?? []) steps.set(s.id, s)
  if (n) drawNow(n)
  drawSteps()
  await again[open]!()
}
/** The window goes to another moment, or back to now. While it plays, twice a second is enough. */
function follow(to: number | undefined) {
  if (to === then) return
  const back = to === undefined
  then = to; hand?.past(!back)
  if (host.hidden) return
  if (back) { clearTimeout(soon); soon = undefined; show(true); return void load() }
  soon ??= setTimeout(() => void load().finally(() => { soon = undefined; if (then !== undefined && then !== to) { const last = then; then = to; follow(last) } }), 500)
}

export default async function overlay(eye: Eye) {
  root.innerHTML = await (await fetch('admin/panel')).text() // our own file, without any text from him
  document.body.append(host)
  const its = hand = openHand(eye, root, el)
  filters()
  $('more').onclick = () => void older()
  for (const b of root.querySelectorAll<HTMLElement>('#film button')) b.onclick = () => dispatchEvent(new CustomEvent('wrapped', { detail: { of: b.dataset.of, film: !!b.dataset.film } }))
  for (const b of root.querySelectorAll<HTMLElement>('nav button')) b.onclick = () => { page(b.dataset.page!); picked = undefined; void PAGES[b.dataset.page!]!() }
  return { show, follow, isOpen: () => !host.hidden, hand: { show: its.show, isOn: its.isOn, listed: its.listed, high: its.high } }
}
