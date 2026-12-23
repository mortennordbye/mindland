/** Is this key for a field in which one writes? A slider is no such field: it only needs the arrow keys. */
export function typing(e: Event): boolean {
  const at = e.composedPath()[0] as Partial<HTMLInputElement> | undefined
  return at?.tagName === 'TEXTAREA' || (at?.tagName === 'INPUT' && at.type !== 'range')
}
/** Does this key move a slider? */
export const slides = (e: KeyboardEvent): boolean => (e.composedPath()[0] as Partial<HTMLInputElement> | undefined)?.type === 'range' && e.code.startsWith('Arrow')
