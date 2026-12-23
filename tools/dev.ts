/** just dev   Builds the page and starts the garden on a free port, without his mind. After a change in the code it does this again.
 *  node tools/dev.ts url    prints the address of the garden that runs
 *  node tools/dev.ts admin  prints the address of its admin page, which is another one
 *  node tools/dev.ts stop   ends it. His world is saved first */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { watch } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { join } from 'node:path'
import { isHere, running } from '../src/server/running.ts'

const root = join(import.meta.dirname, '..'), dir = process.env.DATA_DIR ?? join(root, 'data'), what = process.argv[2], now = await running(dir)
const show = (url: string) => { if (process.env.OPENER) spawn(process.env.OPENER, [url], { stdio: 'inherit' }) }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

if (what === 'url' || what === 'admin') {
  // A garden from before the admin page had its own address has it at the address of the window.
  if (now?.url) console.log(what === 'url' ? now.url : `${now.admin ?? now.url}/?admin`); else { console.error('The garden does not run. Start it: just dev'); process.exitCode = 1 }
} else if (what === 'stop') {
  if (now && !isHere(now)) { console.error('The world of this folder runs in another container or on another computer. Stop it there. Nothing was ended here.'); process.exit(1) }
  if (now) { process.kill(now.pid, 'SIGTERM'); for (let i = 0; i < 50 && await running(dir); i++) await sleep(100) }
  console.log(now ? 'The garden is closed.' : 'The garden does not run.')
} else if (now) {
  console.log(now.url ? `It runs already: ${now.url}\nTo end it: just stop` : 'It starts already. Wait a moment, and then: just web')
  if (now.url) show(now.url)
} else {
  const probes = [createServer(), createServer()].map(p => p.listen(0, '127.0.0.1'))
  await Promise.all(probes.map(p => new Promise(r => p.once('listening', r))))
  const [free, other] = probes.map(p => String((p.address() as AddressInfo).port)), port = process.env.PORT ?? free, adminPort = process.env.ADMIN_PORT ?? other // they stay the same until this program ends
  await Promise.all(probes.map(p => new Promise(r => p.close(r))))
  let garden: ChildProcess | undefined, soon: NodeJS.Timeout | undefined, opened = false, busy = Promise.resolve()

  const start = async () => {
    if (spawnSync('npm', ['run', '--silent', 'build'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] }).status) return console.log('The build failed. The next change tries again.')
    const old = garden
    garden = undefined
    if (old && old.exitCode === null) { const gone = new Promise(r => old.once('exit', r)); old.kill(); await gone }
    const g = garden = spawn(process.execPath, ['--env-file-if-exists=.env', 'src/server/index.ts'], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, PORT: port, ADMIN_PORT: adminPort, HOST: '127.0.0.1', ADMIN_IN_WINDOW: 'on', MIND: 'off' } }) // work on the code never costs money
    g.once('exit', code => { if (garden !== g) return; if (code === 0) process.exit(0); console.log('The garden stopped with a fault. The next change starts it again.') })
    for (let i = 0; i < 50 && g.exitCode === null; i++) {
      const r = await running(dir)
      if (r?.pid !== g.pid || !r?.url) { await sleep(100); continue }
      console.log(`\n  The garden:  ${r.url}\n  Admin:       ${r.admin}/?admin\n`)
      if (!opened) show(r.url)
      opened = true
      break
    }
  }
  const again = () => { clearTimeout(soon); soon = setTimeout(() => { console.log('The code changed.'); busy = busy.then(start) }, 200) }
  for (const d of ['src', 'assets']) watch(join(root, d), { recursive: true }, again)
  for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { if (garden?.exitCode === null) garden.kill(); else process.exit(0) }) // the garden saves him, and then this ends too
  busy = start()
}
