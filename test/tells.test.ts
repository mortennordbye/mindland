/** The world says what is there: which of his things fit a work, what is in his paws, his basket and his store, and what a thing is like that he looks at. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spot, thing } from './home.ts'
import { his } from './his.ts'
import { wants, wantsOf } from '../src/server/begun.ts'
import { presentOf } from '../src/server/present.ts'
import { fill, form, FORMS, stuff, type FormName, type Have } from '../src/shared/craft.ts'

test('a work names those of his things that go into it, and what is not there', t => {
  const l = his(t), p = spot(12, 1, 2.2); l.stand(p); l.s.heaps = []
  thing(l.w, 'beams', { x: p[0], z: p[1], turn: 0 }, { mix: fill(form('beams'), { pole: 2 }).mix }, 0.4)
  const line = (has: Have) => { l.holds(has); l.w.changed(); return presentOf(l.w).find(o => /It still takes/.test(o))! }
  assert.match(line({ pole: 2, grass: 6 }), /It still takes poles or logs, and vines, rope or long grass\. You have poles here, and long grass, enough for that\./)
  assert.match(line({ pole: 2 }), /You have poles here, and no vines, rope or long grass\./)
  assert.match(line({ grass: 6 }), /You have long grass here, and no poles or logs\./)
  assert.match(line({ stone: 3 }), /and you have no poles or logs, and no vines, rope or long grass here\./)
})
test('for each work: a kind is named only when it goes into it, and enough is really enough', t => {
  his(t)
  const kinds = ['stick', 'pole', 'log', 'board', 'reed', 'grass', 'fern', 'leaves', 'bark', 'vine', 'rope', 'stone', 'clay', 'flat stone', 'resin', 'roots', 'fish', 'sharp stone']
  for (const what of Object.keys(FORMS) as FormName[]) {
    const f = form(what), needs = Object.entries(f.roles).filter(([, r]) => !r.may && !r.stays)
    for (const some of [kinds, ...kinds.map(k => [k]), ...kinds.map((k, i) => [k, kinds[(i + 5) % kinds.length]!])]) for (const n of [1, 3, 40]) {
      const have = Object.fromEntries(some.map(k => [k, n])), w = wantsOf(what, have), says = wants(what, have)
      for (const o of w.open) for (const k of o.fits) assert(needs.some(([, r]) => r.is(stuff(k)) > 0), `${what} ${k}: ${says}`)
      if (/enough for that/.test(says) && !/not enough/.test(says)) { const { mix } = fill(f, have); for (const [k, r] of needs) assert((mix[k]?.has ?? 0) >= r.need - 1e-6, `${what} ${k}: ${says}`) }
      assert.doesNotMatch(says, /undefined|\d|, ,| {2}| a (?:[^ ]+ of )?(?:sticks|vines)\b/, says)
    }
  }
})
