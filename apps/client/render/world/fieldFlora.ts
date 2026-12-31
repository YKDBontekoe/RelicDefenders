import { type Sculpt, type V, Mat, UP, TAU, sin, cos, clamp, tint, lerp } from '../core/sculpt';

// Sample in metres so the ends of each drift line up across the terrain squares.
// The same moisture bands darken the underlying soil, even beyond the near grass.
export function moisture(x: number, z: number, road: number) {
  const hollow = sin(x * 0.31 + z * 0.173 + 1.65 * cos(z * 0.263));
  const ridge = cos(z * 0.51 - x * 0.163 + 1.82 * sin(x * 0.244));
  const verge = clamp(1 - Math.abs(road - 4.13) / 2.67);
  return clamp(0.453 + 0.294 * hollow + 0.203 * ridge + 0.107 * sin(x * 1.27 + z * 0.79) + 0.35 * verge);
}

const palettes = [
  // Shaded soil, root, leaf tips.
  [0x537a39, 0x4c7b2b, 0xb9cd52],
  [0x153e39, 0x1f5a46, 0x7dc563],
  [0x96a8c9, 0x576484, 0xd7faff],
  [0x472e43, 0x42304d, 0xb44138],
  [0x6a583f, 0x685028, 0xc5af51],
  [0x275953, 0x28594c, 0x97cb70],
];

export function groundShade(biome: number) {
  return palettes[biome][0];
}

function tip([x, y, z]: V, a: number, r: number, h: number): V {
  return [x + sin(a) * r, y + h, z + cos(a) * r];
}

// A broad, low fan with a few upright leaves, all rooted in the same patch of ground.
function fan(s: Sculpt, p: V, a: number, h: number, biome: number) {
  const [, root, top] = palettes[biome];
  for (let j = 0; j < 9; j++) {
    const b = a + 2.4 * j;
    const w = h * (biome === 3 ? 0.235 : 0.133);
    const r = (0.63 - 0.057 * j) * h;
    const end = tip(p, b, r * 1.91, h * (0.44 + j * 0.074 + 0.17 * sin(a + j)));
    const left = tip(p, b + 1.37, w, 0);
    const right = tip(p, b - 1.37, w, 0);
    const c = tint(top, 0.815 + 0.24 * cos(b));
    if (biome === 3 || biome === 5 || j % 4 === 0) {
      const crease = tip(p, b, r, h * 0.54);
      const color = biome === 3 ? 0xe7783c : c;
      s.tri(left, crease, end, root, Mat.Leaf, UP, color);
      s.tri(crease, right, end, tint(root, 1.29), Mat.Leaf, UP, tint(color, 1.28));
      s.tri(left, right, crease, root, Mat.Leaf, UP, tint(root, 1.22));
    } else s.tri(left, right, end, root, Mat.Grass, UP, c);
  }
}

function stalk(s: Sculpt, base: V, head: V, c: number) {
  for (const a of [0, Math.PI / 2])
    s.quad(
      tip(base, a, -0.016, 0),
      tip(base, a, 0.016, 0),
      tip(head, a, 0.009, 0),
      tip(head, a, -0.009, 0),
      c,
      Mat.Leaf,
      UP,
      tint(c, 1.31),
    );
}

// The colour changes over several metres. Plants in the same bed flower together.
function blossom(s: Sculpt, p: V, a: number, h: number, color: number, iris: boolean) {
  for (let j = 0; j < 3; j++) {
    const b = a + j * 2.14;
    const head = tip(p, b, h * (0.59 - 0.189 * j), h * (0.83 + 0.17 * j));
    stalk(s, p, head, iris ? 0x45723b : 0x69932c);
    const r = 0.24 * h;
    for (let i = 0; i < 5; i++) {
      const q = b + (i * TAU) / 5;
      const rise = r * (iris ? (i % 2 ? 1.56 : -0.44) : 0.42 + 0.37 * sin(q));
      const petal = tip(head, q, r, rise);
      const left = tip(head, q - 0.78, r * 0.72, rise * 0.68);
      const right = tip(head, q + 0.78, r * 0.72, rise * 0.86);
      s.quad(head, left, petal, right, tint(color, 0.78), Mat.Leaf, UP, tint(color, 1.19));
    }
    const center = tip(head, a, 0, r * 0.49);
    s.tri(tip(head, b, -r * 0.41, 0), tip(head, b, r * 0.41, 0), center, 0xffc42b, Mat.Leaf, UP);
  }
}

// Slender oat heads catch the light along paths. Heather has broader, layered spikes.
function spikes(s: Sculpt, p: V, a: number, h: number, biome: number) {
  const heath = biome === 4;
  const c = biome === 2 ? 0xeffbff : heath ? 0xd68ad9 : 0xf6d26e;
  const stem = heath ? 0x98567b : biome === 2 ? 0x6c7792 : 0x9b912f;
  for (let j = 0; j < (heath ? 6 : 3); j++) {
    const b = a + j * 2.4;
    const end = tip(p, b, h * (0.4 + 0.19 * cos(b)), h * (0.81 + 0.281 * sin(j * 3.67 + a)));
    stalk(s, p, end, stem);
    const r = h * (heath ? 0.128 : 0.055);
    for (let i = 0; i < 3; i++) {
      const q = b + i * 2.23;
      const bottom = lerp(p, end, 0.71 - i * 0.067);
      const left = tip(bottom, q, r, h * 0.137);
      const right = tip(bottom, q + 2, r, h * 0.157);
      s.quad(bottom, left, end, right, heath ? 0x864797 : tint(c, 0.66), Mat.Leaf, UP, tint(c, 1.177));
    }
  }
}

function bracken(s: Sculpt, p: V, a: number, h: number) {
  for (let j = 0; j < 4; j++) {
    const b = a + 1.61 * j;
    const end = tip(p, b, h * (0.79 + 0.19 * cos(b)), h * (0.581 + 0.347 * sin(b)));
    const base = lerp(p, end, 0.12);
    const bright = j % 2 ? 0x72bc44 : 0x47ac66;
    stalk(s, p, end, 0x307748);
    for (let i = 0; i < 5; i++) {
      const stem = lerp(base, end, i * 0.18);
      const next = lerp(base, end, (i + 1) * 0.18);
      for (const side of [-1, 1]) {
        const blade = tip(stem, b + side * (0.94 - i * 0.104), h * (0.328 - i * 0.022), h * 0.19);
        s.tri(stem, next, blade, 0x255f47, Mat.Leaf, UP, tint(bright, 0.83 + 0.08 * i));
      }
    }
  }
}

function toadstools(s: Sculpt, p: V, a: number, h: number) {
  for (let j = 0; j < 3; j++) {
    const b = a + j * 2.27;
    const head = tip(p, b, h * (0.13 + j * 0.18), h * (0.76 - 0.146 * j));
    const r = h * (0.36 - 0.072 * j);
    s.rod(p, head, r * 0.27, 0xe3c68b, Mat.Wood, r * 0.19, 4);
    const color = j === 0 ? 0xd9452d : 0xf68833;
    for (let i = 0; i < 7; i++) {
      const left = tip(head, (i * TAU) / 7, r, 0);
      const right = tip(head, ((i + 1) * TAU) / 7, r, 0);
      s.tri(left, right, tip(head, b, 0, r * 0.721), color, Mat.Paint, undefined, tint(color, 1.43));
      s.tri(right, left, head, 0xf6c694, Mat.Paint);
    }
  }
}

/** Leave open runs between drifts. Short plants outline their edges and taller ones fill their centres. */
export function wildflowers(
  s: Sculpt,
  p: V,
  biome: number,
  wet: number,
  patch: number,
  k: number,
  edge: number,
) {
  if (edge < 1.42) return;
  const coast = biome === 5 || biome === 2 ? clamp(1 - edge / 11) : 0;
  const density = clamp(wet + coast * 0.321 - (biome === 2 || biome === 3 ? 0.203 : 0));
  if (density < 0.245 + 0.44 * k) return;
  const a = k * 42.64;
  const h = (0.173 + 0.28 * density) * (0.78 + 0.22 * cos(a));
  const tall = Math.min(0.61, h * 1.56);
  if (biome === 1 && density > 0.492 && k < 0.42) {
    if (k < 0.064) toadstools(s, p, a, tall);
    else bracken(s, p, a, tall);
    return;
  }
  fan(s, p, a, h * (biome === 5 || biome === 3 ? 1.29 : 1), biome);
  if (density < 0.47 || k > 0.408) return;
  if (biome === 5 && edge < 14) blossom(s, p, a, tall, 0x9b8bea, true);
  else if (biome === 0 && patch > -0.36)
    blossom(s, p, a, tall, patch > 0.4 ? 0xf95037 : patch > 0 ? 0xffcb38 : 0xfff9d1, false);
  else if (biome !== 1 && biome !== 3) spikes(s, p, a, tall, biome);
}
