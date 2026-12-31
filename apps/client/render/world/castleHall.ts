import { type Sculpt, type V, Mat, T, PI, sides, O, tint } from '../core/sculpt';

const gold = 0xe6b55f,
  honey = 0xfde5a9,
  walnut = 0x5e3926,
  slate = 0x444361,
  lead = 0x263552;

function glass(s: Sculpt, x: number, dye: number) {
  const rim: V[] = [
    [-0.748, 0.77, 0.093],
    [0.748, 0.77, 0.093],
    [0.748, 2.025, 0.093],
    [0.645, 2.369, 0.093],
    [0.41, 2.667, 0.093],
    [0, 2.963, 0.093],
    [-0.41, 2.667, 0.093],
    [-0.645, 2.369, 0.093],
    [-0.748, 2.025, 0.093],
  ];
  s.group(T(x, 0, 0), () => {
    for (const [i, p] of rim.entries()) {
      const q = rim[(i + 1) % rim.length];
      s.tri(p, q, [0, 1.66, 0.093], tint(dye, 0.58), Mat.Window, undefined, 0x45899a);
      s.rod(p, q, 0.053, slate, Mat.Stone, 0.053, 5);
    }
    const a = 0.124;
    const top: V = [0, 2.697, a],
      bottom: V = [0, 0.84, a];
    for (const d of sides) {
      const on: V = [0.526 * d, 1.744, a];
      s.rod(on, top, 0.018, gold, Mat.Gilt, 0.018, 4);
      s.rod(on, bottom, 0.018, gold, Mat.Gilt, 0.018, 4);
      if (!s.detail) continue;
      for (const h of [1.29, 2.14]) {
        s.rod([0, h, 0.108], [0.711 * d, h, 0.108], 0.014, lead, Mat.Metal, 0.014, 4);
        s.rod([0.526 * d, 1.744, 0.112], [0.73 * d, h, 0.112], 0.014, lead, Mat.Metal, 0.014, 4);
      }
    }
    if (!s.detail) return;
    s.rod([0, 0.78, 0.106], [0, 2.94, 0.106], 0.017, lead, Mat.Metal, 0.017, 4);
    s.group(T(0, 1.744, 0.128, 0, PI / 2), () => {
      s.ring(O, 0.356, 0.062, lead, Mat.Metal, 8);
      s.ring([0, 0.004, 0], 0.331, 0.024, gold, Mat.Gilt, 8);
      s.ring([0, 0.007, 0], 0.278, 0.278, 0xa54a16, Mat.Window, 4);
      s.ring([0, 0.013, 0], 0.144, 0.144, 0xd78e33, Mat.Window, 4);
    });
  });
}

/** Two lancets set into a stone wall, with the same lead and gilding facing each side. */
export function lancets(s: Sculpt, dye: number) {
  s.box([0, 1.6, 0], [3.992, 3.187, 0.174], slate, Mat.Masonry);
  for (const x of [-1.868, 0, 1.868]) {
    s.box([x, 1.6, 0], [0.216, 3.2, 0.285], 0x85859c, Mat.Masonry, 0.022);
    for (const y of [0.46, 0.67, 2.235, 3.03])
      s.box([x, y, 0], [0.255, 0.087, 0.322], y === 2.235 ? gold : 0xb6b0ad, Mat.Stone, 0.019);
  }
  for (const d of sides)
    s.group(T(0, 0, 0, d < 0 ? PI : 0), () => {
      for (const x of [-0.936, 0.936]) glass(s, x, dye);
      if (!s.detail) return;
      for (const x of [-1.409, -0.46, 0.46, 1.409]) {
        s.box([x, 0.388, 0.095], [0.759, 0.352, 0.082], tint(dye, 0.65), Mat.Tile, 0.023);
        s.group(T(x, 0.392, 0.151, 0, 0, Math.PI / 4), () =>
          s.box(O, [0.132, 0.132, 0.029], gold, Mat.Brass),
        );
      }
    });
  for (const y of [0.084, 0.654, 3.114]) {
    s.box([0, y, 0], [3.998, 0.16, 0.346], 0xa7a1a1, Mat.Stone, 0.022);
    s.box([0, y, 0], [4, 0.034, 0.35], gold, Mat.Brass);
  }
}

export function wovenRug(s: Sculpt, dye: number) {
  s.box([0, 0.016, 0], [2.98, 0.03, 1.994], tint(dye, 0.64), Mat.Cloth);
  s.box([0, 0.027, 0], [2.53, 0.016, 1.588], dye, Mat.Cloth);
  for (const d of sides) {
    for (const k of [0, 0.109]) {
      s.box([0, 0.034, d * (0.804 + k)], [2.573 + k * 2, 0.007, 0.032], gold, Mat.Cloth);
      s.box([d * (1.274 + k), 0.034, 0], [0.034, 0.007, 1.63 + k * 2], gold, Mat.Cloth);
    }
    if (!s.detail) continue;
    for (let i = -5; i <= 5; i++)
      s.group(T(i * 0.224, 0.036, d * 0.666, 0.25 * PI), () =>
        s.box(O, [0.078, 0.007, 0.078], honey, Mat.Cloth),
      );
    for (let i = -8; i <= 8; i++)
      s.box([d * 1.445, 0.035, i * 0.11], [0.105, 0.009, 0.048], i % 2 ? gold : honey, Mat.Cloth);
    s.ring([d * 0.862, 0.036, 0], 0.289, 0.051, gold, Mat.Cloth, 4);
  }
  s.ring([0, 0.037, 0], 0.562, 0.053, gold, Mat.Cloth, 8);
  s.ring([0, 0.038, 0], 0.451, 0.184, honey, Mat.Cloth, 4);
  s.ring([0, 0.039, 0], 0.158, 0.158, gold, Mat.Cloth, 4);
}

export function oakChair(s: Sculpt, dye: number) {
  s.box([0, 0.536, 0.029], [0.56, 0.086, 0.519], dye, Mat.Cloth, 0.034);
  s.box([0, 0.879, -0.254], [0.524, 0.398, 0.079], walnut, Mat.Wood, 0.036);
  for (const d of sides) {
    s.box([d * 0.249, 0.805, -0.269], [0.084, 0.565, 0.094], walnut, Mat.Wood, 0.012);
    s.cylinder([d * 0.249, 1.093, -0.269], 0.052, 0.087, gold, Mat.Brass, 6, 0.018);
  }
  if (!s.detail) return;
  for (const d of sides)
    s.group(T(0, 0.882, -0.254 + 0.045 * d, 0, 0, PI / 4), () => {
      s.box(O, [0.245, 0.245, 0.019], gold, Mat.Brass);
      s.box([0, 0, 0.012 * d], [0.164, 0.164, 0.021], dye, Mat.Tile);
    });
}
