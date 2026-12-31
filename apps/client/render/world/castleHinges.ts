import { parts } from '../../../../packages/content/frontier/rules';
import { opening } from '../../../../packages/content/frontier/passages';
import { type M, type Sculpt, PI, Mat, multiply, pivot, sides, clamp } from '../core/sculpt';

export type HingeTurn = { from: number; to: number; at: number };

/** A settled pose has no animation on admission. Reversals start at the current angle. */
export function hingeChange(last: HingeTurn | undefined, open: boolean, now: number): HingeTurn {
  const to = Number(open);
  if (last?.to === to) return last;
  return { from: last ? hingeOpening(last, now) : to, to, at: now };
}
export function hingeOpening(turn: HingeTurn, now: number, still = false) {
  if (still || turn.from === turn.to) return turn.to;
  const t = clamp((now - turn.at) / (0.68 * Math.abs(turn.to - turn.from)));
  return turn.from + (turn.to - turn.from) * t * t * (3 - 2 * t);
}

const { span, lintel, depth } = opening(parts.gatehouse.w, parts.gatehouse.h);
const jamb = span / 2 + depth / 2;

/** Both doors swing into the recesses. Fully open leaves sit flush with the inner piers. */
export function gatePose(root: M, fraction: number) {
  const turn = (fraction * PI) / 2;
  return [root, multiply(root, pivot([-jamb, 0, 0], turn)), multiply(root, pivot([jamb, 0, 0], -turn))];
}

export function gateLeaves(s: Sculpt) {
  const iron = 0x424459,
    brass = 0xedb751;
  for (const dir of sides)
    s.bind(dir < 0 ? 1 : 2, () => {
      const x = (dir * jamb) / 2;
      // Recessed oak closes the daylight between the bevels, including at the
      // threshold. Each backing board swings with its own leaf.
      s.box(
        [x, lintel / 2, 0],
        [jamb, lintel, s.detail ? 0.118 : 0.154],
        s.detail ? 0x54382a : 0xb06d3e,
        Mat.Wood,
      );
      if (s.detail) {
        const count = 6;
        const w = jamb / count;
        for (let i = 0; i < count; i++) {
          s.box(
            [dir * (i + 0.5) * w, lintel / 2, 0],
            [w - 0.007, lintel - 0.024, 0.154],
            i % 2 ? 0xa66637 : 0xb06d3e,
            Mat.Wood,
            0.015,
          );
        }
      }
      s.box([dir * 0.058, lintel / 2, 0], [0.103, lintel - 0.028, 0.201], iron, Mat.Metal, 0.011);
      for (const y of [0.41, lintel / 2, lintel - 0.41]) {
        s.box([x, y, 0], [jamb - 0.008, 0.149, 0.217], iron, Mat.Metal, 0.013);
        s.cylinder([dir * jamb, y, 0], 0.112, 0.39, brass, Mat.Brass, 8);
        if (s.detail)
          for (const dx of [0.16, 0.81, 1.42]) {
            s.box([dir * dx, y, 0], [0.073, 0.073, 0.248], brass, Mat.Brass, 0.008);
          }
      }
      for (const face of sides) {
        s.rod(
          [dir * 0.14, 0.41, face * 0.08],
          [dir * 1.49, lintel - 0.41, face * 0.08],
          0.041,
          iron,
          Mat.Metal,
          0.041,
          5,
        );
      }
    });
}
