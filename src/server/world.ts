import { Clothes } from './clothes.ts'
import { isBed, restsOn } from '../shared/clothes.ts'
import { treeName } from '../shared/grove.ts'
import { underAt } from '../shared/nights.ts'
import { EventEmitter } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addLine, save, unsaved } from './keep.ts'
import { around } from './around.ts'
import { atTree, bare, byTrunk, howFar, inTheWay, isWater, sideOf, wayTo, whyNone, waterOf, withoutNearest } from './sights.ts'
import { step } from './faults.ts'
import { cameUpon, FAR_WALK, findsOf, PIECES, SHORT_WALK, untilFood, type Finds, type Tried } from './forage.ts'
import { lostAt, unwrap } from './hand.ts'
import { missing, satLong } from './settled.ts'
import {
  bankAlong,
  bankHere,
  drankAt,
  freshSeen,
  from,
  isLandmark,
  knownPlaces,
  looked,
  MOST_OWN,
  HERE,
  namePlace,
  placeCalled,
  standAt,
} from '../shared/seen.ts'
import { slopeName, slopeOf } from '../shared/slopes.ts'
import { called, isLoose, isStuff } from '../shared/names.ts'
import { materialOf, amountAt, sourcesNear } from '../shared/nature.ts'
import {
  behindTree,
  blocked,
  findPath,
  lookAhead,
  numbers,
  putFelled,
  putGrove,
  treesNear,
  Walk,
  waterNear,
  type Grid,
  type Place,
  type Pt,
  type Work,
  canReach,
} from '../shared/land.ts'
import { alongIn, type Way } from '../shared/bank.ts'
import { landmarksAhead } from '../shared/landmarks.ts'
import { wasThere } from '../shared/lore.ts'
import { openedLand, openLand } from '../shared/terrain.ts'
import { outOfStone } from '../shared/outcrops.ts'
import { newLand } from './newland.ts'
import { Diary } from './diary.ts'
import { DAY, dayNumber, dayOf, EVE, HOUR, hourOf, MINUTE, timeWords, until } from '../shared/clock.ts'
import { heart as heart_ } from './heart.ts'
import { agree, ageWords, die, FEW_STEPS, over, tells, turned } from './death.ts'
import { oldness, stepOf } from '../shared/age.ts'
import { give, heal, type Gift } from './angel.ts'
import { AHEAD, GAP, howLong, sleptThrough, steady, wentBack } from './pause.ts'
import { atEase } from './feels.ts'
import { feels, LIES, sitsDown, UP, upSays } from './restless.ts'
import {
  cleanName,
  cleanWords,
  cut,
  LONGEST_NAME,
  saidLine,
  saysLine,
  visitorName,
  type Speech,
} from './speech.ts'
import { degreesAt, isLight, lightHours, rainAt, snowfall, yearAt } from '../shared/seasons.ts'
import { freshWild } from '../shared/animals.ts'
import { sits } from '../shared/gestures.ts'
import { isFruit, textOf } from '../shared/finds.ts'
import { real, type Clock } from './time.ts'
import { freshHabits } from '../shared/habits.ts'
import { HabitKeeper, onward } from './habits.ts'
import { Wild } from './wild.ts'
import { mustBeReady, noLand, VERSION } from './upgrade.ts'
import { hangsOn } from '../shared/store.ts'
import { AT_HOME, HUNG, keeps, LAID_ON_FIRE, LEFT, type Try } from './trying.ts'
import { deadWords, NONE, ofLand } from './firewood.ts'
import { calledPlace, distanceTo, exposure, homeAt, homesOf, placesOf, roofed, vesselOf, walkable, type Built } from '../shared/made.ts'
import { isPegs } from '../shared/pegs.ts'
import { isOne, list, plainOf, STUFF, stuff, stuffIn } from '../shared/craft.ts'
import { HEAP } from '../shared/loops.ts'
import { ends, freshBody, spared } from '../shared/body.ts'
import { isDeed, isSpeech } from '../shared/speech.ts'
import { inside, type Heart } from '../shared/senses.ts'
import { Making, type Body } from './making.ts'
import type { Grounds } from '../shared/ground.ts'
import { called as calledWork, onlyPosts, roofAbove } from './begun.ts'
import { isAre } from './paws.ts'
import { sayable } from './sayable.ts'
import { doing, Grown } from './grown.ts'
import { grows } from '../shared/grow.ts'
import { COMFORT, comfort, JOY, leastFun, lift } from '../shared/drive.ts'
import type { Judge } from './judge.ts'
import type { LawBook } from './lawbook.ts'
import type { Matter } from '../shared/matter.ts'
import { EDGES, type NeedKey, type Worst } from '../shared/need.ts'
import type { Felt } from './needs.ts'
import type { Tending, Tie } from '../shared/ties.ts'
import { tending } from './usual.ts'
import type { Target } from './spots.ts'
import { lived, Stories } from './stories.ts'
import {
  ASLEEP,
  awakeHours,
  BURSTS,
  cutShort,
  didFail,
  DROPS,
  feelingOf,
  PLAIN_MOOD,
  funAt,
  held,
  live,
  LOW,
  needs,
  pathLength,
  PER_SLEEP,
  poseAt,
  reliefHours,
  rested,
  roundAt,
  SPEED,
  STARTLED,
  STEP,
  walkEnd,
  whyNow,
  wideAwake,
  type Item,
  type Row,
  type State,
  type Stroke,
  type Waits,
} from '../shared/state.ts'
import { placeOf, workPlace } from '../shared/work.ts'

const NEAR_BY = 12 // metres: so near he goes to what he wants to take, without a thought for it
const MOST_TRIED = 40
const UNTIL_FOOD = 'You walked until new food came in sight.'
const HEARS = 1.5, GOES_ON = 3 // metres: so far he still goes when he hears a voice on a long walk, and when only so few are left he goes them all
const WORK_NEAR = 30 // metres: so near he goes to the work that he names
const WORK_BY = 3 // metres: so near he is at a work
const REACH = 1.3, RISES = 900 // so long he needs to get up from the grass
/** How each sleep begins in what happened. */
const LAY_DOWN = /^(Went to sleep|Fell asleep)/
const KEEP_EVENTS = 200, KEEP_KNOWN = 400
const TOILET = 30_000, TREE = 12_000, WASHING = 16_000
const KEEP_DRAWINGS = 4
const BEDS = 4 // of his garden: so many beds are told, the nearest ones, so that a large garden does not fill his thought
const GROUND = 0.75 // an hour of sleep on the ground makes him as dirty as so many hours more
const MORNING = 6.5, BEDTIME = 18, NIGHT = 20, LIES_AWAKE = 3, TIRED = 3 // hours. BEDTIME: only with "sense", from then on it is his night when he needs so much sleep (TIRED). From NIGHT on it is night for him also when he needs less. LIES_AWAKE: with "sense", after so long he can sleep on in the same night
const [, , HURTS, EMPTY] = EDGES.food as [number, number, number, number], HUNGRY = /^Woke up from the hunger$/
type Spot = { x: number; z: number; heading: number }
const BACK = 'where you were'
/** "The poles that you laid down", "where you put the vines": which stuff lies there. "The bed of leaves that you laid" and "the leaf bed" are things that he made, and no heap. */
function laidStuff(target: string): string | undefined {
  const left = LEFT.exec(target); if (!left) return
  const parts = [target.slice(0, left.index).replace(/ (?:that|which|where) *$/i, ''), target.slice(left.index + left[0].length)], said = parts.find(p => stuffIn(p))?.toLowerCase().trim(), what = said && stuffIn(said)
  if (!said || !what) return
  const own = ` ${stuff(what).one} ${stuff(what).many} `, made = / (\p{L}+) of /u.exec(` ${said} `)?.[1], last = said.replace(/ (?:down|there|here|away|by|near|beside|at|in|on|under) .*$| (?:down|there|here|away)$/, '').split(' ').at(-1)!
  return (!made || HEAP.test(made) || own.includes(` ${made} `)) && (own.includes(` ${last} `) || stuffIn(last) === what) ? what : undefined
}
/** Where he was before he went behind a tree, when he goes back there. It stands in what his body does, so a new start of the program does not lose it. */
const leftOf = (a: State['activity']) => (a as { left?: Spot }).left
// Short work of the body: how long it takes, and what the diary of events says.
const WORK = { wash: [WASHING, 'Washed'], drink: [10_000, 'Drank water'], water: [15_000, 'Watered the plants'], draw: [30_000, 'Drew a picture'] } as const

/** What he can call the place where he lives. "Reed roof" and "roof of reeds" too, but a bird house is none. */
const MANY_WORDS = 40 // messages in ten minutes that are too much for him
const IN_SIGHT = 14 // metres: so near he can mean a thing that he never touched by a part of its name
/** The place where a fire was, when nothing else has this name. */
const ASH_PLACE = /^((cold|warm) )?ash(es)?$|^fire ?place$/
const NATURE_WORDS = /^((nearest|next) )?(trees?|sky|sun|moon|stars?|clouds?|ground|earth|soil|grass|paws?|hands?|ash(es)?|embers|coals)$/ // never a part of the name of a thing
const HOME_WORDS = /^((?!bird)\w+ ){0,2}(home|house|hut|shelter|cabin|den|roof|leaning sticks)( of [\w ]+)?$/
const BEGUN_HOME = /^((?!bird)\w+ ){0,2}(home|house|hut|shelter|cabin|den|roof|lean to)\b/, BEGUN = /\b(began|begun|started|unfinished|half done|not (done|finished|ready|whole)|other|second)\b/ // the one that he does not live in
const WITH_ROOF = /^(home|house|hut|shelter|cabin|den|lean to) (with|where|that has|in which) [\w ]*\b(roof|cover|bed|sleep)\b/
const BED_WORDS = /^((the|my|own|your|good|dry|best) )*(bed|sleeping place)$/
const GONE_SOON = 5 * HOUR // when his belly is empty again so soon after a meal, he feels that the meal was small
const KNOWS_AFTER = 4 * HOUR // so long after a new food he knows that it did not harm him
const CHILLED = 12 // of his warmth: this wakes him
const UNEASY = 25 // so much fear keeps him awake
const SHIVERS = 35, WARMS = 1 // so cold that he cannot sit still, and how much warmer he must get to stay
const IN_RAIN = 'You sat in the rain, with no roof over you.', BED_IN_RAIN = 6 // metres that he goes to his bed when it rains on him
const DAMP = 0.1, AT_FIRE = 3 // of his fur, and metres: he dries himself
const WET = 0.4, SOAKED = 0.6 // of his fur: he feels that he is wet, and rain that falls on him wakes him
/** What the weather did to him in his sleep. It stands in what happened, so the state needs no field for it. */
const FELL = /^Slept in the (rain|snow)$/
/** The first time in an evening that he lies down without his bed. He can still get up. */
const LAY = 'Lay down on the bare ', EVENING = 6 * HOUR, BED_NEAR = 20, BED_KNOWN = 60
const STILL = 45 // minutes that he lies there when no sleep comes
const LIES_WITH = 30 // the same when something that happened keeps him awake
const LONGER = 45 // only with "evening": so many minutes more he lies there each time, from his third try in one evening or night on
/** Hours, only with "evening". From LONG on he sleeps through to the first light. Between EARLY and then he only naps, or lies awake when he is not tired: a nap is shorter than any part of a night, see howWas() in night.ts. */
const EARLY = EVE, LONG = 21, NAP = 0.8
/** Small things that lie round the spot where he wakes up for the first time. */
const THINGS = [['cap', 'red cap'], ['spoon', 'tin spoon'], ['stone', 'smooth stone'], ['feather', 'blue feather'], ['marble', 'glass marble'], ['cone', 'pine cone']] as const
function startItems([mx, mz]: Pt): Item[] {
  const { rnd } = numbers(6 + openedLand().seed), out: Item[] = []
  for (let i = 0; i < 600 && out.length < THINGS.length; i++) {
    const a = rnd() * 6.283, r = 3 + out.length * 2 + 3 * rnd(), x = Math.round((mx + Math.cos(a) * r) * 100) / 100, z = Math.round((mz + Math.sin(a) * r) * 100) / 100
    if (blocked(x, z) || blocked(x + 0.4, z) || blocked(x - 0.4, z) || waterNear(x, z, 0.6)) continue
    const end = findPath([mx, mz], [x, z]).at(-1)!
    if (Math.hypot(end[0] - x, end[1] - z) < 0.1) out.push({ id: THINGS[out.length]![0], name: THINGS[out.length]![1], x, z })
  }
  return out
}

/** A life from the time when he had a house from the start does not fit here. It is not changed, and nothing is written. */
export function refuseOld(dir: string) {
  let s: Partial<State>
  try { s = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as Partial<State> } catch { return } // no world, or a broken one: heal() looks after that
  if (s.began !== 'with nothing') throw new Error(`The life in ${dir} is from before: there he had a house from the start. This version begins with nothing, and it cannot go on with that life. Nothing was changed. Start with an empty folder (DATA_DIR=/another/folder), or move the old one away.`)
  if (!s.land) throw new Error(noLand(dir))
}

const MOST_UNHEARD = 10 // words that wait until his mind can hear them
const LOOKS = 30, AHEAD_EVERY = 100 // milliseconds between two slices of a search, and of the work on the land round him
/** One slice of long work, so that the program never stands still for long. undefined: there is more to do. */
function inSlice<T>(work: Work<T>, ms = 20): T | undefined {
  const cpu = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
  for (const from = cpu(); ;) { const r = work.next(); if (r.done) return r.value; if (cpu() - from >= ms) return undefined }
}

/** The first metres of a way, or all of it. */
function some(path: Pt[], metres: number): Pt[] {
  for (let i = 1, left = metres; i < path.length; i++) {
    const [a, b] = path[i - 1]!, [c, d] = path[i]!, long = Math.hypot(c - a, d - b)
    if (long > left) return [...path.slice(0, i), [a + ((c - a) * left) / long, b + ((d - b) * left) / long]]
    left -= long
  }
  return path
}

/** The large stones of the veins become solid when "matter" goes on. If he stands in one just then, he stands beside it, and a way through one ends where he is. */
function beside(s: State): State {
  if (!grows('matter')) return s
  const a = s.activity, p = a.kind === 'walk' ? poseAt(s, s.body.at) : s, out = outOfStone([p.x, p.z], a.kind === 'walk' ? a.path : [], walkable(s.built))
  return out ? { ...s, x: out.at[0], z: out.at[1], ...(a.kind === 'walk' && { heading: p.heading, activity: { kind: 'idle' as const } }) } : s
}

/** The world. Only the raccoon changes it. A window gets a copy and has no way in. Emits "change". */
export class World extends EventEmitter {
  state: State
  wild!: Wild
  #file: string
  #timer: (() => void) | undefined
  #waiting: (() => void) | undefined
  #byItself = ''
  #dozed = false // he fell asleep in a rest, and hears it when he wakes
  #pulse: (() => void) | undefined
  #dir: string
  #diary!: Diary
  #soft = false
  #full = false // the disk took nothing at the last save
  #looked = 0
  now: () => number
  #believe: () => boolean
  readonly clock: Clock
  /** So far his time is ahead of the real one: see time.ts. */
  get ahead() { return this.clock.ahead ?? 0 }
  pauses = false // on at a start, and later when the computer itself can fall asleep. A test that sets the clock forward has it off
  /** Building, cooking, writing and the rest of the work with the paws. */
  readonly making: Making
  /** What the flags of "grow" add. Without them it is empty. */
  grown: Grown
  #body: Body
  #judge?: (book: LawBook, matter: Matter) => Judge
  /** The places with a story, and what he does there. */
  readonly stories: Stories
  habits!: HabitKeeper
  mortal = true // off when he has no mind: the body that moves by chance cannot look after his life. Then nothing harms him, and he gets no older
  busy = false // his mind has a thought, or does what it decided

  constructor(dir: string, now: () => number = Date.now, clock: Clock = real) {
    super()
    refuseOld(dir)
    mustBeReady(dir)
    const time = steady(now)
    this.now = time.now
    this.#believe = time.believe
    this.clock = clock
    mkdirSync(dir, { recursive: true })
    this.#dir = dir
    const w = this
    const body: Body = this.#body = {
      get state() { return w.state }, now: () => w.now(), changed: e => w.changed(e), heavy: () => w.making.heavy(), blocked: (x, z) => walkable(w.state.built).blocked(x, z), face: p => w.#face(p),
      start: a => { w.state.activity = a; w.#arm(); w.changed() }, proud: n => w.#proud(n), touch: (n, cause) => w.#touch(n, cause), enjoy: (n, m, id) => w.#enjoy(n, m, id),
      get grown() { return w.grown }, get wild() { return w.wild }, tries: () => w.making.tries, go: (to, ask) => (typeof to !== 'string' ? w.goTo(to) : !ask ? w.walkTo(to) : w.place(to) ?? w.#homeCalled(to) ? '' : undefined),
    }
    this.grown = this.#grow() // before his files are read: they can name new kinds
    this.making = new Making(body, dir)
    this.stories = new Stories(body, this.making.tries)
    this.making.wall = () => this.stories.draws()
    this.#file = join(dir, 'world.json')
    this.state = agree(dir, this.#load())
    this.#go()
  }
  #grow() { return new Grown(this.#dir, this.now(), (what, it) => this.emit(what, it), this.#body) }
  /** Makes the judge, when he has a mind that pays for it and the flag is on. */
  judged(judge = this.#judge) { this.#judge = judge; const { book, matters } = this.grown; if (judge && book && grows('judge')) this.grown.judge = judge(book, matters!.matter) }
  #go() {
    const { pauses } = this
    this.grown.by('boat', p => { p.helm = { walk: (to, name, face) => this.#walk(to, name, face), strange: text => { this.state.news = [...this.state.news, text].slice(-6); this.#stir(); this.changed() }, walks: () => this.wild.walks() } })
    this.grown.feels?.opened(this.state, this.now())
    this.grown.ties?.before(this.state, this.grown.feels?.looks ?? {}, this.now())
    this.#diary = new Diary(this.#dir)
    this.state.diary = this.#diary.near(this.state.diary) // a life from before the shelf has all of it in the state
    this.habits = new HabitKeeper(this); this.habits.joins(this.grown.ties?.habits)
    this.grown.ties?.onTended((tie, how, at) => this.habits.tended(tie, how, at))
    this.pauses = true
    this.#live()
    this.pauses = pauses
    this.#arm()
    this.#beat()
    this.#scout()
    this.wild = new Wild(this, (name, much) => this.#enjoy(name, much), () => this.#stir(), name => this.making.tries.takeFood(name))
  }
  /** His files are others now, because he came back from death. So all that is held here is read again, as at a start. */
  again() {
    this.stop()
    const money = this.grown.end()
    this.#byItself = ''; this.#finds = {}; this.tried = []; this.#looked = 0; this.#told = () => {}
    this.grown = this.#grow(); if (money) this.grown.book?.carry(money); this.judged()
    this.state = agree(this.#dir, this.#load())
    this.#go()
    this.changed()
  }
  /** The guardian angel: his life is in danger, and he is out of it. It throws when he is not in danger, so his normal life stays his own. */
  heal() {
    this.#live()
    this.#helped(() => heal(this.state, this.now()))
    this.#arm()
    this.changed()
  }

  /** When this puts something into his belly, no older meal is the last one that filled it. */
  #helped(by: () => State) { const { food } = this.state.body; this.state = by(); if (this.state.body.food > food) this.grown.feels?.filled(); this.#needed() }
  /** Brings the steps of his needs to now. When a bad time is over, that is an event. */
  #needed() { const { needs } = this.grown, was = needs?.step ?? 0, over = needs?.goesOn(this.state, this.now()); if (over) this.changed(over); if (needs && was < 4 && needs.step === 4) this.#stir() } // who is afraid to die looks up from his work
  /** His worst need now, how he looks after a thing of his by himself, and what he depends on. All of it only with "needs". */
  worst(): Worst | undefined { return this.grown.needs?.worst }
  tend(tie: string): Tending | undefined { const { ties } = this.grown; return ties && tending(this, ties, tie, true) }
  tieOf(tie: string): Tie | undefined { return this.grown.ties?.byId(tie) }
  /** The guardian angel meets one of his needs, or all. He feels it, and he does not know from where it comes. */
  give(what: Gift) {
    this.#live()
    this.#helped(() => give(this.state, what, this.now()))
    this.#arm()
    this.changed()
  }

  /** The guardian angel ends his sleep. He does not know why he is awake, and for some hours he cannot sleep again. dreamed: he had a dream in this sleep. */
  wake(dreamed = false) {
    const a = this.asleep('he cannot wake up'), s = this.state, now = this.now()
    if (!s.woke) s.born = now // the night before his first morning: then his life begins here, and today is his day 1
    a.short = this.#lost(a, now)
    a.until = now
    this.#byItself = `All at once you are awake${dreamed ? ', in the middle of a dream' : ''}. You do not know what woke you.`
    this.#startled = true
    this.#finish()
  }
  /** His sleep, or an error that says why the guardian angel can do nothing with it. so: what cannot be now. */
  asleep(so: string) { this.canBe(so, true); return this.state.activity as Extract<State['activity'], { kind: 'sleep' }> }
  /** The same, also while he is awake. */
  canBe(so: string, asleep = false): void {
    this.#live()
    if (this.state.waits?.why === 'off') this.canAct() // the program was off, and now it runs again
    const { activity: a, died, waits } = this.state
    if (died || (asleep && a.kind !== 'sleep')) throw new Error(died ? 'He is dead.' : 'He does not sleep.')
    if (waits) throw new Error(`His body waits now, so ${so}.`)
  }
  /** Only with "evening": he is worn out, ill, weak or cold, or something hurts. Then his night begins as early as he wants. */
  #worn(now: number): boolean {
    const s = this.state, b = s.body, up = s.events.findLast(e => isDeed('Woke up', e.text)), nap = !!up && hourOf(up.at) > EARLY && hourOf(up.at) < LONG // what broke off a nap took nothing from his night
    return stepOf(s) !== 'well' || !!b.sick || b.health < LOW || b.warm < EDGES.warm[0]! || !!this.grown.needs?.quiet || (cutShort(s) && !nap) || needs(s, now).sleep < EDGES.sleep[1]!
  }
  /** From which hour on his night can begin. early: the hour without "evening". */
  #nightFrom(early: number, now: number): number { return grows('evening') && !this.#worn(now) ? LONG : early }
  #tried = { night: 0, n: 0, lies: 0 } // lies: since then he lies there for longer
  /** Only with "evening": he only wants to sleep, and no sleep comes. Two times he looks up soon. After that he stays there, longer each time, until his sleep can come. Minutes, or 0: as at each other hour. slept: he can sleep when he has been awake for some hours, and else when his night begins. */
  #tries(now: number, slept: boolean): number {
    const h = hourOf(now), s = this.state
    if (!grows('evening') || (h < EARLY && h >= lightHours(now, s).from)) return 0
    const night = dayOf(now) - (h < EARLY ? 1 : 0), n = this.#tried.night === night ? this.#tried.n + 1 : 1; this.#tried = { night, n, lies: n < 3 ? 0 : now }
    const can = (slept ? LIES_AWAKE - awakeHours(s, now) : LONG - h) * 60
    return n < 3 ? 0 : Math.max(LIES, can > 0 ? Math.min((n - 2) * LONGER, can + 1) : LONGER)
  }
  /** With "evening": he sits at his fire when the day is over. There his legs are still. */
  #byFire(now: number): boolean { const s = this.state; return grows('evening') && (hourOf(now) >= BEDTIME || hourOf(now) < 5) && s.fires.some(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < AT_FIRE) }
  #startled = false
  #hungry = false // the hunger ends this sleep
  /** The sleep that he does not get: he stays as tired as he still is. */
  #lost(a: { start: number; until: number; short?: number }, at: number) {
    // Who sleeps on until the first light has all his rest before it. What comes after that is no loss.
    if (a.short && grows('evening')) return Math.max(0, awakeHours(this.state, a.start) / PER_SLEEP - (at - a.start) / HOUR) // a nap, only with "evening"
    if (grows('sense')) { const hours = awakeHours(this.state, a.start), whole = Math.min(a.until - a.start, (hours / PER_SLEEP) * HOUR); return whole > 0 ? (hours * Math.max(0, a.start + whole - at)) / whole / PER_SLEEP : 0 }
    return a.until > a.start ? (awakeHours(this.state, a.start) * Math.max(0, a.until - at)) / (a.until - a.start) / PER_SLEEP : 0
  }

  #load(): State {
    let text: string
    try { text = readFileSync(this.#file, 'utf8') } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      const land = newLand(this.#dir)
      openLand(land); putFelled(); if (!grows('birch')) putGrove()
      return {
        ...this.#fresh(), born: this.now(), x: land.at[0], z: land.at[1], heading: 0.3, activity: { kind: 'idle' }, holding: null, woke: this.now(), ate: this.now(),
        items: startItems(land.at), said: null, diary: [], events: [], lastThought: null,
      }
    }
    const s = JSON.parse(text) as State
    s.land.clear ??= lived(s) // before the places with a story come into his land for the first time
    openLand(s.land); putFelled(s.woods); if (!grows('birch')) putGrove()
    s.watched = false // no window is open yet
    const now = beside({ ...this.#fresh(), ...s, body: { ...freshBody(this.now()), ...s.body } }), his = this.grown.by('boat', p => p.opens(now))
    if (!his) delete now.afloat // without "boat" he stands on dry land, as the file says
    return his ?? now
  }

  /** What a new world has. A record that is older than a part of the state takes that part from here. */
  empty() { return this.#fresh() }
  #fresh() {
    const now = this.now()
    return {
      version: VERSION,
      land: openedLand(),
      relieved: now,
      washed: now,
      fun: { at: now, level: 70 },
      known: {},
      drank: now,
      body: freshBody(now),
      rows: [] as Row[],
      drawings: [],
      heard: [],
      unheard: [],
      watched: false,
      mood: { at: now, level: 62 },
      feeling: null,
      wild: freshWild(now),
      name: '',
      slept: 0,
      waits: null,
      away: 0,
      died: null,
      brink: 0 as const,
      back: [],
      glow: 0,
      habits: freshHabits(),
      seen: freshSeen(),
      time: 8 as const,
      began: 'with nothing' as const,
      ...Making.fresh(),
    }
  }

  /** A new life begins in the morning. At another hour he lies in the grass and sleeps until then, and day 1 is that morning. */
  begin() {
    const s = this.state, now = this.now(), h = hourOf(now)
    if (s.events.length || s.lastThought || s.activity.kind !== 'idle' || (h >= 6 && h < 10)) return
    s.born = now + until(6.8, now)
    s.woke = 0
    s.activity = { kind: 'sleep', start: now, until: s.born, bed: false }
    this.#arm()
    this.changed()
  }

  /** Brings the body, the fire and the plants to this moment. */
  #live() {
    this.#believe()
    const ahead = this.state.body.at - this.now()
    // The clock of the computer was wrong and is right again: see steady(). Else his body would stand still until that time
    if (ahead > AHEAD) {
      this.state = wentBack(this.state, this.now(), ahead)
      this.emit('wentBack', this.now(), ahead)
      this.grown.drives?.wentBack(this.now(), ahead)
      this.grown.feels?.wentBack(this.now(), ahead)
      this.grown.needs?.wentBack(this.now(), ahead)
      this.grown.ties?.wentBack(this.now(), ahead)
      this.grown.wentBack(this.now(), ahead)
      this.#looked = Math.min(this.#looked, this.now())
    }
    if (this.state.afloat && !this.grown.by('boat', () => true)) { const { afloat, ...s } = this.state; this.state = { ...s, x: afloat.shore[0], z: afloat.shore[1], activity: { kind: 'idle' } }; this.#arm() } // that part of the program broke, and nothing else can bring him back from the water
    if (!this.state.woke) return void (this.state.body.at = this.now()) // he has not begun yet
    if (this.state.died) return void (this.state = live(this.state, this.now())) // the weather and the plants go on without him
    const from = this.state.body.at, now = this.now(), a = this.state.activity
    if (this.state.waits || (this.pauses && now - from > GAP)) { this.grown.drives?.held(now - from); this.grown.needs?.held(now - from); this.grown.held(now - from) }
    if (this.pauses && now - from > GAP && !((a.kind === 'sleep' || a.kind === 'rest') && now - a.until < GAP)) this.#sleptThrough(from, now)
    if (this.pauses && now - from > STEP + MINUTE) this.cannotAct('off', from) // no sign of life for longer than between two beats
    else if (this.pauses && !this.wild) this.state = held(this.state, now) // a short stop of the program is no time for him either
    const was = this.state.body.sick
    this.#seeing()
    const before = this.state.body
    this.state = live(this.state, this.now())
    if (!this.mortal && !this.state.waits) { this.state.body = spared(this.state.body, before); this.state.away += this.state.body.at - before.at }
    if (over(this.state)) return this.#die()
    const turn = this.state.waits ? undefined : turned(this.state, now)
    if (turn) {
      this.changed(turn.event)
      if (turn.wakes && this.state.activity === a) { if (a.kind === 'sleep' && a.until - now > HOUR / 2) { a.short = this.#lost(a, now); a.until = now; this.#byItself = 'Your body woke you.'; this.#arm() } else this.#stir() }
    }
    const at = this.now(), b = this.state.body
    const free = this.state.activity === a && !this.state.waits, short = () => (a.kind === 'sleep' ? this.#lost(a, at) : 0)
    if (a.kind === 'sleep' && free && b.warm < CHILLED && at - a.start > 1.5 * HOUR && a.until - at > HOUR / 2) { // nobody sleeps on while he freezes
      a.short = short()
      a.until = at
      this.#byItself = 'The cold woke you.'
      this.#arm()
    } else if (free && (a.kind === 'sleep' || (a.kind === 'rest' && !a.deep)) && stepOf(this.state) === 'dying') { // nobody sleeps or rests into death. When it heals him, nothing wakes him
      const left = ends(b, roundAt(this.state, at, this.state)) * HOUR
      if (left < Infinity && at - a.start > Math.min(1.5 * HOUR, left) && a.until - at > Math.min(HOUR / 2, left / 2)) {
        if (a.kind === 'sleep') a.short = short()
        a.until = at
        this.#byItself = a.kind === 'sleep' ? 'Your body woke you.' : 'Your body did not let you rest any longer.'
        this.#arm()
      }
    }
    if (a.kind === 'rest' && !a.deep && this.state.activity === a && free && b.warm < SHIVERS && !b.sick && stepOf(this.state) === 'well' && at - a.start >= HOUR / 6 && a.until - at > MINUTE && b.warm - (this.#satAt(a.start) ?? -Infinity) < WARMS) { // who shivers does not sit still for long, if it does not get better
      a.until = at
      this.#byItself = 'You shivered, and you could not sit still any longer.'
      this.#arm()
    }
    if (a.kind === 'rest' && free && this.state.activity === a && this.#dozes(a, at)) { this.#dozed = true; this.sleep() }
    if (a.kind === 'sleep' && free && b.wet > WET) this.#rainsOn(a, before.wet, b.wet, at)
    if (a.kind === 'rest' && free && this.state.activity === a) this.#sitsInRain(a, before.wet, b.wet, at)
    if (!was !== !this.state.body.sick) { this.#touch(was ? 8 : -15); this.changed(was ? 'Was well again' : 'Became ill') }
    this.#wellAfter(now)
    this.making.tries.traps()
    this.#shelters(before.warm, at - from)
    this.#needed()
    this.#hungers()
    this.#upAgain()
    this.#stretches()
    this.grown.pulse(this.state, this.now())
  }
  /** With "sense": he lies in his bed in the dark for a long time, nothing hurts him or keeps him awake, and his body can sleep: then he falls asleep. A rest of an hour or less is on purpose, and he stays awake in it. Within an hour of a voice he listens, and stays awake too. */
  #dozes(a: { start: number; until: number; deep?: true; on?: string }, now: number): boolean {
    const s = this.state, b = s.body, h = hourOf(now), awake = awakeHours(s, now)
    if (!grows('sense') || a.deep || s.waits || s.died || !s.woke || a.until - a.start <= HOUR || now - a.start < HOUR / 2 || a.until - now < MINUTE || isLight(now, s) || !(h >= this.#nightFrom(NIGHT, now) || h < 5 || (h >= this.#nightFrom(BEDTIME, now) && awake >= TIRED * PER_SLEEP)) || awake < LIES_AWAKE || wideAwake(s, now) || now - (s.heard.at(-1) ?? -Infinity) < HOUR) return false
    return !!restsOn(s, s, a.on) && stepOf(s) === 'well' && !b.sick && b.warm >= SHIVERS && b.fear < UNEASY && b.calm >= LOW && !this.grown.needs?.all.some(o => o.step >= 3) && roundAt(s, now, s).rain <= 0.05
  }
  /** With "sense": his hunger begins to hurt in a long rest, and it ends the rest. Only at that moment: who lies down again with the same pain can rest. */
  #hungers() {
    const a = this.state.activity, now = this.now()
    if (a.kind === 'sleep') return this.#hungerWakes(a, now)
    if (!grows('sense') || a.kind !== 'rest' || a.deep || this.state.waits || this.state.died || a.until - now < HOUR / 3) return
    if (!this.grown.needs?.all.some(o => o.key === 'food' && o.step === 3 && !o.guess && o.since > a.start && now - o.since < HOUR / 2)) return
    a.until = now
    this.#byItself = 'The hunger did not let you rest any longer.'
    this.#arm()
  }
  /** With "sense": by day, while his life is not in order yet, he sits for an hour of his day and then looks up. Then he can do something, or sit down again. Who is ill, hurt, afraid or tired rests as long as he wants, and who waits under a roof for the rain to end too. */
  #upAgain() {
    const a = this.state.activity, now = this.now(), s = this.state, b = s.body
    if (!grows('sense') || a.kind !== 'rest' || a.deep || s.waits || s.died || now - a.start < HOUR || a.until - now < HOUR / 6 || !isLight(now, s) || this.#byFire(now)) return
    if (stepOf(s) !== 'well' || b.sick || b.health < LOW || b.calm < LOW || b.fear >= UNEASY || b.warm < SHIVERS || awakeHours(s, now) >= TIRED * PER_SLEEP || ((rainAt(now, s) > 0.05 || snowfall(now, s) > 0.05) && !this.#rainedOn(now))) return
    const of = missing(s, this.grown.needs?.stores)
    if (!of.length) return
    a.until = now
    this.#byItself = `${this.#rainedOn(now) ? `${IN_RAIN} ` : ''}${satLong(of)}`
    this.#arm()
  }
  /** With "restless": he slept enough, and he has sat for long. Who is ill, hurt, afraid, cold or tired rests as long as he wants, who can fall asleep in his night does, and who waits under a roof for the rain to end does too. */
  #stretches() {
    const a = this.state.activity, now = this.now(), s = this.state, b = s.body
    if (!grows('restless') || a.kind !== 'rest' || a.deep || s.waits || s.died) return
    const h = hourOf(now), falls = (h >= this.#nightFrom(NIGHT, now) || h < 5) && awakeHours(s, now) >= LIES_AWAKE && now - a.start < 0.6 * HOUR // see #dozes(): in his bed he falls asleep first
    if (falls || a.start === this.#tried.lies || a.until - now <= MINUTE || this.#needsRest(now) || this.#byFire(now)) return
    const says = feels(s.events, a.start, now, this.#seat?.start === a.start && this.#seat.how === 'good')
    if (!says) return
    a.until = now
    const of = says.first && isLight(now, s) ? missing(s, this.grown.needs?.stores) : [] // as in #upAgain(), which comes too late now
    this.#byItself = `${this.#rainedOn(now) ? `${IN_RAIN} ` : ''}${says.text}${of.length ? ` ${list(of).replace(/^./, c => c.toUpperCase())}.` : ''}`
    this.#arm()
  }
  /** His body or the weather wants him to sit: he is weak, ill, hurt, afraid, cold or tired, or he waits under a roof for the rain to end. */
  #needsRest(now: number): boolean {
    const s = this.state, b = s.body
    return stepOf(s) !== 'well' || !!b.sick || b.health < LOW || b.calm < LOW || b.fear >= UNEASY || b.warm < SHIVERS || needs(s, now).sleep <= EDGES.sleep[0]! || ((rainAt(now, s) > 0.05 || snowfall(now, s) > 0.05) && !this.#rainedOn(now))
  }
  #seat?: { start: number; how: 'good' | 'short' | 'up' } // how he sat down for this rest. After a new start of the program it is a short one
  /** With "restless": so many minutes he sits now. By day, when he is at ease and has rested much in these hours, his legs do not let him sit down again. Who dries his fur at a fire stays as long as he wants. */
  #sits(minutes: number, now: number): number {
    const s = this.state, fire = s.fires.some(f => f.until > now && Math.hypot(f.x - s.x, f.z - s.z) < AT_FIRE), food = (h: State['heaps'][number]) => Object.keys(h.has).some(k => stuff(k).food)
    if (!grows('restless') || s.waits || s.died) return minutes
    const how = sitsDown(s.events, now, this.wild.company || (fire && s.heaps.some(h => food(h) && s.built.some(b => b.id === h.in && hangsOn(b) && distanceTo(b, s.x, s.z) < AT_FIRE)))), dries = fire && (s.body.wet > DAMP || (s.wears?.wet ?? 0) > DAMP)
    this.#seat = { start: now, how: how === 'up' && (minutes <= UP || dries || !isLight(now, s) || !atEase(s, now) || this.#needsRest(now)) ? 'short' : how }
    return this.#seat.how === 'up' ? Math.min(minutes, UP) : minutes
  }
  /** With "sense": hunger that begins to hurt in his sleep wakes him, or an almost empty belly. One time in a night, not near the end of his sleep, and after it he can sleep on. */
  #hungerWakes(a: { start: number; until: number; short?: number }, now: number) {
    const s = this.state, { food } = s.body
    if (!grows('sense') || !this.mortal || s.waits || s.died || !s.woke || now - a.start < 1.5 * HOUR || a.until - now < HOUR || s.events.some(e => HUNGRY.test(e.text) && now - e.at < DAY / 2)) return
    if (food >= EMPTY && !(food < HURTS && this.#lay?.start === a.start && this.#lay.food >= HURTS)) return
    a.short = this.#lost(a, now)
    a.until = now
    this.#byItself = 'The hunger woke you.'
    this.#hungry = true
    this.#arm()
  }
  /** What kept him warm and dry since the last look: the thing that did it is worth more to him. */
  #shelters(warm: number, ms: number) {
    const { ties, needs } = this.grown, s = this.state, now = this.now()
    if (!ties || s.died) return
    const p = poseAt(s, now), r = roundAt(s, now, p), fire = r.fire > 0 && s.body.warm > warm ? s.fires.filter(f => f.until > now - MINUTE).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] : undefined
    ties.sheltered(s, r, Math.min(ms, STEP) / HOUR, now)
    if (fire) needs?.helped('warm', 'the fire', s.body.warm - warm, now, ties.byId(fire.id))
  }
  /** He gets up and is still cold: he feels what the rest did for him. */
  #satCold(was: number | undefined, on?: string) {
    const b = this.state.body, more = b.warm - (was ?? b.warm)
    if (was === undefined || b.warm >= 45 || b.sick) return
    const how = more >= WARMS ? `You are ${more < 5 ? 'a little ' : ''}warmer than when you sat down, but you are still cold.` : `You are ${more < -1 ? 'colder than' : 'as cold as'} when you sat down.${on ? ` Less of the cold came up from the ground through the ${on}, but ${b.wet > 0.3 ? 'your fur is wet' : 'the air is cold'}.` : ''}`
    this.#byItself = `${this.#byItself} ${how}`.trim()
  }
  /** Rain or snow falls on him while he sleeps. It wakes him when his fur gets really wet, and not again in the same rain: then it is wet already. */
  #rainsOn(a: Extract<State['activity'], { kind: 'sleep' }>, was: number, wet: number, at: number) {
    const s = this.state, p = poseAt(s, at), r = roundAt(s, at, p), what = snowfall(at, s) > 0 ? 'snow' : 'rain'
    if (r.rain <= 0.05) return
    if (!this.#fell(a.start)) this.changed(`Slept in the ${what}`)
    if (was > SOAKED || wet <= SOAKED || r.roof >= 0.5 || a.until - at <= HOUR / 2) return
    a.short = this.#lost(a, at)
    a.until = at
    this.#byItself = `The ${what} woke you. ${homeAt(s.built, p.x, p.z)?.parts.some(b => b.what === 'cover' || b.what === 'roof') ? `It came through the ${roofAbove(s.built, p.x, p.z)} and fell on your face.` : 'No roof was over you, and it fell on your face.'}`
    this.#arm()
  }
  /** With "sense": he sits in the open and his fur gets really wet. He feels it and gets up, one time in a rain, as in his sleep. */
  #sitsInRain(a: { until: number; deep?: true }, was: number, wet: number, at: number) {
    if (!grows('sense') || a.deep || was > SOAKED || wet <= SOAKED || a.until - at < MINUTE || !this.#rainedOn(at)) return
    a.until = at
    this.#byItself = `${IN_RAIN} Your fur is wet through.`
    this.#arm()
  }
  /** Rain or snow reaches him where he is, and no roof keeps most of it off him. */
  #rainedOn(now: number): boolean { const r = roundAt(this.state, now, poseAt(this.state, now)); return r.roof < 0.5 && (r.rain > 0.05 || snowfall(now, this.state) > 0.05) }
  /** What fell on him since then in his sleep. */
  #fell(since: number) { return FELL.exec(this.state.events.findLast(e => e.at >= since && isDeed(FELL, e.text))?.text ?? '')?.[1] }
  /** Some hours after he ate something for the first time, he knows that it did him no harm. */
  #wellAfter(now: number) {
    const k = this.state.known
    for (const [name, at] of Object.entries(k)) {
      const what = name.startsWith('ate ') && name.slice(4)
      if (!what || !STUFF[what] || k[`well ${what}`] || (k[`ill ${what}`] ?? 0) >= at || now - at < KNOWS_AFTER) continue
      k[`well ${what}`] = now
      this.changed(`Was well after eating ${plainOf(what)} for the first time`)
    }
  }
  /** The end of his life. After it nobody thinks, nothing is asked from Claude, and only the land goes on. */
  #die() {
    this.grown.by('ride', r => r.ends()) // he lies on ground where he can stand, and the horse steps aside
    this.#home()
    this.state = die(this.#dir, this.state, this.now())
    this.grown.by('cart', c => c.settle()) // what he pulled stands where he came to
    this.habits.stop()
    this.#timer?.()
    this.changed(`Died of ${this.state.died!.why}`)
    this.emit('died')
    const done = this.#waiting
    this.#waiting = undefined
    done?.()
  }
  /** The computer was asleep or off. For him it was a sleep in his bed. */
  #sleptThrough(from: number, now: number) {
    this.#home()
    this.grown.by('ride', r => r.ends()) // nobody sleeps on the back of a horse
    const was = this.state.activity.kind, left = leftOf(this.state.activity), had = new Set(this.state.events), bed = this.#nest()
    this.state = sleptThrough(this.state, from, now)
    this.state.away += now - from
    this.state.habits.doing = null
    if (left) this.#wasBack(left)
    else if (was !== 'idle') this.#finish()
    if (was !== 'sleep' && this.state.activity.kind === 'idle') {
      for (const e of this.state.events) if (!had.has(e)) e.at = from // what he had begun ended before the sleep
      if (bed) { Object.assign(this.state, { x: bed.stand[0], z: bed.stand[1] }); this.#face(bed.at) }
      this.state.events.push({ at: from, text: bed ? `Went to sleep in the ${bed.name}` : 'Fell asleep' })
      this.changed('Woke up')
    }
    this.#byItself = `You slept ${howLong(now - from)}.`
  }
  /** He was behind a tree or on the way back from it when the program ended. He did what he went for, and he is back before he sleeps. */
  #wasBack(left: Spot) {
    const s = this.state, a = s.activity
    if (a.kind === 'walk' && a.relief) { const [x, z] = a.path.at(-1)!; Object.assign(s, { x, z }) }
    if (a.kind === 'toilet' || (a.kind === 'walk' && a.relief)) { const now = this.now(); s.activity = { kind: 'toilet', start: now, until: now }; this.#finish() }
    if (!this.state.died) Object.assign(this.state, { x: left.x, z: left.z, heading: left.heading, activity: { kind: 'idle' } }) // #finish can put another state here
  }
  /** Where he sleeps when nothing keeps him: his bed, else his home. */
  #nest(): Place | undefined {
    const all = placesOf(this.state), own = grows('sense') ? this.#homeBed() : undefined
    if (own) return all.find(p => p.name === own.name && p.at[0] === own.x && p.at[1] === own.z)
    const bed = this.state.built.find(b => (b.what === 'bed' || b.what === 'bed of leaves') && !b.held && b.left <= 0), home = homesOf(this.state.built)[0]; return bed ? all.find(p => p.at[0] === bed.x && p.at[1] === bed.z) : home && all.find(p => p.at[0] === home.x && p.at[1] === home.z)
  }
  /** The bed in his home, also one of leaves or grass that is not done yet: it carries him. A home with a roof comes first, then the nearest. */
  #homeBed() {
    const s = this.state, far = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z)
    const beds = s.built.filter(b => isBed(b) && (b.left <= 0 || b.what === 'bed of leaves')).flatMap(b => { const home = homeAt(s.built, b.x, b.z, 0.5); return home ? [{ b, home }] : [] })
    return beds.sort((p, q) => Number(roofed(q.home)) - Number(roofed(p.home)) || far(p.home) - far(q.home) || p.b.left / p.b.work - q.b.left / q.b.work || Number(q.b.what === 'bed') - Number(p.b.what === 'bed'))[0]?.b
  }
  /** What he saw since the last look goes into what he knows. */
  #seeing() { const now = this.now(), s = this.state, had = s.seen.news; s.seen = looked(s, this.#looked, now); const first = this.grown.meets(s.seen.things, now); if (first.length) s.news = [...s.news, ...first].slice(-6); this.#looked = now; for (const n of s.seen.news) { const d = had.includes(n) ? undefined : slopeOf(n); if (d) this.changed(`Saw a ${slopeName(d)} far away`) } this.stories.pass() }
  #lay?: { start: number; food: number } // how full he was when he fell asleep. After a new start of the program nobody knows it
  #sat?: { start: number; warm: number } // how warm he was when he sat down. After a new start of the program nobody knows it
  #satAt(start: number) { return this.#sat?.start === start ? this.#sat.warm : undefined }
  #beat() { this.#pulse = this.clock.after(STEP, () => { this.#live(); this.changed(); this.#beat() }) }

  /** What a window and his own eyes get of the ground that he changed: { ground }, or nothing without the flag. */
  get ground(): { ground?: Grounds } { const { earth } = this.grown, now = this.now(); if (!earth) return {}; const p = poseAt(this.state, now); return { ground: earth.view(p.x, p.z, now) } }

  /** What a window and his own eyes get of the parts that stand in the land: { next }, or nothing. */
  get next() { return this.grown.next }

  save() { this.grown.save(this.state, () => save(this.#file, this.#ashore(this.#plain()))) }
  /** On the water his file says that he stands on dry land: see boat.ts. */
  #ashore(s: State): State { if (!s.afloat) return s; const { afloat: _, ...dry } = s; return this.grown.by('boat', p => p.plain(s)) ?? { ...dry, x: s.afloat.shore[0], z: s.afloat.shore[1], activity: { kind: 'idle' } } }
  /** Back to dry land at once. near: the nearest one. */
  #home(near = false) { return this.state.afloat ? this.grown.by('boat', p => p.sailing.home(near)) : undefined }
  /** As a program from before "needs" can read it. Without "needs" it is the state itself. */
  #plain(): State { const { ties } = this.grown; if (!ties) return this.state; const [habits, his] = this.habits.apart(); ties.keeps(his); return { ...this.state, habits } }
  /** No hour of his life may be lost, so while the disk takes nothing, his body waits. */
  #kept() {
    if (!unsaved()) { this.#full = false; this.canAct() } else if (!this.state.waits) { this.#full = true; this.state.waits = { why: 'errors', since: this.now() } }
  }

  changed(event?: string) {
    const a = this.state.activity
    if (a.kind === 'idle') a.start ??= this.now()
    if (event) {
      event = sayable(event)
      queueMicrotask(() => this.emit('event', event))
      this.state.events.push({ at: this.now(), text: event })
      // The moment when he lay down last stays: without it his day would not be sorted, and it would be lost.
      const { events } = this.state, lay = events.findLastIndex(e => isDeed(LAY_DOWN, e.text)), over = events.length - KEEP_EVENTS
      if (over > 0) this.state.events = lay >= 0 && lay < over ? [events[lay]!, ...events.slice(over + 1)] : events.slice(over)
      this.habits.saw(event)
      this.grown.feels?.saw(event, this.state)
    }
    this.grown.feels?.goods(this.state)
    this.grown.pulse(this.state, this.now(), event)
    this.save()
    if (unsaved() || this.#full) this.#kept()
    this.emit('change')
  }

  /** Ends what the body does when its time has come. */
  #arm() {
    if (this.state.died) return void this.#timer?.()
    placeOf(this.state) // chosen now, before other things come and go
    const a = this.state.activity // the old timer stays until all that can break is over. Else his body could be without one
    const left = (a.kind === 'walk' ? walkEnd(a) : a.kind === 'idle' ? Math.min(this.state.woke + DROPS * HOUR, this.state.relieved + BURSTS * HOUR) : a.until) - this.now()
    this.#timer?.()
    this.#timer = this.clock.after(Math.max(left, 0), () => this.#finish())
  }

  /** What the body does by itself, when the mind has not done it for very long. Then the mind waits. */
  #must(): boolean {
    const s = this.state, now = this.now()
    if (reliefHours(s, now) >= BURSTS) {
      this.#touch(-6, 'you could not wait until you were behind a tree')
      this.#byItself = this.#behindTree() ? 'You could not wait any longer and went behind a tree.' : 'You could not wait any longer. There was no tree near you, so it happened where you stood.'
    } else if (awakeHours(s, now) >= DROPS) { this.#byItself = 'You fell asleep where you were.'; this.sleep() }
    else return false
    return true
  }

  /** With "sense": is he at a work that is not done, at his bed or under his roof? Then he comes back after the tree. */
  #stays(): boolean { const s = this.state; return grows('sense') && (!!homeAt(s.built, s.x, s.z) || s.built.some(b => !b.held && b.what !== 'mailbox' && (b.left > 0 || isBed(b)) && distanceTo(b, s.x, s.z) < (b.left > 0 ? WORK_BY : REACH))) }
  /** From the tree back to where he was, without a word. The walk is no act of his, so nothing of it stands in what happened. false: he stays here. */
  #returns(to: Spot | undefined): boolean {
    const s = this.state
    if (!to || s.afloat || stepOf(s) === 'dying' || Math.hypot(to.x - s.x, to.z - s.z) < 0.3) return false
    const path = findPath([s.x, s.z], [to.x, to.z], walkable(s.built)), end = path.at(-1)!
    if (Math.hypot(end[0] - to.x, end[1] - to.z) > 1) return false
    const back = { kind: 'walk' as const, path, start: this.now(), to: BACK, ...this.#tempo(), left: to }
    s.activity = back
    this.wild.walks(); this.#arm(); this.changed()
    return true
  }
  /** false: there is no tree near. Then it happens where he stands. */
  #behindTree(): boolean {
    const s = this.state, left = this.#stays() ? { left: { x: s.x, z: s.z, heading: s.heading } } : {}, now = this.now(), land = walkable(s.built), b = s.afloat && !s.afloat.land ? null : behindTree([s.x, s.z], land)
    s.activity = b ? { kind: 'walk', path: findPath([s.x, s.z], b.stand, land), start: now, to: 'a tree', relief: true, ...this.#tempo(), ...left } : { kind: 'toilet', start: now, until: now + TREE }
    this.wild.walks()
    this.#arm()
    this.changed()
    return !!b
  }

  /** Something new is fun. The same place or thing again and again is not. */
  #proud(much: number) { this.#touch(much / 4); const b = this.state.body; b.purpose = Math.min(100, b.purpose + much) }

  #pleased = 0 // how fun and mood moved since his last act ended
  #enjoy(name: string, much: number, id = name) {
    const s = this.state, now = this.now(), { drives } = this.grown
    if (drives) {
      const was = drives.file, joy = drives.enjoy(id, much, now, doing(s.activity))
      if (joy > 0) { this.#touch(COMFORT * comfort(was, id, now)); this.#pleased += joy / 20; s.fun = { at: now, level: lift(funAt(s, now), joy), least: leastFun(drives.file.care.level) } }
    } else if (now - (s.known[name] ?? -Infinity) > 3 * HOUR) { this.#touch(2); s.fun = { at: now, level: Math.min(100, funAt(s, now) + much) } }
    s.known[name] = now
    const all = Object.entries(s.known).filter(([name]) => !/^(ate|well|ill|saw) /.test(name)) // how a food was for him he keeps, and what he noticed
    if (all.length > KEEP_KNOWN) delete s.known[all.reduce((a, b) => (b[1] < a[1] ? b : a))[0]] // each letter has its own name
  }

  /** He came for something that grows or lies here, and it is gone. */
  #noneLeft(to: string): string {
    const s = this.state, what = this.place(to) || this.making.find(to.replace(/^the /, '')) ? undefined : stuffIn(to), now = this.now()
    if (!what || to !== `the ${plainOf(what)}` || s.heaps.some(h => h.has[what] && Math.hypot(h.x - s.x, h.z - s.z) < 2)) return ''
    const here = sourcesNear([s.x, s.z], 2).filter(o => o.what === what), many = /s$/.test(plainOf(what)) && !/grass$/.test(plainOf(what))
    return here.length && here.every(o => !amountAt(o, s.taken, now, s)) ? `There ${many ? 'are' : 'is'} no ${plainOf(what)} here now.${yearAt(now, s).snow > 0.5 ? ` Snow lies where ${many ? 'they' : 'it'} grew.` : whyNone(s, now, what, 3)}` : ''
  }

  /** The place itself, whatever he calls it: two streams are two, and a new name makes no new place. */
  #idOf(p: Place): string { return p.id ?? (['heap', 'fire'].includes(p.name) ? p.name : undefined) ?? this.state.built.find(b => b.x === p.at[0] && b.z === p.at[1])?.id ?? `at ${p.at.map(v => Math.round(v)).join()}` }

  #finish() {
    const a = this.state.activity
    this.#ended()
    this.grown.drives?.did(doing(a), this.#pleased, this.now())
    this.#pleased = 0
  }
  #ended() {
    this.#live()
    if (this.state.died) return
    const a = this.state.activity
    if (a.kind === 'walk' && a.trip && this.grown.by('boat', p => p.sailing.arrives(a))) { if (this.state.activity.kind === 'idle' && !this.#must()) this.#free(); return }
    const at = workPlace(this.state, this.now())
    if (at) Object.assign(this.state, { x: at.x, z: at.z, heading: at.heading }) // he went to his work, and there he is
    if (a.kind === 'walk' && a.about) { this.state.activity = { kind: 'idle', start: this.#stood }; this.changed(); if (!this.#must()) this.#free(); return } // he stands where he stood before
    if (a.kind === 'walk' && a.to === BACK && leftOf(a)) { // he is where he was before he went behind the tree
      const p = poseAt(this.state, walkEnd(a) + 1), heading = leftOf(a)!.heading
      Object.assign(this.state, { x: p.x, z: p.z, heading, activity: { kind: 'idle' } })
      this.changed()
      if (!this.#must()) this.#free()
      return
    }
    if (a.kind === 'walk') {
      const p = poseAt(this.state, walkEnd(a) + 1), halted = this.#halted
      this.#halted = false
      Object.assign(this.state, { x: p.x, z: p.z, heading: p.heading, activity: { kind: 'idle' } })
      if (pathLength(a.path) > 1) { this.#scout(); this.making.tries.play.walked(a.path, a.start) }
      if (a.relief) {
        const now = this.now()
        const [tree] = treesNear(p.x, p.z, 6).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - a.trunk - Math.hypot(b.x - p.x, b.z - p.z) + b.trunk)
        if (tree) this.#face([tree.x, tree.z])
        const left = leftOf(a)
        this.state.activity = { kind: 'toilet', start: now, until: now + TREE, ...(left && { left }) }
        this.#arm()
        return this.changed()
      }
      if (a.goal && !halted && this.#further(a, a.goal)) return // a long way: the next part of it
      if (this.#before && !this.alone) this.#seeing() // from where he stands now too
      if (this.#before && !this.alone) this.#finds = { ...this.#finds, ...findsOf(this.state, this.#before) }
      this.#before = undefined; this.#stops = false
      this.grown.ties?.walked(this.state, this.now(), (a.before ?? 0) + pathLength(a.path))
      if (a.goal) {
        if (Math.hypot(a.goal[0] - p.x, a.goal[1] - p.z) > 3) {
          const went = (a.before ?? 0) + pathLength(a.path) > 1 || this.#noWay?.to !== a.goal
          this.#byItself = halted ? `You heard a voice, and you stopped on the way${a.to === 'another spot' ? '' : ` to ${a.to}`}.` : went ? `You stopped on the way to ${a.to}.` : `You found no way to ${a.to}.`
          this.changed(went ? `Walked a part of the way to ${a.to}` : `Found no way to ${a.to}`)
          if (this.#must()) return
          return this.#free()
        }
      }
      const place = this.place(a.to)
      if (place) this.#enjoy(place.name, this.grown.drives ? JOY.place : 25, this.#idOf(place))
      if (!this.alone) this.grown.feels?.walked(this.state, this.now(), (a.before ?? 0) + pathLength(a.path), a.path[0]!, place && this.#idOf(place), place)
      const none = this.#noneLeft(a.to)
      if (none) this.#byItself = none
      const round = this.alone ? undefined : this.making.tries.wentRound(a.path)
      if (round) this.changed(round)
      this.changed(`Walked to ${none ? `where ${a.to} ${/s$/.test(a.to) && !/grass$/.test(a.to) ? 'were' : 'was'}` : a.to}`)
    } else if (a.kind === 'rest') {
      if (a.deep) this.state = sleptThrough(this.state, a.start, this.now()) // nobody was there to act for him
      if (this.#seat?.start === a.start && this.#seat.how === 'up' && this.now() >= a.until) this.#byItself = upSays(a.start)
      this.#satCold(this.#satAt(a.start), restsOn(this.state, this.state, a.on)?.name)
      this.state.activity = { kind: 'idle' }
      if (a.on) this.making.sat(a.on)
      this.changed('Stood up again')
    } else if (a.kind === 'sleep') {
      const s = this.state, first = !s.woke
      const end = s.waits ? this.now() : a.until
      s.fun = { ...s.fun, at: end, level: funAt(s, a.until) }
      s.relieved = Math.min(end, s.relieved + (a.until - a.start) * (1 - ASLEEP))
      // Without a bed the ground takes his warmth, so he feels it when he wakes.
      const thin = a.bed && s.built.some(b => b.id === a.on && b.left > 0)
      if ((!a.bed || thin) && !first && s.body.warm < 40 && end - a.start > HOUR && !/ground/.test(this.#byItself) && (thin || !this.grown.needs)) this.#byItself = `${this.#byItself} ${thin ? 'Your bed is thin, and the cold came up from the ground through it.' : `You lay on the bare ${homeAt(s.built, s.x, s.z) ? 'floor' : 'ground'}, and the cold came up from it.`}`.trim()
      const night = first ? undefined : this.grown.needs?.woke(a.start, end, underAt(s, end), s.body.warm < 40), fell = this.#fell(a.start)
      if (fell && !first && !/^The (rain|snow) woke/.test(this.#byItself)) this.#byItself = `${this.#byItself} ${fell === 'snow' ? 'Snow' : 'Rain'} fell on you while you slept, and your fur was wet.`.trim()
      if (!first) this.grown.feels?.woke(s, a.start, end, thin ? 'thin' : a.bed)
      if (!a.bed) s.washed -= GROUND * Math.max(0, end - a.start)
      s.activity = { kind: 'idle' }
      s.woke = end - (PER_SLEEP * (a.short ?? 0) + (night?.hours ?? 0)) * HOUR // he is still tired by the sleep that he did not get, and by the hard ground
      if (night?.mood) this.#touch(night.mood, night.mood < 0 ? 'you lay hard in your sleep' : undefined)
      if (first) { const now = this.now(); Object.assign(s, { relieved: now, washed: now, ate: now, drank: now, body: freshBody(now), fun: { at: now, level: 70 }, mood: { at: now, level: 62 }, events: [] }) } // the night before his life is nothing that he remembers
      const startled = this.#startled, hungry = this.#hungry
      this.#startled = this.#hungry = false
      const by = hungry ? 'hunger' : a.short && /^The (cold|rain|snow) woke you\./.exec(this.#byItself)?.[1]
      if (a.short && grows('evening') && !this.#byItself && end >= a.until && hourOf(end) > EARLY) this.#byItself = 'You woke up, and the evening is not over.'
      if (this.#dozed) this.#byItself = `You fell asleep while you lay there. ${this.#byItself}`.trim()
      this.#dozed = false
      this.changed(startled ? STARTLED : by ? `Woke up from the ${by}` : 'Woke up')
    } else if (a.kind === 'eat') {
      const s = this.state, b = s.body
      s.activity = { kind: 'idle' }
      s.ate = a.until
      s.relieved -= HOUR
      const { food, water } = b, bad = a.ill && !b.sick && this.mortal, { ties, needs } = this.grown
      b.food = Math.min(100, b.food + a.food); b.water = Math.min(100, b.water + a.drink)
      const all = this.making.tries.meal(a)
      if (!bad) for (const o of all) { const part = a.food ? o.food / a.food : 1, got = (b.food - food) * part, drank = (b.water - water) * part, tie = ties?.fed(s, o.what, got, food, this.now()), what = a.dish ?? (STUFF[o.what] ? plainOf(o.what) : o.what); needs?.helped('food', what, got, this.now(), tie); needs?.helped('water', what, drank, this.now(), tie) }
      if (a.dish) this.making.ate(a.dish)
      if (!bad) for (const o of all) this.grown.feels?.ate(s, a.dish ?? o.what, o.food, a.until)
      for (const { what } of all) if (STUFF[what] && !a.dish && (!s.known[`ate ${what}`] || s.known[`ill ${what}`])) s.known[`ate ${what}`] = a.until
      if (bad) { s.known[`ill ${a.what}`] = a.until; b.sick = this.now() + 20 * HOUR; b.food = Math.max(0, b.food - 15); s.news = [...s.news, 'Your belly hurts, and it does not keep the food. Something in it was bad.'].slice(-6); this.#touch(-12); this.changed(`Became ill from the ${STUFF[a.what] ? plainOf(a.what) : 'food'}`) }
      for (const { what } of all) this.changed(`Ate ${a.dish ?? STUFF[what]?.many ?? what}`) // the one that made him ill comes first: night.ts puts these two together
    } else if (a.kind === 'toilet') {
      this.state.activity = { kind: 'idle' }
      this.state.relieved = a.until
      this.changed(a.on ? 'Used the latrine' : !(this.state.afloat && !this.state.afloat.land) && treesNear(this.state.x, this.state.z, 5).length ? 'Went behind a tree' : 'Relieved himself')
      if (!a.on && this.#returns(leftOf(a))) return
    } else if (this.making.finish(a)) { /* it is all done there */
    } else if (a.kind !== 'idle') {
      const s = this.state, title = s.drawings.at(-1)?.title
      s.activity = { kind: 'idle' }
      const was: [NeedKey, number] | undefined = a.kind === 'wash' ? ['clean', needs(s, this.now()).clean] : a.kind === 'drink' ? ['water', s.body.water] : undefined
      const sip = a.kind === 'drink' ? this.grown.by('cup', c => c.drunk(a.start)) : undefined // out of his cup it is a small drink
      if (a.kind === 'wash') s.washed = a.until
      else if (a.kind === 'drink') { s.drank = a.until; if (sip === undefined) s.seen = drankAt(s); s.body.water = Math.min(100, s.body.water + (sip ?? 100)); s.relieved -= (HOUR / 2) * ((sip ?? 100) / 100) }
      else if (a.kind === 'draw') this.#proud(40)
      else { const bed = this.making.beside('garden bed'), rows = this.grown.by('farm', f => f.watered()) ?? (bed ? this.making.tries.rowsOf(bed) : []); if (rows.some(r => r && r.wet < 0.5)) this.#proud(15); for (const r of rows) if (r) r.wet = 1 }
      if (was) this.grown.needs?.helped(was[0], 'water', Math.min(100 - was[1], sip ?? 100), this.now(), sip === undefined ? this.grown.ties?.drank(s, this.now()) : undefined)
      if (a.kind !== 'wash' && a.kind !== 'drink') this.making.practised(a.kind)
      this.changed(WORK[a.kind][1] + (a.kind === 'draw' ? `: ${title}` : ''))
    }
    if (this.#must()) { this.habits.leave(); return }
    this.#free()
  }
  /** His body has nothing to do now. */
  #free() {
    this.habits.next()
    this.#arm()
    const done = this.#waiting
    this.#waiting = undefined
    done?.()
    this.emit('free')
  }

  /**
   * His mind cannot act now. The rule: he never suffers from our technology, so while state.waits is set, the body waits.
   * It is called by the mind (no money, no contact, errors) and by the world itself (it was off). The first "since" stays.
   */
  cannotAct(why: Waits['why'], since = this.now()) {
    if (this.state.died) return
    const w = this.state.waits
    if (w?.why === why && w.since <= since) return
    if (!w && why !== 'off') this.#live() // until now it was his own time
    this.state.waits = { why, since: Math.min(since, w?.since ?? since) }
    this.changed()
  }
  /** A thought worked, and his time goes on. */
  canAct() { if (this.state.waits && !unsaved()) { this.#live(); this.state.waits = null; this.changed() } }

  /** Is somebody at a window? */
  watch(on: boolean) { if (on !== this.state.watched) { this.#live(); this.state.watched = on; if (on) this.emit('watched') } }

  /** An act broke in the middle. What his body does now still gets its end. Else his mind would wait for it without an end. */
  goesOn() {
    try { this.#arm() } catch { this.state.activity = { kind: 'idle', start: this.now() }; this.#arm() } // nobody can say when it ends, so he stands
    this.changed()
  }

  /** Something ends a light rest, or work that can go on later. */
  #stir() { const a = this.state.activity; if ((a.kind === 'rest' && !a.deep) || a.kind === 'work') { a.until = Math.min(a.until, this.now()); this.#arm() } }

  stop() { this.#ahead?.(); this.habits.stop(); this.#timer?.(); this.#pulse?.(); this.wild.stop(); this.grown.close() }

  /** The body does something out of habit. It never keeps him from what he wants. */
  get alone() { return !!this.state.habits.doing }
  /** He is where his legs have brought him until now. */
  here() { const on = this.alone && onward(this.state, this.now()); if (on) { Object.assign(this.state, on); this.#arm(); this.changed() } }
  /** His own will: what the body does alone ends at once, and he gets up. */
  mine() {
    const s = this.state, now = this.now()
    if (this.alone) {
      this.here()
      const a = s.activity
      if (a.kind !== 'walk' && a.kind !== 'rest' && a.kind !== 'idle' && a.kind !== 'sleep') { this.habits.ends(); a.until = now; this.#finish(); return } // what he has in his mouth he swallows first, and what he takes is in his paws: it is not where it was any more
      this.habits.leave()
      s.activity = { kind: 'idle', start: now }
      for (const [i, f] of Object.entries(s.wild.flushed)) if (f[1] > now) delete s.wild.flushed[+i] // he does not come that way now
      this.wild.walks()
      this.#arm()
      this.changed()
    }
  }
  nameOf(on: string) { return this.making.nameOf(on) }
  standAt(name: string): Pt | undefined { const made = this.making.find(name); const place = this.place(name); return (place && standAt(this.state, place, name)) ?? (made && this.making.stand(made)) }

  /** Resolves when the body is free. */
  settled(): Promise<void> {
    if (this.state.activity.kind === 'idle' || this.alone || this.state.died) return Promise.resolve()
    return new Promise(done => { const before = this.#waiting; this.#waiting = () => { before?.(); done() } })
  }

  // ---- what the body can do. Each returns what happened, in words.

  /** The nearest place that he knows by this name. "Home" is what he lives in. Of two homes the one with a whole roof comes first, then the one with his bed: one that he only began is no home yet. */
  place(name: string): Place | undefined {
    const s = this.state, n = name.trim().toLowerCase().replace(/^the /, ''), all = knownPlaces(s), far = (p: Place) => Math.hypot(p.stand[0] - s.x, p.stand[1] - s.z), homes = homesOf(s.built), of = (p: Place) => (s.built.some(b => !b.site && b.name === p.name && b.x === p.at[0] && b.z === p.at[1]) ? undefined : homes.find(h => h.x === p.at[0] && h.z === p.at[1])) // a bed in the middle of it is not the home
    const hit = all.filter(p => p.name.toLowerCase() === n), own = n.replace(/-/g, ' ').replace(/^((my|own|your) )+/, '')
    if (!hit.length && WITH_ROOF.test(own)) return this.place('home')
    const worth = (p: Place) => { const h = of(p); return h && (n === 'home' || far(p) < BED_KNOWN) ? (roofed(h) ? 2 : 0) + (s.built.some(b => isBed(b) && !b.held && homeAt(s.built, b.x, b.z)?.id === h.id) ? 1 : 0) : 0 }
    if (!hit.length && homes.length && BEGUN_HOME.test(own) && BEGUN.test(own)) { // the kind that he names comes first, and of these the one without a whole roof
      const kind = (p: Place) => Number(of(p)!.kind === (/\b(shelter|lean to|den)\b/.test(own) ? 'shelter' : /\b(house|hut|cabin)\b/.test(own) ? 'house' : of(p)!.kind)), open = (p: Place) => Number(!roofed(of(p)!))
      return all.filter(of).sort((a, b) => kind(b) - kind(a) || open(b) - open(a) || worth(a) - worth(b) || far(a) - far(b))[0]
    }
    if (n === 'fire') { const burns = hit.filter(p => s.fires.some(f => f.until > this.now() && f.x === p.at[0] && f.z === p.at[1])); if (burns.length) hit.splice(0, hit.length, ...burns) } // cold ash is not the one that he means
    // With "home": the house that he builds is "the house" from its first posts on, also beside his shelter. "Home" is where his bed is.
    const house = grows('home') && !hit.length && /^((my|own|your) )*(house|hut|cabin)$/.test(n) ? all.filter(p => { const h = of(p); return h?.kind === 'house' && !onlyPosts(h) }) : []
    return (hit.length ? hit : house.length ? house : ['home', 'house', 'hut', 'shelter', 'cabin'].includes(n) ? all.filter(of) : []).sort((a, b) => worth(b) - worth(a) || far(a) - far(b))[0] ?? placeCalled(s, name) ?? this.grown.by('stone', p => p.where(name)) ?? this.grown.by('boat', p => p.where(name)) ?? this.grown.by('bees', p => p.where(name)) ?? this.grown.by('plant', p => p.where(name))
  }

  /** His words for the place where he lives, when nothing else has this name. */
  #homeCalled(name: string): Place | undefined { const n = name.trim().toLowerCase().replace(/^((the|my|own|your) )+/, ''); return HOME_WORDS.test(n) && !this.place(n) && !this.making.find(n) ? this.place('home') : this.place(n) }

  /** "My bed" is the one that he sleeps in: one under a roof before a mat in the open. */
  #bedCalled(name: string): Built | undefined {
    if (!BED_WORDS.test(name.trim().toLowerCase())) return
    const s = this.state, far = (b: Built) => Math.hypot(b.x - s.x, b.z - s.z), dry = (b: Built) => Number(far(b) < BED_KNOWN && exposure(s.built, b.x, b.z).rain < 0.5)
    return s.built.filter(b => isBed(b) && !b.held).sort((a, b) => dry(b) - dry(a) || far(a) - far(b))[0]
  }

  /** Does the place have a name that he gave it? Then it needs no "the". */
  #his(name: string) { const { own, places } = this.state.seen; return own.some(o => o.name === name) || Object.values(places).some(p => p.name === name) }

  /** The full name of the single thing that he means by a shorter one, like "key" for the tiny golden key. All that has this very name comes first, and so do places, animals and materials: then these are his own words again. held: how near is what he holds. */
  #meant(words: string, held = Infinity): string {
    const s = this.state, n = words.trim().toLowerCase(), far = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z), t = this.making.tries
    if (NATURE_WORDS.test(n) || isStuff(n) || s.items.some(i => i.name === n) || this.place(n) || HOME_WORDS.test(n) || isWater(n) || this.making.find(n) || this.making.holdsMat(n) || this.wild.find(n) || this.wild.missing(n) || t.look(n) || t.lies(n)) return words
    const hauls = this.grown.by('cart', c => c.called(n))
    if (hauls) return hauls
    const items = s.items.filter(i => i.id === s.holding || i.mine || s.known[i.name] !== undefined || far(i) < IN_SIGHT).map(i => ({ name: i.name, d: i.id === s.holding ? held : far(i) }))
    const gone = (s.hand?.signs ?? []).flatMap(g => (g.kind === 'gone' && g.name ? [{ name: g.name, d: far(g) }] : []))
    const near = (o: { d: number }) => o.d
    return (called([...items, ...s.built.filter(b => !b.held).map(b => ({ name: b.name, d: far(b) }))], n, near) ?? called(gone, n, near))?.name ?? words
  }

  /** What he wants to take, eat, drink or see closely lies near, but not within reach: he goes just to that one. grows_: only where it grows, and not to his own store. thing: what he wants to lay down. undefined: it is far, water or something else is in between, or he cannot know of it. */
  goNear(act: string, name: string, grows_ = false, thing = ''): string | undefined {
    if (act === 'go_on') return this.#toWork(name)
    if (act === 'put_down') return this.#toPlace(name, thing)
    const s = this.state, wet = act === 'drink' || act === 'wash', t = wet ? 'water' : bare(this.#meant(name.trim().replace(/^the /i, '').toLowerCase())), far = (p: Pt) => Math.hypot(p[0] - s.x, p[1] - s.z)
    const item = act === 'pick_up' || act === 'look_at' ? s.items.find(i => i.name === t && i.id !== s.holding) : undefined, inTrap = (h: State['heaps'][number]) => !!this.grown.feels && s.built.some(b => b.id === h.in && b.what === 'fish trap'), // a fish that swam into his trap he cannot know of
      wild = ofLand(name, s.built), // the wood of the land is not what stands in his basket
      store = (h: State['heaps'][number]) => (wild && keeps(h)) || ((act === 'gather' || act === 'eat') && !HUNG.test(name) && s.built.some(b => b.id === h.in && hangsOn(b))), what = item || wet ? undefined : this.making.tries.kindNear(t, NEAR_BY, h => !inTrap(h) && !store(h)) ?? stuffIn(t)
    const built = act === 'look_at' && !item ? this.making.find(t) : undefined
    if (built && !built.held && distanceTo(built, s.x, s.z) >= REACH && far([built.x, built.z]) < NEAR_BY) { const to = this.making.stand(built); return this.#fewSteps([built.x, built.z], to, to, /^\p{Lu}/u.test(built.name) ? built.name : `the ${built.name.replace(/^(the|my|an?) /, '')}`) }
    if (((act === 'pick_up' || act === 'look_at') && !item && this.making.find(t)) || (act === 'eat' && what && !stuff(what).food)) return
    const from = what && !LEFT.test(name) && !(act === 'eat' && what === 'fish') && this.making.tries.source(what, NEAR_BY), // a fish that swims he cannot eat
      hung = (h: State['heaps'][number]) => !!from && grows('sense') && act === 'gather' && !HUNG.test(name) && s.built.some(b => b.id === h.in && hangsOn(b)), // what hangs to dry stays there, so he means what grows near
      lies = what ? [...(grows_ ? [] : s.heaps).filter(h => h.has[what] && !inTrap(h) && !hung(h) && !(wild && keeps(h))).map((h): Pt => [h.x, h.z]), ...(from ? [from] : [])].sort((a, b) => far(a) - far(b))[0] : undefined
    const ash = grows('sense') && what === 'charcoal' && !lies ? s.fires.filter(f => (f.coal ?? 0) >= 1 && f.until <= this.now()).sort((a, b) => far([a.x, a.z]) - far([b.x, b.z]))[0] : undefined
    const { stores } = this.making.tries, all = grows('sense') && !wet && act !== 'eat' ? s.heaps.filter(h => vesselOf(h) && far([h.x, h.z]) < NEAR_BY).sort((a, b) => far([a.x, a.z]) - far([b.x, b.z])) : [], kind = all.length ? stores.whole(name, all) : undefined, basket = kind && stores.named(all.filter(h => vesselOf(h) === kind), name) // the empty one, or the one with the herbs
    const water = wet ? waterOf(s) : undefined, cup = act === 'drink' ? this.grown.by('cup', c => c.full(Math.min(NEAR_BY, water ? far(water) : Infinity))) : undefined // his own cup with water, when it is nearer than the lake
    const at: Pt | undefined = cup ? [cup.x, cup.z] : wet ? water : item ? [item.x, item.z] : basket ? [basket.x, basket.z] : lies ?? (ash && [ash.x, ash.z]), d = at ? far(at) : Infinity
    const wood = !wet && (act === 'gather' || act === 'pick_up') ? deadWords(name) : undefined
    if (wood === 'dead' || (wood && d >= NEAR_BY)) return this.#toDead(NEAR_BY)
    if (!at || d >= NEAR_BY || d < 0.2) return
    const land = walkable(s.built), step = this.#inFront(at), pegs = at === lies ? s.built.find(b => isPegs(b) && b.x === at[0] && b.z === at[1]) : undefined, to = pegs ? this.making.stand(pegs) : (wet && !cup) || land.blocked(...step) ? at : step // what hangs on his pegs he takes from inside
    return this.#fewSteps(at, to, at, cup ? `the ${cup.name}` : wet ? 'the water' : `the ${item?.name ?? (basket ? kind : plainOf(what!))}`, pegs && WORK_NEAR)
  }
  /** With "sense": he wants more of it than lies in his basket here, and it grows some steps away. */
  toMore(what: string, many?: number): string | undefined { return !this.state.afloat && this.making.tries.wantsMore(what, many, NEAR_BY) ? this.goNear('gather', what, true) : undefined }
  /** With "order": to the spot at his home where he lays something down, see spots.ts. */
  toSpot(to: Target): string | undefined { return this.#fewSteps(to.at, to.into && Math.hypot(to.stand[0] - to.at[0], to.stand[1] - to.at[1]) > REACH ? to.at : to.stand, to.at, to.name, WORK_NEAR) }
  /** Half a metre in front of it, as he comes. */
  #inFront(at: Pt): Pt { const s = this.state, d = Math.hypot(at[0] - s.x, at[1] - s.z), k = Math.min(0.5, d) / (d || 1); return [at[0] + (s.x - at[0]) * k, at[1] + (s.z - at[1]) * k] }
  /** He goes there when no water is in between, the way round is short, and it ends within reach of this spot. */
  #fewSteps(at: Pt, to: Pt, reach: Pt, name: string, most = 1.6 * NEAR_BY): string | undefined {
    const s = this.state, land = walkable(s.built), d = Math.hypot(at[0] - s.x, at[1] - s.z)
    if (s.afloat && !s.afloat.land) return
    for (let m = 0.5; m < d - 1.5; m += 0.5) { const p: Pt = [s.x + ((at[0] - s.x) * m) / d, s.z + ((at[1] - s.z) * m) / d]; if (land.blocked(...p) && waterNear(...p, 0.3)) return } // the other bank
    const way = findPath([s.x, s.z], to, land), end = way.at(-1)!
    if (pathLength(way) > most || Math.hypot(end[0] - reach[0], end[1] - reach[1]) > REACH) return
    return this.#walk(to, name, at)
  }
  /** With "sense": he tries something on a thing of his or on his fire that is not here. walks: he goes there first. far: he hears where it is, and nothing begins here. undefined: he does it where he is. */
  toTry(t: Try): { walks: string } | { far: string } | undefined {
    const s = this.state, away = !s.afloat && !this.grown.by('ride', r => r.on) ? this.making.tries.awayFrom(t) : undefined
    if (!away) return
    const { of, name, near, stays } = away, at: Pt = [of.x, of.z], to = 'what' in of ? this.making.stand(of) : knownPlaces(s).find(o => o.name === 'fire' && o.at[0] === of.x && o.at[1] === of.z)?.stand ?? this.#inFront(at)
    const home = 'what' in of && isPegs(of), walks = near < (home ? WORK_NEAR : NEAR_BY) && !stays ? this.#fewSteps(at, to, to, /^\p{Lu}/u.test(name) ? name : `the ${name}`, home ? WORK_NEAR : undefined) : undefined // to his own wall he goes as far as to a spot at his home
    return walks ? { walks } : { far: `The ${name} ${isAre(name)} too far away to reach. ${isAre(name) === 'are' ? 'They are' : 'It is'} ${howFar(near)}, ${sideOf(s, of.x, of.z)}.${stays || ` ${this.making.tries.still(t.things.join(' and '))}`}`.trim() }
  }
  /** With "sense": the place of his that he names to lay something on or in stands some steps away. undefined: it is far, it is no place of his, or it is his trap. */
  #toPlace(on: string, thing: string): string | undefined {
    if (!grows('sense') || !on.trim()) return
    const s = this.state, words = on.trim().toLowerCase().replace(/^(((right|straight|down|close) )?(on|onto|in|into|inside|at|to|by|beside|near|next to|close to|in front of|over|above|under|below) )?((the|my|your) )*/, '')
    const fire = LAID_ON_FIRE.test(on.trim().toLowerCase()), p = AT_HOME.test(on.trim().toLowerCase()) ? this.place(/\b(house|hut|cabin)$/.test(words) ? 'house' : 'home') : this.place(fire ? 'fire' : words) ?? this.place(bare(this.#meant(words)))
    const far = (o: Pt) => Math.hypot(o[0] - s.x, o[1] - s.z), built = p || fire ? undefined : /\bleaning\b/.test(words) ? s.built.filter(b => b.what === 'frame').sort((a, b) => far([a.x, a.z]) - far([b.x, b.z]))[0] : this.making.find(words)
    if (built && !built.held) { const to = this.making.stand(built); return far([built.x, built.z]) < NEAR_BY && far(to) >= 0.2 ? this.#fewSteps([built.x, built.z], to, to, `the ${calledWork(built)}`) : undefined }
    const burns = (f: { until: number }) => f.until > this.now(), wants = !p && ASH_PLACE.test(words) || fire && this.making.tries.forAsh(thing) && !s.fires.some(f => burns(f) && far([f.x, f.z]) < NEAR_BY)
    const ash = s.fires.filter(f => wants && !burns(f)).sort((a, b) => far([a.x, a.z]) - far([b.x, b.z]))[0] // the ash that he names, and for his wood also the ash when no fire burns near. Never flames: his things would burn
    if (ash) { const at: Pt = [ash.x, ash.z], to = knownPlaces(s).find(o => o.name === 'fire' && o.at[0] === ash.x && o.at[1] === ash.z)?.stand ?? this.#inFront(at); return far(at) < NEAR_BY && far(to) >= 0.2 ? this.#fewSteps(at, to, to, 'the ash') : undefined }
    const what = p || fire || !isLoose(words) ? undefined : stuffIn(words) // "a row of sticks" is no loose stick
    if (what) { // on the flat stones that lie there: no place has their name, and he sees them
      const at = [...s.heaps.filter(h => h.has[what] && !h.in).map((h): Pt => [h.x, h.z]), this.making.tries.source(what, NEAR_BY)].filter(o => !!o && far(o) < NEAR_BY).sort((a, b) => far(a!) - far(b!))[0]
      return at && far(at) >= 0.2 ? this.#fewSteps(at, this.#inFront(at), at, `the ${plainOf(what)}`) : undefined
    }
    if (!p || p.id || (fire && !s.fires.some(f => f.until > this.now() && f.x === p.at[0] && f.z === p.at[1])) || s.built.some(b => b.what === 'fish trap' && b.x === p.at[0] && b.z === p.at[1])) return
    const to = p.stand[0] === p.at[0] && p.stand[1] === p.at[1] ? this.#inFront(p.at) : p.stand
    if (far(p.at) >= NEAR_BY || far(to) < 0.2) return
    return this.#fewSteps(p.at, to, to, this.#his(p.name) || /^\p{Lu}/u.test(p.name) ? p.name : `the ${p.name}`)
  }
  /** With "sense": the work that he names and wants to go on with stands some way off, and he goes there first. undefined: he is there, it is far, or there is no such work. */
  #toWork(name: string): string | undefined {
    if (!grows('sense') || (!name.trim() && !grows('home'))) return
    const rock = name.trim() && this.grown.by('stone', p => p.work(name.trim(), WORK_NEAR))
    if (rock) return this.#fewSteps(rock.at as Pt, rock.stand as Pt, rock.stand as Pt, `the ${rock.name}`, 2 * WORK_NEAR)
    const s = this.state, b = this.making.tries.workAt(name.trim()), d = b ? distanceTo(b, s.x, s.z) : 0
    if (!b || b.held || d < 1 || d > WORK_NEAR) return
    const to = this.making.stand(b), way = findPath([s.x, s.z], to, walkable(s.built)), [x, z] = way.at(-1)!
    if (pathLength(way) > 2 * WORK_NEAR || distanceTo(b, x, z) > REACH) return
    const is = calledWork(b)
    return this.#walk(to, /^\p{Lu}/u.test(is) ? is : `the ${is}`, [b.x, b.z])
  }
  /** With "home": to the nearest tree with dead branches that he reaches. */
  #toDead(far: number): string | undefined {
    const s = this.state, tree = this.making.tries.firewood.tree(far)
    return tree && this.#walk(byTrunk(s, tree), `the ${treeName(tree)} with the dead branches`, [tree.x, tree.z])
  }
  /** With "sense" and "pace": he wants to sleep, and a bed that he knows lies some steps away: he goes to it. One under a whole roof comes first, also before a mat in the open beside him, and for it he goes further. undefined: he is at his bed, he is too weak to walk, or none is near. */
  #toBed(): string | undefined {
    const s = this.state, land = walkable(s.built), { ties } = this.grown, far = (b: { x: number; z: number }) => Math.hypot(b.x - s.x, b.z - s.z), wet = this.#rainedOn(this.now())
    if (!grows('sense') || !grows('pace') || stepOf(s) === 'dying' || (s.afloat && !s.afloat.land)) return
    const dry = (b: Built) => exposure(s.built, b.x, b.z).rain < 0.5, moved = (b: Built) => { const t = ties?.byId(b.id); return !!t && Math.hypot(t.x - b.x, t.z - b.z) > 1 } // then he does not know where it is
    const beds = s.built.filter(b => isBed(b) && (b.left <= 0 || b.what === 'bed of leaves') && far(b) < (dry(b) ? WORK_NEAR : NEAR_BY) && !moved(b)).sort((a, b) => Number(dry(b)) - Number(dry(a)) || far(a) - far(b)), at = (b: Built) => distanceTo(b, s.x, s.z) < REACH
    if (beds.some(b => at(b) && (dry(b) || (!wet && !beds.some(dry))))) return
    const can = canReach([s.x, s.z], land)
    for (const b of beds) {
      if (at(b)) return
      const to = [this.making.stand(b), [b.x, b.z] as Pt].find(p => can(p) && distanceTo(b, ...p) < REACH), went = to && this.#fewSteps([b.x, b.z], to, to, /^\p{Lu}/u.test(b.name) ? b.name : `the ${b.name.replace(/^(the|my|an?) /, '')}`, 2 * WORK_NEAR)
      if (went) return went
    }
  }
  walkTo(target: string): string {
    target = bare(target)
    atTree(this.state, this.now())
    const trail = this.stories.way(target)
    if (trail) return this.#walk(trail.to, trail.name, trail.face)
    const up = !!this.grown.by('ride', r => r.on), water = this.alone ? undefined : this.grown.by('boat', p => p.asks(target))
    if (water) return this.#onFoot(up, water)
    const lost = lostAt(this.state, target)
    if (lost) return this.#walk(lost, `the place where the ${target} was`)
    const left = grows('sense') ? this.grown.needs?.leftAt(target, this.state) : undefined
    if (typeof left === 'string') return left
    if (left) return this.#walk([left.x, left.z], left.name, [left.x, left.z])
    const laid = grows('rows') ? this.#laid(target) : undefined
    if (laid) return this.#walk(walkable(this.state.built).blocked(...this.#inFront(laid.at)) ? laid.at : this.#inFront(laid.at), `the ${laid.name}`, laid.at)
    const known = !!this.place(target) || !!this.making.find(target), why = known ? target : target.split(/ to (?:drink|wash|fish|sleep|rest|eat|sit)\b/i)[0]!
    if (why !== target) return this.walkTo(why) // "the stream to drink"
    const traps = !known && /\btrap\b/i.test(target) ? this.state.built.filter(b => b.what === 'fish trap' && !b.held).sort((a, b) => Math.hypot(a.x - this.state.x, a.z - this.state.z) - Math.hypot(b.x - this.state.x, b.z - this.state.z))[0] : undefined
    if (traps) return this.#walk(this.making.stand(traps), `the ${traps.name}`, [traps.x, traps.z]) // "the trap by the stream", "the fish in my trap"
    const full = this.#meant(target)
    if (full !== target && bare(full) === full) return this.walkTo(full)
    const home = this.#homeCalled(target), place = this.place(target) ?? home
    if (place && BEGUN_HOME.test(target.toLowerCase().replace(/-/g, ' ')) && BEGUN.test(target.toLowerCase()) && place.name.toLowerCase() !== target.toLowerCase()) target = `${place.name} that you began`
    else if (place === home && home) target = home.name
    const item = this.state.items.find(i => i.name === target && i.id !== this.state.holding), follows = place || item ? undefined : alongIn(target)
    if (follows !== undefined) return this.#follow(follows)
    const catches = target.toLowerCase() === 'fish' && !!this.making.tries.lies('fish') // the fish that play in the pool he cannot catch. Where he knows of one that he can catch or that lies there, he goes to that one
    const animal = place || item || catches ? null : this.wild.find(target)
    if (animal) return this.#walk(animal.stand, animal.name, animal.at)
    const made = !place && !item ? this.#bedCalled(target) ?? this.making.find(target) : undefined, wood = place || item || made ? undefined : deadWords(target), source = place || item || made || wood === 'dead' ? undefined : this.making.tries.lies(target)
    if (wood && !source) { const says = this.#toDead(IN_SIGHT); if (says || wood === 'dead') return says ?? NONE }
    if (made) return this.#walk(this.making.stand(made), `the ${target.replace(/^((the|my|your) )+/i, '')}`, [made.x, made.z])
    if (source) { // he stops a step in front of it
      const [x, z] = source, d = Math.hypot(x - this.state.x, z - this.state.z), k = Math.min(0.5, d) / (d || 1), to: Pt = [x + (this.state.x - x) * k, z + (this.state.z - z) * k]
      const what = stuffIn(target), h = what && grows('sense') ? this.state.heaps.find(h => h.x === x && h.z === z && vesselOf(h) && h.has[what]) : undefined // what he laid by is not what grows, and he hears that
      return this.#walk(walkable(this.state.built).blocked(...to) ? source : to, `the ${what ? plainOf(what) : target}${h && vesselOf(h) !== what ? ` in your ${vesselOf(h)}` : ''}`, source)
    }
    if (!place && !item) {
      const way = this.wild.missing(target) ?? wayTo(this.state, target, this.now())
      if (typeof way !== 'string') return this.#walk(way.to, way.name, way.face)
      const hangs = stuffIn(target) === 'stick' ? this.making.tries.firewood.says() : '' // no place with sticks is left that he knows
      const other = this.grown.by('other', o => o.way(target, this.state, this.now()))
      if (other) return this.#walk(other.to, other.name, other.face)
      const spot = this.grown.by('lore', l => l.find(target, this.state, this.now())), to = spot && ([spot.x, spot.z] as Pt)
      if (to) return this.#walk(to, wasThere(stuffIn(target)!), to)
      return (/^You do not know a place with/.test(way) && this.grown.by('lore', l => l.knows(target, this.state, this.now()))) || way + hangs
    }
    const surface = item?.on ? this.making.surface(item.on) : undefined
    const near = place && from(this.state, place, target)
    return this.#walk((place && standAt(this.state, place, target)) ?? surface?.stand ?? [item!.x, item!.z], place && near === place && this.#his(place.name) ? place.name : `the ${target.replace(/^((the|my|your) )+/i, '')}`, near?.at ?? [item!.x, item!.z])
  }

  /** Only with "rows": the heap that he means by the name that he reads for it, "poles and vines", or by "the poles that you laid down". Else the same stuff that grows nearer took its place, and the rest of the row found no vines there. */
  #laid(target: string): { at: Pt; name: string } | undefined {
    const s = this.state, far = (h: { x: number; z: number }) => Math.hypot(h.x - s.x, h.z - s.z), what = laidStuff(target), said = target.toLowerCase().split(' and ').sort().join()
    if (this.place(target)) return
    const name = (h: State['heaps'][number]) => calledPlace(s, { name: 'heap', at: [h.x, h.z] }), h = s.heaps.filter(h => !h.in && !h.id.startsWith('w') && (what ? h.has[what] : Object.keys(h.has).length > 1 && name(h).split(' and ').sort().join() === said)).sort((a, b) => far(a) - far(b))[0]
    return h && { at: [h.x, h.z], name: what ? plainOf(what) : name(h) }
  }

  /** Some way along the running water, on his side of it. way: 0 when he does not say which way. Then he goes on as he is turned. */
  #follow(way: Way | 0): string {
    const s = this.state, bank = bankHere(s)
    const off = bank ? Math.hypot(bank.stand[0] - s.x, bank.stand[1] - s.z) : Infinity
    if (off > 3 && waterNear(s.x, s.z, REACH)) return 'The water stands still here.'
    if (!bank) return 'You do not know where there is a stream.'
    if (off > IN_SIGHT) return 'You are not at a stream here.'
    const on: Way = Math.sin(s.heading) * bank.way[0] + Math.cos(s.heading) * bank.way[1] < -0.2 ? -1 : 1
    for (const d of way ? [way] : [on, -on as Way]) {
      const to = bankAlong(s, bank, d)
      if (to) {
        const says = this.#looksOut(() => this.#walk(to.stand, `a place further ${d < 0 ? 'up' : 'down'} the stream`, [to.stand[0] + to.way[0] * d * 3, to.stand[1] + to.way[1] * d * 3])) // he stays turned the way that he goes
        if (this.#stops) this.#onAlong(to, d)
        return this.#found ? UNTIL_FOOD : says
      }
    }
    return `You find no way further ${way < 0 ? 'up' : way ? 'down' : 'along'} the stream from here.`
  }

  /** With "sense" he goes on along the bank, piece by piece, until he sees food that he did not know of. */
  #onAlong(bank: NonNullable<ReturnType<typeof bankHere>>, d: Way) {
    const s = this.state, a = s.activity
    for (let i = 1; i < PIECES && a.kind === 'walk' && !a.goal && !this.#found; i++) {
      const next = bankAlong(s, bank, d)
      if (!next) break
      const way = findPath(a.path.at(-1)!, next.stand, walkable(s.built)), until = untilFood(s, way, this.now()), end = way.at(-1)!
      if (!until && Math.hypot(end[0] - next.stand[0], end[1] - next.stand[1]) > 1) break
      a.path = [...a.path, ...(until ?? way).slice(1)]
      if (until) { a.to = 'another spot'; this.#found = true }
      bank = next
    }
    this.#arm(); this.changed()
  }
  /** The long walks that he began to one side, the last ones. Not saved: after a new start he can try one of them once more. */
  tried: Tried[] = []
  #finds: Finds = {} // the food that he came upon, until he has heard of it
  #halted = false // a voice ends this walk
  /** With "sense" a voice ends a long walk after some steps, so that nobody waits for him for long. */
  #halt() {
    const s = this.state, a = s.activity
    if (!grows('sense') || a.kind !== 'walk' || (a.ride && this.grown.by('ride', r => r.mayStop) === false) || a.relief || a.about || a.trip || a.to === BACK || this.alone) return
    const p = poseAt(s, this.now()), end = a.path.at(-1)!, long = pathLength(a.path), gone = Math.max(0, p.walked - (a.before ?? 0)), on = a.goal ? Math.hypot(a.goal[0] - end[0], a.goal[1] - end[1]) : 0
    if ((a.before ?? 0) + long + on <= SHORT_WALK || long + on - gone <= GOES_ON + HEARS) return
    s.activity = { ...a, path: gone + HEARS < long ? some(a.path, gone + HEARS) : a.path, goal: a.goal ?? [end[0], end[1]] }
    this.#halted = true; this.#arm(); this.changed()
  }
  #before: State['seen']['things'] | undefined // what he knew when this walk began. Only with "sense"
  #stops = false // he goes without a goal, and food that he did not know of ends this walk when he is hungry
  #found = false // this walk ends at such food
  #open = false
  #looksOut(walk: () => string): string { this.#open = grows('sense'); try { return walk() } finally { this.#open = false } }

  /** Slow steps that frighten nobody. */
  walkSoftly(target: string): string {
    this.#soft = true
    try { return this.walkTo(target) } finally { this.#soft = false }
  }

  lookAt(target: string): string {
    const words = this.grown.by('farm', f => f.called(bare(target))) ?? this.grown.by('plant', p => p.holds(bare(target))) ?? bare(target), full = this.#meant(words, 0), seen = this.stories.look(words) ?? this.stories.look(full) ?? this.grown.by('other', o => o.look(full, this.state, this.now())) ?? this.wild.look(full)
    if (typeof seen === 'string') return seen
    if (this.wild.find(full)) this.grown.feels?.met(this.state)
    if (Math.hypot(seen.at[0] - this.state.x, seen.at[1] - this.state.z) > 0.1) this.#face(seen.at)
    this.changed()
    const water = isWater(full) || /\btrap\b/i.test(full) ? this.grown.by('learns', l => l.water(this.state, this.now())) : undefined
    const known = this.grown.by('learns', l => l.recalls(full, seen.text))
    return [seen.text, this.grown.by('cup', c => c.looks(full)), water, known].filter(Boolean).join(' ')
  }
  /** What does not go through repeats(): he gathers, picks up, lays down and walks. With "learns" the third same answer on one day gets its end. */
  asks(act: string, on: string, says: string): string { const end = this.grown.by('learns', l => l.asked(act, on, says, this.now())); return end ? `${says} ${end}` : says }

  #answers = { day: 0, times: new Map<string, number>() }
  /** The same act with the same answer on one day: from the third time on he knows that it is not new. It is not saved, so after a new start of the program it counts from the beginning. on: the thing, for what he learns from it. */
  repeats(act: string, says: string, of = '', on = of): string {
    const a = this.state.activity
    if (act !== 'look' && a.kind === 'try' && !didFail(a.then.event)) return says // it worked, so nothing was in vain
    const day = dayNumber(this.state.born, this.now()), key = `${act} ${of} ${withoutNearest(says)}`
    if (this.#answers.day !== day) this.#answers = { day, times: new Map() }
    const n = (this.#answers.times.get(key) ?? 0) + 1
    this.#answers.times.set(key, n)
    const end = this.grown.by('learns', l => l.asked(act, on, says, this.now()))
    if (end) return `${says} ${end}`
    return n < 3 ? says : `${says} You have ${act === 'look' ? 'looked' : 'tried'} more than once already today, and it was the same.`
  }

  acts(a: State['activity']) { this.state.activity = a; this.#arm(); this.changed() }
  offer(animal: string): string { return this.wild.offer(animal, REACH) }
  readLetter(): string { return this.#box() ?? this.wild.read() }
  writeLetter(text: string): string { return this.#box() ?? this.wild.write(text) }
  #box() { const b = this.making.beside('mailbox'); if (b) this.#face([b.x, b.z]); return b ? undefined : 'There is no mailbox within reach.' }

  walk(turn: number, metres: number): string {
    atTree(this.state, this.now())
    const h = this.state.heading - (turn * Math.PI) / 180 // a positive turn is to the raccoon's right
    const m = Math.min(Math.max(metres, 0), grows('sense') ? FAR_WALK : SHORT_WALK)
    const from: Pt = [this.state.x, this.state.z], to: Pt = [from[0] + Math.sin(h) * m, from[1] + Math.cos(h) * m], says = m > SHORT_WALK ? this.#looksOut(() => this.#walk(to, 'another spot')) : this.#walk(to, 'another spot'), a = this.state.activity
    if (m > SHORT_WALK && grows('sense')) this.tried = [...this.tried, { x: from[0], z: from[1], to: h }].slice(-MOST_TRIED)
    if (this.#found) return UNTIL_FOOD
    if (m < 0.15) return 'You did not take a step.'
    if (says.startsWith('You are already')) return `${inTheWay(from, to)} You are where you were.`
    const end = a.kind === 'walk' && !(a.goal && grows('sense')) && says === 'You walked to another spot.' ? a.path.at(-1)! : to
    return Math.hypot(end[0] - to[0], end[1] - to[1]) > 1 ? `You walked some steps. ${inTheWay(end, to)}` : says
  }

  /** To a point on the ground, for the life without a mind. */
  goTo(to: Pt, name = 'another spot'): string { return this.#walk(to, name) }

  #way: Walk | undefined // the walk that he is on
  #noWay: { to: Pt; from: Pt; land: Grid } | undefined // the last goal that he could not come nearer to. The same search again would find the same
  #search: ReturnType<Walk['next']> | undefined // it looks for the next part of it, and is not ready yet

  /** A horse goes on no raft: when his way leads over the water, he gets down first. */
  #onFoot(up: boolean, says: string): string {
    const a = this.state.activity; if (!(a.kind === 'walk' && a.trip) || !up) return says
    this.grown.by('ride', r => r.ends()); return `You get down from the horse. ${says}`
  }
  #walk(to: Pt, name: string, face?: Pt): string {
    const s = this.state, rides = this.grown.by('ride', r => r.sets()), pulls = rides ? undefined : this.grown.by('cart', c => c.sets()), land = rides?.land ?? pulls?.land ?? walkable(s.built), dying = stepOf(s) === 'dying', from: Pt = pulls?.from ?? [s.x, s.z], sails = this.alone ? undefined : this.grown.by('boat', p => p.sailing.way(to, name, face)) // his legs alone never go on the water
    if (sails) return this.#onFoot(!!rides, sails)
    this.#before = grows('sense') ? s.seen.things : undefined; this.#stops = this.#open && !dying; this.#found = false; this.#halted = false
    this.#way = new Walk(to, land)
    this.#search = this.#way.next(from)
    const walk = { kind: 'walk' as const, start: this.now() + (sits(s, this.now()) ? RISES : 0), to: name, ...this.#tempo(), ...(this.#soft && { soft: true as const }), ...(rides && { ride: true as const }) }
    const no = this.#noWay, same = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.15
    const found = no && no.land === land && same(no.to, to) && same(no.from, from) ? { path: [from, from], more: false } : inSlice(this.#search, pulls || rides ? 60 : undefined)
    if (!found) { // it takes longer: he looks round for the way
      s.activity = { ...walk, path: this.#still(), goal: to }
      this.#lookOn()
      this.changed()
      return rides ? `You set out for ${name}, high on the back of the horse.` : pulls ? `You hold ${this.grown.by('cart', c => c.holds)}, and you set out for ${name}.` : `You walked to ${name}.`
    }
    this.#search = undefined
    const until = this.#stops && found.path.length > 1 ? untilFood(s, found.path, this.now()) : undefined, comes = rides ? this.grown.by('ride', r => r.draws(until ?? found.path, to, name, walk.tempo, found.more && !until)) : pulls && this.grown.by('cart', c => c.draws(until ?? found.path, to, walk.start, walk.tempo, found.more && !until)), all = comes?.path ?? until ?? found.path, more = comes && 'more' in comes ? comes.more : found.more && !until && !comes?.stops
    if (comes && 'feet' in comes) return `${comes.says} ${this.#walk(to, name, face)}` // the horse has no room there, and he is down
    if (comes) { walk.tempo = comes.tempo; face = undefined; if (all.length < 3 && Math.hypot(all.at(-1)![0] - s.x, all.at(-1)![1] - s.z) < 0.15) { this.changed(); return comes.says } }
    if (until) { this.#found = true; face = undefined }
    const path = dying ? some(all, FEW_STEPS) : all, [x, z] = path.at(-1)!, short = path !== all, left = Math.hypot(to[0] - x, to[1] - z)
    if (short) face = undefined
    if (Math.hypot(x - s.x, z - s.z) < 0.15) {
      if (face) this.#face(face)
      this.changed()
      return left > 3 && name !== 'another spot' ? `You found no way to ${name}.` : `You are already at ${name}.`
    }
    const long = !short && more // then this path is only the first part of the way
    // A last short step turns the raccoon to the thing it walked to.
    if (face && !long) {
      const d = Math.hypot(face[0] - x, face[1] - z), e: Pt = [x + ((face[0] - x) / d) * 0.05, z + ((face[1] - z) / d) * 0.05]
      if (d > 0.1 && !land.blocked(...e)) path.push(e)
    }
    s.activity = { ...walk, path, to: short || until ? 'another spot' : name, ...(long && { goal: to }) }
    this.wild.walks()
    this.#arm()
    this.changed()
    if (comes && rides) return comes.says
    if (comes) return `You walked ${comes.stops || left > 1.2 && !long ? 'towards' : 'to'} ${name}. ${comes.says}`
    if (short) return `You walked some steps to ${name}. Then your legs gave way, and you are not there yet.`
    return left > 3 && !long && name !== 'another spot' ? `You walked towards ${name}. You found no way to go nearer.` : `You walked to ${name}.`
  }
  #stood = 0 // since when he stands at that spot
  /** Between two thoughts he walks some steps round and comes back to the same spot, turned as before, so all that he knows about what lies near him stays true. It is no act of his: no event, and nobody tells him.
   *  ms: so much time is free. */
  stroll(ms: number): boolean {
    const s = this.state, now = this.now(), n = needs(s, now)
    if (s.activity.kind !== 'idle' || (s.afloat && !s.afloat.land) || this.alone || s.died || s.waits || s.unheard.length || s.body.sick || stepOf(s) !== 'well' || n.sleep < 15 || !!this.making.heavy() || !!this.grown.by('cart', c => c.pulls) || !!this.grown.by('ride', r => r.on) || homeAt(s.built, s.x, s.z)) return false
    const land = walkable(s.built), from: Pt = [s.x, s.z], turn = Math.random() < 0.5 ? 1 : -1, way: Pt[] = [from]
    const tempo = 0.55, most = ((ms / 1000 - 2) * tempo * SPEED), size = Math.min(2.6, most / 5) * (0.7 + 0.3 * Math.random()), first = s.heading + turn * (0.3 + 0.6 * Math.random())
    if (size < 0.7) return false
    for (const [k, far] of [[0, 1], [0.9, 1.35], [1.8, 1]] as const) { // a round, not to and fro
      const to: Pt = [from[0] + Math.sin(first + turn * k) * size * far, from[1] + Math.cos(first + turn * k) * size * far]
      if (land.blocked(...to)) return false
      way.push(to)
    }
    way.push(from)
    for (let i = 1; i < way.length; i++) for (let k = 0.1; k < 1; k += 0.1) if (land.blocked(way[i - 1]![0] + (way[i]![0] - way[i - 1]![0]) * k, way[i - 1]![1] + (way[i]![1] - way[i - 1]![1]) * k)) return false
    way.push([from[0] + Math.sin(s.heading) * 0.02, from[1] + Math.cos(s.heading) * 0.02])
    if (pathLength(way) > most) return false
    this.#stood = s.activity.start ?? now
    s.activity = { kind: 'walk', path: way, start: now, to: '', tempo, about: true }
    this.#arm(); this.changed()
    return true
  }
  /** He stands, and does not turn. */
  #still(): Pt[] { const { x, z, heading } = this.state; return [[x, z], [x + Math.sin(heading) * 0.001, z + Math.cos(heading) * 0.001]] }
  #lookOn() { this.#timer?.(); this.#timer = this.clock.after(LOOKS, () => this.#finish()) }

  /** The next part of a long walk. false: he is there, his body cannot wait, or there is no way that brings him nearer. */
  #further(a: Extract<State['activity'], { kind: 'walk' }>, to: Pt): boolean {
    if (this.grown.by('cart', c => c.broke())) return false
    const rides = this.grown.by('ride', r => r.sets()), afoot = this.grown.by('ride', r => r.afoot())
    const s = this.state, now = this.now(), long = pathLength(a.path), gone = (a.before ?? 0) + (long < 0.01 ? 0 : long), dying = stepOf(s) === 'dying', pulls = rides ? undefined : this.grown.by('cart', c => c.sets()), land = rides?.land ?? pulls?.land ?? walkable(s.built), at: Pt = pulls?.from ?? [s.x, s.z]
    if (Math.hypot(to[0] - s.x, to[1] - s.z) < (gone && !afoot ? 3 : 0.15) || reliefHours(s, now) >= BURSTS || awakeHours(s, now) >= DROPS || (dying && gone > 0)) return false
    if (this.#way?.to !== to && !(this.#way && this.#way.to[0] === to[0] && this.#way.to[1] === to[1]) || this.#way!.grid !== land) { this.#way = new Walk(to, land); this.#search = undefined } // after a start of the program, or when he has built something
    this.#search ??= this.#way!.next(at)
    const found = inSlice(this.#search)
    if (!found) { s.activity = { ...a, ...(a.ride && !rides && { ride: undefined }), path: this.#still(), start: now, before: gone }; this.#lookOn(); return true }
    this.#search = undefined
    const until = this.#stops ? untilFood(s, found.path, now) : undefined
    if (until) Object.assign(found, { path: until, more: false })
    const comes = rides ? this.grown.by('ride', r => r.draws(found.path, to, a.to, this.#tempo().tempo, found.more)) : pulls && this.grown.by('cart', c => c.draws(found.path, to, now, this.#tempo().tempo, found.more))
    if (comes && 'feet' in comes) return this.#further(a, to)
    if (comes && 'more' in comes) { found.path = comes.path; found.more = comes.more } else if (comes) { found.path = comes.path; if (comes.stops) found.more = false; if (comes.short) this.grown.by('cart', c => c.news(comes.says)) }
    const { goal: _, ...rest } = a, path = dying ? some(found.path, FEW_STEPS) : found.path, end = path.at(-1)!
    if (Math.hypot(end[0] - s.x, end[1] - s.z) < 0.15) { this.#noWay = { to, from: at, land }; return false }
    s.activity = { ...rest, ...(a.ride && !rides && { ride: undefined, ...this.#tempo() }), ...(comes && { tempo: comes.tempo }), path, start: now, before: gone, ...(until || comes?.stops ? { to: 'another spot' } : found.more || Math.hypot(end[0] - to[0], end[1] - to[1]) > 3 ? { goal: to } : {}), ...(path !== found.path && { goal: undefined, to: 'another spot' }) }
    this.wild?.walks() // at a start the animals are not here yet, and a walk from before can go on
    this.#arm()
    this.changed()
    return true
  }

  /** Makes the land round him ready in small steps, while nothing hurries. */
  #scout() {
    const { x, z } = this.state, work = lookAhead([x, z], walkable(this.state.built))
    const all = (function* () { yield* work; yield* landmarksAhead([x, z]); return true })(), on = () => { this.#ahead = step(this.clock, 'the land round him', () => AHEAD_EVERY, () => { if (!inSlice(all, 10)) on() }) }
    this.#ahead?.()
    on()
  }
  #ahead: (() => void) | undefined

  /** A cold and a bad mood make it slow, a very good mood a little fast. */
  #tempo() { const m = this.state.mood.level, step = stepOf(this.state); return { tempo: (this.#soft ? 0.5 : 1) * (this.state.body.sick ? 0.65 : 1) * (this.making.tries.frail ? 0.7 : 1) * (m < 28 ? 0.75 : m < 45 ? 0.88 : m > 80 ? 1.1 : 1) * (step === 'dying' ? 0.6 : step === 'danger' ? 0.8 : 1) * (1 - 0.4 * oldness(this.state, this.now())) } }
  /** Something happened that lifts the mood or pulls it down. With "stirs" only what has a cause does, and stirs.ts knows the large things from what happened. */
  #touch(much: number, cause?: string) {
    if (grows('stirs')) { if (cause) this.grown.by('stirs', p => p.touched(much, cause)); return }
    this.state.mood.level = Math.min(100, Math.max(0, this.state.mood.level + much))
  }

  #face([x, z]: Pt) { this.state.heading = Math.atan2(x - this.state.x, z - this.state.z) }

  turn(degrees: number): string {
    this.#seeing()
    this.state.heading = (this.state.heading - (degrees * Math.PI) / 180) % (2 * Math.PI)
    this.#seeing()
    this.changed()
    return 'You turned.'
  }

  /** many: of stuff. Without it, and with "sense", one when he names one, and all that lies there when he names more: "sticks". */
  pickUp(name: string, many?: number): string {
    const s = this.state, reach = (i: Item) => Math.hypot(i.x - s.x, i.z - s.z) <= REACH, full = this.#meant(name)
    const hidden = s.items.some(i => i.name === full && reach(i)) ? undefined : this.stories.pickUp(name) // what lies open before him comes before what is hidden
    if (hidden) return hidden
    name = full
    const item = s.items.find(i => i.name === name && reach(i)) ?? s.items.find(i => i.name === name)
    const made = item ? undefined : this.making.find(name)
    if (!item && !made && this.making.holdsMat(name)) return `You already hold the ${this.making.held()!.name}.`
    const wedge = item || made ? undefined : this.grown.by('stone', p => p.takes(name))
    if (wedge) return wedge
    if (!item && !made) return stuffIn(name) || this.making.tries.kindNear(name, NEAR_BY) ? this.making.tries.gather(name, many ?? (grows('sense') && isOne(name) ? 1 : undefined)) : `There is no "${name}".`
    if (item && s.holding === item.id) return `You already hold the ${name}.`
    if (s.holding) return `You hold the ${this.held()!.name} already. One paw does not hold the ${made?.name ?? name} too.`
    if (!item) return this.making.pickUp(made!)
    if (!reach(item)) return `The ${name} is too far away to reach.`
    s.holding = item.id
    delete item.on
    delete item.slot
    const first = !!item.came && !item.mine && !isFruit(item.id)
    if (first) item.mine = true
    this.#enjoy(item.name, 20, item.id)
    this.changed(`Picked up the ${name}`)
    return `You hold the ${name}.${first && textOf(item.id) ? ` ${textOf(item.id)}` : ''}${unwrap(this, item)}`
  }

  /** Something is not as it was, and he sees it now. It ends a rest, as all that is rare: see hand.ts. */
  strange(text: string) { const d = this.state.wild; d.news = [...d.news, { at: this.now(), text }].slice(-6); this.#stir(); this.changed(text) }

  /** turn: only for a thing that he built, in degrees. At 0 it faces him. */
  putDown(on?: string, turn = 0): string {
    const s = this.state, item = s.items.find(i => i.id === s.holding)
    if (s.afloat && !s.afloat.land && (item || this.making.held()) && !(on && /\b(water|lake)$/i.test(on))) return `The wood under you moves with the water, and the ${(item ?? this.making.held())!.name} slides to the edge. You take it up again.`
    if (this.making.held()) return this.making.putDown(turn, on)
    if (!item) return 'You hold nothing.'
    const byFire = on && LAID_ON_FIRE.test(on.trim().toLowerCase()) ? this.grown.by('cup', c => c.toFire()) : undefined
    if (byFire) return byFire
    const opens = this.stories.putDown(on)
    if (opens) return opens
    if (on && /\b(water|pool|stream|river|lake)$/i.test(on) && waterNear(s.x, s.z, REACH)) return this.making.tries.play.float([{ what: item.name, n: 1, item }])
    // A bed is no table, but a small thing can lie at its edge.
    const bed = on ? this.making.find(on) : undefined, by = bed?.what === 'bed of leaves' && Math.hypot(bed.x - s.x, bed.z - s.z) < 3 ? on!.replace(/^the /i, '') : ''
    const place = on && !by && !/^(ground|grass|floor)$/.test(on) ? this.making.surface(on) : undefined
    if (on && !by && !place && grows('sense') && !/^(ground|grass|floor)$/.test(on)) {
      const keeps = this.making.tries.stores.keepsFind(on, item)
      if (keeps) { if (!keeps.done) return keeps.says; s.holding = null; const spilt = this.grown.by('cup', c => c.falls(item)); this.changed(`Put the ${item.name} ${keeps.done}`); return spilt ? `${keeps.says} ${spilt}` : keeps.says }
    }
    if (on && !by && !place && !/^(ground|grass|floor)$/.test(on)) { const known = grows('sense') ? this.making.tries.knownAt(on) : undefined; return known && !known.here ? `The ${known.name.replace(/^(the|my|your) /i, '')} is too far away to reach.` : `You cannot put things on "${on}".` } // near() in acts.ts goes there first
    if (place && Math.hypot(place.at[0] - s.x, place.at[1] - s.z) > REACH) return `The ${on} is too far away to reach.`
    if (place) {
      const n = s.items.filter(i => i.on === place.name).length // side by side on the surface
      Object.assign(item, { x: place.at[0] + 0.15 * Math.sin(n * 2.4), z: place.at[1] + 0.15 * Math.cos(n * 2.4), on: place.name })
    } else Object.assign(item, { x: s.x + Math.sin(s.heading) * 0.45, z: s.z + Math.cos(s.heading) * 0.45 })
    s.holding = null
    this.changed(`Put the ${item.name} ${place ? `on the ${on}` : by ? `at the edge of the ${by}` : 'on the ground'}`)
    return by ? `You put down the ${item.name} at the edge of the ${by}.` : `You put down the ${item.name}.`
  }

  held(): { id: string; name: string } | undefined { return this.state.items.find(i => i.id === this.state.holding) ?? this.making.held() }

  feel(word: string, why: string): string {
    this.state.feeling = { at: this.now(), word: cut(word, 40), why: cut(why, 300) }
    this.changed()
    return 'You know what you feel.'
  }

  say(text: string): string {
    this.state.said = { at: this.now(), text: cut(text, 600) }
    const heard = this.wild.said(text)
    this.changed(`Said: "${cut(cleanWords(text), 200)}"`)
    return `You spoke aloud.${this.making.tries.play.heard(text)}${heard ? ` ${heard}` : ''}` // "You said it" looked to him like an answer from somebody
  }

  writeDiary(text: string): string {
    const s = this.state, wrote = this.making.pages.all.length > 0 // before he can write it is only a thought
    s.diary = this.#diary.near([...s.diary, { at: this.now(), text: cut(text, 4000), wrote }])
    this.changed(wrote ? 'Wrote in the diary' : 'Kept a thought')
    return wrote ? 'It is in your diary.' : 'It stays in your head.'
  }

  when(at: number) { return `day ${dayNumber(this.state.born, at)}, ${timeWords(at)}` }

  /** All of his diary, the oldest entry first. In the state are only the last ones. */
  get diary() { return this.#diary.all(this.state.diary) }
  /** The last pages, or those from a day on. */
  readDiary(day?: number, long?: number): string { return this.#diary.read(this.state.diary, { born: this.state.born, when: at => this.when(at), day, paper: this.making.pages.all.length > 0, ...(long && { long }) }) }

  /** He came up to a tree and sits down there: he turns his side to the trunk, else his nose would be in it. */
  #besideTree() {
    const s = this.state, gap = (t: { x: number; z: number; trunk: number }) => Math.hypot(t.x - s.x, t.z - s.z) - t.trunk, tree = treesNear(s.x, s.z, 4).filter(t => gap(t) < 0.8).sort((a, b) => gap(a) - gap(b))[0]
    if (!tree) return
    const to = Math.atan2(tree.x - s.x, tree.z - s.z), off = Math.atan2(Math.sin(s.heading - to), Math.cos(s.heading - to)) // how far he looks past it
    if (Math.abs(off) < Math.PI / 2) s.heading = to + (off < 0 ? -1 : 1) * Math.PI / 2
  }
  /** With "sense": his bed has a better roof than the place where he stands beside it, so he goes in and rests there. In rain he goes some steps for it. Before this he sat behind the wall of his shelter, and heard that he was on his bed. on: the bed in which he sleeps now. */
  #intoBed(on?: Built) {
    const s = this.state, now = this.now(), roof = (p: { x: number; z: number }) => 1 - exposure(s.built, p.x, p.z).rain, land = walkable(s.built), falls = this.#rainedOn(now), fire = roundAt(s, now, s).fire > 0
    const far = (b: Built) => Math.hypot(b.x - s.x, b.z - s.z), bed = s.built.filter(b => (on ? b === on : isBed(b) && !b.held && (distanceTo(b, s.x, s.z) < 1 || (falls && !fire && far(b) < BED_IN_RAIN))) && roof(b) > roof(s) + 0.2).sort((a, b) => far(a) - far(b))[0]
    if (bed && canReach([s.x, s.z], land)([bed.x, bed.z])) Object.assign(s, { x: bed.x, z: bed.z, heading: bed.turn })
  }
  rest(minutes: number, deep = false, meanwhile?: string): string { // minutes of his day
    const asked = Math.min(Math.max(minutes, 1), 12 * 60)
    const now = this.now(), m = deep ? asked : this.#sits(asked, now), seat = deep ? undefined : this.making.seat()
    if (!seat && !deep && grows('sense')) this.#intoBed()
    if (!seat && this.grown.drives) this.#besideTree() // without his drive he lives as in the version before
    this.state.activity = { kind: 'rest', start: now, until: now + m * MINUTE, ...(deep && { deep: true as const }), ...seat, ...(meanwhile && { meanwhile }) }
    this.#sat = { start: now, warm: this.state.body.warm }
    this.#arm()
    const on = seat ? this.making.nameOf(seat.on) : restsOn(this.state, this.state)?.name
    this.changed(seat ? `Sat down on the ${on}` : 'Sat down to rest')
    return `You rested${on ? ` on the ${on}` : ''}${Clothes.under(this.state, this.state)}.${Clothes.wet(this.state, this.state)}`
  }

  /** His bed is near, but he lies down without it: he feels the ground and knows where the bed is, before he sleeps. One time in an evening, and never when his body is in need. With "sense" and "pace" also when he is ill or something broke his sleep: only who can hardly stand sleeps at once. */
  #liesDown(): string | undefined {
    const s = this.state, now = this.now(), far = (b: { x: number; z: number }) => Math.hypot(b.x - s.x, b.z - s.z)
    const step = stepOf(s), needy = grows('sense') && grows('pace') ? step === 'danger' || step === 'dying' : s.body.sick || step !== 'well' || this.making.tries.weak || cutShort(s)
    if (needy || s.events.some(e => e.text.startsWith(LAY) && !isSpeech(e.text) && now - e.at < EVENING)) return
    const bed = s.built.filter(b => isBed(b) && far(b) < (this.grown.needs ? BED_KNOWN : BED_NEAR)).sort((a, b) => far(a) - far(b))[0]
    if (!bed || this.grown.needs?.toldBed(now)) return
    const air = degreesAt(now, s), on = homeAt(s.built, s.x, s.z) ? 'floor' : 'ground', d = far(bed)
    this.changed(LAY + on)
    return `You lay down on the bare ${on}. It is hard${air < 6 ? ' and cold' : air < 16 ? ' and cool' : ''}, and you are still awake. ${/^\p{Lu}/u.test(bed.name) ? bed.name : `Your ${bed.name.replace(/^(the|my|an?) /, '')}`} is ${d < 12 ? howFar(d) : 'some way off'}, ${sideOf(s, bed.x, bed.z)}.`
  }
  /** One hour of sleep for three hours awake. A bed within reach is where he lies down. feels: his mind can still think again when he lies on the ground. here: he said that he sleeps just where he is. With "sense" he can begin to walk to his bed instead, and then he sleeps after it: see near() in acts.ts. */
  sleep(feels = false, here = false): string {
    const s = this.state, now = this.now()
    const wide = wideAwake(s, now)
    const late = grows('sense') && (hourOf(now) >= this.#nightFrom(NIGHT, now) || hourOf(now) < 5) && awakeHours(s, now) >= LIES_AWAKE // after a sleep in the evening he can sleep on in the same night
    const early = grows('evening') && hourOf(now) >= EARLY && hourOf(now) < this.#nightFrom(EARLY, now), fresh = early && needs(s, now).sleep >= EDGES.sleep[0]!
    if (wide || (rested(s, now) && !late) || fresh) { // he lies there for a while. Without it each new try is a thought that costs money
      const longer = this.#tries(now, wide || !early || awakeHours(s, now) < LIES_AWAKE)
      s.activity = { kind: 'rest', start: now, until: now + (longer || (grows('restless') ? this.#sits(LIES, now) : STILL)) * MINUTE }; if (longer) this.#seat = { start: now, how: 'good' }; this.#sat = { start: now, warm: s.body.warm }; this.#arm(); this.changed()
      return `You lie still with closed eyes, but no sleep comes. ${!wide && early && awakeHours(s, now) >= LIES_AWAKE ? 'It is early, and you are not tired yet' : !wide && grows('sense') && (hourOf(now) >= BEDTIME || hourOf(now) < 5) ? 'You slept not long ago, and you are not tired yet' : !wide && !rested(s, now) ? 'It is early, and you are not tired yet' : `You ${wide ? 'are wide awake' : 'have slept enough'}`}.`
    }
    if (this.#home(true)) this.#byItself = `${this.#byItself} Your eyes fell shut on the water. The wood touched the shore, and you lay down on the land.`.trim()
    const bed = this.making.beside('bed') ?? this.making.beside('bed of leaves') ?? s.built.find(b => b.what === 'bed of leaves' && !b.held && b.left < b.work && distanceTo(b, s.x, s.z) < REACH) // a thin bed is better than none
    const went = feels && !here ? this.#toBed() : undefined
    if (went) return went
    const lies = feels && !here && !bed && this.#liesDown()
    if (lies) return lies
    if (bed && grows('sense') && grows('pace')) this.#intoBed(bed)
    const keeps = feels && !early ? this.grown.by('stirs', p => p.wakeful()) : undefined // something large of this day: he lies there with it for a while, and then he can sleep. Not at a short nap: the night is still to come
    if (keeps) {
      s.activity = { kind: 'rest', start: now, until: now + LIES_WITH * MINUTE, awake: true }; this.#seat = { start: now, how: 'good' }; this.#sat = { start: now, warm: s.body.warm }; this.#arm(); this.changed('Lay awake')
      return `You lie still with closed eyes, but no sleep comes. ${keeps}`
    }
    // When he is tired at night he sleeps on towards the morning, up to a half longer than he needs. With "sense" his night begins in the evening and lasts until the first light.
    const need = Math.min(Math.max((awakeHours(s, now) / PER_SLEEP) * (1 + 0.35 * oldness(s, now)), 0.5), 8), h = hourOf(now), sense = grows('sense'), light = sense ? lightHours(now, s).from : MORNING, night = h >= this.#nightFrom(sense && need >= TIRED ? BEDTIME : NIGHT, now) || h < light - 0.5
    const hours = early ? NAP : night && sense ? Math.max(need, (light - h + 24) % 24) : night ? Math.min(need * 1.5, Math.max(need, (MORNING - h + 24) % 24)) : need
    s.activity = { kind: 'sleep', start: now, until: now + hours * HOUR, bed: !!bed, ...(bed && { on: bed.id }), ...(early && { short: Math.max(0, awakeHours(s, now) / PER_SLEEP - NAP) }) }; this.#lay = { start: now, food: s.body.food } // after a nap he is still as tired as he was, without the hours that it gave him
    this.#arm()
    this.changed(bed ? `Went to sleep ${/^mat/.test(bed.name) ? 'on' : 'in'} the ${bed.name}` : homeAt(s.built, s.x, s.z) ? 'Fell asleep on the floor' : 'Fell asleep on the ground')
    return `You slept${bed ? '' : ` on the bare ${homeAt(s.built, s.x, s.z) ? 'floor' : 'ground'}`}${Clothes.under(s, s)}.${Clothes.wet(s, s)}`
  }

  /** A piece of fruit that he holds, a bowl from the pot, or what he has and what grows within reach. */
  eat(name = ''): string {
    const s = this.state, now = this.now(), held = s.items.find(i => i.id === s.holding), start = (food: number, what: string, dish?: string) => { s.activity = { kind: 'eat', start: now, until: now + 20_000, what, food, drink: 6, ...(dish && { dish }) }; this.#arm(); this.changed() }
    if (held && isFruit(held.id) && (!name || name === held.name)) { this.grown.feels?.loose(held.what ?? 'fruit'); s.holding = null; s.items = s.items.filter(o => o !== held); start(stuff(held.what ?? 'fruit').food ?? 10, held.what ?? 'fruit'); return `You ate ${held.what ? `the ${held.name}` : 'a fruit'}.` }
    const dish = !name || !stuffIn(name) || /soup|stew|tea|pot|bowl|compote/.test(name) ? this.making.bowl() : undefined
    if (dish) { start(dish.food, dish.name, dish.name); return `You ate a bowl of ${dish.name}.` }
    if (/\b(soup|stew|tea|compote)\b/i.test(name)) return `There is no ${name} here that you can eat.`
    return this.grown.by('bees', b => b.eats(name)) ?? this.making.tries.eat(name)
  }

  /** At the latrine when it is near, else behind the next tree. */
  relieve(): string {
    const s = this.state, now = this.now(), hole = this.making.beside('latrine') ?? s.built.find(b => b.what === 'latrine' && b.left <= 0 && distanceTo(b, s.x, s.z) < REACH)
    if (!hole) return this.#behindTree() ? `You went behind a tree.${s.activity.kind === 'walk' && Math.hypot(s.activity.path.at(-1)![0] - s.x, s.activity.path.at(-1)![1] - s.z) > 3 ? leftOf(s.activity) ? ' It stands some way from where you were, and you went back after it.' : ' It stands some way from where you were, and you are there now.' : ''}` : 'There is no tree near you. You did it where you stood.'
    this.#face([hole.x, hole.z])
    s.activity = { kind: 'toilet', start: now, until: now + TOILET, on: hole.id }
    this.#arm()
    this.changed()
    return 'You used the latrine.'
  }

  #work(kind: keyof typeof WORK, times = 1) {
    const now = this.now()
    this.state.activity = { kind, start: now, until: now + times * WORK[kind][0] * this.making.pace(kind) }
    this.#arm()
    this.changed()
  }
  /** What is in his cup. */
  #holds(id: string): string { const inside = this.grown.by('cup', c => c.holds(id)); return inside ? `, ${inside}` : '' }
  #atWater() { const p = waterNear(this.state.x, this.state.z, REACH) ?? this.making.basin() ?? this.stories.water(); return !!p && (this.#face(p), true) }

  wash(): string {
    if (!this.#atWater()) return 'There is no water within reach.'
    if (this.now() - this.state.washed > 6 * HOUR) this.state.body.hurt *= 0.8 // a clean wound closes sooner. It is no cleaner after the second time
    this.making.sip()
    this.#work('wash')
    return 'You washed.'
  }

  drink(): string {
    if (!this.#atWater()) return this.grown.by('cup', c => c.drink()) ?? 'There is no water within reach.'
    this.making.sip()
    this.#work('drink')
    return 'You drank water.'
  }

  water(): string {
    const bed = this.making.beside('garden bed')
    if (!bed) { const says = this.grown.by('plant', p => p.waters()); if (says) this.#work('water'); return says ?? 'There are no plants of yours within reach.' }
    const all = this.grown.by('farm', f => f.waters()) // all the beds of his garden in one go
    if ((all?.rows ?? this.making.tries.rowsOf(bed)).every(r => !r)) return 'Nothing is planted here.'
    this.#face([bed.x, bed.z])
    this.#work('water', all?.beds)
    return 'You watered the plants.'
  }

  draw(title: string, strokes: Stroke[]): string {
    const no = this.making.canvas()
    if (no) return no
    const s = this.state, drawing = { at: this.now(), title: cut(title, 80), strokes, hand: this.making.skill('drawing') }
    addLine(join(this.#dir, 'drawings.jsonl'), JSON.stringify(drawing))
    s.board = null
    s.drawings = [...s.drawings, drawing].slice(-KEEP_DRAWINGS)
    this.#work('draw')
    return `You drew a picture. It ${s.drew?.on === 'rock' ? 'is on the rock' : s.drew ? 'lies' : 'is on the drawing board'} in front of you.`
  }

  /** He gives a place a name. undefined: it is not a place that he knows. */
  namePlace(what: string, name: string): string | undefined {
    this.#live()
    const to = cut(cleanName(name), LONGEST_NAME).trim(), was = this.state.seen
    if (!HERE.test(what.trim().toLowerCase().replace(/^the /, '')) && !this.place(what)) return undefined
    if (!to || this.place(to) || isLandmark(to) || materialOf(to) || this.state.items.some(i => i.name === to.toLowerCase()) || this.making.find(to, false)) return `"${to || name.slice(0, 40)}" cannot be the name of a place.`
    const seen = namePlace(this.state, what.replace(/^the /i, ''), to)
    if (!seen) return undefined // something that he made: that has its own way
    this.state.seen = seen
    this.changed(`Named a place ${to}`)
    return seen.own.length === MOST_OWN && was.own.length === MOST_OWN && was.own[0] !== seen.own[0] ? `This place is ${to} now. You no longer know which spot ${was.own[0]!.name} was.` : `This place is ${to} now.`
  }

  /** A name, from him or as the first one of a world without a name. */
  takeName(text: string): string {
    const name = cut(cleanName(text), LONGEST_NAME).trim()
    if (!name) return 'That is not a name.'
    this.state.name = name
    this.changed(`Took the name ${name}`)
    return `Your name is ${name} now.`
  }
  startName(name = '') { if (!this.state.name && cleanName(name)) { this.state.name = cut(cleanName(name), LONGEST_NAME).trim(); this.changed() } }

  /** Something that he wanted came true. */
  cameTrue() { this.#proud(16); this.changed() }
  /** He met something that he likes, or not: from -1 to 1 and a little more. */
  pleases(much: number) { const m = Math.min(1, Math.max(-1, much)), now = this.now(); if (!m) return; this.#live(); this.#touch(2 * m); this.state.fun = { ...this.state.fun, at: now, level: Math.min(100, Math.max(Math.min(this.state.fun.least ?? 0, funAt(this.state, now)), funAt(this.state, now) + 4 * m)) }; this.changed() }
  /** Somebody he knows well has been away for long. */
  #thought = 0
  /** Somebody he likes comes to his mind. It warms him a little, not for long and not many times a day. */
  thinksOf() { const b = this.state.body; if (this.now() - this.#thought < 3 * HOUR || b.company >= 40) return; this.#thought = this.now(); b.company += 4; this.changed() }
  misses() { const b = this.state.body; b.company = Math.max(0, b.company - 8); this.changed() }

  /** A person outside speaks. It is the only thing a window can do in the world, and it changes nothing but this. */
  /** 0: he does not get it, because he is dead or too many words wait for him already. What came first stays. Without a mind nobody hears them, so then the last ones stay. */
  hear(words: string, who = ''): number {
    this.#live()
    if (this.state.died || (this.mortal && this.state.unheard.length >= MOST_UNHEARD)) return 0
    const s = this.state, now = this.now(), speech: Speech = { at: now, name: visitorName(who, s.name), text: cleanWords(words) }
    s.heard = [...s.heard.filter(t => now - t < 10 * 60_000), now]
    s.unheard = [...s.unheard, speech].slice(-MOST_UNHEARD)
    s.body.company = Math.min(100, s.body.company + 35)
    // The first words make him glad, a long talk is only a talk, and one who never stops takes his calm.
    if (s.heard.length > MANY_WORDS) s.body.calm = Math.max(0, s.body.calm - 8)
    this.#touch(s.heard.length > MANY_WORDS ? -4 : s.heard.length > 3 ? 0 : 7, s.heard.length > MANY_WORDS ? 'the voices did not stop' : undefined)
    this.changed(saidLine(speech))
    this.mine() // he stops and listens
    this.#stir()
    const a = s.activity
    if (this.#dozed && a.kind === 'sleep' && a.until > now) { a.short = this.#lost(a, now); a.until = now; this.#byItself = 'A voice woke you.'; this.#arm() } // he only lay down to rest
    this.#halt()
    this.emit('heard', speech)
    return now
  }

  /** With "needs": what his body says, each on a line of its own, so that only what is new reaches him. What harms him and what hurts comes first. What he depends on and his routine get the room that is left. tie: one line is about what he depends on. */
  #feels(felt: Felt, why: string[], now: number): { body: string[]; tie: boolean; fits: (line: string) => boolean } {
    const s = this.state, { ties } = this.grown, room = { ...felt.room }
    const fits = (line: string) => { const n = line.split(/\s+/).length, ok = room.lines > 0 && n <= room.words; if (ok) { room.lines--; room.words -= n } return ok }
    const routine = this.habits.tell(fits, () => { const ok = !felt.quiet && room.lines > 0; if (ok) Object.assign(room, { lines: room.lines - 1, words: 0 }); return ok })
    ties?.looks(s, now)
    let tie = ties?.says(s, now, felt.worst)
    this.hears = line => !routine && fits(line)
    if (tie && !fits(tie)) { tie = undefined; ties!.looks(s, now) } // it comes in the next thought
    // After what hurts most, and before what only presses.
    const body = [...why, ...felt.lines]
    if (tie) body.splice(felt.quiet || this.grown.needs!.relieved ? 1 : 0, 0, tie)
    return { body: [this.#byItself, cameUpon(s, this.#finds), ...body, routine].filter((l): l is string => !!l), tie: !!tie, fits }
  }
  #low: Heart[] = [] // what he was low on in the last look, so that he feels it when it is over
  #told = () => {}
  /** Only with "needs": is there still room in this look for the moment of a routine? One in a look, together with what his legs did alone. It takes the room. */
  hears: ((line: string) => boolean) | undefined
  /** When the last words were spoken that have reached his mind, for the visitor who said them. */
  reached: number[] = []
  /** He has what describe() gave last. Only now is it gone from what he is told once. What came in between stays. */
  told() { const n = this.reached; this.#told(); this.#told = () => {}; if (n !== this.reached) this.changed() }

  /** What the raccoon knows without a picture. Facts only, no hints. open: it may not reach him, so told() has to say that it did. plan: what he works on, in his words. With "needs" he can hear that his thoughts turn away from it. */
  describe(open = false, plan?: string): string {
    this.#live()
    const s = this.state, { unheard, news, seen: { news: seen } } = s, own = this.#byItself, finds = this.#finds
    this.#told = () => {
      const s = this.state, rest = <T>(all: T[], had: T[]) => (had.length ? all.filter(x => !had.includes(x)) : all)
      if (unheard.length) this.reached = [...this.reached, ...unheard.map(u => u.at)].slice(-50)
      s.unheard = rest(s.unheard, unheard); s.news = rest(s.news, news)
      if (seen.length) s.seen = { ...s.seen, news: rest(s.seen.news, seen) }
      if (this.#byItself === own) this.#byItself = ''
      if (this.#finds === finds) this.#finds = {}
      if (!quiet) this.#low = low
      this.wild.told()
      this.habits.told()
      this.making.tries.told()
      this.grown.drives?.told()
      this.grown.feels?.told()
      this.grown.needs?.told()
      this.grown.ties?.told()
      this.grown.said?.told(this.now())
    }
    const where = (x: number, z: number) => `${Math.hypot(x - s.x, z - s.z).toFixed(1)} m, ${sideOf(s, x, z)}`
    const now = this.now(), n = needs(s, now), body = s.body
    const items = s.items.filter(i => i.id !== s.holding && Math.hypot(i.x - s.x, i.z - s.z) < 5)
      .map(i => `${i.name} (${i.on ? `${this.making.tries.stores.whereFind(i.on)}, ` : ''}${where(i.x, i.z)}${this.#holds(i.id)})`)
    const why = whyNow(s, now).map(w => w.words).filter(Boolean), about = (w: string) => why.some(t => t.includes(w))
    const felt_ = this.grown.needs?.tell(s, now, plan, this.grown.ties?.bed(s)), quiet = !!felt_?.quiet, { body: lines = [], tie, fits } = felt_ ? this.#feels(felt_, why, now) : {}
    const feel = felt_ ? [...lines, n.food >= 85 ? 'Your belly is full.' : '', n.food < 1 && now - s.ate < GONE_SOON ? 'You ate not long ago, and nothing of it is left in your belly.' : '', body.wet > 0.4 ? 'You are wet.' : '', ...tells(s, now)].filter(Boolean).join('\n') : [
      this.#byItself, this.habits.tell(), ...why,
      n.sleep < 10 && !about('eyes') ? 'You are very tired.' : n.sleep < LOW ? 'You are tired.' : '',
      about('belly is empty') ? '' : n.food < 8 ? 'You are very hungry. Your belly hurts.' : n.food < LOW ? 'You are hungry.' : n.food < 55 ? 'Your stomach growls.' : n.food >= 85 ? 'Your belly is full.' : '',
      n.food < 1 && now - s.ate < GONE_SOON ? 'You ate not long ago, and nothing of it is left in your belly.' : '',
      about('mouth') ? '' : n.water < 8 ? 'You are very thirsty. Your mouth is dry.' : n.water < LOW ? 'You are thirsty.' : '',
      n.toilet < LOW ? 'Your bladder is full, and it presses.' : '', n.clean < LOW ? 'You are dirty.' : '',
      about('cold') || about('shake') ? '' : n.warm < LOW ? 'You are cold, and you shiver.' : n.warm < 48 ? 'The cold goes into your fur.' : '', body.wet > 0.4 ? 'You are wet.' : '',
      ...tells(s, now),
    ].filter(Boolean).join(' ')
    // With a need of the body, "You feel good." would not be true. A word of his own stays when only his heart is in need.
    const need = why.length > 0 || body.fear >= 25 || (this.grown.needs?.step ?? 0) > 1 || !!this.grown.needs?.sore(now) || [n.sleep, n.food, n.water, n.toilet, n.clean, n.warm].some(v => v < LOW), { lines: heart, low } = inside({ ...heart_(s, n, now), ...(this.grown.drives && { fun: 100 }) }, body.fear, this.#low, Math.floor(now / HOUR)), felt = feelingOf(s, now)
    if (quiet) heart.length = 0 // when it hurts, only his body speaks
    if (this.grown.drives) heart.push(...(quiet ? [] : this.grown.tell(s, now)), ...(this.grown.feels?.tell(s, now, own, fits && { tie: !!tie, quiet, fits }) ?? [])) // one voice: his drive says how bored he is
    heart.push(...this.grown.facts(s, now, quiet))
    const mood = need || (low.length && !felt.own) || (grows('stirs') && !felt.own && felt.word === PLAIN_MOOD) ? '' : `You feel ${felt.word}.`
    const voices = s.unheard.map(u => (now - u.at > HOUR / 2 ? `On ${this.when(u.at)}, ${saidLine(u)}\n` : `${saysLine(u)}\n`)).join('')
    const wet = rainAt(now, s), air = degreesAt(now, s), sky = `It is ${air < 0 ? 'freezing cold' : air < 6 ? 'cold' : air < 11 ? 'chilly' : air < 16 ? 'cool' : air < 20 ? 'mild' : 'warm'}${wet > 0.6 ? ' and it rains hard' : wet > 0 ? ' and it rains' : snowfall(now, s) > 0 ? ' and it snows' : ''}.${isLight(now, s) ? '' : ' It is dark.'}`
    const garden = s.built.filter(b => b.what === 'garden bed'), beds = new Set(garden.filter(b => b.left <= 0).sort((a, b) => distanceTo(a, s.x, s.z) - distanceTo(b, s.x, s.z)).slice(0, BEDS)), rows = s.rows.flatMap((r, i) => (!beds.has(garden[Math.floor(i / 3)]!) ? [] : [`row ${i + 1} ${!r ? 'is empty' : `${r.grown >= 1 ? (r.what ? `has ripe ${r.what}` : 'is in bloom') : r.grown < 0.15 ? 'has seeds in it' : r.grown < 0.4 ? 'has small green plants' : `has ${r.grown < 0.75 ? 'half-grown' : 'tall'} ${r.what ? `plants of ${r.what}` : 'plants'}`}${r.wet > 0 ? '' : ', the soil is dry'}`}`])).join('; ')
    const wild = this.wild.tell(where)
    const near = items.length ? `\nNear you: ${items.join('; ')}.` : '', made = this.making.describe(where), land = around(s, where)
    if (!open) this.told()
    return sayable(`${voices}${wild.news}It is ${this.when(this.now())}.\n${sky}${grows('sense') ? '' : this.held() ? ` You hold the ${this.held()!.name}.` : Object.keys(s.carry).length ? '' : ' You hold nothing.'}\n${[feel, mood].filter(Boolean).join(felt_ ? '\n' : ' ')}${heart.map(l => `\n${l}`).join('')}\n${ageWords(s, now)}\n${land}${this.grown.by('farm', f => f.garden()) ?? (garden.some(b => b.left <= 0 && distanceTo(b, s.x, s.z) < 8) ? `\nIn your garden, ${rows}.` : '')}${near}${made}${wild.near}`)
  }
}
