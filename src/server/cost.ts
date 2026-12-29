import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { APIConnectionError } from '@anthropic-ai/sdk'
import type Anthropic from '@anthropic-ai/sdk'
import { save } from './keep.ts'
import type { Client } from './mind.ts'

/** Dollars for each million tokens: input, output, cache read. Haiku costs more above 100,000 tokens, which this app never sends. */
const PRICES: Record<string, [number, number, number]> = {
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
  'claude-sonnet-5-6': [2, 10, 0.1],
  'claude-opus-5-6': [4, 20, 0.2],
}
const oslo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Oslo' })
/** The day that money is counted for. */
export const dayIn = (now: number): string => oslo.format(now)

export const hasPrice = (model: string) => model in PRICES
export function priceOf(model: string, u: Anthropic.Usage): number {
  const p = PRICES[model]
  if (!p) throw new Error(`No price for the model "${model}"`)
  const hour = u.cache_creation?.ephemeral_1h_input_tokens ?? 0, five = (u.cache_creation_input_tokens ?? 0) - hour
  return (u.input_tokens * p[0] + five * p[0] * 1.25 + hour * p[0] * 2 + (u.cache_read_input_tokens ?? 0) * p[2] + u.output_tokens * p[1]) / 1e6
}

/** The line was never open, so nothing was sent. */
const NEVER = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'])
const sent = (e: unknown) => { for (let c: unknown = e; c instanceof Error; c = c.cause) if (NEVER.has((c as NodeJS.ErrnoException).code ?? '') || (c instanceof AggregateError && c.errors.some(o => NEVER.has(o?.code)))) return false; return true }
/** A request that got no answer in time, or whose line broke, can cost money all the same, and nobody says how much. So it counts as all that was sent, and an answer of the usual length. */
export const ANSWER = 2000, PICTURE = 400 // tokens
/** About how many tokens a request sends. */
export function sizeOf(body: Parameters<Client['messages']['create']>[0]): number {
  let pictures = 0
  const text = JSON.stringify([body.system, body.tools, body.messages], (_, v) => (v?.type === 'image' ? (pictures++, 0) : v))
  return Math.ceil(text.length / 4) + pictures * PICTURE
}
/** The most that this request can cost: nothing of it in the cache, and the longest answer. */
export const worst = (body: Parameters<Client['messages']['create']>[0]) => priceOf(body.model, { input_tokens: sizeOf(body) * 1.3, output_tokens: body.max_tokens } as Anthropic.Usage)
/** An answer of the usual length is for one with little thinking. Only his thoughts of the day keep a cache: with "sense" they think a little more, and that is about twice as long. For all others with more thinking nobody knows, so each counts as the longest one. */
const answerOf = ({ output_config, max_tokens, cache_control }: Parameters<Client['messages']['create']>[0]) => { const how = output_config?.effort ?? 'low'; return how === 'low' ? ANSWER : how === 'medium' && cache_control ? 2 * ANSWER : max_tokens }
type Sent = Parameters<Client['messages']['create']>[0]
function guess(body: Sent): number {
  const all = sizeOf(body), keep = body.cache_control // what goes into the cache costs more
  return priceOf(body.model, { input_tokens: keep ? 0 : all, cache_creation_input_tokens: keep ? all : 0, cache_creation: { ephemeral_1h_input_tokens: keep?.ttl === '1h' ? all : 0 }, output_tokens: answerOf(body) } as Anthropic.Usage)
}
/** lost: the program ends now, so each request that is still on its way counts as one whose line broke. */
export function counted(client: Client, purse: Pick<Purse, 'pay'>): Client & { lost(): void } {
  const open = new Set<Sent>()
  return {
    messages: { async create(body) {
      open.add(body)
      try { return await client.messages.create(body) } catch (e) {
        if (open.has(body) && e instanceof APIConnectionError && sent(e)) purse.pay(guess(body))
        throw e
      } finally { open.delete(body) }
    } },
    lost() { for (const body of open) purse.pay(guess(body)); open.clear() },
  }
}

/** Counts what each day costs. The count survives a restart, so a restart cannot reset the limit. */
export class Purse {
  limit: number
  #file: string
  #day: string
  #spent: number
  readonly now: () => number // the time of the money, which is the real one. His own can be ahead of it

  constructor(dir: string, limit: number, now: () => number = Date.now) {
    if (!(limit > 0)) throw new Error('DAILY_LIMIT_USD must be more than 0')
    this.limit = limit
    this.now = now
    this.#file = join(dir, 'cost.json')
    try {
      const f = JSON.parse(readFileSync(this.#file, 'utf8')) as { day: string; spent: number }
      if (typeof f.day !== 'string' || !(f.spent >= 0)) throw new SyntaxError()
      this.#day = f.day; this.#spent = f.spent
    } catch (e) {
      const none = (e as NodeJS.ErrnoException).code === 'ENOENT'
      if (!none && !(e instanceof SyntaxError)) throw e
      this.#day = oslo.format(now()); this.#spent = none ? 0 : limit // nobody knows what a broken file had, so nothing more today
    }
  }

  get today() {
    const day = oslo.format(this.now())
    if (day !== this.#day) { this.#day = day; this.#spent = 0 }
    return this.#spent
  }
  get empty() { return this.today >= this.limit }

  pay(usd: number) {
    this.#spent = this.today + usd
    save(this.#file, { day: this.#day, spent: this.#spent })
  }
}

/** How an answer ended, for the log only. When Claude refused, its kind of reason and its own words for it stand there too: without them nobody knows what to change. */
export function endOf(m: Pick<Anthropic.Message, 'stop_reason'> & Partial<Pick<Anthropic.Message, 'stop_details'>>): string {
  const why = [m.stop_details?.category, m.stop_details?.explanation].filter(Boolean).join(': ').replace(/\s+/g, ' ')
  return `${m.stop_reason}${why && ` (${why.slice(0, 400)})`}`
}
