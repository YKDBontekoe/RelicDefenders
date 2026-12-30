import type { Tower, UpgradePreview } from '../../../../packages/sim/types';
import { HZ } from '../../../../packages/sim/move';
import { DefenseId, defenses } from '../../../../packages/content';

const service = (kind: number) => kind === DefenseId.RallyStandard || kind === DefenseId.RepairStation;

// Explain path effects alongside the four base attributes.
export function upgradeEffect(tower: Tower, branch: number) {
  const { kind, tier } = tower;
  const support = defenses[kind].support;
  if (tier === 2) {
    if (!support) return ['+2 pierce', '+1 multishot'][branch];
    if (branch === 1) return '+35% reach';
    if (kind === DefenseId.Decoy) return 'Power bonus +32% · adds a damage pulse';
    if (kind === DefenseId.RallyStandard)
      return 'Power bonus +32% · each pulse empowers heroes and speeds up towers';
    return 'Power bonus +32%';
  }
  if (branch === 0) {
    const bonus = 'Boss damage bonus +100%';
    if (!support) return bonus;
    const extra = kind === DefenseId.RallyStandard ? ' · guard heroes and repair towers' : '';
    return '+60% health · ' + bonus + extra;
  }
  if (branch === 1) return 'Attack speed ×1.65 before rounding';
  if (branch === 2) {
    if (service(kind)) return 'Electric area pulse';
    if (kind === DefenseId.Decoy) return 'Electric pulse and chain lightning';
    return 'Chain lightning';
  }
  if (service(kind) || kind === DefenseId.Decoy) return 'Damaging pulse slows enemies and weakens armor';
  return support ? 'Slow enemies and weaken their armor' : 'Weaken enemy armor';
}

const format = (n: number) => String(Math.round(n * 100) / 100);
export function UpgradeStats({
  tower,
  quote,
  branch = 0,
}: {
  tower: Tower;
  quote?: UpgradePreview;
  branch?: number;
}) {
  if (!quote || quote.tier !== tower.tier) return null;
  const before = quote.current,
    after = quote.choices[branch];
  if (!after) return null;
  const label =
    tower.kind === DefenseId.Decoy ? 'Pulse damage' : service(tower.kind) ? 'Pulse power' : 'Base damage';
  const rows = [
    [label, before.power, after.power],
    ['Range (m)', before.range, after.range],
    ['Rate / sec', HZ / before.ticks, HZ / after.ticks],
    ['Max HP', before.maxHp, after.maxHp],
  ] as const;
  return (
    <span class="upgradeStats">
      {rows.map(([label, old, next]) => (
        <span key={label}>
          <span>{label}</span>
          <span>
            {format(old)}{' '}
            {old !== next && (
              <>
                → <b class="leaf">{format(next)}</b>
              </>
            )}
          </span>
        </span>
      ))}
    </span>
  );
}
