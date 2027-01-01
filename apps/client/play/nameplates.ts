import { drawCrest, drawEmblem, emblemKey, type Emblem } from './emblems';

type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface Plate {
  title: string;
  /** Short value on the title's row, such as a distance or a count. */
  aside?: string;
  /** Second row beneath the title. */
  line?: string;
  color: string;
  size: number;
  emblem?: Emblem;
  /** Leave a channel along the lower edge for a live health meter. */
  meter?: boolean;
  /** 0 plain, 1 tinted frame, 2 adds a glow. */
  rank?: number;
}
/** A finished label. Width and height exclude the soft shadow around it. */
export interface Sprite {
  image: ImageBitmap;
  width: number;
  height: number;
  pad: number;
  /** Meter channel relative to the center. */
  meter?: { x: number; y: number; width: number; height: number };
}

const cream = '#fff3d8';
const limit = 96;
const sprites = new Map<string, Sprite>();
let density = 1;
const clear = () => sprites.clear();
// Labels painted with a fallback face would otherwise stay that way.
document.fonts.addEventListener('loadingdone', clear);
const pen = document.createElement('canvas').getContext('2d')!;

export function setLabelDensity(scale: number) {
  if (scale === density) return;
  density = scale;
  clear();
}
/** Distance changes a label's size continuously. Half-pixel steps let
 * neighboring frames share one drawing. */
const step = (size: number) => Math.round(size * 2) / 2;

/** Labels are painted once and then copied. Shadows and gradients cost far
 * more than a copy, and most labels stay the same for many frames. */
function cached(key: string, paint: () => Sprite) {
  let sprite = sprites.get(key);
  if (sprite) sprites.delete(key);
  else {
    sprite = paint();
    if (sprites.size >= limit) sprites.delete(sprites.keys().next().value!);
  }
  sprites.set(key, sprite);
  return sprite;
}
function sheet(width: number, height: number, pad: number) {
  const board = new OffscreenCanvas(
    Math.ceil((width + pad * 2) * density),
    Math.ceil((height + pad * 2) * density),
  );
  const c = board.getContext('2d')!;
  c.scale(density, density);
  c.translate(pad, pad);
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  return { board, c };
}
export function stamp(c: Paint, sprite: Sprite, x: number, y: number) {
  const { image, width, height, pad } = sprite;
  // Copy on whole device pixels to keep the lettering crisp.
  const left = Math.round((x - width / 2 - pad) * density) / density;
  const top = Math.round((y - height / 2 - pad) * density) / density;
  c.drawImage(image, left, top, image.width / density, image.height / density);
}

/** A banner with pointed ends. A medallion covers the left end when present. */
function banner(c: Paint, x: number, y: number, w: number, h: number, flat: boolean) {
  const tip = h * 0.36;
  c.beginPath();
  if (flat) {
    c.moveTo(x, y);
    c.lineTo(x, y + h);
  } else {
    c.moveTo(x + tip, y);
    c.lineTo(x, y + h / 2);
    c.lineTo(x + tip, y + h);
  }
  c.lineTo(x + w - tip, y + h);
  c.lineTo(x + w, y + h / 2);
  c.lineTo(x + w - tip, y);
  c.closePath();
}
function brass(c: Paint, y: number, h: number) {
  const metal = c.createLinearGradient(0, y, 0, y + h);
  metal.addColorStop(0, '#fff2c6');
  metal.addColorStop(0.34, '#d9a760');
  metal.addColorStop(0.62, '#a8733a');
  metal.addColorStop(1, '#f3cd8c');
  return metal;
}
function gem(c: Paint, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r, y);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function medallion(c: Paint, r: number, y: number, emblem: Emblem, color: string, rank: number) {
  c.save();
  c.translate(r, y);
  const high = emblem.kind === 'highGate';
  const ring = (radius: number) => {
    c.beginPath();
    if (high) {
      // The same raised peak marks a high gate on the compass and in Scout.
      c.arc(0, 0, radius, -0.24 * Math.PI, 1.24 * Math.PI);
      c.lineTo(0, -radius * 1.42);
      c.closePath();
    } else c.arc(0, 0, radius, 0, 2 * Math.PI);
  };
  c.save();
  c.shadowColor = rank > 1 ? color : '#02060fe0';
  c.shadowBlur = (rank > 1 ? 7 : 4) * density;
  ring(r);
  c.fillStyle = brass(c, -r, r * 2);
  c.fill();
  c.restore();
  ring(r * 0.88);
  c.fillStyle = '#2d1a12';
  c.fill();
  ring(r * 0.8);
  const enamel = c.createRadialGradient(0, -r * 0.35, r * 0.1, 0, 0, r);
  const garnet = high || emblem.kind === 'gate';
  enamel.addColorStop(0, garnet ? '#7b2b2f' : '#2c4a69');
  enamel.addColorStop(1, garnet ? '#2a0d18' : '#0a1526');
  c.fillStyle = enamel;
  c.fill();
  drawEmblem(c, emblem, r * 0.8, color, clear);
  c.restore();
}

function lettering(c: Paint, str: string, x: number, y: number, color: string, blur = 2.5) {
  c.shadowColor = '#02060f';
  c.shadowBlur = blur * density;
  c.shadowOffsetY = density * 0.75;
  c.fillStyle = color;
  c.fillText(str, x, y);
  c.shadowColor = 'transparent';
  c.shadowOffsetY = 0;
}

/** An engraved plaque in the style of the game's menus, for places and items. */
export function nameplate(plate: Plate): Sprite {
  const size = step(plate.size);
  const { title, aside = '', line = '', color, emblem, meter = false, rank = 0 } = plate;
  const key = [title, aside, line, color, size, emblem ? emblemKey(emblem) : '', meter, rank].join('|');
  return cached(key, () => {
    const serif = '650 ' + size * 1.2 + 'px "EB Garamond", Georgia, serif';
    const plain = '650 ' + Math.max(10.5, size * 0.84) + 'px Manrope, sans-serif';
    const measure = (font: string, str: string) => {
      pen.font = font;
      return str ? pen.measureText(str).width : 0;
    };
    const titleWidth = measure(serif, title),
      asideWidth = measure(plain, aside),
      lineWidth = measure(plain, line);
    const gap = title && aside ? size * 0.95 : 0;
    const row = titleWidth + gap + asideWidth;
    const text = Math.max(row, lineWidth);
    const body = size * (line ? 2.75 : meter ? 2.2 : 1.72);
    // The setting stands proud of the banner so it reads first at a distance.
    const proud = emblem?.kind === 'resident' ? 0.5 : 0.24;
    const r = emblem ? Math.max(body * 0.5 + size * proud, size * 1.12) : 0;
    const height = Math.max(body, r * 2);
    const top = (height - body) / 2,
      mid = height / 2;
    const start = emblem ? r * 2 + size * 0.4 : size * 0.95;
    const width = text ? start + text + size * 0.95 : r * 2;
    const pad = 9;
    const { board, c } = sheet(width, height, pad);
    if (text) {
      const left = emblem ? r : 0;
      const wide = width - left;
      c.save();
      c.shadowColor = rank > 1 ? color + 'a0' : '#02060fc8';
      c.shadowBlur = 7 * density;
      banner(c, left, top, wide, body, !!emblem);
      const field = c.createLinearGradient(0, top, 0, top + body);
      field.addColorStop(0, '#1b2f4bf0');
      field.addColorStop(0.5, '#0d1a2ef2');
      field.addColorStop(1, '#070f1df5');
      c.fillStyle = field;
      c.fill();
      c.restore();
      if (rank) {
        const tint = c.createLinearGradient(left, 0, width, 0);
        tint.addColorStop(0, color + '58');
        tint.addColorStop(0.75, color + '08');
        c.fillStyle = tint;
        c.fill();
      }
      c.lineWidth = 1.3;
      c.strokeStyle = brass(c, top, body);
      c.stroke();
      banner(c, left, top + 2.6, wide - 4.4, body - 5.2, !!emblem);
      c.lineWidth = 0.7;
      c.strokeStyle = color + '70';
      c.stroke();
      gem(c, width, mid, size * 0.2, '#ffe6ab');
      if (!emblem) gem(c, 0, mid, size * 0.2, '#ffe6ab');
      const y = line ? mid - size * 0.5 : meter ? mid - size * 0.25 : mid + size * 0.03;
      const x = start + (text - row) / 2;
      c.textAlign = 'left';
      c.font = serif;
      if (title) lettering(c, title, x, y, color);
      if (gap) gem(c, x + titleWidth + gap / 2, y + size * 0.05, size * 0.14, '#e5bf84');
      c.font = plain;
      if (aside) lettering(c, aside, x + titleWidth + gap, y, cream);
      if (line) lettering(c, line, start + (text - lineWidth) / 2, mid + size * 0.63, '#dfe5ec');
    }
    if (emblem) medallion(c, r, mid, emblem, color, rank);
    const channel = text &&
      meter && {
        x: start + text / 2 - width / 2,
        y: body / 2 - size * 0.56,
        width: text + size * 0.2,
        height: Math.max(3, size * 0.3),
      };
    // A fixed bitmap avoids taking a fresh snapshot of the canvas on every copy.
    return { image: board.transferToImageBitmap(), width, height, pad, meter: channel || undefined };
  });
}

/** Fighters keep open lettering so a fight is never covered in panels. A prestiged hero's crest
 * stands before the name. */
export function caption(str: string, color: string, size: number, serif = false, prestige = 0): Sprite {
  size = step(size);
  return cached(['name', str, color, size, serif, prestige].join('|'), () => {
    const font = serif
      ? '700 ' + size * 1.22 + 'px "EB Garamond", Georgia, serif'
      : '700 ' + Math.max(11, size * 0.87) + 'px Manrope, sans-serif';
    pen.font = font;
    const mark = prestige ? size * 1.62 : 0,
      inset = mark && mark + size * 0.24;
    const width = inset + pen.measureText(str).width,
      height = Math.max(size * 1.1, mark),
      pad = 7;
    const { board, c } = sheet(width, height, pad);
    c.font = font;
    c.lineWidth = 2.4;
    c.strokeStyle = '#050916c8';
    c.shadowColor = '#02060f';
    c.shadowBlur = 4 * density;
    c.strokeText(str, inset, height / 2);
    c.shadowBlur = 0;
    // Light the upper half of each letter, like the engraved menu headings.
    const top = (height - size * 1.1) / 2;
    const light = c.createLinearGradient(0, top, 0, height - top);
    light.addColorStop(0.2, '#ffffff');
    light.addColorStop(0.62, color);
    c.fillStyle = light;
    c.fillText(str, inset, height / 2);
    if (prestige) {
      c.shadowBlur = 3 * density;
      c.translate(mark / 2, height / 2);
      drawCrest(c, prestige, mark / 2);
    }
    return { image: board.transferToImageBitmap(), width, height, pad };
  });
}

function sliver(c: Paint, x: number, y: number, w: number, h: number) {
  const tip = Math.min(h * 0.6, w / 2);
  c.beginPath();
  c.moveTo(x, y + h / 2);
  c.lineTo(x + tip, y);
  c.lineTo(x + w - tip, y);
  c.lineTo(x + w, y + h / 2);
  c.lineTo(x + w - tip, y + h);
  c.lineTo(x + tip, y + h);
  c.closePath();
}
/** A tapered health bar centered on x, with y at its top edge. */
export function gauge(
  c: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
  frame = '#e3bd80c8',
) {
  const left = x - w / 2,
    filled = Math.max(0, Math.min(1, ratio)) * w;
  sliver(c, left - 2, y - 1.5, w + 4, h + 3);
  c.fillStyle = '#060c18ea';
  c.fill();
  c.lineWidth = 0.9;
  c.strokeStyle = frame;
  c.stroke();
  if (filled < 0.5) return;
  sliver(c, left, y, filled, h);
  c.fillStyle = color;
  c.fill();
  c.fillStyle = '#ffffff4a';
  c.fillRect(left + h * 0.6, y, Math.max(0, filled - h * 1.2), h * 0.36);
}
