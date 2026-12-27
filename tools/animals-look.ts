/**
 * How the animals look and move, in the real garden: node tools/animals-look.ts out=<folder> [only=farm,dog-cat,...]   Pictures of made-up animals.
 * walk=dog,cat gives one step of each in eight moments, does=dog,cat each thing that it does, side by side. close=dog,cat:sleep:2 one thing and one look from four sides, and with :young, :thin or :grey after it such a one. old=on: as it was without these bodies.
 * node tools/animals-look.ts numbers=on [sizes=1280x800,412x915]   The time of one picture, the drawing calls and the triangles, without and with animals.
 * Build first, for the models. It opens a hidden Chrome on port 8987 (port=) and never touches a real life.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { ducksAt } from '../src/shared/beasts.ts'
import { DAY, MINUTE } from '../src/shared/clock.ts'
import { height } from '../src/shared/land.ts'
import { BODY, type BeingShown, type Kind, type Rests } from '../src/shared/pets.ts'
import { mist, moonAt, moonLight, rainAt, snowfall, sunAt, yearAt } from '../src/shared/seasons.ts'
import { MOVES, type RideMove, type RideShown } from '../src/shared/ride.ts'
import type { State } from '../src/shared/state.ts'
import { openLand, WATER } from '../src/shared/terrain.ts'
import type { Look, Shot } from '../src/web/animals-bench.ts'

const root = join(import.meta.dirname, '..'), said = Object.fromEntries(process.argv.slice(2).map(a => a.split('=') as [string, string])), PORT = Number(said.port ?? 8987)
type P2 = [ahead: number, right: number]
/** at: metres before the camera and to its right. face: the way it looks, in the same directions. walks: metres that it has gone, so it is in the middle of a way. */
type Who = { kind: Kind; at: P2; face: P2; then?: Rests; look?: number; size?: number; walks?: number; pace?: number; thin?: number; grey?: number; mouth?: string }
type Scene = { later?: number; cam: [x: number, up: number, z: number]; to: [x: number, up: number, z: number]; him?: { at: P2; face: P2; sits?: true; rides?: { gear?: { rope?: true; cloth?: true }; how?: RideMove; k?: number } }; who: Who[]; wild?: (Omit<Who, 'then' | 'kind'> & { kind: 'fox' | 'squirrel' | 'mouse' | 'magpie' | 'hedgehog'; then: string })[]; when?: When; fov?: number; before?: number; w?: number; h?: number; duck?: true }
type When = 'day' | 'low' | 'night' | 'snow'
const MEADOW = { cam: [78.2, 1.55, -82.6], to: [86.6, 0.5, -78.6] } as const, NEAR = (up: number, to: number, d = 0): Pick<Scene, 'cam' | 'to'> => ({ cam: [84.2 - d, up, -80.8 - d], to: [85, to, -80] })
const SCENES: Record<string, Scene> = {
  farm: { cam: [...MEADOW.cam], to: [...MEADOW.to], him: { at: [6.4, 1.85], face: [-1, -0.45] }, who: [{ kind: 'cow', at: [9, 0.9], face: [-0.75, -1], then: 'stand', look: 1 }, { kind: 'horse', at: [9.6, -2.5], face: [-0.55, 1], then: 'stand' }, { kind: 'pig', at: [6.3, -1.35], face: [-0.8, -0.9], then: 'stand' }, { kind: 'hen', at: [5.2, 0.35], face: [-0.4, -1], then: 'eat' }, { kind: 'hen', at: [5.6, -0.35], face: [-0.5, 1], then: 'stand', look: 1 }, { kind: 'hen', at: [4.7, 0.95], face: [-0.8, 0.7], walks: 1.1, look: 2 }] },
  'dog-cat': { cam: [102.7, 1, -41.9], to: [104.8, 0.45, -44.6], him: { at: [3, 0.35], face: [-0.6, -0.75] }, when: 'low', who: [{ kind: 'dog', at: [2.5, -0.62], face: [0.2, 1], then: 'look', look: 3 }, { kind: 'cat', at: [2.35, 0.75], face: [-0.4, -1], then: 'look' }] },
  hens: { ...NEAR(0.75, 0.2, 0.6), who: [{ kind: 'hen', at: [1.7, -0.35], face: [-0.4, 1], then: 'eat' }, { kind: 'hen', at: [2.2, 0.3], face: [-0.6, -1], then: 'stand', look: 1 }, { kind: 'hen', at: [2.9, -0.4], face: [-0.7, 0.8], walks: 1.13, look: 2 }, { kind: 'hen', at: [1.9, 0.75], face: [-1, -0.6], then: 'sit' }] },
  hen: { ...NEAR(0.42, 0.22), who: [{ kind: 'hen', at: [1.05, 0.02], face: [-0.35, -1], then: 'stand' }] },
  dog: { ...NEAR(0.62, 0.32, 0.3), who: [{ kind: 'dog', at: [1.9, 0], face: [-1, -0.75], then: 'stand', look: 3 }] }, cat: { ...NEAR(0.42, 0.2, -0.1), who: [{ kind: 'cat', at: [1.15, 0], face: [-0.8, -1], then: 'stand' }] },
  cow: { ...NEAR(1.3, 0.8, 1.6), who: [{ kind: 'cow', at: [4.6, 0.3], face: [-0.75, -1], then: 'stand' }] }, horse: { ...NEAR(1.4, 0.95, 1.8), later: 1300, who: [{ kind: 'horse', at: [4.9, 0.2], face: [-0.6, -1], then: 'stand' }] }, pig: { ...NEAR(0.75, 0.35, 0.6), who: [{ kind: 'pig', at: [2.4, 0], face: [-0.7, -1], then: 'stand' }] },
  hedgehog: { ...NEAR(0.22, 0.07, -0.35), who: [{ kind: 'hedgehog', at: [0.72, 0], face: [-0.8, -1], then: 'stand' }] }, squirrel: { ...NEAR(0.3, 0.12, -0.25), who: [{ kind: 'squirrel', at: [0.75, -0.16], face: [-0.5, 1], then: 'sit' }, { kind: 'squirrel', at: [0.95, 0.22], face: [-0.5, -1], then: 'stand' }] },
  fox: { ...NEAR(0.5, 0.25, 0.3), who: [{ kind: 'fox', at: [1.9, 0.05], face: [-0.75, -1], then: 'stand' }] }, mouse: { ...NEAR(0.13, 0.03, -0.55), who: [{ kind: 'mouse', at: [0.36, 0], face: [-0.7, -1], then: 'stand' }] },
  'fox-side': { ...NEAR(0.45, 0.25, 0.7), who: [{ kind: 'fox', at: [2.3, 0], face: [0, -1], then: 'stand' }] }, 'fox-front': { ...NEAR(0.45, 0.3, 0.7), who: [{ kind: 'fox', at: [2.2, 0], face: [-1, -0.25], then: 'stand' }] },
  /** Those that live in his world today, from the saved state, as a window gets them. */
  wild: { ...NEAR(0.62, 0.17, 0.35), fov: 42, who: [], wild: [{ kind: 'fox', at: [2.3, -0.35], face: [-0.5, 1], then: 'sit', mouth: 'fish' }, { kind: 'squirrel', at: [1.35, 0.3], face: [-0.6, -1], then: 'eat' }, { kind: 'mouse', at: [0.95, -0.12], face: [-0.6, 1], then: 'look' }, { kind: 'magpie', at: [1.5, -0.42], face: [-0.5, 1], then: 'stand', mouth: 'spoon' }, { kind: 'hedgehog', at: [1.25, 0], face: [-0.8, -0.7], then: 'look' }] },
  magpie: { ...NEAR(0.32, 0.14, -0.2), who: [], wild: [{ kind: 'magpie', at: [0.85, 0], face: [-0.5, 1], then: 'stand' }] },
  duck: { ...NEAR(0.5, 0.1), who: [], duck: true },
  walks: { ...NEAR(0.62, 0.17, 0.35), fov: 42, who: [], wild: [{ kind: 'fox', at: [2.3, -0.2], face: [-0.2, 1], then: 'stand', walks: 2, pace: 0.8 }, { kind: 'squirrel', at: [1.35, 0.3], face: [-0.6, -1], then: 'dig' }, { kind: 'magpie', at: [1.5, -0.42], face: [-0.5, 1], then: 'peck' }, { kind: 'hedgehog', at: [1.25, -0.05], face: [-0.8, -0.7], then: 'ball' }] },
  carried: { cam: [102.4, 1.2, -41.8], to: [104.7, 0.7, -44.4], him: { at: [2.6, 0.1], face: [-1, -0.35] }, who: [{ kind: 'cat', at: [2.4, 0], face: [1, 0], then: 'carried', look: 2 }] },
  perched: { cam: [102.4, 1.2, -41.8], to: [104.7, 0.7, -44.4], him: { at: [2.6, 0.1], face: [-1, -0.35] }, who: [{ kind: 'magpie', at: [2.4, 0], face: [1, 0], then: 'carried', size: 0.7 }] },
  pie: { cam: [102.2, 1.15, -41.6], to: [105.3, 0.42, -45], him: { at: [3.6, 0.3], face: [-1, -0.4], sits: true }, when: 'low', who: [{ kind: 'magpie', at: [3.1, -0.6], face: [-0.2, 1], then: 'stroked' }] },
  flies: { cam: [102.4, 0.9, -41.8], to: [104.7, 1, -44.4], him: { at: [3.4, 1.1], face: [-1, -0.35] }, who: [{ kind: 'magpie', at: [2.1, -0.3], face: [0.1, 1], walks: 4, pace: 6 }] },
  lap: { cam: [102.4, 1, -41.8], to: [104.7, 0.45, -44.4], him: { at: [2.6, 0.1], face: [-1, -0.35], sits: true }, who: [{ kind: 'hen', at: [2.4, 0], face: [1, 0], then: 'carried', look: 1 }] },
  held: { cam: [102.4, 1.2, -41.8], to: [104.7, 0.7, -44.4], him: { at: [2.6, 0.1], face: [-1, -0.35] }, who: [{ kind: 'hen', at: [2.4, 0], face: [1, 0], then: 'carried', look: 1 }] },
  pet: { cam: [102.2, 1.15, -41.6], to: [105.3, 0.42, -45], him: { at: [3.6, 0.3], face: [-1, -0.4], sits: true }, when: 'low', who: [{ kind: 'dog', at: [3.3, -0.75], face: [0.3, 1], then: 'stroked' }, { kind: 'cat', at: [3.1, 1.15], face: [-0.3, -1], then: 'lie', look: 2 }] },
}
const LIMIT: Who[] = [...[0, 1, 2].map((i): Who => ({ kind: 'cow', at: [9 + i * 2.5, 2 - i * 2.4], face: [-1, 1 - i], then: i ? 'eat' : 'stand', look: i })), { kind: 'horse', at: [9.6, -2.8], face: [-0.5, 1], then: 'stand' }, { kind: 'horse', at: [14, 4], face: [-0.5, -1], walks: 2 }, ...[0, 1, 2].map((i): Who => ({ kind: 'pig', at: [6 + i, -1.5 + i * 0.9], face: [-1, i - 1], then: 'eat', look: i % 2 })), ...Array.from({ length: 8 }, (_, i): Who => ({ kind: 'hen', at: [4.6 + (i % 4) * 0.7, -1 + i * 0.35], face: [Math.sin(i * 2), Math.cos(i * 2)], look: i % 3, ...(i % 3 ? { then: 'eat' as const } : { walks: 1 }) })), { kind: 'dog', at: [4, 1], face: [-1, 0.3], then: 'sit' }, { kind: 'dog', at: [7, 2.4], face: [0, -1], walks: 3, pace: 2 }, { kind: 'cat', at: [3.6, -0.5], face: [-1, 0.5], then: 'lie' }, { kind: 'cat', at: [4.4, 0.2], face: [1, 1], walks: 1, look: 1 }, { kind: 'fox', at: [16, -3], face: [0, 1], walks: 2 }, { kind: 'hedgehog', at: [3.4, 0.6], face: [-1, -1], then: 'eat' }, { kind: 'squirrel', at: [5, -1.6], face: [-1, 1], then: 'sit' }]

function scene(life: State) {
  const find = (fits: (t: number) => boolean) => { for (let t = life.born + 4 * DAY; t < life.born + 64 * DAY; t += 10 * MINUTE) if (fits(t)) return t; throw new Error('no such time') }, clear = (t: number) => rainAt(t, life) === 0 && snowfall(t, life) === 0 && mist(t, life) < 0.05, sun = (t: number) => sunAt(t, life)
  const times: Partial<Record<When, number>> = {}, time = (w: When) => times[w] ??= { day: () => find(t => sun(t).elevation > 40 && sun(t).azimuth < 180 && yearAt(t, life).snow === 0 && yearAt(t, life).fall < 0.05 && clear(t)), low: () => find(t => sun(t).elevation > 9 && sun(t).elevation < 15 && sun(t).azimuth > 180 && yearAt(t, life).snow === 0 && yearAt(t, life).fall < 0.05 && clear(t)), snow: () => find(t => sun(t).elevation > 14 && yearAt(t, life).snow > 0.9 && clear(t)), night: () => find(t => sun(t).elevation < -12 && moonAt(t, life).elevation > 30 && moonLight(t, life) > 0.8 && yearAt(t, life).snow === 0 && clear(t)) }[w]()
  return (o: Scene): Shot => {
    const now = o.duck ? find(t => ducksAt(life, t).length > 1 && sun(t).elevation > 25 && clear(t) && ducksAt(life, t)[0]!.dips === 0) : time(o.when ?? 'day') + (o.later ?? 0)
    if (o.duck) { const d = ducksAt(life, now)[0]!, a = d.heading + 1; o = { ...o, cam: [d.x + Math.sin(a) * 1.7, 0.42, d.z + Math.cos(a) * 1.7], to: [d.x - Math.sin(d.heading) * 0.35, WATER + 0.12 - height(d.x - Math.sin(d.heading) * 0.35, d.z - Math.cos(d.heading) * 0.35), d.z - Math.cos(d.heading) * 0.35], before: 0 } }
    const F = Math.hypot(o.to[0] - o.cam[0], o.to[2] - o.cam[2]), f = [(o.to[0] - o.cam[0]) / F, (o.to[2] - o.cam[2]) / F] as const, r = [-f[1], f[0]] as const, way = (a: P2): P2 => [f[0] * a[0] + r[0] * a[1], f[1] * a[0] + r[1] * a[1]], at = (a: P2): P2 => { const [x, z] = way(a); return [o.cam[0] + x, o.cam[2] + z] }, turn = (a: P2) => Math.atan2(...way(a))
    const wildOf = (o: Scene, now: number, at: (a: P2) => P2, turn: (a: P2) => number) => {
      const go = (w: { at: P2; face: P2; walks?: number; pace?: number; then: string }) => { const p = at(w.at), a = turn(w.face), n = w.walks ?? 0.002, pace = w.pace ?? 0.5, back: P2 = [p[0] - Math.sin(a) * n, p[1] - Math.cos(a) * n]; return { path: [back, w.walks ? [back[0] + Math.sin(a) * 30, back[1] + Math.cos(a) * 30] : p], start: w.walks ? now - (n / pace) * 1000 : now - 9e5, pace, then: w.then, until: now + 9e5 } }
      const hog = o.wild?.find(w => w.kind === 'hedgehog'), all = life.wild.beasts
      return { ...life.wild, hog: { ...life.wild.hog, ...(hog ? go(hog) : { then: 'den', path: life.wild.hog.path, start: 0 }) }, beasts: all && o.wild && { ...all, all: Object.fromEntries(o.wild.filter(w => w.kind !== 'hedgehog').map(w => [w.kind, { ...Object.values(all.all)[0], ...go(w), up: undefined, mouth: w.mouth }])) } }
    }
    const him = o.him ? at(o.him.at) : [60, -60] as P2
    const rides = o.him?.rides, horse = o.who[0], under = rides && horse ? at(horse.at) : him, way_ = horse && turn(horse.face), gone = horse?.walks ?? 0, begins: P2 = [under[0] - Math.sin(way_ ?? 0) * gone, under[1] - Math.cos(way_ ?? 0) * gone], pace = horse?.pace ?? 1.25
    const ride: RideShown | undefined = rides && { on: 'horse.1', ...(rides.gear && { gear: { 'horse.1': rides.gear } }), ...(rides.how && { move: { how: rides.how, id: 'horse.1', at: now - (rides.k ?? 0) * MOVES[rides.how], from: rides.how === 'down' || rides.how === 'fall' ? [under[0], under[1], way_!] : [...him, turn(o.him!.face)] } }) }
    if (ride?.move && ['down', 'fall', 'slip'].includes(ride.move.how)) delete ride.on
    if (rides && (!rides.how || rides.how === 'up')) [him[0], him[1]] = under
    return {
      now, ...(ride && { ride }), before: o.before ?? 6000, cam: o.cam, at: o.to, ...(o.fov && { fov: o.fov }),
      state: { ...life, x: him[0], z: him[1], heading: o.him ? turn(rides ? horse!.face : o.him.face) : 0, activity: rides && gone ? { kind: 'walk', ride: true, path: [begins, [begins[0] + Math.sin(way_!) * 40, begins[1] + Math.cos(way_!) * 40]], start: now - (gone / pace) * 1000, pace } : o.him?.sits ? { kind: 'rest', start: now - 6e4, until: now + 6e5 } : { kind: 'idle', start: now - 6e4 }, holding: null, carry: {}, items: [], said: null, built: [], heaps: [], fires: [], time: now, diary: [], events: [], drawings: [], play: undefined, wild: wildOf(o, now, at, turn) } as unknown as State,
      all: o.who.map((w, i): BeingShown => {
        const p = at(w.at), a = turn(w.face), pace = w.pace ?? BODY[w.kind][0] * 1.1 + 0.35, walks = w.walks ?? 0, from: P2 = [p[0] - Math.sin(a) * walks, p[1] - Math.cos(a) * walks]
        return { id: `${w.kind}.${i + 1}`, kind: w.kind, look: w.look ?? 0, size: w.size ?? 1, grey: w.grey ?? 0, thin: w.thin ?? 0, pace, then: w.then ?? 'stand', turn: a, path: walks ? [from, [from[0] + Math.sin(a) * 40, from[1] + Math.cos(a) * 40]] : [p, p], start: walks ? now - (walks / pace) * 1000 : now - 1e6, ...(w.kind === 'magpie' && walks && { up: true as const }) }
      }),
    }
  }
}
/** One animal from the side, at a place that is nearly flat: the moments of a step, or one thing that it does. */
const side = (kind: Kind, who: Partial<Who>, before?: number): Scene => { const [high, long] = BODY[kind].map(n => n * (who.size ?? 1)) as P2, d = Math.max(high * 1.6, long * 1.15) * 2.7; return { cam: [68, high * 0.75 + d * 0.05, -71 - d], to: [68, high * 0.52, -71], fov: 32, who: [{ kind, at: [d, 0], face: [0, 1], ...who }], ...(before && { before }) } }

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' }
async function run() {
  const dist = join(root, 'dist'); if (!existsSync(join(dist, 'garden.bin'))) throw new Error('Build first: npm run build')
  const temp = mkdtempSync(join(tmpdir(), 'mindland-animals-')), { ANTHROPIC_API_KEY, MIND, ...env } = process.env, kept = said.life
  if (!kept && spawnSync(process.execPath, [join(root, 'tools/made-life.ts'), join(temp, 'life'), '3'], { env: { ...env, SEED: '33' }, stdio: 'ignore' }).status) throw new Error('The made-up life could not be made')
  const life = JSON.parse(readFileSync(join(kept ?? join(temp, 'life'), 'world.json'), 'utf8')) as State, at = scene(life); openLand(life.land)
  const { build } = await import('esbuild'), script = (await build({ stdin: { contents: "import { work } from './src/web/worker.ts'\nif (typeof document === 'undefined') work(); else await import('./src/web/animals-bench.ts')", resolveDir: root, loader: 'ts' }, bundle: true, minify: true, format: 'esm', write: false })).outputFiles[0]!.text
  const page = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1b1a17}canvas{display:block}#loading,progress{display:none}</style><canvas></canvas><p id="loading"><span></span></p><progress id="far" max="100" value="0"></progress><script type="module" src="main.js"></script>'
  const server = createServer((q, r) => { const path = decodeURIComponent((q.url ?? '/').split('?')[0]!), f = path.startsWith('/animals/') ? join(root, 'assets', path) : join(dist, path), give = (b: string | Buffer, type: string) => r.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Size': String(b.length) }).end(b); if (path === '/') give(page, 'text/html; charset=utf-8'); else if (path === '/main.js') give(script, 'text/javascript'); else if (f.startsWith(root) && existsSync(f)) give(readFileSync(f), TYPES[extname(f)] ?? 'application/octet-stream'); else r.writeHead(404).end() })
  await new Promise<void>((ok, no) => server.once('error', no).listen(PORT, '127.0.0.1', () => ok()))
  const { chromium } = await import('playwright-core'), browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  const opened = async (w: number, h: number) => {
    const p = await browser.newPage({ viewport: { width: w, height: h } }), wrong: string[] = []; p.on('pageerror', e => wrong.push(e.message)); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && /THREE|rror|No body/.test(m.text()) && !/favicon|404|GPU stall/.test(m.text())) wrong.push(m.text()) })
    await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => 'openLook' in window)
    await p.evaluate(async ([s, phone, old]) => { const w = window as unknown as { openLook(s: State, phone: boolean, old: boolean): Promise<Look>; look: Look }; w.look = await w.openLook(s, phone, old) }, [at(SCENES.farm!).state, w < 600, !!said.old] as const)
    const fine = () => { if (wrong.length) throw new Error(wrong.slice(0, 3).join('\n').slice(0, 5000)) }; fine(); return { p, fine }
  }
  try {
    if (said.numbers) {
      const views: [string, Scene][] = [['no animals', { ...SCENES.farm!, who: [] }], ['farm, 6', SCENES.farm!], [`full, ${LIMIT.length}`, { ...SCENES.farm!, who: LIMIT }], ['one cow near', { ...SCENES.cow!, him: SCENES.farm!.him! }], ['no cow near', { ...SCENES.cow!, who: [], him: SCENES.farm!.him! }]]
      for (const [w, h] of (said.sizes ?? '1280x800,412x915').split(',').map(s => s.split('x').map(Number) as P2)) {
        const { p, fine } = await opened(w, h)
        const all = views.map(() => [] as Awaited<ReturnType<Look['measure']>>[]), middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!
        for (let k = 0; k < Number(said.rounds ?? 7); k++) for (const [i, [, s]] of views.entries()) { all[i]!.push(await p.evaluate(([s, w, h, sharp]) => (window as unknown as { look: Look }).look.measure(s, w, h, sharp), [at(s), w, h, w < 600 ? 1.5 : 1] as const)); fine() }
        views.forEach(([name], i) => { const n = (f: 'whole' | 'script' | 'calls' | 'triangles' | 'animals') => f === 'whole' || f === 'script' ? Math.min(...all[i]!.map(m => m[f])) : middle(all[i]!.map(m => m[f])) // the best round of the time: other programs only make it longer
          console.log(`${w}x${h} ${name.padEnd(13)} ${n('whole').toFixed(2)} ms whole, ${n('script').toFixed(2)} ms script, ${n('calls').toFixed(0)} calls, ${Math.round(n('triangles') / 1000)}k triangles, ${Math.round(n('animals') / 1000)}k of animals`) })
        await p.close()
      }
      return
    }
    const out = said.out ?? join(temp, 'out'), { p, fine } = await opened(1280, 800); mkdirSync(out, { recursive: true })
    const shoot = async (name: string, s: Scene) => { const url = await p.evaluate(([s, w, h]) => (window as unknown as { look: Look }).look.show(s, w, h, 1.5), [at({ ...s, ...(said.when && { when: said.when as When }) }), s.w ?? 1200, s.h ?? 750] as const); fine(); writeFileSync(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1]!, 'base64')); console.log(name) }
    const DOES: Rests[] = ['stand', 'look', 'eat', 'sit', 'lie', 'sleep', 'stroked'], names = (t: string) => t.split(',') as Kind[]
    const strip = async (name: string, all: Scene[], w = 300, h = 240) => { const url = await p.evaluate(([s, w, h]) => (window as unknown as { look: Look }).look.strip(s, w, h), [all.map(at), w, h] as const); fine(); writeFileSync(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1]!, 'base64')); console.log(name) }
    if (said.walk) for (const k of names(said.walk)) for (const [n, pace] of [['walk', undefined], ['run', BODY[k][0] * 3 + 1.4]] as const) await strip(`${n}-${k}`, Array.from({ length: 8 }, (_, i) => side(k, { walks: 1 + i * BODY[k][0] * (n === 'run' ? 0.42 : 0.2), ...(pace && { pace }) }, 700)))
    // ride=stand,walk,trot,up,slip,down,fall   He and his horse, from the sides or in eight moments. gear=on: with a rope and a cloth. size=0.9
    if (said.ride) for (const n of said.ride.split(',')) {
      const gear = said.gear ? { rope: true, cloth: true } as const : undefined, one = { size: Number(said.size ?? 1), thin: Number(said.thin ?? 0) }, high = (s: Scene): Scene => ({ ...s, cam: [s.cam[0], 1.75, s.cam[2] - 0.6], to: [s.to[0], 1.0, s.to[2]], fov: 36 }), on = (who: Partial<Who>, him: Partial<NonNullable<Scene['him']>['rides'] & object> = {}, before?: number): Scene => { const c = high(side('horse', { ...one, ...who }, before)); return { ...c, him: { at: [c.who[0]!.at[0] - 0.95, 0.1], face: [1, 0], rides: { ...(gear && { gear }), ...him } } } }
      if (n === 'stand') await strip(`ride-${n}${gear ? '-gear' : ''}`, ([[-0.8, 1], [0, 1], [-1, 0.2], [0.8, 1]] as P2[]).map(face => on({ face })), 640, 700)
      else if (n === 'walk' || n === 'trot') await strip(`ride-${n}`, Array.from({ length: 8 }, (_, i) => on({ walks: 3 + i * (n === 'trot' ? 0.4 : 0.22), pace: n === 'trot' ? 2.3 : 1.25 }, {}, 900)), 400, 440)
      else await strip(`ride-${n}`, Array.from({ length: 8 }, (_, i) => on({}, { how: n as RideMove, k: (i + 0.5) / 8 })), 400, 440)
    }
    if (said.close) for (const n of said.close.split(',')) { const [k, then, look, like] = n.split(':') as [Kind, Rests?, string?, string?]; await strip(`close-${n.replaceAll(':', '-')}`, ([[-0.8, 1], [0, 1], [-1, 0.2], [0.8, 1]] as P2[]).map(face => side(k, { face, then: then ?? 'stand', look: Number(look ?? 0), ...({ young: { size: 0.45 }, thin: { thin: 1 }, grey: { grey: 1 } } as Record<string, Partial<Who>>)[like ?? ''] })), 640, 520) }
    if (said.face) for (const n of said.face.split(',')) { const [k, look] = n.split(':') as [Kind, string?], [high, long] = BODY[k], up = { hen: 1.25, horse: 1.2, cow: 0.95, pig: 0.95, hedgehog: 0.55, mouse: 0.7, squirrel: 0.8 }[k as string] ?? 1.15; await strip(`face-${n.replaceAll(':', '-')}`, ([[-1, 0.02], [-0.8, 0.8], [0, 1]] as P2[]).map(face => { const c = side(k, { face, look: Number(look ?? 0) }), f = Math.hypot(...face), d = Math.max(high, long * 0.8) * 1.25, go = long * 0.75; return { ...c, cam: [68 + (-face[1] / f) * go, high * up + d * 0.05, -71 + (face[0] / f) * go - d], to: [68 + (-face[1] / f) * go, high * up, -71 + (face[0] / f) * go], who: [{ ...c.who[0]!, at: [d - (face[0] / f) * go, (face[1] / f) * -go] }] } }), 640, 520) }
    if (said.does) for (const k of names(said.does)) await strip(`does-${k}`, DOES.map(then => side(k, { then, face: [-0.45, 1] })))
    if (said.only || (!said.walk && !said.does && !said.close && !said.face && !said.ride)) for (const n of said.only?.split(',') ?? Object.keys(SCENES)) await shoot(n, SCENES[n]!)
  } finally { await browser.close(); server.close(); server.closeAllConnections(); rmSync(temp, { recursive: true, force: true }) }
}
if (import.meta.main) await run()
