import { EnemyId, BossId } from './ids';
/**
 * On the wire each confirmed enemy contact needs only a victim id and one
 * integer in the existing effect. Keep indices aligned with the combat catalog.
 * This module is shared by simulation, rendering, audio and HUD.
 */
const reservedSource = 15;
// Keep the legacy family codes intact, including bosses starting at 21.
const firstExtended = EnemyId.TrainingDummy + 1;
const extendedEnemy = 1 << 30;
/** Highest ordinary enemy ID encodable by the five-bit extended hit family. */
export const maxEnemyKind = firstExtended + 31;
const otherSources = ['defense', 'spell', 'pet', 'environment'] as const;
type ImpactSource = 'weapon' | (typeof otherSources)[number];
/** Contact material for hit sounds and particles. A guarded hit takes precedence over body material. */
export type ImpactSurface = 'shield' | 'wood' | 'armor' | 'flesh';
/**
 * Server-confirmed contact for presentation. Boss and weapon indices use −1 when absent. Angles
 * describe the incoming direction in radians.
 */
export interface Impact {
  kind: number;
  boss: number;
  weapon: number;
  source: ImpactSource;
  /** Incoming vector, radians, using the same basis as player aim. */
  yaw: number;
  pitch: number;
  guard: boolean;
  weak: boolean;
  broken: boolean;
  interrupt: boolean;
  lethal: boolean;
}
const tau = 2 * Math.PI;
/**
 * Encode a confirmed hit in up to 31 bits. Throws above maxEnemyKind. Supply catalog IDs and a
 * pitch within ±π/2. Angles lose precision, so damage resolution must use the original values.
 */
export function packImpact(hit: Impact): number {
  // 8 bits horizontal, 7 vertical (zero at 63), 5 family, 5 source, 5 flags.
  // Normalized angles and IDs are never used to resolve damage.
  const yaw = Math.round((hit.yaw * 256) / tau) & 255;
  const pitch = 63 + Math.round((hit.pitch * 126) / Math.PI);
  const extended = hit.boss < 0 && hit.kind >= firstExtended;
  if (extended && hit.kind > maxEnemyKind) throw new RangeError('Enemy exceeds hit family capacity');
  const family = hit.boss >= 0 ? firstExtended + hit.boss : extended ? hit.kind - firstExtended : hit.kind;
  // Codes 15 through 18 already identify non-weapon hits in existing replays.
  const tool =
    hit.source === 'weapon'
      ? hit.weapon + (hit.weapon < reservedSource ? 0 : otherSources.length)
      : reservedSource + otherSources.indexOf(hit.source);
  return (
    (extended ? extendedEnemy : 0) |
    yaw |
    (pitch << 8) |
    (family << 15) |
    (tool << 20) |
    (Number(hit.guard) << 25) |
    (Number(hit.weak) << 26) |
    (Number(hit.broken) << 27) |
    (Number(hit.interrupt) << 28) |
    (Number(hit.lethal) << 29)
  );
}

function material(kind: number, boss: number, guard: boolean, weak: boolean): ImpactSurface {
  if (guard) return 'shield';
  if (kind === EnemyId.TrainingDummy || boss === BossId.ThornRegent || (kind === EnemyId.Mimic && !weak))
    return 'wood';
  if (
    boss === BossId.CinderMarshal ||
    boss === BossId.Millbreaker ||
    boss === BossId.QuartzMaw ||
    boss === BossId.MoltenColossus ||
    boss === BossId.ChainSovereign ||
    boss === BossId.RiftArchitect ||
    kind === EnemyId.Shieldbearer ||
    kind === EnemyId.FrostHerald ||
    kind === EnemyId.BannerCarrier ||
    kind === EnemyId.MirrorWisp ||
    kind === EnemyId.Golem
  )
    return 'armor';
  if (!weak && (kind === EnemyId.Brute || kind === EnemyId.SiegeBeast)) return 'armor';
  return 'flesh';
}

/**
 * Decode a packed effect into hit flags, approximate direction and material. Returns undefined when
 * the impact field is absent.
 */
export function impactOf(f: { impact?: number }): (Impact & { surface: ImpactSurface }) | undefined {
  const bits = f.impact;
  if (bits == null) return;
  const family = (bits >>> 15) & 31;
  const extended = !!(bits & extendedEnemy);
  const kind = extended ? firstExtended + family : family < firstExtended ? family : -1;
  const boss = extended || family < firstExtended ? -1 : family - firstExtended;
  const tool = (bits >>> 20) & 31;
  const guard = !!(bits & (1 << 25));
  const weak = !!(bits & (1 << 26));
  return {
    kind,
    boss,
    source: otherSources[tool - reservedSource] ?? 'weapon',
    weapon:
      tool < reservedSource ? tool : otherSources[tool - reservedSource] ? -1 : tool - otherSources.length,
    yaw: ((bits << 24) >> 24) * (tau / 256),
    pitch: (((bits >>> 8) & 127) - 63) * (Math.PI / 126),
    guard,
    weak,
    broken: !!(bits & (1 << 27)),
    interrupt: !!(bits & (1 << 28)),
    lethal: !!(bits & (1 << 29)),
    surface: material(kind, boss, guard, weak),
  };
}
