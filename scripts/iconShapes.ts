/**
 * The shared look of the drawn ability, pet and defense icons, on a 128-unit square. Every icon is one
 * bold object lit from the upper left: three flat tones per material and a dark outline.
 * Keep new drawings to a silhouette that still reads at 32 pixels.
 */
import sharp from 'sharp';

export type Tones = readonly [light: string, base: string, shade: string];

export const steel: Tones = ['#ffffff', '#c3d0de', '#73869f'];
export const iron: Tones = ['#a9b8ca', '#5f7087', '#34425a'];
export const gold: Tones = ['#fff0b0', '#f3b843', '#a9651d'];
export const bone: Tones = ['#ffffff', '#efe3c8', '#ac9579'];
export const wood: Tones = ['#d99a5c', '#9a5a30', '#5b3020'];
export const red: Tones = ['#ff9a80', '#e2392f', '#8f1626'];
export const fire: Tones = ['#ffd873', '#ff8a24', '#d3401a'];
export const ice: Tones = ['#ffffff', '#a5e9ff', '#48a5e0'];
export const spark: Tones = ['#ffffff', '#ffe75c', '#eda01d'];
export const violet: Tones = ['#ecd6ff', '#b07bf5', '#6b3cba'];
export const leaf: Tones = ['#e4ff9e', '#94d63e', '#43882a'];
export const glass: Tones = ['#ffffff', '#bfe6e6', '#6ba5ad'];
export const cork: Tones = ['#ffdba3', '#cf915a', '#855030'];

let serial = 0;
export const at = (x: number, y: number, body: string, turn = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`;
export const flat = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d: string, color: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
export const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;

/** A closed shape with a lit upper-left edge and a shaded lower-right edge. */
export function solid(d: string, [light, base, shade]: Tones, deep = 6, lit = 2.5, inside = '') {
  const id = 's' + serial++;
  return (
    `<clipPath id="${id}"><path d="${d}" clip-rule="evenodd"/></clipPath>` +
    `<clipPath id="${id}b"><path d="${d}" clip-rule="evenodd" transform="translate(${-deep} ${-deep})"/></clipPath>` +
    `<g clip-path="url(#${id})"><path d="${d}" fill="${shade}" fill-rule="evenodd"/>` +
    `<g clip-path="url(#${id}b)"><path d="${d}" fill="${light}" fill-rule="evenodd"/>` +
    `<path d="${d}" fill="${base}" fill-rule="evenodd" transform="translate(${lit} ${lit})"/></g>${inside}</g>`
  );
}
/** A bent rod, for vines, fuses and antlers. */
export const rod = (d: string, width: number, [light, base, shade]: Tones) =>
  line(d, shade, width) +
  line(d, base, width * 0.7, `transform="translate(${-width * 0.12} ${-width * 0.12})"`) +
  line(d, light, width * 0.18, `transform="translate(${-width * 0.26} ${-width * 0.26})"`);
/** Separate one object from another that it overlaps. */
export const lift = (body: string) => `<g filter="url(#ink)">${body}</g>`;

export function star(x: number, y: number, points: number, outer: number, inner: number, turn = 0) {
  return (
    'M' +
    Array.from({ length: points * 2 }, (_, i) => {
      const a = ((i / points) * 180 + turn - 90) * (Math.PI / 180);
      const r = i % 2 ? inner : outer;
      return `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
    }).join('L') +
    'Z'
  );
}
export function cog(x: number, y: number, teeth: number, outer: number, inner: number) {
  const points = [];
  for (let i = 0; i < teeth; i++)
    for (const [step, r] of [
      [-0.31, inner],
      [-0.2, outer],
      [0.2, outer],
      [0.31, inner],
    ]) {
      const a = ((i + step) / teeth) * Math.PI * 2 - Math.PI / 2;
      points.push(`${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`);
    }
  return 'M' + points.join('L') + 'Z';
}

/** Mirror an outline left to right. It must use absolute commands with coordinate pairs only. */
export const flip = (d: string) => {
  if (/[^MLCQSTZ\d\s.,-]/.test(d)) throw Error('Cannot mirror ' + d);
  let n = 0;
  return d.replace(/-?\d+(\.\d+)?/g, (v) => ' ' + (n++ % 2 ? v : 128 - Number(v)));
};
/** A matching pair on either side of the icon, with both halves lit from the same direction. */
export const both = (d: string, tones: Tones, deep = 6, lit = 2.5) =>
  solid(d, tones, deep, lit) + solid(flip(d), tones, deep, lit);

export type Backdrop = readonly [lit: string, dark: string];
/** Backdrops in hero order, matched to their portraits. */
export const heroBackdrops: Backdrop[] = [
  ['#97303b', '#3b0f20'],
  ['#3850a4', '#111643'],
  ['#9c5f28', '#381b0f'],
  ['#2b7049', '#0a2822'],
  ['#6b3a86', '#210e36'],
  ['#1d797d', '#082a37'],
];

/** One finished square. `behind` sits on the backdrop without an outline. */
export function iconTile(drawing: string, [lit, dark]: Backdrop, size: number, behind = '') {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128"><defs>` +
    `<radialGradient id="back" cx=".42" cy=".36" r=".78"><stop stop-color="${lit}"/><stop offset="1" stop-color="${dark}"/></radialGradient>` +
    // Blur then harden the silhouette. This keeps outer corners round and the outline even.
    `<filter id="ink" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="1.7"/>` +
    `<feComponentTransfer result="edge"><feFuncA type="linear" slope="14" intercept="-.9"/></feComponentTransfer>` +
    `<feFlood flood-color="#140c1c"/><feComposite in2="edge" operator="in" result="line"/>` +
    `<feMerge><feMergeNode in="line"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` +
    `<rect width="128" height="128" fill="url(#back)"/>` +
    behind +
    `<g transform="translate(64 64) scale(.9) translate(-64 -64)" filter="url(#ink)">${drawing}</g></svg>`
  );
}

/** Bake finished squares into one WebP sheet, in reading order. */
export async function bakeIcons(file: string, columns: number, icons: ((size: number) => string)[]) {
  const tile = 192;
  const cells = await Promise.all(
    icons.map(async (draw, n) => ({
      // Draw at twice the size so outlines and facets stay smooth.
      input: await sharp(Buffer.from(draw(tile * 2)))
        .resize(tile, tile)
        .png()
        .toBuffer(),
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
