/** Keep the lens, raycasts and labels in CSS pixels. Only the backing targets
 * use this multiplier. The largest attachment is multisampled HDR + depth. */
export function surfaceScale(
  width: number,
  height: number,
  requested: number,
  pixelRatio: number,
  touch: boolean,
  portrait: boolean,
  reduced: boolean,
  multisample: boolean,
): number {
  const pixels = Math.max(1, width * height);
  // Avoid allocating full 3x phone screens or doubling an already 4K monitor.
  // Leave explicit resolution choices alone below the allocation ceiling.
  const ceiling = touch ? (multisample ? 2_100_000 : 4_200_000) : multisample ? 8_300_000 : 12_500_000;
  let scale = Math.max(0.5, Math.min(2, requested));
  if (scale === 1 && !reduced) {
    const target = touch ? 1_440_000 : 2_420_000;
    const density = Math.min(touch ? 2 : 1.6, Math.max(pixelRatio, portrait ? 1.6 : 1));
    scale = Math.max(1, Math.min(density, Math.sqrt(target / pixels)));
  }
  // Apply the same bound to both axes, including very wide multi-monitor views.
  return Math.min(scale, Math.sqrt(ceiling / pixels), 8192 / Math.max(1, width, height));
}
