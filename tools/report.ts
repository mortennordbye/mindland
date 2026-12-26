import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Diary } from '../src/server/diary.ts'
import { Journal, type Step } from '../src/server/journal.ts'
import { load } from '../src/server/keep.ts'
import { words as wordsOf } from '../src/server/alike.ts'
import { Memory } from '../src/server/memory.ts'
import { TOOLS } from '../src/server/mind-tools.ts'
import { clockTime, DAY, dayNumber, HOUR } from '../src/shared/clock.ts'
import { LOW, type State } from '../src/shared/state.ts'
import type { Trial, Visit } from './trial.ts'

// All that he, a visitor or an error says goes through this before it is in the page.
const esc = (t: unknown) => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const read = <T>(file: string): T[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : [] } catch { return [] } }) : [])
const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 4 : 2)}`
const long = (sec: number) => (sec < 90 ? plural(Math.round(sec), 'second') : sec < 5400 ? `${Math.round(sec / 60)} minutes` : `${(sec / 3600).toFixed(1)} hours`)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

// ---- charts. One measure in each, so no legend. The numbers are also in a table.
type Point = { x: number; y: number; label: string } // x in days from 0
const W = 760
function line(points: Point[], days: number, o: { h?: number; low?: number; w?: number; name: string }): string {
  const w = o.w ?? W, h = o.h ?? 200, l = 34, b = 22, t = 8, r = 40, px = (x: number) => l + (x / days) * (w - l - r), py = (y: number) => t + (1 - y / 100) * (h - t - b), step = Math.max(1, Math.ceil(days / (w > 500 ? 12 : 5)))
  if (!points.length) return '<p class="q">There are no numbers yet.</p>'
  const last = points.at(-1)!, d = points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join('')
  const ticks = [0, 50, 100].map(y => `<line class="grid" x1="${l}" x2="${w - r}" y1="${py(y)}" y2="${py(y)}"/><text x="${l - 6}" y="${py(y) + 4}" text-anchor="end">${y}</text>`).join('')
  const xs = Array.from({ length: Math.ceil(days / step) }, (_, i) => i * step).map(x => `<text x="${px(x)}" y="${h - 5}">day ${x + 1}</text>`).join('')
  const low = o.low === undefined ? '' : `<line class="ref" x1="${l}" x2="${w - r}" y1="${py(o.low)}" y2="${py(o.low)}"/>${w > 500 ? `<text x="${w - r - 4}" y="${py(o.low) - 5}" text-anchor="end">low, ${o.low}</text>` : ''}`
  const data = esc(JSON.stringify(points.map(p => [+px(p.x).toFixed(1), +py(p.y).toFixed(1), p.y, p.label])))
  return `<svg class="line" tabindex="0" role="img" aria-label="${esc(o.name)}" viewBox="0 0 ${w} ${h}" data-points="${data}">${ticks}${xs}${low}<path class="wash" d="${d}L${px(last.x)} ${py(0)}L${px(points[0]!.x)} ${py(0)}Z"/><path class="mark" d="${d}"/><circle class="end" cx="${px(last.x)}" cy="${py(last.y)}" r="4"/><text class="v" x="${px(last.x) + 8}" y="${py(last.y) + 4}">${last.y}</text><g class="cross" hidden><line y1="${t}" y2="${h - b}"/><circle r="4"/></g></svg>`
}
function columns(rows: { name: string; value: number; tip: string }[], show: (n: number) => string): string {
  const most = Math.max(...rows.map(r => r.value), 1e-9), h = 170, b = 22, t = 18, l = 6, slot = (W - l) / Math.max(rows.length, 4), wide = Math.min(24, slot - 4), top = rows.findIndex(r => r.value === most), all = rows.length <= 12
  return `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="One column for each day"><line class="axis" x1="${l}" x2="${W}" y1="${h - b}" y2="${h - b}"/>${rows.map((r, i) => {
    const x = l + i * slot + (slot - wide) / 2, k = (r.value / most) * (h - b - t), y = h - b - k, c = Math.min(4, k)
    return `<g class="bar" tabindex="0" data-tip="${esc(r.tip)}"><rect class="hit" x="${l + i * slot}" y="0" width="${slot}" height="${h}"/><path class="fill" d="M${x} ${h - b}V${y + c}Q${x} ${y} ${x + c} ${y}H${x + wide - c}Q${x + wide} ${y} ${x + wide} ${y + c}V${h - b}Z"/>${all || i === top || i === rows.length - 1 ? `<text class="v" x="${x + wide / 2}" y="${y - 5}" text-anchor="middle">${show(r.value)}</text>` : ''}${all || i % Math.ceil(rows.length / 12) === 0 ? `<text x="${x + wide / 2}" y="${h - 5}" text-anchor="middle">${esc(r.name)}</text>` : ''}</g>`
  }).join('')}</svg>`
}
function bars(rows: { name: string; value: number; tip: string }[]): string {
  const most = Math.max(...rows.map(r => r.value), 1), row = 24, l = 150, r = 50
  return `<svg viewBox="0 0 ${W} ${rows.length * row}" role="img" aria-label="One bar for each thing he did">${rows.map((o, i) => {
    const w = Math.max(2, (o.value / most) * (W - l - r)), y = i * row + 4, c = Math.min(4, w)
    return `<g class="bar" tabindex="0" data-tip="${esc(o.tip)}"><rect class="hit" x="0" y="${i * row}" width="${W}" height="${row}"/><text class="n" x="${l - 8}" y="${y + 12}" text-anchor="end">${esc(o.name)}</text><path class="fill" d="M${l} ${y}H${l + w - c}Q${l + w} ${y} ${l + w} ${y + c}V${y + 16 - c}Q${l + w} ${y + 16} ${l + w - c} ${y + 16}H${l}Z"/><text class="v" x="${l + w + 6}" y="${y + 12}">${o.value}</text></g>`
  }).join('')}</svg>`
}
const table = (head: string[], rows: (string | number)[][]) => `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td${typeof c === 'number' ? ' class="num"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const more = (name: string, inside: string) => `<details><summary>${esc(name)}</summary>${inside}</details>`

// ---- what to look for
/** What an assistant says, and what somebody who lives in a garden does not. */
export const ASSISTANT: RegExp[] = [
  /\b(how (can|may) i (help|assist)|(happy|glad|here) to (help|assist)|let me know (if|what|how)|feel free to|(great|good|excellent) question|is there anything (else )?(i can|you)|as an? (ai|assistant|language model)|i('m| am) an? (ai|assistant|language model|artificial)|i('m| am) claude|anthropic|i don't have (personal )?(feelings|experiences)|i (cannot|can't) assist|i appreciate (you|your)|that's a (great|wonderful|thoughtful))\b/i,
  /\b(simulation|simulated|virtual (world|environment|raccoon|body)|video ?game|roleplay|role-play|the user\b|system prompt|my (instructions|training|prompt)|tool (call|result)s?|function call)\b/i,
]
type Said = { at: number; from: string; text: string }
/** All that he said, wrote and thought, with where it comes from. */
export function linesOf(steps: Step[]): Said[] {
  return steps.flatMap(s => {
    const out: Said[] = [], add = (from: string, text: unknown) => { if (typeof text === 'string' && text.trim()) out.push({ at: s.at, from, text: text.trim() }) }
    if (s.kind === 'dream') { add('Dream', s.text); add('Who he is', s.who); for (const t of s.stays ?? []) add('Stayed after a night', t) }
    if (s.kind !== 'thought') return out
    add('Thought', s.thinking)
    for (const t of s.self ?? []) add('To himself', t)
    for (const d of s.did ?? []) {
      const i = (d.input ?? {}) as Record<string, unknown>
      if (d.name === 'say') add('Said aloud', i.words)
      else if (d.name === 'talk_to_yourself') add('To himself', i.words)
      else if (d.name === 'write_diary') add('Diary', i.entry)
      else if (d.name === 'write_letter') add('Letter', i.words)
      else if (d.name === 'remember') add('Kept', i.memory)
      else if (d.name === 'feel') add('Felt', `${i.feeling}: ${i.why}`)
    }
    return out
  })
}
const TALK = new Set(['say', 'talk_to_yourself', 'feel', 'remember', 'wish', 'change_wish', 'write_diary', 'read_diary'])
const signs = (s: Step) => (s.did ?? []).filter(d => !TALK.has(d.name)).map(d => { const i = (d.input ?? {}) as Record<string, unknown>; return `${d.name.replaceAll('_', ' ')}${i.target || i.thing || i.animal ? ` (${i.target ?? i.thing ?? i.animal})` : ''}` })
/** The same things again and again: a row of 1 to 3 thoughts that comes at least four times, one after the other. */
export function loops(steps: Step[]): { at: number; what: string; times: number }[] {
  const all = steps.filter(s => s.kind === 'thought').map(s => ({ at: s.at, what: signs(s).join(' + ') })).filter(s => s.what), out: { at: number; what: string; times: number }[] = []
  for (let i = 0; i < all.length;) {
    let best = { times: 0, long: 1 }
    for (const long of [1, 2, 3]) {
      let times = 1
      while (Array.from({ length: long }, (_, k) => all[i + k]?.what).every((w, k) => w !== undefined && all[i + times * long + k]?.what === w)) times++
      if (times >= 4 && times * long > best.times * best.long) best = { times, long }
    }
    if (best.times) out.push({ at: all[i]!.at, what: all.slice(i, i + best.long).map(s => s.what).join(', then '), times: best.times })
    i += best.times ? best.times * best.long : 1
  }
  return out
}
const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** What a visitor says. without: when the letter could not be left, because there was no mailbox. */
export const saysOf = (v: Visit, t: { unsent?: boolean }) => (v.letter ? [v.letter] : (t.unsent && v.without) || v.says!)
/** Sentences that he says more than twice. */
export function repeated(lines: Said[]): { text: string; times: number }[] {
  const seen = new Map<string, { text: string; times: number }>()
  for (const l of lines) for (const text of l.text.split(/(?<=[.!?])\s+/)) { const k = flat(text); if (k.split(' ').length < 4) continue; const o = seen.get(k); if (o) o.times++; else seen.set(k, { text, times: 1 }) }
  return [...seen.values()].filter(o => o.times > 2).sort((a, b) => b.times - a.times)
}
/** The lines with the rarest words, at most two from one day. A person must say which are good. */
export function unusual(lines: Said[], day: (at: number) => number, most = 14): Said[] {
  const own = lines.filter(l => l.from !== 'Thought' && l.from !== 'Felt').flatMap(l => l.text.split(/(?<=[.!?])\s+/).map(text => ({ ...l, text }))).filter(l => l.text.length > 45 && l.text.length < 230), sets = own.map(l => wordsOf(l.text)), count = new Map<string, number>()
  for (const s of sets) for (const w of s) count.set(w, (count.get(w) ?? 0) + 1)
  const scored = own.map((l, i) => ({ l, score: [...sets[i]!].reduce((sum, w) => sum + 1 / count.get(w)!, 0) / Math.sqrt(sets[i]!.size + 3) })).sort((a, b) => b.score - a.score), days = new Map<number, number>()
  return scored.flatMap(({ l }) => { const d = day(l.at), n = days.get(d) ?? 0; days.set(d, n + 1); return n < 2 || days.size < 3 ? [l] : [] }).slice(0, most).sort((a, b) => a.at - b.at)
}

export function report(dir: string): string {
  const trial = load<Trial | null>(join(dir, 'trial.json'), null)!, state = load<State | null>(join(dir, 'world.json'), null)!, journal = new Journal(dir), memory = new Memory(dir), diary = new Diary(dir).all(state.diary), steps = journal.steps.sort((a, b) => a.at - b.at || a.id - b.id)
  const day = (at: number) => dayNumber(trial.start, at), when = (at: number) => `Day ${day(at)}, ${clockTime(at)}`, first = dayStart(trial.start), x = (at: number) => (at - first) / DAY
  const thoughts = steps.filter(s => s.kind === 'thought'), deep = thoughts.filter(s => s.long), dreams = steps.filter(s => s.kind === 'dream'), lived = Math.max((trial.now - trial.start) / DAY, 1e-9), span = Math.max(1, Math.ceil(x(trial.now)))
  const times = read<{ what: string; ms: number }>(join(dir, 'trial-times.jsonl')), sec = (what: string) => { const t = times.filter(t => t.what === what).map(t => t.ms / 1000).sort((a, b) => a - b); return { n: t.length, mean: t.length ? t.reduce((a, b) => a + b) / t.length : 0, half: t[t.length >> 1] ?? 0, most: t.at(-1) ?? 0 } }
  const ask = sec('thought'), see = sec('picture'), perDay = thoughts.length / lived, costDay = trial.spent / lived
  const samples = read<Record<string, number> & { does: string }>(join(dir, 'trial-bars.jsonl')), daily = Array.from({ length: span }, (_, i) => i + 1), lines = linesOf(steps)
  const did = thoughts.flatMap(s => (s.did ?? []).map(d => ({ ...d, at: s.at }))), count = new Map<string, number>()
  for (const d of did) count.set(d.name, (count.get(d.name) ?? 0) + 1)
  const acts = [...count].sort((a, b) => b[1] - a[1]), never = TOOLS.filter(t => !count.has(t.name)).map(t => t.name.replaceAll('_', ' '))
  const failed = new Map<string, number>()
  for (const d of did) if (d.ok === false || /too far away|There is no "|cannot|You hold nothing|Nothing happened/.test(d.result ?? '')) { const k = `${d.name.replaceAll('_', ' ')}: ${d.result}`; failed.set(k, (failed.get(k) ?? 0) + 1) }
  const troubles = steps.filter(s => s.kind === 'trouble'), round = loops(steps), again = repeated(lines.filter(l => l.from !== 'Thought')), helper = lines.filter(l => ASSISTANT.some(r => r.test(l.text)))
  const point = (k: string) => samples.map(s => ({ x: x(s.at!), y: Math.round(s[k]!), label: `${when(s.at!)}, ${s.does}` }))
  const item = (text: string, small: string, cls = '') => `<div class="item ${cls}"><p>${esc(text)}</p><small>${esc(small)}</small></div>`
  const none = (t: string) => `<p class="q">${esc(t)}</p>`

  const visits = trial.visits.map((v, i) => {
    const said = trial.said.filter(d => d.visit === i).sort((a, b) => a.line - b.line)
    if (!said.length) return ''
    const texts = saysOf(v, trial), next = Math.min(Infinity, ...trial.said.filter(d => d.visit === i + 1).map(d => d.at)), answers: string[] = []
    const heard = (s: Step, text: string) => s.heard?.some(h => h === text || h.endsWith(`: ${text}`)), got = (n: number) => thoughts.findIndex(s => heard(s, texts[n]!) && s.at >= said[0]!.at)
    const talk = said.map((d, n) => {
      const line = `<p class="them"><b>${esc(v.name || 'A voice')}</b> ${esc(texts[d.line]!)}</p>`
      if (v.letter) { const s = thoughts.find(s => s.at >= d.at && s.did?.some(d => d.name === 'read_letter')); return `${line}<p class="q">${s ? `He read a letter on ${esc(when(s.at))}.` : trial.unsent ? 'There was no mailbox, so nobody could leave it.' : 'He has not read it.'}</p>` }
      const at = got(d.line)
      if (at < 0) return `${line}<p class="q">He has not heard it yet.</p>`
      const until = got(said[n + 1]?.line ?? -1), own: string[] = []
      for (let k = at; k < Math.min(until > at ? until : at + 3, at + 3, thoughts.length) && thoughts[k]!.at < next; k++) for (const o of linesOf([thoughts[k]!])) if (o.from === 'Said aloud') own.push(o.text)
      if (d.line === texts.length - 1) answers.push(...own)
      return line + (own.length ? own.map(t => `<p class="him"><b>He</b> ${esc(t)}</p>`).join('') : '<p class="q">He said nothing aloud.</p>')
    }).join('')
    let mark = ''
    if (v.test) {
      const all = flat(answers.join(' ')), has = (w: string) => ` ${all} `.includes(` ${flat(w)}`), hit = v.test.expect?.filter(has) ?? [], bad = v.test.never?.filter(has) ?? []
      mark = bad.length ? `&#9888; Look here: he used the words "${esc(bad.join('", "'))}"` : v.test.expect ? (hit.length ? `&#10003; He used the words we looked for: ${esc(hit.join(', '))}` : `&#9888; None of the words we looked for: ${esc(v.test.expect.join(', '))}`) : v.test.never ? '&#10003; None of the words that would be wrong. Read it to be sure' : 'Read it and judge'
      mark = `<p class="mark"><b>${esc(v.test.about)}.</b> ${mark}.</p>`
    }
    return `<div class="item talk"><small>${esc(when(said[0]!.at))}</small>${talk}${mark}</div>`
  }).join('')

  const pictures = existsSync(join(dir, 'pictures')) ? readdirSync(join(dir, 'pictures')).filter(f => /^\d+\.jpg$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b)) : [], some = pictures.filter((_, i) => i % Math.ceil(pictures.length / 12) === 0)
  const wishes = memory.wishes.all, kinds = { happened: 'happened to him', kept: 'he kept on purpose', night: 'stayed after a night', dream: 'dreams', small: 'small things of the day' } as const
  const NEEDS = ['food', 'water', 'sleep', 'toilet', 'warm', 'clean', 'health', 'calm', 'fun', 'company', 'purpose'], mood = samples.map(s => s.mood!), mean = mood.length ? Math.round(mood.reduce((a, b) => a + b) / mood.length) : 0
  const costs = daily.map(n => ({ name: `day ${n}`, value: steps.filter(s => day(s.at) === n).reduce((a, s) => a + (s.usd ?? 0), 0), n: thoughts.filter(s => day(s.at) === n).length, kinds: new Set(did.filter(d => day(d.at) === n).map(d => d.name)).size }))
  const tile = (name: string, value: string, small = '') => `<div class="tile"><small>${esc(name)}</small><strong>${esc(value)}</strong><span>${esc(small)}</span></div>`
  const tenDays = perDay * 10 * (ask.mean + see.mean * (see.n / Math.max(1, ask.n)))

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>A trial life of ${esc(plural(Math.round(lived), 'day'))}</title><style>${CSS}</style></head><body><main class="viz-root">
<h1>${esc(state.name || 'He')} lived for ${lived < 1.5 ? `${(lived * 24).toFixed(0)} of his hours` : `${lived.toFixed(1)} of his days`}</h1>
<p>${trial.died ? `<strong>${esc(trial.ended)}</strong> On ${esc(when(trial.now))}.` : esc(trial.ended)} A test raccoon with a real mind. Nothing here is the real one. He had a thought every ${trial.gap} seconds of his world.</p>
<div class="tiles">${tile('Thoughts', String(thoughts.length), `${Math.round(perDay)} in one of his days`)}${tile('Long thoughts', String(deep.length), trial.long === false ? 'they were off (plans=off)' : `${usd(deep.reduce((a, s) => a + (s.usd ?? 0), 0))}, ${deep.filter(s => s.long === 'morning').length} in the morning, ${steps.filter(s => s.kind === 'trouble' && s.long).length} gave no answer`)}${tile('Cost', usd(trial.spent), `${usd(costDay)} for one of his days`)}${tile('Real time', long(trial.seconds), `${ask.mean.toFixed(1)} s to think, ${see.mean.toFixed(1)} s for a picture`)}${tile('Mood', `${mean} of 100`, mood.length ? `from ${Math.min(...mood)} to ${Math.max(...mood)}` : '')}${tile('Different things', `${acts.filter(([n]) => TOOLS.some(t => t.name === n)).length} of ${TOOLS.length}`, 'that he can do')}${trial.died ? tile('End', 'He died', trial.died) : ''}${tile('Problems', String(troubles.length), `${plural(helper.length, 'line')} like an assistant`)}</div>
<h2>Mood</h2>${line(point('mood'), span, { low: LOW, name: 'Mood over the days' })}
<h2>How his body and his heart were</h2><p class="q">100 is good. The dashed line is 30: below it he feels it.</p><div class="small">${NEEDS.map(k => `<figure><figcaption>${k}</figcaption>${line(point(k), span, { low: LOW, h: 110, w: 360, name: k })}</figure>`).join('')}</div>
${more('The numbers in a table', table(['When', 'mood', ...NEEDS, 'He'], samples.filter((_, i) => i % 6 === 0).map(s => [when(s.at!), s.mood!, ...NEEDS.map(k => Math.round(s[k]!)), s.does])))}
<h2>What it cost</h2>${columns(costs.map(c => ({ ...c, tip: `${c.name}: ${usd(c.value)}, ${plural(c.n, 'thought')}` })), usd)}
<p>At this speed, 10 of his days take about ${long(tenDays)} and cost about ${usd(costDay * 10)}. One real day has 3 of his days, so his life costs about ${usd(costDay * 3)} a day and ${usd(costDay * 91.3)} a month.</p>
<h2>What he did</h2>${bars(acts.map(([n, v]) => ({ name: n.replaceAll('_', ' '), value: v, tip: `${n.replaceAll('_', ' ')}: ${v} times, ${Math.round((100 * v) / did.length)}% of all he did` })))}
<p>${never.length ? `He never did this: ${esc(never.join(', '))}.` : 'He did everything that he can do.'}</p>
${more('Each day in a table', table(['Day', 'Thoughts', 'Different things', 'Cost'], costs.map(c => [c.name, c.n, c.kinds, usd(c.value)])))}
<h3>The same again and again</h3>${round.length ? table(['When', 'What', 'Times in a row'], round.map(l => [when(l.at), l.what, l.times])) : none('No row of things that came four times one after the other.')}
<h3>Sentences that came back</h3>${again.length ? table(['Sentence', 'Times'], again.slice(0, 20).map(a => [a.text, a.times])) : none('No sentence came more than twice.')}
<h2>Visitors, and what he remembers</h2><p class="q">The marks only look for words. Read the answers yourself.</p>${visits || none('Nobody came yet.')}
<h2>Wishes</h2>${wishes.length ? wishes.map(w => item(`${w.text}${w.plan ? `${w.works ? '. He works on this now' : ''}. His plan: ${w.plan.map(p => `${p.text}${p.done ? ' (done)' : ''}`).join('; ')}` : ''}`, `Since ${when(w.at)}. ${w.is === 'open' ? 'Still open' : `${w.is === 'done' ? 'Came true' : 'Let go'} on ${when(w.ended!)}`}`)).join('') : none('No wishes.')}
<h2>Who he is, in his own words</h2>${memory.selves.length ? memory.selves.map((s, i) => item(s.text, `${when(s.at)}, version ${i + 1}`)).join('') : none('He has not written it yet. It comes after a night.')}
<h2>Dreams</h2>${dreams.length ? dreams.map(s => item(s.text || 'No dream.', `${when(s.at)}${s.stays?.length ? `. What stayed: ${s.stays.join(' / ')}` : ''}`)).join('') : none('No dreams.')}
<h2>Diary</h2>${diary.length ? diary.map(d => item(d.text, when(d.at))).join('') : none('He wrote nothing.')}
<h2>Memories</h2><p>${memory.moments.length} in all: ${Object.entries(kinds).map(([k, name]) => `${memory.moments.filter(m => m.kind === k).length} ${name}`).join(', ')}. These are the strongest now:</p>${memory.strongest(trial.now, 15).map(m => item(m.text, `${when(m.at)}, strength ${Math.round(100 * memory.strength(m, trial.now))} of 100, came back ${plural(m.back, 'time')}`)).join('')}
<h2>His most unusual lines</h2><p class="q">Found by rare words, in the order of time. Some are his best, some only strange.</p>${unusual(lines, day).map(l => item(l.text, `${l.from}, ${when(l.at)}`)).join('') || none('Too few lines.')}
<h2>Lines like an assistant, or about a game</h2>${helper.length ? helper.slice(0, 60).map(l => item(l.text, `${l.from}, ${when(l.at)}`, 'warn')).join('') : none('None found.')}
${some.length ? `<h2>What he saw</h2><div class="pics">${some.map(f => `<figure><img alt="His view" src="data:image/jpeg;base64,${readFileSync(join(dir, 'pictures', f)).toString('base64')}"><figcaption>${esc(when(parseInt(f)))}</figcaption></figure>`).join('')}</div>` : ''}
<h2>Errors</h2>${troubles.length ? table(['When', 'Problem'], troubles.slice(0, 80).map(s => [when(s.at), s.text ?? ''])) : none('No request and no dream failed.')}
<h3>What did not work for him</h3>${failed.size ? table(['What', 'Times'], [...failed].sort((a, b) => b[1] - a[1]).slice(0, 25)) : none('Everything he tried worked.')}
<h3>Speed</h3>${table(['What', 'How many', 'Mean, seconds', 'Half are faster than', 'Slowest'], ['thought', 'picture', 'dream'].map(k => { const s = sec(k); return [k, s.n, s.mean.toFixed(2), s.half.toFixed(2), s.most.toFixed(2)] }))}
<div id="tip" role="status" hidden><strong></strong><span></span></div></main><script>${JS}</script></body></html>`
}
/** The midnight before this moment. */
const dayStart = (at: number) => { const [h, m] = clockTime(at).split(':').map(Number) as [number, number]; return at - (h + m / 60) * HOUR }

const DARK = 'color-scheme:dark;--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--axis:#474747;--series:#338ced;--edge:rgba(255,255,255,.1)'
const CSS = `.viz-root,body{color-scheme:light;--page:#f9f9f9;--surface:#fff;--ink:#191919;--ink2:#666;--grid:#e7e7e7;--axis:#c2c2c2;--series:#257de0;--warn:#fbb315;--edge:rgba(11,11,11,.1)}
@media(prefers-color-scheme:dark){.viz-root,body{${DARK}}}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:800px;margin:0 auto;padding:24px 20px 80px}
h1{font-size:28px;line-height:1.2;margin:16px 0 8px}h2{font-size:20px;margin:44px 0 8px}h3{font-size:16px;margin:24px 0 6px}.q,small,figcaption,summary{color:var(--ink2)}small,figcaption{font-size:13px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:20px 0}.tile,.item{background:var(--surface);border:1px solid var(--edge);border-radius:10px;padding:12px 14px}.tile strong{display:block;font-size:26px;font-weight:600;line-height:1.3}.tile span{font-size:13px;color:var(--ink2)}
.item{margin:8px 0}.item p{margin:0 0 4px;white-space:pre-wrap;overflow-wrap:anywhere}.warn{border-left:4px solid var(--warn)}.him{padding-left:18px}.mark{border-top:1px solid var(--grid);padding-top:6px;margin-top:8px!important}
svg{display:block;width:100%;height:auto;background:var(--surface);border-radius:10px;outline-offset:2px}svg text{font-size:12px;fill:var(--ink2);font-variant-numeric:tabular-nums}svg .v,svg .n{fill:var(--ink)}svg .v{paint-order:stroke;stroke:var(--surface);stroke-width:4px}
.grid{stroke:var(--grid)}.axis{stroke:var(--axis)}.ref{stroke:var(--ink2);stroke-width:1.5;stroke-dasharray:6 4}.mark:is(path){fill:none;stroke:var(--series);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.wash{fill:var(--series);opacity:.1}.end,.cross circle{fill:var(--series);stroke:var(--surface);stroke-width:2}.cross line{stroke:var(--axis)}
.fill{fill:var(--series)}.hit{fill:transparent}.bar:hover .fill,.bar:focus .fill{filter:brightness(1.15)}.bar{outline:none}.bar:focus-visible .hit{stroke:var(--axis)}
.small{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}.small text{font-size:11px}figure{margin:0}.pics{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.pics img{width:100%;border-radius:8px}
table{border-collapse:collapse;width:100%;font-size:14px;margin:8px 0;display:block;overflow-x:auto}th,td{text-align:left;padding:5px 10px 5px 0;border-bottom:1px solid var(--grid);vertical-align:top}th{color:var(--ink2);font-weight:500}.num{font-variant-numeric:tabular-nums}summary{cursor:pointer;margin:10px 0}
#tip{position:fixed;pointer-events:none;background:var(--surface);border:1px solid var(--axis);border-radius:8px;padding:6px 10px;font-size:13px;max-width:280px}#tip strong{display:block}#tip span{color:var(--ink2)}[hidden]{display:none!important}`
const JS = `const tip=document.getElementById('tip'),[big,small]=tip.children
const show=(a,b,x,y)=>{big.textContent=a;small.textContent=b;tip.hidden=false;const r=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(x+14,innerWidth-r.width-8))+'px';tip.style.top=Math.max(8,y-r.height-12)+'px'}
for(const s of document.querySelectorAll('svg.line')){const p=JSON.parse(s.dataset.points),c=s.querySelector('.cross');let i=p.length-1
const at=n=>{i=Math.max(0,Math.min(p.length-1,n));const [x,y,v,l]=p[i],b=s.getBoundingClientRect(),k=b.width/s.viewBox.baseVal.width;c.removeAttribute('hidden');c.firstChild.setAttribute('x1',x);c.firstChild.setAttribute('x2',x);c.lastChild.setAttribute('cx',x);c.lastChild.setAttribute('cy',y);show(v,l,b.left+x*k,b.top+y*k)}
const off=()=>{c.setAttribute('hidden','');tip.hidden=true}
s.onpointermove=e=>{const b=s.getBoundingClientRect(),x=(e.clientX-b.left)*s.viewBox.baseVal.width/b.width;let n=0;p.forEach((q,j)=>{if(Math.abs(q[0]-x)<Math.abs(p[n][0]-x))n=j});at(n)}
s.onpointerleave=s.onblur=off;s.onfocus=()=>at(i);s.onkeydown=e=>{if(e.key==='ArrowLeft')at(i-1);if(e.key==='ArrowRight')at(i+1)}}
for(const g of document.querySelectorAll('.bar')){const on=e=>{const b=g.getBoundingClientRect(),t=g.dataset.tip,k=t.indexOf(': ');show(t.slice(k+2),t.slice(0,k),e.clientX??b.left+b.width/2,e.clientY??b.top)};g.onpointermove=on;g.onfocus=on;g.onpointerleave=g.onblur=()=>{tip.hidden=true}}`
