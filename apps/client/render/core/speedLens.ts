import type { Traversal } from '../actors/locomotion';
import { abs, clamp, max, type V } from './sculpt';

/** A steady sprint only widens the lens through the shared run zoom. */
const sprint = 10;
const fastest = 17;
/** Full sideways lean in radians, about 1.2 degrees. */
const carve = 0.021;

/** Let the camera feel speed. It widens the view, sinks on a hard landing and leans into sideways
 * movement. It never turns the aim ray, and every value returns to zero at rest. */
export class SpeedLens {
  /** Extra field of view as a fraction of the normal lens. */
  zoom = 0;
  /** Metres the eye sinks after a landing. */
  dip = 0;
  /** Roll around the sightline in radians. */
  lean = 0;
  /** A gain of zero switches the effect off at once. A calm view eases back to level instead. */
  sample(
    v: { vx: number; vz: number },
    travel: Readonly<Traversal>,
    right: V,
    gain: number,
    calm: boolean,
    dt: number,
  ) {
    if (!gain) {
      this.zoom = this.dip = this.lean = 0;
      return;
    }
    const amount = calm ? 0 : gain;
    const zoom = 0.075 * amount * clamp((Math.hypot(v.vx, v.vz) - sprint) / (fastest - sprint));
    // Open quickly with a dodge or slide and settle slowly afterwards.
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-dt * (calm || zoom > this.zoom ? 14 : 4.5)));
    const side = clamp((v.vx * right[0] + v.vz * right[2]) / 14, -1, 1);
    const lean = -carve * amount * side * (0.42 + 0.58 * max(travel.slide, travel.dodge));
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * (calm ? 14 : 8)));
    // Settle exactly, so a hero at rest has a perfectly still camera.
    if (!zoom && this.zoom < 0.0001) this.zoom = 0;
    if (abs(this.lean) < 0.0001 && abs(lean) < 0.0001) this.lean = 0;
    this.dip = 0.115 * travel.landing * amount;
  }
}
