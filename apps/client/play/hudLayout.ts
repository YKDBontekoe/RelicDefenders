export const aspects = ['16:9', '21:9', 'Native'] as const;
export type HudAspect = (typeof aspects)[number];
export const defaultHud = {
  hud: 1,
  hudAspect: '16:9' as HudAspect,
  safeX: 0,
  safeY: 0,
  minimapLeft: false,
};

/** CSS pixel bounds, independent of GPU render scale, device pixels and world projection.
 * The safe margins act on the selected frame, so widening a monitor never shifts its centre. */
export function hudFrame(w: number, h: number, prefs: typeof defaultHud) {
  const aspect = prefs.hudAspect === 'Native' ? Infinity : prefs.hudAspect === '21:9' ? 21 / 9 : 16 / 9;
  const width = Math.min(w, h * aspect) * (1 - 0.02 * prefs.safeX);
  const height = h * (1 - 0.02 * prefs.safeY);
  const x = (w - width) / 2,
    y = (h - height) / 2;
  return { width, height, x, y };
}
