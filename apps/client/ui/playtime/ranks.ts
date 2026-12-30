const hour = 3600;
/** Honorary titles by lifetime hours. They grant nothing. */
const titles = [
  [0, 'Recruit'],
  [1, 'Sentry'],
  [5, 'Defender'],
  [15, 'Warden'],
  [40, 'Castellan'],
  [100, 'Champion'],
  [250, 'Marshal'],
  [500, 'Relic Keeper'],
  [1000, 'Legend'],
] as const;
/** Everyone lights these together, in hours. */
const beacons = [10, 50, 100, 250, 500, 1000, 2500, 5000, 10_000, 25_000, 50_000, 100_000];

function between(seconds: number, from: number, to: number | undefined) {
  if (to === undefined) return { progress: 1, left: 0 };
  return { progress: (seconds / hour - from) / (to - from), left: to * hour - seconds };
}
export function titleFor(seconds: number) {
  const index = titles.findLastIndex(([hours]) => seconds >= hours * hour);
  const next = titles[index + 1];
  return { index, name: titles[index][1], next: next?.[1], ...between(seconds, titles[index][0], next?.[0]) };
}
export function beaconFor(seconds: number) {
  const lit = beacons.filter((hours) => seconds >= hours * hour).length;
  return { lit, next: beacons[lit], ...between(seconds, beacons[lit - 1] ?? 0, beacons[lit]) };
}
