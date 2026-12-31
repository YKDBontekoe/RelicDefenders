import { type V, type Sculpt, Mat, T, O, sin, cos, multiply, sides, segment, at } from '../core/sculpt';
import { type Verge, grounded, prop, rooted, visible } from './waysideGround';
import { lantern, cloud, mote } from './ambient';
import { apiary, herbarist, fishery } from './waysideHarvest';

const walnut = 0x613326,
  pine = 0xbd7745,
  amber = 0xffac37,
  brass = 0xe5a44c,
  iron = 0x383345,
  ivory = 0xffe6b4;

function antlers(s: Sculpt) {
  for (const d of sides) {
    const path: V[] = [
      [0, 0, 0],
      [0.318 * d, 0.327, 0],
      [0.67 * d, 0.431, 0.073],
      [0.882 * d, 0.803, 0.116],
      [0.93 * d, 1.195, 0.172],
    ];
    s.line(path, 0.066, ivory, Mat.Fur, 6);
    for (let i = 1; i <= 3; i++) {
      const [x, y, z] = path[i];
      s.rod([x, y, z], [x - 0.198 * d, y + 0.512, z - 0.12], 0.073, ivory, Mat.Fur, 0.008, 6);
    }
  }
}

function sleigh(s: Sculpt) {
  for (const d of sides) {
    const x = 0.513 * d;
    s.box([x, 0.061, -0.217], [0.103, 0.284, 2.447], walnut, Mat.Wood, 0.028);
    s.rod([x, 0.079, 0.933], [x, 0.441, 1.469], 0.094, walnut, Mat.Wood, 0.061);
    s.rod([x, 0.441, 1.469], [x, 0.653, 1.04], 0.071, walnut, Mat.Wood, 0.057);
    for (const z of [-1, 0.091, 0.764]) s.box([x, 0.323, z], [0.117, 0.423, 0.127], pine, Mat.Wood, 0.019);
    s.rod([x, 0.467, -1.272], [x, 1.607, -1.359], 0.076, walnut, Mat.Wood, 0.061, 6);
  }
  s.box([0, 0.508, -0.134], [1.317, 0.14, 2.265], pine, Mat.DeckX, 0.031);
  s.box([0, 0.831, -0.629], [1.138, 0.524, 1.19], 0x367ac0, Mat.Cloth, 0.096);
  s.box([0, 1.184, -0.698], [0.966, 0.318, 1.093], 0xa8d9ef, Mat.Cloth, 0.093);
  for (const d of sides) {
    s.box([d * 0.338, 0.984, -0.67], [0.092, 0.799, 1.316], 0x8a5834, Mat.Leather, 0.014);
    s.box([d * 0.338, 0.937, -0.011], [0.136, 0.119, 0.047], brass, Mat.Brass, 0.01);
  }
  s.rod([-0.538, 1.431, -1.363], [0.538, 1.431, -1.363], 0.073, walnut, Mat.Wood);
  s.group(T(0, 1.431, -1.356), () => antlers(s));
}
function icePost(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.38, 0.447],
      [0.197, 0.397],
      [0.313, 0.267],
      [0.491, 0.223],
    ],
    0x607ba3,
    Mat.Stone,
    6,
  );
  s.cylinder([0, 1.613, 0], 0.103, 2.344, walnut, Mat.Wood, 8);
  s.cylinder([0, 2.597, 0], 0.236, 0.222, 0x356a9d, Mat.Paint, 8, 0.183);
  s.rod([-0.821, 2.348, 0], [0.81, 2.348, 0], 0.073, pine, Mat.Wood);
  s.group(T(0, 2.703, 0, 0, 0, 0, 0.842), () => antlers(s));
  for (const d of sides) {
    s.rod([d * 0.623, 2.349, 0], [d * 0.623, 2.082, 0], 0.023, brass, Mat.Brass);
    lantern(s, [d * 0.623, 1.71, 0], 0x65e3fb, 1.424);
    s.oval([d * 0.176, 0.25, 0.123], [0.357, 0.211, 0.289], 0xe8f5ff, Mat.Snow, 7, 5);
  }
}
function sledder(v: Verge) {
  const m = grounded(v.seed, rooted(v, 1.686, 0.143, -0.379), 0.513, 1.15);
  prop(v, 'runners', sleigh, m, 1.889, 2.677);
  prop(v, 'ice post', icePost, rooted(v, -1.884, -0.657), 1.022, 3.83);
}

function kiln(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.541, 1.111],
      [0.41, 1.033],
      [1.011, 0.888],
      [1.584, 0.734],
      [1.896, 0.403],
      [2.978, 0.384],
    ],
    0x813c34,
    Mat.Masonry,
    10,
  );
  for (const [h, r] of [
    [0.213, 1.091],
    [1.043, 0.938],
    [1.842, 0.532],
    [2.691, 0.412],
    [2.953, 0.442],
  ])
    s.cylinder([0, h, 0], r, 0.132, iron, Mat.Metal, 10);
  s.cylinder([0, 3.019, 0], 0.379, 0.019, 0x241d2a, Mat.Stone, 10);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    s.group(T(0.459 * cos(a), 0.634 + 0.459 * sin(a), 0.886, 0, 0, a), () => {
      s.box(O, [0.239, 0.158, 0.437], i % 2 ? 0xa86650 : 0xba7861, Mat.Stone, 0.018);
    });
  }
  s.box([0, 0.503, 1.054], [0.964, 0.221, 0.61], iron, Mat.Metal, 0.034);
  s.oval([0, 0.691, 1.017], [0.379, 0.341, 0.047], 0xf94d1f, Mat.Hot, 9, 6);
  for (const d of sides)
    s.rod([d * 0.179, 0.672, 1.08], [d * 0.179, 0.939, 1.08], 0.022, iron, Mat.Metal, 0.028);
}
function billets(s: Sculpt) {
  s.box([0, 0.175, 0], [1.214, 0.663, 0.911], walnut, Mat.DeckX, 0.029);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4 - i; j++) {
      s.box(
        [0.271 * (j - (3 - i) * 0.5), 0.598 + 0.178 * i, 0],
        [0.276, 0.179, 0.814],
        i % 2 ? 0x775867 : 0x664955,
        Mat.Metal,
        0.029,
      );
    }
  for (const d of sides) s.box([0, 0.327, d * 0.466], [1.233, 0.11, 0.056], brass, Mat.Brass, 0.013);
}
function charcoal(v: Verge) {
  const m = rooted(v, 1.468, -1.297, -0.149);
  prop(v, 'kiln', kiln, m, 1.427, 3.133);
  prop(v, 'ingots', billets, rooted(v, -1.941, -0.868, 0.486), 0.89, 1.331);
  if (!visible(v, m, 1.427, 3.133)) return;
  for (let i = 0; i < (v.e.low ? 3 : 6); i++) {
    const t = (0.34 * v.time + i / 6) % 1;
    const p = at(m, [t * 1.41 + 0.34 * t * sin(11 * t), 3.037 + t * 3.539, -0.712 * t]);
    cloud(v.stage, v.lens, p, 0.343 + 0.921 * t, 0x513748, (1 - t) * 0.717);
    if (v.range < 28 && !v.e.still)
      mote(
        v.stage,
        at(m, [0.351 * cos(6 * i + t), 3.02 + t * 1.804, 0.29 * sin(i * 3.91)]),
        0.031,
        0xff9638,
        1 - t,
      );
  }
}

function spool(s: Sculpt, c: number) {
  s.cylinder([0, 0.429, 0], 0.357, 0.742, c, Mat.Cloth, 10);
  for (const y of [0.023, 0.79]) s.cylinder([0, y, 0], 0.438, 0.1, pine, Mat.Wood, 12);
  for (let i = 0; i < 3; i++) s.cylinder([0, 0.247 + i * 0.149, 0], 0.362, 0.045, ivory, Mat.Canvas, 10);
  s.cylinder([0, 0.342, 0], 0.102, 1.556, walnut, Mat.Wood, 8);
  s.hoop([0, 1.118, 0], 0.113, 0.029, brass, Mat.Brass, 8, 4);
}
function windFish(s: Sculpt, c: number) {
  const rib = [0, 0.36, 0.78, 1.113, 1.423, 1.698];
  const r = [0.407, 0.473, 0.431, 0.368, 0.273, 0.172];
  for (let i = 0; i < rib.length - 1; i++) {
    s.cylinder(
      [0, (rib[i] + rib[i + 1]) * 0.5, 0],
      r[i],
      rib[i + 1] - rib[i],
      i === 1 || i === 3 ? ivory : c,
      Mat.Canvas,
      10,
      r[i + 1],
    );
  }
  for (const d of sides) {
    s.oval([0.319 * d, 0.238, 0.269], [0.145, 0.145, 0.145], ivory, Mat.Canvas, 7, 4);
    s.oval([0.376 * d, 0.244, 0.359], [0.073, 0.086, 0.084], iron, Mat.Paint, 6, 4);
    s.tri([0, 0.687, 0.25], [0.834 * d, 1.411, 0.286], [0, 1.04, 0], amber, Mat.Banner);
    s.tri([0, 1.413, 0], [0.551 * d, 2.098, 0], [0, 1.807, 0.041], c, Mat.Banner);
  }
}
function kiteMaker(v: Verge) {
  const colours = [0xc44334, 0x268e98, 0x7842aa];
  const bobbins = [
    rooted(v, -2.324, -0.25),
    rooted(v, -1.659, 0.515, 0, 0.673),
    rooted(v, 1.637, -0.865),
  ].map((m) => grounded(v.seed, m, 0.42, 0.42));
  for (const [i, m] of bobbins.entries()) prop(v, 'reel/' + i, (s) => spool(s, colours[i]), m, 0.52, 1.183);
  const winch = bobbins[2];
  if (!visible(v, winch, 0.52, 1.183)) return;
  const from = at(winch, [0, 1.118, 0]);
  let start = from;
  for (let i = 0; i < 3; i++) {
    const t = v.time * 0.732 - i * 0.546;
    const end = at(winch, [
      -0.384 - i * 1.084 + 0.25 * sin(t * 2.114),
      3.381 + 1.619 * i + 0.242 * cos(1.194 * t),
      -1.153 - 0.712 * i,
    ]);
    v.stage.draw(
      'wayside/tether',
      (s) => s.cylinder([0, 0.5, 0], 0.019, 1, ivory, Mat.Cloth, 4),
      segment(start, end),
    );
    const m = multiply(
      T(
        ...end,
        v.q.yaw + 0.231 * sin(t * 2.238),
        -0.198 + 0.158 * sin(t * 3.617),
        -1.367 + 0.125 * cos(3.127 * t),
      ),
      T(0, 0, 0, 0, 0, 0, 0.63 + i * 0.207),
    );
    v.stage.draw('wayside/kite/' + i, (s) => windFish(s, colours[i]), m);
    start = end;
  }
}
const crafts = [apiary, herbarist, sledder, charcoal, kiteMaker, fishery];
export function craft(v: Verge) {
  crafts[v.q.biome](v);
}
