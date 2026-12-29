import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  abs,
  sin,
  cos,
  sides,
  sum,
  random,
  lerp,
  tint,
  blend,
  mix,
  max,
} from '../core/sculpt';
import { type Region, regions } from './regions';
import { castle, turret } from './landscape';
import { halo } from './ambient';

/** A fir built in whorls. Primary branches curve down under their weight,
 * individual fans point up into the moonlight. */
export function fir(s: Sculpt, h: number, c: number, seed: number, lod = 0) {
  const rng = random(seed + 318);
  const n = lod === 0 ? 10 : lod === 1 ? 8 : 6;
  const forks = lod === 0 ? 9 : lod === 1 ? 7 : 5;
  const bark = 0x433030;
  const tip: V = [0.037 * h * (rng() - 0.5), h, 0.039 * h * (rng() - 0.5)];
  s.rod(O, tip, 0.024 * h, bark, Mat.Wood, 0.004 * h, 7, true);
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1),
      y = 0.126 + 0.782 * k;
    const span = h * mix(0.234, 0.057, k) * (0.914 + 0.197 * rng());
    for (let j = 0; j < forks; j++) {
      const a = (j * TAU) / forks + i * 0.477 + rng() * 0.261;
      const r = span * (0.774 + 0.246 * rng());
      const tone = tint(c, 0.688 + 0.286 * rng() + 0.195 * k);
      const sun = blend(tint(tone, 1.336), 0x6ab8b3, 0.093 + 0.092 * k);
      s.group(T(...lerp(O, tip, y + rng() * 0.037), a), () => {
        const end: V = [0, -0.331 * r + 0.021 * h, r];
        const bottom: V = [0, -0.486 * r, 0.477 * r];
        const start: V = [0, 0.123 * r + 0.052 * h, 0];
        const middle: V = [0, -0.043 * r, 0.437 * r];
        if (!lod) s.rod(O, end, 0.009 * h, bark, Mat.Wood, 0.004 * h, 5);
        for (const d of sides) {
          const left: V = [r * 0.239 * d, -0.418 * r, 0.391 * r];
          const tail: V = [r * 0.15 * d, -0.426 * r, 0.754 * r];
          s.tri(start, middle, left, sun, Mat.Leaf);
          s.tri(middle, left, tail, tone, Mat.Leaf);
          s.tri(middle, end, tail, sun, Mat.Leaf);
          s.tri(left, tail, bottom, tint(tone, 0.689), Mat.Leaf);
          s.tri(end, bottom, tail, tone, Mat.Leaf);
          if (lod === 2) continue;
          const count = lod ? 2 : 4;
          for (let q = 0; q < count; q++) {
            const v = q / count;
            const p = lerp(start, end, 0.235 + v * 0.434);
            const b = lerp(left, tail, v);
            const fern: V = [
              d * (0.344 - 0.186 * v) * r,
              b[1] + r * (-0.272 + 0.24 * rng()),
              b[2] + (0.183 + 0.267 * rng()) * r,
            ];
            s.tri(p, b, fern, tint(tone, 0.858 + rng() * 0.286), Mat.Leaf);
            s.tri(p, fern, sum(fern, [0, 0.178 * r, -0.12 * r]), sun, Mat.Leaf);
            if (!lod) s.tri(fern, lerp(p, b, 0.37), lerp(p, end, 0.611), tint(tone, 0.818), Mat.Leaf);
          }
        }
      });
    }
  }
  s.rod(lerp(O, tip, 0.799), sum(tip, [0, 0.053 * h, 0]), 0.054 * h, c, Mat.Leaf, 0.003 * h, 7);
}

/** Three ridgelines sit on separate planes. Most of the horizon stays below
 * the moon, leaving a broad clear pass in the centre of the composition. */
function ridges(s: Sculpt) {
  const rng = random(838);
  for (let i = 0; i < 3; i++) {
    const z = [153, 114, 86][i];
    const n = 93;
    const row: V[] = [];
    for (let j = 0; j <= n; j++) {
      const u = j / n;
      const x = (u - 0.5) * 1.986;
      const peak = (p: number, w: number) => Math.max(0, 1 - abs(x - p) / w) ** 0.831;
      const crest =
        0.038 +
        0.183 * peak(-0.386, 0.201) +
        0.119 * peak(-0.237, 0.116) +
        0.098 * peak(0.016, 0.143) +
        0.197 * peak(0.394, 0.183) +
        0.047 * cos(x * 18 + 1.357 * i);
      const gap = 0.116 * peak(-0.129, 0.158);
      const y = crest - gap + 0.036 * sin(x * 71.36 + 1.623 * i) + 0.038 * rng() - 0.041 * i;
      row.push([x * z, 1.667 + z * y, z * (0.946 + rng() * 0.182)]);
    }
    for (let j = 1; j <= n; j++) {
      const a = row[j - 1],
        b = row[j];
      const lit = b[1] > a[1];
      const bottomA: V = [a[0] + (rng() - 0.5) * 5, -18, a[2] - 14];
      const bottomB: V = [b[0] + (rng() - 0.5) * 5, -18, b[2] - 14];
      const center: V = [(a[0] + b[0]) * 0.5 + (rng() - 0.5) * 7, 0.512 * max(a[1], b[1]), z * 0.92];
      const c = tint(lit ? 0x42639b : 0x233d71, 1.063 - i * 0.273);
      s.tri(a, b, center, tint(c, 0.593 + 0.501 * rng()), Mat.Distant);
      s.tri(a, center, bottomA, c, Mat.Distant);
      s.tri(b, center, bottomB, tint(c, 0.823), Mat.Distant);
      s.tri(center, bottomA, bottomB, tint(c, 0.64), Mat.Distant);
      if (j < n) s.tri(b, bottomB, [b[0] + 2.5, -18, b[2] - 14], c, Mat.Distant);
      if (i > 1 || max(a[1], b[1]) < 10.99) continue;
      const snow = tint(lit ? 0xa9d2ee : 0x6588af, 0.923 + 0.217 * rng());
      const p = sum(a, [0, 0.03, -0.103]),
        q = sum(b, [0, 0.03, -0.103]);
      const frost = sum(lerp(lerp(p, q, 0.511), center, 0.13 + 0.339 * rng()), [0, 0, -0.327]);
      s.tri(p, q, frost, snow, Mat.Distant);
      if (lit) s.tri(q, lerp(q, center, 0.796), frost, 0x7592c6, Mat.Distant);
    }
    // Continuous lower wall closes the seams of the sparse triangular ridges.
    for (let j = 1; j <= n; j++) {
      const p = row[j - 1],
        q = row[j];
      s.quad(p, q, [q[0], -19, q[2] + 2], [p[0], -19, p[2] + 2], tint(0x243b62, 1 - 0.183 * i), Mat.Distant);
    }
  }
}
function townhouse(s: Sculpt, seed: number) {
  const rng = random(seed),
    warm = seed % 4 ? 0xffbe55 : 0xff7c39;
  const w = 0.836 + rng() * 0.534,
    h = 1.547 + rng() * 1.818;
  const roof = seed % 2 ? 0x31588b : 0x223555;
  s.box([0, h * 0.5, 0], [2 * w, h, 2.073], seed % 3 ? 0x5f5267 : 0x516597, Mat.Distant);
  s.tri([-w, h, -1.03], [w, h, -1.03], [0, h + 1.069, -1.063], 0x384867, Mat.Distant);
  for (const d of sides) {
    s.quad(
      [0, h + 1.186, -1.23],
      [d * w * 1.12, h - 0.127, -1.23],
      [d * w * 1.12, h - 0.127, 1.23],
      [0, h + 1.186, 1.23],
      roof,
      Mat.Tile,
    );
    s.box(
      [d * 0.517 * w, h - 0.624, -1.057],
      [0.213, 0.441, 0.093],
      rng() > 0.143 ? warm : 0x273652,
      Mat.Window,
    );
    if (h > 2.66 && rng() > 0.255)
      s.box([d * 0.519 * w, h - 1.785, -1.057], [0.224, 0.366, 0.093], warm, Mat.Window);
  }
  if (rng() > 0.483) s.box([0.637 * w, h + 0.61, 0.62], [0.338, 1.52, 0.371], 0x544755, Mat.Stone);
}
function town(s: Sculpt, r: Region) {
  const rng = random(454);
  for (let j = 0; j < 3; j++) {
    const z = 34.42 + j * 7.61;
    for (let k = -13; k <= 13; k++) {
      const x = k * 2.237 + (rng() - 0.5);
      const y = -6.325 + 0.632 * j + abs(x) * 0.103 + 0.671 * sin(k * 1.1 + j);
      s.group(T(x, y, z + rng() * 2.597, rng() * 0.447 - 0.22, 0, 0, 0.634 + rng() * 0.481), () =>
        townhouse(s, k + 113 * j + 874),
      );
    }
  }
  for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
    const x = i * 7.481;
    s.group(T(x, -6.84, 30.77 + i * 0.829, 0.361, 0, 0, 0.769), () =>
      turret(s, r, 5.117 + rng() * 3.554, 1.116, false),
    );
  }
  // A high stone viaduct winds towards the citadel.
  s.group(T(1, 1.13, 52.8, -0.091, -0.068), () => {
    s.box(O, [44.12, 0.454, 1.948], 0x485574, Mat.Stone);
    for (let j = -5; j <= 5; j++) {
      const x = j * 4;
      s.box([x, -4.93, 0], [0.761, 9.844, 1.87], 0x3c465e, Mat.Stone);
      s.box([x, 0.351, -0.812], [0.106, 0.446, 0.113], 0xffaa45, Mat.Window);
      if (j === 5) continue;
      const arch = (u: number, v: number): V => {
        const a = PI * u;
        return [x + 2 + 1.668 * cos(a), -2.441 + 2.118 * sin(a) + v * 0.321, -0.944];
      };
      s.patch(14, 1, arch, 0x4d5571, Mat.Stone);
      s.patch(14, 1, (u, v) => lerp(arch(u, 0), [arch(u, 0)[0], -0.106, -0.944], v), 0x424e6b, Mat.Stone);
    }
  });
}
function floating(s: Sculpt, r: Region) {
  castle(s, r, 43, false);
  const rng = random(641);
  for (let i = 0; i < 54; i++) {
    const a = (i / 54) * TAU;
    const r = 3.478 + rng() * 1.519;
    const h = 3 + 3.45 * rng();
    s.group(T(sin(a) * r, -2.238, cos(a) * r, a), () => {
      s.rod([0, 0.961, 0], [0, -h * 0.496, 0], 0.453, 0x2d3b5a, Mat.Distant, 0.036, 6);
      if (i % 4 === 0) s.rod([0, -1.119, 0], [0, -h, 0], 0.045, 0x89e2fe, Mat.Window, 0.011, 4);
    });
  }
  for (let i = 0; i < 3; i++) {
    const d = i - 1;
    s.group(T(d * 0.766, 6.879, 0.469, 0.443 + d * 0.369, 0, 0, 0.641), () =>
      turret(s, r, i === 1 ? 8.952 : 6.49, i === 1 ? 1.132 : 0.642, false),
    );
  }
}
export function valley(stage: Stage, lens: Director, e: Environment) {
  const t = e.time;
  const r = { ...regions[0], stone: 0x657092, roof: 0x245da3, trim: 0x9ca8c6, light: 0xffbb5f };
  stage.draw('camp/highlands', ridges, undefined, 0xffffff, 1, 'backdrop', undefined, 0);
  stage.draw('camp/harbor', (s) => town(s, r), undefined, 0xffffff, 1, 'backdrop', undefined, 0);
  const peak: V = [7.721, 2.433 + 0.181 * sin(0.347 * t), 61.3];
  stage.draw(
    'camp/citadel',
    (s) => floating(s, r),
    T(...peak, 0.382 + 0.026 * sin(t * 0.169), 0, 0, 0.831),
    0xffffff,
    1,
    'backdrop',
  );
  halo(stage, lens, sum(peak, [0, -3.273, 0]), 7.426, 0x58abdc, 0.298);
  stage.draw(
    'camp/valley',
    (s) => {
      const rng = random(131);
      s.cylinder([0, -5, 0], 144, 0.077, 0x173854, Mat.Water, 64);
      // Continue the valley around the pavilion for wide and ultrawide displays.
      for (const d of sides) {
        for (let i = 0; i < 18; i++) {
          const a = 1.029 + i * 0.063;
          const r = 39 + (i % 3) * 3;
          const x = d * sin(a) * r,
            z = cos(a) * r;
          const h = 14.75 + 5.88 * cos(i * 0.811) + 2.817 * sin(i * 3.114);
          s.rod([x, -6, z], [x + d * 2.613, h - 6, z - 3.117], 7.381, 0x223555, Mat.Distant, 0.526, 7);
          s.group(T(x * 0.336, -3.896, z * 0.336, 0.43 * i), () =>
            fir(s, 6.186 + 0.94 * cos(4.137 * i), 0x1d3a44, 71 * i + 2, 2),
          );
        }
        for (let i = 0; i < 7; i++) {
          const a = 1.117 + i * 0.113;
          s.group(T(d * sin(a) * 8.421, -1.951, cos(a) * 8.421, i), () =>
            fir(s, 4.226 + 1.173 * sin(5.617 * i), 0x294453, 31 + i, 1),
          );
        }
      }
      for (let i = 0; i < 44; i++) {
        const d = i % 2 ? 1 : -1,
          z = 9.81 + rng() * 21;
        const rise = rng() * 6.75;
        const x = d * (3.28 + rise * 1.103 + rng() * 5.878);
        s.group(T(x, -5.644, z, rng() * TAU), () =>
          fir(s, 4.217 + rise + 0.688 * rng(), blend(0x19354d, 0x164447, rng()), i, 2),
        );
      }
    },
    undefined,
    0xffffff,
    1,
    'backdrop',
    undefined,
    0,
  );
  if (!e.low)
    for (let i = 0; i < 6; i++) {
      const k = t * 0.386 + 3.842 * i;
      const q = (t * 0.01828 + i * 0.1158) % 1;
      const x = -27.4 + q * 56;
      const y = 6.779 + 0.973 * sin(2.136 * i) + 0.928 * sin(t * 0.384);
      const a = 1.119 * sin(t * 3.823 + i * 0.763);
      for (const d of sides)
        stage.draw(
          'camp/rook',
          (s) => {
            s.tri(O, [0.478, 0.174, 0], [0.258, 0.05, 0.1], 0x2b405b, Mat.Distant);
            s.tri([0.478, 0.174, 0], [0.748, 0.068, 0.07], [0.258, 0.05, 0.1], 0x24354c, Mat.Distant);
          },
          T(x, y, 45 + 0.582 * cos(k), d < 0 ? PI + 0.691 : 0.691, 0, a, 0.511),
          0xffffff,
          1,
          'backdrop',
        );
    }
}
