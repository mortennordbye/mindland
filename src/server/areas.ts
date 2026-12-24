import type { AreaFile } from '../shared/ground.ts'

export const MOST = 9
/** The area files in the folder of his world. Only MOST = 9 are in memory. A file is written only after a change, and an empty area has no file. */
export class Areas {
  constructor(dir: string, most?: number) { throw new Error('not built yet') }
  at(x: number, z: number): AreaFile | undefined { throw new Error('not built yet') } // undefined: nothing was ever changed there. Makes no file
  near(x: number, z: number, r: number): AreaFile[] { throw new Error('not built yet') }
  high(x: number, z: number): number { throw new Error('not built yet') } // for land.ts ground(), later
  change(x: number, z: number, r: number, f: (a: AreaFile) => AreaFile): void { throw new Error('not built yet') }
  /** All area files that exist, by name, without reading them. */
  list(): string[] { throw new Error('not built yet') }
  save(): void { throw new Error('not built yet') }
}
