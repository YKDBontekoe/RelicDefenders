import {
  Mat,
  type Sculpt,
  type V,
  TAU,
  sin,
  cos,
  sum,
  scale,
  unit,
  dot,
  sub,
  cross,
  lerp,
  tint,
  random,
  blend,
} from '../core/sculpt';

/** Tree proportions are relative to the final height. A single instance
 * transform scales bark, leaves and fruit together. */
export function reach(p: V, angle: number, r: number, rise: number): V {
  return [p[0] + sin(angle) * r, p[1] + rise, p[2] + cos(angle) * r];
}

// Use one ring at a bend for both segments. Project the previous ring's
// first spoke onto the new plane, so the bark furrows turn with the limb.
export function limb(s: Sculpt, path: V[], radii: number[], bark: number, sides: number) {
  let spoke: V = [1, 0, 0];
  const rings = path.map((p, i) => {
    const below = path[i - 1] ?? p,
      above = path[i + 1] ?? p;
    const axis = unit(sub(above, below));
    if (Math.abs(dot(axis, spoke)) > 0.96) spoke = Math.abs(axis[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
    spoke = unit(sub(spoke, scale(axis, dot(axis, spoke))));
    const side = cross(spoke, axis);
    return Array.from({ length: sides }, (_, j) => {
      const a = (TAU * j) / sides + i * 0.094;
      const r = radii[i] * (sides < 7 ? 1 : 1 + 0.105 * cos(j * 2.9) + 0.054 * sin(i * 0.82 + j * 3.6));
      return sum(p, sum(scale(spoke, sin(a) * r), scale(side, cos(a) * r)));
    });
  });
  s.loft(rings, tint(bark, 0.765), Mat.Wood, false, true, tint(bark, 1.17));
}

function fungus(s: Sculpt, trunk: V, a: number, r: number, c: number) {
  const b = reach(trunk, a, r * 0.73, 0);
  const lip = reach(trunk, a, r * 1.29, 0.001);
  const n = 6;
  const edge: V[] = [];
  for (let i = 0; i <= n; i++) {
    const q = (i / n - 0.5) * Math.PI * 1.06;
    edge.push(reach(lip, a + q, r * 0.66 * (1 + 0.14 * sin(3 * i)), 0.003 * cos(i * 2.17)));
  }
  for (let i = 1; i <= n; i++) {
    const u = edge[i - 1],
      v = edge[i];
    s.tri(b, u, v, c, Mat.Crystal);
    const lo = reach(u, 0, 0, -0.004),
      hi = reach(v, 0, 0, -0.004);
    s.quad(u, v, hi, lo, 0xc0fced, Mat.Light);
    s.tri(b, lo, hi, 0x443d71, Mat.Leaf);
  }
}

/** Flared knees and buried toes. A slope can fall away from the trunk on
 * just one side of the tree, so each root continues below its own tip. */
export function roots(
  s: Sculpt,
  trunk: V,
  width: number,
  bark: number,
  seed: number,
  far: boolean,
  old = false,
) {
  const rng = random(seed + 453);
  const n = old ? 8 : 6;
  for (let j = 0; j < n; j++) {
    const a = (TAU * (j + rng() * 0.46)) / n;
    const r = width * (1.9 + rng() * 1.16);
    const k = width * (0.32 + 0.25 * rng());
    const base = lerp([0, 0, 0], trunk, 0.74 + 0.21 * rng());
    const knee = reach([0, 0, 0], a, width * 1.21, 0.026 + 0.034 * rng());
    const tip = reach([0, 0, 0], a + 0.38 * rng(), r, 0.004);
    const anchor = reach(tip, a, r * 0.11, -0.052 - r * 0.53);
    const c = tint(bark, 0.83 + 0.27 * rng());
    if (far) {
      limb(s, [base, knee, anchor], [k * 1.3, k, 0.009], c, 3);
      continue;
    }
    const bend = reach(lerp(knee, tip, 0.6), a + 1.57, k * 0.58, 0.011);
    limb(s, [base, knee, bend, tip, anchor], [k * 1.36, k, k * 0.62, k * 0.47, 0.005], c, 5);
    if (old) {
      const side = reach(knee, a + 1.37, k * 1.91, -0.027);
      limb(s, [knee, side, reach(side, a + 0.4, k, -0.09)], [k * 0.47, k * 0.28, 0.004], c, 4);
      const spot = lerp(base, knee, 0.42);
      fungus(s, spot, a, k, j % 2 ? 0x59d9b4 : 0xa884ee);
      if (j % 2 === 0) fungus(s, lerp(base, knee, 0.67), a + 0.52, k * 0.82, 0x88e6fb);
      const moss = blend(0x356149, c, 0.22);
      s.tri(
        reach(knee, a, k * 0.73, 0.018),
        reach(knee, a + 1.58, k, 0.01),
        reach(bend, 0, 0, k * 0.73),
        moss,
        Mat.Leaf,
      );
    }
  }
}
