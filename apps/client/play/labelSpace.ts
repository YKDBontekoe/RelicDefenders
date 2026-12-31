import { RegionId } from '../../../packages/content/ids';
import { castle } from '../../../packages/content/castle';
import { indoorSites } from '../../../packages/content/indoor';
import type { Layout } from '../../../packages/content/layout';
import type { Enemy } from '../../../packages/sim/types';
import { clamp } from '../../../packages/sim/move';

type Area = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };
type FloatHit = { x: number; y: number; amount: number; crit: boolean; color: string; age: number };

/** All coordinates are CSS pixels. An anchor can rise only a small distance
 * before it loses its association with the object beneath it. */
export class LabelSpace {
  private readonly busy: Area[] = [];
  private width = 0;
  private height = 0;
  reset(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.busy.length = 0;
  }
  reserve(x: number, y: number, width: number, height: number) {
    this.busy.push({ x, y, width, height });
  }
  /** Keep a gate name clear of the largest spawn marker. Put it behind
   * the incoming column when possible, staying between the touch toolbars. */
  gate(
    x: number,
    y: number,
    w: number,
    h: number,
    northbound: boolean,
    frame?: { y: number; height: number },
  ) {
    const top = frame?.y ?? 0;
    const bottom = top + (frame?.height ?? this.height);
    const offset = (northbound ? 1 : -1) * (h / 2 + 11);
    for (const pos of [y + offset, y - offset]) {
      if (pos - h / 2 < top || pos + h / 2 > bottom) continue;
      const free = this.place(x, pos, w, h);
      if (free != null) return free;
    }
    return this.place(x, y, w, h, clamp(y - top - h / 2, 0, 4 * h));
  }
  /** The hero often spawns just above a Heartstone on the tactical map.
   * Keep the health meter near its core when that blocks the upper label. */
  objective(
    x: number,
    y: number,
    unit: number,
    map: boolean,
    { width, height }: Size = { width: 84 * unit, height: Math.max(24, 27 * unit) },
  ) {
    // The core is tall on a phone and can sit just under the wave panel. Slide
    // the name down over the crystal there instead of losing it.
    if (!map)
      return (
        this.place(x, y - 6, width, height, 30 * unit) ??
        this.place(x, y + height * 0.5, width, height) ??
        this.place(x, y + height * 1.1, width, height)
      );
    return (
      this.place(x, y - 6, width, height) ??
      this.place(x, y + 6, width, height) ??
      this.place(x, y - 6, width, height, 30 * unit) ??
      this.place(x, y + height + 2, width, height)
    );
  }
  /** A high-tier roll can still show its rarity glyph in the gap between a
   * hero and a nearby beam. Never cover the crosshair or the pickup marker. */
  loot(x: number, y: number, unit: number, full: Size, mark?: Size) {
    // Hang both forms from the same lower edge, just above the piece.
    const rise = (size: Size) => y - size.height / 2 + 8 * unit;
    const wide = this.place(x, rise(full), full.width, full.height, 18 * unit);
    if (wide !== undefined) return { y: wide, compact: false };
    if (!mark) return;
    const small =
      this.place(x, rise(mark), mark.width, mark.height, 18 * unit) ??
      this.place(x, y + 4 * unit, mark.width, mark.height);
    if (small !== undefined) return { y: small, compact: true };
  }
  place(x: number, y: number, width: number, height: number, lift = 0) {
    if (
      x - width / 2 < 3 ||
      x + width / 2 > this.width - 3 ||
      y - height / 2 < 3 ||
      y + height / 2 > this.height - 3
    )
      return undefined;
    let v = y;
    for (let n = 0; n < 6; n++) {
      let next = v;
      for (const box of this.busy) {
        if (Math.abs(x - box.x) >= (width + box.width) * 0.5 + 3) continue;
        const dy = (height + box.height) * 0.5 + 3;
        if (Math.abs(v - box.y) < dy - 0.01) next = Math.min(next, box.y - dy);
      }
      if (next === v) {
        this.reserve(x, v, width, height);
        return v;
      }
      if (next < height / 2 + 3 || y - next > lift) return undefined;
      v = next;
    }
  }
}
/** Match the numbered Scout pins when wide names would share the
 * same row. The largest label is a high gate, about eight em wide. */
export function gateBadgeDiameter(pins: { x: number; y: number }[], size: number) {
  let gap = Infinity;
  for (let i = 1; i < pins.length; i++) {
    for (let j = 0; j < i; j++) {
      const dx = Math.abs(pins[i].x - pins[j].x);
      const dy = Math.abs(pins[i].y - pins[j].y);
      if (dx < size * 8.3 + 3 && dy < size * 4 + 11) gap = Math.min(gap, Math.max(dx, dy));
    }
  }
  return gap === Infinity ? 0 : clamp(Math.min(size * 1.8, gap - 3), 21, 30);
}

/** The desktop docks are symmetric. Reserve enough room on each side
 * for a raised gate's name as the HUD scale and font size change. */
export function desktopMapFrame(width: number, height: number, gap: number, hud: number, top = 0) {
  if (gap <= 0) return;
  const unit = clamp(height / 880, 0.81, 1.5) * hud;
  const labelPadding = Math.min(gap * 0.2, Math.max(54, 60 * unit));
  return { x: (width - gap) / 2, y: top, width: gap, height: height - top * 2, labelPadding };
}

export function miniLayout(
  width: number,
  height: number,
  size: number,
  scale: number,
  left: boolean,
  safe: number,
  top = 0,
) {
  const wide = Math.min(width, safe);
  const inner = height - top * 2;
  const margin = clamp(inner * 0.027, 16, 46) + 10 * size;
  // Leave the bottom rim and the north marker clear of the equipment card.
  const limit = Math.max(48, (inner * 0.3 - margin - 10 * size) / 2);
  const radius = clamp(Math.min(inner * 0.104, wide * 0.071) * scale, 48, Math.min(196, limit));
  return {
    cx: width / 2 + (left ? -1 : 1) * (wide / 2 - radius - margin),
    cy: top + radius + margin,
    radius,
  };
}
/** Keep the compass scale stable as it rotates. The hall extends north of
 * the courtyard. In an enclosed room, allow for the diagonal of the floor. */
export function radarFrame(
  radius: number,
  map: number,
  field: Pick<Layout, 'bounds' | 'indoor'>,
  unit: number,
) {
  const centerZ = map === RegionId.Headquarters ? (castle.north - castle.court) / 2 : 0;
  let extent = (field.bounds - centerZ) * 1.28;
  if (field.indoor) {
    const { halfWidth, halfDepth } = indoorSites[map];
    extent = Math.max(extent, Math.hypot(halfWidth, halfDepth) * 1.02);
  }
  const mark = Math.min(unit, radius / 49, 1.5);
  return {
    centerZ,
    scale: radius / extent,
    crownZ: (castle.hall + castle.foot) / 2,
    icon: clamp(radius / 66, 0.74, 1.8),
    mark,
    north: radius + 3.5,
    badge: Math.max(7, 7.1 * mark),
  };
}
/** Keep the open horizon clear while retaining distant warnings and a deliberately locked target. */
export function targetLabel(
  e: Enemy,
  focused: boolean,
  near: boolean,
  depth: number,
  open: boolean,
  visible?: (foe: Enemy) => boolean,
) {
  if (focused || e.tell > 0) return true;
  if (open && depth > (e.boss >= 0 ? 55 : e.elite ? 35 : 26)) return false;
  const show = near || e.boss >= 0 || e.elite || e.hp < e.maxHp || depth <= 20;
  return show && (!open || !visible || visible(e));
}

export function attentionOrder(e: Enemy, locked: number | undefined, centre: number, depth: number) {
  const urgency = e.id === locked ? 0 : e.tell > 0 ? 1 : e.boss >= 0 ? 2 : e.elite ? 3 : 4;
  return urgency * 10000 + Math.min(7000, centre) + Math.min(120, depth) * 1.8;
}
/** Small volleys landing together get one number. Do not mix elements,
 * ordinary and critical hits or different parts of a long damage sequence. */
export function combineHit(hits: FloatHit[], hit: FloatHit, unit: number) {
  const area = hits.find(
    (v) =>
      Math.abs(v.age - hit.age) < 0.25 &&
      v.color === hit.color &&
      v.crit === hit.crit &&
      Math.abs(v.x - hit.x) < 29 * unit &&
      Math.abs(v.y - hit.y) < 18 * unit,
  );
  if (area) {
    area.amount += hit.amount;
    return;
  }
  if (hits.length < 16) hits.push(hit);
}
export type { FloatHit };
