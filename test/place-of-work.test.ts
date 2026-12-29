/** Beside the work that he thinks of first stands where he knew the stuff that it lacks. It is what he saw himself, one sentence at the most, and the same at each step. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { LAND, SOURCES, spot, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { alike } from '../src/server/alike.ts'
import { ended } from '../src/server/vain.ts'
import type { Body } from '../src/server/making.ts'
import { Lore } from '../src/server/lore.ts'
import { placeForWork, presentAt, presentOf } from '../src/server/present.ts'
import { isFact } from '../src/server/said.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { FINDS, lateFind } from '../src/shared/finds.ts'
import type { FormName, Have } from '../src/shared/craft.ts'
import { setGrow } from '../src/shared/grow.ts'
import type { LoreFile, Spot } from '../src/shared/lore.ts'
import type { Material, Source } from '../src/shared/nature.ts'
import { YEAR } from '../src/shared/seasons.ts'
import type { State } from '../src/shared/state.ts'

const LIVE = 'turns,interest,home,better,stone,restless,cup', KNEW = /You (?:know where|saw) /g
type Life = ReturnType<typeof his>
const far = (o: Source, [x, z]: readonly [number, number]) => Math.hypot(o.at[0] - x, o.at[1] - z)
const WORK = spot(12, 1, 2.2), of = (k: Material) => SOURCES.filter(o => o.what === k && far(o, WORK) > 14).sort((a, b) => far(a, WORK) - far(b, WORK))
const POLE = of('pole')[0]!, VINE = of('vine')[0]!
/** Beams that are only begun, with nothing in them, and he stands at them. */
function begun(t: TestContext, what: FormName = 'beams'): Life & { lore: Lore } {
  const l = his(t, DRY, LIVE); l.stand(WORK); thing(l.w, what, { x: WORK[0], z: WORK[1], turn: 0 }, { mix: {} }, 0.1); l.s.heaps = []; l.s.carry = {}; l.w.describe(); l.w.changed()
  const lore = l.w.grown.part<Lore>('lore')!; lore.close(); Object.assign(lore.file, { spots: {} }) // he has looked round, and knows no place yet
  return { ...l, lore }
}
/** He took some there an hour ago, or saw that nothing is left. */
function knows({ lore, w }: { lore: Lore } & Life, o: Pick<Source, 'what' | 'at'>, none = false, by: Spot['by'] = 'took') {
  const [x, z] = o.at, all = lore.file.spots[o.what] ?? []; Object.assign(lore.file, { spots: { ...lore.file.spots, [o.what]: [...all, { x, z, at: w.now() - HOUR, n: 1, by, ...(none && { none }) }] } })
}
const line = (l: Life) => presentOf(l.w).find(t => /It still takes/.test(t)) ?? assert.fail(presentOf(l.w).join('\n')), count = (text: string) => text.match(KNEW)?.length ?? 0

test('what it lacks, and where he knew it: one sentence more, and the words before it are as they were', t => {
  const l = begun(t), was = line(l); assert.match(was, / It still takes poles or logs, and vines, rope or long grass, and you have no poles or logs, and no vines, rope or long grass here\.$/); assert.equal(count(was), 0, 'he knows no place')
  knows(l, POLE); const is = line(l); t.diagnostic(is); assert(is.startsWith(`${was} You know where poles lay when you last were there, `), is); assert.equal(count(is), 1); assert(isFact(is.slice(was.length + 1)))
  knows(l, VINE); assert.equal(line(l), is, 'two kinds are missing, and the first one counts')
  l.holds({ pole: 1 }); assert.match(line(l), /You have a pole here, a part of that, and no vines, rope or long grass\. You know where vines grew when you last were there, /); assert.equal(count(line(l)), 1)
  l.holds({ pole: 9, vine: 9 }); assert.equal(count(line(l)), 0, 'he has all')
  l.holds({ pole: 1, rope: 1 }); assert.equal(count(line(l)), 0, 'a part of each is there')
})
test('a place that was empty: another kind comes before it, and alone it is said as it was', t => {
  const l = begun(t); knows(l, POLE, true)
  assert.match(line(l), /You know where poles lay, [^.]+\. When you last looked, no poles were left there\.$/); assert.equal(count(line(l)), 1)
  knows(l, VINE); assert.match(line(l), /no vines, rope or long grass here\. You know where vines grew when you last were there, [^.]+\.$/)
})
test('the sentence is the same at each step, and there is none at the place itself', t => {
  const l = begun(t), [x, z] = WORK; knows(l, { what: 'pole', at: [x + 20, z] }); const says = line(l).slice(line(l).indexOf('You know where')), other = { what: 'pole' as const, at: [x - 22, z] as [number, number] }
  knows(l, other, false, 'saw') // some steps to that side it is the nearer one to him
  for (const [dx, dz] of [[1, 0], [0, 2], [-3, 0], [4, 4], [-5, 3]] as const) { l.stand([x + dx, z + dz]); assert(line(l).endsWith(says), `${dx} ${dz}: ${line(l)}`) }
  l.holds({ vine: 1 }); l.stand([x + 19, z]); const at = presentOf(l.w).find(t => /It still takes/.test(t)); if (at) { assert.match(at, /You have a vine with you, a part of that, and no poles or logs\.$/); assert.equal(count(at), 0) }
  const work = l.s.built.at(-1)!; assert.equal(placeForWork(l.w.state, l.lore, l.w.now()), undefined); l.stand([work.x, work.z]); assert.equal(count(line(l)), 1)
})
test('from some steps away: what lies at the work is not told as missing', t => {
  const l = begun(t); knows(l, POLE); l.holds({ vine: 4 }); const p = [[0, 20], [20, 0], [-20, 0], [0, -20], [14, 14]].map(([a, b]) => [WORK[0] + a!, WORK[1] + b!] as const).find(p => far(POLE, p) > 14)!; l.stand(p)
  assert.match(line(l), /You have vines with you, and no poles or logs\. You know where poles lay /)
  l.s.heaps = [{ id: 'h900', x: WORK[0] + 1, z: WORK[1], has: { pole: { n: 4, old: 0, wet: 0 } } }]; assert.equal(count(line(l)), 0)
})
test('his fact of the day is about another kind, and it is not used up', t => {
  const l = begun(t); knows(l, POLE); const { s, w, lore } = l, tells = () => lore.tell(w.state, w.now()), file = JSON.stringify([lore.file.day, lore.file.heard])
  const all = () => [w.describe(), ...presentAt(w, true).lines].join('\n')
  assert.deepEqual(tells(), [], 'only poles are known'); assert.equal((all().match(/You know where poles/g) ?? []).length, 1); w.told(); assert.equal(JSON.stringify([lore.file.day, lore.file.heard]), file)
  for (const k of ['vine', 'reed', 'clay', 'fern', 'grass', 'roots'] as const) for (const o of of(k).slice(0, 2)) knows(l, o)
  const work = placeForWork(w.state, lore, w.now())!; assert.equal(work.kind, 'pole'); assert(!tells().some(f => f.key === 'where pole')); assert(tells().length); for (const f of tells()) assert(!alike(f.text, work.says), f.text)
  for (let i = 0; i < 6; i++) { const look = all(); assert.equal((look.match(/You know where poles/g) ?? []).length, 1, look); w.told(); l.stand([WORK[0] + i / 2, WORK[1]]) }
  // He saw poles nearer to the work than where he took some: two places, in other words, and still one kind.
  Object.assign(lore.file, { spots: {}, day: undefined, heard: {} }); l.stand(WORK); knows(l, { what: 'pole', at: [WORK[0] + 14, WORK[1]] }, false, 'saw'); knows(l, { what: 'pole', at: [WORK[0] - 60, WORK[1]] })
  const line_ = placeForWork(w.state, lore, w.now())!.says; assert.match(line_, /You saw poles /); assert.deepEqual(tells(), [])
  s.built = []; const [free] = tells(); assert.equal(free!.key, 'where pole'); assert(!alike(free!.text, line_), 'the words alone would not find it')
  assert(lore.file.day !== undefined || tells().some(f => f.key === 'where pole'), 'with no work it is a fact like the others')
})
test('the places by themselves: the nearer kind, the season, very far away, and words that name no stuff of the land', t => {
  setGrow(['lore']); const dir = mkdtempSync(join(tmpdir(), 'ai-place-')); t.after(() => { setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const now = Date.UTC(2027, 3, 1, 10), [x, z] = LAND.at, p = (dx: number, more: Partial<Spot> = {}): Spot => ({ x: x + dx, z, at: now, n: 1, by: 'took', ...more }), asks = (spots: LoreFile['spots'], lacks: string[][], day = 20, dx = 0) => {
    writeFileSync(join(dir, 'lore.json'), JSON.stringify({ v: 1, spots })); const s = { x: x + dx, z, born: now - day * DAY, carry: {}, heaps: [], taken: {}, seen: { places: { a: { at: 0, what: 'pool', spot: [x + 40, z], stand: [x + 40, z] } }, things: {}, own: [], news: [] } } as unknown as State
    return new Lore({ dir, body: {} as Body }).forWork(lacks, { x, z }, s, now)
  }
  assert.equal(asks({ pole: [p(60)], log: [p(30)] }, [['poles', 'logs']])!.kind, 'log'); assert.equal(asks({ pole: [p(60)], log: [p(30, { none: true })] }, [['poles', 'logs']])!.kind, 'pole')
  assert.equal(asks({ pole: [p(20, { none: true }), p(50)] }, [['poles', 'logs']])!.says, 'You know where poles lay when you last were there, near the pool.', 'the nearest one is empty, and another one was not')
  assert.equal(asks({ vine: [p(20)], pole: [p(90)] }, [['poles', 'logs'], ['vines', 'rope']])!.kind, 'pole'); assert.equal(asks({ pole: [p(900)] }, [['poles']])!.says, 'You know where poles lay when you last were there, far from the pool.')
  assert.equal(asks({ pole: [p(20, { by: 'saw' })] }, [['poles']])!.says, 'You saw poles near the pool.')
  assert.match(asks({ berries: [p(20)] }, [['berries']], YEAR - 7)!.says, /^You know where berries grew when you last were there, near the pool\. It is winter, and no berries hang on the bushes\.$/)
  assert.equal(asks({ pole: [p(7)] }, [['poles']]), undefined, 'his look names them'); for (const far of [9, 11]) assert(asks({ pole: [p(far)] }, [['poles']]), 'it does not name them so far away')
  assert.equal(asks({ pole: [p(30)], log: [p(60)] }, [['poles', 'logs']], 20, 58), undefined, 'he stands where logs lie, and these will do'); assert.equal(asks({}, [['poles'], ['boards', 'something else'], []]), undefined)
})
test('without "lore" the line of his work is as before', t => {
  const l = begun(t); knows(l, POLE); const has = line(l); setGrow(['drive', 'needs', 'pace', 'sense']); Object.assign(l.w.grown, { parts: l.w.grown.parts.filter(p => p.name !== 'lore') }); assert(has.startsWith(line(l))); assert.equal(count(line(l)), 0)
})
test('the spool of red thread: the thread stays on it, and he does not hear that thread is weak', async t => {
  const l = begun(t), { s, w } = l, tie = (things: string[], on?: string) => w.making.tries.attempt({ action: 'tie', things, idea: '', ...(on && { on }) })
  s.items = [{ id: 'spool', name: 'spool of red thread', x: 0, z: 0 }] as never; s.holding = 'spool'; const hold = (has: Have) => l.holds(has)
  hold({ pole: 1 }); assert.equal(tie(['spool of red thread', 'pole'], 'beams'), 'The thread stays on the spool, and the pole is not tied.'); assert.equal(tie(['1 pole', 'spool of red thread']), 'The thread stays on the spool, and the pole is not tied.')
  hold({ pole: 3 }); assert.equal(tie(['spool of red thread', 'poles']), 'The thread stays on the spool, and the poles are not tied.')
  hold({}); assert.equal(tie(['spool of red thread'], 'beams'), 'The thread stays on the spool, and nothing is tied with it.'); assert.equal(tie(['spool of red thread', 'pole']), 'The thread stays on the spool, and nothing is tied with it.', 'he has no pole')
  assert.equal(s.holding, 'spool')
  const POLES = 'The thread stays on the spool, and the poles are not tied.', NONE = 'The thread stays on the spool, and nothing is tied with it.', late = lateFind(FINDS.findIndex(f => f.id === 'spool'))
  for (const { id, name } of [{ id: 'spool', name: 'spool of red thread' }, late]) for (const held of [true, false]) {
    s.items = [{ id, name, x: s.x + 0.5, z: s.z }] as never; s.holding = held ? id : null; hold({ pole: 3 })
    for (const word of ['red thread', 'thread', 'the red thread', 'spool', name]) assert.equal(tie([word, 'poles']), POLES, `${id} ${word}`)
    for (const word of ['thread', 'spool']) assert.equal(tie([word]), NONE, `${id} ${word}`)
    hold({ pole: 3, thread: 2 }); assert.doesNotMatch(tie(['thread', 'poles']), /spool/)
  }
  s.items = []; s.holding = null; hold({ pole: 3 }); assert.match(tie(['red thread', 'poles']), /^You have no thread/)
  const at = w.now(), did = [{ name: 'try', input: { action: 'tie', things: ['spool of red thread'], on: 'pole' }, ok: true, result: 'The thread stays on the spool, and the pole is not tied.' }]
  const list = ended([{ at: at - 1, text: 'Woke up' }], [{ id: 1, kind: 'thought', at, did }] as never).map(o => o.text); assert(list.some(o => /The thread stayed on the spool, and the pole was not tied\.$/.test(o)), JSON.stringify(list))
})
