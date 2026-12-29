import {
  type Profile,
  type Gear,
  slotNames,
  tiers,
  capacity,
  bagSpace,
  canonicalSlots,
  possibleUpgrade,
} from '../../../../packages/progression';
import { IconButton, Button, ItemArt } from '../common';
import { working, act, storageFilter } from '../../store';
import { LockKeyhole, UnlockKeyhole, Filter, Check, Vault, ShoppingBag } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { SearchFilter, NoItems, GearRow } from '../buildsCommon';
import { visitService } from '../../play/visits';

import { visibleGear } from './filter';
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
}: {
  g: Gear;
  selected: boolean;
  change: (id: string) => void;
  upgrade: boolean;
}) {
  const description =
    tiers[g.tier].name +
    ' · ' +
    g.location +
    (g.favorite ? ' · Locked' : '') +
    (upgrade ? ' · Possible upgrade' : '');
  return (
    <button
      type="button"
      class="bagSlot"
      data-open-pane="1"
      aria-label={g.name + ' · Lv. ' + g.level}
      aria-description={description}
      title={g.name + ' · ' + description}
      aria-pressed={selected}
      onClick={() => change(g.id)}
    >
      <ItemArt gear={g} />
      <span class="gearLevel">{g.level}</span>
      {upgrade && (
        <span class="upgradeMark" title="Possible upgrade">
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

export function GearBrowser({
  p,
  selected,
  change,
  forge = false,
}: {
  p: Profile;
  selected?: Gear;
  change: (id: string) => void;
  forge?: boolean;
}) {
  const [query, filter] = useState(''),
    [type, setType] = useState(-1),
    [tier, setTier] = useState(-1),
    [sort, order] = useState(0);
  const [location, locate] = useState(forge ? 0 : storageFilter.peek()),
    [filterOpen, expand] = useState(false);
  const values = visibleGear(p, { forge, query, type, tier, sort, location });
  const active = type !== -1 || tier !== -1 || sort > 0;
  return (
    <>
      <div class="row">
        <SearchFilter value={query} change={filter} label="Search gear or stat" />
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
          <select aria-label="Filter by slot" value={type} onChange={(e) => setType(+e.currentTarget.value)}>
            <option value="-1">All slots</option>
            {canonicalSlots.map((i) => (
              <option value={i}>{slotNames[i]}</option>
            ))}
          </select>
          <select
            aria-label="Filter by rarity"
            value={tier}
            onChange={(e) => setTier(+e.currentTarget.value)}
          >
            <option value="-1">Any rarity</option>
            {tiers.map((t, i) => (
              <option value={i}>{t.name}</option>
            ))}
          </select>
          <select aria-label="Sort gear" value={sort} onChange={(e) => order(+e.currentTarget.value)}>
            {['Newest first', 'Rarity', 'Level', 'Roll quality', 'Name'].map((s, i) => (
              <option value={i}>{s}</option>
            ))}
          </select>
          <Button
            onClick={() => {
              setType(-1);
              setTier(-1);
              order(0);
              filter('');
              locate(0);
            }}
          >
            Reset
          </Button>
        </div>
      )}
      <StorageSelect p={p} location={location} locate={locate} />
      {!values.length ? (
        <NoItems title="No matching gear">
          <p>Change your filters or look for equipment on the market.</p>
          <Button onClick={() => visitService('market')}>Marketplace</Button>
        </NoItems>
      ) : forge ? (
        <div class="scroll stack tight grow" data-open-pane="1">
          {values.map((g) => (
            <GearRow key={g.id} g={g} selected={selected?.id === g.id} onClick={() => change(g.id)} />
          ))}
        </div>
      ) : (
        <div class="bagGrid scroll grow">
          {values.map((g) => (
            <BagSlot
              key={g.id}
              g={g}
              selected={selected?.id === g.id}
              change={change}
              upgrade={g.location !== 'equipped' && possibleUpgrade(p, g)}
            />
          ))}
        </div>
      )}
      <small>
        {values.length} {values.length === 1 ? 'item' : 'items'} ·{' '}
        {forge ? 'Stars show protected gear.' : '↑ Possible upgrade · ✓ Equipped'}
      </small>
    </>
  );
}
