/** The acts of the guardian angel, in the world that runs: he is healed, he is woken, his night goes fast, or he comes back from death. What becomes of him is in angel.ts. */
import { grows } from '../shared/grow.ts'
import type { Pt } from '../shared/land.ts'
import { walkable } from '../shared/made.ts'
import { sensed } from '../shared/senses.ts'
import { feelingOf } from '../shared/state.ts'
import type { Angel } from './admin.ts'
import { canHeal, comeBack, isGift, type Gift, type Where } from './angel.ts'
import type { Journal } from './journal.ts'
import { unsaved } from './keep.ts'
import type { Memory } from './memory.ts'
import { endDeath, Halfway, keep, type Safe } from './revisions.ts'
import { inDanger, type ShortNight } from './short-night.ts'
import type { World } from './world.ts'

const SAYS: Record<Gift, string> = { food: 'a full belly', water: 'water', sleep: 'rest', toilet: 'relief', warm: 'warmth', clean: 'clean fur', health: 'health', calm: 'calm', fun: 'joy', company: 'company', purpose: 'purpose', all: 'all that he needs' }

/** begins: his mind goes on, or begins. stop: ends the program, because his files are half changed and the next start must put them right. */
type Parts = { dir: string; world: World; memory: Memory; journal: Journal; night?: Pick<ShortNight, 'begin' | 'end' | 'wanted' | 'evening'>; safe: Pick<Safe, 'second'>; begins: () => void; stop: (e: unknown) => void }

/** Where he opens his eyes: beside the bed that he died in, else on the spot where he died, or the nearest free one. */
export function whereHeWakes(world: World): Where {
  const s = world.state, a = s.activity, on = a.kind === 'sleep' && a.on, bed = on ? s.built.find(b => b.id === on) : undefined, land = walkable(s.built)
  const scents = [...sensed(s, s.died?.at ?? world.now())].sort((a, b) => b.strong - a.strong).filter(h => h.strong >= 0.5).slice(0, 3).map(h => h.sense.key)
  const free = ([x, z]: Pt): Pt => {
    for (let r = 0; r < 14; r += 0.4) for (let i = 0; i < (r ? 9 : 1); i++) { const p: Pt = [x + Math.sin(i * 0.7) * r, z + Math.cos(i * 0.7) * r]; if (!land.blocked(...p)) return p }
    return [x, z]
  }
  return { at: free(bed ? world.making.stand(bed) : [s.x, s.z]), scents, ...(bed && { bed: bed.what }) }
}

export function guardian(o: Parts): Angel {
  const { dir, world, memory, journal } = o
  const note = (text: string) => { const s = world.state; journal.write({ at: world.now(), kind: 'event', feeling: feelingOf(s, world.now()).word, mood: Math.round(s.mood.level), place: '', text }) } // only the page behind the scenes reads it
  /** All that waits for the disk is written first. */
  const written = () => { world.save(); const why = unsaved(); if (why) throw new Error(`His files cannot be written now (${why}). Nothing was changed.`) }
  return {
    heal() {
      if (world.state.died || !canHeal(world.state)) throw new Error(world.state.died ? 'He is dead.' : 'His life is not in danger.')
      written()
      keep(dir, 'by-hand')
      world.heal()
      o.safe.second()
      note('Was healed by the guardian angel. He does not know it')
    },
    give(what) {
      if (!isGift(what)) throw new Error('He has no such need.')
      world.give(what)
      note(`The guardian angel gave him ${SAYS[what]}. He does not know it`)
    },
    wake() {
      const a = world.state.activity
      world.wake(a.kind === 'sleep' && memory.dreamed === a.start)
      o.night?.end()
      note('Was woken by the guardian angel. He does not know why he woke')
    },
    fast() {
      const danger = () => { if (inDanger(world.state)) throw new Error('His life is in danger, so the night cannot go fast.') }
      if (grows('evening') && !world.state.died) danger() // he can be awake then, and that is not the reason
      world.canBe('the night cannot go fast', !o.night?.evening)
      danger()
      if (!o.night || o.night.wanted) return
      written()
      keep(dir, 'short-night') // the way back to this evening. Without it the night stays as it is
      o.safe.second()
      note('The guardian angel made the night go fast. He does not know it')
      o.night.begin()
    },
    evening: () => o.night?.evening,
    normal() {
      if (!o.night?.wanted) return // it ended by itself just now
      o.night.end()
      note('The guardian angel gave the night its normal speed again. He does not know it')
    },
    back() {
      const died = world.state.died
      if (!died) throw new Error('He is not dead.')
      written()
      const where = whereHeWakes(world), now = world.now()
      try { endDeath(dir, files => comeBack(files, now, where)) } catch (e) { if (e instanceof Halfway) o.stop(e); throw e }
      memory.again()
      world.again()
      o.safe.second()
      note(`Came back from death. The guardian angel did it. He had died of ${died.why}, and he does not know it`)
      o.begins()
    },
  }
}
