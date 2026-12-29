import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompress, constants, deflateRawSync, gunzipSync, gzipSync } from 'node:zlib'
import { freshHabits } from '../shared/habits.ts'
import type { View } from '../shared/state.ts'
import { visible } from '../shared/visible.ts'
import { placeOf } from '../shared/work.ts'
import { closedBeasts } from '../shared/beasts.ts'
import { named, older } from './grown.ts'
import { cleanName, LONGEST_NAME } from './speech.ts'
import { Turns, type Most, type WhoIs } from './visitors.ts'
import type { World } from './world.ts'

const FILES: Record<string, [string, string]> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/main.js': ['main.js', 'text/javascript; charset=utf-8'],
  '/raccoon.bin': ['raccoon.bin', 'application/octet-stream'],
  '/garden.bin': ['garden.bin', 'application/octet-stream'],
}

/** The parts of the built page that are not there. Without them no window opens. */
export const missing = (dist: string) => [...Object.values(FILES).map(([f]) => f), 'admin.html', 'admin.js', 'garden'].filter(f => !existsSync(join(dist, f)))

/** What anybody at a window may know. What he feels and thinks inside is only for the admin page, with one exception that the owner chose: the rules that he made of his days and his skills in words, in next.wise. Of the diary, a window gets only what he wrote, and of the events only what one beside him could see. */
export const outside = (v: View): View => named({ ...v, ...(v.next?.stirs && { next: { ...v.next, stirs: { why: [] } } }), state: { ...v.state, ...(v.state.whole !== undefined && { whole: undefined }), feeling: null, unheard: [], events: v.state.events.flatMap(e => { const text = visible(e.text); return text ? [{ ...e, text }] : [] }), heaps: v.state.heaps.map(h => { const { for: _, since: __, ...rest } = h; return h.for === undefined ? h : rest }), known: {}, skills: {}, news: [], recipes: [], ways: [], used: {}, seen: { ...v.state.seen, news: [] }, habits: freshHabits(), back: v.state.back.map(b => ({ at: b.at, of: '' })), glow: 0, waits: v.state.waits && { ...v.state.waits, why: 'off' }, diary: v.state.diary.filter(e => e.wrote === true).slice(-1), wild: closed(v.state.wild), hand: undefined, burns: v.state.burns?.map(b => ({ ...b, deed: 0 })), hid: v.state.hid?.map((h, i) => ({ ...h, id: `${i}`, pieces: [], deed: 0 })) } })
/** Letters are for him. A window sees how many wait, and what he wrote back. */
const closed = (w: View['state']['wild']): View['state']['wild'] => ({ ...w, hog: { ...w.hog, trust: 0, gained: 0 }, mail: w.mail.map(l => ({ at: l.at, from: '', text: '' })), read: {}, news: [], told: {}, noticed: [], gone: [], beasts: closedBeasts(w) })

/** The names under which people may open the window: this computer, the address in HOST when it is a certain one, and WINDOW_HOSTS. */
export const namesOf = (more = '', host = '') => [...new Set(['127.0.0.1', 'localhost', '[::1]', ['0.0.0.0', '::'].includes(host) ? '' : host.includes(':') ? `[${host}]` : host, ...more.split(',')].map(n => n.trim().toLowerCase()).filter(Boolean))]
const nameIn = (req: IncomingMessage) => (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase()

/** The address at which this computer itself reaches the window. */
export const own = (host: string, port: number | string) => `http://${['0.0.0.0', '::', ''].includes(host) ? '127.0.0.1' : host.includes(':') ? `[${host}]` : host}:${port}`

const STUCK = 2e6 // bytes that wait, packed or not. A phone that went away takes nothing, and its news must not pile up here
/**
 * The news are packed. Each window reads one gzip stream that never ends: BEGIN once, and then pieces. A piece ends on a whole byte and looks back at nothing before it,
 * so it is made once for all windows, a new window can begin with any piece, and what came of it can be read at once. Whole gzip files one after the other would not do: Chrome and Safari read only the first.
 */
const BEGIN = Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]), piece = (text: string) => deflateRawSync(text, { finishFlush: constants.Z_SYNC_FLUSH })
/** Can this browser read that packed form? */
const takes = (req: IncomingMessage, form: 'gzip' | 'br') => String(req.headers['accept-encoding'] ?? '').split(',').some(e => { const [name, q] = e.toLowerCase().split(';'); return name!.trim() === form && !/^\s*q=0(\.0*)?\s*$/.test(q ?? '') })
const ALIVE = 'event: alive\ndata: 1\n\n', ALIVE_PACKED = piece(ALIVE)
const LONGEST = 300, LETTER = 1000
// One address, and all together. A word costs a thought, and he keeps it, so nobody may fill his days or his memory.
const WORDS: Most = { gap: 1500, ten: 60, day: 500, all: 1000 }, LETTERS: Most = { gap: 60_000, ten: 2, day: 5, all: 20 }
const WINDOWS = 200, WINDOWS_EACH = 20
const CONNECTIONS = 500 // each one takes a file, and without files his life cannot be saved
const EACH = 100 // connections, and requests that are not answered yet, of one address. A page asks for about 45 files at once
// Who begins a request and does not end it, or takes nothing of the answer, must not keep a place. The news go on: they send something every 25 seconds.
const SLOW = { headersTimeout: 15_000, requestTimeout: 15_000, connectionsCheckingInterval: 5000 }, SILENT = 60_000
const plain = (text: string) => text.replace(/[\p{C}\s]+/gu, ' ').trim()
/** Reads a short message, also for the acts of the page behind the scenes. Throws the status code of the answer when something is wrong with it. */
export async function message(req: IncomingMessage, hosts: string[], longest = LONGEST, most = 2000): Promise<{ text: string; name: string }> {
  // Only our own page may send: not another web page, and not a page that gave its own name to this address.
  const host = req.headers.host ?? '', name = nameIn(req)
  let origin = ''
  try { origin = new URL(req.headers.origin ?? '').host } catch { /* no origin */ }
  if (!hosts.includes(name) || origin !== host) throw 403
  if (req.headers['content-type'] !== 'application/json') throw 415
  let body = ''
  for await (const part of req.setEncoding('utf8')) if ((body += part).length > most) throw 413
  let sent: { text?: unknown; name?: unknown } | null
  try { sent = JSON.parse(body) as typeof sent } catch { throw 400 }
  let text = sent?.text
  const who = sent?.name ?? ''
  if (typeof text !== 'string' || typeof who !== 'string') throw 400
  text = plain(text)
  if (!text) throw 400
  const called = cleanName(who)
  if ((text as string).length > longest || called.length > LONGEST_NAME) throw 413
  return { text: text as string, name: called }
}

export const failed = (res: ServerResponse) => (e: unknown) => {
  if (typeof e !== 'number') console.error('A message failed:', e instanceof Error ? e.message : e)
  if (!res.destroyed) res.writeHead(typeof e === 'number' ? e : 500, { Connection: 'close' }).end()
}

/**
 * The window into the world. It can do two things in the world: say a short message, and put a letter in the mailbox.
 * behind: the page behind the scenes. Only the second server, "admin", has it, and that one listens only on this computer. The first one is for everybody and does not know it,
 * because a proxy in front of it can make a visitor look like this computer.
 * both: the owner wants it in the window too (ADMIN_IN_WINDOW), and then everybody who can open the window has it.
 */
export function openWindow(world: World, view: () => View, eyes: () => Buffer | undefined, dist: string, hosts = ['127.0.0.1', 'localhost'], behind?: (req: IncomingMessage, res: ServerResponse, who?: string) => boolean, past?: (req: IncomingMessage, res: ServerResponse, who: string) => boolean, whoIs: WhoIs = req => req.socket.remoteAddress ?? '', both = false): Server & { windows: () => number; admin: Server } {
  const textures = readdirSync(join(dist, 'garden')).map(f => [`/garden/${f}`, [`garden/${f}`, 'image/webp']] as const)
  const more = ([['progress.js', 'text/javascript; charset=utf-8'], ['wrapped.js', 'text/javascript; charset=utf-8'], ['icon.svg', 'image/svg+xml']] as const).filter(([f]) => existsSync(join(dist, f))).map(([f, type]) => [`/${f}`, [f, type]] as const)
  // The bodies of the animals. The page asks for one only when such an animal is near, so a build without them still opens.
  const animals = !existsSync(join(dist, 'animals')) ? [] : readdirSync(join(dist, 'animals')).map(f => [`/animals/${f}`, [`animals/${f}`, f.endsWith('.bin') ? 'application/octet-stream' : 'text/plain; charset=utf-8']] as const)
  const files = new Map([...Object.entries(FILES), ...more, ...textures, ...animals].map(([url, [file, type]]) => {
    const raw = readFileSync(join(dist, file)), body = gzipSync(raw)
    return [url, { type, body, size: raw.length, tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"` }]
  }))
  // Which page this is. An open page sees from it that the program is a new one.
  const build = createHash('sha256').update([...files].map(([url, f]) => url + f.tag).join()).update(existsSync(join(dist, 'admin.js')) ? readFileSync(join(dist, 'admin.js')) : '').digest('base64url').slice(0, 12)
  { // the page says which one it is, so it is right also when the program was a new one before its first news came
    const page = files.get('/')!, raw = Buffer.from(String(readFileSync(join(dist, FILES['/']![0]))).replace('<html ', `<html data-build="${build}" `)), body = gzipSync(raw)
    files.set('/', { ...page, body, size: raw.length, tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"` })
  }
  /** The page and its code in a form that is a sixth smaller, for a browser that can read it. That takes some seconds, so it is made beside the world, and until then all get the other form. */
  const small = new Map<string, Buffer>()
  for (const [url, f] of files) if (f.type.startsWith('text/')) brotliCompress(gunzipSync(f.body), (e, body) => { if (!e) small.set(url, body) })
  const busy = new Map<string, number>(), count = (who: string, by: number) => { const n = (busy.get(who) ?? 0) + by; if (n > 0) busy.set(who, n); else busy.delete(who); return n } // how many places each address has
  const windows = new Map<ServerResponse, string>(), words = new Turns(WORDS), letters = new Turns(LETTERS)
  const late = (res: ServerResponse, ms: number) => void res.writeHead(429, { 'Retry-After': Math.ceil(ms / 1000) }).end()
  const old = new Set<ServerResponse>() // pages from before the new kinds
  const packs = new Set<ServerResponse>() // they read packed news
  /** The ground is large and does not often change, so each window gets it when it opens, and then only when it is another one than the one that this window has. */
  const has = new Map<ServerResponse, View['ground']>()
  const same = (a: NonNullable<View['ground']>, b: View['ground']) => a === b || (!!b && a.today === b.today && Object.keys(a.areas).length === Object.keys(b.areas).length && Object.entries(a.areas).every(([k, o]) => b.areas[k] === o) && JSON.stringify(a.pools) === JSON.stringify(b.pools))
  const all = (v: View, was: boolean) => `data: ${JSON.stringify({ ...(was ? older(v) : v), words: { waiting: world.state.unheard.map(u => u.at), reached: world.reached }, build, place: placeOf(world.state) })}\n\n`
  world.on('change', () => {
    if (!windows.size) return
    const v = outside(view()), { ground: g, ...rest } = v, made = new Map<string, string | Buffer>(), known = new Map<View['ground'], boolean>()
    for (const w of windows.keys()) {
      if (w.writableLength > STUCK) { w.destroy(); continue }
      const had = has.get(w), was = old.has(w)
      if (g && !known.has(had)) known.set(had, same(g, had))
      const less = !!g && known.get(had)!, key = `${less} ${was}`, small = `${key} packed`
      if (!made.has(key)) made.set(key, all(less ? rest as View : v, was))
      if (packs.has(w) && !made.has(small)) made.set(small, piece(made.get(key) as string))
      has.set(w, g); w.write(made.get(packs.has(w) ? small : key)!)
    }
  })
  setInterval(() => { for (const w of windows.keys()) w.write(packs.has(w) ? ALIVE_PACKED : ALIVE) }, 25000).unref()

  // One strange request must never stop his world.
  const open = (own: boolean) => createServer(SLOW, (req, res) => {
    try { answer(req, res, own) } catch (e) {
      console.error('A request failed:', e instanceof Error ? e.message : e)
      if (!res.headersSent) res.writeHead(500, { Connection: 'close' })
      res.end()
    }
  })
  const garden = open(false)
  garden.maxConnections = CONNECTIONS
  garden.timeout = SILENT
  garden.on('connection', socket => {
    const at = socket.remoteAddress ?? ''
    if (whoIs.proxy?.(at)) return // it brings many visitors. Their requests are counted, and not its connections
    const line = `line ${at}`
    if (count(line, 1) > EACH) socket.destroy()
    socket.once('close', () => count(line, -1))
  })
  return Object.assign(garden, { windows: () => windows.size, admin: open(true) })

  function answer(req: IncomingMessage, res: ServerResponse, own: boolean) {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
    const who = own ? 'this computer' : whoIs(req) // the owner has turns of his own, also when a proxy makes all visitors look local
    if (!own) {
      res.once('close', () => count(who, -1))
      if (count(who, 1) > EACH) return void res.writeHead(503, { 'Retry-After': '60', Connection: 'close' }).end()
    }
    if (req.method === 'POST' && req.url === '/say') {
      return void message(req, hosts).then(({ text, name }) => {
        if (world.state.died) return void res.writeHead(410).end() // nobody hears it
        const wait = words.wait(who)
        if (wait > 0) return late(res, wait)
        const at = world.hear(text, name)
        if (!at) return void res.writeHead(409).end() // too many words wait for him
        words.took(who)
        res.writeHead(204, { 'X-At': at }).end() // so the page knows its own words again
      }).catch(failed(res))
    }
    if (req.method === 'POST' && req.url === '/letter') {
      return void message(req, hosts, LETTER, 8000).then(({ text, name }) => {
        if (world.state.died) return void res.writeHead(410).end()
        const wait = letters.wait(who)
        if (wait > 0) return late(res, wait)
        if (!world.wild.post(text, name)) return void res.writeHead(409).end() // the mailbox is full
        letters.took(who)
        res.writeHead(204).end()
      }).catch(failed(res))
    }
    if ((own || both) && req.method === 'POST' && behind?.(req, res)) return // without the page behind the scenes the window has no such act, whoever asks
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    if ((own || both) && behind?.(req, res, who)) return
    const path = (req.url ?? '/').split('?')[0]!, file = files.get(path)
    // Another web page can give its own name to this address, and would read all as if it were ours.
    if (path !== '/healthz' && !hosts.includes(nameIn(req))) return void res.writeHead(421, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(`The window does not open under the name "${nameIn(req).slice(0, 100)}". If it is right, the owner puts it into the setting WINDOW_HOSTS and starts the program again. An address like 192.168.1.20 goes there too.\n`)
    if (past?.(req, res, who)) return
    if (file) {
      const less = takes(req, 'br') ? small.get(path) : undefined, other = file.tag.replace(/"$/, '-br"')
      const head = { ETag: less ? other : file.tag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' } // the browser asks each time, but downloads only what is new
      const had = req.headers['if-none-match']
      if (had === file.tag || had === other) return void res.writeHead(304, { ...head, ETag: had }).end() // the same file in one of the two forms
      return void res.writeHead(200, { ...head, 'Content-Type': file.type, 'Content-Encoding': less ? 'br' : 'gzip', 'X-Size': file.size }).end(less ?? file.body)
    }
    if (path === '/healthz') return void res.end('ok')
    if (path === '/page') { // only what he leaves open on the table
      const p = world.making.pages.open
      return void res.writeHead(p ? 200 : 404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(p ? JSON.stringify({ title: p.title, text: p.text, at: p.changed, hand: p.hand }) : undefined)
    }
    if (path === '/eyes.jpg') {
      const picture = eyes()
      return void (picture ? res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }).end(picture) : res.writeHead(204).end())
    }
    if (path === '/news' && req.method === 'GET') {
      if (windows.size >= WINDOWS || [...windows.values()].filter(w => w === who).length >= WINDOWS_EACH) return void res.writeHead(503, { 'Retry-After': '60' }).end()
      const small = takes(req, 'gzip')
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', ...(small && { 'Content-Encoding': 'gzip' }) }) // a proxy that packs the news again would hold them back
      windows.set(res, who); if (small) packs.add(res)
      const was = !/[?&]kinds\b/.test(req.url ?? ''); if (was) old.add(res)
      world.watch(true)
      const v = outside(view())
      has.set(res, v.ground); res.write(small ? Buffer.concat([BEGIN, piece(all(v, was))]) : all(v, was))
      return void res.on('close', () => { windows.delete(res); packs.delete(res); old.delete(res); has.delete(res); world.watch(windows.size > 0) })
    }
    res.writeHead(404).end()
  }
}
