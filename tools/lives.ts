/**
 * Many lives without a mind and without waiting, to see if the world is fair: npm run lives -- [seed=1] [kind=all] [count=12] [days=48] [from=0]
 * seed: the number of the land, or more of them: seed=1,2,3
 * good: simple good sense. careless: only what is urgent, and no work. nothing: he only rests. Each life has its own weather and its own chances.
 * It costs nothing and keeps nothing. A year of one good life takes about 10 seconds.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { homesOf, roofed } from '../src/shared/made.ts'
import { knownWater, standAt } from '../src/shared/seen.ts'
import { needs, whyNow } from '../src/shared/state.ts'
import { Sense, type For } from '../src/server/wander.ts'
import { World } from '../src/server/world.ts'
import { Virtual } from './virtual.ts'

const has = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))) as Record<string, string>
const KINDS = ['good', 'careless', 'nothing'] as const
type Style = (typeof KINDS)[number]
const count = Number(has.count ?? 12), days = Number(has.days ?? 48), from = Number(has.from ?? 0)
const FOOD = ['fruit', 'berries', 'nuts', 'roots', 'mushrooms']

function careless(w: World, chance: () => number): For {
  const n = needs(w.state, w.now()), dice = chance(), t = w.making.tries
  if (n.water < 25) { if (w.drink().startsWith('There')) { const [at] = knownWater(w.state); if (at) w.goTo(standAt(w.state, at)); else w.walk(chance() * 360 - 180, 15) } return 'body' }
  if (n.food < 25) { const at = FOOD.map(k => t.source(k)).find(Boolean); if (w.eat().startsWith('There')) { if (at) { w.goTo(at); if (w.state.activity.kind === 'idle') t.gather() } else w.walk(chance() * 360 - 180, 12) } return 'body' }
  if (n.sleep < 25) { w.sleep(); return 'body' }
  if (dice < 0.4) w.walk(chance() * 360 - 180, 15); else if (dice < 0.6) t.gather(); else w.rest(30 + 60 * chance())
  return 'free'
}

async function life(style: Style, i: number) {
  let seed = 1234 + i * 7919
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, real = Math.random
  Math.random = chance
  const clock = new Virtual(Date.UTC(2027, 0, 1) + i * 11 * DAY + 7 * HOUR), dir = mkdtempSync(join(tmpdir(), 'life-')), w = new World(dir, clock.now, clock), sense = new Sense(w, chance), born = w.state.born
  w.save = () => {}
  const time = { body: 0, work: 0, free: 0 }, why: Record<string, number> = {}
  let low = 100, ill = 0, was = 0, roof = 0, danger = 0, of = ''
  while (clock.now() < born + days * DAY && !w.state.died) {
    const at = clock.now(), what = style === 'good' ? sense.step() : style === 'careless' ? careless(w, chance) : (w.rest(120), 'free'), asleep = w.state.activity.kind === 'sleep'
    await clock.run(clock.now() + (w.state.activity.kind === 'idle' ? 21_000 : 1000))
    await clock.run(clock.now() + 2 * DAY, () => w.state.activity.kind === 'idle' || w.alone || !!w.state.died)
    w.mine()
    const h = (clock.now() - at) / HOUR, b = w.state.body, day = (clock.now() - born) / DAY
    if (!asleep) time[what] += h
    for (const r of whyNow(w.state, clock.now())) if (r.perHour < -0.5) why[r.why] = (why[r.why] ?? 0) + h
    low = Math.min(low, b.health); if (b.health < 20) danger ||= day
    if (b.sick && !was) ill++; was = b.sick
    if (!roof && homesOf(w.state.built).some(h => h.kind === 'house' && roofed(h))) roof = day
  }
  w.stop(); rmSync(dir, { recursive: true }); Math.random = real
  const all = time.body + time.work + time.free
  const died = w.state.died
  return { low, end: died ? (died.at - born) / DAY : 0, of: died?.why ?? '', danger, ill, roof, why, body: time.body / all, work: time.work / all, free: time.free / all, eyes: Object.keys(w.state.seen.places).length }
}

for (const seed of (has.seed ?? '1').split(',')) for (const style of KINDS.filter(k => !has.kind || has.kind === 'all' || has.kind === k)) {
  process.env.SEED = seed
  const all: Awaited<ReturnType<typeof life>>[] = []
  for (let i = from; i < from + count; i++) {
    const o = await life(style, i); all.push(o)
    console.log(`${seed} ${style} ${i}: lowest health ${o.low.toFixed(0)}${o.end ? `, in danger from day ${o.danger.toFixed(1)}, died of ${o.of} on day ${o.end.toFixed(1)}` : ''}, ill ${o.ill} times, ${o.roof ? `a house with a roof on day ${o.roof.toFixed(1)}, ` : ''}time for body ${o.body.toFixed(2)} work ${o.work.toFixed(2)} free ${o.free.toFixed(2)}, places seen ${o.eyes}, hours of harm ${Object.entries(o.why).map(([k, h]) => `${k} ${h.toFixed(0)}`).join(' ') || 'none'}`)
  }
  const mid = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!
  console.log(`== ${seed} ${style}: ${all.length} lives of ${days} days. Lowest health: middle ${mid(all.map(o => o.low)).toFixed(0)}, worst ${Math.min(...all.map(o => o.low)).toFixed(0)}. Died: ${all.filter(o => o.end).length}${all.some(o => o.end) ? `, middle on day ${mid(all.filter(o => o.end).map(o => o.end)).toFixed(1)}` : ''}. Free time ${mid(all.map(o => o.free)).toFixed(2)}.`)
}
process.exit(0)
