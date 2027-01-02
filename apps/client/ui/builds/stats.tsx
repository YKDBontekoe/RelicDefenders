import type { Stats, Stat } from '../../../../packages/sim/types';
import {
  statNames,
  formatStats,
  type Hero,
  type Profile,
  buildHero,
  setCounts,
  proficiency,
  sets,
} from '../../../../packages/progression';
import { Head, Rule, Button } from '../common';
import { weapons, defenses, powers, twists } from '../../../../packages/content';
import { go } from '../../store';
import { PrestigeMark } from '../insignia';

function StatsRows({ stats }: { stats: Stats }) {
  const keys = (Object.keys(stats) as Stat[]).filter((k) => stats[k]);
  return keys.length ? (
    <div class="stack tight">
      {keys.map((k) => (
        <div class="row between">
          <span>{statNames[k]}</span>
          <b class={(stats[k] ?? 0) < 0 ? 'warn' : 'aqua'}>{formatStats({ [k]: stats[k] }).split(' ')[0]}</b>
        </div>
      ))}
    </div>
  ) : (
    <small>No bonus yet</small>
  );
}
export function HeroStats({ h, p }: { h: Hero; p: Profile }) {
  const b = buildHero(p, h),
    counts = setCounts(p, h);
  return (
    <>
      <Head>Hero bonuses</Head>
      <StatsRows stats={b.stats ?? {}} />
      <Rule />
      <Head>Weapon bonuses</Head>
      {b.weapons.map((w) => (
        <details open>
          <summary>
            {weapons[w.id].name} · Proficiency {proficiency(p.weapons[w.id])}
          </summary>
          <StatsRows stats={w.stats ?? {}} />
        </details>
      ))}
      <Head>Defense bonuses</Head>
      {b.defenses.map((d) => (
        <details open>
          <summary>
            {defenses[d.id].name} · Proficiency {proficiency(p.defenses[d.id])}
            {d.twist && ' · ' + twists[d.twist.id].name}
            {d.power !== undefined && ' · ' + powers[d.power].name}
          </summary>
          <StatsRows stats={d.stats ?? {}} />
        </details>
      ))}
      <Head>Set bonuses</Head>
      {sets.map((set, i) => (
        <details open={counts[i] > 0}>
          <summary>
            {set.name} · {counts[i]} pieces
          </summary>
          {set.bonuses.map((b, n) => (
            <p class={counts[i] >= (n + 1) * 2 ? 'leaf' : ''}>
              {2 * (n + 1)} · {formatStats(b)}
            </p>
          ))}
        </details>
      ))}
      <Rule />
      <Button onClick={() => go('prestige')}>
        <PrestigeMark rank={h.prestige} plain />
        Prestige and attributes
      </Button>
    </>
  );
}
