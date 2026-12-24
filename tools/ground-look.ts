/**
 * How changed ground looks, before the game uses it: node tools/ground-look.ts out=<folder> [only=hollow,dam,snow,place]   Pictures of made-up work of his in the real garden.
 * node tools/ground-look.ts numbers=on [sizes=1280x800,412x915] [sec=12]   Pictures a second, draw calls and the time to draw again after a dig, without and with 40 changed areas.
 * Build first, for the models. It opens a hidden Chrome on port 8986 and never touches a real life. The files of the window stay as they are: WIRES is put into them only for this page, and it is also the list of lines that the game needs.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { Areas } from '../src/server/areas.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { AREA, dig, emptyArea, fill, lay, reachOf, type AreaFile } from '../src/shared/ground.ts'
import type { Built } from '../src/shared/made.ts'
import { mist, moonAt, moonLight, rainAt, snowfall, sunAt, yearAt } from '../src/shared/seasons.ts'
import type { State } from '../src/shared/state.ts'
import { openLand, terrain } from '../src/shared/terrain.ts'
import type { Look, Numbers, Shot } from '../src/web/ground-bench.ts'

const root = join(import.meta.dirname, '..'), PORT = 8986

/** The lines that the wiring puts into the window: the file, the text that is there, and what stands there then. It throws when a file has changed. */
export const WIRES: [file: string, had: string, now: string][] = [
  ['src/shared/land.ts', 'export const ground = (x: number, z: number): number => terrain().ground(x, z)', `/** What he added to the land or took away: the window and the server each put their own here. */
export const over = { high: (_x: number, _z: number): number => 0 }
export const ground = (x: number, z: number): number => terrain().ground(x, z) + over.high(x, z)`],
  ['src/shared/land.ts', 'const t = terrain(), a = t.ground(x + 0.3, z) - t.ground(x - 0.3, z), b = t.ground(x, z + 0.3) - t.ground(x, z - 0.3)', 'const a = ground(x + 0.3, z) - ground(x - 0.3, z), b = ground(x, z + 0.3) - ground(x, z - 0.3)'],
  ['src/web/pieces.ts', "import { holdSquare } from '../shared/stories.ts'", "import { holdSquare } from '../shared/stories.ts'\nimport { over } from '../shared/land.ts'\nimport { changes } from './ground.ts'\nimport { cutOut } from './ground-draw.ts'\nover.high = (x, z) => changes.high(x, z)"],
  ['src/web/pieces.ts', '  g.setIndex(index)\n', '  cutOut(I, step, changes.hole(m.piece.i, m.piece.j))\n  g.setIndex(index)\n'],
  ['src/web/pieces.ts', 'l: Loaded = { ...m, key,', 'l: Loaded = { ...changes.piece(m), raw: m, key,'],
  ['src/web/pieces.ts', '  #drop(l: Loaded) {', `  /** He changed the ground of this piece. */
  again(i: number, j: number) { const l = this.all.get(\`\${i},\${j}\`); if (!l) return; this.#grounds[l.level]!.drop(l.slot); Object.assign(l, changes.piece(l.raw)); l.slot = this.#grounds[l.level]!.add(l); this.changed++ }
  #drop(l: Loaded) {`],
  ['src/web/cover.ts', "import { chance } from '../shared/weather.ts'", "import { chance } from '../shared/weather.ts'\nimport { changes } from './ground.ts'\nimport { lean } from './ground-draw.ts'"],
  ['src/web/cover.ts', "if (kind.what === 'grass' && steep(x, z) > 1.3) continue", "if (kind.what === 'grass' && steep(x, z) > 1.3) continue\n      const grown = changes.growth(x, z, big)\n      if (grown === null) continue"],
  ['src/web/cover.ts', 'const s = kind.size(corner[c]!, big)', 'const s = kind.size(corner[c]!, big) * (grown?.small ?? 1)'],
  ['src/web/cover.ts', 'a.setMatrixAt(n++, M.compose(P.set(x, y + (kind.flat', 'if (grown) lean(Q, grown.lean)\n      a.setMatrixAt(n++, M.compose(P.set(x, (grown?.y ?? y) + (kind.flat'],
  ['src/web/cover.ts', '  #fill(kind: Kind, i: number, j: number)', `  /** The ground is different here now: what grows on it is made again, all at once. */
  again(x: number, z: number, r: number) {
    for (const [key, s] of this.#squares) if (Math.abs(s.x - x) < r + s.kind.side / 2 && Math.abs(s.z - z) < r + s.kind.side / 2) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
    for (const [key, [a, b]] of this.#empty) if (Math.abs(a - x) < r + 8 && Math.abs(b - z) < r + 8) this.#empty.delete(key)
    this.#todo = true; this.#last = 0
  }
  #fill(kind: Kind, i: number, j: number)`],
]
export async function bundle(): Promise<string> {
  const { build } = await import('esbuild'), used = new Set<number>()
  const o = await build({
    stdin: { contents: "import { work } from './src/web/worker.ts'\nif (typeof document === 'undefined') work(); else await import('./src/web/ground-bench.ts')", resolveDir: root, loader: 'ts' }, bundle: true, minify: true, format: 'esm', write: false,
    plugins: [{ name: 'wires', setup(b) {
      b.onLoad({ filter: /src\/(web|shared)\/(land|pieces|cover)\.ts$/ }, ({ path }) => {
        let text = readFileSync(path, 'utf8')
        WIRES.forEach(([f, had, now], i) => { if (!path.endsWith(f)) return; if (text.split(had).length !== 2) throw new Error(`${f} has no place for this line any more: ${had}`); text = text.replace(had, () => now); used.add(i) })
        return { contents: text, loader: 'ts' }
      })
    } }],
  })
  if (used.size !== WIRES.length) throw new Error('some lines of the wiring were not used')
  return o.outputFiles[0]!.text
}

// ---- what his work could look like: many small digs and fills, none exactly where the last one was

const by = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
type P = [x: number, z: number]
class Work {
  dir = mkdtempSync(join(tmpdir(), 'mindland-look-'))
  areas = new Areas(this.dir)
  #r: () => number
  constructor(seed = 77) { this.#r = by(seed) }
  off(d: number) { return (this.#r() - 0.5) * 2 * d }
  high = (x: number, z: number) => terrain().ground(x, z) + this.areas.high(x, z)
  dig(x: number, z: number, r: number, deep: number) { let n = 0; this.areas.change(x, z, r, a => { const o = dig(a, x, z, r, deep); n = o.earth; return o.area }); return n }
  fill(x: number, z: number, r: number, loads: number) { let n = 0; if (loads >= 1) this.areas.change(x, z, r, a => { const o = fill(a, x, z, r, loads); n = o.used; return o.area }); return n }
  lay(x: number, z: number, kind: string, n: number) { this.areas.change(x, z, reachOf(n), a => lay(a, x, z, kind, n).area) }
  /** Makes the ground here as high as it should be, a little at a time. to: metres at a point. */
  shape(inside: (x: number, z: number) => boolean, at: P, reach: number, to: (x: number, z: number) => number, rounds = 5) {
    for (let k = 0; k < rounds; k++) for (let z = at[1] - reach; z <= at[1] + reach; z += 0.55) for (let x = at[0] - reach; x <= at[0] + reach; x += 0.55) {
      const px = x + this.off(0.25), pz = z + this.off(0.25)
      if (!inside(px, pz)) continue
      const d = to(px, pz) - this.high(px, pz), r = 0.55 + this.off(0.12)
      if (d < -0.03) this.dig(px, pz, r, Math.min(0.2, -d * 0.7)); else if (d > 0.03) this.fill(px, pz, r, Math.min(70, d * 0.7 * 100 * 1.9))
    }
  }
  all(): AreaFile[] { this.areas.save(); return this.areas.list().map(f => JSON.parse(readFileSync(join(this.dir, f), 'utf8')) as AreaFile).filter(a => Object.keys(a.high).length + Object.keys(a.laid).length) }
  close() { rmSync(this.dir, { recursive: true, force: true }) }
}
const way = (line: P[], step: number, f: (x: number, z: number, t: number) => void) => { // a smooth line through some points
  const n = line.length - 1, c = (a: number, b: number, d: number, e: number, t: number) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))
  for (let i = 0; i < n; i++) { const a = line[Math.max(0, i - 1)]!, b = line[i]!, d = line[i + 1]!, e = line[Math.min(n, i + 2)]!, m = Math.max(1, Math.round(Math.hypot(d[0] - b[0], d[1] - b[1]) / step)); for (let k = 0; k < m; k++) f(c(a[0], b[0], d[0], e[0], k / m), c(a[1], b[1], d[1], e[1], k / m), (i + k / m) / n) }
}

const HOLLOW: P = [56, -203.5], YARD: P = [54, -195.6], TERRACE: P = [46.9, -188.4], DAM: P = [43.4, -194], BANK: P[] = [[59.8, -198.6], [60.6, -196.6], [60.3, -194.4], [59.2, -192.6]], PATH: P[] = [[48.6, -200.9], [49.7, -200.2], [49.7, -198.4], [50.9, -197.2], [51.9, -196.2]]
const DOES = {
  hollow(w: Work) {
    const [x, z] = HOLLOW; let loads = 0
    for (let i = 0; i < 26; i++) { const a = i * 2.4 + w.off(0.4), r = 1.15 * Math.sqrt((i + 0.5) / 26); loads += w.dig(x + 1.25 * Math.cos(a) * r, z + Math.sin(a) * r, 0.62 + w.off(0.16), 0.17 + w.off(0.05)) }
    for (let i = 0; i < 12; i++) loads -= w.fill(x + 1.9 + w.off(0.35), z - 1.1 + i * 0.17 + w.off(0.2), 0.6 + w.off(0.1), Math.min(loads, 34)) // what came out lies beside it
  },
  yard(w: Work) {
    const [x, z] = YARD, y = terrain().ground(x, z) - 0.03, within = (a: number, b: number) => Math.abs(a - x) / 2.5 < 1 - 0.12 * ((b * 1.7) % 1) && Math.abs(b - z) < 1.95
    w.shape(within, YARD, 2.7, () => y)
    for (let b = -1.5; b <= 1.5; b += 0.5) for (let a = -2; a <= 2; a += 0.5) { const e = Math.abs(a) / 2.2 + Math.abs(b) / 2.4; if (e + w.off(0.45) < 1) w.lay(x + a, z + b, w.off(1) > 0.72 ? 'stone' : 'flat stone', 1) }
  },
  path(w: Work) { let n = 0; way(PATH, 0.42, (x, z) => { n++; w.lay(x + w.off(0.1), z + w.off(0.1), 'flat stone', n % 3 ? 2 : 1); if (n % 4 === 0) w.lay(x + w.off(0.5), z + w.off(0.5), 'stone', 1) }) },
  bank(w: Work) { for (let k = 0; k < 4; k++) way(BANK, 0.4, (x, z, t) => w.fill(x + w.off(0.16), z + w.off(0.16), 0.52 + w.off(0.1), (13 + w.off(6)) * Math.min(1, 0.35 + 4 * Math.min(t, 1 - t)))) },
  dam(w: Work) {
    const f = terrain().flow(...DAM)!, [ux, uz] = f.way, x0 = DAM[0] - uz * -f.off, z0 = DAM[1] + ux * -f.off
    for (let k = 0; k < 9; k++) for (let s = -2.5; s <= 2.5; s += 0.4) for (const o of [-0.35, 0.1, 0.5]) { const x = x0 - uz * s + ux * o + w.off(0.14), z = z0 + ux * s + uz * o + w.off(0.14), d = -0.06 + 0.05 * Math.abs(s) - Math.abs(o) * 0.35 - w.high(x, z); if (d > 0.03) w.fill(x, z, 0.62, Math.min(80, d * 90)) }
    for (let s = -1.6; s <= 1.6; s += 0.5) w.lay(x0 - uz * s + ux * (0.05 + w.off(0.15)), z0 + ux * s + uz * (0.05 + w.off(0.15)), 'stone', s % 1 ? 2 : 1)
  },
  terrace(w: Work) {
    const [x, z] = TERRACE, g = (a: number, b: number) => terrain().ground(a, b), ax = g(x + 1.5, z) - g(x - 1.5, z), az = g(x, z + 1.5) - g(x, z - 1.5), l = Math.hypot(ax, az), up: P = [ax / l, az / l], to = (a: number, b: number): P => [(a - x) * up[0] + (b - z) * up[1], -(a - x) * up[1] + (b - z) * up[0]], y = g(x, z) + 0.02
    w.shape((a, b) => { const [u, v] = to(a, b); return Math.abs(u) < 0.95 && Math.abs(v) < 2.5 }, TERRACE, 3, () => y, 6)
    for (let v = -2.4; v <= 2.4; v += 0.42) w.lay(x - up[0] * 1.15 - up[1] * v, z - up[1] * 1.15 + up[0] * v, 'stone', v % 0.84 ? 1 : 2) // a row of stones holds the edge
    for (const u of [-0.45, 0.1, 0.65]) for (let v = -2; v <= 2; v += 0.3) w.fill(x + up[0] * u - up[1] * v, z + up[1] * u + up[0] * v, 0.32, 5) // rows for seeds
  },
  mixed(w: Work) { // gravel at the way in, sand, and boards over the wet place at the stream
    for (const [a, b] of [[0, 0], [0.7, 0.2], [0.3, 0.8], [1.1, 0.8]] as P[]) w.lay(51.4 + a, -193.4 + b, 'gravel', 5)
    for (const [a, b] of [[0, 0], [0.7, 0.3], [0.2, 0.8]] as P[]) w.lay(56.4 + a, -193 + b, 'sand', 5)
for (let a = 45.5; a <= 48; a += 0.5) for (let b = -201.5; b <= -200; b += 0.5) w.lay(a, b, 'board', 1)
  },
}
type Name = keyof typeof DOES
/** Each picture: what he did there, where he stands, and the camera from near and from 15 m. */
const VIEWS: { name: string; says: string; what: Name[]; him: [number, number, number]; near: Shot['cam']; far: Shot['cam']; at: Shot['at']; frame?: true }[] = [
  { name: 'hollow', says: 'A dug hollow, the earth beside it', what: ['hollow'], him: [54.3, -204.6, 1.2], near: [53, 2.4, -198], far: [50.5, 4.6, -190], at: [55.9, 0.25, -203.8] },
  { name: 'yard', says: 'A flat yard with laid stones', what: ['yard', 'mixed'], him: [55.6, -196.9, 3.6], near: [50.6, 2.2, -190.6], far: [47, 4.8, -183], at: [54, 0.1, -195.6] },
  { name: 'path', says: 'A path of stones to a shelter frame', what: ['path'], him: [51.2, -198.8, -1.2], near: [45.4, 2.7, -203.2], far: [40.6, 4.8, -208.6], at: [50, 0.15, -198], frame: true },
  { name: 'boards', says: 'Boards down to the water', what: ['path', 'mixed'], him: [48.9, -199.4, -2], near: [42.6, 2.1, -204], far: [38.5, 5, -208.6], at: [47.2, 0.2, -200.4] },
  { name: 'bank', says: 'A low bank of earth', what: ['bank'], him: [59, -196.4, 1.4], near: [55.4, 1.6, -200.6], far: [47.4, 4.2, -203], at: [60, 0.2, -195.8] },
  { name: 'dam', says: 'A small dam, the water stands higher behind it', what: ['dam'], him: [45, -194.3, -1.6], near: [40.6, 1.7, -199.4], far: [38, 5, -207.5], at: [43.6, 0, -193.4] },
  { name: 'terrace', says: 'A garden terrace on a slope', what: ['terrace'], him: [47.2, -187, 3.4], near: [41.4, 1.6, -191.2], far: [34, 3.4, -196.5], at: [46.9, 0.1, -188.4] },
]

type When = 'clear' | 'snow' | 'rain' | 'night'
function scene(life: State) {
  /** The first time that fits: a clear day in the warm part of the year, in the middle of the morning when the sun comes from the side, and the same with snow, in the rain and in the light of the moon. */
  const find = (fits: (t: number) => boolean) => { for (let t = life.born + 4 * DAY; t < life.born + 64 * DAY; t += 10 * MINUTE) if (fits(t)) return t; throw new Error('no such time') }
  const day = (t: number, low: number, high: number) => { const s = sunAt(t, life); return s.elevation > low && s.elevation < high && s.azimuth < 180 }, clear = (t: number) => rainAt(t, life) === 0 && snowfall(t, life) === 0 && mist(t, life) < 0.05
  const times = {
    clear: find(t => day(t, 30, 36) && yearAt(t, life).snow === 0 && yearAt(t, life).fall < 0.05 && clear(t) && rainAt(t - HOUR, life) === 0),
    snow: find(t => day(t, 12, 40) && yearAt(t, life).snow > 0.9 && clear(t)),
    rain: find(t => day(t, 20, 50) && yearAt(t, life).fall < 0.05 && rainAt(t, life) > 0.45),
    night: find(t => sunAt(t, life).elevation < -12 && moonAt(t, life).elevation > 30 && moonLight(t, life) > 0.8 && yearAt(t, life).snow === 0 && clear(t)),
  }
  const frame = life.built.filter(b => b.site === life.built.find(b => b.what === 'frame')!.site && b.what === 'frame').map((b): Built => ({ ...b, x: 53, z: -195.2, turn: 3.7, left: 0 }))
  return (o: { him: [number, number, number]; frame?: boolean }, when: When = 'clear'): { state: State; now: number } => ({ now: times[when], state: { ...life, x: o.him[0], z: o.him[1], heading: o.him[2], activity: { kind: 'idle' }, holding: null, carry: {}, items: [], said: null, built: o.frame ? frame : [], heaps: [], fires: [], time: times[when], diary: [], events: [], drawings: [], play: undefined } as unknown as State })
}
export const ponds = (): NonNullable<Shot['ponds']> => { const f = terrain().flow(...DAM)!; return [{ x: DAM[0], z: DAM[1], up: [-f.way[0], -f.way[1]] }] }
export function made(what: Name[]): AreaFile[] { const w = new Work(); try { for (const n of what) DOES[n](w); return w.all() } finally { w.close() } }

/** 40 areas, each with a place of his: some earth taken away, some put beside it, and stones. The nearest ones are in the picture. */
function forty(x: number, z: number): { areas: AreaFile[]; digs: AreaFile[] } {
  const w = new Work(5), i0 = Math.floor(x / AREA), j0 = Math.floor(z / AREA), done = made(['hollow', 'yard', 'path', 'bank', 'terrace']), out = new Map(done.map(a => [`${a.i},${a.j}`, a])), r = by(9)
  try {
    for (let k = 0; out.size < 40; k++) { // round him first
      const ring = Math.ceil((Math.sqrt(k + 1) - 1) / 2), all: P[] = []; for (let b = -ring; b <= ring; b++) for (let a = -ring; a <= ring; a++) if (Math.max(Math.abs(a), Math.abs(b)) === ring) all.push([a, b])
      const [a, b] = all[(k - (2 * ring - 1) ** 2 + all.length) % all.length] ?? [0, 0], key = `${i0 + a},${j0 + b}`
      if (out.has(key)) continue
      let c = emptyArea(i0 + a, j0 + b); const mx = (c.i + 0.3 + 0.4 * r()) * AREA, mz = (c.j + 0.3 + 0.4 * r()) * AREA
      for (let q = 0; q < 22; q++) c = dig(c, mx + 5 * r(), mz + 4 * r(), 0.7, 0.2).area
      for (let q = 0; q < 22; q++) c = fill(c, mx + 6 + 2 * r(), mz + 5 * r(), 0.7, 50).area
      for (let q = 0; q < 14; q++) c = lay(c, mx + 7 * r(), mz - 1 - 2 * r(), 'flat stone', 6).area
      out.set(key, c)
    }
  } finally { w.close() }
  let a = out.get(`${i0},${j0}`)!; const digs: AreaFile[] = []
  for (let q = 0; q < 30; q++) digs.push(a = dig(a, x + 1.6 * Math.cos(q), z + 1.6 * Math.sin(q), 0.7, 0.15).area)
  return { areas: [...out.values()], digs }
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' }
async function run() {
  const said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string])), dist = join(root, 'dist')
  if (!existsSync(join(dist, 'garden.bin'))) throw new Error('Build first: npm run build')
  const temp = mkdtempSync(join(tmpdir(), 'mindland-look-')), { ANTHROPIC_API_KEY, MIND, ...env } = process.env
  if (spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), join(temp, 'life'), '3'], { env: { ...env, SEED: '420' }, stdio: 'ignore' }).status) throw new Error('The made-up life could not be made')
  const life = JSON.parse(readFileSync(join(temp, 'life/world.json'), 'utf8')) as State, script = await bundle(), at = scene(life)
  openLand(life.land)
  const page = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1b1a17}canvas{display:block}#loading,progress{display:none}</style><canvas></canvas><p id="loading"><span></span></p><progress id="far" max="100" value="0"></progress><script type="module" src="main.js"></script>'
  const server = createServer((q, r) => {
    const path = decodeURIComponent((q.url ?? '/').split('?')[0]!), f = join(dist, path)
    const give = (b: string | Buffer, type: string) => r.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Size': String(b.length) }).end(b)
    if (path === '/') give(page, 'text/html; charset=utf-8'); else if (path === '/main.js') give(script, 'text/javascript'); else if (f.startsWith(dist) && existsSync(f)) give(readFileSync(f), TYPES[extname(f)] ?? 'application/octet-stream'); else r.writeHead(404).end()
  })
  await new Promise<void>((ok, no) => server.once('error', no).listen(PORT, '127.0.0.1', () => ok()))
  const { chromium } = await import('playwright-core'), browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome', args: said.numbers ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [] })
  const opened = async (w: number, h: number) => {
    const p = await browser.newPage({ viewport: { width: w, height: h } }), wrong: string[] = []
    p.on('pageerror', e => wrong.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) wrong.push(m.text()) })
    await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => 'openLook' in window)
    await p.evaluate(async ([s, phone]) => { const w = window as unknown as { openLook(s: State, phone: boolean): Promise<Look>; look: Look }; w.look = await w.openLook(s, phone) }, [at({ him: [50, -198, 0] }).state, w < 600] as const)
    const fine = () => { if (wrong.length) throw new Error(wrong.slice(0, 3).join('\n').slice(0, 3000)) }
    fine()
    return { p, fine }
  }
  try {
    if (said.numbers) {
      for (const [w, h] of (said.sizes ?? '1280x800,412x915').split(',').map(s => s.split('x').map(Number) as P)) for (const many of [0, 40]) {
        const { p, fine } = await opened(w, h), { areas, digs } = forty(50, -198), s: Shot = { ...at({ him: [50, -198, 0.5] }), areas: many ? areas : [], cam: [0, 0, 0], at: [0, 0, 0] }
        const n: Numbers = await p.evaluate(([s, w, h, sharp, sec, digs]) => (window as unknown as { look: Look }).look.measure(s, w, h, sharp, sec, digs), [s, w, h, w < 600 ? 1.5 : 1, Number(said.sec ?? 12), many ? digs : []] as const)
        fine()
        const sorted = [...n.again].sort((a, b) => a - b)
        console.log(`${w}x${h} ${String(many).padStart(3)} areas: ${n.fps.toFixed(0)} pictures/s without a limit, 99 of 100 under ${n.slow.toFixed(1)} ms, script ${n.script.toFixed(1)} ms, whole ${n.whole.toFixed(1)} ms, calls ${n.calls.toFixed(0)} (most ${n.most}), triangles ${n.triangles}, squares ${n.squares}, all of it for the first time ${n.first.toFixed(0)} ms${sorted.length ? `, again after a dig ${sorted[sorted.length >> 1]!.toFixed(1)} ms (most ${sorted.at(-1)!.toFixed(1)})` : ''}`)
        await p.close()
      }
      return
    }
    const out = said.out ?? join(temp, 'out'); mkdirSync(out, { recursive: true })
    const only = said.only?.split(','), { p, fine } = await opened(1280, 800), W = Number(said.w ?? 1200), H = Number(said.h ?? 750)
    const shoot = async (name: string, s: Shot) => { const url = await p.evaluate(([s, w, h]) => (window as unknown as { look: Look }).look.show(s, w, h, 1.5), [s, W, H] as const); fine(); writeFileSync(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1]!, 'base64')); console.log(name) }
    for (const v of VIEWS) if (!only || only.includes(v.name)) for (const k of ['near', 'far'] as const) await shoot(`${v.name}-${k}`, { ...at(v), areas: made(v.what), ponds: v.what.includes('dam') ? ponds() : [], cam: v[k], at: v.at })
    for (const when of ['snow', 'rain', 'night'] as const) if (!only || only.includes(when)) for (const v of VIEWS) if (['yard', 'dam', 'hollow'].includes(v.name) || only?.includes(v.name)) await shoot(`${v.name}-${when}`, { ...at(v, when), areas: made(v.what), ponds: v.what.includes('dam') ? ponds() : [], cam: v.near, at: v.at })
    if (!only || only.includes('place')) for (const k of ['before', 'after'] as const) await shoot(`place-${k}`, { ...at({ him: [51.2, -199.2, 1.2], frame: k === 'after' }), areas: k === 'after' ? made(['hollow', 'yard', 'path', 'bank', 'dam', 'terrace', 'mixed']) : [], ponds: k === 'after' ? ponds() : [], cam: [38, 6.6, -209.5], at: [51.2, -0.4, -196.8], fov: 42 })
    if (said.cam) { const n = said.cam.split(',').map(Number); await shoot('own', { ...at({ him: [51.2, -199.2, 1.2], frame: true }), areas: made((said.what ?? 'hollow,yard,path,bank,dam,terrace,mixed').split(',') as Name[]), ponds: ponds(), cam: n.slice(0, 3) as Shot['cam'], at: n.slice(3, 6) as Shot['at'], fov: n[6] ?? 34 }) }
  } finally { await browser.close(); server.close(); server.closeAllConnections(); rmSync(temp, { recursive: true, force: true }) }
}
if (import.meta.main) await run()
