import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Region } from './regions';
import {
  type V,
  type M,
  type Sculpt,
  Mat,
  T,
  O,
  PI,
  TAU,
  sin,
  cos,
  sides,
  at,
  random,
  lerp,
  sum,
  tint,
  blend,
  scale,
  sub,
  hypot,
  dot,
  multiply,
} from '../core/sculpt';
import { brass, edge, ink } from '../actors/weapons';
import { dial, dialRadius, highGate, pennon, poleHeight, portico, towerX, watchtower } from './gatehouse';

const timber = 0x5d3328;
const beam = 0x462e2b;
const copper = 0xac6733;
const base = 4.74;
const half = [4.77, 4.52, 4.06, 3.54, 3.87, 3.27, 4.36, 5.04, 3.79, 3.62, 3.84, 3.19];
const walls = [3.04, 2.34, 2.7, 2.97, 1.966, 2.35, 2.54, 3.302, 2.83, 2.259, 2.98, 2.64];
const heights = [3.91, 2.39, 3.27, 3.129, 3.262, 2.477, 3.15, 4.717, 3.17, 2.671, 3.07, 2.713];
const glow = [
  0xffcf72, 0xff842e, 0xffc460, 0x927cfd, 0xffbf57, 0xffcd6b, 0xffc062, 0xffd791, 0x6cbde9, 0xffc664,
  0xffdb8d, 0xffad39,
];
const brick = [
  0xd9bb95, 0xb48461, 0xafab93, 0xb39e9b, 0xca9e73, 0xdebd88, 0xe1b587, 0xeee0bf, 0xb3ada2, 0xecba7f,
  0xa59c96, 0xb08e71,
];
const roofs = [
  0x235f86, 0x813134, 0x456082, 0x584778, 0xa84b3a, 0x4e7977, 0xa34232, 0x285783, 0x17616c, 0x923949,
  0x565780, 0x8c4c35,
];

/** The upper town sits beyond the walkable battlements. Its recessed
 * galleries keep the roof paths and hidden rooms completely clear. */
function windowpane(s: Sculpt, c: number, narrow: boolean) {
  const w = narrow ? 0.324 : 0.413;
  s.box([0, 0.534, 0], [2 * w + 0.2, 1.151, 0.168], beam, Mat.Wood, 0.041);
  s.box([0, 0.556, 0.091], [2 * w - 0.058, 0.987, 0.049], c, Mat.Window, 0.023);
  s.tri([-w, 1.101, 0.061], [w, 1.101, 0.061], [0, 1.52, 0.061], beam, Mat.Wood);
  s.tri([-w + 0.074, 1.022, 0.113], [w - 0.074, 1.022, 0.113], [0, 1.381, 0.113], c, Mat.Window);
  for (const d of sides) {
    s.rod([d * (w + 0.037), 1.061, 0.144], [0, 1.481, 0.144], 0.073, timber, Mat.Wood, 0.062, 5);
    s.box([d * (w + 0.037), 0.56, 0.103], [0.109, 1.149, 0.161], timber, Mat.Wood, 0.021);
  }
  s.box([0, 0.664, 0.121], [0.065, 1.291, 0.075], beam, Mat.Wood);
  for (const y of [0.515, 1.016]) s.box([0, y, 0.131], [2 * w, 0.062, 0.083], beam, Mat.Wood);
  s.box([0, 0, 0.057], [2 * w + 0.437, 0.126, 0.377], timber, Mat.Wood, 0.012);
  s.box([0, -0.077, 0.036], [2 * w + 0.213, 0.059, 0.284], copper, Mat.Brass);
}

function flue(s: Sculpt, r: Region, h: number, kind: number) {
  const c = kind === 1 ? 0x8a4c39 : blend(r.stone, 0x9a6047, 0.51);
  s.box([0, h * 0.5, 0], [0.548, h, 0.607], c, Mat.Masonry, 0.039);
  for (const y of [0.46, h - 0.543, h - 0.302, h - 0.097])
    s.box([0, y, 0], [0.631, 0.121, 0.677], ink, Mat.Stone, 0.02);
  s.box([0, h + 0.053, 0], [0.732, 0.16, 0.724], r.trim, Mat.Stone, 0.044);
  s.cylinder([0, h + 0.139, 0], 0.236, 0.151, 0x291e28, Mat.Stone, 8);
  s.hoop([0, h + 0.186, 0], 0.246, 0.039, copper, Mat.Brass, 8, 4);
}

function ringWindow(s: Sculpt, c: number, size: number, clock: boolean) {
  s.group(T(0, 0, 0.084, 0, PI / 2, 0, size), () => {
    s.cylinder(O, 1.052, 0.171, beam, Mat.Wood, 16);
    s.hoop([0, 0.126, 0], 0.991, 0.073, copper, Mat.Brass, 16, 5);
    s.cylinder([0, 0.117, 0], 0.89, 0.087, clock ? 0x21395e : c, clock ? Mat.Paint : Mat.Window, 24);
    s.hoop([0, 0.187, 0], 0.872, 0.029, brass, Mat.Brass, 24, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      s.group(T(0, 0.177, 0, a), () => {
        if (clock)
          s.box(
            [0, 0.011, 0.743],
            [0.049, 0.043, i % 3 ? 0.122 : 0.196],
            i % 3 ? edge : c,
            i % 3 ? Mat.Brass : Mat.Window,
          );
        else s.rod([0, 0.037, 0.254], [0, 0.037, 0.879], 0.032, beam, Mat.Wood, 0.044, 4);
      });
    }
    if (!clock) {
      s.hoop([0, 0.207, 0], 0.289, 0.047, ink, Mat.Metal, 12, 4);
      s.hoop([0, 0.218, 0], 0.488, 0.027, copper, Mat.Brass, 12, 4);
    }
  });
}
function clockHands(s: Sculpt) {
  s.rod(O, [0, 0.751, 0], 0.049, 0xffe6a4, Mat.Window, 0.024, 6);
  s.rod([0, -0.212, 0], O, 0.024, copper, Mat.Brass, 0.052, 6);
  s.oval([0, 0.61, 0], [0.071, 0.104, 0.051], brass, Mat.Brass, 7, 5);
  s.oval(O, [0.083, 0.081, 0.101], brass, Mat.Brass, 8, 4);
}

const studs = [0.102, 0.895];
function gable(s: Sculpt, id: number, r: Region) {
  const w = half[id],
    h = walls[id],
    g = heights[id],
    c = brick[id],
    light = glow[id],
    roof = blend(roofs[id], r.roof, 0.243);
  const manor = id === 0;
  const bay = manor ? 5 : 3;
  const pitch = (2 * w) / bay;
  s.box([0, -0.539, -1.936], [2 * w - 0.211, 2.036, 4.261], tint(r.stone, 0.729), Mat.Masonry, 0.038);
  s.box([0, h * 0.5, -1.964], [2 * w, h, 4.048], c, Mat.Stone, 0.027);
  s.box([0, h - 0.097, 0.072], [2 * w + 0.393, 0.296, 0.363], beam, Mat.Wood, 0.011);
  s.box([0, 0.056, 0.091], [2 * w + 0.446, 0.182, 0.391], timber, Mat.Wood, 0.034);
  s.box([0, 0.241, 0.146], [2 * w + 0.207, 0.073, 0.093], copper, Mat.Brass, 0.011);
  for (let i = 0; i <= bay; i++) {
    const x = -w + i * pitch;
    s.box([x, h * 0.5, 0.143], [0.183, h + 0.114, 0.223], timber, Mat.Wood, 0.016);
    for (const k of studs) s.box([x, h * k, 0.162], [0.237, 0.177, 0.263], beam, Mat.Wood, 0.028);
    if (i === bay) continue;
    s.group(T(x + pitch * 0.5, 0.328 + h * 0.034, 0.134), () => windowpane(s, light, i % 2 === 1));
    for (const d of sides) {
      const fx = d === 1 ? x : x + pitch;
      s.rod(
        [fx, h * 0.62, 0.108],
        [fx + d * pitch * 0.293, h - 0.164, 0.108],
        0.091,
        timber,
        Mat.Wood,
        0.086,
        4,
      );
    }
  }
  s.tri([-w, h, 0.041], [w, h, 0.041], [0, h + g, 0.041], tint(c, 0.937), Mat.Stone);
  for (const d of sides) {
    const x = d * w;
    const beamPt: V = [x, h, 0.151],
      peak: V = [0, h + g, 0.151];
    for (const k of [0.31, 0.567, 0.8]) {
      const mid = lerp(beamPt, peak, k);
      if (Math.abs(mid[0]) < 1.064) continue;
      s.rod(mid, [mid[0], h - 0.143, 0.151], 0.106, timber, Mat.Wood, 0.091, 5);
      s.rod([mid[0], h + 0.073, 0.151], sum(mid, [d * 0.322, -0.493, 0]), 0.054, timber, Mat.Wood, 0.059, 5);
    }
    s.rod([x, h - 0.092, 0.148], [0, h + g, 0.148], 0.195, beam, Mat.Wood, 0.146, 4);
    const verge: V = [x * 1.164, h - 0.261, 0.613];
    const peakTile: V = [0, h + g + 0.177, 0.613];
    const back: V = [verge[0], verge[1], -4.76];
    const high: V = [peakTile[0], peakTile[1], -4.76];
    s.quad(verge, peakTile, high, back, roof, Mat.Tile, undefined, tint(roof, 0.737));
    for (const q of [0, 0.333, 0.666, 1]) {
      const a = lerp(verge, peakTile, q),
        b = lerp(back, high, q);
      if (q !== 1 || d < 0)
        s.rod(a, b, q === 0 ? 0.139 : 0.042, q === 0 ? timber : ink, Mat.Wood, q === 0 ? 0.139 : 0.044, 5);
    }
    s.rod(verge, peakTile, 0.171, beam, Mat.Wood, 0.173, 6);
    s.rod(
      sum(verge, [0, 0.053, 0.141]),
      sum(peakTile, [0, 0.053, 0.141]),
      0.052,
      copper,
      Mat.Brass,
      0.051,
      6,
    );
    const tip = sum(verge, [0.123 * d, 0.05, 0.083]);
    s.rod(lerp(verge, peakTile, 0.18), tip, 0.113, roof, Mat.Tile, 0.189, 6);
    s.oval(tip, [0.109, 0.117, 0.127], brass, Mat.Brass, 6, 3);
  }
  s.rod([0, h + g + 0.222, -4.76], [0, h + g + 0.222, 0.718], 0.147, roof, Mat.Tile, 0.151, 7);
  s.rod([0, h + g, 0.548], [0, h + g + 0.714, 0.548], 0.091, copper, Mat.Brass, 0.049, 6);
  s.crystal([0, h + g + 0.786, 0.548], 0.124, 0.551, brass, Mat.Brass, 6);
  const rad = Math.min(0.842, g * 0.226);
  s.group(T(0, h + g * 0.346, 0.142), () => ringWindow(s, light, rad, false));
  for (const d of sides) {
    if (d < 0 && id !== 1 && id !== 6) continue;
    const x = d * w * 0.769;
    s.group(T(x, h - 0.616, -1.533), () => flue(s, r, 1.182 + g * 0.439 + (d < 0 ? 0.684 : 0), id));
  }
  // Flower boxes jut over the sill on short, carved braces.
  for (const d of sides) {
    s.group(T(d * w * 0.644, 0.367, 0.328), () => {
      s.box([0, 0, 0], [1.414, 0.261, 0.437], timber, Mat.Wood, 0.037);
      s.box([0, 0.166, 0.007], [1.481, 0.092, 0.486], copper, Mat.Brass, 0.027);
      for (const q of sides)
        s.rod([0.492 * q, -0.041, 0.124], [0.492 * q, -0.513, -0.293], 0.055, beam, Mat.Wood, 0.071);
      for (let j = 0; j < 8; j++) {
        const color = j % 3 === 0 ? light : 0x72a04a;
        s.oval(
          [(j - 3.5) * 0.167, 0.218, 0.173 * sin(j * 3.79)],
          [0.181, 0.144, 0.171],
          tint(color, 0.713),
          Mat.Leaf,
          5,
          3,
          false,
          color,
        );
      }
    });
  }
}

/** Draperies and garlands sit above the work floor. The front opening below
 * y=2.6 remains clear for the camera, visitors and free player movement. */
function canopy(s: Sculpt, width: number, c: number, merchant: boolean) {
  const count = width > 8 ? 15 : 11;
  const end = merchant ? 5.163 : 4.811;
  const start = 4.041;
  const half = width * 0.5 - 0.273;
  const step = (2 * half) / count;
  for (const d of sides) {
    const x = d * (half - 0.087);
    s.rod([x, 3.015, 3.98], [x, 3.678, end - 0.123], 0.047, copper, Mat.Brass, 0.038, 6);
    s.rod([x, 4.257, 3.966], [x, 3.711, end - 0.051], 0.066, timber, Mat.Wood, 0.058, 6);
  }
  s.rod([-half, 3.601, end - 0.063], [half, 3.601, end - 0.063], 0.058, beam, Mat.Wood, 0.059, 6);
  for (let i = 0; i < count; i++) {
    const x = -half + step * i;
    const shade = i % 2 ? tint(c, 0.963) : merchant ? 0xf6d692 : blend(c, 0xffdca2, 0.574);
    s.patch(
      5,
      7,
      (u, v) => [
        x + step * u,
        4.217 - 0.596 * v - 0.119 * sin(PI * v) - 0.049 * sin(u * PI) * v,
        start + (end - start) * v,
      ],
      (u, v) => tint(shade, 0.917 + 0.139 * cos(u * TAU) - v * 0.023),
      Mat.Cloth,
    );
    const drape = (u: number, v: number): V => [
      x + step * u,
      3.622 - 0.049 * sin(u * PI) - (0.176 + 0.104 * sin(u * PI)) * v,
      end - 0.023 + 0.031 * sin(u * PI) * v,
    ];
    s.patch(6, 3, drape, (u, v) => tint(shade, 1 - 0.076 * sin(PI * u) - v * 0.139), Mat.Curtain);
    s.patch(6, 1, (u, v) => sum(drape(u, 0.786 + 0.109 * v), [0, 0, 0.006]), edge, Mat.Curtain);
    if (i % 2 === 1) {
      s.rod([x + 0.5 * step, 3.298, end], [x + 0.5 * step, 3.128, end], 0.008, beam, Mat.Wood);
      s.crystal([x + 0.5 * step, 3.131, end], 0.037, 0.134, brass, Mat.Brass, 5);
    }
  }
}

function creeper(s: Sculpt, col: number, seed: number) {
  const rand = random(seed);
  for (let n = 0; n < 9; n++) {
    const len = 0.437 + rand() * 1.291;
    const root: V = [(n - 4) * 0.118, 0, rand() * 0.126];
    let last = root;
    const count = Math.floor(3 + len * 5);
    for (let i = 0; i < count; i++) {
      const v = (i + 1) / count;
      const p: V = [root[0] + sin(v * 4.74 + n) * 0.086, -len * v, root[2] + 0.057 * cos(v * 5.89 + n)];
      const size = 0.087 + rand() * 0.061,
        d = i % 2 === 0 ? 1 : -1;
      const end = sum(p, [size * d, -size * 1.98, 0.039]);
      const mid = sum(p, [size * 0.433 * d, -size * 0.841, 0.057]);
      const left = sum(mid, [size * 0.841, size * 0.486 * d, -0.025]);
      const right = sum(mid, [-size * 0.842, -size * 0.36 * d, -0.027]);
      const leaf = tint(col, 0.516 + 0.637 * rand());
      s.tri(p, left, mid, tint(leaf, 1.123), Mat.Leaf);
      s.tri(p, mid, right, leaf, Mat.Leaf);
      s.tri(mid, left, end, leaf, Mat.Leaf);
      s.tri(right, mid, end, tint(leaf, 0.847), Mat.Leaf);
      if (n % 2 === 0) s.rod(last, p, 0.011, tint(col, 0.611), Mat.Leaf, 0.009, 3);
      if (rand() < 0.147)
        s.oval(sum(mid, [0, 0.027, 0.063]), [0.053, 0.042, 0.062], 0xea887b, Mat.Leaf, 5, 3, false, 0xffddaf);
      last = p;
    }
  }
}
function festoon(s: Sculpt, width: number, c: number) {
  const end = width * 0.5 - 0.464;
  for (const d of sides) {
    const from: V = [d * 0.447, 3.946, 4.157];
    const to: V = [d * end, 3.868, 4.171];
    const length = end - 0.447;
    const mid = (t: number): V => sum(lerp(from, to, t), [0, -0.478 * sin(t * PI), 0.238 * sin(t * PI)]);
    for (let i = 0; i < 14; i++) {
      s.rod(mid(i / 14), mid((i + 1) / 14), 0.014, beam, Mat.Wood, 0.014, 4);
    }
    const n = Math.floor(length / 0.526);
    for (let j = 0; j < n; j++) {
      const p = mid((j + 0.5) / n);
      const lantern = j % 3 === 0;
      if (lantern) {
        s.rod(p, sum(p, [0, -0.129, 0]), 0.011, copper, Mat.Brass, 0.014, 5);
        s.cylinder(sum(p, [0, -0.169, 0]), 0.076, 0.125, 0xffb461, Mat.Window, 7, 0.065);
        for (const y of [-0.247, -0.088])
          s.cylinder(sum(p, [0, y, 0]), 0.088, 0.039, copper, Mat.Brass, 7, 0.079);
      } else {
        const shade = j % 3 === 1 ? blend(c, 0xffcc84, 0.294) : c;
        const k = 0.168 * d;
        const tri = (u: number, v: number): V => [
          p[0] + k * (2 * u - 1) * (1 - v * 0.887),
          p[1] - 0.33 * v + 0.019 * sin(u * PI),
          p[2] + 0.063 * v,
        ];
        s.patch(2, 3, tri, shade, Mat.Curtain);
        s.patch(2, 1, (u, v) => sum(tri(u, 0.419 + 0.088 * v), [0, 0, 0.004]), edge, Mat.Curtain);
      }
    }
  }
}
function stackSmoke(stage: Stage, lens: Director, e: Environment, p: V, seed: number) {
  const d = hypot(...sub(lens.eye, p));
  if (d > 52 || dot(sub(p, lens.eye), lens.forward) < -1) return;
  for (let j = 0; j < (e.low ? 3 : 8); j++) {
    const k = (e.time * 0.271 + seed + j * (e.low ? 0.333 : 0.125)) % 1;
    const radius = 0.434 + 1.151 * k;
    const v = sum(p, [0.847 * k + 0.106 * sin(k * 9.137 + seed), 0.165 + k * 3.526, -k * 0.519]);
    const a = scale(lens.right, radius),
      b = scale(lens.up, radius),
      n = lens.forward;
    const frame: M = [a[0], n[0], b[0], v[0], a[1], n[1], b[1], v[1], a[2], n[2], b[2], v[2]];
    stage.draw(
      'guildhall/steam',
      (s) => s.ring(O, 1, 1, 0xf7dfd2, Mat.Smoke, 16),
      frame,
      0xffffff,
      0.243 * (1 - k),
      'translucent',
    );
  }
}
function castleEntrance(stage: Stage, e: Environment, root: M, r: Region) {
  const gate = multiply(root, T(0, 0, -7.174));
  const detail = e.low ? 0 : 1;
  stage.draw(
    'gatehouse/' + r.roof,
    (s) => {
      highGate(s, r);
      s.group(T(...dial, 0, 0, 0, dialRadius), () => ringWindow(s, glow[7], 1, true));
    },
    gate,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  const clock = multiply(gate, T(...dial, 0, 0, 0, dialRadius));
  for (const d of sides) {
    const tower = multiply(gate, T(d * towerX, 0, -1.237));
    stage.draw(
      'gatehouse/tower/' + r.roof,
      (s) => watchtower(s, r),
      tower,
      0xffffff,
      1,
      'opaque',
      undefined,
      detail,
    );
    stage.draw('gatehouse/pennon', pennon, multiply(tower, T(0, poleHeight, 0, 0.28)));
    // An accelerated clock so its keeper can see both hands move.
    stage.draw(
      'guildhall/hand',
      clockHands,
      multiply(
        clock,
        T(
          0,
          0,
          0.356 + d * 0.041,
          0,
          0,
          d < 0 ? 0.991 - e.time * 0.204 : -0.761 - e.time * 0.017,
          d < 0 ? 1 : 0.791,
        ),
      ),
    );
  }
}

export function frontage(
  stage: Stage,
  lens: Director,
  e: Environment,
  root: M,
  id: number,
  r: Region,
  width: number,
  dye: number,
) {
  const w = half[id],
    h = walls[id],
    g = heights[id],
    z = -6.581;
  const building = multiply(root, T(0, base, z));
  const center = at(building, [0, h * 0.754, -1]);
  if (dot(sub(center, lens.eye), lens.forward) > -8) {
    if (id === 7) castleEntrance(stage, e, root, r);
    else stage.draw('guildhall/upper/' + id + '/' + r.roof, (s) => gable(s, id, r), building);
    if (id === 1 || id === 2 || id === 6 || id === 9)
      for (const d of sides) {
        if (d < 0 && id !== 1 && id !== 6) continue;
        stackSmoke(
          stage,
          lens,
          e,
          at(building, [d * w * 0.769, h - 0.616 + 1.182 + g * 0.439 + (d < 0 ? 0.684 : 0), -1.533]),
          id * 3.121 + d * 1.364,
        );
      }
  }
  const apron = at(root, [0, 3.471, 4]);
  if (dot(sub(apron, lens.eye), lens.forward) < -8) return;
  if (id === 7) {
    stage.draw(
      'gatehouse/portico/' + r.roof,
      (s) => portico(s, r),
      root,
      0xffffff,
      1,
      'opaque',
      undefined,
      e.low ? 0 : 1,
    );
    return;
  }
  const shade = id === 9 || id === 5 || id === 10;
  stage.draw(
    'guildhall/drapes/' + id,
    (s) => {
      if (shade) canopy(s, width, dye, id === 9);
      else festoon(s, width, dye);
    },
    root,
  );
  if (id === 1 || id === 11 || id === 4) return;
  for (const d of sides) {
    const k = id % 2;
    const x = d * (width * 0.5 - 0.167);
    const v = at(root, [x, 4.806, 4.07]);
    if (dot(sub(v, lens.eye), lens.forward) < -2) continue;
    stage.draw(
      'guildhall/ivy/' + r.roof + '/' + k,
      (s) => creeper(s, blend(r.tree, 0x88aa3d, 0.597), 21 + k),
      multiply(root, T(x, 4.824, 4.099, 0.238 * d, 0, 0.077 * d, shade ? 0.61 : 1)),
    );
  }
}
