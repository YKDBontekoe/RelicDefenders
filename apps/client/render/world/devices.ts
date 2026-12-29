import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Snapshot } from '../../../../packages/sim/types';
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
  sides,
  point,
  clamp,
  min,
  atan2,
  dot,
  sub,
} from '../core/sculpt';
import { arc, brass, ink, iron, steel, cog, edge } from '../actors/weapons';
import { halo, band } from './ambient';

const enamel = 0x184961;
const bronze = 0x945126;

/** A spring launches a hero inside a 1.12 m circle. The bronze flange
 * terminates at that circle and the turbine stays inside the tread. */
function jumpPad(s: Sculpt) {
  const n = s.detail ? 28 : 18;
  s.lathe(
    O,
    [
      [-0.024, 1.088],
      [0.035, 1.12],
      [0.084, 1.068],
      [0.119, 0.902],
      [0.121, 0.588],
    ],
    ink,
    Mat.Metal,
    n,
    false,
    true,
    enamel,
  );
  s.lathe(
    O,
    [
      [0.031, 1.12],
      [0.057, 1.114],
      [0.082, 1.077],
      [0.088, 1.021],
    ],
    bronze,
    Mat.Brass,
    n,
    false,
    false,
    brass,
  );
  s.ring([0, 0.129, 0], 0.973, 0.038, arc, Mat.Light, n);
  s.ring([0, 0.129, 0], 0.913, 0.256, ink, Mat.Metal, n);
  s.ring([0, 0.136, 0], 0.664, 0.052, brass, Mat.Brass, n);
  s.cylinder([0, 0.124, 0], 0.616, 0.029, ink, Mat.Metal, n, 0.596);
  // Swept copper vanes are individually seated in the dark grille. The
  // exposed cyan slits and arrows stay readable from the tactical camera.
  const p = (a: number, r: number, y: number): V => [r * sin(a), y, r * cos(a)];
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16;
    const c = i % 2 ? steel : brass;
    s.quad(
      p(a, 0.688, 0.134),
      p(a + 0.286, 0.688, 0.134),
      p(a + 0.143, 0.9, 0.148),
      p(a - 0.147, 0.9, 0.148),
      bronze,
      Mat.Brass,
      undefined,
      c,
    );
    s.quad(
      p(a - 0.147, 0.9, 0.148),
      p(a + 0.143, 0.9, 0.148),
      p(a + 0.127, 0.907, 0.113),
      p(a - 0.156, 0.907, 0.113),
      iron,
      Mat.Metal,
    );
    s.quad(
      p(a + 0.157, 0.882, 0.137),
      p(a + 0.208, 0.882, 0.137),
      p(a + 0.361, 0.701, 0.136),
      p(a + 0.306, 0.701, 0.136),
      arc,
      Mat.Light,
    );
    if (i % 2 !== 0) continue;
    s.group(T(0, 0, 0, a), () => {
      s.box([0, 0.096, 1.005], [0.131, 0.093, 0.162], bronze, Mat.Brass, i % 4 === 0 ? 0.021 : 0);
      if (!s.detail) return;
      s.cylinder([0, 0.152, 1.023], 0.038, 0.036, brass, Mat.Brass, 6);
      s.box([0, 0.151, 0.958], [0.072, 0.022, 0.053], edge, Mat.Brass);
    });
  }
  for (let i = 0; i < 3; i++) {
    const z = -0.327 + i * 0.256;
    for (const d of sides) {
      const x = d * (0.368 - 0.061 * Math.abs(i - 1));
      s.quad(
        [0, 0.145, z + 0.239],
        [x, 0.145, z + 0.034],
        [x, 0.145, z - 0.102],
        [0, 0.145, z + 0.097],
        arc,
        Mat.Light,
      );
      s.quad(
        [0, 0.146, z + 0.239],
        [x, 0.146, z + 0.034],
        [x, 0.146, z + 0.012],
        [0, 0.146, z + 0.217],
        0xdcffff,
        Mat.Light,
      );
    }
  }
  if (s.detail)
    for (const d of sides)
      for (let i = -1; i < 2; i++)
        s.box([d * 0.49, 0.14, i * 0.101], [0.077 - Math.abs(i) * 0.027, 0.009, 0.034], brass, Mat.Brass);
}

function updraft(s: Sculpt) {
  // The wisps rise away from the grille without covering the chevrons.
  for (let i = 0; i < 4; i++) {
    const offset = (i * PI) / 2;
    s.patch(
      s.detail ? 14 : 7,
      1,
      (u, v) => {
        const r = 0.874 - 0.319 * u;
        const a = offset + u * 1.748;
        const height = 0.14 + u * u * 0.533 + v * (0.004 + 0.044 * sin(PI * u));
        return [r * sin(a), height, r * cos(a)];
      },
      (u) => (u === 0 || u === 1 ? 0x08102b : arc),
      Mat.Mark,
    );
    if (s.detail)
      s.patch(
        9,
        1,
        (u, v) => {
          const r = 0.894 - 0.207 * u;
          const a = offset + u * 1.089 + 0.428;
          return [r * sin(a), 0.154 + u * u * 0.423 + v * (0.003 + 0.013 * sin(PI * u)), r * cos(a)];
        },
        0x94efff,
        Mat.Mark,
      );
  }
}

function lift(stage: Stage, origin: V, e: Environment) {
  const detail = e.low ? 0 : 1;
  stage.draw('jump pad', jumpPad, T(...origin), 0xffffff, 1, 'opaque', undefined, detail);
  stage.draw(
    'pad updraft',
    updraft,
    T(...origin, e.still ? 0 : -e.time * 1.918),
    0xffffff,
    0.364,
    'add',
    undefined,
    detail,
  );
}

const axle = 0.734;

function switchHousing(s: Sculpt) {
  // The slot between the twin cam supports gives the lever room to swing.
  s.lathe(
    O,
    [
      [-0.018, 0.525],
      [0.093, 0.501],
      [0.15, 0.428],
      [0.183, 0.344],
      [0.39, 0.298],
      [0.471, 0.364],
      [0.523, 0.349],
    ],
    ink,
    Mat.Metal,
    10,
    false,
    true,
    enamel,
  );
  s.cylinder([0, 0.148, 0], 0.461, 0.064, bronze, Mat.Brass, 10, 0.419);
  s.cylinder([0, 0.46, 0], 0.359, 0.049, brass, Mat.Brass, 10, 0.367);
  for (const d of sides) {
    s.group(T(0.238 * d, 0.422, 0), () => {
      s.lathe(
        O,
        [
          [0, 0.133, 0.28],
          [0.131, 0.104, 0.225],
          [0.336, 0.073, 0.143],
          [0.429, 0.043, 0.083],
        ],
        iron,
        Mat.Metal,
        6,
        false,
        true,
        steel,
      );
      s.box([0, 0.116, 0], [0.209, 0.067, 0.424], bronze, Mat.Brass, 0.016);
    });
    if (s.detail)
      for (const j of sides) {
        const foot: V = [d * 0.32, 0.126, j * 0.269];
        const neck: V = [d * 0.239, 0.524, j * 0.176];
        s.rod(foot, neck, 0.055, brass, Mat.Brass, 0.032, 5);
        s.cylinder(foot, 0.069, 0.153, ink, Mat.Metal, 6);
        s.cylinder([foot[0], 0.218, foot[2]], 0.052, 0.049, edge, Mat.Brass, 6);
      }
    const z = 0.331 * d;
    s.group(T(0, 0.334, z, 0, -0.253 * d), () => {
      s.box(O, [0.168, 0.277, 0.072], bronze, Mat.Brass, 0.012);
      s.box([0, 0, d * 0.042], [0.111, 0.222, 0.037], ink, Mat.Metal);
    });
  }
  s.rod([-0.376, axle, 0], [0.376, axle, 0], 0.104, ink, Mat.Metal, 0.104, 10);
  s.bind(1, () => {
    // This mesh is authored about its pivot, shared with the state glass.
    for (const d of sides) {
      const x = d * 0.327;
      s.group(T(x, 0, 0, 0, 0, (-d * PI) / 2), () => {
        if (s.detail) cog(s, O, 0.181, brass, 8, 0.061);
        else s.cylinder(O, 0.165, 0.082, brass, Mat.Brass, 10);
        s.cylinder([0, 0.056, 0], 0.076, 0.071, bronze, Mat.Brass, 6);
      });
    }
    s.cylinder(O, 0.127, 0.218, bronze, Mat.Brass, 9, 0.096);
    s.cylinder([0, 0.302, 0], 0.068, 0.428, iron, Mat.Metal, 8, 0.053);
    for (const y of [0.143, 0.413]) s.cylinder([0, y, 0], 0.087, 0.073, brass, Mat.Brass, 8, 0.073);
    s.rod([-0.236, 0.51, 0], [0.236, 0.51, 0], 0.071, ink, Mat.Metal, 0.071, 9);
    for (const d of sides) {
      s.rod([d * 0.143, 0.51, 0], [d * 0.231, 0.51, 0], 0.102, brass, Mat.Brass, 0.08, 9);
      if (s.detail) s.rod([d * 0.154, 0.51, 0], [d * 0.173, 0.51, 0], 0.106, bronze, Mat.Brass, 0.103, 9);
    }
  });
}

function switchGlass(s: Sculpt) {
  const white = 0xffffff;
  for (const d of sides) {
    s.group(T(0, 0.334, 0.331 * d, 0, -0.253 * d), () => {
      for (let i = -1; i <= 1; i++) s.box([0, i * 0.063, d * 0.065], [0.081, 0.039, 0.013], white, Mat.Light);
    });
    s.bind(1, () => {
      s.rod([0, 0.51, 0], [d * 0.146, 0.51, 0], 0.083, white, Mat.Light, 0.083, 10);
      s.rod([d * 0.411, 0, 0], [d * 0.43, 0, 0], 0.049, white, Mat.Light, 0.032, 6);
    });
  }
  s.ring([0, 0.192, 0], 0.398, 0.062, white, Mat.Light, 28);
}

type SwitchBank = { run: string; map: number; angles: number[] };
const switches = new WeakMap<Director, SwitchBank>();
const stop = (on: boolean) => (on ? 0.564 : -0.564);

/** Only the server's state bits can move these levers. A fresh room, an
 * initial frame or reduced motion goes directly to the correct detent. */
export function devices(stage: Stage, lens: Director, snap: Snapshot, e: Environment) {
  const scene = lens.layout,
    t = e.still ? 0 : e.time;
  for (const p of scene.pads) lift(stage, point(p), e);
  if (!scene.switches.length) return;
  let bank = switches.get(lens);
  if (!bank || bank.run !== snap.config.runId || bank.map !== snap.map) {
    bank = { run: snap.config.runId, map: snap.map, angles: [] };
    switches.set(lens, bank);
  }
  const detail = e.low ? 0 : 1;
  for (const [index, p] of scene.switches.entries()) {
    const on = (snap.state & (1 << index)) !== 0;
    const c = on ? arc : 0xffbb4f;
    const target = stop(on);
    const previous = bank.angles[index] ?? target;
    const step = 11.28 * e.dt;
    const pitch =
      e.still || Math.abs(target - previous) <= step
        ? target
        : previous + Math.sign(target - previous) * step;
    bank.angles[index] = pitch;
    const root = T(...point(p));
    const joint = [undefined, T(p.x, p.y + axle, p.z, 0, pitch)];
    stage.draw('lever', switchHousing, root, 0xffffff, 1, 'opaque', joint, detail);
    stage.draw('handle', switchGlass, root, c, 1, 'opaque', joint, detail);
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
}
