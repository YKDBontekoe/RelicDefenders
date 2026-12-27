import type { Stage, Environment } from './pipeline';
import type { Region } from './regions';
import type { Solid, Layout, Water } from '../../../packages/content/layout';
import { beneath, waterAt } from '../../../packages/content/layout';
import type { Snapshot } from '../../../packages/sim/types';
import type { Director } from './camera';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  O,
  sin,
  cos,
  min,
  hypot,
  sides,
  sum,
  random,
  lerp,
  clamp,
  tint,
  blend,
  atan2,
} from './sculpt';
import { wood, iron, bolt } from './weapons';
import { band } from './ambient';
import { tuft, boulder } from './landscape';
import { steps } from './locomotion';

function bollard(s: Sculpt, r: Region, p: V, tall = false) {
  const h = tall ? 0.672 : 0.299;
  s.group(T(...p), () => {
    s.lathe(
      O,
      [
        [-0.141, 0.186],
        [0.035, 0.188],
        [0.08, 0.14],
        [h, 0.105],
        [h + 0.032, 0.163],
        [h + 0.083, 0.159],
      ],
      r.stone,
      Mat.Stone,
      8,
      false,
      true,
      r.trim,
    );
    s.cylinder([0, h + 0.029, 0], 0.172, 0.044, r.metal, Mat.Brass, 8);
    s.lathe(
      [0, h + 0.112, 0],
      [
        [-0.04, 0.132],
        [0.113, 0.008],
      ],
      r.roof,
      Mat.Tile,
      8,
    );
    if (tall) s.crystal([0, h + 0.231, 0], 0.053, 0.188, r.light, Mat.Crystal);
  });
}
/** A ramp collider, surfaced as a flight of short treads. The contact height
 * agrees at every tread centre and at the upper and lower landings. */
export function stairway(s: Sculpt, r: Region, q: Solid) {
  const { w, d, h } = q;
  const count = steps(h);
  const half = w * 0.5,
    run = d / count,
    rise = h / count;
  const rng = random(Math.round(100 * h));
  const stone = blend(r.road, r.trim, 0.245);
  // Sidewalls consume the whole triangular volume; no open undersides.
  for (const side of sides) {
    const x = side * half;
    s.tri([x, 0, -d * 0.5], [x, 0, d * 0.5], [x, h, d * 0.5], tint(r.stone, 0.829), Mat.Masonry);
  }
  s.quad(
    [-half, 0, d * 0.5],
    [-half, h, d * 0.5],
    [half, h, d * 0.5],
    [half, 0, d * 0.5],
    r.stone,
    Mat.Masonry,
  );
  for (let i = 0; i < count; i++) {
    const z = (i + 0.5) * run - d * 0.5;
    const y = i === count - 1 ? h : (i + 0.5) * rise;
    const depth = rise * 1.76;
    const perRow = i % 2 ? 5 : 6;
    const pitch = (w - 0.46) / perRow;
    for (let j = 0; j < perRow; j++) {
      const x = (j + 0.5 - perRow * 0.5) * pitch;
      s.box(
        [x, y - depth * 0.5, z],
        [pitch - 0.004, depth, run + 0.003],
        tint(stone, 0.918 + 0.121 * rng()),
        Mat.Stone,
        0.014,
      );
    }
    s.box(
      [0, y - 0.031, z - run * 0.5],
      [w - 0.457, 0.055, 0.038],
      i % 5 === 0 ? r.metal : r.trim,
      i % 5 === 0 ? Mat.Brass : Mat.Stone,
      0.01,
    );
    for (const x of sides) {
      s.box([x * (half - 0.408), y + 0.004, z], [0.092, 0.009, run - 0.004], r.metal, Mat.Brass);
    }
  }
  for (const side of sides) {
    const x = side * (half - 0.111);
    const a: V = [x, 0.071, -d * 0.5],
      b: V = [x, h + 0.071, d * 0.5];
    s.group(T(x, h * 0.5 + 0.021, 0, 0, -atan2(h, d)), () => {
      s.box(O, [0.306, 0.238, hypot(d, h) + 0.041], r.trim, Mat.Stone, 0.037);
      s.box([0, 0.123, 0], [0.131, 0.013, hypot(d, h) + 0.041], r.metal, Mat.Brass);
    });
    for (let k = 0; k < 4; k++) {
      const p = lerp(a, b, (k + 0.091) / 3.18);
      bollard(s, r, p, k === 0 || k === 3);
      if (k === 0 || k === 3) continue;
      const y = p[1] * 0.476;
      s.box([x, y, p[2]], [0.482, y * 2, 0.437], r.stone, Mat.Stone, 0.043);
      s.box([x, 0.189, p[2]], [0.607, 0.381, 0.568], r.trim, Mat.Stone, 0.043);
    }
  }
}
export function causeway(s: Sculpt, r: Region, q: Solid, map: number) {
  const timber = map === 1 || map === 2 || map === 3 || map === 6;
  const raised = q.y > 0;
  const acrossX = !raised && q.w > q.d;
  const w = acrossX ? q.d : q.w,
    d = acrossX ? q.w : q.d,
    h = q.h;
  const base = timber ? 0x564137 : r.stone;
  const cap = timber ? 0x965934 : blend(r.trim, r.road, 0.43);
  const finish = timber ? Mat.Wood : Mat.Stone;
  const rand = random((w * 128 + d * 301) | 0);
  s.group(T(0, 0, 0, acrossX ? PI * 0.5 : 0), () => {
    s.box(
      [0, (h - 0.006) * 0.5, 0],
      [w - 0.021, h - 0.006, d],
      tint(base, 0.878),
      timber ? Mat.Wood : Mat.Masonry,
      0.072,
    );
    // Closed top with a painted bevel. Open gaps and the dark vertical
    // faces inside them flicker into view at shallow viewing angles.
    const n = Math.ceil(d / (timber ? 0.427 : 0.673)),
      distance = d / n,
      edge = timber ? 0.024 : 0.036;
    for (let j = 0; j < n; j++) {
      const z = (j + 0.5) * distance - d * 0.5;
      const segments = timber ? 1 : j % 2 ? 4 : 5;
      const width = w / segments;
      for (let i = 0; i < segments; i++) {
        const x = width * (i + 0.5 - segments * 0.5);
        const c = tint(cap, 0.919 + rand() * 0.177);
        const rim = (inset: number): [V, V, V, V] => {
          const dx = width * 0.5 - inset,
            dz = distance * 0.5 - inset;
          return [
            [x - dx, h, z + dz],
            [x + dx, h, z + dz],
            [x + dx, h, z - dz],
            [x - dx, h, z - dz],
          ];
        };
        const face = rim(edge);
        s.loft([rim(0), face], tint(c, 0.808), finish, false, false, c);
        s.quad(...face, c, finish);
      }
      for (const side of sides)
        for (const lateral of sides) {
          const x = side * (w * 0.5 - 0.416);
          if (lateral === 1) s.box([x, h + 0.004, z], [0.084, 0.014, distance - 0.022], r.metal, Mat.Brass);
          else if (timber) bolt(s, [x + side * 0.173, h, z], 0.018, iron);
        }
    }
    for (const side of sides) {
      const x = side * (w * 0.5 - 0.103);
      s.box([x, h - 0.061, 0], [0.244, 0.231, d], timber ? wood : r.trim, finish, 0.025);
      s.box([x + side * 0.114, h - 0.148, 0], [0.071, 0.058, d], r.metal, Mat.Metal, 0.009);
      for (const dir of sides) {
        const z = dir * (d * 0.5 - 0.287);
        const y = raised ? h - 0.277 : -0.163;
        if (!raised) {
          // Stone abutments line up with the shores. Blocks stay low enough
          // to see and aim across both sides of the canal.
          s.box([x, y + 0.336, z], [0.566, 0.684, 0.813], r.stone, Mat.Masonry, 0.052);
          s.box([x, 0.471, z], [0.604, 0.117, 0.834], r.trim, Mat.Stone, 0.027);
        }
        bollard(s, r, [x, raised ? h : 0.526, z], raised);
        if (side === 1) {
          s.box([0, h - 0.068, dir * (d * 0.5 - 0.131)], [w - 0.287, 0.144, 0.251], r.trim, Mat.Stone, 0.033);
          s.box([0, h + 0.007, dir * (d * 0.5 - 0.131)], [w - 0.461, 0.017, 0.041], r.metal, Mat.Brass);
        }
      }
      for (let j = 1; j <= 3; j++) {
        const z = (j / 4 - 0.5) * d;
        if (j === 2 || raised) bollard(s, r, [x, h, z]);
        if (raised) {
          s.box([x, h * 0.5, z], [0.359, h + 0.052, 0.419], r.stone, Mat.Stone, 0.047);
          s.box([x + side * 0.189, h * 0.5, z], [0.098, 0.298, 0.301], r.metal, Mat.Brass, 0.028);
          s.box([x + side * 0.239, h * 0.5, z], [0.028, 0.168, 0.184], r.light, Mat.Light, 0.028);
        }
      }
      if (raised) {
        // Curved fascia spans between the visible bridge supports. Players
        // and enemies can still see through the lower passage.
        for (let j = 0; j < 14; j++) {
          const a = (PI * j) / 14,
            b = (PI * (j + 1)) / 14;
          const stone = (k: number, t: number): V => [
            x + side * 0.102,
            -0.338 + 0.403 * sin(k) - t,
            d * 0.5 * cos(k),
          ];
          s.quad(
            stone(a, 0),
            stone(a, 0.168),
            stone(b, 0.168),
            stone(b, 0),
            tint(r.trim, j % 2 ? 0.938 : 1),
            Mat.Stone,
          );
        }
      }
    }
  });
}
function shore(s: Sculpt, r: Region, water: Water, scene: Layout, idx: number) {
  const rng = random(0xd03e + idx);
  const { x, z, w, d, y } = water;
  const color = blend(r.roof, 0x208fa1, 0.77);
  const spans = Math.ceil(w / 0.351),
    rows = Math.ceil(d / 0.352);
  s.patch(
    spans,
    rows,
    (u, v) => [x + w * (u - 0.5), y, z + d * (v - 0.5)],
    (u, v) => {
      const depth = min(w * min(u, 1 - u), d * min(v, 1 - v));
      return blend(0x61cebb, color, clamp(depth / 0.876));
    },
    Mat.Channel,
  );
  for (let i = 0; i < 4; i++) {
    const k = PI * i * 0.5;
    const length = i % 2 ? d : w;
    const width = i % 2 ? w : d;
    const n = Math.ceil(length / 0.935),
      pitch = length / n;
    for (let j = 0; j < n; j++) {
      const along = (j + 0.5) * pitch - length * 0.5;
      const px = x - 0.5 * width * sin(k) + along * cos(k),
        pz = z - 0.5 * width * cos(k) - along * sin(k);
      if (scene.solids.some((q) => q.approach && beneath(q, px, pz, 0.49))) continue;
      const y0 = y + 0.014 + 0.024 * rng();
      s.group(T(px, 0, pz, k), () => {
        s.box(
          [0, 0.5 * y0, -0.071],
          [pitch - 0.012, y0, 0.298],
          tint(r.stone, 0.932 + 0.122 * rng()),
          Mat.Stone,
          0.048,
        );
        s.box([0, 0.409 * y0, 0.082], [pitch - 0.071, 0.145, 0.039], tint(r.roof, 0.861), Mat.Stone, 0.011);
        if ((i + j) % 3 === 0) tuft(s, [0.116, -0.049, -0.224], r.tree, 0.257 + rng() * 0.271, j);
        if ((i + j) % 4 === 0)
          boulder(s, [0.121, 0.065, 0.136], 0.255 + rng() * 0.204, blend(r.stone, r.roof), i + j);
        if (s.detail && rng() > 0.52) {
          for (let q = 0; q < 4; q++) {
            const u = (rng() - 0.5) * pitch,
              v = 0.088 + rng() * 0.146;
            const tip: V = [u + 0.08, y + 0.344 + 0.241 * rng(), v];
            s.rod([u, 0.116, v], tip, 0.021, 0x7d913f, Mat.Grass, 0.009, 5);
            s.rod(tip, sum(tip, [0.023, 0.139, 0]), 0.031, 0xa47837, Mat.Cloth, 0.024, 6);
          }
        }
      });
    }
  }
}
export function canals(
  stage: Stage,
  lens: Director,
  r: Region,
  snap: Snapshot,
  e: Environment,
  overhead: boolean,
) {
  const scene = lens.layout;
  if (!scene.water.length) return;
  stage.draw(
    'canals/' + snap.map,
    (s) => s.terrain(() => scene.water.forEach((v, i) => shore(s, r, v, scene, i))),
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    e.low ? 0 : 1,
  );
  if (overhead) return;
  let index = 0;
  for (const p of [...snap.players, ...snap.enemies]) {
    if (index > (e.low ? 6 : 20)) break;
    if (p.y > 0.26 || !waterAt(scene, p.x, p.z)) continue;
    const phase = (index++ * 0.237 + e.time * 1.283) % 1;
    band(stage, [p.x, 0.264, p.z], 0.333 + 0.566 * phase, 0x88cede, (1 - phase) * 0.372);
  }
}
