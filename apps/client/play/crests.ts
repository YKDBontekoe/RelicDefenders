/** Prestige crests as layered paths in a box from -10 to 10. Menus draw them as SVG and field
 * labels on a canvas, so a rank looks the same in both. */
export type Layer = { path: string; fill?: string; stroke?: string; width?: number };

const n = (value: number) => Math.round(value * 100) / 100;
const at = (angle: number, r: number) => n(Math.sin(angle) * r) + ' ' + n(-Math.cos(angle) * r);
const disc = (r: number) => `M${-r} 0A${r} ${r} 0 1 0 ${r} 0 ${r} ${r} 0 1 0 ${-r} 0Z`;
/** Rays cut like the crest on the title screen, with one lit and one shaded face. */
function rays(
  count: number,
  inner: number,
  outer: number,
  spread: number,
  light: string,
  dark: string,
): Layer[] {
  const side = (sign: number) =>
    Array.from({ length: count }, (_, i) => {
      const a = (i * 2 * Math.PI) / count;
      return `M${at(a, inner)}L${at(a + (sign * spread) / count, inner)}L${at(a, outer)}Z`;
    }).join('');
  return [
    { path: side(-1), fill: light },
    { path: side(1), fill: dark },
  ];
}
const mirror = (path: (sign: number) => string) => path(-1) + path(1);
const wings: Layer[] = [
  {
    path: mirror(
      (s) =>
        `M${4.6 * s} 3.4C${8.4 * s} 3 ${10.6 * s} -0.4 ${10.8 * s} -5.6 ${9.4 * s} -3.6 ${8.6 * s} -3 ${7 * s} -2.4 ${8 * s} -0.6 ${6.4 * s} 1.4 ${4.6 * s} 3.4Z`,
    ),
    fill: '#ffe7a8',
    stroke: '#5d2c12',
    width: 0.5,
  },
  {
    path: mirror(
      (s) =>
        `M${3.4 * s} 5.6C${6.6 * s} 6 ${9.2 * s} 3.8 ${10 * s} 0.6 ${8 * s} 2.4 ${6 * s} 3 ${3.4 * s} 5.6Z`,
    ),
    fill: '#e3a044',
    stroke: '#5d2c12',
    width: 0.5,
  },
];
const crown: Layer[] = [
  {
    path: 'M-4.6 -6.2 -5.6 -10.6 -2.6 -8.4 0 -11.6 2.6 -8.4 5.6 -10.6 4.6 -6.2C2 -7.2 -2 -7.2 -4.6 -6.2Z',
    fill: '#ffe9ad',
    stroke: '#6b3413',
    width: 0.6,
  },
  { path: 'M0 -9.9 1 -8.4 0 -6.9 -1 -8.4Z', fill: '#ff7a4d' },
];
const heart = (rim: string, field: string, gem: [string, string], r = 4.6): Layer[] => [
  { path: disc(r), fill: rim, stroke: '#3a1a12', width: 0.6 },
  { path: disc(n(r * 0.76)), fill: field },
  { path: `M0 ${-r * 0.68}L${n(r * 0.5)} 0 0 ${n(r * 0.68)}Z`, fill: gem[1] },
  { path: `M0 ${-r * 0.68}L${-n(r * 0.5)} 0 0 ${n(r * 0.68)}Z`, fill: gem[0] },
];

const designs: { name: string; color: string; layers: Layer[] }[] = [
  {
    name: 'Ember',
    color: '#f0a070',
    layers: [
      ...rays(8, 4.2, 8.2, 2.6, '#e39a68', '#8f4a2b'),
      ...heart('#c97a4a', '#371712', ['#ffb27d', '#c4532c']),
    ],
  },
  {
    name: 'Dawn',
    color: '#e3ecf5',
    layers: [
      ...rays(12, 4.2, 9.4, 2.8, '#f3f8fd', '#8496ab'),
      ...heart('#c6d3e0', '#16263b', ['#c8f3ff', '#4c9ed0'], 4.8),
    ],
  },
  {
    name: 'Zenith',
    color: '#ffd77f',
    layers: [
      ...rays(12, 4, 8.8, 2.8, '#ffe49a', '#b9772b'),
      ...wings,
      ...heart('#f0b95c', '#3b1a10', ['#fff0b8', '#ee9a34']),
    ],
  },
  {
    name: 'Corona',
    color: '#ffb35c',
    layers: [
      ...rays(16, 4, 9.6, 3, '#ffc873', '#c8501f'),
      ...wings,
      ...crown,
      ...heart('#ffcf74', '#4a1410', ['#ffd9a0', '#ff5f2e']),
    ],
  },
  {
    name: 'Eternal Sun',
    color: '#fff0b0',
    layers: [
      ...rays(8, 5, 12, 2.2, '#fff6cf', '#ffb648'),
      ...rays(24, 4, 9.4, 3, '#ffd889', '#e2602b'),
      ...wings,
      ...crown,
      ...heart('#fff1bd', '#3c1458', ['#ffffff', '#c88bff'], 5),
    ],
  },
];
/** Ranks above the last design keep it, and their number tells them apart. */
export const crest = (rank: number) => designs[Math.min(rank, designs.length) - 1];
export const crestCount = designs.length;

const numerals: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
/** Roman numeral of a rank. Long ones would not fit a label, so ranks from 40 use digits. */
export function numeral(rank: number) {
  if (rank >= 40) return String(rank);
  let text = '';
  for (const [value, letters] of numerals)
    while (rank >= value) {
      text += letters;
      rank -= value;
    }
  return text;
}
