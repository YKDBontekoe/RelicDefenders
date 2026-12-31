import { clamp } from '../core/sculpt';

/** Trot in diagonal pairs and move the hind feet forward in the canter. */
export function hoofPhase(i: number, phase: number, pace: number) {
  const offset = (i < 2 ? 0 : 0.5 + 0.19 * pace) + 0.5 * (i % 2);
  return (phase + offset) % 1;
}

/** A separate copy of the mount's stride drives each pose and the rider's predicted footfalls. */
export class MountStride {
  private elapsed = 0;
  weight = 0;
  phase = 0;
  pace = 0;
  advance(speed: number, dt: number, mounted: boolean, still = false) {
    const u = still ? Number(mounted) : clamp(this.elapsed + dt * (mounted ? 2.54 : -3.45));
    this.elapsed = u;
    this.weight = u * u * (3 - 2 * u);
    this.pace = clamp(speed / 10);
    this.phase = (this.phase + dt * Math.min(3.2, speed / (1.3 + speed * 0.32))) % 1;
  }
  get moving() {
    return this.weight > 0.98 && this.pace > 0.185;
  }
  /** One bit per planted hoof. Two hooves can touch together during a trot. */
  contacts() {
    let mask = 0;
    for (let i = 0; i < 4; i++)
      if (hoofPhase(i, this.phase, this.pace) < 0.54 - 0.23 * this.pace) mask |= 1 << i;
    return mask;
  }
}
