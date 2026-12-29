import { random, mix, clamp, TAU, sin } from './sculpt';

/**
 * Tileable painterly masks packed RGBA for the material and weather shaders.
 * Channels hold cloud silhouettes, stone wear, fine grain and directional grain.
 * Kept here as a deterministic fallback for slow devices or missing exports.
 */
export const TILE_SIZE = 256;
export function brushPixels() {
  const rng = random(0xc11ffe),
    n = TILE_SIZE,
    pixels = new Uint8Array(n * n * 4);
  const field = Float32Array.from({ length: n * n }, rng);
  function smooth(x: number) {
    return x * x * (3 - 2 * x);
  }
  function noise(u: number, v: number, w: number, h = w) {
    const x = u * w,
      z = v * h,
      a = Math.floor(x),
      b = Math.floor(z);
    const x0 = a & (w - 1),
      x1 = (a + 1) & (w - 1),
      z0 = (b & (h - 1)) * n,
      z1 = ((b + 1) & (h - 1)) * n;
    const t = smooth(x - a);
    return mix(mix(field[z0 + x0], field[z0 + x1], t), mix(field[z1 + x0], field[z1 + x1], t), smooth(z - b));
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        u = x / n,
        v = y / n;
      let c = 0;
      for (let f = 4, m = 0.52; f <= 128; f *= 2, m *= 0.51) c += m * noise(u, v, f);
      const b =
        noise(u, v, 16) * 0.44 + noise(u, v, 32) * 0.28 + noise(u, v, 64) * 0.18 + noise(u, v, 128) * 0.1;
      pixels[i] = 255 * clamp(c);
      pixels[i + 1] = 255 * b;
      pixels[i + 2] = rng() * 255;
      pixels[i + 3] =
        255 * (0.35 + 0.3 * noise(u, v + 0.04 * c, 8, 128) + 0.24 * sin(TAU * (28 * v + c * 1.1 + b * 0.65)));
    }
  return pixels;
}
