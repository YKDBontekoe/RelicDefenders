import { Mat, type Sculpt, type V, PI, TAU, sin, cos, O, T } from '../core/sculpt';
import { boulder } from './landscape';

const bronze = 0xb47c38,
  gold = 0xe4b464,
  slate = 0x484255,
  ash = 0x66585e;

// The remaining halves of the gyroscope sit against separate blocks of stone.
function arc(s: Sculpt, start: number, count: number, radius: number) {
  function rim(i: number): V {
    const a = start + (TAU * i) / 28;
    return [sin(a) * radius, 0, cos(a) * radius];
  }
  for (let i = 0; i < count; i++) {
    s.rod(rim(i), rim(i + 1), 0.039, bronze, Mat.Brass, 0.039, 6);
    if (i % 4 === 0) s.crystal(rim(i), 0.082, 0.146, gold, Mat.Gilt, 6);
  }
}

// A frayed, ochre-bordered pennant stays visible from either side of the road.
function colors(s: Sculpt) {
  const edge = [0.78, 1.02, 0.64, 1.17, 0.972, 1.224, 0.703, 1.04, 0.856];
  s.rod([0, -0.36, 0], [0, 2.38, 0], 0.057, 0x532c28, Mat.Wood, 0.04);
  s.rod([-0.604, 2.187, 0], [0.606, 2.187, 0], 0.031, bronze, Mat.Brass);
  s.crystal([0, 2.426, 0], 0.098, 0.309, gold, Mat.Gilt, 6);
  for (const dir of [-1, 1]) {
    const fold = (u: number, v: number): V => {
      const col = dir > 0 ? u : 1 - u;
      const cut = edge[Math.round(col * 8)];
      return [
        col - 0.5 + v * v * 0.17,
        2.19 - v * (0.62 + (cut - 0.62) * v * v),
        dir * 0.006 - 0.072 - 0.061 * sin(TAU * 2.15 * col + v) - 0.165 * v * v,
      ];
    };
    s.patch(8, 6, fold, (u) => (u < 0.128 || u > 0.872 ? gold : 0x9b2b35), Mat.Banner);
    const jewel = (u: number, v: number) => {
      const p = fold(u, v);
      p[2] += dir * 0.033;
      return p;
    };
    const diamond = [jewel(0.5, 0.103), jewel(0.684, 0.41), jewel(0.5, 0.635), jewel(0.316, 0.41)];
    for (let i = 0; i < 4; i++) s.rod(diamond[i], diamond[(i + 1) % 4], 0.019, gold, Mat.Brass);
  }
}

/** A broken heartstone, torn standard and pieces of the plinth mark the seven-day reservation.
 * No solid geometry remains after a defeat. Ghost placement hides the whole ruin. */
export function castleRuins(s: Sculpt) {
  s.cylinder([0, -0.074, 0], 1.263, 0.536, slate, Mat.Masonry, 12, 1.21);
  s.cylinder([0, 0.197, 0], 1.226, 0.044, bronze, Mat.Brass, 12);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    s.group(T(0, 0, 0, a), () => {
      const h = 0.259 + 0.162 * sin(7.23 * i);
      s.group(T(0, 0.179 + h * 0.38, 1.013, 0, 0.134 * cos(1.71 * i), -0.07), () => {
        s.box(O, [0.493, h, 0.317], i % 2 ? ash : slate, Mat.Masonry, 0.043);
        if (i % 3) s.box([0, h / 2, 0], [0.444, 0.05, 0.31], bronze, Mat.Brass, 0.017);
      });
    });
    const radius = 1.69 + 0.302 * cos(i * 19);
    boulder(
      s,
      [sin(a) * radius, 0.011, cos(a) * radius],
      0.309 + 0.114 * cos(i * 4.33),
      i % 3 ? 0x746775 : 0x474351,
      9 * i + 78,
    );
    s.group(
      T(0.68 * sin(a), 0.324, 0.68 * cos(a), a, -0.28 + 0.69 * sin(i * 3), 0.253 * cos(1.62 * i)),
      () => {
        s.crystal(
          O,
          0.067 + 0.056 * (i % 3),
          0.38 + 0.22 * cos(i * 19),
          i % 3 ? 0x28657d : 0x58dfdd,
          i % 3 ? Mat.Stone : Mat.Crystal,
        );
      },
    );
  }
  s.group(T(0.144, 0.574, -0.055, 0.122, 0.38, -0.956), () => {
    s.crystal(O, 0.413, 1.388, 0x27617d, Mat.Stone, 7);
    s.crystal([0, 0.521, 0.096], 0.095, 0.394, 0x53c5c6, Mat.Crystal);
  });
  s.group(T(-0.366, 0.344, 0, 0.15, 0.88, 0.325), () => arc(s, -1.301, 10, 1.188));
  s.group(T(0.782, 0.429, -0.194, -0.251, 0.093, 0.379), () => arc(s, 0.622 * PI, 7, 0.921));
  s.group(T(-1.383, 0.014, 0.77, 0.166, 0.024, 0.313), () => colors(s));
}
