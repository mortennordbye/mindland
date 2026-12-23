import type { Fly } from './fly.ts'

const WAYS: [text: string, label: string, code: string][] = [['\u25b2', 'Fly forward', 'KeyW'], ['\u25bc', 'Fly back', 'KeyS'], ['Up', 'Fly up', 'Space'], ['Down', 'Fly down', 'ShiftLeft']]
/** Small buttons to fly on a touch screen: you go as long as you hold one. One finger on the garden turns your head. */
export function touch(at: HTMLElement, fly: Pick<Fly, 'hold'>): void {
  at.append(...WAYS.map(([text, label, code]) => {
    const b = document.createElement('button')
    b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label)
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); fly.hold(code, true) }
    b.onlostpointercapture = b.onpointercancel = () => fly.hold(code, false)
    b.oncontextmenu = e => e.preventDefault() // a long press is not a menu here
    return b
  }))
}
