/**
 * How often the window draws, and with how many pixels.
 * On a fast screen (120 pictures a second) it draws each second one: a steady 60 looks smoother than a change between 60 and 120, and costs half.
 * When many pictures come late, there are fewer pixels. One slow moment, for example new land, changes nothing.
 */
const SHORTEST = 9.5, WINDOW = 2000, LEAST = 0.7 // ms from one picture to the next, ms that it looks at before it changes something, and the fewest pixels for each dot of the page
export class Pace {
  sharp: number
  /** The number of pixels is new since the last picture. */
  changed = false
  #best: number
  #last = 0
  #from = 0
  #gaps: number[] = []
  #before: { sharp: number; gap: number } | null = null // what it was before there were fewer pixels
  #stays = false
  constructor(most: number) { this.#best = most; this.sharp = Math.min(most, 1.25) }

  /** beat: the time of this frame of the screen, in ms. False: this one is left out. */
  takes(beat: number): boolean {
    const gap = beat - this.#last
    this.changed = false
    if (gap < SHORTEST && gap >= 0) return false
    this.#last = beat
    if (gap > 250 || gap < 0) { this.#gaps = []; this.#from = beat; return true } // the page was hidden: this says nothing about the speed
    this.#gaps.push(gap)
    if (beat - this.#from < WINDOW) return true
    const list = this.#gaps.sort((a, b) => a - b), late = list.filter(g => g > 22).length / list.length, middle = list.slice(Math.floor(list.length * 0.1), Math.ceil(list.length * 0.9)), mean = middle.reduce((n, g) => n + g, 0) / middle.length, was = this.sharp
    this.#gaps = []; this.#from = beat
    if (late < 0.02) { this.#before = null; this.sharp = Math.max(this.sharp, Math.min(this.#best, this.sharp * 1.1)) }
    else if (late > 0.1 && !this.#stays) {
      this.#before ??= { sharp: this.sharp, gap: mean }
      if (this.sharp > LEAST) { this.#best = Math.max(LEAST, this.sharp * 0.95); this.sharp = Math.max(LEAST, this.sharp * 0.85) } // it was too much: do not go back up to it
      else if (mean > this.#before.gap * 0.95) { this.sharp = this.#best = this.#before.sharp; this.#stays = true } // fewer pixels did not help, for example when a phone saves its battery. So they come back
    }
    this.changed = this.sharp !== was
    return true
  }
}
