import { clamp, max } from './sculpt';

// Fast close, slower open, with a second smaller blink late in the cycle.
function close(t: number) {
  const x = clamp(t < 0 ? 1 + (t + 0.022) / 0.086 : 1 - (t - 0.04) / 0.157);
  return x * x * (3 - 2 * x);
}
export function blinkAt(id: number, time: number) {
  const t = (time + id * 0.441) % (8.21 + 0.17 * (id % 4));
  return max(close(t - 3.63), close(t - 6.86), 0.93 * close(t - 7.224));
}
