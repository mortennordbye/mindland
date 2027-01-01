import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { clockTime, DAY, dayNumber, dayOf, HOUR, hourOf } from '../shared/clock.ts'
import { sits } from '../shared/gestures.ts'
import { inWords, strengthOf } from '../shared/habits.ts'
import { list, some } from '../shared/craft.ts'
import { indexAt, OFF } from '../shared/past.ts'
import { failing, type Failing } from '../shared/failing.ts'
import { feelingOf, live, needs, type Drawing, type State, type View } from '../shared/state.ts'
import type { Ask, Hand } from './hand.ts'
import type { Journal, Step } from './journal.ts'
import type { Memory, Moment } from './memory.ts'
import type { Night } from './night.ts'
import type { Mind } from './mind.ts'
import { ALL_TOOLS } from './mind-tools.ts'
import type { Past } from './past.ts'
import { onMind } from './onmind.ts'
import { failed, message } from './window.ts'
import type { World } from './world.ts'
import { ownOf } from './wrapped.ts'

export type AdminParts = { world: World; view: () => View; journal: Journal; memory: Memory; mind: () => Mind | undefined; dir: string; dist: string; past?: Past; angel?: Angel; hand?: () => Hand | undefined; names?: string[] } // names: the window has it too, for everybody who can open the window under one of these names
/** What only the owner can do, by hand. Each one throws in plain words when it cannot be done now. */
export type Angel = { heal(): void; back(): void; wake(): void; fast(): void; normal(): void; give(what: string): void; evening?(): 'can' | 'asked' | undefined } // evening: what the owner can still want for this night, or wants, while he is awake
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']), NAMES = ['127.0.0.1', 'localhost']
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))
const NIGHTS = 10, SORTED = 3 * DAY, FAR = 40 * DAY // SORTED: after so long, each moment of a day has had its night. FAR: so far one question for nights goes back
const PAGE = 60, DAYS = 30, STUCK = 2e7 // a page that takes nothing any more is closed
const FAILING_KEEPS = HOUR // so long what goes wrong is not counted again: 20 minutes outside
const OPEN = 60, OPEN_EACH = 20 // pages that get the news, in all and from one address
/** Our own page, or somebody who opens the address by hand. Another page of the same domain is a strange one too. */
function ours(req: IncomingMessage): boolean {
  const site = req.headers['sec-fetch-site'], { origin, host } = req.headers
  if (site && site !== 'same-origin' && site !== 'none') return false
  if (origin === undefined) return true
  try { return new URL(origin).host === host } catch { return false }
}

/** The page behind the scenes. It shows, and it has the acts of the guardian angel and those of the hand. It answers only for our own page, and only on its own port on this computer, if the owner did not open it for the window (names). */
export function admin(o: AdminParts): (req: IncomingMessage, res: ServerResponse, who?: string) => boolean {
  const { world, journal, memory } = o, files: Record<string, [string, Buffer]> = {
    '/admin/panel': ['text/html; charset=utf-8', gzipSync(readFileSync(join(o.dist, 'admin.html')))],
    '/admin.js': ['text/javascript; charset=utf-8', gzipSync(readFileSync(join(o.dist, 'admin.js')))],
  }
  const when = (at: number) => ({ day: dayNumber(world.state.born, at), clock: clockTime(at) })
  const short = (s: Step) => ({ ...s, ...when(s.at) })
  /** at: a moment of the past. Without it, now. */
  const now = (at?: number) => {
    const then = at === undefined ? undefined : o.past?.at(at)
    if (at !== undefined && !then) return null
    const v: View = then ? { ...then.v, now: at!, cost: null } : o.view(), s = live(v.state, Math.min(v.now, then ? then.t + OFF : Infinity)), selves = memory.selves.filter(m => m.at <= v.now)
    return { ...v, state: { ...s, events: s.events.slice(-30), diary: s.diary.slice(-1), drawings: s.drawings.slice(-1) }, ...when(v.now), needs: needs(s, v.now), feeling: feelingOf(s, v.now), self: selves.at(-1)?.text ?? '', selves: selves.length, named: !!v.state.name, sitting: sits(s, v.now), ...(!then && o.angel?.evening?.() && { evening: o.angel.evening() }) }
  }
  const remembered = (list: readonly (typeof memory.moments)[number][]) => list.map(m => ({ ...m, ...when(m.at), now: memory.strength(m, world.now()) }))
  // As it was then: what came later is left out, and what is only counted now is not told as if it was so then.
  // What the next nights changed or let go is in the log as it was before.
  const rememberedAt = (at: number) => {
    const was = new Map<number, Moment>(), made = new Set<string>()
    for (const s of journal.back(journal.after(at + SORTED))) {
      if (s.at <= at) break
      for (const l of s.night?.lines ?? []) { if (l.into) made.add(l.into); if (l.at <= at) was.set(l.id, { ...l, back: 0, last: l.at, held: true }) } // the oldest one comes last, and counts
    }
    const all = [...memory.moments.filter(m => m.at <= at && !was.has(m.id) && !made.has(m.text)), ...was.values()].sort((a, b) => a.at - b.at)
    return all.map(m => { const { pale, ...o } = m.last <= at ? m : { ...m, back: 0, last: m.at }; return { ...o, ...(pale && pale <= at && { pale }), ...when(o.at) } }).map(o => ({ ...o, now: o.held ? o.strength : memory.strength(o, at) }))
  }
  /** His nights, the newest first, each with its dream. */
  const nights = (before: number, at = Infinity) => {
    const out: (Night & { id: number; night: number; slept: number; dream: string })[] = []
    let from: number | undefined
    for (const s of journal.back(Math.min(before, at === Infinity ? before : journal.after(at)))) {
      if (s.at < (from ??= s.at) - FAR) break
      if (s.kind === 'dream' && out.length) { const n = out.at(-1)!; if (s.at >= n.start - HOUR && s.at <= n.end) n.dream ||= s.text ?? ''; else if (out.length >= NIGHTS) break }
      if (!s.night) continue
      if (out.length >= NIGHTS) break
      out.push({ ...s.night, id: s.id, night: dayNumber(world.state.born, s.night.start - (hourOf(s.night.start) < 12 && s.night.how !== 'nap' ? DAY / 2 : 0)), slept: (s.night.end - s.night.start) / HOUR, dream: '' })
    }
    return out
  }
  /** Some of his days, the newest first. All days with all drawings would be many megabytes. */
  const days = (before: number, at?: number) => {
    const out = new Map<number, { day: number; usd: number; thoughts: number; mood: number | null; diary: { clock: string; text: string }[]; drawings: Drawing[]; dream: string }>()
    const get = (at: number) => { const n = dayNumber(world.state.born, at); let d = out.get(n); if (!d) out.set(n, d = { day: n, usd: 0, thoughts: 0, mood: null, diary: [], drawings: [], dream: '' }); return d }
    const first = dayOf(world.state.born)
    for (const [n, s] of journal.days(at)) out.set(n - first + 1, { day: n - first + 1, usd: s.usd, thoughts: s.thoughts, mood: s.steps ? Math.round(s.mood / s.steps) : null, diary: [], drawings: [], dream: s.dream })
    for (const e of world.diary) if (e.at <= (at ?? Infinity)) get(e.at).diary.push({ clock: clockTime(e.at), text: e.text })
    let all = ''
    try { all = readFileSync(join(o.dir, 'drawings.jsonl'), 'utf8') } catch { /* no drawing yet */ }
    for (const l of all.split('\n')) if (l) { let d: Drawing; try { d = JSON.parse(l) as Drawing } catch { continue /* a line cut by a crash */ } if (d.at <= (at ?? Infinity)) get(d.at).drawings.push(d) }
    return [...out.values()].filter(d => d.day < before).sort((a, b) => b.day - a.day).slice(0, DAYS)
  }
  /** The whole request of one thought: all steps since the conversation began. */
  const raw = (id: number) => {
    const s = journal.get(id)
    if (s?.usd === undefined) return null
    let from = [s]
    if (s.kind === 'thought') { from = []; for (const j of journal.back(id + 1)) if (j.kind === 'thought') { from.unshift(j); if (j.first || from.length > 300) break } }
    const messages = journal.raw(from).flatMap(r => [{ from: 'world', content: r.sent }, { from: 'him', content: r.answer }])
    return { system: o.mind()?.system ?? '', tools: s.kind === 'thought' ? ALL_TOOLS : [], messages, model: s.model, tokens: s.tokens, usd: s.usd }
  }

  let wrong: { at: number; list: Failing[] } | undefined
  /** What goes wrong in his life. Counted only when the page asks, and kept for some time. It is only here: it never reaches him, the metrics or the window. */
  const whatFails = () => {
    const t = world.now(), { needs, drives } = world.grown
    if (!wrong || t - wrong.at >= FAILING_KEEPS || t < wrong.at) wrong = { at: t, list: failing(journal.steps, { state: live(world.state, t), needs: needs?.all, wishes: memory.wishes.all, step: drives?.file.step }, t) }
    return { ...when(wrong.at), list: wrong.list.map(f => ({ ...f, since: when(f.since), last: when(f.last) })) }
  }

  let day: { d: number; got: number; used: number; list: ReturnType<Past['lines']> } | undefined
  /** The state at a moment of the past, for the box under the clock. While the past plays, the window asks more than once in a second, so the day is read once and kept until nobody has asked for a minute. */
  const stateAt = (at: number): State | undefined => {
    const d = dayOf(at), t = performance.now(), end = day?.list.at(-1)?.t ?? 0
    if (o.past && (day?.d !== d || (at > end && t - day.got > 5000))) day = { d, got: t, used: t, list: o.past.lines(d) } // the day of today still grows
    if (!day) return
    day.used = t
    return day.list[indexAt(day.list, at)]?.v.state
  }

  const open = new Map<ServerResponse, string>()
  const send = (res: ServerResponse, name: string, data: unknown) => (res.writableLength > STUCK ? res.destroy() : res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`))
  world.on('change', () => { if (open.size) { const n = now(); for (const r of open.keys()) send(r, 'now', n) } })
  journal.on('step', (s: Step) => { for (const r of open.keys()) send(r, 'step', short(s)) })
  setInterval(() => { if (day && performance.now() - day.used > 60_000) day = undefined; for (const r of open.keys()) r.write('event: alive\ndata: 1\n\n') }, 25_000).unref()

  return (req, res, who = '') => {
    const [path = '/', query] = (req.url ?? '/').split('?'), ask = new URLSearchParams(query)
    if (path !== '/admin' && path !== '/admin.js' && !path.startsWith('/admin/')) return false
    if (!ours(req)) return void res.writeHead(404).end(), true
    const name = (req.headers.host ?? '').replace(/:\d+$/, ''), site = req.headers['sec-fetch-site']
    // Its port is only on this computer. If somebody puts a proxy in front of it all the same, most of them say so, and then nobody gets in.
    const away = !LOCAL.has(req.socket.remoteAddress ?? '') || !!req.headers['x-forwarded-for'] || !!req.headers.forwarded
    if ((!o.names && away) || !(o.names ?? NAMES).includes(name) || site === 'cross-site') return void res.writeHead(404).end(), true
    res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'POST' && path === '/admin/hand') {
      void message(req, o.names ?? NAMES, 1500, 4000).then(({ text }) => {
        const hand = o.hand?.(), say = (code: number, data: unknown) => void res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
        let act: Ask | null
        try { act = JSON.parse(text) as Ask | null } catch { throw 400 }
        if (!act || typeof act !== 'object' || typeof act.act !== 'string' || [act.of, act.what, act.words].some(o => o !== undefined && typeof o !== 'string') || [act.x, act.z, act.n].some(o => o !== undefined && o !== null && !Number.isFinite(o))) throw 400
        if (!hand) throw 404
        try { say(200, hand.act(act)) } catch (e) { say(409, { no: messageOf(e) }) }
      }).catch(failed(res))
      return true
    }
    if (req.method === 'POST') {
      const act = path === '/admin/heal' ? o.angel?.heal : path === '/admin/back' ? o.angel?.back : path === '/admin/wake' ? o.angel?.wake : path === '/admin/fast' ? o.angel?.fast : path === '/admin/normal' ? o.angel?.normal : path === '/admin/give' ? o.angel?.give : undefined
      if (!act) return void res.writeHead(405, { Allow: 'GET, HEAD' }).end(), true
      void message(req, o.names ?? NAMES).then(({ text }) => {
        try { act(text) } catch (e) { console.error('The angel could not help:', messageOf(e)); return void res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' }).end(messageOf(e)) }
        res.writeHead(204).end()
      }).catch(failed(res))
      return true
    }
    if (path === '/admin') return void res.writeHead(302, { Location: '/?admin' }).end(), true
    const file = files[path]
    if (file) return void res.writeHead(200, { 'Content-Type': file[0], 'Content-Encoding': 'gzip' }).end(file[1]), true
    const json = (data: unknown) => { res.writeHead(data === null ? 404 : 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data)); return true }
    const at = ask.has('at') ? Number(ask.get('at')) : undefined, till = at ?? Infinity
    if (at !== undefined && !(at > 0 && at < 1e14)) return void res.writeHead(400).end(), true
    const steps = () => { const before = Number(ask.get('before')) || Infinity; return journal.page(at === undefined ? before : Math.min(before, journal.after(at)), PAGE).map(short) }
    if (path === '/admin/now') return json(now())
    if (path === '/admin/hand') { const then = at === undefined ? undefined : o.past?.at(at)?.v.state; return json(at !== undefined && !then ? null : o.hand?.()?.show(ask.get('of') ?? undefined, then, at) ?? null) }
    if (path === '/admin/steps') return json(steps())
    if (path === '/admin/mind') { // the box under the clock
      const { needs, ties } = world.grown, state = at === undefined ? world.state : stateAt(at)
      return json({ mind: onMind(journal, memory.wishes, world.state.born, at, state && { state, now: at ?? world.now(), ...(at === undefined && world.busy && { row: journal.began }), job: at === undefined ? o.mind()?.job : undefined, ...(needs && { needs, ties, habits: world.habits, wonders: world.grown.by('interest', p => p.asks), ...(at === undefined && { between: world.grown.by('between', p => p.forOwner()), place: world.grown.by('order', p => p.forOwner()) }) }) }) })
    }
    if (path === '/admin/then') return json(at === undefined ? null : now(at))
    if (path.startsWith('/admin/past/') && o.past) return o.past.answer(path.slice(12), ask, res, true, () => memory.dreams.map(d => ({ at: d.at, kind: 'dream' as const, text: d.text })), '', (from, to) => ownOf(journal.back(journal.after(to)), memory.dreams, from, to)), true
    if (path === '/admin/raw') return json(raw(Number(ask.get('id'))))
    if (path === '/admin/days') return json(days(Number(ask.get('before')) || Infinity, at))
    if (path === '/admin/memory') return json({ moments: at === undefined ? remembered(memory.moments) : rememberedAt(at), selves: memory.selves.filter(s => s.at <= till).map(s => ({ ...s, ...when(s.at) })), dreams: memory.dreams.filter(s => s.at <= till).map(s => ({ ...s, ...when(s.at) })) })
    if (path === '/admin/nights') return json(nights(Number(ask.get('before')) || Infinity, at))
    if (path === '/admin/tastes') return json(at !== undefined ? [] /* only how it is now is kept */ : memory.tastes.all.filter(t => t.told || (t.n > 2 && Math.abs(t.v) > 0.15)).sort((a, b) => Math.abs(b.told) - Math.abs(a.told) || Math.abs(b.v) - Math.abs(a.v)).slice(0, 24).map(t => ({ ...t, from: t.from.map(f => ({ ...f, ...when(f.at) })) })))
    if (path === '/admin/habits') { const now = at ?? world.now(), all = (at === undefined ? world.state : o.past?.at(at)?.v.state)?.habits?.all ?? []; return json([...all].filter(h => strengthOf(h, now) > 0.2).sort((a, b) => strengthOf(b, now) - strengthOf(a, now)).slice(0, 24).map(h => inWords(h, now))) }
    if (path === '/admin/wishes') return json(memory.wishes.all.filter(w => w.at <= till).map(w => (at !== undefined && w.ended && w.ended > at ? { ...w, is: 'open' as const, ended: null } : w)).reverse().map(w => ({ ...w, ...when(w.at), end: w.ended && when(w.ended), back: w.due && when(w.due) })))
    if (path === '/admin/failing') return json(at === undefined ? whatFails() : null) // only how it is now is counted
    if (path === '/admin/inventions') return json(world.making.tries.own.list.all.filter(o => o.at <= till).map(o => ({ ...o, parts: list(Object.entries(o.of).map(([k, n]) => some(n, k))), later: o.last > till, first: when(o.at), ended: when(o.last) })))
    if (path === '/admin/people') return json(memory.people.all.filter(p => p.first <= till).map(p => ({ ...p, kept: p.kept.filter(k => k.at <= till), later: p.last > till })).sort((a, b) => b.last - a.last).map(p => ({ ...p, met: when(p.first), seen: when(p.last) })))
    if (path === '/admin/news' && req.method === 'GET') {
      if (open.size >= OPEN || [...open.values()].filter(w => w === who).length >= OPEN_EACH) return void res.writeHead(503, { 'Retry-After': '60' }).end(), true
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      send(res, 'now', now())
      open.set(res, who)
      res.on('close', () => open.delete(res))
      return true
    }
    return json(null)
  }
}
