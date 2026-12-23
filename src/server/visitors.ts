import type { IncomingMessage } from 'node:http'
import { BlockList, isIP } from 'node:net'

const plain = (address: string) => address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '')
const kind = (address: string) => (isIP(address) === 6 ? 'ipv6' : 'ipv4')
/** One home has one IPv4 address, and a whole block of IPv6 addresses: 56 bits at the start are the same for all of them. */
function home(address: string): string {
  if (isIP(address) !== 6) return address
  const [a = '', b] = address.toLowerCase().split('::'), left = a ? a.split(':') : [], right = b ? b.split(':') : []
  const all = b === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return `${all.slice(0, 4).map((g, i) => (i < 3 ? parseInt(g, 16) : parseInt(g, 16) & 0xff00).toString(16)).join(':')}::`
}

/** proxy: is this the address of a proxy that we trust? */
export type WhoIs = ((req: IncomingMessage) => string) & { proxy?: (address: string) => boolean }
/**
 * Tells who asks. trusted: the proxies in front of the world, as addresses or blocks (10.42.0.0/16), with commas between them.
 * Only from them the header X-Forwarded-For counts, because anybody can write it.
 */
export function whoAsks(trusted = ''): WhoIs {
  const list = new BlockList()
  for (const t of trusted.split(',').map(t => t.trim()).filter(Boolean)) {
    const [address = '', bits] = t.split('/')
    if (!isIP(address) || (bits !== undefined && !/^\d{1,3}$/.test(bits))) throw new Error(`TRUSTED_PROXY has something that is no address: "${t}"`)
    if (bits === undefined) list.addAddress(address, kind(address)); else list.addSubnet(address, Number(bits), kind(address))
  }
  const ours = (a: string) => !!isIP(a) && list.check(a, kind(a))
  let told = false
  return Object.assign((req: IncomingMessage) => {
    let at = plain(req.socket.remoteAddress ?? '')
    const said = [req.headers['x-forwarded-for'] ?? []].flat().join(',').split(',').map(a => plain(a.trim())).filter(Boolean)
    if (said.length && !ours(at) && !told) { told = true; console.log(`A proxy at ${at} brings visitors. All of them count as one until TRUSTED_PROXY has its address.`) }
    while (said.length && ours(at)) { const next = said.pop()!; if (!isIP(next)) break; at = next } // from the last proxy back to the first one that is not ours
    return home(at)
  }, { proxy: (a: string) => ours(plain(a)) })
}

const TEN = 10 * 60_000, DAY = 86_400_000
export type Most = { gap: number; ten: number; day: number; all: number }
/** How often somebody may do a thing: one address with a gap, in ten minutes and in a day, and all together in a day. Only what was taken counts, so the list stays short. */
export class Turns {
  #most: Most
  #now: () => number
  #taken: { at: number; who: string }[] = []
  constructor(most: Most, now: () => number = () => performance.now()) { this.#most = most; this.#now = now } // no clock that can jump
  /** How long this address must wait, in ms. 0: it may. */
  wait(who: string): number {
    const now = this.#now(), m = this.#most
    this.#taken = this.#taken.filter(t => now - t.at < DAY)
    const own = this.#taken.filter(t => t.who === who), after = (list: { at: number }[], n: number, ms: number) => (list.length < n ? 0 : list.at(-n)!.at + ms - now)
    return Math.max(0, after(own, 1, m.gap), after(own, m.ten, TEN), after(own, m.day, DAY), after(this.#taken, m.all, DAY))
  }
  took(who: string) { this.#taken.push({ at: this.#now(), who }) }
}
