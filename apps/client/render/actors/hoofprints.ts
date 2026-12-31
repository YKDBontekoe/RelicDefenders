import { RegionId } from '../../../../packages/content/ids';
import { biomes, biomeAt, elevation, ford } from '../../../../packages/content/frontier/land';
import type { Stage } from '../core/pipeline';
import { at, type M, type V, T, O, Mat, sin, cos } from '../core/sculpt';
import { band, mote } from '../world/ambient';

interface Print {
  point: V;
  yaw: number;
  age: number;
  wet: boolean;
  hue: number;
  side: number;
}

/** One mark per footfall. A crossing throws up water at the ford's surface, not the riverbed. */
export class Hoofprints {
  private steps: Print[] = [];
  private planted = 0;
  contact(seed: number, rig: M[], yaw: number, stance: number) {
    const next = stance & ~this.planted;
    this.planted = stance;
    if (!next) return;
    for (let i = 0; i < 4; i++) {
      if (!(next & (1 << i))) continue;
      const [x, y, z] = at(rig[6 + 4 * i], O);
      const floor = elevation(seed, x, z);
      if (Math.abs(floor - y) > 0.095) continue;
      const water = ford(seed, x, z);
      const region = biomes[biomeAt(seed, x, z)].region;
      this.steps.push({
        point: [x, (water?.y ?? floor) + 0.018, z],
        yaw,
        age: 0,
        wet: !!water,
        side: i % 2 ? 1 : -1,
        hue:
          region === RegionId.FrostveilPass
            ? 0xdfedff
            : region === RegionId.AshenFoundry
              ? 0xf68b47
              : 0xe9cc8a,
      });
    }
    if (this.steps.length > 16) this.steps.splice(0, this.steps.length - 16);
  }
  draw(stage: Stage, dt: number, low: boolean) {
    let count = 0;
    for (const step of this.steps) {
      const t = step.age;
      if (t >= (step.wet ? 0.64 : 1.28)) continue;
      this.steps[count++] = step;
      step.age += dt;
      const { point: p, wet, yaw, side } = step;
      if (wet) band(stage, p, 0.09 + 0.98 * t, 0xb6f8ff, 0.53 * (1 - t / 0.64), true);
      else
        stage.draw(
          'frontier/print',
          (s) => s.ring(O, 1, 0.64, 0x211c2b, Mat.Shadow, 8, 0.65, 5.63),
          T(...p, yaw + Math.PI, 0, 0, 0.099, 1, 0.134),
          0xffffff,
          0.57 * (1 - t / 1.28),
          'translucent',
        );
      if (low || t >= 0.32) continue;
      const force = wet ? 1.82 : 1.06;
      const arc = t * (1 - t / 0.32) * force;
      const a = yaw + side * 2.18;
      const q: V = [p[0] + sin(a) * t * force, p[1] + 0.024 + arc, p[2] + cos(a) * t * force];
      if (wet) mote(stage, q, 0.053, 0xbcfaff, 0.84 * (1 - t / 0.32), 1.64, yaw, t * 5.2);
      else
        stage.draw(
          'frontier/scuff',
          (s) => s.oval(O, [1, 0.75, 1], 0xffffff, Mat.Flat, 5, 3),
          T(...q, 0, t * 8, side * t * 17, 0.041 + 0.047 * t),
          step.hue,
          0.73 * (1 - t / 0.32),
          'translucent',
        );
    }
    this.steps.length = count;
  }
}
