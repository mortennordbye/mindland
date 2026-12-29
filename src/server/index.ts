import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { dayNumber } from '../shared/clock.ts'
import { grows, growsIn, setGrow } from '../shared/grow.ts'
import type { View } from '../shared/state.ts'
import { admin } from './admin.ts'
import { counted, dayIn, hasPrice, Purse } from './cost.ts'
import { ending } from './ending.ts'
import { Eyes } from './eyes.ts'
import { faults } from './faults.ts'
import { Hand } from './hand.ts'
import { drawable } from './grown.ts'
import { Journal } from './journal.ts'
import { Judge } from './judge.ts'
import { forLife } from './keep.ts'
import { Memory } from './memory.ts'
import { openMetrics } from './metrics.ts'
import { CONTACT, Mind } from './mind.ts'
import { Past } from './past.ts'
import { guardian } from './guardian.ts'
import { heal, keepBefore, sameWay, watchOver, type Safe } from './revisions.ts'
import { take, type Hold } from './running.ts'
import { ShortNight } from './short-night.ts'
import { refuseNewer, upgrade } from './upgrade.ts'
import { whoAsks } from './visitors.ts'
import { wander } from './wander.ts'
import { missing, namesOf, openWindow, outside, own } from './window.ts'
import { refuseOld, World } from './world.ts'

const root = join(import.meta.dirname, '../..'), dist = join(root, 'dist'), env = process.env
const dir = env.DATA_DIR ?? join(root, 'data')
const port = Number(env.PORT ?? 8940), host = env.HOST ?? '127.0.0.1', adminPort = Number(env.ADMIN_PORT ?? 0) // 0: any free one
const model = env.MODEL ?? 'claude-haiku-5-5', dreams = env.DREAM_MODEL ?? 'claude-sonnet-5-6', judges = env.JUDGE_MODEL ?? dreams, limit = Number(env.DAILY_LIMIT_USD ?? 1), thinks = !!env.ANTHROPIC_API_KEY && env.MIND === 'on'
const stop = (e: unknown): never => { console.error(e instanceof Error ? e.message : e); process.exit(1) }
const portOf = (s: { address(): unknown }) => (s.address() as AddressInfo).port, listens = (s: Server, port: number, host: string) => new Promise<void>((done, no) => { s.once('error', no); s.listen(port, host, () => done()) })
let hold!: Hold, whoIs!: ReturnType<typeof whoAsks>
try {
  whoIs = whoAsks(env.TRUSTED_PROXY)
  setGrow(growsIn(env.GROW)) // before the world opens. Empty: all is as it was
  if (env.MIND === 'on' && !env.ANTHROPIC_API_KEY) throw new Error('MIND=on, but there is no key in ANTHROPIC_API_KEY. Without it something else would move his body, so nothing was started. Set the key, or MIND=off for a world without a mind.')
  refuseOld(dir); refuseNewer(dir) // before anything is written
  // All that can stop a start comes before he is changed in any way: a program that cannot run must not bring him to its version.
  const no = missing(dist)
  if (no.length) throw new Error(`The page is not built: ${no.join(', ')} ${no.length > 1 ? 'are' : 'is'} missing. Run: npm run build`)
  for (const m of [model, dreams, ...(grows('judge') ? [judges] : [])]) if (thinks && !hasPrice(m)) throw new Error(`No price for the model "${m}"`)
  if (thinks && !(limit > 0)) throw new Error('DAILY_LIMIT_USD must be more than 0')
  const tests: Server[] = []
  hold = await take(dir, () => stop('Another world runs with these files now. This one stood still for too long, so it ends and writes nothing.'))
  for (const [p, h] of [[port, host], [adminPort, '127.0.0.1'], [Number(env.METRICS_PORT ?? 0), host]] as const) { const s = createServer(); await listens(s, p, h); tests.push(s) } // all are open together, so two with the same number are seen
  await Promise.all(tests.map(s => new Promise(r => s.close(r))))
} catch (e) { hold?.end(); stop(e) }
process.on('exit', () => hold.end()) // also after a fault, so that the next start does not have to wait
let time: ShortNight | undefined
forLife({ mine: () => { hold.check(); time?.first() } })
const backup = env.BACKUP_DIR || undefined
try {
  const healed = heal(dir, Date.now(), backup)
  if (healed) console.error(healed)
  if (backup) await sameWay(dir, backup)
  const upgraded = upgrade(dir, keepBefore)
  if (upgraded) console.log(upgraded)
} catch (e) { stop(e) } // no life starts with data that is not good
faults.goOn = true // from here on a fault in one act does not end him
const clock = time = new ShortNight(dir), world = new World(dir, clock.now, clock) // only after heal(), which can bring back another file of the clock
clock.watch(world)
world.pauses = true
world.mortal = thinks // without his mind he cannot look after his life, and that is our doing
world.begin()
world.startName(env.RACCOON_NAME) // only for a world without a name. After that the name is his
const died = () => !!world.state.died, thinking = thinks && !died()
if (env.ANTHROPIC_API_KEY && !thinks && !died()) console.log('There is a key, but MIND=on is not set. So he has no mind yet.')
let purse = thinking ? new Purse(dir, limit) : undefined
const name = () => world.state.name || 'The raccoon'
const open = () => { const p = world.making.pages.open; return p && { title: p.title, at: p.changed } }
const view = (): View => drawable({ now: world.now(), name: name(), state: world.state, cost: purse ? { today: purse.today, limit: purse.limit } : null, page: open(), ...(clock.speed && { speed: clock.speed }), ...world.ground, ...world.next })
const eyes = new Eyes(() => inside), // its own way in: visitors can take all places at the window
  memory = new Memory(dir), journal = new Journal(dir)
const past = new Past(dir, () => { const { now, cost, speed, ...kept } = view(); return kept }, v => outside({ ...v, now: 0, cost: null }), world) // it only looks at the world
world.on('change', past.note)
let mind: Mind | undefined, asks: ReturnType<typeof counted> | undefined
const names = namesOf(env.WINDOW_HOSTS, host), both = env.ADMIN_IN_WINDOW === 'on'
const garden = openWindow(world, view, () => eyes.last, dist, names, admin({ world, view, journal, memory, mind: () => mind, dir, dist, past, angel: { heal: () => angel.heal(), back: () => angel.back(), wake: () => angel.wake(), fast: () => angel.fast(), normal: () => angel.normal(), give: what => angel.give(what), evening: () => angel.evening?.() }, hand: () => hand, ...(both && { names }) }), past.public, whoIs, both)
// Each on its own port. The window shows the page behind the scenes only with ADMIN_IN_WINDOW=on, and never the numbers.
const metrics = (safe: Safe) => env.METRICS_PORT && openMetrics({ world, journal, get purse() { return purse }, safe, dir, mind: () => mind, windows: garden.windows, walls: () => world.grown.walls(world.making.tries.own.list.all, dayNumber(world.state.born, world.now())) }).on('error', e => console.error('There are no numbers for Prometheus:', e.message)).listen(Number(env.METRICS_PORT), host, () => console.log(`The numbers for Prometheus are on port ${env.METRICS_PORT}`))
try { await listens(garden.admin, adminPort, '127.0.0.1'); await listens(garden, port, host) } catch (e) { stop(e) }
const inside = own('127.0.0.1', portOf(garden.admin))
hold.tell({ url: own(host, port), admin: inside })
if (grows('ground') && !grows('drive')) console.warn('GROW has ground without drive. The two belong together: without drive his work in the ground gives him very little fun, and he is sad after some days of it.')
if (env.LONG_BORED === 'on' && !grows('drive')) console.warn('LONG_BORED is on, but GROW has no drive. Without his drive nobody knows if he is bored, so there are no long thoughts of this kind.')
console.log(`The window is open on http://${host}:${port}`)
console.log(both ? 'ADMIN_IN_WINDOW=on: there is no sign-in, and everybody who can open the window can read his thoughts and what people told him, can heal him, wake him, make his night short or bring him back, and can take, burn or put things in his world. Set it to off before the window is open to others than your home.' : `The admin page is only on this computer: ${inside}/?admin`)
const safe = watchOver(dir, () => world.save(), backup) // only now, because a start that fails must not leave a copy each time
world.on('died', () => { safe.keep('death'); void eyes.close(); console.log(`${name()} died of ${world.state.died!.why}. The world goes on without him.`) })
const angel = guardian({ dir, world, night: clock, memory, journal, safe, begins, stop })
const hand = new Hand({ world, journal, dir, second: () => safe.second() }) // what the owner can do in the world, only from the admin page
let lives = Promise.resolve()
metrics(safe)
if (died()) console.log(`${name()} is dead. The land goes on, nobody thinks, and nothing costs money. A new life: npm run new-life`)
else begins()
/** His mind begins, or the body moves without one. Also when he came back from death: then what is still on its way from before ends first, so that there are never two. */
function begins() {
  if (thinks) {
    purse ??= new Purse(dir, limit)
    if (!mind && grows('judge')) { const pays = purse, client = clock.held(new Anthropic(CONTACT)); world.judged((book, matter) => new Judge({ client, purse: pays, model: judges, book, matter, now: world.now, day: () => dayIn(Date.now()) })) } // it counts by itself what a lost request costs. Money has the real day, not his
    if (!mind) console.log(`${name()} thinks with ${model} and dreams with ${dreams}, at most $${purse.limit} a day`)
    mind ??= new Mind({ world, client: clock.held(asks = counted(new Anthropic(CONTACT), purse)), purse, see: () => eyes.see(view()), model, dreams, gap: Number(env.THOUGHT_GAP_SECONDS ?? 120) * 1000, near: Number(env.WATCHED_GAP_SECONDS ?? 25) * 1000, memory, journal, long: env.LONG_THOUGHTS === 'on' || env.LONG_THOUGHTS === 'stuck', mornings: env.LONG_THOUGHTS !== 'stuck', bored: env.LONG_BORED === 'on' })
  } else console.log('He has no mind: the body moves by chance')
  lives = lives.then(() => (mind ? mind.live() : wander(world)))
}

const end = ending({ world, mind: () => mind, eyes, lost: () => asks?.lost(), exit: () => process.exit(0) })
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { clock.close(); end() })
