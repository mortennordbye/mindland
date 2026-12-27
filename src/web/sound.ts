/** The sounds of his world, made here from noise and tones. No sound files, and nothing is asked from the server.
 *  What sounds, and how loud, comes from the same senses that he has: src/shared/senses.ts. Each sound there needs its line in HEARD. */
import { typing } from './keys.ts'
import { keep, read } from './store.ts'
import { BIRDS, birdAt, FISH, fishAt, jumpOf, JUMP } from '../shared/animals.ts'
import type { Action } from '../shared/craft.ts'
import { height, waterNear } from '../shared/land.ts'
import { landmarksNear } from '../shared/landmarks.ts'
import { rainAt, wind, yearAt } from '../shared/seasons.ts'
import { homeAt, onDeck, partOf, standing } from '../shared/made.ts'
import { FALLS } from '../shared/felled.ts'
import { noises } from '../shared/play.ts'
import { airOf, SENSES } from '../shared/senses.ts'
import { poseAt, type State } from '../shared/state.ts'

type Bed = 'fire' | 'leaves' | 'roof' | 'wind' | 'stream' | 'bees' | 'canopy' | 'breeze' | 'lap' | 'brook' | 'drops'
type Call = 'crackle' | 'dawn' | 'blackbird' | 'flutter' | 'plop' | 'cricket' | 'owl' | 'snuffle' | 'gurgle' | 'drop' | 'knock'
/** For each sound that he can hear: what goes on all the time, and what comes now and then (with the seconds between two). */
export const HEARD: Record<string, { bed?: Bed; calls?: [Call, seconds: number][] }> = {
  'fire crackles': { bed: 'fire', calls: [['crackle', 0.22]] },
  'birds in the morning': { calls: [['dawn', 0.9]] },
  'blackbird at dusk': { calls: [['blackbird', 6]] },
  wings: { calls: [['flutter', 9]] },
  'rain on the roof': { bed: 'roof', calls: [['drop', 0.12]] },
  'rain on the leaves': { bed: 'leaves' },
  'wind in the trees': { bed: 'wind' },
  'running water': { bed: 'stream', calls: [['gurgle', 0.25]] },
  'pool at its edge': { calls: [['plop', 5]] },
  'leaves over you': { bed: 'canopy' },
  crickets: { calls: [['cricket', 0.75]] },
  owl: { calls: [['owl', 22]] },
  'silence of snow': {},
  'hedgehog snuffles': { calls: [['snuffle', 1.6]] },
  bees: { bed: 'bees' },
  woodpecker: { calls: [['knock', 11]] },
  'wind in the needles': { bed: 'wind' },
  'long grass': { bed: 'leaves' },
  'drops in the rock': { calls: [['plop', 3.5]] },
}
export type Ear = { x: number; z: number; high: number } // high: metres over the ground
/** How strong each sound is at this spot, from 0 to 1. High in the air the things on the ground are quiet, and the wind is not. */
export function heardAt(s: State, now: number, ear: Ear): Map<string, number> {
  const air = airOf({ ...s, x: ear.x, z: ear.z }, now), low = Math.max(0, 1 - Math.max(0, ear.high - 2) / 14)
  return new Map(SENSES.filter(o => o.by === 'sound').map(o => [o.key, Math.min(1, Math.max(0, o.is(air))) * (o.key === 'wind in the trees' ? 1 : low)]))
}

/** The quiet sounds between these, for who looks in: the same wind, water and rain, also when they are too weak or too far away for him to notice. 0 to 1. */
const SOFT = ['breeze', 'lap', 'brook', 'drops'] as const
export function softAt(s: State, now: number, ear: Ear): Record<(typeof SOFT)[number], number> {
  const low = Math.max(0, 1 - Math.max(0, ear.high - 2) / 14), blows = wind(now, s), at = low > 0 ? waterNear(ear.x, ear.z, 10) : null, near = at ? low * (1 - Math.hypot(at[0] - ear.x, at[1] - ear.z) / 11) : 0
  const ford = low > 0 ? Math.min(22, ...landmarksNear(ear.x, ear.z, 22).filter(l => l.name === 'ford').map(l => Math.hypot(l.at[0] - ear.x, l.at[1] - ear.z))) : 22, y = yearAt(now, s)
  return { breeze: (0.3 + 0.7 * Math.min(1, blows * 1.6)) * (0.4 + 0.6 * y.leaves), lap: near * (0.5 + 0.5 * blows), brook: low * (1 - ford / 22) ** 2, drops: near * rainAt(now, s) }
}

const LOUD: Record<Bed, number> = { breeze: 0.11, lap: 0.075, brook: 0.1, drops: 0.13, fire: 0.5, leaves: 0.2, roof: 0.34, wind: 0.85, stream: 0.2, bees: 0.035, canopy: 0.12 }
/** The noise of each kind of work: seconds between two, how long one is, from and to which height, how loud, and how clear. */
type Noise = readonly [every: number, long: number, low: number, high: number, loud: number, sharp: number]
const RUSTLE: Noise = [0.45, 0.16, 2400, 4200, 0.07, 0.6]
const WORK: Partial<Record<Action, Noise>> = { hit: [0.6, 0.07, 420, 620, 0.4, 5], cut: [0.5, 0.06, 760, 1100, 0.34, 4], stack: [1.1, 0.09, 260, 420, 0.32, 3.5], lean: [1.2, 0.08, 320, 520, 0.24, 3.5], dig: [0.8, 0.26, 420, 800, 0.17, 0.7], rub: [0.3, 0.14, 1400, 2000, 0.09, 1.2], press: [0.9, 0.2, 300, 600, 0.09, 0.8], plant: [0.9, 0.2, 500, 900, 0.09, 0.7], throw: [2.6, 0.12, 900, 1700, 0.07, 1], roll: [0.7, 0.12, 200, 420, 0.2, 2], float: [1.4, 0.2, 500, 1200, 0.1, 1], blow: [1.7, 0.95, 760, 800, 0.24, 30] }
const between = (a: number, b: number) => a + Math.random() * (b - a)

/** All that makes sound. It works with the sound card, and also with a context that only writes to memory. */
export class Sounds {
  #c: BaseAudioContext
  #out: GainNode // dry
  #far: GainNode // with the echo of the trees
  #white: AudioBuffer
  #beds = {} as Record<Bed, GainNode>
  #last = 0
  #walked = 0
  #jump = -1
  #then = 0
  #knock = 0
  #levels = new Map<string, number>()
  #at = new Map<string, number>()
  #asked = -1
  #soft: ReturnType<typeof softAt> = { breeze: 0, lap: 0, brook: 0, drops: 0 }

  constructor(c: BaseAudioContext, to: AudioNode) {
    this.#c = c
    this.#out = c.createGain(); this.#out.connect(to)
    this.#far = c.createGain(); this.#far.gain.value = 2.2
    const echo = c.createConvolver(), long = Math.floor(c.sampleRate * 1.6), tail = c.createBuffer(2, long, c.sampleRate), wet = c.createGain()
    for (let ch = 0; ch < 2; ch++) { const d = tail.getChannelData(ch); for (let i = 0; i < long; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / long) ** 3 }
    echo.buffer = tail; wet.gain.value = 0.28
    this.#far.connect(to); this.#far.connect(echo).connect(wet).connect(to)

    const size = c.sampleRate * 5, brown = c.createBuffer(1, size, c.sampleRate), b = brown.getChannelData(0)
    this.#white = c.createBuffer(1, size, c.sampleRate)
    const w = this.#white.getChannelData(0)
    let run = 0
    for (let i = 0; i < size; i++) { w[i] = Math.random() * 2 - 1; run = (run + 0.02 * w[i]!) / 1.02; b[i] = run * 3.5 }
    const end = b[size - 1]! // no click where the loop begins again
    for (let i = 0; i < size; i++) b[i]! -= end * (i / size) - b[0]! * (1 - i / size)

    const bed = (name: Bed, from: AudioNode[]) => { const g = c.createGain(); g.gain.value = 0; for (const n of from) n.connect(g); g.connect(this.#out); this.#beds[name] = g }
    bed('fire', [this.#sway(this.#noise(brown, 'bandpass', 260, 0.5, 0.7), 1.3), this.#noise(this.#white, 'bandpass', 1500, 0.5, 0.05)])
    bed('leaves', [this.#noise(this.#white, 'bandpass', 3600, 0.4)])
    bed('roof', [this.#noise(this.#white, 'bandpass', 620, 0.7), this.#noise(brown, 'lowpass', 260)])
    bed('wind', [this.#sway(this.#noise(brown, 'bandpass', 420, 0.5, 1.6), 0.09), this.#sway(this.#noise(this.#white, 'highpass', 2600, 0.4, 0.05), 0.13)])
    bed('canopy', [this.#sway(this.#noise(this.#white, 'bandpass', 4600, 0.6), 0.21)])
    bed('stream', [this.#sway(this.#noise(this.#white, 'bandpass', 780, 0.9), 0.7), this.#noise(this.#white, 'bandpass', 2300, 0.8, 0.35)])
    bed('breeze', [this.#sway(this.#noise(brown, 'bandpass', 300, 0.4, 1.2), 0.07), this.#sway(this.#noise(this.#white, 'bandpass', 3400, 0.5, 0.16), 0.11), this.#sway(this.#noise(this.#white, 'highpass', 5200, 0.4, 0.07), 0.17)])
    bed('lap', [this.#sway(this.#sway(this.#noise(this.#white, 'bandpass', 520, 1.1, 1), 0.27), 0.41), this.#sway(this.#noise(brown, 'bandpass', 240, 0.8, 1.4), 0.19)])
    bed('brook', [this.#sway(this.#noise(this.#white, 'bandpass', 640, 0.8), 0.6), this.#noise(this.#white, 'bandpass', 1500, 0.9, 0.3)])
    bed('drops', [this.#noise(this.#white, 'bandpass', 1900, 0.6), this.#noise(this.#white, 'bandpass', 900, 1.2, 0.5)])
    bed('bees', [this.#sway(this.#hum(188), 0.31), this.#sway(this.#hum(213), 0.23)])
  }

  #noise(b: AudioBuffer, type: BiquadFilterType, freq: number, q = 0.7, much = 1) {
    const s = this.#c.createBufferSource(), f = this.#c.createBiquadFilter(), g = this.#c.createGain()
    s.buffer = b; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = much
    s.connect(f).connect(g); s.start(0, Math.random() * 4)
    return g
  }
  #hum(freq: number) {
    const o = this.#c.createOscillator(), f = this.#c.createBiquadFilter()
    o.type = 'sawtooth'; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = 900
    o.connect(f); o.start()
    return f
  }
  /** Slowly louder and softer. */
  #sway(from: AudioNode, speed: number) {
    const g = this.#c.createGain(), o = this.#c.createOscillator(), k = this.#c.createGain()
    g.gain.value = 0.62; o.frequency.value = speed; k.gain.value = 0.38
    o.connect(k).connect(g.gain); from.connect(g); o.start()
    return g
  }

  /** A short noise. */
  /** When the last tree fell that he heard. */
  #fell = 0
  #puff(at: number, long: number, freq: number, loud: number, type: BiquadFilterType = 'bandpass', q = 1, to: AudioNode = this.#out) {
    const s = this.#c.createBufferSource(), f = this.#c.createBiquadFilter(), g = this.#c.createGain()
    s.buffer = this.#white; f.type = type; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + Math.min(0.012, long / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + long)
    s.connect(f).connect(g).connect(to); s.start(at, Math.random() * 4, long + 0.02)
  }
  /** A tone that glides from one height to the next. */
  #tone(at: number, long: number, heights: number[], loud: number, to: AudioNode = this.#far, soft = 0.25) {
    const o = this.#c.createOscillator(), g = this.#c.createGain()
    o.frequency.setValueAtTime(heights[0]!, at)
    heights.slice(1).forEach((h, i) => o.frequency.exponentialRampToValueAtTime(h, at + (long * (i + 1)) / (heights.length - 1)))
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * soft); g.gain.setValueAtTime(loud, at + long * (1 - soft)); g.gain.linearRampToValueAtTime(0, at + long)
    o.connect(g).connect(to); o.start(at); o.stop(at + long + 0.02)
  }
  #side(where = between(-0.8, 0.8), to: AudioNode = this.#far) { const p = this.#c.createStereoPanner(); p.pan.value = where; p.connect(to); return p }

  #bird(kind: string, loud: number) {
    const to = this.#side(), t = this.#c.currentTime + 0.02
    if (kind === 'blackbird') for (let i = 0, at = t; i < 5; i++) { const f = between(1500, 2500), long = between(0.14, 0.34); this.#tone(at, long, [f, f * between(0.8, 1.25), f * between(0.85, 1.15)], loud, to); at += long + between(0.02, 0.09) }
    else if (kind === 'blue tit') { for (let i = 0; i < 2; i++) this.#tone(t + i * 0.13, 0.1, [6200, 5700], loud * 0.5, to); for (let i = 0; i < 7; i++) this.#tone(t + 0.3 + i * 0.065, 0.045, [4700, 4100], loud * 0.55, to) }
    else if (kind === 'sparrow') for (let i = 0, at = t; i < 3; i++) { this.#tone(at, 0.09, [3100, 4300, 2900], loud * 0.6, to); at += between(0.2, 0.42) }
    else for (let i = 0, at = t; i < 9; i++) { const f = between(2900, 5600), long = between(0.05, 0.15); this.#tone(at, long, [f, f * between(0.75, 1.3)], loud * 0.55, to); at += long + between(0.01, 0.05) } // robin
  }

  #call(what: Call, k: number) {
    const t = this.#c.currentTime + 0.02
    switch (what) {
      case 'crackle': return this.#puff(t, between(0.006, 0.05), between(900, 5200), k * between(0.1, 0.85) ** 1.4, 'bandpass', 2.5, this.#side(between(-0.3, 0.3), this.#out))
      case 'dawn': return this.#bird(BIRDS[Math.floor(Math.random() * BIRDS.length)]!, 0.05 * k)
      case 'blackbird': return this.#bird('blackbird', 0.09 * k)
      case 'flutter': for (let i = 0; i < 9; i++) this.#puff(t + i * 0.055, 0.045, 1100, 0.16 * k * (1 - i / 12), 'bandpass', 0.8); return
      case 'plop': return this.#tone(t, 0.09, [380, 900], 0.2 * k, this.#side(undefined, this.#out), 0.1)
      case 'gurgle': { const f = between(320, 900); return this.#tone(t, between(0.03, 0.08), [f, f * between(1.3, 1.9)], 0.045 * k * Math.random(), this.#side(between(-0.5, 0.5), this.#out)) }
      case 'drop': return this.#puff(t, between(0.015, 0.04), between(500, 1500), 0.22 * k * Math.random(), 'bandpass', 4, this.#side(undefined, this.#out))
      case 'knock': { const to = this.#side(), f = between(700, 1000); for (let i = 0; i < 12; i++) this.#puff(t + i * 0.052, 0.035, f, 0.5 * k * (1 - i / 18), 'bandpass', 6, to); return } // a bird hammers on a trunk
      case 'cricket': { const to = this.#side(undefined, this.#out), f = between(4100, 4700); for (let i = 0; i < 4; i++) this.#tone(t + i * 0.042, 0.026, [f, f], 0.05 * k, to); return }
      case 'owl': { const to = this.#side(); this.#tone(t, 0.75, [400, 440, 395], 0.13 * k, to, 0.3); this.#tone(t + 2.1, 0.16, [410, 400], 0.08 * k, to, 0.3); for (let i = 0; i < 11; i++) this.#tone(t + 2.6 + i * 0.12, 0.14, [430 - i * 3, 418 - i * 3], 0.12 * k * (1 - i / 16), to, 0.45); return }
      case 'snuffle': for (let i = 0; i < 4; i++) this.#puff(t + i * between(0.12, 0.17), 0.09, between(700, 1300), 0.12 * k, 'bandpass', 1.6); return
    }
  }

  /** Called for each picture. The moment must go on: a past that stands still is quiet. */
  frame(s: State, now: number, ear: Ear) {
    const t = this.#c.currentTime, dt = t - this.#last, went = now - this.#then
    if (dt < 0.03) return
    this.#last = t; this.#then = now
    const runs = went > 0 && went < Math.max(400, dt * 2500) // not in a pause, not after a jump, and not much faster than it was
    if (t - this.#asked > 0.2 || t < this.#asked) { this.#asked = t; this.#at = heardAt(s, now, ear); this.#soft = softAt(s, now, ear) } // the weather does not change faster
    const beds: Partial<Record<Bed, number>> = {} // two senses can share a bed: the stronger one counts
    for (const [key, k] of this.#at) {
      // It comes and goes softly.
      const was = this.#levels.get(key) ?? 0, is = was + ((runs ? k : 0) - was) * (1 - Math.exp(-dt * (runs ? 1.4 : 9)))
      this.#levels.set(key, is)
      const h = HEARD[key]
      if (h?.bed) beds[h.bed] = Math.max(beds[h.bed] ?? 0, is)
      if (runs && is > 0.03) for (const [call, seconds] of h?.calls ?? []) if (Math.random() < dt / seconds * (call === 'crackle' || call === 'drop' ? 0.3 + is : 1)) this.#call(call, is)
    }
    for (const k of SOFT) beds[k] = runs ? this.#soft[k] : 0
    for (const [bed, is] of Object.entries(beds) as [Bed, number][]) this.#beds[bed].gain.setTargetAtTime(is < 0.003 ? 0 : is * LOUD[bed], t, bed in this.#soft ? 0.7 : 0.08)
    if (!runs) { this.#fell = 0; return }
    const p = poseAt(s, now), near = Math.max(0, 1 - Math.hypot(p.x - ear.x, p.z - ear.z, Math.max(0, ear.high - 1)) / 14)
    this.#body(s, p, near, t)
    for (const n of noises(s.play, now - went, now)) {
      const k = Math.max(0, 1 - Math.hypot(n.x - ear.x, n.z - ear.z) / 22)
      if (k <= 0) continue
      if (n.what === 'splash') { this.#call('plop', k); this.#puff(t + 0.03, 0.16, 1100, 0.3 * k, 'bandpass', 0.8, this.#far) }
      else for (let i = 0; i < (n.what === 'clatter' ? 9 : 1); i++) this.#puff(t + 0.01 + i * between(0.06, 0.12), 0.05, between(380, 900), 0.35 * k * (1 - i / 14), 'bandpass', 4, this.#far)
    }
    // A tree that he cut comes down: it cracks, the crown rushes through the air, and it hits the ground.
    for (const f of s.woods ?? []) if (f.down && f.down > this.#fell && now > f.down && now - f.down < 2500) {
      this.#fell = f.down
      const k = Math.max(0, 1 - Math.hypot(f.x - ear.x, f.z - ear.z) / 60)
      if (k <= 0) continue
      for (let i = 0; i < 9; i++) this.#puff(t + 0.02 + i * 0.16 * (1 - i * 0.03), between(0.02, 0.06), between(500, 1500), k * between(0.35, 0.8), 'bandpass', 3, this.#far)
      this.#puff(t + FALLS * 0.45, FALLS * 0.6, 1500, 0.35 * k, 'bandpass', 0.6, this.#far)
      this.#puff(t + FALLS, 0.6, 110, 1.4 * k, 'lowpass', 1, this.#far); this.#puff(t + FALLS + 0.02, 0.9, 900, 0.5 * k, 'bandpass', 0.6, this.#far)
      for (let i = 0; i < 8; i++) this.#puff(t + FALLS + 0.1 + i * between(0.05, 0.12), 0.04, between(900, 2600), 0.3 * k * (1 - i / 10), 'bandpass', 3, this.#far)
    }
    // Birds that sit near, all day long.
    if (Math.random() < dt / 4) { const i = Math.floor(Math.random() * BIRDS.length), b = birdAt(s, i, now), d = b?.perch ? Math.hypot(b.x - ear.x, b.z - ear.z) : 99; if (d < 48) this.#bird(BIRDS[i]!, 0.07 * Math.max(0.12, 1 - d / 24) * (d < 22 ? 1 : 1.4 - d / 55)) } // one that sits far away is only a small voice
    const n = Math.floor(now / JUMP), j = jumpOf(n)
    if (j && j.fish < FISH && this.#jump !== n && now >= j.at && now - j.at < 1500) {
      this.#jump = n
      const f = fishAt(s, j.fish, now), k = Math.max(0, 1 - Math.hypot(f.x - ear.x, f.z - ear.z) / 20)
      if (k > 0) { this.#puff(t + 0.02, 0.09, 1300, 0.3 * k, 'bandpass', 0.8, this.#far); this.#puff(t + 0.75, 0.3, 900, 0.45 * k, 'bandpass', 0.7, this.#far) }
    }
  }

  /** What he does makes sound too: his steps, and the work of his paws. */
  #body(s: State, p: ReturnType<typeof poseAt>, near: number, t: number) {
    if (Math.abs(p.walked - this.#walked) > 2) this.#walked = p.walked
    if (p.moving && Math.abs(p.walked - this.#walked) > (s.activity.kind === 'walk' && s.activity.ride ? 0.62 : 0.3)) { // a horse makes longer steps
      this.#walked = p.walked
      const floor = standing(s.built, p.x, p.z) > height(p.x, p.z) + 0.04 && homeAt(s.built, p.x, p.z, 0.9), wood = (floor && !/clay|stone/.test(Object.values(partOf(floor, 'floor')?.mix ?? {})[0]?.of ?? '')) || s.built.some(b => b.what === 'bridge' && onDeck(b, p.x, p.z))
      if (near > 0) wood ? this.#puff(t + 0.01, 0.07, 190, 0.5 * near, 'lowpass', 1) : this.#puff(t + 0.01, 0.11, between(1500, 2600), 0.05 * near, 'bandpass', 0.6)
    }
    const a = s.activity, kind = a.kind, act = kind === 'work' || kind === 'try' ? a.act : kind === 'apart' ? 'hit' : kind === 'gather' ? 'spread' : undefined
    if (near <= 0 || t < this.#knock) return
if (act) {
      const [every, long, low, high, loud, sharp] = WORK[act] ?? RUSTLE
      this.#knock = t + between(every, 2.4 * every)
      this.#puff(t + 0.01, long, between(low, high), loud * near, 'bandpass', sharp, sharp > 3 ? this.#far : this.#out)
    }
    if (kind === 'wash' || kind === 'drink') { this.#knock = t + between(0.4, 1.1); this.#puff(t + 0.01, between(0.08, 0.2), between(700, 1500), (kind === 'wash' ? 0.16 : 0.06) * near, 'bandpass', 0.9) }
    if (kind === 'eat') { this.#knock = t + between(0.35, 0.8); this.#puff(t + 0.01, 0.05, between(900, 1700), 0.07 * near, 'bandpass', 1.4) }
  }
}

/** The ear for a camera at y over this spot. */
export const earAt = (x: number, y: number, z: number): Ear => ({ x, z, high: y - height(x, z) })

const LEVEL = 'loud', ON = 'sound'
/** The button and the slider. A browser lets a page make sound only after a click or a key, so a sound from last time waits for the first one. */
export function openSound() {
  const button = document.createElement('button'), slider = document.createElement('input')
  let c: AudioContext | undefined, master: GainNode | undefined, all: GainNode | undefined, sounds: Sounds | undefined, on = false, hush = false, film = false, loud = Math.min(100, Math.max(0, Number(read(LEVEL) ?? 60) || 0))
  Object.assign(button, { id: 'sound', textContent: 'Sound: off', title: 'Turn the sound on or off. Key: V' })
  Object.assign(slider, { id: 'loud', type: 'range', min: '0', max: '100', value: String(loud), hidden: true, title: 'How loud' })
  slider.setAttribute('aria-label', 'How loud')
  const level = () => { if (c && master) master.gain.setTargetAtTime(on && !hush && !document.hidden ? (loud / 100) ** 2 * 1.6 : 0, c.currentTime, 0.12) }
  const make = () => {
    if (c) return
    c = new AudioContext(); master = c.createGain(); master.gain.value = 0; all = c.createGain(); all.connect(master)
    const most = c.createDynamicsCompressor() // nothing gets too loud when much happens at once
    master.connect(most).connect(c.destination)
    sounds = new Sounds(c, all)
  }
  const set = (yes: boolean) => {
    on = yes
    if (on) make()
    if (on) void c!.resume()
    level()
    if (!on) setTimeout(() => { if (!on && !film) void c?.suspend() }, 600)
    button.textContent = on ? 'Sound: on' : 'Sound: off'; button.setAttribute('aria-pressed', String(on)); slider.hidden = !on
    keep(ON, on ? 'on' : 'off')
  }
  button.setAttribute('aria-pressed', 'false')
  button.onclick = () => set(!on)
  slider.oninput = () => { loud = Number(slider.value); keep(LEVEL, slider.value); level() }
  addEventListener('keydown', e => {
    if (e.code === 'KeyV' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e) && !document.querySelector('dialog[open]')) set(!on)
  })
  document.addEventListener('visibilitychange', level)
  if (read(ON) === 'on') {
    const wake = (e: Event) => { for (const k of ['pointerup', 'keyup']) removeEventListener(k, wake); if (!on && e.target !== button && !(e instanceof KeyboardEvent && e.code === 'KeyV')) set(true) }
    for (const k of ['pointerup', 'keyup']) addEventListener(k, wake)
  }
  return { nodes: [button, slider], frame(s: State, now: number, ear: () => Ear) { if ((on || film) && c?.state === 'running' && !document.hidden) sounds?.frame(s, now, ear()) }, /** The sound of a film, also when the page itself is quiet. */
    record() { make(); film = true; void c!.resume(); const to = c!.createMediaStreamDestination(); all!.connect(to); return { tracks: to.stream.getAudioTracks(), end() { film = false; all!.disconnect(to); set(on) } } }, quiet: (yes: boolean) => { hush = yes; level() } }
}
