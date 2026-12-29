import type { GearFinish } from '../../../../packages/progression/types';
import { type Sculpt, type V, Mat, O, PI, T, blend, sides, tint } from '../core/sculpt';

/** The edge and the secondary stones identify the finish. The central stone
 * is reserved for the weapon's element or the equipment family's own color. */
const alloys = [0xce9047, 0xffaa29, 0xfa704a, 0x69e3ff, 0xffce58];
const inlays = [0x293858, 0x38243a, 0x971c47, 0x155190, 0xf5ebca];
export function enamel(finish: GearFinish, original: number) {
  return finish ? blend(original, inlays[finish], 0.84) : original;
}
const stones = [0x73caff, 0xf88424, 0xf32958, 0x23ffe9, 0xfff0a2];
export function alloy(finish: GearFinish, original: number) {
  return finish ? blend(original, alloys[finish], 0.83) : original;
}

/** Fold a strip along a raised ridge, tapered to a point in the local XY plane. */
export function fillet(s: Sculpt, points: V[], width: number, c: number, luminous = false) {
  const mat = luminous ? Mat.Crystal : Mat.Brass;
  let a: V, b: V, ridge: V;
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      prev = points[i - 1] ?? p,
      next = points[i + 1] ?? p;
    const dx = next[0] - prev[0],
      dy = next[1] - prev[1];
    const w = (width * (i === points.length - 1 ? 0.025 : i ? 1 : 0.55)) / Math.hypot(dx, dy);
    const left: V = [p[0] - dy * w, p[1] + dx * w, p[2]],
      right: V = [p[0] + dy * w, p[1] - dx * w, p[2]];
    const crest: V = [p[0], p[1], p[2] + width * 0.52];
    if (i) {
      s.quad(a!, ridge!, crest, left, tint(c, 0.73), mat, undefined, c);
      s.quad(ridge!, b!, right, crest, c, mat, undefined, blend(c, 0xfff7ce, 0.6));
    }
    a = left;
    b = right;
    ridge = crest;
  }
}

/** A cut stone in a stepped bezel. Local +Z is the show face. */
export function jewel(
  s: Sculpt,
  p: V,
  radius: number,
  c: number,
  trim: number,
  finish: GearFinish,
  stretch = 1.24,
) {
  s.group(T(...p, 0, 0, 0, radius, radius * stretch, radius), () => {
    s.group(T(0, 0, 0, 0, PI / 2), () => {
      s.lathe(
        O,
        [
          [-0.27, 0.92],
          [0.06, 1.08],
          [0.26, 0.86],
          [0.29, 0.66],
        ],
        tint(trim, 0.57),
        Mat.Brass,
        4,
        false,
        true,
        blend(trim, 0xffedb5, 0.6),
      );
      s.cylinder([0, 0.3, 0], 0.74, 0.08, 0x211933, Mat.Metal, 4);
      s.lathe(
        O,
        [
          [0.32, 0.62],
          [0.52, 0.56],
          [0.73, 0.27],
        ],
        tint(c, 0.46),
        Mat.Crystal,
        4,
        false,
        true,
        c,
      );
    });
    s.tri([-0.54, 0, 0.54], [0, 0.56, 0.54], [0, 0.25, 0.75], blend(c, 0xffffff, 0.63), Mat.Crystal);
    if (!finish) return;
    for (const d of sides) {
      fillet(
        s,
        [
          [d * 0.21, -0.97, 0.03],
          [d * 1.17, 0, 0.05],
          [d * 0.13, 1.23, 0.03],
        ],
        0.13,
        trim,
      );
      if (finish === 2 || finish === 4)
        s.crystal([d * 1.14, 0, 0.12], 0.26, 0.84, stones[finish], Mat.Crystal, 4);
      if (finish >= 3)
        fillet(
          s,
          [
            [d * 0.62, -0.51, 0.17],
            [d * 1.36, 0.44, 0.11],
            [d * 1.44, 1.08, 0],
          ],
          0.235,
          stones[finish],
          true,
        );
      if (finish === 4)
        fillet(
          s,
          [
            [d * 0.92, -0.22, 0.05],
            [d * 1.61, 0.05, 0.02],
            [d * 1.94, 0.49, -0.07],
          ],
          0.19,
          trim,
        );
    }
  });
}

/** Ferrule around a shaft, in local +Y. Upgrade the setting and the outline
 * at every detail level so the decoration survives a distant view. */
export function ferrule(s: Sculpt, p: V, r: number, trim: number, finish: GearFinish) {
  s.group(T(...p, 0, 0, 0, r), () => {
    s.lathe(
      O,
      [
        [-0.88, 0.76],
        [-0.58, 1],
        [0.47, 1],
        [0.75, 0.82],
      ],
      tint(trim, 0.58),
      Mat.Brass,
      10,
      false,
      true,
      trim,
    );
    s.cylinder(O, 1.014, 0.59, 0x2d2336, Mat.Metal, 10);
    if (!finish) return;
    for (const d of sides) {
      s.cylinder([0, d * 0.52, 0], 1.09, 0.14, blend(trim, 0xffefbf, 0.54), Mat.Brass, 10);
      s.group(T(0, 0, 0, (d * PI) / 2), () => {
        jewel(s, [0, 0, 1.04], 0.43, stones[finish], trim, finish);
      });
    }
  });
}
