/** node tools/faults.ts [dir=<folder>] [check=1..8] [most=6] [on=wise,sense] [json=yes]     silent faults of the world: an act that did something else than meant or nothing, a part that never fires, a line that always stands.
 *  It only reads, also while he lives, and asks nobody. dir (or DATA_DIR) is the folder of a life. on: the switches of GROW, when the files of the life do not show them. His own words come out, so it is only for the owner.
 *  No check knows a fault by its name. Each one holds what he meant, what he read and what stood there against each other, or a list in the code against his life. */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { DAY, dayOf, HOUR } from '../src/shared/clock.ts'
import { parse, plainOf, STUFF, stuff, stuffIn } from '../src/shared/craft.ts'
import { didIn, thoughtsOf, type Deed, type Line } from '../src/shared/failing.ts'
import { GROWS } from '../src/shared/grow.ts'
import { actsOf } from '../src/shared/loops.ts'
import { eventTexts, stringsOf } from '../test/texts.ts'

const root = join(import.meta.dirname, '..')
type Json = Record<string, unknown>
/** One thought with what he read before it. text: what was round him, without what he remembers and wants. step: the open step of his plan. ms: until the next thought. */
export type Moment = { id: number; at: number; day: number; text: string; step: string; acts: Deed[]; self: string; ms: number; slept: boolean }
/** A life as it lies on the disk. read: all that ever reached him, a text and the time. files: the state files by their names. */
export type Life = { moments: Moment[]; steps: (Line & Json)[]; read: { at: number; text: string }[]; files: Record<string, unknown> }
/** One kind of fault. hours: of his, that went into it. Not set: nobody can count them. where: the line of the code, when it is seen. */
export type Fault = { check: number; what: string; times: number; hours?: number; examples: string[]; where?: string }

// ---- the life

const jsonIn = (text: string): unknown => { try { return JSON.parse(text) } catch { return undefined } } // a crash can cut the last line
const linesIn = (file: string) => (file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file)).toString('utf8').split('\n').flatMap(l => { const o = l && jsonIn(l); return o && typeof o === 'object' ? [o as Json] : [] })
const filesIn = (dir: string, name: RegExp) => (existsSync(dir) ? readdirSync(dir).filter(f => name.test(f)).sort() : [])
/** What he remembers, wants and dreamed stands under such a head, until an empty line. */
const HEADS = /^(Before now|Before you slept|Who you are, in your own words|What you want|Thoughts that you kept|This comes to your mind|Your day|The strongest of your day|Older memories|What came of the last things that you did|Your plan for it)\b.*:$/
const freshIn = (text: string) => { let old = false; return text.split('\n').filter(l => { if (HEADS.test(l)) old = true; else if (!l.trim() || /^Now:$/.test(l)) old = false; return !old && l.trim() && !/^\(|^\d+\.|^Now:$|^You work on this:/.test(l) }).join('\n') }

export function lifeIn(dir: string): Life {
  const steps = new Map<number, Line & Json>()
  for (const f of [...filesIn(join(dir, 'journal'), /\.jsonl\.gz$/).map(f => join(dir, 'journal', f)), join(dir, 'journal.jsonl')]) if (existsSync(f)) for (const s of linesIn(f)) if (typeof s.id === 'number' && typeof s.at === 'number') steps.set(s.id, s as Line & Json)
  const all = [...steps.values()].sort((a, b) => a.at - b.at || a.id - b.id), thoughts = thoughtsOf(all), sent = new Map<number, string[]>()
  // a day can be there twice, packed and not: the same id is the same request
  for (const f of filesIn(join(dir, 'raw'), /\.jsonl(\.gz)?$/)) for (const r of linesIn(join(dir, 'raw', f))) if (typeof r.id === 'number') sent.set(r.id, [r.sent].flat().flatMap(s => (typeof s === 'string' ? [s] : s && typeof (s as Json).text === 'string' ? [(s as { text: string }).text] : [])))
  const deeds = Map.groupBy(didIn(thoughts), d => d.step), first = all.length ? dayOf(all[0]!.at) : 0
  const moments = thoughts.map((o, i): Moment => {
    const to = thoughts[i + 1]?.at ?? o.at, own = (sent.get(o.id) ?? []).filter(s => /^(Now:|Before now:|It is |Around you|You )/m.test(s))
    return { id: o.id, at: o.at, day: dayOf(o.at) - first + 1, text: freshIn(own.join('\n')), step: /The step that is open: ([^\n]*?)(?: On the way you found out:|$)/m.exec(own.join('\n'))?.[1] ?? '', acts: deeds.get(i) ?? [], self: (o.self ?? []).join(' '), ms: to - o.at, slept: (o.did ?? []).some(d => d.name === 'sleep') }
  })
  const files: Life['files'] = Object.fromEntries(filesIn(dir, /\.json$/).map(f => [f.slice(0, -5), jsonIn(readFileSync(join(dir, f), 'utf8'))]))
  return { moments, steps: all, read: [...sent].flatMap(([id, texts]) => texts.map(text => ({ at: steps.get(id)?.at ?? 0, text }))), files }
}

// ---- words

const NUMBERS = 'no|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve'
const sentences = (text: string) => text.split('\n').flatMap(l => l.split(/(?<=[.!?]) (?=[\p{Lu}"])/u)).map(t => t.trim()).filter(Boolean)
const base = (k: string) => k.replace(/^(dried|cooked) /, '')
/** "1 fish (almost dry), 2 vines and 10 bunches of herbs (wet)": each stuff with how many and how it is. */
export function goodsIn(list: string): { k: string; n: number; how: string }[] {
  const out: { k: string; n: number; how: string }[] = []
  let deep = 0, one = ''
  const end = () => { const how = /\(([^)]*)\)/.exec(one)?.[1] ?? '', p = parse(one.replace(/\([^)]*\)/, '')), named = /"/.test(one); if (p && !named) out.push({ k: p.what, n: p.n || 1, how }); one = '' }
  for (const w of list.replace(/\.$/, '').split(/( and |, |[()])/)) { if (w === '(') deep++; if (w === ')') deep--; if (!deep && /^( and |, )$/.test(w)) end(); else one += w }
  end()
  return out
}
/** Each store that a text tells of, with all that is in it. */
export function storesIn(text: string): Map<string, ReturnType<typeof goodsIn>> {
  const out = new Map<string, ReturnType<typeof goodsIn>>()
  let trap = ''
  for (const l of text.split('\n')) {
    if (/^Your fish trap\b/.test(l)) trap = 'fish trap'
    if (trap && /\bNo fish is in it now\./.test(l)) out.set(trap, [])
    const m = /^(On|In) (the|your|an?) ("?[\p{L} ]+"?)(?: \([^)]*\))?: (.+)$/u.exec(l), home = /^(?:Here at home you have|At home you left) ([^.]+?) to eat\./.exec(l), paws = /^In your paws(?: and your basket)? you have ([^.]+)\./.exec(l)
    if (m && !/^(ground|heap|ash)\b/.test(m[3]!)) out.set(m[3]!.replace(/ that stands there$/, ''), goodsIn(m[4]!)); if (home) out.set('home', goodsIn(home[1]!)); if (paws) out.set('paws', goodsIn(paws[1]!)); if (/^You have nothing in your paws\./.test(l)) out.set('paws', [])
  }
  return out
}
const stem = (w: string) => w.replace(/(ing|ed|s)$/, ''), wordsOf = (t: string) => new Set(t.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 2 && !/^(the|and|for|with|that|some|your|long)$/.test(w)).map(stem))
/** What a target is, out of the closed lists of loops.ts. */
const thingOf = (words: string) => actsOf([JSON.stringify({ id: 1, at: 1, kind: 'thought', did: [{ name: 'walk_to', input: { target: words }, result: '-' }] })])[0]!.of
const short = (t: string, n = 150) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 3)}...` : s }
const says = (m: Moment, d?: Deed) => `day ${m.day}, #${m.id}: ${d ? `${d.act} "${short(d.words, 90)}" -> ${short(d.result, 130)}` : short(m.self || m.text)}`
/** Hours of one act: its part of the time until the next thought. A long gap without him is not his. */
const hoursOf = (m: Moment) => Math.min(m.ms, 4 * HOUR) / HOUR / Math.max(1, m.acts.length)
type At = { m: Moment; d: Deed; i: number } // i: the place of the moment
const actsIn = (l: Life): At[] => l.moments.flatMap((m, i) => m.acts.map(d => ({ m, d, i })))
const sum = (all: readonly At[]) => all.reduce((n, a) => n + hoursOf(a.m), 0)
const fault = (check: number, what: string, all: readonly At[], more: Partial<Fault> = {}): Fault => ({ check, what, times: all.length, hours: sum(all), examples: [all[0]!, all.at(-1)!].filter((a, i, b) => !i || a !== b[0]).map(a => says(a.m, a.d)), ...more })
/** What he laid down. The land says it, because his words name the place too, and a basket is a stuff itself. */
const laid = (d: Deed) => { const m = d.name === 'put_down' ? /(?:^|\. )(\d+ [\p{L} ]+?) (?:lies?|hangs?|is|are)\b/u.exec(d.result) : null; return m ? stuffIn(m[1]!) : undefined }
const POOR: ReadonlySet<string> = new Set(['not there', 'out of reach', 'nothing came', 'fell apart'])

// ---- 1: meant and got

/** Other words for a thing that the land builds. */
const ALIKE: Record<string, RegExp> = { mat: /bed|nest/, bed: /mat|nest/, cover: /roof/, row: /frame|shelter|rack|lean/, rack: /frame/ }
/** Two names of one place in the lists. */
const SAME: Record<string, string> = { stream: 'water', pool: 'water', river: 'water', lake: 'water', pond: 'water', frame: 'shelter', cover: 'shelter', house: 'shelter' }
export function meant({ moments, ...rest }: Life): Fault[] {
  const all = actsIn({ moments, ...rest }), out: Fault[] = [], put = (what: string, got: At[]) => { if (got.length) out.push(fault(1, what, got)) }
  const made = all.filter(({ m, d }) => {
    const name = /\bYou (?:began|went on with) the ([\p{L} ]+?)(?:\.|,|$)/u.exec(d.result)?.[1]
    if (!name || !/^(try|go_on|put_down)$/.test(d.name)) return false
    const head = name.split(' of ')[0]!, said = wordsOf(d.words), first = head.split(' ')[0]!
    return ![...wordsOf(head)].some(w => said.has(w)) && !(ALIKE[first]?.test(d.words)) && !m.self.toLowerCase().includes(head)
  })
  const made_ = (a: At) => /\bthe ([\p{L} ]+?)(?:\.|,|$)/u.exec(a.d.result)?.[1]
  // what he did at it afterwards went into the wrong thing too
  for (const [name, g] of Map.groupBy(made, made_)) put(`He named something else, and it became a ${name}.`, all.filter(a => g.includes(a) || (a.i > g[0]!.i && a.m.at - g[0]!.m.at < DAY && /^You went on with the /.test(a.d.result) && made_(a) === name)))
  const walks = all.filter(a => /^walk(_softly)?_to$/.test(a.d.name) && a.d.kind === 'went well')
  put('He walked to one thing and came to another one.', walks.filter(({ d }) => { const to = /^You walked to the "?([^".]+?)"?\./.exec(d.result)?.[1], a = to && thingOf(to), b = thingOf(d.of === 'thing' ? '' : d.words); return !!a && a !== 'thing' && b !== 'thing' && SAME[a] !== b && SAME[b] !== a && a !== b && ![...wordsOf(to)].some(w => wordsOf(d.words).has(w)) }))
  // He came to what he laid up himself, and he wanted none of it: he took none, ate none and laid nothing there
  const own = all.filter(({ m, d, i }) => {
    const k = stuffIn(d.words), next = moments[i + 1]
    if (!/^walk(_softly)?_to$/.test(d.name) || !(d.kind === 'went well' || /^You are already at/.test(d.result)) || !k || !STUFF[k] || d !== m.acts.at(-1) || !next || /\b(rack|tray|basket|heap|trap|that hang)\b|\bmy\b/i.test(d.words)) return false
    const store = [...storesIn(next.text)].find(([s, g]) => !/^(home|paws)$/.test(s) && g.some(o => base(o.k) === base(k)))
    if (!store || sentences(next.text).some(t => /^On the (ground|ash)\b/.test(t) && stuffIn(t.split(':')[1] ?? '') && goodsIn(t.split(':')[1]!.replace(/;/g, ',')).some(o => o.k === k))) return false
    return ![...next.acts, ...(moments[i + 2]?.acts ?? [])].slice(0, 3).some(b => (/^(gather|pick_up|eat|try|look_at)$/.test(b.name) && !POOR.has(b.kind) && base(stuffIn(b.words) ?? '') === base(k)) || b.name === 'put_down')
  })
  put('He walked to what grows, and came to his own store of it. He used nothing there.', own)
  put('He took or ate another stuff than he named.', all.filter(({ d }) => { if (!/^(gather|pick_up|eat)$/.test(d.name) || d.kind !== 'went well') return false; const k = stuffIn(d.words), got = /\bYou (?:have|took|ate) ([^.]+?)(?: now| (?:out of|off|down from|that) [^.]*)?\./.exec(d.result)?.[1], g = got && stuffIn(got); return !!k && !!g && base(k) !== base(g) && ![...wordsOf(got)].some(w => wordsOf(d.words).has(w)) }))
  return out
}

// ---- 2: again and again

const AGAIN = 3, SOON = 2 * DAY
const LAID = /^\d+ [^.]*\b(?:hangs?|is|are|lies?|went) (?:on|in|into) the [^.]* now\b/ // it lies where he wanted it
const WAY = /The nearest that you have seen|You once laid|here now\.|within reach\. You hold/ // the land says where there is some, or that it is all taken: he can go on
/** A look that keeps back what he looks for: only the name of the thing, or that he cannot tell. */
const EMPTY = /^An? [\p{L} ]+\.(?: You have looked more than once already today, and it was the same\.)?$|does not tell you|You see nothing there/u
/** The most acts of a row that lie in two days, when they are three and more. */
const often = (g: readonly At[], most = AGAIN) => { const near = g.filter((a, i) => { const j = Math.max(0, i - most + 1); for (let s = j; s <= i; s++) if (g[s + most - 1] && g[s + most - 1]!.m.at - g[s]!.m.at <= SOON) return true; return false }); return near.length ? near : undefined }
export function again(l: Life): Fault[] {
  const all = actsIn(l), out: Fault[] = [], poor = all.filter(a => (POOR.has(a.d.kind) && !WAY.test(a.d.result)) || (a.d.kind === 'other' && !LAID.test(a.d.result)))
  for (const g of Map.groupBy(poor, a => `${a.d.act}|${a.d.of}|${a.d.of === 'thing' ? a.d.words : ''}|${a.d.kind === 'other' ? a.d.says : a.d.kind}`).values()) { const near = often(g); if (near) out.push(fault(2, `The same act with the same poor result: ${near[0]!.d.act}, ${near[0]!.d.of}, ${near[0]!.d.kind}.`, near)) }
  for (const g of Map.groupBy(all.filter(a => a.d.kind === 'same words' && EMPTY.test(a.d.result)), a => `${a.d.of}|${a.d.says}`).values()) { const near = often(g, 4); if (near) out.push(fault(2, `He looked again and again (${near[0]!.d.of}), and the answer told him nothing.`, near)) }
  // what he lays down and takes up again: all as before
  const undone = all.filter((a, i) => { const k = laid(a.d); return !!k && all.slice(i + 1, i + 6).some(b => /^(gather|pick_up)$/.test(b.d.name) && b.d.kind === 'went well' && stuffIn(b.d.words) === k && b.m.at - a.m.at < 6 * HOUR) })
  for (const [k, g] of Map.groupBy(undone, a => laid(a.d)!)) { const near = often(g); if (near) out.push(fault(2, `He laid ${plainOf(k)} down and soon took the same up again.`, near)) }
  return out
}

// ---- 3: long, and nothing is another one

export function idle({ moments }: Life): Fault[] {
  const out: Fault[] = [], long: At[] = [], waits: (At & { k: string })[] = [], looks = moments.map(m => storesIn(m.text))
  /** How this food was in its store at the last look before, or at the first look after. A list stands in a text only when it is new. */
  const near = (i: number, by: 1 | -1, k: string) => { for (let j = i; j >= 0 && j < moments.length && Math.abs(j - i) < 12; j += by) for (const [s, g] of looks[j]!) { const o = !/^(home|paws)$/.test(s) && g.find(o => o.k === k); if (o) return `${s} ${o.how}` } }
  for (const [i, m] of moments.entries()) for (const d of m.acts) {
    if (m.slept || hoursOf(m) < 0.9 || m.ms > 6 * HOUR) continue
    if (d.name !== 'rest') { if (POOR.has(d.kind) || d.kind === 'other') long.push({ m, d, i }); continue }
    const said = `${m.self} ${m.step}`.toLowerCase()
    if (!/\b(dry|dries|drying|hard|firm|ready|grow|grows|ripe|wait|waits|waiting)\b/.test(said)) continue
    for (const k of new Set([...wordsOf(said)].flatMap(w => stuffIn(w) ?? []))) if (stuff(k)?.food) { const was = near(i, -1, k), is = near(i + 1, 1, k); if (was !== undefined && was === is) { waits.push({ m, d, i, k }); break } }
  }
  for (const g of Map.groupBy(long, a => `${a.d.act}|${a.d.of}`).values()) out.push(fault(3, `An hour or more of work, and nothing came of it: ${g[0]!.d.act}, ${g[0]!.d.of}.`, g))
  for (const [k, g] of Map.groupBy(waits, a => a.k)) out.push(fault(3, `He sat and waited for his ${plainOf(k)}, and after it they were as before.`, g))
  return out
}

// ---- 4: parts that never fire

const LATE = 3 // of his days
const MANY = 30 // records: with fewer of them a field that is not there says nothing
const FEW = 3 // lines

type Field = { name: string; may: boolean; words: string[] }
export type Kind = { name: string; file: string; line: number; fields: Field[] }
/** The records that the code knows: each exported type with its fields, and the fixed words that a field can hold. */
export function typesIn(code: string, file: string): Kind[] {
  return [...code.matchAll(/^export type (\w+) = \{/gm)].map(m => {
    let i = m.index + m[0].length, deep = 1, text = ''
    for (; i < code.length && deep; i++) { const c = code[i]!; if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i++; text += '\n'; continue } if (/[{([]/.test(c)) deep++; if (/[})\]]/.test(c)) deep--; if (deep === 1) text += /[})\]]/.test(c) ? ' ' : c }
    const fields = text.split(/[;\n]/).flatMap((t): Field[] => { const f = /^\s*(?:readonly )?(\w+)(\?)?:\s*(.*)$/.exec(t); return f ? [{ name: f[1]!, may: !!f[2], words: /^'[^']*'(?: \| '[^']*')+$/.test(f[3]!.trim()) ? [...f[3]!.matchAll(/'([^']*)'/g)].map(w => w[1]!) : [] }] : [] })
    return { name: m[1]!, file, line: code.slice(0, m.index).split('\n').length, fields }
  })
}
/** All lists of records in a file of the state, with their path. */
function listsIn(v: unknown, path: string, out: { path: string; all: Json[] }[] = []): typeof out {
  if (!v || typeof v !== 'object') return out
  const all = Object.values(v), records = all.filter((o): o is Json => !!o && typeof o === 'object' && !Array.isArray(o))
  if (records.length > 4 && records.length === all.length) out.push({ path, all: records })
  for (const [k, o] of Object.entries(v)) if (!Array.isArray(v)) listsIn(o, `${path}.${k}`, out)
  return out
}
const codeFiles = () => ['server', 'shared'].flatMap(d => filesIn(join(root, 'src', d), /\.ts$/).map(f => ({ file: `src/${d}/${f}`, code: readFileSync(join(root, 'src', d, f), 'utf8') })))
/** The switch that a file belongs to, by its own first lines or its name. */
export const switchOf = (file: string, code: string) => { const name = file.replace(/^.*\/|\.ts$/g, ''), said = /[Oo]nly with "(\w+)"/.exec(code.slice(0, 900))?.[1]; return GROWS.find(g => g === said) ?? GROWS.find(g => name === g || name.startsWith(`${g}-`)) }
/** Since when a file is there, from git. undefined: nobody knows. */
function bornIn(file: string): number | undefined { try { const t = execFileSync('git', ['log', '--diff-filter=A', '--format=%at', '--', file], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').at(-1); return t ? Number(t) * 1000 : undefined } catch { return undefined } }

export function silent(l: Life, { on, code = codeFiles(), born = bornIn, events = eventTexts() }: { on?: ReadonlySet<string>; code?: { file: string; code: string }[]; born?: (file: string) => number | undefined; events?: readonly string[] } = {}): Fault[] {
  const out: Fault[] = [], now = l.steps.at(-1)?.at ?? 0, days = (from: number) => Math.round((now - from) / DAY), start = l.steps[0]?.at ?? 0
  // a field that the code knows, and no record of the life has it
  const kinds = code.flatMap(c => typesIn(c.code, c.file)), lists = Object.entries(l.files).flatMap(([f, v]) => listsIn(v, f)); lists.push({ path: 'journal', all: l.steps })
  const records = new Map<Kind, { path: string[]; all: Json[] }>() // one kind can lie in two files
  for (const { path, all } of lists) {
    const keys = new Set(all.flatMap(Object.keys)), fits = kinds.filter(k => k.fields.filter(f => !f.may).length > 2 && k.fields.every(f => f.may || all.every(o => f.name in o)) && [...keys].every(o => k.fields.some(f => f.name === o)))
    const k = fits.sort((a, b) => b.fields.filter(f => !f.may).length - a.fields.filter(f => !f.may).length)[0]
    if (k) { const o = records.get(k); records.set(k, { path: [...(o?.path ?? []), path], all: [...(o?.all ?? []), ...all] }) }
  }
  for (const [k, { path, all }] of records) {
    if (all.length < MANY) continue
    const keys = new Set(all.flatMap(Object.keys)), never = k.fields.filter(f => f.may && !keys.has(f.name)), at = (f: Field) => k.line + code.find(c => c.file === k.file)!.code.split('\n').slice(k.line - 1).findIndex(t => new RegExp(`\\b${f.name}\\?`).test(t))
    // one line for a kind of record: which of its fields no record ever had, and which fixed words never came
    const words = k.fields.flatMap(f => { const seen = new Set(all.map(o => o[f.name])), no = keys.has(f.name) ? f.words.filter(w => !seen.has(w)) : []; return no.length && no.length < seen.size ? [`"${f.name}" was never ${no.join(', ')}`] : [] })
    if (never.length || words.length) out.push({ check: 4, what: `${k.name}, ${all.length} times in ${path.join(' and ')}. Never there: ${[...never.map(f => `"${f.name}" (line ${at(f)}${f.words.length ? `: ${f.words.join(', ')}` : ''})`), ...words].join('; ')}.`, times: all.length, examples: [], where: `${k.file}:${k.line}` })
  }
  // the lines of each part, held against all that he ever read
  const heard = new Map<string, number[]>()
  for (const r of l.read) for (const t of new Set(r.text.split('\n'))) { const d = heard.get(t); if (d) d.push(r.at); else heard.set(t, [r.at]) }
  const texts = [...heard], whole = texts.map(t => t[0]).join('\n'), isEvent = new Set(events), off = new Set<string>()
  const ofPart = Map.groupBy(code.filter(c => switchOf(c.file, c.code)), c => switchOf(c.file, c.code)!)
  const lineOf = (t: string) => t.split('…').map(p => p.trim()).sort((a, b) => b.length - a.length)[0]!, linesOf = (c: { code: string }) => [...new Set(stringsOf(c.code).filter(t => isEvent.has(t) || (/^[\p{Lu}…]/u.test(t) && /[.?]$/.test(t) && t.includes(' '))).map(lineOf).filter(t => t.length > 11))]
  for (const [part, files] of ofPart) {
    const lines = files.flatMap(f => linesOf(f).map(t => ({ t, f }))), said = lines.filter(o => whole.includes(o.t)), file = files.some(f => f.file.replace(/^.*\/|\.ts$/g, '') in l.files)
    if (on ? !on.has(part) : !file && !said.length) { off.add(part); continue }
    const since = Math.max(start, Math.min(...files.map(f => born(f.file) ?? start)))
    if (!said.length && lines.length < FEW) continue
    if (!said.length) out.push({ check: 4, what: `The part "${part}" is on, and none of its ${lines.length} lines ever reached him. Its code is there for about ${days(since)} of his days.`, times: lines.length, examples: lines.slice(0, 2).map(o => o.t), where: files[0]!.file })
    else for (const f of files) { const mine = linesOf(f); if (mine.length > 3 && !mine.some(t => whole.includes(t))) out.push({ check: 4, what: `Of "${part}", none of the ${mine.length} lines in this file ever reached him.`, times: mine.length, examples: mine.slice(0, 2), where: f.file }) }
  }
  if (off.size) out.push({ check: 4, what: `No sign that these parts are on: ${[...off].join(', ')}. When one is, say it with on=.`, times: 0, examples: [] })
  // a file that spoke to him on many days, and then no more. One line alone is no sign: its words can be other ones by now
  for (const c of code) {
    const mine = linesOf(c).filter(t => whole.includes(t)), at = texts.filter(([s]) => mine.some(t => s.includes(t))).flatMap(([, d]) => d), on = new Set(at.map(dayOf)), last = Math.max(...at)
    if (mine.length >= FEW && on.size > FEW && on.size > (2 / 3) * (days(start) - days(last)) && days(last) >= LATE) out.push({ check: 4, what: `This part of the code spoke to him on ${on.size} days, and not for the last ${days(last)}.`, times: at.length, examples: mine.slice(0, 2), where: c.file })
  }
  // two acts with the same answer of the land are the same for him. A line of the code that counts only one of them forgets the other one
  const shapes = Map.groupBy(actsIn(l).filter(a => a.d.kind === 'went well'), a => a.d.name), shape = (t: string) => sentences(t).at(-1)!.replace(/\d+ [\p{L} ]+?(?= now\.)/u, '#'), twins: [string, string][] = []
  const top = [...shapes].map(([name, g]) => ({ name, n: g.length, of: new Set([...Map.groupBy(g, a => shape(a.d.result))].filter(([s, x]) => x.length > 4 && s.includes('#')).map(([s]) => s)) }))
  for (const a of top) for (const b of top) if (a !== b && [...a.of].some(s => b.of.has(s))) twins.push([a.name, b.name])
  const lately = actsIn(l).filter(a => now - a.m.at < LATE * DAY), used = (name: string) => lately.filter(a => a.d.name === name).length
  for (const [a, b] of twins) {
    if (used(b) < used(a) / 2) continue // he hardly does it, so nothing is lost
    const at = code.filter(c => c.file.startsWith('src/server/')).flatMap(c => c.code.split('\n').flatMap((t, i) => (new RegExp(`(name|act) (===|!==) '${a}'|Set\\(.*'${a}'`).test(t) && !t.includes(`'${b}'`) ? [{ where: `${c.file}:${i + 1}`, t }] : [])))
    if (at.length) out.push({ check: 4, what: `The land answers ${a} and ${b} alike, and these lines of the code know only ${a}: ${at.map(o => o.where).join(', ')}.`, times: shapes.get(b)!.length, examples: at.slice(0, 2).map(o => short(o.t.trim(), 160)) })
  }
  return out
}

// ---- 5: a line that always stands

const WAYS = /,? (?:to your (?:left|right)|behind you|in front of you|beside you|far(?: away| from here)?|not far(?: from here)?|some way off|a few steps away|close)(?=[,.]| )/g
const alike = (t: string) => t.replace(/\([^)]*\)/g, '').replace(WAYS, '').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim()
const HIM = /^(You are |You have nothing|You feel|You hold|In your paws|It is (day|cool|mild|warm|cold|chilly|dark|raining)|You work on this|The step that is open|On the way you found out|Now:)/ // where he is, how he is and what he wants himself
export function stands({ moments }: Life): Fault[] {
  const out = new Map<string, { n: number; of: number; days: number[]; did: number; first: Moment; last: string }>()
  for (const [day, all] of Map.groupBy(moments.filter(m => m.text), m => m.day)) {
    if (all.length < 20) continue
    const n = new Map<string, Moment[]>(), said = new Map<string, string>()
    for (const m of all) for (const t of new Set(sentences(m.text).filter(t => t.length > 14 && !HIM.test(t)).map(t => { const a = alike(t); said.set(a, t); return a }))) n.set(t, [...(n.get(t) ?? []), m])
    for (const [t, at] of n) if (at.length > all.length / 2) { const k = stuffIn(t), did = at.filter(m => m.acts.some(d => (k ? stuffIn(d.words) === k : [...wordsOf(d.words)].some(w => wordsOf(t).has(w))))).length, o = out.get(t); out.set(t, { n: at.length + (o?.n ?? 0), of: all.length + (o?.of ?? 0), days: [...(o?.days ?? []), day], did: did + (o?.did ?? 0), first: o?.first ?? at[0]!, last: said.get(t)! }) }
  }
  return [...out].map(([, o]) => ({ check: 5, what: `A line stood in ${o.n} of ${o.of} thoughts on day ${o.days.join(', ')}. In ${o.did} of them he did something about it.`, times: o.n, examples: [`from #${o.first.id}: ${short(o.last)}`] }))
}

// ---- 6: two texts that cannot both be true

type Claim = { of: string; is: string; text: string }
const NO: Record<string, string> = { have: 'none', whole: 'not whole', burns: 'out', enough: 'too little', near: 'not near' }
const ITSELF = /^(fire$|fish in )/ // these change without him
const against = (a: string, b: string) => NO[a] === b || NO[b] === a
/** What a text says of a thing, in words of our own. */
export function claimsIn(text: string): Claim[] {
  const out: Claim[] = [], add = (of: string | undefined, is: string, t: string) => { if (of) out.push({ of, is, text: t }) }, stores = storesIn(text)
  for (const o of stores.get('paws') ?? []) add(o.k, 'have', `You have ${o.n} ${o.k} in your paws.`)
  for (const [s, g] of stores) if (/trap/.test(s)) for (const o of g) add(`${o.k} in the ${s}`, 'have', `In the ${s}: ${o.n} ${o.k}.`)
  let thing = ''
  // "mat of reeds" is no reed, and "2 bunches of long grass" are the grass
  const name = (t: string) => { const w = t.toLowerCase().replace(new RegExp(`^(?:(?:${NUMBERS}|\\d+) )+`), '').trim(); return stuffIn(w) === undefined || (/ of /.test(w) && w === t.toLowerCase().trim()) ? w : ` ${stuffIn(w)}` }
  for (const l of text.split('\n')) {
    const ground = /^On the (?:ground|ash)(?: and on the plants near you| under your roof)? ?\(close[^)]*\): (.+)$/.exec(l)?.[1]
    if (ground) for (const o of goodsIn(ground)) add(` ${o.k}`, 'near', l)
    else for (const [, w] of l.matchAll(/"?([\p{L}\d ]+)"? \(close\b/gu)) add(name(w!.replace(/^ *(?:In an?|On the|In the|Your) /, '').replace(/ that stands there$/, '')), 'near', l)
  }
  for (const t of sentences(text)) {
    const none = /\b[Yy]ou have no ([\p{L} ]+?)(?: here| in your paws[\p{L} ]*)?\.$/u.exec(t)
    if (none && !/ to /.test(none[1]!)) for (const w of none[1]!.split(/ or |, /)) add(stuffIn(w), 'none', t)
    const away = /^There (?:is|are) no (?:loose )?"?([\p{L}\d ]+?)"? (?:within reach|beside you)\./u.exec(t)?.[1]
    if (away) add(name(away), 'not near', t)
    const named = /^(?:The|Your) ([\p{L} ]+?)(?: that you began| of your shelter| is | lies | stands |\.)/u.exec(t)?.[1]
    if (named) thing = named
    if (/\bis (?:whole|done)( again)?\b/.test(t) && named) add(named, 'whole', t)
    if (/\b(half done|not done)\b/.test(t) && !/^You\b/.test(t) && thing) add(thing, 'not whole', t)
    if (/^No (\p{L}+) (?:is|are) in it now/u.test(t) && /trap/.test(thing)) add(`fish in the ${thing}`, 'none', t)
    if (/^The fire (burns|is low)/.test(t)) add('fire', 'burns', t); if (/^(The fire is out|There is cold ash)/.test(t)) add('fire', 'out', t)
    if (/^It is enough for /.test(t)) add('food', 'enough', t); if (/^It is (less than you eat|only a few bites)/.test(t)) add('food', 'too little', t)
  }
  return out
}
export function contrary({ moments }: Life): Fault[] {
  const found: { m: Moment; a: Claim; b: Claim; gap: boolean }[] = []
  for (const [i, m] of moments.entries()) {
    const next = moments[i + 1], here = claimsIn(m.text), first = m.acts[0], after = next ? claimsIn(next.text) : []
    const pair = (as: readonly Claim[], bs: readonly Claim[], gap: boolean) => { for (const a of as) { const b = bs.find(b => b !== a && b.of === a.of && against(a.is, b.is) && !(gap && ITSELF.test(a.of))); if (b && !found.some(f => f.m === m && f.a.of === a.of)) found.push({ m, a, b, gap }) } }
    pair(here, here, false)
    // what the land answers him, against what he read before the act and after it
    if (first) pair(claimsIn(first.result).filter(c => c.is === 'none' || c.is === 'not near'), here, false)
    const last = m.acts.at(-1)
    if (last && next) pair(claimsIn(last.result).filter(c => c.is === 'whole' || c.is === 'none'), after, true)
    // two texts, when he did nothing with it and little time went by
    if (next && m.ms < HOUR / 2 && !m.acts.some(d => /^(go_on|try|put_down|gather|pick_up|eat|take_apart|walk\w*|sleep)$/.test(d.name))) pair(here.filter(c => c.is !== 'near'), after, true)
    // more of a food in his stores than the text says he has at home
    const s = storesIn(m.text), home = s.get('home')
    if (home) for (const o of home) { const n = [...s].filter(([k]) => !/^(home|paws)$/.test(k) && !/trap/.test(k)).flatMap(([, g]) => g).filter(g => g.k === o.k).reduce((n, g) => n + g.n, 0); if (n > o.n) found.push({ m, a: { of: `how many ${o.k}`, is: '', text: `At home: ${o.n}.` }, b: { of: '', is: '', text: `In the stores beside it: ${n}.` }, gap: false }) }
  }
  return [...Map.groupBy(found, f => `${f.a.of}|${f.gap}`).values()].map(g => ({ check: 6, what: `${g[0]!.gap ? 'Two texts one after the other' : 'One text'} said both of ${g[0]!.a.of.trim()}: ${[g[0]!.a.is, g[0]!.b.is].filter(Boolean).join(' and ') || 'two numbers'}.`, times: g.length, examples: [g[0]!, g.at(-1)!].slice(0, g.length).map(f => `day ${f.m.day}, #${f.m.id}: "${short(f.a.text, 100)}" and "${short(f.b.text, 100)}"`) }))
}

// ---- 7: what goes away unseen

export function lost(l: Life): Fault[] {
  const { moments, files } = l, out: Fault[] = [], last = new Map<string, { i: number; g: ReturnType<typeof goodsIn> }>(), gone: { m: Moment; from: Moment; s: string; k: string; was: number; is: number }[] = []
  for (const [i, m] of moments.entries()) for (const [s, g] of storesIn(m.text)) {
    const was = last.get(s); last.set(s, { i, g })
    if (!was || s === 'paws' || i - was.i > 40) continue
    const n = (all: typeof g, k: string) => all.filter(o => base(o.k) === k).reduce((n, o) => n + o.n, 0)
    for (const k of new Set(was.g.map(o => base(o.k)))) {
      const a = n(was.g, k), b = n(g, k)
      // an act about it, an answer or an event that names it: then he knows
      if (b < a && !moments.slice(was.i, i).some(o => o.acts.some(d => new RegExp(`\\b${k.replace(/s$/, '')}`).test(`${d.words} ${d.result}`.toLowerCase()) || base(stuffIn(d.words) ?? '') === k || d.name === 'eat' || (d.name === 'try' && b === a - 1)))) gone.push({ m, from: moments[was.i]!, s, k, was: a, is: b })
    }
  }
  for (const g of Map.groupBy(gone, o => `${o.s}|${o.k}`).values()) out.push({ check: 7, what: `${plainOf(g[0]!.k)} went away from ${g[0]!.s === 'home' ? 'his stores' : `the ${g[0]!.s}`}, and no act and no word tells why.`, times: g.reduce((n, o) => n + o.was - o.is, 0), examples: [g[0]!, g.at(-1)!].slice(0, g.length).map(o => `day ${o.m.day}: ${o.was} in #${o.from.id}, ${o.is} in #${o.m.id}`) })
  // food that is old in a store now, and that no text called old
  const state = files.world as { built?: { id: string; name: string }[]; heaps?: { id: string; in?: string; has: Record<string, { n: number; old: number }> }[] } | undefined, end = moments.at(-1)?.at ?? 0, late = moments.filter(m => end - m.at < DAY).map(m => m.text).join('\n')
  for (const h of state?.heaps ?? []) for (const [k, o] of Object.entries(h.has)) if (stuff(k)?.food && o.old > 0.7 && !sentences(late).some(t => /\b(old|bad)\b/.test(t) && stuffIn(t) === k)) out.push({ check: 7, what: `${o.n} ${plainOf(k)} in his ${state!.built?.find(b => b.id === h.in)?.name ?? 'heap'} went bad, and no text of the last day says it.`, times: o.n, examples: [] })
  // food that got old in a store of his before he used it, and how many at once
  const old = new Map<string, { m: Moment; n: number; s: string; from?: Moment }[]>(), seen = new Map<string, { m: Moment; old: boolean }>()
  for (const m of moments) for (const [s, g] of storesIn(m.text)) for (const o of g) {
    const key = `${s}|${base(o.k)}`, was = seen.get(key), is = /\b(old|bad)\b/.test(o.how)
    seen.set(key, { m, old: is })
    if (is && !was?.old && stuff(o.k)?.food && !/^(home|paws)$/.test(s)) old.set(key, [...(old.get(key) ?? []), { m, n: o.n, s, ...(was && { from: was.m }) }])
  }
  for (const [key, g] of old) out.push({ check: 7, what: `${plainOf(key.split('|')[1]!)} in the ${g[0]!.s} got old before he used it${g.some(o => o.n > 1) ? `, up to ${Math.max(...g.map(o => o.n))} at the same moment` : ''}.`, times: g.reduce((n, o) => n + o.n, 0), examples: g.slice(0, 2).map(o => `day ${o.m.day}, #${o.m.id}: ${o.n}${o.from ? `, last seen in #${o.from.id}, ${Math.round((o.m.at - o.from.at) / HOUR)} hours before` : ''}`) })
  return out
}

// ---- 8: a step that does not move

const STEP_ACTS = 12, STEP_HOURS = 10
export function stuck({ moments }: Life): Fault[] {
  const open = new Map<string, At[]>()
  for (const [i, m] of moments.entries()) {
    const { step } = m
    if (!step) continue
    const k = Map.groupBy([...wordsOf(step)].flatMap(w => stuffIn(w) ?? []), k => k)
    for (const d of m.acts) if (d.name !== 'sleep') { const of = stuffIn(d.words); if ((of && k.has(of)) || (d.name === 'rest' && [...k.keys()].some(k => m.self.toLowerCase().includes(base(k).replace(/s$/, ''))))) open.set(step, [...(open.get(step) ?? []), { m, d, i }]) }
  }
  const won = (a: At) => /^(gather|pick_up)$/.test(a.d.name) && a.d.kind === 'went well' && moments.slice(a.i, a.i + 4).every(m => !m.acts.some(d => laid(d) === stuffIn(a.d.words)))
  return [...open].filter(([, a]) => a.length >= STEP_ACTS && a.filter(won).length < a.length / 5 && a.at(-1)!.m.at - a[0]!.m.at >= STEP_HOURS * HOUR).map(([step, a]) => fault(8, `A step of his plan stayed open for ${Math.round((a.at(-1)!.m.at - a[0]!.m.at) / HOUR)} hours, with ${a.length} acts about it: "${short(step, 110)}"`, a))
}

// ---- all

export const CHECKS: Record<number, [name: string, run: (l: Life, on?: ReadonlySet<string>) => Fault[]]> = {
  1: ['Meant and got', meant], 2: ['The same poor result again', again], 3: ['Long, and nothing changed', idle], 4: ['Never fired, or no more', (l, on) => silent(l, { on })],
  5: ['A line that always stands', stands], 6: ['Two texts against each other', contrary], 7: ['Gone or bad without a word', lost], 8: ['A step that does not move', stuck],
}
/** The most hours first. What has no hours comes after it, the most frequent first. */
export const inOrder = (all: readonly Fault[]) => [...all].sort((a, b) => (b.hours ?? -1) - (a.hours ?? -1) || b.times - a.times)
export function report(all: readonly Fault[], most = 6, ran = Object.keys(CHECKS)): string {
  const out: string[] = [], line = (f: Fault) => out.push(`${f.hours === undefined ? '' : `${f.hours.toFixed(1)} h, `}${f.times} times  [${f.check}] ${f.what}${f.where ? `  ${f.where}` : ''}`, ...f.examples.map(e => `      ${e}`))
  const some = inOrder([...Map.groupBy(all, f => f.check).values()].flatMap(g => inOrder(g).slice(0, most))), timed = some.filter(f => f.hours !== undefined), rest = some.filter(f => f.hours === undefined)
  if (timed.length) { out.push('WHAT COST HIM TIME'); timed.forEach(line) }
  if (rest.length) { out.push('', 'WHAT NOBODY CAN COUNT IN HOURS'); rest.forEach(line) }
  out.push('', ...ran.map(n => { const [name] = CHECKS[Number(n)]!; const f = all.filter(f => f.check === Number(n)); return `${n} ${name}: ${f.length}${f.length > most ? `, the first ${most} are shown` : ''}` }))
  return out.join('\n')
}

if (import.meta.main) {
  const ask = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, ''] : [a.slice(0, i), a.slice(i + 1)] })), dir = ask.dir ?? process.env.DATA_DIR ?? join(root, 'data')
  if (Object.entries(ask).some(([k, v]) => !['dir', 'check', 'most', 'on', 'json'].includes(k) || !v) || !existsSync(join(dir, 'journal.jsonl'))) { console.error(existsSync(join(dir, 'journal.jsonl')) ? 'Use: node tools/faults.ts [dir=<folder>] [check=1..8] [most=6] [on=wise,sense] [json=yes]' : `There is no journal in ${dir}.`); process.exit(1) }
  const life = lifeIn(dir), on = ask.on ? new Set(ask.on.split(',')) : undefined, ran = Object.keys(CHECKS).filter(n => !ask.check || n === ask.check), all = ran.flatMap(n => CHECKS[Number(n)]![1](life, on))
  console.log(ask.json ? JSON.stringify(inOrder(all), null, 1) : report(all, Number(ask.most ?? 6), ran))
}
