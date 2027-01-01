import { FacilityId } from '../../../packages/content/facilities';
import { crest, type Layer } from './crests';

/** The eight catalog rarity glyphs on a 16-unit grid. Menus and field labels
 * share them so neither relies on a device's symbol fonts. */
export const rarityShapes = [
  'M8 1 14 8 8 15 2 8Z M8 4 4.5 8 8 12 11.5 8Z',
  'M8 0 15 8 8 16 1 8Z M8 3 3.5 8 8 13 12.5 8Z M8 5 10 8 8 11 6 8Z',
  'M8 0 10 6 16 8 10 10 8 16 6 10 0 8 6 6Z',
  'M8 0 10.5 5.5 16 8 10.5 10.5 8 16 5.5 10.5 0 8 5.5 5.5Z M8 4 7 7 4 8 7 9 8 12 9 9 12 8 9 7Z',
  'M8 0 10 5 15 4 12 8 15 12 10 11 8 16 6 11 1 12 4 8 1 4 6 5Z',
  'M8 0 10 4 14 2 12 6 16 8 12 10 14 14 10 12 8 16 6 12 2 14 4 10 0 8 4 6 2 2 6 4Z M8 5 5 8 8 11 11 8Z',
  'M8 0 11 3.5 8 7 5 3.5Z M3.5 4.5 7 8 3.5 11.5 0 8Z M12.5 4.5 16 8 12.5 11.5 9 8Z M8 9 11 12.5 8 16 5 12.5Z',
  'M8 0 10 5 16 8 10 11 8 16 6 11 0 8 6 5Z M8 5 6 8 8 11 10 8Z M1 1 5 3 3 5Z M15 1 13 5 11 3Z M1 15 3 11 5 13Z M15 15 11 13 13 11Z',
];

export type Emblem =
  | { kind: 'heartstone' | 'gate' | 'highGate' | 'switch' | 'castle' | 'treasure' }
  | { kind: 'rarity'; tier: number }
  | { kind: 'resident'; id: number };
export const emblemKey = (e: Emblem) =>
  e.kind + (e.kind === 'rarity' ? e.tier : e.kind === 'resident' ? e.id : '');

type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
// Drawn in a box from -10 to 10. The Heartstone repeats the cut gem and gold
// setting of the crest on the title screen. Gates repeat the vortex inside the arch.
const drawings: Record<Exclude<Emblem['kind'], 'rarity' | 'resident'>, Layer[]> = {
  heartstone: [
    {
      path: 'M0-10.6 6.6-2.3 4.9 4.2 0 11 -4.9 4.2-6.6-2.3Z',
      fill: '#ffd98c',
      stroke: '#542f25',
      width: 0.8,
    },
    { path: 'M0-8.2 4.9-1.8 0 8.6-4.9-1.8Z', fill: '#1fb9cc' },
    { path: 'M0-8.2-1.6-1.8 0 8.6-4.9-1.8Z', fill: '#8dfff5' },
    { path: 'M0-8.2 1.6-1.8 0 8.6 4.9-1.8Z', fill: '#12718f' },
    { path: 'M-4.9-1.8H4.9L0-8.2 1.6-1.8 0-3.5-1.6-1.8 0-8.2Z', fill: '#effffb' },
  ],
  gate: [
    {
      path: 'M-7.4 0A7.4 7.4 0 1 0 7.4 0 7.4 7.4 0 1 0-7.4 0Z',
      fill: '#c33f2c',
      stroke: '#ffb179',
      width: 1.3,
    },
    {
      path: 'M0 0C1-4 5-5 6.4-2M0 0C4 1 5 5 2 6.4M0 0C-1 4-5 5-6.4 2M0 0C-4-1-5-5-2-6.4',
      stroke: '#ffd9a0',
      width: 1.7,
    },
    { path: 'M-1.9 0A1.9 1.9 0 1 0 1.9 0 1.9 1.9 0 1 0-1.9 0Z', fill: '#2b0b1c' },
  ],
  highGate: [],
  switch: [
    { path: 'M-7 8V5.4L-4.6 3H4.6L7 5.4V8Z', fill: '#c58c45', stroke: '#ffe6ab', width: 1 },
    { path: 'M0 3 4.6-5.4', stroke: '#fff0c8', width: 2.4 },
    { path: 'M2.2-6.6A3 3 0 1 0 8.2-6.6 3 3 0 1 0 2.2-6.6Z', fill: '#ff9b5c', stroke: '#ffe6ab', width: 1 },
    { path: 'M-7.6-1.4A8 8 0 0 1-3-7.4M-3-7.4-6.2-7.4M-3-7.4-3.4-4.3', stroke: '#ffd483', width: 1.3 },
  ],
  castle: [
    { path: 'M-8.4-4-3.4-.4 0-7 3.4-.4 8.4-4 6.4 5.4H-6.4Z', fill: '#ffd98c', stroke: '#7d4b1f', width: 0.8 },
    { path: 'M-6.4 3.2H6.4V5.4H-6.4Z', fill: '#b15b2c' },
    { path: 'M0-1.9 1.6.6 0 2.8-1.6.6Z', fill: '#69fff5' },
  ],
  treasure: [
    { path: 'M-8 -1C-8-8 8-8 8-1V7H-8Z', fill: '#9a5529', stroke: '#ffdc93', width: 1.3 },
    { path: 'M-8 -.6H8M-4.4-5.6V7M4.4-5.6V7', stroke: '#ffdc93', width: 1.3 },
    { path: 'M0-3.4 2.6-.4 0 3.2-2.6-.4Z', fill: '#fff3c8', stroke: '#7a3d18', width: 0.7 },
  ],
};
drawings.highGate = drawings.gate;

const paths = new Map<string, Path2D>();
function shape(d: string) {
  let path = paths.get(d);
  if (!path) paths.set(d, (path = new Path2D(d)));
  return path;
}

type Portrait = { src: string; badge?: string; left: number; top: number; side: number };
/** Portraits outside the original four-by-three sheet. The directory uses
 * the whole image and overhead badges crop around the face. */
export const residentPortraits: ReadonlyMap<number, Portrait> = new Map<number, Portrait>([
  [
    FacilityId.CursedMerchant,
    { src: '/art/vesper.webp', badge: '/art/vesper-badge.webp', left: 0.18, top: 0, side: 0.8 },
  ],
  [FacilityId.Outskirts, { src: '/art/rowan.webp', left: 0.19, top: 0, side: 0.66 }],
]);
const portraits = new Map<string, HTMLImageElement>();
const loaded = (art: HTMLImageElement) => art.complete && art.naturalWidth > 0;
function portrait(src: string, ready: () => void) {
  let art = portraits.get(src);
  if (!art) {
    art = new Image();
    art.onload = ready;
    art.src = src;
    portraits.set(src, art);
  }
  return art;
}

function badge(c: Paint, id: number, radius: number, ready: () => void) {
  const single = residentPortraits.get(id);
  const art = portrait(single?.badge ?? single?.src ?? '/art/residents.webp', ready);
  if (!loaded(art)) return;
  c.beginPath();
  c.arc(0, 0, radius, 0, 2 * Math.PI);
  c.clip();
  c.imageSmoothingQuality = 'high';
  const cell = single ? art.naturalWidth : art.naturalWidth / 4;
  const side = cell * (single?.side ?? 0.78);
  const x = cell * (single?.left ?? (id % 4) + 0.17);
  const y = cell * (single?.top ?? Math.floor(id / 4) + 0.01);
  c.drawImage(art, x, y, side, side, -radius, -radius, radius * 2, radius * 2);
}

function layers(c: Paint, drawing: Layer[]) {
  c.lineCap = c.lineJoin = 'round';
  for (const { path, fill, stroke, width } of drawing) {
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width ?? 1;
      c.stroke(shape(path));
    }
    if (fill) {
      c.fillStyle = fill;
      c.fill(shape(path));
    }
  }
}
/** Paint a prestige crest centered on the origin. */
export function drawCrest(c: Paint, rank: number, radius: number) {
  c.save();
  c.scale(radius / 11, radius / 11);
  layers(c, crest(rank).layers);
  c.restore();
}

/** Paint inside a round setting centered on the origin. `ready` runs once if
 * the portrait sheet arrives later, so a cached label can be drawn again. */
export function drawEmblem(c: Paint, emblem: Emblem, radius: number, color: string, ready: () => void) {
  c.save();
  if (emblem.kind === 'resident') {
    badge(c, emblem.id, radius, ready);
  } else if (emblem.kind === 'rarity') {
    const k = (radius * 1.42) / 16;
    c.scale(k, k);
    c.translate(-8, -8);
    c.shadowColor = color;
    c.shadowBlur = radius * 0.7;
    c.fillStyle = color;
    c.fill(shape(rarityShapes[emblem.tier]), 'evenodd');
  } else {
    const k = (radius * (emblem.kind === 'heartstone' ? 1.12 : 0.87)) / 10;
    c.scale(k, k);
    layers(c, drawings[emblem.kind]);
  }
  c.restore();
}
