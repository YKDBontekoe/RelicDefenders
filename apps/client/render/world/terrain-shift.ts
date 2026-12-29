import { RegionId } from '../../../../packages/content/ids';
import { floorAt, groundAt, type Layout, type Solid } from '../../../../packages/content/layout';
import type { Snapshot } from '../../../../packages/sim/types';
import type { Stage } from '../core/pipeline';
import { band, line, mote } from './ambient';
import { type V, T, O, Mat, clamp, sin, cos, TAU, random, min, max } from '../core/sculpt';

type Phase = Pick<Snapshot, 'map' | 'state' | 'tick'>;
type Displacement = { prior?: Solid; current?: Solid };
const matches = (a: Solid, b: Solid) =>
  a.kind === b.kind && a.x === b.x && a.z === b.z && a.w === b.w && a.d === b.d && a.y === b.y;

/** Compare actual surfaces only on a switch. A paired lift has a continuously
 * varying motor position and never needs an instantaneous fracture effect. */
export function displacements(before: Layout, after: Layout) {
  const events: Displacement[] = [];
  for (const prior of before.solids) {
    if (prior.kind === 'lift') continue;
    const current = after.solids.find((q) => matches(prior, q));
    if (
      !current ||
      prior.h !== current.h ||
      prior.grade?.low !== current.grade?.low ||
      prior.grade?.high !== current.grade?.high
    )
      events.push({ prior, current });
  }
  for (const current of after.solids) {
    if (current.kind !== 'lift' && !before.solids.some((q) => matches(current, q))) events.push({ current });
  }
  return events;
}

/** Motion here belongs to the hoist and to debris, never the walkable
 * mesh. Hit testing, feet and route arrows always see the confirmed floor. */
export class TerrainShift {
  private area?: Layout;
  private map = -1;
  private state = 0;
  private tick = -1;
  private age = 1;
  private pieces: Displacement[] = [];
  private changed = 0;

  sample(s: Phase, area: Layout, dt: number, still: boolean) {
    if (!this.area || still || s.map !== this.map || s.tick < this.tick || s.tick - this.tick > 15) {
      this.age = 1;
      this.pieces = [];
      this.changed = 0;
    } else if (s.state !== this.state) {
      this.age = 0;
      this.pieces = displacements(this.area, area);
      this.changed = s.state ^ this.state;
    } else if (this.age < 1) this.age = min(1, this.age + dt);
    this.area = area;
    this.map = s.map;
    this.state = s.state;
    this.tick = s.tick;
    const u = clamp(this.age / 0.62);
    // The pawl releases, the gate falls and the chain pulls taut.
    const travel = u * u * (3 - 2 * u);
    return s.state & 1 ? travel : 1 - travel;
  }

  draw(stage: Stage, low: boolean) {
    const scene = this.area;
    if (this.age >= 1 || !scene) return;
    const map = this.map,
      t = this.age;
    const ice = map === RegionId.FrostveilPass,
      wood = map === RegionId.VerdantRuins || map === RegionId.GalehookIsles;
    const color = ice ? 0x92e8ff : wood ? 0xb5e072 : map === RegionId.RiftNexus ? 0xd781ff : 0xffb451;
    // Automatic reversals affect the same parts as a pull at the console.
    for (const [i, p] of scene.switches.entries())
      if (this.changed & (1 << i)) {
        band(stage, [p.x, p.y + 0.063, p.z], 0.42 + 1.37 * t, color, 0.65 * (1 - t), true, true);
      }
    // Share a particle budget across the affected surfaces. A storm can
    // reverse both windbreaks, their approaches and their spans together.
    const n = min(low ? 6 : 14, Math.floor((low ? 32 : 78) / max(1, this.pieces.length)));
    for (const { prior, current } of this.pieces) {
      const rock = current ?? prior!;
      const rng = random(Math.round(849 * rock.x + 201 * rock.z));
      for (let j = 0; j < n; j++) {
        const a = (TAU * (j + 0.37 * rng())) / n;
        const x = rock.x + 0.446 * rock.w * sin(a);
        const z = rock.z + 0.446 * rock.d * cos(a);
        const y = current ? floorAt(current, x, z) : groundAt(scene, x, z, rock.y + rock.h);
        const from = prior ? floorAt(prior, x, z) : rock.y;
        const u = clamp((t - rng() * 0.112) * (1.13 + rng() * 0.51));
        const trail = sin(u * Math.PI);
        // Consume a fixed number of samples even outside this chip's
        // lifetime. Other chips must not change size or position as it fades.
        const speed = 1.77 + rng() * 2.68;
        const size = 0.034 + rng() * 0.122;
        if (u <= 0 || u >= 1) continue;
        const vx = sin(a) * 0.419,
          vz = cos(a) * 0.419;
        const h = max(0, from - y) * (1 - u * u) + u * (1 - u) * speed;
        const p: V = [x + vx * u, y + h, z + vz * u];
        const radius = size * trail;
        if (low || j % 3 === 1) mote(stage, p, radius, color, 0.65 * trail, 1.49, a, 1.17 * u);
        else {
          stage.draw(
            'terrain chip',
            (s) => s.crystal(O, 0.72, 2.4, 0xffffff, Mat.Stone, 4),
            T(...p, a, u * 6.37, 2 * a + u * 3, radius),
            ice ? 0xcff8ff : wood ? 0x957047 : 0xaa896b,
          );
        }
        if (!low && j % 3 === 0) line(stage, [x, y + 0.052, z], p, 0.026 * trail, color, 0.32 * trail);
      }
    }
  }
}
