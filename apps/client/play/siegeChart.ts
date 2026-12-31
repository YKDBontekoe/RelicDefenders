import type { FrontierPocket, Snapshot, AssaultView } from '../../../packages/sim/types';
import type { VisiblePart, Holding, SiegeRecord } from '../../../packages/content/frontier/estate';
import { formationSeed, scout, type Risk } from '../../../packages/content/frontier/siege';
import { envelope } from '../../../packages/content/frontier/placement';
import { field, type Cell } from '../../../packages/content/frontier/land';
import { cores } from '../../../packages/content/frontier/rules';
import { signalFire } from '../render/core/scouting';

/** Records count only completed waves. A core falls during the next one. */
export function resultWave(record: Pick<SiegeRecord, 'wave' | 'lost'>) {
  return record.wave + Number(record.lost);
}

type BeforeSiege = { rank: number; risks: Risk[] };

/** Only mark the castle whose horn the player is using, or the siege they actually joined.
 * Active waves and preparation use the server's report. An unopened horn has no report. */
export function scoutingReport(s: Snapshot, info?: FrontierPocket, preview?: BeforeSiege) {
  const world = s.frontier;
  if (!world || !info || (!preview && !info.active)) return;
  const battle = world.assaults.find((a) => a.id === info.active);
  if (info.active && !battle) return;
  const owner = battle?.owner ?? info.estate.castle?.owner;
  if (!owner) return;
  const keep = world.holdings.find((c) => c.owner === owner && !c.ruinsUntil);
  if (!keep) return;
  const next =
    battle?.scouting ??
    (preview &&
      scout(
        formationSeed(s.config.seed, keep, info.estate.history.started),
        1,
        preview.rank,
        preview.risks,
        1,
      ));
  if (!next) return;
  const wave = battle ? battle.wave + (battle.combat ? 0 : 1) : 1;
  return { owner, keep, bearings: next.bearings, plan: next, battle, wave };
}
export type ScoutingReport = NonNullable<ReturnType<typeof scoutingReport>>;

/** World north is positive Z, screen north is negative Y. Project relative to the castle, even for
 * a helper carrying a different estate. Keep the final approach visible on the largest holding. */
export function siegeScale(keep: Holding, p: Cell) {
  const radius = cores[keep.level - 1].radius;
  const range = Math.max(radius + 19, Math.min(field.view, Math.hypot(p.x - keep.x, p.z - keep.z) + 7));
  const project = (q: Cell) => ({ x: q.x - keep.x, y: keep.z - q.z });
  const visible = (q: Cell) => Math.hypot(q.x - keep.x, q.z - keep.z) < range - 1;
  const fire = (bearing: number) => project(signalFire(keep, bearing));
  return { radius, range, project, visible, fire };
}

/** Combine all floors into a handful of paths, placing damaged pieces over healthy ones.
 * Private builder data, stored items and defense stats are not part of this public projection. */
export function siegeFootprints(pieces: VisiblePart[]) {
  const paths = { walls: '', weapons: '', broken: '', building: '' };
  for (const p of pieces) {
    const key = p.unfinished
      ? 'building'
      : p.hp * 2 <= p.maxHp
        ? 'broken'
        : p.kind === 'defense'
          ? 'weapons'
          : 'walls';
    const { x, z, w, d } =
      p.kind === 'defense' ? { ...p, w: 2.08, d: 2.08 } : envelope({ x: 0, z: 0, y: 0 }, p);
    const round = (n: number) => Math.round(n * 100) / 100;
    paths[key] +=
      'M' +
      round(x - w / 2) +
      ' ' +
      round(-z - d / 2) +
      'h' +
      round(w) +
      'v' +
      round(d) +
      'h-' +
      round(w) +
      'Z';
  }
  return paths;
}

/** A helper watches the owner's reconnection window before the preparation countdown resumes. */
export function waveCountdown(
  b: Pick<AssaultView, 'participants' | 'owner' | 'grace' | 'remaining' | 'wave'>,
  timer: (seconds: number) => string,
) {
  const left = timer(b.remaining / 30);
  if (b.grace > 0 && !b.participants.find((q) => q.id === b.owner)?.online)
    return 'Owner away · ' + timer(b.grace / 30) + ' to rejoin · ' + left + ' prep left';
  return 'Wave ' + (b.wave + 1) + ' starts in ' + left;
}
