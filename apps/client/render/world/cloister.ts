import type { Layout } from '../../../../packages/content/layout';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Region } from './regions';
import { steps, topOfStep } from '../actors/locomotion';
import { arch, lancet } from './gatehouse';
import { rose } from './castle-hall';
import { leaf, lily, peonies } from './gardens';
import { banner, tuft } from './landscape';
import { chandelier, lantern, mote, halo } from './ambient';
import { brass, edge, iron, wood } from '../actors/weapons';
import {
  type V,
  type Sculpt,
  Mat,
  O,
  T,
  TAU,
  PI,
  sin,
  cos,
  sides,
  blend,
  tint,
  random,
} from '../core/sculpt';

// Inlaid threads go across the individual treads, ending just inside
// the stair nosings so the leading edge remains easy to judge.
function carpet(s: Sculpt, r: Region, z: number, y: number, d: number) {
  // The runner covers the walkable surface and must receive projected marks too.
  s.terrain(() => {
    s.box([0, y + 0.021, z], [2.872, 0.023, d], r.cloth, Mat.Cloth);
    for (const sign of sides) {
      s.box([sign * 1.332, y + 0.035, z], [0.067, 0.007, d], edge, Mat.Brass);
      s.box([sign * 1.211, y + 0.035, z], [0.029, 0.007, d], brass, Mat.Brass);
    }
  });
}

// A small repoussé lion on the lever repeats the heraldry of the aisle.
function lion(s: Sculpt) {
  const dark = 0x4c2631,
    copper = 0xb56530;
  const point = (a: number, r: number, z: number): V => [sin(a) * r, cos(a) * r, z];
  s.rod([0, 0, -0.071], [0, 0, 0.03], 0.94, brass, Mat.Brass, 0.886, 12);
  s.rod(O, [0, 0, 0.044], 0.838, dark, Mat.Metal, 0.834, 12);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    s.tri(
      point(a - 0.296, 0.428, 0.079),
      point(a, 0.79, 0.069),
      point(a + 0.296, 0.428, 0.079),
      i % 2 ? brass : copper,
      Mat.Brass,
    );
  }
  s.oval([0, 0.045, 0.112], [0.51, 0.492, 0.185], copper, Mat.Brass, 10, 5, false, 0xffcf67);
  for (const d of sides) {
    s.oval([d * 0.379, 0.366, 0.158], [0.152, 0.174, 0.078], brass, Mat.Brass, 6, 3);
    s.oval([d * 0.162, -0.157, 0.279], [0.21, 0.173, 0.089], edge, Mat.Brass, 7, 4);
    s.tri([d * 0.33, 0.131, 0.283], [d * 0.081, 0.064, 0.305], [d * 0.19, -0.015, 0.326], dark);
    s.tri([d * 0.37, 0.357, 0.256], [d * 0.46, 0.657, 0.207], [0, 0.39, 0.273], edge, Mat.Brass);
    s.tri([d * 0.323, -0.27, 0.228], [0, -0.641, 0.161], [0, -0.295, 0.322], brass, Mat.Brass);
  }
  s.tri([-0.123, -0.079, 0.372], [0.123, -0.079, 0.372], [0, -0.213, 0.369], dark);
  s.tri([-0.24, 0.39, 0.287], [0.24, 0.39, 0.287], [0, 0.792, 0.207], edge, Mat.Brass);
  s.crystal([0, 0.489, 0.312], 0.084, 0.229, 0x4bbdc9, Mat.Crystal);
}

// The brackets sit against the window reveals, above a player's head.
function windowBox(s: Sculpt, seed: number) {
  s.box([0, 0, 0.231], [1.969, 0.16, 0.512], 0x383045, Mat.Metal, 0.04);
  s.box([0, 0.129, 0.229], [2.12, 0.146, 0.543], brass, Mat.Brass, 0.027);
  s.box([0, -0.132, 0.172], [1.684, 0.117, 0.354], brass, Mat.Brass);
  for (const d of sides) {
    s.group(T(d * 0.468, 0.25, 0.256, 0.683 * seed, 0, 0, 0.96, 0.96, 0.682), () => peonies(s, seed));
    for (let i = 0; i < 3; i++) {
      const x = d * (0.822 + 0.213 * i),
        y = 0.494 + i * 0.176;
      s.rod([d * 0.826, 0.143, 0.223], [x, y, 0.223], 0.041, brass, Mat.Brass, 0.035, 6);
      s.cylinder([x, y, 0.223], 0.107, 0.057, brass, Mat.Brass, 7);
      s.cylinder([x, y + 0.133, 0.223], 0.074, 0.243, 0xffdd94, Mat.Paint, 7);
      s.crystal([x, y + 0.337, 0.223], 0.052, 0.183, 0xffb040, Mat.Hot);
    }
  }
}

export function crownHall(s: Sculpt, scene: Layout, r: Region, cut: boolean) {
  const stair = scene.solids.find((q) => q.approach === 'steps')!;
  const end = stair.z - stair.d / 2;
  carpet(s, r, (end - 11.3) / 2, 0, end + 11.3);
  for (let i = 0; i < 11; i++) {
    for (const d of sides)
      s.group(T(d * 1.037, 0.036, i * 1.416 - 9.663, PI / 4), () =>
        s.box(O, [0.126, 0.006, 0.126], edge, Mat.Cloth),
      );
  }
  const n = steps(stair.h);
  const run = stair.d / n;
  let previous = 0;
  for (let i = 0; i < n; i++) {
    const z = end + (i + 0.5) * run;
    const y = topOfStep(stair, z);
    carpet(s, r, z, y, run);
    s.box(
      [0, (previous + y) / 2 + 0.007, z - run / 2 - 0.007],
      [2.872, y - previous + 0.014, 0.026],
      r.cloth,
      Mat.Cloth,
    );
    previous = y;
  }
  const landing = scene.solids.find((q) => q.approach === 'shelf')!;
  carpet(s, r, landing.z, landing.h, landing.d);
  for (const q of scene.solids)
    if (q.indoor === 'pier') {
      const { x, z } = q;
      s.ring([x, 0.026, z], 1.358, 0.21, r.metal, Mat.Brass, 8);
      s.ring([x, 0.024, z], 1.101, 0.42, r.roof, Mat.Stone, 8);
      if (cut) continue;
      const d = Math.sign(x);
      s.group(T(x, 0, z, PI), () => {
        banner(s, [0, 9.331, 0.792], 0, r.cloth, 4.987, 1.99, edge, z !== -2);
        if (z === -2) s.group(T(0, 7.236, 0.987, 0, 0, 0, 0.803), () => lion(s));
        s.rod([0, 9.395, 0], [0, 9.395, 0.834], 0.083, iron, Mat.Metal);
      });
      s.rod([x, 4.48, z], [x - d * 1.187, 4.48, z], 0.067, brass, Mat.Brass);
      s.rod([x - d * 0.49, 4.837, z], [x - d * 1.133, 4.48, z], 0.042, iron, Mat.Metal);
      lantern(s, [x - d * 1.146, 3.892, z], 0xffac55, 1.998);
      s.group(T(x + d * 4.246, 6.229, z), () => arch(s, 3.769, 3.212, 0.512, 0.348, r.trim));
      if (x > 0)
        s.group(T(0, 7.144, z), () => {
          arch(s, x - 0.392, 5.455, 0.556, 0.368, r.trim);
          s.box([0, 6.257, 0], [27.83, 0.579, 0.791], r.roof, Mat.Wood);
          s.box([0, 5.996, 0], [27.83, 0.128, 0.841], brass, Mat.Brass);
        });
    }
  if (cut) return;
  const seal = scene.switches[0];
  for (const d of sides)
    s.group(T(seal.x, 0.324, seal.z + 0.428 * d, d === 1 ? 0 : PI, -0.207, 0, 0.183), () => lion(s));
  // A rose in each gable and a sequence of arches form a barrel vault.
  for (const sign of sides) {
    s.group(T(0, 0, sign * 19.932, sign > 0 ? PI : 0), () => {
      s.group(T(0, 10.451, 0, 0, 0, 0, 0.847), () => rose(s));
      for (const d of sides) {
        for (const [i, x] of [5.51, 8.52, 11.488].entries()) {
          lancet(s, x * d, 2.104, 0, 2.478, 9.283 - i * 0.813, i % 2 ? 0xffaf50 : 0x73caff, 0.624);
          s.box([d * (x - 1.42), 6.519, 0], [0.292, 13.07, 0.21], r.trim, Mat.Stone);
        }
        banner(s, [d * 3.27, 8.038, 0.145], 0, r.cloth, 4.755, 1.18, edge);
      }
      if (sign < 0) {
        s.box([0, 3.093, 0.063], [4.662, 6.223, 0.206], r.roof, Mat.Cloth);
        for (const x of [-2.197, 2.197]) s.box([x, 3.1, 0.214], [0.089, 6.201, 0.116], brass, Mat.Brass);
        banner(s, [0, 6.273, 0.42], 0, r.cloth, 5.29, 3.447, edge, false);
        s.group(T(0, 4.089, 0.639, 0, 0, 0, 1.376), () => lion(s));
      }
    });
    s.group(T(sign * 13.957, 0, 0, (-sign * PI) / 2), () => {
      for (let j = 0; j < 7; j++) {
        const x = (j - 3) * 5.428;
        const aboveGate = Math.abs(x * sign - 11.5) < 3.7;
        const y = aboveGate ? 6.345 : 2.101;
        lancet(s, x, y, 0.01, 2.753, 11.7 - y, j % 3 === 0 ? 0xffbd66 : 0x69beff, 0.574);
        if (s.detail && !aboveGate && j % 2 === 1)
          s.group(T(x, 2.158, 0), () => windowBox(s, j === 1 ? 2 : 1));
        s.box([x - 2.7, 6.562, 0], [0.496, 13.126, 0.245], r.trim, Mat.Stone, 0.041);
        s.box([x - 2.7, 6.523, 0.123], [0.141, 13.092, 0.057], r.metal, Mat.Brass);
      }
    });
    s.box([sign * 5.65, 13.478, 0], [0.497, 0.827, 39.97], r.roof, Mat.Wood);
    s.box([sign * 2.452, 13.871, 0], [0.148, 0.18, 39.96], brass, Mat.Brass);
  }
  for (const z of [-6.5, 2.5, 11.5]) s.group(T(0, 9.891, z, 0, 0, 0, 1.273), () => chandelier(s, wood, 3.23));
}

const foliage = [0x3e8877, 0x68af82, 0x67a564, 0x8fb956];
const petals = [0xed7086, 0xb45383, 0xfb998b];
const bark = 0x663829;

/** Pendulous flower clusters grown from the tips of the branches. Each
 * whorl has a few broad petals that catch light from below the canopy. */
function raceme(s: Sculpt, x: number, y: number, z: number, length: number, seed: number) {
  const dye = seed % 3 === 0 ? 0xac447d : 0xc94265;
  const n = s.detail ? 8 : 4;
  const bend = sin(seed * 4.39) * 0.28;
  const stem = (t: number): V => [x + bend * t * t, y - t * length, z + 0.142 * sin(t * 3 + seed)];
  s.rod(stem(0), stem(0.53), 0.041, 0x597844, Mat.Wood, 0.024, 4);
  s.rod(stem(0.53), stem(1), 0.027, 0x5c893d, Mat.Wood, 0.014, 4);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const [px, py, pz] = stem(t);
    const hue = blend(dye, 0xffcfb3, t * 0.966);
    const radius = (0.152 + length * 0.064) * (0.382 + 0.717 * sin(PI * Math.pow(t, 0.632)));
    for (let j = 0; j < 5; j++) {
      const a = i * 2.39 + (TAU * j) / 5;
      const petal = (angle: number, r: number, h: number): V => [
        px + sin(angle) * r * radius,
        py - h * radius,
        pz + cos(angle) * r * radius,
      ];
      s.quad(
        petal(a, 0, -0.282),
        petal(a + 0.608, 0.723, 0.412),
        petal(a, 1, 0.927),
        petal(a - 0.606, 0.78, 0.39),
        hue,
        Mat.Leaf,
        undefined,
        blend(hue, 0xffddbe, 0.41),
      );
    }
  }
}

/** Two creepers follow the lean of the trunk up to the first fork. */
function creeper(s: Sculpt, angle: number, bloom: number) {
  const count = s.detail ? 28 : 15;
  let previous: V = [1.71 * sin(angle), 1.17, 1.71 * cos(angle)];
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const a = angle + 4.7 * t;
    const y = 1.17 + 3.38 * t;
    const radius = 0.771 + 0.99 * (1 - t) ** 3;
    const p: V = [
      (t < 0.5 ? -0.31 * t : 1.16 * t - 0.735) + radius * sin(a),
      y,
      (radius - t * 0.075) * cos(a),
    ];
    s.rod(previous, p, 0.071 - t * 0.037, 0x548737, Mat.Wood, 0.065 - t * 0.03, 5);
    previous = p;
    const k = a + (i % 2 ? 0.847 : -0.847);
    const reach = 0.306 + 0.137 * sin(1.217 * i);
    leaf(
      s,
      p,
      [p[0] + reach * sin(k), y - 0.134, p[2] + reach * cos(k)],
      0.169,
      reach * 0.397,
      foliage[i % 4],
    );
    if (i % 5 === 3) lily(s, p, reach * 0.462, bloom);
  }
}

/** The cloister's central tree grows from a stone planter. Thick roots
 * stop at its rim. The upper branches arch over the two marching lanes. */
function orchard(s: Sculpt, cut: boolean) {
  const rng = random(0xe4ab);
  s.lathe(
    O,
    [
      [0, 2.541],
      [0.284, 2.54],
      [0.384, 2.3],
      [0.978, 2.207],
      [1.113, 2.452],
    ],
    0x557973,
    Mat.Masonry,
    12,
  );
  for (const y of [0.287, 1.052]) s.hoop([0, y, 0], 2.401, 0.067, brass, Mat.Brass, 12, 4);
  s.cylinder([0, 1.117, 0], 2.271, 0.132, 0x699e51, Mat.Leaf, 12);
  if (cut) {
    // A flowering crown inside the trunk footprint in Scout and on
    // the tactical map. Both approaches stay visible at a glance.
    s.cylinder([0, 1.735, 0], 0.942, 1.135, bark, Mat.Wood, 8, 0.62);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.41,
        r = 0.442 * Math.sqrt(i * 1.277);
      const p: V = [sin(a) * r, 2.622 - 0.472 * r, cos(a) * r];
      const color = i % 2 && i > 2 ? foliage[i % 4] : petals[i % 3];
      s.oval(p, [1.006, 0.719, 0.958], tint(color, 0.691), Mat.Leaf, 8, 5, false, tint(color, 1.228));
      if (s.detail && i % 2) lily(s, [p[0], p[1] + 0.713, p[2]], 0.355, 0xffdfae);
    }
    return;
  }
  s.lathe(
    O,
    [
      [1.1, 1.731],
      [1.653, 1.147],
      [2.83, 0.714, 0.743, -0.309],
      [4.63, 0.811, 0.612, 0.421],
      [5.91, 0.552],
      [8.733, 0.117, 0.221, -0.629],
    ],
    bark,
    Mat.Wood,
    10,
  );
  for (let i = 0; i < 11; i++) {
    const a = (TAU * i) / 11,
      x = sin(a),
      z = cos(a);
    const p = (r: number, h: number): V => [r * x, h, r * z];
    const knee = p(1.102 + 0.092 * cos(i * 3.717), 1.751 + 0.221 * sin(i * 1.432));
    const base = p(1.992 + 0.166 * sin(i * 4.582), 1.147);
    const color = tint(bark, 0.984 + 0.281 * cos(i * 1.321));
    s.rod(base, knee, 0.137, color, Mat.Wood, 0.327, 6);
    s.rod(knee, [-0.243 + 0.203 * x, 3.126 + 0.279 * sin(i), 0.333 * z], 0.324, color, Mat.Wood, 0.408, 6);
    const root: V = [0.166, 3.472 + rng() * 1.584, 0],
      joint = p(2.273, 5.327 + rng() * 1.28);
    const tip = p(4.713 + rng() * 1.299, 7.146 + rng() * 2.013);
    s.rod(root, joint, 0.482, bark, Mat.Wood, 0.381, 7);
    s.rod(joint, tip, 0.393, bark, Mat.Wood, 0.136, 6);
    // Keep the understory open for the two flank gates.
    for (let k = 0; k < (s.detail ? 4 : 2); k++) {
      const b = a + (k - 1.5) * 0.212;
      const off = 0.765 + 0.249 * cos(i * 2.31 + k * 5.673);
      const px = tip[0] + off * sin(b * 2.832),
        pz = tip[2] + off * cos(b * 2.832);
      const py = tip[1] - 0.12 + k * 0.09;
      const length = 1.36 + 1.062 * (1 + sin(a * 6.28 + k * 1.713)) * 0.5;
      s.rod(tip, [px, py, pz], 0.082, bark, Mat.Wood, 0.037, 5);
      raceme(s, px, py, pz, length, i * 7 + k);
    }
    // Flat clusters overlap to make a silhouette of spreading branches.
    for (let k = 0; k < (s.detail ? 7 : 4); k++) {
      const radius = 1.023 + 1.399 * rng();
      const p: V = [tip[0] + rng() * 2.058 - 1.029, tip[1] + rng() * 1.171, tip[2] + rng() * 2.058 - 1.029];
      const shade = k % 3 !== 2 ? petals[(i + k) % 3] : foliage[(i + k) % 4];
      s.oval(
        p,
        [radius, 0.402 * radius, radius * 0.942],
        tint(shade, 0.812),
        Mat.Leaf,
        9,
        4,
        false,
        tint(shade, 1.381),
      );
    }
    const hang = p(3.086, 5.419 + (i % 3) * 0.593);
    s.rod(p(3.086, 7.561), hang, 0.027, brass, Mat.Brass, 0.024, 4);
    lantern(s, [hang[0], hang[1] - 0.457, hang[2]], 0xffb543, 1.602);
    for (let k = 0; k < 4; k++) {
      const t = a + 0.517 * rng();
      const q: V = [2.09 * sin(t), 1.106, 2.09 * cos(t)];
      tuft(s, q, foliage[i % 4], 0.408 + rng() * 0.431, i * 9 + k);
      if (s.detail)
        s.oval(
          [q[0], 1.466 + rng() * 0.291, q[2]],
          [0.12, 0.098, 0.121],
          petals[k % 3],
          Mat.Leaf,
          6,
          3,
          false,
          0xffc492,
        );
    }
    if (!s.detail) continue;
    const u = p(5.078, 7.698);
    for (let k = 0; k < 3; k++) {
      const up: V = [u[0] + rng() - 0.5, u[1], u[2] + rng() - 0.5];
      const len = 2.152 * rng() + 0.926;
      const bottom: V = [up[0] + 0.12, up[1] - len, up[2]];
      s.rod(up, bottom, 0.028, 0x3f7850, Mat.Wood, 0.011, 4);
      for (let j = 1; j <= 6; j++) {
        const h = up[1] - (len * j) / 6;
        s.tri(
          [up[0], h + 0.227, up[2]],
          [bottom[0] + (j % 2 ? 0.148 : -0.148), h, up[2] + 0.043],
          [bottom[0], h - 0.197, bottom[2]],
          foliage[(i + j) % 4],
          Mat.Leaf,
        );
      }
    }
  }
  creeper(s, -0.749, petals[2]);
  creeper(s, PI - 0.749, petals[0]);
  for (let k = 0; k < 9; k++) {
    const a = k * 2.83,
      c = k % 2 ? foliage[k % 4] : petals[k % 3];
    s.oval(
      [2.57 * sin(a), 9.419 + sin(a), 2.57 * cos(a)],
      [2.973, 1.328, 2.946],
      tint(c, 0.769),
      Mat.Leaf,
      11,
      5,
      false,
      tint(c, 1.278),
    );
  }
}

export function cloister(s: Sculpt, scene: Layout, r: Region, cut: boolean) {
  const tree = scene.solids.find((q) => q.indoor === 'tree')!;
  s.group(T(tree.x, 0, tree.z), () => orchard(s, cut));
  if (cut) return;
  for (let i = 0; i < 4; i++) {
    s.group(T(0, 0, 0, (PI * i) / 2), () => {
      for (let k = -2; k <= 2; k++) {
        const x = k * 6.38;
        const y = k === 0 && i !== 0 ? 5.84 : 2.65;
        for (const d of sides)
          lancet(s, x + d * 1.017, y, -16.934, 1.911, 11.304 - y, d < 0 ? 0x4ab79d : 0x94d391, 0.442);
        for (const d of sides) {
          s.box([x + d * 2.711, 6.109, -16.884], [0.451, 12.213, 0.244], r.trim, Mat.Stone, 0.052);
          s.box([x + d * 2.711, 6.039, -16.738], [0.067, 12.077, 0.048], r.metal, Mat.Brass);
        }
        s.group(T(x, 9.773, -16.781), () =>
          arch(s, 2.596, 2.192, 0.377, 0.103, blend(r.stone, r.trim, 0.48)),
        );
        if (k % 2 === 0)
          banner(s, [x + 2.694, 9.11, -16.629], 0, r.cloth, 4.548, 1.287, edge, s.detail === 1);
      }
      // Glass roof panels and ribs meet above the blossom canopy.
      for (let j = -2; j <= 2; j++) {
        s.box([j * 5.82, 12.791, -11.08], [0.252, 0.411, 11.8], iron, Mat.Metal);
        s.box([j * 5.82, 12.546, -11.08], [0.067, 0.107, 11.8], brass, Mat.Brass);
      }
    });
  }
  for (const d of sides) {
    s.group(T(d * 12.6, 8.699, 0.8, PI / 2), () => arch(s, 6.769, 3.26, 0.467, 0.338, r.trim));
    for (const z of [-6.4, 8]) {
      s.rod([d * 12.6, 4.252, z], [d * 11.457, 4.252, z], 0.082, brass, Mat.Brass);
      lantern(s, [d * 11.662, 3.773, z], 0xffb14d, 1.777);
    }
  }
  for (let i = -5; i <= 5; i++)
    for (const a of [0, PI / 2])
      s.group(T(0, 12.788, 0, a), () => s.box([i * 2.919, 0, 0], [0.116, 0.174, 33.921], r.roof, Mat.Metal));
}

export function blossom(stage: Stage, camera: Director, e: Environment, state: number) {
  stage.light([0, 3.1, -1.67], 0xffb66a, 6.494, 1.483);
  stage.light([0, 5.43, -3.39], 0xff95ac, 5.17, 1.746);
  for (const d of sides) stage.light([d * 6.431, 4.367, 1.26], 0xffd294, 7.137, 1.434);
  if (e.low) return;
  const t = e.time;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399 + t * 0.152,
      r = 3.311 + 0.577 * (i % 4);
    const p: V = [sin(a) * r, 3.421 + 1.164 * sin(t * 0.727 + a * 3), 1.2 + cos(a) * r];
    mote(stage, p, 0.076, 0xffe6a4, 0.811, 1.441, a);
    halo(stage, camera, p, 0.241, 0xffaa64, 0.344);
  }
  stage.light([state & 1 ? 6.2 : -6.2, 2.33, 9.7], 0xff9f58, 5.61, 1.756);
}
