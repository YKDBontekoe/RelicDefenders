import { useState } from 'preact/hooks';
import { Egg, Gem, Hammer, ChevronLeft, ChevronRight, Package, SkipForward, Trash2 } from 'lucide-preact';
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
import { galleryPage, grandTier } from './lootPlan';
import { useLootReveal } from './lootReveal';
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

interface GalleryProps {
  gear: Gear[];
  item: Gear;
  select: (id: string) => void;
  /** How many of the first page still lie face down, from the best one. */
  sealed: number;
  revealing: boolean;
}
function Gallery({ gear, item, select, sealed, revealing }: GalleryProps) {
  const perPage = galleryPage;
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
        {gear.slice(page * perPage, (page + 1) * perPage).map((g, i) =>
          i < sealed ? (
            <button
              key={g.id}
              class={'rdSealed' + (sealed === 1 ? ' last' : '')}
              aria-label="Find not revealed yet"
              onClick={() => select(g.id)}
            >
              <i />
            </button>
          ) : (
            <button
              key={g.id}
              class={revealing ? 'rdTurned' + (g.tier >= grandTier ? ' grand' : '') : ''}
              style={{ '--loot': tiers[g.tier].color }}
              aria-label={g.name + ' · ' + tiers[g.tier].name}
              aria-pressed={!revealing && g.id === item.id}
              title={g.name + ' · Lv. ' + g.level}
              onClick={() => select(g.id)}
            >
              <ItemArt gear={g} />
            </button>
          ),
        )}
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

/** The find being turned over. The full item details take its place once the best one has landed. */
function Spotlight({ item, best }: { item?: Gear; best: boolean }) {
  if (!item) return <div class="rdSpotlight" />;
  const tier = tiers[item.tier];
  return (
    <div
      key={item.id}
      class={'rdSpotlight' + (best ? ' best' : '') + (item.tier >= grandTier ? ' grand' : '')}
      style={{ '--loot': tier.color }}
    >
      <div class="rdSpotArt">
        <ItemArt gear={item} />
      </div>
      <div class="rdSpotName">
        {best && <div class="rdKicker">Best find</div>}
        <h3>{item.name}</h3>
        <small>
          {tier.icon} {tier.name} · Lv. {item.level}
        </small>
      </div>
    </div>
  );
}

function SavedCores({ rewards: { cores }, shown }: { rewards: RunRewards; shown: number }) {
  if (!cores.length) return null;
  return (
    <div class="rdCores">
      {cores.map((core, i) => {
        const { defense } = twists[core.twist];
        return (
          <button
            key={core.id}
            type="button"
            class={i < shown ? 'found' : 'hidden'}
            onClick={() => openCores(defense)}
          >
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

type SpoilsProps = { run: string; p: Profile; hero: Hero; rewards: RunRewards };
interface FindProps {
  p: Profile;
  hero: Hero;
  item: Gear;
  best: boolean;
  /** Ease in the details that replace the spotlight. */
  landed: boolean;
}
function Find({ p, hero, item, best, landed }: FindProps) {
  const weapon = localPlayer()?.deck.find((h) => h.id === hero.id)?.weapon ?? 0;
  const equipped = hero.gear.indexOf(item.id);
  const comparison =
    equipped >= 0
      ? { gear: item, slot: equipped, worn: item, changes: [] }
      : compareGear(p, { id: hero.id, weapon }, item);
  return (
    <div class={'rdFind' + (landed && best ? ' landed' : '')} style={{ '--loot': tiers[item.tier].color }}>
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

function LootTitle({ rewards: { entry, count }, revealing }: { rewards: RunRewards; revealing: boolean }) {
  return (
    <div class="row between rdLootTitle">
      <h3>{entry ? 'Loot secured' : 'Loot so far'}</h3>
      {revealing ? (
        <button class="rdSkip" aria-label="Skip loot reveal">
          <SkipForward /> Skip
        </button>
      ) : (
        <span>
          {fmt(count)} {count === 1 ? 'drop' : 'drops'}
        </span>
      )}
    </div>
  );
}

export function Spoils({ run, p, hero, rewards }: SpoilsProps) {
  const [tab, setTab] = useState(0);
  const [selected, select] = useState('');
  const [clearing, clear] = useState(false);
  const { gear, cores, recycled, salvaged, count, entry } = rewards;
  const item = gear.find((g) => g.id === selected) ?? gear[0];
  const reveal = useLootReveal(
    run,
    !!entry,
    cores.length,
    gear.map((g) => g.tier),
  );
  const { active, gearShown } = reveal;
  const sealed = active ? Math.min(galleryPage, gear.length) - gearShown : 0;
  if (clearing)
    return (
      <section class="rdLoot rdClear">
        <ClearOut gear={gear} close={() => clear(false)} />
      </section>
    );
  return (
    <section
      class={'rdLoot' + (active ? ' rdRevealing' : '')}
      ref={reveal.panel}
      // Any press settles the reveal and still does what it says.
      onClickCapture={active ? reveal.finish : undefined}
    >
      <LootTitle rewards={rewards} revealing={active} />
      <SavedCores rewards={rewards} shown={active ? reveal.shown : cores.length} />
      <Tabs
        tabs={['Kept (' + gear.length + ')', 'Salvaged (' + salvaged + ')', 'Materials']}
        value={tab}
        onChange={setTab}
      />
      {tab === 0 ? (
        <>
          <div class="scroll grow rdItems">
            {item && <Gallery gear={gear} item={item} select={select} sealed={sealed} revealing={active} />}
            {item && active ? (
              <Spotlight item={gearShown ? gear[sealed] : undefined} best={!sealed} />
            ) : item ? (
              <Find
                key={item.id}
                p={p}
                hero={hero}
                item={item}
                best={item === gear[0]}
                landed={reveal.played}
              />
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
            {!active && p.display?.pinned && <Goal compact />}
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
