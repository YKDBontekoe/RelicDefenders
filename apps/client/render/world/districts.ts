import { RegionId } from '../../../../packages/content/ids';
import { street, threshold, shutters, bracket } from './frontage';
import type { Layout, Solid } from '../../../../packages/content/layout';
import type { Region } from './regions';
import {
  type Sculpt,
  type V,
  Mat,
  T,
  O,
  sides,
  PI,
  TAU,
  sin,
  cos,
  min,
  max,
  tint,
  blend,
} from '../core/sculpt';
import { iron, wood, ink, brass, edge, cog } from '../actors/weapons';
import { banner } from './landscape';
import { chartDeck } from './coast';
import { elder, outcrop } from './geology';

function faces(s: Sculpt, w: number, d: number, draw: (span: number, side: number) => void) {
  for (let i = 0; i < 4; i++) {
    const a = (PI * i) / 2;
    const inset = (i % 2 ? w : d) * 0.5;
    s.group(T(inset * sin(a), 0, inset * cos(a), a), () => draw(i % 2 ? d : w, i));
  }
}

/** A pitched tile skirt at the eaves, terminating at the flat fighting deck. */
function roof(s: Sculpt, r: Region, q: Solid, top: number) {
  const u = q.w / 2,
    v = q.d / 2;
  const ring = (y: number, t: number): V[] => [
    [-u - t, y, v + t],
    [u + t, y, v + t],
    [u + t, y, -v - t],
    [-u - t, y, -v - t],
  ];
  s.loft(
    [ring(top - 0.52, 0.129), ring(top - 0.43, 0.176), ring(top + 0.29, -0.25)],
    r.roof,
    Mat.Tile,
    false,
    false,
    tint(r.roof, 1.3),
  );
  faces(s, q.w, q.d, (span) => {
    s.box([0, top - 0.515, 0.112], [span + 0.27, 0.089, 0.129], r.metal, Mat.Brass);
    for (const dir of sides)
      s.rod(
        [dir * (span / 2 + 0.143), top - 0.42, 0.15],
        [dir * (span / 2 - 0.229), top + 0.26, -0.228],
        0.087,
        r.metal,
        Mat.Brass,
        0.071,
        5,
      );
  });
}

function millwork(s: Sculpt, w: number, h: number, side: number, scene: Layout, q: Solid) {
  const seed = Math.floor(Math.abs(q.x * 13 + q.z * 17)) + side;
  const facing = q.x * sin((PI * side) / 2) + q.z * cos((PI * side) / 2);
  const entry = Math.floor((Math.floor(w / 2.39) - 1 + (seed % 2)) / 2);
  const n = Math.max(1, Math.floor(w / 2.39));
  const span = w / n;
  for (let k = 0; k < n; k++) {
    const x = (k + 0.5) * span - w * 0.5;
    s.group(T(x, 0, 0), () => {
      s.box([-span * 0.5, h * 0.495, 0.01], [0.212, h * 0.99, 0.178], wood, Mat.Wood);
      const apron = street(scene, q, side, x);
      if (!apron) return;
      const available = h - apron.sill;
      const bright = (k + seed) % 5 <= 1;
      if (facing <= 2 && k === entry && apron.door && available >= 2.55) {
        s.group(T(0, apron.sill, 0.027), () => {
          threshold(s, seed, available);
          if (available > 3.64) {
            for (const d of sides)
              s.rod(
                [0, 3.04, 0.132],
                [d * span * 0.42, available - 0.08, 0.105],
                0.082,
                wood,
                Mat.Wood,
                0.065,
                5,
              );
            if (s.detail) bracket(s, 3.65);
          }
        });
        return;
      }
      if (available < 1.6) return;
      const mid = apron.sill + available * 0.53;
      s.box([0, mid, 0.022], [span * 0.526, available * 0.365, 0.084], ink, Mat.Wood);
      for (const d of sides)
        s.box(
          [d * span * 0.1, mid, 0.071],
          [span * 0.16, available * 0.291, 0.059],
          bright ? 0xffcc79 : 0x945738,
          Mat.Window,
        );
      s.box([0, mid, 0.117], [span * 0.49, 0.084, 0.085], wood, Mat.Wood);
      s.box([0, apron.sill + available * 0.335, 0.081], [span * 0.615, 0.112, 0.229], wood, Mat.Wood);
      if (facing < 5 && span > 2.21 && (k + seed) % 3 !== 1)
        shutters(s, span * 0.26, mid, available * 0.337, k + seed);
      if (s.detail && facing < 2 && (k + seed) % 4 === 1 && available > 3.34)
        s.group(T(span * 0.375, apron.sill, 0.046), () => bracket(s, available * 0.69));
      for (const d of sides)
        s.rod(
          [d * (span * 0.5 - 0.056), apron.sill + 0.29, 0.081],
          [0, apron.sill + available * 0.305, 0.081],
          0.102,
          wood,
          Mat.Wood,
          0.097,
          5,
        );
    });
  }
}

function vents(s: Sculpt, r: Region, w: number, h: number, map: number, active: boolean) {
  const n = max(1, Math.floor(w / 3.3));
  const span = w / n;
  for (let k = 0; k < n; k++) {
    const x = (k + 0.5) * span - w * 0.5;
    s.group(T(x, h * 0.48, 0), () => {
      const u = span * 0.324;
      const v = h * 0.217;
      s.box([0, 0, 0.026], [2 * u + 0.184, v * 2 + 0.26, 0.069], ink, Mat.Metal);
      const color = active ? 0xff6423 : map === RegionId.AshenFoundry ? 0xaa3e19 : 0xbb5722;
      s.box([0, 0, 0.067], [2 * u, v * 2, 0.035], color, active ? Mat.Hot : Mat.Window);
      for (let j = 0; j < 7; j++) {
        const a = u * ((j - 3) / 3);
        s.box([a, 0, 0.101], [0.073, 2 * v + 0.266, 0.113], iron, Mat.Metal);
      }
      for (const sign of sides) {
        s.box([0, sign * v, 0.11], [2 * u + 0.336, 0.152, 0.162], r.metal, Mat.Brass);
        s.rod(
          [sign * (span * 0.5 - 0.103), -h * 0.414, 0],
          [sign * (span * 0.5 - 0.103), h * 0.424, 0],
          0.122,
          iron,
          Mat.Metal,
          0.121,
          6,
        );
      }
    });
  }
}

function gallery(s: Sculpt, r: Region, w: number, h: number, celestial: boolean) {
  const count = max(1, Math.round(w / 2.731));
  const span = w / count;
  for (let k = 0; k < count; k++) {
    const x = (k + 0.5) * span - w * 0.5;
    s.group(T(x, 0, 0), () => {
      const u = span * 0.312;
      const lo = h * 0.236,
        hi = h * 0.641;
      const top = (a: number, v: number, z: number): V => [sin(a) * v, hi + cos(a) * v, z];
      s.box([0, (lo + hi) * 0.5, 0.018], [2 * u, hi - lo, 0.077], r.roof, Mat.Stone);
      for (let j = 0; j < 10; j++) {
        const a = (j / 10 - 0.5) * PI,
          b = a + PI / 10;
        s.tri([0, hi, 0.052], top(a, u, 0.052), top(b, u, 0.052), r.roof, Mat.Stone);
        s.quad(
          top(a, u, 0.083),
          top(b, u, 0.083),
          top(b, u + 0.118, 0.083),
          top(a, u + 0.118, 0.083),
          r.trim,
          Mat.Stone,
        );
      }
      for (const dir of sides) {
        s.rod(
          [dir * (u + 0.072), lo, 0.042],
          [dir * (u + 0.072), hi, 0.042],
          0.099,
          r.trim,
          Mat.Stone,
          0.104,
          6,
        );
        for (const y of [lo, hi])
          s.box([dir * (u + 0.072), y, 0.042], [0.31, 0.119, 0.29], r.metal, Mat.Brass);
      }
      if (celestial) {
        s.group(T(0, hi * 0.879, 0.079, 0, PI / 2), () => {
          s.hoop(O, u * 0.653, 0.042, r.metal, Mat.Brass, 16, 5);
          s.hoop(O, u * 0.376, 0.029, 0xacc5ff, Mat.Light, 16, 5);
        });
        s.crystal([0, hi * 0.879, 0.141], 0.134, 0.549, 0x93d9ff, Mat.Crystal);
      } else {
        s.box([0, hi * 0.772, 0.088], [0.226, h * 0.274, 0.041], 0xffc763, Mat.Window);
        s.box([0, hi * 0.809, 0.106], [u, 0.093, 0.05], 0xffc763, Mat.Window);
      }
    });
  }
}

/** A pair of stocky smokestacks with separate collars and a firebrick rim. */
function flue(s: Sculpt, q: Solid) {
  const u = q.w / 2,
    h = q.h;
  s.lathe(
    O,
    [
      [0, u],
      [h * 0.13, u],
      [h * 0.55, u * 0.831],
      [h - 0.52, u * 0.703],
      [h - 0.317, u * 0.877],
      [h, u * 0.924],
    ],
    0x513744,
    Mat.Masonry,
    12,
    false,
    true,
    0x231928,
  );
  for (const [a, b] of [
    [0.145, 1.04],
    [0.552, 0.913],
    [0.937, 0.979],
  ]) {
    const y = h * a;
    s.cylinder([0, y, 0], u * b, 0.262, iron, Mat.Metal, 12);
    s.cylinder([0, y, 0], u * b + 0.034, 0.074, brass, Mat.Brass, 12);
  }
  s.cylinder([0, h + 0.016, 0], u * 0.678, 0.039, 0xf26a1e, Mat.Hot, 12);
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    s.rod(
      [u * 0.899 * sin(a), h * 0.239, u * 0.899 * cos(a)],
      [u * 0.804 * sin(a), h * 0.491, u * 0.804 * cos(a)],
      0.092,
      0xd54717,
      Mat.Hot,
      0.084,
      6,
    );
  }
}

/** Face the pressure dial outwards on a flange. Cool enamel and red
 * ticks separate the safe range from the hot end of the scale. */
function pressureDial(s: Sculpt, r: Region, angle: number) {
  cog(s, O, 1, iron, 14, 0.142);
  s.cylinder([0, 0.081, 0], 0.813, 0.115, r.metal, Mat.Brass, 24, 0.723);
  s.cylinder([0, 0.142, 0], 0.684, 0.037, ink, Mat.Metal, 24);
  const mark = (a: number, dist: number, y: number): V => [sin(a) * dist, y, -cos(a) * dist];
  const n = s.detail ? 18 : 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      a = (t - 0.5) * 4.476;
    s.rod(
      mark(a, i % 2 ? 0.524 : 0.403, 0.18),
      mark(a, 0.627, 0.18),
      0.038,
      t < 0.306 ? 0xfd5021 : 0x97eaff,
      Mat.Light,
      0.052,
      4,
    );
  }
  s.tri(
    mark(angle - PI / 2, 0.074, 0.227),
    mark(angle, 0.592, 0.227),
    mark(angle + PI / 2, 0.074, 0.227),
    0xffc566,
    Mat.Light,
  );
  s.cylinder([0, 0.235, 0], 0.099, 0.064, brass, Mat.Brass, 8);
  s.cylinder([0, 0.27, 0], 0.052, 0.025, r.light, Mat.Hot, 6);
}

function boiler(s: Sculpt, r: Region, q: Solid) {
  const { w, d, h } = q;
  const u = w * 0.5,
    v = d * 0.5;
  s.box([0, 0.561, 0], [w, 1.121, d], r.stone, Mat.Masonry, 0.135);
  s.lathe(
    O,
    [
      [0.68, u, v],
      [1.2, u * 1.011, v * 1.011],
      [h * 0.517, u * 0.904, v * 0.904],
      [h * 0.611, u, v],
      [h * 0.761, u * 0.886, v * 0.886],
      [h - 0.318, u, v],
    ],
    0x3c3453,
    Mat.Metal,
    12,
    false,
    true,
    0x9e5437,
    PI / 12,
  );
  for (const y of [1.137, h * 0.561, h * 0.66, h - 0.616]) {
    s.lathe(
      O,
      [
        [y - 0.167, u * 1.029, v * 1.029],
        [y + 0.176, u * 1.029, v * 1.029],
      ],
      iron,
      Mat.Metal,
      12,
      false,
      true,
      iron,
      PI / 12,
    );
    s.lathe(
      O,
      [
        [y - 0.048, u * 1.037, v * 1.037],
        [y + 0.072, u * 1.037, v * 1.037],
      ],
      r.metal,
      Mat.Brass,
      12,
      false,
      true,
      r.metal,
      PI / 12,
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    s.group(T(u * 0.956 * sin(a), 0, v * 0.956 * cos(a), a), () => {
      const span = min(u, v) * 0.38;
      const y = h * 0.341;
      s.box([0, y, 0], [span + 0.156, h * 0.324, 0.238], ink, Mat.Metal, 0.067);
      for (const d of [-1, 0, 1])
        s.box(
          [span * 0.307 * d, y, 0.111],
          [span * 0.196, h * 0.283, 0.082],
          d === 0 ? 0xff8723 : 0xee3916,
          Mat.Hot,
          0.038,
        );
      s.box([0, h * 0.789, 0.037], [span * 0.471, h * 0.14, 0.072], ink, Mat.Metal);
      if (i % 6 === 0) {
        const size = min(h * 0.173, span * 0.867);
        s.group(T(0, y, 0.192, 0, PI / 2, 0, size, 0.74, size), () =>
          pressureDial(s, r, 1.21 * cos(q.x + q.z + i)),
        );
      } else if (i % 3 !== 0) {
        s.rod(
          [span * 0.561, 0.51, 0.069],
          [span * 0.561, h - 0.288, 0.069],
          0.179,
          r.metal,
          Mat.Brass,
          0.152,
          8,
        );
        for (const y of [h * 0.22, h * 0.731])
          s.cylinder([span * 0.561, y, 0.069], 0.223, 0.166, iron, Mat.Metal, 8);
      }
    });
  }
  s.box([0, h - 0.187, 0], [w, 0.374, d], iron, Mat.Metal, 0.16);
  s.box([0, h - 0.028, 0], [w - 0.38, 0.061, d - 0.38], r.trim, Mat.Stone);
}

function loftHouse(s: Sculpt, r: Region, q: Solid, scene: Layout, overhead: boolean) {
  const { w, d, h } = q;
  s.box([0, h * 0.384, 0], [w, h * 0.768, d], 0xefbc83, Mat.Masonry, 0.088);
  faces(s, w, d, (span, i) => {
    if (!overhead) millwork(s, span, h * 0.743, i, scene, q);
    s.box([0, h * 0.709, 0.037], [span, 0.153, 0.316], wood, Mat.Wood);
    if (i % 2 === 0) {
      const high = h * 0.993;
      s.tri([-span * 0.51, h * 0.749, 0], [span * 0.51, h * 0.749, 0], [0, high, 0], wood, Mat.Wood);
      const rise = h * 0.217;
      const y = h * 0.741;
      for (const d of sides) {
        s.rod([d * span * 0.49, y, 0.021], [0, y + rise + 0.051, 0.021], 0.104, wood, Mat.Wood, 0.082, 5);
        s.tri(
          [d * span * 0.382, y + 0.044, 0.026],
          [d * span * 0.042, y + 0.044, 0.026],
          [d * span * 0.042, y + rise * 0.78, 0.026],
          0xe9b376,
          Mat.Stone,
        );
      }
      s.group(T(0, y + rise * 0.378, 0.083, 0, PI / 2), () => {
        const radius = min(0.312, rise * 0.309);
        s.cylinder(O, radius, 0.157, 0xffab57, Mat.Window, 10);
        s.ring([0, 0.086, 0], radius * 1.12, 0.069, r.metal, Mat.Brass, 10);
        s.box([0, 0.103, 0], [0.062, 0.07, radius * 2], wood, Mat.Wood);
      });
    }
  });
  const a = Math.atan2(h * 0.27, w * 0.5);
  const roofColor = [r.roof, 0x793f30, 0x384554, 0x2d5957][Math.round(Math.abs(q.x * 7 + q.z * 11)) % 4];
  for (const dir of sides)
    s.group(T(dir * w * 0.249, h * 0.87, 0, 0, 0, -dir * a), () => {
      s.box(O, [(w * 0.5) / cos(a) + 0.371, 0.188, d + 0.514], roofColor, Mat.Tile, 0.044);
      s.box([dir * ((w * 0.25) / cos(a) + 0.176), -0.058, 0], [0.159, 0.209, d + 0.578], r.metal, Mat.Brass);
    });
  s.box([0, h - 0.053, 0], [0.306, 0.218, d + 0.75], wood, Mat.Wood, 0.041);
}

function anchor(s: Sculpt, r: Region, q: Solid) {
  const { w, d, h } = q,
    u = w * 0.5,
    v = d * 0.5;
  s.box([0, 0.281, 0], [w, 0.562, d], r.roof, Mat.Stone, 0.091);
  s.lathe(
    O,
    [
      [0.441, u, v],
      [h * 0.361, u * 0.937, v * 0.922],
      [h * 0.481, u * 0.843, v * 0.861],
      [h * 0.632, u, v],
      [h - 0.281, u * 0.924, v * 0.906],
    ],
    0x241e43,
    Mat.Stone,
    8,
    false,
    true,
    0x553064,
    PI / 8,
  );
  faces(s, w, d, (span) => {
    for (const dir of sides) {
      const x = dir * span * 0.349;
      s.rod([x, 0.392, -0.21], [x * 0.757, h * 0.592, -0.076], 0.313, r.roof, Mat.Stone, 0.267, 5);
      s.rod([x * 0.757, h * 0.592, -0.076], [x, h - 0.297, -0.21], 0.277, r.trim, Mat.Stone, 0.144, 5);
      s.rod([x, 0.352, 0.057], [x * 0.752, h * 0.59, 0.148], 0.052, r.light, Mat.Window, 0.057, 5);
    }
    s.crystal([0, h * 0.55, -0.075], 0.308, h * 0.626, r.light, Mat.Crystal);
  });
  s.box([0, h - 0.181, 0], [w, 0.36, d], r.stone, Mat.Stone, 0.157);
  s.ring([0, h + 0.01, 0], min(u, v) * 0.811, 0.046, r.light, Mat.Light, 24);
}

function district(s: Sculpt, r: Region, q: Solid, map: number, overhead: boolean, scene: Layout) {
  const { w, d, h, landmark } = q;
  const timber = map === RegionId.BrasswaterMill || map === RegionId.GalehookIsles;
  const striking = landmark === 'chain';
  const base = timber ? blend(r.trim, 0xf6da94, 0.433) : r.stone;
  const cap = map === RegionId.CrownOfChains || map === RegionId.AshenFoundry ? r.roof : r.trim;
  const body =
    timber || map === RegionId.EmberfallKeep || map === RegionId.VerdantRuins ? h - 0.966 : h - 0.444;
  s.box([0, body * 0.5, 0], [w - 0.035, body, d - 0.035], base, Mat.Masonry, 0.072);
  s.box([0, 0.297, 0], [w + 0.143, 0.558, d + 0.143], tint(r.stone, 0.72), Mat.Stone, 0.066);
  if (body < h - 0.5) {
    s.box([0, body + 0.364, 0], [w - 0.414, 0.817, d - 0.414], r.roof, Mat.Tile);
    roof(s, r, q, h - 0.668);
  }
  s.box([0, h - 0.245, 0], [w + 0.087, 0.483, d + 0.087], cap, Mat.Stone, 0.043);
  s.box([0, h - 0.358, 0], [w + 0.103, 0.066, d + 0.103], r.metal, Mat.Brass);
  s.box(
    [0, h - 0.021, 0],
    [w - 0.52, 0.042, d - 0.52],
    timber ? wood : r.stone,
    timber ? Mat.DeckX : Mat.Ground,
    0.018,
  );
  if (overhead) return;
  faces(s, w, d, (span, side) => {
    if (span < 1.6 || h < 2.1) return;
    const width = span - 0.419;
    if (timber) millwork(s, width, body, side, scene, q);
    else if (map === RegionId.AshenFoundry || map === RegionId.CrownOfChains)
      vents(s, r, width, body, map, striking);
    else if (map === RegionId.HollowObservatory || map === RegionId.EmberfallKeep)
      gallery(s, r, width, body, map === RegionId.HollowObservatory);
    else {
      for (const dir of sides) {
        const x = dir * width * 0.277;
        s.rod([x, 0.451, 0.017], [0, body * 0.47, 0.017], 0.123, r.metal, Mat.Brass, 0.123, 6);
        s.rod([x, body - 0.267, 0.017], [0, body * 0.47, 0.017], 0.122, r.trim, Mat.Stone, 0.119, 6);
      }
      s.crystal([0, body * 0.47, 0.107], 0.321, h * 0.283, r.light, Mat.Crystal);
    }
    for (const dir of sides) {
      const x = dir * (span * 0.5 - 0.094);
      s.box(
        [x, body * 0.5, 0.014],
        [0.246, body, 0.179],
        timber ? wood : tint(r.trim, 0.81),
        timber ? Mat.Wood : Mat.Stone,
      );
      s.box([x, body - 0.209, 0.021], [0.389, 0.217, 0.254], r.metal, Mat.Brass);
    }
    if (map === RegionId.CrownOfChains && striking)
      s.group(T(0, body * 0.622, 0.23, 0, PI / 2), () => cog(s, O, 1.26, r.metal, 14, 0.317));
    if ((map === RegionId.CrownOfChains || map === RegionId.EmberfallKeep) && span > 5.6 && side % 2 === 0)
      banner(s, [0, body - 0.139, 0.249], 0, r.cloth, min(3.28, body * 0.72), 1.21, r.metal);
  });
}

// A recessed star chart between the Observatory's marble piers.
function constellation(s: Sculpt, span: number, h: number, odd: boolean) {
  const w = min(0.431, span * 0.433);
  const mid = h * 0.498;
  const half = min(h * 0.24, 1.738);
  const lo = mid - half,
    hi = mid + half;
  const cap: V = [0, hi, 0];
  const c = odd ? 0x3e84cc : 0x996cda;
  s.quad([-w, lo, 0], [w, lo, 0], [w, hi - 0.423, 0], [-w, hi - 0.423, 0], 0x1b214b, Mat.Stone);
  s.tri([-w, hi - 0.423, 0], cap, [w, hi - 0.423, 0], 0x1b214b, Mat.Stone);
  s.box([0, lo, 0.027], [2 * w + 0.064, 0.089, 0.092], brass, Mat.Brass);
  for (const d of sides) {
    s.line([[d * w, lo, 0], [d * w, hi - 0.423, 0], cap], 0.032, brass, Mat.Brass, 4);
    s.tri([0, mid + 0.117, 0.043], [w * 0.551 * d, mid - 0.296, 0.043], [0, lo + 0.14, 0.043], c, Mat.Window);
  }
  s.crystal([0, mid + 0.365, 0.097], 0.122, 0.327, 0xffd260, Mat.Brass);
}

function rotunda(s: Sculpt, r: Region, q: Solid, map: number) {
  const u = q.w / 2,
    v = q.d / 2,
    h = q.h;
  const temple = map === RegionId.HollowObservatory;
  const wind = map === RegionId.GalehookIsles;
  const wall = temple ? 0x524772 : wind ? 0xffdda0 : 0x452a35;
  const trim = temple ? r.trim : wind ? wood : iron;
  const mat = wind ? Mat.Wood : temple ? Mat.Stone : Mat.Metal;
  const n = temple ? 10 : 8;
  s.lathe(
    O,
    [
      [0, u, v],
      [0.378, u, v],
      [0.596, u * 0.914, v * 0.914],
      [h - 0.732, u * 0.877, v * 0.877],
      [h - 0.294, u, v],
      [h, u, v],
    ],
    wall,
    Mat.Masonry,
    n,
    false,
    true,
    r.trim,
    PI / n,
  );
  for (const [y, factor] of [
    [0.33, 1.04],
    [h - 0.682, 0.966],
    [h - 0.262, 1.072],
  ]) {
    const a = u * factor,
      b = v * factor;
    s.lathe(
      O,
      [
        [y - 0.109, a, b],
        [y + 0.062, a, b],
      ],
      trim,
      mat,
      n,
      false,
      true,
      trim,
      PI / n,
    );
    s.lathe(
      O,
      [
        [y + 0.036, a + 0.052, b + 0.052],
        [y + 0.111, a + 0.052, b + 0.052],
      ],
      r.metal,
      Mat.Brass,
      n,
      false,
      true,
      r.metal,
      PI / n,
    );
  }
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    const c = sin(a) * u,
      k = cos(a) * v;
    if (temple && (s.detail || !(i % 2))) {
      // Place each inset between columns along the ellipse normal.
      const t = a + PI / n;
      const yaw = Math.atan2(sin(t) / u, cos(t) / v);
      s.group(T(sin(t) * u * 0.923, 0, cos(t) * v * 0.923, yaw), () =>
        constellation(s, min(u, v) * 0.562, h, !!(i % 2)),
      );
    }
    s.group(T(c * 0.89, 0, k * 0.89, a), () => {
      if (temple) {
        s.rod([0, 0.366, 0], [0, h - 0.472, 0], 0.18, r.trim, Mat.Stone, 0.141, 7);
        s.cylinder([0, h - 0.829, 0], 0.247, 0.228, r.metal, Mat.Brass, 8);
        s.crystal([0, h * 0.588, 0.167], 0.114, 0.647, r.light, Mat.Window);
        for (const y of [0.646, h * 0.42, h - 1.071])
          s.cylinder([0, y, 0], 0.206, 0.073, brass, Mat.Brass, 8);
      } else if (wind) {
        s.rod([0, 0.342, 0], [0, h - 0.557, -0.131], 0.141, wood, Mat.Wood, 0.102, 6);
        s.box([0, h * 0.612, 0.018], [0.415, 0.887, 0.129], ink, Mat.Wood);
        s.box([0, h * 0.617, 0.089], [0.29, 0.681, 0.09], 0xff9148, Mat.Window);
      } else {
        s.rod([0, 0.624, -0.108], [0, h - 0.57, -0.106], 0.211, iron, Mat.Metal, 0.164, 7);
        s.box([0, h * 0.536, 0.076], [0.239, h * 0.454, 0.086], 0xf1843e, Mat.Window);
        for (let j = 0; j < 4; j++)
          s.box([0, h * (0.364 + 0.114 * j), 0.137], [0.373, 0.082, 0.081], iron, Mat.Metal);
      }
    });
  }
  if (temple) s.ring([0, h + 0.016, 0], min(u, v) * 0.728, 0.046, r.light, Mat.Light, 28);
  else if (!wind)
    faces(s, q.w, q.d, () => {
      s.group(T(0, h * 0.633, 0.162, 0, PI / 2), () => cog(s, O, 0.811, r.metal, 13, 0.229));
    });
}

function orrery(s: Sculpt, r: Region, q: Solid) {
  const { h, w, d } = q;
  const radius = min(w, d) * 0.5;
  s.lathe(
    O,
    [
      [0, radius],
      [0.48, radius],
      [0.82, radius * 0.861],
      [h * 0.47, radius * 0.593],
      [h - 0.51, radius * 0.861],
      [h - 0.27, radius],
    ],
    r.roof,
    Mat.Stone,
    16,
    false,
    true,
    r.trim,
  );
  for (const [y, u] of [
    [0.433, radius],
    [0.689, radius * 0.951],
    [h - 0.582, radius * 0.879],
  ]) {
    s.cylinder([0, y, 0], u + 0.061, 0.164, brass, Mat.Brass, 24);
    s.cylinder([0, y + 0.016, 0], u + 0.071, 0.032, edge, Mat.Light, 24);
  }
  for (let i = 0; i < 12; i++) {
    s.group(T(0, 0, 0, (i * TAU) / 12), () => {
      s.rod([0, 0.31, radius * 0.905], [0, h - 0.311, radius * 0.897], 0.183, r.trim, Mat.Stone, 0.151, 8);
      s.crystal([0, h * 0.553, radius * 0.91], 0.173, 0.637, 0x9aa9ff, Mat.Crystal);
    });
  }
  s.box([0, h - 0.151, 0], [w, 0.302, d], r.trim, Mat.Ground, 0.116);
  s.ring([0, h + 0.011, 0], radius * 0.869, 0.078, r.metal, Mat.Brass, 36);
  s.ring([0, h + 0.016, 0], radius * 0.77, 0.043, r.light, Mat.Light, 36);
}

export function landmark(s: Sculpt, r: Region, q: Solid, map: number, overhead: boolean, scene: Layout) {
  if (
    q.landmark === 'mast' ||
    q.landmark === 'chain' ||
    (map === RegionId.HollowObservatory && q.landmark === 'ward' && max(q.w, q.d) < 8)
  )
    return rotunda(s, r, q, map);
  if (q.landmark === 'kiln') return boiler(s, r, q);
  if (q.landmark === 'flue') return flue(s, q);
  if (q.landmark === 'gable') return loftHouse(s, r, q, scene, overhead);
  if (q.landmark === 'rift' || (map === RegionId.RiftNexus && q.landmark === 'ward')) return anchor(s, r, q);
  if (q.landmark === 'terrace') return chartDeck(s, q);

  if (q.kind === 'platform' || q.landmark === 'spire' || q.landmark === 'cliff') return outcrop(s, r, q, map);
  if (q.landmark === 'grove') return elder(s, r, q, overhead);
  if (q.landmark === 'lens') return orrery(s, r, q);
  if (q.landmark === 'arcade') {
    const { w, d, h } = q;
    s.box([0, h * 0.5, 0], [w, h, d], r.stone, Mat.Masonry);
    s.box([0, h - 0.102, 0], [w + 0.066, 0.205, d + 0.066], r.trim, Mat.Ground);
    for (const dir of sides)
      s.group(T(0, 0.162, dir * (d * 0.5 - 0.099)), () => {
        s.box(O, [w, 0.322, 0.281], r.roof, Mat.Stone);
        s.box([0, 0.121, 0], [w, 0.079, 0.311], r.metal, Mat.Brass);
      });
    return;
  }
  district(s, r, q, map, overhead, scene);
}
