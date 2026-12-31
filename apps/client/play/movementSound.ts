import type { Layout } from '../../../packages/content/layout';
import type { Player } from '../../../packages/sim/types';
import { clamp } from '../../../packages/sim/move';
import { advanceStride, strideLength, travelResetDistance, type Stride } from '../render/actors/locomotion';
import { MountStride } from '../render/actors/mountStride';
import { footfall, type Cue } from './audioEffects';

type MovementCue = (cue: Cue, volume: number, pan: number, rate: number) => void;

/** Seconds between two scrapes while a slide goes on. */
const scrape = 0.3;

/**
 * Sounds of the player's own body. They read the predicted hero that is about to be drawn, so a jump
 * or landing is heard on the frame it is seen instead of after the round trip to the server.
 * Teammates keep the replicated effects.
 */
export class MovementSound {
  private stride?: Stride;
  private mount?: MountStride;
  private planted = 0;
  private feet: [number, number] = [0, 0];
  private grounded = true;
  private jumps = 0;
  private dodge = 0;
  private slide = 0;
  private descent = 0;
  private scraped = 0;

  /** Forget the previous position. The next sample only sets a baseline. */
  reset() {
    this.stride = undefined;
    this.mount = undefined;
    this.planted = 0;
  }
  /** Compare this frame's hero with the last one. The index is the seat, which offsets the gait. */
  sample(p: Player, index: number, area: Layout, dt: number, play: MovementCue) {
    let stride = this.stride;
    const jumped = !!stride && Math.hypot(p.x - stride.x, p.z - stride.z) > travelResetDistance;
    if (p.state !== 'alive' || !p.connected || jumped) {
      this.reset();
      stride = undefined;
    }
    if (!stride) {
      // Match the starting phase of the drawn legs.
      this.stride = { gait: index * 0.63, strafe: 0, speed: 0, x: p.x, z: p.z };
      this.feet = this.contacts(this.stride);
      if (p.riding != null) {
        this.mount = new MountStride();
        this.mount.advance(0, dt, true);
      }
      this.remember(p);
      return;
    }
    const speed = advanceStride(stride, p, p.yaw, dt);
    this.air(p, area, play);
    this.burst(p, dt, play);
    if (p.riding != null || this.mount) {
      this.feet = this.contacts(stride);
      this.hooves(p, stride.speed, dt, area, play);
    } else this.steps(p, stride, speed, area, play);
    this.remember(p);
  }
  private remember(p: Player) {
    this.grounded = p.grounded;
    this.jumps = p.jumps;
    this.dodge = p.dodgeTicks;
    this.slide = p.slideTicks;
    this.descent = p.grounded ? 0 : -p.vy;
  }
  private air(p: Player, area: Layout, play: MovementCue) {
    if (!p.grounded && p.jumps > this.jumps && p.vy > 0) {
      if (p.jumps > 1) play('flip', 0.5, 0, 1);
      // A launch pad throws the hero harder than a jump, so it sounds deeper.
      else play('leap', 0.5, 0, p.vy > 15 ? 0.74 : 1);
    }
    if (p.grounded && !this.grounded && this.descent > 2) {
      const impact = clamp((this.descent - 2) / 14, 0, 1);
      play('land', 0.26 + 0.62 * impact, 0, 1.16 - 0.34 * impact);
      play(footfall(p, area), 0.42 + 0.34 * impact, 0, 0.88);
    }
  }
  private burst(p: Player, dt: number, play: MovementCue) {
    // Short weapon lunges have their own swing. Only full dodges and movement skills whoosh.
    if (p.dodgeTicks > this.dodge && p.dodgeTicks >= 8) play('dash', 0.56, 0, p.dodgeTicks > 8 ? 1.16 : 1);
    this.scraped += dt;
    if (!p.slideTicks || !p.grounded) return;
    if (this.slide && this.scraped < scrape) return;
    const pace = clamp((Math.hypot(p.vx, p.vz) - 6) / 10, 0, 1);
    play('slide', this.slide ? 0.2 + 0.26 * pace : 0.6, 0, 0.82 + 0.3 * pace);
    this.scraped = 0;
  }
  /** Whole strides each foot has planted. A step rings when the drawn heel meets the ground. */
  private contacts(stride: Stride): [number, number] {
    const phase = stride.gait / (Math.PI * 2);
    const half = Math.min(0.566, 0.64 / strideLength(stride.speed)) / 2;
    return [Math.floor(phase + half), Math.floor(phase + 0.5 + half)];
  }
  private hooves(p: Player, speed: number, dt: number, area: Layout, play: MovementCue) {
    const gait = (this.mount ??= new MountStride());
    gait.advance(speed, dt, p.riding != null);
    const stance = gait.moving && p.grounded ? gait.contacts() : 0;
    const fresh = stance & ~this.planted;
    this.planted = stance;
    if (!gait.weight) this.mount = undefined;
    // The landing already sounds once. A pair of hooves striking together shares one cue.
    if (!fresh || !this.grounded) return;
    const side = fresh & 5 ? 1 : -1;
    play(footfall(p, area), 0.32 + 0.16 * gait.pace, side * 0.07, fresh & 3 ? 0.87 : 0.77);
  }
  private steps(p: Player, stride: Stride, speed: number, area: Layout, play: MovementCue) {
    const feet = this.contacts(stride);
    const walking = p.grounded && !p.slideTicks && !p.dodgeTicks && speed > 0.4;
    for (const side of [0, 1])
      if (walking && feet[side] > this.feet[side]) {
        const effort = clamp(speed / 9.8, 0, 1);
        play(footfall(p, area), 0.4 + 0.24 * effort, side ? -0.07 : 0.07, side ? 0.96 : 1.04);
      }
    this.feet = [Math.max(feet[0], this.feet[0]), Math.max(feet[1], this.feet[1])];
  }
}
