/** npm run pictures   Makes the pictures of docs/how-it-works.html again: a made-up life without Claude, a server and a hidden browser. Build first. */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { chromium, type Page } from 'playwright-core'
import { hogAt } from '../src/shared/animals.ts'
import { HOUR, hourOf } from '../src/shared/clock.ts'
import { height, type Pt } from '../src/shared/land.ts'
import { replay, type Line, type Moment } from '../src/shared/past.ts'
import { homesOf } from '../src/shared/made.ts'
import type { State } from '../src/shared/state.ts'
import { rainAt } from '../src/shared/seasons.ts'

type Kept = { state: State }
const root = join(import.meta.dirname, '..'), out = join(root, 'docs/pictures'), only = process.argv.slice(2)
const temp = mkdtempSync(join(tmpdir(), 'ai-pictures-')), dir = join(temp, 'life')
const { ANTHROPIC_API_KEY, MIND, BACKUP_DIR, METRICS_PORT, ...env } = process.env // no mind, and nothing of the real world

const made = spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), dir, '20'], { env, stdio: 'inherit' })
if (made.status) process.exit(1)
const probe = createServer().listen(0, '127.0.0.1')
await new Promise(r => probe.once('listening', r))
const port = (probe.address() as AddressInfo).port, other = createServer().listen(0, '127.0.0.1')
await new Promise(r => other.once('listening', r))
const adminPort = (other.address() as AddressInfo).port, url = `http://127.0.0.1:${port}`, own = `http://127.0.0.1:${adminPort}`
await Promise.all([probe, other].map(p => new Promise(r => p.close(r))))
const server = spawn(process.execPath, [join(root, 'src/server/index.ts')], { env: { ...env, DATA_DIR: dir, PORT: String(port), ADMIN_PORT: String(adminPort), HOST: '127.0.0.1' }, stdio: 'inherit' })
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })

// The record says what he did when, so each picture finds its own moment.
const life: Moment<Kept>[] = readdirSync(join(dir, 'past')).filter(f => /^\d+\.jsonl(\.gz)?$/.test(f)).sort().flatMap(f => {
  const b = readFileSync(join(dir, 'past', f)), text = (f.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8')
  return replay(text.split('\n').filter(Boolean).map(l => JSON.parse(l) as Line<Kept>))
})
const light = (t: number) => hourOf(t) > 8 && hourOf(t) < 17
/** The newest moment for which this holds, some seconds later, when he is in the middle of it. */
const when = (ok: (s: State, t: number) => boolean, later = 6000) => { const m = life.findLast(m => m.t < life.at(-1)!.t - HOUR && ok(m.v.state, m.t)); if (!m) throw new Error('This moment is not in the made-up life'); return m.t + later }
const does = (kind: string, day = true) => when((s, t) => s.activity.kind === kind && (!day || light(t)))
const stateAt = (t: number) => life.findLast(m => m.t <= t)!.v.state
const from = (x: number, z: number, [dx, dy, dz]: [number, number, number], up = 0.2) => [x + dx, height(x + dx, z + dz) + dy, z + dz, x, height(x, z) + up, z].map(n => n.toFixed(2)).join(',')

type Shot = { at?: number; cam?: string; bare?: boolean; admin?: string; part?: string; key?: string; click?: string }
const noon = when((_, t) => Math.abs(hourOf(t) - 12) < 0.5, 0), night = when((_, t) => hourOf(t) > 22.5, 0)
const hog = when((s, t) => { const g = hogAt(s.wild.hog, t, s.built); return g.does === 'walk' && t > s.wild.hog.start && hourOf(t) < 21 }, 1000)
const at = hogAt(stateAt(hog).wild.hog, hog, stateAt(hog).built)
const homeIn = (s: State, kind: 'shelter' | 'house') => homesOf(s.built).find(h => h.kind === kind)!
const first = life.find(m => homeIn(m.v.state, 'shelter')?.parts.every(p => p.left <= 0) && m.v.state.fires.some(f => f.until > m.t) && hourOf(m.t) > 17 && hourOf(m.t) < 20.5 && !rainAt(m.t, m.v.state))!
const last = when((s, t) => light(t) && !rainAt(t, s) && !!homeIn(s, 'house'), 0)
/** From the front, a little to one side. */
const front = (h: { x: number; z: number; turn: number }, far: number, up: number, side = 0.5) => from(h.x, h.z, [Math.sin(h.turn + side) * far, up, Math.cos(h.turn + side) * far], 0.7)
const shots: Record<string, Shot> = {
  land: { at: noon, cam: '4,40,56,0,0,-12', bare: true },
  time: { at: night, cam: '4,3.2,13,-3,2.4,-6', bare: true },
  animals: { at: hog, cam: from(at.x, at.z, [-1.1, 0.75, 1]), bare: true },
  needs: { at: noon, part: '#needs' },
  acts: { at: does('gather'), bare: true },
  making: { at: does('work'), bare: true },
  survival: { at: first.t + 3000, cam: front(homeIn(first.v.state, 'shelter'), 4.6, 1.5), bare: true },
  home: { at: last, cam: front(homeIn(stateAt(last), 'house'), 7.5, 2.4), bare: true },
  night: { at: does('sleep', false), bare: true },
  people: { click: '#letter' },
  window: { at: undefined }, admin: { admin: 'now' }, past: { at: noon }, map: { key: 'm' },
}

mkdirSync(out, { recursive: true })
const save = (name: string, b: Buffer) => { writeFileSync(join(out, `${name}.jpg`), b); console.log(`${name}.jpg ${(b.length / 1024).toFixed(0)} kB`) }
async function take(page: Page, name: string, s: Shot) {
  const q = new URLSearchParams({ ...(s.cam && { cam: s.cam }), n: name })
  await page.goto(`${s.admin ? own : url}/?${q}${s.at ? `#at-${Math.round(s.at)}` : ''}`)
  await page.waitForFunction(past => document.body.classList.contains('here') && (!past || document.body.classList.contains('past')), !!s.at, { timeout: 90_000 })
  if (s.bare) await page.addStyleTag({ content: 'body > *:not(#world) { visibility: hidden !important } .past::after { display: none !important }' })
  if (s.admin) {
    await page.click('#admin')
    await page.click(`button[data-page="${s.admin}"]`)
  }
  await page.waitForTimeout(3500) // the camera reaches him, and the picture gets sharp
  if (s.click) { await page.click(s.click); await page.waitForTimeout(500) }
  if (s.key) { await page.keyboard.press(s.key); await page.waitForTimeout(1200) }
  save(name, await (s.part ? page.locator(s.part).first() : page).screenshot({ type: 'jpeg', quality: 80 }))
}
/** The same picture that his mind would get. */
async function eyes() {
  const page = await browser.newPage({ viewport: { width: 560, height: 420 } }), t = does('drink')
  await page.goto(`${url}/?eyes`)
  await page.waitForFunction(() => 'see' in window, undefined, { timeout: 30_000 })
  const data = await page.evaluate(v => (window as unknown as { see(v: unknown): string }).see(v), { now: t, name: 'Kåre', cost: null, page: null, state: stateAt(t) })
  save('eyes', Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'))
}

let failed = 0
try {
  for (let i = 0; !(await fetch(`${url}/healthz`).then(r => r.ok, () => false)); i++) { if (i > 50) throw new Error('The server did not start'); await new Promise(r => setTimeout(r, 200)) }
  const todo = Object.entries(shots).filter(([n]) => !only.length || only.includes(n))
  const work = async () => {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
    for (let s; (s = todo.shift()); ) await take(page, ...s).catch(e => { failed++; console.error(`${s![0]}: ${(e as Error).message}`) })
  }
  await Promise.all([work(), work(), ...(!only.length || only.includes('eyes') ? [eyes().catch(e => { failed++; console.error(`eyes: ${(e as Error).message}`) })] : [])])
} finally {
  await browser.close()
  server.kill()
  await new Promise(r => (server.exitCode === null ? server.once('exit', r) : r(0)))
  rmSync(temp, { recursive: true, force: true }) // only the folder that was made above
}
process.exit(failed ? 1 : 0)
