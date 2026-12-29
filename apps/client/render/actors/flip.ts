import type { Body, Player } from '../../../../packages/sim/types';
import { PI, TAU, clamp, sin } from '../core/sculpt';

const duration = 0.54;
const ease = (u: number) => u * u * (3 - 2 * u);
type Motion = Readonly<Body & Partial<Pick<Player, 'connected' | 'ack'>>>;

/** A single rigid turn around the centre of mass, shared by every bone,
 * grip and accessory. Never feed these angles into aim or the camera. */
export class Flip {
  pitch = 0;
  roll = 0;
  tuck = 0;
  private seq = -1;
  private age = duration;
  private ack = 0;
  private reset = false;
  private direction?: NonNullable<Body['flip']>['direction'];

  get active() {
    return this.age < duration;
  }

  private connection(p: Motion) {
    if (p.ack === undefined) return;
    // Rejoining restarts input numbers. If the old flight is still in
    // progress, retain its identity until the old marker clears.
    if (p.connected === false || p.ack < this.ack) this.reset = true;
    this.ack = p.ack;
    if (this.reset && !p.flip) {
      this.reset = false;
      this.seq = -1;
    }
  }

  sample(p: Motion, dt: number, still: boolean, tick?: number) {
    this.connection(p);
    const edge = p.flip;
    if (still) {
      if (edge) this.seq = edge.seq;
      this.age = duration;
    } else if (this.active) {
      // A low ceiling, slam or mantle may return feet to ground early.
      // Complete the same turn briskly instead of snapping upright.
      this.age += dt * (p.grounded || edge?.seq !== this.seq ? 1.65 : 1);
    } else if (edge && edge.seq !== this.seq && p.jumps === 2 && !p.grounded) {
      // A peer's newer snapshot can reach us before its interpolated
      // position reaches takeoff. Start on its playout clock. Predicted
      // edges can be restamped on replay, but their sequence is stable.
      const age = ((tick ?? edge.tick) - edge.tick) / 30;
      if (age < 0) return;
      this.age = age;
      this.seq = edge.seq;
      this.direction = edge.direction;
    }

    if (!this.active) {
      this.tuck = this.pitch = this.roll = 0;
      return;
    }
    const u = this.age / duration;
    const windup = 0.094 * sin(PI * clamp(u / 0.16)) ** 2;
    const turn = TAU * ease(clamp((u - 0.09) / 0.91)) - windup;
    this.tuck = ease(clamp(u / 0.37)) * ease(clamp((1 - u) / 0.36));
    this.pitch = this.direction === 'forward' ? turn : this.direction === 'backward' ? -turn : 0;
    this.roll = this.direction === 'left' ? turn : this.direction === 'right' ? -turn : 0;
  }
}
