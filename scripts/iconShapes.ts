/**
 * The shared look of the ability, pet, defense, weapon move and boss power icons: one ivory symbol, lightly
 * engraved, on the same dark glass and thin gold line as the rest of the interface. This is a build tool
 * only. The client samples the baked sheets. Symbols and their artists are in assets/symbols.json.
 */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { type V, clamp, lerp, mix } from '../apps/client/render/core/sculpt';

export type Icon = {
  symbol: string;
  tint?: V;
  /** How far the symbol sits above the center, in 384ths, to clear text along the bottom edge. */
  lift?: number;
};
/** A hint of each hero's portrait color behind the symbol, in hero order. */
export const heroTints: readonly V[] = [
  [0.7, 0.2, 0.12],
  [0.18, 0.33, 0.85],
  [0.75, 0.41, 0.1],
  [0.14, 0.54, 0.29],
  [0.46, 0.19, 0.77],
  [0.09, 0.55, 0.54],
];
const gold: V = [0.83, 0.68, 0.45];
const symbols: Record<string, { artist: string; path: string }> = JSON.parse(
  readFileSync(new URL('../assets/symbols.json', import.meta.url), 'utf8'),
);

const S = 384;
const blur = async (field: Float32Array, sigma: number) => {
  const bytes = Buffer.from(field.map((v) => v * 255));
  const soft = await sharp(bytes, { raw: { width: S, height: S, channels: 1 } })
    .blur(sigma)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  return Float32Array.from(soft, (v) => v / 255);
};

/** Coverage of a symbol, scaled to one size. */
async function coverage(name: string, lift: number) {
  const symbol = symbols[name];
  if (!symbol) throw Error('Unknown symbol ' + name);
  const size = 268,
    left = (S - size) / 2,
    top = left - lift;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512"><path fill="#fff" fill-rule="evenodd" d="${symbol.path}"/></svg>`;
  const trimmed = await sharp(Buffer.from(svg)).trim({ threshold: 1 }).png().toBuffer();
  const pixels = await sharp(trimmed)
    .resize(size, size, { fit: 'contain', background: '#0000' })
    .extend({ top, left, bottom: S - size - top, right: left, background: '#0000' })
    .ensureAlpha()
    .raw()
    .toBuffer();
  return Float32Array.from({ length: S * S }, (_, i) => pixels[i * 4 + 3] / 255);
}

/** Distance from each covered pixel to the nearest edge, from one pass in each direction. */
function inset(cover: Float32Array) {
  const d = Float32Array.from(cover, (v) => (v > 0.5 ? 999 : 0));
  const sweep = (from: number, to: number, step: number) => {
    for (let y = from; y !== to; y += step)
      for (let x = from; x !== to; x += step) {
        const i = y * S + x;
        d[i] = Math.min(
          d[i],
          d[i - step] + 1,
          d[i - S * step] + 1,
          d[i - (S + 1) * step] + Math.SQRT2,
          d[i - (S - 1) * step] + Math.SQRT2,
        );
      }
  };
  sweep(1, S - 1, 1);
  sweep(S - 2, 0, -1);
  return d;
}

/** Draw one finished square. */
async function renderIcon({ symbol, tint, lift = 12 }: Icon, size: number) {
  const cover = await coverage(symbol, lift);
  const [shadow, height] = await Promise.all([
    blur(cover, 7),
    blur(
      inset(cover).map((d) => clamp(d / 9)),
      1.6,
    ),
  ]);
  const out = Buffer.alloc(S * S * 3);
  for (let i = 0; i < S * S; i++) {
    const x = i % S,
      y = Math.floor(i / S);
    const away = Math.hypot(x / S - 0.5, y / S - 0.42);
    const glass = lerp([0.105, 0.145, 0.215], [0.04, 0.06, 0.105], clamp(away * 1.5));
    const glow = 0.24 * clamp(1 - away * 1.75) ** 1.5,
      shade = 1 - 0.55 * shadow[Math.max(0, y - 7) * S + x];
    const ivory = lerp([1, 0.955, 0.83], [0.83, 0.655, 0.39], clamp((y / S) * 1.25 - 0.12));
    // Edges that face the upper left catch light and the opposite edges fall into shade.
    const slope = height[Math.min(S * S - 1, i + S * 2 + 2)] - height[Math.max(0, i - S * 2 - 2)];
    const edge = Math.min(x, y, S - 1 - x, S - 1 - y);
    for (let k = 0; k < 3; k++) {
      const back = (glass[k] + (tint?.[k] ?? 0) * glow) * shade;
      const color = mix(back, ivory[k] * (1 + slope * 0.55), cover[i]);
      out[i * 3 + k] = 255 * clamp(edge >= 8 && edge < 11 ? mix(color, gold[k], 0.34) : color);
    }
  }
  return sharp(out, { raw: { width: S, height: S, channels: 3 } })
    .resize(size, size, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
}

/** Bake finished squares into one WebP sheet, in reading order. */
export async function bakeIcons(file: string, columns: number, icons: readonly Icon[]) {
  const tile = 192;
  const cells = await Promise.all(
    icons.map(async (icon, n) => ({
      input: await renderIcon(icon, tile),
      left: (n % columns) * tile,
      top: Math.floor(n / columns) * tile,
    })),
  );
  await sharp({
    create: {
      width: tile * columns,
      height: (tile * icons.length) / columns,
      channels: 3,
      background: '#000',
    },
  })
    .composite(cells)
    .webp({ quality: 90, smartSubsample: true })
    .toFile(file);
  console.log(file);
}
