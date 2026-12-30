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
  prestigePreview,
  type Gear,
  setEquipment,
  addStats,
} from '../../../../packages/progression';
import { Head, Rule, Button } from '../common';
import { weapons, defenses, classes, twists } from '../../../../packages/content';
import { working, ask, act } from '../../store';
import { SlotId } from '../../../../packages/progression/catalog';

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
      <p>{prestigePreview}</p>
      <Button
        disabled={h.level < 100 || working.value}
        onClick={() =>
          ask(
            'Prestige ' + h.name + '?',
            prestigePreview,
            'Prestige',
            () => void act({ type: 'prestige', hero: h.id, confirm: true }, 'Prestige earned'),
          )
        }
      >
        Prestige · Lv. 100
      </Button>
    </>
  );
}
export function Comparison({ p, h, g, slot }: { p: Profile; h: Hero; g: Gear; slot: number }) {
  const current = p.items.find((i) => i.id === h.gear[slot]);
  if (g.location === 'escrow' || current === g) return null;
  const alt = structuredClone(p),
    next = alt.heroes.find((x) => x.id === h.id)!;
  setEquipment(alt, next, slot, g.id);
  const old = buildHero(p, h),
    now = buildHero(alt, next);
  const sums = (stats: Stats | undefined, inverse?: boolean) => {
    const value: Stats = {};
    for (const k of Object.keys(stats ?? {}) as Stat[]) value[k] = (inverse ? -1 : 1) * stats![k]!;
    return value;
  };
  const stat = (group: 'hero' | 'defense') => {
    const mod = addStats({}, sums(old.stats, true), now.stats);
    if (group === 'hero' && slot <= SlotId.OffHand)
      addStats(mod, sums(old.weapons[slot].stats, true), now.weapons[slot].stats);
    if (group === 'defense' && slot >= SlotId.RelicI)
      addStats(mod, sums(old.defenses[slot - 12].stats, true), now.defenses[slot - 12].stats);
    const tower = (k: Stat) => k.startsWith('tower') || ['repair', 'mana'].includes(k);
    const general = (k: Stat) =>
      [
        'crit',
        'critDamage',
        'elemental',
        'bossDamage',
        'eliteDamage',
        'execute',
        'pierce',
        'split',
        'critBlast',
        'ricochet',
        'multishot',
        'chainOnCrit',
        'echoes',
        'summonOnCrit',
        'homing',
      ].includes(k);
    for (const k of Object.keys(mod) as Stat[])
      if (group === 'hero' ? tower(k) : !tower(k) && !general(k)) delete mod[k];
    return mod;
  };
  return (
    <div class="stack tight">
      <Head>Equip changes</Head>
      <small>
        Replacing{' '}
        {current?.name ??
          (slot < SlotId.Helm ? weapons[classes[h.classId].weapons[slot]].name : 'empty slot')}
      </small>
      <b>Hero</b>
      <StatsRows stats={stat('hero')} />
      <b>{slot >= SlotId.RelicI ? defenses[h.defenses[slot - 12]].name : 'Defenses'}</b>
      <StatsRows stats={stat('defense')} />
    </div>
  );
}
