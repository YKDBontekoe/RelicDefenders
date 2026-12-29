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
import { CurseDetails } from './curseDetails';
import { ItemArt } from './common';

type Preview = NonNullable<ReturnType<typeof compareGear>>;
const amount = (stat: Stat, n: number) => Math.round(n * 100) / 100 + (countStats.has(stat) ? '' : '%');

/** Each value is the item's contribution. Its change also includes lost
 * sockets, proficiency and gained or broken set bonuses for the selected slot. */
export function EquipmentSummary({ view, profile }: { view: Preview; profile: Profile }) {
  const { gear, changes, slot, worn } = view;
  const tier = tiers[gear.tier];
  const totals = itemStats(profile, gear);
  const keys = new Set([...(Object.keys(totals) as Stat[]), ...changes.map((change) => change.stat)]);
  return (
    <>
      <div class="row lootHeading">
        <ItemArt gear={gear} />
        <div class="grow">
          <small>
            {tier.icon} {tier.name} · Level {gear.level}
          </small>
          <h3>{gear.name}</h3>
          {possibleUpgrade(profile, gear) && <small class="leaf">↑ Possible upgrade</small>}
          {gear.discovery && <small class="aqua">{gear.discovery}</small>}
        </div>
      </div>
      <div class="lootStats">
        <div class="lootCompared">
          <b>{slots[slot]}</b> · All classes · Lv. 1+
          {gear.element !== ElementId.Physical && (
            <span style={{ color: elements[gear.element].color }}> · {elements[gear.element].name}</span>
          )}
          <small>{worn ? 'vs. ' + worn.name : 'Empty slot'}</small>
        </div>
        <div class="lootChange">
          <small>Attribute</small>
          <small>Item</small>
          <small>Change</small>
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
        {gear.sockets.length > 0 && (
          <small>
            {gear.sockets.length} {gear.sockets.length === 1 ? 'socket' : 'sockets'}
          </small>
        )}
      </div>
    </>
  );
}
