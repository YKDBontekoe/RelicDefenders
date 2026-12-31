import type { Cell } from './land';

/** Spatial hash for sparse, unbounded fields. Call clear before repacking moving objects. */
export class FieldGrid<T> {
  private bins = new Map<number, Map<number, T[]>>();
  constructor(private readonly metres: number) {}
  clear() {
    this.bins.clear();
  }
  insert(value: T, at: Cell, halfWidth = 0, halfDepth = halfWidth) {
    const s = this.metres;
    for (let x = Math.floor((at.x - halfWidth) / s); x <= Math.floor((at.x + halfWidth) / s); x++) {
      let row = this.bins.get(x);
      if (!row) this.bins.set(x, (row = new Map()));
      for (let z = Math.floor((at.z - halfDepth) / s); z <= Math.floor((at.z + halfDepth) / s); z++) {
        const bin = row.get(z);
        if (bin) bin.push(value);
        else row.set(z, [value]);
      }
    }
  }
  /** Remove a static footprint from the same bins it was inserted into. */
  remove(value: T, at: Cell, halfWidth = 0, halfDepth = halfWidth) {
    const s = this.metres;
    for (let x = Math.floor((at.x - halfWidth) / s); x <= Math.floor((at.x + halfWidth) / s); x++) {
      const row = this.bins.get(x);
      if (!row) continue;
      for (let z = Math.floor((at.z - halfDepth) / s); z <= Math.floor((at.z + halfDepth) / s); z++) {
        const bin = row.get(z);
        if (!bin) continue;
        const index = bin.indexOf(value);
        if (index !== -1) bin.splice(index, 1);
        if (!bin.length) row.delete(z);
      }
      if (!row.size) this.bins.delete(x);
    }
  }
  at(x: number, z: number): readonly T[] {
    return this.bins.get(Math.floor(x / this.metres))?.get(Math.floor(z / this.metres)) ?? [];
  }
  /** Results include cell margins. Multi-bin callers must deduplicate or use unique(). */
  nearby(at: Cell, reach: number) {
    const out: T[] = [],
      s = this.metres;
    for (let x = Math.floor((at.x - reach) / s); x <= Math.floor((at.x + reach) / s); x++) {
      const row = this.bins.get(x);
      if (!row) continue;
      for (let z = Math.floor((at.z - reach) / s); z <= Math.floor((at.z + reach) / s); z++) {
        const bin = row.get(z);
        if (bin) for (const value of bin) out.push(value);
      }
    }
    return out;
  }
  unique(at: Cell, reach: number) {
    return [...new Set(this.nearby(at, reach))];
  }
}
