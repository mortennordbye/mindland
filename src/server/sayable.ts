import { plainOf, STUFF } from '../shared/craft.ts'

export const ID = /~[1-9a-z][0-9a-z]*/g
/** No id may reach him or a window, also when some old text puts a key where a word belongs. */
export const sayable = (text: string): string => (text.includes('~') ? text.replace(ID, id => (STUFF[id] ? plainOf(id) : id)) : text)
