import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fill, form, FORM_NAMES, type Have } from '../src/shared/craft.ts'
import { howMade, recipes, roleName, WORDS } from '../src/shared/howmade.ts'
import type { State } from '../src/shared/state.ts'
import { SOURCES } from './home.ts' // always the same land

const NOW = 1e12, g = (has: Have) => Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }]))
/** A life that has these things and saw nothing. */
const life = (has: Have, more: object = {}) => ({ x: 0, z: 0, heading: 0, activity: { kind: 'idle' }, carry: g(has), items: [], heaps: [], built: [], fires: [], trees: {}, pot: null, seen: { things: {}, places: {}, own: [] }, ...more }) as unknown as State
const cards = (s: State, deep = false) => { const all = howMade(s, NOW, deep); return { ...all, card: (key: string) => all.cards.find(c => c.key === key)! } }

test('each form and each part of it has plain words, and each part has something that fits', () => {
  for (const what of FORM_NAMES.filter(n => n !== 'own')) {
    assert.ok((WORDS as Record<string, unknown>)[what], `src/shared/howmade.ts has no words for "${what}"`)
    for (const role of Object.keys(form(what).roles)) assert.ok(roleName(what, role), `src/shared/howmade.ts has no name for the part "${role}" of "${what}"`)
  }
  assert.deepEqual(Object.keys(WORDS).filter(k => !(FORM_NAMES as readonly string[]).includes(k)), [])
  for (const c of cards(life({})).cards) for (const p of c.parts) assert.ok(p.fits.length || c.group === 'nature' || !p.pieces, `${c.name}: nothing fits as ${p.name}`)
})
test('the pieces on the page are the pieces that the world asks for', () => {
  for (const r of recipes()) for (const [k, role] of Object.entries(r.roles)) for (const fit of cards(life({})).card(r.key).parts.find(p => p.name === r.words(k))!.fits) {
    const alone = (n: number) => fill({ roles: { [k]: { ...role, stays: false } } } as never, { [fit.key]: n }).mix[k]?.has ?? 0
    assert.ok(alone(fit.n) >= role.need - 1e-6 && alone(fit.n - 1) < role.need, `${r.key}, ${k}: ${fit.n} ${fit.key}`)
  }
})
test('box, boards, log, axe, sharp stone, dark smooth stone: each step leads to the next', () => {
  const { card, source } = cards(life({ vine: 1 })), chain = ['box', 'board', 'stone axe', 'sharp stone']
  assert.equal(card('box').now, 'missing'); assert.match(card('box').says.join(' '), /^Sides: .*he must make first/)
  for (const [i, key] of chain.entries()) if (i) { assert.ok(source(key).ways.includes(key)); assert.ok(card(chain[i - 1]!).parts.some(p => p.fits.some(f => f.key === key)), `${key} is in ${chain[i - 1]}`) }
  assert.ok(card('sharp stone').parts[0]!.fits[0]!.key === 'flint' && card('sharp stone').parts[0]!.fits[0]!.best)
  assert.deepEqual(source('flint').ways, []); assert.match(source('flint').says.join(' '), /edge of the water/)
  assert.deepEqual(source('log').ways, ['branches', 'tree'])
})
test('made, can now, seldom works, and a part is missing', () => {
  assert.equal(cards(life({ stone: 2 })).card('sharp stone').now, 'seldom')
  assert.equal(cards(life({ stone: 1, flint: 1 })).card('sharp stone').now, 'can')
  assert.equal(cards(life({ 'sharp stone': 1 })).card('sharp stone').now, 'made')
  const few = cards(life({ vine: 3 })).card('basket')
  assert.deepEqual([few.now, few.parts[0]!.point], ['missing', 1]); assert.match(few.says[0]!, /too little.*38 %/)
  assert.match(cards(life({ 'dried mushrooms': 1, mushrooms: 2 })).card('berry colour').says.join(' '), /no place near him with berries/)
  assert.doesNotMatch(cards(life({ mushrooms: 2 })).card('berry colour').says.join(' '), /he can get/) // other dry food is no way to berries
})
test('a place that he knows counts like a thing that he has', () => {
  const o = SOURCES.find(o => o.what === 'vine') ?? SOURCES[0]!, s = life({}, { x: o.at[0], z: o.at[1], seen: { things: { [o.id]: 9 }, places: {}, own: [] } })
  assert.equal(cards(s).source(o.what).now, 'place'); assert.equal(cards(life({})).source(o.what).now, 'none')
})
test('what must stand there first is a part too', () => {
  const lots = { log: 40, vine: 40, pole: 40 }
  assert.match(cards(life(lots)).card('beams').says.join(' '), /First he must set posts/)
  assert.equal(cards(life(lots)).card('cold pit').now, 'missing'); assert.equal(cards(life(lots), true).card('cold pit').now, 'can')
  assert.equal(cards(life({ fish: 1 })).card('cooked').now, 'missing')
  assert.equal(cards(life({ fish: 1 }, { fires: [{ id: 'f', x: 0, z: 0, until: NOW + 1 }] })).card('cooked').now, 'can')
})
test('what he invented has its own group, with what is in it', () => {
  const b = { id: 'b1', what: 'own', name: 'stone star', x: 0, z: 0, turn: 0, craft: 1, at: 0, mix: { body: { of: 'stone', has: 5, fit: 1, parts: { stone: 5 } } }, work: 0.5, left: 0, wear: 0 }
  const own = cards(life({}, { built: [b] })).cards.filter(c => c.group === 'own')
  assert.deepEqual(own.map(c => [c.name, c.now]), [['Stone star', 'made']])
})
test('nothing of this page reaches him: no file of the server reads it', () => {
  const root = new URL('../src/', import.meta.url), read = (dir: string) => readdirSync(new URL(dir, root)).filter(f => f.endsWith('.ts')).map(f => [f, readFileSync(new URL(dir + f, root), 'utf8')] as const)
  assert.deepEqual([...read('server/'), ...read('shared/')].filter(([, text]) => /from '.*howmade\.ts'/.test(text)).map(([f]) => f), [])
})
