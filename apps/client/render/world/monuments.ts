import { RegionId } from '../../../../packages/content/ids';
import type { Environment } from '../core/pipeline';
import type { Region } from './regions';
import {
  type M,
  type Recipe,
  type Sculpt,
  type V,
  Mat,
  O,
  PI,
  TAU,
  T,
  multiply,
  sin,
  cos,
  sides,
  random,
  tint,
} from '../core/sculpt';
import { brass, cog, iron, ink } from '../actors/weapons';
import { chain } from './machinery';

type Draw = (name: string, model: Recipe, root?: M, detail?: number) => void;

/** A brass refractor peers through an open shutter. The other domes
 * carry just a finial so each observatory has a distinct silhouette. */
function observatory(s: Sculpt, r: Region, lens: boolean) {
  s.lathe(
    O,
    [
      [-29, 11.67],
      [3, 9.34],
      [9, 7.865],
      [10, 9.067],
      [19, 8.863],
      [21, 9.174],
    ],
    0x262548,
    Mat.Masonry,
    28,
    false,
    true,
    r.stone,
  );
  for (const [h, d] of [
    [9.55, 9.325],
    [10.61, 9.47],
    [20.291, 9.886],
    [21.5, 9.579],
  ]) {
    s.cylinder([0, h, 0], d, 0.59, brass, Mat.Brass, 28);
    s.cylinder([0, h + 0.371, 0], d - 0.134, 0.185, r.light, Mat.Window, 28);
  }
  for (let i = 0; i < 16; i++) {
    s.group(T(0, 0, 0, (TAU * i) / 16), () => {
      s.box([0, 14.581, 8.901], [1.468, 5.492, 0.313], 0xffb452, Mat.Window);
      s.tri([-0.734, 17.329, 9.057], [0.734, 17.329, 9.057], [0, 18.79, 9.057], 0xffdd94, Mat.Window);
      s.box([1.764, 15.351, 8.821], [0.373, 9.468, 0.661], r.metal, Mat.Brass);
    });
  }
  // Leave two gores open for the tube and edge the seams with ribs.
  const point = (i: number, j: number): V => {
    const a = (TAU * (i - 0.5)) / 24,
      b = (PI * j) / 16;
    return [sin(a) * cos(b) * 9.218, 21.842 + sin(b) * 9.04, cos(a) * cos(b) * 9.218];
  };
  for (let i = 0; i < 24; i++) {
    const slit = lens && i >= 11 && i <= 13;
    for (let j = 0; j < 8; j++) {
      const c = slit ? ink : tint(j === 0 ? r.metal : 0x293375, 0.732 + j * 0.114);
      s.quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), c, Mat.Metal);
    }
    if (i % 3 === 2)
      s.line(
        Array.from({ length: 9 }, (_, j) => point(i, j)),
        0.152,
        brass,
        Mat.Brass,
        5,
      );
  }
  if (lens) {
    s.group(T(0, 21.723, 0, 0, PI * 0.322), () => {
      s.cylinder([0, 13.376, 0], 1.53, 13.112, 0x44326c, Mat.Metal, 20, 2.152);
      for (const h of [9.629, 13.418, 17.911, 19.927])
        s.cylinder([0, h, 0], 1.671 + h * 0.045, 0.58, brass, Mat.Brass, 20);
      s.cylinder([0, 20.312, 0], 1.837, 0.173, 0x5ce8ff, Mat.Window, 20);
    });
  } else {
    s.rod([0, 30, 0], [0, 35, 0], 0.561, brass, Mat.Brass, 0.171);
    s.crystal([0, 34, 0], 1.23, 4.876, r.light, Mat.Crystal);
  }
}

/** The links over the lifts meet the underside of the larger windlass.
 * Its track and outriggers are all behind the northern boundary. */
function windlass(s: Sculpt, r: Region) {
  s.lathe(
    O,
    [
      [-31, 13.389],
      [6, 11.335],
      [15, 9.942],
      [19, 12.338],
      [22, 10.631],
    ],
    0x221f34,
    Mat.Masonry,
    18,
    false,
    true,
    r.stone,
  );
  for (const y of [5, 13, 17, 21]) s.cylinder([0, y, 0], 12.279, 0.821, iron, Mat.Metal, 18);
  s.group(T(0, 13.251, -10.04, 0, PI / 2), () => cog(s, O, 4.42, r.metal, 18, 2.419));
  s.group(T(0, 30.571, -0.5, 0, PI / 2), () => {
    s.hoop(O, 9.216, 1.311, iron, Mat.Metal, 28, 6);
    s.hoop(O, 8.029, 0.228, 0xff842d, Mat.Hot, 28, 5);
    for (let i = 0; i < 14; i++)
      s.group(T(0, 0, 0, (TAU * i) / 14), () => {
        s.box([0, 0, 10.447], [1.384, 2.414, 2.247], r.metal, Mat.Metal);
      });
  });
  s.crystal([0, 30.271, 0], 3.382, 13.611, 0xff701e, Mat.Hot, 7);
  for (const d of sides) {
    const top: V = [d * 11.374, 32.931, 0],
      end: V = [d * 37.721, 22.335, 0];
    const mid: V = [d * 24.55, 22, 0];
    chain(s, top, mid, 1.093, iron, 6);
    chain(s, mid, end, 1.093, iron, 5);
    s.rod([d * 7.632, 16.311, 0], top, 3.966, iron, Mat.Metal, 1.271, 9);
    s.rod(top, [d * 13.141, 41.798, 0], 1.973, r.metal, Mat.Brass, 0.012, 7);
    s.group(T(end[0], 0, 0), () => {
      s.box([0, 0, 0], [9.752, 47.912, 8.443], 0x383149, Mat.Masonry);
      for (const y of [7.336, 19.04, 23.741]) {
        s.box([0, y, 0], [11.643, 1.187, 10.385], iron, Mat.Metal);
        s.box([0, y, 0], [11.787, 0.254, 10.497], r.metal, Mat.Brass);
      }
      for (let j = -1; j < 2; j++)
        s.box([2.862 * j, 12.947, -4.273], [1.149, 9.211, 0.172], 0xff7623, Mat.Window);
      for (const k of sides)
        s.rod([k * 4.043, 22.636, 0], [k * 5.038, 30.993, 0], 1.643, iron, Mat.Metal, 0.083);
    });
  }
}

/** Broken shards suspended above the void. The dark perimeter of each
 * fragment separates its veins from the bright sky behind them. */
function fragment(s: Sculpt, seed: number) {
  const rng = random(seed + 647);
  const c = seed % 2 ? 0x4fe9fa : 0xd291ff;
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6;
    const h = i ? 4.298 + rng() * 7.316 : 17.524;
    const w = i ? 1.347 + 1.764 * rng() : 4.05;
    const x = i ? 5.213 * sin(a) : 0,
      z = i ? 4.892 * cos(a) : 0;
    s.group(T(x, 0, z, a, 0.164, 0), () => {
      s.lathe(
        O,
        [
          [-h, 0.074],
          [-h * 0.548, w],
          [h * 0.22, w * 0.931],
          [h * 0.591, w * 0.547],
          [h * 0.787, 0.052],
        ],
        0x1e1b4c,
        Mat.Stone,
        8,
        false,
        true,
        0x8c65c3,
      );
      for (const d of sides) {
        s.tri(
          [0, -h * 0.751, d * w * 0.681],
          [w * 0.355, -h * 0.169, d * w],
          [0, h * 0.433, d * w * 0.787],
          c,
          Mat.Window,
        );
        s.rod([w * 0.014, -h * 0.744, d * w * 0.746], [0, h * 0.278, d * w], w * 0.069, c, Mat.Crystal);
      }
    });
  }
  for (let j = 0; j < 17; j++) {
    const p: V = [sin(j * 3.431) * (9 + 4 * rng()), -10 + 20 * rng(), cos(j * 3.431) * 8];
    s.group(T(...p, 0, 0, rng() * 1.34), () =>
      s.crystal(
        O,
        0.321 + rng() * 0.681,
        1.3 + rng() * 2.2,
        j % 6 ? 0x4f4281 : c,
        j % 6 ? Mat.Stone : Mat.Window,
      ),
    );
  }
}

export function monuments(draw: Draw, r: Region, map: number, b: number, e: Environment) {
  if (map === RegionId.HollowObservatory) {
    for (let j = 0; j < 4; j++) {
      const wall = T(0, 0, 0, (j * PI) / 2);
      const seat = multiply(wall, T(j === 0 ? 52 : 17, 1.534, b + 22, -0.817, 0, 0, j === 0 ? 1.072 : 0.91));
      draw('telescope', (s) => observatory(s, r, true), seat);
      for (const d of sides) {
        if (j === 0 && d < 0) continue;
        const x = d * (j === 0 ? 79 : 42);
        draw(
          'dome',
          (s) => observatory(s, r, false),
          multiply(wall, T(x, 1, b + 21, d, 0, 0, 0.716 + d * 0.091)),
        );
      }
    }
  } else if (map === RegionId.CrownOfChains) {
    draw('windlass', (s) => windlass(s, r), T(0, 0, b + 18.46));
    for (let j = 1; j < 4; j++)
      draw(
        'windlass',
        (s) => windlass(s, r),
        multiply(T(0, 0, 0, (j * PI) / 2), T(-17, 0, b + 24, 0, 0, 0, 0.768)),
      );
  } else if (map === RegionId.RiftNexus) {
    for (let j = 0; j < 4; j++) {
      const wall = T(0, 0, 0, (j * PI) / 2);
      for (let i = -2; i <= 2; i++) {
        if (j === 0 && i === 0) continue;
        const k = 5 * j + i + 2;
        const h = 21 + 8.77 * sin(k * 2.284) + 0.87 * sin(e.time * 0.221 + k);
        const size = 0.56 + 0.214 * cos(2.71 * k);
        const root = T(
          i * b * 0.44,
          h,
          b + 19.21 + 6 * sin(3 * k),
          i * 0.594,
          0.131,
          0.42 * cos(k * 2.317),
          size,
        );
        draw('fracture/' + (k % 2), (s) => fragment(s, k % 2), multiply(wall, root));
      }
    }
  }
}
