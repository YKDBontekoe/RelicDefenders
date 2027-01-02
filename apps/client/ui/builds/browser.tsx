import {
  type Profile,
  type Gear,
  type Hero,
  slotNames,
  tiers,
  capacity,
  bagSpace,
  canonicalSlots,
} from '../../../../packages/progression';
import { IconButton, Button, ItemArt } from '../common';
import { working, act, storageFilter } from '../../store';
import { LockKeyhole, UnlockKeyhole, Filter, Check, Vault, ShoppingBag } from 'lucide-preact';
import type { RefObject } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SearchFilter, NoItems, GearRow } from '../buildsCommon';
import { CompareHover } from './compare';
import { upgradesHero } from './verdict';
import { visitService } from '../../play/visits';

import type { GearDrag } from './gearDrag';
import { readPreference, writePreference } from '../../preferences';
import { inventoryKey, inventoryFilters, visibleGear, type RecentScope } from './filter';
export function Favourite({ item }: { item: Gear }) {
  return (
    <IconButton
      title={item.favorite ? 'Unlock item' : 'Lock item'}
      aria-pressed={item.favorite}
      disabled={working.value || item.location === 'escrow'}
      onClick={() =>
        void act({ type: 'favorite', item: item.id }, item.favorite ? 'Item unlocked' : 'Item protected')
      }
    >
      {item.favorite ? <LockKeyhole /> : <UnlockKeyhole />}
    </IconButton>
  );
}
function StorageSelect({
  p,
  location,
  locate,
}: {
  p: Profile;
  location: number;
  locate: (n: number) => void;
}) {
  return (
    <select aria-label="Storage" value={location} onChange={(e) => locate(+e.currentTarget.value)}>
      {[
        'All equipment',
        'Bag · ' + (capacity(p) - bagSpace(p)) + ' / ' + capacity(p),
        'Equipped',
        'Vault',
        'Overflow & season · ' +
          p.items.filter((g) => g.location === 'overflow' || g.location === 'season').length,
        'Locked favorites',
      ].map((s, i) => (
        <option value={i}>{s}</option>
      ))}
    </select>
  );
}

function BagSlot({
  g,
  selected,
  change,
  upgrade,
  compare,
}: {
  g: Gear;
  /** The comparison card names the item, so this tile has no tooltip of its own. */
  compare: boolean;
  selected: boolean;
  change: (id: string) => void;
  upgrade: boolean;
}) {
  const description =
    tiers[g.tier].name + ' · ' + g.location + (g.favorite ? ' · Locked' : '') + (upgrade ? ' · Upgrade' : '');
  return (
    <button
      type="button"
      class="bagSlot"
      data-gear={g.location === 'escrow' ? undefined : g.id}
      data-open-pane="1"
      aria-label={g.name + ' · Lv. ' + g.level}
      aria-description={description}
      data-compare={compare ? g.id : undefined}
      title={compare ? undefined : g.name + ' · ' + description}
      aria-pressed={selected}
      onClick={() => change(g.id)}
    >
      <ItemArt gear={g} />
      <span class="gearLevel">{g.level}</span>
      {upgrade && (
        <span class="upgradeMark" aria-hidden="true">
          ↑
        </span>
      )}
      {g.favorite ? (
        <LockKeyhole aria-label="Locked" />
      ) : g.location === 'equipped' ? (
        <Check aria-label="Equipped" />
      ) : g.location === 'vault' ? (
        <Vault aria-label="Vault" />
      ) : g.location === 'escrow' ? (
        <ShoppingBag aria-label="Listed" />
      ) : null}
    </button>
  );
}

function EmptyGear({
  recent,
  filtered,
  reset,
}: {
  recent?: RecentScope;
  filtered: boolean;
  reset: () => void;
}) {
  if (filtered)
    return (
      <NoItems title="No matching gear">
        <Button onClick={reset}>Clear filters</Button>
      </NoItems>
    );
  if (recent === 'mission')
    return (
      <NoItems title="No gear kept from the last mission">
        <p>Collect equipment before finishing a mission to see it here.</p>
      </NoItems>
    );
  if (recent)
    return (
      <NoItems title="No recent equipment">
        <p>Find, buy or trade for new gear to see it here.</p>
      </NoItems>
    );
  return (
    <NoItems title="No matching gear">
      <Button onClick={() => visitService('market')}>Marketplace</Button>
    </NoItems>
  );
}

type BrowserProps = {
  p: Profile;
  /** Hovering a tile compares it with what this hero wears. */
  hero?: Hero;
  selected?: Gear;
  change: (id: string) => void;
  forge?: boolean;
  drag?: GearDrag;
  recent?: RecentScope;
};

function Bag({
  p,
  hero,
  values,
  selected,
  change,
  drag,
  grid,
}: Omit<BrowserProps, 'forge' | 'recent'> & { values: Gear[]; grid: RefObject<HTMLDivElement | null> }) {
  // Searching and sorting reuse the result. Only new gear or another hero changes it.
  const upgrades = useMemo(
    () => new Set(p.items.flatMap((g) => (hero && upgradesHero(p, hero, g) ? [g.id] : []))),
    [p, hero],
  );
  return (
    <>
      <div ref={grid} class="bagGrid scroll grow" {...drag?.handlers}>
        {values.map((g) => (
          <BagSlot
            key={g.id}
            g={g}
            selected={selected?.id === g.id}
            change={change}
            upgrade={upgrades.has(g.id)}
            compare={!!hero && g.location !== 'escrow' && !hero.gear.includes(g.id)}
          />
        ))}
      </div>
      {hero && <CompareHover p={p} h={hero} grid={grid} />}
    </>
  );
}

export function GearBrowser({ p, selected, change, forge = false, drag, recent, hero }: BrowserProps) {
  const shortcut = forge || recent ? undefined : storageFilter.peek();
  const key = !forge && shortcut === undefined ? inventoryKey(p, recent) : undefined;
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (shortcut === 0)
      grid.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }, [shortcut]);
  const [filters, setFilters] = useState(() => {
    const initial = inventoryFilters(key ? readPreference(key) : null);
    if (shortcut !== undefined) initial.location = shortcut;
    return initial;
  });
  const update = (patch: Partial<typeof filters>) => {
    const next = inventoryFilters({ ...filters, ...patch });
    setFilters(next);
    if (key) writePreference(key, next);
  };
  const { query, type, tier, sort, location } = filters;
  const [filterOpen, expand] = useState(false);
  const values = visibleGear(p, { forge, recent, ...filters });
  const active = type !== -1 || tier !== -1 || sort > 0 || (!!recent && location > 0);
  const reset = () => update(inventoryFilters(null));
  return (
    <>
      <div class="row">
        <SearchFilter value={query} change={(query) => update({ query })} label="Search gear or stat" />
        <IconButton
          title="Filter and sort"
          aria-pressed={filterOpen || active}
          onClick={() => expand(!filterOpen)}
        >
          <Filter />
        </IconButton>
      </div>
      {filterOpen && (
        <div class="grid">
          <select
            aria-label="Filter by slot"
            value={type}
            onChange={(e) => update({ type: +e.currentTarget.value })}
          >
            <option value="-1">All slots</option>
            {canonicalSlots.map((i) => (
              <option value={i}>{slotNames[i]}</option>
            ))}
          </select>
          <select
            aria-label="Filter by rarity"
            value={tier}
            onChange={(e) => update({ tier: +e.currentTarget.value })}
          >
            <option value="-1">Any rarity</option>
            {tiers.map((t, i) => (
              <option value={i} data-tint={t.color}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort gear"
            value={sort}
            onChange={(e) => update({ sort: +e.currentTarget.value })}
          >
            {['Newest first', 'Rarity', 'Level', 'Roll quality', 'Name'].map((s, i) => (
              <option value={i}>{s}</option>
            ))}
          </select>
          <Button onClick={reset}>Reset</Button>
        </div>
      )}
      {(!recent || filterOpen || location > 0) && (
        <StorageSelect p={p} location={location} locate={(location) => update({ location })} />
      )}
      {!values.length ? (
        <EmptyGear recent={recent} filtered={active || !!query || !!location} reset={reset} />
      ) : forge ? (
        <div class="scroll stack tight grow" data-open-pane="1">
          {values.map((g) => (
            <GearRow key={g.id} g={g} selected={selected?.id === g.id} onClick={() => change(g.id)} />
          ))}
        </div>
      ) : (
        <Bag {...{ p, hero, values, selected, change, drag, grid }} />
      )}
      <small>
        {values.length} {values.length === 1 ? 'item' : 'items'} ·{' '}
        {forge
          ? 'Stars show protected gear.'
          : '↑ Upgrade' + (hero ? ' for ' + hero.name : '') + ' · ✓ Equipped'}
      </small>
    </>
  );
}
