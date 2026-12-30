import { clamp, HZ } from '../../../packages/sim/move';

const msPerTick = 1000 / HZ;
/** Playback delay in ticks on a steady connection, and the most jitter can add. */
const steadyBuffer = 4;
const longestBuffer = 7;
/** Two ticks between updates plus a little room for the display frame. */
const cadence = 2.5;
const settleMs = 6000;
/** Behind by more than this, playback cuts to the present instead of racing to it. */
const cutTicks = 16;

type Sample = { time: number; s: { tick: number } };

/** The server takes uniform steps even when two snapshots reach the browser in
 * the same frame. Use the quickest arrival in the recent window as an estimate
 * of the local epoch, then drift gently toward it instead of retiming each step.
 * Interpolation stays within actual samples. No extrapolation through cover. */
export class RemoteClock {
  private lastFrame = 0;
  private cursor = 0;
  private running = false;
  private late = 0;
  private measured = -1;
  reset() {
    this.running = false;
    this.late = 0;
    this.measured = -1;
  }
  /** Ticks to stay behind the newest arrival. Jitter raises it at once and it eases back when calm. */
  private buffer(samples: readonly Sample[], epoch: number, elapsed: number) {
    this.late *= Math.exp((-elapsed * msPerTick) / settleMs);
    for (const { time, s } of samples) {
      if (s.tick <= this.measured) continue;
      this.measured = s.tick;
      this.late = Math.max(this.late, (time - epoch) / msPerTick - s.tick);
    }
    return clamp(this.late + cadence, steadyBuffer, longestBuffer);
  }
  read(samples: readonly Sample[], now: number) {
    if (!samples.length) return 0;
    const first = samples[0].s.tick;
    const last = samples[samples.length - 1].s.tick;
    let epoch = Infinity;
    for (const sample of samples) epoch = Math.min(epoch, sample.time - sample.s.tick * msPerTick);
    const elapsed = Math.max(0, now - this.lastFrame) / msPerTick;
    this.lastFrame = now;
    const target = (now - epoch) / msPerTick - this.buffer(samples, epoch, this.running ? elapsed : 0);
    const next = this.cursor + elapsed;
    const behind = target - next;
    // A long suspension or a new connection starts at the current playout time.
    // After a short stall, play the missed motion quickly instead of teleporting.
    const rate = behind > 2 ? Math.min(1.5, 0.045 + (behind - 2) * 0.25) : 0.045;
    this.cursor =
      this.running && elapsed < 10 && Math.abs(behind) < cutTicks
        ? next + clamp(behind, -elapsed * 0.045, elapsed * rate)
        : target;
    this.running = true;
    // While an initial buffer is filling, allow the hidden cursor to trail
    // the first sample. Never accumulate future time during a network stall.
    this.cursor = Math.min(last, this.cursor);
    return clamp(this.cursor, first, last);
  }
}
