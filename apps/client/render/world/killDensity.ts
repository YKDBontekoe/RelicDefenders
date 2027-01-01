export const firstKill = 56;
const spread = 255 - firstKill;

/** The server records one count per cell, in +Z rows of sixteen increasing X coordinates.
 * Leave a gap between empty cells and a single kill. A square-root scale keeps the
 * less travelled lanes legible next to choke points. The report retains exact counts. */
export function killDensity(kills?: readonly number[]) {
  if (kills?.length !== 256) return { peak: 0, levels: undefined };
  const peak = Math.max(...kills);
  if (!peak) return { peak: 0, levels: undefined };
  const range = Math.max(1, peak - 1);
  const levels = Uint8Array.from(kills, (n) =>
    n > 0 ? firstKill + Math.round(spread * Math.sqrt((n - 1) / range)) : 0,
  );
  return { peak, levels };
}

// Report and terrain use the same cool-to-hot legend. The lowest swatch
// stands apart from the cyan Heartstone and the red carpet in Crown Hall.
export const densityColors = ['#786bff', '#be5dfa', '#fe628e', '#ffad61', '#fff798'];
