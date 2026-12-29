import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Snapshot } from '../../../../packages/sim/types';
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
  sides,
  point,
  clamp,
  tint,
  atan2,
  multiply,
  hypot,
  sub,
  dot,
} from '../core/sculpt';
import { arc, brass, ink, wood } from '../actors/weapons';
import { halo, band, mote, contact } from './ambient';
import { devices } from './devices';
import { spawnVortex } from './portals';
import { gateYaw } from './architecture';
import { generatedPose, lift, relicParts } from './reliquary';

/** The half-round lid, its bent straps and seal all rotate about the
 * rear hinge. A single fitted arch replaces overlapping, floating boards. */
export function chest(s: Sculpt, c = wood, trim = brass, gem = arc, open = 0) {
  const dark = tint(trim, 0.53);
  s.box([0, 0.239, 0], [1, 0.452, 0.598], c, Mat.Wood, 0.038);
  s.box([0, 0.454, 0], [1.041, 0.032, 0.636], ink, Mat.Metal);
  s.group(T(0, 0.448, -0.289, 0, open), () => {
    const count = s.detail ? 10 : 6;
    const curve = (x: number, rad: number, i: number): V => {
      const a = (i * PI) / count;
      return [x, 0.013 + rad * sin(a), 0.289 + rad * cos(a)];
    };
    for (let i = 0; i < count; i++) {
      const plank = tint(c, 0.91 + 0.109 * sin(i * 3));
      s.quad(
        curve(-0.506, 0.322, i),
        curve(0.506, 0.322, i),
        curve(0.506, 0.322, i + 1),
        curve(-0.506, 0.322, i + 1),
        plank,
        Mat.Wood,
      );
      for (const d of sides) {
        // Closed end caps and raised bands share every arc endpoint.
        s.tri(
          [d * 0.506, 0.013, 0.289],
          curve(d * 0.506, 0.322, i),
          curve(d * 0.506, 0.322, i + 1),
          plank,
          Mat.Wood,
        );
        for (const x of [0.341, 0.432])
          s.quad(
            curve(d * x, 0.321, i),
            curve(d * x, 0.348, i),
            curve(d * x, 0.348, i + 1),
            curve(d * x, 0.321, i + 1),
            dark,
            Mat.Brass,
            undefined,
            trim,
          );
        s.quad(
          curve(d * 0.341, 0.348, i),
          curve(d * 0.432, 0.348, i),
          curve(d * 0.432, 0.348, i + 1),
          curve(d * 0.341, 0.348, i + 1),
          trim,
          Mat.Brass,
        );
      }
    }
    s.box([0, 0.013, 0.289], [1.041, 0.041, 0.646], dark, Mat.Wood);
    for (const d of sides) {
      s.box([0, 0.013, 0.289 + d * 0.306], [1.068, 0.068, 0.056], trim, Mat.Brass, 0.01);
      if (!s.detail) continue;
      for (let j = 1; j < count; j += 2) {
        const p = curve(0.386 * d, 0.348, j),
          tip = curve(0.386 * d, 0.361, j);
        s.rod(p, tip, 0.023, dark, Mat.Brass, 0.019, 5);
      }
      s.rod([d * 0.507, 0.128, 0.289], [d * 0.527, 0.128, 0.289], 0.071, trim, Mat.Brass, 0.059, 6);
      s.rod([d * 0.522, 0.128, 0.289], [d * 0.548, 0.128, 0.289], 0.037, gem, Mat.Light, 0.023, 6);
    }
    s.group(T(0, -0.045, 0.646, 0, 0, PI / 4), () => {
      s.box(O, [0.206, 0.206, 0.078], trim, Mat.Brass, 0.019);
      s.box([0, 0, 0.041], [0.151, 0.151, 0.039], ink, Mat.Metal, 0.011);
      s.box([0, 0, 0.068], [0.086, 0.086, 0.041], gem, Mat.Light, 0.011);
    });
  });
  for (const x of sides) {
    s.box([x * 0.385, 0.224, 0], [0.09, 0.427, 0.668], trim, Mat.Brass, 0.013);
    for (const d of sides) s.box([x * 0.421, 0.062, d * 0.27], [0.18, 0.124, 0.147], dark, Mat.Brass, 0.019);
    if (!s.detail) continue;
    s.box([x * 0.511, 0.277, 0], [0.054, 0.155, 0.254], dark, Mat.Metal, 0.022);
    for (const d of sides) {
      s.rod([x * 0.385, 0.177, d * 0.333], [x * 0.385, 0.177, d * 0.353], 0.029, dark, Mat.Brass, 0.021, 5);
    }
    for (const d of sides)
      s.rod(
        [x * 0.339, 0.112, 0.312],
        [x * 0.16, 0.251 + d * 0.084, 0.312],
        0.024,
        trim,
        Mat.Brass,
        0.007,
        4,
      );
  }
  for (const y of [0.054, 0.394]) s.box([0, y, 0], [1.051, 0.071, 0.654], trim, Mat.Brass, 0.012);
}

function sealedCache(s: Sculpt) {
  const seal = 0xffab49;
  chest(s, 0x523373, brass, seal);
  s.group(T(0, 0.763, 0, PI / 4), () => {
    s.box(O, [0.236, 0.051, 0.236], brass, Mat.Brass, 0.013);
    s.box([0, 0.031, 0], [0.187, 0.046, 0.187], ink, Mat.Metal);
    s.crystal([0, 0.066, 0], 0.099, 0.151, seal, Mat.Light, 4);
  });
  if (!s.detail) return;
  for (const d of sides) {
    s.rod([d * 0.152, 0.783, 0], [d * 0.337, 0.783, 0], 0.022, brass, Mat.Brass, 0.01, 4);
    s.tri([d * 0.186, 0.788, 0.014], [d * 0.32, 0.788, 0.069], [d * 0.284, 0.783, 0.019], brass, Mat.Brass);
    s.tri(
      [d * 0.186, 0.788, -0.014],
      [d * 0.32, 0.788, -0.069],
      [d * 0.284, 0.783, -0.019],
      brass,
      Mat.Brass,
    );
  }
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
    if (
      depth < -1.6 ||
      (planar < 1.393 && Math.abs(offset[1]) < 1.522) ||
      lens.obscuresHero([p.x, p.y + 1.768, p.z], 1.29)
    )
      continue;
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
export function interactables(stage: Stage, lens: Director, snap: Snapshot, e: Environment) {
  const scene = lens.layout;
  devices(stage, lens, snap, e);
  for (const p of scene.secrets) {
    const yaw = atan2(-p.x, -p.z);
    stage.draw(
      'sealed cache',
      sealedCache,
      T(...point(p), yaw),
      0xffffff,
      1,
      'opaque',
      undefined,
      e.low ? 0 : 1,
    );
    contact(stage, [p.x, p.y + 0.008, p.z], 0.769, 0.657, 0.482);
    if (!e.low) halo(stage, lens, [p.x, p.y + 0.686, p.z], 0.571, 0xffb352, 0.261);
  }
  for (const [i, lane] of scene.lanes.entries()) {
    const gate = point(lane[0]);
    spawnVortex(stage, gate, gateYaw(gate), i, e);
  }
}
