/** Keep Ready available for cashing out even if it was moved onto a field shortcut. */
export function fieldButtons(ready: number) {
  return { next: ready === 14 ? 15 : 14, modifier: ready === 6 ? 7 : 6 };
}

/** Only the owner between waves can use the trigger as a modifier. Cycling
 * the actions at a gate or the core must never start the next wave by itself. */
export function fieldShortcut(i: number, held: readonly boolean[], interval: boolean, ready: number) {
  const { next, modifier } = fieldButtons(ready);
  if (interval && i === modifier) return 'modifier';
  if (i === next) return interval && held[modifier] ? 'advance' : 'next';
}
