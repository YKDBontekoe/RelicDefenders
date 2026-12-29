import type { Report } from '../../../../packages/sim/types';

export function timelineBars(timeline: Report['timeline'], seconds: number) {
  const count = Math.max(1, timeline.length, Math.ceil(seconds / 10));
  const step = Math.ceil(count / 100);
  const bars: Array<[number, number]> = [];
  for (let i = 0; i < count; i += step) {
    const chunk = timeline.slice(i, i + step);
    bars.push(chunk.reduce<[number, number]>(([h, t], [x, y]) => [h + x, t + y], [0, 0]));
  }
  const peak = Math.max(1, ...bars.map(([hero, tower]) => hero + tower));
  return { step, bars, peak };
}
