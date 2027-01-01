import { inField } from '../../../../packages/content/footprint';
import { beneath, floorAt, groundAt, type Layout, type Point } from '../../../../packages/content/layout';
import { hypot } from '../core/sculpt';

export interface Spot {
  x: number;
  z: number;
}
const cell = 1.25;
/** Animals keep this far from a wall, and off a step they could not climb. */
const shoulder = 0.5,
  step = 0.7;
/** Gates are where the enemies come from, so nothing hides there. */
const gateRoom = 13;
/** Long enough to cross a district. It bounds the search on the largest maps. */
const longest = 64;

/** Where an animal can stand, and the quiet edges of the field it can slip away to. Built once for
 * each layout from the shared solids. Nothing here touches collision or enemy routes. */
export class WildGround {
  private readonly size: number;
  private readonly height: Float32Array;
  /** 0 closed, 1 open, 2 connected to the enemy roads, 3 also a way off the field. */
  private readonly kind: Uint8Array;
  constructor(private readonly scene: Layout) {
    const n = (this.size = Math.ceil((scene.bounds * 2) / cell));
    this.height = new Float32Array(n * n);
    this.kind = new Uint8Array(n * n);
    this.raise();
    this.close();
    this.connect();
  }
  private middle(i: number) {
    return (i + 0.5) * cell - this.scene.bounds;
  }
  private index(x: number, z: number) {
    const i = Math.floor((x + this.scene.bounds) / cell),
      j = Math.floor((z + this.scene.bounds) / cell);
    return i >= 0 && j >= 0 && i < this.size && j < this.size ? i * this.size + j : -1;
  }
  private spot(k: number): Spot {
    return { x: this.middle(Math.floor(k / this.size)), z: this.middle(k % this.size) };
  }
  private cover(
    q: { x: number; z: number; w: number; d: number },
    margin: number,
    visit: (k: number, x: number, z: number) => void,
  ) {
    const at = (v: number) => Math.floor((v + this.scene.bounds) / cell);
    const last = this.size - 1;
    for (
      let i = Math.max(0, at(q.x - q.w / 2 - margin));
      i <= Math.min(last, at(q.x + q.w / 2 + margin));
      i++
    )
      for (
        let j = Math.max(0, at(q.z - q.d / 2 - margin));
        j <= Math.min(last, at(q.z + q.d / 2 + margin));
        j++
      ) {
        const x = this.middle(i),
          z = this.middle(j);
        if (beneath(q, x, z, margin)) visit(i * this.size + j, x, z);
      }
  }
  private raise() {
    for (const s of this.scene.solids)
      this.cover(s, 0, (k, x, z) => (this.height[k] = Math.max(this.height[k], floorAt(s, x, z))));
  }
  private close() {
    const { scene, kind, height } = this;
    for (let k = 0; k < kind.length; k++) {
      const { x, z } = this.spot(k);
      kind[k] = Number(inField(scene, x, z, shoulder));
    }
    for (const s of scene.solids)
      this.cover(s, shoulder, (k, x, z) => {
        if (floorAt(s, x, z) > height[k] + step) kind[k] = 0;
      });
    for (const w of scene.water)
      this.cover(w, shoulder, (k) => {
        if (height[k] < w.y + 0.05) kind[k] = 0;
      });
  }
  private *neighbours(k: number) {
    const i = Math.floor(k / this.size),
      j = k % this.size;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        if (!(a || b) || i + a < 0 || j + b < 0 || i + a >= this.size || j + b >= this.size) continue;
        const next = k + a * this.size + b;
        if (!this.kind[next] || Math.abs(this.height[next] - this.height[k]) > step) continue;
        // A diagonal must not cut the corner of a wall.
        if (a && b && !(this.kind[k + a * this.size] && this.kind[k + b])) continue;
        yield next;
      }
  }
  private connect() {
    const { scene, kind } = this;
    const queue: number[] = [];
    const visit = (k: number) => {
      if (k < 0 || kind[k] !== 1) return;
      kind[k] = 2;
      queue.push(k);
    };
    for (const lane of scene.lanes) for (const p of lane) visit(this.index(p.x, p.z));
    for (let i = 0; i < queue.length; i++) for (const k of this.neighbours(queue[i])) visit(k);
    for (const k of queue) {
      const { x, z } = this.spot(k);
      if (scene.lanes.some(([gate]) => hypot(gate.x - x, gate.z - z) < gateRoom)) continue;
      if (!inField(scene, x, z, cell + shoulder)) kind[k] = 3;
    }
  }
  /** The top of whatever stands here, which is what a bird has to clear. */
  top(x: number, z: number) {
    const k = this.index(x, z);
    return k < 0 ? 0 : this.height[k];
  }
  /** Birds can use a roof. Animals on foot need ground that joins the roads. */
  open(x: number, z: number, walking: boolean) {
    const k = this.index(x, z);
    if (k < 0 || this.kind[k] < (walking ? 2 : 1)) return false;
    // The cell is open at its middle. Near its rim a wall can still be in the way.
    const y = this.height[k];
    return (
      inField(this.scene, x, z, 0.35) &&
      !this.scene.solids.some((s) => beneath(s, x, z, 0.35) && floorAt(s, x, z) > y + step) &&
      Math.abs(groundAt(this.scene, x, z) - y) < step
    );
  }
  /** The best way off the field from here, led away from a threat. Empty when there is none. */
  escape(from: Spot, threat?: Point): Spot[] {
    const start = this.index(from.x, from.z);
    if (start < 0 || this.kind[start] < 2) return [];
    const shy = threat ? Math.min(7, 0.8 * hypot(from.x - threat.x, from.z - threat.z)) : 0;
    const parents = new Map<number, number>([[start, -1]]);
    const queue = [start];
    const depth = [0];
    let best = -1,
      score = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i],
        far = depth[i];
      const { x, z } = this.spot(k);
      const clear = threat ? hypot(x - threat.x, z - threat.z) : 0;
      if (this.kind[k] === 3 && far * cell > 12) {
        const cost = far * cell - clear;
        if (cost < score) {
          score = cost;
          best = k;
        }
      }
      if (far * cell >= longest) continue;
      for (const next of this.neighbours(k)) {
        if (parents.has(next)) continue;
        if (threat) {
          const p = this.spot(next);
          if (hypot(p.x - threat.x, p.z - threat.z) < shy) continue;
        }
        parents.set(next, k);
        queue.push(next);
        depth.push(far + 1);
      }
    }
    const path: Spot[] = [];
    for (let k = best; k >= 0; k = parents.get(k)!) path.push(this.spot(k));
    return path.reverse();
  }
}

/** Round off the corners of a grid route. The ends stay put. */
export function soften(path: Spot[], passes = 3): Spot[] {
  let points = path;
  for (let n = 0; n < passes; n++)
    points = points.map((p, i) => {
      const a = points[i - 1],
        b = points[i + 1];
      return a && b ? { x: (a.x + 2 * p.x + b.x) / 4, z: (a.z + 2 * p.z + b.z) / 4 } : p;
    });
  return points;
}
