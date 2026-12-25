/** How the program ends when something stops it. What he thinks just then is not cut: the end waits for the answer, but not for long. */
import { setTimeout as sleep } from 'node:timers/promises'
import type { World } from './world.ts'

/** So long the end waits for an answer. Together with the hidden browser, which can take 10 seconds, it stays well under the 60 seconds after which Kubernetes kills the program. */
export const PATIENCE = 35_000
type Parts = {
  world: Pick<World, 'save'>
  mind: () => { ends(): Promise<void> } | undefined
  eyes: { close(): Promise<unknown> }
  lost?: () => void // counts the price of the requests that nobody waits for any more
  exit: () => void
  patience?: number
}

/** What to do at each signal. The second one does not wait: who asks twice wants it now. */
export function ending({ world, mind, eyes, lost, exit, patience = PATIENCE }: Parts): () => void {
  let asked = false, over = false
  const end = () => { if (over) return; over = true; try { lost?.(); world.save() } finally { exit() } } // all at one time, so no answer can come in between and be paid twice
  return () => {
    if (asked) return end()
    asked = true
    world.save()
    void Promise.race([mind()?.ends(), sleep(patience)]).then(() => eyes.close()).catch((e: unknown) => console.error('The end was not clean:', e)).finally(end)
  }
}
