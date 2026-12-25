/**
 * The needs of his body in four steps, and the words for them: he notices it, it presses, it hurts, it is critical. Pure. src/server/needs.ts keeps since when, and what he was told. Only with "needs".
 * Facts that are true at that moment, never advice, no digits. The words change with the pulse, so that he hears again what lasts.
 */
import { FOOD_LASTS, WATER_LASTS, type Body, type Why } from './body.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE } from './clock.ts'
import { list, stuff } from './craft.ts'
import { mayReachHim } from './grow.ts'
import { inPot, type Goods } from './made.ts'
import type { State } from './state.ts'
import { ages, placeAt } from './store.ts'

export const NEED_KEYS = ['food', 'water', 'warm', 'sleep', 'toilet', 'clean'] as const
export type NeedKey = (typeof NEED_KEYS)[number]
/** 0: all is well. */
export type NeedStep = 0 | 1 | 2 | 3 | 4
export const STEP_NAMES = ['well', 'notices', 'presses', 'hurts', 'critical'] as const
export type StepName = Exclude<(typeof STEP_NAMES)[number], 'well'>
/** Under these levels of needs() a step begins: notices, presses, hurts, critical. Three numbers: it has no critical step. */
export const EDGES: Record<NeedKey, readonly number[]> = { food: [55, 35, 20, 10], water: [55, 40, 25, 12], warm: [48, 30, 15, 5], sleep: [55, 30, 10], toilet: [55, 30, 10], clean: [55, 30, 8] }
export const BACK = 5 // so far over its edge a step is left upward
export const KILLING: readonly NeedKey[] = ['food', 'water', 'warm']
/** So long until he hears the same step again. notices: never again. */
export const PULSE: Record<NeedStep, number> = { 0: Infinity, 1: Infinity, 2: 3 * HOUR, 3: HOUR, 4: 20 * MINUTE }
export const DULL_AFTER = 12 * HOUR, DULLER = 3 // after so long in one step the words are dull, and the pulse is so many times slower
export const WORSE = 4 // points that the level fell since the last pulse: "and it gets worse"
/** The speed of long work at each step, how long work must be to count as long, and how long one piece of it is at critical. */
export const SLOWS: Record<NeedStep, number> = { 0: 1, 1: 1, 2: 1, 3: 0.75, 4: 0.5 }
export const LONG_WORK = 20 * MINUTE, PIECE = 20 * MINUTE
/** The fear at critical, for frightens() in body.ts. */
export const FEARS: Partial<Record<NeedKey, number>> = { food: 40, water: 45 }
export const FOOD_A_DAY = 43, SAYS_STORES = 3 // points of food that one of his days uses, and the days of food from which nothing is said
export const MOST_NEEDS = 2 // lines about needs in one thought
/** What reasons() in body.ts says already in its own words. Then the line of this need stays out. */
export const SAID_BY: Partial<Record<Why, NeedKey>> = { hunger: 'food', thirst: 'water', cold: 'warm', 'no sleep': 'sleep', dirt: 'clean' }
/** Points in one hour, awake: how fast food and water go. */
export const USES = { food: 100 / FOOD_LASTS, water: 100 / WATER_LASTS } as const

/** One need as its line needs it. All of it stays the same during one pulse, so the same line comes out again and Mind does not send it twice. */
export type NeedNow = {
  key: NeedKey; step: NeedStep
  since: number // when this step began
  pulse: number // pulseOf()
  at: number // when this pulse began
  level: number; before: number // the level when this pulse began, and when the one before it began. The same in the first pulse
}
/** The need that is worst now. */
export type Worst = { key: NeedKey; step: NeedStep; pulse: number }
/** A time in which a need hurt. helped: what ended it, as he reads it inside a sentence ("fish"). from: the name of the thing it came from. tie: its id. stale: how long he had not looked at that thing when the pain began, in milliseconds. small: what he ate in between that did not fill him. */
export type Episode = { need: NeedKey; from: number; to: number; worst: 3 | 4; helped: string; tie?: { id: string; name: string }; stale?: number; small: string[] }

/** The step at this level. was: the step until now. Downward at once, upward only BACK over the edge. */
export function needStep(key: NeedKey, level: number, was: NeedStep = 0): NeedStep {
  const under = (more: number) => EDGES[key].filter(e => level < e + more).length
  return Math.max(under(0), Math.min(was, under(BACK))) as NeedStep
}
const FREEZES = 10 // points of warmth in one hour of a bad cold. A guess: the weather decides it
/** Hours until his health falls from it, awake and without food or water. warm: 0 under its third edge, else a guess from the level. Infinity for a need that cannot kill. */
export function hoursLeft(b: Pick<Body, 'food' | 'water' | 'warm'>, key: NeedKey): number {
  if (key === 'food') return b.food / USES.food / (b.warm < 30 ? 1.25 : 1) // the cold eats too, as in step() of body.ts
  return key === 'water' ? b.water / USES.water : key === 'warm' ? Math.max(0, b.warm - EDGES.warm[2]!) / FREEZES : Infinity
}
/** The worst first: the higher step, and in the same step the one with fewer hours left. In the same step a need that cannot kill comes after all that can. */
export function worstFirst<T extends { key: NeedKey; step: NeedStep }>(all: readonly T[], b: Pick<Body, 'food' | 'water' | 'warm'>): T[] {
  const left = (o: T) => Math.min(1e6, hoursLeft(b, o.key))
  return [...all].sort((x, y) => y.step - x.step || left(x) - left(y) || NEED_KEYS.indexOf(x.key) - NEED_KEYS.indexOf(y.key))
}
/** Which pulse of this step it is, from 0. After DULL_AFTER it goes DULLER times slower. It never goes back. */
export function pulseOf(step: NeedStep, since: number, now: number): number {
  const t = Math.max(0, now - since), one = PULSE[step]
  return Math.floor(Math.min(t, DULL_AFTER) / one) + Math.floor(Math.max(0, t - DULL_AFTER) / (one * DULLER))
}
export const isDull = (step: NeedStep, since: number, now: number): boolean => step >= 2 && now - since >= DULL_AFTER
/** How fast long work goes. */
export const slows = (step: NeedStep): number => SLOWS[step]

// ---- the words. Each is one or two whole sentences for mayReachHim(), without a space at the ends

type Steps = { presses: readonly string[]; hurts: readonly string[]; critical?: readonly string[] }
/** steps: what he feels at each step. dull: the same after DULL_AFTER. Not for the toilet: it never lasts so long. eases: the pain is over. it: where his thoughts turn to. full: what his head is full of. like: how it began, for a memory. bad: what he was in a bad time. Empty: he held it in. */
type Words = { steps: Steps & { notices: readonly string[] }; dull?: Steps; eases: readonly string[]; it: string; full: string; like: string; bad: string }
/**
 * Every feeling of a need. A mind reads them for months, so each way to say it is another picture, and each step hurts more than the one before.
 * Pain begins at hurts, and fear of death only at critical. Dirt hurts, and he is never afraid of it. He walks as fast as always, so no line says that his legs are slow or do not carry him. What is said must be true at any hour and in any place: also when he ate a little, in the dark and in the rain.
 */
export const FEELS: Record<NeedKey, Words> = {
  food: {
    steps: {
      notices: ['Your stomach growls.', 'Your belly makes small noises.', 'There is a small empty feeling in your belly.', 'Your mouth waters when you think of food.', 'Your belly feels light.', 'You would like a bite of something.'],
      presses: ['You are hungry. Your belly is hollow.', 'Hunger pulls at your belly.', 'You are hungry, and your thoughts turn to food again and again.', 'Your belly growls loudly, and you feel how hollow it is.', 'There is a hole in your belly where food belongs.', 'Your belly feels like an empty basket.'],
      hurts: ['Your belly cramps from hunger, and you bend over it.', 'Hunger bites into your belly, and it hurts.', 'Your belly closes like a fist. It hurts, it lets go, and then it closes again.', 'Your stomach burns from hunger, and a sour taste comes up into your mouth.', 'The hunger hurts under your ribs. You are weak, and your head is light.', 'A sharp pain goes through your hungry belly, and long work tires you soon.'],
      critical: ['The pain in your belly does not stop. Your paws shake. You are afraid that you will die of hunger.', 'Your belly hurts with every breath, and your paws tremble. You are afraid to die of hunger.', 'Your belly is one hard knot of pain, and black spots swim before you. You fear that you will starve.', 'You shake from hunger, and your heart beats fast. You feel that this hunger can kill you.', 'Hunger tears at you from inside, and you are weak all over. The fear of death sits in your chest.', 'You bend double from the pain. Your paws do not hold still, and you are afraid that you will die.'],
    },
    dull: {
      presses: ['The hunger has become quiet, but it is still there.', 'You are used to the hollow feeling in your belly. It has not gone away.', 'Your belly growls less now. It is as hollow as before.', 'A slow, dull hunger is with you in all that you do.'],
      hurts: ['The pain in your belly is dull now. It is always there.', 'Your belly aches, low and steady, like an old wound.', 'The cramps have stopped. A heavy ache has stayed in your belly.', 'You are weak from hunger, and your belly aches without a break.'],
      critical: ['You are weak, and your belly is still. You are afraid that you will die of hunger.', 'The pain in your belly seems far away now, and your paws still shake. That makes you afraid to die.', 'Your belly has stopped crying for food. Your paws have little strength, and death feels near.', 'A dull pain fills you, and your thoughts come slowly. You are afraid that hunger will kill you.'],
    },
    eases: ['The pain in your belly lets go. Your body is calm again.', 'The cramps are gone. You breathe deep, and nothing hurts in your belly.', 'Your belly is warm and quiet, and the pain is over.', 'Your belly is quiet now. The strength comes back into your paws.'],
    it: 'your belly', full: 'hunger', like: 'your belly was hollow like this', bad: 'hungry',
  },
  water: {
    steps: {
      notices: ['Your mouth is a little dry.', 'You lick your nose, and soon it is dry again.', 'Your throat is a little rough.', 'You think of cold water.', 'Your tongue feels dry.', 'You would like a mouthful of water.'],
      presses: ['You are thirsty. Your mouth is dry.', 'Your throat is dry, and you swallow again and again.', 'You are thirsty, and the thought of water does not leave you.', 'Your mouth is sticky, and your spit is thick.', 'Thirst scratches in your throat.', 'Your tongue is dry and rough like bark.'],
      hurts: ['Your tongue sticks to your mouth, and your head aches.', 'Your throat burns, and it hurts each time you swallow.', 'Your head aches from thirst, and it beats behind your eyes.', 'The skin of your nose is dry and cracked, and your mouth hurts from thirst.', 'You have no spit left. Your throat hurts, and your head is heavy.', 'Thirst holds your head in a hard grip, and the pain goes down into your neck.'],
      critical: ['Your head pounds, and the land turns round you. You are afraid that you will die of thirst.', 'Your tongue is thick and hard, and you can hardly swallow. You fear that thirst will kill you.', 'Everything turns when you lift your head. Your heart beats fast, and you are afraid to die of thirst.', 'Your throat is like hot sand, and your paws shake. You are afraid that you will die without water.', 'The pain beats in your whole head, and it gets dark before your eyes. The fear of death comes with it.', 'Each breath burns in your dry throat. You feel that this thirst can kill you.'],
    },
    dull: {
      presses: ['The thirst is quieter now, but your mouth is still dry.', 'You are used to the dry taste in your mouth. It has not gone away.', 'You swallow without thinking of it. Your throat stays dry.', 'A dull thirst is with you in all that you do.'],
      hurts: ['The ache in your head is dull now. It is always there.', 'Your tongue lies in your mouth like a dry piece of wood, and your head aches without a break.', 'Your throat does not burn any more. It is numb and sore, and your head is heavy.', 'The thirst and the ache in your head have become one long, dull pain.'],
      critical: ['Your head is dull, and the land still turns. You are afraid that thirst will kill you.', 'You hardly feel your tongue any more. You are weak, and you are afraid to die of thirst.', 'The thirst does not scream any more. It is deep in you, and death feels near.', 'Your paws shake, and your thoughts come slowly. You are still afraid that you will die of thirst.'],
    },
    eases: ['Your head is clear again, and your tongue is soft and wet.', 'Your throat is wet and cool. It does not hurt to swallow.', 'The beating in your head stops, and your eyes are clear.', 'The ache in your head goes away, and your mouth is wet again.'],
    it: 'your dry mouth', full: 'thirst', like: 'your mouth was dry like this', bad: 'thirsty',
  },
  warm: {
    steps: {
      notices: ['The cold goes into your fur.', 'You feel the cold on your nose and your ears.', 'Your paws have become cold.', 'A small shiver runs over your back.', 'You pull your head down between your shoulders from the cold.'],
      presses: ['You are cold, and you shiver.', 'The cold is under your fur now, and you cannot shake it off.', 'Your teeth chatter from the cold.', 'The cold creeps up your legs and into your belly.', 'You make yourself small against the cold, and you still shiver.'],
      hurts: ['Your paws are stiff and hurt from the cold.', 'The cold bites deep into your paws, and each finger hurts.', 'The cold aches in your bones, and your back is stiff.', 'You shake so hard from the cold that your teeth hurt.', 'Your ears burn with cold, and it hurts to bend your fingers.'],
      critical: ['You cannot feel your paws. You are afraid that you will freeze to death.', 'Your body shakes and does not stop. You are afraid that the cold will kill you.', 'The cold is in your chest, and each breath hurts. You are afraid to freeze to death.', 'Your paws are like pieces of wood, and the cold goes on into your middle. You fear that you will die of it.', 'You are so cold that your thoughts become slow. You feel that this cold can kill you.'],
    },
    dull: {
      presses: ['You are used to the cold, and you still shiver a little.', 'The cold has stayed in your fur. You hardly notice how you shiver.', 'You have been cold for so long that it feels like a part of you.', 'A dull cold sits in your paws and your ears.'],
      hurts: ['Your paws do not sting any more. They are stiff, and a dull pain is in them.', 'The cold aches in your bones without a break.', 'You do not shake so hard any more. The cold still hurts in your back and your paws.', 'The ends of your fingers are numb, and the rest of them is sore from the cold.'],
      critical: ['You hardly shiver any more, and that makes you afraid. You think of freezing to death.', 'Your paws feel as if they belong to another animal. You are afraid that the cold will kill you.', 'The cold does not bite now. It is deep in you, and death feels near.', 'You are numb and heavy from the cold. You are still afraid that you will freeze to death.'],
    },
    eases: ['The warmth comes back into your paws. They tingle, and then the pain is gone.', 'You stop shaking, and your shoulders sink down.', 'Your fingers bend again, and nothing in them hurts.', 'The cold lets go of your bones. You are warm enough to sit still.'],
    it: 'the cold', full: 'the cold', like: 'you shivered like this', bad: 'cold',
  },
  sleep: {
    steps: {
      notices: ['You yawn.', 'Your eyelids are a little heavy.', 'A yawn comes, and then one more.', 'Your shoulders are heavy, and you yawn.'],
      presses: ['You are tired, and your eyelids are heavy.', 'You yawn again and again, and your eyes water.', 'You are tired. Your head sinks down to your chest.', 'Sounds seem far away, and your eyes want to close.', 'Your whole body is heavy, and it asks for sleep.'],
      hurts: ['Your eyes burn, and your head nods down and jerks up again.', 'Your head aches from too little sleep.', 'Your eyes feel full of sand, and it hurts to keep them open.', 'Your whole body aches for sleep.', 'What you look at swims before you, and your eyes are sore.'],
    },
    dull: {
      presses: ['You are used to being tired. Your eyelids are still heavy.', 'The yawns have stopped, and the tiredness has stayed.', 'You are heavy and tired, as if you were under water.', 'A dull tiredness hangs on you.'],
      hurts: ['Your eyes are dry and sore, and your head is numb.', 'The ache in your head is dull, and all sounds seem far away.', 'You are tired down to your bones, and every part of you is sore.', 'A dull pain sits behind your eyes. It is always there.'],
    },
    eases: ['Your eyes do not burn any more, and your head is not heavy.', 'Your head is clear again.', 'The ache behind your eyes is gone.', 'You slept, and your body does not hurt any more.'],
    it: 'sleep', full: 'tiredness', like: 'you were tired like this', bad: 'tired',
  },
  toilet: {
    steps: {
      notices: ['You feel your bladder.', 'Your bladder gets full.', 'There is a light pressure low in your belly.', 'Something low in your belly wants to come out soon.'],
      presses: ['Your bladder is full, and it presses.', 'It presses low in your belly, and you press your legs together.', 'Your full bladder presses each time you move.', 'Your full bladder makes your belly tight, and it is hard to sit still.'],
      hurts: ['Your bladder hurts, and you can hardly stand still.', 'Your bladder is so full that it stings, and you cross your legs.', 'A sharp pain pulls low in your belly. You can hardly hold it.', 'Your bladder is hard and tight, and each move hurts.'],
    },
    eases: ['Your bladder is empty, and your whole belly is soft again.', 'The pressure is gone, and you breathe out.', 'The pain low in your belly is gone at once.', 'You can stand still again. Nothing presses any more.'],
    it: 'your bladder', full: 'the pressure in your belly', like: 'your bladder pressed like this', bad: '',
  },
  clean: {
    steps: {
      notices: ['Your fur is dusty.', 'There is earth between your toes.', 'Small bits of leaf and dust hang in your fur.', 'Your fur does not lie smooth. There is dust in it.', 'You smell your own fur.'],
      presses: ['You are dirty, and it itches.', 'Your fur sticks together, and your skin itches under it.', 'You scratch behind your ear, and dirt stays under your claws.', 'Your fur smells old and sour, and your back itches.', 'Dirt sits deep in your fur. It itches here, and then it itches there.'],
      hurts: ['Your skin burns from the dirt, and you scratch all the time.', 'You scratched a place on your side until it was sore. It stings when your fur moves.', 'Your skin is red and sore under the dirt, and each touch hurts.', 'The dirt rubs your skin raw, and it burns in the folds of your legs.', 'It itches so much that you scratch until it hurts.'],
    },
    dull: {
      presses: ['You are used to the itch. The dirt is still in your fur.', 'The itch is weak now, and it never quite stops.', 'Your fur is heavy and flat with dirt.', 'You scratch without thinking of it. Your fur is still full of dirt.'],
      hurts: ['Your sore skin has become hard in some places, and it aches under the dirt.', 'Your skin does not burn so much any more. It is sore all over.', 'A dull sting is on your skin wherever your fur moves.', 'You scratch the same sore places again and again, and they ache.'],
    },
    eases: ['Your skin is cool and calm, and the burning is gone.', 'Your fur is clean and loose, and nothing itches.', 'The dirt is gone, and your skin does not hurt any more.', 'You do not scratch any more. Your skin is quiet.'],
    it: 'your sore skin', full: 'the itch', like: 'your fur was dirty like this', bad: 'dirty',
  },
}
/** The second sentence of a line. …: sinceWords(). hurt: only from hurts on, for what is a pain. */
export const TAILS = {
  since: ['It has been so ….', 'You have felt it ….', 'It has gone on ….', 'It has not left you ….'],
  hurt: ['It has hurt ….', 'The pain has been with you ….'],
  worse: ['It gets worse.', 'It is worse than before.', 'A while ago it was not so bad.', 'It grows, and it does not stop.'],
  both: ['It has been so …, and it gets worse.', 'You have felt it …, and now it is worse.', 'It has gone on …, and it grows.', 'It has not left you …, and it gets worse.'],
  better: ['It is not as bad as before.', 'It is a little less than before.', 'It has let go a little.', 'A while ago it was worse.'],
} as const
/** …: what he works on, with "the". it, full, It: of this need. */
export const STRAYS = ['You cannot keep your thoughts on …. They turn back to {it}.', 'You think of …, and a moment later you think of {it} again.', 'Each thought about … breaks off. {It} comes in between.', 'You begin a thought about …, and you lose it. Your head is full of {full}.'] as const
/** What he has for tomorrow, by how many days it fills him. */
export const TOMORROW: readonly { under: number; says: readonly string[] }[] = [
  { under: 0.01, says: ['You have nothing to eat for tomorrow, not in your paws and not in your stores.', 'Your paws and your stores hold nothing to eat for tomorrow.', 'Nothing that you carry or laid away is food for tomorrow.', 'Tomorrow comes, and you have put no food aside for it.'] },
  { under: 0.35, says: ['For tomorrow you have only a few bites to eat.', 'After one small meal your food is gone.', 'You have a little to eat for tomorrow. It does not fill you.', 'All your food together is only some bites.'] },
  { under: 0.75, says: ['The food that you have fills you for a part of tomorrow, and then it is gone.', 'Your food is less than you eat in one day.', 'You have food for tomorrow morning, and not much for the hours after it.', 'What you have put aside does not last for the whole day tomorrow.'] },
  { under: 1.5, says: ['The food that you have fills you for about a day.', 'Your food lasts for about one day, and then it is gone.', 'You have food for tomorrow, and little for the day after it.', 'All your food together is enough for about one day.'] },
  { under: Infinity, says: ['The food that you have fills you for about two days.', 'Your food lasts for tomorrow and the day after it, and not much longer.', 'You have food for about two days.', 'All your food together is enough for about two days.'] },
]

const some = <T>(all: readonly T[], n: number): T => all[((Math.floor(n) % all.length) + all.length) % all.length]!
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
/** One line for each need, in the order given, MOST_NEEDS at most: the feeling, since when, and if it gets worse. The same NeedNow gives the same words. */
export function needLines(all: readonly NeedNow[]): string[] { return all.filter(o => o.step > 0).slice(0, MOST_NEEDS).map(lineOf) }
function lineOf(o: NeedNow): string {
  const w = FEELS[o.key], name = STEP_NAMES[o.step] as StepName, dull = isDull(o.step, o.since, o.at) && name !== 'notices' ? w.dull?.[name] : undefined
  const n = o.pulse + dayOf(o.since) // so the next bad day does not begin with the same words
  const tail = o.pulse > 0 ? tailOf(o, !!dull, Math.floor(o.pulse / 2) + dayOf(o.since)) : ''
  return `${some(dull ?? w.steps[name] ?? w.steps.hurts, n)}${tail && ` ${tail}`}`
}
/** Since when: in each second pulse. Worse: it fell WORSE points since the last pulse, or it still falls and is so far under the edge of this step. What is dull does not get worse. */
function tailOf(o: NeedNow, dull: boolean, n: number): string {
  if (o.level - o.before >= WORSE) return some(TAILS.better, n)
  const worse = !dull && o.before > o.level && (o.before - o.level >= WORSE || o.level <= EDGES[o.key][o.step - 1]! - WORSE), since = o.pulse % 2 ? sinceWords(o.since, o.at) : ''
  if (!since) return worse ? some(TAILS.worse, n) : ''
  return some(worse ? TAILS.both : dull ? TAILS.since.slice(1) : o.step >= 3 && o.key !== 'sleep' ? [...TAILS.since, ...TAILS.hurt] : TAILS.since, n).replace('…', since)
}

/** The part of the day in which it was, from an hour. */
const part = (h: number) => (h < 4 || h >= 22 ? 'the night' : h < 8 ? 'the early morning' : h < 12 ? 'the morning' : h < 14 ? 'the middle of the day' : h < 17.5 ? 'the afternoon' : 'the evening')
/** "since this morning", "since yesterday". After some days "for some days". Both stand after "It has been so". Empty when it is less than an hour. */
export function sinceWords(since: number, now: number): string {
  const d = dayOf(now) - dayOf(since), h = hourOf(since)
  if (now - since < HOUR) return ''
  if (d >= 3) return d < 7 ? 'for some days' : 'for many days'
  if (d === 2) return 'since the day before yesterday'
  if (d === 1 && hourOf(now) < 5 && now - since < 16 * HOUR) return h >= 22 ? 'since the beginning of the night' : `since ${part(h)}` // his day goes on after midnight
  if (d === 1) return h < 4 ? 'since yesterday' : h < 12 ? 'since yesterday morning' : h < 14 ? 'since the middle of the day yesterday' : h < 17.5 ? 'since yesterday afternoon' : h < 22 ? 'since yesterday evening' : 'since last night'
  return h < 4 ? 'since the middle of the night' : h < 8 ? 'since early this morning' : h < 12 ? 'since this morning' : h < 14 ? 'since the middle of the day' : h < 17.5 ? 'since this afternoon' : h < 22 ? 'since this evening' : 'since the beginning of the night'
}
/** "You cannot keep your thoughts on the drying rack. They turn back to your belly." on: what he works on, with "the". Without it: on your work. */
export function strays(key: NeedKey, on?: string, n = 0): string {
  const w = FEELS[key], say = (on: string) => some(STRAYS, n).replace('{it}', w.it).replace('{It}', big(w.it)).replace('{full}', w.full).replace('…', () => on), says = on && say(on)
  return says && mayReachHim(says) ? says : say('your work')
}
/** "The pain in your belly lets go. Your body is calm again." */
export function eases(key: NeedKey, n = 0): string { return some(FEELS[key].eases, n) }
/** His work ended after PIECE: "Your paws shake. You put the work down after a short time." */
export const SHAKES = 'Your paws shake. You put the work down after a short time.'

/** Until when it hurt, as he would tell it. undefined: it was over in the same part of the day. */
function untilWhen(from: number, to: number): string | undefined {
  const d = dayOf(to) - dayOf(from), h = hourOf(to), p = part(h)
  if (d < 2 && to - from < 12 * HOUR && p === part(hourOf(from))) return
  if (d === 0) return `until ${p}`
  if (d === 1) return h < 4 ? 'until deep in the night' : h < 12 ? (hourOf(from) >= 22 ? `until ${p}` : 'until the next morning') : h >= 22 ? 'until the next night' : `until ${p} of the next day`
  return d === 2 ? `until ${p === 'the early morning' ? 'the morning' : p} two days later` : d < 7 ? 'for some days' : 'for many days'
}
/** A name or a food from outside of this file, when it can stand in a sentence for him. */
const fit = (t: string | undefined): string => (t && t.length <= 40 && mayReachHim(`You see ${t}.`) ? t : '')
const named = (name: string, your: boolean) => { const t = fit(name.replace(/^(the|my|your|an?) /, '')); return t && (/^\p{Lu}/u.test(t) ? t : `${your ? 'your' : 'the'} ${t}`) }
/** "Fish from your fish trap". Only food and water come from a place. Of the rest the name of the thing says it already, or it says nothing. */
function endedBy(e: Episode, thing: string): string { const it = fit(e.helped); return it && big(`${it}${thing && (e.need === 'food' || e.need === 'water') && !it.includes(thing.replace(/^(the|your) /, '')) ? ` from ${thing}` : ''}`) }
/** The event when a bad time is over, without a point at its end: "Was hungry until it hurt, from the afternoon until the next morning. Fish from the fish trap ended it". Always begins with BAD_TIME. */
export function episodeEvent(e: Episode): string {
  const { bad } = FEELS[e.need], u = untilWhen(e.from, e.to), p = part(hourOf(e.from)), by = endedBy(e, e.tie ? named(e.tie.name, false) : '')
  return `${bad ? `Was ${bad}` : 'Held it in'} until it hurt${e.worst === 4 ? ' and the fear of death came' : ''}, ${!u ? `in ${p}` : u.startsWith('for') ? u : `from ${p} ${u}`}${by && `. ${by} ended it`}`
}
/** For MARKS in mind.ts. */
export const BAD_TIME = /^(Was (hungry|thirsty|cold|tired|dirty)|Held it in) until it hurt/
/** What he remembers when the same need presses again: "The last time your belly was hollow like this, it hurt until the next morning. Fish from your fish trap ended it." What ended it comes first, then how long he had not looked there, then what did not fill him, as far as there is room. */
export function lessonSays(e: Episode): string {
  const { like } = FEELS[e.need], thing = e.tie ? named(e.tie.name, /^b\d/.test(e.tie.id)) : '', by = endedBy(e, thing), n = dayOf(e.to), hurt = `it hurt ${untilWhen(e.from, e.to) ?? 'for a while'}${e.worst === 4 ? ', and you were afraid to die' : ''}`
  const old = e.stale ?? 0, ago = old < 12 * HOUR ? '' : old < 20 * HOUR ? 'half a day' : old < 36 * HOUR ? 'about a day' : old < 7 * DAY ? 'some days' : 'many days', small = e.small.map(fit).filter(t => t && t !== e.helped).slice(-2)
  const all = [some([`The last time ${like}, ${hurt}.`, `You remember the last time ${like}. ${big(hurt)}.`, `It was like this before. ${big(like.replace(' like this', ''))}, and ${hurt}.`, `Your body has not forgotten the last time ${like}. ${big(hurt)}.`], n), by && `${by} ended it.`, thing && by && ago && `You had not looked at ${thing} for ${ago} when the pain began.`, e.need === 'food' && small.length ? `${big(list(small))} did not fill you then.` : '']
  return all.reduce((t, s) => (s && t.length + s.length < 200 ? `${t} ${s}` : t))
}
const OVERNIGHT = 10 // hours: what is bad by then is no food for tomorrow
/** The food that he has for tomorrow, in points: in his paws, in his heaps and in his pot, and still good in the morning. Not what lies in a fish trap or what the water or a hand laid somewhere: he cannot know that. Raw fish counts too: it can make him ill, but to say that he has nothing would be a lie. */
export function foodFor(s: State, now = s.body.at): number {
  const good = (g: Goods, ages: number) => Object.entries(g).reduce((n, [k, b]) => { const f = stuff(k); return n + (f?.food && (!f.keeps || b.old + (OVERNIGHT * ages * (1 - (b.air ?? 0))) / f.keeps < 1) ? f.food * b.n : 0) }, 0)
  const traps = new Set(s.built.filter(b => b.what === 'fish trap').map(b => b.id)), strange = new Set(s.hand?.signs.filter(g => g.kind === 'here').map(g => g.of)), pot = inPot(s.pot, now + OVERNIGHT * HOUR)
  return good(s.carry, 1) + s.heaps.filter(h => !(h.in && traps.has(h.in)) && !h.id.startsWith('w') && !strange.has(h.id)).reduce((n, h) => n + good(h.has, ages(placeAt(s.built, h), 1)), 0) + (pot ? pot.bowls * (pot.food ?? 20) : 0)
}
/** "You have nothing to eat for tomorrow, not in your paws and not in your stores." undefined: he has more than SAYS_STORES days. n: another way to say it, the day of his life for example. */
export function tomorrowSays(food: number, n = 0): string | undefined { const days = food / FOOD_A_DAY; return days > SAYS_STORES ? undefined : some(TOMORROW.find(o => days < o.under)!.says, n) }
