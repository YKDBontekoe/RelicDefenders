import { RegionId } from '../../../../packages/content/ids';
import { inField } from '../../../../packages/content/footprint';
import { bracket, street, threshold, shutters } from './frontage';
import type { Layout, Solid } from '../../../../packages/content/layout';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  O,
  PI,
  TAU,
  sin,
  cos,
  abs,
  tint,
  blend,
  min,
  max,
  sides,
  random,
} from '../core/sculpt';
import { wood, iron, brass, ink } from '../actors/weapons';
import { banner } from './landscape';

const limestone = 0xd7cbb2;
const beams = 0x5d3830;
const slate = 0x244562;

/** Leaded window under a cut stone arch. This is a shallow recess in a
 * solid wall. The tall, open arcades are separate, walkable geometry. */
function lancet(s: Sculpt, width: number, h: number, light: number, round = false) {
  const u = width * 0.5,
    top = h - u * 1.35;
  const n = s.detail ? 8 : 4;
  const arc = (a: number, r: number, z: number): V => [sin(a) * r, top + cos(a) * r * 1.35, z];
  const base: V = [0, top, 0.048];
  s.quad([-u, 0, 0.048], [u, 0, 0.048], [u, top, 0.048], [-u, top, 0.048], light, Mat.Window);
  for (let i = 0; i < n; i++) {
    const a = PI * (i / n - 0.5),
      b = a + PI / n;
    s.tri(base, arc(a, u, 0.048), arc(b, u, 0.048), light, Mat.Window);
    s.quad(
      arc(a, u, 0.059),
      arc(b, u, 0.059),
      arc(b, u + 0.115, 0.098),
      arc(a, u + 0.115, 0.098),
      i % 2 ? limestone : 0xc2b298,
      Mat.Stone,
    );
  }
  for (const d of sides) {
    s.box([(u + 0.049) * d, top * 0.5, 0.064], [0.112, top, 0.138], limestone, Mat.Stone);
    if (round) s.rod([0, h * 0.36, 0.08], [d * u, h * 0.67, 0.08], 0.022, beams, Mat.Wood, 0.024, 4);
  }
  s.box([0, -0.074, 0.042], [width + 0.378, 0.156, 0.262], limestone, Mat.Stone);
  s.box([0, h * 0.5, 0.071], [0.056, h, 0.068], beams, Mat.Wood);
  s.box([0, top * 0.72, 0.076], [width, 0.068, 0.071], beams, Mat.Wood);
}

// An eight-sided section lets the apse and the inn flare out over their
// footings, with a precise full-size, level slab at the height heroes stand on.
function cut(u: number, v: number, y: number, notch: number): V[] {
  return [
    [-u + notch, y, v],
    [u - notch, y, v],
    [u, y, v - notch],
    [u, y, -v + notch],
    [u - notch, y, -v],
    [-u + notch, y, -v],
    [-u, y, -v + notch],
    [-u, y, v - notch],
  ];
}
function deck(s: Sculpt, q: Solid, stone: number, material: typeof Mat.Ground | typeof Mat.Floor) {
  const a = q.w * 0.5,
    b = q.d * 0.5;
  s.loft([cut(a + 0.06, b + 0.06, q.h - 0.151, 0.246), cut(a, b, q.h, 0.062)], stone, material);
}

/** The astronomical clock is recognizable across the moat through the
 * skywalk. Each spoke and brass hand lies in its own depth plane. */
function sunClock(s: Sculpt, r: Region, q: Solid) {
  const u = q.w / 2,
    v = q.d / 2,
    h = q.h;
  s.loft(
    [
      cut(u, v, 0, 0.45),
      cut(u, v, 0.44, 0.55),
      cut(u - 0.18, v - 0.16, 0.57, 0.45),
      cut(u - 0.18, v - 0.16, h - 0.7, 0.45),
    ],
    0x655157,
    Mat.Masonry,
    false,
    true,
    0xc0ad8e,
  );
  for (const side of sides) {
    s.group(T(0, 0, (v - 0.16) * side, side === 1 ? 0 : PI), () => {
      s.group(T(0, h * 0.49, 0.052, 0, PI / 2), () => {
        s.cylinder(O, 1.203, 0.132, slate, Mat.Stone, 24);
        for (const [rad, w, c] of [
          [1.204, 0.068, limestone],
          [1.075, 0.054, brass],
          [0.763, 0.032, r.metal],
        ])
          s.ring([0, 0.081, 0], rad, w, c, Mat.Brass, 32);
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12;
          s.group(T(0, 0.089, 0, a), () => {
            s.tri(
              [-0.133, 0, 0.323],
              [0.133, 0, 0.323],
              [0, 0, 0.672],
              i % 2 ? 0xffcd6c : 0xed963a,
              Mat.Window,
            );
            s.box([0, 0, 0.892], [i % 3 ? 0.058 : 0.104, 0.036, i % 3 ? 0.115 : 0.172], limestone, Mat.Brass);
          });
        }
        s.cylinder([0, 0.109, 0], 0.327, 0.049, 0xffb836, Mat.Window, 16);
        for (const [x, z] of [
          [0.517, -0.519],
          [-0.486, -0.113],
        ])
          s.rod([0, 0.172, 0], [x, 0.172, z], 0.086, iron, Mat.Metal, 0.022, 6);
        s.cylinder([0, 0.195, 0], 0.11, 0.083, brass, Mat.Brass, 10);
      });
      for (const d of sides) {
        const x = d * (u - 0.516);
        s.lathe(
          [x, 0, -0.319],
          [
            [0, 0.589],
            [0.424, 0.56],
            [0.622, 0.417],
            [h - 0.918, 0.451],
            [h - 0.742, 0.587],
            [h - 0.521, 0.571],
          ],
          r.stone,
          Mat.Masonry,
          10,
          false,
          true,
          limestone,
        );
        s.lathe(
          [x, h - 0.556, -0.319],
          [
            [0, 0.672],
            [0.082, 0.625],
            [0.458, 0.236],
          ],
          r.roof,
          Mat.Tile,
          10,
        );
        s.cylinder([x, h - 0.619, -0.319], 0.602, 0.119, r.metal, Mat.Brass, 10);
        s.crystal([x, h * 0.463, 0.147], 0.138, 0.893, 0xffbc64, Mat.Window);
      }
    });
    s.group(T((u - 0.17) * side, 0.881, 0, (side * PI) / 2), () => lancet(s, 0.649, 1.553, r.light));
  }
  s.loft(
    [
      cut(u + 0.08, v + 0.08, h - 0.695, 0.463),
      cut(u + 0.07, v + 0.07, h - 0.589, 0.471),
      cut(u - 0.282, v - 0.272, h - 0.167, 0.312),
    ],
    r.roof,
    Mat.Tile,
    false,
    true,
    slate,
  );
  deck(s, q, r.trim, Mat.Ground);
  s.ring([0, h + 0.012, 0], 0.983, 0.066, r.metal, Mat.Brass, 24);
  s.ring([0, h + 0.013, 0], 0.864, 0.029, slate, Mat.Stone, 24);
}

function timberBay(
  s: Sculpt,
  w: number,
  h: number,
  seed: number,
  decorate?: (x: number, index: number, count: number) => boolean,
) {
  const bays = max(1, Math.floor(w / 2.09)),
    span = w / bays;
  const heat = [0xf1ad61, 0x964528, 0xffcb76, 0x995435, 0xffba57];
  s.box([0, h * 0.52, 0.015], [w, h * 0.959, 0.096], seed % 2 ? 0xe8c69b : 0xe1b580, Mat.Stone);
  for (const y of [0.105, h - 0.156]) s.box([0, y, 0.077], [w + 0.08, 0.176, 0.188], beams, Mat.Wood);
  for (let i = 0; i <= bays; i++) {
    const x = -w * 0.5 + i * span;
    s.box([x, h * 0.5, 0.089], [0.136, h, 0.154], beams, Mat.Wood);
    if (i === bays) break;
    if (decorate?.(x + span * 0.5, i, bays)) continue;
    s.group(T(x + span * 0.5, 0, 0.087), () => {
      const u = min(0.547, span * 0.263);
      if ((i + seed) % 4 === 0) {
        for (const d of sides)
          s.rod([0, 0.19, 0.04], [span * 0.45 * d, h - 0.15, 0.04], 0.097, beams, Mat.Wood, 0.093, 5);
        s.crystal([0, h * 0.516, 0.079], 0.187, 0.588, brass, Mat.Brass);
      } else {
        const hi = h * 0.821,
          lo = h * 0.252;
        s.box([0, (hi + lo) / 2, 0.057], [2 * u, hi - lo + 0.13, 0.103], beams, Mat.Wood);
        for (const d of sides) {
          s.box(
            [d * 0.488 * u, (hi + lo) * 0.5, 0.117],
            [0.81 * u, hi - lo - 0.1, 0.029],
            heat[(i + seed) % heat.length],
            Mat.Window,
          );
          if (s.detail)
            s.rod(
              [u * d, 0.103, 0.071],
              [span * 0.42 * d, h * 0.527, 0.052],
              0.073,
              wood,
              Mat.Wood,
              0.062,
              5,
            );
        }
        s.box([0, h * 0.587, 0.142], [2 * u, 0.068, 0.077], beams, Mat.Wood);
        s.box([0, lo - 0.105, 0.134], [2 * u + 0.25, 0.13, 0.256], wood, Mat.Wood);
        if (decorate && s.detail && span > 2.31 && h > 1.46)
          shutters(s, u + 0.05, (lo + hi) / 2, hi - lo + 0.075, i + seed);
      }
    });
  }
}

/** Front of a slate dormer, in the local frame of the roof slope. */
function dormer(s: Sculpt, x: number, y: number, k: number) {
  s.group(T(x, y, 0.111, 0, 0, 0, k), () => {
    s.tri([-0.705, 0, 0], [0.705, 0, 0], [0, 0.965, 0], 0xe9c69c, Mat.Stone);
    for (const dir of sides) {
      const a: V = [0.79 * dir, -0.07, 0.096],
        b: V = [0, 1.021, 0.096];
      s.quad(a, b, [0, 1.021, -0.79], [a[0], -0.07, -0.79], slate, Mat.Tile);
      s.rod(a, b, 0.072, wood, Mat.Wood, 0.062, 5);
    }
    s.box([0, 0.235, 0.026], [0.381, 0.425, 0.046], beams, Mat.Wood);
    s.box([0, 0.235, 0.065], [0.266, 0.333, 0.032], 0xffc284, Mat.Window);
    s.box([0, 0.235, 0.104], [0.052, 0.423, 0.034], wood, Mat.Wood);
  });
}

/** A deep eave over the wall walk. Dormers face into the courtyard, and
 * the highest portions of the roofs continue *outside* the playable wall. */
function burgh(s: Sculpt, r: Region, q: Solid, overhead: boolean, scene: Layout) {
  const { w, d, h } = q;
  const u = w * 0.5,
    v = d * 0.5;
  const fortress = h > 6 && w < 4.5;
  const stone = fortress ? 0x7f8497 : 0x9b9391;
  const roof = blend(slate, r.roof, q.x < 0 ? 0.36 : 0.9);
  const eave = h - min(h * 0.319, 1.35);
  const band = fortress ? eave - 0.826 : eave * 0.407;
  const seed = Math.floor(abs(q.x * 51 + q.z * 117));
  const radius = min(0.649, min(w, d) * 0.164);
  s.loft(
    [
      cut(u, v, -0.035, radius),
      cut(u, v, 0.395, radius),
      cut(u - 0.148, v - 0.148, 0.643, radius),
      cut(u - 0.148, v - 0.148, band + 0.031, radius),
    ],
    tint(stone, 0.691),
    Mat.Masonry,
    false,
    true,
    stone,
  );
  s.loft(
    [cut(u - 0.086, v - 0.086, band, radius), cut(u - 0.098, v - 0.098, eave + 0.028, radius)],
    fortress ? r.stone : 0xd9b782,
    fortress ? Mat.Masonry : Mat.Stone,
  );
  s.loft(
    [
      cut(u + 0.201, v + 0.201, eave - 0.066, radius),
      cut(u + 0.217, v + 0.217, eave + 0.061, radius),
      cut(u - 0.101, v - 0.101, eave + 0.279, radius),
      cut(u - 0.344, v - 0.344, h - 0.157, radius * 0.57),
    ],
    roof,
    Mat.Tile,
    false,
    true,
    tint(roof, 1.2),
  );
  deck(s, q, fortress ? 0xafaa9d : 0xbba48a, Mat.Ground);
  // Side piers and miniature round watch turrets give the corners a
  // different contour from the plan, without raising the deck collision.
  for (const x of sides)
    for (const z of sides) {
      const p: V = [x * (u - radius * 0.84), 0, z * (v - radius * 0.84)];
      const radial = radius * 1.05;
      s.lathe(
        p,
        [
          [-0.024, radial],
          [0.392, radial],
          [0.554, radial * 0.849],
          [eave * 0.861, radial * 0.794],
          [eave - 0.19, radial * 1.034],
          [eave + 0.04, radial],
        ],
        r.stone,
        Mat.Masonry,
        8,
        false,
        true,
        limestone,
      );
      s.cylinder([p[0], 0.436, p[2]], radial + 0.025, 0.113, r.trim, Mat.Stone, 8);
      s.cylinder([p[0], eave - 0.166, p[2]], radial + 0.087, 0.124, limestone, Mat.Stone, 8);
      s.lathe(
        [p[0], eave, p[2]],
        [
          [0, radial * 1.26],
          [0.063, radial * 1.22],
          [(h - eave) * 0.585, radial * 0.694],
          [h - eave - 0.079, radial * 0.4],
        ],
        roof,
        Mat.Tile,
        8,
      );
    }
  for (let i = 0; i < 4; i++) {
    const a = PI * i * 0.5;
    const reach = i % 2 ? u : v,
      span = (i % 2 ? d : w) - 2 * radius;
    const inside = q.x * sin(a) + q.z * cos(a);
    const inward = inside < 4;
    s.group(T(sin(a) * reach, 0, cos(a) * reach, a), () => {
      // The top border traces the actual wall walk in the tactical view.
      s.box([0, h + 0.006, -0.119], [span + 0.483, 0.012, 0.074], r.metal, Mat.Brass);
      if (
        overhead ||
        (inside > 17 && !inField(scene, q.x + sin(a) * (reach + 0.5), q.z + cos(a) * (reach + 0.5)))
      )
        return;
      s.box([0, eave - 0.074, 0.084], [span + 0.113, 0.138, 0.222], beams, Mat.Wood);
      s.box([0, eave + 0.023, 0.184], [span + 0.163, 0.071, 0.097], r.metal, Mat.Brass);
      if (fortress) {
        const n = max(1, Math.floor(span / 2.34));
        for (let k = 0; k < n; k++) {
          const x = ((k + 0.5) / n - 0.5) * span;
          const apron = street(scene, q, i, x);
          if (!apron) continue;
          if (inward && k === Math.floor(n / 2) && n >= 3 && apron.door && apron.sill < 0.1) {
            s.group(T(x, apron.sill, 0), () => threshold(s, seed + i, band, false));
          } else if (apron.sill < 1.1)
            s.group(T(x, 1.122, -0.158), () =>
              lancet(s, 0.738, 2.1, (seed + k) % 5 ? 0xeda14b : 0x6a4837, true),
            );
          s.box([x, band + 0.464, 0.022], [0.47, 0.429, 0.285], limestone, Mat.Stone);
          s.box([x, band + 0.483, 0.171], [0.153, 0.29, 0.031], ink, Mat.Stone);
        }
        if (s.detail && inward && span > 5.5) banner(s, [0, band, 0.138], 0, r.cloth, 1.844, 1.071, r.metal);
      } else {
        let entry = Infinity;
        s.group(T(0, band, -0.074), () =>
          timberBay(s, span, eave - band, (seed + i) % 33, (x, j, n) => {
            const apron = street(scene, q, i, x);
            if (!apron || apron.sill > band + (eave - band) * 0.15) {
              // A gallery or a high bank can hide the lower storey.
              // Flush timber braces still read above it from the stairs.
              for (const d of sides)
                s.rod(
                  [x + d * ((span / n) * 0.45), 0.136, 0.076],
                  [x - d * ((span / n) * 0.45), eave - band - 0.123, 0.076],
                  0.085,
                  beams,
                  Mat.Wood,
                  0.087,
                  4,
                );
              return true;
            }
            if (
              !apron.door ||
              !inward ||
              eave - apron.sill < 2.39 ||
              j !== Math.floor((n - 1 + (seed % 2)) / 2)
            )
              return false;
            entry = x;
            s.group(T(x, apron.sill - band, 0.093), () => {
              threshold(s, seed + i, eave - apron.sill);
              if (s.detail && eave - apron.sill > 2.97 && span / n > 2.36) bracket(s, 2.184);
            });
            return true;
          }),
        );
        const count = Math.floor(span / 2.67);
        if (band > 1.41)
          for (let k = 0; k < count; k++) {
            const x = ((k + 0.5 - count * 0.5) * span) / count;
            const apron = street(scene, q, i, x);
            if (!apron || apron.sill > 0.39 || abs(x - entry) < 1.17) continue;
            s.group(T(x, 0.567, -0.166), () =>
              lancet(s, 0.417, band - 0.692, (k + seed) % 2 ? r.light : 0x734827),
            );
          }
      }
      if (span > 2.19 && (!fortress || i % 2 === 0)) {
        const n = Math.ceil((span - 0.911) / 4.63);
        for (let k = 0; k < n; k++)
          dormer(s, ((k + 0.5 - n / 2) * span) / n, eave + 0.091, min(0.944, h - eave - 0.178));
      }
    });
  }
  if (overhead) return;
  // Bakery flues and a staggered row of slate townhouses beyond the last
  // wall. Neither the weather vanes nor the ridges cross any buildable roof.
  const north = abs(q.z) + v > 23.97;
  const east = abs(q.x) + u > 23.97;
  if (!north && !east) return;
  // Additional houses only belong in non-playable land. Probe the entire
  // row, including its gables, before adding any facade beyond the ward.
  const a = north ? (q.z > 0 ? 0 : PI) : (Math.sign(q.x) * PI) / 2;
  const edge = north ? v : u;
  const length = north ? w : d;
  const n = Math.max(1, Math.round(length / 4.64));
  for (let offset = -length / 2; offset <= length / 2 + 0.5; offset += 0.5)
    for (const distance of [0.35, 1.5, 2.7, 4.4]) {
      if (
        inField(
          scene,
          q.x + sin(a) * (edge + distance) + cos(a) * offset,
          q.z + cos(a) * (edge + distance) - sin(a) * offset,
          -0.3,
        )
      )
        return;
    }
  s.group(T(sin(a) * edge, 0, cos(a) * edge, a), () => {
    for (let i = 0; i < n; i++) {
      const span = length / n;
      const apex = h + 1.41 + 0.436 * ((i + seed) % 4);
      const ridge = apex + min(2.94, span * 0.475);
      s.group(T((i + 0.5 - n * 0.5) * span, 0, 2.316), () => {
        const x = span * 0.5 - 0.056;
        s.box([0, (h + apex) * 0.5 - 0.808, 0], [2 * x, apex - h + 1.659, 3.682], 0xd8bc99, Mat.Stone);
        const tile = (i + seed) % 3 === 1 ? 0x964631 : roof;
        const face: V = [0, ridge, -1.876];
        s.tri([-x, apex, -1.876], [x, apex, -1.876], face, 0xe5bc8a, Mat.Stone);
        s.group(T(0, h, -1.867, PI), () => timberBay(s, span - 0.198, apex - h, seed + i));
        for (const z of sides) {
          const X = z * (x + 0.138);
          s.quad(
            [X, apex - 0.244, -2.208],
            [0, ridge, -2.208],
            [0, ridge, 2.134],
            [X, apex - 0.244, 2.134],
            tile,
            Mat.Tile,
          );
          s.rod([X, apex - 0.244, -2.21], [0, ridge, -2.21], 0.112, wood, Mat.Wood, 0.134, 5);
          s.rod(
            [0, apex, -1.957],
            [z * x * 0.543, apex + (ridge - apex) * 0.348, -1.957],
            0.087,
            beams,
            Mat.Wood,
            0.067,
            5,
          );
        }
        s.rod([0, ridge, -2.31], [0, ridge, 2.271], 0.15, r.metal, Mat.Brass, 0.139, 6);
        s.box([0, (ridge + apex) * 0.5, -1.977], [0.134, ridge - apex, 0.153], beams, Mat.Wood);
        if ((seed + i) % 2 === 0) {
          s.box([x * 0.616, ridge - 0.216, 0.752], [0.672, 2.434, 0.707], 0x825448, Mat.Masonry, 0.043);
          s.box([x * 0.616, ridge + 0.928, 0.752], [0.743, 0.271, 0.786], limestone, Mat.Stone);
          s.box([x * 0.616, ridge + 1.073, 0.752], [0.39, 0.031, 0.433], iron, Mat.Stone);
        }
      });
    }
  });
}

/** Verdant shrine built around a ring of worn, tapered columns and a
 * suspended petal gem. Independent vines climb around just one face. */
function shrine(s: Sculpt, r: Region, q: Solid, overhead: boolean) {
  const u = q.w * 0.5,
    v = q.d * 0.5,
    h = q.h;
  const rng = random(827 + Math.round(q.x * q.z * 37));
  const moss = tint(r.tree, 0.734);
  const stone = blend(r.stone, r.trim, 0.257);
  const small = q.w < 3.2;
  s.loft(
    [cut(u, v, -0.071, 0.413), cut(u, v, 0.231, 0.465), cut(u - 0.231, v - 0.227, 0.371, 0.449)],
    0x54645d,
    Mat.Masonry,
    false,
    true,
    r.trim,
  );
  s.lathe(
    O,
    [
      [0.25, u * 0.873, v * 0.859],
      [0.64, u * 0.787, v * 0.743],
      [h * 0.577, u * 0.729, v * 0.676],
      [h - 0.559, u * 0.873, v * 0.803],
    ],
    0x434a46,
    Mat.Stone,
    10,
    false,
    true,
    stone,
  );
  const crown = h - 0.63;
  s.loft(
    [
      cut(u - 0.133, v - 0.133, crown, 0.586),
      cut(u + 0.021, v + 0.028, h - 0.424, 0.384),
      cut(u - 0.038, v - 0.04, h - 0.137, 0.329),
    ],
    r.trim,
    Mat.Stone,
    false,
    true,
    moss,
  );
  deck(s, q, r.turf, Mat.Floor);
  const radius = min(u, v);
  for (const sign of sides)
    s.ring([0, h + 0.009, 0], radius * (0.656 + 0.071 * sign), 0.047, r.trim, Mat.Stone, 14);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    const reach = i % 2 ? u : v,
      width = i % 2 ? v : u;
    s.group(T(0, 0, 0, a), () => {
      const x = width - 0.359;
      const z = reach - 0.36;
      const p: V = [x, 0.302, z];
      s.lathe(
        p,
        [
          [0, 0.437],
          [0.276, 0.46],
          [0.398, 0.34],
          [crown - 0.749, 0.282],
          [crown - 0.592, 0.426],
          [crown - 0.175, 0.523],
        ],
        r.stone,
        Mat.Stone,
        9,
        false,
        true,
        r.trim,
      );
      s.cylinder([x, crown - 0.227, z], 0.421, 0.106, r.metal, Mat.Brass, 10);
      s.cylinder([x, 0.754, z], 0.354, 0.068, moss, Mat.Stone, 9);
      if (overhead) return;
      const y = h * 0.491;
      s.group(T(0, y, reach * 0.828, 0, PI / 2), () => {
        const width = min(0.722, radius * 0.445);
        s.ring(O, width, 0.1, stone, Mat.Stone, 12);
        for (let j = 0; j < 6; j++) {
          const a = (j * PI) / 3;
          s.group(T(0, 0, 0, a), () => {
            s.tri(
              [-0.143, 0.064, width * 0.677],
              [0, 0.109, width * 1.279],
              [0.143, 0.064, width * 0.677],
              j % 2 ? r.metal : r.trim,
              Mat.Stone,
            );
          });
        }
        s.oval([0, 0.021, 0], [width * 0.702, 0.251, width * 0.702], moss, Mat.Leaf, 8, 4);
        s.oval([0, 0.114, 0], [width * 0.36, 0.257, width * 0.36], r.light, Mat.Window, 8, 4);
      });
      const n = small ? 5 : 7;
      for (let j = 0; j < n; j++) {
        const len = 0.21 + rng() * (j % 3 === 0 ? 1.27 : 0.66);
        const px = (rng() - 0.5) * width * 1.875;
        const pz = reach + 0.044;
        const c = blend(r.tree, moss, rng());
        const bud: V = [px, h - 0.177, pz];
        const tip: V = [px + 0.094, h - len - 0.212, pz - 0.104];
        s.tri([px - 0.208, h - 0.149, pz], [px + 0.214, h - 0.201, pz], tip, c, Mat.Leaf);
        if (!s.detail) continue;
        s.rod(bud, tip, 0.037, moss, Mat.Wood, 0.016, 4);
        for (let k = 0; k < 4; k++) {
          const from: V = [px + 0.013 * k, h - 0.27 - len * k * 0.212, pz + 0.014];
          s.tri(
            from,
            [from[0] + (k % 2 ? -0.21 : 0.167), from[1] - 0.061, pz + 0.08],
            [from[0] + 0.021, from[1] - 0.232, pz + 0.045],
            k % 2 ? c : r.tree,
            Mat.Leaf,
          );
        }
        if (j % 3 === 0) s.oval([px, h - 0.176, pz], [0.123, 0.094, 0.1], r.leaves, Mat.Leaf, 6, 3);
      }
    });
  }
}

export function keepWard(s: Sculpt, r: Region, q: Solid, map: number, overhead: boolean, scene: Layout) {
  if (map === RegionId.VerdantRuins) shrine(s, r, q, overhead);
  else if (q.x === 0 && q.z === 13) sunClock(s, r, q);
  else burgh(s, r, q, overhead, scene);
}
