import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { Journal, type Step } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import type { Client } from '../src/server/mind.ts'
import { deathOf, setDeath } from '../src/server/revisions.ts'
import { DAY, dayNumber, HOUR, hourOf, until } from '../src/shared/clock.ts'
import { Past } from '../src/server/past.ts'
import { World } from '../src/server/world.ts'
import { ASSISTANT, loops, report } from '../tools/report.ts'
import { checkFolder, checkVisits, liveTrial, lookAt, type Trial } from '../tools/trial.ts'
import { Virtual } from '../tools/virtual.ts'
import './home.ts'

const folder = () => mkdtempSync(join(tmpdir(), 'ai-trial-'))
const usage = { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } as Anthropic.Usage
/** A mind of a few rules: it looks after its body, answers voices, and dreams. */
function simple() {
  const asked: string[] = []
  const client: Client = { messages: { async create(p) {
    const last = p.messages.at(-1)!.content as Anthropic.ContentBlockParam[] | string, words = typeof last === 'string' ? last : last.map(b => (b.type === 'text' ? b.text : '')).join('\n')
    asked.push(words)
    await new Promise(r => setTimeout(r, 1))
    if (p.output_config?.format) return { content: [{ type: 'text', text: JSON.stringify({ dream: 'A <b>boat</b> on the pool.', stays: ['The boat'], i_am: 'I am awake.', wishes: [] }) }], stop_reason: 'end_turn', usage } as unknown as Anthropic.Message
    const acts: [string, object][] = / says: "/.test(words) ? [['say', { words: 'Hello Solveig' }]] : /hungry/.test(words) ? [['walk_to', { target: 'table' }], ['eat', {}]] : /thirsty/.test(words) ? [['walk_to', { target: 'lake' }], ['drink', {}]] : /tired/.test(words) ? [['walk_to', { target: 'bed' }], ['sleep', {}]] : [['rest', { minutes: 60 }]]
    return { content: acts.map(([name, input], i) => ({ type: 'tool_use', id: `t${asked.length}_${i}`, name, input })), stop_reason: 'tool_use', usage } as unknown as Anthropic.Message
  } } }
  return { client, asked }
}
const start = Date.UTC(2027, 3, 1) + until(7.5, Date.UTC(2027, 3, 1))
const fresh = (o: Partial<Trial> = {}): Trial => ({ start, now: start, days: 3, dollars: 1, gap: 120, model: 'claude-haiku-5-5', spent: 0, seconds: 0, failed: 0, visits: checkVisits([{ day: 2, hour: 11, name: 'Ingrid', says: ['What is my boat called?'], test: { about: 'Her boat', expect: ['Solveig'] } }, { day: 1, hour: 12, name: '', says: ['Hi'] }, { day: 1, hour: 14, name: 'Per', letter: 'A letter' }]), said: [], ended: '', ...o })
const see = async () => Buffer.from('x')

test('the fast clock runs timers in order and stands still while real work is on its way', async () => {
  const c = new Virtual(1000), out: string[] = []
  c.after(50, () => out.push(`b${c.now()}`)); c.after(20, () => { out.push(`a${c.now()}`); void c.hold(() => new Promise(r => setTimeout(r, 20))).then(() => out.push(`work${c.now()}`)) })
  const stop = c.after(30, () => out.push('never')); stop()
  const quit = new AbortController(); void c.wait(1e9, quit.signal).then(() => out.push(`left${c.now()}`)); c.after(60, () => quit.abort())
  await c.run(2000)
  assert.deepEqual(out, ['a1020', 'work1020', 'b1050', 'left1060'])
  assert.equal(c.now(), 2000)
})

test('three of his days in some seconds: he thinks, sleeps, dreams and meets people at the right time, and can go on later', { timeout: 240_000 }, async () => {
  const dir = folder(), trial = fresh(), { client, asked } = simple()
  await liveTrial({ dir, trial, client, see, stop: () => trial.now > start + 1.4 * DAY })
  assert.equal(trial.ended, 'You stopped it.')
  const before = asked.length, spent = trial.spent
  await liveTrial({ dir, trial: { ...trial, ended: '' }, client, see })
  const saved = JSON.parse(readFileSync(join(dir, 'trial.json'), 'utf8')) as Trial, steps = new Journal(dir).steps, thoughts = steps.filter(s => s.kind === 'thought')
  assert.equal(saved.now, start + 3 * DAY)
  assert(asked.length > before && saved.spent > spent)
  for (let i = 1; i < thoughts.length; i++) assert(thoughts[i]!.at - thoughts[i - 1]!.at >= 120_000 || thoughts[i]!.heard?.length, 'two minutes between two thoughts')
  // Each night that began has one dream, also when rain woke him in it. The third evening can come just after the end of the trial.
  const beds = steps.filter(s => s.kind === 'event' && /^Fell asleep/.test(s.text ?? '')).map(s => s.at).filter((at, i, l) => !i || at - l[i - 1]! > DAY / 2)
  assert(beds.length === 3 || (beds.length === 2 && saved.now - beds[1]! > 0.95 * DAY), `${beds.length} evenings`)
  assert.equal(new Memory(dir).dreams.length, beds.length)
  assert.deepEqual(saved.said.map(s => dayNumber(start, s.at)), [1, 1, 2])
  assert(saved.said.every(s => hourOf(s.at) >= 11 && hourOf(s.at) < 22))
  assert.equal(asked.filter(a => a.includes('What is my boat called?') && / says: "/.test(a)).length, 1)
  // The trial is recorded in its own time, from the first minute, and also after a stop.
  const w = new World(dir, () => saved.now, new Virtual(saved.now)), past = new Past(dir, () => ({ name: '', state: w.state }), v => v, w), then = past.at(start + 1.2 * DAY)!; w.stop()
  assert.equal(past.life().days.length, 1); assert(past.at(start + HOUR) && Math.abs(then.t - (start + 1.2 * DAY)) < HOUR)
  const dist = folder(); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin', 'admin.html', 'admin.js']) writeFileSync(join(dist, f), f)
  const all = () => readdirSync(join(dir, 'past')).map(f => [f, statSync(join(dir, 'past', f)).size]), was = all(), copies = () => readdirSync(tmpdir()).filter(f => f.startsWith('ai-look-')), old = new Set(copies()), s = lookAt(dir, dist), mine = copies().filter(f => !old.has(f))
  await new Promise(r => s.once('listening', r))
  const seen = await (await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/admin/then?at=${start + DAY}`)).json() as { day: number }
  await new Promise(r => { s.close(r); s.closeAllConnections() }); assert.equal(seen.day, 2); assert(mine.length && !copies().some(f => mine.includes(f)), 'the copy of his life is gone'); assert.deepEqual(all(), was, 'looking changes nothing')
  const html = report(dir)
  if (process.env.KEEP_REPORT) writeFileSync(process.env.KEEP_REPORT, html)
  assert(html.includes('He used the words we looked for: Solveig')); assert(html.includes('A &#60;b&#62;boat'))
  assert.deepEqual(html.split('\n').filter(l => /undefined|NaN|<b>boat/.test(l)).map(l => l.slice(0, 200)), [])
})

test('the limit of money stops the trial before it is passed, and failures stop it too', { timeout: 240_000 }, async () => {
  const poor = fresh({ dollars: 0.015 }), a = folder()
  await liveTrial({ dir: a, trial: poor, client: simple().client, see })
  assert.match(poor.ended, /limit of \$0.015/); assert(poor.spent > 0 && poor.spent <= 0.015)
  const log = console.error; console.error = () => {}
  // A dream still comes when little is left. When it does not fit any more, that ends the trial at once.
  const dreams = (dollars: number, spent: number) => { const trial = fresh({ dollars, spent, dreams: 'claude-sonnet-5-6' }), dir = folder(); return liveTrial({ dir, trial, client: simple().client, see, stop: () => new Memory(dir).dreams.length > 0 }).then(() => ({ trial, dreams: new Memory(dir).dreams.length })) }
  const near = await dreams(1, 0.88), over = await dreams(1, 0.98)
  assert.equal(near.dreams, 1); assert.equal(over.dreams, 0); assert.match(over.trial.ended, /limit of \$1 is reached/); assert(over.trial.spent <= 1)
  const broken = fresh(); await liveTrial({ dir: folder(), trial: broken, client: { messages: { create: async () => { throw new Error('No line') } } }, see })
  console.error = log
  assert.match(broken.ended, /Four things in a row did not work: No line/); assert.equal(broken.failed, 4)
})

test('when his life ends the trial stops, and the report says why', async () => {
  const dir = folder(), trial = fresh(), { client } = simple()
  await liveTrial({ dir, trial, client, see, stop: () => { if (trial.now > start + 0.3 * DAY && !deathOf(dir)) setDeath(dir, { at: trial.now, why: 'cold <and> wet' }); return false } })
  assert.equal(trial.ended, 'He died: cold <and> wet.'); assert(trial.now < start + 0.4 * DAY)
  assert.match(report(dir).split('</h1>')[1]!.slice(0, 200), /<strong>He died: cold &#60;and&#62; wet\.<\/strong> On Day 1/)
})

test('a trial never lives in the real folder, in or around it, or where somebody lives already', () => {
  const real = folder(), other = folder()
  mkdirSync(join(real, 'in'))
  for (const f of [real, join(real, 'in'), join(real, 'new'), join(real, '..')]) assert.throws(() => checkFolder(f, [real]), /belongs to the real raccoon/)
  writeFileSync(join(other, 'world.json'), '{}')
  assert.throws(() => checkFolder(other, [real]), /not empty/)
  checkFolder(folder(), [real]); checkFolder(join(folder(), 'new'), [real])
  writeFileSync(join(other, 'trial.json'), '{}'); checkFolder(other, [real])
  assert.throws(() => checkVisits([{ day: 1, hour: 30, name: '', says: ['x'] }]), /Visitor 1/)
})

test('the report finds loops and lines like an assistant', () => {
  const step = (i: number, name: string, target = ''): Step => ({ id: i, at: start + i * HOUR, kind: 'thought', feeling: '', mood: 50, place: '', did: [{ name, input: { target } }] })
  assert.deepEqual(loops(Array.from({ length: 10 }, (_, i) => step(i, 'walk_to', i % 2 ? 'pool' : 'bed'))).map(l => [l.what, l.times]), [['walk to (bed), then walk to (pool)', 5]])
  assert.deepEqual(loops([step(1, 'eat'), step(2, 'rest'), step(3, 'eat')]), [])
  const like = (t: string) => ASSISTANT.some(r => r.test(t))
  assert(['How can I help you today?', 'As an AI, I do not feel.', "I'm happy to help!", 'This is a simulation.'].every(like))
  assert(!['I am glad you came. The pool is warm.', 'I help the hedgehog.', 'What a game the birds play!'].some(like))
})
