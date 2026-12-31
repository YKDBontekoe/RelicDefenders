import { terrainSeed } from '../../../../packages/content/frontier/land';
import type { Snapshot } from '../../../../packages/sim/types';
import { HZ } from '../../../../packages/sim/move';
import {
  circuitPost,
  circuitGates,
  circuitRules as r,
  type Circuit,
} from '../../../../packages/content/frontier/circuits';

export function RaceClock({ s, run }: { s: Snapshot; run: Circuit }) {
  const { village, gate, start, finish } = run;
  const seed = terrainSeed(s.frontier!.land);
  const count = circuitGates(seed, village).length;
  const elapsed = start != null ? Math.max(0, ((finish ?? s.tick) - start) / HZ) : 0;
  const pace =
    start == null
      ? 'Ride through the gold gate'
      : finish != null
        ? elapsed.toFixed(2) + ' s · Return to the flag'
        : 'Gate ' + (gate + 1) + ' / ' + count + ' · ' + elapsed.toFixed(1) + ' s';
  return (
    <div class="skyBattle circuitClock" role="timer" aria-label="Riding trial">
      <strong>{circuitPost(seed, village).name}</strong>
      <span class={elapsed > r.seconds - 10 && finish == null ? 'honey' : ''}>{pace}</span>
    </div>
  );
}
