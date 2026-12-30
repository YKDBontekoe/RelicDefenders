import { useMemo, useState } from 'preact/hooks';
import type { Player, PrivateState } from '../../../packages/sim/types';
import { bagSpace, tiers, economy, wouldSalvage } from '../../../packages/progression';
import { focusDrop, pickupPreview } from '../play/pickups';
import { interactOnce } from '../play/controls';
import { key, padActive } from '../settings';
import { me, graphics } from '../store';
import { send } from '../net';
import { Head, ItemArt, Button } from './common';
import { MapPin, MapPinCheck } from 'lucide-preact';
import {
  chosenLoot,
  cycleLoot,
  selectedLoot,
  dropDistance,
  trackedLoot,
  toggleTrack,
  mapItems,
} from '../play/lootMap';

import { touchUI } from '../play/touchViewport';
import { EquipmentSummary } from './equipmentSummary';

export function Pickup({ p, info, difficulty }: { p: Player; info: PrivateState; difficulty: number }) {
  const profile = me(),
    active = p.deck[p.active];
  const choice = selectedLoot(info, chosenLoot.value, trackedLoot.value);
  const drop = focusDrop(p, info.drops, info.promptKind, choice, graphics.value?.lineOfSight);
  const heroId = active.id,
    weapon = active.weapon;
  const view = useMemo(
    () => drop && pickupPreview(profile, { id: heroId, weapon }, drop, difficulty),
    [profile, heroId, weapon, drop, difficulty],
  );
  const full = useMemo(() => bagSpace(profile) <= 0, [profile]);
  const [detail, expand] = useState(false);
  if (!view || !drop) return null;
  const { gear } = view,
    tier = tiers[gear.tier],
    mobile = touchUI.value;
  const ready = info.promptKind === 'loot' && !!choice;
  const ids = info.pickupIds ?? [];
  const salvaged = wouldSalvage(profile, gear, info.protectedId);
  return (
    <aside
      class={'pickup glass' + (detail ? ' expanded' : '')}
      style={{ '--loot': tier.color }}
      aria-label="Loot comparison"
    >
      <EquipmentSummary view={view} profile={profile} />
      {ready && (salvaged || full) && (
        <strong class="honey bagNotice">
          {salvaged ? 'Auto-salvage when secured' : 'Bag full · Sends to Overflow'}
        </strong>
      )}
      <div class="row lootButtons">
        {mobile && (
          <button aria-expanded={detail} data-touch="inspect" onClick={() => expand(!detail)}>
            {detail ? 'Close' : 'Inspect'}
          </button>
        )}
        {ready ? (
          <button class="collect" data-touch={mobile ? 'use' : undefined} onClick={interactOnce}>
            <kbd>{key('use')}</kbd> Collect loot
          </button>
        ) : (
          <small>{dropDistance(p, drop)} · Approach to collect</small>
        )}
        {ready && ids.length > 1 && (
          <button
            data-touch="collectAll"
            aria-label={'Collect all ' + Math.min(ids.length, economy.storage.pickup) + ' nearby items'}
            onClick={() => send({ type: 'claim', id: choice, nearby: true })}
          >
            {!mobile && <kbd>Hold {key('use')}</kbd>} All {Math.min(ids.length, economy.storage.pickup)}
          </button>
        )}
        {ready && ids.length > 1 && (
          <button data-touch="cycleLoot" aria-label="Next drop" onClick={() => cycleLoot(info)}>
            {!padActive.value && !mobile && <kbd>{key('cycleLoot')}</kbd>}Next {ids.indexOf(choice) + 1}/
            {ids.length}
          </button>
        )}
      </div>
    </aside>
  );
}

export function FloorLoot({ p, info, difficulty }: { p: Player; info: PrivateState; difficulty: number }) {
  const profile = me(),
    pin = trackedLoot.value;
  const options = useMemo(() => mapItems(profile, info.drops, difficulty), [profile, info.drops, difficulty]);
  const [offset, setOffset] = useState(0);
  const size = 12;
  const start = Math.min(offset, Math.max(0, Math.floor((options.length - 1) / size) * size));
  const nearest = selectedLoot(info);
  if (!options.length) return null;
  return (
    <section class="floorLoot" aria-label="Uncollected loot">
      <Head>Your drops · {options.length}</Head>
      <p>Only you can collect these items. Mark one to track it on the field.</p>
      {nearest && (info.pickupIds?.length ?? 0) > 1 && (
        <Button onClick={() => send({ type: 'claim', id: nearest, nearby: true })}>
          Collect nearby · {Math.min(info.pickupIds!.length, economy.storage.pickup)}
        </Button>
      )}
      {options.length > size && (
        <div class="row between">
          <Button disabled={!start} onClick={() => setOffset(start - size)}>
            Previous
          </Button>
          <small>
            {start + 1}–{Math.min(start + size, options.length)}
          </small>
          <Button disabled={start + size >= options.length} onClick={() => setOffset(start + size)}>
            Next
          </Button>
        </div>
      )}
      {options.slice(start, start + size).map(({ drop, gear }) => {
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
