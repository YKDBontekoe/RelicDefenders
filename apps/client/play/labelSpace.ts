import type { Enemy } from '../../../packages/sim/types';
import { clamp } from '../../../packages/sim/move';

type Area = { x: number; y: number; width: number; height: number };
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
export function miniLayout(
  width: number,
  height: number,
  size: number,
  scale: number,
  left: boolean,
  safe: number,
) {
  const wide = Math.min(width, safe);
  const radius = clamp(Math.min(height * 0.104, wide * 0.071) * scale, 64, 165);
  const margin = 25 + 10 * size;
  return { cx: width / 2 + (left ? -1 : 1) * (wide / 2 - radius - margin), cy: radius + margin, radius };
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
