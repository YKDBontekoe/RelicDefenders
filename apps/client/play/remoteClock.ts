import { clamp, HZ } from '../../../packages/sim/move';

const msPerTick = 1000 / HZ;
const buffer = 4;

/** The server takes uniform steps even when two snapshots reach the browser in
 * the same frame. Use the quickest arrival in the recent window as an estimate
 * of the local epoch, then drift gently toward it instead of retiming each step.
 * Interpolation stays within actual samples. No extrapolation through cover. */
export class RemoteClock {
  private lastFrame = 0;
  private cursor = 0;
  private running = false;
  reset() {
    this.running = false;
  }
  read(samples: readonly { time: number; s: { tick: number } }[], now: number) {
    if (!samples.length) return 0;
    const first = samples[0].s.tick;
    const last = samples[samples.length - 1].s.tick;
    let epoch = Infinity;
    for (const sample of samples) epoch = Math.min(epoch, sample.time - sample.s.tick * msPerTick);
    const target = (now - epoch) / msPerTick - buffer;
    const elapsed = Math.max(0, now - this.lastFrame) / msPerTick;
    this.lastFrame = now;
    const next = this.cursor + elapsed;
    // A long suspension or a new connection starts at the current playout time.
    // Do not chase old samples for several seconds when the tab becomes visible.
    this.cursor =
      this.running && elapsed < 10 && Math.abs(next - target) < 8
        ? next + clamp(target - next, -elapsed * 0.045, elapsed * 0.045)
        : target;
    this.running = true;
    // While an initial buffer is filling, allow the hidden cursor to trail
    // the first sample. Never accumulate future time during a network stall.
    this.cursor = Math.min(last, this.cursor);
    return clamp(this.cursor, first, last);
  }
}
