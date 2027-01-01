import { CompareDrop } from './deckComparison';
import {
  countStats,
  possibleUpgrade,
  effects,
  itemStats,
  slots,
  statNames,
  tiers,
  type Profile,
} from '../../../packages/progression';
import type { Stat } from '../../../packages/sim/types';
import { ElementId } from '../../../packages/content/ids';
import { elements } from '../../../packages/content';
import { type compareGear } from '../play/pickups';
import { GearPower, PowerName } from './powers';
import { CurseDetails } from './curseDetails';
import { ItemArt } from './common';

type Preview = NonNullable<ReturnType<typeof compareGear>>;
const amount = (stat: Stat, n: number) => Math.round(n * 100) / 100 + (countStats.has(stat) ? '' : '%');

function ReportHeading({ view, label }: { view: Preview; label: string }) {
  const { gear, slot, worn } = view;
  const tier = tiers[gear.tier];
  const open = gear.sockets.filter((s) => !s).length;
  return (
    <>
      <div class="rdKicker">{label}</div>
      <h3 style={{ color: tier.color }}>{gear.name}</h3>
      <small>
        {tier.name} · Lv. {gear.level} · {slots[slot]}
        {gear.element !== ElementId.Physical && (
          <span style={{ color: elements[gear.element].color }}> · {elements[gear.element].name}</span>
        )}
      </small>
      {!!gear.sockets.length && (
        <small class="rdSockets">
          <span aria-hidden="true">{gear.sockets.map((id) => (id ? '◆' : '◇')).join(' ')}</span> {open} open{' '}
          {open === 1 ? 'socket' : 'sockets'}
        </small>
      )}
      {worn && <small>{worn.id === gear.id ? 'Currently equipped' : 'vs. ' + worn.name}</small>}
    </>
  );
}

/** Each value is the item's contribution. Its change also includes lost
 * sockets, proficiency and gained or broken set bonuses for the selected slot. */
export function EquipmentSummary({
  view,
  profile,
  report,
}: {
  view: Preview;
  profile: Profile;
  report?: string;
}) {
  const { gear, changes, slot, worn } = view;
  const tier = tiers[gear.tier];
  const totals = itemStats(profile, gear);
  const keys = new Set([...(Object.keys(totals) as Stat[]), ...changes.map((change) => change.stat)]);
  return (
    <>
      <div class="row lootHeading">
        <ItemArt gear={gear} />
        <div class="grow">
          {report ? (
            <ReportHeading view={view} label={report} />
          ) : (
            <>
              <small>
                {tier.icon} {tier.name} · Level {gear.level}
              </small>
              <h3>{gear.name}</h3>
            </>
          )}
          {worn?.id !== gear.id && possibleUpgrade(profile, gear) && (
            <small class="leaf">↑ {report ? 'Possible deck upgrade' : 'Possible upgrade'}</small>
          )}
          {gear.discovery && <small class="aqua">{gear.discovery}</small>}
        </div>
      </div>
      {report ? <GearPower gear={gear} /> : <PowerName gear={gear} />}
      <div class="lootStats">
        <CompareDrop p={profile} gear={gear} />
        {!report && (
          <div class="lootCompared">
            <b>{slots[slot]}</b> · All classes · Lv. 1+
            {gear.element !== ElementId.Physical && (
              <span style={{ color: elements[gear.element].color }}> · {elements[gear.element].name}</span>
            )}
            <small>{worn ? 'vs. ' + worn.name : 'Empty slot'}</small>
          </div>
        )}
        <div class="lootChange">
          <small>Attribute</small>
          <small>Item</small>
          <small>{report ? 'Build change' : 'Change'}</small>
          {[...keys].map((stat) => {
            const value = changes.find((d) => d.stat === stat)?.value ?? 0;
            return (
              <>
                <span>{statNames[stat]}</span>
                <b class={(totals[stat] ?? 0) < 0 ? 'warn' : ''}>
                  {totals[stat] == null ? '—' : amount(stat, totals[stat])}
                </b>
                <b class={value > 0 ? 'aqua' : value < 0 ? 'warn' : 'neutral'}>
                  {value > 0 ? '+' : ''}
                  {value ? amount(stat, value) : '–'}
                </b>
              </>
            );
          })}
        </div>
        <CurseDetails gear={gear} />
        {gear.effects.map((id) => (
          <p class="honey">
            <b>{effects[id].name}</b> {effects[id].description}
          </p>
        ))}
        {!report && gear.sockets.length > 0 && (
          <small>
            {gear.sockets.length} {gear.sockets.length === 1 ? 'socket' : 'sockets'}
          </small>
        )}
      </div>
    </>
  );
}
