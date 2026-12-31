import type { Director } from '../core/camera';
import type { TrailView } from '../core/api';
import type { Environment, Stage } from '../core/pipeline';
import { type Sculpt, type V, Mat, T, O, TAU, sin, cos, multiply, sides, point, clamp } from '../core/sculpt';
import { elevation, type Site } from '../../../../packages/content/frontier/land';
import { trailside, findColour } from './trailside';
import { chest } from './shrines';
import { halo, mote } from './ambient';

const lilac = 0xc28bfe,
  ice = 0x5cf8f5,
  gold = 0xffd96f,
  blue = 0x39468f;

/** The living guide and the castle lantern share the same scalloped wings. */
export function wing(s: Sculpt) {
  s.oval([0.137, 0, 0.068], [0.148, 0.019, 0.092], ice, Mat.Light, 7, 4);
  s.oval([0.109, 0, -0.071], [0.094, 0.016, 0.081], lilac, Mat.Light, 7, 4);
  s.tri([0.183, 0, 0.02], [0.298, 0, 0.211], [0.089, 0, 0.107], ice, Mat.Crystal);
  s.tri([0.048, 0, -0.12], [0.154, 0, -0.251], [0.179, 0, -0.067], lilac, Mat.Crystal);
  s.oval([0.166, 0, 0.083], [0.036, 0.022, 0.036], blue, Mat.Crystal, 6, 4);
  s.oval([0.166, 0, 0.083], [0.017, 0.025, 0.017], gold, Mat.Light, 6, 4);
}
function body(s: Sculpt) {
  s.oval(O, [0.029, 0.024, 0.125], gold, Mat.Light, 7, 5);
  for (const d of sides) s.rod([0, 0, 0.093], [d * 0.048, 0.055, 0.17], 0.007, gold, Mat.Light, 0.003, 4);
}
function flutter(stage: Stage, lens: Director, at: V, angle: number, beat: number, size: number) {
  const root = T(...at, angle, 0.25, 0.19 * sin(beat * 0.27), size);
  stage.draw('glade/body', body, root);
  for (const d of sides) {
    const hinge = T(0, 0, 0, 0, 0, (d < 0 ? Math.PI : 0) + d * (0.58 + 0.67 * sin(beat)));
    stage.draw('glade/wing', wing, multiply(root, hinge));
  }
  halo(stage, lens, at, size * 0.96, ice, 0.34);
}
function caps(s: Sculpt, colour: number) {
  s.lathe(
    O,
    [
      [-0.32, 0.32],
      [0.19, 0.281],
      [0.86, 0.123],
      [1.39, 0.18],
      [1.53, 0.39],
    ],
    0xe4c6ec,
    Mat.Leaf,
    8,
  );
  s.oval([0, 1.52, 0], [0.943, 0.136, 0.911], 0xffe6c6, Mat.Crystal, 11, 5);
  s.lathe(
    O,
    [
      [1.506, 0.964],
      [1.602, 1.017],
      [1.771, 0.846],
      [1.977, 0.509],
      [2.133, 0.182],
      [2.18, 0.01],
    ],
    colour,
    Mat.Leaf,
    11,
  );
  for (let j = 0; j < 7; j++) {
    const a = (TAU * j) / 7;
    s.oval([sin(a) * 0.727, 1.829, cos(a) * 0.727], [0.092, 0.078, 0.099], 0xfffddc, Mat.Leaf, 6, 4);
    if (j % 2)
      s.oval([sin(a) * 0.366, 2.053, cos(a) * 0.366], [0.119, 0.061, 0.118], 0xfffffa, Mat.Light, 6, 4);
  }
  for (const d of sides) s.crystal([d * 0.422, 0.243, 0.188], 0.101, 0.709, ice);
}
function grove(stage: Stage, e: Environment, q: Site, seed: number) {
  const time = e.still ? 0 : e.time;
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9 + 0.218;
    const r = 3.97 + 0.423 * sin(i * 7.42);
    const x = q.x + sin(a) * r,
      z = q.z + cos(a) * r;
    const h = elevation(seed, x, z);
    const colour = i % 2 ? 0xa64e93 : 0x2a8799;
    const scale = (0.65 + 1.12 * cos(a) ** 2 + 0.29 * sin(i * 2.7)) * (cos(a) < -0.67 ? 0.241 : 1);
    stage.draw('glade/caps/' + colour, (s) => caps(s, colour), T(x, h, z, a, 0, 0.162 * sin(i), scale));
    if (e.low || scale < 0.49) continue;
    stage.draw(
      'glade/caps/' + colour,
      (s) => caps(s, colour),
      T(x - 0.64, h, z + 0.39, a + 0.42, 0.13, -0.29, 0.34),
    );
    for (let n = 0; n < 3; n++) {
      const t = time * 0.43 + n * 6.92 + i * 3.23;
      mote(
        stage,
        [x + 0.931 * sin(t), h + 1.53 + 0.99 * cos(t * 1.214), z + 1.138 * cos(t)],
        0.061,
        i % 2 ? lilac : ice,
        0.74,
        1.63,
      );
    }
  }
}

function flight(stage: Stage, lens: Director, e: Environment, q: Site, seed: number, way?: TrailView) {
  const time = e.still ? 1.15 : e.time;
  const dx = (way?.origin.x ?? lens.eye[0]) - q.x,
    dz = (way?.origin.z ?? lens.eye[2]) - q.z;
  const distance = Math.hypot(dx, dz);
  const inward = Math.atan2(-dx, -dz);
  const count = e.low ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const t = time + i * 2.399;
    const f = 1 - ((time * 0.14 + i / count) % 1);
    const a = t * 0.66;
    const progress = 0.87 * f * clamp((distance - 4) / 8);
    const x = q.x + dx * progress + 1.47 * sin(a);
    const z = q.z + dz * progress + 1.48 * cos(a);
    const y = elevation(seed, x, z) + 1.48 + 0.38 * sin(t * 2.38) + 0.216 * cos(t * 4.82);
    const size = (0.81 + 0.329 * sin(i * 1.33)) * (distance > 6 ? clamp(Math.min(f, 1 - f) * 9) : 1);
    if (size > 0.04)
      flutter(stage, lens, [x, y, z], distance > 6 ? inward + 0.24 * sin(t) : a + 1.57, t * 14.77, size);
  }
}

/** Only a confirmed search changes the lid and dismisses the player's guide. */
export function treasure(
  stage: Stage,
  lens: Director,
  e: Environment,
  q: Site,
  seed: number,
  now: number,
  way?: TrailView,
) {
  const open = (way?.searched[q.id] ?? 0) > now,
    rare = q.kind === 'hollow';
  const distance = Math.hypot(lens.eye[0] - q.x, lens.eye[2] - q.z);
  const seal = rare ? 0 : (q.seal ?? 0);
  const c = rare ? ice : findColour(seal);
  if (rare) {
    grove(stage, e, q, seed);
    if (!open) flight(stage, lens, e, q, seed, way);
  }
  stage.draw(
    'glade/chest/' + Number(rare) + '/' + Number(open) + (seal ? '/' + seal : ''),
    (s) => {
      if (rare) {
        s.cylinder([0, 0.045, 0], 0.92, 0.261, blue, Mat.Stone, 9, 0.849);
        s.ring([0, 0.179, 0], 0.788, 0.044, ice, Mat.Rune);
      }
      if (seal) trailside(s, seal);
      s.group(T(0, rare ? 0.183 : 0, 0, Math.PI), () =>
        chest(s, rare ? blue : undefined, 0xe6b55e, c, open ? -1.789 : 0),
      );
    },
    T(...point(q)),
  );
  if (open || distance > 62) return;
  const p: V = [q.x, q.y + 1.04, q.z];
  halo(stage, lens, p, 2.2, c, 0.57);
  if (distance < 15) stage.light(p, c, 4, 1.56);
}
