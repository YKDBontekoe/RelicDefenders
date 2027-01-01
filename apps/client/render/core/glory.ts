import type { Stage } from './pipeline';
import type { Director } from './camera';
import { Mat, O, T, TAU, cos, multiply, sin, sum, type Sculpt, type V } from './sculpt';
import { halo, mote } from '../world/ambient';
import { white } from './indicators';

/** Light around a prestiged hero, one entry per rank. Later ranks keep the last. */
const suns = [
  { color: 0xff8a4a, core: 0xffb27d },
  { color: 0xb9dcff, core: 0xf3f8fd },
  { color: 0xffc247, core: 0xffe7a8 },
  { color: 0xff8f3d, core: 0xffd083 },
  { color: 0xffb648, core: 0xfff3cf },
];
/** A thin ring with tapering rays, lying flat with a radius of one. */
function sunburst(s: Sculpt, count: number) {
  s.ring(O, 0.7, 0.03, white, Mat.Mark, 48);
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count,
      reach = i % 2 ? 0.86 : 1,
      half = 1.05 / count;
    const at = (angle: number, r: number): V => [r * sin(angle), 0, r * cos(angle)];
    s.tri(at(a - half, 0.74), at(a, reach), at(a + half, 0.74), white, Mat.Mark);
  }
}
/** Draw the sunlight a hero earned through prestige. Each rank adds one part, at most ten draws of
 * four shared meshes, so a full party stays cheap beside hundreds of enemies. Clear keeps
 * the standing sun out of the view while its owner aims. */
export function glory(
  stage: Stage,
  lens: Director,
  rank: number,
  p: V,
  t: number,
  low: boolean,
  yaw: number,
  still = false,
  clear = false,
) {
  const tier = Math.min(rank, suns.length);
  const { color, core } = suns[tier - 1];
  if (still) t = 0;
  // Rank 1: a sunburst at the feet and a few embers.
  const size = 0.64 + 0.045 * tier;
  stage.draw(
    'glory/ground',
    (s) => sunburst(s, 16),
    T(p[0], p[1] + 0.05, p[2], t * 0.19, 0, 0, size),
    color,
    0.95,
    'add',
  );
  if (tier >= 2)
    stage.draw(
      'glory/inner',
      (s) => sunburst(s, 8),
      T(p[0], p[1] + 0.054, p[2], -t * 0.31, 0, 0, size * 0.66),
      core,
      0.8,
      'add',
    );
  const embers = low ? 0 : tier >= 3 ? 4 : 3;
  for (let i = 0; i < embers; i++) {
    const k = (i / embers + t * 0.23) % 1,
      a = i * 2.4 + t * 0.6;
    mote(stage, sum(p, [0.42 * sin(a), 0.1 + 1.25 * k, 0.42 * cos(a)]), 0.024, core, 0.95 * (1 - k), 1.9, a);
  }
  // Rank 3: shards of light circle the shoulders.
  if (tier >= 3 && !low)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + t * 0.85;
      mote(
        stage,
        sum(p, [0.5 * sin(a), 1.24 + 0.05 * sin(t * 1.7 + i * 2), 0.5 * cos(a)]),
        0.032,
        core,
        0.9,
        2.3,
        a,
      );
    }
  if (tier < 4 || clear) return;
  // Rank 4: a sun stands behind the shoulders. Rank 5 adds a wider one turning the other way.
  const back: V = sum(p, [-0.24 * sin(yaw), 1.5, -0.24 * cos(yaw)]);
  const upright = (spin: number, scale: number) =>
    multiply(T(...back, yaw, Math.PI / 2), T(0, 0, 0, spin, 0, 0, scale));
  stage.draw('glory/ground', (s) => sunburst(s, 16), upright(t * 0.12, 0.52), color, 0.85, 'add');
  if (tier < 5) return;
  stage.draw('glory/inner', (s) => sunburst(s, 8), upright(-t * 0.09, 0.72), core, 0.6, 'add');
  if (!low) halo(stage, lens, back, 0.75, color, 0.3);
}
