import { chromium, type BrowserServer, type Page } from 'playwright-core'
import type { View } from '../shared/state.ts'

declare const window: { see?: (v: View) => string }

const FRESH = 700 // about two days
/** How long each part may take, in ms. A browser can hang without an error, and then he would never think again. */
export type Limits = { open: number; first: number; look: number; close: number } // first: a new browser has to make all the land around him before its first picture
const LIMITS: Limits = { open: 120_000, first: 180_000, look: 60_000, close: 5000 }
export type Hidden = { page: Pick<Page, 'evaluate'>; close(): Promise<unknown>; kill(): Promise<unknown> }

function within<T>(ms: number, what: string, p: Promise<T>): Promise<T> {
  let t: NodeJS.Timeout
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`The hidden browser did not answer in ${Math.round(ms / 1000)} seconds: ${what}`)), ms) })]).finally(() => clearTimeout(t))
}

/** What the browser gets of our settings. Not the key, and nothing else that is secret: it draws words that came from outside. */
export const envOf = (env: NodeJS.ProcessEnv) => Object.fromEntries(Object.entries(env).filter(([k]) => /^(PATH|HOME|USER|LOGNAME|TMPDIR|TZ|LANG|LC_\w+|DISPLAY|FONTCONFIG_\w+|XDG_\w+)$/.test(k))) as Record<string, string>

/** Starts the browser. started: is told of it at once, so that it can be ended also when the page never comes. */
async function start(url: string, started: (b: Omit<Hidden, 'page'>) => void): Promise<Hidden> {
  const path = process.env.CHROMIUM_PATH
  const server: BrowserServer = await chromium.launchServer({
    ...(path ? { executablePath: path } : { channel: 'chrome' }),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
    host: '127.0.0.1',
    env: envOf(process.env),
    chromiumSandbox: process.env.CHROMIUM_SANDBOX !== 'off',
  })
  const ends = { close: () => server.close(), kill: () => server.kill() }
  started(ends)
  const browser = await chromium.connect(server.wsEndpoint()), page = await browser.newPage({ viewport: { width: 560, height: 420 } })
  page.on('pageerror', e => console.error('eyes:', e.message))
  await page.goto(`${url}/?eyes`)
  await page.waitForFunction(() => !!window.see, undefined, { timeout: 90_000 })
  return { ...ends, page }
}

/** Draws what the raccoon sees, in a hidden browser without a GPU. */
export class Eyes {
  #url: string | (() => string)
  #limits: Limits
  #start: typeof start
  #open: Omit<Hidden, 'page'> | undefined
  #page: Hidden['page'] | undefined
  #looks = 0
  #drew = false // has this browser drawn a picture?
  last: Buffer | undefined

  /** url: a function when the port is known only later. */
  constructor(url: string | (() => string), limits = LIMITS, how = start) { this.#url = url; this.#limits = limits; this.#start = how }

  async #ready(): Promise<Hidden['page']> {
    if (this.#page) return this.#page
    let late = false // a browser that starts after all, when nobody waits for it any more
    try {
      const b = await within(this.#limits.open, 'the start', this.#start(typeof this.#url === 'string' ? this.#url : this.#url(), b => { if (late) void b.kill().catch(() => {}); else this.#open = b }))
      this.#open = b
      return (this.#page = b.page)
    } catch (e) { late = true; throw e }
  }

  async see(view: View): Promise<Buffer> {
    try {
      if (++this.#looks % FRESH === 0) await this.close() // a page that stays open for months only gets larger
      const page = await this.#ready()
      const data = await within(this.#drew ? this.#limits.look : this.#limits.first, 'a picture', page.evaluate(v => window.see!(v), view))
      this.#drew = true
      return (this.last = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'))
    } catch (e) {
      await this.close() // the next look starts with a new browser
      throw e
    }
  }

  async close() {
    const b = this.#open
    this.#open = this.#page = undefined; this.#drew = false
    if (b) await within(this.#limits.close, 'the end', b.close()).catch(() => within(this.#limits.close, 'the end', b.kill()).catch(() => {}))
  }
}
