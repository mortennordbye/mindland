/**
 * How the bees, a hive, a candle and planted trees look in the real garden: node tools/grows-look.ts out=<folder> [only=bees,hive,candle,planted,...]   Pictures of made-up things.
 * numbers=on gives the drawing calls and the triangles, without and with them. life=<folder> takes the land of a life, and never writes there.
 * Build first, for the models. It opens a hidden Chrome on port 8991 (port=).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { beeTreesNear, BURN_MS, type BeesShown } from '../src/shared/bees.ts'
import { DAY, MINUTE } from '../src/shared/clock.ts'
import { blocked, ground, type Pt } from '../src/shared/land.ts'
import { NAMES, sortOf, type PlantShown } from '../src/shared/planted.ts'
import { mist, moonAt, moonLight, rainAt, snowfall, sunAt, yearAt, yearDay } from '../src/shared/seasons.ts'
import type { State, View } from '../src/shared/state.ts'
import { openLand } from '../src/shared/terrain.ts'
import type { Look, Shot } from '../src/web/animals-bench.ts'
import type { Door } from '../src/web/bees.ts'

const root = join(import.meta.dirname, '..'), said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string])), PORT = Number(said.port ?? 8991), TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' }
const temp = mkdtempSync(join(tmpdir(), 'mindland-grows-')), { ANTHROPIC_API_KEY, MIND, ...env } = process.env, dist = join(root, 'dist')
if (!existsSync(join(dist, 'garden.bin'))) throw new Error('Build first: npm run build')
if (!said.life && spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), join(temp, 'life'), '3'], { env: { ...env, SEED: '33' }, stdio: 'ignore' }).status) throw new Error('The made-up life could not be made')
const life = JSON.parse(readFileSync(join(said.life ?? join(temp, 'life'), 'world.json'), 'utf8')) as State
openLand(life.land)

const find = (fits: (t: number) => boolean) => { for (let t = life.born + 4 * DAY; t < life.born + 64 * DAY; t += 10 * MINUTE) if (fits(t)) return t; throw new Error('no such time') }, clear = (t: number) => rainAt(t, life) === 0 && snowfall(t, life) === 0 && mist(t, life) < 0.05, sun = (t: number) => sunAt(t, life)
const day = find(t => yearDay(t, life) > 10 && yearAt(t, life).leaves > 0.95 && yearAt(t, life).fall < 0.03 && sun(t).elevation > 38 && sun(t).azimuth > 190 && sun(t).azimuth < 225 && clear(t)), night = find(t => sun(t).elevation < -12 && clear(t) && moonAt(t, life).elevation > 5 && moonLight(t, life) < 0.6 && yearAt(t, life).snow === 0 && yearAt(t, life).leaves > 0.9)
/** Flat and free, with an open sky, near a point. */
function flat(x: number, z: number, r: number): Pt { let best: Pt = [x, z], least = Infinity; for (let i = 0; i < 400; i++) { const d = Math.sqrt(i) * 1.4, a = i * 2.4, p: Pt = [x + Math.sin(a) * d, z + Math.cos(a) * d], all = Array.from({ length: 16 }, (_, k): Pt => [p[0] + Math.sin(k * 0.785) * r * (k > 7 ? 0.5 : 1), p[1] + Math.cos(k * 0.785) * r * (k > 7 ? 0.5 : 1)]); if (blocked(...p) || all.some(q => blocked(...q) || ground(...q) < 0.3)) continue; const e = Math.max(...all.map(q => Math.abs(ground(...q) - ground(...p)))) / r + d * 0.002; if (e < least) { least = e; best = p } } return best }
const home = life.land.at, tree = beeTreesNear(...home, 300)[0]!, spot = flat(home[0], home[1], 4), S = 0.4
type Made = { next?: View['next']; now: number; him?: { x: number; z: number; heading: number; holds?: string }; cam: (doors: Door[]) => [Shot['cam'], Shot['at']]; fov?: number; from?: Pt; state?: Partial<State> }
const bees = (more: Partial<BeesShown> = {}): View['next'] => ({ bees: { key: JSON.stringify(more), homes: [], candles: [], ...more } })
const at = (d: Door, out: number, side: number, up: number): Shot['cam'] => { const x = d.x + d.out[0] * out + d.out[1] * side, z = d.z + d.out[1] * out - d.out[0] * side; return [x, d.y + up - ground(x, z), z] }
const see = (out: number, side: number, up: number, to: [number, number, number] = [0, 0, 0]) => (all: Door[]): [Shot['cam'], Shot['at']] => [at(all[0]!, out, side, up), at(all[0]!, ...to)]
const [X, Z] = spot, look = (from: [number, number, number], to: [number, number, number]) => (): [Shot['cam'], Shot['at']] => [[X + from[0], from[1], Z + from[2]], [X + to[0], to[1], Z + to[2]]]
const p = (kind: PlantShown['kind'], x: number, z: number, up: number, more: Partial<PlantShown> = {}): PlantShown => ({ id: `${kind}${x}`, kind, x: X + x, z: Z + z, turn: x * 3, size: (sortOf(kind).sizes[0] + sortOf(kind).sizes[1]) / 2, up, ...more })
const plants = (all: PlantShown[]): View['next'] => ({ plant: { key: JSON.stringify(all), all } })
const LOG = { x: X, z: Z, turn: S, comb: 0.6, of: 'log' as const }, BASKET = { x: X + 1.05, z: Z - 0.35, turn: S - 0.2, comb: 0.6, of: 'basket' as const }, AGES = [12, 26, 48, 108], [CX, CZ] = (said.at ?? '1.2,-0.3').split(',').map(Number) as [number, number]
const SCENES: Record<string, Made> = {
  bees: { next: bees(), now: day, from: [tree.x, tree.z], cam: see(1.75, 0.55, 0.12, [0, 0.1, -0.02]), fov: 40 },
  beetree: { next: bees(), now: day, from: [tree.x, tree.z], cam: see(5.5, 2.2, 0.35, [0, 0, 0.1]) },
  hole: { next: bees(), now: day, from: [tree.x, tree.z], cam: see(0.62, 0.16, 0.03), fov: 40 },
  smoke: { next: bees({ homes: [{ x: tree.x, z: tree.z, turn: 0, of: 'tree', comb: 0.6, smoke: day - MINUTE }] }), now: day, from: [tree.x, tree.z], cam: see(3, 1, 0.1) },
  dead: { next: bees({ homes: [{ x: tree.x, z: tree.z, turn: 0, of: 'tree', comb: 0, dead: true }] }), now: day, from: [tree.x, tree.z], cam: see(2, 0.6, 0.3, [0.2, 0, -0.4]) },
  hive: { next: bees({ homes: [LOG, BASKET] }), now: day + 1.4 * MINUTE, from: spot, cam: look([1.35, 0.72, 2.1], [0.5, 0.27, -0.15]), fov: 36 },
  swarm: { next: bees({ swarm: { x: tree.x + 2.6, z: tree.z + 0.6, y: 1.55, from: day } }), now: day, from: [tree.x, tree.z], cam: () => [[tree.x + 3.9, 1.5, tree.z + 2.6], [tree.x + 2.5, 1.45, tree.z + 0.6]] },
  candle: { next: bees({ candles: [{ x: X + CX, z: Z + CZ, until: night + BURN_MS * 0.75 }] }), now: night, from: spot, him: { x: X + CX - 0.62, z: Z + CZ - 0.25, heading: 1.2 }, cam: look([CX + 1.25, 0.62, CZ + 1.75], [CX - 0.25, 0.36, CZ - 0.1]), fov: 36 },
  shoots: { next: plants([...NAMES.map((k, i) => p(k, i * 0.5, 0, 12)), ...NAMES.map((k, i) => p(k, i * 0.5, 0.6, 7)), p('oak', 0, -0.6, 2), p('apple', 0.5, -0.6, 10, { dry: true }), p('nut', 1.0, -0.6, 10, { eaten: true }), p('oak', 1.5, -0.6, 10, { dead: true })]), now: day, from: spot, cam: look([0.75, 0.9, 1.9], [0.75, 0.05, 0]) },
  small: { next: plants([...NAMES.map((k, i) => p(k, i * 1.5, 0, 34, i === 1 ? { fence: true } : {}))]), now: day, from: spot, cam: look([3.7, 1.5, 7], [3.7, 0.6, 0]) },
  planted: { next: plants(AGES.map((up: number, i) => p('oak', [-1.75, -0.75, 1.35, 5.6][i]!, [1.5, 0.75, -0.3, -6][i]!, up, i === 1 ? { fence: true } : {}))), now: day, from: spot, him: { x: X - 2.6, z: Z + 0.75, heading: 0.95 }, cam: look([-0.5, 1.25, 5.7], [0.2, 1.2, -1]), fov: 48 },
}
/** The same tree with its bees when they do not fly. */
const still = { night, rain: find(t => rainAt(t, life) > 0.4 && sun(t).elevation > 25), winter: find(t => yearAt(t, life).snow > 0.8 && sun(t).elevation > 12 && clear(t)) }
for (const [k, now] of Object.entries(still)) SCENES[`bees-${k}`] = { ...SCENES.bees!, now }
/** Many young ones at once, and one near the camera, for numbers=on. */
SCENES.many = { next: plants(Array.from({ length: 20 }, (_, i) => p(NAMES[i % NAMES.length]!, (i % 5) * 1.6 - 3, Math.floor(i / 5) * 1.6 - 3, 30 + (i % 4) * 4))), now: day, from: spot, cam: look([0, 1.6, 7], [0, 0.5, 0]) }
SCENES.near = { next: plants([p('oak', 0, 0, 108)]), now: day, from: spot, cam: look([1, 1.4, 5], [0, 1.8, 0]) }
const TINY: Pick<State, 'built' | 'heaps' | 'fires' | 'items'> = { built: [], heaps: [], fires: [], items: [] }
const shot = (m: Made, doors: Door[]): Shot => { const [cam, to] = doors.length || !m.next?.bees || /look/.test(String(m.cam)) ? m.cam(doors) : ([[m.from![0] + 3, 1.6, m.from![1] + 3], [m.from![0], 1, m.from![1]]] as [Shot['cam'], Shot['at']]), him = m.him ?? { x: m.from![0] + 40, z: m.from![1] + 40, heading: 0 }; return { now: m.now, before: 0, cam, at: to, fov: m.fov ?? 34, all: [], ...(m.next && { next: m.next }), state: { ...life, ...TINY, x: him.x, z: him.z, heading: him.heading, activity: { kind: 'idle', start: m.now - 6e4 }, holding: null, carry: {}, said: null, time: m.now, ...m.state } as State } }
async function run() {
  const { build } = await import('esbuild'), script = (await build({ stdin: { contents: "import { work } from './src/web/worker.ts'\nif (typeof document === 'undefined') work(); else await import('./src/web/animals-bench.ts')", resolveDir: root, loader: 'ts' }, bundle: true, minify: true, format: 'esm', write: false })).outputFiles[0]!.text
  const page = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1b1a17}canvas{display:block}#loading,progress{display:none}</style><canvas></canvas><p id="loading"><span></span></p><progress id="far" max="100" value="0"></progress><script type="module" src="main.js"></script>'
  const server = createServer((q, r) => { const path = decodeURIComponent((q.url ?? '/').split('?')[0]!), f = path.startsWith('/animals/') ? join(root, 'assets', path) : join(dist, path), give = (b: string | Buffer, type: string) => r.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Size': String(b.length) }).end(b); if (path === '/') give(page, 'text/html; charset=utf-8'); else if (path === '/main.js') give(script, 'text/javascript'); else if (f.startsWith(root) && existsSync(f)) give(readFileSync(f), TYPES[extname(f)] ?? 'application/octet-stream'); else r.writeHead(404).end() })
  await new Promise<void>((ok, no) => server.once('error', no).listen(PORT, '127.0.0.1', () => ok()))
  const { chromium } = await import('playwright-core'), browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), wrong: string[] = []; page.on('pageerror', e => wrong.push(e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type()) && /THREE|rror/.test(m.text()) && !/favicon|404|GPU stall/.test(m.text())) wrong.push(m.text()) })
    await page.goto(`http://127.0.0.1:${PORT}/`); await page.waitForFunction(() => 'openLook' in window)
    const names = said.only?.split(',') ?? Object.keys(SCENES)
    await page.evaluate(async s => { const w = window as unknown as { openLook(s: State, phone: boolean, old: boolean): Promise<Look>; look: Look }; w.look = await w.openLook(s, false, true) }, shot(SCENES[names[0]!]!, []).state)
    const fine = () => { if (wrong.length) throw new Error(wrong.slice(0, 3).join('\n').slice(0, 5000)) }; fine()
    const show = (s: Shot) => page.evaluate(s => (window as unknown as { look: Look }).look.show(s, 1280, 800, 1), s)
    const ready = async (m: Made) => { if (!m.next?.bees) return shot(m, []); await show(shot(m, [])); fine(); return shot(m, await page.evaluate(() => (window as unknown as { look: Look }).look.doors())) }
    if (said.out) mkdirSync(said.out, { recursive: true })
    for (const n of names) {
      const m = SCENES[n]!, s = await ready(m)
      if (said.numbers) { const count = (s: Shot) => page.evaluate(s => (window as unknown as { look: Look }).look.measure(s, 1280, 800, 1, 4), s), { next, ...without } = s; const calm = async (s: Shot) => { let was = await count(s); for (let i = 0; i < 12; i++) { const n = await count(s); if (Math.abs(n.triangles - was.triangles) < 500) return n; was = n } return was } /* the land comes in */; const a = await calm(without), b = await calm(s); fine(); console.log(`${n.padEnd(9)} without ${a.calls.toFixed(0)} calls ${Math.round(a.triangles / 1000)}k, with ${b.calls.toFixed(0)} calls ${Math.round(b.triangles / 1000)}k`) }
      if (said.out) { const url = await show(s); fine(); writeFileSync(join(said.out, `${n}.jpg`), Buffer.from(url.split(',')[1]!, 'base64')); console.log(`${n}.jpg`) }
    }
  } finally { await browser.close(); server.close(); server.closeAllConnections(); rmSync(temp, { recursive: true, force: true }) }
}
await run()
