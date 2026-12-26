/** Keeps where the land gets thick and what he took from it: sprout.json in the folder of his life. Only with "sprout". */
import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { treesNear } from '../shared/land.ts'
import { amountAt, inSeason, KINDS, sourceOf, sourcesNear, type Material } from '../shared/nature.ts'
import { isLight, yearAt } from '../shared/seasons.ts'
import { answer, CUT, fedNear, feed, fresh, greenWords, lushOf, placeWords, rate, ROW, THICK, type SproutFile, type SproutShown } from '../shared/sprout.ts'
import type { State } from '../shared/state.ts'
import { loadPart, saveLater } from './keep.ts'
import type { Body } from './making.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

const HERE = 2.5, ROUND = 4 // metres: he stands at it, and what of the same kind he sees as one place
const OFTEN = 6 * DAY // when he was not there for so long, he does not "often go" there
const FEW = 0.5, MUCH = 0.8 // of what the land gives there in this season
const AGAIN = 240 // of his hours: ten days

export class Sprout implements Part {
  readonly name = 'sprout' as const
  #b: Body
  #file: string
  #f: SproutFile
  #taken: State['taken'] | undefined // as it was at the last pulse. What he took before the first one is not counted
  #shown: SproutShown | undefined
  #looked = -Infinity // when shows() was made
  constructor(l: Lends) { this.#b = l.body; this.#file = join(l.dir, 'sprout.json'); this.#f = { ...fresh(), ...loadPart<SproutFile>(this.#file) } }
  /** How fast this source comes back, see src/shared/sprout.ts. */
  rate(id: string): number { return rate(this.#f, id) }
  /** When he really took from it last. The time in state.taken is moved. undefined: it moved nothing there. */
  when(id: string): number | undefined { return Object.hasOwn(this.#f.took, id) ? this.#f.took[id]!.at : undefined }

  tell(s: State, now: number): Fact[] {
    const y = yearAt(now, s)
    if (!this.#any || !isLight(now, s) || y.snow > 0.2 || s.activity.kind === 'sleep') return []
    return [...this.#green(s, now, y.fall), ...this.#places(s, now)]
  }
  /** The tree behind which he goes, when the green is really there: not where he built something since. In the late autumn the grass is pale everywhere. */
  #green(s: State, now: number, fall: number): Fact[] {
    if (fall > 0.5) return []
    const tree = treesNear(s.x, s.z, ROUND).filter(t => { const o = fedNear(this.#f, t.x, t.z, t.trunk + 1.6, now); return o.n >= THICK && now - o.at < OFTEN && !!this.#shown?.lush.some(([x, z]) => Math.hypot(x - t.x, z - t.z) <= t.trunk + 1.7) }).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]
    const great = tree && Object.values(s.seen.places).some(p => p.what === 'great tree' && Math.hypot(p.spot[0] - tree.x, p.spot[1] - tree.z) < 1)
    return tree ? [{ key: `sprout green ${Math.round(tree.x)},${Math.round(tree.z)}`, text: greenWords(great!), weight: 0.45, spots: [[tree.x, tree.z]] }] : []
  }
  /** Where he took it, and what stands there now. All of this kind that stands together is one place for him. */
  #places(s: State, now: number): Fact[] {
    const out: Fact[] = []
    for (const o of sourcesNear([s.x, s.z], HERE)) {
      const t = this.#f.took[o.id], few = !!t && t.bare >= ROW
      if (!t || (!few && t.some < ROW) || !CUT.has(o.what) || inSeason(o.what, now, s) < MUCH) continue
      const all = sourcesNear(o.at, ROUND).filter(p => p.what === o.what), n = all.reduce((sum, p) => sum + amountAt(p, s.taken, now, s), 0), most = all.reduce((sum, p) => sum + amountAt(p, {}, now, s), 0)
      if (few ? !all.every(p => (this.#f.took[p.id]?.bare ?? 0) >= ROW) : all.some(p => this.#f.took[p.id]?.bare)) continue // "each time" is about all that he sees here
      const text = (few ? n > 0 && n <= FEW * most : n >= MUCH * most) && placeWords(o.what, few)
      if (text) out.push({ key: `sprout ${few ? 'few' : 'much'} ${o.what} ${Math.round(o.at[0] / 8)},${Math.round(o.at[1] / 8)}`, text, weight: 0.4, again: AGAIN, spots: [o.at] })
    }
    return out
  }
  told(_keys: readonly string[], _now: number): void {}

  pulse(s: State, now: number, event?: string): void {
    if (event === 'Went behind a tree') { this.#set(feed(this.#f, s.x, s.z, now)); this.#looked = -Infinity }
    if (s.taken !== this.#taken) this.#answers(s, now)
    if (now - this.#looked >= HOUR || now < this.#looked) this.#show(s, now)
  }
  /** He took something since the last pulse. The time of the take moves, and with it all that asks how much stands there: he, the windows and the lists of what he saw. Nobody is shown that time. */
  #answers(s: State, now: number): void {
    const had = this.#taken
    if (had) for (const [id, t] of Object.entries(s.taken)) {
      const what: Material | undefined = t === had[id] || this.#b.grown?.by('learns', l => l.others(id, t.at)) ? undefined : t.what ?? sourceOf(id)?.what // what an animal took is no visit of his
      if (!what || !CUT.has(what) || !KINDS[what]) continue
      const { f, at } = answer(this.#f, id, t, what, had[id], t.at)
      this.#set(f); s.taken = { ...s.taken, [id]: { ...t, at } }
    }
    this.#taken = s.taken
  }
  /** No green through what he built and where his fire burns. */
  #show(s: State, now: number): void {
    this.#looked = now
    const next = lushOf(this.#f, now, (x, z) => !s.built.some(b => Math.hypot(b.x - x, b.z - z) < 1.6) && !s.fires.some(f => Math.hypot(f.x - x, f.z - z) < 1.6) && !this.#b.grown?.by('other', o => o.hers({ x, z })))
    if (next.key !== (this.#shown?.key ?? '')) this.#shown = next.lush.length ? next : undefined
  }
  shows(): SproutShown | undefined { return this.#shown }

  /** The plants go on while he cannot act, as all that grows in the land does. */
  held(_by: number): void {}
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)); this.#taken = undefined; this.#looked = -Infinity }
  close(): void {}

  get #any() { return Object.keys(this.#f.fed).length + Object.keys(this.#f.took).length > 0 } // before the first of them there is no file
  #set(f: SproutFile) { this.#f = f; if (this.#any) saveLater(this.#file, f) }
}
