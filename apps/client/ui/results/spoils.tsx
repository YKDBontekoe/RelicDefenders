import { useState } from 'preact/hooks';
import { Egg, Gem, Hammer, ChevronLeft, ChevronRight, Package, Trash2 } from 'lucide-preact';
import {
  type Hero,
  type Profile,
  type Gear,
  runeTypes,
  regions,
  tiers,
} from '../../../../packages/progression';
import { coreGrades, defenses, isUnique, pets, twists } from '../../../../packages/content';
import { Button, fmt, GearDetails, IconButton, ItemArt, Tabs } from '../common';
import { compareGear } from '../../play/pickups';
import { EquipmentSummary } from '../equipmentSummary';
import { ClearOut } from '../economy/clear';
import { Goal } from '../economy/quote';
import { SalvageReport } from './salvage';
import type { RunRewards } from './rewards';
import { localPlayer, openInventory, openCores } from '../../store';
import { CoreArt } from '../cores/art';
import './spoils.css';

function Materials({ rewards }: { rewards: RunRewards }) {
  const { prior, materials, eggs, runes } = rewards;
  return (
    <div class="scroll stack grow rdMaterials">
      {materials.map(({ id, amount }) => (
        <div key={id}>
          <Hammer />
          {regions[id]} <b>+{fmt(amount)}</b>
        </div>
      ))}
      {eggs.map(({ id, amount }) => (
        <div key={'egg' + id}>
          <Egg />
          {pets[id].name} egg <b>+{fmt(amount)}</b>
        </div>
      ))}
      {runes.map((r) => (
        <div key={r.id}>
          <Gem />
          {runeTypes[r.kind].name} rune <b>Lv. {r.level}</b>
        </div>
      ))}
      {!prior ? (
        <small>Material changes are unavailable without a starting inventory.</small>
      ) : rewards.partialDrops ? (
        <small>Only recent drops and automatic salvage are included here.</small>
      ) : (
        !materials.length && !eggs.length && !runes.length && <small>No new materials, eggs or runes.</small>
      )}
    </div>
  );
}

function Gallery({ gear, item, select }: { gear: Gear[]; item: Gear; select: (id: string) => void }) {
  const perPage = 7;
  const page = Math.floor(gear.indexOf(item) / perPage);
  const pages = Math.ceil(gear.length / perPage);
  return (
    <div class="row rdPager">
      {pages > 1 && (
        <IconButton
          title="Previous gear"
          disabled={!page}
          onClick={() => select(gear[(page - 1) * perPage].id)}
        >
          <ChevronLeft />
        </IconButton>
      )}
      <div class="rdGallery grow" aria-label={'Gear page ' + (page + 1) + ' of ' + pages}>
        {gear.slice(page * perPage, (page + 1) * perPage).map((g) => (
          <button
            key={g.id}
            aria-label={g.name + ' · ' + tiers[g.tier].name}
            aria-pressed={g.id === item.id}
            title={g.name + ' · Lv. ' + g.level}
            onClick={() => select(g.id)}
          >
            <ItemArt gear={g} />
          </button>
        ))}
      </div>
      {pages > 1 && (
        <IconButton
          title="Next gear"
          disabled={page + 1 === pages}
          onClick={() => select(gear[(page + 1) * perPage].id)}
        >
          <ChevronRight />
        </IconButton>
      )}
    </div>
  );
}

function SavedCores({ rewards: { cores } }: { rewards: RunRewards }) {
  if (!cores.length) return null;
  return (
    <div class="rdCores">
      {cores.map((core) => {
        const { defense } = twists[core.twist];
        return (
          <button key={core.id} type="button" onClick={() => openCores(defense)}>
            <CoreArt core={core} />
            <span class="grow">
              <b>
                {isUnique(core.twist) ? twists[core.twist].name : coreGrades[core.grade - 1] + ' core'} ·{' '}
                {defenses[defense].name}
              </b>
              <small>
                {isUnique(core.twist) ? 'One of a kind' : 'Sealed'} · Open it at the Defense Workshop
              </small>
            </span>
            <ChevronRight />
          </button>
        );
      })}
    </div>
  );
}
type SpoilsProps = { p: Profile; hero: Hero; rewards: RunRewards };
function Find({ p, hero, item, best }: { p: Profile; hero: Hero; item: Gear; best: boolean }) {
  const weapon = localPlayer()?.deck.find((h) => h.id === hero.id)?.weapon ?? 0;
  const equipped = hero.gear.indexOf(item.id);
  const comparison =
    equipped >= 0
      ? { gear: item, slot: equipped, worn: item, changes: [] }
      : compareGear(p, { id: hero.id, weapon }, item);
  return (
    <div class="rdFind" style={{ '--loot': tiers[item.tier].color }}>
      {comparison && (
        <EquipmentSummary view={comparison} profile={p} report={best ? 'Best find' : 'Selected gear'} />
      )}
      {item.location === 'overflow' && (
        <small class="honey">Your bag was full. This item is in overflow storage.</small>
      )}
      {comparison ? (
        <details>
          <summary>Full item details</summary>
          <GearDetails g={item} />
          {comparison.worn && comparison.worn !== item && (
            <>
              <h3>{hero.name}’s equipment</h3>
              <GearDetails g={comparison.worn} />
            </>
          )}
        </details>
      ) : (
        <GearDetails g={item} />
      )}
    </div>
  );
}

export function Spoils({ p, hero, rewards }: SpoilsProps) {
  const [tab, setTab] = useState(0);
  const [selected, select] = useState('');
  const [clearing, clear] = useState(false);
  const { gear, recycled, salvaged, count, entry } = rewards;
  const item = gear.find((g) => g.id === selected) ?? gear[0];
  if (clearing)
    return (
      <section class="rdLoot rdClear">
        <ClearOut gear={gear} close={() => clear(false)} />
      </section>
    );
  return (
    <section class="rdLoot">
      <div class="row between rdLootTitle">
        <h3>{entry ? 'Loot secured' : 'Loot so far'}</h3>
        <span>
          {fmt(count)} {count === 1 ? 'drop' : 'drops'}
        </span>
      </div>
      <SavedCores rewards={rewards} />
      <Tabs
        tabs={['Kept (' + gear.length + ')', 'Salvaged (' + salvaged + ')', 'Materials']}
        value={tab}
        onChange={setTab}
      />
      {tab === 0 ? (
        <>
          <div class="scroll grow rdItems">
            {item && <Gallery gear={gear} item={item} select={select} />}
            {item ? (
              <Find key={item.id} p={p} hero={hero} item={item} best={item === gear[0]} />
            ) : (
              <p>
                {!entry
                  ? 'Waiting for saved results…'
                  : salvaged && count === salvaged
                    ? 'All gear was salvaged automatically.'
                    : count
                      ? 'No new gear remains.'
                      : 'No gear secured this time.'}
              </p>
            )}
            {p.display?.pinned && <Goal compact />}
          </div>
          <div class="row lootTools">
            {!!gear.length && (
              <Button onClick={() => clear(true)}>
                <Trash2 />
                Clear out gear
              </Button>
            )}
            <Button onClick={() => openInventory(item?.id)}>
              <Package />
              View inventory
              <ChevronRight />
            </Button>
          </div>
        </>
      ) : tab === 1 ? (
        recycled ? (
          <SalvageReport report={recycled} />
        ) : (
          <p>No gear was automatically salvaged.</p>
        )
      ) : (
        <Materials rewards={rewards} />
      )}
    </section>
  );
}
