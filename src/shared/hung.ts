/** What hangs under the roof of a shelter. Only with "hangs". */
import type { Built } from './made.ts'

/** A shelter whose cover is done has room under it: so many kilos hang from its sticks. 0 for all else. */
export const UNDER_ROOF = 3 // kg
export function hangsUnder(_b: Built, _built: readonly Built[]): number { return 0 }
/** The one reason why this thing holds nothing that hangs. The same thing in the same state gives the same sentence. */
export function whyNot(_b: Built | undefined, _built: readonly Built[]): string { return '' }
/** Where each bunch hangs under this shelter, for the window. At most 8 spots. */
export function hooks(_b: Built, _built: readonly Built[]): { x: number; y: number; z: number }[] { return [] }
