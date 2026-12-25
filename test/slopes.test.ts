/** Bare earth that shows its colour far over the land: he sees a colour and no more, only when nothing is in the way, and he can walk there. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { offIt, RULES, type Deposit } from '../src/shared/deposits.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked, connected, findPath, ground, type Pt } from '../src/shared/land.ts'
import { mist, rainAt } from '../src/shared/seasons.ts'
import { clearness, colourInSight, sees } from '../src/shared/seen.ts'
import { colourOf, FAR_OFF, inFront, slopesNear, spotsOf } from '../src/shared/slopes.ts'
import type { State } from '../src/shared/state.ts'
import { LAND, settle } from './home.ts'

/** Some dry and clear hours in the late morning. */
const CLEAR = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5].some(h => rainAt(t + h * HOUR, { born: t }) || mist(t + h * HOUR, { born: t }) > 0.05)) t += DAY; return t })()
function world(t: TestContext, grow = 'matter') {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: CLEAR }); setGrow(growsIn(grow))
  const dir = mkdtempSync(join(tmpdir(), 'ai-slopes-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: CLEAR, woke: CLEAR }); return w
}
const off = (d: Deposit, p: Pt) => Math.hypot(d.at[0] - p[0], d.at[1] - p[1])
const free = (d: Deposit, p: Pt) => spotsOf(d).filter(q => sees({ x: p[0], z: p[1], heading: 0, wide: 4 }, q, 0.3, 200, 1)).length
/** Spots round the start of his life from where this is so for one slope, and for no other one that he could see. */
function* spots(ok: (d: Deposit, p: Pt) => boolean): Generator<{ d: Deposit; p: Pt }> {
  for (let r = 10; r < 170; r += 6) for (let a = 0; a < 6.28; a += 6 / r) {
    const p: Pt = [LAND.at[0] + Math.cos(a) * r, LAND.at[1] + Math.sin(a) * r]
    if (blocked(...p) || ground(...p) < 0.1) continue
    const near = slopesNear(...p).filter(d => off(d, p) < FAR_OFF), d = near.find(d => ok(d, p))
    if (d && !near.some(o => o !== d && inFront(o, ...p) && free(o, p) > 1) && connected(LAND.at, p)) yield { d, p }
  }
}
const first = (ok: (d: Deposit, p: Pt) => boolean) => { const { value } = spots(ok).next(); assert(value, 'such a spot is there'); return value as { d: Deposit; p: Pt } }
const open = (d: Deposit, p: Pt) => off(d, p) > 50 && off(d, p) < 100 && inFront(d, ...p) && free(d, p) === 3
function stand(w: World, { d, p }: { d: Deposit; p: Pt }, turn = 0) { Object.assign(w.state, { x: p[0], z: p[1], heading: Math.atan2(d.at[0] - p[0], d.at[1] - p[1]) + turn, activity: { kind: 'idle' } }); w.turn(0) }
const afar = (s: State) => Object.keys(s.seen.things).flatMap(k => (k.endsWith(':far') ? [k.slice(0, -4)] : []))

test('from far away he sees the colour of a slope, once, and not what it is', t => {
  setGrow(['matter']); const at = first(open), { d } = at, w = world(t), colour = colourOf(d)
  assert(off(d, at.p) > RULES[d.what].far); stand(w, at)
  assert.deepEqual(afar(w.state), [d.id]); assert.equal(w.state.seen.things[d.id], undefined, 'it is no find'); assert.equal(w.grown.matters!.matter.byIs(d.what), undefined, 'and no kind that he knows')
  const says = w.describe(); assert(says.includes(`Far off, a slope is ${colour}, in front of you.`), says)
  assert(!/chalk|ochre|~|deposit/.test(says)); assert.doesNotMatch(w.describe(), /Far off/)
  assert.equal(w.state.events.filter(e => e.text === `Saw a ${colour} slope far away`).length, 1)
  assert.match(w.lookAt(`${colour} slope`), /too far away to see what lies there/)
})

test('he walks to it with his own words, and there he finds out what it is', t => {
  setGrow(['matter']); const at = first((d, p) => open(d, p) && offIt(d, ...findPath(p, d.stand).at(-1)!) < 3), { d } = at, w = world(t), colour = colourOf(d)
  assert.match(w.walkTo(`${colour} slope`), /^You know no /, 'before he saw it')
  stand(w, at)
  for (const words of [`${colour} slope`, `${colour} hillside far away`, `${colour} ground`, 'slope']) { assert.equal(w.walkTo(words), `You walked to the ${colour} slope.`, words); if (words !== 'slope') w.mine(), Object.assign(w.state, { x: at.p[0], z: at.p[1], activity: { kind: 'idle' } }) }
  settle(t, w)
  assert(offIt(d, w.state.x, w.state.z) < 3, `${offIt(d, w.state.x, w.state.z)}`); assert(w.state.seen.things[d.id]! > 0)
  assert(w.state.events.some(e => e.text === `Walked to the ${colour} slope`)); assert.match(w.describe(), /You have not seen this before/)
})

test('he can give it a name, and he has turned away or gone on when he is told', t => {
  setGrow(['matter']); const at = first(open), w = world(t), colour = colourOf(at.d); stand(w, at)
  Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1] })
  if (!colourInSight(w.state, at.d, w.now())) assert(w.describe().includes(`Far off you saw a slope that is ${colour}. It lies `))
  assert.equal(w.namePlace(`the ${colour} slope`, 'Emberside'), 'This place is Emberside now.'); assert.deepEqual(w.place('Emberside')?.stand, at.d.stand)
})

test('not from behind, not through a hill or a wood, not turned away, and not without the flag', t => {
  setGrow(['matter'])
  const at = first(open), hidden = first((d, p) => off(d, p) > 40 && off(d, p) < 100 && inFront(d, ...p) && free(d, p) === 0), behind = first((d, p) => off(d, p) > 40 && off(d, p) < 100 && !inFront(d, ...p) && free(d, p) > 1), w = world(t)
  stand(w, hidden); assert(!afar(w.state).includes(hidden.d.id), 'something is in the way')
  stand(w, behind); assert(!afar(w.state).includes(behind.d.id), 'he looks at its back')
  stand(w, at, Math.PI); assert(!afar(w.state).includes(at.d.id), 'he looks the other way'); stand(w, at); assert(afar(w.state).includes(at.d.id))
  setGrow([]); const s = structuredClone(w.state); w.state = s; const colour = `${colourOf(at.d)} slope`; assert.equal(w.place(colour), undefined, 'also when he knew one before'); s.seen.things = {}; stand(w, at)
  assert.deepEqual(afar(w.state), []); assert.doesNotMatch(w.describe(), /slope/)
})

test('not at night, not in mist, not in heavy rain and not under snow', t => {
  setGrow(['matter']); const at = first(open), w = world(t), s = w.state; Object.assign(s, { x: at.p[0], z: at.p[1] })
  const now = w.now(), sees = (t: number, sky?: State['sky']) => colourInSight({ ...s, ...(sky && { sky }) } as State, at.d, t)
  assert(sees(now)); assert(!sees(now + 15 * HOUR), 'at night')
  assert(!sees(now, [{ kind: 'fog', from: now - HOUR, until: now + HOUR }]), 'in mist')
  const rain = (() => { for (let k = 0; k < 3000; k++) { const t = now + k * HOUR / 2; if (rainAt(t, s) > 0.8 && clearness(t, s) > 0.4) return t } })(); assert(rain && !sees(rain), 'in heavy rain')
  const winter = (() => { for (let k = 0; k < 24 * 7; k++) { const t = now + 38.6 * DAY + k * HOUR; if (clearness(t, s) > 0.95) return t } })(); assert(winter && !sees(winter), 'under snow')
})
