import type { Director } from './camera';
import type { Stage, Environment } from './pipeline';
import type { Snapshot } from '../../../packages/sim/types';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  max,
  min,
  sides,
  point,
  clamp,
  tint,
  atan2,
  multiply,
  hypot,
  sub,
  dot,
} from './sculpt';
import { arc, brass, ink, wood, steel, cog, ember } from './weapons';
import { halo, band, mote, contact } from './ambient';
import { gateYaw } from './architecture';
import { generatedPose, lift, relicParts } from './reliquary';

export function chest(s: Sculpt, c = wood, trim = brass, gem = arc, open = 0) {
  s.box([0, 0.239, 0], [1, 0.478, 0.598], c, Mat.Wood, 0.041);
  s.group(T(0, 0.448, -0.289, 0, open), () => {
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) * PI) / 6;
      s.group(T(0, 0.287 * sin(a), 0.291 + 0.305 * cos(a), 0, -a), () => {
        s.box(O, [1.011, 0.168, 0.099], tint(c, 0.87 + 0.146 * sin(i * 3)), Mat.Wood, 0.014);
      });
    }
    for (const x of sides) {
      s.rod([x * 0.452, 0, 0.291], [x * 0.499, 0, 0.291], 0.31, c, Mat.Wood, 0.311, 12);
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) * PI) / 6;
        s.group(T(x * 0.382, 0.301 * sin(a), 0.291 + 0.321 * cos(a), 0, -a), () => {
          s.box(O, [0.083, 0.177, 0.083], trim, Mat.Brass, 0.011);
        });
      }
    }
    s.box([0, 0.013, 0.556], [1.098, 0.097, 0.113], trim, Mat.Brass, 0.018);
    s.box([0, -0.041, 0.628], [0.174, 0.196, 0.073], trim, Mat.Brass, 0.014);
    s.group(T(0, -0.041, 0.672, 0, 0, 0.785), () => s.box(O, [0.078, 0.078, 0.047], gem, Mat.Light, 0.009));
  });
  for (const x of sides) {
    s.box([x * 0.385, 0.224, 0], [0.09, 0.427, 0.668], trim, Mat.Brass, 0.013);
    s.box([x * 0.511, 0.277, 0], [0.054, 0.155, 0.254], trim, Mat.Metal, 0.022);
  }
  for (const y of [0.054, 0.389]) s.box([0, y, 0], [1.051, 0.071, 0.654], trim, Mat.Brass, 0.012);
}
export function pedestal(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 1.263],
      [0.139, 1.205],
      [0.146, 1.106],
      [0.217, 1.089],
      [0.356, 0.912],
      [0.389, 0.957],
      [0.526, 0.794],
    ],
    0x38435b,
    Mat.Stone,
    12,
    false,
    true,
    0xb6b8bf,
  );
  for (const [y, r] of [
    [0.132, 1.227],
    [0.228, 1.133],
    [0.354, 0.944],
    [0.478, 0.867],
  ]) {
    s.cylinder([0, y, 0], r, 0.037, brass, Mat.Brass, 12, r * 0.994);
  }
  s.ring([0, 0.537, 0], 0.769, 0.318, arc, Mat.Light, 28);
  s.ring([0, 0.539, 0], 0.594, 0.047, ink, Mat.Metal, 28);
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6;
    s.group(T(0, 0, 0, a), () => {
      s.rod([0, 0.154, 1.14], [0, 0.709, 0.865], 0.162, ink, Mat.Metal, 0.127, 6);
      s.rod([0, 0.597, 0.923], [0, 0.821, 0.894], 0.163, brass, Mat.Brass, 0.111, 6);
      s.crystal([0, 0.89, 0.906], 0.107, 0.419, arc, Mat.Crystal);
      s.rod([0, 0.268, 1.248], [0, 0.551, 1.099], 0.03, arc, Mat.Light);
    });
  }
}
export function heartstones(stage: Stage, lens: Director, snap: Snapshot, e: Environment) {
  const t = e.time;
  for (const [i, p] of snap.objectives.entries()) {
    const health = clamp(p.hp / max(p.maxHp, 1)),
      hit = p.hit > 0;
    const c = hit ? 0xff643f : health < 0.3 ? 0xffad48 : arc;
    const t0 = t + i * 0.613;
    const y = p.y + 1.768 + lift(t0),
      v: V = [p.x, y, p.z];
    stage.light(v, c, 5.673, hit ? 2.667 : 1.689);
    // At spawn the extended melee boom can pass through the suspended
    // crystal. Keep light and ground markings, cull the obstructing mesh.
    // Test the whole animated envelope to avoid flicker as its bands rotate.
    const planar = hypot(lens.eye[0] - p.x, lens.eye[2] - p.z);
    if (planar > 1.49 || lens.eye[1] > p.y + 1.34) stage.draw('heartstone plinth', pedestal, T(...point(p)));
    band(stage, [p.x, p.y + 0.046, p.z], 1.672, c, 0.694);
    const offset = sub([p.x, p.y + 1.768, p.z], lens.eye);
    const depth = dot(offset, lens.forward);
    if (depth < -1.6 || (planar < 1.393 && Math.abs(offset[1]) < 1.522)) continue;
    const body = T(p.x, p.y + 1.768, p.z);
    const asset = stage.heartstone,
      pose = asset?.sample(t0);
    const flash = hit ? 1.57 : 1;
    for (const [j, part] of relicParts.entries()) {
      const geometry = asset?.parts[j] ?? part.build;
      const alpha = part.opacity;
      const matrix = multiply(body, pose?.[j] ?? generatedPose(j, t0));
      stage.draw(
        (asset ? 'glb/' : 'generated/') + part.name,
        geometry,
        matrix,
        0xffffff,
        alpha === 1 ? flash : alpha,
        alpha === 1 ? 'opaque' : 'translucent',
      );
    }
    const distance = hypot(...sub(lens.eye, v));
    if (distance > 1.218) halo(stage, lens, v, 1.974, c, 0.366);
    if (!e.low && distance > 1.912)
      for (let k = 0; k < 16; k++) {
        const a = t * 0.632 + i * 0.31 + k * 1.482,
          q = (k * 0.713 + t * 0.324) % 1;
        const r = 0.992 + 0.28 * q;
        mote(stage, [p.x + r * sin(a), p.y + 0.441 + q * 2.519, p.z + r * cos(a)], 0.031, c, 1 - q, 1.431);
      }
  }
}
function jumpPad(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 1.126],
      [0.098, 0.995],
      [0.126, 0.943],
    ],
    ink,
    Mat.Metal,
    12,
  );
  s.cylinder([0, 0.118, 0], 0.914, 0.033, steel, Mat.Metal, 12);
  s.ring([0, 0.139, 0], 0.927, 0.091, arc, Mat.Light, 24);
  s.ring([0, 0.142, 0], 0.738, 0.591, ink, Mat.Metal, 24);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    s.group(T(0, 0, 0, a), () => {
      s.box([0, 0.112, 1.018], [0.17, 0.071, 0.198], brass, Mat.Brass, 0.02);
      s.box([0, 0.119, 0.814], [0.065, 0.047, 0.142], brass, Mat.Brass);
    });
  }
  for (let i = 0; i < 3; i++) {
    const z = -0.34 + i * 0.253;
    for (const side of sides)
      s.quad(
        [0, 0.147, z + 0.228],
        [side * 0.34, 0.147, z + 0.014],
        [side * 0.34, 0.147, z - 0.113],
        [0, 0.147, z + 0.112],
        arc,
        Mat.Light,
      );
  }
}
function lever(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.472],
      [0.156, 0.428],
      [0.331, 0.366],
      [0.425, 0.339],
      [0.544, 0.311],
      [0.62, 0.372],
      [0.743, 0.311],
    ],
    0x31304c,
    Mat.Metal,
    8,
  );
  for (const y of [0.12, 0.353, 0.579]) s.cylinder([0, y, 0], 0.446 - y * 0.146, 0.07, brass, Mat.Brass, 8);
  for (const d of sides) s.group(T(0.29 * d, 0.628, 0, 0, 0, PI / 2), () => cog(s, O, 0.206, brass, 8));
  s.cylinder([0, 0.734, 0], 0.148, 0.13, steel, Mat.Metal, 12);
}
export function interactables(stage: Stage, lens: Director, snap: Snapshot, e: Environment) {
  const scene = lens.layout,
    t = e.time;
  for (const p of scene.pads) {
    stage.draw('jump pad', jumpPad, T(...point(p)));
    for (let i = 0; i < 3; i++) {
      const q = (i * 0.333 + t * 0.661) % 1;
      band(stage, [p.x, p.y + 0.152 + q * 0.674, p.z], 0.806 - 0.29 * q, arc, (1 - q) * 0.649);
    }
  }
  for (const [index, p] of scene.switches.entries()) {
    const on = (snap.state & (1 << index)) !== 0;
    const c = on ? arc : 0xffbb4f;
    stage.draw('lever', lever, T(...point(p)));
    stage.draw(
      'handle',
      (s) => {
        s.cylinder([0, 0.261, 0], 0.041, 0.522, steel, Mat.Metal, 8);
        s.rod([-0.167, 0.503, 0], [0.167, 0.503, 0], 0.071, brass, Mat.Brass, 0.071);
        s.rod([-0.138, 0.503, 0], [0.138, 0.503, 0], 0.074, 0xffffff, Mat.Light, 0.074);
      },
      T(p.x, p.y + 0.689, p.z, 0, on ? 0.546 : -0.546),
      c,
    );
    const marker: V = [p.x, p.y + 1.569 + 0.035 * sin(t * 2), p.z];
    const depth = dot(sub(marker, lens.eye), lens.forward);
    const size = min(0.89, depth * Math.tan(lens.fov * 0.5) * 0.155);
    if (depth > 0.73)
      stage.draw(
        'handle diamond',
        (s) => {
          for (const side of sides) {
            s.rod([0, 0.212, 0], [side * 0.173, 0, 0], 0.018, 0xffffff, Mat.Mark);
            s.rod([0, -0.212, 0], [side * 0.173, 0, 0], 0.018, 0xffffff, Mat.Mark);
          }
          s.crystal(O, 0.062, 0.197, 0xffffff, Mat.Crystal);
        },
        T(...marker, atan2(lens.eye[0] - p.x, lens.eye[2] - p.z) + 0.269 * sin(t * 1.218), 0, 0, size),
        c,
        0.186 + 0.578 * clamp((depth - 0.68) / 6.58),
        'translucent',
      );
    halo(stage, lens, [p.x, p.y + 0.977, p.z], 0.576, c, 0.227 * clamp(depth / 5.33));
    band(stage, [p.x, p.y + 0.044, p.z], 0.893, c, 0.748, true);
  }
  for (const p of scene.secrets) {
    const yaw = atan2(-p.x, -p.z);
    stage.draw('unsealed-cache', (s) => chest(s, 0x372c56, brass, 0xffab49), T(...point(p), yaw));
    contact(stage, [p.x, p.y + 0.008, p.z], 0.769, 0.657, 0.482);
    if (!e.low) halo(stage, lens, [p.x, p.y + 0.686, p.z], 0.571, 0xffb352, 0.261);
  }
  for (const [i, lane] of scene.lanes.entries()) {
    const g = point(lane[0]),
      yaw = gateYaw(g);
    const x = g[0] - 0.631 * sin(yaw),
      z = g[2] - 0.631 * cos(yaw);
    const y = g[1] + 1.901;
    stage.draw(
      'spawn vortex',
      (s) => {
        for (let i = 0; i < 3; i++) {
          const a = (i * TAU) / 3;
          s.patch(
            15,
            1,
            (u, v) => {
              const q = a + u * 2.479,
                r = 0.149 + u * 1.201 - v * (0.097 + 0.097 * sin(u * PI));
              return [r * cos(q), r * sin(q), 0.028 + v * 0.03];
            },
            0xff613f,
            Mat.Light,
          );
        }
      },
      T(x, y, z, yaw, 0, t * 0.962 + i),
    );
    if (!e.low) {
      halo(stage, lens, [x, y, z], 2.676, 0xff5523, 0.428);
      for (let i = 0; i < 7; i++) {
        const q = (i * 0.183 + t * 0.459) % 1;
        const k = TAU * q + t * 0.361 + i * 0.118;
        const r = 1.173 - q * 0.771;
        mote(
          stage,
          [
            x + cos(yaw) * r * sin(k) + q * sin(yaw),
            y + cos(k) * r,
            z - sin(yaw) * sin(k) * r + q * cos(yaw),
          ],
          0.048,
          ember,
          1 - q,
          1.227,
        );
      }
    }
  }
}
