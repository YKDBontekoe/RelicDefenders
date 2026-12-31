import type { Point } from '../../content/layout';
import type { Site } from '../../content/frontier/land';
import type { Estate } from '../../content/frontier/estate';
import {
  circuitRules as r,
  circuitGates,
  circuitPost,
  circuitWins,
  mountAvailable,
  type Circuit,
} from '../../content/frontier/circuits';
import { requireRule } from '../../content/rule';
import { HZ } from '../move';
import type { Player } from '../types';
import type { EstateAccount } from '../../progression/types';

function distance(p: Point, q: Point) {
  return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
}
type Trial = { run: Circuit; gates: Point[] };

/** Start at the stable flag. Mounting is a separate, validated travel operation. */
export function beginTrial(
  seed: number,
  player: Player,
  site: Site | undefined,
  mount: number,
  now: number,
): Trial {
  requireRule(
    site?.kind === 'settlement' && distance(player, circuitPost(seed, site)) <= r.reach,
    'Start beside the stable flag.',
  );
  requireRule(player.connected && player.state === 'alive' && player.grounded, 'Stand by the flag.');
  return { run: { village: site, mount, gate: 0, opened: now }, gates: circuitGates(seed, site) };
}

/** Only an authoritative movement step can pass a gate. Missing a turn leaves that gate active. */
export function followTrial(trial: Trial, p: Player, tick: number) {
  const { run, gates } = trial;
  if (!p.connected || p.state !== 'alive') return false;
  if (run.finish != null) return tick - run.finish <= r.finishWindow * HZ;
  if (p.riding !== run.mount) return false;
  if (run.start != null ? tick - run.start > r.seconds * HZ : tick - run.opened > r.startWindow * HZ)
    return false;
  const q = gates[run.gate];
  if (Math.abs(p.y - q.y) <= r.clearance && Math.hypot(p.x - q.x, p.z - q.z) <= r.gate) {
    run.start ??= tick;
    run.gate++;
    if (run.gate === gates.length) run.finish = tick;
  }
  return true;
}

/** Commit one improved time per course through the ordinary profile transaction.
 * A finish has no economic value until the rider returns to the flag to record it. */
export function recordTrial(
  e: Estate,
  account: EstateAccount,
  player: Player,
  trial: Trial | undefined,
  site: string,
  tick: number,
) {
  const run = trial?.run;
  requireRule(
    trial &&
      run?.finish != null &&
      run.start != null &&
      run.village.id === site &&
      tick - run.finish <= r.finishWindow * HZ,
    'Finish the course first.',
  );
  requireRule(
    player.state === 'alive' && distance(player, trial.gates.at(-1)!) <= r.reach,
    'Return to the stable flag.',
  );
  const ticks = run.finish - run.start;
  const at = run.village.biome;
  const last = e.rides?.[at]?.ticks;
  requireRule(ticks > 0 && (!last || last > ticks), 'Your best time is already saved.');
  const records = (e.rides ??= []);
  while (records.length <= at) records.push(null);
  records[at] = { ticks, mount: run.mount };
  if (!last) account.credit({ gold: r.gold });
  const result = last
    ? 'New best'
    : mountAvailable(e, r.mount)
      ? 'Starlight unicorn unlocked'
      : circuitWins(e) + ' of 6 riding trials';
  return result + ' · ' + (ticks / HZ).toFixed(2) + ' s' + (last ? '' : ' · +' + r.gold + ' gold');
}
