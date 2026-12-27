import type { Enemy } from '../../../packages/sim/types';
import { enemies, maps } from '../../../packages/content';
import { groundAt } from '../../../packages/content/layout';
import type { Environment, Stage } from './pipeline';
import type { Director } from './camera';
import {
  type V,
  type M,
  type Sculpt,
  type Material,
  Mat,
  T,
  PI,
  TAU,
  O,
  sides,
  point,
  multiply,
  pivot,
  at,
  sin,
  cos,
  min,
  max,
  abs,
  hypot,
  tint,
  clamp,
} from './sculpt';
import { contact, halo, mote } from './ambient';
import { brass, cream, edge, steel, iron, ink, wood, cog, elements } from './weapons';

export type EnemyOptions = { inspect?: boolean; scale?: number; step?: number };
const flare = 0xff4c1d,
  sun = 0xffbe53,
  bone = 0xefd7a7,
  coal = 0x251d31,
  deep = 0x141528,
  red = 0xbc3735,
  ox = 0x713238,
  violet = 0x683f9a,
  lilac = 0xd698ff,
  jade = 0x8bee72,
  frost = 0x93e9ff,
  ice = 0x3474a1,
  bark = 0x70402f,
  rust = 0xa95a37,
  sage = 0x6e9a64,
  skin = 0x79945d,
  stone = 0x57495d;
const cinder = 0,
  thorn = 1,
  mill = 2,
  quartz = 3,
  rime = 4,
  molten = 5,
  roc = 6,
  astronomer = 7,
  sovereign = 8,
  architect = 9;

// Models use two units from foot to crown. The final rig scales to the simulation
// hit volume. Every joint is stored in this shared bind space for instanced skinning.
const Torso = 1,
  Head = 2,
  Arm = 3,
  Leg = 5,
  Shin = 7,
  Wing = 9,
  Orbit = 11,
  Wheel = 12,
  Jaw = 13,
  Hind = 14,
  Guard = 16,
  Tail = 17,
  Palm = 18;
function both(s: Sculpt, first: number, f: (d: number, i: number) => void) {
  for (const [i, d] of sides.entries()) s.bind(first + i, () => f(d, i));
}
function arcTube(s: Sculpt, path: V[], r: number, c: number, mat: Material = Mat.Metal, n = 6) {
  for (let i = 1; i < path.length; i++) {
    const t = (i - 1) / (path.length - 1);
    s.rod(
      path[i - 1],
      path[i],
      r * (1 - t),
      tint(c, 0.73 + t * 0.45),
      mat,
      r * (1 - i / (path.length - 1)),
      n,
    );
  }
}
function tooth(s: Sculpt, base: V, tip: V, width: number, c = bone) {
  s.rod(base, tip, width, c, Mat.Stone, 0, 5);
}
function crest(s: Sculpt, p: V, r: number, c: number, metal = brass) {
  s.group(T(...p, 0, PI / 2), () => {
    s.cylinder(O, r, r * 0.18, metal, Mat.Brass, 4);
    s.cylinder([0, 0.09 * r, 0], r * 0.72, r * 0.2, deep, Mat.Metal, 4);
    s.crystal([0, 0.26 * r, 0], r * 0.52, r * 0.46, c, Mat.Light, 4);
  });
}
function eye(s: Sculpt, p: V, w: number, c: number, d: number, cat = false) {
  s.group(T(...p, d * 0.2, 0, d * 0.28), () => {
    if (s.detail) s.oval([0, 0, -0.013], [w * 1.3, w * 0.83, w * 0.4], deep, Mat.Paint, 7, 4);
    s.oval(O, [w, w * 0.49, w * 0.33], c, Mat.Light, 7, 4);
    if (s.detail && cat) s.oval([0, 0, w * 0.32], [w * 0.16, w * 0.46, 0.009], coal, Mat.Paint, 5, 4);
  });
}
function plate(s: Sculpt, p: V, r: number, h: number, c: number, trim = brass) {
  const z = r * 0.94;
  s.lathe(
    p,
    [
      [-0.56 * h, r, z],
      [0.1 * h, r * 1.12, z * 1.12],
      [0.45 * h, r * 0.67, z * 0.67],
    ],
    c,
    Mat.Metal,
    8,
    false,
    true,
    tint(c, 1.3),
  );
  if (s.detail) s.cylinder([p[0], p[1] - h * 0.47, p[2]], r * 1.045, h * 0.17, trim, Mat.Brass, 8);
}
function knuckle(s: Sculpt, p: V, r: number, c: number, claw = false) {
  s.oval(p, [r, 0.98 * r, 1.12 * r], c, Mat.Metal, 7, 4, false);
  if (!s.detail) return;
  for (let i = -1; i <= 1; i++) {
    const q: V = [p[0] + i * r * 0.57, p[1] - 0.14 * r, p[2] + r * 0.78];
    s.oval(q, [0.33 * r, 0.52 * r, 0.42 * r], tint(c, 1.24), Mat.Metal, 5, 4, false);
    if (claw)
      tooth(s, [q[0], q[1] - 0.21 * r, q[2] + r * 0.16], [q[0], q[1] - 0.96 * r, q[2] + r * 0.67], 0.27 * r);
  }
}
function boots(s: Sculpt, c: number, greaves = false, wide = false) {
  both(s, Leg, (d, i) => {
    const x = d * (wide ? 0.251 : 0.187);
    s.rod(
      [x * 0.78, 0.79, 0],
      [x, 0.38, 0.04],
      wide ? 0.181 : 0.123,
      tint(c, 0.63),
      Mat.Cloth,
      wide ? 0.135 : 0.112,
      6,
    );
    s.bind(Shin + i, () => {
      s.rod([x, 0.42, 0.04], [x, 0.115, 0], wide ? 0.15 : 0.102, c, Mat.Metal, wide ? 0.111 : 0.092, 7);
      s.oval(
        [x, 0.105, 0.087],
        [wide ? 0.171 : 0.127, 0.122, wide ? 0.242 : 0.175],
        tint(c, 0.78),
        Mat.Metal,
        7,
        4,
        false,
      );
      if (s.detail) {
        s.lathe(
          [x, 0.016, 0.072],
          [
            [0, 0.133, 0.18],
            [0.055, 0.141, 0.184],
          ],
          coal,
          Mat.Metal,
          7,
        );
        s.cylinder([x, 0.298, 0.027], wide ? 0.168 : 0.117, 0.043, greaves ? brass : rust, Mat.Brass, 7);
        if (greaves) crest(s, [x, 0.4, 0.163], wide ? 0.098 : 0.079, sun);
      }
    });
  });
}
function cuirass(s: Sculpt, c: number, trim: number, wide = false, robe = false, glow = flare) {
  const k = wide ? 1.26 : 1;
  s.bind(Torso, () => {
    s.lathe(
      O,
      [
        [0.632, 0.294, 0.209],
        [0.87, 0.233, 0.185],
        [1.16, 0.33 * k, 0.247],
        [1.317, 0.392 * k, 0.23],
        [1.408, 0.214, 0.168],
      ],
      tint(c, 0.63),
      Mat.Metal,
      9,
      false,
      true,
      tint(c, 1.33),
    );
    s.lathe(
      O,
      [
        [0.762, 0.269, 0.209],
        [0.882, 0.269, 0.202],
      ],
      coal,
      Mat.Metal,
      9,
    );
    if (s.detail) {
      for (const y of [0.775, 0.869])
        s.lathe(
          O,
          [
            [y, 0.279, 0.214],
            [y + 0.021, 0.281, 0.217],
          ],
          trim,
          Mat.Brass,
          9,
        );
      s.box([0, 0.821, 0.222], [0.151, 0.097, 0.038], trim, Mat.Brass, 0.01);
      s.lathe(
        O,
        [
          [1.31, 0.36 * k, 0.254],
          [1.343, 0.355 * k, 0.237],
          [1.39, 0.222, 0.223],
        ],
        trim,
        Mat.Brass,
        9,
      );
      for (const d of sides) {
        s.rod([d * 0.332 * k, 1.304, 0.106], [0, 1.096, 0.269], 0.034, trim, Mat.Brass, 0.026);
        s.rod([d * 0.22, 0.76, 0.177], [d * 0.3, 0.52, 0.196], 0.026, trim, Mat.Brass, 0.014);
        s.quad(
          [d * 0.058, 0.777, 0.219],
          [d * 0.241, 0.77, 0.156],
          [d * 0.298, 0.528, 0.208],
          [d * 0.087, 0.46, 0.294],
          tint(c, 0.9),
          Mat.Cloth,
        );
      }
    }
    crest(s, [0, 1.11, 0.261], wide ? 0.15 : 0.112, glow, trim);
  });
  if (robe) {
    s.lathe(
      O,
      [
        [0.088, 0.43, 0.325],
        [0.25, 0.4, 0.285],
        [0.59, 0.281, 0.197],
        [0.74, 0.284, 0.227],
      ],
      tint(c, 0.5),
      Mat.Cloth,
      10,
      false,
      false,
      c,
    );
    if (s.detail) {
      s.lathe(
        O,
        [
          [0.097, 0.432, 0.327],
          [0.13, 0.442, 0.321],
        ],
        trim,
        Mat.Brass,
        10,
      );
      for (const d of sides) {
        s.quad(
          [d * 0.09, 0.736, 0.21],
          [d * 0.272, 0.72, 0.166],
          [d * 0.374, 0.08, 0.28],
          [d * 0.12, 0.02, 0.36],
          c,
          Mat.Cloth,
        );
        s.rod([d * 0.092, 0.69, 0.216], [d * 0.122, 0.067, 0.37], 0.016, trim, Mat.Brass);
      }
    }
  } else boots(s, c, trim !== wood, wide);
}

function cape(s: Sculpt, c: number, boss = false) {
  if (!s.detail && !boss) return;
  s.bind(Torso, () => {
    const strips = s.detail ? 7 : 3;
    const p = (j: number, t: number): V => {
      const f = j / strips - 0.5;
      return [
        f * (0.67 + 0.55 * t),
        1.366 - t * (boss ? 1.19 : 0.91) + (t === 1 && j % 2 ? 0.089 : 0),
        -0.201 - 0.285 * t * t - 0.074 * sin(f * 24) * t,
      ];
    };
    for (let i = 0; i < strips; i++)
      for (let row = 0; row < 3; row++) {
        const a = row / 3,
          b = (row + 1) / 3;
        s.quad(p(i, a), p(i + 1, a), p(i + 1, b), p(i, b), tint(c, 0.78 + (i % 2) * 0.28), Mat.Banner);
      }
    if (s.detail && boss)
      for (const i of [0, strips]) s.line([p(i, 0), p(i, 0.46), p(i, 1)], 0.014, brass, Mat.Brass);
  });
}

function hood(s: Sculpt, c: number, glow: number, skull = false) {
  s.bind(Head, () => {
    s.lathe(
      O,
      [
        [1.344, 0.324, 0.236, 0, -0.057],
        [1.614, 0.285, 0.28, 0, -0.026],
        [1.8, 0.229, 0.221, 0, -0.076],
        [1.94, 0.054, 0.072, 0, -0.225],
      ],
      tint(c, 0.7),
      Mat.Cloth,
      9,
      false,
      true,
      tint(c, 1.22),
    );
    s.oval([0, 1.568, 0.126], [0.216, 0.223, 0.171], deep, Mat.Paint, 9, 6);
    if (skull) {
      s.oval([0, 1.616, 0.159], [0.194, 0.164, 0.16], bone, Mat.Stone, 8, 6, false);
      s.box([0, 1.483, 0.219], [0.213, 0.129, 0.15], bone, Mat.Stone, 0.02);
      if (s.detail) {
        s.tri([-0.033, 1.535, 0.309], [0, 1.58, 0.315], [0.033, 1.535, 0.309], deep);
        for (let i = -2; i <= 2; i++)
          s.box([0.034 * i, 1.434, 0.288], [0.023, 0.074, 0.022], bone, Mat.Stone);
      }
    }
    for (const d of sides) {
      eye(s, [d * 0.087, 1.625, skull ? 0.304 : 0.273], 0.069, glow, d);
      if (s.detail)
        s.line(
          [
            [d * 0.275, 1.41, 0.183],
            [d * 0.23, 1.69, 0.179],
            [d * 0.126, 1.793, 0.152],
            [0, 1.809, 0.166],
          ],
          0.016,
          brass,
          Mat.Brass,
        );
    }
  });
}
function goblin(s: Sculpt, c: number, helm: number, kind: number) {
  s.bind(Head, () => {
    s.oval([0, 1.577, 0.077], [0.307, 0.315, 0.243], tint(c, 0.72), Mat.Skin, 10, 7, true, tint(c, 1.22));
    s.oval([0, 1.432, 0.242], [0.209, 0.115, 0.157], tint(c, 1.08), Mat.Skin, 8, 5);
    for (const d of sides) {
      s.rod([d * 0.181, 1.6, 0.083], [d * 0.562, 1.807, -0.048], 0.131, c, Mat.Skin, 0, 5);
      if (s.detail) {
        s.tri(
          [d * 0.231, 1.552, 0.179],
          [d * 0.508, 1.776, -0.008],
          [d * 0.264, 1.695, 0.16],
          0xb87668,
          Mat.Skin,
        );
        s.rod([d * 0.213, 1.448, 0.258], [d * 0.117, 1.433, 0.378], 0.012, coal, Mat.Paint, 0.009);
        tooth(s, [d * 0.142, 1.416, 0.342], [d * 0.173, 1.562, 0.361], 0.039);
      }
      if (kind === 3) {
        s.rod([d * 0.122, 1.633, 0.203], [d * 0.119, 1.633, 0.334], 0.128, brass, Mat.Brass, 0.113, 8);
        s.rod([d * 0.119, 1.633, 0.32], [d * 0.119, 1.633, 0.354], 0.084, flare, Mat.Light, 0.069, 8);
      } else eye(s, [d * 0.12, 1.605, 0.288], 0.083, kind === 14 ? sun : flare, d, true);
      if (kind === 0 || kind === 1)
        arcTube(
          s,
          [
            [d * 0.264, 1.763, 0.03],
            [d * 0.405, 1.81, 0.05],
            [d * 0.466, 2.01, 0.102],
          ],
          0.081,
          bone,
          Mat.Stone,
        );
    }
    if (s.detail) {
      s.rod([0, 1.578, 0.242], [0, 1.521, 0.399], 0.064, tint(c, 0.8), Mat.Skin, 0.084, 6);
      s.rod([-0.125, 1.434, 0.381], [0.125, 1.434, 0.381], 0.011, coal);
    }
    s.lathe(
      O,
      [
        [1.687, 0.34, 0.286, 0, 0.048],
        [1.766, 0.327, 0.278, 0, 0.036],
        [1.894, 0.239, 0.185, 0, 0.026],
        [1.947, 0.07, 0.07],
      ],
      helm,
      Mat.Metal,
      9,
    );
    if (s.detail) {
      s.lathe(
        O,
        [
          [1.678, 0.345, 0.289, 0, 0.048],
          [1.72, 0.354, 0.301, 0, 0.043],
        ],
        brass,
        Mat.Brass,
        10,
      );
      crest(s, [0, 1.767, 0.315], 0.063, flare);
    }
  });
}
type Motion = {
  time: number;
  clock: number;
  x: number;
  z: number;
  step: number;
  stride: number;
  winding: boolean;
  wind: number;
  release: number;
  hit: number;
};
const tracked = new WeakMap<Director, Map<number, Motion>>();
function track(camera: Director, m: Enemy, e: Environment, options: EnemyOptions) {
  const idle = options.inspect || m.kind === 20;
  let cache = tracked.get(camera);
  if (!cache) {
    cache = new Map();
    tracked.set(camera, cache);
  }
  let s = cache.get(m.id);
  if (!s || s.time > e.time || e.time - s.time > 0.55 || idle) {
    s = {
      time: e.time,
      clock: 0,
      x: m.x,
      z: m.z,
      step: options.step ?? m.id * 1.41,
      stride: 0,
      winding: false,
      wind: 0,
      release: -20,
      hit: 0,
    };
    if (!idle) {
      if (cache.size > 520)
        for (const [id, motion] of cache) if (e.time - motion.time > 0.6) cache.delete(id);
      if (cache.size > 520) cache.delete(cache.keys().next().value!);
      cache.set(m.id, s);
    }
  }
  const dt = e.still ? e.dt : max(0, e.time - s.time);
  s.clock += dt;
  const distance = min(dt * 7, hypot(m.x - s.x, m.z - s.z));
  const motion = m.tell || m.frozen || idle ? 0 : clamp(distance / (max(0.003, dt) * 1.36));
  s.time = e.time;
  s.x = m.x;
  s.z = m.z;
  s.stride += clamp(dt * 13) * (motion - s.stride);
  if (options.step !== undefined && !idle) s.stride = 1;
  if (!m.frozen) {
    s.step = options.step ?? s.step + distance * (m.boss >= 0 ? 2.16 : 3.85);
  }
  if (m.tell > 0 && !idle) {
    s.wind = s.winding ? min(1, s.wind + dt * 2.7) : 0.36;
    s.winding = true;
  } else {
    if (s.winding && !m.frozen) s.release = s.clock;
    s.winding = false;
    s.wind = max(0, s.wind - dt * 9);
  }
  s.hit = m.hit > 0 ? clamp(m.hit / 5) : max(0, s.hit - dt * 8);
  return s;
}
function animate(
  m: Enemy,
  e: Environment,
  camera: Director,
  options: EnemyOptions,
  r: number,
  h: number,
  detail: number,
) {
  const kind = m.kind,
    boss = m.boss;
  const s = track(camera, m, e, options);
  const t = (m.frozen ? 0 : e.time) + m.id * 0.422;
  const still = options.inspect || m.frozen;
  const flyer = kind === 7 || boss === roc;
  const beast = kind === 10 || kind === 12 || boss === quartz;
  const floating = kind === 16 || kind === 18 || boss === architect || boss === astronomer;
  const wind = still ? 0 : s.wind;
  const strike = still ? 0 : sin(PI * clamp((s.clock - s.release) / 0.32));
  const swing = sin(s.step) * s.stride;
  const bob = still || e.still ? 0 : m.flying || floating ? 0.093 * sin(t * 3.1) : 0.051 * abs(swing);
  const hide = m.hidden && kind === 9;
  const root = T(m.x, m.y + h * bob, m.z, m.yaw, 0, 0, r, h, r);
  const joints: (M | undefined)[] = [];
  const pose = (joint: number, parent: M, p: V, yaw = 0, pitch = 0, roll = 0) => {
    const m = multiply(parent, pivot(p, yaw, pitch, roll));
    joints[joint] = m;
    return m;
  };
  if (hide) return { root, joints };
  const stagger = e.still ? 0 : s.hit * (boss >= 0 ? 0.072 : 0.168);
  const breathe = still || e.still ? 0 : 0.027 * sin(t * 3.24);
  const lean = beast
    ? wind * 0.16 - strike * 0.17
    : kind === 1 || kind === 17 || boss === molten
      ? -wind * 0.19 + strike * 0.362
      : wind * 0.091 + strike * 0.157;
  const body = pose(Torso, root, [0, 0.64, 0], 0.094 * swing, lean - stagger + breathe, swing * 0.031);
  const head = pose(
    Head,
    body,
    kind === 9 ? [0, 1.04, -0.42] : [0, 1.37, beast ? 0.633 : 0],
    -swing * 0.064,
    kind === 9
      ? -0.361 * wind + 0.291 * strike + breathe * 3
      : -0.114 * wind + 0.142 * strike - stagger * 0.72 - breathe,
    0,
  );
  if (kind === 9) pose(Jaw, body, [0, 0.997, 0.385], sin(t * 3.9) * 0.088, 0.078 * wind);
  if (beast || flyer) pose(Jaw, head, [0, beast ? 1.029 : 1.291, 0.896], 0, breathe + 0.47 * wind);
  if (flyer || beast) pose(Tail, body, [0, 0.995, -0.51], 0.197 * sin(t * 3.21), 0.132 * sin(t * 2.02));
  for (let i = 0; i < 2; i++) {
    const d = sides[i];
    if (!floating) {
      const shift = d * swing;
      const front = pose(
        Leg + i,
        root,
        [0, beast ? 0.962 : 0.733, beast ? 0.362 : 0],
        0,
        shift * 0.502 + wind * 0.091,
        0,
      );
      if (beast) pose(Hind + i, root, [0, 0.91, -0.584], 0, -shift * 0.437, 0);
      if (detail && !beast) pose(Shin + i, front, [0, 0.393, 0.068], 0, abs(shift) * 0.301);
    }
    if (flyer) {
      const flap = still || e.still ? 0.087 : m.flying ? 0.45 * sin(t * (boss === roc ? 3.48 : 7.54)) : -0.48;
      pose(
        Wing + i,
        body,
        [d * 0.275, 1.242, 0],
        d * wind * 0.366,
        wind * 0.142,
        d * (flap + 0.417 * wind - 0.323 * strike),
      );
    }
    if (!beast && !flyer && kind !== 9 && kind !== 16 && kind !== 20) {
      let lift = 0.131 * wind - 0.34 * strike,
        spread = 0;
      if (kind === 1 || kind === 17 || boss === molten || boss === mill) {
        lift = -2.21 * wind - 0.83 * strike;
        spread = d * 0.394 * wind;
      } else if (kind === 19) {
        lift = 0.69 * wind - 0.65 * strike + 0.374 * d * sin(t * 6.28);
      } else if (kind === 18 || boss === thorn) {
        lift = 0.54 * wind - 1.42 * strike + 0.201 * sin(t * 4.43 + d);
        spread = d * 0.256 * wind;
      } else if ([4, 5, 11, 13].includes(kind) || [rime, architect, astronomer].includes(boss)) {
        lift = -0.47 - 0.999 * wind + 0.51 * strike;
        spread = d * (0.419 + 0.824 * wind);
      } else if (boss === sovereign) {
        lift = -1.172 * wind + 0.527 * strike;
        spread = d * (0.321 + 0.683 * wind);
      } else if (i === 1) {
        lift = 0.864 * wind - 1.254 * strike;
        spread = d * 0.511 * wind;
      }
      const arm = pose(
        Arm + i,
        body,
        [d * 0.371, 1.236, 0],
        d * 0.049,
        lift - d * swing * 0.317 + breathe,
        spread,
      );
      pose(Palm + i, arm, [d * 0.451, 0.791, 0.234], 0, -0.157 * wind);
    }
  }
  if (m.maxPart > 0 && m.part <= 0) joints[Guard] = multiply(root, T(0, 0.63, 0, 0, 0, 0, 0.0001));
  else if (boss === cinder || kind === 8) {
    // Lower the shield enough to keep the visor readable until the charge.
    const offset = multiply(body, T(-0.177 + 0.147 * wind, -0.123 + 0.28 * wind, 0.024 + 0.126 * strike));
    pose(Guard, offset, [-0.27, 1, 0.362], -0.18 + 0.126 * wind, 0.133 * strike);
  } else joints[Guard] = body;
  if (kind === 10) pose(Orbit, body, [0, 1.39, -0.16], 0, -wind * 0.362 + strike * 0.269);
  else if (kind === 11 || kind === 16 || boss === astronomer || boss === architect)
    pose(Orbit, body, [0, 1, 0], t * 0.741 + wind * 0.628);
  if (kind === 16 || boss === mill || boss === rime || boss === astronomer || boss === architect) {
    const y = boss === architect || boss === mill ? 1.18 : kind === 16 ? 1 : 1.332;
    const speed = boss === mill ? 1.199 : boss === rime ? 0.171 : 0.381;
    pose(Wheel, body, [0, y, 0], 0, 0, t * speed + wind * (boss === mill ? TAU : PI * 0.5));
  }
  return { root, joints };
}

/** Assemble the same rig for the field, boss entrance and codex turntable. */
export function drawEnemy(
  stage: Stage,
  mob: Enemy,
  e: Environment,
  camera: Director,
  options: EnemyOptions = {},
) {
  const b = mob.boss,
    k = mob.kind;
  const template = b >= 0 ? maps[b] : enemies[k];
  const scale = options.scale ?? 1;
  const h = (template?.height ?? 1.8) * 0.5 * scale;
  const r = (template?.radius ?? 0.52) * (k === 7 ? 1.36 : b === roc ? 1.39 : 1.62) * scale;
  const p = point(mob);
  const distance = hypot(camera.eye[0] - p[0], camera.eye[1] - p[1] - h, camera.eye[2] - p[2]);
  const detail = Number(!!options.inspect || distance < (b >= 0 ? 42 : e.low ? 7.5 : 15));
  const hidden = !!mob.hidden && !options.inspect;
  const t = e.time + mob.id * 0.437;
  if (!options.inspect) {
    // Contact patches remain beneath flyers and follow elevated routes.
    const ground = groundAt(camera.layout, mob.x, mob.z, mob.y + 0.12);
    const level = mob.flying ? ground : mob.y;
    const foot: V = [mob.x, level + 0.038, mob.z];
    contact(stage, foot, r * 0.73, mob.flying ? 0.29 : 0.62, r * 0.569);
    if (hidden && k === 6) {
      for (let i = 0; i < 2; i++) {
        const v = (t * 1.23 + i * 0.5) % 1;
        stage.draw(
          'tunnel',
          (s) => s.ring(O, 1, 0.099, 0xffd69a, Mat.Mark, 17),
          T(foot[0], foot[1] + 0.034, foot[2], 0, 0, 0, r * (0.39 + v * 0.78)),
          0xffaa61,
          0.59 * (1 - v),
          'translucent',
        );
      }
      return;
    }
  }
  const { root, joints } = animate(mob, e, camera, options, r, h, detail);
  const key = 'foe/' + (b >= 0 ? 'boss' + b : k === 9 && hidden ? 'cache' : k);
  const fx = !options.inspect;
  const lit = fx && mob.hit > 0;
  const faded = hidden && k !== 9;
  const tintColor = mob.frozen ? 0x79cbff : lit ? 0xffab7e : mob.elite ? 0xffd7a1 : 0xffffff;
  const model = (s: Sculpt) => enemyBody(s, k, b, hidden);
  stage.draw(
    key,
    model,
    root,
    tintColor,
    faded ? 0.15 + 0.055 * sin(t * 13) : 1,
    faded ? 'translucent' : 'opaque',
    joints,
    detail,
  );
  if (!fx || hidden) return;
  if (lit && detail && !e.low && !e.still)
    stage.draw(key, model, root, 0xffc7a6, 0.49 * clamp(mob.hit / 5), 'add', joints, detail);
  if (mob.elite) {
    const color = elements[mob.element] ?? sun;
    stage.draw(
      'elite-crown',
      (s) => {
        for (let i = 0; i < 5; i++)
          s.group(T(0, 0, 0, (TAU * i) / 5), () =>
            s.crystal([0, 0, 0.212], 0.052, 0.228, 0xffffff, Mat.Light, 4),
          );
      },
      multiply(root, T(0, 2.073 + 0.032 * sin(t * 4), 0, t)),
      color,
    );
  }
  if (mob.shield && k !== 8 && b !== cinder) {
    stage.draw(
      'foe-barrier',
      (s) => s.oval([0, 1, 0], [0.857, 1.157, 0.882], 0xffffff, Mat.Crystal, 12, 8, false),
      root,
      k === 16 ? lilac : sun,
      0.187 + 0.052 * sin(t * 6),
      'translucent',
    );
  }
  if (mob.frozen) {
    stage.draw(
      'foe-ice',
      (s) => {
        for (let j = 0; j < 5; j++)
          s.group(T(0, 0, 0, (TAU * j) / 5, 0.274), () =>
            s.crystal([0, 0.398, 0.401], 0.147, 0.937 + (j % 3) * 0.214, frost),
          );
      },
      root,
      0xffffff,
      0.82,
      'translucent',
    );
  }
  if (mob.tell > 0) {
    const heat = 1 - clamp(mob.tell / (b >= 0 ? 59 : 27));
    const center = at(joints[Torso] ?? root, [0, 1.187, 0.28]);
    halo(stage, camera, center, h * (0.58 + 0.527 * heat), flare, 0.241 + 0.158 * heat);
    if ((detail || b >= 0) && !e.low)
      for (let i = 0; i < 3; i++) {
        const a = (TAU * i) / 3 + t * 4;
        mote(
          stage,
          at(root, [sin(a) * 0.658, 1 + 0.315 * sin(t + 2 * i), cos(a) * 0.673]),
          0.072 * r,
          sun,
          0.846,
          1.9,
          -a,
          0.096,
        );
      }
  }
  if (b >= 0 && mob.phase === 3 && !e.low) {
    const core = at(root, [0, 1.19, 0.376]);
    halo(stage, camera, core, 0.672 * h, flare, 0.296 + 0.083 * sin(t * 5));
    for (let j = 0; j < 5; j++) {
      const a = (TAU * j) / 5 + t * 0.91;
      mote(stage, at(root, [sin(a) * 0.732, (t + j * 0.474) % 2.1, cos(a) * 0.732]), r * 0.034, sun, 0.69, 2);
    }
  }
}
function helm(
  s: Sculpt,
  c: number,
  trim: number,
  glow: number,
  style: 'crest' | 'crown' | 'visor' | 'horns',
) {
  s.bind(Head, () => {
    s.lathe(
      O,
      [
        [1.355, 0.147, 0.13, 0, 0.053],
        [1.566, 0.232, 0.204, 0, 0.059],
        [1.763, 0.203, 0.193, 0, 0.024],
        [1.856, 0.074, 0.086],
      ],
      c,
      Mat.Metal,
      9,
    );
    s.lathe(
      O,
      [
        [1.592, 0.251, 0.218, 0, 0.061],
        [1.73, 0.255, 0.221],
        [1.825, 0.192, 0.172],
        [1.879, 0.075, 0.062],
      ],
      tint(c, 1.31),
      Mat.Metal,
      10,
    );
    for (const d of sides) {
      s.rod([0, 1.565, 0.294], [d * 0.161, 1.61, 0.223], 0.041, glow, Mat.Light, 0.028, 5);
      if (s.detail) {
        s.rod([0, 1.6, 0.295], [d * 0.195, 1.65, 0.204], 0.033, trim, Mat.Brass, 0.042);
        s.rod([d * 0.191, 1.585, 0.195], [d * 0.133, 1.387, 0.223], 0.053, tint(c, 0.87), Mat.Metal, 0.024);
        for (let i = 1; i < 4; i++)
          s.rod(
            [d * i * 0.034, 1.51, 0.262 - i * 0.009],
            [d * i * 0.031, 1.422, 0.229 - i * 0.006],
            0.011,
            deep,
            Mat.Paint,
          );
      }
      if (style === 'horns')
        arcTube(
          s,
          [
            [d * 0.177, 1.692, 0.009],
            [d * 0.367, 1.773, 0.073],
            [d * 0.45, 1.983, 0.091],
            [d * 0.369, 2.14, 0.161],
          ],
          0.115,
          trim,
          Mat.Brass,
        );
      if (style === 'visor') s.crystal([d * 0.249, 1.73, 0.02], 0.104, 0.44, glow, Mat.Crystal);
    }
    if (s.detail) s.rod([0, 1.72, 0.21], [0, 1.439, 0.254], 0.055, trim, Mat.Brass, 0.022, 5);
    if (style === 'crest') {
      s.lathe(
        O,
        [
          [1.782, 0.046, 0.16],
          [1.93, 0.074, 0.305, 0, -0.055],
          [2.012, 0.045, 0.243, 0, -0.083],
        ],
        red,
        Mat.Cloth,
        8,
      );
      s.rod([0, 1.939, -0.251], [0, 1.617, -0.461], 0.114, red, Mat.Cloth, 0);
    }
    if (style === 'crown') {
      s.cylinder([0, 1.76, 0], 0.273, 0.129, trim, Mat.Brass, 8, 0.32);
      for (let i = 0; i < 8; i++) {
        const a = (TAU * i) / 8;
        s.rod(
          [sin(a) * 0.247, 1.76, cos(a) * 0.247],
          [sin(a) * 0.374, 2.025 - (i % 2) * 0.116, cos(a) * 0.374],
          0.083,
          trim,
          Mat.Brass,
          0,
          4,
        );
      }
    }
    crest(s, [0, 1.728, 0.235], 0.074, glow, trim);
  });
}
function arms(s: Sculpt, c: number, trim: number, large = false, robe = false, claw = false) {
  both(s, Arm, (d, i) => {
    const hand: V = [d * (large ? 0.581 : 0.452), 0.783, 0.254];
    const shoulder: V = [d * (large ? 0.482 : 0.361), 1.275, 0];
    const elbow: V = [d * (large ? 0.6 : 0.448), 0.988, -0.028];
    const r = large ? 0.193 : 0.126;
    s.rod(shoulder, elbow, r, c, robe ? Mat.Cloth : Mat.Metal, r * 0.73);
    s.rod(elbow, hand, r * 0.8, c, robe ? Mat.Cloth : Mat.Metal, r * (robe ? 1.54 : 1));
    plate(s, shoulder, r * 1.52, r * 1.54, c, trim);
    s.bind(Palm + i, () => knuckle(s, hand, r * 0.93, tint(c, 0.86), claw));
    if (s.detail) {
      s.rod(
        [hand[0], 0.827, 0.177],
        [hand[0], 0.807, 0.213],
        r * (robe ? 1.52 : 1.04),
        trim,
        Mat.Brass,
        r * (robe ? 1.6 : 1.08),
      );
      crest(s, [shoulder[0], 1.265, r * 1.61], r * 0.54, flare, trim);
      if (large)
        for (const k of [-1, 0, 1]) {
          tooth(
            s,
            [d * (0.509 + k * 0.105), 1.351, 0.014],
            [d * (0.632 + k * 0.21), 1.583 - k * 0.054, -0.074],
            0.078,
            trim,
          );
        }
    }
  });
}
function cleaver(s: Sculpt, p: V, glow: number, slim = false) {
  s.group(T(...p, -0.31, -0.27, -0.23), () => {
    s.rod([0, -0.18, 0], [0, 0.173, 0], 0.041, wood, Mat.Wood);
    s.rod([-0.162, 0.146, 0], [0.162, 0.146, 0], 0.038, brass, Mat.Brass);
    if (slim)
      s.lathe(
        O,
        [
          [0.146, 0.053, 0.025],
          [0.33, 0.102, 0.038],
          [0.57, 0.063, 0.029, 0.074],
          [0.728, 0, 0, 0.053],
        ],
        steel,
        Mat.Metal,
        4,
        false,
        true,
        edge,
        PI / 4,
      );
    else
      s.lathe(
        O,
        [
          [0.14, 0.071, 0.038],
          [0.368, 0.142, 0.054, 0.03],
          [0.72, 0.18, 0.04, 0.055],
          [0.79, 0.019, 0.016, -0.097],
        ],
        steel,
        Mat.Metal,
        4,
        false,
        true,
        cream,
        PI / 4,
      );
    if (s.detail) {
      s.rod([0, 0.17, 0.047], [0.039, 0.57, 0.047], 0.022, glow, Mat.Light, 0.003, 4);
      crest(s, [0, 0.15, 0.035], 0.073, glow);
    }
  });
}
function ward(s: Sculpt, p: V, r: number, metal: number, glow: number, spiked = false) {
  s.group(T(...p, 0, 0, 0, r), () => {
    s.loft(
      [-0.094, 0.022].map((z) => [
        [0, -1, z],
        [0.65, -0.43, z - 0.086],
        [0.71, 0.65, z - 0.098],
        [0, 0.88, z],
        [-0.71, 0.65, z - 0.098],
        [-0.65, -0.43, z - 0.086],
      ]),
      brass,
      Mat.Brass,
    );
    for (const d of sides) {
      s.quad(
        [0, -0.857, 0.08],
        [d * 0.578, -0.399, -0.018],
        [d * 0.627, 0.56, -0.029],
        [0, 0.754, 0.08],
        metal,
        Mat.Metal,
      );
      if (s.detail) {
        s.rod([0, -0.48, 0.113], [d * 0.478, 0.152, 0.025], 0.038, brass, Mat.Brass);
        s.rod([0, -0.27, 0.113], [d * 0.519, 0.364, 0.028], 0.032, brass, Mat.Brass);
        if (spiked)
          for (const x of [0.29, 0.602])
            tooth(s, [d * x, 0.602, -0.024], [d * x * 1.24, 1.08 - x * 0.26, 0.094], 0.143, edge);
      }
    }
    crest(s, [0, 0.088, 0.083], 0.394, glow);
    if (s.detail) s.rod([0, -0.45, 0.133], [0, -0.793, 0.134], 0.049, glow, Mat.Light, 0);
  });
}
function staff(s: Sculpt, p: V, c: number, style: 'fern' | 'moon' | 'sickle' | 'glass') {
  s.group(T(...p, 0, -0.082, -0.16), () => {
    s.rod([0, -0.67, 0], [0, 0.852, 0], 0.048, wood, Mat.Wood, 0.038);
    s.cylinder([0, 0.663, 0], 0.069, 0.171, brass, Mat.Brass, 7);
    if (style === 'sickle') {
      s.lathe(
        O,
        [
          [0.659, 0.057, 0.032],
          [0.796, 0.154, 0.038, -0.052],
          [0.947, 0.168, 0.044, 0.069],
          [0.999, 0.088, 0.03, 0.264],
        ],
        steel,
        Mat.Metal,
        6,
      );
      s.rod([0.241, 0.959, 0], [0.408, 0.73, 0], 0.088, cream, Mat.Metal, 0, 5);
      s.rod([0, 0.832, 0.066], [0.225, 0.94, 0.06], 0.025, c, Mat.Light, 0.014);
    } else if (style === 'fern') {
      for (const d of sides) {
        arcTube(
          s,
          [
            [0, 0.61, 0],
            [d * 0.202, 0.879, 0],
            [d * 0.142, 1.111, 0],
          ],
          0.073,
          wood,
          Mat.Wood,
        );
        s.rod([d * 0.153, 0.852, 0], [d * 0.316, 0.945, -0.034], 0.083, sage, Mat.Leaf, 0, 4);
      }
    } else if (style === 'glass') {
      for (const d of sides) s.crystal([d * 0.123, 0.858, 0], 0.061, 0.406, c, Mat.Crystal);
    } else {
      s.group(T(0, 0.945, 0, 0, PI / 2), () => s.hoop(O, 0.197, 0.028, brass, Mat.Brass, 14, 4));
    }
    s.crystal([0, 0.922, 0], 0.094, 0.31, c, Mat.Light);
  });
}
function brokenGear(s: Sculpt, p: V) {
  s.group(T(...p, 0, PI / 2), () => {
    s.ring(O, 0.167, 0.046, brass, Mat.Brass, 12, 0.491, TAU - 0.645);
    for (let i = 1; i < 8; i++)
      s.group(T(0, 0, 0, (i * TAU) / 8), () => s.box([0, 0, 0.171], [0.074, 0.039, 0.08], brass, Mat.Brass));
    s.rod([-0.12, 0.012, -0.11], [0.108, 0.033, 0.116], 0.029, flare, Mat.Light);
  });
}
function drummer(s: Sculpt) {
  s.bind(Torso, () => {
    s.group(T(0, 0.781, 0.321, 0, 0.46), () => {
      s.cylinder(O, 0.325, 0.396, 0x563750, Mat.Wood, 12, 0.354);
      for (const d of sides) s.cylinder([0, d * 0.198, 0], 0.369, 0.064, brass, Mat.Brass, 12);
      s.cylinder([0, 0.227, 0], 0.324, 0.02, cream, Mat.Cloth, 14);
      s.ring([0, 0.242, 0], 0.216, 0.026, lilac, Mat.Light);
      if (s.detail)
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12,
            b = a + TAU / 12;
          s.rod(
            [0.37 * sin(a), 0.171, 0.37 * cos(a)],
            [0.347 * sin(b), -0.174, 0.347 * cos(b)],
            0.016,
            edge,
            Mat.Brass,
          );
        }
    });
  });
  both(s, Arm, (d) => {
    s.rod([d * 0.56, 0.721, 0.184], [d * 0.188, 1.224, 0.563], 0.026, wood, Mat.Wood);
    s.oval([d * 0.188, 1.224, 0.563], [0.056, 0.067, 0.054], lilac, Mat.Light, 6, 4);
  });
}
function infantry(s: Sculpt, id: number) {
  const big = id === 1;
  const robe = [4, 5, 11].includes(id);
  const body = [
    rust,
    ox,
    0x382f63,
    0x435768,
    0x39765d,
    0x493264,
    0,
    0,
    iron,
    0,
    0,
    0x494378,
    0,
    ice,
    0x85482b,
    red,
    0,
    0,
    0,
    0x513275,
  ][id];
  const trim = id === 13 ? frost : robe ? 0xd4b68b : brass;
  const glow = id === 4 ? jade : id === 13 ? frost : [5, 11, 19].includes(id) ? lilac : flare;
  cuirass(s, body, trim, big, robe, glow);
  arms(s, body, trim, big, robe, id === 1 || id === 5);
  if ([0, 1, 3, 14, 19].includes(id)) goblin(s, id === 1 ? 0xc47850 : skin, body, id);
  else if (robe || id === 2) hood(s, body, glow, id === 5);
  else helm(s, body, trim, glow, id === 13 ? 'visor' : 'crest');
  switch (id) {
    case 0:
      s.bind(Arm + 1, () => cleaver(s, [0.457, 0.8, 0.268], flare));
      s.bind(Arm, () => ward(s, [-0.441, 0.807, 0.432], 0.32, iron, flare));
      break;
    case 1:
      both(s, Arm, (d) => {
        const p: V = [d * 0.611, 0.79, 0.288];
        plate(s, p, 0.229, 0.41, iron);
        if (s.detail) {
          s.cylinder([p[0], 0.557, p[2]], 0.169, 0.037, brass, Mat.Brass, 8);
          s.cylinder([p[0], 0.536, p[2]], 0.092, 0.039, flare, Mat.Light, 4);
        }
        for (const n of [-1, 1])
          tooth(s, [p[0] + n * 0.115, 0.762, 0.427], [p[0] + n * 0.162, 0.7, 0.603], 0.077);
      });
      break;
    case 2:
      cape(s, 0x5c2146);
      both(s, Arm, (d) =>
        s.group(T(d * 0.454, 0.791, 0.312, d * 0.7, 0, -d * 0.289), () => cleaver(s, O, flare, true)),
      );
      s.bind(Head, () => {
        for (const d of sides) tooth(s, [d * 0.193, 1.736, 0.039], [d * 0.331, 1.955, -0.208], 0.084, red);
      });
      break;
    case 3:
      s.bind(Torso, () => {
        s.box([0, 1.209, -0.296], [0.586, 0.542, 0.263], wood, Mat.Wood, 0.039);
        for (const d of sides) s.cylinder([d * 0.186, 1.39, -0.317], 0.13, 0.492, red, Mat.Metal, 7);
        if (s.detail) {
          brokenGear(s, [0, 1.143, 0.321]);
          s.group(T(0, 1.23, -0.431, PI), () => brokenGear(s, O));
        }
      });
      s.bind(Arm + 1, () =>
        s.group(T(0.476, 0.785, 0.297, 0, -0.32, -0.21), () => {
          s.rod([0, -0.18, 0], [0, 0.461, 0], 0.052, steel, Mat.Metal);
          for (const d of sides)
            arcTube(
              s,
              [
                [0, 0.411, 0],
                [d * 0.137, 0.55, 0],
                [d * 0.094, 0.742, 0],
              ],
              0.109,
              steel,
            );
        }),
      );
      break;
    case 4:
    case 5:
    case 11:
      s.bind(Arm + 1, () =>
        staff(s, [0.48, 0.807, 0.291], glow, id === 4 ? 'fern' : id === 5 ? 'sickle' : 'moon'),
      );
      if (id !== 5) s.bind(Arm, () => s.crystal([-0.471, 0.958, 0.392], 0.109, 0.21, glow, Mat.Light));
      if (id === 4)
        s.bind(Head, () => {
          for (const d of sides) {
            arcTube(
              s,
              [
                [d * 0.187, 1.778, 0],
                [d * 0.364, 1.919, -0.016],
                [d * 0.429, 2.037, 0.084],
              ],
              0.074,
              wood,
              Mat.Wood,
            );
            tooth(s, [d * 0.309, 1.861, 0], [d * 0.269, 2.011, 0.089], 0.051);
          }
        });
      if (id === 11)
        s.bind(Orbit, () => {
          for (let i = 0; i < 3; i++)
            s.group(T(0, 0, 0, (TAU * i) / 3), () =>
              s.crystal([0, 1.04, 0.641], 0.063, 0.318, lilac, Mat.Crystal),
            );
        });
      break;
    case 8:
      cape(s, red);
      s.bind(Guard, () => ward(s, [-0.19, 0.927, 0.521], 0.784, 0x415270, flare));
      s.bind(Arm + 1, () => cleaver(s, [0.484, 0.794, 0.285], sun));
      break;
    case 13:
      cape(s, 0x32669b);
      s.bind(Arm + 1, () => staff(s, [0.477, 0.778, 0.283], frost, 'glass'));
      both(s, Arm, (d) => {
        for (let i = 0; i < 3; i++)
          s.crystal([d * (0.322 + i * 0.084), 1.434 - 0.033 * i, 0], 0.076, 0.414 - i * 0.042, frost);
      });
      break;
    case 14:
      s.bind(Torso, () => {
        s.oval([0, 1.12, -0.358], [0.508, 0.509, 0.489], coal, Mat.Metal, 10, 7, false);
        s.cylinder([0, 1.559, -0.35], 0.143, 0.19, brass, Mat.Brass, 8);
        s.line(
          [
            [0, 1.61, -0.358],
            [0.163, 1.834, -0.307],
            [0.376, 1.967, -0.226],
          ],
          0.036,
          wood,
          Mat.Wood,
        );
        s.crystal([0.38, 1.969, -0.218], 0.089, 0.179, flare, Mat.Light);
        s.group(T(0, 1.159, -0.846, PI), () => crest(s, O, 0.2, flare));
      });
      break;
    case 15:
      s.bind(Torso, () => {
        s.rod([-0.21, 0.56, -0.271], [-0.29, 2.479, -0.281], 0.034, brass, Mat.Brass);
        s.rod([-0.39, 2.332, -0.279], [0.546, 2.332, -0.279], 0.041, brass, Mat.Brass);
        s.quad(
          [-0.236, 2.326, -0.27],
          [0.51, 2.326, -0.27],
          [0.414, 1.745, -0.497],
          [-0.214, 1.798, -0.429],
          red,
          Mat.Banner,
        );
        s.tri([-0.214, 1.798, -0.429], [0.414, 1.745, -0.497], [0.143, 1.55, -0.49], red, Mat.Banner);
        crest(s, [0.109, 2.087, -0.301], 0.173, sun);
        s.group(T(0.124, 2.096, -0.396, PI), () => crest(s, O, 0.162, sun));
        s.crystal([-0.29, 2.482, -0.281], 0.064, 0.23, sun);
      });
      break;
    case 19:
      drummer(s);
      break;
  }
}
function burrower(s: Sculpt) {
  s.lathe(
    O,
    [
      [0.048, 0.578, 0.731, 0, -0.116],
      [0.383, 0.588, 0.591],
      [1.022, 0.343, 0.383, 0, -0.096],
      [1.353, 0.355, 0.37],
    ],
    coal,
    Mat.Skin,
    10,
    false,
    true,
    ox,
  );
  for (let n = 0; n < 4; n++) {
    const y = 0.161 + n * 0.249,
      x = 0.56 - n * 0.055;
    s.lathe(
      [0, y, 0],
      [
        [0, x, x + 0.14],
        [0.112, x + 0.069, x + 0.16],
        [0.197, x - 0.022, x + 0.12],
      ],
      n % 2 ? rust : 0x874432,
      Mat.Metal,
      9,
    );
  }
  s.bind(Head, () => {
    s.oval([0, 1.43, 0.178], [0.415, 0.394, 0.475], tint(rust, 0.59), Mat.Metal, 9, 5, false, rust);
    s.cylinder([0, 1.599, 0.192], 0.438, 0.223, iron, Mat.Metal, 9, 0.334);
    s.rod([0, 1.67, 0.147], [0, 2.035, 0.312], 0.181, brass, Mat.Brass, 0, 6);
    for (const d of sides) {
      eye(s, [d * 0.188, 1.474, 0.581], 0.119, sun, d);
      arcTube(
        s,
        [
          [d * 0.327, 1.251, 0.361],
          [d * 0.413, 1.235, 0.741],
          [d * 0.161, 1.61, 0.879],
        ],
        0.144,
        bone,
        Mat.Stone,
      );
      if (s.detail)
        for (let i = 0; i < 3; i++)
          tooth(s, [d * 0.24, 1.4 - i * 0.106, 0.48], [d * 0.282, 1.441 - i * 0.108, 0.67], 0.057);
    }
  });
  both(s, Arm, (d) => {
    s.rod([d * 0.301, 1.1, 0], [d * 0.668, 0.796, 0.132], 0.131, rust, Mat.Metal, 0.199);
    arcTube(
      s,
      [
        [d * 0.668, 0.796, 0.132],
        [d * 0.76, 0.77, 0.44],
        [d * 0.564, 0.366, 0.764],
      ],
      0.173,
      iron,
    );
  });
}
function mimic(s: Sculpt, hidden: boolean) {
  const base = hidden ? 0.024 : 0.357;
  const wood = 0x9b4432;
  s.bind(Torso, () => {
    s.box([0, base + 0.344, 0], [1.284, 0.681, 0.935], wood, Mat.Wood, 0.071);
    for (const y of [base + 0.049, base + 0.655])
      s.box([0, y, 0], [1.31, 0.11, 0.963], brass, Mat.Brass, 0.031);
    for (const d of sides) s.box([d * 0.485, base + 0.34, 0], [0.128, 0.655, 0.96], brass, Mat.Brass, 0.023);
    if (hidden) s.box([0, base + 0.573, 0.488], [0.33, 0.293, 0.074], brass, Mat.Brass, 0.021);
    crest(s, [0, base + (hidden ? 0.572 : 0.301), 0.54], 0.182, hidden ? 0x5ff6ed : flare);
    if (!hidden) s.box([0, base + 0.708, 0], [1.14, 0.058, 0.758], deep, Mat.Paint);
  });
  if (!hidden) {
    for (const d of sides) {
      s.bind(Leg + Number(d > 0), () => {
        s.rod([d * 0.38, 0.44, 0], [d * 0.424, 0.14, 0.121], 0.164, iron, Mat.Metal, 0.122, 6);
        s.box([d * 0.429, 0.132, 0.14], [0.32, 0.219, 0.404], coal, Mat.Metal, 0.046);
      });
      for (let i = 1; i <= 3; i++) {
        const x = d * (i - 0.35) * 0.183;
        tooth(s, [x, base + 0.677, 0.417], [x * 0.944, base + (i === 3 ? 0.996 : 0.857), 0.471], 0.091);
      }
    }
    s.bind(Jaw, () => {
      s.oval([0, 0.951, 0.603], [0.147, 0.084, 0.392], 0xc22e59, Mat.Skin, 8, 4);
      s.oval([0, 0.842, 0.926], [0.142, 0.177, 0.142], 0xe04c68, Mat.Skin, 8, 5);
    });
  }
  s.bind(Head, () => {
    s.group(T(0, base + 0.675, -0.421, 0, hidden ? 0 : -0.612), () => {
      s.lathe(
        [0, 0, 0.423],
        [
          [0, 0.682, 0.498],
          [0.198, 0.667, 0.469],
          [0.368, 0.618, 0.381],
          [0.469, 0.568, 0.146],
        ],
        wood,
        Mat.Wood,
        8,
      );
      s.box([0, 0.035, 0.426], [1.326, 0.115, 0.981], brass, Mat.Brass, 0.021);
      for (const d of sides) {
        s.line(
          [
            [d * 0.481, 0.051, -0.041],
            [d * 0.481, 0.3, 0.035],
            [d * 0.481, 0.438, 0.23],
            [d * 0.481, 0.456, 0.555],
            [d * 0.481, 0.335, 0.768],
            [d * 0.481, 0.055, 0.902],
          ],
          0.062,
          brass,
          Mat.Brass,
          5,
        );
        if (!hidden) {
          eye(s, [d * 0.21, 0.19, 0.852], 0.148, flare, d, true);
          for (let i = 0; i < 3; i++)
            tooth(
              s,
              [d * (i + 0.54) * 0.164, 0.036, 0.819],
              [d * (i + 0.51) * 0.154, -0.254 + i * 0.037, 0.816],
              0.092,
            );
        }
      }
    });
  });
}
function wisp(s: Sculpt) {
  s.bind(Torso, () => {
    s.oval([0, 1, 0], [0.426, 0.478, 0.421], 0x413660, Mat.Crystal, 11, 7, false, 0xbeb9fb);
    s.crystal([0, 1, 0], 0.46, 1.74, 0x775bb1, Mat.Crystal, 5);
    eye(s, [0, 1, 0.438], 0.259, 0xff4278, 0, true);
  });
  s.bind(Orbit, () => {
    for (let i = 0; i < 6; i++)
      s.group(T(0, 1, 0, (TAU * i) / 6), () => {
        s.crystal([0, 0, 0.618], 0.096, i % 2 ? 0.674 : 0.453, i % 2 ? frost : lilac, Mat.Crystal, 4);
        if (s.detail) s.crystal([0, 0, 0.707], 0.042, 0.289, cream, Mat.Light);
      });
  });
  s.bind(Wheel, () => {
    s.group(T(0, 1, 0, 0, 0.263), () => {
      s.hoop(O, 0.784, 0.033, brass, Mat.Brass, 18, 4);
      if (s.detail) s.hoop(O, 0.869, 0.014, lilac, Mat.Light, 16, 3);
    });
  });
}
function leech(s: Sculpt) {
  s.bind(Torso, () => {
    s.lathe(
      O,
      [
        [0.263, 0.113, 0.148, 0, -0.203],
        [0.765, 0.281, 0.238],
        [1.32, 0.427, 0.392],
        [1.697, 0.384, 0.32, 0, -0.078],
        [1.849, 0.061, 0.071, 0, -0.269],
      ],
      0x461e4b,
      Mat.Skin,
      9,
      true,
      true,
      0xe06c80,
    );
    s.group(T(0, 1.21, 0.36, 0, PI / 2), () => {
      s.cylinder(O, 0.265, 0.124, deep, Mat.Paint, 12);
      s.hoop([0, 0.042, 0], 0.268, 0.065, red, Mat.Skin, 12, 4);
      for (let n = 0; n < 9; n++) {
        const a = (TAU * n) / 9;
        tooth(s, [sin(a) * 0.215, 0.056, cos(a) * 0.215], [sin(a) * 0.124, 0.197, cos(a) * 0.124], 0.059);
      }
    });
    for (const d of sides) eye(s, [d * 0.143, 1.551, 0.302], 0.104, 0xff3f46, d);
  });
  both(s, Arm, (d) => {
    arcTube(
      s,
      [
        [d * 0.276, 1.253, 0.024],
        [d * 0.517, 1.068, 0.269],
        [d * 0.634, 0.572, 0.352],
        [d * 0.451, 0.319, 0.659],
        [d * 0.291, 0.638, 0.728],
      ],
      0.106,
      0xc93262,
      Mat.Skin,
    );
    arcTube(
      s,
      [
        [d * 0.113, 0.823, 0],
        [d * 0.203, 0.329, -0.17],
        [d * 0.391, 0.098, -0.422],
        [d * 0.553, 0.253, -0.478],
      ],
      0.076,
      0x953664,
      Mat.Skin,
    );
  });
}
function beast(s: Sculpt, variant: 'runner' | 'siege' | 'maw') {
  const small = variant === 'runner',
    rock = variant === 'maw';
  const c = small ? 0x6a2c39 : rock ? 0x59467d : 0x723e31;
  const glow = rock ? 0xff82dd : flare;
  const x = small ? 0.258 : 0.405;
  for (const hind of [false, true])
    both(s, hind ? Hind : Leg, (d) => {
      const z = hind ? -0.422 : 0.387;
      s.rod(
        [x * d, 0.988, z],
        [x * d * 1.173, 0.467, z + (hind ? -0.14 : 0.11)],
        small ? 0.138 : 0.207,
        c,
        Mat.Fur,
        small ? 0.071 : 0.152,
      );
      s.rod(
        [x * d * 1.173, 0.467, z + (hind ? -0.14 : 0.11)],
        [x * d, 0.113, z + 0.105],
        small ? 0.098 : 0.144,
        tint(c, 0.73),
        Mat.Fur,
        small ? 0.083 : 0.126,
      );
      s.oval(
        [x * d, 0.123, z + 0.173],
        [small ? 0.124 : 0.184, 0.14, 0.227],
        rock ? stone : iron,
        Mat.Stone,
        7,
        5,
        false,
      );
      if (s.detail) {
        for (const n of [-1, 0, 1])
          tooth(
            s,
            [x * d + n * 0.088, 0.13, z + 0.273],
            [x * d + n * 0.079, 0.023, z + 0.45],
            0.065,
            rock ? lilac : bone,
          );
        s.cylinder([x * d, 0.267, z + 0.092], small ? 0.127 : 0.184, 0.093, brass, Mat.Brass, 7);
      }
    });
  s.bind(Torso, () => {
    s.oval(
      [0, 0.943, -0.076],
      [small ? 0.31 : 0.569, small ? 0.31 : 0.463, 0.823],
      tint(c, 0.73),
      Mat.Fur,
      11,
      7,
      false,
      c,
    );
    s.oval([0, 1.05, 0.346], [small ? 0.384 : 0.566, 0.437, 0.472], c, Mat.Fur, 9, 6, false, tint(c, 1.29));
    if (rock) {
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 9;
        s.group(T(sin(a) * 0.463, 1.251, cos(a) * 0.522 - 0.105, a, 0.629), () => {
          s.crystal([0, 0.271, 0], 0.157, 0.9 + (i % 3) * 0.153, i % 2 ? lilac : frost, Mat.Crystal, 5);
          if (s.detail) s.crystal([0, 0.141, 0.151], 0.103, 0.54, glow, Mat.Crystal, 5);
        });
      }
      s.crystal([0, 1.426, -0.126], 0.312, 1.07, lilac);
    }
    if (small)
      for (let i = 0; i < 5; i++) {
        s.rod(
          [0, 1.318 - i * 0.034, 0.462 - i * 0.184],
          [0, 1.656 - i * 0.049, 0.163 - i * 0.204],
          0.128,
          i % 2 ? sun : flare,
          Mat.Fire,
          0,
          5,
        );
      }
  });
  if (variant === 'siege')
    s.bind(Orbit, () => {
      s.box([0, 1.294, -0.198], [1.124, 0.232, 0.781], wood, Mat.Wood, 0.051);
      for (const d of sides) {
        s.group(T(d * 0.251, 1.428, -0.35, 0, 1.014), () => {
          s.cylinder([0, 0.344, 0], 0.21, 0.916, iron, Mat.Metal, 9, 0.178);
          s.cylinder([0, 0.769, 0], 0.231, 0.149, brass, Mat.Brass, 9);
          s.cylinder([0, 0.845, 0], 0.166, 0.021, deep, Mat.Metal, 9);
          s.cylinder([0, 0.86, 0], 0.107, 0.018, flare, Mat.Light, 9);
        });
        if (s.detail)
          s.group(T(d * 0.592, 1.357, -0.243, 0, 0, PI / 2), () => cog(s, O, 0.21, brass, 7, 0.051));
      }
    });
  s.bind(Head, () => {
    const p: V = [0, 1.19, 0.778];
    s.oval(p, [small ? 0.281 : 0.483, 0.362, 0.398], c, Mat.Fur, 9, 6, false, tint(c, 1.19));
    for (const d of sides) {
      const x = small ? 0.203 : 0.314;
      eye(s, [d * x, 1.293, 1.061], small ? 0.077 : 0.132, glow, d);
      if (small) tooth(s, [d * 0.18, 1.371, 0.769], [d * 0.336, 1.893, 0.444], 0.172, red);
      else if (rock) {
        for (let i = 0; i < 4; i++) {
          s.rod(
            [d * (0.243 + i * 0.053), 1.344 - i * 0.087, 0.795],
            [d * (0.575 + i * 0.061), 1.694 - i * 0.138, 0.563],
            0.108,
            i % 2 ? frost : lilac,
            Mat.Crystal,
            0,
            4,
          );
        }
      } else {
        arcTube(
          s,
          [
            [d * 0.228, 1.004, 1.033],
            [d * 0.44, 1.063, 1.214],
            [d * 0.533, 1.406, 1.109],
          ],
          0.131,
          bone,
          Mat.Stone,
        );
        plate(s, [d * 0.388, 1.112, 0.414], 0.201, 0.24, iron);
      }
    }
    if (rock) {
      s.oval([0, 1.098, 1.071], [0.371, 0.172, 0.315], stone, Mat.Stone, 10, 5, false);
      s.crystal([0, 1.407, 1.021], 0.104, 0.403, glow, Mat.Light);
      for (let n = -3; n <= 3; n++)
        tooth(
          s,
          [n * 0.088, 1.074, 1.32 - n * n * 0.019],
          [n * 0.081, 0.863 + abs(n) * 0.019, 1.357 - n * n * 0.021],
          0.049,
        );
      s.oval([0, 0.94, 1.041], [0.3, 0.24, 0.198], deep, Mat.Paint);
      s.oval([0, 0.909, 1.24], [0.146, 0.146, 0.1], glow, Mat.Light);
    } else {
      s.oval(
        [0, 1.103, 1.154],
        [small ? 0.168 : 0.251, small ? 0.133 : 0.185, 0.244],
        tint(c, 1.25),
        Mat.Skin,
        8,
        5,
        false,
      );
      s.oval([0, 1.142, 1.342], [0.157, 0.091, 0.086], coal, Mat.Skin, 8, 4);
      if (!small) s.rod([0, 1.281, 1.133], [0, 1.559, 1.43], 0.106, bone, Mat.Stone, 0, 6);
    }
  });
  s.bind(Jaw, () => {
    s.oval([0, 0.907, 1.113], [rock ? 0.347 : 0.211, 0.123, 0.271], c, Mat.Stone, 8, 5, false);
    for (const d of sides)
      tooth(s, [d * (rock ? 0.249 : 0.137), 0.897, 1.266], [d * (rock ? 0.274 : 0.145), 1.072, 1.291], 0.056);
  });
  s.bind(Tail, () => {
    arcTube(
      s,
      [
        [0, 1.06, -0.605],
        [0, 0.792, -0.99],
        [0.234, 0.59, -1.23],
        [0.477, 0.778, -1.311],
        [0.654, 1.214, -1.385],
      ],
      small ? 0.137 : 0.214,
      c,
      Mat.Fur,
    );
    if (small || rock) s.crystal([0.618, 1.152, -1.367], 0.123, 0.443, glow, small ? Mat.Fire : Mat.Crystal);
  });
}
function flier(s: Sculpt, bird: boolean) {
  const hide = bird ? 0x3c6b97 : 0x9a3e4a;
  const accent = bird ? frost : sun;
  const lower = bird ? cream : 0xe98e56;
  s.bind(Torso, () => {
    s.oval([0, 1.043, 0], [0.396, 0.427, 0.681], hide, Mat.Fur, 10, 7, true, tint(hide, 1.22));
    s.oval([0, 0.956, 0.259], [0.364, 0.44, 0.535], lower, Mat.Fur, 9, 6);
    if (s.detail)
      for (let i = 0; i < 4; i++)
        s.rod(
          [0, 1.382, 0.098 - i * 0.188],
          [0, 1.584 - i * 0.023, -0.102 - i * 0.206],
          0.109,
          accent,
          Mat.Crystal,
          0,
        );
    if (bird) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        s.rod(
          [sin(a) * 0.255, 1.339, 0.397 + cos(a) * 0.322],
          [sin(a) * 0.43, 1.092, 0.361 + cos(a) * 0.481],
          0.133,
          cream,
          Mat.Fur,
          0,
          6,
        );
      }
      crest(s, [0, 1.016, 0.826], 0.145, accent);
    }
  });
  s.bind(Tail, () => {
    if (bird) {
      for (let i = -3; i <= 3; i++) {
        s.group(T(0, 0.962, -0.36, i * 0.177, 0.28), () => {
          s.lathe(
            [0, 0, -0.738],
            [
              [-0.057, 0.13, 0.553],
              [0.028, 0.137, 0.624],
              [0.111, 0.086, 0.519],
            ],
            i % 2 ? hide : 0x5888bb,
            Mat.Fur,
            7,
          );
          tooth(s, [0, 0, -1.178], [0, 0, -1.535], 0.119, cream);
        });
      }
    } else {
      arcTube(
        s,
        [
          [0, 0.99, -0.594],
          [0, 0.823, -1.028],
          [0.181, 0.943, -1.486],
          [0.298, 1.246, -1.602],
          [0.198, 1.551, -1.667],
        ],
        0.137,
        hide,
        Mat.Skin,
      );
      s.crystal([0.194, 1.559, -1.666], 0.069, 0.274, sun);
    }
  });
  s.bind(Head, () => {
    s.rod([0, 1.118, 0.421], [0, 1.38, 0.781], 0.284, hide, Mat.Fur, 0.223);
    s.oval([0, 1.403, 0.772], [0.279, 0.27, 0.325], bird ? cream : hide, Mat.Fur, 9, 6);
    for (const d of sides) {
      eye(s, [d * 0.179, 1.471, 0.986], 0.099, bird ? 0x58b8ff : sun, d, true);
      s.rod(
        [d * 0.069, 1.477, 1.038],
        [d * 0.259, 1.58, 0.891],
        0.034,
        bird ? brass : rust,
        Mat.Metal,
        0.067,
      );
      if (bird) {
        for (let j = 0; j < 4; j++)
          s.rod(
            [d * 0.181, 1.551 - j * 0.045, 0.704],
            [d * (0.344 + j * 0.029), 1.983 - j * 0.13, 0.47 - j * 0.01],
            0.082,
            j % 2 ? frost : edge,
            Mat.Fur,
            0,
            5,
          );
      } else {
        arcTube(
          s,
          [
            [d * 0.122, 1.553, 0.75],
            [d * 0.269, 1.721, 0.51],
            [d * 0.324, 1.924, 0.681],
          ],
          0.09,
          bone,
          Mat.Stone,
        );
      }
    }
    if (bird) {
      s.lathe(
        [0, 1.324, 0.992],
        [
          [-0.16, 0.015, 0.029, 0, 0.319],
          [-0.056, 0.087, 0.134, 0, 0.214],
          [0.009, 0.143, 0.173, 0, 0.113],
          [0.114, 0.105, 0.106, 0, 0.042],
        ],
        rust,
        Mat.Brass,
        7,
        false,
        true,
        edge,
      );
      crest(s, [0, 1.573, 0.991], 0.11, frost);
    } else {
      s.oval([0, 1.347, 1.091], [0.183, 0.107, 0.253], red, Mat.Skin, 8, 4, false);
      for (const d of sides) {
        tooth(s, [d * 0.106, 1.327, 1.218], [d * 0.125, 1.183, 1.214], 0.038);
        s.oval([d * 0.079, 1.428, 1.244], [0.035, 0.021, 0.027], coal, Mat.Paint, 5, 4);
      }
    }
  });
  s.bind(Jaw, () =>
    s.oval([0, 1.229, 1.066], [0.167, 0.076, 0.231], bird ? brass : ox, Mat.Skin, 8, 4, false),
  );
  both(s, Leg, (d) => {
    s.rod([d * 0.216, 0.816, 0.046], [d * 0.282, 0.447, -0.228], 0.119, hide, Mat.Fur, 0.089);
    s.rod([d * 0.282, 0.447, -0.228], [d * 0.331, 0.168, -0.017], 0.081, brass, Mat.Brass, 0.052);
    for (let k = -1; k <= 1; k++) {
      const u = d * 0.314 + k * 0.086;
      tooth(s, [u, 0.166, -0.019], [u + k * 0.044, 0.04, 0.192], 0.062, bone);
    }
  });
  both(s, Wing, (d) => {
    const inner: V = [d * 0.253, 1.212, -0.043],
      bend: V = [d * 0.841, 1.462, 0.061],
      outer: V = [d * 1.306, 1.512, -0.141];
    s.rod(inner, bend, 0.139, hide, Mat.Fur, 0.109);
    s.rod(bend, outer, 0.114, hide, Mat.Fur, 0.054);
    if (bird) {
      const count = s.detail ? 12 : 7;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1),
          ax = 0.323 + 0.923 * t,
          ay = 1.242 + 0.215 * t;
        const base: V = [ax * d, ay, 0.027 - 0.144 * t];
        const tip: V = [(0.573 + 1.228 * t) * d, 0.985 + 0.571 * t, -0.707 - 0.321 * sin(PI * t)];
        const n: V = [0.156 * d, -0.02, -0.08];
        s.loft(
          [base, tip].map((p, j) => [
            [p[0] - n[0] * (1 - j * 0.4), p[1], p[2] + n[2]],
            [p[0], p[1] + 0.05, p[2]],
            [p[0] + n[0] * (1 - j * 0.4), p[1], p[2] - n[2]],
            [p[0], p[1] - 0.062, p[2]],
          ]),
          i % 2 ? 0x3877a5 : 0x4193bf,
          Mat.Fur,
          false,
          true,
          i % 3 ? cream : frost,
        );
        if (s.detail)
          s.rod(base, [d * (ax + 0.239), ay + 0.033, -0.453], 0.117, i % 2 ? brass : edge, Mat.Brass, 0, 6);
      }
      s.rod(bend, [d * 1.43, 1.715, 0.057], 0.103, cream, Mat.Fur, 0);
    } else {
      const tips: V[] = [
        [d * 0.301, 1.01, -0.478],
        [d * 0.673, 0.993, -0.823],
        [d * 1.192, 1.101, -0.91],
        [d * 1.728, 1.331, -0.714],
        [d * 1.938, 1.647, -0.226],
      ];
      for (let i = 1; i < tips.length; i++) {
        s.tri(bend, tips[i - 1], tips[i], i % 2 ? 0xbd5548 : 0xe07942, Mat.Cloth);
        s.rod(bend, tips[i], 0.047, ox, Mat.Skin, 0.009, 5);
      }
      s.tri(bend, tips[0], inner, red, Mat.Cloth);
      tooth(s, bend, [d * 0.93, 1.647, 0.122], 0.052);
    }
  });
}
function stoneBody(s: Sculpt, lava = false) {
  const shell = lava ? 0x3d3442 : 0x5c536b;
  const core = lava ? 0xff7c16 : 0x48ceec;
  s.bind(Torso, () => {
    s.lathe(
      O,
      [
        [0.662, 0.326, 0.208],
        [0.986, 0.343, 0.285],
        [1.312, 0.48, 0.291],
        [1.473, 0.278, 0.208],
      ],
      core,
      Mat.Hot,
      8,
    );
    for (const d of sides) {
      s.group(T(d * 0.235, 1.275, 0.033, 0, 0.08, d * 0.174), () =>
        s.box(O, [0.441, 0.406, 0.543], shell, Mat.Stone, 0.096),
      );
      s.box([d * 0.205, 0.777, 0.054], [0.361, 0.237, 0.455], shell, Mat.Stone, 0.061);
      if (s.detail) {
        for (let j = 0; j < 3; j++)
          s.group(T(d * (0.211 + j * 0.023), 0.926 + j * 0.075, 0.203, 0, -0.23, -d * 0.273), () => {
            s.box(O, [0.24, 0.061, 0.163], tint(shell, 1.115), Mat.Stone, 0.011);
          });
      }
      s.rod([d * 0.348, 1.204, 0.263], [d * 0.156, 1.381, 0.341], 0.029, core, Mat.Light, 0.008);
    }
    s.crystal([0, 1.144, 0.317], 0.148, 0.357, core, Mat.Light, 6);
    if (lava) {
      s.group(T(0, 1.166, 0.344, 0, PI / 2), () => {
        s.hoop(O, 0.229, 0.048, brass, Mat.Brass, 14, 5);
        s.cylinder(O, 0.208, 0.089, core, Mat.Hot, 12);
      });
      for (const d of sides) {
        s.group(T(d * 0.316, 1.436, -0.139, 0, 0, -d * 0.27), () => {
          s.cylinder(O, 0.182, 0.479, iron, Mat.Metal, 8, 0.198);
          s.cylinder([0, 0.228, 0], 0.217, 0.097, brass, Mat.Brass, 8);
          s.cylinder([0, 0.274, 0], 0.171, 0.028, sun, Mat.Light, 8);
          if (s.detail)
            for (let n = -1; n <= 1; n++)
              s.rod(
                [n * 0.083, 0.303, 0],
                [-n * 0.072, 0.548 - n * 0.073, -0.09],
                0.076,
                n ? flare : sun,
                Mat.Fire,
                0,
              );
        });
      }
    }
  });
  s.bind(Guard, () => {
    if (lava) {
      for (let n = -2; n <= 2; n++) {
        const y = 0.183 - 0.017 * abs(n);
        s.rod([n * 0.068, 1.166 - y, 0.423], [n * 0.068, 1.166 + y, 0.423], 0.023, iron, Mat.Metal);
      }
    } else {
      crest(s, [0, 1.132, 0.415], 0.173, core, brass);
    }
  });
  both(s, Arm, (d) => {
    for (let j = 0; j < 3; j++) {
      const bx = d * (0.534 + j * 0.063),
        by = 1.353 - 0.292 * j,
        bz = j * 0.103;
      s.box([bx, by, bz], [0.366 + 0.079 * abs(j - 1), 0.264, 0.447], shell, Mat.Stone, 0.056);
      if (j < 2) s.oval([bx, by - 0.139, bz + 0.064], [0.127, 0.111, 0.15], core, Mat.Light, 6, 4);
    }
    knuckle(s, [d * 0.659, 0.612, 0.321], 0.218, shell);
    if (lava) {
      for (const y of [0.678, 0.851]) s.cylinder([d * 0.657, y, 0.214], 0.271, 0.063, brass, Mat.Brass, 8);
      s.rod([d * 0.532, 1.389, 0], [d * 0.82, 1.649, -0.086], 0.129, iron, Mat.Metal, 0, 6);
    } else {
      for (let i = 0; i < 3; i++)
        s.crystal([d * (0.445 + i * 0.113), 1.516, 0.014], 0.086, 0.383 - i * 0.057, core);
    }
  });
  both(s, Leg, (d, i) => {
    s.box([d * 0.207, 0.527, 0.04], [0.278, 0.26, 0.29], shell, Mat.Stone, 0.057);
    s.oval([d * 0.207, 0.399, 0.083], [0.129, 0.088, 0.152], core, Mat.Light, 6, 4);
    s.bind(Shin + i, () => s.box([d * 0.236, 0.177, 0.084], [0.344, 0.321, 0.442], shell, Mat.Stone, 0.051));
  });
  s.bind(Head, () => {
    s.box([0, 1.598, 0.111], [0.414, 0.358, 0.38], shell, Mat.Stone, 0.056);
    for (const d of sides) {
      eye(s, [d * 0.086, 1.646, 0.311], 0.082, core, d);
      s.rod(
        [d * 0.154, 1.708, 0.074],
        [d * 0.307, 2.008, 0.102],
        0.086,
        lava ? brass : shell,
        Mat.Metal,
        0.014,
      );
    }
    if (lava) {
      s.rod([-0.098, 1.537, 0.309], [0.098, 1.537, 0.309], 0.028, sun, Mat.Light);
      for (let j = -1; j <= 1; j++) s.box([j * 0.067, 1.508, 0.331], [0.027, 0.124, 0.026], iron, Mat.Metal);
      s.box([0, 1.761, 0.261], [0.481, 0.075, 0.16], brass, Mat.Brass, 0.019);
    }
  });
}
function dummy(s: Sculpt) {
  s.cylinder([0, 0.065, 0], 0.431, 0.128, iron, Mat.Metal);
  s.cylinder([0, 0.75, 0], 0.114, 1.48, wood, Mat.Wood);
  s.bind(Torso, () => {
    s.rod([-0.594, 1.258, 0], [0.594, 1.258, 0], 0.08, wood, Mat.Wood);
    for (const k of sides) s.oval([k * 0.53, 1.262, 0], [0.16, 0.194, 0.151], 0xa26639, Mat.Cloth);
    s.group(T(0, 0.973, 0.13, 0, PI / 2), () => {
      s.cylinder(O, 0.44, 0.102, wood, Mat.Wood, 18);
      for (let i = 0; i < 5; i++)
        s.cylinder([0, 0.06 + i * 0.016, 0], 0.412 - i * 0.084, 0.024, i % 2 ? cream : red, Mat.Cloth, 22);
    });
  });
  s.bind(Head, () => {
    s.oval([0, 1.674, 0], [0.257, 0.276, 0.231], 0xc88d54, Mat.Cloth);
    s.cylinder([0, 1.859, 0], 0.351, 0.061, wood, Mat.Wood, 12);
    s.cylinder([0, 1.935, 0], 0.207, 0.13, 0x985e3b, Mat.Wood, 10, 0.136);
    for (const d of sides)
      for (const k of sides)
        s.rod(
          [d * 0.094 - 0.037, 1.691 + k * 0.042, 0.221],
          [d * 0.094 + 0.037, 1.691 - k * 0.042, 0.221],
          0.015,
          coal,
        );
    s.line(
      [
        [-0.109, 1.612, 0.211],
        [0, 1.543, 0.212],
        [0.109, 1.612, 0.211],
      ],
      0.016,
      red,
    );
  });
}
function prisoner(s: Sculpt, p: V, yaw: number, side: number) {
  s.group(T(...p, yaw), () => {
    s.cylinder(O, 0.205, 0.211, iron, Mat.Metal, 9);
    for (const d of sides) s.cylinder([0, d * 0.089, 0], 0.218, 0.044, brass, Mat.Brass, 9);
    const count = s.detail ? 7 : 4;
    for (let j = 0; j < count; j++) {
      const t = j / count;
      s.group(
        T(
          side * (0.141 + 0.151 * sin(t * PI)),
          -0.465 * t,
          0.143 + 0.257 * t,
          t * 1.1 + (j * PI) / 2,
          -0.41,
          0.419 * side * cos(t * PI),
        ),
        () => {
          s.hoop(O, 0.073, 0.018, j % 2 ? steel : brass, Mat.Metal, 8, 4);
        },
      );
    }
    s.oval([side * 0.161, -0.447, 0.393], [0.18, 0.18, 0.18], coal, Mat.Metal, 8, 6, false);
    s.crystal([side * 0.161, -0.447, 0.534], 0.064, 0.152, flare, Mat.Light);
    for (let j = 0; j < 5; j++) {
      const a = (TAU * j) / 5;
      tooth(
        s,
        [side * 0.161 + sin(a) * 0.114, -0.447 + cos(a) * 0.114, 0.397],
        [side * 0.161 + sin(a) * 0.275, -0.447 + cos(a) * 0.275, 0.415],
        0.077,
        steel,
      );
    }
  });
}
function warlord(s: Sculpt, chain: boolean) {
  const armor = chain ? 0x403451 : 0x493544;
  const trim = chain ? 0xe0b278 : 0xcc733e;
  const glow = chain ? 0xea80ff : flare;
  cape(s, chain ? 0x723567 : 0x991e24, true);
  cuirass(s, armor, trim, true, false, glow);
  arms(s, armor, trim, true, false, true);
  helm(s, armor, trim, glow, chain ? 'crown' : 'horns');
  s.bind(Head, () => {
    if (!chain) {
      s.lathe(
        O,
        [
          [1.83, 0.069, 0.156],
          [1.967, 0.084, 0.269, 0, -0.042],
          [2.114, 0.041, 0.197, 0, -0.157],
        ],
        0xf34a22,
        Mat.Fire,
        7,
        false,
        true,
        0xffd854,
      );
    }
    for (const d of sides) {
      s.rod([d * 0.206, 1.51, 0.123], [d * 0.231, 1.362, 0.208], 0.047, trim, Mat.Brass, 0.031);
    }
  });
  if (chain) {
    both(s, Arm, (d) => prisoner(s, [d * 0.584, 0.821, 0.231], d * 0.108, d));
    s.bind(Guard, () => {
      s.group(T(0, 1.105, 0.298, 0, PI / 2), () => s.hoop(O, 0.166, 0.035, brass, Mat.Brass, 12, 4));
      s.box([0, 1.048, 0.348], [0.291, 0.239, 0.133], iron, Mat.Metal, 0.029);
      crest(s, [0, 1.047, 0.424], 0.105, glow);
    });
    s.bind(Torso, () => {
      for (const d of sides)
        for (let k = 0; k < 6; k++) {
          s.group(
            T(
              (0.135 + k * 0.084) * d,
              1.028 + k * 0.058,
              0.259 - k * 0.026,
              0,
              PI / 2 + (k % 2) * 1.31,
              -0.749 * d,
            ),
            () => {
              s.hoop(O, 0.069, 0.015, steel, Mat.Metal, 8, 4);
            },
          );
        }
    });
  } else {
    s.bind(Guard, () => ward(s, [-0.241, 0.946, 0.545], 0.817, 0x552331, sun, true));
    s.bind(Arm + 1, () =>
      s.group(T(0.574, 0.75, 0.272, 0.17, -0.417, -0.283), () => {
        s.rod([0, -0.31, 0], [0, 0.225, 0], 0.052, ink, Mat.Metal);
        s.rod([-0.235, 0.17, 0], [0.237, 0.17, 0], 0.057, brass, Mat.Brass);
        s.lathe(
          O,
          [
            [0.169, 0.126, 0.078],
            [0.283, 0.166, 0.089],
            [0.472, 0.104, 0.074],
            [1.058, 0.159, 0.059],
            [1.303, 0, 0],
          ],
          steel,
          Mat.Metal,
          4,
          false,
          true,
          cream,
        );
        s.crystal([0, 0.631, 0.078], 0.037, 0.901, flare, Mat.Light);
        crest(s, [0, 0.184, 0.076], 0.095, sun);
      }),
    );
  }
}
function treeKing(s: Sculpt) {
  s.lathe(
    O,
    [
      [0.12, 0.391, 0.287],
      [0.333, 0.286, 0.274],
      [0.758, 0.224, 0.233],
      [1.109, 0.412, 0.311],
      [1.318, 0.432, 0.292],
      [1.411, 0.132, 0.148],
    ],
    0x513728,
    Mat.Wood,
    11,
    false,
    true,
    0xb36a40,
  );
  const n = s.detail ? 11 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    s.group(T(0, 0, 0, a), () => {
      arcTube(
        s,
        [
          [0.12, 1.34, 0.192],
          [0, 1.126, 0.285],
          [-0.11, 0.546, 0.213],
          [0, 0.22, 0.355],
          [-0.078, 0.037, 0.687],
        ],
        0.09 + (i % 2) * 0.039,
        i % 2 ? wood : bark,
        Mat.Wood,
      );
    });
  }
  s.bind(Torso, () => {
    for (let i = 0; i < 9; i++) {
      const a = (TAU * i) / 9;
      s.group(T(sin(a) * 0.372, 1.334, cos(a) * 0.252, a, 0.9), () => {
        s.lathe(
          O,
          [
            [0, 0.127, 0.067],
            [0.183, 0.163, 0.058],
            [0.423, 0.014, 0.028],
          ],
          0x346543,
          Mat.Leaf,
          5,
          false,
          true,
          0xb5c757,
        );
      });
    }
  });
  s.bind(Guard, () => {
    s.group(T(0, 1.038, 0.311, 0, PI / 2), () => s.hoop(O, 0.178, 0.035, brass, Mat.Brass, 12, 4));
    s.crystal([0, 1.031, 0.361], 0.109, 0.312, jade, Mat.Light);
  });
  s.bind(Head, () => {
    s.lathe(
      O,
      [
        [1.337, 0.057, 0.127, 0, 0.219],
        [1.595, 0.197, 0.173, 0, 0.116],
        [1.732, 0.191, 0.188, 0, 0.086],
        [1.817, 0.043, 0.115],
      ],
      bone,
      Mat.Stone,
      7,
    );
    for (const d of sides) {
      eye(s, [d * 0.087, 1.584, 0.254], 0.065, jade, d);
      arcTube(
        s,
        [
          [d * 0.133, 1.706, -0.014],
          [d * 0.321, 1.812, 0.061],
          [d * 0.569, 1.828, 0.027],
          [d * 0.724, 2.095, -0.083],
        ],
        0.091,
        bark,
        Mat.Wood,
      );
      arcTube(
        s,
        [
          [d * 0.312, 1.784, 0.039],
          [d * 0.341, 1.961, 0.015],
          [d * 0.24, 2.141, 0.106],
        ],
        0.065,
        wood,
        Mat.Wood,
      );
      tooth(s, [d * 0.542, 1.822, 0.028], [d * 0.46, 2.057, 0.09], 0.056, edge);
      if (s.detail)
        for (let k = 0; k < 6; k++) {
          const a = (PI * k) / 6;
          s.rod(
            [d * 0.569, 1.853, 0.035],
            [d * (0.603 + 0.192 * cos(a)), 1.854 + 0.124 * sin(a), 0.12 * sin(a * 3)],
            0.046,
            k % 2 ? 0xa9d349 : 0xd77932,
            Mat.Leaf,
            0,
            5,
          );
        }
      tooth(s, [d * 0.071, 1.474, 0.167], [d * 0.174, 1.326, 0.29], 0.049);
    }
    crest(s, [0, 1.713, 0.278], 0.064, jade);
  });
  both(s, Arm, (d) => {
    arcTube(
      s,
      [
        [d * 0.351, 1.256, 0.024],
        [d * 0.672, 1.013, -0.056],
        [d * 0.681, 0.563, 0.183],
        [d * 0.429, 0.312, 0.484],
      ],
      0.153,
      bark,
      Mat.Wood,
      8,
    );
    for (let n = -1; n <= 1; n++) {
      arcTube(
        s,
        [
          [d * 0.681, 0.634, 0.182],
          [d * (0.661 + n * 0.071), 0.47, 0.471],
          [d * (0.56 + n * 0.113), 0.567, 0.672],
        ],
        0.063,
        wood,
        Mat.Wood,
      );
    }
    for (let j = 0; j < 3; j++)
      s.rod(
        [d * (0.492 + j * 0.052), 1.166 - j * 0.081, 0.042],
        [d * (0.72 + j * 0.091), 1.462 - j * 0.149, -0.111],
        0.098,
        j % 2 ? jade : 0x7dae46,
        Mat.Leaf,
        0,
        6,
      );
  });
}
function waterWheel(s: Sculpt) {
  s.bind(Wheel, () => {
    s.group(T(0, 1.18, -0.226, 0, PI / 2), () => {
      for (const z of [-0.093, 0.093]) {
        s.hoop([0, z, 0], 0.664, 0.057, wood, Mat.Wood, 20, 5);
        s.hoop([0, z, 0], 0.714, 0.024, brass, Mat.Brass, 20, 4);
      }
      for (let i = 0; i < 12; i++) {
        s.group(T(0, 0, 0, (i * TAU) / 12), () => {
          s.box([0, 0, 0.719], [0.127, 0.268, 0.181], rust, Mat.Wood, 0.021);
          s.box([0, 0, 0.81], [0.14, 0.287, 0.024], brass, Mat.Brass);
          if (i % 2 === 0) s.rod([0, 0, 0.126], [0, 0, 0.675], 0.054, wood, Mat.Wood);
        });
      }
      cog(s, O, 0.324, brass, 10, 0.239);
    });
  });
  boots(s, iron, true, true);
  s.bind(Torso, () => {
    s.lathe(
      O,
      [
        [0.636, 0.278, 0.219],
        [0.757, 0.394, 0.326],
        [1.21, 0.438, 0.364],
        [1.391, 0.334, 0.306],
      ],
      rust,
      Mat.Brass,
      12,
      false,
      true,
      brass,
    );
    for (const y of [0.743, 1.298]) s.cylinder([0, y, 0], 0.426, 0.087, iron, Mat.Metal, 11);
    for (const d of sides) {
      s.cylinder([d * 0.385, 1.19, -0.067], 0.132, 0.634, 0x50c5d3, Mat.Crystal, 8);
      for (const y of [1.476, 0.906]) s.cylinder([d * 0.385, y, -0.067], 0.157, 0.081, brass, Mat.Brass, 8);
    }
  });
  s.bind(Guard, () =>
    s.group(T(0, 1.019, 0.357, 0, PI / 2), () => {
      cog(s, O, 0.249, brass, 9, 0.071);
      s.cylinder([0, 0.052, 0], 0.083, 0.028, frost, Mat.Light, 9);
    }),
  );
  s.bind(Head, () => {
    s.cylinder([0, 1.539, 0.115], 0.243, 0.334, iron, Mat.Metal, 10, 0.197);
    s.cylinder([0, 1.682, 0.098], 0.268, 0.079, brass, Mat.Brass, 10);
    for (const d of sides) eye(s, [d * 0.093, 1.565, 0.331], 0.077, flare, d);
    s.rod([-0.081, 1.461, 0.347], [0.081, 1.461, 0.347], 0.028, brass, Mat.Brass);
  });
  both(s, Arm, (d) => {
    s.rod([d * 0.363, 1.315, 0], [d * 0.669, 1.12, -0.06], 0.183, iron, Mat.Metal, 0.108);
    s.rod([d * 0.669, 1.12, -0.06], [d * 0.615, 0.762, 0.31], 0.134, brass, Mat.Brass, 0.197);
    plate(s, [d * 0.477, 1.311, 0.038], 0.217, 0.264, rust);
    s.group(T(d * 0.657, 0.716, 0.367, 0, PI / 2), () => {
      cog(s, O, 0.317, steel, 10, 0.289);
      s.cylinder([0, 0.177, 0], 0.143, 0.106, rust, Mat.Brass, 8);
      s.cylinder([0, 0.24, 0], 0.087, 0.049, flare, Mat.Light, 8);
    });
  });
}
function oracle(s: Sculpt, moon: boolean) {
  const mantle = moon ? 0x42376d : 0x32689f;
  const trim = moon ? brass : 0xadd7f7;
  const glow = moon ? lilac : frost;
  cuirass(s, mantle, trim, false, true, glow);
  cape(s, tint(mantle, 0.76), true);
  arms(s, mantle, trim, false, true, true);
  s.bind(Torso, () => {
    for (const d of sides) {
      for (let i = 0; i < 4; i++) {
        s.group(
          T(d * (0.277 + i * 0.093), 1.346 - i * 0.077, -0.02, 0, -0.146, -d * (0.378 + i * 0.144)),
          () => {
            s.crystal(O, 0.111, 0.514 - i * 0.036, i % 2 ? trim : glow, Mat.Crystal, 5);
          },
        );
        s.group(
          T(d * (0.173 + i * 0.058), 0.401, -0.069 + i * 0.021, 0, -0.076, d * (0.168 + 0.03 * i)),
          () => {
            s.lathe(
              O,
              [
                [-0.356, 0, 0],
                [0.048, 0.077, 0.124],
                [0.364, 0.053, 0.054],
              ],
              tint(mantle, 1.3),
              Mat.Cloth,
              6,
              false,
              true,
              trim,
            );
          },
        );
      }
      s.rod([d * 0.133, 1.197, 0.232], [d * 0.328, 1.518, -0.16], 0.056, trim, Mat.Brass, 0.038);
    }
  });
  s.bind(Head, () => {
    if (moon) {
      s.oval([0, 1.593, 0.067], [0.183, 0.232, 0.183], deep, Mat.Crystal, 12, 8);
      eye(s, [0, 1.629, 0.249], 0.106, cream, 0, true);
      for (let i = 0; i < 3; i++)
        s.group(T(0, 1.59, 0, 0, -0.05 + i * 0.395), () => {
          s.hoop(O, 0.227, 0.018, brass, Mat.Brass, 16, 5);
        });
      s.crystal([0, 1.863, 0.066], 0.063, 0.231, lilac, Mat.Light);
    } else {
      s.oval([0, 1.586, 0.084], [0.168, 0.214, 0.181], 0x8bcadc, Mat.Skin, 11, 7);
      for (const d of sides) {
        eye(s, [d * 0.077, 1.602, 0.246], 0.05, frost, d);
        s.rod([0.159 * d, 1.681, 0.013], [0.319 * d, 1.11, -0.195], 0.136, 0x97e6ff, Mat.Fur, 0.044);
        s.rod([0.147 * d, 1.688, 0.19], [0.179 * d, 1.446, 0.174], 0.037, trim, Mat.Brass, 0.019);
      }
      for (let n = -2; n <= 2; n++)
        s.group(T(n * 0.077, 1.778, 0.098, 0, 0, -n * 0.243), () => {
          s.crystal(O, 0.068, 0.343 - abs(n) * 0.055, n % 2 ? trim : frost);
        });
      s.rod([-0.041, 1.509, 0.236], [0.041, 1.509, 0.236], 0.011, 0x485788);
      crest(s, [0, 1.708, 0.231], 0.06, cream, trim);
    }
  });
  s.bind(Guard, () => {
    s.group(T(0, 1.332, -0.19, 0, PI / 2), () => {
      s.hoop(O, 0.63, 0.03, trim, Mat.Brass, 28, 5);
      if (s.detail) s.hoop(O, 0.574, 0.012, glow, Mat.Light, 28, 4);
    });
  });
  s.bind(Wheel, () => {
    for (let i = 0; i < 12; i++) {
      const a = (TAU * i) / 12;
      s.group(T(sin(a) * 0.675, 1.332 + cos(a) * 0.675, -0.175, 0, 0, -a), () => {
        if (moon) {
          s.oval(O, [0.045, 0.045, 0.045], i % 3 ? cream : lilac, Mat.Light, 6, 4);
          if (i % 3 === 0) crest(s, [0, 0.111, 0], 0.086, lilac);
        } else s.crystal(O, 0.056, i % 2 ? 0.198 : 0.317, frost);
      });
    }
  });
  s.bind(Orbit, () => {
    if (moon) {
      for (let i = 0; i < 3; i++)
        s.group(T(0, 0.878, 0, (i * TAU) / 3, 0.192 + i * 0.293), () => {
          s.hoop(O, 0.614 + i * 0.052, 0.016, brass, Mat.Brass, 26, 4);
          s.oval([0.622 + i * 0.049, 0, 0], [0.061, 0.061, 0.061], i % 2 ? frost : lilac, Mat.Crystal, 8, 5);
        });
    }
  });
  s.bind(Arm + 1, () => staff(s, [0.473, 0.809, 0.211], glow, moon ? 'moon' : 'glass'));
  s.bind(Arm, () => s.crystal([-0.49, 0.939, 0.412], 0.124, 0.347, glow, Mat.Light));
}
function portalMaster(s: Sculpt) {
  s.bind(Torso, () => {
    s.lathe(
      O,
      [
        [0.146, 0.074, 0.095],
        [0.598, 0.257, 0.197],
        [0.901, 0.246, 0.226],
        [1.194, 0.367, 0.247],
        [1.43, 0.123, 0.164],
      ],
      coal,
      Mat.Crystal,
      7,
      false,
      true,
      0x814bab,
    );
    for (const d of sides) {
      for (let i = 0; i < 4; i++) {
        s.group(T(d * (0.231 + i * 0.039), 0.689 - 0.081 * i, -0.041, 0, -0.164, d * 0.243), () => {
          s.lathe(
            O,
            [
              [-0.362, 0, 0],
              [0.016, 0.087, 0.146],
              [0.409, 0.049, 0.097],
            ],
            i % 2 ? iron : violet,
            Mat.Metal,
            4,
            false,
            true,
            brass,
          );
        });
      }
      s.rod([d * 0.113, 0.935, 0.229], [d * 0.421, 1.41, 0], 0.043, brass, Mat.Brass, 0.083);
      s.crystal([d * 0.369, 1.359, 0.013], 0.168, 0.49, 0x7142b9);
    }
  });
  s.bind(Head, () => {
    s.oval([0, 1.574, 0.042], [0.184, 0.244, 0.234], deep, Mat.Crystal, 10, 7);
    s.crystal([0, 1.613, 0.253], 0.067, 0.226, 0xf788ff, Mat.Light, 4);
    for (const d of sides) {
      s.group(T(d * 0.159, 1.63, 0.143, 0, -0.131, -d * 0.325), () => {
        s.lathe(
          O,
          [
            [-0.213, 0, 0],
            [0.079, 0.104, 0.123],
            [0.436, 0.018, 0.02],
          ],
          0x6841a4,
          Mat.Metal,
          5,
          false,
          true,
          edge,
        );
        s.crystal([0, 0.081, 0.099], 0.03, 0.315, lilac, Mat.Light, 4);
      });
    }
  });
  s.bind(Guard, () => crest(s, [0, 1.098, 0.298], 0.213, 0xff58a4));
  both(s, Arm, (d) => {
    plate(s, [d * 0.559, 1.271, 0.017], 0.163, 0.251, violet);
    s.rod([d * 0.563, 1.172, 0.026], [d * 0.638, 0.902, 0.186], 0.048, lilac, Mat.Light, 0.069);
    s.oval([d * 0.641, 0.824, 0.188], [0.128, 0.168, 0.135], iron, Mat.Metal, 8, 6, false);
    s.cylinder([d * 0.641, 0.923, 0.188], 0.146, 0.071, brass, Mat.Brass, 8);
    for (let j = 0; j < 4; j++)
      arcTube(
        s,
        [
          [d * (0.537 + j * 0.063), 0.743, 0.194],
          [d * (0.537 + j * 0.073), 0.589, 0.332],
          [d * (0.538 + j * 0.068), 0.681, 0.443],
        ],
        0.047,
        brass,
      );
    s.crystal([d * 0.641, 0.793, 0.456], 0.094, 0.263, d < 0 ? frost : lilac, Mat.Light);
  });
  s.bind(Orbit, () => {
    for (let i = 0; i < 4; i++) {
      const a = (TAU * i) / 4;
      s.group(T(0.698 * sin(a), 0.871, 0.652 * cos(a), a, -0.134), () => {
        s.crystal(O, 0.099, 0.399, i % 2 ? frost : 0xff68da, Mat.Crystal, 4);
      });
    }
  });
  s.bind(Wheel, () => {
    s.group(T(0, 1.18, -0.286, 0, PI / 2), () => {
      s.hoop(O, 0.794, 0.044, 0x9951ec, Mat.Light, 24, 5);
      s.hoop(O, 0.693, 0.019, brass, Mat.Brass, 24, 4);
      for (let i = 0; i < 10; i++) {
        s.group(T(0, 0, 0, (TAU * i) / 10), () => {
          s.box([0, 0, 0.808], [0.293, 0.167, 0.199], iron, Mat.Metal, 0.038);
          s.box([0, 0, 0.902], [0.252, 0.184, 0.04], brass, Mat.Brass, 0.018);
          s.crystal([0, 0.087, 0.801], 0.089, 0.125, i % 2 ? frost : lilac, Mat.Light, 4);
        });
      }
    });
  });
}
function enemyBody(s: Sculpt, id: number, boss: number, hidden: boolean) {
  switch (boss) {
    case cinder:
      return warlord(s, false);
    case thorn:
      return treeKing(s);
    case mill:
      return waterWheel(s);
    case quartz:
      return beast(s, 'maw');
    case rime:
      return oracle(s, false);
    case molten:
      return stoneBody(s, true);
    case roc:
      return flier(s, true);
    case astronomer:
      return oracle(s, true);
    case sovereign:
      return warlord(s, true);
    case architect:
      return portalMaster(s);
  }
  switch (id) {
    case 6:
      return burrower(s);
    case 7:
      return flier(s, false);
    case 9:
      return mimic(s, hidden);
    case 10:
      return beast(s, 'siege');
    case 12:
      return beast(s, 'runner');
    case 16:
      return wisp(s);
    case 17:
      return stoneBody(s);
    case 18:
      return leech(s);
    case 20:
      return dummy(s);
    default:
      return infantry(s, id);
  }
}
