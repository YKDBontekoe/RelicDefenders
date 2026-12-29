import type { Form } from './combat-budget';
import { type Recipe, type Sculpt, type V, Mat, T, O, PI, TAU, sin, cos, sides, blend } from './sculpt';

// Unit meshes. Their broad faces carry the silhouette, thin seams pick up
// the element tint. Every recipe runs once when the render module loads.
type Register = (key: string, draw: Recipe, fill: number, layer?: Form['layer']) => Form;
const ivory = 0xfff9d6,
  white = 0xffffff,
  shade = 0x474658;

function heart(s: Sculpt) {
  // A cut gemstone with two high shoulders and a long tapered keel.
  const contour: V[] = [
    [0, -0.89, 0],
    [0.83, 0.15, 0],
    [0.69, 0.67, 0],
    [0.32, 0.79, 0],
    [0, 0.48, 0],
    [-0.32, 0.79, 0],
    [-0.69, 0.67, 0],
    [-0.83, 0.15, 0],
  ];
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i],
      b = contour[(i + 1) % contour.length];
    s.tri(a, b, [0, 0.07, 0.47], i % 2 ? ivory : 0xe37dcf, Mat.Crystal);
    s.tri(b, a, [0, 0.07, -0.47], i % 2 ? 0xa750a4 : white, Mat.Crystal);
    s.rod(a, b, 0.039, white, Mat.Hot, 0.039, 4);
  }
}

function aegis(s: Sculpt) {
  const edge: V[] = [
    [0, -0.98, 0],
    [0.59, -0.23, 0.07],
    [0.7, 0.57, 0.11],
    [0, 0.94, 0],
    [-0.7, 0.57, 0.11],
    [-0.59, -0.23, 0.07],
  ];
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i],
      b = edge[(i + 1) % edge.length];
    s.tri(a, b, [0, 0.19, -0.23], i % 2 ? 0xa9d6ff : 0x7087be, Mat.Crystal);
    s.tri(b, a, [0, 0.19, 0.28], i % 2 ? 0x849abf : 0xdee6ff, Mat.Crystal);
    s.rod(a, b, 0.043, ivory, Mat.Hot, 0.057, 4);
  }
  s.rod([0, -0.61, 0], [0, 0.74, 0], 0.058, white, Mat.Mark, 0.095, 4);
  for (const d of sides) {
    s.rod([0, 0.03, d * 0.25], [0.46, 0.4, d * 0.16], 0.069, white, Mat.Mark, 0.03, 4);
    s.rod([0, 0.03, d * 0.25], [-0.46, 0.4, d * 0.16], 0.069, white, Mat.Mark, 0.03, 4);
  }
}

function bastion(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.46],
      [0.17, 0.38],
      [0.23, 0.32],
      [0.81, 0.32],
      [0.92, 0.41],
    ],
    0x625771,
    Mat.Stone,
    4,
    false,
    true,
    0xffdb94,
    PI / 4,
  );
  s.cylinder([0, 0.88, 0], 0.42, 0.054, ivory, Mat.Hot, 4);
  for (let i = 0; i < 4; i++)
    s.group(T(0, 0, 0, (i * PI) / 2), () => {
      s.box([0.19, 0.951, 0.19], [0.178, 0.17, 0.178], ivory, Mat.Brass);
      s.box([0, 0.57, 0.236], [0.059, 0.355, 0.03], white, Mat.Hot);
      s.box([0, 0.62, 0.236], [0.19, 0.053, 0.04], white, Mat.Mark);
    });
}

function horn(s: Sculpt) {
  let prev: V = [-0.8, 0.38, 0];
  for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    const next: V = [-0.8 + 1.49 * k, 0.38 - 0.77 * sin(k * PI * 0.89), 0.17 * sin(k * PI)];
    const r = 0.075 + 0.31 * k * k;
    s.rod(
      prev,
      next,
      0.075 + 0.31 * (k - 0.125) ** 2,
      i % 3 ? ivory : 0xe7915d,
      i % 3 ? Mat.Brass : Mat.Mark,
      r,
      7,
    );
    prev = next;
  }
  s.group(T(...prev, 0, 0, -0.66), () => {
    s.cylinder(O, 0.443, 0.092, ivory, Mat.Hot, 9);
    s.cylinder([0, 0.058, 0], 0.344, 0.03, shade, Mat.Metal, 9);
  });
}

function tooth(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.58, 0.46],
      [0.51, 0.51, 0.42, 0.08],
      [0.77, 0.39, 0.31, 0.05, 0.09],
      [1, 0.15, 0.17, -0.05, 0.14],
    ],
    shade,
    Mat.Stone,
    5,
    false,
    true,
    0xe7d1b3,
  );
  for (const side of sides)
    s.line(
      [
        [0, 0.04, side * 0.43],
        [0.23, 0.41, side * 0.38],
        [0.12, 0.58, side * 0.34],
        [0, 0.9, side * 0.22],
      ],
      0.032,
      white,
      Mat.Hot,
      3,
    );
}

function cog(s: Sculpt) {
  s.group(T(0, 0, 0, 0, PI / 2), () => {
    s.hoop(O, 0.688, 0.14, 0xd1e8ff, Mat.Metal, 16, 4);
    s.hoop([0, 0.137, 0], 0.688, 0.036, white, Mat.Hot, 12, 3);
    for (let i = 0; i < 8; i++)
      s.group(T(0, 0, 0, (i * PI) / 4), () => {
        s.box([0, 0, 0.865], [0.28, 0.24, 0.27], ivory, Mat.Brass);
        if (!(i % 2)) s.box([0, 0, 0.4], [0.118, 0.09, 0.49], white, Mat.Mark);
      });
    s.cylinder(O, 0.256, 0.36, white, Mat.Crystal, 6);
  });
}

function wrench(s: Sculpt) {
  s.box([0, -0.08, 0], [0.196, 1.3, 0.14], 0xccecff, Mat.Metal);
  s.box([0, -0.09, -0.08], [0.053, 1, 0.04], white, Mat.Hot);
  for (const d of sides) {
    s.rod([0, 0.39, 0], [d * 0.32, 0.61, 0], 0.159, ivory, Mat.Brass, 0.128, 5);
    s.rod([d * 0.32, 0.61, 0], [d * 0.273, 0.99, 0], 0.147, white, Mat.Crystal, 0.046, 4);
  }
  s.group(T(0, -0.77, 0, 0, PI / 2), () => s.hoop(O, 0.174, 0.069, white, Mat.Mark, 7, 4));
}

function torpedo(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.5, 0.2],
      [-0.38, 0.249],
      [0.29, 0.249],
      [0.54, 0.07],
    ],
    shade,
    Mat.Metal,
    8,
    false,
    true,
    ivory,
  );
  for (const d of sides) s.cylinder([0, 0.211 * d, 0], 0.256, 0.083, white, Mat.Hot, 8);
  for (let i = 0; i < 4; i++)
    s.group(T(0, 0, 0, (i * PI) / 2), () => {
      s.tri([0, -0.125, 0.221], [0, -0.593, 0.531], [0, -0.431, 0.184], white, Mat.Mark);
    });
}

function feather(s: Sculpt) {
  const quill: V = [0, -0.04, 0];
  s.rod(quill, [0, 0.99, 0.191], 0.042, white, Mat.Hot, 0.008, 4);
  for (const d of sides)
    for (let j = 0; j < 4; j++) {
      const u = j / 4;
      const p: V = [0, u, 0.191 * u];
      const x = d * (0.1 + 0.13 * sin(PI * (u + 0.15)));
      s.quad(
        p,
        [x * 0.93, u + 0.12, 0.2 * u - 0.082],
        [x * (1 - u * 0.92), u + 0.342 - 0.089 * u, 0.17 * u],
        [0, u + 0.24, 0.191 * (u + 0.24)],
        d === 1 ? ivory : 0xb1b5db,
        Mat.Crystal,
        undefined,
        white,
      );
    }
}

function briar(s: Sculpt) {
  let prev: V = [0, 0, 0];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8,
      a = t * TAU * 1.35;
    const r = 0.31 * sin(PI * t);
    const p: V = [sin(a) * r, t, cos(a) * r];
    s.rod(prev, p, 0.118 - 0.101 * t, blend(0x426575, white, t), Mat.Leaf, 0.112 - 0.108 * t, 5);
    if (i % 2)
      s.rod(p, [p[0] + sin(a) * 0.25, t + 0.21, p[2] + cos(a) * 0.25], 0.092, ivory, Mat.Crystal, 0.005, 4);
    prev = p;
  }
}

function sight(s: Sculpt) {
  for (const d of sides) {
    s.rod([d * 0.86, 0.07, 0], [d * 0.29, 0.34, 0.12], 0.02, white, Mat.Hot, 0.118, 4);
    s.rod([d * 0.29, -0.38, 0.12], [d * 0.71, -0.082, 0], 0.064, ivory, Mat.Mark, 0.02, 4);
  }
  s.oval(O, [0.145, 0.27, 0.159], white, Mat.Crystal, 6, 4, false);
  s.rod([0, -0.48, 0], [0, -0.979, 0], 0.18, white, Mat.Hot, 0.01, 4);
}

function specter(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.038, 0.049, 0, -0.53],
      [0.36, 0.19, 0.158, 0, -0.16],
      [0.61, 0.43, 0.25],
      [0.76, 0.263, 0.245],
      [0.94, 0.18],
      [1.06, 0.024],
    ],
    0x5d379f,
    Mat.Crystal,
    8,
    false,
    true,
    0xbadfff,
  );
  s.oval([0, 0.788, -0.161], [0.192, 0.198, 0.154], 0x211336, Mat.Flat, 7, 4, false);
  for (const d of sides) {
    s.rod([d * 0.031, 0.78, -0.314], [d * 0.118, 0.824, -0.296], 0.02, white, Mat.Hot, 0.034, 4);
    s.rod([d * 0.251, 0.636, 0], [d * 0.61, 0.256, -0.21], 0.123, 0xd1a6ff, Mat.Crystal, 0.009, 5);
    s.rod([d * 0.208, 0.552, -0.022], [d * 0.331, 0.061, -0.375], 0.083, white, Mat.Mark, 0.006, 4);
  }
}

function sickle(s: Sculpt) {
  s.patch(
    15,
    3,
    (u, v) => {
      const a = 3.35 * u - 0.93,
        r = 1 - 0.31 * v * sin(PI * u);
      return [sin(a) * r, 0.089 * sin(PI * v) + 0.4 * u, cos(a) * r];
    },
    (_, v) => (v < 0.24 ? white : blend(0x938ffa, 0x413972, v)),
    Mat.Crystal,
  );
  for (let i = 0; i < 9; i++) {
    const a = (3.35 * i) / 9 - 0.93,
      b = a + 3.35 / 9;
    s.rod(
      [sin(a), (i * 0.4) / 9, cos(a)],
      [sin(b), ((i + 1) * 0.4) / 9, cos(b)],
      0.025,
      white,
      Mat.Hot,
      0.023,
      3,
    );
  }
}

function vial(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.56, 0.212],
      [-0.39, 0.429],
      [0.05, 0.451],
      [0.31, 0.186],
      [0.56, 0.153],
    ],
    0x8284c9,
    Mat.Crystal,
    8,
    false,
    true,
    white,
  );
  s.cylinder([0, 0.469, 0], 0.219, 0.097, ivory, Mat.Brass, 8);
  s.cylinder([0, 0.597, 0], 0.136, 0.151, ivory, Mat.Wood, 7);
  s.cylinder([0, -0.09, 0], 0.449, 0.081, white, Mat.Hot, 8);
  s.rod([-0.189, 0.05, -0.412], [-0.153, -0.313, -0.4], 0.048, white, Mat.Mark, 0.021, 3);
}

function petal(s: Sculpt) {
  for (const d of sides) {
    s.tri([0, 0, 0], [0.39 * d, 0.51, 0.149], [0, 1.03, 0.32], d === 1 ? white : 0xb5c4ff, Mat.Crystal);
    s.tri([0, 0, 0], [0, 1.03, 0.32], [0.29 * d, 0.63, -0.048], ivory, Mat.Mark);
  }
}

function coin(s: Sculpt) {
  s.group(T(0, 0, 0, 0, PI / 2), () => {
    s.cylinder(O, 1, 0.252, 0xffbf50, Mat.Brass, 9);
    for (const d of sides) s.cylinder([0, 0.152 * d, 0], 0.53, 0.061, ivory, Mat.Hot, 4);
  });
}

function wing(s: Sculpt) {
  const tip: V = [1.49, 0.37, -0.41];
  s.rod(O, tip, 0.059, white, Mat.Hot, 0.011, 5);
  for (let i = 0; i < 5; i++) {
    const k = i / 5,
      next = k + 0.2;
    const p: V = [tip[0] * k, tip[1] * k, tip[2] * k];
    const q: V = [tip[0] * next, tip[1] * next, tip[2] * next];
    const v: V = [p[0] + 0.11, p[1] - 0.219 * (1 - k), p[2] - 0.91 * (1 - k)];
    s.tri(p, v, q, blend(0xa6c8ff, white, k), Mat.Crystal);
    s.tri(v, [q[0], q[1] - 0.22 * (1 - next), q[2] - 0.91 * (1 - next)], q, 0x88aed9, Mat.Crystal);
    s.rod(p, v, 0.029, ivory, Mat.Mark, 0.009, 4);
  }
}

function grapple(s: Sculpt) {
  s.rod([0, -0.7, 0], [0, 0.59, 0], 0.13, white, Mat.Metal, 0.099, 5);
  for (let i = 0; i < 3; i++)
    s.group(T(0, 0, 0, (i * TAU) / 3), () => {
      s.rod([0, 0.42, 0], [0, 0.168, 0.48], 0.119, ivory, Mat.Brass, 0.089, 4);
      s.rod([0, 0.168, 0.48], [0, 0.692, 0.53], 0.151, white, Mat.Crystal, 0.009, 4);
    });
}

function cross(s: Sculpt) {
  s.box(O, [0.29, 1.23, 0.23], ivory, Mat.Mark);
  s.box(O, [1.12, 0.29, 0.23], white, Mat.Mark);
}

export function registerSpells(form: Register) {
  return {
    heart: form('heart', heart, 0.56, 'translucent'),
    shield: form('kite shield', aegis, 0.48, 'translucent'),
    tower: form('battlement', bastion, 0.59, 'translucent'),
    horn: form('war horn', horn, 0.29, 'translucent'),
    tooth: form('stone fang', tooth, 0.59, 'translucent'),
    cog: form('clockwork', cog, 0.41, 'translucent'),
    wrench: form('spanner', wrench, 0.29, 'translucent'),
    shell: form('charge', torpedo, 0.43, 'translucent'),
    feather: form('pinion', feather, 0.34, 'translucent'),
    root: form('briar', briar, 0.26, 'translucent'),
    sight: form('quarry', sight, 0.19),
    ghost: form('wraith', specter, 0.38, 'translucent'),
    scythe: form('sickle', sickle, 0.19, 'translucent'),
    flask: form('flask', vial, 0.45, 'translucent'),
    petal: form('petal', petal, 0.27, 'translucent'),
    coin: form('doubloon', coin, 0.47, 'translucent'),
    wing: form('sail', wing, 0.33, 'translucent'),
    hook: form('grapnel', grapple, 0.32, 'translucent'),
    cross: form('mending', cross, 0.28),
  };
}
