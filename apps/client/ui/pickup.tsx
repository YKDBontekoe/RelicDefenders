import { useMemo } from 'preact/hooks';
import type { Player, PrivateState } from '../../../packages/sim/types';
import { countStats, slots, statNames, tiers } from '../../../packages/progression';
import { focusDrop, pickupPreview } from '../play/pickups';
import { interactOnce } from '../play/controls';
import { key } from '../settings';
import { me } from '../store';
import { Head, ItemArt } from './common';
import { MapPin, MapPinCheck } from 'lucide-preact';
import { dropDistance, trackedLoot, toggleTrack, mapItems } from '../play/lootMap';

export function Pickup({ p, info, difficulty }: { p: Player; info: PrivateState; difficulty: number }) {
  const profile = me(),
    active = p.deck[p.active],
    drop = focusDrop(p, info.drops, info.prompt);
  const heroId = active.id,
    weapon = active.weapon;
  const view = useMemo(
    () => drop && pickupPreview(profile, { id: heroId, weapon }, drop, difficulty),
    [profile, heroId, weapon, drop, difficulty],
  );
  if (!view || !drop) return null;
  const { gear, changes, slot, worn } = view,
    tier = tiers[gear.tier];
  const ready = info.prompt === 'Collect loot';
  const auto = profile.pickup <= gear.tier;
  const remaining = Math.ceil(Math.hypot(p.x - drop.x, p.z - drop.z, p.y - drop.y));
  return (
    <aside class="pickup glass" style={{ '--loot': tier.color }} aria-label="Loot comparison">
      <div class="row">
        <ItemArt gear={gear} />
        <div>
          <small>
            {tier.name} · Level {gear.level}
          </small>
          <h3>{gear.name}</h3>
        </div>
      </div>
      <small>
        {slots[slot]} · {worn ? 'vs. ' + worn.name : 'Empty slot'}
      </small>
      {changes.length === 0 && <span>Same item stats</span>}
      {[false, true].map((defense) => {
        const group = changes.filter((d) => d.defense === defense);
        return (
          group.length > 0 && (
            <div class="dropGroup">
              <small>
                {defense ? 'Defense' : 'Hero'}
                {group.length > 2 ? ' · ' + (group.length - 2) + ' more' : ''}
              </small>
              {group.slice(0, 2).map((d) => (
                <span class="row between">
                  {statNames[d.stat]}
                  <b class={d.value > 0 ? 'aqua' : 'warn'}>
                    {d.value > 0 ? '+' : ''}
                    {d.value}
                    {countStats.has(d.stat) ? '' : '%'}
                  </b>
                </span>
              ))}
            </div>
          )
        );
      })}
      {ready ? (
        <button onClick={interactOnce}>
          <kbd>{key('use')}</kbd> Collect loot
        </button>
      ) : (
        <small>
          {remaining} m · {auto ? 'Auto-pickup' : 'Approach to collect'}
        </small>
      )}
    </aside>
  );
}

export function FloorLoot({ p, info, difficulty }: { p: Player; info: PrivateState; difficulty: number }) {
  const profile = me(),
    pin = trackedLoot.value;
  const options = useMemo(() => mapItems(profile, info.drops, difficulty), [profile, info.drops, difficulty]);
  if (!options.length) return null;
  return (
    <section class="floorLoot" aria-label="Uncollected loot">
      <Head>Your drops · {options.length}</Head>
      <p>Only you can collect these items. Mark one to track it on the field.</p>
      {options.map(({ drop, gear }) => {
        const marked = drop.loot.id === pin;
        return (
          <button
            key={gear.id}
            class="row lootTrack"
            aria-label={(marked ? 'Unmark ' : 'Track ') + gear.name}
            aria-pressed={marked}
            onClick={() => toggleTrack(drop.loot.id)}
          >
            <ItemArt gear={gear} size={29} />
            <div class="grow">
              <b style={{ color: tiers[gear.tier].color }}>{gear.name}</b>
              <small>
                {tiers[gear.tier].name} · {dropDistance(p, drop)}
              </small>
            </div>
            {marked ? <MapPinCheck /> : <MapPin />}
          </button>
        );
      })}
    </section>
  );
}
